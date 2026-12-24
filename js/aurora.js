const canvas = document.querySelector('.ft-aurora');
const ctx = canvas.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const { sin } = Math;

// 预绘一束光：底缘明亮，向上逐渐消散。沿曲线叠放形成光幕。
const ray = document.createElement('canvas');
ray.width = 4;
ray.height = 128;
const brush = ray.getContext('2d');
const fade = brush.createLinearGradient(0,0,0,128);
for (const [stop,color] of [[0,'#168fd400'],[.22,'#148fca22'],[.54,'#0acbb768'],
  [.78,'#14eac6a0'],[.9,'#63ffcee6'],[.94,'#27dfb576'],[1,'#10c4df00']]) fade.addColorStop(stop,color);
brush.fillStyle = fade;
brush.fillRect(0,0,4,128);

// 平滑插值随机控制点，让光幕各段独立生长、消散，不做整幅往返平移。
const field = Float32Array.from({length:4096}, () => Math.random()*2-1);
function noise(x) {
  const i = Math.floor(x), f = x-i;
  const a = field[i & 4095], b = field[(i+1) & 4095];
  return a+(b-a)*f*f*(3-2*f);
}

function paint(t) {
  const {width:w,height:h} = canvas;
  ctx.resetTransform();
  ctx.clearRect(0,0,w,h);
  ctx.globalCompositeOperation = 'lighter';
  const drift = t*.17 + .35*noise(t*.12);
  for (let i=0;i<w;i++) {
    const u = i/w;
    const wave = noise(4*u-drift);
    const fold = noise(10*u+drift*.64+120);
    const crest = noise(7*u-drift*1.6+350);
    // 亮边沿页脚底部起伏，光丝向上延伸到地图后方。
    const y = .975 + .037*wave + .018*fold + .01*crest + .015*sin(9*u+wave*3);
    // 长短不一的光丝从同一条下沿向上散开，不再另画平行的回声线。
    const plume = noise(23*u+t*.28+710);
    const strand = noise(96*u-drift+970);
    const height = h*(.74+.14*crest+.16*plume+.08*strand);
    ctx.setTransform(1,0,.13*fold-.15*wave+.035*plume,1,i,y*h);
    ctx.globalAlpha = (.24+.09*crest+.04*wave)*(.94+.19*plume+.2*strand);
    ctx.drawImage(ray,-1,-height*.91,2,height);
  }
}

// 仅在页脚可见时运行，限制画布分辨率和帧率。
let visible = false, frame, last = 0;
function tick(now) {
  if (now-last >= 40) {
    paint(now/1000);
    last = now;
  }
  frame = requestAnimationFrame(tick);
}
function sync() {
  cancelAnimationFrame(frame);
  if (!visible || document.hidden || !canvas.clientWidth) return;
  const scale = Math.min(1,1100/canvas.clientWidth);
  canvas.width = Math.round(canvas.clientWidth*scale);
  canvas.height = Math.round(canvas.clientHeight*scale);
  paint(reduced.matches ? 0 : performance.now()/1000);
  if (!reduced.matches) frame = requestAnimationFrame(tick);
}
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  sync();
}).observe(canvas);
new ResizeObserver(sync).observe(canvas);
reduced.addEventListener('change',sync);
document.addEventListener('visibilitychange',sync);
window.addEventListener('pageshow',sync);
