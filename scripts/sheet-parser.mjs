// 只解析表格中的 JSON，不执行远端脚本。
function readTable(text) {
  if (typeof text !== 'string') {
    const {fields,rows}=text;
    if (!Array.isArray(fields)||!Array.isArray(rows)||!rows.length||
        new Set(fields).size!==fields.length||fields.some(k=>typeof k!=='string')||
        rows.some(r=>!Array.isArray(r)||r.length!==fields.length))
      throw Error('站点快照列或行无效');
    return {cols:fields.map(label=>({label})),rows:rows.map(r=>({c:r.map(v=>({v}))}))};
  }
  const match = text.match(/^\s*\/\*O_o\*\/\s*google\.visualization\.Query\.setResponse\(([\s\S]*)\);?\s*$/);
  if (!match) throw new Error('表格响应格式不正确');
  const result = JSON.parse(match[1]);
  if (result.status !== 'ok' || !Array.isArray(result.table?.rows)) throw new Error('表格响应不可用');
  return result.table;
}

export function readVisitorCounts(text, baseline) {
  const counts = {};
  for (const {c} of readTable(text).rows) {
    const code = c[0]?.v, count = c[3]?.v;
    if (!code && !count) continue;
    if (!/^[A-Z]{2}$/.test(code) || counts[code] || !Number.isSafeInteger(count) || count < 1)
      throw Error('访客数据无效');
    counts[code] = count;
  }
  if (!Object.entries(baseline).every(([k,n])=>counts[k]>=n)) throw Error('访客统计不完整');
  return counts;
}

// 按稳定 ID 取整篇简介，不依赖工作表的列顺序或行号。
export function readBiography(text, locale) {
  const {cols, rows} = readTable(text);
  const fields = cols.map(col => col.label.trim());
  const id = fields.indexOf('ID');
  const matches = rows.filter(({c}) => String(c?.[id]?.v ?? '').trim() === 'B001');
  if (matches.length !== 1) throw new Error('Biography 缺少 B001 或编号重复');
  const [row] = matches;
  const value = field => String(row.c[fields.indexOf(field)]?.v ?? '').trim();
  const suffix = {zh:'CN', tw:'CN', ja:'JP', ko:'KR'}[locale] || locale.toUpperCase();
  const field = 'Biography_' + suffix;
  const biography = value(field);
  if (biography) return biography;
  const english = value('Biography_EN');
  if (!english) throw new Error('Biography 缺少可用正文');
  console.warn('B001 缺少 ' + field + '，默认使用 Biography_EN。');
  return english;
}

// 表格尾部可能有空列；按日期倒序逐项查找最近的非空数值。
export function parseSheetResponse(text, allowedKeys) {
  if(typeof text!=='string'){
    const values={},dates={};
    for(const key of allowedKeys){
      if(!Object.hasOwn(text,key))continue;
      const {date,value}=text[key];
      if(!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(value)||value<0)
        throw Error('无效的站点指标：'+key);
      values[key]=value;
      dates[key]=date;
    }
    if(!Object.keys(values).length)throw Error('表格没有可用指标');
    return {values,dates};
  }
  const [header, ...rows] = readTable(text).rows;
  const columns = (header?.c || []).map((cell, index) => {
    const label = String(cell?.f ?? cell?.v ?? '');
    const date = label.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    return date ? { index, date: `${date[1]}-${date[2].padStart(2, '0')}-${date[3].padStart(2, '0')}` } : null;
  }).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));
  if (!columns.length) throw new Error('表格没有可识别的日期列');
  const values = {}, dates = {};
  for (const row of rows) {
    const key = row.c?.[0]?.v;
    if (!allowedKeys.includes(key)) continue;
    for (const column of columns) {
      const value = row.c?.[column.index]?.v;
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        values[key] = value;
        dates[key] = column.date;
        break;
      }
    }
  }
  if (!Object.keys(values).length) throw new Error('表格没有可用指标');
  return { values, dates };
}

const fields = ['ID', 'Type', 'Year', 'Title_CN', 'Title_EN', 'Author_CN', 'Author_EN',
  'Platform_CN', 'Platform_EN', 'Scale', 'Label', 'Region', 'Link'];
const essaySlugs = {
  E001: 'leaving-the-lab',
  E002: 'light-and-photography',
  E003: 'infinite-games',
  E004: 'xiangqi-strategy',
  E005: 'lithium-hydrogen'
};
const essayTypes = {
  Journey: ['经历', 'Journey', 'Parcours', '歩み', '여정', 'Werdegang'],
  Philosophy: ['哲学', 'Philosophy', 'Philosophie', '哲学', '철학', 'Philosophie'],
  Strategy: ['战略', 'Strategy', 'Stratégie', '戦略', '전략', 'Strategie'],
  Investment: ['投资', 'Investment', 'Investissement', '投資', '투자', 'Investitionen']
};

