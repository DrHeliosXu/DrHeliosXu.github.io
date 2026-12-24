// 使用 libwebp 生成列表预览，查看大图时仍使用原文件。
import {readdirSync, mkdirSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const dir = 'assets/works';
const manifest = {};
mkdirSync(dir+'/preview',{recursive:true});
for (const file of readdirSync(dir).sort()) {
  const match = /^([A-Z]\d+(?:-2)?)\.(png|jpe?g|webp)$/i.exec(file);
  if (!match) continue;
  const id = match[1];
  if (manifest[id]) throw Error('重复的图片编号：'+id);
  const input = dir+'/'+file;
  const info = execFileSync('sips',['-g','pixelWidth','-g','pixelHeight',input],{encoding:'utf8'});
  const w = Number(info.match(/pixelWidth: (\d+)/)[1]);
  const h = Number(info.match(/pixelHeight: (\d+)/)[1]);
  const ratio = Math.min(1,Math.max(320/w,180/h));
  execFileSync('cwebp',['-quiet','-q','88','-m','6','-resize',String(Math.round(w*ratio)),String(Math.round(h*ratio)),input,'-o',dir+'/preview/'+id+'.webp']);
  manifest[id] = file;
}
writeFileSync('js/work-images.js','// 由 scripts/work-images.mjs 生成，保留文件名大小写。\nexport default '+JSON.stringify(manifest,null,2)+';\n');
console.log(Object.keys(manifest).length);
