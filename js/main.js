import workFiles from './work-images.js?v=journals1';
import { workPhotos } from './journal-covers.mjs';
import { preferredLocale, menuLanguages, suggestedLanguages } from './language-order.mjs?v=4';
import { pageVisitor } from './visitor.mjs';
import { createHero } from './hero.js?v=tour2';
let mountBoard, playFlow, position, renderLab, marketColumns, mountDesk;
import { holidayKeys } from './holidays.js';
import { visitorSlogan } from './slogans.js?v=193';
import { normalizeWorks, workRemarkColumn, countWorks, pageOf, latestByType, sortEssays } from './metrics.js?v=counts1';

async function readData(name) {
  const url = new URL('../data/' + name + '.json', import.meta.url);
  // 主动刷新时使用独立地址，避免复用浏览器预加载的旧语言包。
  const refresh = document.documentElement.dataset.refresh;
  if (refresh) url.searchParams.set('_refresh', refresh);
  const res = await fetch(url, {cache:refresh ? 'reload' : 'no-cache'});
  if (!res.ok) throw new Error('无法载入：' + name);
  return res.json();
}

const initialLocale = document.documentElement.dataset.locale;
const lang = initialLocale === 'tw' ? 'zh' : initialLocale;
const displayLocale = () => document.documentElement.dataset.locale;
const saved = languageTransfer;
const readLocal = name => readData('locales' + homeLanguageRoutes[lang] + name);
const visitorPromise = pageVisitor();
const fieldStories = document.getElementById('fieldStories');
const fieldTabs = document.getElementById('fieldTabs');
const fieldSelect = document.getElementById('fieldSelect');
const fieldPicker = fieldSelect.parentElement;
const fieldOptions = document.getElementById('fieldOptions');

// 中文的组件始终消费简体原文，繁简只影响显示层。
const chinese = lang === 'zh' ? Promise.all([
  import('./chinese.mjs?v=kana1'), readData('tongwen'), initialLocale === 'tw' && import('./biography.mjs')
]).then(([module, dict, bio]) => ({...module.chineseReading(dict), ...bio})) : null;

// 同时请求正文，但首屏标尺和场景只依赖自己的文稿。
const readHeading = koreanReading?.read ?? (value => value);
const hanja = koreanReading ? await import('./hanja.mjs?v=3') : null;
function renderReading(root) {
  if (hanja) hanja.renderMixed(root, koreanReading.enabled);
}
let showHero;
async function startHero() {
  const {HERO} = await readLocal('hero');
  if (initialLocale === 'tw') await chinese;
  showHero = createHero(HERO, readHeading, saved);
  showHero(lang);
  return HERO;
}

const [HERO, body, defaults, script] = await Promise.all([
  startHero(), readLocal('content'), readData('metrics.default'), chinese
]);
const content = {HERO, ...body};
const { FLAG_NAMES, LANG_META, STRINGS, CITIES, TEA, ORG_LOGOS, CV_STAGES, TYPE_LABELS, DOMAIN_MAP, ESSAYS } = content;
const essays = ESSAYS;
const FIELD_STORIES = content.FIELD_STORIES.filter(story => !story.hidden);
const noteParams = new URLSearchParams(location.search);
const requestedNote = noteParams.get('note') || (noteParams.get('layout')==='field-proof' ? 'paris-tianjin' : null);
let activeStory = Math.max(0, FIELD_STORIES.findIndex(s=>s.id===(saved?.story ?? requestedNote)));

function readCache(key) {
  try { return JSON.parse(localStorage.getItem('pb:' + key)); } catch { return null; }
}
function writeCache(key, value) {
  try { localStorage.setItem('pb:' + key, JSON.stringify(value)); } catch { /* 隐私模式下仍可阅读 */ }
}

const stats = defaults.values;
let works = [];

// 根据实际阅读位置触发一次；直接跳转、搜索和滚动共用进行中的请求。
function whenNear(element, margin, load) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    load();
  }, {rootMargin:margin + 'px 0px'});
  observer.observe(element);
}

let strategyRequest, worksRequest;
function loadStrategy() {
  return strategyRequest ??= Promise.all([
    import('./board.js?v=mobile154'), import('./strategy.js?v=de1'), import('./market.js?v=de1')
  ]).then(([board, strategy, market]) => {
    ({mountBoard, playFlow} = board);
    ({position, renderLab} = strategy);
    ({marketColumns, mountDesk} = market);
    for (const entry of TEA.cases) {
      const item = entry.brief || entry;
      const prior = saved?.boards?.[item.id];
      if (prior?.values?.length === item.presets[0].values.length && item.presets[prior.preset]) {
        Object.assign(position(item), prior);
      }
    }
    renderStrategy();
  }).catch(error => {
    strategyRequest = null;
    console.error(error);
  });
}

function loadWorks() {
  return worksRequest ??= readLocal('works').then(rows => {
    works = normalizeWorks(rows);
    renderWorksSection();
    for (const row of document.querySelectorAll('.work-row-wrap')) {
      if (saved?.expanded?.includes(row.dataset.recordId)) row.querySelector('.work-toggle').click();
    }
    if (searchDialog.open) {
      searchItems = searchIndex();
      showMatches();
    }
  }).catch(error => {
    worksRequest = null;
    console.error(error);
  });
}

let activeCityId = CITIES.find(c=>c.id === saved?.city)?.id ?? 'frankfurt';
let worksPage = saved?.page ?? 1;
let worksScaleFilter = saved?.scale ?? 'all';
let worksTypeFilter = saved?.type ?? 'all';
let worksDomainFilter = saved?.domain ?? 'all';
let worksRegionFilter = saved?.region ?? 'all';
let worksYearFilter = saved?.year ?? 'all';
const worksSearch = document.getElementById('worksSearch');
if (saved) worksSearch.value = saved.query || '';

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function flagImage(code) {
  const name = code === 'UK' ? 'gb' : code.toLowerCase();
  if (!/^[a-z]{2}$/.test(name)) return escapeHtml(code);
  return `<img src="./images/wflags_svg/${name}.svg" alt="" width="18" height="12">`;
}