export function readEssayRows(text, originals) {
  const {cols, rows} = readTable(text);
  const columns = new Map(cols.map((col, index) => [col.label.trim(), index]));
  const fields = ['ID', 'Type', 'Date', 'Title_EN', 'Content_EN'];
  if (fields.some(field => !columns.has(field))) throw new Error('随笔表缺少列');

  const essays = new Map();
  for (const {c} of rows) {
    const cell = key => c?.[columns.get(key)];
    const value = key => String(cell(key)?.v ?? cell(key)?.f ?? '').trim();
    const key = value('ID');
    if (!key && !c.some(cell => String(cell?.v ?? '').trim())) continue;
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(key)) throw new Error('随笔编号无效');
    const rawDate = value('Date');
    // 数字型日期以两位小数保存月份，保留 2026.10 中的尾零。
    const numericDate = cell('Date')?.v;
    const date = /^\d{4}$/.test(rawDate) || typeof numericDate !== 'number'
      ? rawDate : numericDate.toFixed(2);
    const dateParts = /^(\d{4})(?:[./-](0?[1-9]|1[0-2])(?:[./-](0?[1-9]|[12]\d|3[01]))?)?$/.exec(date);
    if (!dateParts) throw new Error(key + ' 随笔日期无效');
    const [, year, month, day] = dateParts;
    const id = Object.hasOwn(essaySlugs, key) ? essaySlugs[key] : key;
    const original = originals.find(essay => essay.id === id);
    const localize = prefix => ({zh: value(prefix + '_CN'), en: value(prefix + '_EN'), fr: value(prefix + '_FR'), ja: value(prefix + '_JP'), ko: value(prefix + '_KR'), de: value(prefix + '_DE')});
    const withFallback = translations => {
      const fallback = translations.en || translations.zh || translations.fr;
      return Object.fromEntries(Object.entries(translations).map(([locale, entry]) => [locale, entry || fallback]));
    };
    const titles = localize('Title');
    const title = withFallback(titles);
    if (!title.en || essays.has(id)) throw new Error(key + ' 缺少标题或编号重复');
    const type = value('Type');
    const [zh, en, fr, ja, ko, de] = Object.hasOwn(essayTypes, type) ? essayTypes[type] : [type, type, type, type, type, type];
    const contents = localize('Content');
    for (const locale of ['zh','fr','ja','ko','de']) {
      if (!titles[locale] || (!contents[locale] && contents.en && !original?.url)) {
        console.warn('随笔 ' + key + ' 缺少 ' + locale + ' 翻译，使用回退内容。');
      }
    }
    if (original?.title.koSheetOriginal && title.ko === original.title.koSheetOriginal) title.ko = original.title.ko;
    const url = Object.values(contents).find(entry => /^https?:\/\/[^\s]+$/i.test(entry)) || original?.url;
    const body = url ? undefined : Object.fromEntries(Object.entries(withFallback(contents))
      .map(([locale, entry]) => [locale, entry.split(/\r?\n+/).map(line => line.trim()).filter(Boolean)]));
    if (!url && !body.en.length) throw new Error(key + ' 缺少随笔正文');
    const excerpt = body ? Object.fromEntries(Object.entries(body).map(([locale, paragraphs]) => {
      if (original?.excerpt?.[locale] && locale !== 'de') return [locale, original.excerpt[locale]];
      const first = paragraphs[0];
      return [locale, first.length > 150 ? first.slice(0, 150) + '…' : first];
    })) : original?.excerpt;
    essays.set(id, {id, year, month, day, title, tag:type ? {zh,en,fr,ja,ko,de} : original?.tag || {zh,en,fr,ja,ko,de}, url, body, excerpt,
      svg:original?.svg});
  }
  if (!essays.size) throw new Error('随笔表没有可用条目');
  return [...essays.values()];
}

export async function readWorkRows(text, loadRange) {
  const { cols, rows } = readTable(text);
  const names = cols.map(col => col.label.trim());
  const indices = fields.map(key => names.indexOf(key));
  if (indices.includes(-1)) throw new Error('成果表缺少列');
  const optionalFields = names.map((key, index) => [key, index])
    .filter(([key]) => key === 'Citations' || /^(Title|Author|Platform)_(JP|KR|DE)$/.test(key) || key === 'Remarks' || /^Remarks_(CN|EN|FR|JP|KR|DE)$/.test(key));
  const records = rows.map(({ c }) => Object.fromEntries([
    ...fields.map((key, i) => [key, c[indices[i]]?.v ?? '']),
    ...optionalFields.map(([key, index]) => [key, c[index]?.v ?? ''])
  ]));
  // 整列按数字读取时，Google 会把“2018-2019”一类区间变成空值。单独读取连续区间并按 ID 校验。
  for (let i = 0; i < records.length; i++) {
    if (!records[i].ID || records[i].Year) continue;
    if(!loadRange)throw Error('成果缺少年份：'+records[i].ID);
    const first = i;
    while (records[i + 1]?.ID && !records[i + 1].Year) i++;
    const [left, right] = [cols[names.indexOf('ID')].id, cols[names.indexOf('Year')].id]
      .sort((a,b) => a.length - b.length || a.localeCompare(b));
    const block = readTable(await loadRange(left + (first + 2) + ':' + right + (i + 2)));
    const idIndex = left === cols[names.indexOf('ID')].id ? 0 : block.cols.length - 1;
    const yearIndex = block.cols.length - 1 - idIndex;
    block.rows.forEach(({c}, offset) => {
      const record = records[first + offset];
      if (record.ID !== c[idIndex]?.v) throw new Error('成果表行号已变化');
      record.Year = c[yearIndex]?.v;
    });
  }
  return records.filter(row => Object.values(row).some(value => String(value).trim()));
}
