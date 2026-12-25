// Opening of the shop: four crystals, swipe between them, enter one.
// Aquamarine, rose quartz and golden rutilated quartz play the textless films rendered from
// OMGem-Renderer (tools/omgem-renderer.md). Every word and button on top is real HTML, in the
// shop's nine languages. The film holds where the customer has to act (collect, string) and ends
// on the plate with "Start designing" and "Home". Amethyst's world is the canyon from the OMGem-Amethyst source.
// The top bar has its own language picker; it switches the whole shop and relabels this screen in place.
import { shell, reduced } from './scene-shell.js?v=4';
import { T } from './scenes-i18n.js?v=4';

const O = () => window.OMG;
const lang = () => (O() && O().lang) || 'en';
const tr = (k, o) => T(lang(), k, o);
const V = 'v5';

// order = swipe order. film: index of the rendered film.
const GEMS = [
  { id: 'amethyst', hero: 3, film: 3, ink: '#2e1747', main: 'amu10', deep: 'amu10', light: 'lv10' },
  { id: 'aquamarine', hero: 0, film: 0, ink: '#103554', main: 'lx08', deep: 'lx08', light: 'lx09' },
  { id: 'rose', hero: 1, film: 1, ink: '#50203f', main: 'pq10', deep: 'pq10', light: 'lx01' },
  { id: 'golden-rutile', hero: 2, film: 2, ink: '#462311', main: 'gr10', deep: 'lx11', light: 'gr10' }
];
// The bracelet each film strings (studio/plate.h kinds, in ring order): the collected main stone,
// then deep (0), light (1) and clear quartz (2) beads, all 10 mm shop beads.
const RING = [2, 1, 1, 0, 2, 0, 1, 1, 2, 0, 2, 1, 1, 0, 2, 0, 1, 1, 2];
const recipe = g => [g.main, ...RING.map(k => k === 0 ? g.deep : k === 1 ? g.light : 'wq10')];
const NAMES = {
  en: ['Amethyst', 'Aquamarine', 'Rose Quartz', 'Golden Rutilated Quartz', 'Swipe to choose a crystal'],
  de: ['Amethyst', 'Aquamarin', 'Rosenquarz', 'Goldener Rutilquarz', 'Wische, um einen Kristall zu wählen'],
  zh: ['紫水晶', '海蓝宝', '粉晶', '金发晶', '左右滑动，选择水晶'],
  fr: ['Améthyste', 'Aigue-marine', 'Quartz rose', 'Quartz rutile doré', 'Fais glisser pour choisir un cristal'],
  it: ['Ametista', 'Acquamarina', 'Quarzo rosa', 'Quarzo rutilato dorato', 'Scorri per scegliere un cristallo'],
  es: ['Amatista', 'Aguamarina', 'Cuarzo rosa', 'Cuarzo rutilado dorado', 'Desliza para elegir un cristal'],
  pl: ['Ametyst', 'Akwamaryn', 'Kwarc różowy', 'Złoty kwarc rutylowy', 'Przesuń, aby wybrać kryształ'],
  ru: ['Аметист', 'Аквамарин', 'Розовый кварц', 'Золотой рутиловый кварц', 'Проведите, чтобы выбрать кристалл'],
  uk: ['Аметист', 'Аквамарин', 'Рожевий кварц', 'Золотий рутиловий кварц', 'Проведіть, щоб вибрати кристал'],
  ja: ['アメジスト', 'アクアマリン', 'ローズクォーツ', 'ゴールデンルチルクォーツ', 'スワイプして石を選ぶ'],
  ko: ['자수정', '아콰마린', '로즈쿼츠', '골든 루틸 쿼츠', '밀어서 원석을 고르세요']
};
const name = i => (NAMES[lang()] || NAMES.en)[i];

// film timeline (seconds), taken from studio/ui.h of the renderer
const ENTER_AT = 2.13;            // the loop's crystal hands over to the push-in here
const HOLD_COLLECT = 10.88;       // just before the customer's tap in the reference (10.93)
const HOLD_STRING = 14.72;        // just before the tap at 14.76
const CTA = { collect: [8.78, 11.05], string: [13.5, 14.93], end: 16.75 };

