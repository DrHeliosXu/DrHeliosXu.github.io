// 只累加各内容的增量。与原会话协议分离，不传会话键、时间线、URL 或坐标。
const blocks={about:'H',scale:'Sc',atlas:'At',game:'Ga',publications:'Co',essays:'Es'};
export function counters(){
  const rows=new Map();
  return {
    add(lang,section,id='',views=0,seconds=0,images=0,sources=0){
      if(!lang||!section||id&&!/^[A-Z]\d+$/.test(id))return;
      const key=[lang,section,id].join(':');
      const row=rows.get(key)||[lang,section,id,0,0,0,0];
      row[3]+=views;row[4]+=seconds;row[5]+=images;row[6]+=sources;
      rows.set(key,row);
    },
    drain(){const batch=[...rows.values()];rows.clear();return batch;}
  };
}
export function observeInterest(visitor,endpoint,language,essayCode){
  const totals=counters(),root=document.documentElement;
  const article=root.dataset.article;
  let geo,activeUntil=Date.now()+90000,previous='',last=Date.now(),carry=0;
  function flush(){
    if(!geo)return;
    const batch=totals.drain();
    while(batch.length){
      const rows=batch.splice(0,60);
      // 每项独立的本地时间戳仅用于小样本门槛，服务端仅接收是否首次。
      for(const row of rows){
        const k=['pb:interest',new Date().toISOString().slice(0,7),row[1],row[2]].join(':');
        let fresh=false;
        try{
          fresh=Date.now()-Number(sessionStorage.getItem(k))>=1800000;
          sessionStorage.setItem(k,String(Date.now()));
        }catch{}
        row.push(fresh);
      }
      fetch(endpoint,{method:'POST',mode:'no-cors',credentials:'omit',keepalive:true,
        referrerPolicy:'no-referrer',body:JSON.stringify({v:5,...geo,rows})}).catch(()=>{});
    }
  }
  visitor.then(({country,province,city})=>{
    geo={cc:country||'ZZ',region:province||'',city:city||''};
    if(document.hidden)flush();
  });
  function focus(){
    if(article)return ['Es',essayCode(article)];
    const dialog=document.querySelector('dialog[open]');
    if(dialog?.id==='essayModal')return ['Es',essayCode(dialog.dataset.eid)];
    if(dialog?.id==='workImage')return dialog.dataset.workId?['Co',dialog.dataset.workId]:['Sc',''];
    if(dialog||root.hasAttribute('data-restoring'))return [];
    // 同一秒仅计入视口中央所在板块；展开项及其详情共用同一个内容编号。
    const el=document.elementFromPoint(innerWidth/2,innerHeight/2);
    const section=blocks[el?.closest('section.section-block')?.id];
    if(section!=='Co')return [section,''];
    const row=el.closest('[data-record-id]');
    return [section,row?.querySelector('.work-row.expanded')?row.dataset.recordId:''];
  }
  function sample(){
    const now=Date.now(),elapsed=Math.max(0,Math.min(activeUntil,now)-last);
    last=now;
    if(document.hidden||!elapsed||elapsed>4000)return;
    const [section,id]=focus(),lang=language();
    const key=lang+':'+section+':'+id;
    if(previous!==key)carry=0;
    carry+=elapsed;
    const seconds=Math.floor(carry/1000);
    carry%=1000;
    const entered=!previous.startsWith(lang+':'+section+':');
    if(section&&(seconds||entered))totals.add(lang,section,'',Number(entered),seconds);
    if(id&&(seconds||article&&entered))totals.add(lang,section,id,Number(!!article&&entered),seconds);
    previous=key;
  }
  document.addEventListener('keydown',e=>{
    if(!e.isTrusted||e.repeat||!['Enter',' '].includes(e.key))return;
    const card=e.target.closest('.essay-card');
    if(card)totals.add(language(),'Es',essayCode(card.dataset.eid),1);
  },true);
  document.addEventListener('click',e=>{
    if(!e.isTrusted)return;
    const el=e.target,lang=language();
    const id=el.closest('[data-record-id]')?.dataset.recordId;
    if(id){
      if(el.closest('.ws-link'))totals.add(lang,'Co',id,0,0,0,1);
      else if(el.closest('.work-thumb button'))totals.add(lang,'Co',id,0,0,1);
      else if(el.closest('.work-row:not(.expanded)'))totals.add(lang,'Co',id,1);
    }
    const a=el.closest('.essay-row a,.essay-card');
    if(a){
      const code=essayCode(a.dataset.eid||a.closest('article')?.dataset.essay);
      if(code)totals.add(lang,'Es',code,1,0,0,Number(!a.dataset.eid));
    }
  },true);
  for(const name of ['scroll','keydown','pointerdown','touchstart','wheel'])
    addEventListener(name,()=>{activeUntil=Date.now()+90000;},{passive:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)flush();
    else {last=Date.now();activeUntil=last+90000;}
  });
  addEventListener('pagehide',flush);
  setInterval(sample,1000);
  setInterval(flush,45000);
}