function renderFlagBadges(codes) {
  return (codes || [])
    .map((code) => {
      const svg = flagImage(code);
      const name = (FLAG_NAMES[code] && FLAG_NAMES[code][lang]) || code;
      return `<span class="flag-ico" title="${escapeHtml(name)}" aria-label="${escapeHtml(name)}">${svg}</span>`;
    })
    .join('');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function highlightAuthor(str) {
  return escapeHtml(str).replace(/(徐泓|H\.\s*Xu)/g, '<strong>$1</strong>');
}

function renderOrgLogos(keys) {
  return keys
    .map((key) => {
      const item = ORG_LOGOS[key];
      if (!item) return '';
      const label = escapeHtml(item.name[lang]);
      if (item.wordmark) return `<span class="org-wordmark" data-org="${key}" title="${label}">${escapeHtml(item.wordmark)}</span>`;
      const src = './assets/org/' + item.file + '?v=org17';
      // 只裁显示区域，按原图宽度等比缩放，窄屏也保留相同的图案比例。
      const [x, y, w, h] = item.crop;
      const tag = item.url ? 'a' : 'span';
      const link = item.url ? `href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer"` : '';
      return `<${tag} ${link} class="org-logo-item" data-org="${key}" title="${label}"
        style="width:${Math.round(item.width * .85)}px;aspect-ratio:${w}/${h}">
        <img data-src="${src}" alt="${label}" style="width:${100 * item.sourceWidth / w}%;left:${-100*x/w}%;top:${-100*y/h}%">
      </${tag}>`;
    }).join('');
}


function renderResearchLinks(refs = [], year) {
  const links = refs.map(ref => {
    const work = content.CITATIONS[ref.id];
    const date = Object.hasOwn(ref, 'year') ? ref.year : work?.Year ?? year;
    const link = researchLink(ref, work);
    if (!link || !date) return link;
    return `<span class="field-ref"><time datetime="${date}">${date}</time>${link}</span>`;
  }).join('');
  return links ? `<div class="research-links field-links">${links}</div>` : '';
}

function researchLink(ref, work) {
    const label = escapeHtml(ref.label[lang] || ref.label);
    if (ref.caseIndex != null) {
      return `<a href="#game" data-case="${ref.caseIndex}">${label}</a>`;
    }
    if (ref.url?.startsWith('https://')) return `<a href="${escapeHtml(ref.url)}" target="_blank" rel="noopener">${label}</a>`;
    if (!work) return '';
    // 没有公开全文的技术转移项目，链接到本站的对应记录。
    return work.Link?.startsWith('https://')
      ? `<a href="${escapeHtml(work.Link)}" target="_blank" rel="noopener">${label}</a>`
      : `<a href="#publications" data-record="${escapeHtml(work.ID)}">${label}</a>`;
}

// 翻页和折叠时保留测量所需的布局，只允许当前内容被聚焦和朗读。
function setPanelHidden(panel, hidden) {
  panel.inert = hidden;
  if (hidden) panel.setAttribute('aria-hidden', 'true');
  else panel.removeAttribute('aria-hidden');
}

function headingText(value) {
  return value.replace(/[\s.!?。！？；;：:，,、…]+$/u, '');
}

// 只标记可一起换行的短语，手机端由样式控制，保留原文与搜索结果。
function titlePhrases(text) {
  const phrase = value => '<span class="title-phrase">' + escapeHtml(value) + '</span>';
  if (lang === 'zh' || lang === 'ja') {
    return text.split(/(【[^】]+】|[ァ-ヺー]{3,}|[\p{Script=Han}ぁ-ゖ]{4}$)/u)
      .map((part,i) => i % 2 ? phrase(part) : escapeHtml(part)).join('');
  }
  const compound = value => escapeHtml(value).replace(
    /[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+/gu, '<span class="essay-compound">$&</span>');
  const tail = /(?:^|\s)(\S+\s+[^\s?!]+(?:[ \u202f]?[?!])?)$/u.exec(text);
  if (!tail || tail[1].length > 23 || lang === 'ko') return compound(text);
  return compound(text.slice(0,-tail[1].length)) + phrase(tail[1]);
}

// 手机短句和完整副标题来自同一语言包，按可用宽度切换。
function setLead(node, full, short) {
  if (lang === 'zh' && full) {
    const parts = full.split(/(?<=[、，：])/u);
    node.style.setProperty('--lead-length', String(full.length));
    node.innerHTML = parts.map(part => '<span class="title-phrase">'+escapeHtml(part)+'</span>').join('');
    return;
  }
  if (!short) {
    node.innerHTML = titlePhrases(full);
    return;
  }
  const variants = [full, short].map((text, index) => {
    const span = document.createElement('span');
    span.className = index ? 'lead-short' : 'lead-full';
    span.innerHTML = titlePhrases(text);
    return span;
  });
  node.replaceChildren(...variants);
}

function storySeal(sides) {
  const next = (activeStory + 1) % FIELD_STORIES.length;
  const label = escapeHtml(STRINGS[lang].next_story + FIELD_STORIES[next].tab[lang]);
  return `<div class="folio-axis">
    <button type="button" class="folio-seal" data-next-story="${next}" aria-label="${label}" title="${label}">
      <span class="folio-disc" aria-hidden="true">
        <svg viewBox="0 0 100 100" focusable="false">
          <circle cx="50" cy="50" r="49" fill="var(--figure-paper)"/>
          <path d="M50 1a49 49 0 0 0 0 98a24.5 24.5 0 0 0 0-49a24.5 24.5 0 0 1 0-49Z" fill="currentColor"/>
          <circle cx="50" cy="50" r="49" fill="none" stroke="currentColor" stroke-width="1.5"/>
        </svg>
        ${sides.map(side=>`<span class="folio-eye"><span class="folio-flag">${flagImage(side.country)}</span></span>`).join('')}
      </span>
      <span class="folio-next" aria-hidden="true">${escapeHtml(STRINGS[lang].next_story_short)}<span class="link-arrow">→</span></span>
    </button>
  </div>`;
}

async function nextStory(seal) {
  if (seal.hasAttribute('aria-busy')) return;
  const index = Number(seal.dataset.nextStory);
  const animate = scrollMode() === 'smooth';
  seal.setAttribute('aria-busy','true');
  if (animate) {
    // 预先解码下一篇的图版和旗帜，慢连接下限制等待时间。
    const images = FIELD_STORIES[index].sides.flatMap(side=>[
      ...[side,side.companionImage].filter(Boolean).map(image =>
        storyPreview(image, matchMedia('(max-width:760px)').matches ? 360 : 720)),
      './images/wflags_svg/'+side.country.toLowerCase()+'.svg'
    ]).map(src=>{
      const img = new Image();
      img.src = src;
      return img.decode();
    });
    await Promise.race([Promise.allSettled(images), new Promise(resolve=>setTimeout(resolve,300))]);
    if (!seal.isConnected) return;
  }
  const focused = document.activeElement === seal;
  const previous = seal.closest('.reading-proof');
  const oldTop = seal.getBoundingClientRect().top;
  const oldHeight = previous.offsetHeight;
  selectStory(index);
  const page = fieldStories.firstElementChild;
  const button = page.querySelector('.folio-seal');
  if (focused) button.focus({preventScroll:true});
  if (animate) {
    const timing = {duration:720, easing:'cubic-bezier(.45,0,.35,1)'};
    const blend = {duration:340, delay:155, easing:'ease-in-out', fill:'backwards'};
    const offset = oldTop - button.getBoundingClientRect().top;
    button.setAttribute('aria-busy','true');
    previous.inert = true;
    previous.classList.add('folio-outgoing');
    previous.querySelector('h3').removeAttribute('id');
    previous.removeAttribute('aria-labelledby');
    const flags = seal.querySelectorAll('.folio-flag');
    seal.remove();
    fieldStories.append(previous);

    // 两面旧旗贴在新旗上同步淡出，只保留一枚连续旋转的图盘。
    const turn = button.querySelector('.folio-disc').animate({rotate:['0deg','360deg']},timing);
    button.querySelectorAll('.folio-eye').forEach((eye,i)=>{
      eye.animate({rotate:['0deg','-360deg']},timing);
      eye.append(flags[i]);
      flags[i].animate({opacity:[1,0]},{...blend,fill:'forwards'});
    });
    button.closest('.folio-axis').animate({translate:[`0 ${offset}px`,'0 0']},timing);
    page.animate({height:[oldHeight+'px',page.offsetHeight+'px']},timing);
    previous.animate({opacity:[1,0]},{...blend,fill:'forwards'});
    for (const part of page.querySelectorAll('.proof-head,.folio-leaf,:scope > .field-links,.folio-end')) {
      part.animate({opacity:[0,1]},blend);
    }
    await turn.finished;
    if (!page.isConnected) return;
    previous.remove();
    flags.forEach(flag=>flag.remove());
    button.removeAttribute('aria-busy');
  }
  const section = document.getElementById('scale');
  if (section.querySelector('.section-header-row').getBoundingClientRect().top < document.getElementById('siteHeader').getBoundingClientRect().bottom) {
    section.scrollIntoView({block:'start',behavior:scrollMode()});
  }
}

function storyPreview(image, width) {
  const thumb = image.thumb.split('?')[0];
  if (thumb.endsWith('.svg')) return './assets/' + image.thumb;
  const name = thumb.split('/').pop().replace(/\.[^.]+$/, '');
  return './assets/scale/preview/' + name + '-' + width + '.webp';
}

function storyImage(image) {
  const caption = escapeHtml(image.caption[lang]);
  // 用原图坐标记录取景框；只裁缩略图，放大始终读取原图。
  const [sw,sh,x,y,w,h] = image.print;
  const src = escapeHtml(storyPreview(image,720));
  const mobile = `<source media="(max-width:760px)" data-srcset="${escapeHtml(storyPreview(image,360))}">`;
  return `<button type="button" class="field-image" style="--ratio:${w/h}" data-original="./assets/${escapeHtml(image.original)}" aria-haspopup="dialog">
    <picture class="folio-print">${mobile}<img style="width:${100*sw/w}%;height:${100*sh/h}%;left:${-100*x/w}%;top:${-100*y/h}%" data-src="${src}" alt="${caption}" loading="lazy" decoding="async"></picture>
  </button>`;
}

function storySide(side, i) {
  const place = side.subject ? escapeHtml(side.place[lang]) : escapeHtml(FLAG_NAMES[side.country][lang] + ' · ' + side.place[lang]);
  const subject = side.subject ? `<span class="field-subject">${escapeHtml(side.subject[lang])}</span>` : '';
  return `<section class="folio-leaf" data-side="${i}">
    <h4 class="folio-place"><span>${place}</span>${subject}</h4>
    <figure${side.companionImage ? ' class="folio-image-pair"' : ''}>
      ${storyImage(side)}
      ${side.companionImage ? storyImage(side.companionImage) : ''}
    </figure>
    <div class="field-copy"><p class="field-body">${escapeHtml(side.body[lang])}</p>${renderResearchLinks(side.links,side.year)}</div>
  </section>`;
}

function revealImages(root) {
  for (const source of root.querySelectorAll('[data-srcset]')) source.srcset = source.dataset.srcset;
  for (const img of root.querySelectorAll('img[data-src]')) img.src = img.dataset.src;
}
let storiesNear = false;
function renderFieldStories() {
  fieldOptions.innerHTML = FIELD_STORIES.map(s =>
    `<button type="button" aria-controls="fieldStories">${escapeHtml(s.tab[lang])}</button>`
  ).join('');
  fieldTabs.innerHTML = FIELD_STORIES.map((s,i)=>{
    const codes = s.sides.map(side=>side.country);
    const label = codes.map(c=>FLAG_NAMES[c][lang]).join(' — ')+' · '+s.tab[lang];
    return `<button type="button" role="tab" id="fieldTab-${s.id}" data-open-story="${i}" aria-controls="fieldStories"
      title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">
      <span class="field-tab-topic">${escapeHtml(s.tab[lang])}</span></button>`;
  }).join('');
  selectStory(activeStory);
}

function selectStory(index) {
  const story = FIELD_STORIES[index];
  if (!story) return;
  activeStory = index;
  const next = FIELD_STORIES[(index+1) % FIELD_STORIES.length];
  fieldPicker.open = false;
  fieldSelect.querySelector('span').textContent = story.tab[lang];
  Array.from(fieldOptions.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
  for (const tab of fieldTabs.children) {
    const current = Number(tab.dataset.openStory)===index;
    tab.setAttribute('aria-selected',String(current));
    tab.tabIndex = current ? 0 : -1;
  }
  fieldStories.setAttribute('aria-labelledby','fieldTab-'+story.id);
  fieldStories.innerHTML = `<article class="reading-proof" id="fieldPanel-${story.id}" aria-labelledby="proofHeading">
    <header class="proof-head"><h3 id="proofHeading" class="field-title"></h3>
    </header>
    <div class="proof-spread">
      ${storySide(story.sides[0],0)}
      ${storySeal(story.sides)}
      ${storySide(story.sides[1],1)}
    </div>
    ${renderResearchLinks(story.links)}
    <button class="folio-end" type="button">${escapeHtml(STRINGS[lang].next_story + (next.shortTab?.[lang] ?? next.tab[lang]))} <span aria-hidden="true">→</span></button>
  </article>`;
  if (storiesNear) revealImages(fieldStories);
  setLead(document.getElementById('proofHeading'), readHeading(headingText(story.title[lang])), story.mobileLead?.[lang]);
}


fieldOptions.addEventListener('click', event => {
  const index = Array.from(fieldOptions.children).indexOf(event.target.closest('button'));
  if(index<0)return;
  selectStory(index);
  fieldSelect.focus({preventScroll:true});
});
fieldPicker.addEventListener('keydown', event => {
  if(event.key==='Escape' && fieldPicker.open){
    fieldPicker.open=false;
    fieldSelect.focus({preventScroll:true});
  }
});
for(const type of ['pointerdown','focusin']) document.addEventListener(type,event=>{
  if(fieldPicker.open && !fieldPicker.contains(event.target)) fieldPicker.open=false;
});
fieldTabs.addEventListener('keydown', event => {
  const tab = event.target.closest('[data-open-story]');
  if (!tab) return;
  const total = FIELD_STORIES.length, current = activeStory;
  const prev = (current+total-1)%total, next = (current+1)%total;
  const options = {ArrowLeft:prev, ArrowRight:next, Home:0, End:total-1};
  if (!Object.hasOwn(options,event.key)) return;
  event.preventDefault();
  const index = options[event.key];
  selectStory(index);
  tab.parentElement.querySelector('[aria-selected="true"]').focus({preventScroll:true});
});

const greetingPlayer = new Audio();
greetingPlayer.preload = 'none';
let greetingsEnabled = readCache('atlas-greetings') === true;
const greetingUrl = id => new URL('../assets/greetings/' + id + '.mp3?v=100', import.meta.url).href;
const greetingLabels = {
  ko:['도시 인사말 듣기','도시 인사말 음소거'],
  ja:['街の挨拶を再生','街の挨拶をミュート'],
  zh:['开启城市问候','静音城市问候'],tw:['開啟城市問候','靜音城市問候'],
  de:['Stadtgrüße aktivieren','Stadtgrüße stummschalten'],
  en:['Enable city greetings','Mute city greetings'],fr:['Activer les salutations','Couper les salutations']
};

const atlas = document.getElementById('atlas');
whenNear(atlas, 320, () => atlas.classList.add('atlas-near'));
const atlasModes = atlas.querySelectorAll('.atlas-modes button');
const atlasReading = document.getElementById('atlasReading');
const atlasLegend = document.getElementById('atlasLegend');
let atlasView = saved?.view === 'all' ? 'all' : 'city';
let highlightedTrack = saved?.track ?? null;
const cityTrack = atlas.querySelector('.atlas-track-wrap');
const cityRail = atlas.querySelector('.atlas-rail');
const cityArrows = atlas.querySelectorAll('.atlas-arrow');
const scrollMode = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

function syncGreeting() {
  for (const button of cityTrack.querySelectorAll('[data-greeting]')) {
    button.classList.toggle('is-enabled', greetingsEnabled);
    button.classList.toggle('is-playing', greetingsEnabled && !button.hidden &&
      greetingPlayer.src === greetingUrl(button.dataset.greeting) &&
      !greetingPlayer.paused && !greetingPlayer.ended && !greetingPlayer.error);
    button.setAttribute('aria-label', greetingLabels[lang][Number(greetingsEnabled)] + ': ' + button.textContent.trim());
  }
}
for (const event of ['play','pause','ended','error']) {
  greetingPlayer.addEventListener(event, syncGreeting);
}
function playGreeting(button) {
  const url = greetingUrl(button.dataset.greeting);
  if (greetingPlayer.src !== url || greetingPlayer.error) greetingPlayer.src = url;
  greetingPlayer.play().catch(syncGreeting);
}
function stopGreeting() {
  if (!greetingPlayer.hasAttribute('src')) return;
  greetingPlayer.pause();
  greetingPlayer.currentTime = 0;
}
cityTrack.addEventListener('click', event => {
  const button = event.target.closest('[data-greeting]');
  if (!button || button.hidden) return;
  greetingsEnabled = !greetingsEnabled;
  writeCache('atlas-greetings', greetingsEnabled);
  if (greetingsEnabled) playGreeting(button);
  else stopGreeting();
  syncGreeting();
});

function syncArrows() {
  if (cityRail.hidden) return;
  const step = cityTrack.querySelector('[data-city]')?.getBoundingClientRect().width;
  if (!step) return;
  const before = Math.round(cityTrack.scrollLeft / step);
  const after = CITIES.length - before - Math.round(cityTrack.clientWidth / step);
  [before,after].forEach((count,i)=>{
    const arrow = cityArrows[i];
    arrow.hidden = count <= 0;
  });
}
cityTrack.addEventListener('scroll', syncArrows, {passive:true});
for (const arrow of cityArrows) {
  arrow.addEventListener('click', () => {
    const step = cityTrack.querySelector('[data-city]').getBoundingClientRect().width;
    const start = Math.round(cityTrack.scrollLeft / step);
    const count = Math.max(1, Math.round(cityTrack.clientWidth / step) - 1);
    cityTrack.scrollTo({left:(start + count * Number(arrow.dataset.step)) * step, behavior:scrollMode()});
  });
}

const atlasLabels = {
  ko:['도시별','전체 이력','글로벌 거버넌스','왼쪽 도시','오른쪽 도시','현재'],
  ja:['都市別','全経歴','国際機関','左の都市へ','右の都市へ','現在'],
  zh:['单城视图','全部履历','国际治理','查看左侧城市','查看右侧城市','至今'],
  tw:['單城視圖','全部履歷','國際治理','查看左側城市','查看右側城市','至今'],
  en:['By city','Full CV','Global governance','Previous cities','Next cities','Present'],
  de:['Nach Stadt','Alle Stationen','Weltpolitik','Vorige Städte','Weitere Städte','heute'],
  fr:['Par ville','Parcours complet','Gouvernance mondiale','Villes précédentes','Villes suivantes','présent']
};
const tracks = ['academia','industry','governance'];
function trackLabel(track) {
  return track === 'governance' ? atlasLabels[lang][2] : STRINGS[lang]['track_' + track];
}

const careerCards = CV_STAGES.flatMap((stage, i) => ['academia', 'industry'].flatMap(track => {
  const base = stage[track];
  return [base, ...(base.alternates || [])].map((card, j) => ({
    track, ...card, path:'CV_STAGES.' + i + '.' + track + (j ? '.alternates.' + (j - 1) : '')
  }));
}));

function cityCards(id) {
  const index = CITIES.findIndex(c => c.id === id);
  const city = CITIES[index];
  const cards = careerCards.filter(card => card.cities.includes(id));
  if (city.extraOrg) {
    cards.push({
      track:city.extraTrack || 'academia', org:city.extraOrg, role:city.extraRole, logos:city.extraLogos || [],
      period:city.extraPeriods?.join(' · ') ?? city.extraPeriodLabel, cities:[id],
      start:city.extraPeriods ? parseInt(city.extraPeriods[0], 10) : parseInt(cards[0].period, 10),
      path:'CITIES.' + index
    });
  }
  return cards.sort((a,b) => startYear(a) - startYear(b));
}
const periodText = card => (card.period[lang] ?? card.period).replace(/\s+[–-]\s+/g,' – ');
const startYear = card => card.start ?? parseInt(periodText(card), 10);

// 输入已按起始年份排序，Map 按每个机构首次出现的顺序保留各自的角色。
function atlasInstitutions(cards) {
  const institutions = new Map();
  for (const item of cards) {
    const key = item.logos[0] ? [item.track, item.logos[0], ...item.cities].join(':') : item.path;
    if (!institutions.has(key)) institutions.set(key, []);
    institutions.get(key).push(item);
  }
  return [...institutions.values()];
}

function atlasStation(city) {
  const cards = cityCards(city.id);
  const dots = atlasInstitutions(cards)
    .map(group=>`<i class="signal ${group[0].track}${group.some(c=>c.current)?' here':''}"></i>`);
  const audio = city.audio ?? city.id;
  const greeting = escapeHtml(city.greeting.replace(/\s*!/g, '\u00a0!'));
  return `<div class="atlas-city-slot">
  <button type="button" class="atlas-city-btn${audio ? ' has-greeting' : ''}" data-city="${city.id}" aria-controls="atlasReading"
    aria-label="${escapeHtml(city.name[lang] + ' · ' + dots.length)}">
    <span class="ac-lat ac-coordinate">${city.lat}</span>
    <span class="ac-lat ac-preview">${greeting}</span>
    <span class="ac-diamond"></span>
    <span class="ac-name">${escapeHtml(city.name[lang])}</span>
    <span class="ac-lon ac-coordinate">${city.lon}</span>
    <span class="ac-lon ac-preview ac-flag">${renderFlagBadges([city.flag])}</span>
    <span class="ac-signals" aria-hidden="true">${dots.join('')}</span>
  </button>
  ${audio ? `<button type="button" class="atlas-greeting" data-greeting="${escapeHtml(audio)}" hidden>
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path class="greeting-muted" d="M6 2 3.5 4H1v4h2.5L6 10zM8 4.5l3 3m0-3-3 3"/>
      <path class="greeting-play" d="M3 1.5 10 6 3 10.5Z"/>
      <path class="greeting-pause" d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z"/>
    </svg><span>${greeting}</span>
  </button>` : ''}
  </div>`;
}

function renderAtlas() {
  const labels = atlasLabels[lang];
  atlasModes.forEach((button,i) => {button.textContent = labels[i];});
  cityArrows.forEach((button,i) => {
    button.title = labels[i+3];
    button.setAttribute('aria-label', button.title);
  });
  atlasLegend.innerHTML = tracks.map(t =>
    `<button type="button" class="${t}" data-track="${t}" aria-controls="atlasCities atlasReading"><i class="signal"></i>${trackLabel(t)}</button>`).join('');
  document.getElementById('atlasCities').innerHTML = CITIES.map(atlasStation).join('');
  updateCurriculum(false,atlasView,highlightedTrack);
  if (saved?.view === 'all') {
    atlasReading.querySelectorAll('.atlas-group h4 button').forEach((button,i) =>
      button.setAttribute('aria-expanded', String(i === saved.group)));
  }
}

function syncCities(animate = false) {
  if (cityRail.hidden) return;
  const point = cityTrack.querySelector('[data-city="'+activeCityId+'"]');
  if (!point || !cityTrack.clientWidth) return;
  const rect = point.getBoundingClientRect();
  const count = Math.round(cityTrack.clientWidth / rect.width);
  if (highlightedTrack) {
    // 优先显示命中城市最多的一段；数量相同时选离当前视口最近的。
    const cities = [...cityTrack.querySelectorAll('[data-city]')];
    const current = Math.round(cityTrack.scrollLeft / rect.width);
    let best = current, most = -1;
    for (let start=0; start<=cities.length-count; start++) {
      const hits = cities.slice(start,start+count).filter(btn=>btn.classList.contains('matched')).length;
      if (hits > most || (hits === most && Math.abs(start-current) < Math.abs(best-current))) {
        best = start;
        most = hits;
      }
    }
    cityTrack.scrollTo({left:best*rect.width,behavior:animate ? scrollMode() : 'instant'});
    return syncArrows();
  }
  const x = rect.left - cityTrack.getBoundingClientRect().left;
  if (!animate || x < rect.width * .5 || x + rect.width * 1.5 > cityTrack.clientWidth) {
    const offset = Math.floor(count / 2);
    cityTrack.scrollTo({left:cityTrack.scrollLeft + x - rect.width * offset, behavior:animate ? scrollMode() : 'instant'});
  }
  syncArrows();
}

// 仅取各站牌框内的牌面：[左、上、宽、高]，按原比例等高显示。
const stationFrames = {
  washington:[43,174,360,56], oxford:[101,312,244,59], paris:[39,451,368,58],
  geneva:[39,597,368,58], bonn:[88,738,271,56], turin:[39,885,368,58],
  zurich:[39,1036,368,58], frankfurt:[460,174,361,56], stgallen:[457,313,368,58],
  hamburg:[460,452,361,56], munich:[460,598,361,56], salzburg:[460,738,361,56],
  beijing:[512,869,257,88], tokyo:[484,1021,313,92]
};

function stationBoard(city) {
  const [x,y,w,h] = stationFrames[city.id];
  return `<div class="atlas-station">
    <h4>${escapeHtml(city.name[lang])}</h4>
    <div class="station-transit">
      <span class="station-board" aria-hidden="true"
        style="--ratio:${w/h};background-position:${100*x/(864-w)}% ${100*y/(1152-h)}%;
        background-size:${86400/w}% ${115200/h}%"></span>
      <span class="station-airports">${city.airports.map(code=>`<span class="station-airport">
      <!-- @license lucide-static v0.468.0 - ISC -->
      <svg aria-hidden="true" width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-linejoin="round">
        <path d="M2 22h20" stroke-width="2"/>
        <path d="M6.36 17.4 4 17l-2-4 1.1-.55a2 2 0 0 1 1.8 0l.17.1a2 2 0 0 0 1.8 0L8 12 5 6l.9-.45a2 2 0 0 1 2.09.2l4.02 3a2 2 0 0 0 2.1.2l4.19-2.06a2.41 2.41 0 0 1 1.73-.17L21 7a1.4 1.4 0 0 1 .87 1.99l-.38.76c-.23.46-.6.84-1.07 1.08L7.58 17.2a2 2 0 0 1-1.22.18Z"/>
      </svg>${code}</span>`).join('')}
      </span>
    </div>
  </div>`;
}

function atlasOrg(card) {
  const org = escapeHtml(card.org[lang]);
  const link = ORG_LOGOS[card.logos[0]]?.url;
  return link ? `<a class="tc-org" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${org}</a>`
    : `<strong class="tc-org">${org}</strong>`;
}

function atlasPeriod(card) {
  return `<span class="tc-period${card.current ? ' current-period' : ''}">${escapeHtml(periodText(card))}</span>`;
}

function careerRow(card) {
  const places = card.cities.map(id => {
    const city = CITIES.find(c=>c.id===id);
    const name = escapeHtml(city.name[lang]);
    return `<button type="button" data-place="${id}" title="${city.airports.join(' · ')}">${name}</button>`;
  }).join(' · ');
  return `<li class="career-row" data-career="${card.path}">
    <div>${atlasOrg(card)}${atlasPeriod(card)}</div>
    <div>
      <span class="tc-role">${escapeHtml(card.role[lang])}</span>
      <span class="tc-places">${places}</span>
    </div>
  </li>`;
}

function atlasEvent([card,...followUps]) {
  return `<li class="atlas-event ${card.track}" data-career="${card.path}">
    <div class="tc-heading">${atlasOrg(card)}</div>
    ${[card,...followUps].map(item=>`<div class="tc-position" data-career="${item.path}">
      <span class="tc-role">${escapeHtml(item.role[lang])}</span>
      ${atlasPeriod(item)}
    </div>`).join('')}
  </li>`;
}

function cityProfile(city) {
  const cards = cityCards(city.id);
  // 苏黎世的城市卡片先列学位，再列研究经历；完整履历仍按年份排序。
  if (city.id === 'zurich') cards.sort((a, b) => Number(!!b.education) - Number(!!a.education));
  return `<div class="atlas-profile${cards.length === 1 ? ' spacious' : ''}" data-location="${city.id}">
    ${stationBoard(city)}
    <ol class="atlas-groups">${atlasInstitutions(cards).map(atlasEvent).join('')}</ol>
  </div>`;
}

function fullCareer() {
  // 以原始数据路径去重，同一跨城项目只列一次，保留所有城市入口。
  const cards = new Map(CITIES.flatMap(c=>cityCards(c.id)).map(c=>[c.path,c]));
  const sorted = [...cards.values()].sort((a,b)=>startYear(a)-startYear(b));
  const columns = [
    ['academia', STRINGS[lang].atlas_education, card=>card.education],
    ['academia', STRINGS[lang].atlas_research, card=>!card.education],
    ['industry', trackLabel('industry')],
    ['governance', trackLabel('governance')]
  ];
  return `<div class="atlas-all">${columns.map(([track,label,include],index)=>{
    const items = sorted.filter(card=>card.track===track && (!include || include(card)));
    return `<div class="atlas-group ${track}">
      <h4>
        <span>${escapeHtml(label)}</span>
        <button type="button" aria-expanded="${index===0}" aria-controls="atlas-list-${index}">
          ${escapeHtml(label)}
          <span>${items.length}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
      </h4>
      <div class="career-panel" id="atlas-list-${index}"><ol>${items.map(careerRow).join('')}</ol></div>
    </div>`;
  }).join('')}</div>`;
}

// 新图解码后再交叠淡化，快速切换时不让过期的图片重新出现。
const skylineMobile = matchMedia('(max-width:760px)');
const skylines = new Map();
let atlasVisible = false, skylineVersion = 0, idlePending = false;

function skyline(id, priority = 'low') {
  const width = skylineMobile.matches ? 768 : 1200;
  const src = `./assets/skylines/${width}/${id}.webp`;
  if (!skylines.has(src)) {
    const image = new Image();
    image.alt = '';
    image.className = 'atlas-skyline';
    image.decoding = 'async';
    image.fetchPriority = priority;
    image.src = src;
    skylines.set(src, image.decode().then(() => image, () => null));
  }
  return skylines.get(src);
}

function canWarmSkylines() {
  return atlasVisible && atlasView === 'city' && !highlightedTrack &&
    !document.hidden && !navigator.connection?.saveData;
}

// 相邻城市先行，其他城市仅在空闲时逐张加载，离开经纬后停止排队。
function warmSkylines() {
  if (!canWarmSkylines()) return;
  const index = CITIES.findIndex(city => city.id === activeCityId);
  const neighbors = [CITIES[index-1], CITIES[index+1]].filter(Boolean);
  Promise.all(neighbors.map(city => skyline(city.id))).then(warmNext);
}

function warmNext() {
  if (idlePending || !canWarmSkylines()) return;
  idlePending = true;
  const run = () => {
    idlePending = false;
    if (!canWarmSkylines()) return;
    const width = skylineMobile.matches ? 768 : 1200;
    const next = CITIES.find(city => !skylines.has(`./assets/skylines/${width}/${city.id}.webp`));
    if (next) skyline(next.id).then(warmNext);
  };
  if (window.requestIdleCallback) requestIdleCallback(run);
  else setTimeout(run, 400);
}

// 不用车站标牌的提前加载距离，避免首页首屏请求天际线。
new IntersectionObserver(([entry]) => {
  atlasVisible = entry.isIntersecting;
  if (atlasVisible && atlasView === 'city' && !highlightedTrack) showCity(false);
}).observe(atlas);
skylineMobile.addEventListener('change', () => {
  if (atlasVisible && atlasView === 'city' && !highlightedTrack) showCity(false);
});

async function showCity(animate) {
  const version = ++skylineVersion;
  const city = CITIES.find(c => c.id === activeCityId);
  const pending = atlasVisible ? skyline(city.id, 'auto') : null;
  warmSkylines();
  // 等目标图片解码完成再同时换图文。超时先显示文字，断网也能浏览履历。
  const initial = pending && !atlasReading.querySelector('.atlas-profile');
  const image = pending && !initial ? await Promise.race([
    pending, new Promise(resolve => setTimeout(resolve, 350))
  ]) : null;
  if (version !== skylineVersion) return;
  const previous = atlasReading.querySelector('.atlas-skyline:not(.outgoing)');
  atlasReading.innerHTML = cityProfile(city);
  const profile = atlasReading.firstElementChild;
  if (image) profile.prepend(image);
  else if (pending) pending.then(late => {
    if (late && version === skylineVersion) profile.prepend(late);
  });
  if (!animate || scrollMode() !== 'smooth') return;
  const timing = {duration:180, easing:'ease-out'};
  if (image && previous && previous !== image) {
    const outgoing = previous.cloneNode();
    outgoing.classList.add('outgoing');
    profile.prepend(outgoing);
    outgoing.animate([{}, {opacity:0}], timing).onfinish = () => outgoing.remove();
  }
  for (const el of profile.querySelectorAll('.atlas-station,.atlas-groups,.atlas-skyline:not(.outgoing)')) {
    el.animate([{opacity:0},{}], timing);
  }
}

function updateCurriculum(animate = false, view = 'city', track = null) {
  const returning = cityRail.hidden && view === 'city';
  atlasView = view;
  highlightedTrack = track;
  cityRail.hidden = atlasLegend.hidden = view === 'all';
  atlasModes.forEach(b=>b.setAttribute('aria-pressed',String(!track && b.dataset.view===view)));
  atlasLegend.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.track===track)));
  for (const btn of cityTrack.querySelectorAll('[data-city]')) {
    const selected = !track && view === 'city' && btn.dataset.city === activeCityId;
    const matched = !!track && !!btn.querySelector('.signal.'+track);
    btn.classList.toggle('active', selected);
    btn.classList.toggle('matched', matched);
    btn.setAttribute('aria-pressed', String(selected || matched));
    const greeting = btn.nextElementSibling;
    if (greeting) greeting.hidden = !selected;
  }
  const activeGreeting = cityTrack.querySelector('[data-greeting]:not([hidden])');
  if (!activeGreeting || greetingPlayer.src !== greetingUrl(activeGreeting.dataset.greeting)) stopGreeting();
  syncGreeting();
  ++skylineVersion;
  if (track) {
    atlasReading.replaceChildren();
    syncCities(animate);
    return;
  }
  if (view==='city') {
    syncCities(animate && !returning);
    showCity(animate);
    return;
  }
  atlasReading.innerHTML = fullCareer();
  if (animate && scrollMode()==='smooth') {
    atlasReading.firstElementChild.animate([{opacity:0},{opacity:1}],{duration:180,easing:'ease-out'});
  }
}