const CSS = `
@font-face{font-family:"OMG Cormorant";src:url(entry/fonts/CormorantGaramond-Italic.ttf) format("truetype");font-style:italic;font-weight:400 700;font-display:swap}
@font-face{font-family:"OMG Jost";src:url(entry/fonts/Jost-Regular.ttf) format("truetype");font-display:swap}
@font-face{font-family:"OMG Manrope";src:url(entry/fonts/Manrope-Bold.ttf) format("truetype");font-weight:700;font-display:swap}
.scn.cx{background:#05030c;touch-action:none}
.scn.cx>canvas{filter:blur(38px) saturate(1.15) brightness(.8);transform:scale(1.25);opacity:.9}
.scn.cx .stage{position:absolute;top:0;bottom:0;left:50%;height:100%;aspect-ratio:9/16;transform:translateX(-50%);overflow:hidden;container-type:size;box-shadow:0 0 80px #0009}
.scn.cx .stage video,.scn.cx .stage img.post{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;transition:opacity .45s ease}
.scn.cx .slides{position:absolute;inset:0;display:flex;transition:transform .55s cubic-bezier(.2,.8,.2,1)}
.scn.cx .slide{position:relative;flex:0 0 100%;height:100%}
.scn.cx .film{position:absolute;inset:0;opacity:0;pointer-events:none}
.scn.cx.playing .film{opacity:1}
.scn.cx video.holdv{opacity:0;transition:opacity .4s ease}.scn.cx.playing video.holdv.on{opacity:1;transition:none}
@media (max-aspect-ratio:62/100){.scn.cx .stage{aspect-ratio:auto;width:100%}}
/* the crystal stays behind the film, so a film that is slow to show a picture never leaves a black screen */
.scn.cx.playing .slides{pointer-events:none}.scn.cx.playing .chooser{opacity:0;pointer-events:none;transition:opacity .45s}
.scn.cx .ui{position:absolute;top:0;bottom:0;left:50%;width:min(100%,100vw);transform:translateX(-50%);container-type:size;pointer-events:none;color:#fff;text-align:center}
.scn.cx .ui>*{position:absolute;left:0;right:0}
.scn.cx .ui button{pointer-events:auto}
.scn.cx .ui .cta:not(.on),.scn.cx .ui .homel:not(.on),.scn.cx.playing .chooser button,.scn.cx:not(.playing) .filmui button{pointer-events:none}
.scn.cx .top{z-index:5}
.scn.cx .freeze{width:100%;height:100%;object-fit:cover}.scn.cx .freeze:not(.on){display:none}
.scn.cx .busy{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px;border-radius:50%;border:3px solid #fff5;border-top-color:#ffe471;background:#0a061a8c;box-shadow:0 0 0 7px #0a061a8c;opacity:0;transition:opacity .3s;pointer-events:none}
.scn.cx .slowm{position:absolute;left:50%;top:calc(50% + 52px);transform:translateX(-50%);z-index:4;width:max-content;max-width:88%;padding:14px 18px;border-radius:20px;background:#0a061ad9;color:#fff;text-align:center;font:400 15px/1.4 "OMG Jost",Inter,sans-serif}.scn.cx .slowm[hidden]{display:none}@media(max-height:620px){.scn.cx .stage:has(.slowm:not([hidden])) :is(.ttl,.kick,.dots){opacity:0}}.scn.cx .slowm button{display:block;margin:10px auto 0;min-height:44px;padding:0 20px;border:0;border-radius:99px;background:#ffe471;color:#28182f;font:700 15px/1 "OMG Manrope",Inter,sans-serif;cursor:pointer}
.scn.cx .busy.on{opacity:1;animation:cxSpin .9s linear infinite}
@keyframes cxSpin{to{transform:rotate(1turn)}}
.scn.cx .brand{font:italic 700 clamp(26px,7.8cqw,44px)/1 "OMG Cormorant","Cormorant Garamond",Georgia,serif;letter-spacing:-.01em;transition:color .5s}
.scn.cx.ink .top{color:var(--ink)}
.scn.cx .kick{top:74.4cqh;font:400 2.75cqw/1 "OMG Jost",Inter,sans-serif;letter-spacing:.28em;color:#ffebb5;text-transform:uppercase}
.scn.cx .ttl{top:77.2cqh;white-space:nowrap;font:italic 400 var(--ts,15cqw)/1 "OMG Cormorant","Cormorant Garamond","Noto Serif SC",Georgia,serif;letter-spacing:-.01em;margin:0;padding:0 4cqw;text-shadow:0 2px 18px #0006}
.scn.cx .hint{top:86.6cqh;display:flex;flex-direction:column;align-items:center;gap:.8cqh;margin:auto;width:max-content;background:none;border:0;color:#fff;cursor:pointer;font:400 3.85cqw/1.2 "OMG Jost",Inter,sans-serif;padding:6px 14px}
.scn.cx .hint i{display:block;width:3cqw;height:3cqw;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);animation:cxBob 2.1s ease-in-out infinite}
@keyframes cxBob{50%{transform:translateY(5px) rotate(45deg)}}
.scn.cx .dots{top:71.4cqh;display:flex;justify-content:center;gap:8px}
.scn.cx .dots button{width:8px;height:8px;padding:0;border:0;border-radius:9px;background:#fff6;cursor:pointer;transition:width .3s,background .3s}
.scn.cx .dots button[aria-current=true]{width:24px;background:#ffe471}
.scn.cx .arrow{top:44cqh;width:46px;height:46px;border-radius:50%;border:1px solid #fff8;background:#0003;color:#fff;font-size:26px;line-height:1;cursor:pointer;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);left:auto;right:auto}
.scn.cx .arrow.p{left:3cqw}.scn.cx .arrow.n{right:3cqw}
.scn.cx .arrow[hidden]{display:none}
.scn.cx .foot{bottom:max(1.6cqh,env(safe-area-inset-bottom));display:flex;justify-content:center;gap:4px;align-items:center;font:400 3.3cqw/1 "OMG Jost",Inter,sans-serif;color:#fffc}
.scn.cx .foot button{background:none;border:0;color:inherit;font:inherit;padding:10px 12px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.scn.cx .foot span{opacity:.75}
.scn.cx .cta{left:50%;right:auto;transform:translate(-50%,calc(-50% + var(--dy,0px)));display:inline-flex;align-items:center;gap:2.4cqw;height:11.85cqw;padding:0 3.6cqw 0 7cqw;border:0;border-radius:99px;background:#ffe471;color:#28182f;font:700 3.93cqw/1 "OMG Manrope",Inter,sans-serif;white-space:nowrap;cursor:pointer;box-shadow:0 .75cqw 0 #562b3616;opacity:0;pointer-events:none;transition:opacity .4s,transform .4s}
.scn.cx .cta.on{opacity:1;pointer-events:auto;--dy:0px}
.scn.cx .cta:not(.on){--dy:2cqw}
.scn.cx .cta svg{width:3.6cqw;height:3.6cqw;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.scn.cx .cta:active{transform:translate(-50%,-50%) scale(.93)}
.scn.cx .c1{top:85.1cqh}.scn.cx .c2{top:85.2cqh}.scn.cx .c3{top:84.3cqh}
.scn.cx .endl{top:13.4cqh;font:italic 400 8.9cqw/1.05 "OMG Cormorant","Cormorant Garamond","Noto Serif SC",Georgia,serif;color:var(--ink);opacity:0;transform:translateY(2cqw);transition:opacity .6s,transform .6s;padding:0 5cqw}
.scn.cx .endl.on{opacity:1;transform:none}
.scn.cx .homel{top:91.5cqh;margin:auto;width:max-content;background:none;border:0;color:var(--ink);font:400 3.4cqw/1 "OMG Jost",Inter,sans-serif;letter-spacing:.06em;padding:10px 14px;cursor:pointer;text-decoration:underline;text-underline-offset:4px;opacity:0;pointer-events:none;transition:opacity .6s}
.scn.cx .homel.on{opacity:.9;pointer-events:auto}
.scn.cx .lng{position:absolute;right:calc(18px + 46px + 10px);top:max(14px,env(safe-area-inset-top));height:46px;display:flex;align-items:center;gap:6px;padding:0 13px;border-radius:23px;border:1px solid currentColor;background:rgba(16,10,41,.25);color:inherit;pointer-events:auto;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);font:500 14px/1 "OMG Jost","Jost",Inter,sans-serif;letter-spacing:.06em}
.scn.cx .lng svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8}
.scn.cx .lng select{position:absolute;inset:0;opacity:0;cursor:pointer;font-size:16px;width:100%}
.scn.cx .lng:focus-within{box-shadow:0 0 0 2px #ffe471}
.scn.cx .chooser,.scn.cx .filmui{pointer-events:none}
.scn.cx.wide .stage{aspect-ratio:auto;width:min(100%,calc(100dvh*2.05));box-shadow:none}
/* browser windows are wider than 16:9: the film fills them and loses a little at the top and bottom; only ultra-wide ones keep soft sides */
.scn.cx.wide.bars .stage{-webkit-mask-image:linear-gradient(90deg,#0000,#000 9%,#000 91%,#0000);mask-image:linear-gradient(90deg,#0000,#000 9%,#000 91%,#0000)}
.scn.cx.wide .c1,.scn.cx.wide .c2,.scn.cx.wide .c3{top:89.4cqh}.scn.cx.wide .homel{top:93.6cqh;padding-block:8px}.scn.cx.wide .endl{top:10.5cqh}
.scn.cx.wide .ui{width:min(100%,max(300px,calc(100dvh*9/16)))}
.scn.cx.wide .endl{font-size:min(8.9cqw,6cqh)}
@media (max-height:480px){.scn.cx.wide .hint i,.scn.cx.wide .kick{display:none}.scn.cx.wide .dots{top:73.4cqh}}
.scn.cx.wide .ttl{font-size:min(var(--ts,15cqw),8.6cqh)}
.scn.cx.wide .arrow.p{left:-8cqw}.scn.cx.wide .arrow.n{right:-8cqw}
.scn.cx .filmui{opacity:0;transition:opacity .4s}
.scn.cx.playing .filmui{opacity:1}
@media (min-aspect-ratio:9/16){.scn.cx .arrow{display:block}}
@media (max-aspect-ratio:9/16){.scn.cx .arrow{display:none}}
@media (prefers-reduced-motion:reduce){.scn.cx .slides{transition:none}.scn.cx .hint i{animation:none}}
html:lang(zh) .scn.cx .ttl,html:lang(zh) .scn.cx .endl{font-style:normal;font-family:"Noto Serif SC",serif;font-weight:600}
html:lang(zh) .scn.cx .ttl{--ts:12.5cqw}html:lang(zh) .scn.cx .endl{font-size:7.6cqw}
html:lang(ja) .scn.cx .ttl,html:lang(ja) .scn.cx .endl{font-style:normal;font-family:"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP","Noto Serif JP",serif;font-weight:500}
html:lang(ko) .scn.cx .ttl,html:lang(ko) .scn.cx .endl{font-style:normal;font-family:"Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR","Noto Sans KR",system-ui,sans-serif;font-weight:500}
html:is(:lang(ja),:lang(ko)) .scn.cx .ttl{--ts:11cqw}html:is(:lang(ja),:lang(ko)) .scn.cx .endl{font-size:7cqw;line-height:1.25}
`;
const ARROW = '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';

