// 坐标从己方底线向河面计数；横屏和竖屏分别保存用户调整过的阵型。
export function geometry(width, market = false) {
  const vertical = width < 680;
  const river = vertical ? 82 : Math.max(106, Math.min(124, width * .115));
  const across = vertical ? (width > 460 ? 12 : 8) : 10;
  const depth = vertical ? (market ? 9 : 7) : width < 920 ? 9 : 12;
  const unit = vertical ? width / across : (width - river) / (2 * depth);
  const height = vertical ? 2 * unit * depth + river : across * unit;
  return { vertical, width, height, river, unit, depth, across };
}

export function startPoint(g, index, count) {
  if (index === 0) return [1, g.across / 2];
  if (count === 6) {
    const mid = g.across/2;
    const behind = Math.round(g.depth*.42);
    if (g.vertical) return [[3,1],[3,g.across-1],[6,1],[8,mid],[6,g.across-1]][index-1];
    return [[behind,3],[behind,7],[g.depth-2,1],[g.depth-2,mid],[g.depth-2,9]][index-1];
  }
  if (g.vertical) return [index + 1, index % 2 ? 1 : g.across-1];
  // 中排留给主将的长标题，避免平板上两枚棋子的标签挤在同一行。
  const row = count === 4 ? [2,4,8][index-1] : Math.round(g.across * (index-.5) / (count-1));
  return [g.depth - (index % 2 ? 3 : 2), row];
}

export function toScreen(g, side, [d,r]) {
  const along = d*g.unit, cross = r*g.unit;
  if (g.vertical) return [cross,side ? g.height-along : along];
  return [side ? g.width-along : along,cross];
}

export function snapped(g, side, x, y) {
  const along = g.vertical ? (side ? g.height-y : y) : (side ? g.width-x : x);
  const cross = g.vertical ? x : y;
  const clamp = (v,max) => Math.min(max-1,Math.max(1,Math.round(v/g.unit)));
  return [clamp(along,g.depth),Math.max(g.firstRow || 1,clamp(cross,g.across))];
}

function drawGrid(g) {
  let lines = '', palace = '';
  for (const side of [0,1]) {
    const at = (d,r) => toScreen(g,side,[d,r]).join(' ');
    for (let d=0; d<=g.depth; d++) lines += 'M'+at(d,0)+'L'+at(d,g.across);
    for (let r=0; r<=g.across; r++) lines += 'M'+at(0,r)+'L'+at(g.depth,r);
    const mid = g.across/2;
    palace += 'M'+at(0,mid-1)+'L'+at(2,mid+1)+'M'+at(0,mid+1)+'L'+at(2,mid-1);
  }
  return `<path class="grid-lines" d="${lines}"/><path class="palace" d="${palace}"/>`;
}

// 直线若穿过第三枚棋子，沿法向偏移控制点，仍从两枚棋子的圆心起止。
export function connection([x,y],[u,v],obstacles,width,height) {
  const length = Math.hypot(u-x,v-y);
  const nx = (y-v)/length, ny = (u-x)/length;
  const start = 'M'+x+' '+y, end = u+' '+v;
  let best = Infinity, route;
  for (const shift of [0,60,-60,110,-110,165,-165]) {
    const cx = (x+u)/2+nx*shift, cy = (y+v)/2+ny*shift;
    let score = Math.abs(shift);
    for (let i=1;i<32;i++) {
      const t = i/32, a = 1-t;
      const px = a*a*x+2*a*t*cx+t*t*u, py = a*a*y+2*a*t*cy+t*t*v;
      if (px<2 || py<2 || px>width-2 || py>height-2) score+=10000;
      for (const [ox,oy,r] of obstacles) {
        if ((px-ox)**2+(py-oy)**2 < (r+5)**2) score+=200;
      }
    }
    if (score<best) {
      best=score;
      route=start+(shift?' Q'+cx+' '+cy+' ':' L')+end;
    }
    if (!score) break;
  }
  return route;
}

export function briefGeometry(width, mobileWestern = false) {
  if (width < 670 || mobileWestern) {
    const river = Math.min(98,Math.max(74,width*.22));
    const depth = Math.max(5,Math.round((width-river)/46));
    const unit = (width-river)/(2*depth);
    const across=12;
    return {width,river,depth,unit,across,height:across*unit,vertical:false,firstRow:3,compact:true};
  }
  const river = Math.max(78, width*.12);
  const depth = Math.max(4,Math.round((width-river)/72));
  const unit = (width-river)/(2*depth);
  const across = 8;
  return {width,river,depth,unit,across,height:across*unit,vertical:false,firstRow:2};
}

