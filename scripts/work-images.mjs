// 使用 libwebp 生成列表预览，查看大图时仍使用原文件。
import {readdirSync, mkdirSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const dir = 'assets/works';
const manifest = {};
mkdirSync(dir+'/preview/journals',{recursive:true});
mkdirSync(dir+'/mobile/journals',{recursive:true});
const journals = readdirSync(dir+'/journals').map(file => 'journals/'+file);
for (const file of [...readdirSync(dir), ...journals].sort()) {
  const match = /^([A-Z]\d+(?:-2)?|journals\/[a-z0-9-]+)\.(png|jpe?g|webp)$/i.exec(file);
  if (!match) continue;
  const id = match[1];
  if (manifest[id]) throw Error('重复的图片编号：'+id);
  const input = dir+'/'+file;
  const info = execFileSync('sips',['-g','pixelWidth','-g','pixelHeight',input],{encoding:'utf8'});
  const w = Number(info.match(/pixelWidth: (\d+)/)[1]);
  const h = Number(info.match(/pixelHeight: (\d+)/)[1]);
  for (const [folder,width,height] of [['preview',320,180],['mobile',132,156]]) {
    if (folder === 'preview' && process.argv.includes('--mobile-only')) continue;
    // 手机卡片为 44×52，按三倍像素密度保留居中裁切所需的细节。
    const ratio = Math.min(1,Math.max(width/w,height/h));
    const args = ['-quiet','-q',folder === 'mobile' ? '82':'88','-m','6'];
    if (folder === 'mobile' && ratio < 1) {
      const cw = Math.round(width/ratio), ch = Math.round(height/ratio);
      args.push('-crop',String(Math.floor((w-cw)/2)),String(Math.floor((h-ch)*.4)),String(cw),String(ch));
      args.push('-resize',String(width),String(height));
    } else args.push('-resize',String(Math.round(w*ratio)),String(Math.round(h*ratio)));
    execFileSync('cwebp',[...args,input,'-o',dir+'/'+folder+'/'+id+'.webp']);
  }
  manifest[id] = file;
}
writeFileSync('js/work-images.js','// 由 scripts/work-images.mjs 生成，保留文件名大小写。\nexport default '+JSON.stringify(manifest,null,2)+';\n');
console.log(Object.keys(manifest).length);
