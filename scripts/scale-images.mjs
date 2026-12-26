import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync} from 'node:fs';
import {basename, extname, join} from 'node:path';

const root = new URL('../', import.meta.url);
const {FIELD_STORIES} = JSON.parse(readFileSync(new URL('data/research.json', root), 'utf8'));
const output = 'assets/scale/preview';
const widths = [360, 720];
const generated = new Set();
mkdirSync(new URL(output, root), {recursive:true});

for (const story of FIELD_STORIES.filter(story => !story.hidden)) {
  for (const side of story.sides) {
    for (const image of [side, side.companionImage].filter(Boolean)) {
      const source = image.thumb.split('?')[0];
      if (extname(source) === '.svg' || generated.has(source)) continue;
      generated.add(source);
      const name = basename(source, extname(source));
      for (const width of widths) {
        const resize = image.print[0] > width ? ['-resize', String(width), '0'] : [];
        execFileSync('cwebp', ['-quiet', '-q', '85', '-m', '6', ...resize,
          join('assets', source), '-o', join(output, `${name}-${width}.webp`)], {cwd:root});
      }
    }
  }
}

console.log(`已生成 ${generated.size} 张纵深图片的手机与桌面预览`);
