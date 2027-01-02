// 国家累计和自愿开启的会话轨迹独立发送，不发送 IP 或搜索内容。
const endpoint = 'https://script.google.com/macros/s/AKfycbxFEu_X1V9r6fL8eEIfUp7K5CcvEIrbJr-ZmnxZxSEnvbhUzweDWyQjQmL010NlF4-C/exec';
const languages = {zh:'cn',tw:'zh',ja:'jp',ko:'kr',de:'de',fr:'fr',en:'en'};
const language = () => languages[document.documentElement.dataset.locale];

const key='pb:session-v3', choice='pb:trace-choice';
const labels={
 cn:['访问统计','允许把本次访问的时间、城市和地区、浏览器语言、设备、活跃时长与点击轨迹写入持链接者可查看的 Google 表格吗？','允许','拒绝'],
 zh:['訪問統計','允許把本次訪問的時間、城市與地區、瀏覽器語言、裝置、活躍時間和點擊軌跡寫入持連結者可查看的 Google 試算表嗎？','允許','拒絕'],
 en:['Visit analytics','Share visit time, city, region, browser language, device, active time and clicks in a Google Sheet visible to anyone with the link?','Allow','Decline'],
 de:['Besuchsstatistik','Besuchszeit, Ort, Region, Browsersprache, Gerät, aktive Zeit und Klicks in einer Google-Tabelle für alle mit Link freigeben?','Zulassen','Ablehnen'],
 fr:['Statistiques','Partager heure, ville, région, langue du navigateur, appareil, durée active et clics dans une feuille Google accessible à toute personne ayant le lien ?','Accepter','Refuser'],
 jp:['アクセス解析','訪問日時、都市・地域、ブラウザー言語、端末、利用時間、クリック履歴をリンクを知る人が閲覧できる Google スプレッドシートに記録しますか？','許可','拒否'],
 kr:['방문 통계','방문 시각, 도시와 지역, 브라우저 언어, 기기, 이용 시간과 클릭 내역을 링크가 있는 누구나 볼 수 있는 Google 시트에 기록할까요?','허용','거절']
};

export function client({userAgent:ua='',maxTouchPoints:touch=0}) {
  if (/iPad|Tablet|Silk|PlayBook/i.test(ua)||(/Macintosh/.test(ua)&&touch>1)||
    (/Android/i.test(ua)&&!/Mobile/i.test(ua))) return 'T';
  if (/Mobile|iPhone|iPod/i.test(ua)) return 'M';
  return /Windows|Macintosh|Linux|CrOS/.test(ua)?'D':'U';
}
export function record(s,lang,action) {
  const end=Math.floor(s.ms/1000);
  let segment=s.parts.at(-1);
  if(segment?.lang!==lang) {
    segment={lang,end,events:[],seen:[]};
    s.parts.push(segment);
  }
  segment.end=end;
  if(!action)return;
  const last=segment.events.at(-1);
  if(last?.action===action) last.count++;
  else segment.events.push({time:end,action,count:1});
}
export function encode(s,cc,device){
  return s.parts.map(p=>[cc+'-'+p.lang+'-'+device,p.end+'s',...p.events.map(
    e=>e.time+':'+e.action+(e.count>1?'×'+e.count:''))].join('/')).join(' | ');
}
const essayIDs={'leaving-the-lab':'E001','light-and-photography':'E002','infinite-games':'E003',
  'xiangqi-strategy':'E004','lithium-hydrogen':'E005'};
