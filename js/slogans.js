// 沿用旧站 user_ip_cn.js 的地区口号，按 IPinfo 的地区名查找。
export const slogans = {
  "Beijing": { name: "北京", zh: "北境长城，京华盛世！" },
  "Tianjin": { name: "天津", zh: "天天乐道，津津有味！" },
  "Hebei": { name: "河北", zh: "这么近，那么美，周末到河北！" },
  "Shanxi": { name: "山西", zh: "华夏古文明，山西好风光！" },
  "Inner Mongolia": { name: "内蒙古", zh: "祖国正北方，亮丽内蒙古！" },
  "Liaoning": { name: "辽宁", zh: "山海有情，天辽地宁！" },
  "Jilin": { name: "吉林", zh: "白山松水，吉祥吉林！" },
  "Heilongjiang": { name: "黑龙江", zh: "北国好风光，尽在黑龙江！" },
  "Shanghai": { name: "上海", zh: "上善若水，海纳百川！" },
  "Jiangsu": { name: "江苏", zh: "水韵江苏，风华天下！" },
  "Zhejiang": { name: "浙江", zh: "诗画江南，活力浙江！" },
  "Anhui": { name: "安徽", zh: "美好安徽，迎客天下！" },
  "Fujian": { name: "福建", zh: "福来福往，自由自在！" },
  "Jiangxi": { name: "江西", zh: "江西风景独好！" },
  "Shandong": { name: "山东", zh: "好客山东，文景盛地！" },
  "Henan": { name: "河南", zh: "中原沃土，风华河南！" },
  "Hubei": { name: "湖北", zh: "知音湖北，遇见无处不在！" },
  "Hunan": { name: "湖南", zh: "三湘四水，相约湖南！" },
  "Guangdong": { name: "广东", zh: "粤见山海，不负热爱！" },
  "Guangxi": { name: "广西", zh: "秀甲天下，壮美广西！" },
  "Hainan": { name: "海南", zh: "阳光海南，度假天堂！" },
  "Chongqing": { name: "重庆", zh: "雄奇山水，新韵重庆！" },
  "Sichuan": { name: "四川", zh: "锦绣天府，安逸四川！" },
  "Guizhou": { name: "贵州", zh: "走遍大地神州，醉美多彩贵州！" },
  "Yunnan": { name: "云南", zh: "彩云之南，世界花园！" },
  "Shaanxi": { name: "陕西", zh: "山水人文，大美陕西！" },
  "Gansu": { name: "甘肃", zh: "交响丝路，如意甘肃！" },
  "Qinghai": { name: "青海", zh: "大美青海，欢迎天下！" },
  "Ningxia": { name: "宁夏", zh: "塞上江南，晴彩宁夏！" },
  "Xinjiang": { name: "新疆", zh: "新疆是个好地方！" },
  "Tibet": { name: "西藏", zh: "世界屋脊，神奇西藏！" },
  "Hong Kong": { name: "香港", zh: "东方之珠，香江盛港！" },
  "Macao": { name: "澳门", zh: "濠江风情，魅力澳门！" },
  "Taiwan": { name: "台湾", zh: "让世界看见台湾！" },
};

export function visitorSlogan(country, region, lang) {
  if (lang !== 'zh' && lang !== 'tw') return '';
  const key = country === 'CN' ? region : {HK:'Hong Kong', MO:'Macao', TW:'Taiwan'}[country];
  if (!key) return '';
  const name = key.trim().replace(/ (Province|Municipality|Autonomous Region)$/i, '').replace(/省|市$/, '').replace(/^Macau$/, 'Macao');
  return (slogans[name] || Object.values(slogans).find(item => item.name === name))?.[lang] || '';
}