export function playFlow(graph,edges) {
  graph.querySelectorAll('.pulse').forEach(dot=>dot.remove());
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const {from,to,path} of edges) {
    if (!path.classList.contains('on-route')) continue;
    const dot = document.createElementNS(path.namespaceURI,'circle');
    dot.setAttribute('class','pulse');
    dot.setAttribute('r','4.5');
    const motion = document.createElementNS(path.namespaceURI,'animateMotion');
    motion.setAttribute('path',path.getAttribute('d'));
    motion.setAttribute('dur','0.68s');
    motion.setAttribute('begin','indefinite');
    dot.append(motion);
    path.parentNode.append(dot);
    dot.style.visibility='hidden';
    const delay = graph.querySelector('.tea-river [data-node="'+from+'"]') ? 760 : 0;
    setTimeout(()=>{
      if (!dot.isConnected) return;
      dot.style.visibility='visible';
      motion.beginElement();
    },delay);
    motion.onend=()=>dot.remove();
    setTimeout(()=>dot.remove(),delay+690);
  }
}

export function mountBoard(graph, state, edges, market, caseId) {
  const brief = graph.classList.contains('brief');
  const drive = brief && caseId === 'drive';
  const svg = graph.querySelector('svg');
  const grid = svg.querySelector('g');
  const banks = [...graph.querySelectorAll('.tea-bank')].map(bank=>[...bank.querySelectorAll('button')]);
  const middle = [...graph.querySelectorAll('.tea-river button')];
  // 仅在棋盘上提示复合词的断点，不改变原始标签或无障碍名称。
  if (brief && graph.matches(':lang(de)')) {
    for (const label of graph.querySelectorAll('.tea-bank button span')) {
      if (label.textContent === 'Nettoersparnis') label.innerHTML = 'Netto&shy;ersparnis';
    }
  }
  let g, layout, dragging;
  state.layouts ??= {};

  function draw() {
    const width = graph.getBoundingClientRect().width;
    if (!width) return;
    const mobileWestern = brief && matchMedia('(max-width:760px)').matches && graph.matches(':lang(en),:lang(fr),:lang(de)');
    g = brief ? briefGeometry(width,mobileWestern) : geometry(width,!!market);
    g.tight = mobileWestern && width < 310;
    const key = g.vertical ? 'portrait'+g.across : g.depth;
    if (brief) {
      const compact = !!g.compact;
      graph.classList.toggle('compact-board',compact);
      const front = Math.round(g.depth*.57), back = Math.round(g.depth*.28);
      // 窄屏西文棋盘向中线靠一格，为两侧长词多留一格宽度。
      const lane = g.depth - (width < 400 && mobileWestern ? 1 : 2);
      const points = {mine:[back-1,4],loading:[front,2],life:[front,4],reuse:[front,6],
        risk:[front,2],route:[front,4],buyer:[back-1,4],aid:[front,6]};
      // 按关联的经济变量排序，减少两岸交叉线，不改变棋子自身的编号。
      if (compact || drive) {
        const rank = button => {
          const id = button.dataset.node;
          const rows = middle.flatMap((mid,i)=>edges.some(({from,to}) =>
            (from===id && to===mid.dataset.node) || (to===id && from===mid.dataset.node)) ? [i] : []);
          return rows.reduce((sum,row)=>sum+row,0)/rows.length;
        };
        for (const bank of banks) {
          // 两侧主棋固定在中线，其他棋子仍按关联变量排序。
          const center = g.across/2;
          const rows = compact ? [center-2,center+2,center+4] : [2,4,6];
          bank.filter(btn=>!['mine','buyer'].includes(btn.dataset.node)).sort((a,b)=>rank(a)-rank(b)).forEach((btn,i)=>{
            points[btn.dataset.node] = [compact ? lane : front,rows[i]];
          });
        }
        if (compact) {
          points.mine = [lane,g.across/2];
          points.buyer = [lane,g.across/2];
        }
      }
      g.homes = [points.mine,points.buyer];
      layout = state.layouts['grid'+key+':'+g.across+compact+':'+lane] ??= banks.map(bank=>bank.map(btn=>points[btn.dataset.node]));
      middle.forEach((b,i)=>b.style.top = (i+1)*25+'%');
    } else if (market) {
      const saved = state.layouts[key] ??= {};
      layout = banks.map((bank,side)=>{
        const points = [];
        for (const [i,button] of bank.entries()) {
          const id = button.dataset.node;
          const target = saved[id] || (i<6 ? startPoint(g,i,6) : [g.vertical?5:3,i===6?1:g.across-1]);
          const pos = nearestFree(g,target,points);
          points.push(pos);
          saved[id] = pos;
        }
        return points;
      });
    } else layout = state.layouts[key] ??= banks.map(bank=>bank.map((_,i)=>startPoint(g,i,bank.length)));
    graph.classList.toggle('stacked',g.vertical);
    graph.style.height = g.height+'px';
    graph.style.setProperty('--river',g.river+'px');
    graph.style.setProperty('--unit',g.unit+'px');
    grid.innerHTML = drawGrid(g);
    if (brief) {
      const [x,y] = toScreen(g,0,g.homes[0]);
      const u = g.unit;
      const palace = grid.querySelector('.palace');
      palace.setAttribute('transform',`translate(${x} ${y}) scale(${u})`);
      palace.setAttribute('vector-effect','non-scaling-stroke');
      palace.setAttribute('d','M-1 -1H1V1H-1Z M-1 -1L1 1 M-1 1L1 -1 M-1 0H1 M0 -1V1');
      const mirror = palace.cloneNode();
      mirror.setAttribute('transform',`translate(${toScreen(g,1,g.homes[1]).join(' ')}) scale(${u})`);
      grid.append(mirror);
    }
    place();
    if (market) draw.key = key;
  }

  function place() {
    if (brief) graph.querySelectorAll('.pulse').forEach(dot=>dot.remove());
    let fits = true;
    const centers = new Map(), circles = new Map();
    banks.forEach((bank,side)=>{
      const points = layout[side].map(pos=>toScreen(g,side,pos));
      const labels = [];
      bank.forEach((button,i)=>{
        const [x,y] = points[i];
        centers.set(button.dataset.node,[[x,y],[x,y]]);
        button.style.left = x+'px';
        button.style.top = y+'px';
        const label = button.querySelector('span');
        const home = brief && layout[side][i].every((v,j)=>v===g.homes[side][j]);
        const gap = home && !g.compact ? g.unit+3 : button.querySelector('i').offsetWidth/2+(g.compact ? (g.tight ? 3 : 6) : 8);
        if (market || drive) circles.set(button.dataset.node,[x,y,button.querySelector('i').offsetWidth/2]);
        const left = g.vertical ? 0 : side ? g.width-g.depth*g.unit : 0;
        const right = g.vertical || side ? g.width : g.depth*g.unit;
        const preferRight = g.vertical ? (x === g.width/2 ? !side : x < g.width/2) : !!side !== (layout[side][i][0] <= g.depth/2);
        // 优先同一行，左右都没有空间时再沿竖线轻移标签。
        let best;
        const overlaps = (a,b) => a.l<b.r+2 && a.r+2>b.l && a.t<b.b+2 && a.b+2>b.t;
        const obstacles = points.flatMap(([px,py],j)=>{
          if (i===j) return [];
          const radius = bank[j].querySelector('i').offsetWidth/2+3;
          return [{l:px-radius,r:px+radius,t:py-radius,b:py+radius}];
        });
        for (const dir of [preferRight, !preferRight]) {
          const room = (dir ? right-x : x-left)-gap-(brief?3:9);
          if (room<(brief?28:36)) continue;
          for (const limit of new Set([room,Math.min(room,110)])) {
            label.style.maxWidth = Math.floor(limit)+'px';
            const w = label.offsetWidth, h = label.offsetHeight;
            const start = dir ? x+gap : x-gap-w;
            for (const shift of [0, -g.unit*.52, g.unit*.52, -g.unit, g.unit]) {
              const rect = {l:start,r:start+w,t:y+shift-h/2,b:y+shift+h/2};
              const top = g.vertical && side ? g.height-g.depth*g.unit : 0;
              const bottom = g.vertical && !side ? g.depth*g.unit : g.height;
              if (rect.t<top || rect.b>bottom || obstacles.some(b=>overlaps(rect,b))) continue;
              const flip = brief ? dir!==!!side : dir!==preferRight;
              const score = (labels.some(b=>overlaps(rect,b)) ? 1000 : 0)+h+Math.abs(shift)*2+(flip?(brief?32:6):0);
              if (!best || score<best.score) best={dir,limit,score,rect,shift};
            }
          }
        }
        if (!best || best.score>=1000) fits=false;
        if (!best && market) {
          label.style.maxWidth = Math.max(50,Math.max(right-x,x-left)-gap-6)+'px';
          label.style.top = '50%';
          label.style.left = right-x>x-left ? 'calc(50% + '+gap+'px)' : 'auto';
          label.style.right = right-x>x-left ? 'auto' : 'calc(50% + '+gap+'px)';
        } else if (best) {
          labels.push(best.rect);
          label.style.maxWidth = Math.floor(best.limit)+'px';
          label.style.top = 'calc(50% + '+best.shift+'px)';
          label.style.left = best.dir ? 'calc(50% + '+gap+'px)' : 'auto';
          label.style.right = best.dir ? 'auto' : 'calc(50% + '+gap+'px)';
        }
      });
    });
    const box = svg.getBoundingClientRect();
    for (const button of middle) {
      const dots = [...button.querySelectorAll('i')].map(dot=>{
        const r = dot.getBoundingClientRect();
        return [r.left+r.width/2-box.left,r.top+r.height/2-box.top];
      });
      centers.set(button.dataset.node,[dots[0],dots.at(-1)]);
      if (market) circles.set(button.dataset.node,[...dots[0],20]);
    }
    for (const {from,to,path} of edges) {
      const [x,y] = centers.get(from)[1], [u,v] = centers.get(to)[0];
      if (brief && (!drive || g.compact)) {
        const dx = (u-x)*.4;
        path.setAttribute('d',`M${x} ${y} C${x+dx} ${y},${u-dx} ${v},${u} ${v}`);
        continue;
      }
      if (market || drive) {
        const obstacles = [...circles].filter(([id])=>id!==from && id!==to).map(([,circle])=>circle);
        path.setAttribute('d',connection([x,y],[u,v],obstacles,g.width,g.height));
        continue;
      }
      const bend = g.vertical ? [x,y+(v-y)*.18,u,v-(v-y)*.18] : [x+(u-x)*.18,y,u-(u-x)*.18,v];
      path.setAttribute('d','M'+x+' '+y+' L'+bend.join(' ')+' '+u+' '+v);
    }
    return fits;
  }

  function move(side,i,x,y) {
    const pos = snapped(g,side,x,y);
    if (layout[side].some(([d,r])=>pos[0]===d && pos[1]===r)) return;
    const previous = layout[side][i];
    layout[side][i] = pos;
    if (!place()) {
      layout[side][i] = previous;
      place();
    } else if (market) {
      state.layouts[draw.key][banks[side][i].dataset.node] = pos;
    }
  }
  banks.forEach((bank,side)=>bank.forEach((button,i)=>{
    let moved = false;
    button.onpointerdown = e=>{
      if (!e.isPrimary || e.button !== 0 || dragging) return;
      const rect = button.getBoundingClientRect();
      dragging = {id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-rect.left-rect.width/2,dy:e.clientY-rect.top-rect.height/2};
      moved = false;
      button.setPointerCapture(e.pointerId);
    };
    button.onpointermove = e=>{
      if (dragging?.id !== e.pointerId || !button.hasPointerCapture(e.pointerId)) return;
      if (!moved && Math.hypot(e.clientX-dragging.x,e.clientY-dragging.y)<5) return;
      moved = true;
      button.classList.add('dragging');
      const box = graph.getBoundingClientRect();
      move(side,i,e.clientX-box.left-dragging.dx,e.clientY-box.top-dragging.dy);
    };
    button.onlostpointercapture = button.onpointercancel = e=>{
      if (dragging?.id !== e.pointerId) return;
      dragging = null;
      button.classList.remove('dragging');
    };
    button.addEventListener('click',e=>{
      if (moved && e.detail) e.stopImmediatePropagation();
      moved = false;
    },true);
    button.onkeydown = e=>{
      const step = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
      if (!step) return;
      e.preventDefault();
      const [x,y] = toScreen(g,side,layout[side][i]);
      move(side,i,x+step[0]*g.unit,y+step[1]*g.unit);
    };
  }));
  draw.drop = (side,event,slot)=>{
    const box = graph.getBoundingClientRect();
    let target = [g.vertical?5:3,slot?g.across-1:1];
    if (event) {
      const x = event.clientX-box.left, y = event.clientY-box.top;
      const d = g.vertical ? (side?g.height-y:y) : (side?g.width-x:x);
      if (x<0 || y<0 || x>g.width || y>g.height || d>g.depth*g.unit) return null;
      target = snapped(g,side,x,y);
    }
    const pos = nearestFree(g,target,layout[side]);
    return {pos,point:toScreen(g,side,pos)};
  };
  draw();
  return draw;
}

// 备用棋子只占空位，不覆盖原有阵型。
export function nearestFree(g,target,points) {
  let best, distance = Infinity;
  for (let d=1;d<g.depth;d++) for (let r=1;r<g.across;r++) {
    const score = (d-target[0])**2+(r-target[1])**2;
    if (score>=distance || points.some(([a,b])=>a===d && b===r)) continue;
    best = [d,r];
    distance = score;
  }
  return best;
}
