// 同线路、等里程，铂只在首装和期末回收时结算。
export function truckCosts([pt,load,recovery,grant,h2,electricity,diesel,annual]) {
  const km = annual*8;
  const grams = 200*load;
  const metal = grams*pt*(1-.8*recovery/100);
  const rows = [
    [(800000+metal-grant)/km,.08*h2,.25],
    [550000/km,1.6*electricity,.18],
    [350000/km,.35*diesel,.35]
  ];
  const totals = rows.map(row=>row.reduce((a,b)=>a+b));
  const ceiling = (Math.min(...totals.slice(1))-rows[0][0]-rows[0][2])/.08;
  return {grams,metal,rows,totals,ceiling};
}

// 以欧元计价。只汇总末端订单；各渠道的可用量与实际采购量分开。
export function hydrogenBalance(item, state) {
  const p = Object.fromEntries(item.params.map(({key},i)=>[key,state.values[i] ?? item.presets[0].values[i]]));
  const cleared = p.volume*p.access/100;
  let recycled = 0, spot = 0;
  let orders = item.columns[2].nodes.reduce((sum,n)=>sum+(n.quantity || 0),0);
  for (const n of item.market.reserve) {
    if (!state.active.includes(n.id)) continue;
    if (n.side) orders += n.quantity;
    else if (n.id==='recycler') recycled += n.quantity;
    else if (n.id==='trader') spot += n.quantity;
  }
  const stock = cleared+recycled+spot;
  const result = simulate('ir',[p.loading,stock]);
  // MW × 1000 kW/MW × 小时 ÷ (kWh/kg) ÷ 1000 kg/t
  const tonnesPerMW = p.hours/50;
  const installed = Math.min(100,result.capacity);
  const supply = installed*tonnesPerMW;
  const siteGap = Math.max(0,orders-100*tonnesPerMW);
  const extraIr = Math.max(0,Math.min(100,orders/tonnesPerMW)*p.loading-stock);
  const used = Math.min(stock,100*p.loading);
  const secondary = Math.min(recycled,used);
  const primary = Math.min(cleared,used-secondary);
  const local = Math.max(0,used-secondary-primary);
  const duties = primary*1000*p.irPrice*p.tariff/100;
  const outlay = (primary+secondary*.85+local*1.2)*1000*p.irPrice+duties;
  const equipment = p.equipment*100000;
  const capital = equipment+outlay;
  const debt = capital*p.debt/100;
  // 税前项目现金流：债息已在资本成本中体现，不能再从经营现金流扣除。
  const wacc = (p.debt*p.interest+(100-p.debt)*p.equity)/10000;
  const annuity = years=>wacc===0 ? years : (1-(1+wacc)**-years)/wacc;
  const factor = annuity(15);
  const salvage = used*1000*p.irPrice*p.recovery/100*.7/(1+wacc)**15;
  const kg = Math.min(supply,orders)*1000;
  const annualAid = p.grant*p.eligible/100*kg;
  const energy = p.power*.05;
  const fixed = p.fixed*100000;
  const operating = (p.sale-energy)*kg-fixed;
  const npv = operating*factor+annualAid*annuity(10)+salvage-capital;
  const costs = kg ? {
    equipment:equipment/(kg*factor), metal:(outlay-salvage)/(kg*factor),
    power:energy, fixed:fixed/kg
  } : null;
  const lcoh = kg ? Object.values(costs).reduce((a,b)=>a+b,0) : null;
  const aid = kg ? annualAid*annuity(10)/(kg*factor) : 0;
  const breakEven = kg ? lcoh-aid : null;
  return {...result,stock,orders,supply,margin:supply-orders,siteGap,extraIr,
    installed,primary,secondary,local,cleared,duties,outlay,capital,debt,wacc,salvage,
    sold:kg/1000,cash:operating+annualAid,npv,costs,lcoh,aid,breakEven};
}

// 透明的情景算式，所有输入均为假设值。单位见各案例说明。
export function simulate(id, inputs, policy = {}) {
  const [a,b] = inputs;
  switch (id) {
    case 'drive': {
      const [capacity, consumption, gain, price, premium] = inputs;
      const range = 100 * capacity / consumption;
      // 同续航时，所需容量按续航倍率的倒数缩减。
      const saved = capacity * gain / (100 + gain);
      return {range, extra:range*gain/100, saved, gross:saved*price, net:saved*price-premium};
    }
    case 'brief': return {cost:a*b, kg:b*100};
    case 'ir': {
      // kg / (g/kW) 的数值即 MW，比较目标为 100 MW。
      const capacity = b / a;
      return { capacity, balance: b - 100 * a };
    }
    case 'pt': {
      // 服役终点恰好到期时，不再购置下一台电堆。
      const stacks = Math.ceil(24000 / b);
      return { stacks, platinum: stacks * 100 * a, life: b };
    }
    case 'sic': {
      const good = Math.floor(200 * a / 100);
      const available = Math.floor(good / b);
      const sets = Math.min(available, policy.magnets ?? available);
      const duty = 10 * b * (policy.duty ?? 0);
      return { good, sets, available, spare: good - sets*b, duty, price: 10*b + duty };
    }
    default: throw new Error('未知情景：' + id);
  }
}
