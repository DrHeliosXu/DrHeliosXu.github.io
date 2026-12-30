// 交易由参与者的业务角色决定，挪动棋子不会改变合同或供应量。
export function marketColumns(item, active) {
  const columns = structuredClone(item.columns);
  for (const id of active) {
    const n = item.market.reserve.find(node=>node.id===id);
    const bank = columns[2*n.side].nodes;
    if (!n.side) bank.push(n);
    else {
      bank.find(p=>p.id===n.links[0]).links.push(id);
      bank.push({...n,links:[]});
    }
  }
  return columns;
}

export function mountDesk(desk,item,state,lang,graph,board,render) {
  const m = item.market;
  const number = value => value.toLocaleString(lang==='de'?'de-DE':lang==='fr'?'fr-FR':'en-US',{maximumFractionDigits:2});
  desk.innerHTML = `
    <div class="bench">
      <strong>${m.bench[lang]}</strong>
      ${m.reserve.map(n=>`<button type="button" class="spare side-${n.side}" data-piece="${n.id}" aria-pressed="${state.active.includes(n.id)}">
        <i aria-hidden="true">♟︎</i><span>${n.label[lang]}</span>
        <small>${state.active.includes(n.id)?m.remove[lang]:'+'+number(n.quantity)+(n.side?' t':' kg')}</small>
      </button>`).join('')}
      <button type="button" class="restart">↺ ${m.reset[lang]}</button>
    </div>
    <dl class="balance" aria-live="polite"></dl>
    <p class="constraint" role="status"></p>
    <p>${m.model[lang]}</p>`;
  desk.querySelector('.restart').onclick = ()=>{
    Object.assign(state,{active:[],layouts:{},node:item.initial,preset:0,group:0,values:[...item.presets[0].values]});
    render();
    desk.querySelector('.restart').focus({preventScroll:true});
  };

  desk.querySelectorAll('.spare').forEach((button,index)=>{
    const node = m.reserve[index];
    const active = state.active.includes(node.id);
    let drag;
    const target = e=>board().drop(node.side,e,index%2);
    function commit(drop) {
      if (active) {
        state.active = state.active.filter(id=>id!==node.id);
        for (const layout of Object.values(state.layouts)) delete layout[node.id];
        if (state.node===node.id) state.node=item.initial;
      } else {
        if (!drop) return;
        state.layouts[board().key][node.id] = drop.pos;
        state.active.push(node.id);
        state.node=node.id;
      }
      render();
      desk.querySelector('[data-piece="'+node.id+'"]').focus({preventScroll:true});
    }
    button.onclick = e=>{
      if (e.detail && drag?.moved) return;
      commit(active?null:target());
    };
    if (active) return;
    button.onpointerdown = e=>{
      if (!e.isPrimary || e.button!==0) return;
      button.setPointerCapture(e.pointerId);
      drag = {x:e.clientX,y:e.clientY,id:e.pointerId};
    };
    button.onpointermove = e=>{
      if (drag?.id!==e.pointerId || !button.hasPointerCapture(e.pointerId)) return;
      if (!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5) return;
      if (!drag.moved) {
        drag.moved = true;
        drag.piece = button.querySelector('i').cloneNode(true);
        drag.piece.className = 'preview-piece side-'+node.side;
        graph.append(drag.piece);
      }
      const drop = target(e);
      const rect = graph.getBoundingClientRect();
      const [x,y] = drop?.point || [e.clientX-rect.left,e.clientY-rect.top];
      Object.assign(drag.piece.style,{left:x+'px',top:y+'px',opacity:drop?'1':'.45'});
    };
    button.onpointerup = e=>{
      if (drag?.id!==e.pointerId || !drag.moved) return;
      drag.piece.remove();
      commit(target(e));
    };
    button.onpointercancel = button.onlostpointercapture = ()=>drag?.piece?.remove();
  });
  return ({stock,supply,orders,margin,extraIr,siteGap,breakEven,npv})=>{
    const result = Math.abs(margin)<1e-6?'even':margin<0?'shortage':'surplus';
    const rows = [['stock',stock],['output',supply],['orders',orders],[result,Math.abs(margin)]];
    desk.querySelector('.constraint').textContent = siteGap
      ? m.siteLimit[lang].replace('{0}',number(siteGap))
      : result==='shortage' ? m.metalLimit[lang].replace('{0}',number(Math.ceil(extraIr*100-1e-8)/100)) : '';
    desk.querySelector('dl').innerHTML = rows.map(([key,value])=>
      `<div class="${key}"><dt>${m[key][lang]}</dt><dd>${number(value)} <small>${key==='stock'?'kg':'t'}</small></dd></div>`).join('')+
      `<div><dt>${m.finance.breakEven[lang]}</dt><dd>${breakEven==null?'–':number(breakEven)+' <small>€/kg</small>'}</dd></div>
       <div class="${npv<0?'shortage':''}"><dt>${m.finance.npv[lang]}</dt><dd>${number(npv/1e6)} <small>M€</small></dd></div>`;
  };
}
