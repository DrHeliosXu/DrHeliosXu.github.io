// GitHub Pages 发布时生成多语言页面；不改写源模板或归档。
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import { aliases, menuLanguages, orderedLanguages, routes } from '../js/language-order.mjs';
import { buildLocalePacks } from './locale-packs.mjs';
import { biographyHtml } from '../js/biography.mjs';
const site = 'https://dr.h-xu.com';
const read = file => fs.readFileSync(file,'utf8');
// 旧站仅移除发布副本中的计数控件，原始归档不变。
if (fs.existsSync('_site/arxiv')) {
  for (const file of fs.readdirSync('_site/arxiv',{recursive:true})) {
    if (!file.endsWith('.html')) continue;
    const path = join('_site/arxiv',file);
    const html = read(path);
    const clean = html.replace(/<a\b[^>]*href=["']https:\/\/info\.flagcounter\.com\/D897["'][^>]*>\s*<img\b[^>]*flagcounter\.com\/count[^>]*>\s*<\/a>/gi,'')
      .replace(/<img\b[^>]*flagcounter\.com\/count[^>]*>/gi,'');
    if (clean !== html) fs.writeFileSync(path,clean);
  }
}
const snapshotText = process.argv[2] ? read(process.argv[2]) : null;
const snapshot = snapshotText && JSON.parse(snapshotText);
function data(name) {
  if (snapshot && name === 'essays') return {ESSAYS:snapshot.essays};
  if (snapshot && name === 'works.default') return snapshot.works;
  const result = JSON.parse(read('data/'+name+'.json'));
  if (snapshot && name === 'interface') {
    for (const [lang, text] of Object.entries(snapshot.biography)) result.STRINGS[lang].biography = text;
  }
  return result;
}
const {STRINGS,LANG_META} = data('interface');
const {ESSAYS} = data('essays');
const {FIELD_STORIES,TEA} = data('research');
const {CV_STAGES} = data('career');
const dictionary = data('tongwen');
const works = data('works.default').filter(w=>w.Type==='Academic_Article').reverse();
const template = read('index.html');
const traditional = s => s.replace(/[\u3400-\u9fff]/g,c=>dictionary[c]||c).replaceAll('之余','之餘');
const tags = {de:'de',en:'en',zh:'zh-Hans',tw:'zh-Hant',fr:'fr',ja:'ja',ko:'ko'};
const languages = orderedLanguages(LANG_META).filter(([key]) => Object.hasOwn(routes,key));
const descriptions = {
  ko:'취리히 연방공대에서 박사 학위를 받은 쉬홍의 연구와 발자취. 에너지 소재부터 수소 산업과 핵심 광물, 중국과 유럽의 에너지 정책까지.',
  ja:'チューリヒ工科大学で博士号を取得した徐泓の研究と歩み。エネルギー材料から水素産業、重要鉱物、欧州と中国のエネルギー政策まで。',
  en:'Dr. Hong Xu, ETH Zurich PhD, connects energy materials research with hydrogen strategy, critical minerals and energy policy in China and Europe.',
  de:'Hong Xu verbindet Materialforschung, Industriestrategie und Energiepolitik in China und Europa. Promoviert an der ETH Zürich.',
  fr:'Docteur de l’ETH Zurich, Hong Xu relie la recherche sur les matériaux aux stratégies industrielles et aux politiques de l’énergie en Chine et en Europe.',
  zh:'徐泓博士，苏黎世联邦理工新能源博士，研究涵盖新能源材料、关键矿产、氢能产业战略、技术经济分析与中欧能源政策。',
  tw:'徐泓博士，蘇黎世聯邦理工新能源博士，研究涵蓋新能源材料、關鍵礦產、氫能產業戰略、技術經濟分析與中歐能源政策。'
};
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const person = {'@type':'Person','@id':site+'/#person',name:'Hong Xu',alternateName:['徐泓','Dr. Hong Xu'],
  url:site+'/',image:site+'/assets/sls-experiment-1440.webp',
  sameAs:['https://www.linkedin.com/in/xuhong','https://scholar.google.com/citations?user=UNchM2kAAAAJ'],
  alumniOf:['ETH Zurich','Technical University of Munich','Beijing Jiaotong University'].map(name=>({'@type':'CollegeOrUniversity',name})),
  knowsAbout:['Energy materials','Hydrogen','Fuel cells','Critical minerals','Energy policy','Techno-economic analysis']};
const urls = [];
function publish(lang,slug,html,title,description) {
  const path = routes[lang]+slug, url=site+path;
  const schema = {'@context':'https://schema.org',url,inLanguage:tags[lang],description,
    ...(slug ? {'@type':'Article',headline:title,author:person,image:person.image} : {'@type':'ProfilePage',name:title,mainEntity:person})};
  const head = [
    '<title>'+esc(title)+'</title>',
    '<meta name="description" content="'+esc(description)+'">',
    '<link rel="canonical" href="'+url+'">',
    ...Object.keys(routes).concat('x-default').map(k=>'<link rel="alternate" hreflang="'+(tags[k]||k)+'" href="'+site+(routes[k]||routes.en)+slug+'">'),
    ...Object.entries({title,description,url,type:slug?'article':'profile',image:person.image,site_name:'Dr. Hong Xu'}).map(([k,v])=>'<meta property="og:'+k+'" content="'+esc(v)+'">'),
    '<meta name="twitter:card" content="summary_large_image">',
    '<script type="application/ld+json">'+JSON.stringify(schema).replaceAll('<','\\u003c')+'</script>'
  ].join('\n');
  const dir=join('_site',path);
  fs.mkdirSync(dir,{recursive:true});
  assert(html.includes('</head>') && !urls.includes(url));
  fs.writeFileSync(join(dir,'index.html'),html.replace('</head>',()=>head+'\n</head>'));
  urls.push(url);
}

function publishRedirect(from, to) {
  const dir = join('_site', from);
  fs.mkdirSync(dir, {recursive:true});
  fs.writeFileSync(join(dir,'index.html'), `<!doctype html>
<meta charset="utf-8">
<title>Dr. Hong Xu</title>
<link rel="canonical" href="${site + to}">
<script>location.replace(${JSON.stringify(to)} + location.search + location.hash);</script>
<a href="${to}">Dr. Hong Xu</a>
`);
}

// 根入口只负责选语，避免自动跳转前预加载另一种语言的资源。
fs.mkdirSync('_site/js',{recursive:true});
fs.writeFileSync('_site/index.html', String.raw`<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Dr. Hong Xu</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<script type="module">
  import {routes, aliases, preferredLocale, defaultLocale} from '/js/language-order.mjs?v=4';
  const url = new URL(location.href);
  const requested = (url.searchParams.get('lang') || '').toLowerCase();
  let lang = Object.hasOwn(aliases, requested) ? aliases[requested] : preferredLocale(navigator);
  if (!lang) {
    try {
      const {locateEntry} = await import('/js/visitor.mjs');
      lang = defaultLocale(await locateEntry());
    } catch { lang = 'en'; }
  }
  url.pathname = routes[lang];
  url.searchParams.delete('lang');
  // 根地址跳转只传来源分类，不保存网址。
  try {
    const host = document.referrer && new URL(document.referrer).hostname;
    sessionStorage.setItem('pb:arrival', JSON.stringify([Date.now(), !host ? 'direct' :
      /(^|\.)linkedin\.com$/.test(host) ? 'linkedin' : /^scholar\.google\./.test(host) ? 'scholar' :
      /(^|\.)google\./.test(host) ? 'google' : 'other']));
  } catch {}
  location.replace(url);
</script>
<noscript>${languages.map(([k,meta])=>'<a href="'+routes[k]+'">'+esc(meta.label)+'</a>').join(' · ')}</noscript></html>`);
buildLocalePacks(data);
const visitorSnapshot = data('visitors');
if (snapshot?.visitors) {
  visitorSnapshot.counts = snapshot.visitors;
  visitorSnapshot.date = new Date().toISOString().slice(0,10);
  visitorSnapshot.source = 'Visitors';
}
for (const name of ['visitors','visitors.default'])
  fs.writeFileSync('_site/data/'+name+'.json', JSON.stringify(visitorSnapshot));
const {buildKana} = await import('./build-kana.mjs');
await buildKana();
fs.copyFileSync('js/kana.mjs','_site/js/kana.mjs');
if (snapshot) {
  const digest = createHash('sha256').update(snapshotText).digest('hex');
  fs.writeFileSync('_site/data/sheets-version.json', JSON.stringify({
    digest, works:snapshot.works.length, essays:snapshot.essays.length
  }));
  fs.writeFileSync('_site/data/metrics.default.json', JSON.stringify({values:snapshot.metrics}));
} else {
  fs.copyFileSync('data/metrics.default.json','_site/data/metrics.default.json');
}
publishRedirect('/zh-hant/', routes.tw);

// 语言子目录共用根目录资源；模块相对导入仍以各自的 JS 文件为基准。
fs.copyFileSync('js/language-order.mjs','_site/js/language-order.mjs');
fs.copyFileSync('js/visitor.mjs','_site/js/visitor.mjs');
fs.copyFileSync('js/analytics.mjs','_site/js/analytics.mjs');
fs.copyFileSync('js/interest.mjs','_site/js/interest.mjs');
fs.copyFileSync('js/metrics.js','_site/js/metrics.js');
fs.copyFileSync('js/biography.mjs','_site/js/biography.mjs');
fs.copyFileSync('js/hanja.mjs','_site/js/hanja.mjs');
fs.copyFileSync('js/chinese.mjs','_site/js/chinese.mjs');
fs.copyFileSync('js/journal-covers.mjs','_site/js/journal-covers.mjs');
fs.copyFileSync('js/work-images.js','_site/js/work-images.js');
for(const file of ['main','hero','weather','hero-engine']){
  const src='js/'+file+'.js';
  const js=read(src).replace(/(['"`])(?:\.\/)?(assets|images)\//g,'$1/$2/');
  fs.writeFileSync('_site/'+src,js);
}
for (const [lang,base] of Object.entries(routes)) {
  const local = item => item[lang] ?? (lang==='tw' ? JSON.parse(traditional(JSON.stringify(item.zh))) : item.en);
  const dict = local(STRINGS);
  const links = (slug, options = languages)=>options.map(([k,meta])=>'<a hreflang="'+tags[k]+'" href="'+routes[k]+slug+'">'+esc(meta.label)+'</a>').join(' · ');
  const essays = [...ESSAYS].sort((a,b) => Number(b.year) - Number(a.year) || Number(b.month || 0) - Number(a.month || 0)).map(e=>{
    const title=local(e.title),slug='essays/'+e.id+'/';
    if(e.body){
      const paragraphs=local(e.body).map(p=>'<p>'+esc(p)+'</p>').join('\n');
      const html=`<!doctype html><html lang="${tags[lang]}" data-locale="${lang}" data-article="${esc(e.id)}"><head><meta charset="utf-8">
<script type="module" src="/js/analytics.mjs?v=interest1"></script>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>html{color-scheme:light dark}@media(max-width:760px){html:is(:lang(en),:lang(fr),:lang(de)){font-size:93.75%}}body{max-width:42rem;margin:auto;padding:2rem 6%;font:1.1rem/1.85 Georgia,serif}nav,footer{font:1rem/1.8 system-ui}a{color:inherit;text-underline-offset:.25em}h1{font-weight:500;line-height:1.3;text-wrap:balance}footer{margin-top:3rem;border-top:1px solid;padding-block:1rem}</style>
</head><body><nav><a href="${base}#essays">Dr. Hong Xu · ${esc(dict.nav_essays)}</a></nav>
<main><article><h1>${esc(title)}</h1><p>Dr. Hong Xu · ${e.year}</p>${paragraphs}</article></main>
<footer>${links(slug)}</footer>${lang === 'ko' ? `<script type="module">
  import { renderMixed } from '/js/hanja.mjs';
  try {
    if (localStorage.getItem('pb:hanja') === 'true') renderMixed(document.querySelector('article'), true);
  } catch { /* 隐私模式下保留韩文原稿 */ }
</script>` : ''}</body></html>`;
      publish(lang,slug,html,title,local(e.excerpt));
      if (lang === 'en') publishRedirect('/'+slug,base+slug);
      if (lang === 'tw') publishRedirect('/zh-hant/'+slug,base+slug);
    }
    return '<p><a href="'+esc(e.url||base+slug)+'">'+esc(title)+'</a></p>';
  }).join('');
  let html=template.replace('<html lang="en">','<html lang="'+tags[lang]+'" data-page="'+lang+'">')
    .replace(/const homeLanguageRoutes = .*?;/, 'const homeLanguageRoutes = '+JSON.stringify(routes)+';')
    .replace(/const legacy = .*?;/, 'const legacy = '+JSON.stringify(aliases)+';')
    .replace(/(<script id="firstFrame" type="application\/json">)(.+?)(<\/script>)/,(_,start,json,end)=>
      start+JSON.stringify({[lang]:JSON.parse(json)[lang]})+end)
    .replace(/\.\/data\/(hero|content)\.json/g,'/data/locales'+(lang==='tw'?routes.zh:base)+'$1.json')
    .replace('href="/" class="brand"', 'href="'+base+'" class="brand"')
    .replace(/<title>.*?<\/title>/,'').replace(/\.\/(assets|images|js|data|style\.css|hero\.css)/g,'/$1')
    .replace(/(<(\w+)[^<>]*data-i18n="([^"]+)"[^>]*>)[^<>]*(<\/\2>)/g,(_,start,tag,key,end)=>{
      return start+esc(dict[key])+end;
    });
  const fill=(id,body)=>{
    const marker=new RegExp('(<div[^>]* id="'+id+'"[^>]*>)(</div>)');
    assert(marker.test(html),id);
    html=html.replace(marker,(_,a,b)=>a+body+b);
  };
  fill('langMenu',links('',menuLanguages(LANG_META,lang === 'tw' ? 'tw' : 'zh')));
  fill('biography',biographyHtml(lang === 'tw' ? STRINGS.zh.biography : dict.biography, lang === 'tw' ? traditional : undefined));
  // 静态页面和动态列表使用同一份已验证快照。
  fill('essayGrid','<noscript>'+essays+'</noscript>');
  fill('fieldStories',FIELD_STORIES.filter(s=>!s.hidden).map(s=>'<article><h3>'+esc(local(s.title))+'</h3>'+s.sides.map(x=>'<p>'+esc(local(x.body))+'</p>').join('')+'</article>').join(''));
  fill('atlasReading',CV_STAGES.flatMap(s=>[s.academia,s.industry]).map(c=>'<p>'+esc(local(c.org))+' · '+esc(local(c.role))+'</p>').join(''));
  fill('worksList','<noscript>'+works.map(w=>{
    const title=esc(lang==='zh'?w.Title_CN || w.Title_EN:lang==='tw'?traditional(w.Title_CN || w.Title_EN):lang==='de'?(w.Title_DE || w.Title_EN):lang==='ko'?(w.Title_KR || w.Title_EN):lang==='ja'?(w.Title_JP || w.Title_EN):w.Title_EN);
    return '<p>'+esc(w.Year)+' · '+(/^https?:/.test(w.Link)?'<a href="'+esc(w.Link)+'">'+title+'</a>':title)+'</p>';
  }).join('')+'</noscript>');
  const scene=local(data('hero').HERO).scenes[0];
  html=html.replace(/(<h2 id="sceneTitle">)[^<]*/,(_,start)=>start+esc(scene[2]))
    .replace('id="sceneText"></span>','id="sceneText">'+esc(scene[3])+'</span>')
    .replace('id="teaHeadline" hidden></h3>','id="teaHeadline">'+esc(local(TEA.cases[0].brief.headline))+'</h3>')
    .replace('decoding="async" alt=""','decoding="async" loading="lazy" alt="'+esc(dict.hong_alt)+'"');
  publish(lang,'',html,dict.page_title,descriptions[lang]);
}
fs.writeFileSync('_site/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(url=>'  <url><loc>'+url+'</loc></url>').join('\n')+'\n</urlset>\n');
console.log('已生成页面：',urls.length);
// 发布前核对每个规范地址和对应语言页。
for (const url of urls) {
  const html = read(join('_site',new URL(url).pathname,'index.html'));
  assert(html.includes('<link rel="canonical" href="'+url+'">'));
  const variants = [...html.matchAll(/<link rel="alternate" hreflang="[^"]+" href="([^"]+)">/g)];
  assert.equal(variants.length,Object.keys(routes).length+1);
  for(const [,target] of variants) assert(urls.includes(target),target);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
  assert.equal(schema.url,url);
  assert(!html.includes('>undefined<'),url);
}
