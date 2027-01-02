// 只发分类和汇总数值。当天去重标记留在本机，批次编号每次发送重新生成。
const endpoint = 'https://script.google.com/macros/s/AKfycbxFEu_X1V9r6fL8eEIfUp7K5CcvEIrbJr-ZmnxZxSEnvbhUzweDWyQjQmL010NlF4-C/exec';
const languages = {zh:'cn',tw:'zh',ja:'jp',ko:'kr',de:'de',fr:'fr',en:'en'};
const language = () => languages[document.documentElement.dataset.locale];

function source() {
  try {
    const [ts,kind] = JSON.parse(sessionStorage.getItem('pb:arrival') || '[]');
    sessionStorage.removeItem('pb:arrival');
    if (Date.now()-ts < 30000) return kind;
  } catch {}
  if (!document.referrer) return 'direct';
  const h = new URL(document.referrer).hostname;
  if (h === location.hostname) return 'internal';
  if (/(^|\.)linkedin\.com$/.test(h)) return 'linkedin';
  if (/^scholar\.google\./.test(h)) return 'scholar';
  return /(^|\.)google\./.test(h) ? 'google' : 'other';
}

export function track(visitor, transfer) {
  if (!endpoint) return;
  const pending = new Map();
  const device=matchMedia('(max-width: 820px)').matches?'mobile':'desktop';
  let lang=language(), cc='ZZ';
  function add(k,g,n=1,t=0,a=0,locale=lang) {
    const key = k+':'+g+':'+locale;
    const row = pending.get(key) || [k,g,0,0,0,cc,locale,device];
    row[2]+=n;
    row[3]+=t;
    row[4]+=a;
    pending.set(key,row);
    if (pending.size>=35 || row[2]>=30) flush();
  }
  function flush() {
    if (!pending.size) return;
    const body = JSON.stringify({v:2,id:crypto.randomUUID().replaceAll('-',''),rows:[...pending.values()]});
    pending.clear();
    fetch(endpoint,{method:'POST',body,mode:'no-cors',credentials:'omit',
      keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{});
  }
  const today = new Date().toISOString().slice(0,10);
  let unique = !transfer;
  try {
    unique = localStorage.getItem('pb:visit-day') !== today;
    localStorage.setItem('pb:visit-day',today);
  } catch {}
  visitor.then(({country})=>{
    cc=/^[A-Z]{2}$/.test(country) ? country : 'ZZ';
    for (const row of pending.values()) row[5]=cc;
    if (unique) add('country',cc);
    flush();
  });
  if (!transfer) {
    add('entry',lang);
    add('device',device);
    add('source',source());
  } else add('switch',lang,1,0,0,languages[transfer.fromLocale] || lang);
  add('language',lang);

  const sections = [...document.querySelectorAll('section.section-block,footer#contact')];
  let elapsed=performance.now(), seen=new Set(), last=performance.now(), active='', touched=last;
  try {
    const [time,ids] = JSON.parse(sessionStorage.getItem('pb:reading-time') || '[]');
    if (transfer) {elapsed+=time; seen=new Set(ids);}
    sessionStorage.removeItem('pb:reading-time');
  } catch {}
  function tick() {
    const now=performance.now(), dt=Math.min(2500,now-last);
    last=now;
    if (document.hidden || now-touched>60000) return;
    const seconds=Math.floor((elapsed+dt)/1000)-Math.floor(elapsed/1000);
    elapsed+=dt;
    if (seconds) {
      add('language',lang,0,seconds);
      if (active) add('section',active,0,seconds);
    }
    const next=language();
    if (lang!==next) {
      add('switch',next);
      lang=next;
      add('language',lang);
    }
    if (document.documentElement.hasAttribute('data-restoring')) return;
    let largest=0;
    active='';
    for (const section of sections) {
      const {top,bottom,height}=section.getBoundingClientRect();
      const visible=Math.min(innerHeight,bottom)-Math.max(0,top);
      if (visible<=0 || visible<Math.min(100,height/2)) continue;
      const id=section.id==='contact'?'footer':section.id;
      if (!seen.has(lang+':'+id)) {
        seen.add(lang+':'+id);
        add('section',id,1,0,Math.min(86400,Math.floor(elapsed/1000)));
      }
      if (visible>largest) {largest=visible;active=id;}
    }
  }
  for (const event of ['scroll','keydown','pointerdown','touchstart']) {
    addEventListener(event,()=>{touched=performance.now();},{passive:true});
  }
  document.addEventListener('click',e=>{
    const el=e.target;
    const paper=el.closest('[data-record-id]')?.dataset.recordId;
    if (/^A\d{3,4}$/.test(paper) && el.closest('.work-row:not(.expanded),a,.work-thumb button')) add('paper',paper);
    // 弹窗也有 data-eid，但关闭和阅读正文不算再次打开。
    const essay=el.closest('.essay-card[data-eid],.essay-row a[data-eid]')?.dataset.eid ||
      el.closest('.essay-row a')?.closest('article').dataset.essay;
    const essayID = {'leaving-the-lab':'E001','light-and-photography':'E002','infinite-games':'E003',
      'xiangqi-strategy':'E004','lithium-hydrogen':'E005'}[essay] || essay;
    if (/^E\d{3,4}$/.test(essayID)) add('essay',essayID);
    const a=el.closest('#contact a');
    if (a) {
      const platform=a.dataset.platform;
      add('contact',a.protocol==='mailto:'?'email':a.hostname.endsWith('linkedin.com')?'linkedin':
        ['wechat','wechat_channels','zhihu','instagram','xiaohongshu'].includes(platform)?platform:'other');
    }
    if (el.closest('#kanaBtn,#hanjaBtn')) add('switch',el.closest('#kanaBtn')?'kana':'hanja');
    if (el.closest('#chineseScriptBtn')) queueMicrotask(tick);
  },true);
  function leave() {
    try {sessionStorage.setItem('pb:reading-time',JSON.stringify([elapsed,[...seen]]));} catch {}
    flush();
  }
  document.addEventListener('visibilitychange',()=>{
    last=performance.now();
    if (document.hidden) leave();
    else {touched=last;tick();}
  });
  addEventListener('pagehide',leave);
  tick();
  setInterval(tick,1000);
  setTimeout(flush,4500);
  setInterval(flush,45000);
}
