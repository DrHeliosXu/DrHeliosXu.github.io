// 沿用个人站的 Open-Meteo 天气代码与 amCharts 图标映射。
function iconForWeatherCode(code, isDay) {
  const daytime = Number(isDay) !== 0;
  if (code === 0) return daytime ? 'day.svg' : 'night.svg';
  if (code === 1) return daytime ? 'cloudy-day-1.svg' : 'cloudy-night-1.svg';
  if (code === 2) return daytime ? 'cloudy-day-2.svg' : 'cloudy-night-2.svg';
  if ([3, 45, 48].includes(code)) return 'cloudy.svg';
  if ([51, 53, 55, 56, 57].includes(code)) return 'rainy-1.svg';
  if ([61, 63, 66, 80].includes(code)) return 'rainy-3.svg';
  if ([65, 67, 81, 82].includes(code)) return 'rainy-5.svg';
  if ([71, 73, 77, 85].includes(code)) return 'snowy-3.svg';
  if ([75, 86].includes(code)) return 'snowy-5.svg';
  if ([95, 96, 99].includes(code)) return 'thunder.svg';
  return daytime ? 'day.svg' : 'night.svg';
}

import { capitals } from './distance.js?v=de1';

const copy = {
  ko:['연락하기','운명이 우리를 만나게 했어요','이메일','링크드인','위챗','방문자','거리','발자취'],
  ja:['連絡先','縁あって、ここに','メール','LinkedIn','WeChat','訪問者','距離','足跡'],
  zh:['联系我','世界之大，为何我们相遇','邮件','领英','微信','访客','距离','足迹'],
  tw:['聯繫我','世界之大，為何我們相遇','郵件','領英','微信','訪客','距離','足跡'],
  en:['Contact Me','Destiny Lights Our Way','Email','LinkedIn','WeChat','Visitor','Distance','Travels'],
  de:['Kontaktieren Sie mich','Das Schicksal führt uns','E-Mail','LinkedIn','WeChat','Gäste','Distanz','Reisen'],
  fr:['Contactez-moi','Le destin nous a réunis','E-mail','LinkedIn','WeChat','Visiteur','Distance','Voyages']
};
const signs = {
  ko:'염소자리 물병자리 물고기자리 양자리 황소자리 쌍둥이자리 게자리 사자자리 처녀자리 천칭자리 전갈자리 사수자리',
  ja:'山羊 水瓶 魚 牡羊 牡牛 双子 蟹 獅子 乙女 天秤 蠍 射手',
  zh:'摩羯 水瓶 双鱼 白羊 金牛 双子 巨蟹 狮子 处女 天秤 天蝎 射手',
  tw:'摩羯 水瓶 雙魚 白羊 金牛 雙子 巨蟹 獅子 處女 天秤 天蠍 射手',
  en:'Capricorn Aquarius Pisces Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius',
  de:'Steinbock Wassermann Fische Widder Stier Zwillinge Krebs Löwe Jungfrau Waage Skorpion Schütze',
  fr:'Capricorne Verseau Poissons Bélier Taureau Gémeaux Cancer Lion Vierge Balance Scorpion Sagittaire'
};
const home = {city:'Frankfurt',code:'DE',coords:[50.11,8.71],zone:'Europe/Berlin'};
let guest, selected, lang, data, zones, flag;
const places = [];
const cache = new Map();