atlasModes.forEach(b=>b.addEventListener('click',()=>updateCurriculum(true,b.dataset.view)));
atlasReading.addEventListener('click', event => {
  const toggle = event.target.closest('.atlas-group h4 button');
  if (!toggle) return;
  const opening = toggle.getAttribute('aria-expanded') !== 'true';
  // 扣除前面尚未收起的面板高度，连续切换时也按最终位置滚动。
  let offset = toggle.getBoundingClientRect().top - document.getElementById('siteHeader').getBoundingClientRect().bottom - 6;
  for (const button of atlasReading.querySelectorAll('.atlas-group h4 button')) {
    if (button.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING) {
      offset -= button.closest('.atlas-group').querySelector('.career-panel').getBoundingClientRect().height;
    }
    button.setAttribute('aria-expanded', String(button === toggle && opening));
  }
  if (opening) window.scrollBy({top:offset,behavior:scrollMode()});
});
atlasLegend.addEventListener('click', event => {
  const track = event.target.closest('[data-track]')?.dataset.track;
  if (track) updateCurriculum(true,atlasView,track === highlightedTrack ? null : track);
});
function selectAtlasCity(city, animate = false) {
  const changed = city !== activeCityId;
  activeCityId = city;
  updateCurriculum(animate);
  if (!changed || !greetingsEnabled) return;
  const greeting = cityTrack.querySelector('[data-greeting]:not([hidden])');
  if (greeting) playGreeting(greeting);
}
atlas.addEventListener('click', event => {
  const button = event.target.closest('[data-city],[data-place]');
  if (!button) return;
  selectAtlasCity(button.dataset.city || button.dataset.place, true);
  if (button.dataset.place) {
    cityTrack.querySelector('.active').focus({preventScroll:true});
    atlas.scrollIntoView({block:'start',behavior:scrollMode()});
  }
});

const graph = document.getElementById('teaGraph');
let caseIndex = TEA.cases[saved?.game] ? saved.game : 0;
let nodes, edges, selectedNode;

function renderStrategy() {
  const tabs = document.getElementById('teaCases');
  tabs.replaceChildren(...TEA.cases.map((item,i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = item.title[lang];
    if (item.shortTitle?.[lang]) {
      button.innerHTML = `<span class="case-full">${escapeHtml(item.title[lang])}</span><span class="case-short">${escapeHtml(item.shortTitle[lang])}</span>`;
    }
    if (item.flag) button.insertAdjacentHTML('afterbegin', flagImage(item.flag));
    button.onclick = () => selectCase(i);
    return button;
  }));
  selectCase(caseIndex);
}

function renderAnalysis() {
  const node = nodes.find(n => n.id === selectedNode);
  document.getElementById('teaQuestion').textContent = node.question?.[lang] || '';
  document.getElementById('teaAnalysis').textContent = node.analysis?.[lang] || '';
  for (const button of graph.querySelectorAll('button[data-node]')) {
    button.setAttribute('aria-pressed', String(button.dataset.node === selectedNode));
  }
}

// 从同一节点分别往两端追踪，不在分叉处掉头进入无关分支。
function traceRoutes(id) {
  const homes = id === null;
  if (homes || (TEA.cases[caseIndex].market && !TEA.cases[caseIndex].brief)) {
    const adjacent = new Set(homes ? ['mine','buyer'] : [id]);
    for (const {from,to,path} of edges) {
      const active = homes ? from==='mine' || to==='buyer' : from===id || to===id;
      path.classList.toggle('on-route',active);
      if (active) { adjacent.add(from); adjacent.add(to); }
    }
    for (const button of graph.querySelectorAll('button[data-node]')) {
      button.classList.toggle('on-route',adjacent.has(button.dataset.node));
      button.classList.toggle('origin',button.dataset.node===id);
    }
    return;
  }
  const upstream = new Set([id]), downstream = new Set([id]);
  for (const edge of edges) {
    if (downstream.has(edge.from)) downstream.add(edge.to);
  }
  for (let i = edges.length - 1; i >= 0; i--) {
    if (upstream.has(edges[i].to)) upstream.add(edges[i].from);
  }
  for (const {from,to,path} of edges) {
    path.classList.toggle('on-route', upstream.has(to) || downstream.has(from));
  }
  for (const button of graph.querySelectorAll('button[data-node]')) {
    const key = button.dataset.node;
    button.classList.toggle('on-route', upstream.has(key) || downstream.has(key));
    button.classList.toggle('origin', key === id);
  }
}

let drawRoutes;

function selectCase(index) {
  caseIndex = index;
  if (!mountBoard) return loadStrategy();
  const item = TEA.cases[index].brief || TEA.cases[index];
  const brief = !!item.headline;
  graph.classList.toggle('brief',brief);
  const title = document.getElementById('teaHeadline');
  title.hidden = !brief;
  setLead(title, readHeading(item.headline?.[lang] || ''), item.mobileLead?.[lang]);
  document.querySelectorAll('#teaCases button').forEach((btn,i) => btn.setAttribute('aria-pressed',String(i===index)));
  const state = position(item);
  const market = item.market;
  const headings = [...(market || TEA).headings[lang]];
  if (brief) headings[2] = {ko:'시장과 정책',ja:'市場と政策',zh:'市场与政策',tw:'市場與政策',en:'Markets & policy',de:'Markt und Politik',fr:'Marchés et politiques'}[lang];
  const columns = market ? marketColumns(item,state.active) : item.columns;
  const desk = document.getElementById('marketDesk');
  desk.hidden = !market;
  desk.replaceChildren();
  graph.classList.toggle('market',!!market);
  nodes = columns.flatMap(column => column.nodes);
  edges = nodes.flatMap(node => node.links.map(to => ({from:node.id, to})));
  selectedNode = state.node;
  let showHomes = brief;
  const restoreRoutes = () => traceRoutes(showHomes ? null : selectedNode);
  const onBalance = market && mountDesk(desk,item,state,lang,graph,()=>drawRoutes,()=>selectCase(index));
  const sources = document.getElementById('teaSources');
  const lab = document.getElementById('teaLab');
  document.querySelector('.lab-prompt').textContent = item.prompt[lang];
  lab.after(sources);
  const showGroup = renderLab(item,lang,TEA, id => {
    showHomes = false;
    position(item).node = selectedNode = id;
    renderAnalysis();
    traceRoutes(id);
    if (brief) playFlow(graph,edges);
  },onBalance);
  document.getElementById('boardLegend').innerHTML = headings.map(label =>
    `<span><i></i>${escapeHtml(label)}</span>`).join('');
  if (brief) lab.querySelector('.lab-result').append(sources);
  sources.innerHTML = item.sources.map(source =>
    `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">${escapeHtml(source.label[lang])} ↗</a>`).join('');
  graph.innerHTML = '<svg class="tea-routes" aria-hidden="true"><g></g></svg>' + columns.map((column,i) => `
    <div class="tea-column ${i===1?'tea-river':'tea-bank'}" role="group" aria-label="${escapeHtml(headings[i])}">
      ${column.nodes.map((node,j) => {
        const name = escapeHtml(node.label[lang]);
        if (market) {
          const rank = i===1 ? -1 : j===0 ? 0 : j<=2 ? 1 : 2;
          const role = ['king','bishop','pawn'][rank] || 'plant';
          const title = rank<0 ? name : market.role[lang][rank]+' · '+name;
          return `<button type="button" class="${role}" data-node="${node.id}" aria-label="${title}" aria-controls="teaQuestion teaAnalysis">
            <i aria-hidden="true">${['♚︎','♝︎','♟︎'][rank] || 'H₂'}</i><span>${name}</span></button>`;
        }
        const label = node.king ? TEA.king[lang] + ' · ' + name : name;
        return `<button type="button" class="${node.king?'king':''}" data-node="${node.id}" aria-label="${label}" ${brief ? '' : 'aria-controls="teaQuestion teaAnalysis"'}>
          <i aria-hidden="true">${node.king?'&#9818;&#65038;':''}</i><span>${name}</span>${i===1?'<i></i>':''}
        </button>`;
      }).join('')}
    </div>`).join('');
  if (brief) graph.querySelectorAll('.tea-column').forEach((col,i)=>col.dataset.heading=readHeading(headings[i]));
  const svg = graph.querySelector('svg');
  for (const edge of edges) {
    edge.path = document.createElementNS(svg.namespaceURI, 'path');
    svg.append(edge.path);
  }
  for (const button of graph.querySelectorAll('button[data-node]')) {
    const id = button.dataset.node;
    button.onpointerenter = event => { if (event.pointerType === 'mouse') traceRoutes(id); };
    button.onpointerleave = restoreRoutes;
    button.onfocus = () => traceRoutes(id);
    button.onblur = restoreRoutes;
    button.onclick = () => {
      showHomes = false;
      position(item).node = selectedNode = id;
      if (market) showGroup(market.groups[id]);
      renderAnalysis();
      traceRoutes(id);
      if (brief) playFlow(graph,edges);
    };
  }
  renderAnalysis();
  drawRoutes = mountBoard(graph,state,edges,market,item.id);
  if (brief) {
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'board-reset';
    reset.title = {ko:'판 초기화',ja:'盤面をリセット',zh:'重置棋盘',tw:'重置棋盤',en:'Reset board',de:'Neu starten',fr:'Réinitialiser le plateau'}[lang];
    reset.setAttribute('aria-label',reset.title);
    reset.innerHTML = '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9 9 0 0 0-6.74 3.03L3 8"/><path d="M3 3v5h5"/></svg>';
    reset.onclick = () => {
      state.layouts = {};
      drawRoutes();
      showHomes = true;
      restoreRoutes();
    };
    graph.append(reset);
  }
  restoreRoutes();
}

