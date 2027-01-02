import {createHash} from 'node:crypto';
import {appendFileSync, readFileSync, writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {readBiography, readEssayRows, readWorkRows, parseSheetResponse,readVisitorCounts} from './sheet-parser.mjs';
import {normalizeWorks, sortEssays} from '../js/metrics.js';
import {routes} from '../js/language-order.mjs';

const source = '1z3f6ag5hc99MPzB7MqKGhV04N3f8uF0Yk-goi3ngOM8';
const data = name => JSON.parse(readFileSync('data/' + name + '.json', 'utf8'));

async function download(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {signal:AbortSignal.timeout(25000), cache:'no-store'});
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return await response.text();
    } catch (error) {
      if (attempt >= 2) throw error;
      await delay(error.message === 'HTTP 429' ? 20000 : 1500 * (attempt + 1));
    }
  }
}

function sheet(name, range) {
  // Socialfans 第一行是日期，必须作为数据保留给指标解析器。
  const params = new URLSearchParams({tqx:'out:json', sheet:name, headers:name === 'Socialfans' || range ? '0' : '1'});
  if (range) params.set('range', range);
  return download('https://docs.google.com/spreadsheets/d/' + source + '/gviz/tq?' + params);
}

const [bio, articles, records, figures] = await Promise.all([
  sheet('Biography'), sheet('Essays'), sheet('Statistics'), sheet('Socialfans')
]);
const {STRINGS} = data('interface');
const biography = {};
for (const lang of Object.keys(routes)) {
  if (lang === 'tw') continue;
  const text = readBiography(bio, lang);
  biography[lang] = lang === 'ko' && text === STRINGS.ko.biographySheetOriginal ? STRINGS.ko.biography : text;
}

const originals = data('essays').ESSAYS;
const essays = readEssayRows(articles, originals);
const external = originals.find(e => e.id === 'lithium-hydrogen');
if (external && !essays.some(e => e.id === external.id)) essays.push(external);
const works = await readWorkRows(records, range => sheet('Statistics',range));
for (const row of works) {
  row.ID = String(row.ID).trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(row.ID)) throw new Error('成果编号无效');
}
const validated = normalizeWorks(works);
if (validated.length !== works.length) throw new Error('成果编号重复');
for (const suffix of ['CN','FR','JP','KR','DE']) {
  const missing = works.filter(row => row.Remarks_EN && !String(row['Remarks_' + suffix] || '').trim());
  if (missing.length) console.warn('缺少 Remarks_' + suffix + '，使用英文：', missing.map(row => row.ID));
}
const baseline = data('metrics.default');
const incoming = parseSheetResponse(figures,Object.keys(baseline.values));
const metrics = {...baseline.values};
for (const [key, value] of Object.entries(incoming.values)) {
  if (incoming.dates[key] >= baseline.updated) metrics[key] = value;
}

// 只比较实际发布的数据，不把查询时间、Google 响应签名等算作变化。
const snapshot = {biography, essays:sortEssays(essays), works, metrics};
// 仅发布累计数。访客表不可用时不阻塞论文等数据同步。
let counts = data('visitors').counts;
try {
  const url = 'https://dr.h-xu.com/data/visitors.json';
  const live = await fetch(url,{signal:AbortSignal.timeout(4000)});
  const prior = (await live.json()).counts;
  if (Object.entries(counts).every(([k,n])=>prior[k]>=n) &&
      Object.entries(prior).every(([k,n])=>/^[A-Z]{2}$/.test(k)&&Number.isSafeInteger(n)&&n>0)) counts=prior;
} catch { console.warn('无法获取线上访客快照，使用本地基数校验'); }
try {
  counts = readVisitorCounts(await sheet('Visitors','A2:D300'),counts);
} catch { console.warn('访客表不可用，保留已有快照'); }
snapshot.visitors=counts;
const json = JSON.stringify(snapshot);
const digest = createHash('sha256').update(json).digest('hex');
console.log('同步检查：%d 条成果、%d 篇随笔、%d 种简介。', works.length, essays.length, Object.keys(biography).length);
const output = process.argv[2];
if (!output) throw new Error('请指定同步快照路径');
let changed = true;
if (process.argv.includes('--compare')) {
  // 只以成功发布的站点为基准，上传或部署失败时下次仍会重试。
  const live = JSON.parse(await download('https://dr.h-xu.com/data/sheets-version.json?check=' + Date.now()));
  if (!/^[a-f0-9]{64}$/.test(live.digest)) throw new Error('线上版本标识无效');
  if (works.length < live.works * 0.8 || essays.length < live.essays * 0.8) {
    throw new Error('记录数量减少超过 20%，请核对表格。如为预期删除，请手动强制发布。');
  }
  changed = digest !== live.digest;
}
if (changed) writeFileSync(output, json);
console.log(changed ? '数据已准备，进入构建。' : '数据与线上一致，跳过构建和部署。');
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'changed=' + changed + '\n');
