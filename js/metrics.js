// 只解析表格中的 JSON，不执行远端脚本。
function readTable(text) {
  const match = text.match(/^\s*\/\*O_o\*\/\s*google\.visualization\.Query\.setResponse\(([\s\S]*)\);?\s*$/);
  if (!match) throw new Error('表格响应格式不正确');
  const result = JSON.parse(match[1]);
  if (result.status !== 'ok' || !Array.isArray(result.table?.rows)) throw new Error('表格响应不可用');
  return result.table;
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

export async function readWorkRows(text, loadRange) {
  const { cols, rows } = readTable(text);
  const names = cols.map(col => col.label.trim());
  const indices = fields.map(key => names.indexOf(key));
  if (indices.includes(-1)) throw new Error('成果表缺少列');
  const remarksIndex = names.indexOf('Remarks');
  const records = rows.map(({ c }) => ({
    ...Object.fromEntries(fields.map((key, i) => [key, c[indices[i]]?.v ?? ''])),
    Remarks: c[remarksIndex]?.v ?? ''
  }));
  // 整列按数字读取时，Google 会把“2018-2019”一类区间变成空值。单独读取连续区间并按 ID 校验。
  for (let i = 0; i < records.length; i++) {
    if (!records[i].ID || records[i].Year) continue;
    const first = i;
    while (records[i + 1]?.ID && !records[i + 1].Year) i++;
    const lastColumn = cols[Math.max(...indices)].id;
    const block = readTable(await loadRange('A' + (first + 2) + ':' + lastColumn + (i + 2)));
    block.rows.forEach(({c}, offset) => {
      const record = records[first + offset];
      if (record.ID !== c[names.indexOf('ID')]?.v) throw new Error('成果表行号已变化');
      record.Year = c[names.indexOf('Year')]?.v;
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
      en: String(row[key + '_EN'] || row[key + '_CN'] || '').trim()
    });
    const link = String(row.Link ?? '').trim();
    const record = {
      id, type, year, title: localize('Title'), authors: localize('Author'), platform: localize('Platform'),
      remarks: String(row.Remarks ?? '').trim(),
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