// 成果计数与筛选共用同一批去重记录；引用量单独取自统计表。
function workScaleName(value) {
  return content.HONOR_LEVELS[value]?.[lang] || value;
}

function resetWorkFilters() {
  worksScaleFilter = worksTypeFilter = worksDomainFilter = worksRegionFilter = worksYearFilter = 'all';
  worksSearch.value = '';
}

function renderWorksSection() {
  worksSearch.placeholder = STRINGS[lang].works_search;
  worksSearch.setAttribute('aria-label', worksSearch.placeholder);
  const years = new Set();
  for (const work of works) {
    const [start, end = start] = work.year.split('–').map(Number);
    for (let y = start; y <= end; y++) years.add(String(y));
  }
  if (!years.has(worksYearFilter)) worksYearFilter = 'all';
  const levels = Object.keys(content.HONOR_LEVELS);
  const scaleMap = new Map(works.filter(w => w.scaleLabel).map(w => [
    w.scaleLabel, levels.includes(w.scaleLabel) ? 100 + levels.indexOf(w.scaleLabel) : Number(w.scale.slice(3))
  ]));
  // 按成果表中的实际尺度生成筛选项。
  const scales = [...scaleMap.keys()].sort((a,b) => scaleMap.get(a) - scaleMap.get(b));
  if (!scaleMap.has(worksScaleFilter)) worksScaleFilter = 'all';
  if (!works.some(w => w.type === worksTypeFilter)) worksTypeFilter = 'all';
  const domains = [...new Set(works.flatMap(w => w.labels))];
  if (!domains.includes(worksDomainFilter)) worksDomainFilter = 'all';
  const regions = [...new Set(works.flatMap(w => w.regions))].sort();
  if (!regions.includes(worksRegionFilter)) worksRegionFilter = 'all';
  const regionLabel = code => FLAG_NAMES[code]?.[lang] || code;
  for (const [id, label, values, attr] of [
    ['worksYearFilters', STRINGS[lang].col_year, [...years].sort().reverse(), 'wyear'],
    ['worksScaleFilters', STRINGS[lang].col_scale, scales, 'wscale'],
    ['worksRegionFilters', STRINGS[lang].col_region, regions, 'wregion'],
    ['worksDomainMenu', STRINGS[lang].filter_domain.replace(/[:：]$/, ''), domains, 'wdom']
  ]) {
    const menu = document.getElementById(id);
    menu.innerHTML = `<summary><b>${escapeHtml(label)}</b><span></span></summary><div class="work-options">` +
      ['all', ...values].map(value => {
        const name = value === 'all' ? STRINGS[lang].filter_all : attr === 'wregion' ? regionLabel(value)
          : attr === 'wdom' ? domainLabel(value) : workScaleName(value);
        const flag = attr === 'wregion' && value !== 'all' ? renderFlagBadges([value]) : '';
        return `<button type="button" data-${attr}="${escapeHtml(value)}">${flag}${escapeHtml(name)}</button>`;
      }).join('') + '</div>';
  }
  renderWorksMetrics();
  renderWorksDomainFilters(domains);
  renderWorks();
}

function renderWorksMetrics() {
  const counts = countWorks(works);
  const pinned = ['Academic_Article', 'Patent'];
  const remaining = [...new Set([...Object.keys(TYPE_LABELS), ...counts.keys()])]
    .filter(key => counts.has(key) && !pinned.includes(key))
    .sort((a, b) => counts.get(b) - counts.get(a));
  const types = [...pinned.filter(key => counts.has(key)), ...remaining];
  const dict = STRINGS[lang];
  const shortLabels = {
    en: {Academic_Article:'Articles', Patent:'Patents', Academic_Conference:'Conferences', Institutional_Visit:'Visits', Review_Service:'Reviews', Equity_Research_Report:'Reports', Technical_Report:'Collaboration'},
    de: {Academic_Article:'Artikel', Patent:'Patente', Academic_Conference:'Tagungen', Institutional_Visit:'Besuche', Equity_Research_Report:'Studien', Technical_Report:'Projekte'},
    fr: {Academic_Article:'Articles', Patent:'Brevets', Academic_Conference:'Conférences', Institutional_Visit:'Visites', Equity_Research_Report:'Rapports', Technical_Report:'Coopération'}
  }[lang];
  function stat(value, label, key, tag = 'span', attrs = '') {
    return `<${tag} class="metric-part" ${attrs}>
      <span class="metric-num" ${key ? `data-stat="${key}"` : ''}>${value}</span>
      <span class="metric-lbl">${escapeHtml(label)}</span>
    </${tag}>`;
  }
  document.getElementById('metricsStrip').innerHTML = types.map(type => {
    const full = TYPE_LABELS[type]?.[lang] || type.replaceAll('_', ' ');
    const label = shortLabels?.[type] || full;
    if (type === 'Academic_Article') {
      const citationKey = 'google_scholar_citation';
      const scholar = 'https://scholar.google.com/citations?user=UNchM2kAAAAJ';
      return `<div class="metric-pair paper-metrics">
        ${stat(counts.get(type), label, null, 'button', 'type="button" data-mtype="Academic_Article" aria-controls="worksList"')}
        ${stat(stats[citationKey], dict.citations, citationKey, 'a', `href="${escapeHtml(scholar)}" target="_blank" rel="noopener" title="Google Scholar"`)}
      </div>`;
    }
    const primary = stat(counts.get(type), label);
    return `<button type="button" class="metric-cell" data-mtype="${escapeHtml(type)}" title="${escapeHtml(full)}"
      aria-controls="worksList">${primary}</button>`;
  }).join('');
}

function domainLabel(key) {
  return DOMAIN_MAP[key]?.[lang] || key.replaceAll('_', ' ');
}

function renderWorksDomainFilters(keys) {
  const short = lang==='en' ? {Climate_Change:'Climate',Functional_Materials:'Materials',AI_and_Computer_Vision:'AI & Vision'} : {};
  document.getElementById('worksDomainFilters').innerHTML = `<span class="wf-lbl">${STRINGS[lang].filter_domain}</span>
    <button type="button" class="wf-pill" data-wdom="all">${STRINGS[lang].filter_all}</button>` +
    keys.map(k => `<button type="button" class="wf-pill" data-wdom="${escapeHtml(k)}" title="${escapeHtml(domainLabel(k))}">${escapeHtml(short[k] || domainLabel(k))}</button>`).join('');
}

function updateWorkFilters() {
  worksPage = 1;
  if (!works.length) return;
  renderWorks(true);
}

function syncWorksFilterButtons() {
  for (const [attribute, value] of [['data-wyear', worksYearFilter], ['data-wscale', worksScaleFilter], ['data-wregion', worksRegionFilter], ['data-wdom', worksDomainFilter], ['data-mtype', worksTypeFilter]]) {
    document.querySelectorAll('[' + attribute + ']').forEach(button => {
      const active = button.getAttribute(attribute) === value;
      button.classList.toggle(attribute === 'data-mtype' ? 'is-active' : 'active', active);
      button.setAttribute('aria-pressed', String(active));
      if (active && button.closest('details')) {
        const summary = button.closest('details').querySelector('summary');
        summary.classList.toggle('has-value', value !== 'all');
        summary.querySelector('span').innerHTML = button.innerHTML;
        summary.setAttribute('aria-label', summary.querySelector('b').textContent + ': ' + button.textContent);
      }
    });
  }
  const unfiltered = !worksSearch.value.trim() && [worksYearFilter, worksTypeFilter, worksDomainFilter, worksScaleFilter, worksRegionFilter].every(v => v === 'all');
  document.getElementById('resetFilters').hidden = unfiltered;
  return unfiltered;
}

function renderPages({page, pages, total, start, items}, type) {
  const nav = document.getElementById('worksPages');
  const dict = STRINGS[lang];
  document.getElementById('workCount').textContent = type + ' · ' + (total ? (start + 1) + '–' + (start + items.length) + ' / ' + total : '0');
  nav.hidden = pages < 2;
  nav.closest('.works-bottom').hidden = nav.hidden;
  nav.setAttribute('aria-label', dict.page_nav);
  if (nav.hidden) {
    nav.replaceChildren();
    return;
  }
  const numbers = [];
  for (let i = 1; i <= pages; i++) {
    if (pages > 7 && i > 1 && i < pages && Math.abs(i - page) > 1) {
      if (numbers.at(-1) !== null) numbers.push(null);
    } else numbers.push(i);
  }
  const arrow = (target, title, symbol) => `<button type="button" title="${title}" aria-label="${title}" data-page="${target}"
      ${target < 1 || target > pages ? 'disabled' : ''}>${symbol}</button>`;
  nav.innerHTML = arrow(page - 1, dict.page_prev, '‹') + numbers.map(n => n === null ? '<span>…</span>' :
    `<button type="button" data-page="${n}" ${n === page ? 'aria-current="page"' : ''}>${n}</button>`
  ).join('') + arrow(page + 1, dict.page_next, '›');
}

// 标题、作者和载体的法文页沿用英文原文，备注使用各自的语言列。
function workText(field) {
  return field[lang] || field.en;
}

function workVenue(w) {
  const dict = STRINGS[lang];
  const venue = escapeHtml(workText(w.platform));
  const indicators = [];
  function indicator(label, value, path) {
    const description = escapeHtml(label === dict.downloads ? value + ' ' + label : label + ': ' + value);
    indicators.push(`<span class="work-count" role="img" title="${description}" aria-label="${description}">
      <svg viewBox="0 0 16 16" aria-hidden="true">${path}</svg>${value}</span>`);
  }
  if (w.citations > 0) {
    indicator(w.type === 'Patent' ? dict.patent_citations : dict.citations, w.citations,
      '<path fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity=".8" d="M2 3.5h4.5V8Q6.5 11 3 12.5M6.5 8H2V3.5m7.5 0H14V8q0 3-3.5 4.5M14 8H9.5V3.5"/>');
  }
  if (w.id === 'A015' && Number.isFinite(stats.phd_thesis_downloads)) {
    indicator(dict.downloads, stats.phd_thesis_downloads,
      '<path fill="none" stroke="currentColor" stroke-width="1.7" d="M8 1v9M4 6l4 4 4-4M2 10v4h12v-4"/>');
  }
  return `<div class="w-venue"><span class="venue-name">${venue}</span>${indicators.join('')}</div>`;
}

function workRemarks(remarks) {
  const localized = remarks[workRemarkColumn(lang)];
  if (localized) return localized;
  return remarks.Remarks_EN || remarks.Remarks || '';
}

// 列表只请求临近视口的缩略图，原图留给点击放大。
function workSource(name) {
  return workFiles[name] ? './assets/works/' + workFiles[name] : null;
}

function renderWorkPhotos(slot, work) {
  const photos = workPhotos(work, workFiles);
  if (!photos.length) return;
  const title = workText(work.title);
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.workId = work.id;
  button.setAttribute('aria-label', STRINGS[lang].preview + ': ' + title);
  for (const id of photos) {
    const image = new Image();
    image.alt = id === photos[0] ? title : '';
    image.dataset.original = workSource(id);
    image.loading = 'lazy';
    image.decoding = 'async';
    image.fetchPriority = 'low';
    const picture = document.createElement('picture');
    const mobile = document.createElement('source');
    mobile.media = '(max-width:760px)';
    mobile.srcset = './assets/works/mobile/' + id + '.webp';
    picture.append(mobile, image);
    image.src = './assets/works/preview/' + id + '.webp';
    button.append(picture);
  }
  slot.replaceChildren(button);
}

