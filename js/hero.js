const byId = id => document.getElementById(id);
const powers = ['−6','−1','3','7','∞'];
const posters = ['drop','scene1','scene2','scene3','drop'];
const symbols = ['marks','immerse'];

// 标注跟随引擎投影；坐标原点与相机视口沿用示例，文字尽量收在视口内。
function pin(x,y,dx,dy,w,label,caption,fixed) {
  const dir = fixed || (dx < 0 ? -1 : 1);
  const end = x + dx, level = y + dy;
  const length = Math.max(...[label,caption].map(t=>[...t].reduce((n,c)=>n+(c.charCodeAt(0)>255?20:11),0)));
  const tx = Math.max(595+(dir<0?length:0),Math.min(1610-(dir>0?length:0),end+dir*(w+12)));
  const anchor = dir>0 ? 'start':'end';
  const detail = caption.includes('Pt/C') ? 'detail-pin' : '';
  return `<g class="${detail}"><path d="M${x} ${y} L${end} ${level} H${tx-10*dir}" stroke="#b3d6e5" stroke-opacity=".62"/>
    <circle cx="${x}" cy="${y}" r="7" stroke="#93d6e5" fill="#081d32"/><circle cx="${x}" cy="${y}" r="3" fill="#c2f8ff"/>
    <text x="${tx}" y="${level-4}" text-anchor="${anchor}">${label}</text>
    <text x="${tx}" y="${level+19}" text-anchor="${anchor}" class="cap">${caption}</text></g>`;
}

