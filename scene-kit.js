// Shared pieces of the two 3D scenes: renderer, bead materials, ring layout, overlay shell and clean-up.
import * as THREE from './three-170.min.js';
export { THREE };

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const seeded = s => () => (s = s * 16807 % 2147483647) / 2147483647;
export const hash = str => { let h = 7; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 2147483647; return h || 1; };
export const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const seg = (p, a, b) => clamp((p - a) / (b - a));
export const lerp = (a, b, t) => a + (b - a) * t;

export function webgl() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2')); } catch (e) { return false; }
}

export function loadCss() {
  if (document.getElementById('scnCss')) return;
  const l = document.createElement('link'); l.id = 'scnCss'; l.rel = 'stylesheet'; l.href = 'scenes.css?v=5'; document.head.appendChild(l);
}

export function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const mobile=matchMedia('(max-width: 600px)').matches;
  const memory=Number(navigator.deviceMemory)||8;
  const cap=mobile ? (memory<=4 ? 1 : 1.2) : (memory<=4 ? 1.25 : 1.5);
  r.setPixelRatio(Math.min(devicePixelRatio || 1, cap));
  r.userData={pixelCap:cap, mobile, memory};
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}

/* an equirect gradient as image-based light: physical materials need something to reflect */
export function envFrom(renderer, stops, glow) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256); stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  (glow || []).forEach(([cx, cy, r, col]) => { const h = x.createRadialGradient(cx, cy, 0, cx, cy, r); h.addColorStop(0, col); h.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = h; x.fillRect(0, 0, 512, 256); });
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose();
  return env;
}

export function spriteTex(kind = 'dot') {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  if (kind === 'star') {
    x.translate(32, 32); const g = x.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,240,200,.8)'); g.addColorStop(1, 'rgba(255,229,158,0)');
    x.fillStyle = g; x.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 4 : 30, a = i * Math.PI / 4; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill();
  } else {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* one bead's surface from the catalogue colours (light, mid, deep) and effect: veins, clouds, sheen, flecks */
const texCache = new Map();
export function beadTexture(b) {
  const key = b.id; if (texCache.has(key)) return texCache.get(key);
  const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const [c0, c1, c2] = b.c || ['#ffffff', '#dddddd', '#999999'], R = seeded(hash(b.id));
  x.fillStyle = c1; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { // soft colour clouds
    const px = R() * W, py = R() * H, r = 14 + R() * 46, g = x.createRadialGradient(px, py, 0, px, py, r), col = R() < .5 ? c0 : c2;
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = .35 + R() * .35; x.fillStyle = g;
    for (const dx of [-W, 0, W]) { x.save(); x.translate(dx, 0); x.fillRect(px - r, py - r, r * 2, r * 2); x.restore(); }
  }
  x.globalAlpha = 1;
  const fx = b.fx || '';
  if (/clear|cloud|crack|phantom|rutile|vein/.test(fx) || b.tone === '紫' || b.tone === '白') { // fine ice cracks
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1;
    for (let i = 0; i < 14; i++) { x.beginPath(); let px = R() * W, py = R() * H; x.moveTo(px, py); for (let k = 0; k < 5; k++) { px += (R() - .5) * 40; py += (R() - .5) * 26; x.lineTo(px, py); } x.stroke(); }
  }
  if (/rutile|gold|flake|dots|sand/.test(fx)) { x.fillStyle = 'rgba(255,220,140,.8)'; for (let i = 0; i < 160; i++) x.fillRect(R() * W, R() * H, 1.5, R() * 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  texCache.set(key, t); return t;
}
export function beadMaterial(b, opts = {}) {
  const clear = /clear/.test(b.fx || '') || b.tone === '白';
  return new THREE.MeshPhysicalMaterial({
    map: beadTexture(b), roughness: .12, metalness: 0, clearcoat: 1, clearcoatRoughness: .06,
    sheen: /sheen/.test(b.fx || '') ? 1 : 0, sheenColor: new THREE.Color('#9fc2ff'),
    transmission: opts.transmission && clear ? .55 : 0, thickness: .4, ior: 1.54,
    envMapIntensity: 1.2, transparent: !!opts.fade, opacity: opts.fade ? 0 : 1
  });
}
export function disposeTextures() { texCache.forEach(t => t.dispose()); texCache.clear(); }

/* ring radius for mixed diameters: solve sum 2·asin(d_i / 2R) = 2π, d_i = r_i + r_{i+1} + gap */
export function ringLayout(radii, gap = .006) {
  const n = radii.length; if (n < 3) return null;
  const d = radii.map((r, i) => r + radii[(i + 1) % n] + gap), f = R => d.reduce((a, x) => a + 2 * Math.asin(Math.min(1, x / (2 * R))), 0) - 2 * Math.PI;
  let lo = Math.max(...d) / 2 + 1e-6, hi = d.reduce((a, x) => a + x, 0); for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; f(m) > 0 ? lo = m : hi = m; }
  const R = (lo + hi) / 2, ang = []; let a = -Math.PI / 2;
  for (let i = 0; i < n; i++) { ang.push(a); a += 2 * Math.asin(Math.min(1, d[i] / (2 * R))); }
  return { R, ang };
}

export function disposeTree(o) {
  o.traverse(m => {
    if (m.geometry) m.geometry.dispose();
    if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach(mt => { for (const k in mt) { const v = mt[k]; if (v && v.isTexture) v.dispose(); } mt.dispose(); });
  });
}

/* the overlay shell: brand, close, live region; Esc, back button and focus handled the same way in both scenes */
export function shell({ cls, label, onClose }) {
  loadCss();
  const el = document.createElement('div'); el.className = 'scn ' + (cls || ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', label);
  el.innerHTML = `<canvas tabindex="0"></canvas><div class="top"><a class="brand" href="#home">OMGem!</a><button class="xb" aria-label="${label}">×</button></div><div class="live" role="status" aria-live="polite"></div>`;
  const back = document.activeElement; document.body.appendChild(el); document.documentElement.classList.add('scn-on');
  requestAnimationFrame(() => el.classList.add('in'));
  let closed = false, pushed = false;
  try { history.pushState({ scn: 1 }, ''); pushed = true; } catch (e) { }
  const pop = () => { if (!closed) done(true); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  addEventListener('popstate', pop); addEventListener('keydown', key);
  function done(fromPop) {
    if (closed) return; closed = true; removeEventListener('popstate', pop); removeEventListener('keydown', key);
    try { onClose?.(); } catch (error) { console.warn(error); } el.classList.remove('in'); document.documentElement.classList.remove('scn-on');
    setTimeout(() => el.remove(), 360); if (back && back.focus) try { back.focus(); } catch (e) { }
    if (!fromPop && pushed) try { history.back(); } catch (e) { }
  }
  function close() { done(false); }
  el.querySelector('.xb').onclick = close; el.querySelector('.brand').onclick = e => { e.preventDefault(); close(); location.hash = 'home'; };
  return { el, close, closeQuiet: () => { pushed = false; done(false); }, say: m => { el.querySelector('.live').textContent = m; }, get closed() { return closed; } };
}