function workPlaceholder(type) {
  const photo = ['Academic_Conference', 'Institutional_Visit', 'Technical_Report', 'Mentoring_Service'].includes(type);
  const shape = photo
    ? '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m3 18 5-5 3 3 6-6 4 4"/>'
    : '<path d="M14 2H5v20h14V7l-5-5v5h5M8 12h8M8 16h6"/>';
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`;
}

function renderWorks(animate = false) {
  const list = document.getElementById('worksList');
  const overview = syncWorksFilterButtons();
  const terms = worksSearch.value.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = overview ? latestByType(works) : works.filter((w) => {
    const [start, end = start] = w.year.split('–');
    if (worksYearFilter !== 'all' && (worksYearFilter < start || worksYearFilter > end)) return false;
    if (terms.length) {
      const text = [w.id, ...Object.values(w.remarks), workRemarks(w.remarks), ...[w.title, w.authors, w.platform]
        .flatMap(field => [field.zh, field.en, workText(field)])].join(' ').normalize('NFKC').toLowerCase();
      const searchable = script ? text + ' ' + script.convert(text) : hanja ? text + ' ' + hanja.mixedText(text).normalize('NFKC') : text;
      if (!terms.every(term => searchable.includes(term))) return false;
    }
    const okScale = worksScaleFilter === 'all' || w.scaleLabel === worksScaleFilter;
    const okType = worksTypeFilter === 'all' || w.type === worksTypeFilter;
    const okDom = worksDomainFilter === 'all' || (w.labels || []).includes(worksDomainFilter);
    return okScale && okType && okDom && (worksRegionFilter === 'all' || w.regions.includes(worksRegionFilter));
  });

  const type = worksTypeFilter === 'all' ? STRINGS[lang].filter_all : TYPE_LABELS[worksTypeFilter]?.[lang] || worksTypeFilter;
  // 概览每类一条，全部放在同一页；只有完整列表和筛选结果分页。
  const result = overview
    ? { page: 1, pages: 1, total: filtered.length, start: 0, items: filtered }
    : pageOf(filtered, worksPage);
  worksPage = result.page;
  renderPages(result, overview ? STRINGS[lang].latest_by_type : type);
  if (!result.total) {
    list.innerHTML = `<div class="works-empty">${STRINGS[lang].works_empty}</div>`;
  } else {
    list.innerHTML = result.items.map((w, i) => {
      const remarks = workRemarks(w.remarks);
      return `
    <div class="work-row-wrap" data-record-id="${escapeHtml(w.id)}">
      <div class="work-row">
        <div class="w-year">${w.year}</div>
        <div class="w-scale">${escapeHtml(workScaleName(w.scaleLabel))}</div>
        <div class="w-type">${escapeHtml((TYPE_LABELS[w.type] && TYPE_LABELS[w.type][lang]) || w.type)}</div>
        <div class="work-thumb">${workPlaceholder(w.type)}</div>
        <div class="w-main">
          <h3 class="w-title" id="work-title-${i}">${escapeHtml(workText(w.title))}</h3>
          ${workVenue(w)}
        </div>
        <div class="w-region">${renderFlagBadges(w.regions)}</div>
        <button type="button" class="work-toggle w-plus" aria-labelledby="work-title-${i}" aria-controls="ws-${i}" aria-expanded="false">+</button>
      </div>
      <div class="work-summary" id="ws-${i}" inert aria-hidden="true"><div class="ws-clip">
        <div class="ws-inner">
          <div class="ws-authors">${highlightAuthor(workText(w.authors))}</div>
          ${remarks ? `<div class="ws-remarks">${escapeHtml(remarks)}</div>` : ''}
          <div class="ws-meta-row">
            <span>ID ${escapeHtml(w.id)}</span>
            ${w.link ? `<a class="ws-link" href="${escapeHtml(w.link)}" target="_blank" rel="noopener">${STRINGS[lang].link_lbl}</a>` : ''}
          </div>
        </div>
      </div></div>
    </div>`;
    }).join('');
    // 无图片的条目保留占位图。
    list.querySelectorAll('.work-thumb').forEach((slot, index) => {
      const work = result.items[index];
      if (!/^[A-Z]\d+$/.test(work.id)) return;
      renderWorkPhotos(slot, work);
    });
  }

  renderReading(list);
  // 只过渡新行的透明度，避免每帧重排成长短不同的列表。
  list.getAnimations().forEach(animation => animation.cancel());
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    list.animate([{opacity:.7},{opacity:1}], {duration:180,easing:'ease-out'});
  }
}

function animateEssayArt(card) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const art = card.querySelector('.ec-art');
  if (!art?.offsetWidth || art.getAnimations({subtree:true}).length) return;
  const duration = 2400;
  if (card.dataset.eid === 'leaving-the-lab') {
    art.querySelector('.beam').animate([0,-24,24,0].map(y=>({transform:'translateY('+y+'px)'})),
      {duration,easing:'ease-in-out'});
  } else if (card.dataset.eid === 'light-and-photography') {
    for (const blade of art.querySelectorAll('.blade')) {
      blade.animate({transform:['none','rotate(22deg) scaleX(.9)','none']},
        {duration:1800,easing:'ease-in-out'});
    }
  } else if (card.dataset.eid === 'infinite-games') {
    // 两圆保持相对位置，中心点不动。
    const circles = art.querySelectorAll('circle');
    for (const ring of [circles[0], circles[1]]) {
      ring.animate({transform:['rotate(0turn)', 'rotate(1turn)']},
        {duration, easing:'cubic-bezier(.42,0,.24,1)'});
    }
  } else if (card.dataset.eid === 'xiangqi-strategy') {
    // 棋盘交点间距为视图宽高的 24%，每步落定后稍停。
    const path = [[0,0], [-24,0], [-24,24], [0,24], [0,0]];
    const frames = path.flatMap(([x,y], i) => {
      const transform = `translate(${x}%, ${y}%)`;
      return [
        {transform, offset:i ? (i - .28) / 4 : 0},
        {transform, offset:i / 4, easing:'ease-in-out'}
      ];
    });
    art.querySelector('circle').animate(frames, duration);
  }
}

function essayDate(e) {
  return [e.year, e.month, e.day].filter(Boolean).map(part => String(part).padStart(2, '0')).join('.');
}

function renderEssays() {
  const articlePath = e => homeLanguageRoutes[lang] + 'essays/' + e.id + '/';
  const grid = document.getElementById('essayGrid');
  if (!grid) return;
  const sorted = sortEssays(essays);
  const firstExternal = sorted.findIndex(e => !e.body);
  const cardCount = firstExternal === -1 ? 3 : Math.min(3, firstExternal);
  const essayTitle = e => titlePhrases(e.title[lang] || '');
  const articleTitle = e => {
    const title = essayTitle(e);
    return `<a tabindex="-1" style="color:inherit;text-decoration:none" href="${articlePath(e)}">${title}</a>`;
  };
  grid.innerHTML = sorted.slice(0, cardCount).map((e) => `
    <article class="essay-card" data-eid="${e.id}" tabindex="0" role="button">
      <div>
        <div class="ec-top"><span>${escapeHtml(e.tag[lang])}</span><time>${essayDate(e)}</time><span class="ec-foot" aria-hidden="true">→</span></div>
        <div class="ec-body-wrap">
          <div>
            <h3 class="ec-title">${articleTitle(e)}</h3>
            <p class="ec-excerpt">${escapeHtml(e.excerpt?.[lang] || '')}</p>
          </div>
          ${e.svg ? `<div class="ec-art" aria-hidden="true">${e.svg}</div>` : ''}
        </div>
      </div>
    </article>`).join('');

  const archive = sorted.slice(cardCount).map(e => {
    const read = `<span class="essay-arrow" aria-hidden="true">→</span>`;
    const action = (label, attrs = "") => e.url
      ? `<a ${attrs} href="${escapeHtml(e.url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
      : `<a ${attrs} href="${articlePath(e)}" data-eid="${e.id}">${label}</a>`;
    const title = escapeHtml(e.title[lang]);
    return `<article class="essay-row" data-essay="${escapeHtml(e.id)}"><time>${essayDate(e)}</time><span>${escapeHtml(e.tag[lang])}</span>
      <h3>${action(essayTitle(e))}</h3>${action(read, `aria-label="${title}"`)}</article>`;
  }).join('');
  if (archive) grid.insertAdjacentHTML('beforeend', `<div class="essay-archive">${archive}</div>`);
  renderReading(grid);

  grid.querySelectorAll('.essay-card').forEach(card => {
    card.addEventListener('mouseenter', () => animateEssayArt(card));
  });
  grid.querySelectorAll('[data-eid]').forEach((card) => {
    const openModal = () => {
      const e = essays.find((it) => it.id === card.getAttribute('data-eid'));
      if (!e) return;
      document.getElementById('emMeta').textContent = `${e.tag[lang]} · ${essayDate(e)}`;
      document.getElementById('emTitle').textContent = e.title[lang];
      document.getElementById('emProse').innerHTML = e.body[lang].map((p) => `<p>${escapeHtml(p)}</p>`).join('');
      const modal = document.getElementById('essayModal');
      modal.dataset.eid = e.id;
      for (const id of ['emMeta','emTitle','emProse']) renderReading(document.getElementById(id));
      modal.querySelector('.ec-art').innerHTML = e.svg || '';
      modal.showModal();
      modal.querySelector('.em-dialog').scrollTop = 0;
      animateEssayArt(modal);
    };
    card.addEventListener('click', ev => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      openModal();
    });
    if (card.matches('.essay-card')) card.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openModal(); }
    });
  });
}


function syncRegionalFlags() {
  const flags = {
    tw: ['HK', 'MO'].includes(visitorRegion) ? visitorRegion : 'CN',
    en: visitorRegion === 'US' ? 'US' : 'GB'
  };
  for (const [locale, code] of Object.entries(flags)) {
    const option = document.querySelector('#langMenu [data-lang="' + locale + '"] .flag-ico');
    if (option) option.innerHTML = flagImage(code);
    if (displayLocale() === locale) document.getElementById('langCurrentFlag').innerHTML = flagImage(code);
  }
}

const browserLanguage = preferredLocale(navigator);
const moreLabels = {
  zh:'更多语言', tw:'更多語言', en:'More languages', de:'Weitere Sprachen', fr:'Autres langues', ja:'ほかの言語', ko:'다른 언어'
};
function filterLanguages(expanded = false) {
  const menu = document.getElementById('langMenu');
  const preferred = suggestedLanguages(lang, browserLanguage, visitorRegion);
  let hidden = 0;
  for (const button of menu.querySelectorAll('[data-lang]')) {
    const key = button.dataset.lang;
    button.hidden = !expanded && !preferred.has(key === 'tw' ? 'zh' : key);
    if (button.hidden) hidden++;
  }
  menu.querySelector('.lang-more').hidden = !hidden;
}

function renderLangMenu() {
  const lang = displayLocale();
  const isChinese = lang === 'zh' || lang === 'tw';
  if (isChinese) writeCache('chinese-script', lang);
  const chinese = isChinese ? lang : ((readCache('chinese-script') || browserLanguage) === 'tw' ? 'tw' : 'zh');
  const options = menuLanguages(LANG_META, chinese);
  const meta = options.find(([key]) => key === lang)[1];
  document.getElementById('langBtn').setAttribute('aria-label', meta.label);
  const {label, close, clear} = searchLabels[lang];
  document.getElementById('emClose').setAttribute('aria-label', close);
  if (lang === 'ko') {
    document.querySelector('.brand').setAttribute('aria-label', '쉬홍 홈');
    document.querySelector('.nav-desktop').setAttribute('aria-label', '주 메뉴');
  }
  if (lang === 'ja') {
    document.querySelector('.brand').setAttribute('aria-label', '徐泓 ホーム');
    document.querySelector('.nav-desktop').setAttribute('aria-label', 'メインメニュー');
  }
  searchButton.title = query.placeholder = label;
  for (const el of [searchButton, query, searchDialog]) el.setAttribute('aria-label', label);
  for (const [button, text] of [[closeSearch,close],[clearSearch,clear]]) {
    button.title = text;
    button.setAttribute('aria-label', text);
  }
  document.getElementById('langCurrentFlag').innerHTML = flagImage(meta.flag);
  document.getElementById('langCurrentLabel').textContent = meta.label;
  const menu = document.getElementById('langMenu');
  menu.innerHTML = options.map(([k, v]) => `
    <button type="button" class="lang-opt ${k === lang ? 'active' : ''}" data-lang="${k}" aria-current="${k === lang}">
      <span class="lang-opt-left"><span class="flag-ico">${flagImage(v.flag)}</span><span>${v.label}</span></span>
    </button>`).join('') + `<button type="button" class="lang-more" aria-label="${moreLabels[lang]}" title="${moreLabels[lang]}">
      <svg width="20" height="6" viewBox="0 0 20 6" fill="currentColor" aria-hidden="true">
        <circle cx="3" cy="3" r="1.7"/><circle cx="10" cy="3" r="1.7"/><circle cx="17" cy="3" r="1.7"/>
      </svg>
    </button>`;
  menu.querySelector('.lang-more').addEventListener('click', () => {
    const first = menu.querySelector('[data-lang][hidden]');
    filterLanguages(true);
    first?.focus({preventScroll:true});
  });
  filterLanguages();
  syncRegionalFlags();
  document.querySelectorAll('.lang-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-lang');
      document.getElementById('langWrap').classList.remove('open');
      document.getElementById('langBtn').setAttribute('aria-expanded', 'false');
      if (next === lang) return;
      switchLanguage(next);
    });
  });
}

const themeButton = document.getElementById('themeBtn');
function labelThemeButton() {
  const key = document.documentElement.dataset.theme === 'dark' ? 'to_light' : 'to_dark';
  themeButton.title = STRINGS[lang][key];
  themeButton.setAttribute('aria-label', themeButton.title);
}
themeButton.addEventListener('click', () => {
  const root = document.documentElement;
  const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  try { localStorage.setItem('pb:theme', theme); } catch { /* 隐私模式下仍可切换 */ }
  labelThemeButton();
});

// 法语来源介词：复数优先于元音省略，例如 des États-Unis。
const pluralOrigins = new Set('AE AS AX BM BQ BS CC CK FJ FK FO KM KY MH MP MV NL PH PN PS PW SB SC TC TF US VG VI WS'.split(' '));
const masculineOrigins = new Set('BD BF BI BJ BN BR BT BW BZ CA CD CG CL CM CR CV DK EH GA GB GH GL GT GY HN IO JP KE KG KH KW KZ LA LB LI LK LR LS LU MA ME ML MM MW MX MZ NE NG NI NP PA PE PK PT PY QA RW SD SN SR SS SV TD TG TJ TL TM VE VN VU XK YE'.split(' '));
function frenchOrigin(code, country) {
  if (!country) return 'du monde entier';
  const name = ({HK:'Hong Kong',MO:'Macao',VA:'Vatican',PS:'Territoires palestiniens'})[code] || country;
  if (pluralOrigins.has(code)) return 'des ' + name;
  if (code === 'VA' || masculineOrigins.has(code)) return 'du ' + name;
  if (code === 'HT' || /^[AEIOUY]/i.test(name.normalize('NFD'))) return 'd’' + name;
  return 'de ' + name;
}

// 德语 aus 后用第三格，带冠词的国名不能直接拼接显示名称。
function germanOrigin(code, country) {
  return ({
    CH:'der Schweiz', AT:'Österreich', US:'den USA', GB:'Großbritannien',
    NL:'den Niederlanden', AE:'den Vereinigten Arabischen Emiraten',
    TR:'der Türkei', UA:'der Ukraine', SK:'der Slowakei', MN:'der Mongolei',
    DO:'der Dominikanischen Republik', CF:'der Zentralafrikanischen Republik',
    CD:'der Demokratischen Republik Kongo', CG:'der Republik Kongo',
    PH:'den Philippinen', MV:'den Malediven', BS:'den Bahamas', SC:'den Seychellen',
    HK:'Hongkong', MO:'Macau', VA:'dem Vatikan'
  })[code] || country;
}

// 有键无年份表示已到访、首访年份待核；没有键才表示尚未到访。
let footprints, footprintPlaces, visitors, pinned = saved?.country || '';
let weather, distanceLabel, guestInfo;
// 仅在页脚的窄栏使用简称，完整名称由浏览器按当前语言提供。
const footerRegions = {
  en: {BA:'Bosnia H.', AE:'UAE', HK:'Hong Kong', MO:'Macao', DO:'Dominican Rep.', CF:'Central Afr. Rep.', CD:'DR Congo', GQ:'Eq. Guinea', TT:'Trinidad & T.', AG:'Antigua & B.', PG:'PNG', VC:'St. Vincent & G.', KN:'St. Kitts & N.', ST:'São Tomé & P.', PS:'Palestine'},
  de: {BA:'Bosnien-H.', AE:'VAE', HK:'Hongkong', CD:'DR Kongo', GB:'Großbritannien', US:'USA'},
  fr: {BA:'Bosnie-H.', AE:'Émirats arabes', HK:'Hong Kong', MO:'Macao', DO:'Rép. dominicaine', CF:'Centrafrique', CD:'RD Congo', GQ:'Guinée équat.', TT:'Trinité-et-T.', AG:'Antigua-et-B.', PG:'Papouasie-N.-G.', VC:'St-Vincent-et-G.', KN:'St-Christophe-et-N.', ST:'São Tomé-et-P.', PS:'Palestine'},
  zh: {BA:'波黑', AE:'阿联酋', HK:'中国香港', MO:'中国澳门', TW:'中国台湾', CF:'中非', CD:'刚果（金）'},
  tw: {BA:'波赫', AE:'阿聯酋', HK:'中國香港', MO:'中國澳門', TW:'中國臺灣', CF:'中非', CD:'剛果（金）'}
};
function footerRegion(el, code, name) {
  const label = footerRegions[lang]?.[code] || name;
  if (name && label !== name) el.title = name;
  else el.removeAttribute('title');
  return label;
}
function updateGuestDetails() {
  if (!distanceLabel) return;
  const code = pinned || visitorRegion;
  const locale = document.documentElement.lang;
  const country = code && code !== 'XX' && new Intl.DisplayNames(locale,{type:'region',fallback:'none'}).of(code);
  const own = country && code === visitorRegion;
  const count = country ? visitors?.counts[code] ?? 0 : visitors?.total;
  const chinese = lang === 'zh' || lang === 'tw';
  const total = lang === 'ko' ? count+'명' : lang === 'ja' ? count+'人' : lang === 'de' ? count + (count === 1 ? ' Gast' : ' Gäste') : chinese ? '共'+count+'位' : count+' '+(lang === 'fr' ? 'visiteur' : 'visitor')+(count === 1 ? '' : 's');
  const ordinal = lang === 'ko' ? count+'번째' : lang === 'ja' ? count+'人目' : chinese ? '第'+count+'位' : 'N°'+count;
  const origin = document.getElementById('guestOrigin');
  origin.textContent = (footerRegion(origin,code,country) || STRINGS[lang].guest_earth)
    + (visitors && (!own || count) ? ' · '+(own ? ordinal : total) : '');
  document.getElementById('guestDistance').textContent = distanceLabel(code,own ? visitorLocation : null,locale,lang) || '—';
  showFootprint(code);
}
function showFootprint(code) {
  const region = code || visitorRegion;
  const el = document.getElementById('guestFootprint');
  const name = region && new Intl.DisplayNames(document.documentElement.lang,{type:'region',fallback:'none'}).of(region);
  if (!name || !footprints || region === 'XX') { el.removeAttribute('title'); el.textContent = '—'; return; }
  const year = footprints[region];
  const place = footerRegion(el,region,name);
  if (region === 'CN') el.textContent = {ko:'중국 본토 (고향)',ja:'中国大陸（故郷）',zh:'中国大陆 (故乡)',tw:'中國大陸 (故鄉)',en:'Mainland China (home)',de:'Festlandchina (Heimat)',fr:'Chine continentale (pays natal)'}[lang];
  else if (year !== undefined) {
    const prefix = year ? {ko:'첫 방문: ',ja:'初訪問：',zh:'首访',tw:'首訪',en:'First visit: ',de:'Erster Besuch: ',fr:'Première visite : '}
      : {ko:'방문: ',ja:'訪問：',zh:'到访',tw:'到訪',en:'Visited: ',de:'Besucht: ',fr:'Visite : '};
    el.textContent = prefix[lang]+place+(year ? ' ('+year+')' : '');
  } else {
    const city = footprintPlaces?.capitals[region];
    const destination = footprintPlaces?.cities[city] || city || name;
    el.textContent = {ko:'가고 싶은 곳: '+destination,ja:destination+'を訪ねたい',zh:'期待去'+destination+'旅行',tw:'期待去'+destination+'旅行',en:'Hope to visit '+destination,de:'Reiseziel: '+destination,fr:'Destination rêvée : '+destination}[lang];
  }
}

