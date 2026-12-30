import {mkdirSync, writeFileSync} from 'node:fs';
import {routes} from '../js/language-order.mjs';

// 仅裁剪翻译字段，保留图片、模型参数、来源等公共数据和完整的菜单元数据。
function select(value, lang, traditional) {
  if (Array.isArray(value)) return value.map(item => select(item, lang, traditional));
  if (!value || typeof value !== 'object') return value;
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === 'LANG_META') result[key] = item;
    else if (Object.hasOwn(routes, key)) {
      if (key === lang) result[key] = item;
      else if (key === 'zh' && lang === 'tw' && !Object.hasOwn(value, 'tw')) {
        result.tw = JSON.parse(traditional(JSON.stringify(item)));
      }
    } else if (key !== 'koSheetOriginal' || lang === 'ko') {
      result[key] = select(item, lang, traditional);
    }
  }
  return result;
}

function localPlaces(footer, regions, lang) {
  const index = {zh:0,tw:1,fr:2}[lang];
  const names = lang === 'de' ? footer.citiesDE : lang === 'ja' ? footer.citiesJA : lang === 'ko' ? footer.citiesKO :
    Object.fromEntries(Object.entries(footer.cities).map(([city, labels]) => [city, labels[index]]));
  const places = {};
  for (const [code, {city, coords, zone, labels}] of Object.entries(regions)) {
    names[city] ??= labels[index];
    places[code] = {city, coords, zone};
  }
  const terms = [footer.terms[0]];
  if (lang === 'en') terms[1] = footer.terms[1];
  if (lang === 'fr') terms[2] = footer.terms[2];
  return {cities:names, capitals:footer.capitals, terms, regions:places};
}

export function buildLocalePacks(data, traditional) {
  const content = Object.assign({}, ...['interface','research','career','works','essays'].map(data));
  const hero = data('hero'), footer = data('footer'), regions = data('visitor-regions');
  const backup = data('works.default');
  // 纵深只需要引用记录的年份和链接，不必下载整个成果备份。
  const cited = new Set(content.FIELD_STORIES.flatMap(story =>
    story.sides.flatMap(side => (side.links || []).map(ref => ref.id))));
  content.CITATIONS = Object.fromEntries(backup.filter(row => cited.has(row.ID))
    .map(({ID,Year,Link}) => [ID, {ID,Year,Link}]));
  for (const [lang, route] of Object.entries(routes)) {
    const dir = '_site/data/locales' + route;
    mkdirSync(dir, {recursive:true});
    const save = (name, value) => writeFileSync(dir + name + '.json', JSON.stringify(value));
    const body = select(content,lang,traditional);
    if (lang === 'tw') body.STRINGS.tw.works_lead = body.STRINGS.tw.works_lead.replace('采用', '採用');
    save('hero', select(hero,lang,traditional));
    save('content', body);
    save('places', localPlaces(footer,regions,lang));
    // 保留中英文跨语言检索字段，以及当前语言的译文和英文回退。
    const suffix = {zh:'CN',tw:'CN',ja:'JP',ko:'KR'}[lang] || lang.toUpperCase();
    save('works', backup.map(row => Object.fromEntries(Object.entries(row).filter(([key]) => {
      const field = /^(Title|Author|Platform|Remarks)_([A-Z]{2})$/.exec(key);
      return !field || field[2] === suffix || field[2] === 'EN' || field[1] !== 'Remarks' && field[2] === 'CN';
    }))));
  }
}
