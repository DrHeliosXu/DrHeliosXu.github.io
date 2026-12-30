// 仅在根入口需要定位选语时，临时交给下一页，读取后立即移除；不保存 IP。
const handoff = 'pb:entry-region';
export async function locateEntry() {
  const result = await locateVisitor(900);
  try {
    sessionStorage.setItem(handoff, JSON.stringify({at:Date.now(), result}));
  } catch { /* 隐私模式下由目标页独立定位。 */ }
  return result.country;
}

export function pageVisitor() {
  try {
    const saved = sessionStorage.getItem(handoff);
    if (saved) {
      sessionStorage.removeItem(handoff);
      const {at,result} = JSON.parse(saved);
      if (Date.now() - at < 10000 && result?.country) return Promise.resolve(result);
    }
  } catch { /* 不依赖会话存储。 */ }
  return locateVisitor();
}

async function locateVisitor(timeout = 3500) {
  const preview = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  if (!preview && location.protocol !== 'https:') return {};
  const options = {cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer'};
  try {
    const res = await fetch('https://ipinfo.io/json?token=228a7bb192c4fc', {...options, signal:AbortSignal.timeout(timeout)});
    if (!res.ok) throw new Error();
    const info = await res.json();
    const country = info.country;
    if (typeof country !== 'string' || !/^[A-Z]{2}$/.test(country) || country === 'XX') throw new Error();
    const coords = typeof info.loc === 'string' ? info.loc.split(',') : [];
    return {
      country,
      city: typeof info.city === 'string' ? info.city.trim() : '',
      zone: typeof info.timezone === 'string' ? info.timezone : '',
      province: typeof info.region === 'string' ? info.region : '',
      coords: coords.length === 2 && coords.every((s,i)=>s.trim() && Math.abs(Number(s)) <= (i ? 180 : 90))
        ? coords.map(Number) : undefined
    };
  } catch {
    const trace = preview ? 'https://www.cloudflare.com/cdn-cgi/trace' : '/cdn-cgi/trace';
    try {
      const res = await fetch(trace, {...options, signal:AbortSignal.timeout(600)});
      if (res.ok) return {country:(await res.text()).match(/^loc=([A-Z]{2})$/m)?.[1]};
    } catch { /* 定位不可用时使用默认语言和全球统计。 */ }
    return {};
  }
}
