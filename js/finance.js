// 经济推演复用棋盘和情景参数，分组只改变当前可见的控件。
export function mountFinance(panel,item,state,lang,number) {
  const ui = key=>item.market.finance[key][lang];
  const ranges = [...panel.querySelectorAll('.lab-inputs label')];
  const tabs = document.createElement('div');
  tabs.className = 'finance-tabs';
  tabs.innerHTML = ui('group').map(name=>'<button type="button">'+name+'</button>').join('');
  panel.querySelector('.lab-inputs').prepend(tabs);
  function show(index) {
    state.group = index;
    [...tabs.children].forEach((tab,i)=>tab.setAttribute('aria-pressed',String(index===i)));
    ranges.forEach((range,i)=>range.hidden = Math.floor(i/4)!==index);
  }
  [...tabs.children].forEach((tab,i)=>tab.onclick=()=>show(i));
  show(state.group || 0);
  const result = panel.querySelector('.lab-result');
  result.innerHTML = `
    <div class="lab-totals">
      <div><span>${ui('breakEven')}</span><strong></strong></div>
      <div><span>${ui('npv')}</span><b></b></div>
    </div>
    <div class="cost-chart"></div>
    <dl class="cash-summary"></dl>
    <p class="sensitivity"></p>`;
  panel.querySelector('.lab-note').innerHTML = `
    <p>${ui('note')}</p>
    <details><summary>${ui('ledger')}</summary><dl></dl><p>${ui('assume')}</p></details>`;
  const money = n=>number(n/1e6,2)+' M€';
  const unit = n=>number(n,2)+' €/kg';
  const rows = entries=>entries.map(([key,value])=>
    `<div><dt>${ui(key)}</dt><dd>${value}</dd></div>`).join('');
  function update(r) {
    result.querySelector('strong').textContent = r.breakEven==null ? '–' : unit(r.breakEven);
    const npv = result.querySelector('b');
    npv.textContent = (r.npv>0?'+':'')+money(r.npv);
    npv.classList.toggle('loss',r.npv<0);
    const parts = Object.entries(r.costs || {});
    result.querySelector('.cost-chart').innerHTML = r.costs ? `
      <div class="cost-total"><span>${ui('lcoh')}</span><b>${unit(r.lcoh)}</b></div>
      <div class="cost-bar" aria-hidden="true">${parts.map(([k,v])=>`<i class="${k}" style="flex:${v}"></i>`).join('')}</div>
      <ul>${parts.map(([k,v])=>`<li><i class="${k}"></i>${ui(k)} <b>${number(v,3)}</b></li>`).join('')}</ul>` : ui('zero');
    result.querySelector('dl').innerHTML = rows([
      ['sold',number(r.sold,1)+' t'],['capital',money(r.capital)],
      ['wacc',number(r.wacc*100,2)+'%'],['aid',unit(r.aid)],['cash',money(r.cash)]
    ]);
    result.querySelector('.sensitivity').textContent = r.costs ?
      ui('rise').replace('{0}',number(r.costs.metal*.1,4)) : '';
    panel.querySelector('details dl').innerHTML = rows([
      ['installed',number(r.installed,2)+' MW'],['cleared',number(r.cleared,2)+' kg'],
      ['sources',[r.primary,r.secondary,r.local].map(x=>number(x,2)).join(' / ')+' kg'],
      ['duties',money(r.duties)],['outlay',money(r.outlay)],['salvage',money(r.salvage)],
      ['funding',money(r.debt)+' / '+money(r.capital-r.debt)]
    ]);
  }
  return {show,update};
}
