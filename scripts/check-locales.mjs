// 先运行 node scripts/build-search.mjs，再运行 node --test scripts/check-locales.mjs。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routes, preferredLocale, defaultLocale, suggestedLanguages} from '../js/language-order.mjs';
import {readEssayRows, readBiography} from './sheet-parser.mjs';
import {workPhotos} from '../js/journal-covers.mjs';
import images from '../js/work-images.js';
import {kanaConverter} from '../js/kana.mjs';

test('日语假名保留外来语、英文及数字，校验五幕标题和导航读音', () => {
  const load = name => JSON.parse(readFileSync('_site/data/locales/jp/'+name+'.json','utf8'));
  const {words, contextual} = load('kana');
  const kana = kanaConverter(words, contextual);
  assert.deepEqual(load('hero').HERO.ja.scenes.map(s => kana(s[2])), [
    'みずいってきのぶつりがく','はっきんいちグラムのでんきかがく','すいそひとびんのけいざいがく',
    'ほしひとつのエネルギーてんかん','せかいはいってきのみずから'
  ]);
  assert.equal(kana('徐泓・PEMFC 2027 エネルギー'),'ジョ・オウ・PEMFC 2027 エネルギー');
  assert.equal(kana('紹介 縦深 経緯 棋局 成果 随筆'),'しょうかい じゅうしん けいい ききょく せいか ずいひつ');
});

test('新增论文按刊名复用封面，专属图优先，第二张不串用', () => {
  const paper = {id:'A9999', type:'Academic_Article', platform:{en:'J. POWER Sources（IF: 9.2, JCR: Q1）'}};
  const cover = 'journals/journal-of-power-sources';
  assert.deepEqual(workPhotos(paper, images), [cover]);
  const files = {...images, 'A9999-2':'A9999-2.png'};
  paper.platform.en = 'Journal of Power Sources';
  assert.deepEqual(workPhotos(paper, files), [cover, 'A9999-2']);
  assert.deepEqual(workPhotos(paper, {...files,A9999:'A9999.jpg'}), ['A9999','A9999-2']);
  assert.deepEqual(workPhotos({...paper,type:'Patent'}, images), []);
  paper.platform.en = 'Journal of Power Sources Advances';
  assert.deepEqual(workPhotos(paper, images), []);
  for (const [id,file] of Object.entries(images)) {
    if (!id.startsWith('journals/')) continue;
    for (const path of [file, 'mobile/'+id+'.webp', 'preview/'+id+'.webp']) {
      assert.ok(readFileSync('_site/assets/works/'+path).length, path);
    }
  }
});

test('网页不再请求 Google Sheets，指标来自本地文件', () => {
  for (const path of ['index.html','js/main.js','js/metrics.js']) {
    assert.doesNotMatch(readFileSync('_site/'+path,'utf8'), /docs\.google\.com\/spreadsheets|gviz\/tq|sheets\.googleapis/);
  }
  const metrics = JSON.parse(readFileSync('_site/data/metrics.default.json','utf8'));
  assert.ok(Number.isFinite(metrics.values.google_scholar_citation));
});

test('新增随笔能回退英文，拒绝无效日期、重复编号和空简介', () => {
  const response = (columns, records) => {
    const cols = columns.map(label=>({label}));
    const rows = records.map(row=>({c:row.map(v=>({v}))}));
    return '/*O_o*/\ngoogle.visualization.Query.setResponse('+JSON.stringify({status:'ok',table:{cols,rows}})+');';
  };
  const parse = (...rows) => readEssayRows(response(['ID','Type','Date','Title_EN','Content_EN'],rows),[]);
  const row = ['E007','Journey',2026.1,'Title','Text'];
  const [essay] = parse(row);
  assert.equal(essay.month,'10');
  assert.deepEqual(essay.body.fr,['Text']);
  assert.deepEqual(essay.body.de,['Text']);
  const [german] = readEssayRows(response(
    ['ID','Type','Date','Title_EN','Content_EN','Title_DE','Content_DE'],
    [[...row, 'Titel', 'Ein neuer Text']]
  ),[]);
  assert.equal(german.title.de, 'Titel');
  assert.deepEqual(german.body.de, ['Ein neuer Text']);
  assert.equal(german.tag.de, 'Werdegang');
  assert.throws(()=>parse(row,row),/重复/);
  assert.throws(()=>parse(['E008','Journey','2026.13','Title','Text']),/日期/);
  assert.throws(()=>readBiography(response(['ID','Biography_EN'],[['B001','']]),'en'),/正文/);
});

