import { shell, reduced } from './scene-kit.js';
import { CRYSTAL_ENTRY_CHOICES } from './crystal-entry-data.js';
import { T } from './scenes-i18n.js';

const O = () => window.OMG;
const tr = (key, vars) => T((O() && O().lang) || 'en', key, vars);

const WORLD_META = {
  amethyst: { eyebrow: 'INSIDE THE GEM', bead: '#ae83e6' },
  aquamarine: { eyebrow: 'DEEP SEA WITHIN', bead: '#7fdff2' },
  rose: { eyebrow: 'PINK CLOUD SEA', bead: '#ef9ec5' },
  'golden-rutile': { eyebrow: 'GOLDEN THREADS', bead: '#efbd53' }
};
const CHOICES = CRYSTAL_ENTRY_CHOICES.map(x => ({
  ...x,
  name: x.label.en,
  zh: x.label.zh,
  eyebrow: WORLD_META[x.id].eyebrow,
  desc: x.description.zh,
  enDesc: x.description.en,
  bg: x.palette,
  accent: x.palette[2],
  bead: WORLD_META[x.id].bead
}));

const STYLE = `
.crystal-entry{background:#090418;color:#fff;--entry-accent:#e5a5ff}
.crystal-entry canvas{touch-action:none}
.crystal-entry .entry-ui{position:absolute;inset:0;z-index:2;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;padding:clamp(92px,13vh,150px) clamp(18px,5vw,70px) max(24px,env(safe-area-inset-bottom));text-align:center}
.crystal-entry .entry-copy{margin:auto;max-width:min(720px,92vw);text-shadow:0 3px 22px rgba(0,0,0,.62)}
.crystal-entry .entry-bead{width:74px;height:74px;margin:0 auto 18px;border-radius:50%;padding:5px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.55);box-shadow:0 0 34px var(--entry-accent),inset 0 0 14px rgba(255,255,255,.3);backdrop-filter:blur(8px)}
.crystal-entry .entry-bead img{width:100%;height:100%;display:block;object-fit:contain;border-radius:50%}
.crystal-entry .entry-eyebrow{font:600 12px/1.2 Inter,sans-serif;letter-spacing:.28em;color:var(--entry-accent);margin-bottom:10px}
.crystal-entry .entry-title{font:italic 400 clamp(44px,9vw,92px)/.95 "Cormorant Garamond","Times New Roman",serif;margin:0 0 14px}
.crystal-entry .entry-sub{font-size:clamp(15px,2.2vw,20px);line-height:1.55;max-width:560px;margin:0 auto;color:rgba(255,255,255,.9)}
.crystal-entry .entry-nav{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 clamp(12px,4vw,48px);pointer-events:none}
.crystal-entry .entry-nav button{pointer-events:auto;width:54px;height:54px;border:1px solid rgba(255,255,255,.48);border-radius:50%;background:rgba(13,7,31,.38);backdrop-filter:blur(8px);color:#fff;font-size:34px;line-height:1;cursor:pointer;transition:transform .2s,background .2s}
.crystal-entry .entry-nav button:hover{transform:scale(1.06);background:rgba(255,255,255,.18)}
.crystal-entry .entry-bottom{pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:12px}
.crystal-entry .entry-actions{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.crystal-entry .entry-go,.crystal-entry .entry-home,.crystal-entry .entry-design,.crystal-entry .entry-skip{min-height:48px;border-radius:999px;padding:0 22px;border:1px solid rgba(255,255,255,.5);font:600 15px/1 Inter,sans-serif;cursor:pointer;color:#fff;background:rgba(13,7,31,.38);backdrop-filter:blur(8px)}
.crystal-entry .entry-go{border:0;background:#ffdf69;color:#24113f;font-weight:800;box-shadow:0 10px 28px rgba(255,223,105,.24)}
.crystal-entry .entry-design{background:transparent}
.crystal-entry .entry-home{font-size:13px;border:0;text-decoration:underline;text-underline-offset:4px;padding-inline:12px;opacity:.86}
.crystal-entry .entry-dots{display:flex;gap:8px;align-items:center}
.crystal-entry .entry-dots button{width:9px;height:9px;padding:0;border:0;border-radius:50%;background:rgba(255,255,255,.45);cursor:pointer}
.crystal-entry .entry-dots button[aria-current=true]{width:26px;border-radius:999px;background:var(--entry-accent)}
.crystal-entry .entry-hint{font-size:12px;opacity:.7;letter-spacing:.08em}
@media(max-height:650px){.crystal-entry .entry-ui{padding-top:76px}.crystal-entry .entry-title{font-size:clamp(38px,8vw,64px)}.crystal-entry .entry-sub{font-size:14px}.crystal-entry .entry-nav button{width:46px;height:46px;font-size:28px}}
@media(prefers-reduced-motion:reduce){.crystal-entry .entry-nav button{transition:none}}
`;

