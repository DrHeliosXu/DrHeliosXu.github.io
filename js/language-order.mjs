// 菜单和静态页共用顺序。只排列已有语言，不为尚未发布的版本生成入口。
const first = ['zh', 'tw', 'ja', 'ko', 'th'];
const alphabet = new Intl.Collator('en', { sensitivity: 'base' });
// 按字形而非读音归位，例如 Русский 排在 P，Н 排在 H，И 排在 N。
const lookalikes = {
  А:'A', В:'B', С:'C', Е:'E', Ё:'E', Н:'H', І:'I', Ј:'J', К:'K', М:'M',
  И:'N', Й:'N', О:'O', Р:'P', Я:'R', Ѕ:'S', Т:'T', Х:'X', У:'Y'
};

// 仅合并下拉菜单，不影响独立的简繁网址和随笔页链接。
export function menuLanguages(meta, chinese) {
  return orderedLanguages(meta).filter(([key]) => key !== 'zh' && key !== 'tw' || key === chinese)
    .map(([key, item]) => [key, key === chinese ? {...item, label:'中文'} : item]);
}

export function orderedLanguages(meta) {
  const group = key => {
    const position = first.indexOf(key);
    if (position !== -1) return position;
    return key === 'ar' ? first.length + 1 : first.length;
  };
  const sortKey = item => (item.sortKey || item.label).toUpperCase()
    .replace(/\p{Script=Cyrillic}/gu, letter => lookalikes[letter] || letter);
  return Object.entries(meta).sort(([a, left], [b, right]) =>
    group(a) - group(b) || alphabet.compare(sortKey(left), sortKey(right))
  );
}
