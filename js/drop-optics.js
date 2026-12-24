// 在稳定水滴的中央截面内追迹；接触平面是纤维床的近似，不模拟其内部散射。
const dot = (a,b) => a[0]*b[0]+a[1]*b[1];
// 125° 附近保留原来的 48 倍；更宽的角差平滑压缩，斜率始终为正。
export function illustratedOffset(delta) {
  const knee=.176*Math.PI/180;
  const excess=Math.max(0,Math.abs(delta)-knee);
  return Math.sign(delta)*48*(Math.min(Math.abs(delta),knee)+excess/(1+excess/knee));
}
function refract(d, normal, ratio) {
  const c=-dot(d,normal), k=1-ratio*ratio*(1-c*c);
  if(k<0)return null;
  return d.map((v,i)=>ratio*v+(ratio*c-Math.sqrt(k))*normal[i]);
}

export function traceCap(theta,radius,indices) {
  const bed=-.651, cy=bed-radius*Math.cos(theta);
  const deg=Math.PI/180;
  const t=Math.max(0,Math.min(1,(theta/deg-72)/53));
  const blend=t*t*(3-2*t);
  const polar=Math.min(theta*.75,(30+41*blend)*deg);
  const normal=[-Math.sin(polar),Math.cos(polar)];
  const entry=[radius*normal[0],cy+radius*normal[1]];
  // 扁平水滴用近水平光束，但光源始终在左上方。
  const angle=-(.4+6.6*blend)*deg;
  const incoming=[Math.cos(angle),Math.sin(angle)];
  const rays=indices.map(index=>{
    const inside=refract(incoming,normal,1/index);
    const chord=-2*radius*dot(normal,inside);
    const floor=inside[1]<0?(bed-entry[1])/inside[1]:Infinity;
    const length=Math.min(chord,floor);
    const end=entry.map((v,i)=>v+length*inside[i]);
    const outgoing=floor<=chord?null:refract(inside,[-end[0]/radius,(cy-end[1])/radius],index);
    const clearance=Math.max(0,Math.min(1,(end[1]-bed)/(.075*radius)));
    const transmission=outgoing?clearance*clearance*(3-2*clearance):0;
    return {index,inside,end,outgoing,transmission};
  });
  return {entry,incoming,rays};
}