// 按相邻点找出最大的一片，避免海外领地把国旗拉离本土。
function mapAnchor(points) {
  const rest = new Set(points);
  let largest = [];
  for (const first of rest) {
    const group = [first];
    rest.delete(first);
    for (const cell of group) {
      for (let x = Math.max(0, cell % 180 - 1); x <= Math.min(179, cell % 180 + 1); x++) {
        for (let y = Math.floor(cell / 180) - 1; y <= Math.floor(cell / 180) + 1; y++) {
          const neighbor = y * 180 + x;
          if (rest.delete(neighbor)) group.push(neighbor);
        }
      }
    }
    if (group.length > largest.length) largest = group;
  }
  const xs = largest.map(n => n % 180);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, bottom: Math.floor(Math.max(...largest) / 180) };
}

let localizeVisitorMap, visitorRegion = '', visitorLocation;
function setupVisitorMap(dots, {counts}) {
  const map = document.getElementById('visitorMap');
  const flag = document.getElementById('mapFlag');
  const peak = Math.max(...Object.values(counts));
  const cells = new Map();
  const anchors = new Map();
  // Natural Earth 1:50m 国界按两度网格采样，每行 180 格；每个国家只生成一个路径。
  for (const [code, original] of Object.entries(dots)) {
    // 隔行错开取点，小地区至少留一个点，命中测试使用同一份坐标。
    const points = original.filter(n => (n % 180 + Math.floor(n / 180)) % 2 === 0);
    if (!points.length && original.length) points.push(original[Math.floor(original.length / 2)]);
    const path = document.createElementNS(map.namespaceURI,'path');
    path.setAttribute('d',points.map(n => `M${n%180} ${Math.floor(n/180)}h.001`).join(''));
    if (/^[A-Z]{2}$/.test(code) && points.length) {
      anchors.set(code, mapAnchor(original));
      path.dataset.code = code;
      path.setAttribute('tabindex','0');
      path.setAttribute('role','button');
      path.classList.toggle('small-country', points.length <= 2);
      if (counts[code]) path.style.setProperty('--density', .36 + .64*Math.log1p(counts[code])/Math.log1p(peak));
      else path.style.stroke = 'inherit';
      original.forEach(n => cells.set(n,code));
    }
    map.append(path);
  }
  // 高亮层使用全部采样点，单点地区用紧凑的四点簇标识。
  const highlight = document.createElementNS(map.namespaceURI,'path');
  highlight.classList.add('country-dots');
  map.append(highlight);
  let current, names;
  const home = () => dots[visitorRegion]?.length ? visitorRegion : '';
  function show(code) {
    if (current === code) return;
    current = code;
    map.querySelector('.selected')?.classList.remove('selected');
    map.querySelector(`[data-code="${code}"]`)?.classList.add('selected');
    const points = dots[code] || [];
    highlight.setAttribute('d', points.map(n => {
      const x = n % 180, y = Math.floor(n / 180);
      if (points.length > 1) return `M${x} ${y}h.001`;
      return [-.45,.45].flatMap(dx => [-.45,.45].map(dy => `M${x+dx} ${y+dy}h.001`)).join('');
    }).join(''));
    flag.hidden = !code;
    flag.querySelector('.map-country').innerHTML = code ? flagImage(code) : '';
    weather?.showMapWeather(code);
    if (points.length) {
      // SVG 视口四周各留了一格。
      const {x, bottom} = anchors.get(code);
      flag.style.setProperty('--map-x', (100 * (x + 1) / 182) + '%');
      flag.style.top = 'calc(' + (100 * (bottom + 1) / 74) + '% + 6px)';
    }
  }
  localizeVisitorMap = () => {
    names = new Intl.DisplayNames(document.documentElement.lang,{type:'region'});
    for (const path of map.querySelectorAll('[data-code]')) {
      path.classList.toggle('home',path.dataset.code === home());
      path.setAttribute('aria-label',names.of(path.dataset.code));
    }
    current = undefined;
    show(pinned || home());
    updateGuestDetails();
  };
  localizeVisitorMap();
  function countryAt(event) {
    const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(map.getScreenCTM().inverse());
    if (event.target.dataset.code) return event.target.dataset.code;
    // 扩大点间空隙的命中范围，邻国之间仍按最近点分界。
    let nearest, distance = 1.8 ** 2;
    for (let x = Math.max(0, Math.ceil(point.x-1.8)); x <= Math.min(179, point.x+1.8); x++) {
      for (let y = Math.ceil(point.y-1.8); y <= point.y+1.8; y++) {
        const code = cells.get(x + 180*y);
        const d = (x-point.x)**2 + (y-point.y)**2;
        if (code && d < distance) { nearest = code; distance = d; }
      }
    }
    return nearest;
  }
  map.onpointermove = event => {
    if (event.pointerType === 'mouse') {
      const code = countryAt(event);
      map.style.cursor = code ? 'pointer' : '';
      show(code || pinned || home());
    }
  };
  map.onpointerleave = map.onfocusout = () => show(pinned || home());
  map.onfocusin = event => show(event.target.dataset.code || home());
  function chooseCountry(code) {
    pinned = code === home() ? '' : code;
    weather?.selectCountry(pinned);
    updateGuestDetails();
    show(pinned || home());
  }
  map.onclick = event => chooseCountry(countryAt(event) || '');
  map.onkeydown = event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      chooseCountry(event.target.dataset.code || '');
    }
  };
}

function applyLanguage() {
  for (const link of document.querySelectorAll('.impact-strip [data-zh-href]')) {
    if (lang === 'zh' || lang === 'tw') link.href = link.dataset.zhHref;
    else link.removeAttribute('href');
  }
  labelThemeButton();
  document.documentElement.lang = ({tw:'zh-Hant', zh:'zh-Hans'})[displayLocale()] || lang;
  localizeVisitorMap?.();
  document.title = STRINGS[lang].page_title;
  const dict = STRINGS[lang];
  document.querySelector('#about figure img').alt=dict.hong_alt;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (el.matches('.section-lead') && dict[k]) setLead(el, headingText(dict[k]), dict.mobileLeads?.[k]);
    else if (dict[k]) el.textContent = el.matches('.section-sub') ? headingText(dict[k]) : dict[k];
    if (el.matches('.hero-anchor-link, [data-i18n="ft_top"]')) {
      const arrow = el.textContent.match(/[↓→↑]/);
      if (arrow) {
        const icon = document.createElement('span');
        icon.className = 'link-arrow';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = arrow[0];
        const [before, after] = el.textContent.split(arrow[0]);
        el.replaceChildren(before, icon, after);
      }
    }
  });
  const logos = document.getElementById('hongLogos');
  logos.innerHTML = renderOrgLogos(['ETH']);
  whenNear(logos, 0, () => revealImages(logos));
  renderLangMenu();
  renderFieldStories();

  renderAtlas();
  const about = document.querySelector('#about figure');
  const mobile = matchMedia('(max-width:760px)');
  whenNear(about, mobile.matches ? 90 : 180, () => {
    const photo = about.querySelector('img');
    const syncPhoto = () => {
      photo.srcset = mobile.matches ? photo.dataset.mobileSrcset : photo.dataset.srcset;
    };
    syncPhoto();
    photo.src = photo.dataset.src;
    mobile.addEventListener('change', syncPhoto);
  });
  whenNear(fieldStories, 360, () => {
    storiesNear = true;
    revealImages(fieldStories);
  });
  whenNear(document.getElementById('game'), 720, loadStrategy);
  whenNear(document.getElementById('publications'), 740, loadWorks);
  renderReading(document.getElementById('biography'));
  renderEssays();
  showStats();
}

const tiles = [...document.querySelectorAll('.element-tile')];
// 氢的 1s 轨道只有一个电子，其余元素展示最外层 s² 和 p 电子。
const outerP = { Sc:0, At:5, Ga:1, Co:0, Es:0 };
function drawOuterOrbitals(symbol) {
  if(symbol==='H')return '<g class="orbital-s"><circle r="33" class="outline"/><circle cx="-33" r="3.5"/></g>';
  const p=outerP[symbol];
  // 用圆与双叶轮廓表示投影，亮点只表达占据数，不代表经典运动轨迹。
  const s = '<g class="orbital-s"><circle r="33" class="outline"/><circle cx="-33" r="3.5"/><circle cx="33" r="3.5"/></g>';
  const lobes = Array.from({length:Math.min(p,3)}, (_, i) => {
    const angle = [-34,34,90][i];
    const pair = p > i + 3 ? '<circle cx="-42" r="3.5"/>' : '';
    return `<g transform="rotate(${angle})">
      <path class="outline" d="M0 0 C56 -39 56 39 0 0 C-56 -39 -56 39 0 0Z"/>
      <circle cx="42" r="3.5"/>${pair}
    </g>`;
  });
  return s + '<g class="orbital-p">' + lobes.join('') + '</g>';
}
const playedTiles = new WeakSet();
const visibleTiles = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (isIntersecting) autoPlayTile(target);
  }
}, {threshold: 0.5});