export function actionFor(el){
  const id=el.closest('[data-record-id]')?.dataset.recordId;
  if(id&&/^[A-Za-z0-9_-]{1,48}$/.test(id)){
    if(el.closest('.work-thumb button'))return 'Co:'+id+':img';
    if(el.closest('.ws-link'))return 'Co:'+id+':src';
    if(el.closest('.work-row:not(.expanded)'))return 'Co:'+id;
    return;
  }
  const essay=el.closest('.essay-card[data-eid],.essay-row a[data-eid]')?.dataset.eid||
    el.closest('.essay-row a')?.closest('article')?.dataset.essay;
  if(essay)return 'Es:'+(essayIDs[essay]||essay);
  const a=el.closest('#contact a');
  if(a)return 'F:'+(a.protocol==='mailto:'?'email':a.hostname.endsWith('linkedin.com')?'linkedin':a.dataset.platform||'other');
  const city=el.closest('[data-greeting],[data-city],[data-place]')?.dataset;
  if(city)return 'At:'+(city.greeting?city.greeting+':audio':city.city||city.place);
  const btn=el.closest('#fieldOptions button,#teaCases button');
  if(btn)return (btn.closest('#teaCases')?'Ga:':'Sc:')+([...btn.parentElement.children].indexOf(btn)+1);
  if(el.closest('#themeBtn'))return 'T:'+(document.documentElement.dataset.theme==='dark'?'light':'dark');
  if(el.closest('#siteSearchBtn'))return 'S';
  if(el.closest('#kanaBtn,#hanjaBtn'))return el.closest('#kanaBtn')?'jp:toggle':'kr:toggle';
  if(el.closest('#about a'))return 'H:link';
  if(el.closest('#scale a,#scale button'))return 'Sc:open';
  if(el.closest('#game button,#game a'))return 'Ga:open';
  if(el.closest('#publications button'))return 'Co:filter';
}
export function advance(s,now,interact){
  const cutoff=Math.min(now,s.touch+90000);
  if(!s.hidden)s.ms+=Math.max(0,cutoff-s.last);
  const pause=Math.min(s.hidden||Infinity,s.touch+90000);
  s.last=now;
  if(!interact)return;
  if(now-s.touch>=1800000)return 'new';
  s.touch=now;
  s.hidden=0;
  if(now-pause>=1000)return 'I:'+Math.floor((now-pause)/1000)+'s';
}