export function createHero(data, readHeading = value => value, saved) {
  const stage = byId('stage'), hero = byId('heroSection'), dock = byId('dock');
  const canvas = byId('view'), modal = byId('modal');
  let current = saved?.scene ?? 0, visible = false, started = false, failed = false;
  let lang, text, dictionary, returnFocus;
  const immersive = () => hero.classList.contains('immersive');
  // 标尺由引擎动态生成，捕获阶段监听，不干扰它的指针捕获和拖动。
  function dismissHint() {
    stage.classList.add('explored');
  }
  stage.addEventListener('pointerdown',event=>{
    if(event.target.closest('#ruler') && event.button===0) dismissHint();
  },true);
  stage.addEventListener('keydown',event=>{
    if(event.target.id==='ruler' && /^(Arrow|Home|End)/.test(event.key)) dismissHint();
  },true);
  byId('play').addEventListener('click',dismissHint);
  const ready = () => stage.hasAttribute('data-ready') && !failed;
  const tour=new AbortController();
  const mobile=matchMedia('(max-width:820px),(pointer:coarse)');
  function trackPosition(position) {
    // 完整回程后结束首次引导。
    if(position>=4 || (current===4 && position===0)) tour.abort();
  }
  function bindTour(seek,startPlayback) {
    if (saved) {
      dismissHint();
      return;
    }
    const {signal}=tour;
    if(mobile.matches){
      // 引擎在绑定交互后同步绘制首帧。已有手动选择时不抢回控制权。
      queueMicrotask(()=>{
        if(!ready() || signal.aborted || stage.classList.contains('explored'))return;
        dismissHint();
        startPlayback();
      });
      return;
    }
    try {
      const key='hero.desktopVisited';
      if(localStorage.getItem(key))return;
      localStorage.setItem(key,'1');
    } catch {
      // 无法记住访问状态时，优先保留原生滚动。
      return;
    }
    window.addEventListener('scroll',()=>{
      if(scrollY>1)tour.abort();
    },{passive:true,signal});
    const burst=[];
    window.addEventListener('wheel',event=>{
      if(!ready() || immersive() || scrollY>1 || !event.cancelable || event.defaultPrevented ||
         event.ctrlKey || event.metaKey || event.shiftKey || Math.abs(event.deltaX)>=Math.abs(event.deltaY) ||
         document.querySelector('dialog[open]') || byId('ruler').classList.contains('seeking')) return;
      if(mobile.matches)return;
      event.preventDefault();
      dismissHint();
      const unit=event.deltaMode===1?17:event.deltaMode===2?innerHeight:1;
      const delta=event.deltaY*unit;
      // 只累计最近一段连续下滚，反向滚动立即清空。
      const now=event.timeStamp;
      while(burst.length && now-burst[0].time>240)burst.shift();
      if(delta>0)burst.push({time:now,delta});
      else burst.length=0;
      if(burst.length>=3 && burst.reduce((sum,e)=>sum+e.delta,0)>=360){
        tour.abort();
        byId('about').scrollIntoView({block:'start',behavior:'instant'});
        return;
      }
      seek(Math.max(-.35,Math.min(.35,delta/800)));
    },{passive:false,signal});

  }
  function both(zh,en) {
    if(lang==='tw') return zh.replace(/[\u3400-\u9fff]/g,c=>dictionary[c]||c);
    return lang==='zh'?zh:(text.labels?.[en] || en);
  }
  function title(button,value) {
    button.title=value;
    button.setAttribute('aria-label',value);
  }
  const narrowHero = matchMedia('(max-width:760px)');
  narrowHero.addEventListener('change', () => {
    if (text?.mobileQuestions?.[current]) paint(current);
  });
  function paint(index) {
    current=index;
    const [,measure,heading,fullSummary]=text.scenes[index];
    const summary = narrowHero.matches && text.mobileQuestions?.[index] || fullSummary;
    stage.dataset.scene=index;
    byId('topic').textContent=text.chapters?.[index]||'';
    byId('power').textContent=powers[index]||'';
    byId('measure').textContent=measure;
    byId('sceneTitle').textContent=heading;
    const body=byId('sceneText');
    const prose=lang==='fr'?summary.replaceAll(' ?', '\u00a0?'):summary;
    const split=index===4 ? prose.lastIndexOf('\n') : -1;
    if(split>0){
      const quote=document.createElement('span');
      quote.className='scene-quote';
      quote.textContent=prose.slice(split+1);
      body.replaceChildren(prose.slice(0,split+1),quote);
    }else body.textContent=prose;
    byId('sceneLink').firstElementChild.textContent=text.link;
    syncReplay();
    byId('figureNotes').hidden=index===4;
    canvas.setAttribute('aria-label',heading);
    if(failed) byId('scenePoster').src='./assets/'+posters[index]+'.webp';
    [...dock.children].forEach((el,i)=>el.setAttribute('aria-current',i===index?'step':'false'));
  }
  function go(index) {
    dismissHint();
    if(ready()) window.jump(index);
    else {
      window.initialStop=index;
      paint(index);
    }
  }
  const wetting=byId('wetting'), angle=byId('contactAngle');
  function angleLabel(){
    const [label,wet,neutral,dry]={
      ko:['접촉각','친수성','중성','소수성'],
      ja:['接触角','親水性','中性','撥水性'],
      zh:['接触角','亲水','中性','疏水'],
      tw:['接觸角','親水','中性','疏水'],
      en:['Contact angle','Hydrophilic','Neutral','Hydrophobic'],
      de:['Kontaktwinkel','Hydrophil','Neutral','Hydrophob'],
      fr:['Angle de contact','Hydrophile','Neutre','Hydrophobe']
    }[lang];
    const state=angle.valueAsNumber<90?wet:angle.valueAsNumber>90?dry:neutral;
    wetting.querySelector('label span').textContent=label;
    wetting.querySelector(':scope > div span').textContent=wet+' 40°';
    wetting.querySelector(':scope > div span:last-child').textContent='160° '+dry;
    const value=angle.value+'° · '+state;
    wetting.querySelector('output').value=value;
    angle.setAttribute('aria-valuetext',value);
    return value;
  }
  angle.oninput=angleLabel;
  function replayDrop(){
    modal.close();
    window.HUD.drop(angle.valueAsNumber);
  }
  // 键盘可连续微调，回车确认；触屏和鼠标松手即重播。
  angle.onpointerdown=e=>angle.setPointerCapture(e.pointerId);
  angle.onpointerup=()=>requestAnimationFrame(()=>{if(modal.open)replayDrop();});
  angle.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();replayDrop();}};
  function notes() {
    byId('figureTitle').textContent=text.scenes[current][2];
    byId('figureText').textContent=text.notes[current];
    byId('dispersion').hidden=current!==0||!ready();
    wetting.hidden=current!==0||!ready();
    angleLabel();
    byId('dispersion').querySelector('span').textContent=text.angles;
    const refs = {...data.sources[current]};
    if(current>=2) Object.assign(refs,{'© OpenStreetMap contributors':'https://www.openstreetmap.org/copyright','OpenFreeMap':'https://openfreemap.org/','OpenMapTiles':'https://openmaptiles.org/'});
    byId('figureSources').replaceChildren(...Object.entries(refs).map(([name,url])=>{
      const a=document.createElement('a');
      a.href=url; a.textContent=name+' ↗'; a.target='_blank'; a.rel='noopener';
      return a;
    }));
    modal.showModal();
    modal.scrollTop=0;
  }
  byId('figureNotes').onclick=notes;
  byId('dispersion').querySelector('input').onchange=e=>{window.trueAngles=e.target.checked;};
  modal.onclick=e=>{if(e.target===modal) modal.close();};
  const play=byId('play');
  let priorTitle;
  function syncReplay(){
    const replay=current===4 && play.getAttribute('aria-pressed')!=='true';
    if(replay){
      if(!play.classList.contains('replay')) priorTitle=play.title;
      title(play,text.reset);
    }else if(play.classList.contains('replay') && play.getAttribute('aria-pressed')!=='true'){
      title(play,priorTitle);
    }
    play.classList.toggle('replay',replay);
  }
  new MutationObserver(syncReplay).observe(play,{attributes:true,attributeFilter:['aria-pressed']});
  play.addEventListener('click',e=>{
    if(!play.classList.contains('replay'))return;
    e.stopImmediatePropagation();
    go(0);
  },true);
  stage.classList.toggle('pinned',saved?.marks !== false);
  byId('marks').setAttribute('aria-pressed',String(saved?.marks !== false));
  byId('marks').onclick=()=>{
    const labels=stage.classList.toggle('pinned');
    byId('marks').setAttribute('aria-pressed',String(labels));
    window.refreshHero?.();
  };
  // 沉浸模式只固定首屏，退出后恢复原有滚动位置和焦点。
  function expand(on) {
    if(on) returnFocus=document.activeElement;
    hero.classList.toggle('immersive',on);
    for(const node of document.querySelectorAll('body > header,main > :not(#heroSection),body > footer')) node.inert=on;
    title(byId('immerse'),on?text.exit:text.immerse);
    byId('immerse').setAttribute('aria-pressed',String(on));
    if(!on) returnFocus?.focus({preventScroll:true});
    else byId('immerse').focus({preventScroll:true});
    window.refreshHero?.();
  }
  byId('immerse').onclick=()=>expand(!immersive());
  window.addEventListener('keydown',e=>{
    if(!immersive()||modal.open||e.altKey||e.metaKey||e.ctrlKey||e.target.id==='ruler')return;
    if(e.key==='Escape') expand(false);
    if(e.key==='ArrowRight'||e.key==='ArrowLeft') {
      e.preventDefault();
      window.advance(e.key==='ArrowRight'?1:-1);
    }
  });
  for (const [i, btn] of [...dock.children].entries()) {
    btn.onclick=()=>go(i);
  }
  let touch;
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch'||immersive())return;
    touch=e.isPrimary?{x:e.clientX,y:e.clientY}:null;
    e.stopPropagation();
  });
  canvas.addEventListener('pointercancel',()=>{touch=null;});
  canvas.addEventListener('pointerup',e=>{
    if(touch==null)return;
    const dx=e.clientX-touch.x, dy=e.clientY-touch.y;
    touch=null;
    if(Math.abs(dx)>32 && Math.abs(dx)>Math.abs(dy)) go((current+(dx<0?1:3))%4);
    else if(current===0 && Math.hypot(dx,dy)<9) {
      // 轻点复用原始光束重播。
      for(const type of ['pointerdown','pointerup']) canvas.dispatchEvent(new PointerEvent(type,{
        bubbles:true,pointerType:'mouse',clientX:e.clientX,clientY:e.clientY,pointerId:e.pointerId
      }));
    }
  });
  function fallback() {
    tour.abort();
    failed=true;
    observer?.disconnect();
    window.HUD?.pause?.();
    if(immersive()) expand(false);
    stage.removeAttribute('data-ready');
    stage.classList.add('still');
    paint(current===4?0:current);
  }
  // 仅在首屏可见时初始化和绘制，避免阅读正文时持续使用 GPU。
  if (saved) {
    angle.value = saved.angle ?? angle.defaultValue;
    window.trueAngles = byId('dispersion').querySelector('input').checked = !!saved.dispersion;
  }
  window.HUD={paint,pin,both,immersive,fallback,trackPosition,angleLabel,bindWheel:bindTour,resume:saved,visible:()=>visible&&!failed,
    active:()=>current,show:()=>true,en:()=>lang==='en'||lang==='fr'||lang==='de',ruler:()=>text.ruler};
  let observer, observing=false;
  function observeHero(){
    if(failed)return;
    observing=true;
    observer?.disconnect();
    const inset=Math.ceil(byId('siteHeader').getBoundingClientRect().height);
    observer=new IntersectionObserver(entries=>onVisibility(entries.at(-1)),{
      rootMargin:`-${inset}px 0px 0px 0px`
    });
    observer.observe(hero);
  }
  function onVisibility(entry){
    visible=entry.isIntersecting;
    hero.classList.toggle('hero-offscreen',!visible);
    if(!visible || failed){
      window.HUD.pause?.();
      return;
    }
    if(!started){
      started=true;
      const preview = byId('fiberPreview');
      const loadEngine = () => {
        if(!visible || document.hidden){started=false;return;}
        import('./hero-engine.js?v=power1').catch(fallback);
      };
      if (preview?.src && !preview.complete) {
        // 慢网或图片异常时也能启动交互场景。
        Promise.race([preview.decode(), new Promise(resolve=>setTimeout(resolve,1000))])
          .then(loadEngine,loadEngine);
      } else loadEngine();
    }else window.refreshHero?.();
  }
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden && observing && !started)observeHero();
  });
  new MutationObserver(()=>{if(byId('loading').classList.contains('error'))fallback();})
    .observe(byId('loading'),{attributes:true,attributeFilter:['class']});
  new ResizeObserver(()=>window.refreshHero?.()).observe(canvas);
  new ResizeObserver(([entry])=>{
    hero.style.setProperty('--nav-height',entry.target.offsetHeight+'px');
    if(observing)observeHero();
  }).observe(byId('siteHeader'));
  // 仅在地球靠近时显现星空。
  let seed=444;
  const rand=()=>((seed=seed*1664525+1013904223>>>0)/4294967296);
  const sky=Array.from({length:400},()=>'<circle cx="'+Math.floor(rand()*1000)+'" cy="'+Math.floor(rand()*760)+'" r="'+(.3+rand()*.9)+'" fill="white" opacity="'+rand()+'"/>').join('');
  byId('starfield').style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 760">'+sky+'</svg>')+'")';
  return (locale,dict)=>{
    lang=locale;dictionary=dict;text=data[lang];
    if (lang === 'ko') {
      text = {...text, note:readHeading(text.note), scenes:text.scenes.map(scene=>scene.map(readHeading)),
        labels:Object.fromEntries(Object.entries(text.labels).map(([key,label])=>[key,readHeading(label)]))};
    }
    [...dock.children].forEach((el,i)=>{
      if(i===3){
        const label=text.scenes[i][0];
        const phrase=document.createElement('span');
        phrase.textContent=lang === 'de' ? 'Klima' : lang === 'en' ? 'Energy transition' : lang === 'fr' ? 'Transition énergétique' : lang === 'ja' ? '気候変動' : lang === 'ko' ? readHeading('기후 변화') : label.slice(3);
        const prefix=document.createElement('span');
        prefix.className='climate-prefix';
        phrase.className='climate-short';
        prefix.textContent=label;
        el.lastElementChild.replaceChildren(prefix,phrase);
      }
      else if(i===2 && lang==='fr'){
        el.lastElementChild.innerHTML='<span class="scale-full"></span><span class="scale-short">Systèmes</span>';
        el.lastElementChild.firstChild.textContent=text.scenes[i][0];
      }
      else if(i<4)el.lastElementChild.textContent=text.scenes[i][0];
      else title(el,text.scenes[4][2]);
    });
    byId('figureNotes').textContent=text.note;
    title(byId('figureNotes'),text.note);
    title(byId('closeFigure'),text.close);
    for(const id of symbols)if(id!=='play')title(byId(id),text[id]);
    if(byId('ruler'))title(byId('ruler'),text.ruler);
    paint(current);
    if (saved && saved.section !== 'heroSection' && document.documentElement.hasAttribute('data-restoring')) {
      window.addEventListener('reading-restored', observeHero, {once:true});
    } else observeHero();
    window.refreshHero?.();
  };
}