function autoPlayTile(tile) {
  if (playedTiles.has(tile) || !tile.classList.contains('is-active') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const rect = tile.getBoundingClientRect();
  if (rect.top < document.getElementById('siteHeader').getBoundingClientRect().bottom ||
      rect.bottom > innerHeight) return;
  if (tile.getAnimations().some(a => a.transitionProperty === 'background-color')) return;
  playedTiles.add(tile);
  visibleTiles.unobserve(tile);
  playOrbit(tile);
}

function playOrbit(tile) {
    const atom = tile.querySelector('.atom');
    const symbol = tile.querySelector('.el-sym').textContent;
    if (!atom.firstChild) atom.innerHTML = `<svg viewBox="-48 -48 96 96">${drawOuterOrbitals(symbol)}</svg>`;
    tile.classList.add('excited');
}
for (const tile of tiles) {
  visibleTiles.observe(tile);
  tile.addEventListener('click', () => playOrbit(tile));
  tile.addEventListener('transitionend', event => {
    if (event.target === tile && event.propertyName === 'background-color') autoPlayTile(tile);
  });
  tile.addEventListener('animationend', event => {
    if (event.animationName === 'atom-fade') tile.classList.remove('excited');
  });
}

const searchButton = document.getElementById('siteSearchBtn');
const searchDialog = document.getElementById('siteSearch');
const query = document.getElementById('siteQuery');
const results = document.getElementById('siteResults');
const searchStatus = document.getElementById('searchStatus');
const closeSearch = document.getElementById('closeSearch');
const clearSearch = document.getElementById('clearSearch');
const searchLabels = {
  ko:{label:'사이트 검색', close:'닫기', clear:'검색어 지우기', index:'목차', home:'홈',
    count:n=>n ? '검색 결과 '+n+'건' : '검색 결과가 없습니다'},
  ja:{label:'サイト内検索', close:'閉じる', clear:'検索をクリア', index:'目次', home:'ホーム',
    count:n=>n ? n+'件' : '該当する項目はありません'},
  zh:{label:'全站搜索', close:'关闭', clear:'清空搜索', index:'章节索引', home:'首页',
    count:n=>n ? n+' 条结果' : '未找到相关内容'},
  tw:{label:'全站搜尋', close:'關閉', clear:'清空搜尋', index:'章節索引', home:'首頁',
    count:n=>n ? n+' 筆結果' : '沒有找到相關內容'},
  en:{label:'Search this site', close:'Close', clear:'Clear search', index:'Sections', home:'Home',
    count:n=>n ? n+(n===1?' result':' results') : 'No results found'},
  de:{label:'Website durchsuchen', close:'Schließen', clear:'Suche löschen', index:'Abschnitte', home:'Startseite',
    count:n=>n ? n+' Treffer' : 'Keine Treffer'},
  fr:{label:'Rechercher sur le site', close:'Fermer', clear:'Effacer la recherche', index:'Rubriques', home:'Accueil',
    count:n=>n ? n+(n===1?' résultat':' résultats') : 'Aucun résultat'}
};
const fold = value => String(value).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();

// 每次打开时读取当前语言与最新成果，隐藏卡片和未翻到的页也可检索。
function searchIndex() {
  const items = [];
  const add = (section, title, words, action, group = '') => {
    const raw = [title,group,...words].join(' ');
    const mixed = hanja && ['essays','publications'].includes(section) ? hanja.mixedText(raw) : '';
    items.push({section,title,group,action,key:fold(title),text:fold(raw+' '+mixed+(script ? ' '+script.convert(raw) : ''))});
  };
  const names = Object.fromEntries(desktopLinks.map(a => [a.hash.slice(1),a.lastElementChild.textContent]));
  for (const [section,title] of Object.entries(names)) add(section,title,[]);
  add('contact',STRINGS[lang].hong_contact,[document.getElementById('contact').innerText]);
  add('about',document.getElementById('hongName').innerText,[document.getElementById('about').innerText],null,names.about);
  content.HERO[lang].scenes.forEach((s,i) => add('heroSection',s[2],s,()=>{
    if (window.jump) window.jump(i);
    else window.initialStop = i;
  },searchLabels[lang].home));
  FIELD_STORIES.forEach((s,i)=>add('scale',s.title[lang],[s.tab[lang],s.role[lang],s.connection[lang],...s.sides.flatMap(side=>[
    FLAG_NAMES[side.country][lang],side.place[lang],side.year,side.body[lang],side.caption[lang]
  ])],()=>selectStory(i),names.scale));
  for (const city of CITIES) {
    const cards = cityCards(city.id);
    add('atlas',city.name[lang]+' · '+cards.map(c=>c.org[lang]).join(' / '),
      [...city.airports,city.greeting,...Object.values(city.name),city.body?.[lang],
       ...cards.flatMap(c=>[periodText(c),...Object.values(c.org),c.role[lang],...c.logos])],
      ()=>selectAtlasCity(city.id),names.atlas);
  }
  TEA.cases.forEach((c,i)=>add('game',c.title[lang],[JSON.stringify(c.brief??c),JSON.stringify(c.params)],()=>selectCase(i),names.game));
  for (const e of essays) add('essays',e.title[lang],[e.tag[lang],e.excerpt?.[lang],e.body?.[lang],essayDate(e)],()=>{
    const row = [...document.querySelectorAll('#essayGrid article')].find(a =>
      a.dataset.eid === e.id || a.querySelector('[data-eid]')?.dataset.eid === e.id ||
      (e.url && a.querySelector('a[href]')?.getAttribute('href') === e.url));
    if (row?.dataset.eid) row.click();
    else if (row?.querySelector('[data-eid]')) row.querySelector('[data-eid]').click();
    else row?.scrollIntoView({block:'center'});
  }, names.essays);
  for (const w of works) add('publications',workText(w.title),
    [w.year,...Object.values(w.remarks),workRemarks(w.remarks),...[w.title,w.platform,w.authors].flatMap(f=>[f.zh,f.en,workText(f)])],
    ()=>{resetWorkFilters();worksSearch.value=w.id;updateWorkFilters();},
    [TYPE_LABELS[w.type]?.[lang],w.year,w.id].join(' · '));
  return items;
}

let searchItems = [];

// 用原文的字符边界标注命中词，保留法语重音和上下标，不拼接 HTML。
function highlightMatch(node, value, terms) {
  const text = String(value);
  if (!terms.length) {
    node.textContent = text;
    return;
  }
  const offsets = [];
  let offset = 0;
  for (const char of text) {
    const length = fold(char).length;
    for (let i=0; i<length; i++) offsets.push(offset);
    offset += char.length;
  }
  offsets.push(text.length);
  const normalized = fold(text);
  let start = 0;
  for (let i=0; i<normalized.length; i++) {
    const term = terms.find(t=>normalized.startsWith(t,i));
    if (!term) continue;
    const end = offsets[i+term.length];
    if (end > offsets[i]) {
      const mark = document.createElement('mark');
      mark.textContent = text.slice(offsets[i],end);
      node.append(text.slice(start,offsets[i]),mark);
      start = end;
    }
    i += term.length-1;
  }
  node.append(text.slice(start));
}

function appendShortcut(button, section) {
  if (section === 'contact') {
    button.className = 'search-contact';
    button.append(document.getElementById('searchMail').content.cloneNode(true));
    return;
  }
  const tile = document.querySelector('#'+section+' .element-tile');
  const symbol = document.createElement('span');
  symbol.className = 'search-symbol';
  symbol.setAttribute('aria-hidden','true');
  symbol.append(tile.querySelector('.el-num').cloneNode(true),tile.querySelector('.el-sym').textContent);
  button.append(symbol);
}

function showMatches() {
  const terms = fold(query.value.trim()).split(/\s+/).filter(Boolean).sort((a,b)=>b.length-a.length);
  const matches = terms.length ? searchItems.filter(x=>terms.every(t=>x.text.includes(t)))
    .sort((a,b)=>Number(terms.every(t=>b.key.includes(t)))-Number(terms.every(t=>a.key.includes(t))))
    : searchItems.filter(x=>!x.group);
  const labels = searchLabels[lang];
  searchStatus.textContent = terms.length ? labels.count(matches.length) : labels.index;
  clearSearch.hidden = !query.value;
  results.classList.toggle('search-index', !terms.length);
  results.replaceChildren(...matches.map(item=>{
    const button = document.createElement('button');
    button.type = 'button';
    if (!terms.length) appendShortcut(button, item.section);
    const text = document.createElement('span');
    text.className = 'search-title';
    if (item.group) {
      const meta = document.createElement('small');
      highlightMatch(meta,item.group,terms);
      text.append(meta);
    }
    highlightMatch(text,item.title,terms);
    button.append(text);
    if (button.classList.contains('search-contact')) {
      const email = document.createElement('span');
      email.textContent = document.querySelector('.ft-email').textContent;
      button.append(email);
    }
    if (terms.length || item.section==='contact') {
      button.append(document.getElementById('searchArrow').content.cloneNode(true));
    }
    button.onclick = ()=>{
      searchDialog.close();
      prepareTarget(item.section);
      location.hash = item.section;
      document.getElementById(item.section).scrollIntoView({block:'start',behavior:'instant'});
      item.action?.();
    };
    return button;
  }));
  results.scrollTop = 0;
}
// 手机软键盘不会总是改变布局视口，按当前可见区域限制搜索结果高度。
function fitSearch() {
  searchDialog.style.setProperty('--search-height', (window.visualViewport?.height || innerHeight)+'px');
}
searchButton.onclick = ()=>{
  loadWorks();
  searchItems = searchIndex();
  query.value = '';
  showMatches();
  fitSearch();
  window.visualViewport?.addEventListener('resize', fitSearch);
  searchDialog.showModal();
  query.focus();
};
searchDialog.onclose = ()=>window.visualViewport?.removeEventListener('resize', fitSearch);
closeSearch.onclick = ()=>searchDialog.close();
clearSearch.onclick = ()=>{
  query.value = '';
  showMatches();
  query.focus();
};
searchDialog.onclick = e=>{if(e.target===searchDialog) searchDialog.close();};
query.oninput = showMatches;
searchDialog.onkeydown = e=>{
  if (e.isComposing) return;
  if (e.key==='Escape') {
    e.preventDefault();
    searchDialog.close();
    return;
  }
  if (e.key==='Enter' && e.target===query) {
    e.preventDefault();
    results.querySelector('button')?.click();
  }
  if (!['ArrowDown','ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  const buttons = [...results.querySelectorAll('button')];
  const index = buttons.indexOf(e.target) + (e.key==='ArrowDown'?1:-1);
  (buttons[index] || query).focus();
};

const desktopLinks = [...document.querySelectorAll('.nav-desktop a')];
const sectionTiles = tiles.map(tile => ({ tile, id: tile.closest('section').id }));
const mobileNav = document.querySelector('.nav-mobile-inner');
const navLinks = [...desktopLinks, ...mobileNav.children];
let navTarget, navTimer, currentSection;

// 跳到下半页时先准备会改变目标位置的上游板块，避免后插入的内容推移锚点。
function prepareTarget(id) {
  if (id === 'game') return loadStrategy();
  if (['publications','essays','contact'].includes(id)) {
    return Promise.all([loadStrategy(), loadWorks()]);
  }
}

function markSection(id) {
  if (currentSection === id) return;
  currentSection = id;
  for (const entry of sectionTiles) {
    entry.tile.classList.toggle('is-active', entry.id === id);
  }
  for (const link of navLinks) {
    if (link.hash.slice(1) !== id) {
      link.removeAttribute('aria-current');
      continue;
    }
    link.setAttribute('aria-current', 'location');
  }
}

// 锚点滚动期间保持目标高亮，滚动停下后按实际位置接管。
function releaseNavTarget() {
  clearTimeout(navTimer);
  navTimer = setTimeout(() => {
    navTarget = null;
    updateHeaderTheme();
  }, 140);
}
for (const link of navLinks) {
  link.querySelector('.nav-sym').setAttribute('aria-hidden', 'true');
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
    navTarget = link.hash.slice(1);
    prepareTarget(navTarget);
    markSection(navTarget);
    releaseNavTarget();
  });
}

function updateHeaderTheme() {
  const header = document.getElementById('siteHeader');
  const hero = document.getElementById('heroSection');
  if (!header || !hero) return;
  const titleBottom = hero.querySelector('.hero-title').getBoundingClientRect().bottom;
  header.classList.toggle('show-name', titleBottom <= header.getBoundingClientRect().bottom);
  header.classList.toggle('is-light', window.scrollY > hero.offsetHeight - 80);
  if (navTarget) return releaseNavTarget();
  // 导航和标题共用同一条激活线，位于导航下方可视区的三分之一处。
  const headerBottom = header.getBoundingClientRect().bottom;
  const edge = headerBottom + (innerHeight - headerBottom) / 3;
  const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const section = bottom ? sectionTiles.at(-1) : sectionTiles.findLast(({tile}) => tile.getBoundingClientRect().top <= edge);
  markSection(section?.id);
}

function bindKana() {
  const button = document.getElementById('kanaBtn');
  const root = document.documentElement;
  const title = document.title;
  let reading;
  button.hidden = false;
  button.onclick = async () => {
    if (button.hasAttribute('aria-busy')) return;
    button.setAttribute('aria-busy','true');
    try {
      if (!reading) {
        const [{textReading}, {kanaConverter}, data] = await Promise.all([
          import('./chinese.mjs?v=kana1'), import('./kana.mjs'), readLocal('kana')
        ]);
        reading = textReading(kanaConverter(data.words, data.contextual));
      }
      const enabled = root.toggleAttribute('data-kana');
      reading.set(enabled);
      document.title = enabled ? reading.convert(title) : title;
      button.textContent = enabled ? '漢' : 'あ';
      button.title = enabled ? '漢字に戻す' : 'かなで読む';
      button.setAttribute('aria-pressed',String(enabled));
    } catch (error) {
      button.title = '読み込みに失敗しました。もう一度お試しください';
      console.error(error);
    } finally {
      button.setAttribute('aria-label',button.title);
      button.removeAttribute('aria-busy');
    }
  };
}

function bindChinese() {
  const button = document.getElementById('chineseScriptBtn');
  const root = document.documentElement;
  // 直达繁体页时，静态简介是繁体；以同一份简体原文建立可逆的显示层。
  if (initialLocale === 'tw') {
    document.getElementById('biography').innerHTML = script.biographyHtml(STRINGS.zh.biography);
  }
  function display(locale) {
    const traditional = locale === 'tw';
    const route = homeLanguageRoutes[locale];
    root.dataset.locale = root.dataset.page = locale;
    root.lang = traditional ? 'zh-Hant' : 'zh-Hans';
    document.title = traditional ? script.convert(STRINGS.zh.page_title) : STRINGS.zh.page_title;
    button.textContent = traditional ? '简' : '繁';
    button.title = traditional ? '切換到簡體中文' : '切换到繁体中文';
    button.setAttribute('aria-label', button.title);
    document.querySelector('.brand').href = route;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = new URL(route, canonical.href);
    if (location.pathname !== route) {
      const url = new URL(location.href);
      url.pathname = route;
      history.replaceState(history.state, '', url);
    }
    if (locale !== document.querySelector('#langMenu .active')?.dataset.lang) renderLangMenu();
    script.set(traditional);
  }
  button.onclick = () => display(displayLocale() === 'zh' ? 'tw' : 'zh');
  window.addEventListener('popstate', () => {
    const locale = location.pathname === homeLanguageRoutes.tw ? 'tw' : 'zh';
    if (locale !== displayLocale()) display(locale);
  });
  if (button.hasAttribute('data-pending')) {
    button.removeAttribute('data-pending');
    button.click();
  } else display(initialLocale);
}

let booted = false;
function boot() {
  if (booted) return;
  booted = true;
  applyLanguage();
  if (script) bindChinese();
  if (lang === 'ja') bindKana();
  // 只刷新标题，不重建交互组件，以保留当前案例参数和阅读位置。
  if (koreanReading) {
    const headings = document.querySelectorAll('[data-i18n^="nav_"], [data-i18n^="sec_"], .section-lead[data-i18n], .hero-degree, #hongName small, [data-i18n="hong_role"]');
    function renderHeadings() {
      for (const node of headings) node.textContent = readHeading(STRINGS.ko[node.dataset.i18n]);
      document.getElementById('proofHeading').textContent = readHeading(headingText(FIELD_STORIES[activeStory].title.ko));
      document.getElementById('teaHeadline').textContent = readHeading(TEA.cases[caseIndex].brief?.headline?.ko || '');
    }
    renderHeadings();
    // 仅监听会重新生成内容的区域。文字转换只修改 Text.data，不触发 childList。
    const panels = document.querySelectorAll(
      '.atlas-modes,#atlasLegend,#atlasCities,#atlasReading,#teaCases,#boardLegend,#teaGraph,#marketDesk,.tea-reading,#labToggle,#teaLab,#teaSources,.ft-place h3'
    );
    const observer = new MutationObserver(records => {
      for (const root of new Set(records.map(record => record.target))) {
        if (root.isConnected && !root.closest('svg')) renderReading(root);
      }
    });
    function renderPanels() {
      observer.disconnect();
      for (const panel of panels) {
        renderReading(panel);
        if (koreanReading.enabled) observer.observe(panel, {childList:true, subtree:true});
      }
      for (const column of graph.querySelectorAll('[data-heading]')) {
        column.dataset.heading = readHeading(column.getAttribute('aria-label'));
      }
    }
    renderPanels();
    koreanReading.bind(() => {
      renderHeadings();
      renderPanels();
      showHero(lang);
      for (const id of ['biography','worksList','essayGrid','emMeta','emTitle','emProse']) {
        renderReading(document.getElementById(id));
      }
    });
  }

  updateHeaderTheme();

  document.getElementById('langBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    const wrap = document.getElementById('langWrap');
    const open = wrap.classList.toggle('open');
    if (open) filterLanguages();
    e.currentTarget.setAttribute('aria-expanded', String(open));
  });

  document.addEventListener('click', (e) => {
    const wrap = document.getElementById('langWrap');
    if (wrap && !wrap.contains(e.target)) {
      wrap.classList.remove('open');
      document.getElementById('langBtn').setAttribute('aria-expanded', 'false');
    }
  });

  document.getElementById('labToggle').addEventListener('click', event => {
    const lab = document.getElementById('teaLab');
    lab.hidden = !lab.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!lab.hidden));
  });

  document.getElementById('metricsStrip').addEventListener('click', event => {
    const button = event.target.closest('[data-mtype]');
    const scholar = event.target.closest('.paper-metrics a');
    if (!button && !scholar) return;
    if (scholar && worksTypeFilter === 'Academic_Article') return;
    worksTypeFilter = scholar ? 'Academic_Article'
      : worksTypeFilter === button.dataset.mtype ? 'all' : button.dataset.mtype;
    updateWorkFilters();
  });

  worksSearch.addEventListener('input', event => {
    if (!event.isComposing) updateWorkFilters();
  });
  worksSearch.addEventListener('compositionend', () => updateWorkFilters());
  const menus = document.querySelectorAll('.work-selects details');
  document.addEventListener('click', event => {
    for (const menu of menus) if (!menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    for (const menu of menus) if (menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });

  document.querySelector('.works-filters').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const menu = button.closest('details');
    if (menu) {
      menu.open = false;
      menu.querySelector('summary').focus({preventScroll:true});
    }
    if (button.getAttribute('aria-pressed') === 'true') return;
    if (button.dataset.wyear) worksYearFilter = button.dataset.wyear;
    else if (button.dataset.wscale) worksScaleFilter = button.dataset.wscale;
    else if (button.dataset.wregion) worksRegionFilter = button.dataset.wregion;
    else if (button.dataset.wdom) worksDomainFilter = button.dataset.wdom;
    else if (button.id === 'resetFilters') resetWorkFilters();
    else return;
    updateWorkFilters();
  });

  const list = document.getElementById('worksList');
  document.getElementById('worksPages').addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (!button || button.disabled || button.hasAttribute('aria-current')) return;
    worksPage = Number(button.dataset.page);
    renderWorks(true);
    list.focus({ preventScroll: true });
    list.scrollIntoView({block: 'start'});
  });

  const viewer = document.getElementById('workImage');
  let previewRequest = 0;
  viewer.addEventListener('click', event => {
    if (event.target === viewer || event.target.closest('button')) viewer.close();
  });
  async function previewImages(thumb) {
    const request = ++previewRequest;
    const img = thumb.querySelector('img');
    const sources = thumb.dataset.workId
      ? [...thumb.querySelectorAll('img')].map(image => image.dataset.original)
      : [thumb.dataset.original || img.src];
    const photos = sources.map(src => {
      const photo = new Image();
      photo.alt = '';
      photo.src = src;
      return photo;
    });
    await Promise.all(photos.map(photo => photo.decode().catch(() => null)));
    if (request !== previewRequest || !thumb.isConnected) return;
    const loaded = photos.filter(photo => photo.naturalHeight);
    if (!loaded.length) return;
    // 总宽高比是两张原图宽高比之和，按同一高度适配视口。
    const ratio = loaded.reduce((sum, photo) => sum + photo.naturalWidth / photo.naturalHeight, 0);
    const strip = viewer.querySelector('.work-photos');
    strip.style.height = 'min(72dvh, ' + (94 / ratio) + 'vw, ' + Math.max(...loaded.map(photo => photo.naturalHeight)) + 'px)';
    strip.replaceChildren(...loaded);
    viewer.querySelector('span').textContent = img.alt || thumb.getAttribute('aria-label');
    viewer.querySelector('button').setAttribute('aria-label', STRINGS[lang].close_image);
    viewer.showModal();
  }
  document.getElementById('scale').addEventListener('click', event => {
    const target = event.target.closest('button,a');
    if (!target) return;
    if (target.matches('[data-open-story]')) {
      selectStory(Number(target.dataset.openStory));
    } else if (target.matches('.folio-seal,.folio-end')) {
      const seal = target.closest('.reading-proof').querySelector('.folio-seal');
      if (target.matches('.folio-end')) seal.focus({preventScroll:true});
      nextStory(seal);
    } else if (target.matches('.field-image')) {
      previewImages(target);
    } else if (target.matches('[data-case]')) {
      selectCase(Number(target.dataset.case));
    } else if (target.matches('[data-record]')) {
      prepareTarget('publications');
      resetWorkFilters();
      worksSearch.value = target.dataset.record;
      updateWorkFilters();
    }
  });
  list.addEventListener('click', event => {
    const thumb = event.target.closest('.work-thumb button');
    if (thumb) return previewImages(thumb);
    const row = event.target.closest('.work-row');
    if (!row) return;
    const toggle = row.querySelector('.work-toggle');
    const drawer = document.getElementById(toggle.getAttribute('aria-controls'));
    const expanded = row.classList.toggle('expanded');
    toggle.textContent = expanded ? '−' : '+';
    toggle.setAttribute('aria-expanded', String(expanded));
    setPanelHidden(drawer, !expanded);
    drawer.classList.toggle('open', expanded);
  });

  document.getElementById('emClose').addEventListener('click', () => document.getElementById('essayModal').close());
  document.getElementById('essayModal').addEventListener('click', (e) => {
    if (e.target.id === 'essayModal') e.currentTarget.close();
  });


  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      document.getElementById('langWrap').classList.remove('open');
      document.getElementById('langBtn').setAttribute('aria-expanded', 'false');
    }
  });

  new ResizeObserver(() => drawRoutes?.()).observe(graph);
  const tileObserver = new ResizeObserver(updateHeaderTheme);
  tileObserver.observe(document.getElementById('siteHeader'));
  tileObserver.observe(document.querySelector('.hero-title'));
  tileObserver.observe(document.body);
  tileObserver.observe(document.getElementById('siteHeader'));
  window.addEventListener('scroll', updateHeaderTheme, { passive: true });
  new ResizeObserver(() => syncCities()).observe(cityTrack);

  // IP 粗略位置仅保留在当前页面，不请求设备定位权限。
  let region = '';
  let province = '';
  let previous = '';
  const footerNear = new Promise(resolve => whenNear(document.getElementById('contact'), 600, resolve));
  // 天气与距离共用同一份首都坐标，访客信息可能先于或晚于页脚到达。
  const footerModules = footerNear.then(() => Promise.all([
    import('./weather.js?v=footer-jk1'), import('./distance.js?v=de1')
  ])).then(([places, distance]) => {
    weather = places;
    distanceLabel = distance.distanceLabel;
    weather.setLanguage(lang);
    if (guestInfo) weather.setVisitor(guestInfo);
    if (pinned) weather.selectCountry(pinned);
    updateGuestDetails();
  });
  const snapshotReady = readData('visitors.default');
  footerNear.then(() => readData('footprints')).then(records => {
    footprints = records;
    updateGuestDetails();
  }).catch(()=>{ /* 旅行资料缺失时不推断是否到访。 */ });
  snapshotReady.then(async snapshot => {
    // 仅接受完整且不回退的累计统计，避免单页数据覆盖历史记录。
    function accept(update) {
      const counts = update?.counts;
      if (!counts || !Object.entries(counts).every(([code,n]) => /^[A-Z]{2}$/.test(code) && Number.isSafeInteger(n) && n > 0)) return false;
      if (!Object.entries(snapshot.counts).every(([code,n]) => counts[code] >= n)) return false;
      snapshot.counts = counts;
      return true;
    }
    accept(readCache('visitors-v1'));
    visitors = {
      counts: snapshot.counts,
      capitalZones: snapshot.capitalZones,
      total: Object.values(snapshot.counts).reduce((sum, count) => sum + count, 0)
    };
    previous = '';
    await footerNear;
    const dots = await readData('visitor-dots');
    setupVisitorMap(dots, visitors);
    let checking = false;
    async function refreshVisitors() {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const fresh = await readData('visitors');
        if (!accept(fresh)) return;
        writeCache('visitors-v1', {counts:fresh.counts});
        const total = Object.values(fresh.counts).reduce((sum,n)=>sum+n,0);
        if (total === visitors.total) return;
        Object.assign(visitors, {counts:fresh.counts,total});
        previous = '';
        document.getElementById('visitorMap').replaceChildren();
        setupVisitorMap(dots,visitors);
      } catch { /* 更新不可用时继续显示缓存或历史快照。 */ }
      finally { checking = false; }
    }
    refreshVisitors();
    setInterval(refreshVisitors, 60000);
    document.addEventListener('visibilitychange', refreshVisitors);
  }).catch(() => { /* 统计不可用时保留普通欢迎语 */ });
  // 农历库使用传统脚本的全局对象，加载失败时仍能显示公历。
  function loadCalendar() {
    return new Promise(resolve => {
      const script = document.createElement('script');
      script.src = new URL('./chinese_lunar_calendar.min.js', import.meta.url);
      script.onload = script.onerror = resolve;
      document.head.append(script);
    });
  }
  footerNear.then(() => Promise.all([readLocal('places'),snapshotReady,loadCalendar(),footerModules]))
    .then(([info, snapshot]) => {
      weather.initPlaces(info, snapshot.capitalZones, flagImage);
      footprintPlaces = info;
      updateGuestDetails();
      previous = '';
      localizeVisitorMap?.();
    }).catch(console.error);
  visitorPromise.then(({country = '', province:area = '', coords, city, zone}) => {
    region = visitorRegion = country;
    province = area;
    visitorLocation = coords;
    syncRegionalFlags();
    if (!document.getElementById('langWrap').classList.contains('open')) filterLanguages();
    guestInfo = {city:city?.startsWith('Frankfurt am Main')?'Frankfurt':city, zone, code:region, coords:city && visitorLocation};
    weather?.setVisitor(guestInfo);
    localizeVisitorMap?.();
  });
  const welcome = document.getElementById('guestWelcome');
  setTimeout(()=>welcome.closest('.hero-bottom-bar').classList.add('is-faded'),6000);
  const guestNumber = document.getElementById('guestNumber');
  function tick() {
    const now = new Date();
    const key = lang + region + now.toDateString();
    if (previous !== key) {
      previous = key;
      const locale = document.documentElement.lang;
      const dict = STRINGS[lang];
      const country = region && region !== 'XX' && Intl.DisplayNames &&
        new Intl.DisplayNames(locale, {type:'region', fallback:'none'}).of(region);
      welcome.querySelector('strong').textContent = [
        visitorSlogan(region, province, lang), ...holidayKeys(now).map(id => dict.holidays[id])
      ].filter(Boolean).join(' ');
      // 计数器已包含其认定的新访客，不能再为每次打开页面加一。
      const count = visitors?.counts?.[region];
      const numbered = country && Number.isSafeInteger(count) && count >= 0;
      const place = country;
      const number = count;
      updateGuestDetails();
      const splitGreeting = lang === 'en' || lang === 'fr' || lang === 'de';
      guestNumber.replaceChildren();
      const origin = lang === 'fr' ? frenchOrigin(region,country)
        : lang === 'de' ? germanOrigin(region,country) : country || dict.guest_earth;
      const greeting = dict.ft_welcome_region.replace('{country}',origin);
      if (!country) {
        welcome.querySelector('span').textContent = dict.ft_welcome;
      } else if (splitGreeting) {
        welcome.querySelector('span').textContent = greeting;
        if (numbered) {
          guestNumber.textContent = dict.guest_number.replace('{n}', number);
        }
        if (country) guestNumber.insertAdjacentHTML('beforeend', flagImage(region));
      } else {
        welcome.querySelector('span').textContent = country && !numbered ? greeting : number > 0 ?
          dict.guest_number.replace('{country}', place).replace('{n}', number) : dict.ft_welcome;
      }
    }
    weather?.tickPlaces(now);
  }
  tick();
  setInterval(tick, 1000);
}

