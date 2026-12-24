// 以访客当地的公历日为准。用 UTC 中午表示日历日期，避免夏令时影响跨日计算。
const lunar = typeof Intl.DateTimeFormat.prototype.formatToParts === 'function'
  ? new Intl.DateTimeFormat('en-u-ca-chinese', {month:'numeric',day:'numeric',timeZone:'UTC'}) : null;

function lunarKey(day) {
  if (lunar?.resolvedOptions().calendar !== 'chinese') return '';
  const parts = lunar.formatToParts(day);
  // 闰月含有 bis 等标记，不能用 parseInt 把它当作正常月份。
  return ['month','day'].map(type => Number(parts.find(p => p.type === type)?.value)).join('-');
}

// 公历复活节（Meeus/Jones/Butcher）。
function easter(year) {
  const floor = Math.floor;
  const a = year % 19, b = floor(year/100), c = year % 100;
  const f = floor((b+8)/25);
  const h = (19*a+b-floor(b/4)-floor((b-f+1)/3)+15)%30;
  const l = (32+2*(b%4)+2*floor(c/4)-h-c%4)%7;
  const n = h+l-7*floor((a+11*h+22*l)/451)+114;
  return Date.UTC(year,floor(n/31)-1,n%31+1,12);
}

const fixed = {
  '1-1':'newYear','1-6':'epiphany','2-14':'valentine','3-8':'women',
  '5-1':'labour','5-4':'youth','6-1':'children','6-21':'music',
  '7-14':'france','8-1':'swiss','9-10':'teachers','10-1':'china',
  '10-3':'germany','12-6':'nicholas','12-24':'eve','12-25':'christmas','12-31':'yearEnd'
};
const traditional = {
  '1-1':'spring','1-15':'lantern','5-5':'dragon','7-7':'qixi',
  '8-15':'moon','9-9':'doubleNine','12-8':'laba'
};

export function holidayKeys(date) {
  const y = date.getFullYear(), m = date.getMonth(), d = date.getDate();
  const day = Date.UTC(y,m,d,12);
  const offset = (day-easter(y))/86400000;
  const movable = {0:'easter',39:'ascension',49:'pentecost'}[offset];
  const chinese = lunarKey(day+86400000)==='1-1' ? 'reunion' : traditional[lunarKey(day)];
  return [chinese, fixed[(m+1)+'-'+d], movable].filter(Boolean);
}