// Safari before 16 has no container units: the same sizes from the measured frame instead
const OLD = !(window.CSS && CSS_ok('width:1cqw'));
function CSS_ok(d) { return window.CSS.supports('(' + d + ')'); }
function css() {
  if (document.getElementById('cxCss')) return;
  const s = document.createElement('style'); s.id = 'cxCss'; s.textContent = OLD ? CSS.replace(/(-?[\d.]+)cq([wh])/g, 'calc($1*var(--q$2,4px))').replace(/100dvh/g, '100vh') : CSS; document.head.appendChild(s);
}
// Landscape screens get the 16:9 render (same scene, world extended to the sides), portrait the 9:16 one.
const isWide = () => innerWidth > innerHeight * 1.05;
// Films are 60 fps: 1440p on large sharp screens that decode it in hardware, else 1080p, 720p for small
// windows, data saver and slow lines. A device that dropped frames last time gets one step less.
let can1440 = false, slow = 0;
try { const [n, at] = (localStorage.getItem('omg_film_slow') || '').split('@'); if (Date.now() - at < 2592e5) slow = +n || 0; } catch (e) { }
try {
  navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType: 'video/mp4; codecs="avc1.640033"', width: 2560, height: 1440, bitrate: 12e6, framerate: 60 } })
    .then(i => { can1440 = i.supported && i.smooth && i.powerEfficient; }, () => { });
} catch (e) { }
function res(wide) {
  const c = navigator.connection || {}, d = Math.min(devicePixelRatio || 1, 3);
  if (c.saveData || /2g|3g/.test(c.effectiveType || '')) return 720;
  const px = (wide ? Math.max(innerHeight, Math.min(innerWidth, innerHeight * 2.05) * 9 / 16) : innerHeight * 9 / 16) * d; // the picture always fills the stage height
  let k = wide ? (px > 1120 && can1440 && !(c.downlink < 1) ? 2 : px > 740 ? 1 : 0) : px > 760 ? 1 : 0;
  if (c.downlink < .8) k--; // the browser's guess is often far too low, so the film's own speed decides (enter, tick)
  return [720, 1080, 1440][Math.max(0, k - slow)];
}
let wide = false;
const src = (kind, n) => `entry/${wide ? 'w' : ''}${kind}-${n}-${res(wide)}.mp4?${V}${kind === 'film' ? wide ? 'd' : 'c' : ''}`;
const poster = n => `entry/${wide ? 'w' : ''}hero-${n}.webp?${V}`;
const filmSrc = g => src('film', g.film);

