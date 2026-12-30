import { simulate, hydrogenBalance, truckCosts } from './scenarios.js?v=drive142';
import { mountFinance } from './finance.js?v=tea118';

// 各局分别保留参数与落点，切换语言或返回该局不重置。
const positions = new Map();

export function position(item) {
  if (!positions.has(item.id)) {
    positions.set(item.id, { preset: 0, values: [...item.presets[0].values], node: item.initial, active: [] });
  }
  return positions.get(item.id);
}

export function renderLab(item, lang, tea, onSelect, onBalance) {
  const panel = document.getElementById('teaLab');
  const state = position(item);
  const number = (v, digits = 0) => v.toLocaleString(lang==='de'?'de-DE':lang === 'fr' ? 'fr-FR' : 'en-US', {
    minimumFractionDigits: digits, maximumFractionDigits: digits
  });
  const ui = key => tea.ui[key][lang];
  const truck = item.id==='truck';
  const drive = item.id==='drive';
  panel.classList.toggle('drive',drive);
  const base = truck ? null : simulate(item.id,item.presets[0].values);
  const defaultMetric = {brief:'cost',pt:'platinum',sic:'sets'}[item.id];
  const digits = {brief:2,pt:0,sic:0}[item.id];
  const units = {brief:'€/kW',pt:'g Pt',sic:''};
  panel.classList.toggle('finance',!!item.market);
  panel.classList.toggle('truck',truck);
  panel.innerHTML = `
    <div class="lab-choices">
      <h4>${tea.scenario[lang]}</h4>
      <div>${item.presets.map(p => `<button type="button">${p.label[lang]}</button>`).join('')}</div>
    </div>
    <div class="lab-event"></div>
    <div class="lab-inputs">${item.params.map(({min,max,step,label,options},i) => options ?
      `<div class="die-count" role="group" aria-label="${label[lang]}"><span>${label[lang]}</span>
        ${options.map(n=>`<button type="button" data-param="${i}" value="${n}">${n}</button>`).join('')}</div>` : `
      <label><span>${label[lang]}</span><b></b>
        <input data-param="${i}" type="range" min="${min}" max="${max}" step="${step}" value="${state.values[i]}" aria-label="${label[lang]}">
      <small><span>${number(min,step<1?2:0)}</span><span>${number(max,step<1?2:0)}</span></small></label>`).join('')}
      <div class="lab-tools">
        ${truck ? `<details class="lab-note"><summary>${item.method[lang]}</summary>${item.note[lang]}</details>` : ''}
        <span></span><button type="button">${ui('reset')}</button>
      </div>
    </div>
    <div class="lab-result" aria-live="polite" aria-atomic="true">
      <div class="lab-totals">
        <div><span>${item.result?.[lang] || ''}</span><strong></strong></div>
        <div><span>${ui('diff')}</span><b></b></div>
      </div>
      <div class="lab-plot plot-${item.id}" aria-hidden="true"></div>
      <div class="lab-key"></div>
      <p></p>
    </div>
    ${!truck && item.note ? `<p class="lab-note">${item.note[lang]}</p>` : ''}`;

  if (truck) {
    const controls = panel.querySelector('.lab-inputs');
    controls.insertAdjacentHTML('afterbegin',`<div class="finance-tabs">${item.groups[lang].map(name=>'<button type="button">'+name+'</button>').join('')}</div>`);
    const tabs = controls.querySelectorAll('.finance-tabs button');
    function show(i) {
      state.group = i;
      tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
      controls.querySelectorAll('label').forEach((label,j)=>label.hidden=Math.floor(j/4)!==i);
    }
    tabs.forEach((b,i)=>b.onclick=()=>show(i));
    show(state.group||0);
    panel.querySelector('.lab-result').innerHTML = `
      <div class="truck-head">${item.threshold[lang]}<strong></strong></div>
      <div class="truck-key">${item.legend[lang].map((s,i)=>`<span><i class="part${i}"></i>${s}</span>`).join('')} · ${item.unit[lang]}</div>
      <div class="truck-bars"></div>
      <p></p>`;
  }

  const finance = item.market && mountFinance(panel,item,state,lang,number);
  if (drive) {
    // 保持键盘顺序与视觉顺序一致，计算仍按原参数索引取值。
    const gain = panel.querySelector('[data-param="2"]').closest('label');
    panel.querySelector('.lab-tools').before(gain);
  }
  const ranges = panel.querySelectorAll('input[type="range"]');
  ranges.forEach(range=>{
    const {min,max,marks} = item.params[range.dataset.param];
    if (!marks) return;
    const scale = range.nextElementSibling;
    scale.classList.add('ir-scale','loading-scale');
    for (const tick of marks) {
      const mark = document.createElement('span');
      mark.className = 'ir-tick';
      mark.textContent = tick.label[lang]+'\n'+tick.detail[lang];
      const ratio = (tick.value-min)/(max-min);
      mark.style.left = 'calc('+100*ratio+'% + '+(8.5-17*ratio)+'px)';
      scale.append(mark);
    }
  });
  const choices = panel.querySelectorAll('.lab-choices button');
  const options = panel.querySelectorAll('.die-count button');
  const key = panel.querySelector('.lab-key');
  const plot = panel.querySelector('.lab-plot');
  function update() {
    options.forEach(button => button.setAttribute('aria-pressed', String(state.values[button.dataset.param] === Number(button.value))));
    ranges.forEach(range => {
      const i = range.dataset.param;
      const {step,unit} = item.params[i];
      const value = state.values[i];
      const text = number(value,step < 1 ? 2 : 0) + (unit ? ' ' + unit : '');
      range.previousElementSibling.textContent = text;
      range.setAttribute('aria-valuetext',text);
      range.style.setProperty('--progress', (range.valueAsNumber-range.min)/(range.max-range.min)*100+'%');
    });
    const preset = item.presets[state.preset];
    const changed = preset.values.some((v,i)=>v !== state.values[i]);
    panel.querySelector('.lab-tools span').textContent = changed ? ui('custom') : '';
    panel.querySelector('.lab-tools button').disabled = !changed;
    if (truck) {
      const {grams,metal,rows,totals,ceiling} = truckCosts(state.values);
      const max = Math.max(...totals);
      panel.querySelector('strong').textContent = ceiling<0?item.noParity[lang]:number(ceiling,2)+' ¥/kg';
      panel.querySelector('.truck-bars').innerHTML = rows.map((row,i)=>
        `<div class="${totals[i]===Math.min(...totals)?'best':''}">${item.names[lang][i]}<span>${row.map((v,j)=>
          `<i class="part${j}" title="${item.legend[lang][j]}: ${number(v,3)}" style="width:${100*v/max}%"></i>`).join('')}</span><b>${number(totals[i],3)}</b></div>`).join('');
      panel.querySelector('.lab-result p').textContent = item.net[lang].replace('{0}',number(grams)).replace('{1}',number(metal));
      return;
    }
    if (finance) {
      const balance = hydrogenBalance(item,state);
      onBalance(balance);
      finance.update(balance);
      return;
    }
    const r = simulate(item.id,state.values,preset);
    if (item.id === 'drive') {
      const total = r.range + r.extra;
      panel.querySelector('strong').textContent = '+' + number(r.extra,1) + ' km';
      panel.querySelector('.lab-totals div + div span').textContent = item.comparison[lang];
      panel.querySelector('.lab-totals b').textContent = number(r.net,1) + ' €';
      plot.innerHTML = [r.range,total].map((km,i) =>
        `<div>${i?'SiC':'Si'}<span><i style="width:${100*km/total}%"></i></span><b>${number(km,1)} km</b></div>`).join('');
      plot.removeAttribute('aria-hidden');
      panel.querySelector('.lab-result p').textContent = item.detail[lang]
        .replace('{0}',number(r.saved,2)).replace('{1}',number(r.gross,1));
      return;
    }
    const metric = preset.duty ? 'price' : defaultMetric;
    const unit = preset.duty ? 'USD' : units[item.id];
    const diff = r[metric] - base[metric];
    const delta = Math.abs(diff) < 1e-8 ? 0 : diff;
    panel.querySelector('.lab-totals b').textContent = (delta>0?'+':'')+number(delta,digits)+' '+unit;
    key.textContent = '';
    let values, detail = (preset.detail || item.detail)[lang];
    if (item.id === 'brief') {
      values = [number(r.kg),number(r.cost*100000)];
      const max = Math.max(100,r.cost);
      plot.innerHTML = `<i style="width:${100*r.cost/max}%"></i><b style="left:${100*base.cost/max}%"></b>`;
    } else if (item.id === 'pt') {
      values = [r.stacks,r.stacks-1];
      const marks = Array.from({length:r.stacks-1},(_,i)=>number((i+1)*r.life));
      key.textContent = marks.length ? item.marks[lang] + ' · ' + marks.join(' / ') + ' h' : '';
      plot.innerHTML = Array.from({length:r.stacks},(_,i) =>
        `<i style="flex:${Math.min(r.life,24000-i*r.life)}"></i>`).join('');
    } else if (item.id === 'sic') {
      values = preset.duty ? [r.sets,r.good] : [r.available,number(r.price)];
      key.textContent = preset.magnets != null ? ui('stock') + ': ' + preset.magnets :
        ui('tax') + ': ' + number(r.duty) + ' USD';
      plot.innerHTML = Array.from({length:200},(_,i) =>
        `<i class="${i>=r.good?'reject':i>=r.good-r.spare?'spare':''}"></i>`).join('');
    }
    panel.querySelector('.lab-totals span').textContent = (preset.result || item.result)[lang];
    panel.querySelector('strong').textContent = number(r[metric],digits) + ' ' + unit;
    panel.querySelector('.lab-result p').textContent = detail.replace(/\{(\d)\}/g,(_,i)=>values[i]);
  }
  options.forEach(button => button.onclick = () => {
    state.values[button.dataset.param] = Number(button.value);
    update();
  });
  ranges.forEach(range => range.oninput = () => {
    state.values[range.dataset.param] = range.valueAsNumber;
    update();
  });
  function setEvent(index) {
    const preset = item.presets[index];
    choices.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    panel.querySelector('.lab-event').innerHTML = (preset.fact ?
      `<p><a href="${preset.url}" target="_blank" rel="noopener">${preset.source} ↗</a> ${preset.fact[lang]}</p>` : '') +
      (preset.assumption ? `<p><b>${ui('assume')}</b> ${preset.assumption[lang]}</p>` : '');
    ranges.forEach(range => range.value = state.values[range.dataset.param]);
    update();
  }
  choices.forEach((button,i) => button.onclick = () => {
    state.preset = i;
    state.values = [...item.presets[i].values];
    finance?.show(item.presets[i].group ?? 0);
    if (truck) panel.querySelectorAll('.finance-tabs button')[i===3?1:0].click();
    setEvent(i);
    onSelect(item.presets[i].node || item.initial);
  });
  panel.querySelector('.lab-tools button').onclick = () => {
    state.values = [...item.presets[state.preset].values];
    setEvent(state.preset);
  };
  setEvent(state.preset);
  return finance?.show;
}
