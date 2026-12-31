// 从原始线稿生成双尺寸资源。仅在更新城市图片时运行，需要安装 cwebp。
import {execFileSync} from 'node:child_process';
import {mkdirSync, readdirSync, statSync} from 'node:fs';

const root = 'assets/skylines';
const files = readdirSync(root).filter(name => name.endsWith('.webp'));
for (const width of [768, 1200]) {
  mkdirSync(`${root}/${width}`, {recursive:true});
  let bytes = 0;
  for (const name of files) {
    const target = `${root}/${width}/${name}`;
    execFileSync('cwebp', ['-quiet', '-resize', String(width), '0', '-m', '6',
      '-q', '84', `${root}/${name}`, '-o', target]);
    bytes += statSync(target).size;
  }
  console.log(width, files.length, bytes);
}