export function openCrystalEntry(opts = {}) {
  css();
  const om = O(), low = reduced();
  const gone = new AbortController(), till = { signal: gone.signal }; // window listeners end with the scene
  const S = shell({ cls: 'cx', label: name(0) + ' · ' + tr('inside'), onClose: stop });
  const el = S.el, bg = el.querySelector('canvas'), bgx = bg.getContext('2d');
  bg.width = 36; bg.height = 64;
  let idx = Math.max(0, GEMS.findIndex(g => g.id === opts.crystal)), alive = true, playing = false, hold = 0, film = null, raf = 0;
  // The opening has no sound: a separate track could not be kept free of gaps on phones.

  el.insertAdjacentHTML('beforeend', `<div class="stage">
    <div class="slides">${GEMS.map(g => `<div class="slide" style="background:radial-gradient(circle at 50% 42%,${g.ink},#08070f 72%)"><img class="post" alt="" fetchpriority="high"></div>`).join('')}</div>
    <canvas class="film freeze"></canvas>
    <video class="film" playsinline muted preload="none"></video>
    <video class="film holdv" playsinline muted loop preload="none"></video>
    <div class="busy" role="status"></div>
    <div class="slowm" role="status" hidden><span></span><button data-a="diy"></button></div>
    <div class="ui chooser">
      <div class="dots">${GEMS.map((g, i) => `<button data-g="${i}" aria-label="${name(i)}"></button>`).join('')}</div>
      <button class="arrow p" data-a="prev" aria-label="${tr('prev')}">‹</button><button class="arrow n" data-a="next" aria-label="${tr('next')}">›</button>
      <div class="kick">${tr('inside')}</div><h1 class="ttl"></h1>
      <button class="hint" data-a="enter"><span>${tr(matchMedia('(pointer:coarse)').matches ? 'swipe' : 'scroll')}</span><i></i></button>
      <div class="foot"><span>${name(4)}</span><button data-a="skip">${tr('skip')}</button></div>
    </div>
    <div class="ui filmui">
      <button class="cta c1" data-a="collect">${tr('collect')} ${PLUS}</button>
      <button class="cta c2" data-a="string">${tr('stringIt')} ${ARROW}</button>
      <div class="endl">${om.esc(om.t('heroH'))}</div>
      <button class="cta c3" data-a="diy">${om.esc(om.t('ctaDiy'))} ${ARROW}</button>
      <button class="homel" data-a="home">${om.esc(om.t('nav_home'))}</button>
    </div>
  </div>`);
  const top = el.querySelector('.top');
  const LANGS = [['en', 'English'], ['de', 'Deutsch'], ['zh', '中文'], ['fr', 'Français'], ['it', 'Italiano'], ['es', 'Español'], ['pl', 'Polski'], ['ru', 'Русский'], ['uk', 'Українська'], ['ja', '日本語'], ['ko', '한국어']];
  top.insertAdjacentHTML('beforeend', `<label class="lng"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg><b></b><select aria-label="Language / Sprache / 语言">${LANGS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>`);
  const $ = s => el.querySelector(s), slides = $('.slides'), vid = $('video.film:not(.holdv)'), holdV = $('video.holdv'), freeze = $('canvas.freeze'), ttl = $('.ttl');
  const ctas = { collect: $('.c1'), string: $('.c2'), diy: $('.c3') }, endl = $('.endl'), homel = $('.homel');
  const lngSel = $('.lng select'), lngCode = $('.lng b');
  // Every word on the opening is rewritten in place, so switching language never interrupts the film.
  function relabel() {
    const l = lang(); lngSel.value = l; lngCode.textContent = ({ zh: '中文', ja: '日本語', ko: '한국어' })[l] || l.toUpperCase();
    el.querySelectorAll('.dots button').forEach((b, i) => b.setAttribute('aria-label', name(i)));
    $('.arrow.p').setAttribute('aria-label', tr('prev')); $('.arrow.n').setAttribute('aria-label', tr('next'));
    $('.kick').textContent = tr('inside'); $('.hint span').textContent = tr(matchMedia('(pointer:coarse)').matches ? 'swipe' : 'scroll');
    $('.foot span').textContent = name(4); $('.foot button').textContent = tr('skip');
    ctas.collect.innerHTML = `${tr('collect')} ${PLUS}`; ctas.string.innerHTML = `${tr('stringIt')} ${ARROW}`;
    endl.textContent = om.t('heroH'); ctas.diy.innerHTML = `${om.esc(om.t('ctaDiy'))} ${ARROW}`; homel.textContent = om.t('nav_home');
    $('.slowm span').textContent = tr('slow'); $('.slowm button').textContent = om.t('ctaDiy');
    ttl.textContent = name(idx); if (typeof fitTitle === 'function') fitTitle();
  }
  lngSel.addEventListener('change', () => { if (om.switchLang) om.switchLang(lngSel.value); relabel(); });
  addEventListener('omg:lang', () => { if (el.isConnected) relabel(); }, till); // the picked language's texts can arrive a moment later
  relabel();

  // one looping hero video per slide, created on demand and kept only for the visible one
  const heroes = new Map(); let warmT = 0, posted = null;
  function heroVideo(i) {
    let v = heroes.get(i);
    if (!v) {
      v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' });
      v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      v.src = src('hero', GEMS[i].hero); v.style.opacity = '0';
      v.addEventListener('playing', () => { v.style.opacity = '1'; }, { once: true });
      slides.children[i].appendChild(v); heroes.set(i, v);
    }
    return v;
  }
  // orientation: posters, hero loops and the film follow it; a running film goes on from the same moment in the other shape
  function setMode(first) {
    const w2 = isWide(); if (!first && w2 === wide) return;
    wide = w2; el.classList.toggle('wide', wide);
    bg.width = wide ? 64 : 36; bg.height = wide ? 36 : 64;
    slides.querySelectorAll('img.post').forEach((im, k) => { im.src = poster(GEMS[k].hero); });
    // all four pictures first: on a slow line the big videos would hold them up and the next crystal would be a dark screen
    const mine = posted = Promise.race([Promise.all([...slides.querySelectorAll('img.post')].map(im => im.complete ? 0 : new Promise(ok => { im.onload = im.onerror = ok; }))), new Promise(ok => setTimeout(ok, 9000))]).then(() => { if (posted === mine) posted = null; });
    heroes.forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }); heroes.clear();
    if (first) return;
    if (!playing) return show(idx, true);
    slides.style.transition = 'none'; slides.style.transform = `translateX(${-idx * 100}%)`;
    hideHold(); tries--; again(false);
  }
  addEventListener('resize', () => alive && setMode(), till);
  // one line, as large as the frame allows (15cqw like the film, smaller for long names)
  function fitTitle() {
    if (OLD) { const u = ttl.parentElement; u.style.setProperty('--qw', u.clientWidth / 100 + 'px'); u.style.setProperty('--qh', u.clientHeight / 100 + 'px'); }
    ttl.style.removeProperty("--ts");
    const w = ttl.parentElement.clientWidth * .9, s = ttl.scrollWidth;
    if (s > w) ttl.style.setProperty("--ts", (parseFloat(getComputedStyle(ttl).fontSize) * w / s).toFixed(1) + "px");
  }
  document.fonts?.ready.then(() => alive && fitTitle());
  addEventListener("resize", () => alive && fitTitle(), till);
  // past the last crystal comes the first: the slide at the other end is put next to it for the moment of the move
  const N = GEMS.length; let wrapT = 0;
  const ring = d => { slides.children[N - 1].style.transform = d < 0 ? `translateX(${-N * 100}%)` : ''; slides.children[0].style.transform = d > 0 ? `translateX(${N * 100}%)` : ''; };
  const place = (i, px) => { slides.style.transform = px ? `translateX(calc(${-i * 100}% + ${px}px))` : `translateX(${-i * 100}%)`; };
  function settle() { if (!wrapT) return; clearTimeout(wrapT); wrapT = 0; ring(0); slides.style.transition = 'none'; place(idx); void slides.offsetWidth; slides.style.transition = ''; }
  function show(i, instant) {
    settle();
    const wrap = !instant && !low && (i < 0 || i >= N);
    idx = (i + N) % N;
    const g = GEMS[idx];
    el.style.setProperty('--ink', g.ink);
    slides.style.transition = instant ? 'none' : '';
    if (wrap) { ring(i < 0 ? -1 : 1); place(i); wrapT = setTimeout(settle, 600); } else { ring(0); place(idx); }
    ttl.textContent = name(idx);
    fitTitle();
    el.querySelectorAll('.dots button').forEach((b, k) => b.setAttribute('aria-current', k === idx));
    S.say(name(idx));
    heroes.forEach((v, k) => { if (k !== idx) { v.pause(); if (Math.abs(k - idx) > 1) { v.removeAttribute('src'); v.load(); v.remove(); heroes.delete(k); } } });
    clearTimeout(warmT);
    if (posted) { posted.then(() => alive && !playing && idx === (i + GEMS.length) % GEMS.length && roll(g, instant)); return; }
    roll(g, instant);
  }
  function roll(g, instant) {
    const v = heroVideo(idx);
    if (!low) v.play().catch(() => { });
    // warm the film of this crystal so entering starts without a wait
    clearTimeout(warmT); if (!low && !(navigator.connection || {}).saveData) warmT = setTimeout(() => alive && !playing && load(g), instant ? 1200 : 700);
  }

  /* ---------- the film ---------- */
  // play() is called inside the tap/swipe itself: iOS refuses a play started later (after metadata
  // or a seek), and in Low Power Mode it refuses even muted autoplay. #t= starts at the entry point.
  function load(g, at) {
    const u = filmSrc(g), now = performance.now(); if (vid.dataset.u === u && at === undefined) return;
    if (at === undefined) delete vid.dataset.at; else vid.dataset.at = 1;
    vid.dataset.u = u; net = { t: now, from: at || ENTER_AT, end: 0, grew: now }; over = 0;
    vid.preload = 'auto'; vid.src = u + '#t=' + (at || ENTER_AT).toFixed(2); vid.load();
  }
  function unload() { delete vid.dataset.u; delete vid.dataset.at; vid.removeAttribute('src'); vid.load(); freeze.classList.remove('on'); }
  /* A slow or broken line: net watches how fast the film arrives (seconds of film per second).
     Too slow: one size smaller, from the same moment, with the last picture kept on screen.
     Otherwise it gathers enough to reach the next stop in one go, instead of moving in jerks. */
  let net = { t: 0, from: 0, end: 0, grew: 0 }, filling = 0, stall = 0, tries = 0, moved = 0, lastT = -1, fills = 0, jerks = 0, jerkAt = 0, over = 0; // over: how far the browser's own figure was ahead of the truth when the film ran dry
  function bufEnd() { const b = vid.buffered, t = vid.currentTime; for (let i = 0; i < b.length; i++) if (b.start(i) <= t + .3 && b.end(i) >= t) return b.end(i); return 0; }
  function watch(now) { const e = bufEnd(); if (e > net.end + .01) { net.end = e; net.grew = now; } }
  const known = now => net.end > net.from + .1 || now - net.t > 2500;           // enough seen to judge the line
  const speed = () => Math.max(0, net.end - net.from) / Math.max(.25, (net.grew - net.t) / 1000);
  function enough(now) {
    if (vid.seeking || vid.readyState < 2) return false;
    const t = vid.currentTime, all = bufEnd() >= (vid.duration || 19) - .2, e = bufEnd() - over, g = Math.min(hold, vid.duration || 19);
    return all || e >= g - .15 || (e - t > 1.2 && (g - e) / Math.max(.01, speed()) < (g - t) * [.6, .6, .3][fills]) /* a third stop gathers all of it */ || (e - t > 1 && now - net.grew > 2500); // the last: browsers that stop loading while paused
  }
  function keepPicture() { if (!vid.videoWidth || vid.readyState < 2) return; freeze.width = vid.videoWidth / 2; freeze.height = vid.videoHeight / 2; try { freeze.getContext('2d').drawImage(vid, 0, 0, freeze.width, freeze.height); freeze.classList.add('on'); } catch (e) { } }
  // load again from the same moment, one size smaller if there is one; after three tries the shop goes on without the film
  function again(smaller) {
    if (++tries > 3) { leave(); design(); return om.toast(tr('noFilm')); }
    const at = Math.min(18.9, Math.max(ENTER_AT, vid.currentTime || 0)), g = GEMS[idx];
    if (el.classList.contains('playing')) keepPicture();
    if (smaller) slow = Math.min(2, slow + 1);
    load(g, at); moved = filling = performance.now(); stall = 0;
    vid.play().catch(() => { });
  }
  vid.addEventListener('loadedmetadata', () => { if (!vid.dataset.at && vid.currentTime < ENTER_AT - .2) try { vid.currentTime = ENTER_AT; } catch (e) { } });
  let busyT = 0; const busy = $('.busy'), slowM = $('.slowm'); // after 6 s of waiting: say why, and offer the way on
  function enter() {
    if (playing) return;
    const g = GEMS[idx], now = performance.now(); clearTimeout(warmT);
    playing = true; tries = filling = stall = fills = jerks = 0; busyT = moved = now; hold = HOLD_COLLECT;
    if (vid.dataset.u && now - net.t > 600) { watch(now); if (net.end > net.from + .1 && net.end < HOLD_COLLECT && speed() < .9) slow = Math.min(2, slow + 1); } // it arrived too slowly so far: take the smaller one at once
    load(g); holdV.play().catch(() => { }); holdV.pause(); // inside the tap: from now on the phone lets the loop start by itself
    const shown = () => { if (!playing || el.classList.contains('playing')) return; el.classList.add('playing'); chooser.inert = true; setTimeout(() => playing && heroes.forEach(v => v.pause()), 500); };
    const wait = () => { // only when a frame of the film is really on screen
      if (vid.requestVideoFrameCallback) vid.requestVideoFrameCallback((n, m) => (m.mediaTime >= ENTER_AT - .2 ? shown() : wait()));
      else { const f = () => { if (vid.currentTime < ENTER_AT + .05) return; vid.removeEventListener('timeupdate', f); shown(); }; vid.addEventListener('timeupdate', f); }
    };
    wait();
    vid.play().catch(e => { if (e.name === 'NotAllowedError') leave(); }); // a missing file is handled by 'error' below
  }
  const chooser = $('.chooser'), btns = [...el.querySelectorAll('.cta,.homel')]; // what can't be seen can't be reached with Tab
  const reach = () => btns.forEach(b => { b.tabIndex = b.classList.contains('on') ? 0 : -1; });
  reach();
  function leave() { playing = false; chooser.inert = false; busy.classList.remove('on'); slowM.hidden = true; el.classList.remove('playing', 'ink'); hideHold(); unload(); const v = heroes.get(idx); if (v && !low) v.play().catch(() => { }); }
  vid.addEventListener('error', () => {
    if (!vid.dataset.u) return;
    if (playing) return again(true);
    const was = filmSrc(GEMS[idx]); delete vid.dataset.u; slow = Math.min(2, slow + 1);
    if (filmSrc(GEMS[idx]) !== was) load(GEMS[idx]);
  });
  // too many dropped frames: remember, the next film comes one size smaller
  let judged = false;
  function judge() {
    if (judged || !vid.getVideoPlaybackQuality || vid.currentTime < 8) return; judged = true;
    const q = vid.getVideoPlaybackQuality(); if (q.totalVideoFrames > 120 && q.droppedVideoFrames / q.totalVideoFrames > .2 && !document.hidden) { slow = Math.min(2, slow + 1); try { localStorage.setItem('omg_film_slow', slow + '@' + Date.now()); } catch (e) { } }
  }
  // While the film waits (collect, string, end) a rendered loop of the same moment plays on top:
  // the story stands still, the sea, clouds, petals, gold threads and satin keep moving.
  // It starts on the film's own frame, so it cuts in invisibly; leaving it fades for .4 s.
  // Loops load only while the film is stopped, and are released when it moves on, so they never take
  // bandwidth or a decoder from the film itself (phones stuttered otherwise). They must not wait for the
  // whole film: iPhones stop downloading a paused one, and the picture stood still for good.
  let holdK = -1, holdT = 0, stopT = 0;
  function holdMay(now) { return bufEnd() - vid.currentTime > 1.5 || vid.ended || vid.currentTime > 18.5 || now - net.grew > 300 || now - stopT > 800; }
  function holdAt(k) {
    const now = performance.now();
    if (holdK === k && !holdV.classList.contains('on') && now - holdT > 5000) holdK = -1; // it did not start: once more
    if (holdK === k || !vid.paused || !holdMay(now)) return;
    holdK = k; holdT = now; holdV.classList.remove('on');
    holdV.src = `entry/${wide ? 'w' : ''}hold-${GEMS[idx].film}-${k}-${res(wide)}.mp4?${V}${k ? 'c' : 'b'}`; holdV.preload = 'auto';
    holdV.addEventListener('playing', () => { if (holdK === k && vid.paused) holdV.classList.add('on'); }, { once: true });
    holdV.play().catch(() => { });
  }
  function hideHold() {
    if (holdK < 0) return; holdK = -1; holdV.classList.remove('on');
    setTimeout(() => { if (holdK < 0) { holdV.pause(); holdV.removeAttribute('src'); holdV.load(); } }, 450);
  }
  function go(a) {
    hideHold();
    if (a === 'collect') { hold = HOLD_STRING; vid.play().catch(() => { }); ctas.collect.classList.remove('on'); }
    else if (a === 'string') { hold = 99; vid.play().catch(() => { }); ctas.string.classList.remove('on'); }
  }
  // the stops also hold when the page is not being drawn (tick sleeps then, the film would run on)
  function stopHere() { if (playing && !vid.seeking && vid.currentTime >= hold - .02 && !vid.paused) { vid.pause(); stopT = performance.now(); try { vid.currentTime = hold; } catch (e) { } } }
  vid.addEventListener('timeupdate', stopHere);
  // a call, the control centre or a headset can pause a video behind the page's back: go on by itself, or at the next tap
  let idle = 0;
  function resume(now) {
    const film = !filling && !document.hidden && vid.paused && !vid.ended && !vid.seeking && vid.currentTime < Math.min(hold, 18.9) - .1;
    const loop = holdK >= 0 && !document.hidden && holdV.paused && holdV.readyState > 1;
    if (!film && !loop) { idle = 0; return; }
    if (!idle) idle = now; else if (now - idle > 700) { idle = now; (film ? vid : holdV).play().catch(() => { }); }
  }
  function tick() {
    raf = requestAnimationFrame(tick);
    const now = performance.now();
    // ambient fill for wide screens, sampled from whatever is visible
    if (now - (tick.m || 0) > 1000) { tick.m = now; measure(); } // layout settles after scenes.css loads
    if (sides && now - (tick.l || 0) > 120) {
      tick.l = now;
      const v = playing ? (holdK >= 0 && holdV.readyState >= 2 ? holdV : vid) : heroes.get(idx);
      if (v && v.readyState >= 2) try { bgx.drawImage(v, 0, 0, bg.width, bg.height); } catch (e) { }
    }
    if (!playing) return;
    const on = el.classList.contains('playing'); watch(now);
    if (vid.paused || vid.readyState > 2) stall = 0; else if (!stall) { stall = now; if (on) { jerks = now - jerkAt < 2500 ? jerks + 1 : 1; jerkAt = now; } } // short stops in a row count as one long one
    if (!filling && stall && (now - stall > (on ? 250 : 900) || jerks > 2) && known(now)) {
      if (speed() < 1.1 && !filmSrc(GEMS[idx]).includes('-720.')) again(true); else { filling = now; fills++; jerks = 0; if (on) { over = Math.max(0, bufEnd() - vid.currentTime); vid.pause(); } }
    }
    if (!playing) return;
    if (filling && !document.hidden) {
      if (enough(now)) { filling = 0; freeze.classList.remove('on'); vid.play().catch(() => { }); }
      else if (now - Math.max(net.grew, filling) > 5000) again(true);
      else if (on && !vid.paused && vid.readyState > 1) vid.pause();
    }
    if (!playing) return;
    // the browser says it has the film but the picture does not move (a line cut half way): fetch it again
    if (vid.currentTime !== lastT || vid.paused || filling || document.hidden) { lastT = vid.currentTime; moved = now; } else if (now - moved > 4000) again(true);
    if (!playing) return;
    if (filling || stall || !on) { if (now - busyT > 500) busy.classList.add('on'); if (now - busyT > 6000) slowM.hidden = false; } else { busyT = now; busy.classList.remove('on'); slowM.hidden = true; }
    if (!on || filling) return;
    judge(); resume(now);
    const t = vid.currentTime;
    const k = hold === HOLD_COLLECT ? 0 : hold === HOLD_STRING ? 1 : 2;
    stopHere();
    if (vid.paused && (k < 2 ? t >= hold - .05 : vid.ended || t >= 18.93) && now - (tick.h || 0) > 100) { tick.h = now; holdAt(k); }
    ctas.collect.classList.toggle('on', t > CTA.collect[0] && hold === HOLD_COLLECT);
    ctas.string.classList.toggle('on', t > CTA.string[0] && hold === HOLD_STRING);
    const end = t > CTA.end;
    endl.classList.toggle('on', end); ctas.diy.classList.toggle('on', t > CTA.end + .2); homel.classList.toggle('on', t > CTA.end + .35);
    if (now - (tick.r || 0) > 150) { tick.r = now; reach(); }
    el.classList.toggle('ink', t > 12.1);
  }
  vid.addEventListener('ended', () => { hold = 99; });

  /* ---------- input ---------- */
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (playing && (b.dataset.g || a === 'prev' || a === 'next')) return; // the film of this crystal is on its way
    if (b.dataset.g) show(+b.dataset.g);
    else if (a === 'prev') show(idx - 1);
    else if (a === 'next') show(idx + 1);
    else if (a === 'enter') enter();
    else if (a === 'skip' || a === 'home') { if (/^(#home)?$/.test(location.hash)) S.close(); else S.leaveTo('home'); scrollTo(0, 0); }
    else if (a === 'diy') {
      // after a film, the design page opens with that film's bracelet (sized to the wrist if one is set)
      design();
    }
    else go(a);
  });
  function design() {
    if (om.importBeads) { const ids = recipe(GEMS[idx]); om.importBeads(om.fitWrist ? om.fitWrist(ids, ids.length) : ids, 'new'); }
    S.leaveTo('diy');
  }
  let sx = 0, sy = 0, pid = null, drag = false;
  el.addEventListener('pointerdown', e => { if (!e.isPrimary) return; sx = e.clientX; sy = e.clientY; drag = false; pid = playing || e.target.closest('button,select,a') ? null : e.pointerId; });
  el.addEventListener('pointermove', e => {
    if (playing || e.pointerId !== pid) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!drag) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return; drag = true; settle(); slides.style.transition = 'none'; }
    ring(idx === 0 && dx > 0 ? -1 : idx === N - 1 && dx < 0 ? 1 : 0); place(idx, dx);
  });
  const back = () => { drag = false; pid = null; slides.style.transition = ''; void slides.offsetWidth; place(idx); wrapT = setTimeout(settle, 600); };
  el.addEventListener('pointercancel', e => { if (drag && e.pointerId === pid) back(); });
  el.addEventListener('pointerup', e => {
    if (e.pointerId !== pid) return; // a second finger, or a press that began on a button
    const was = drag; pid = null; drag = false;
    if (playing) { if (was) back(); return; }
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) show(idx + (dx < 0 ? 1 : -1));
    else if (was) back();
    else if (dy < -50 && Math.abs(dy) > Math.abs(dx)) enter();
  });
  let wheelLock = 0;
  el.addEventListener('wheel', e => {
    if (playing) return; e.preventDefault();
    const now = performance.now(); if (now < wheelLock) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 20) { wheelLock = now + 600; show(idx + (e.deltaX > 0 ? 1 : -1)); }
    else if (e.deltaY > 25) { wheelLock = now + 900; enter(); }
  }, { passive: false });
  const key = e => {
    if (!alive) return;
    if (!playing && e.key === 'ArrowRight') show(idx + 1);
    else if (!playing && e.key === 'ArrowLeft') show(idx - 1);
    else if (playing && e.key === 'Enter' && !e.target.closest?.('.cta.on,.homel.on,.xb,.brand,.slowm,select')) { e.preventDefault(); el.querySelector('.cta.on')?.click(); }
    else if (!playing && (e.key === 'Enter' || e.key === 'ArrowDown') && !e.target.closest?.('button,select')) enter();
  };
  addEventListener('keydown', key);
  let away = false; // the film waits while the tab is in the background (its stops are timed by the page)
  const vis = () => { net.grew = performance.now(); if (filling) filling = net.grew; if (playing) { if (document.hidden) { away = !vid.paused; vid.pause(); } else if (away) { away = false; vid.play().catch(() => { }); } }
    const v = playing ? null : heroes.get(idx); if (document.hidden) heroes.forEach(h => h.pause()); else if (v && !low) v.play().catch(() => { }); };
  document.addEventListener('visibilitychange', vis);

  function stop() {
    alive = false; gone.abort(); cancelAnimationFrame(raf); clearTimeout(warmT); delete vid.dataset.u; removeEventListener('keydown', key); document.removeEventListener('visibilitychange', vis);
    [vid, holdV, ...heroes.values()].forEach(v => { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { } });
  }
  // the blurred fill behind the picture is only seen when the picture leaves bars (desktop, tablets)
  let sides = true;
  const measure = () => { const r = $('.stage').getBoundingClientRect(); sides = r.width < innerWidth - 2 || r.height < innerHeight - 2; bg.style.display = sides ? '' : 'none'; el.classList.toggle('bars', sides); };
  addEventListener('resize', () => alive && measure(), till);
  const unlock = () => { if (idle && playing) { idle = 1; resume(performance.now()); } const v = heroes.get(idx); if (!playing && v && v.paused && !low) v.play().catch(() => { }); };
  el.addEventListener('pointerdown', unlock); el.addEventListener('touchstart', unlock, { passive: true });
  setMode(true);
  show(idx, true);
  measure();
  // the page showed the poster as a cover while this module loaded; the scene is now in front of it
  setTimeout(() => document.documentElement.classList.remove('cx-boot'), 450);
  tick();
  return S;
}