test('浏览器优先、简繁合并、地区匹配和英文回退', () => {
  const browser = preferredLocale({language:'zh-CN', languages:['zh-CN','fr']});
  assert.equal(browser, 'zh');
  assert.equal(preferredLocale({language:'zh-Hant-HK'}), 'tw');
  assert.equal(preferredLocale({language:'xx', languages:['xx','ja-JP']}), 'ja');
  assert.equal(preferredLocale({language:'de-CH'}), 'de');
  assert.equal(defaultLocale('AT'), 'de');
  assert.equal(defaultLocale('DE'), 'de');
  assert.equal(defaultLocale('HK'), 'tw');
  assert.equal(defaultLocale('JP'), 'ja');
  assert.equal(defaultLocale(''), 'en');
  const supported = keys => new Set(keys.filter(key => Object.hasOwn(routes,key)));
  assert.deepEqual(suggestedLanguages('tw',browser,'CH'), supported(['zh','de','fr','it','en']));
  assert.deepEqual(suggestedLanguages('fr','ko','JP'), supported(['fr','ko','ja','en']));
  assert.deepEqual(suggestedLanguages('en',undefined,''), supported(['zh','en','fr','ar','es','ru']));
});

for (const [lang, route] of Object.entries(routes)) {
  test(route + ' 只预载当前版本，且包含菜单、引用和离线备份', () => {
    const source = lang === 'tw' ? 'zh' : lang;
    const root = '_site/data/locales' + routes[source];
    const load = name => JSON.parse(readFileSync(root + name + '.json','utf8'));
    const html = readFileSync('_site' + route + 'index.html','utf8');
    const frame = JSON.parse(html.match(/id="firstFrame" type="application\/json">(.+?)<\/script>/)[1]);
    assert.deepEqual(Object.keys(frame), [lang]);
    if (['en','fr','de'].includes(lang)) {
      const hero = load('hero').HERO[lang];
      assert.equal(frame[lang].sceneTitle, hero.scenes[0][2]);
      assert.equal(frame[lang].sceneText, hero.scenes[0][3]);
      assert.equal(frame[lang].mobileQuestion, hero.mobileQuestions?.[0]);
      assert.equal(frame[lang].topic, '');
      assert.ok(hero.scenes.slice(0,4).every((_, i) => !hero.chapters?.[i]));
      assert.deepEqual(frame[lang].scales, hero.scenes.slice(0,4).map(scene => scene[0]));
    }
    if (lang === 'de') {
      assert.equal(load('places').cities.Munich, 'München');
      assert.ok(load('works').some(row => row.Title_DE && row.Remarks_DE));
    }
    const paths = [...html.matchAll(/as="fetch" href="([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(paths,['hero','content'].map(name=>'/data/locales'+routes[source]+name+'.json'));
    const content = load('content');
    assert.deepEqual(Object.keys(content.STRINGS),[source]);
    assert.deepEqual(Object.keys(load('hero').HERO).filter(k=>k in routes),[source]);
    assert.ok(Object.keys(routes).every(k=>content.LANG_META[k]));
    assert.ok(content.STRINGS[source].biography && load('places').cities);
    assert.ok(content.ESSAYS.every(item => item.title[source] && (item.url || item.body[source])));
    for (const essay of content.ESSAYS.filter(e => !e.url)) {
      assert.ok(readFileSync('_site'+route+'essays/'+essay.id+'/index.html','utf8').includes('<article>'));
    }
    assert.ok(load('works').length > 0);
    for (const story of content.FIELD_STORIES) {
      assert.deepEqual(Object.keys(story.title), [source]);
      for (const side of story.sides) {
        for (const ref of side.links || []) if (ref.id) assert.ok(content.CITATIONS[ref.id], ref.id);
      }
    }
  });
}