function injectStyle() {
  if (document.getElementById('crystalEntryCss')) return;
  const s = document.createElement('style'); s.id = 'crystalEntryCss'; s.textContent = STYLE; document.head.appendChild(s);
}

function makeRng(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

export function openCrystalEntry(opts = {}) {
  injectStyle();
  const om = O();
  const initial = Math.max(0, CHOICES.findIndex(x => x.id === opts.crystal));
  const S = shell({ cls: 'crystal-entry', label: 'Choose a crystal', onClose: () => stop() });
  const el = S.el, canvas = el.querySelector('canvas'), ctx = canvas.getContext('2d');
  el.dataset.presentationDuration = '19';
  el.insertAdjacentHTML('beforeend', `<div class="entry-ui">
    <div class="entry-copy"><div class="entry-bead"><img alt=""></div><div class="entry-eyebrow"></div><h1 class="entry-title"></h1><p class="entry-sub"></p></div>
    <div class="entry-nav"><button type="button" data-entry-prev aria-label="Previous crystal">‹</button><button type="button" data-entry-next aria-label="Next crystal">›</button></div>
    <div class="entry-bottom"><div class="entry-dots"></div><div class="entry-actions"><button class="entry-go" type="button" data-entry-enter>${tr('enter')}&nbsp;→</button><button class="entry-design" type="button" data-entry-design>${om.t('ctaDiy')}</button><button class="entry-skip" type="button" data-entry-skip>${om.lang === 'zh' ? '跳过' : 'Skip'}</button></div><button class="entry-home" type="button" data-entry-home>${om.t('nav_home')}</button><div class="entry-hint">${om.lang === 'zh' ? '左右滑动选择水晶' : 'Swipe left or right to choose'}</div></div>
  </div>`);
  let index = initial, alive = true, down = null, raf = 0, started = performance.now(), presentation = opts.presentation !== false && !reduced();
  const INTRO_DURATION = 19;
  let heroImage = null;
  const particles = new Map();
  const $ = sel => el.querySelector(sel);
  function choice() { return CHOICES[index]; }
  function setChoice(next) {
    index = (next + CHOICES.length) % CHOICES.length;
    const c = choice(); el.style.setProperty('--entry-accent', c.accent);
    const stock = window.OMG?.bead?.(c.hero), beadImg = $('.entry-bead img');
    if (beadImg) { beadImg.src = stock?.img || ('./beads/' + (stock?.id || c.hero) + '.png'); beadImg.alt = c.zh; heroImage = beadImg; }
    $('.entry-eyebrow').textContent = c.eyebrow; const zh = window.OMG?.lang === 'zh'; $('.entry-title').textContent = zh ? c.zh : c.name; $('.entry-sub').textContent = zh ? c.desc : c.enDesc;
    $('.entry-dots').innerHTML = CHOICES.map((x, i) => `<button type="button" data-entry-dot="${i}" aria-label="${x.name}" aria-current="${i === index}"></button>`).join('');
    const seed = makeRng(9001 + index * 7919), a = [];
    const n = index === 3 ? 90 : index === 2 ? 38 : 56;
    for (let i = 0; i < n; i++) a.push({ x: seed(), y: seed(), z: seed(), s: .25 + seed() * 1.5, p: seed() * Math.PI * 2, l: .4 + seed() * .8 });
    particles.set(index, a);
  }
  function resize() { const d = Math.min(devicePixelRatio || 1, matchMedia('(max-width:600px)').matches ? 1.25 : 1.5); canvas.width = Math.round(innerWidth * d); canvas.height = Math.round(innerHeight * d); canvas._d = d; }
  function draw(now) {
    if (!alive) return; const w = canvas.width, h = canvas.height, d = canvas._d || 1, rawT = (now - started) * .001, filmT = presentation ? Math.min(INTRO_DURATION, rawT) : INTRO_DURATION, t = rawT, c = choice(), intro = presentation ? Math.min(1, rawT / INTRO_DURATION) : 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w * .5, h * .53, 0, w * .5, h * .53, Math.max(w, h) * .82); g.addColorStop(0, c.bg[2]); g.addColorStop(.42, c.bg[1]); g.addColorStop(1, c.bg[0]); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.globalAlpha = .35; ctx.filter = 'blur(30px)'; ctx.fillStyle = c.bg[2]; ctx.beginPath(); ctx.ellipse(w * (.5 + .18 * Math.sin(t * .17)), h * .52, w * .4, h * .33, .3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    const arr = particles.get(index) || [];
    ctx.save(); ctx.globalAlpha = .18 + .82 * smoothStep(segment(filmT, 0, 4));
    if (index === 1) drawSea(arr, w, h, t, c);
    else if (index === 2) drawClouds(arr, w, h, t, c);
    else if (index === 3) drawThreads(arr, w, h, t, c);
    else drawStars(arr, w, h, t, c);
    ctx.restore();
    const heroZoom = smoothStep(segment(filmT, 2.2, 3.63));
    const crystalOpacity = filmT < 2.2 ? 1 : 1 - heroZoom;
    drawCrystal(w, h, t, c, intro, crystalOpacity, 1 + heroZoom * 1.25);
    drawFilmStage(w, h, filmT, c);
    const cta = filmT < 18 ? .64 : .64 + .36 * smoothStep(segment(filmT, 18, 19));
    $('.entry-bottom').style.opacity = String(cta);
    $('.entry-copy').style.opacity = String(1 - smoothStep(segment(filmT, 12.86, 13.55)));
    raf = requestAnimationFrame(draw);
  }
  function segment(v, a, b) { return Math.max(0, Math.min(1, (v - a) / (b - a))); }
  function smoothStep(v) { return v * v * (3 - 2 * v); }
  function drawStockBead(x, y, r, alpha = 1) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    if (heroImage && heroImage.complete && heroImage.naturalWidth) ctx.drawImage(heroImage, x - r, y - r, r * 2, r * 2);
    else { const g = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); g.addColorStop(0, '#fff'); g.addColorStop(.45, choice().accent); g.addColorStop(1, choice().bg[1]); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    ctx.restore(); ctx.save(); ctx.globalAlpha = alpha * .65; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, r * .07); ctx.beginPath(); ctx.arc(x, y, r - ctx.lineWidth, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  function drawFilmStage(w, h, t, c) {
    if (t < 8.92) return;
    const orbT = smoothStep(segment(t, 8.92, 11.87));
    if (orbT > 0 && t < 12.86) {
      const r = Math.min(w, h) * (.035 + .105 * orbT), x = w * .5, y = h * (.47 - .24 * orbT);
      ctx.save(); ctx.globalAlpha = .28 + .72 * orbT;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2); glow.addColorStop(0, c.accent); glow.addColorStop(.35, c.bg[2]); glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow; ctx.fillRect(x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); drawStockBead(x, y, r * .88, .9); ctx.restore();
    }
    if (t < 12.86) return;
    const plateT = smoothStep(segment(t, 12.86, 14.76)), ringT = smoothStep(segment(t, 14.76, 16.79)), cx = w * .5, cy = h * .61, pr = Math.min(w, h) * .29;
    ctx.save(); ctx.globalAlpha = .75 * (1 - .38 * ringT); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = pr * .22; ctx.beginPath(); ctx.ellipse(cx, cy, pr, pr * .72, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = c.accent; ctx.lineWidth = Math.max(2, pr * .025); ctx.stroke(); ctx.restore();
    const n = 16, beadR = Math.max(7, Math.min(w, h) * .027), plateTop = cy - pr * .72, contactY = plateTop - beadR * .08;
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / n; const sx = cx + Math.cos(a * 1.7 + i) * pr * .7, sy = cy + Math.sin(a * 1.3 + i * .8) * pr * .45; const tx = cx + Math.cos(a) * pr * .68, ty = cy + Math.sin(a) * pr * .52; const x = sx + (tx - sx) * ringT, y = sy + (ty - sy) * ringT; drawStockBead(x, y, beadR, .25 + .75 * Math.max(plateT, ringT)); }
    // Main bead follows a short free-fall, then two damped contacts before joining the ring.
    const fall = smoothStep(segment(t, 13.07, 13.63)), b1 = 4 * segment(t, 13.63, 14.04) * (1 - segment(t, 13.63, 14.04)), b2 = 4 * segment(t, 14.04, 14.21) * (1 - segment(t, 14.04, 14.21));
    const mainY = h * .23 + (contactY - h * .23) * fall - h * (.10 * b1 + .035 * b2), mainAlpha = 1 - smoothStep(segment(t, 14.21, 14.76));
    ctx.save(); ctx.globalAlpha = mainAlpha; ctx.shadowColor = c.accent; ctx.shadowBlur = beadR * (1.8 + .6 * (b1 + b2)); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, mainY, beadR * 1.08, 0, Math.PI * 2); ctx.fill(); drawStockBead(cx, mainY, beadR, .96); ctx.restore();
  }
  function drawStars(arr, w, h, t, c) { ctx.save(); for (const p of arr) { const x = (p.x + .02 * Math.sin(t * .2 + p.p)) * w, y = (p.y + .02 * Math.cos(t * .23 + p.p)) * h, r = p.s * (1 + .25 * Math.sin(t * 1.4 + p.p)); ctx.fillStyle = c.accent; ctx.globalAlpha = .18 + .6 * p.l; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); }
  function drawSea(arr, w, h, t, c) { ctx.save(); ctx.globalAlpha = .18; for (let i = 0; i < 9; i++) { const y = h * (.16 + i * .1) + Math.sin(t * .7 + i) * 10; const grad = ctx.createLinearGradient(0, y, w, y); grad.addColorStop(0, 'transparent'); grad.addColorStop(.35, c.accent); grad.addColorStop(.6, 'transparent'); ctx.strokeStyle = grad; ctx.lineWidth = 3 + i * .3; ctx.beginPath(); for (let x = -20; x < w + 20; x += 22) ctx.lineTo(x, y + Math.sin(x * .012 + t * .9 + i) * 8); ctx.stroke(); } ctx.globalAlpha = .12; ctx.fillStyle = c.accent; for (let i = 0; i < 5; i++) { const x = w * (.18 + i * .17) + Math.sin(t * .15 + i) * 16; ctx.beginPath(); ctx.moveTo(x - w * .035, 0); ctx.lineTo(x + w * .035, 0); ctx.lineTo(x + w * (.12 + i * .008), h * .82); ctx.lineTo(x - w * (.12 + i * .008), h * .82); ctx.closePath(); ctx.fill(); } ctx.globalAlpha = .55; ctx.fillStyle = '#d7fbff'; for (let i = 0; i < 6; i++) { const x = ((i * .23 + t * (.018 + i * .002)) % 1.35 - .18) * w, y = h * (.28 + (i % 3) * .16) + Math.sin(t * .7 + i) * 12, s = 7 + (i % 2) * 3; ctx.save(); ctx.translate(x, y); ctx.scale(s, s * .55); ctx.beginPath(); ctx.ellipse(0, 0, 1.8, .72, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(-1.6, 0); ctx.lineTo(-2.8, -1.2); ctx.lineTo(-2.8, 1.2); ctx.closePath(); ctx.fill(); ctx.restore(); } ctx.globalAlpha = .8; for (const p of arr) { const x = p.x * w, y = ((p.y + t * .025 * p.l) % 1) * h, r = 2 + p.s * 2; ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); } ctx.restore(); }
  function drawClouds(arr, w, h, t, c) { ctx.save(); for (let layer = 0; layer < 4; layer++) { ctx.globalAlpha = .12 + layer * .035; ctx.fillStyle = layer % 2 ? '#f5b5d8' : c.accent; for (let i = 0; i < 7; i++) { const x = w * ((i * .19 + layer * .07) % 1.08) + Math.sin(t * (.1 + layer * .02) + i) * 18, y = h * (.16 + layer * .17) + Math.cos(t * .18 + i + layer) * 18; ctx.beginPath(); ctx.ellipse(x, y, w * (.14 + layer * .018), h * (.055 + layer * .012), .12, 0, Math.PI * 2); ctx.fill(); } } ctx.globalAlpha = .88; for (const p of arr) { const x = p.x * w + Math.sin(t * .2 + p.p) * 16, y = ((p.y + t * .05 * p.l) % 1) * h; ctx.fillStyle = c.accent; ctx.translate(x, y); ctx.rotate(Math.sin(t * .4 + p.p) * .5); ctx.beginPath(); ctx.moveTo(0, -p.s * 4); ctx.bezierCurveTo(p.s * 4, -p.s, p.s * 3, p.s * 4, 0, p.s * 6); ctx.bezierCurveTo(-p.s * 3, p.s * 4, -p.s * 4, -p.s, 0, -p.s * 4); ctx.fill(); ctx.setTransform(1, 0, 0, 1, 0, 0); } ctx.restore(); }
  function drawThreads(arr, w, h, t, c) { ctx.save(); ctx.globalAlpha = .72; ctx.lineWidth = 1.2; for (const p of arr) { const x = p.x * w, y = p.y * h, len = h * (.16 + p.l * .42); ctx.strokeStyle = c.accent; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < 5; j++) ctx.lineTo(x + Math.sin(t * .35 + p.p + j * .7) * 30 + j * 2, y + len * (j + 1) / 5); ctx.stroke(); } ctx.restore(); }
  function drawCrystal(w, h, t, c, intro = 1, opacity = 1, scaleMul = 1) { const cx = w * .5, cy = h * .49, rw = Math.min(w * .24, h * .19), rh = rw * 1.55, reveal = intro < .22 ? intro / .22 : 1, scale = (.84 + .16 * (reveal * reveal * (3 - 2 * reveal))) * scaleMul, tilt = Math.sin(t * .24) * .08 + Math.sin(intro * Math.PI * 2) * .035; ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); ctx.scale(scale, scale); ctx.globalAlpha = .72 * (.52 + .48 * reveal) * opacity; ctx.shadowColor = c.accent; ctx.shadowBlur = 35; ctx.fillStyle = c.bg[1]; ctx.beginPath(); ctx.moveTo(0, -rh); ctx.lineTo(rw * .72, -rh * .64); ctx.lineTo(rw, rh * .52); ctx.lineTo(0, rh); ctx.lineTo(-rw, rh * .52); ctx.lineTo(-rw * .72, -rh * .64); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = .62 * opacity; ctx.strokeStyle = c.accent; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = .2 * opacity; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -rh); ctx.lineTo(rw * .72, -rh * .64); ctx.lineTo(0, 0); ctx.lineTo(-rw * .72, -rh * .64); ctx.closePath(); ctx.fill(); ctx.restore(); }
  function restartPresentation() { presentation = true; started = performance.now(); }
  function selectBySwipe(dx) { if (Math.abs(dx) < 38) return; setChoice(index + (dx < 0 ? 1 : -1)); restartPresentation(); }
  function stop() { alive = false; cancelAnimationFrame(raf); removeEventListener('resize', resize); removeEventListener('keydown', key); }
  function manual() { presentation = false; started = performance.now() - INTRO_DURATION * 1000; }
  function key(e) { if (e.key === 'ArrowLeft') { manual(); setChoice(index - 1); restartPresentation(); } else if (e.key === 'ArrowRight') { manual(); setChoice(index + 1); restartPresentation(); } }
  canvas.addEventListener('pointerdown', e => { manual(); canvas.setPointerCapture?.(e.pointerId); down = e.clientX; });
  canvas.addEventListener('pointerup', e => { if (down != null) selectBySwipe(e.clientX - down); down = null; });
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; manual(); if (b.hasAttribute('data-entry-prev')) { setChoice(index - 1); restartPresentation(); } else if (b.hasAttribute('data-entry-next')) { setChoice(index + 1); restartPresentation(); } else if (b.dataset.entryDot != null) { setChoice(+b.dataset.entryDot); restartPresentation(); } else if (b.hasAttribute('data-entry-home')) { stop(); S.closeQuiet(); location.hash = 'home'; } else if (b.hasAttribute('data-entry-skip')) { stop(); S.closeQuiet(); location.hash = 'home'; } else if (b.hasAttribute('data-entry-design')) { sessionStorage.setItem('omg_crystal_choice', choice().id); stop(); S.closeQuiet(); location.hash = 'diy'; } else if (b.hasAttribute('data-entry-enter')) { sessionStorage.setItem('omg_crystal_choice', choice().id); stop(); S.closeQuiet(); document.querySelector('[data-scene=gem]')?.click(); } });
  addEventListener('resize', resize); addEventListener('keydown', key); resize(); setChoice(index); raf = requestAnimationFrame(draw);
  return { close: () => { stop(); S.close(); }, choice: () => choice().id };
}

export { CHOICES as crystalChoices };


