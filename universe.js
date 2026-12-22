// B · Crystal Universe. Every published bracelet of the community list is a planet coloured by its own beads.
// Tap a planet: it cracks along gold seams, the shards round into the bracelet's beads in their real order.
// Remix swaps one group of beads, Share runs the shop's own publish flow, and the new planet is born next to its source.
import { THREE, reduced, seeded, hash, ease, clamp, seg, lerp, webgl, makeRenderer, spriteTex, ringLayout, disposeTree, disposeTextures, shell } from './scene-kit.js';
import { crystalMaterial, shellParts, mineral, makeSky, haloSprite, orbit } from './planet-optics.js?v=7';
import { T } from './scenes-i18n.js?v=2';

const O = () => window.OMG;
const tr = (k, o) => T(O().lang, k, o);
const PAGE = 80;                 // planets rendered at once; "more" adds the next page
const posMemo = new Map();       // design id → position, so filtering never reshuffles the sky
let token = 0;

export function openUniverse(opts = {}) {
  const om = O(); if (!webgl()) { om.toast(tr('noGLu')); return; } // without WebGL the list simply stays
  const my = ++token, low = reduced();
  let ready = false;
  const S = shell({ cls: 'uni', label: tr('close'), onClose: stop });
  const el = S.el, canvas = el.querySelector('canvas');
  // Keep the browser from taking over the gesture. The orbit drag needs the
  // complete pointer stream on touch devices, including a drag against a limit.
  canvas.style.touchAction = 'none';
  const alive = () => my === token && !S.closed;
  el.insertAdjacentHTML('beforeend', `
    <div class="uhead"><div class="ttl">${tr('universe')}</div>
      <div class="vseg" role="group"><button data-a="list" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>${tr('list')}</button><button aria-pressed="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M3 15c3 3 15-3 18-8"/></svg>${tr('uni')}</button></div></div>
    <div class="uctl"><button data-a="zin" aria-label="${tr('zoomIn')}">+</button><button data-a="zout" aria-label="${tr('zoomOut')}">−</button><button data-a="reset" aria-label="${tr('reset')}">⟲</button><button data-a="prev" aria-label="${tr('prev')}">‹</button><button data-a="next" aria-label="${tr('next')}">›</button></div>
    <div class="focus" id="uFocus"></div><div id="uLbls"></div>`);
  const focusEl = el.querySelector('#uFocus'), lbls = el.querySelector('#uLbls'), uhead = el.querySelector('.uhead'), uctl = el.querySelector('.uctl');
  el.addEventListener('click', e => { if (e.target.closest('[data-a=list]')) S.close(); });

  let list = om.designs().filter(d => d.s.length >= 3);
  let renderer; try { renderer = makeRenderer(canvas); } catch (e) { S.close(); om.toast(tr('noGLu')); return; }

  const W = () => innerWidth, H = () => innerHeight;
  const cam = new THREE.PerspectiveCamera(55, W() / H(), .1, 600);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#100a29');
  const R0 = seeded(2026);
  // Keep the procedural sky as an immediate fallback, then swap in the
  // Blender Cycles + AgX cave render once its small mobile texture is ready.
  // This avoids a blank frame on slow connections while giving the universe
  // a depth-rich, physically lit backdrop in the normal path.
  const fallbackSky = makeSky(noise);
  scene.background = fallbackSky;
  const skyLoader = new THREE.TextureLoader();
  function fitSky(tex = scene.background) {
    if (!tex?.repeat || !tex?.image) return;
    const portrait = tex.image.height > tex.image.width * 1.1;
    tex.repeat.set(portrait ? 1 : Math.min(1, cam.aspect), portrait ? 1 : Math.min(1, 1 / cam.aspect));
  }
  const applySky = tex => {
    if (!alive()) { tex.dispose(); return; }
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy?.() || 1);
    tex.center.set(.5, .5);
    fitSky(tex);
    scene.background = tex;
    fallbackSky.dispose();
  };
  // Original Blender Cycles render (tools/render-universe-crystal-sky.py):
  // nebula + stars only, square so fitSky crops it without distortion.
  // Never use frames from the brief's reference videos here.
  const skyPaths = cam.aspect > 1.15
    ? ['./bg/universe-crystal-sky.webp', './bg/nasa-starmap.jpg']
    : ['./bg/universe-crystal-sky.webp', './bg/universe-real-starfield.webp'];
  let skyIndex = 0;
  const loadSky = () => {
    const src = skyPaths[skyIndex++];
    if (!src) return;
    skyLoader.load(src, applySky, undefined, loadSky);
  };
  loadSky();
  el.insertAdjacentHTML('beforeend', `<style>
    .scn.uni .top,.scn.uni .uhead,.scn.uni .uctl{transition:opacity .42s}
    .scn.uni.breaking .top:focus-within,.scn.uni.breaking .top:hover{opacity:1!important}
    .scn.uni .det,.scn.uni .rmx,.scn.uni .focus{isolation:isolate;text-shadow:0 2px 6px #160522}
    .scn.uni .det::before,.scn.uni .rmx::before,.scn.uni .focus:not(:empty)::before{content:"";position:absolute;inset:-65px -65px -80px;pointer-events:none;background:radial-gradient(ellipse at 50% 70%,#10052ecf 0%,#100725a0 40%,transparent 73%);z-index:-1}
    .scn.uni .focus .lnk{background:transparent;border-color:transparent;font-size:17px}
    .scn.uni .uhead .planet-search{max-width:min(63vw,246px);background:#100a295f;padding-block:6px;border-color:#ffffff30}
    .scn.uni .uhead .planet-search::placeholder{color:#d9ceffbf}
    .scn.uni .uctl button{background:#14043765;border-color:#ffffff40;box-shadow:none}
    .scn.uni .uctl{right:6px}
    .scn.uni .go,.scn.uni .gh{text-shadow:none}
    @media(min-width:900px){.scn.uni .rmx{width:412px;left:auto;right:26px;bottom:50%;transform:translateY(50%)}}
    @media(max-height:590px) and (max-width:899px){.scn.uni .det,.scn.uni .rmx{max-height:42%;overflow-y:auto}.scn.uni .det .ttl{font-size:27px}.scn.uni .det .mats{margin-bottom:5px}}
    .scn.uni .pl-lbl{position:absolute;left:0;top:0;z-index:1;pointer-events:none;white-space:nowrap;text-align:center;font:500 15px/1.25 "Jost","Noto Sans SC",sans-serif;color:#fbf6ff;text-shadow:0 1px 4px #100a29,0 0 12px #100a29}
    .scn.uni .pl-lbl small{display:block;font-size:14px;color:#e9d3a0}
    .scn.uni .pl-lbl.on{color:#ffe59e}
    .scn.uni .bead-tip{position:absolute;left:0;top:0;z-index:3;text-align:center;pointer-events:none;color:#fbf6ff;font:500 15px/1.35 "Jost","Noto Sans SC",sans-serif;text-shadow:0 2px 8px #100a29;transition:opacity .25s}
    .scn.uni .bead-tip b{display:block;font:italic 600 24px/1.1 "Cormorant Garamond","Noto Sans SC",Georgia,serif;margin-bottom:4px;text-wrap:balance}
    .scn.uni .bead-tip a{pointer-events:auto;display:inline-flex;align-items:center;min-height:44px;color:#ffe59e;text-underline-offset:3px}
    .scn.uni canvas.can{cursor:pointer}.scn.uni canvas.grab{cursor:grab}.scn.uni canvas.grab.can{cursor:pointer}.scn.uni canvas.grabbing{cursor:grabbing!important}
    @media(prefers-reduced-motion:reduce){.scn.uni .bead-tip{transition:none}.scn.uni .top,.scn.uni .uhead,.scn.uni .uctl{transition:none}}
  </style>`);
  scene.add(dots(low ? 900 : 2200, () => { const v = new THREE.Vector3(R0() - .5, R0() - .5, R0() - .5).normalize().multiplyScalar(60 + R0() * 200); return v; }, .5, '#ffffff', .85));
  scene.add(dots(500, () => new THREE.Vector3((R0() - .5) * 70, (R0() - .5) * 40, (R0() - .5) * 70), .16, '#ffe59e', .5, 'star'));
  // Three depth bands add real parallax over the NASA star map. The near
  // lavender dust moves more than the distant pinpoints during orbit drag.
  const depthDust = new THREE.Group();
  depthDust.add(dots(low ? 180 : 520, () => new THREE.Vector3((R0() - .5) * 34, (R0() - .5) * 22, 5 + R0() * 13), .22, '#9fd8ff', .22, 'star'));
  depthDust.add(dots(low ? 240 : 720, () => new THREE.Vector3((R0() - .5) * 76, (R0() - .5) * 44, -12 + R0() * 24), .12, '#b48cff', .28));
  depthDust.add(dots(low ? 120 : 360, () => new THREE.Vector3((R0() - .5) * 120, (R0() - .5) * 68, -54 + R0() * 14), .07, '#d7eaff', .38));
  scene.add(depthDust);

  /* ---------- planets ---------- */
  const world = new THREE.Group(); scene.add(world);
  let planets = [], shown = PAGE;
  function place(d, i) {
    if (posMemo.has(d.id)) return posMemo.get(d.id).clone();
    // Compose the first spread in camera space so even the phone viewport has nearby stars.
    const hero=[[.26,.51,17],[.66,.385,19],[.59,.738,22],[.76,.594,28],[.12,.33,26],[.36,.63,30],[.14,.782,33]];
    if (i<hero.length) {
      const [u,v,depth]=hero[i], f=Math.tan(cam.fov*Math.PI/360), z=depth*(cam.aspect>1 ? .77 : 1);
      const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(1.25-Math.PI/2,.4,0,'YXZ'));
      const pos=new THREE.Vector3((2*u-1)*f*cam.aspect*z,(1-2*v)*f*z,34-z).applyQuaternion(q);
      if (![...posMemo.values()].some(p=>p.distanceTo(pos)<3.2)) {posMemo.set(d.id,pos.clone());return pos;}
    }
    const r = seeded(hash(d.id)); let p, k = 0;
    do { const u = r() * 2 - 1, a = r() * Math.PI * 2, rad = 5 + Math.cbrt(r()) * (10 + Math.sqrt(list.length) * 2.2); p = new THREE.Vector3(Math.sqrt(1 - u * u) * Math.cos(a), u * .55, Math.sqrt(1 - u * u) * Math.sin(a)).multiplyScalar(rad); k++; }
    while (k < 40 && [...posMemo.values()].some(q => q.distanceTo(p) < 3.4));
    posMemo.set(d.id, p.clone()); return p;
  }
  function makePlanet(d, i) {
    const near = i < 24, r = .9 + Math.min(.6, Math.log1p(d.likes || 0) * .12);
    const tex = mineral(d.s,om.bead,near?320:112,noise,d.id);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r,near?64:28,near?44:18),crystalMaterial(tex));
    mesh.position.copy(place(d, i)); mesh.rotation.z = (hash(d.id) % 100) / 100 * .6 - .3; mesh.userData = { d, r };
    const g = new THREE.Group(); g.position.copy(mesh.position); world.add(mesh, g);
    const halo=haloSprite(mixHex(d.s),r*4.85,.54);g.add(halo);
    const ring=near&&(i<2||i%3===0)?orbit(r,hash(d.id)):null;
    if(ring)g.add(ring);
    return { d, mesh, g, halo, ring, r, fade: 1 };
  }
  let orbits;
  function build() {
    planets.forEach(pl => { pl.lbl?.remove(); world.remove(pl.mesh, pl.g); disposeTree(pl.mesh); disposeTree(pl.g); }); planets = [];
    list.slice(0, shown).forEach((d, i) => planets.push(makePlanet(d, i)));
    // Fine orbit arcs recede as the camera moves into the selected planet.
    const arcs=[];
    const near=planets.slice(0,12);
    near.forEach((p,i)=>{
      if(!i)return;
      const a=p.mesh.position,b=near[Math.floor((i-1)/2)].mesh.position;
      const c=a.clone().lerp(b,.5).add(new THREE.Vector3(.5,i%2?1.35:-1.35,-1.3));
      const points=new THREE.QuadraticBezierCurve3(a,c,b).getPoints(28);
      for(let j=1;j<points.length;j++)arcs.push(points[j-1],points[j]);
    });
    orbits=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(arcs),
      new THREE.LineBasicMaterial({color:'#d7c5ff',transparent:true,opacity:.18,depthWrite:false,blending:THREE.AdditiveBlending}));
    scene.add(orbits);
    say(tr('planets', { n: list.length }));
    if (!list.length) emptyUI();
    else if (list.length > shown) moreBtn(); else el.querySelector('#uMore')?.remove();
  }
  function appendPage() {
    const end = Math.min(list.length, shown + PAGE);
    for (let i = shown; i < end; i++) locate(list[i].id);
    shown = end;
    if (shown >= list.length) el.querySelector('#uMore')?.remove();
  }
  function locate(id) {
    const existing = planets.find(p => p.d.id === id);
    if (existing) return existing;
    const i = list.findIndex(d => d.id === id);
    if (i < 0) return null;
    const pl = makePlanet(list[i], i);
    planets.push(pl);
    return pl;
  }
  function moreBtn() { if (el.querySelector('#uMore')) return; el.insertAdjacentHTML('beforeend', `<button id="uMore" class="gh" style="position:absolute;left:14px;bottom:max(16px,env(safe-area-inset-bottom));z-index:3">+ ${PAGE}</button>`); el.querySelector('#uMore').onclick = () => { appendPage(); }; }
  function emptyUI() { focusEl.innerHTML = `<p class="sub" style="color:#fbf6ff">${tr('empty')}</p><div class="row" style="display:flex;gap:10px;justify-content:center"><button class="gh" data-a="clear">${tr('clear')}</button><button class="go" data-a="create">${tr('create')}</button></div>`; }

  /* ---------- camera: orbit a target, drag / pinch / wheel, inertia ---------- */
  const tgt = new THREE.Vector3(), tgtGo = new THREE.Vector3();
  const PH_MIN = .35, PH_MAX = 2.8;
  let th = .4, ph = 1.25, dist = 34, distGo = 34, vth = 0, vph = 0;
  let springTh = 0, springPh = 0, springVTh = 0, springVPh = 0;
  function resize() { renderer.setSize(W(), H(), false); cam.aspect = W() / H(); cam.fov = W() < H() ? 62 : 50; cam.updateProjectionMatrix();
    fitSky();
    if (ready&&opened&&['detail','remix'].includes(mode)) fitDetail();
  }
  resize(); addEventListener('resize', resize); const ro = new ResizeObserver(() => resize()); ro.observe(el);
  if (location.hostname === 'localhost') window.__uni = { cam, get mode() { return mode; }, get turn() { return { a: turnA, v: turnV, picked, c: ringG && ringCentre() }; }, get shards() { return shards; }, get draft() { return draft; }, get dist() { return dist; }, get focus() { return focus; }, get planets() { return planets; } };
  const ptrs = new Map(); let downAt = null, moved = 0, pinch0 = 0;
  // So the polar camera eases into a limit instead of hitting an invisible wall.
  function polarDragGain(dy) {
    const dph = -dy * .004;
    const outward = (ph <= PH_MIN + 1e-5 && dph < 0) || (ph >= PH_MAX - 1e-5 && dph > 0);
    if (outward) return .18;
    const edge = Math.min(ph - PH_MIN, PH_MAX - ph);
    const inward = (ph <= PH_MIN + .18 && dph > 0) || (ph >= PH_MAX - .18 && dph < 0);
    if (inward) return 1;
    return edge >= .18 ? 1 : .42 + .58 * clamp(edge / .18);
  }
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (mode === 'detail' && ptrs.size === 1) { turnV = 0; turnAt = performance.now(); canvas.classList.add('grabbing'); }
    if (ptrs.size === 1) {
      // Do not carry the previous release into a new finger drag.
      vth *= .25; vph *= .25;
      springTh = springPh = springVTh = springVPh = 0;
      downAt = { x: e.clientX, y: e.clientY, n: 1 }; moved = 0;
    } else {
      downAt && (downAt.n = 2); const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') hover(e.clientX, e.clientY); return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (mode === 'remix') moved += Math.abs(dx) + Math.abs(dy);
    if (mode === 'detail') { moved += Math.abs(dx) + Math.abs(dy); if (ptrs.size === 1 && moved >= 8) turnBy(e.clientX, e.clientY, dx, dy); return; }
    if (mode !== 'explore') return;
    if (ptrs.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      const gain = polarDragGain(dy), dragGain = .68 + .22 * gain;
      // Horizontal orbit has its own resistance so a one-way swipe follows the
      // finger with a weighted lag instead of snapping to the raw dx sample.
      const horizontalDamp = low ? .74 : .84;
      const dxEff = dx * dragGain * horizontalDamp, dyEff = dy * gain * .78;
      // The reference has a weighted camera. Filter high-DPI samples and
      // keep some lag between the finger and the orbit before releasing.
      vth = lerp(vth, -dxEff * .0042, low ? .34 : .38);
      vph = lerp(vph, -dyEff * .0032, .42);
      springTh = springPh = springVTh = springVPh = 0;
      th += vth; ph = clamp(ph + vph, PH_MIN, PH_MAX); hint(false);
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0 && d > 0) {
        const target = clamp(distGo * pinch0 / d, 4, 70);
        const outward = (distGo <= 4.001 && target < distGo) || (distGo >= 69.999 && target > distGo);
        distGo = lerp(distGo, target, outward ? .16 : .72);
      }
      pinch0 = d; moved = 99;
    }
  });
  const up = e => {
    const was = ptrs.has(e.pointerId); ptrs.delete(e.pointerId); if (!was || ptrs.size) return; canvas.classList.remove('grabbing');
    if (mode === 'detail' && performance.now() - turnAt > 90) turnV = 0; // held still before letting go: no fling
    if (downAt && downAt.n === 1 && moved < 8) tap(e.clientX, e.clientY);
    else if (mode === 'explore' && moved >= 8) {
      // A released one-way swipe has a short, damped counter-motion. This is
      // the small physical rebound visible in the reference interaction.
      const releaseTh = vth, releasePh = vph;
      vth = 0; vph = 0;
      const reverse = (v, gain, minimum) => Math.sign(-v || 1) * Math.max(Math.abs(v) * gain, minimum);
      springVTh = clamp(reverse(releaseTh, 2.2, .06), -.10, .10);
      springVPh = clamp(reverse(releasePh, 1.8, .045), -.075, .075);
    }
    downAt = null;   // 8 px: more is a drag, never an open
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); downAt = null; canvas.classList.remove('grabbing'); });
  canvas.addEventListener('pointerleave', () => { hot = null; canvas.classList.remove('can'); });
  el.addEventListener('wheel', e => { e.preventDefault(); if (mode === 'explore') distGo = clamp(distGo * Math.exp(e.deltaY * .0012), 4, 70); }, { passive: false });
  canvas.addEventListener('keydown', e => {
    if (mode === 'crack' && !e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); skipCrack(); return; }
    if (mode === 'detail' && shards.length && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); const n = shards.length; pick(picked < 0 ? 0 : (picked + (e.key === 'ArrowRight' ? 1 : n - 1)) % n); return; }
    if (mode !== 'explore') return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'Enter' && focus) { e.preventDefault(); crack(focus); }
  });
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function tap(x, y) {
    if (mode === 'crack') { skipCrack(); return; }
    if (!['explore','remix','detail'].includes(mode)) return;
    if (mode === 'detail') { const i = beadAt(x, y); pick(i === picked ? -1 : i); return; }
    if (mode === 'remix') {
      const i = beadAt(x, y);
      if(i<0)return;
      draft.src = draft.s[i];
      draft.to = null;
      renderRemix();
      say(om.bead(draft.src).name);
      return;
    }
    const pl = planetAt(x, y); if (!pl) return;
    setFocus(pl); crack(pl);   // the name and price are already on the planet, so one tap opens it
  }
  function aim(x, y) { const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, cam); }
  // A planet, its name, or a finger's width around it.
  function planetAt(x, y) {
    aim(x, y);
    const open = planets.filter(p => p.fade > .5), hit = ray.intersectObjects(open.map(p => p.mesh), false)[0];
    if (hit) return open.find(p => p.mesh === hit.object);
    return open.find(p => p.box && x > p.box.x - 8 && x < p.box.x + p.box.w + 8 && y > p.box.y - 6 && y < p.box.y + p.box.h + 6)
      || open.filter(p => p.scr && Math.hypot(p.scr.x - x, p.scr.y - y) < Math.max(26, p.scr.r + 6)).sort((a, b) => a.scr.z - b.scr.z)[0] || null;
  }
  // The final sphere exists in the vertex shader. Intersect its exact analytic
  // bounds, not the unrounded shell used as the base geometry.
  function beadAt(x, y) {
    aim(x, y);
    let i = -1, nearest = Infinity;
    const hit = new THREE.Vector3(), sphere = new THREE.Sphere();
    shards.forEach((b, index) => {
      b.m.getWorldPosition(sphere.center); sphere.radius = b.m.scale.x * .51;
      if (ray.ray.intersectSphere(sphere, hit)) { const d = hit.distanceToSquared(cam.position); if (d < nearest) { nearest = d; i = index; } }
    });
    return i;
  }
  let hot = null;
  function hover(x, y) {
    let can = false;
    if (mode === 'explore') { hot = planetAt(x, y); can = !!hot; }
    else { hot = null; if (mode === 'detail' || mode === 'remix') can = beadAt(x, y) >= 0; }
    canvas.classList.toggle('can', can);
  }
  let focus = null, mode = 'explore', hinted = false;
  function setFocus(pl, snap) {
    focus = pl; if (!pl) { focusEl.innerHTML = ''; return; }
    vth=vph=0; tgtGo.copy(pl.mesh.position); distGo = approach(pl.r,.375); if (snap || low) { tgt.copy(tgtGo); dist = distGo; }
    focusEl.innerHTML = `<div class="ttl">${om.esc(pl.d.name)}</div><button class="sub lnk" data-a="open" style="color:#ffe59e;text-decoration:none">${tr(matchMedia('(pointer:coarse)').matches ? 'tap' : 'tap')}</button>`;
    const meta = document.createElement('div');
    meta.className = 'planet-meta';
    meta.textContent = om.fmt(om.price(om.sized(pl.d.s)));
    focusEl.querySelector('.ttl').after(meta);
    new Set(pl.d.s).forEach(gemMap);
    say(pl.d.name + ' · ' + pl.d.author);
  }
  function step(k) { if (!planets.length) return; const i = focus ? planets.indexOf(focus) : (k > 0 ? -1 : 0); setFocus(planets[(i + k + planets.length) % planets.length]); }
  function hint(on) { if (on && !hinted) { focusEl.innerHTML = `<div class="sub" style="color:#fbf6ff">${tr('drag')}</div>`; } if (!on && !hinted) { hinted = true; if (!focus) focusEl.innerHTML = ''; } }
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || !alive()) return; const a = b.dataset.a;
    if (a === 'zin') distGo = clamp(distGo * .75, 4, 70); else if (a === 'zout') distGo = clamp(distGo / .75, 4, 70);
    else if (a === 'reset') { vth=vph=0; tgtGo.set(0, 0, 0); distGo = 34; th = .4; ph = 1.25; setFocus(null); }
    else if (a === 'prev') step(-1); else if (a === 'next') step(1);
    else if (a === 'open' && focus) crack(focus);
    else if (a === 'clear') { S.close(); document.querySelector('#inspoSeg button')?.click(); }
    else if (a === 'create') { S.closeQuiet(); location.hash = 'diy'; }
  });

  /* ---------- continuous planet → split geode → bracelet ---------- */
  let shards=[], ringG=null, opened=null, t0=0, ringInfo=null, fx=null, turnA=0, turnV=0, turnAt=0, rollT=0, picked=-1, turned=false;
  // Swatches and bracelet surfaces use the exact same SKU assets as the DIY grid.
  // Cache only images that have actually been seen on a bracelet.
  const gemMaps=new Map(), loader=new THREE.TextureLoader(), unavailable=new Set();
  function gemMap(id){
    if(gemMaps.has(id))return gemMaps.get(id);
    const b=om.bead(id);
    const texture=loader.load(b.img,tex=>{
      if(!alive()){tex.dispose();return;}
      tex.userData.loaded=true;
    },undefined,()=>{
      unavailable.add(id);
      if(alive()&&mode==='remix'){draft.to=null;renderRemix(tr('netFail'));}
    });
    gemMaps.set(id,texture);
    return texture;
  }
  function changeGem(x,id) {
    x.id=id;
    x.m.material.uniforms.beadTex.value=gemMap(id);
    x.m.material.uniforms.glow.value=0;
  }
  function candidates(id) {
    const source=om.bead(id);
    return source ? om.swaps(source.d).filter(v=>!unavailable.has(v)) : [];
  }
  function validRecipe(s,original){
    if(!Array.isArray(s)||s.length!==original.length)return false;
    const allowed=new Map();
    return s.every((id,i)=>{
      if(id===original[i])return true;
      if(!allowed.has(original[i]))allowed.set(original[i],candidates(original[i]));
      return allowed.get(original[i]).includes(id);
    });
  }
  const span = () => Math.min(1,cam.aspect)*Math.tan(cam.fov*Math.PI/360);
  const approach = (r,size) => r*Math.hypot(1,1/(size*span()));
  const ramp=(t,a,b)=>{ const x=seg(t,a,b); return x*x*(3-2*x); };
  // The full opening plays once per browser; after that it runs in a bit over two seconds. A tap finishes it.
  const CRACK=5.08, crackS=t=>(t-t0)/1000*rate;
  let rate=1;
  function skipCrack(){
    const now=performance.now(), s=crackS(now); if(mode!=='crack'||s*1000/rate<350)return;
    rate=Math.max(rate,(CRACK-s)/.4); t0=now-s*1000/rate;
  }
  function crack(pl) {
    if(mode!=='explore') return;
    mode='crack'; hot=null; canvas.classList.remove('can'); pl.mesh.scale.setScalar(1);
    let seen=false; try{seen=!!localStorage.getItem('omg_uni_seen');localStorage.setItem('omg_uni_seen','1');}catch(e){}
    rate=seen?2.2:1;
    opened={pl,d:{...pl.d,s:pl.d.s.slice()}};
    focusEl.innerHTML=seen||low?'':`<div class="sub" style="color:#fbf6ff">${tr('skipTap')}</div>`; uhead.inert=true;uhead.style.opacity='0';uctl.inert=true;uctl.style.opacity='0';uctl.style.pointerEvents='none';
    el.querySelector('#uMore')?.remove();
    el.querySelector('.top').style.opacity='.0';
    el.classList.add('breaking');
    const s=opened.d.s,n=s.length,c=pl.mesh.position,beadR=s.map(id=>(om.bead(id)?.d||10)*.02);
    ringInfo=ringLayout(beadR);
    ringG=new THREE.Group();ringG.position.copy(c);scene.add(ringG);
    vph=vth=0;
    cam.updateMatrixWorld();
    const view=new THREE.Quaternion().setFromRotationMatrix(cam.matrixWorld);
    const q0=pl.mesh.quaternion.clone();
    const origin=new THREE.Vector3(-.21,.26,1).normalize().applyQuaternion(view).applyQuaternion(q0.clone().invert());
    const parts=shellParts(n,pl.r,pl.d.id);
    // Map the shell sectors clockwise to the design, minimizing crossed trajectories.
    for(const part of parts){
      const p=part.center.clone().applyQuaternion(q0).applyQuaternion(view.clone().invert());
      part.angle=(Math.atan2(p.x,p.y)+Math.PI*2)%(Math.PI*2);
    }
    parts.sort((a,b)=>a.angle-b.angle);
    const rand=seeded(hash(pl.d.id));
    const maxR=Math.max(...beadR);
    const unit=pl.r*1.35/(ringInfo.R+maxR);
    const light=haloSprite('#9d83ff',pl.r*8,0),core=haloSprite('#f5edff',pl.r*2.7,0);
    light.position.set(0,0,-.8*pl.r).applyQuaternion(view);
    core.position.set(0,0,-.72*pl.r).applyQuaternion(view);
    const dust=dots(1250,()=>{
      const v=new THREE.Vector3().setFromSphericalCoords(pl.r*(.75+rand()*1.3),Math.acos(rand()*2-1),rand()*6.283);
      return v;
    },.014*pl.r,'#d7f0ff',0);
    dust.material.toneMapped=false;
    ringG.add(light,core,dust);
    fx={unit,view,q0,light,core,dust,startDist:dist,startTgt:tgt.clone(),maxR};
    shards=parts.map(({g,center,axis},i)=>{
      const material=crystalMaterial(pl.mesh.material.uniforms.mineralTex.value,center,gemMap(s[i]));
      material.uniforms.origin.value.copy(origin);
      const m=new THREE.Mesh(g,material);
      m.frustumCulled=false;
      m.position.copy(center).applyQuaternion(q0);m.quaternion.copy(q0);ringG.add(m);
      const a=ringInfo.ang[i];
      material.uniforms.tangent.value.set(-Math.sin(a),-Math.cos(a));
      const slot=new THREE.Vector3(Math.cos(a),-Math.sin(a),0).multiplyScalar(ringInfo.R*unit).applyQuaternion(view);
      const across=new THREE.Vector3(-Math.sin(a),-Math.cos(a),0).applyQuaternion(view);
      const swing=rand()-.5;
      const out=slot.clone().multiplyScalar(.92+rand()*.28)
        .addScaledVector(across,swing*pl.r*.36)
        .add(new THREE.Vector3(0,0,pl.r*(rand()-.5)*.8).applyQuaternion(view));
      return {id:s[i],m,axis:axis.clone().applyQuaternion(q0),start:m.position.clone(),slot,out,across,
        spin:new THREE.Vector3(rand()-.5,rand()-.5,rand()-.5).normalize(),twist:rand()*1.4+1.6,
        delay:rand()*.42, r:beadR[i],size:beadR[i]*unit*2, a, roll:rand()*6.283, rollV:(.75+rand()*.5)*(rand()<.5?-1:1)};
    });
    pl.mesh.visible=false;
    t0=performance.now();say(pl.d.name);
    if(low)t0-=6000;
  }

  function tickCrack(t) {
    const s=crackS(t),pl=opened.pl;
    const surge=ramp(s,.05,1.98), split=ramp(s,1.44,2.12), resolve=ramp(s,3.8,5.08);
    const unit=span();
    const {dia,offset}=detailFrame();
    const g=fx;
    // The following percentages are fractions of the shorter viewport side.
    const d0=lerp(g.startDist,approach(pl.r,.685),surge);
    const d1=lerp(d0,pl.r*1.35/(unit*.925),ramp(s,1.98,3.36));
    dist=lerp(d1,pl.r*1.35/(unit*dia),resolve);
    tgt.copy(g.startTgt).lerp(pl.mesh.position,ramp(s,0,.92));
    tgt.addScaledVector(offset.applyQuaternion(g.view),dist*Math.tan(cam.fov*Math.PI/360)*resolve);
    distGo=dist;tgtGo.copy(tgt);
    pl.hideG=s>=1.68;
    if(pl.ring) pl.ring.scale.setScalar(1-.46*ramp(s,1.18,1.7));
    planets.forEach(p=>{if(p!==pl)p.fade=Math.min(p.fade,1-ramp(s,.56,1.7))});
    g.light.material.opacity=.03+.41*ramp(s,1.36,3.22)-.21*resolve;
    g.core.material.opacity=.48*ramp(s,1.66,3.36)*(1-resolve);
    g.dust.material.opacity=.94*ramp(s,1.7,2.42)*(1-resolve);
    g.dust.scale.setScalar(lerp(.5,1.59,ramp(s,1.75,4.6)));
    g.dust.rotation.y=s*.18;
    shards.forEach((x,i)=>{
      const u=x.m.material.uniforms;
      u.wave.value=lerp(-.36,2.3,ramp(s,1.24,1.87));
      u.heat.value=.036*ramp(s,1.38,1.81)*(1-ramp(s,1.85,2.68));
      const push=ramp(s,1.73+x.delay*.19,2.87+x.delay*.24);
      const round=ramp(s,2.44+x.delay*.62,3.46+x.delay*.7);
      const settle=ramp(s,3.14+x.delay,4.33+x.delay);
      const kick=Math.sin(Math.PI*push);
      x.m.position.copy(x.start).lerp(x.out,push).addScaledVector(x.axis,pl.r*(.077*split+.115*kick))
        .addScaledVector(x.across,pl.r*.19*kick).lerp(x.slot,settle);
      u.morph.value=round;
      x.m.quaternion.setFromAxisAngle(x.spin,x.twist*push*(1-.18*settle)).multiply(g.q0);
      x.m.scale.setScalar(lerp(1-.24*push,x.size,round));
    });
    if(s>=CRACK) {
      mode='detail'; focusEl.innerHTML=''; canvas.classList.add('grab');el.classList.remove('breaking'); el.querySelector('.top').style.opacity='1';
      g.dust.visible=g.core.visible=false;
      detailUI();
    }
  }


  /* ---------- detail ---------- */
  let det = null;
  function detailUI() {
    const d = opened.d, mats = [...new Set(d.s.map(id => om.bead(id)?.name).filter(Boolean))].slice(0, 5).join(' · ');
    det?.remove(); det = document.createElement('div'); det.className = 'det';
    det.innerHTML = `<div class="kick">${tr('commDesign')}</div><div class="ttl">${om.esc(d.name)}</div><div class="sub">${om.esc(d.sample ? d.author : tr('by', { a: d.author }))}</div><div class="mats">${om.esc(mats)} · ${om.fmt(om.price(om.sized(d.s)))}</div>
      <div class="row"><button class="gh" data-d="try">${tr('tryOn')}</button><button class="go" data-d="copy">${om.esc(om.t('copyIt'))}</button><button class="gh" data-d="shop">${tr('shop')}</button></div>
      <button class="lnk" data-d="back" style="margin-top:6px;color:#fbf6ff">← ${tr('back')}</button>`;
    el.appendChild(det); requestAnimationFrame(() => det.classList.add('in')); det.querySelector('.go').focus();
    det.onclick = e => {
      const b = e.target.closest('[data-d]'); if (!b) return; const a = b.dataset.d;
      if (a === 'try') om.tryOn(d.s, d.name);
      else if (a === 'shop') shopUI(d);
      else if (a === 'copy') { if (om.copyDesign && om.copyDesign(d.id)) S.closeQuiet(); }
      else if (a === 'back') backToSky();
    };
  }
  function shopUI(d) {
    const s = om.sized(d.s), sh = document.createElement('div'); sh.className = 'sheet';
    sh.innerHTML = `<h3>${tr('shopH')}</h3><p style="margin:0 0 14px">${om.esc(d.name)} · ${om.esc(tr('shopP', { n: s.length, p: om.fmt(om.price(s)) }))}</p><div class="acts"><button class="lnk" data-c="x">${tr('back')}</button><button class="go" data-c="ok">${tr('addCart')}</button></div>`;
    el.appendChild(sh); requestAnimationFrame(() => sh.classList.add('in')); if (det) det.style.visibility = 'hidden';
    sh.onclick = e => { const c = e.target.closest('[data-c]'); if (!c) return; if (c.dataset.c === 'ok') om.cartAdd(s, d.id, d.name); sh.remove(); if (det) det.style.visibility = ''; };
  }
  function backToSky() {
    det?.remove(); det = null; rmx?.remove(); rmx = null; clearRing(); const pl = opened.pl; opened = null;
    pl.mesh.material.uniforms.alpha.value=1;pl.mesh.visible=true; pl.hideG = false;pl.ring?.scale.setScalar(1);uctl.inert=false; planets.forEach(p => p.fade = 1);
    uhead.inert = false; uhead.style.opacity = '1'; uctl.style.opacity = '1'; uctl.style.pointerEvents = ''; mode = 'explore'; setFocus(pl); if (list.length > shown) moreBtn();
  }
  function detailFrame() {
    const wide=W()>=900;
    const dia=wide ? Math.min(.60,(W()-490)/H()*.90) : Math.min(.78,Math.max(.35,(H()-362)/Math.min(W(),H())));
    const offset=wide?new THREE.Vector3(Math.min(228,W()*.23)*2/H(),0,0):new THREE.Vector3(0,-Math.min(.25,174/H()),0);
    return {dia,offset};
  }
  function fitDetail(){
    const {dia,offset}=detailFrame();
    distGo=opened.pl.r*1.35/(span()*dia);
    tgtGo.copy(opened.pl.mesh.position).addScaledVector(offset.applyQuaternion(fx.view),distGo*Math.tan(cam.fov*Math.PI/360));
  }
  function clearRing() {
    if(ringG){scene.remove(ringG);disposeTree(ringG);}
    ringG=null;shards=[];fx=null;swapAnim=null;turnA=turnV=rollT=0;picked=-1;tip.style.opacity='0';tip.innerHTML='';tipFor=null;canvas.classList.remove('grab','can');
  }

  /* ---------- remix: an independent draft, one group of identical beads swapped at a time ---------- */
  let rmx = null, draft = null;
  function startRemix(d, resume) {
    det?.remove(); det = null; mode = 'remix';
    draft = resume || { from: d.id, ver: d.at || 0, name: d.name, s: d.s.slice(), before: null, src: null, to: null };

    if(resume) {
      if(!validRecipe(resume.s,d.s)||!resume.s.includes(resume.src)||
          (resume.before && (!validRecipe(resume.before.s,d.s)||!resume.before.s.includes(resume.before.src)))){
        om.toast(tr('gone')); return startRemix(d);
      }
      draft.to=null;
      shards.forEach((x,i)=>changeGem(x,draft.s[i]));
    }
    if (!draft.src) { const u = unit(draft.s), seen = []; u.forEach(id => { if (!seen.includes(id)) seen.push(id); }); draft.src = seen[seen.length - 1]; }
    uhead.inert = false; uhead.style.opacity = '1'; uhead.querySelector('.ttl').textContent = tr('yourRemix'); uhead.querySelector('.vseg').style.visibility = 'hidden';
    rmx = document.createElement('div'); rmx.className = 'rmx'; el.appendChild(rmx); renderRemix();
  }
  function unit(s) { const n = s.length; for (let p = 1; p <= n / 2; p++) { if (n % p) continue; let ok = true; for (let i = 0; i < n && ok; i++) ok = s[i] === s[(i + p) % n]; if (ok) return s.slice(0, p); } return s; }
  function renderRemix(msg) {
    const src = om.bead(draft.src), count = draft.s.filter(id => id === draft.src).length;
    const pool=candidates(draft.src);
    const opts=pool.filter(id=>id!==draft.src);
    if(pool.includes(draft.src))opts.unshift(draft.src);
    if(!opts.includes(draft.to))draft.to=null;
    const lastStrip=rmx.querySelector('.sw');
    const keepStrip=lastStrip && lastStrip.dataset.group===draft.src;
    const previousOffset=keepStrip ? lastStrip.scrollLeft : 0;
    const to = draft.to && om.bead(draft.to);
    const after = to ? draft.s.map(id => id === draft.src ? draft.to : id) : null, dPrice = after ? om.price(after) - om.price(draft.s) : 0;
    rmx.innerHTML = `<div class="wrap2"><p class="name">${om.esc((to || src).name)} <small>${src.d} mm · ${om.esc(om.fmt((to||src).price))}</small></p>
      <div class="meta">${msg ? om.esc(msg) : to ? om.esc(tr('swapTo', { n: count, a: src.name, b: to.name })) + ' · ' + om.esc(tr('diff', { d: (dPrice >= 0 ? '+' : '−') + om.fmt(Math.abs(dPrice)) })) : om.esc(tr('pickGroup'))}</div>
      <div class="rack">
        <button data-r="left" class="rackstep" aria-label="${tr('prev')}">‹</button>
        <div class="sw" data-group="${om.esc(draft.src)}" role="group" aria-label="${tr('replace', { n: count })}">${opts.map((id,i)=>{
          const b=om.bead(id), label=om.esc(b.name+' · '+b.d+' mm · '+om.fmt(b.price));
          return `<button data-v="${om.esc(id)}" aria-pressed="${id===(draft.to||draft.src)}" aria-label="${label}" title="${label}"><img width="44" height="44" decoding="async" loading="${i<7?'eager':'lazy'}" src="${om.esc(b.img)}" alt=""></button>`;
        }).join('')}</div>
        <button data-r="right" class="rackstep" aria-label="${tr('next')}">›</button>
      </div>
      <div class="row" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:6px">
        ${draft.before ? `<button class="gh" data-r="undo">${tr('undo')}</button>` : ''}
        ${to ? `<button class="go" data-r="swap">${tr('replace', { n: count })}</button>` : `<button class="go" data-r="share" ${draft.before ? '' : 'disabled'}>${tr('share')} <svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg></button>`}
        <button class="lnk" data-r="back" style="color:#fbf6ff">${tr('back')}</button></div></div>`;
    const strip=rmx.querySelector('.sw');
    if(keepStrip){
      strip.replaceChildren(...lastStrip.children);
      for(const button of strip.children)button.setAttribute('aria-pressed',String(button.dataset.v===(draft.to||draft.src)));
      strip.scrollLeft=previousOffset;
    }
    strip.addEventListener('error',e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      unavailable.add(btn.dataset.v);
      btn.remove();
      if(btn.dataset.v===draft.to){draft.to=null;renderRemix(tr('netFail'));}
    },true);
    const left=rmx.querySelector('[data-r=left]'),right=rmx.querySelector('[data-r=right]');
    const sync=()=>{
      left.disabled=strip.scrollLeft<2;
      right.disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2;
    };
    strip.onscroll=sync;
    sync();
    strip.onwheel=e=>{
      if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();strip.scrollLeft+=e.deltaY;}
    };
    rmx.onclick=e=>{
      const sw=e.target.closest('[data-v]');
      if(sw){
        if(!candidates(draft.src).includes(sw.dataset.v))return;
        if(swapAnim)tickSwap(Infinity);
        draft.to=sw.dataset.v===draft.src?null:sw.dataset.v;
        if(draft.to)gemMap(draft.to);
        renderRemix();
        if(!e.detail)sw.focus({preventScroll:true});
        return;
      }
      const b=e.target.closest('[data-r]');if(!b)return;
      const a=b.dataset.r;
      if(a==='left'||a==='right'){
        strip.scrollBy({left:(a==='left'?-1:1)*strip.clientWidth*.85,behavior:low?'instant':'smooth'});
      }else if(a==='swap')doSwap();
      else if(a==='undo')undoSwap();
      else if(a==='share')share();
      else if(a==='back'){
        try{sessionStorage.removeItem('omg_remix');}catch{}
        uhead.querySelector('.vseg').style.visibility='';uhead.querySelector('.ttl').textContent=tr('universe');
        if(swapAnim)tickSwap(Infinity);
        shards.forEach((x,i)=>changeGem(x,opened.d.s[i]));
        uhead.inert=true;uhead.style.opacity='0';
        rmx.remove();rmx=null;mode='detail';detailUI();
      }
    };
    highlight();
  }
  function highlight() { shards.forEach((x, i) => { const on = draft && draft.s[i] === draft.src && !draft.to; x.m.material.uniforms.glow.value=on ? .095 : 0; }); }
  let swapAnim = null;
  function doSwap() {
    if(!draft.to||draft.to===draft.src||!candidates(draft.src).includes(draft.to))return;
    if (swapAnim) tickSwap(Infinity);
    // only beads of exactly this variant change; positions and every other bead stay where they are
    const idx = draft.s.map((id, i) => id === draft.src ? i : -1).filter(i => i >= 0), to = draft.to; if (!idx.length || !to) return;
    draft.before = { s: draft.s.slice(), src: draft.src };
    draft.s = draft.s.map(id => id === draft.src ? to : id); const n = idx.length;
    swapAnim = { t: performance.now(), idx, to }; draft.src = to; draft.to = null; if (low) tickSwap(Infinity);
    renderRemix(tr('updated', { n })); say(tr('updated', { n }));
  }
  function undoSwap() {
    if (swapAnim) tickSwap(Infinity);
    if (!draft.before) return; const b = draft.before; draft.s = b.s; draft.src = b.src; draft.before = null; draft.to = null;
    shards.forEach((x, i) => { changeGem(x,draft.s[i]); });
    renderRemix();
  }
  // On show: the strung bracelet turns slowly counter-clockwise and every bead rolls on the cord.
  // A finger turns it directly, a flick keeps it going, then it settles back to its own pace.
  const zAxis = new THREE.Vector3(), ctr = new THREE.Vector3();
  function ringCentre() { ctr.copy(ringG.position).project(cam); return { x: (ctr.x + 1) / 2 * W(), y: (1 - ctr.y) / 2 * H() }; }
  function turnBy(x, y, dx, dy) {
    if (!ringG) return; const c = ringCentre(), ax = x - dx - c.x, ay = y - dy - c.y, bx = x - c.x, by = y - c.y;
    // near the middle the angle is meaningless, so a minimum lever keeps the turn calm there
    const d = clamp(-(ax * by - ay * bx) / Math.max(ax * ax + ay * ay, 60 * 60), -.5, .5), now = performance.now();
    turnA += d; rollT += Math.abs(d) * 4; turned = true;
    turnV = lerp(turnV, clamp(d / Math.max(.008, (now - turnAt) / 1000), -9, 9), .4); turnAt = now;
  }
  function tickTurn(dt) {
    if (!fx || !shards.length) return;
    if (!ptrs.size) {
      const own = low || picked >= 0 ? 0 : .14;
      turnV = own + (turnV - own) * Math.exp(-dt * (low ? 12 : 2.2)); turnA += turnV * dt;
      rollT += dt * Math.min(6, Math.abs(turnV) / .14);
    }
    zAxis.set(0, 0, 1).applyQuaternion(fx.view);
    shards.forEach((x, i) => {
      x.pop = lerp(x.pop || 0, i === picked ? 1 : 0, low ? 1 : Math.min(1, dt * 9));
      x.m.position.copy(x.slot).multiplyScalar(1 + .06 * x.pop).applyAxisAngle(zAxis, turnA).addScaledVector(zAxis, x.size * .7 * x.pop);
      x.m.scale.setScalar(x.size * (1 + .24 * x.pop));
      const u = x.m.material.uniforms, a = x.a - turnA;
      u.tangent.value.set(-Math.sin(a), -Math.cos(a)); u.spin.value = x.roll + rollT * x.rollV;
    });
  }
  // The middle of the bracelet is free, so the bead's name, price and crystal page appear there.
  const tip = document.createElement('div'); tip.className = 'bead-tip'; tip.setAttribute('aria-live', 'polite'); tip.style.opacity = '0'; el.appendChild(tip);
  let tipFor = null;
  function pick(i) { picked = i; if (i >= 0) turned = true; }
  function tickTip() {
    const show = mode === 'detail' && ringG && det?.style.visibility !== 'hidden';
    const key = !show ? null : picked >= 0 ? shards[picked].id : turned ? null : 'hint';
    if (key !== tipFor) {
      tipFor = key; tip.style.opacity = key ? '1' : '0'; tip.style.visibility = key ? '' : 'hidden';
      if (key === 'hint') tip.textContent = tr('turnHint');
      else if (key) { const b = om.bead(key), url = om.crystalUrl?.(key); tip.innerHTML = `<b>${om.esc(b.name)}</b>${b.d} mm · ${om.fmt(b.price)}${url ? `<br><a href="${om.esc(url)}" target="_blank" rel="noopener">${tr('aboutStone')}</a>` : ''}`; }
    }
    if (!key) return; const c = ringCentre();
    // widest text that stays inside the beads
    const inner = 2 * ringInfo.R * fx.unit / (dist * Math.tan(cam.fov * Math.PI / 360)) * H() / 2;
    tip.style.width = Math.round(clamp(inner * .62, 120, 240)) + 'px'; tip.style.transform = `translate(${c.x}px,${c.y}px) translate(-50%,-50%)`;
  }
  function tickSwap(t) {
    if (!swapAnim) return; const s = (t - swapAnim.t) / 1000;
    swapAnim.idx.forEach((i, k) => { const x = shards[i]; if (!x) return; const kk = seg(s, k * .09, k * .09 + .35); const pulse = Math.sin(kk * Math.PI);
      x.m.scale.setScalar(x.size * (1 + pulse * .27));
      if (kk >= .5 && !x.swapped) { x.swapped = true; changeGem(x,swapAnim.to); }
      x.m.material.uniforms.glow.value=pulse*.46;
    });
    if (s > swapAnim.idx.length * .09 + .6) { shards.forEach(x => { x.swapped = false; x.m.material.uniforms.glow.value=0; }); swapAnim = null; if (mode === 'remix') highlight(); }
  }

  /* ---------- share: the shop's publish dialog; the new planet appears only after the server returns its id ---------- */
  function share() {
    const src = opened.d;
    if(!draft.before||!validRecipe(draft.s,src.s))return om.toast(tr('gone'));
    try { sessionStorage.setItem('omg_remix', JSON.stringify({ ...draft, at: Date.now() })); } catch (e) { }
    om.publish(draft.s, draft.from, tr('remixName', { n: src.name }).slice(0, 20), async id => {
      try { sessionStorage.removeItem('omg_remix'); } catch (e) { }
      if (!alive()) return;
      await om.reload(); if(!alive() || mode!=='remix')return; const nd = om.design(id);
      if (!nd) { om.toast(tr('gone')); return; }
      if (nd.st === 'hidden') { om.toast(om.t('hiddenNote')); return; }
      birth(nd);
    });
  }
  let born = null;
  function birth(nd) {
    if(swapAnim)tickSwap(Infinity);
    uhead.style.opacity='0'; uhead.inert=true;
    fx.light.visible=fx.core.visible=fx.dust.visible=true;
    el.classList.add('forming');
    const search=el.querySelector('.planet-search');
    if(search)search.value='';
    fx.light.material.color.set('#fa79df');
    fx.dust.material.color.set('#ffeaaa');
    mode = 'birth'; rmx?.remove(); rmx = null; uhead.querySelector('.vseg').style.visibility = ''; uhead.querySelector('.ttl').textContent = tr('universe');
    const src = opened.pl, center = src.mesh.position.clone().add(new THREE.Vector3(cam.aspect>1?6.8:3.55,cam.aspect>1?.75:3.55,-.25).applyQuaternion(fx.view));
    list = om.designs().filter(d => d.s.length >= 3); posMemo.set(nd.id, center.clone());
    const pl = makePlanet(nd, 0); pl.mesh.scale.setScalar(.01); pl.hideG = true; planets.push(pl);
    const curve = new THREE.QuadraticBezierCurve3(src.mesh.position.clone(), src.mesh.position.clone().lerp(center, .5).add(new THREE.Vector3(1.7,-.3,1.2).applyQuaternion(fx.view)), center.clone());
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(80)), new THREE.LineBasicMaterial({ color: '#ffe59e', transparent: true, opacity: .9 })); line.geometry.setDrawRange(0, 0); scene.add(line);
    const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex('star'), color: '#ffe59e', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); spark.scale.setScalar(1.4); spark.visible = false; scene.add(spark);
    // The same cells seal again. Reproject the new recipe on the original
    // tessellation so neighbouring edges meet exactly at the end of the shot.
    born={t:performance.now()-(low?5000:0),pl,src,center,curve,line,spark,nd,
      startDist:dist, startTgt:tgt.clone(), view:fx.view.clone()};
    pl.mesh.quaternion.copy(fx.q0);
    shards.forEach(x=>{
      x.from=x.m.position.clone(); x.fromQ=x.m.quaternion.clone();
      x.m.material.uniforms.mineralTex.value=pl.mesh.material.uniforms.mineralTex.value;
      x.m.material.uniforms.glow.value=0;
    });
  }

  function tickBirth(t){
    const b=born, s=(t-b.t)*.001, pos=b.src.mesh.position;
    const gather=ramp(s,.06,1.92), pull=ramp(s,1.92,3.53), seal=ramp(s,1.54,1.97);
    const ratio=b.pl.r/b.src.r;
    const turn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0).applyQuaternion(b.view),
      -.45*Math.sin(Math.PI*gather));
    ringG.position.copy(pos).lerp(b.center,gather);
    shards.forEach(x=>{
      const round=ramp(s,.41+x.delay*.32,1.37+x.delay*.34);
      const k=ramp(s,.72+x.delay*.28,1.93);
      x.m.position.copy(x.from).lerp(x.out,.7*Math.sin(Math.PI*gather))
        .applyQuaternion(turn).lerp(x.start.clone().multiplyScalar(ratio),k);
      x.m.quaternion.copy(x.fromQ).slerp(fx.q0,k);
      x.m.scale.setScalar(lerp(x.size,ratio,round));
      const uniforms=x.m.material.uniforms;
      uniforms.morph.value=1-round;
      uniforms.wave.value=2.35-2.7*seal;
      uniforms.heat.value=.1*Math.sin(Math.PI*gather);
      x.m.visible=s<1.94;
    });
    fx.light.material.opacity=.58*(1-pull);
    fx.core.material.opacity=.56*Math.sin(Math.PI*gather);
    fx.dust.material.opacity=.72*(1-pull);
    fx.dust.scale.setScalar(1.6-.9*gather);
    const midpoint=b.center.clone().lerp(pos,.5);
    const near=approach(b.pl.r,.61);
    const far=Math.max(10.9,3.96/span());
    distGo=dist=lerp(lerp(b.startDist,near,ramp(s,.05,1.78)),far,pull);
    tgt.copy(b.startTgt).lerp(pos,ramp(s,0,.68)).addScaledVector(b.center.clone().sub(pos),gather).lerp(midpoint,pull);
    tgtGo.copy(tgt);
    b.pl.mesh.scale.setScalar(1);
    b.pl.hideG=s<1.94;
    b.pl.mesh.quaternion.copy(fx.q0);
    b.src.hideG=s<2.44;
    b.src.ring?.scale.setScalar(1);
    b.src.mesh.material.uniforms.alpha.value=ramp(s,2.44,2.97);
    planets.forEach(p=>{p.fade=p===b.pl?+(s>=1.94):p===b.src?1:ramp(s,2.95,3.65)*.25;});
    const trail=ramp(s,2.83,4.03);
    b.line.geometry.setDrawRange(0,Math.floor(trail*81));
    b.spark.visible=trail>0 && trail<1; b.spark.position.copy(b.curve.getPoint(trail));
    b.pl.mesh.material.uniforms.heat.value=.25*Math.exp(-65*(s-4.03)**2);
    uhead.style.opacity=String(pull);
    if(s>4.35){b.done=true;clearRing();liveUI(b);}
  }
  function liveUI(b) {
    const src = opened.d, link = location.origin + location.pathname + '?u=' + encodeURIComponent(b.nd.id) + '#inspo';
    focusEl.innerHTML = `<div class="ttl">${tr('live')}</div><div class="sub">${om.esc(src.author && !src.sample ? tr('inspired', { a: src.author, n: src.name }) : tr('inspiredNoA', { n: src.name }))}</div>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:12px"><button class="go" data-l="view">${tr('view')}</button><button class="gh" data-l="copy">${tr('copy')}</button><button class="gh" data-l="more">${tr('explore2')}</button></div>`;
    lblFor = [[b.src, src.author, false], [b.pl, tr('you'), true]]; say(tr('live'));
    focusEl.onclick = e => { const c = e.target.closest('[data-l]'); if (!c) return;
      if (c.dataset.l === 'copy') { navigator.clipboard?.writeText(link).then(() => om.toast(tr('copied')), () => prompt('', link)); }
      else if (c.dataset.l === 'view') { focusEl.onclick = null; finishBirth(); opened = { pl: b.pl, d: b.nd }; crackNow(b.pl); }
      else { focusEl.onclick = null; finishBirth(); setFocus(b.pl); } };
  }
  function finishBirth() { if (!born) return; el.classList.remove('forming'); uctl.inert=false; scene.remove(born.line, born.spark); disposeTree(born.line);disposeTree(born.spark); born = null; lblFor = null; mode = 'explore'; opened = null; uctl.style.opacity = '1'; uctl.style.pointerEvents = ''; uhead.inert = false; uhead.style.opacity = '1'; planets.forEach(p => p.fade = 1); }
  function crackNow(pl) { mode = 'explore'; crack(pl); }

  /* ---------- labels and live text ---------- */
  let lblFor = null;
  // Name and price under every planet in view, the nearest first; a name that would cover another one waits.
  const v3 = new THREE.Vector3(), NAMED = 24;
  function names() {
    const on = mode === 'explore' && !lblFor, taken = [], f = Math.tan(cam.fov * Math.PI / 360);
    planets.forEach(p => {
      p.box = p.scr = null; if (!on) return;
      const z = p.mesh.position.distanceTo(cam.position); v3.copy(p.mesh.position).project(cam); if (v3.z > 1) return;
      p.scr = { x: (v3.x + 1) / 2 * W(), y: (1 - v3.y) / 2 * H(), r: p.r / (z * f) * H() / 2, z };
    });
    const near = on ? planets.filter(p => p.scr && p !== focus && p.fade > .5).sort((a, b) => a.scr.z - b.scr.z).slice(0, NAMED) : [];
    const floor = H() - (focus ? 190 : 84), ur = on ? uctl.getBoundingClientRect() : null, er = on ? el.getBoundingClientRect() : null;
    const keep = on ? { x: ur.left - er.left - 6, y: ur.top - er.top - 6, h: ur.height + 12 } : null;   // the zoom buttons
    near.forEach(p => {
      if (!p.lbl) {
        p.lbl = document.createElement('div'); p.lbl.className = 'pl-lbl'; p.lbl.setAttribute('aria-hidden', 'true');
        p.lbl.innerHTML = `${om.esc(p.d.name)}<small>${om.fmt(om.price(om.sized(p.d.s)))}</small>`; el.insertBefore(p.lbl, lbls); p.lw = p.lbl.offsetWidth; p.lh = p.lbl.offsetHeight;
      }
      const b = { x: p.scr.x - p.lw / 2, y: p.scr.y + p.scr.r + 10, w: p.lw, h: p.lh };
      if (b.y < keep.y + keep.h && b.y + b.h > keep.y && b.x + b.w > keep.x) { if (b.x + b.w - keep.x > 30 || p.scr.x > keep.x) return; b.x = keep.x - b.w; }
      if (b.x < 4 || b.x + b.w > W() - 4 || b.y < 60 || b.y + b.h > floor) return;
      if (taken.some(o => b.x < o.x + o.w + 6 && b.x + b.w + 6 > o.x && b.y < o.y + o.h + 2 && b.y + b.h + 2 > o.y)) return;
      taken.push(b); p.box = b;
      p.lbl.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px)`;
      p.lbl.style.opacity = (clamp(1.25 - (p.scr.z - 12) / 46, .5, 1) * (focus ? .6 : 1)).toFixed(2);
      p.lbl.classList.toggle('on', p === hot);
    });
    planets.forEach(p => { if (p.lbl) p.lbl.style.display = p.box ? '' : 'none'; });
  }
  function labels() {
    const want = lblFor || (focus && mode === 'explore' ? [[focus, focus.d.author, focus.d.mine]] : []);
    lbls.innerHTML = want.map(([pl, txt, me]) => { const v = pl.mesh.position.clone(); v.y -= pl.r * 1.25; v.project(cam); if (v.z > 1) return ''; return `<div class="lbl${me ? ' me' : ''}" style="left:${(v.x + 1) / 2 * W()}px;top:${(1 - v.y) / 2 * H() + 8}px">${om.esc(txt)}</div>`; }).join('');
  }
  function say(m) { S.say(m); }

  /* ---------- loop ---------- */
  let raf = 0, last = performance.now(), paused = false;
  let hiddenAt=0;
  const onVis = () => {
    paused=document.hidden; cancelAnimationFrame(raf);
    if(paused){hiddenAt=performance.now();return;}
    last=performance.now();
    const delta=hiddenAt?last-hiddenAt:0;
    if(t0)t0+=delta;
    if(born)born.t+=delta;
    if(swapAnim)swapAnim.t+=delta;
    hiddenAt=0;loop();
  }; document.addEventListener('visibilitychange', onVis);
  function loop() {
    if (!alive() || paused) return; raf = requestAnimationFrame(loop);
    const t = performance.now(), dt = Math.min(.05, (t - last) / 1000); last = t;
    if (mode === 'explore' && !ptrs.size) {
      th += vth; ph = clamp(ph + vph, PH_MIN, PH_MAX);
      // Frame-rate independent friction gives the same resistance on 60 Hz,
      // 90 Hz and throttled mobile screens.
      const decay = Math.exp(-dt * (low ? 24 : 10.5));
      vth *= decay; vph *= decay;
      if (Math.abs(vth) < .00002) vth = 0;
      if (Math.abs(vph) < .00002) vph = 0;
      const springDamp = low ? 24 : 8.5;
      springVTh += (-springTh * 34 - springVTh * springDamp) * dt;
      springVPh += (-springPh * 34 - springVPh * springDamp) * dt;
      springTh = clamp(springTh + springVTh * dt, -.16, .16);
      springPh = clamp(springPh + springVPh * dt, -.12, .12);
    }
    tgt.lerp(tgtGo, low ? 1 : Math.min(1, dt * 5)); dist = lerp(dist, distGo, low ? 1 : Math.min(1, dt * 4.5));
    const drawTh = th + springTh, drawPh = clamp(ph + springPh, PH_MIN - .08, PH_MAX + .08);
    cam.position.set(Math.sin(drawPh) * Math.sin(drawTh), Math.cos(drawPh), Math.sin(drawPh) * Math.cos(drawTh)).multiplyScalar(dist).add(tgt); cam.lookAt(tgt);
    const parX = Math.sin(drawTh), parY = Math.cos(drawPh);
    depthDust.children[0].position.set(parX * .28, parY * .18, 0);
    depthDust.children[1].position.set(parX * .12, parY * .08, 0);
    depthDust.children[2].position.set(parX * .04, parY * .03, 0);
    if (mode === 'explore') { // a planet between the camera and the focused one steps out of the way
      const fwd = tgt.clone().sub(cam.position).normalize();
      planets.forEach(p => { let f = 1; if (focus && p !== focus) { const v = p.mesh.position.clone().sub(cam.position), dc = v.length(); if (dc < dist - focus.r && v.normalize().dot(fwd) > Math.cos(Math.atan((p.r + focus.r) / dc) + .05)) f = 0; } p.fade = lerp(p.fade, f, low ? 1 : Math.min(1, dt * 6)); });
    }
    if (mode === 'crack') {
      tickCrack(t);
      cam.position.set(Math.sin(ph)*Math.sin(th),Math.cos(ph),Math.sin(ph)*Math.cos(th)).multiplyScalar(dist).add(tgt);
      cam.lookAt(tgt);
    }
    if (mode==='remix'||mode==='detail') tickSwap(t);
    if (mode==='detail') tickTurn(dt);
    if(mode==='birth'&&!born.done){
      tickBirth(t);
      cam.position.set(Math.sin(ph)*Math.sin(th),Math.cos(ph),Math.sin(ph)*Math.cos(th)).multiplyScalar(dist).add(tgt);
      cam.lookAt(tgt);
    }
    orbits.visible=mode==='explore';orbits.material.opacity=focus ? .045 : .14;
    const yaw=cam.rotation.y;
    scene.background.offset.x=.06*Math.sin(yaw)*(1-scene.background.repeat.x);
    planets.forEach((p,i)=>{
      if((!opened||opened.pl!==p)&&(!born||born.pl!==p||born.done)) p.mesh.rotation.y+=dt*(low?0:.092);
      if (p.ring) {
        p.ring.quaternion.copy(cam.quaternion);
        p.ring.rotateZ((i%2?.34:-.31)+(low?0:.07*Math.sin(t*.00022)));
        p.ring.rotateX(1.30);
      }
      const active=opened&&p===opened.pl;
      const f=p.fade*(focus&&mode==='explore'&&focus!==p ? .51 : 1);
      if (!active||mode!=='birth')p.mesh.material.uniforms.alpha.value=f;
      p.mesh.material.depthWrite=p.mesh.material.uniforms.alpha.value>.94;
      p.mesh.visible=f>.02&&(!active||mode==='birth'&&p.mesh.material.uniforms.alpha.value>.02);
      p.g.visible=!p.hideG&&f>.02;
      p.lift=lerp(p.lift||0,p===hot&&mode==='explore'?1:0,low?1:Math.min(1,dt*9));
      if(!active){p.mesh.scale.setScalar(1+.09*p.lift);}
      p.halo.material.opacity=(.30+.34*p.lift)*f;
      if(p.ring) p.ring.children.forEach((o,j)=>o.material.opacity=f*[.72,.38,.53][j]*(active&&mode==='crack'?1-ramp(crackS(t),1.1,1.65):1));
    });
    if(shards.length){
      for(const x of shards){
        const u=x.m.material.uniforms;
        u.hasPhoto.value=u.beadTex.value.userData.loaded?1:0;
      }
    }
    renderer.render(scene, cam); names(); labels(); tickTip();
  }

  /* ---------- open: cards lift off the list and gather into planets ---------- */
  ready = true;
  build();
  if (list.length > 1) {
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'planet-search';
    search.placeholder = ({zh:'查找作品或作者', de:'Design oder Name', fr:'Création ou auteur', es:'Diseño o autor', it:'Design o autore', ja:'作品名・作者名', ko:'작품 또는 작가', pt:'Design ou autor'})[om.lang] || 'Find a design or creator';
    search.setAttribute('aria-label', search.placeholder);
    uhead.appendChild(search);
    search.oninput = () => {
      const q = search.value.trim().toLowerCase();
      const d = q && list.find(d => (d.name + ' ' + d.author).toLowerCase().includes(q));
      if (d) setFocus(locate(d.id));
      else { setFocus(null); focusEl.textContent = q ? tr('empty') : tr('drag'); }
    };
    search.onkeydown = e => {
      if (e.key === 'Enter' && focus) { search.blur(); crack(focus); }
    };
  }
  if (!opts.focus && list.length === 1) setFocus(planets[0], true);
  if (opts.focus) { const pl = locate(opts.focus); if (pl) setFocus(pl, true); else om.toast(tr('gone')); }
  else if (list.length > 1) hint(true);
  if (!low && opts.cards && opts.cards.length) lift(opts.cards);
  // a remix kept across a sign-in comes back as it was (only one started in the last 20 minutes)
  if (opts.resume) try {
    const r = JSON.parse(sessionStorage.getItem('omg_remix') || 'null'); sessionStorage.removeItem('omg_remix');
    const pl = r && Date.now() - (r.at || 0) < 20 * 60e3 && locate(r.from);
    if (pl) { setFocus(pl, true); crack(pl); t0 -= 6000; const wait = () => { if (!alive()) return; if (mode !== 'detail') return requestAnimationFrame(wait); startRemix(opened.d, { ...r, before: r.before || null }); }; wait(); }
  } catch (e) { }
  canvas.focus({ preventScroll: true });
  loop();

  function lift(cards) {
    // each visible card's thumbnail floats from where it was and shrinks into its planet
    cam.position.set(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)).multiplyScalar(dist); cam.lookAt(tgt); cam.updateMatrixWorld();
    cards.forEach(({ id, rect, html }) => {
      const pl = planets.find(p => p.d.id === id); if (!pl) return; const v = pl.mesh.position.clone().project(cam);
      const g = document.createElement('div'); g.innerHTML = html; g.style.cssText = `position:absolute;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;z-index:2;pointer-events:none;transition:transform .9s cubic-bezier(.6,.05,.3,1),opacity .9s ease,border-radius .9s;border-radius:16px;overflow:hidden`;
      el.appendChild(g); const dx = (v.x + 1) / 2 * W() - (rect.left + rect.width / 2), dy = (1 - v.y) / 2 * H() - (rect.top + rect.height / 2);
      requestAnimationFrame(() => requestAnimationFrame(() => { g.style.transform = `translate(${dx}px,${dy}px) scale(.12)`; g.style.opacity = '0'; g.style.borderRadius = '50%'; }));
      setTimeout(() => g.remove(), 1000);
    });
  }

  function stop() {
    token++; if (!ready) return; cancelAnimationFrame(raf); removeEventListener('resize', resize); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
    try { disposeTree(scene);scene.background.dispose();planets.forEach(p=>p.mesh.material.uniforms.mineralTex.value.dispose());gemMaps.forEach(t=>t.dispose()); disposeTextures(); renderer.dispose(); renderer.forceContextLoss(); } catch (e) { }
  }

  function hex(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mixHex(s) { const a = [0, 0, 0]; s.forEach(id => { const c = hex(om.bead(id)?.c?.[1] || '#cccccc'); a[0] += c[0]; a[1] += c[1]; a[2] += c[2]; }); return new THREE.Color(`rgb(${a.map(v => Math.round(v / s.length)).join(',')})`); }
  function noise(r) {
    const N = 64, g = Array.from({ length: N * N }, () => r() * 2 - 1), sm = t => t * t * (3 - 2 * t);
    return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, at = (a, b) => g[((b % N + N) % N) * N + ((a % N + N) % N)];
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1), u = sm(xf), v = sm(yf); return lerp(lerp(a, b, u), lerp(c, d, u), v); };
  }
  function dots(n, at, size, color, op, kind) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = at(i); a.set([v.x, v.y, v.z], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ size, color, map: spriteTex(kind), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  }
}
