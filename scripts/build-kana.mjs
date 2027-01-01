import {readFileSync, writeFileSync} from 'node:fs';
import Kuroshiro from 'kuroshiro';
import KuromojiAnalyzer from 'kuroshiro-analyzer-kuromoji';

// 优先指定人名、专业词和易误读的数量词。原有外来语、英文及数字不改写。
const fixed = {
  縁あって:'えんあって', 連絡先:'れんらくさき',
  徐泓:'ジョ・オウ', 博士:'はくし', 縦深:'じゅうしん', 経緯:'けいい', 棋局:'ききょく',
  紹介:'しょうかい', 成果:'せいか', 随筆:'ずいひつ',
  水一滴:'みずいってき', 一滴:'いってき', 白金:'はっきん',
  水素一瓶:'すいそひとびん', 星一つ:'ほしひとつ', 上善:'じょうぜん',
  電気化学:'でんきかがく', 水素:'すいそ', 燃料電池:'ねんりょうでんち',
  炭素繊維:'たんそせんい', 経済学:'けいざいがく', 転換:'てんかん',
  日本語:'にほんご', 光源:'こうげん', 光触媒:'ひかりしょくばい',
  年:'ねん', 月:'がつ', 日:'にち', 件:'けん', 人目:'にんめ', 人:'にん', 位:'い',
  年度:'ねんど', 分:'ふん', 初訪問:'はつほうもん', 目次:'もくじ', 現在:'げんざい',
  担持:'たんじ', 引取:'ひきとり', 税引前:'ぜいびきまえ', 粒径:'りゅうけい',
  細孔径:'さいこうけい', 相変化:'そうへんか', 誘起流:'ゆうきりゅう', 液水:'えきすい',
  閾値:'しきいち', 予警:'よけい', 発報:'はっぽう', 知乎:'ジーフー', 匯銀資本:'フイインキャピタル',
  于橋:'ユーチャオ', 德中:'どくちゅう', 歐中:'おうちゅう',
  啓蟄:'けいちつ', 穀雨:'こくう', 小満:'しょうまん', 芒種:'ぼうしゅ', 処暑:'しょしょ',
  気候:'きこう', 内検索:'ないけんさく', 再生:'さいせい', 設定:'せってい',
  博士号:'はくしごう', 博士課程:'はくしかてい', 一つ:'ひとつ', 一:'いち'
};
const han = /\p{Script=Han}/u;
const parts = /[\p{Script=Han}々ぁ-ゖ]+/gu;
const dir = '_site/data/locales/jp/';

export async function buildKana() {
  const analyzer = new KuromojiAnalyzer();
  await new Kuroshiro.default().init(analyzer);
  const phrases = new Set();
  function collect(value) {
    if (typeof value === 'string') {
      for (const part of value.match(parts) || []) if (han.test(part)) phrases.add(part);
    } else if (value && typeof value === 'object') {
      for (const [k,v] of Object.entries(value)) {
        if (!k.endsWith('_CN') && k !== 'LANG_META') collect(v);
      }
    }
  }
  for (const name of ['hero','content','works','places']) {
    const data = JSON.parse(readFileSync(dir + name + '.json','utf8'));
    // 地理数据中的节气为中文，日文由下方的节气表提供。
    collect(name === 'places' ? [data.cities, data.capitals, data.regions] : data);
  }
  // 补充组件内生成的短标签及节气。
  collect('サイト内検索 閉じる 検索をクリア 該当する項目はありません 街の挨拶を再生 都市別 全経歴 国際機関 左の都市へ 右の都市へ 市場と政策 盤面 接触角 親水性 中性 撥水性 気候変動 連絡先 縁あって、ここに 訪問者 距離 足跡 訪問 中国大陸 故郷 訪ねたい 天気情報なし ほかの言語 主なメニュー');
  collect('小寒 大寒 立春 雨水 啓蟄 春分 清明 穀雨 立夏 小満 芒種 夏至 小暑 大暑 立秋 処暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至 山羊 水瓶 魚 牡羊 牡牛 双子 蟹 獅子 乙女 天秤 蠍 射手');
  const words = {...fixed};
  const readings = {};
  const overrides = new RegExp('(' + Object.keys(fixed).filter(k=>k.length>1).sort((a,b)=>b.length-a.length).join('|') + ')','u');
  for (const phrase of phrases) {
    let result = '';
    for (const part of phrase.split(overrides)) {
      if (!han.test(part) || fixed[part]) {
        result += fixed[part] || part;
        continue;
      }
      for (const token of await analyzer.parse(part)) {
        const source = token.surface_form;
        const kana = han.test(source) && token.reading && token.reading !== '*'
          ? Kuroshiro.Util.kanaToHiragna(token.reading) : source;
        if (kana !== source) words[source] ??= kana;
        result += kana;
      }
    }
    readings[phrase] = result;
  }
  // 只为分词组合不能准确还原的上下文保留整段读音。
  const {kanaConverter} = await import('../js/kana.mjs');
  const convert = kanaConverter(words);
  const missing = new Set();
  const contextual = {};
  for (const [phrase, result] of Object.entries(readings)) {
    let reading = han.test(result) ? convert(phrase) : result;
    if (han.test(reading)) {
      // 不把无法辨认的姓名转换成半个读音。
      missing.add(phrase);
      reading = phrase.replace(/[\p{Script=Han}々]+/gu, run => han.test(convert(run)) ? run : convert(run));
    }
    if (convert(phrase) !== reading) contextual[phrase] = reading;
  }
  if (missing.size) console.warn('日语读音待核对（保留原字）：', [...missing].slice(0,40).join('、'));
  writeFileSync(dir+'kana.json', JSON.stringify({words, contextual}));
}
