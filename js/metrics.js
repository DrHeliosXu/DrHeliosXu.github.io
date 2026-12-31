const localizedRemarkColumn = /^Remarks_[A-Z]{2}$/;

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
      de: String(row[key + '_DE'] ?? '').trim() || String(row[key + '_EN'] || row[key + '_CN'] || '').trim(),
      ko: String(row[key + '_KR'] ?? '').trim() || String(row[key + '_EN'] || row[key + '_CN'] || '').trim(),
      ja: String(row[key + '_JP'] ?? '').trim() || String(row[key + '_EN'] || row[key + '_CN'] || '').trim(),
      en: String(row[key + '_EN'] || row[key + '_CN'] || '').trim()
    });
    const link = String(row.Link ?? '').trim();
    // 空白表示未统计；明确填入的零次引用仍要显示。
    const count = String(row.Citations ?? '').trim();
    const record = {
      citations: ['Academic_Article', 'Patent'].includes(type) && /^\d+$/.test(count) && Number.isSafeInteger(Number(count)) ? Number(count) : null,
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
