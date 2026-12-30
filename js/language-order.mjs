// 菜单和静态页共用顺序。只排列已有语言，不为尚未发布的版本生成入口。
export const routes = {de:'/de/', en:'/en/', zh:'/cn/', tw:'/zh/', fr:'/fr/', ja:'/jp/', ko:'/kr/'};
export const aliases = {de:'de', en:'en', fr:'fr', jp:'ja', ja:'ja', kr:'ko', ko:'ko', cn:'zh', zh:'zh', tw:'tw', 'zh-hans':'zh', 'zh-hant':'tw'};
const unLanguages = ['zh', 'en', 'fr', 'es', 'ru', 'ar'];
// 顺序用于无匹配浏览器语言的访客。未上线的语言不会生成菜单项或跳转目标。
const regional = {
  CH:['de','fr','it'], BE:['nl','fr','de'], LU:['lb','fr','de'], CA:['en','fr'],
  HK:['tw','en'], MO:['tw','pt'], TW:['tw'], CN:['zh'], SG:['en','zh','ms','ta'],
  MY:['ms','en','zh'], US:['en','es'], ES:['es','ca'], ZA:['en','zu','xh','af'],
  CM:['fr','en'], RW:['rw','en','fr'], MU:['en','fr'], SC:['en','fr'], VU:['en','fr'],
  HT:['ht','fr'], MG:['mg','fr'], MA:['ar','fr'], TN:['ar','fr'], DZ:['ar','fr'],
  IN:['hi','en'], PK:['ur','en'], PH:['fil','en'], IE:['en','ga'], FI:['fi','sv']
};
const regionsByLanguage = {
  ja:'JP', ko:'KR KP', de:'DE AT LI', it:'IT SM VA', pt:'PT BR', th:'TH',
  fr:'FR MC GP MQ GF RE YT PM MF BL PF NC WF BJ BF BI CD CF CG CI DJ GA GN KM ML NE SN TD TG',
  en:'GB AU NZ NG GH KE UG TZ ZM ZW BW NA MW LR SL GM SS SZ LS MT JM TT BS BB BZ GY AG DM GD KN LC VC FJ PG SB WS TO KI FM MH PW TV NR BM GI GU IM JE GG KY VG VI',
  es:'MX AR CL CO PE UY PY EC BO VE CR CU PA DO PR GT HN SV NI GQ', ru:'RU BY KZ KG',
  ar:'SA AE QA KW BH OM YE IQ JO LB SY EG LY SD PS MR'
};
for (const [language, codes] of Object.entries(regionsByLanguage)) {
  for (const code of codes.split(' ')) regional[code] = [language];
}

export function browserLocale(preferences) {
  for (const tag of preferences) {
    const [base, variant] = tag.toLowerCase().split(/[-_]/);
    if (base === 'zh') return ['hant','tw','hk','mo'].includes(variant) ? 'tw' : 'zh';
    if (base !== 'tw' && Object.hasOwn(routes, base)) return base;
  }
}

export function preferredLocale(browser) {
  return browserLocale([browser.language, ...(browser.languages || [])].filter(Boolean));
}

function localLanguages(country) {
  return (regional[country] || []).filter(key => Object.hasOwn(routes, key));
}

export function defaultLocale(country) {
  return localLanguages(country)[0] || 'en';
}

export function suggestedLanguages(current, browser, country) {
  const local = localLanguages(country);
  const choices = [current, browser, 'en', ...(local.length ? local : unLanguages)];
  return new Set(choices.filter(key => Object.hasOwn(routes, key)).map(key => key === 'tw' ? 'zh' : key));
}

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
