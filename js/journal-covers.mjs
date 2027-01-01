// 只使用明确登记的全名或缩写，不对相似刊名进行模糊匹配。
const aliases = {
  'chemical-research': ['Chemical Research', '化学研究', '化學研究'],
  'vacuum-and-cryogenics': ['Vacuum and Cryogenics', '真空与低温', '真空與低溫'],
  'rsc-advances': ['RSC Advances', 'RSC Adv.'],
  'ecs-transactions': ['ECS Transactions', 'ECS Trans.'],
  'journal-of-power-sources': ['Journal of Power Sources', 'J. Power Sources'],
  'journal-of-the-electrochemical-society': ['Journal of the Electrochemical Society', 'J. Electrochem. Soc.'],
  'scientific-reports': ['Scientific Reports', 'Sci. Rep.'],
  'acs-applied-energy-materials': ['ACS Applied Energy Materials', 'ACS Appl. Energy Mater.']
};

function key(name) {
  return name.normalize('NFKC').toLowerCase()
    .replace(/\(\s*(?:if\b|jcr\b|impact factor\b|影响因子|影響因子)[^)]*\)/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

const covers = new Map(Object.entries(aliases).flatMap(([slug, names]) =>
  names.map(name => [key(name), 'journals/' + slug])));

export function workPhotos(work, files) {
  let first = work.id;
  if (!files[first] && work.type === 'Academic_Article') {
    first = covers.get(key(work.platform.en || work.platform.zh || ''));
  }
  // 第二张始终属于本篇论文，不能沿用公共封面的来源论文。
  return [first, work.id + '-2'].filter(id => id && Object.hasOwn(files, id));
}
