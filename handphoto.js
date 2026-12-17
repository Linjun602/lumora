// Try-on on a real hand: the bracelet drawn around the wrist of a photo.
// Photo: Pixabay 357335 by monkeyparty (Pixabay Content License – free for commercial use, no credit required),
// padded and cut out by tools/build_hand.ps1. The back half of the bracelet is hidden behind the wrist with
// the skin mask, the front half casts a soft shadow on the skin, and the beads keep turning slowly.
const IMG = 'tryhand/hand-f.jpg?v=2', MASK = 'tryhand/hand-f-mask.png?v=2';
const SIZE = 2240;                                        // the padded photo is square, in image pixels
const WR = { x: 906, y: 1470, ux: .76, uy: -.65, w: 239 };   // wrist centre, arm direction (towards the hand), visible wrist width
const BOX = { x0: 640, y0: 650, x1: 1480, y1: 1660 };     // hand + wrist, kept in view
const TILT = .42;                                          // the ring is seen a little from the side: minor / major axis
const MM = .36;                                           // visible wrist width ≈ 0.36 × circumference

const CSS = `
.h3-wrap{position:fixed;inset:0;z-index:1000;background:#cdc4b8;color:#24113f;font-family:inherit;touch-action:none;user-select:none;-webkit-user-select:none}
.h3-wrap canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab}
.h3-wrap canvas:active{cursor:grabbing}
.h3-top{position:absolute;left:0;right:0;top:0;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:max(12px,env(safe-area-inset-top)) 14px 10px}
.h3-top b{font-size:15px;padding:6px 12px;border-radius:999px;background:rgba(255,255,255,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.h3-load{position:absolute;inset:0;display:grid;place-items:center;font-weight:700;font-size:15px;color:#24113f;pointer-events:none}
.h3-load[hidden]{display:none}
.h3-btn{border:0;border-radius:999px;min-height:44px;min-width:44px;padding:0 16px;font:700 15px/1 inherit;background:rgba(255,255,255,.6);color:#24113f;cursor:pointer;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.h3-btn.main{background:#24113f;color:#fff}
.h3-bot{position:absolute;left:0;right:0;bottom:0;padding:26px 14px max(14px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px;align-items:center;pointer-events:none;
  background:linear-gradient(to top,rgba(247,241,233,.94) 0,rgba(247,241,233,.86) 62%,rgba(247,241,233,0) 100%)}
.h3-bot>*{pointer-events:auto}
.h3-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center}
.h3-hint{font-size:13px;opacity:.75;text-align:center}
.h3-fit{font-size:14px;font-weight:700;padding:6px 12px;border-radius:999px;background:#fff}
.h3-wrap label{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600}
.h3-wrap input[type=range]{width:150px;accent-color:#24113f}
.h3-shot{position:absolute;inset:0;background:rgba(20,10,30,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;color:#fff}
.h3-shot img{max-width:100%;max-height:70vh;border-radius:14px}
.h3-shot .h3-btn{background:rgba(255,255,255,.18);color:#fff}
.h3-shot .h3-btn.main{background:#f4d35e;color:#24113f}
`;
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src });