export function track(visitor,transfer){
  const send=body=>fetch(endpoint,{method:'POST',body:JSON.stringify(body),mode:'no-cors',
    credentials:'omit',keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{});
  const uuid=()=>crypto.randomUUID().replaceAll('-','');
  let cc='ZZ',region='',city='',ready=false;
  const place=x=>typeof x==='string'&&/^(?:[\p{L}][\p{L}\p{M} .,'’()-]{0,79})?$/u.test(x)?x:'';
  visitor.then(info=>{
    if(/^[A-Z]{2}$/.test(info.country))cc=info.country;
    city=place(info.city);
    region=place(info.province);
    ready=true;
    // 原国家累计独立上报，不随会话快照重复递增。
    const today=new Date().toISOString().slice(0,10);
    try{
      if(cc!=='ZZ'&&localStorage.getItem('pb:visit-day')!==today){
        localStorage.setItem('pb:visit-day',today);
        send({v:1,id:uuid(),rows:[['country',cc,1,0,0]]});
      }
    }catch{}
    flush();
  });
  const device=client(navigator);
  let s,dirty=false;
  const save=()=>{try{sessionStorage.setItem(key,JSON.stringify(s));}catch{}};
  function flush(){
    if(!ready||!s||!dirty)return;
    if(!s.parts.length)return;
    const path=encode(s,cc,device);
    const rev=++s.rev;
    const sid=s.sid;
    save();
    dirty=false;
    const payload={v:3,consent:true,sid,rev,start:s.start,cc,city,region,device,
      lang:navigator.language||'und',seconds:Math.floor(s.ms/1000),path};
    fetch(endpoint,{method:'POST',body:JSON.stringify(payload),mode:'no-cors',credentials:'omit',
      keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{if(s?.sid===sid&&s.rev===rev)dirty=true;});
  }
  function fresh(now){
    s={sid:uuid(),start:now,last:now,touch:now,ms:0,rev:0,parts:[],hidden:document.hidden?now:0};
    dirty=true;
  }
  function tick(interact=false,action){
    if(!s||document.hidden)return;
    const now=Date.now(),before=s.ms;
    const resume=advance(s,now,interact);
    if(resume==='new'){flush();fresh(now);}
    else if(resume)record(s,language(),resume);
    if(s.hidden)return;
    const lang=language();
    if(action&&!/^[a-zA-Z0-9_.:-]{1,100}$/.test(action))action=null;
    if(s.parts.at(-1)?.lang!==lang&&s.parts.length)s.parts.at(-1).end=Math.floor(s.ms/1000);
    if(action||resume||s.ms!==before||s.parts.at(-1)?.lang!==lang)dirty=true;
    record(s,lang,action);
    if(action||resume)save();
  }
  function leave(){
    if(!s||s.hidden)return;
    const now=Date.now();
    advance(s,now,false);
    record(s,s.parts.at(-1)?.lang||language());
    s.hidden=now;
    dirty=true;save();flush();
  }
  function begin(){
    if(s)return;
    const now=Date.now();
    try{s=JSON.parse(sessionStorage.getItem(key));}catch{}
    if(!s||now-s.touch>=1800000)fresh(now);
    else {
      s.last=now;
      tick(true,!transfer&&s.parts.at(-1)?.lang===language()?'R':null);
    }
    record(s,language());dirty=true;save();flush();
  }
  const block={about:'H',scale:'Sc',atlas:'At',game:'Ga',publications:'Co',essays:'Es',contact:'F'};
  const sections=[...document.querySelectorAll('section.section-block,footer#contact')];
  let scene=document.querySelector('#stage')?.dataset.scene;
  setInterval(()=>{
    if(!s||document.hidden)return;
    tick();
    if(Date.now()-s.touch>=90000||document.documentElement.hasAttribute('data-restoring'))return;
    const current=document.querySelector('#stage')?.dataset.scene;
    if(current!==scene){scene=current;if(/^\d+$/.test(current))tick(false,'He:'+(Number(current)+1));}
    const part=s.parts.at(-1);
    for(const node of sections){
      const code=block[node.id];
      if(!code||part.seen.includes(code))continue;
      const {top,bottom,height}=node.getBoundingClientRect();
      if(height>0&&Math.min(innerHeight,bottom)-Math.max(0,top)>=Math.min(100,height/2)){
        part.seen.push(code);tick(false,code);
      }
    }
  },1000);
  setInterval(flush,30000);
  for(const name of ['scroll','keydown','pointerdown','touchstart','wheel'])
    addEventListener(name,()=>tick(true),{passive:true});
  document.addEventListener('click',event=>{
    if(!s||!event.isTrusted)return;
    const action=actionFor(event.target);
    if(action)tick(true,action);
  },true);
  document.addEventListener('visibilitychange',()=>document.hidden?leave():tick(true));
  addEventListener('pagehide',leave);
  addEventListener('pageshow',e=>{
    if(e.persisted){s=null;if(sessionStorage.getItem(choice)==='yes')begin();}
  });
  addEventListener('online',flush);
  const box=document.createElement('aside');
  box.style.cssText='position:fixed;inset:auto 12px 12px auto;width:min(380px,calc(100vw - 24px));padding:16px;background:#fff;color:#152744;border:1px solid #becada;box-shadow:0 6px 26px #08152824;font:14px/1.6 system-ui;z-index:9999';
  const button=(label,fn)=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=label;b.onclick=fn;
    b.style.cssText='color:inherit;background:transparent;border:1px solid currentColor;padding:6px 12px;margin:8px 8px 0 0;font:inherit;cursor:pointer';
    return b;
  };
  function choose(ok){
    box.hidden=true;
    try{sessionStorage.setItem(choice,ok?'yes':'no');}catch{}
    if(ok)begin();
    else{
      s=null;dirty=false;
      try{sessionStorage.removeItem(key);}catch{}
    }
  }
  function prompt(){
    const [title,msg,yes,no]=labels[language()]||labels.en;
    box.setAttribute('aria-label',title);
    box.replaceChildren(msg,document.createElement('br'),button(yes,()=>choose(true)),button(no,()=>choose(false)));
    box.hidden=false;
  }
  document.body.append(box);
  document.querySelector('#contact')?.append(button((labels[language()]||labels.en)[0],prompt));
  let answer;
  try{answer=sessionStorage.getItem(choice);}catch{}
  box.hidden=true;
  if(answer==='yes')begin();
  else if(answer!=='no')prompt();
}
