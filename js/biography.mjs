// 在线正文和静态快照共用排版规则。只允许 Markdown 网页链接，不解释表格里的 HTML。
function escapeText(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function biographyHtml(text, convert = value => value) {
  const plain = value => escapeText(convert(value));
  return text.split(/\r?\n+/).map(line => line.trim()).filter(Boolean).map(line => {
    let html = '', start = 0;
    for (const match of line.matchAll(/\[([^\]]+)\]\(([^\s)]+)\)/g)) {
      const [token, label, href] = match;
      html += plain(line.slice(start, match.index));
      let url;
      try { url = new URL(href); } catch { /* 无效地址只保留链接文字。 */ }
      if (url && ['https:', 'http:'].includes(url.protocol)) {
        html += '<a href="' + escapeText(url.href) + '" target="_blank" rel="noopener noreferrer">' + plain(label) + '</a>';
      } else {
        html += plain(label);
      }
      start = match.index + token.length;
    }
    return '<p>' + html + plain(line.slice(start)) + '</p>';
  }).join('');
}
