// 只解析表格中的 JSON，不执行远端脚本。
function readTable(text) {
  const match = text.match(/^\s*\/\*O_o\*\/\s*google\.visualization\.Query\.setResponse\(([\s\S]*)\);?\s*$/);
  if (!match) throw new Error('表格响应格式不正确');
  const result = JSON.parse(match[1]);
  if (result.status !== 'ok' || !Array.isArray(result.table?.rows)) throw new Error('表格响应不可用');
  return result.table;
}

// 按稳定 ID 取整篇简介，不依赖工作表的列顺序或行号。
export function readBiography(text, locale) {
  const {cols, rows} = readTable(text);
  const fields = cols.map(col => col.label.trim());
  const id = fields.indexOf('ID');
  const row = rows.find(({c}) => String(c?.[id]?.v ?? '').trim() === 'B001');
  if (!row) throw new Error('Biography 缺少 B001');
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
const localizedRemarkColumn = /^Remarks_[A-Z]{2}$/;

// 只读取表头来定位列，允许在表格中随时插列、调整顺序。
export function sheetSelection(header, sheet, locale) {
  const suffix = workRemarkColumn(locale).slice('Remarks_'.length);
  const wanted = new Set({
    Biography: ['ID', 'Biography_EN', 'Biography_' + suffix],
    Essays: ['ID', 'Type', 'Date', 'Title_EN', 'Content_EN', 'Title_' + suffix, 'Content_' + suffix],
    Statistics: [...fields, 'Remarks', 'Remarks_EN', 'Remarks_' + suffix,
      ...(['JP','KR'].includes(suffix) ? ['Title_', 'Author_', 'Platform_'].map(key => key + suffix) : [])]
  }[sheet]);
  const ids = readTable(header).cols.filter(col => wanted.has(col.label.trim())).map(col => col.id);
  if (!ids.length || ids.some(id => !/^[A-Z]+$/.test(id))) throw new Error('表头无法识别：' + sheet);
  return 'select ' + ids.join(',');
}

const essaySlugs = {
  E001: 'leaving-the-lab',
  E002: 'light-and-photography',
  E003: 'infinite-games',
  E004: 'xiangqi-strategy',
  E005: 'lithium-hydrogen'
};
const essayTypes = {
  Journey: ['经历', 'Journey', 'Parcours', '歩み', '여정'],
  Philosophy: ['哲学', 'Philosophy', 'Philosophie', '哲学', '철학'],
  Strategy: ['战略', 'Strategy', 'Stratégie', '戦略', '전략'],
  Investment: ['投资', 'Investment', 'Investissement', '投資', '투자']
};

export function readEssayRows(text, originals, locale) {
  const {cols, rows} = readTable(text);
  const columns = new Map(cols.map((col, index) => [col.label.trim(), index]));
  const fields = ['ID', 'Type', 'Date', 'Title_EN', 'Content_EN'];
  if (fields.some(field => !columns.has(field))) throw new Error('随笔表缺少列');

  const essays = new Map();
  for (const {c} of rows) {
    const cell = key => c?.[columns.get(key)];
    const value = key => String(cell(key)?.v ?? cell(key)?.f ?? '').trim();
    const key = value('ID');
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(key)) continue;
    const rawDate = value('Date');
    // 数字型日期以两位小数保存月份，保留 2026.10 中的尾零。
    const numericDate = cell('Date')?.v;
    const date = /^\d{4}$/.test(rawDate) || typeof numericDate !== 'number'
      ? rawDate : numericDate.toFixed(2);
    const dateParts = /^(\d{4})(?:[./-](0?[1-9]|1[0-2])(?:[./-](0?[1-9]|[12]\d|3[01]))?)?$/.exec(date);
    if (!dateParts) continue;
    const [, year, month, day] = dateParts;
    const id = Object.hasOwn(essaySlugs, key) ? essaySlugs[key] : key;
    const original = originals.find(essay => essay.id === id);
    const localize = prefix => ({zh: value(prefix + '_CN'), en: value(prefix + '_EN'), fr: value(prefix + '_FR'), ja: value(prefix + '_JP'), ko: value(prefix + '_KR')});
    const withFallback = translations => {
      const fallback = translations.en || translations.zh || translations.fr;
      return Object.fromEntries(Object.entries(translations).map(([locale, entry]) => [locale, entry || fallback]));
    };
    const title = withFallback(localize('Title'));
    if (!title.en) continue;
    const type = value('Type');
    const [zh, en, fr, ja, ko] = Object.hasOwn(essayTypes, type) ? essayTypes[type] : [type, type, type, type, type];
    const contents = localize('Content');
    if (['ja', 'ko'].includes(locale) && (!localize('Title')[locale] || !contents[locale] && contents.en)) {
      console.warn('随笔 ' + key + ' 缺少 ' + (locale === 'ko' ? '韩语' : '日语') + '内容，默认使用英文。');
    }
    const url = original?.url || Object.values(contents).find(entry => /^https?:\/\/[^\s]+$/i.test(entry));
    const body = url ? undefined : Object.fromEntries(Object.entries(withFallback(contents))
      .map(([locale, entry]) => [locale, entry.split(/\r?\n+/).map(line => line.trim()).filter(Boolean)]));
    if (!url && !body.en.length) continue;
    const excerpt = original?.excerpt || (body && Object.fromEntries(Object.entries(body).map(([locale, paragraphs]) => {
      const first = paragraphs[0];
      return [locale, first.length > 150 ? first.slice(0, 150) + '…' : first];
    })));
    essays.set(id, {id, year, month, day, title, tag:type ? {zh,en,fr,ja,ko} : original?.tag || {zh,en,fr,ja,ko}, url, body, excerpt,
      svg:original?.svg, staticPage:Boolean(original?.body)});
  }
  if (!essays.size) throw new Error('随笔表没有可用条目');
  return [...essays.values()];
}

