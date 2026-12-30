// Natural Earth 10m Populated Places：首都或地区行政中心，纬度在前。
export const capitals = {
  CN: [39.9308, 116.3863],
  DE: [52.5238, 13.3996],
  US: [38.9015, -77.0114],
  CH: [46.9167, 7.4670],
  SG: [1.2950, 103.8539],
  HK: [22.3069, 114.1831],
  CA: [45.4186, -75.7020],
  JP: [35.6870, 139.7495],
  GB: [51.5019, -0.1187],
  NL: [52.3519, 4.9147],
  FR: [48.8686, 2.3314],
  IT: [41.8979, 12.4813],
  AT: [48.2020, 16.3647],
  AU: [-35.2830, 149.1290],
  TW: [25.0358, 121.5683],
  IE: [53.3350, -6.2509],
  KR: [37.5683, 126.9978],
  SA: [24.6428, 46.7708],
  LU: [49.6117, 6.1300],
  IS: [64.1500, -21.9500],
  RU: [55.7541, 37.6136],
  TH: [13.7519, 100.5147],
  IN: [28.6000, 77.2000],
  BE: [50.8353, 4.3314],
  AR: [-34.6006, -58.3995],
  VN: [21.0353, 105.8481],
  MY: [3.1686, 101.6980],
  ES: [40.4020, -3.6853],
  GR: [37.9853, 23.7314],
  DK: [55.6805, 12.5615],
  BR: [-15.7814, -47.9180],
  BZ: [17.2520, -88.7671],
  NZ: [-41.3000, 174.7833],
  AE: [24.4667, 54.3666],
  BY: [53.9019, 27.5647],
  NO: [59.9186, 10.7480],
  SE: [59.3527, 18.0954],
  ZA: [-25.7050, 28.2275],
  EG: [30.0519, 31.2480],
  CL: [-33.4481, -70.6690],
  CZ: [50.0853, 14.4640],
  CO: [4.5984, -74.0853],
  BG: [42.6853, 23.3147],
  FI: [60.1775, 24.9322],
  GH: [5.5520, -0.2187],
  TR: [39.9292, 32.8624],
  KZ: [51.1811, 71.4278],
  UA: [50.4353, 30.5147],
  DZ: [36.7650, 3.0486],
  CY: [35.1667, 33.3666],
  IL: [31.7784, 35.2066],
  SK: [48.1500, 17.1170],
  HN: [14.1040, -87.2195],
  PT: [38.7247, -9.1468],
  MO: [22.2030, 113.5450],
  RS: [44.8206, 20.4660],
  PK: [33.7019, 73.1647],
  PL: [52.2519, 20.9981],
  BO: [-19.0410, -65.2595],
  UY: [-34.8561, -56.1730],
  HR: [45.8000, 16.0000],
  CR: [9.9370, -84.0860],
  JO: [31.9520, 35.9314],
  MX: [19.4444, -99.1329],
  LV: [56.9500, 24.1000],
  GE: [41.7270, 44.7888],
  EE: [59.4339, 24.7280],
  MN: [47.9186, 106.9147],
  HU: [47.5020, 19.0814],
  RE: [-20.8789, 55.4481],
  NG: [9.0853, 7.5314],
  AL: [41.3275, 19.8189],
  BD: [23.7250, 90.4066],
  SC: [-4.6166, 55.4500],
};

// 仅列出 800 公里范围内可从法兰克福经客运铁路抵达的国家，允许换乘。
// 未列入或无法确认的地区只显示飞行，不按直线距离推断陆路可达。
const railCountries = new Set('DE AT BE CH CZ DK FR GB HR HU IT LI LU MC NL PL SE SI SK'.split(' '));

// 距离上限（公里）、按直线距离折算的参考速度（公里/小时）。
const travelModes = [
  [2, 4.5, {ko:'도보',ja:'徒歩',zh:'走路',tw:'走路',en:'Walk',de:'Zu Fuß',fr:'À pied'}],
  [15, 15, {ko:'자전거',ja:'自転車',zh:'骑车',tw:'騎車',en:'Bike',de:'Rad',fr:'Vélo'}],
  [120, 50, {ko:'자동차',ja:'車',zh:'开车',tw:'開車',en:'Drive',de:'Auto',fr:'Voiture'}],
  [800, 100, {ko:'기차',ja:'鉄道',zh:'火车',tw:'火車',en:'Train',de:'Bahn',fr:'Train'}],
  [Infinity, 800, {ko:'항공',ja:'飛行機',zh:'飞行',tw:'飛行',en:'Flight',de:'Flug',fr:'Vol'}]
];

export function travelLabel(meters, locale, lang, code) {
  const [, speed, labels] = railCountries.has(code)
    ? travelModes.find(([limit]) => meters <= limit * 1000)
    : travelModes.at(-1);
  const seconds = meters * 3.6 / speed;
  const minutes = Math.round(seconds / 60);
  let duration;
  if (Math.round(seconds) < 60) duration = Math.max(1, Math.round(seconds))+' s';
  else if (minutes < 60) duration = minutes+' min';
  else duration = (seconds / 3600).toLocaleString(locale,{maximumFractionDigits:1})+' h';
  return labels[lang]+' '+duration;
}

export function distanceLabel(code, location, locale, lang) {
  const target = location || capitals[code];
  if (!target) return '';
  // 法兰克福东站为起点，按平均地球半径计算大圆距离。
  const [lat, lon] = target;
  const rad = Math.PI / 180;
  const origin = 50 + 6/60 + 46/3600;
  const east = 8 + 42/60 + 29/3600;
  const a = Math.sin((lat-origin)*rad/2)**2 +
    Math.cos(origin*rad)*Math.cos(lat*rad)*Math.sin((lon-east)*rad/2)**2;
  const m = 12742017.6 * Math.asin(Math.sqrt(Math.min(1,a)));
  const meters = Math.max(1, Math.round(m));
  const distance = meters < 1000 ? meters+' m'
    : (meters/1000).toLocaleString(locale,{maximumFractionDigits:meters < 15000 ? 1 : 0})+' km';
  return lang ? distance+' · '+travelLabel(meters,locale,lang,code) : distance;
}
