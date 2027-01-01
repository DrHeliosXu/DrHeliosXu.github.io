import {execFileSync, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, renameSync} from 'node:fs';

// 缓存放在预览目录外，不提交到仓库，也不随 Pages 发布。
const cache = 'node_modules/.cache/site-preview';
mkdirSync(cache, {recursive:true});
const backup = cache + '/snapshot.json';
const pending = cache + '/snapshot-' + process.pid + '.tmp';
const run = (cmd, ...args) => execFileSync(cmd, args, {stdio:'inherit'});
const sync = spawnSync(process.execPath, ['scripts/sync-sheets.mjs', pending, '--force'], {
  stdio:['ignore', 'inherit', 'pipe'], timeout:30000, encoding:'utf8'
});
let snapshot;
if (sync.status === 0) {
  if (sync.stderr) process.stderr.write(sync.stderr);
  snapshot = pending;
} else {
  console.warn(sync.error?.message || sync.stderr?.match(/(?:Error: |\[cause\]: )[^\n]+/g)?.at(-1) || '同步进程未完成');
  snapshot = existsSync(backup) ? backup : null;
  console.warn('表格同步失败，使用' + (snapshot ? '上次成功的本地快照' : '仓库默认数据'));
}

// 先复制资源，再构建语言子目录，避免覆盖构建时改写的资源路径。
mkdirSync('_site', {recursive:true});
run('rsync', '-aR', 'assets', 'images/wflags_svg', 'images/amcharts_weather_icons_1.0.0',
  'js', 'style.css', 'hero.css', 'favicon.ico', 'data/tongwen.json', 'data/footprints.json',
  'data/visitor-dots.json', 'data/visitors.default.json', 'data/visitors.json', '_site/');
run(process.execPath, 'scripts/build-search.mjs', ...(snapshot ? [snapshot] : []));
if (snapshot === pending) renameSync(pending, backup);

if (!process.argv.includes('--build-only')) {
  console.log('本地预览：http://127.0.0.1:5501/cn/');
  const server = spawnSync('python3', ['-m', 'http.server', '5501', '--bind', '127.0.0.1', '--directory', '_site'], {stdio:'inherit'});
  if (server.error) throw server.error;
  process.exitCode = server.status ?? 0;
}
