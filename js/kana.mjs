// 优先使用上下文读音；拼接出来的标签按最长词匹配。
export function kanaConverter(words, contextual = {}) {
  const max = Math.max(...Object.keys(words).map(key => key.length));
  return text => text.replace(/[\p{Script=Han}々ぁ-ゖ]+/gu, part => {
    if (contextual[part]) return contextual[part];
    let result = '';
    for (let i=0; i<part.length;) {
      let end = Math.min(i+max,part.length);
      while (end>i+1 && !words[part.slice(i,end)]) end--;
      const word = part.slice(i,end);
      result += words[word] || word;
      i = end;
    }
    return result;
  });
}