const strip = document.querySelector('.impact-strip');
// 色带只负责背景，链接的点击范围仍限定在粉丝条内。
const bands = document.querySelector('.impact-bands');
const platformBands = new Map([...strip.children].map(link => {
  const band = document.createElement('span');
  band.dataset.platform = link.dataset.platform;
  bands.append(band);
  return [link,band];
}));
function layoutImpact() {
  // 仅隐藏放不下的内容，保留每个平台的真实占比和链接。
  for (const el of strip.children) {
    const width = el.getBoundingClientRect().width;
    const img = el.querySelector('img');
    img.hidden = width < Number(img.getAttribute('width')) + 4;
    el.querySelector('b').hidden = width < Number(el.dataset.labelWidth);
  }
}
new ResizeObserver(layoutImpact).observe(strip);

function showStats() {
  const metric = el => Math.max(0, Number(stats[el.dataset.platform + '_followers']) || 0);
  const leader = [...strip.children].reduce((a,b) => metric(a) >= metric(b) ? a : b);
  const suffix = {ko:' 팔로워',ja:' フォロワー',zh:' 粉丝', tw:' 粉絲', en:' followers', de:' Follower', fr:' abonnés'}[lang];
  for (const el of strip.children) {
    const name = el.dataset.platform;
    const logo = el.querySelector('img');
    logo.alt = STRINGS[lang][name] || (name === 'douyin' ? (/zh|tw/.test(lang) ? '抖音' : 'Douyin') : logo.alt);
    const count = metric(el);
    platformBands.get(el).style.flex = el.style.flex = count + ' 1 0%';
    const label = el.querySelector('b');
    label.hidden = false;
    label.textContent = count.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US') + (el === leader ? suffix : '');
    el.title = logo.alt + ' ' + label.textContent;
    el.setAttribute('aria-label', el.title);
    el.dataset.labelWidth = label.offsetWidth + Number(logo.getAttribute("width")) + 12;
  }
  layoutImpact();
  document.querySelectorAll('[data-stat]').forEach(el => {
    el.textContent = stats[el.dataset.stat];
  });
}

// 用导航栏下方的阅读线定位；不同语言的卡片高度和换行并不相同。
function readingLine() {
  return document.getElementById('siteHeader').getBoundingClientRect().bottom + 24;
}
window.captureReading = () => {
  const line = readingLine();
  const section = [...document.querySelectorAll('main > section[id],#contact')]
    .findLast(el => el.getBoundingClientRect().top <= line) || document.getElementById('heroSection');
  // 分页后第一条常在阅读线下方几像素；保留这段留白，不随整张列表一起缩放。
  const row = [...section.querySelectorAll('[data-record-id],article[data-eid],.essay-row')]
    .find(el => el.getBoundingClientRect().bottom > line && el.getBoundingClientRect().top <= line + 64);
  const ratio = el => (line - el.getBoundingClientRect().top) / Math.max(1,el.offsetHeight);
  const hero = window.heroState?.();
  return {
    section:section.id, offset:ratio(section), top:scrollY < 2,
    bottom:scrollY + innerHeight >= document.documentElement.scrollHeight - 2,
    row:row?.dataset.recordId || row?.dataset.eid || row?.querySelector('[data-eid]')?.dataset.eid,
    rowOffset:row && ratio(row), rowGap:row && row.getBoundingClientRect().top - line,
    scene:window.HUD.active(), angle:hero ? hero.contactAngle : saved?.angle, dispersion:window.trueAngles,
    marks:document.getElementById('stage').classList.contains('pinned'),
    story:FIELD_STORIES[activeStory].id, city:activeCityId, view:atlasView, track:highlightedTrack,
    group:[...atlasReading.querySelectorAll('.atlas-group h4 button')].findIndex(b=>b.ariaExpanded==='true'),
    game:caseIndex, lab:!document.getElementById('teaLab').hidden,
    boards:position ? Object.fromEntries(TEA.cases.map(entry=>{
      const item = entry.brief || entry;
      return [item.id,position(item)];
    })) : saved?.boards,
    page:worksPage, query:worksSearch.value, scale:worksScaleFilter, type:worksTypeFilter,
    year:worksYearFilter, domain:worksDomainFilter, region:worksRegionFilter,
    expanded:works.length ? [...document.querySelectorAll('.work-row.expanded')].map(r=>r.parentElement.dataset.recordId) : saved?.expanded,
    country:pinned
  };
};

// 只预取用户指向的语言，不让其他语言进入首次加载路径。
const warmed = new Set();
function warmLanguage(event) {
  const button = event.target.closest('#langMenu [data-lang]');
  if (!button || navigator.connection?.saveData) return;
  const next = button.dataset.lang;
  if (next === displayLocale() || warmed.has(next) || !homeLanguageRoutes[next]) return;
  warmed.add(next);
  const base = homeLanguageRoutes[next];
  const pack = next === 'tw' ? homeLanguageRoutes.zh : base;
  const resources = [base, '/data/locales' + pack + 'hero.json', '/data/locales' + pack + 'content.json'];
  for (const href of resources) {
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = href;
    document.head.append(link);
  }
}
for (const event of ['pointerover','focusin']) document.getElementById('siteHeader').addEventListener(event,warmLanguage);

async function restoreReading() {
  const section = document.getElementById(saved.section);
  if (!section) return;
  if (saved.lab) {
    document.getElementById('teaLab').hidden = false;
    document.getElementById('labToggle').setAttribute('aria-expanded','true');
  }
  await prepareTarget(section.id);
  // 先定位一次，让图片、地图等按需资源开始加载，再按实际字体校准。
  function align() {
    const row = saved.row && [...section.querySelectorAll('[data-record-id],[data-eid]')]
      .find(el => (el.dataset.recordId || el.dataset.eid) === saved.row);
    const anchor = row?.closest('.essay-row') || row || section;
    const fraction = row ? saved.rowOffset : saved.offset;
    const offset = row && saved.rowGap >= 0 ? -saved.rowGap : anchor.offsetHeight * fraction;
    const top = scrollY + anchor.getBoundingClientRect().top + offset - readingLine();
    window.scrollTo({top:saved.top ? 0 : saved.bottom ? document.documentElement.scrollHeight : top,behavior:'instant'});
    updateHeaderTheme();
  }
  align();
  const ready = [document.fonts.ready];
  if (section.id === 'heroSection' && saved.scene && !document.querySelector('#stage[data-ready]')) {
    ready.push(new Promise(resolve => {
      const observer = new MutationObserver(()=>{observer.disconnect();resolve();});
      observer.observe(document.getElementById('stage'),{attributes:true,attributeFilter:['data-ready']});
    }));
  }
  await Promise.race([Promise.all(ready),new Promise(resolve=>setTimeout(resolve,900))]);
  if (document.documentElement.hasAttribute('data-restoring')) align();
}

boot();
// 首屏加载完再启动；统计异常不影响页面和导览。
if (location.hostname === 'dr.h-xu.com' && navigator.doNotTrack !== '1' &&
    !navigator.globalPrivacyControl && !navigator.webdriver && !/bot|crawler|spider|preview/i.test(navigator.userAgent)) {
  const start = () => {
    try {
      if (sessionStorage.getItem('pb:trace-choice') !== 'yes' &&
          localStorage.getItem('pb:visit-day') === new Date().toISOString().slice(0,10)) return;
    } catch {}
    import('./analytics.mjs?v=sessions6').then(m => m.track(visitorPromise,languageTransfer)).catch(() => {});
  };
  const defer = () => window.requestIdleCallback ? requestIdleCallback(start,{timeout:2000}) : setTimeout(start,300);
  if (document.readyState === 'complete') defer();
  else addEventListener('load',defer,{once:true});
}
function resolveResumeLink() {
  if (location.hash !== '#resume') return;
  history.replaceState(history.state, '', location.pathname + location.search + '#atlas');
  atlas.scrollIntoView({behavior:'instant'});
}
window.addEventListener('hashchange', resolveResumeLink);
if (saved) {
  try { await restoreReading(); } finally { finishLanguageSwitch(); }
} else if (location.hash === '#resume') resolveResumeLink();
else if (location.hash) {
  const id = location.hash.slice(1);
  const input = new AbortController();
  for (const event of ['pointerdown','wheel','keydown','touchstart']) {
    window.addEventListener(event, () => input.abort(), {passive:true,signal:input.signal});
  }
  await prepareTarget(id);
  // 等棋盘按实际宽度排版、字体生效，再测量锚点。
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await document.fonts.ready;
  if (location.hash === '#' + id && !input.signal.aborted) {
    document.getElementById(id)?.scrollIntoView({behavior:'instant'});
  }
  input.abort();
}