function calendar(date) {
  const [y,m,d] = date.split('-').map(Number);
  const lunar = window.chinese_lunar_calendar.getLunar(y,m,d);
  // 当天不是节气时，回溯到最近的节气，包含跨年的情况。
  let term = lunar.solarTerm;
  for(let i=1; !term && i<=18; i++) {
    const prev = new Date(Date.UTC(y,m-1,d-i));
    term = window.chinese_lunar_calendar.getLunar(prev.getUTCFullYear(),prev.getUTCMonth()+1,prev.getUTCDate()).solarTerm;
  }
  const index = data.terms[0].findIndex(t=>t.startsWith(term));
  const sign = (m-1 + Number(d >= [20,19,21,20,21,22,23,23,23,24,23,22][m-1])) % 12;
  const signName = signs[lang].split(' ')[sign];
  if (lang === 'en' || lang === 'fr') {
    const season = data.terms[lang==='en'?1:2][index];
    return [season, signName].filter(Boolean).join(' - ');
  }
  if (lang === 'de') {
    const terms = 'Kleine Kälte|Große Kälte|Frühlingsanfang|Regenwasser|Erwachen der Insekten|Frühlingsäquinoktium|Klar und hell|Kornregen|Sommeranfang|Kleine Fülle|Ährenbildung|Sommersonnenwende|Kleine Hitze|Große Hitze|Herbstanfang|Ende der Hitze|Weißer Tau|Herbstäquinoktium|Kalter Tau|Erster Frost|Winteranfang|Kleiner Schnee|Großer Schnee|Wintersonnenwende';
    return [terms.split('|')[index], signName].filter(Boolean).join(' · ');
  }
  if (lang === 'ko') {
    const terms = '소한 대한 입춘 우수 경칩 춘분 청명 곡우 입하 소만 망종 하지 소서 대서 입추 처서 백로 추분 한로 상강 입동 소설 대설 동지';
    const dateText = '음력 ' + (lunar.isLeap ? '윤' : '') + lunar.lunarMonth + '월 ' + lunar.lunarDate + '일';
    return dateText + ' - ' + [terms.split(' ')[index], signName].filter(Boolean).join(' ');
  }
  if (lang === 'ja') {
    const terms = '小寒 大寒 立春 雨水 啓蟄 春分 清明 穀雨 立夏 小満 芒種 夏至 小暑 大暑 立秋 処暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至';
    term = terms.split(' ')[index];
  }
  const dateText = lunar.lunarYear.slice(0,2)+lunar.zodiac+'年'+lunar.dateStr.replace('冬月','十一月');
  const text = dateText+' - '+(term || '')+signName;
  return lang==='tw'?text.replace(/[马龙鸡猪闰惊蛰谷满种处]/g,c=>'馬龍雞豬閏驚蟄穀滿種處'['马龙鸡猪闰惊蛰谷满种处'.indexOf(c)]):text;
}

let mapPlace, mapTimer;
export function showMapWeather(code) {
  clearTimeout(mapTimer);
  const row = document.getElementById('mapFlag');
  row.querySelector('.ft-sky').replaceChildren();
  row.querySelector('.ft-temp').textContent = '';
  mapPlace = capitals[code] ? {row,coords:capitals[code]} : null;
  // 快速扫过地图时只请求最终停留的首都。
  if (mapPlace) mapTimer = setTimeout(()=>weather(mapPlace), 300);
}

async function weather(place) {
  if (!place.coords) return;
  const [latitude,longitude] = place.coords.map(n=>n.toFixed(1));
  const key = latitude+','+longitude;
  const params = new URLSearchParams({latitude,longitude,current:'temperature_2m,weather_code,is_day'});
  const temp = place.row.querySelector('.ft-temp');
  const isMap = place.row.id === 'mapFlag';
  const active = () => isMap ? mapPlace === place : places.includes(place);
  const sky = place.row.querySelector('.ft-sky');
  const entry = cache.get(key) || {};
  cache.set(key, entry);
  function paint(current, stale = false) {
    if (!active()) return;
    if (sky) {
      const mode = matchMedia('(prefers-reduced-motion: reduce)').matches?'static':'animated';
      const img = new Image();
      img.alt = '';
      img.src = './images/amcharts_weather_icons_1.0.0/'+mode+'/'+iconForWeatherCode(current.weather_code,current.is_day);
      sky.replaceChildren(img);
    }
    const value = Math.round(current.temperature_2m)+'°C';
    temp.textContent = (isMap ? value : '['+value+']')+(stale?' *':'');
    temp.title = stale ? new Date(entry.at).toLocaleString() : '';
  }
  if (entry.current && Date.now()-entry.at < 3600000) {
    paint(entry.current, Date.now()-entry.at >= 900000);
    if (Date.now()-entry.at < 900000) return;
  } else {
    temp.textContent = isMap ? '' : '[…]';
    temp.title = '';
  }
  async function load() {
    for (let attempt=0; attempt<2; attempt++) {
      try {
        const response = await fetch('https://api.open-meteo.com/v1/forecast?'+params,{
          referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)
        });
        if (response.status === 429) break;
        if (!response.ok) throw new Error();
        const {current} = await response.json();
        if (!Number.isFinite(current?.temperature_2m) || !Number.isFinite(current.weather_code)) throw new Error();
        entry.current = current;
        entry.at = Date.now();
        return current;
      } catch {
        if (!attempt) await new Promise(resolve=>setTimeout(resolve,900));
      }
    }
    throw new Error('天气暂不可用');
  }
  // 同城请求合并，失败时只用该城市一小时内的记录。
  try {
    entry.pending ??= load().finally(()=>{entry.pending = null;});
    paint(await entry.pending);
  } catch {
    if (!active()) return;
    if (entry.current && Date.now()-entry.at < 3600000) return paint(entry.current,true);
    sky?.replaceChildren();
    if (isMap) { temp.textContent = ''; return; }
    temp.textContent = {ko:'[날씨 정보 없음]',ja:'[天気情報なし]',zh:'[天气暂不可用]',tw:'[天氣暫不可用]',en:'[Weather unavailable]',de:'[Keine Wetterdaten]',fr:'[Météo indisponible]'}[lang];
  }
}