/* opts: {beads:[{src,d,h}], wristCm, fixedWrist, brand, txt:{...}, onPhoto()} – same as the old 3D hand */
export async function openHandPhoto(opts) {
  const tx = opts.txt;
  if (!document.getElementById('hp-css')) { const s = document.createElement('style'); s.id = 'hp-css'; s.textContent = CSS; document.head.append(s) }
  const wrap = document.createElement('div'); wrap.className = 'h3-wrap'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', tx.title);
  wrap.innerHTML = `<canvas></canvas><div class="h3-top"><b>${tx.title}</b><button class="h3-btn" data-x>${tx.close}</button></div><div class="h3-load">${tx.loading}</div>
    <div class="h3-bot"><span class="h3-fit" hidden></span><div class="h3-hint">${tx.drag}</div>
    ${opts.fixedWrist ? '' : `<div class="h3-row"><label>${tx.wrist} <input type="range" min="10" max="22" step=".5" data-wr> <span data-wv></span></label></div>`}
    <div class="h3-row"><button class="h3-btn main" data-snap>${tx.snap}</button>${opts.onPhoto ? `<button class="h3-btn" data-photo>${tx.usePhoto}</button>` : ''}</div></div>`;
  document.body.append(wrap); document.documentElement.style.overflow = 'hidden';
  const cv = wrap.querySelector('canvas'), g = cv.getContext('2d');
  const fitEl = wrap.querySelector('.h3-fit'), hintEl = wrap.querySelector('.h3-hint'), loadEl = wrap.querySelector('.h3-load'), bot = wrap.querySelector('.h3-bot');
  let alive = true, raf = 0;
  const close = () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); wrap.remove(); document.documentElement.style.overflow = ''; removeEventListener('keydown', onKey) };
  const onKey = e => { if (e.key === 'Escape') close() }; addEventListener('keydown', onKey);
  wrap.querySelector('[data-x]').onclick = close;
  const ph = wrap.querySelector('[data-photo]'); if (ph) ph.onclick = () => { close(); opts.onPhoto() };

  // the bracelet: same sizing rule as the design page (inner length vs wrist; 0.3–1.6 cm = good fit)
  const n = opts.beads.length, L = opts.beads.reduce((a, b) => a + b.d, 0), R = L / (2 * Math.PI);
  const netCm = (L - Math.PI * L / n) / 10, fitOf = w => netCm - w;
  let wristCm = Math.min(22, Math.max(10, opts.wristCm || 16));
  const beads = []; { let c = 0; for (const b of opts.beads) { beads.push({ a: (c + b.d / 2) / L * Math.PI * 2, d: b.d, k: b.h || 1, im: null, src: b.src }); c += b.d } }

  // view: image → screen. S = scale, OX/OY = offset; z = user zoom around the wrist
  let W = 1, H = 1, dpr = 1, S = 1, OX = 0, OY = 0, z = 1, panX = 0, panY = 0;
  function resize() {
    W = wrap.clientWidth; H = wrap.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const top = 64, bh = bot.offsetHeight + 6, aw = W, ah = Math.max(200, H - top - bh);
    const bw = BOX.x1 - BOX.x0, bhh = BOX.y1 - BOX.y0;
    S = Math.max(Math.min(aw * .94 / bw, ah * .96 / bhh, 1.25), W / SIZE, H / SIZE);
    OX = (aw - bw * S) / 2 - BOX.x0 * S; OY = top + (ah - bhh * S) / 2 - BOX.y0 * S;
    OX = Math.min(0, Math.max(W - SIZE * S, OX)); OY = Math.min(0, Math.max(H - SIZE * S, OY));
  }
  const ro = new ResizeObserver(resize); ro.observe(wrap); resize();
  const view = () => { const s = S * z, wx = WR.x * S + OX, wy = WR.y * S + OY; return { s, ox: wx - WR.x * s + panX, oy: wy - WR.y * s + panY } };

  // pictures
  let photo, cut, shade;
  try {
    const [p, m] = await Promise.all([load(IMG), load(MASK), ...beads.map(b => load(b.src).then(i => b.im = i).catch(() => { }))]);
    photo = p; cut = document.createElement('canvas'); cut.width = cut.height = SIZE;
    const c = cut.getContext('2d'); c.drawImage(m, 0, 0, SIZE, SIZE); c.globalCompositeOperation = 'source-in'; c.drawImage(p, 0, 0);
  } catch (e) { loadEl.textContent = tx.loading + ' ✕'; return { close } }
  loadEl.hidden = true;
  shade = document.createElement('canvas'); shade.width = shade.height = 900;   // shadow layer around the wrist, image px / 1

  function rest() {
    const diff = fitOf(wristCm);
    fitEl.hidden = false; fitEl.textContent = diff < .3 ? tx.fitTight : diff > 1.6 ? tx.fitLoose : tx.fitGood;
  }
  rest();

  // drag turns the beads, pinch / wheel zooms, double tap resets
  let spin = 0, vel = 0, tPrev = performance.now(); const AUTO = Math.PI * 2 / 24;
  const ptr = new Map(); let pinch0 = 0, z0 = 1, last = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); vel = 0;
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); z0 = z }
    const now = performance.now(); if (now - last < 300 && ptr.size === 1) { z = 1; panX = panY = 0 } last = now });
  cv.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptr.size === 1) { if (z > 1.05) { panX += dx; panY += dy } else { vel = dx * .012; spin += vel } }
    else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; z = Math.min(3, Math.max(1, z0 * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, pinch0))); if (z <= 1.05) panX = panY = 0 } });
  const up = e => ptr.delete(e.pointerId); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); z = Math.min(3, Math.max(1, z * Math.exp(-e.deltaY * .0015))); if (z <= 1.05) panX = panY = 0 }, { passive: false });

  // where each bead is, in image pixels; front = towards the viewer (the elbow side of the ring)
  function layout() {
    const pxmm = WR.w / (wristCm * 10 * MM), vx = -WR.uy, vy = WR.ux;   // v: across the wrist
    const maxD = Math.max(...beads.map(b => b.d)) * pxmm;
    const A = Math.max(R * pxmm, WR.w / 2 + maxD * .42), B = A * TILT;   // never sink into the skin
    return beads.map(b => { const t = b.a + spin, c = Math.cos(t), s = Math.sin(t), depth = s;
      return { b, depth, x: WR.x + vx * A * c - WR.ux * B * s, y: WR.y + vy * A * c - WR.uy * B * s, size: b.d * b.k * pxmm * (1 + .05 * depth) } })
      .sort((p, q) => p.depth - q.depth);
  }
  function bead(c, p) { if (p.b.im) c.drawImage(p.b.im, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size) }

  function draw(out = g, w = cv.width, h = cv.height, k = dpr) {
    const v = view();
    out.setTransform(1, 0, 0, 1, 0, 0); out.fillStyle = '#cdc4b8'; out.fillRect(0, 0, w, h);
    out.setTransform(k * v.s, 0, 0, k * v.s, k * v.ox, k * v.oy); out.imageSmoothingQuality = 'high';
    out.drawImage(photo, 0, 0);
    const P = layout(), back = P.filter(p => p.depth < 0), front = P.filter(p => p.depth >= 0);
    for (const p of back) bead(out, p);
    // the wrist (and the whole hand) goes back on top, hiding the far side of the ring
    const x0 = WR.x - 450, y0 = WR.y - 450;
    out.drawImage(cut, x0, y0, 900, 900, x0, y0, 900, 900);
    // soft contact shadows of the near beads, only on the skin; the light comes from the top left
    const s = shade.getContext('2d'); s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, 900, 900);
    for (const p of front) { const r = p.size * .62, cx = p.x - x0 + p.size * .14, cy = p.y - y0 + p.size * .22;
      const gr = s.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(60,30,20,.42)'); gr.addColorStop(1, 'rgba(60,30,20,0)');
      s.fillStyle = gr; s.fillRect(cx - r, cy - r, r * 2, r * 2) }
    s.globalCompositeOperation = 'destination-in'; s.drawImage(cut, x0, y0, 900, 900, 0, 0, 900, 900);
    out.drawImage(shade, x0, y0);
    for (const p of front) bead(out, p);
  }

  function frame() {
    if (!alive) return; raf = requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(.05, (now - tPrev) / 1000); tPrev = now;
    if (!ptr.size) { spin += AUTO * dt + vel; vel *= .9 }
    draw();
  }

  const wr = wrap.querySelector('[data-wr]'), wv = wrap.querySelector('[data-wv]');
  if (wr) { wr.value = wristCm; wv.textContent = wristCm.toFixed(1) + ' cm';
    wr.oninput = () => { wristCm = +wr.value; wv.textContent = wristCm.toFixed(1) + ' cm'; rest() } }

  wrap.querySelector('[data-snap]').onclick = () => {
    draw(); const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height;
    const o = out.getContext('2d'); o.drawImage(cv, 0, 0);
    o.font = `700 ${Math.round(26 * dpr)}px "Dancing Script","ZCOOL KuaiLe",cursive`; o.fillStyle = 'rgba(36,17,63,.75)'; o.textAlign = 'right';
    o.fillText(opts.brand || '', out.width - 16 * dpr, 40 * dpr + 56 * dpr);
    out.toBlob(blob => {
      if (!blob) return; const url = URL.createObjectURL(blob), box = document.createElement('div'); box.className = 'h3-shot';
      box.innerHTML = `<img alt="" src="${url}"><div class="h3-row"><button class="h3-btn main" data-share>${tx.share}</button><a class="h3-btn" style="display:inline-flex;align-items:center;text-decoration:none" download="${(opts.brand || 'bracelet').replace(/\W+/g, '') || 'bracelet'}-tryon.jpg" href="${url}">${tx.save}</a><button class="h3-btn" data-back>${tx.back}</button></div>`;
      wrap.append(box);
      const file = new File([blob], 'bracelet.jpg', { type: 'image/jpeg' }), sh = box.querySelector('[data-share]');
      if (!(navigator.canShare && navigator.canShare({ files: [file] }))) sh.remove(); else sh.onclick = () => navigator.share({ files: [file], title: opts.brand }).catch(() => { });
      box.querySelector('[data-back]').onclick = () => { box.remove(); URL.revokeObjectURL(url) };
    }, 'image/jpeg', .92);
  };
  frame();
  return { close };
}