export function sortEssays(essays) {
  const date = ({year, month, day}) => Number(year) * 10000 + Number(month || 0) * 100 + Number(day || 0);
  return [...essays].sort((a, b) => date(b) - date(a));
}

export function workRemarkColumn(locale) {
  const language = locale.toLowerCase().split('-')[0];
  if (language === 'ko') return 'Remarks_KR';
  if (language === 'ja') return 'Remarks_JP';
  return 'Remarks_' + (['zh', 'tw', 'cn'].includes(language) ? 'CN' : language.toUpperCase());
}

export async function readWorkRows(text, loadRange) {
  const { cols, rows } = readTable(text);
  const names = cols.map(col => col.label.trim());
  const indices = fields.map(key => names.indexOf(key));
  if (indices.includes(-1)) throw new Error('成果表缺少列');
  const optionalFields = names.map((key, index) => [key, index])
    .filter(([key]) => /^(Title|Author|Platform)_(JP|KR)$/.test(key) || key === 'Remarks' || localizedRemarkColumn.test(key));
  const records = rows.map(({ c }) => Object.fromEntries([
    ...fields.map((key, i) => [key, c[indices[i]]?.v ?? '']),
    ...optionalFields.map(([key, index]) => [key, c[index]?.v ?? ''])
  ]));
  // 整列按数字读取时，Google 会把“2018-2019”一类区间变成空值。单独读取连续区间并按 ID 校验。
  for (let i = 0; i < records.length; i++) {
    if (!records[i].ID || records[i].Year) continue;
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

const split = value => String(value).split(/[;；]/).map(s => s.trim()).filter(Boolean);

// 表中 10E-6 表示页面标尺的 10⁻⁶；不要直接用浮点数语法解析。
export function scaleLabel(code) {
  const exponent = /^(?:10|1\.0+)E([+-]?\d+)$/i.exec(code)?.[1];
  if (!exponent) throw new Error('无法识别的尺度');
  return '10' + [...String(Number(exponent))].map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹⁻'['0123456789-'.indexOf(c)]).join('') + ' m';
}

export function normalizeWorks(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('成果表为空');
  const records = new Map();
  for (const row of rows) {
    const id = String(row.ID ?? '').trim();
    // 同届论坛的参会和评审是两项记录，严格按表中 Type 分类。
    const type = String(row.Type ?? '').trim();
    const year = String(row.Year ?? '').trim().replace(/\s*[-–]\s*/, '–');
    if (!id || !/^[A-Za-z][A-Za-z0-9_]*$/.test(type) || !/^(?:19|20)\d{2}(?:–(?:19|20)\d{2})?$/.test(year) ||
        !(row.Title_CN || row.Title_EN)) throw new Error('成果条目不完整');
    const localize = key => ({
      zh: String(row[key + '_CN'] || row[key + '_EN'] || '').trim(),
      ko: String(row[key + '_KR'] ?? '').trim() || String(row[key + '_EN'] || row[key + '_CN'] || '').trim(),
      ja: String(row[key + '_JP'] ?? '').trim() || String(row[key + '_EN'] || row[key + '_CN'] || '').trim(),
      en: String(row[key + '_EN'] || row[key + '_CN'] || '').trim()
    });
    const link = String(row.Link ?? '').trim();
    const record = {
      id, type, year, title: localize('Title'), authors: localize('Author'), platform: localize('Platform'),
      remarks: Object.fromEntries(Object.entries(row)
        .filter(([key]) => key === 'Remarks' || localizedRemarkColumn.test(key))
        .map(([key, value]) => [key, String(value ?? '').trim()])),
      scale: String(row.Scale ?? '').trim(), labels: split(row.Label),
      regions: split(String(row.Region ?? '').replaceAll('/', ';')).filter(code => /^[A-Z]{2}$/.test(code)),
      link: /^https?:\/\//i.test(link) ? link : ''
    };
    // 兼容旧表中的荣誉级别，新表按统一的米制尺度解析。
    const legacyLevel = type === 'Honor_Award' && /^(Institutional|Regional|National|International)$/.test(record.scale);
    const unscaled = type === 'Professional_Certification' && !record.scale;
    record.scaleLabel = legacyLevel || unscaled ? record.scale : scaleLabel(record.scale);
    if (records.has(id) && JSON.stringify(records.get(id)) !== JSON.stringify(record)) {
      throw new Error('同一编号对应不同成果：' + id);
    }
    records.set(id, record);
  }
  return [...records.values()].sort((a, b) => b.year.localeCompare(a.year) || b.id.localeCompare(a.id));
}

export function countWorks(works) {
  const counts = new Map();
  for (const { type } of works) counts.set(type, (counts.get(type) || 0) + 1);
  return counts;
}

// normalizeWorks 已按年份和编号倒序排列，每类第一次出现的就是最新记录。
export function latestByType(works) {
  const latest = new Map();
  for (const work of works) {
    if (!latest.has(work.type)) latest.set(work.type, work);
  }
  return [...latest.values()];
}

// 先筛选再分页。表格更新导致末页消失时，退到最后一个有效页。
export function pageOf(records, requestedPage) {
  const size = 10;
  const total = records.length;
  const pages = Math.ceil(total / size);
  const page = Math.max(1, Math.min(requestedPage, pages));
  const start = (page - 1) * size;
  return { page, pages, total, start, items: records.slice(start, start + size) };
}

export function mergeMetrics(defaults, cached, incoming) {
  const values = { ...defaults.values }, dates = {}, origins = {};
  for (const key of Object.keys(values)) {
    dates[key] = defaults.updated;
    origins[key] = 'default';
    for (const [source, origin] of [[cached, 'cache'], [incoming, 'live']]) {
      const value = source?.values?.[key], date = source?.dates?.[key];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && /^20\d\d-\d\d-\d\d$/.test(date || '') && date >= dates[key]) {
        values[key] = value;
        dates[key] = date;
        origins[key] = origin;
      }
    }
  }
  return { values, dates, origins };
}