export function tickPlaces(now) {
  places.forEach((place,i)=>{
    const date = place.date.format(now);
    place.row.querySelector('time').textContent = place.time.format(now);
    if(place.day===date) return;
    place.day = date;
    place.row.querySelector('.ft-calendar').textContent = i && window.chinese_lunar_calendar
      ? calendar(date)
      : [{dateStyle:'long'}, {weekday:'long'}].map(options =>
          new Intl.DateTimeFormat(lang==='en'?'en-GB':document.documentElement.lang,{...options,timeZone:place.zone}).format(now)
        ).join(' - ');
  });
}

function render(i, source) {
  const row = document.getElementById(i?'weatherGuest':'weatherHome');
  let timeZone = source.zone || zones[source.code];
  try { new Intl.DateTimeFormat('en',{timeZone}); }
  catch { timeZone = zones[source.code] || 'UTC'; }
  const hour = lang==='en'||lang==='fr'||lang==='de' ? '2-digit' : 'numeric';
  const place = {...source,zone:timeZone,row,date:new Intl.DateTimeFormat('sv-SE',{timeZone}),time:new Intl.DateTimeFormat(lang==='ko'?'ko-KR':lang==='ja'?'ja-JP':lang==='de'?'de-DE':'en-US',{timeZone,hour,minute:'2-digit',second:'2-digit',hour12:lang!=='ja'&&lang!=='de'})};
  places[i] = place;
  row.querySelector('.flag-ico').innerHTML = i === 0 ? flag('EU') : source.code ? flag(source.code) : '';
  row.querySelector('h3 span:last-child').textContent = copy[lang][i];
  row.querySelectorAll('.ft-key').forEach((el,k)=>el.textContent=copy[lang][2+3*i+k]);
  row.querySelector('.ft-city').textContent = data.cities[source.city] || source.city;
  row.querySelector('.ft-temp').textContent = '';
  tickPlaces(new Date());
  weather(place);
}

export function selectCountry(code) {
  selected = code;
  if (!data) return;
  const city = code || (!guest?.coords && guest?.code);
  if(city && capitals[city]) render(1,{city:data.capitals[city],coords:capitals[city],code:city,zone:zones[city]});
  else if (city) render(1,{city:new Intl.DisplayNames(document.documentElement.lang,{type:'region'}).of(city),code:city,zone:'UTC'});
  else render(1,guest?.coords ? guest : {city:Intl.DateTimeFormat().resolvedOptions().timeZone.split('/').pop().replaceAll('_',' ')});
}
export function setVisitor(info) {
  guest = info;

  if(!selected) selectCountry('');
}
export function setLanguage(value) {
  lang = value;

  if(data) { render(0,home); selectCountry(selected); }
}
export function initPlaces(info, zoneMap, flagImage) {
  // 地理信息独立于访客计数，距离和天气使用同一份坐标。
  for (const [code, {city, coords, zone}] of Object.entries(info.regions)) {
    capitals[code] = coords;
    info.capitals[code] = city;
    zoneMap[code] = zone;
  }
  data = info;
  zones = zoneMap;
  flag = flagImage;
  setLanguage(lang);
  setInterval(()=>{ places.forEach(weather); if (mapPlace) weather(mapPlace); }, 900000);
}
