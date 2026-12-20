// B · Crystal Universe. Every published bracelet of the community list is a planet coloured by its own beads.
// Tap a planet: it cracks along gold seams, the shards round into the bracelet's beads in their real order.
// Remix swaps one group of beads, Share runs the shop's own publish flow, and the new planet is born next to its source.
import { THREE, reduced, seeded, hash, ease, clamp, seg, lerp, webgl, makeRenderer, envFrom, spriteTex, beadMaterial, beadTexture, ringLayout, disposeTree, disposeTextures, shell } from './scene-kit.js';
import { T } from './scenes-i18n.js';

const O = () => window.OMG;
const tr = (k, o) => T(O().lang, k, o);
const PAGE = 80;                 // planets rendered at once; "more" adds the next page
const posMemo = new Map();       // design id → position, so filtering never reshuffles the sky
let token = 0;

export function openUniverse(opts = {}) {
  const om = O(); if (!webgl()) { om.toast(tr('noGLu')); return; } // without WebGL the list simply stays
  const my = ++token, low = reduced();
  const S = shell({ cls: 'uni', label: tr('close'), onClose: stop });
  const el = S.el, canvas = el.querySelector('canvas');
  const alive = () => my === token && !S.closed;
  el.insertAdjacentHTML('beforeend', `
    <div class="uhead"><div class="ttl">${tr('universe')}</div>
      <div class="vseg" role="group"><button data-a="list" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>${tr('list')}</button><button aria-pressed="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M3 15c3 3 15-3 18-8"/></svg>${tr('uni')}</button></div></div>
    <div class="uctl"><button data-a="zin" aria-label="${tr('zoomIn')}">+</button><button data-a="zout" aria-label="${tr('zoomOut')}">−</button><button data-a="reset" aria-label="${tr('reset')}">⟲</button><button data-a="prev" aria-label="${tr('prev')}">‹</button><button data-a="next" aria-label="${tr('next')}">›</button></div>
    <div class="focus" id="uFocus"></div><div id="uLbls"></div>`);
  const focusEl = el.querySelector('#uFocus'), lbls = el.querySelector('#uLbls'), uhead = el.querySelector('.uhead'), uctl = el.querySelector('.uctl');
  el.addEventListener('click', e => { if (e.target.closest('[data-a=list]')) S.close(); });

  let list = om.designs().filter(d => d.s.length >= 3);
  let renderer; try { renderer = makeRenderer(canvas); } catch (e) { S.close(); return; }

  const W = () => el.clientWidth, H = () => el.clientHeight;
  const cam = new THREE.PerspectiveCamera(55, W() / H(), .1, 600);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#100a29');
  scene.environment = envFrom(renderer, [[0, '#1b1046'], [.5, '#4a2a8a'], [1, '#0b0620']], [[150, 90, 80, 'rgba(200,170,255,.7)'], [400, 140, 60, 'rgba(120,200,255,.4)']]);
  scene.add(new THREE.AmbientLight('#8a7ad0', .9));
  const sunL = new THREE.DirectionalLight('#fff1dc', 2.6); sunL.position.set(-6, 8, 10); scene.add(sunL);
  const R0 = seeded(2026);
  // deep sky: nebula shell and star dust (decoration only, never pickable)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ map: nebulaTex(), side: THREE.BackSide, depthWrite: false, fog: false })); scene.add(sky);
  scene.add(dots(low ? 900 : 2200, () => { const v = new THREE.Vector3(R0() - .5, R0() - .5, R0() - .5).normalize().multiplyScalar(60 + R0() * 200); return v; }, .5, '#ffffff', .85));
  scene.add(dots(500, () => new THREE.Vector3((R0() - .5) * 70, (R0() - .5) * 40, (R0() - .5) * 70), .16, '#ffe59e', .5, 'star'));

  /* ---------- planets ---------- */
  const world = new THREE.Group(); scene.add(world);
  let planets = [], shown = PAGE;
  function place(d, i) {
    if (posMemo.has(d.id)) return posMemo.get(d.id).clone();
    const r = seeded(hash(d.id)); let p, k = 0;
    do { const u = r() * 2 - 1, a = r() * Math.PI * 2, rad = 5 + Math.cbrt(r()) * (10 + Math.sqrt(list.length) * 2.2); p = new THREE.Vector3(Math.sqrt(1 - u * u) * Math.cos(a), u * .55, Math.sqrt(1 - u * u) * Math.sin(a)).multiplyScalar(rad); k++; }
    while (k < 40 && [...posMemo.values()].some(q => q.distanceTo(p) < 3.4));
    posMemo.set(d.id, p.clone()); return p;
  }
  function makePlanet(d, i) {
    const near = i < 24, r = .9 + Math.min(.6, Math.log1p(d.likes || 0) * .12);
    const tex = planetTex(d.s, near ? 256 : 96);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, near ? 48 : 20, near ? 32 : 14), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: .22, roughness: .55, metalness: .05, transparent: true, opacity: 1 }));
    mesh.position.copy(place(d, i)); mesh.rotation.z = (hash(d.id) % 100) / 100 * .6 - .3; mesh.userData = { d, r };
    const g = new THREE.Group(); g.position.copy(mesh.position); world.add(mesh, g);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex(), color: mixHex(d.s), transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(r * 4.2); g.add(halo);
    let ring = null;
    if (near && !low) { ring = ringDots(r, hash(d.id)); g.add(ring); }
    return { d, mesh, g, halo, ring, r, fade: 1 };
  }
  function build() {
    planets.forEach(pl => { world.remove(pl.mesh, pl.g); disposeTree(pl.mesh); disposeTree(pl.g); }); planets = [];
    list.slice(0, shown).forEach((d, i) => planets.push(makePlanet(d, i)));
    say(tr('planets', { n: list.length }));
    if (!list.length) emptyUI();
    else if (list.length > shown) moreBtn(); else el.querySelector('#uMore')?.remove();
  }
  function moreBtn() { if (el.querySelector('#uMore')) return; el.insertAdjacentHTML('beforeend', `<button id="uMore" class="gh" style="position:absolute;left:14px;bottom:max(16px,env(safe-area-inset-bottom));z-index:3">+ ${PAGE}</button>`); el.querySelector('#uMore').onclick = () => { shown += PAGE; build(); }; }
  function emptyUI() { focusEl.innerHTML = `<p class="sub" style="color:#fbf6ff">${tr('empty')}</p><div class="row" style="display:flex;gap:10px;justify-content:center"><button class="gh" data-a="clear">${tr('clear')}</button><button class="go" data-a="create">${tr('create')}</button></div>`; }

  /* ---------- camera: orbit a target, drag / pinch / wheel, inertia ---------- */
  const tgt = new THREE.Vector3(), tgtGo = new THREE.Vector3(); let th = .4, ph = 1.25, dist = 34, distGo = 34, vth = 0, vph = 0;
  function resize() { renderer.setSize(W(), H(), false); cam.aspect = W() / H(); cam.fov = W() < H() ? 62 : 50; cam.updateProjectionMatrix(); }
  resize(); addEventListener('resize', resize); const ro = new ResizeObserver(() => resize()); ro.observe(el);
  if (location.hostname === 'localhost') window.__uni = { cam, get draft() { return draft; }, get dist() { return dist; }, get focus() { return focus; }, get planets() { return planets; } };
  const ptrs = new Map(); let downAt = null, moved = 0, pinch0 = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 1) { downAt = { x: e.clientX, y: e.clientY, n: 1 }; moved = 0; } else { downAt && (downAt.n = 2); const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } });
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (mode !== 'explore') return;
    if (ptrs.size === 1) { moved += Math.abs(dx) + Math.abs(dy); vth = -dx * .005; vph = -dy * .004; th += vth; ph = clamp(ph + vph, .35, 2.8); hint(false); }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) distGo = clamp(distGo * pinch0 / d, 4, 70); pinch0 = d; moved = 99; }
  });
  const up = e => {
    const was = ptrs.has(e.pointerId); ptrs.delete(e.pointerId); if (!was || ptrs.size) return;
    if (downAt && downAt.n === 1 && moved < 8) tap(e.clientX, e.clientY); downAt = null;   // 8 px: more is a drag, never an open
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); downAt = null; });
  el.addEventListener('wheel', e => { e.preventDefault(); if (mode === 'explore') distGo = clamp(distGo * Math.exp(e.deltaY * .0012), 4, 70); }, { passive: false });
  canvas.addEventListener('keydown', e => {
    if (mode !== 'explore') return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'Enter' && focus) { e.preventDefault(); crack(focus); }
  });
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function tap(x, y) {
    if (mode !== 'explore') return; const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, cam); const hit = ray.intersectObjects(planets.filter(p => p.fade > .5).map(p => p.mesh), false)[0];
    if (!hit) return; const pl = planets.find(p => p.mesh === hit.object);
    if (pl === focus && arrived()) crack(pl); else setFocus(pl);      // first tap focuses, the next one opens
  }
  let focus = null, mode = 'explore', hinted = false;
  const arrived = () => focus && tgt.distanceTo(focus.mesh.position) < .3;
  function setFocus(pl, snap) {
    focus = pl; if (!pl) { focusEl.innerHTML = ''; return; }
    tgtGo.copy(pl.mesh.position); distGo = pl.r * (W() < H() ? 12 : 9); if (snap || low) { tgt.copy(tgtGo); dist = distGo; }
    focusEl.innerHTML = `<div class="ttl">${om.esc(pl.d.name)}</div><button class="sub lnk" data-a="open" style="color:#ffe59e;text-decoration:none">${tr(matchMedia('(pointer:coarse)').matches ? 'tap' : 'tap')}</button>`;
    say(pl.d.name + ' · ' + pl.d.author);
  }
  function step(k) { if (!planets.length) return; const i = focus ? planets.indexOf(focus) : -1; setFocus(planets[(i + k + planets.length) % planets.length]); }
  function hint(on) { if (on && !hinted) { focusEl.innerHTML = `<div class="sub" style="color:#fbf6ff">${tr('drag')}</div>`; } if (!on && !hinted) { hinted = true; if (!focus) focusEl.innerHTML = ''; } }
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || !alive()) return; const a = b.dataset.a;
    if (a === 'zin') distGo = clamp(distGo * .75, 4, 70); else if (a === 'zout') distGo = clamp(distGo / .75, 4, 70);
    else if (a === 'reset') { tgtGo.set(0, 0, 0); distGo = 34; th = .4; ph = 1.25; setFocus(null); }
    else if (a === 'prev') step(-1); else if (a === 'next') step(1);
    else if (a === 'open' && focus) crack(focus);
    else if (a === 'clear') { S.close(); document.querySelector('#inspoSeg button')?.click(); }
    else if (a === 'create') { S.closeQuiet(); location.hash = 'diy'; }
  });

  /* ---------- crack open: gold seams, shards with thickness, rounding into the beads in their order ---------- */
  let shards = [], ringG = null, opened = null, t0 = 0, ringInfo = null;
  const box = (() => { const g = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4), p = g.attributes.position, sp = [], sn = [], v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); sp.push(v.x * .5, v.y * .5, v.z * .5); sn.push(v.x, v.y, v.z); }
    g.morphAttributes.position = [new THREE.Float32BufferAttribute(sp, 3)]; g.morphAttributes.normal = [new THREE.Float32BufferAttribute(sn, 3)]; return g; })();
  const edgeG = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  function crack(pl) {
    if (mode !== 'explore') return; mode = 'crack'; opened = { pl, d: { ...pl.d, s: pl.d.s.slice() } };   // this version is locked while it is open
    focusEl.innerHTML = ''; uhead.style.opacity = '0'; uctl.style.opacity = '0'; uctl.style.pointerEvents = 'none'; el.querySelector('#uMore')?.remove();
    tgtGo.copy(pl.mesh.position); distGo = pl.r * (W() < H() ? 9 : 7);
    const s = opened.d.s, n = s.length, c = pl.mesh.position, beadR = s.map(id => (om.bead(id)?.d || 10) / 10 * .2);
    ringInfo = ringLayout(beadR);
    { // leave room for the detail panel: on the right on wide screens, at the bottom on phones
      cam.updateMatrixWorld(); const side = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, W() >= 900 ? 0 : 1);
      tgtGo.add(side.multiplyScalar(W() >= 900 ? ringInfo.R * .85 : -ringInfo.R * .75)); }
    ringG = new THREE.Group(); ringG.position.copy(c); scene.add(ringG);
    const patch = pl.r * Math.sqrt(4 * Math.PI / n) * .62, gold = new THREE.LineBasicMaterial({ color: '#f5c451', transparent: true, opacity: 0, blending: THREE.AdditiveBlending });
    shards = s.map((id, i) => {
      const b = om.bead(id), mat = beadMaterial(b); const m = new THREE.Mesh(box, mat); m.morphTargetInfluences = [0];
      // Fibonacci points: an even, irregular-looking tiling of the sphere, one shard per bead
      const y = 1 - (i + .5) / n * 2, rr = Math.sqrt(1 - y * y), a = i * 2.39996323, nrm = new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr);
      const th0 = .18 + (hash(id + i) % 10) / 60, q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm);
      m.position.copy(nrm).multiplyScalar(pl.r - th0 * .5); m.quaternion.copy(q0); m.scale.set(patch * (.9 + (i % 3) * .08), patch * (1.05 - (i % 2) * .1), th0);
      const e = new THREE.LineSegments(edgeG, gold); m.add(e); ringG.add(m);
      const axis = new THREE.Vector3(Math.sin(i * 1.7), Math.cos(i * 2.3), Math.sin(i * .9)).normalize();
      return { m, nrm, q0, s0: m.scale.clone(), p0: m.position.clone(), axis, spin: 2 + (i % 4), r: beadR[i], gold };
    });
    t0 = performance.now(); say(pl.d.name);
    if (low) { t0 -= 3000; }
  }
  function tickCrack(t) {
    const s = (t - t0) / 1000, pl = opened.pl, n = shards.length;
    // ring faces the camera, slightly tilted, then straightens
    const toCam = cam.position.clone().sub(pl.mesh.position).normalize(), qFace = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), toCam);
    const tilt = lerp(.75, .18, ease(seg(s, 1.3, 2.2)));
    const qRing = qFace.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt));
    const k0 = seg(s, 0, .35); pl.mesh.material.emissiveIntensity = .22 + k0 * .6; pl.mesh.material.opacity = 1 - seg(s, .3, .5); pl.hideG = s >= .4;
    planets.forEach(p => { if (p !== pl) { p.fade = 1 - seg(s, 0, .5); } });
    shards.forEach((x, i) => {
      x.gold.opacity = Math.min(1, k0 * 1.4) * (1 - seg(s, 1.6, 2.1));
      const kOut = ease(seg(s, .35 + i * .012, 1.15 + i * .012)), kIn = ease(seg(s, 1.0 + i * .018, 1.85 + i * .018));
      const out = x.nrm.clone().multiplyScalar(pl.r + 1.1 * kOut + Math.sin(i * 1.3) * .3 * kOut).add(new THREE.Vector3(0, Math.sin(i * 2.1) * .5 * kOut, 0));
      const slot = new THREE.Vector3(Math.cos(ringInfo.ang[i]) * ringInfo.R * 2.2, -Math.sin(ringInfo.ang[i]) * ringInfo.R * 2.2, 0).applyQuaternion(qRing);
      x.m.position.copy(kOut < 1 ? x.p0.clone().lerp(out, kOut) : out.clone().lerp(slot, kIn));
      x.m.morphTargetInfluences[0] = ease(seg(s, .7 + i * .01, 1.6 + i * .01));          // rounding starts mid-flight
      const bs = x.r * 2 * 2.2; x.m.scale.set(lerp(x.s0.x, bs, kIn), lerp(x.s0.y, bs, kIn), lerp(x.s0.z, bs, x.m.morphTargetInfluences[0]));
      const spinQ = new THREE.Quaternion().setFromAxisAngle(x.axis, x.spin * kOut * (1 - kIn)); x.m.quaternion.copy(x.q0).multiply(spinQ).slerp(qRing, kIn);
    });
    if (s > 2.3) { mode = 'detail'; detailUI(); }
  }

  /* ---------- detail ---------- */
  let det = null;
  function detailUI() {
    const d = opened.d, mats = [...new Set(d.s.map(id => om.bead(id)?.name).filter(Boolean))].slice(0, 5).join(' · ');
    det?.remove(); det = document.createElement('div'); det.className = 'det';
    det.innerHTML = `<div class="kick">${tr('commDesign')}</div><div class="ttl">${om.esc(d.name)}</div><div class="sub">${om.esc(tr('by', { a: d.author }))}</div><div class="mats">${om.esc(mats)} · ${om.fmt(om.price(om.sized(d.s)))}</div>
      <div class="row"><button class="gh" data-d="try">${tr('tryOn')}</button><button class="go" data-d="remix">${tr('remix')}</button><button class="gh" data-d="shop">${tr('shop')}</button></div>
      <button class="lnk" data-d="back" style="margin-top:6px;color:#fbf6ff">← ${tr('back')}</button>`;
    el.appendChild(det); requestAnimationFrame(() => det.classList.add('in')); det.querySelector('.go').focus();
    det.onclick = e => {
      const b = e.target.closest('[data-d]'); if (!b) return; const a = b.dataset.d;
      if (a === 'try') om.tryOn(d.s, d.name);
      else if (a === 'shop') shopUI(d);
      else if (a === 'remix') startRemix(d);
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
    pl.mesh.material.opacity = 1; pl.mesh.material.emissiveIntensity = .22; pl.hideG = false; planets.forEach(p => p.fade = 1);
    uhead.style.opacity = '1'; uctl.style.opacity = '1'; uctl.style.pointerEvents = ''; mode = 'explore'; setFocus(pl); if (list.length > shown) moreBtn();
  }
  function clearRing() { if (ringG) { scene.remove(ringG); ringG.traverse(m => { if (m.material && m.material !== undefined) m.material.dispose?.(); }); } ringG = null; shards = []; }

  /* ---------- remix: an independent draft, one group of identical beads swapped at a time ---------- */
  let rmx = null, draft = null;
  function startRemix(d, resume) {
    det?.remove(); det = null; mode = 'remix';
    draft = resume || { from: d.id, ver: d.at || 0, name: d.name, s: d.s.slice(), before: null, src: null, to: null };

    if (!draft.src) { const u = unit(draft.s), seen = []; u.forEach(id => { if (!seen.includes(id)) seen.push(id); }); draft.src = seen[seen.length - 1]; }
    uhead.style.opacity = '1'; uhead.querySelector('.ttl').textContent = tr('yourRemix'); uhead.querySelector('.vseg').style.visibility = 'hidden';
    rmx = document.createElement('div'); rmx.className = 'rmx'; el.appendChild(rmx); renderRemix();
  }
  function unit(s) { const n = s.length; for (let p = 1; p <= n / 2; p++) { if (n % p) continue; let ok = true; for (let i = 0; i < n && ok; i++) ok = s[i] === s[(i + p) % n]; if (ok) return s.slice(0, p); } return s; }
  function renderRemix(msg) {
    const src = om.bead(draft.src), count = draft.s.filter(id => id === draft.src).length;
    const opts = [draft.src, ...om.swaps(src.d).filter(v => v !== draft.src)];
    const to = draft.to && om.bead(draft.to);
    const after = to ? draft.s.map(id => id === draft.src ? draft.to : id) : null, dPrice = after ? om.price(after) - om.price(draft.s) : 0;
    rmx.innerHTML = `<div class="wrap2"><p class="name">${om.esc((to || src).name)}</p>
      <div class="meta">${msg ? om.esc(msg) : to ? om.esc(tr('swapTo', { n: count, a: src.name, b: to.name })) + ' · ' + om.esc(tr('diff', { d: (dPrice >= 0 ? '+' : '−') + om.fmt(Math.abs(dPrice)) })) : om.esc(tr('pickGroup'))}</div>
      <div class="sw" role="listbox" aria-label="${tr('replace', { n: count })}">${opts.map(v => { const b = om.bead(v); return `<button role="option" data-v="${v}" aria-pressed="${v === (draft.to || draft.src)}" aria-label="${om.esc(b.name)}" title="${om.esc(b.name)}"><span style="background:radial-gradient(circle at 35% 30%,${b.c[0]},${b.c[1]} 55%,${b.c[2]})"></span></button>`; }).join('')}</div>
      <div class="row" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:6px">
        ${draft.before ? `<button class="gh" data-r="undo">${tr('undo')}</button>` : ''}
        ${to ? `<button class="go" data-r="swap">${tr('replace', { n: count })}</button>` : `<button class="go" data-r="share" ${draft.before ? '' : 'disabled'}>${tr('share')} <svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg></button>`}
        <button class="lnk" data-r="back" style="color:#fbf6ff">${tr('back')}</button></div></div>`;
    rmx.onclick = e => {
      const sw = e.target.closest('[data-v]'); if (sw) { draft.to = sw.dataset.v === draft.src ? null : sw.dataset.v; renderRemix(); return; }
      const b = e.target.closest('[data-r]'); if (!b) return; const a = b.dataset.r;
      if (a === 'swap') doSwap(); else if (a === 'undo') undoSwap(); else if (a === 'share') share(); else if (a === 'back') { try { sessionStorage.removeItem('omg_remix'); } catch (x) { } uhead.querySelector('.vseg').style.visibility = ''; uhead.querySelector('.ttl').textContent = tr('universe'); rmx.remove(); rmx = null; mode = 'detail'; detailUI(); }
    };
    highlight();
  }
  function highlight() { shards.forEach((x, i) => { const on = draft && draft.s[i] === draft.src && !draft.to; x.m.material.emissive = new THREE.Color(on ? '#ffe59e' : '#000000'); x.m.material.emissiveIntensity = on ? .25 : 0; }); }
  let swapAnim = null;
  function doSwap() {
    // only beads of exactly this variant change; positions and every other bead stay where they are
    const idx = draft.s.map((id, i) => id === draft.src ? i : -1).filter(i => i >= 0), to = draft.to; if (!idx.length || !to) return;
    draft.before = { s: draft.s.slice(), src: draft.src };
    draft.s = draft.s.map(id => id === draft.src ? to : id); const n = idx.length;
    swapAnim = { t: performance.now(), idx, to }; draft.src = to; draft.to = null;
    renderRemix(tr('updated', { n })); say(tr('updated', { n }));
  }
  function undoSwap() {
    if (!draft.before) return; const b = draft.before; draft.s = b.s; draft.src = b.src; draft.before = null; draft.to = null;
    shards.forEach((x, i) => { x.m.material.dispose(); x.m.material = beadMaterial(om.bead(draft.s[i])); });
    renderRemix();
  }
  function tickSwap(t) {
    if (!swapAnim) return; const s = (t - swapAnim.t) / 1000;
    swapAnim.idx.forEach((i, k) => { const x = shards[i]; if (!x) return; const kk = seg(s, k * .09, k * .09 + .35); const pulse = Math.sin(kk * Math.PI);
      x.m.scale.setScalar(x.r * 2 * 2.2 * (1 + pulse * .35));
      if (kk >= .5 && !x.swapped) { x.swapped = true; x.m.material.dispose(); x.m.material = beadMaterial(om.bead(swapAnim.to)); x.m.material.emissive = new THREE.Color('#ffe59e'); x.m.material.emissiveIntensity = .5; }
      if (kk >= 1 && x.m.material.emissiveIntensity) x.m.material.emissiveIntensity = Math.max(0, x.m.material.emissiveIntensity - .02); });
    if (s > swapAnim.idx.length * .09 + .6) { shards.forEach(x => { x.swapped = false; x.m.material.emissiveIntensity = 0; }); swapAnim = null; }
  }

  /* ---------- share: the shop's publish dialog; the new planet appears only after the server returns its id ---------- */
  function share() {
    const src = opened.d;
    try { sessionStorage.setItem('omg_remix', JSON.stringify({ ...draft, at: Date.now() })); } catch (e) { }
    om.publish(draft.s, draft.from, tr('remixName', { n: src.name }).slice(0, 20), async id => {
      try { sessionStorage.removeItem('omg_remix'); } catch (e) { }
      if (!alive()) return;
      await om.reload(); const nd = om.design(id);
      if (!nd) { om.toast(tr('gone')); return; }
      if (nd.st === 'hidden') { om.toast(om.t('hiddenNote')); return; }
      birth(nd);
    });
  }
  let born = null;
  function birth(nd) {
    mode = 'birth'; rmx?.remove(); rmx = null; uhead.querySelector('.vseg').style.visibility = ''; uhead.querySelector('.ttl').textContent = tr('universe');
    const src = opened.pl, center = src.mesh.position.clone().add(new THREE.Vector3(4.2, 2.2, -1.5));
    list = om.designs().filter(d => d.s.length >= 3); posMemo.set(nd.id, center.clone());
    const pl = makePlanet(nd, 0); pl.mesh.scale.setScalar(.01); pl.hideG = true; planets.push(pl);
    const curve = new THREE.QuadraticBezierCurve3(src.mesh.position.clone(), src.mesh.position.clone().lerp(center, .5).add(new THREE.Vector3(0, 3, 0)), center.clone());
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(80)), new THREE.LineBasicMaterial({ color: '#ffe59e', transparent: true, opacity: .9 })); line.geometry.setDrawRange(0, 0); scene.add(line);
    const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex('star'), color: '#ffe59e', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); spark.scale.setScalar(1.4); spark.visible = false; scene.add(spark);
    born = { t: performance.now(), pl, src, center, curve, line, spark, nd };
    shards.forEach(x => { x.from = x.m.position.clone(); x.fromS = x.m.scale.clone(); x.dir = new THREE.Vector3().randomDirection(); });
  }
  function tickBirth(t) {
    const b = born, s = (t - b.t) / 1000;
    // the ring tips back, beads turn into angular crystal again and close around a new centre
    shards.forEach((x, i) => { const k = ease(seg(s, .1 + i * .01, 1.4 + i * .01)); const at = b.center.clone().add(x.dir.clone().multiplyScalar(.75 * (1 - k * .9))).sub(ringG.position);
      x.m.position.copy(x.from).lerp(at, k); x.m.morphTargetInfluences[0] = 1 - k; x.m.scale.copy(x.fromS).multiplyScalar(lerp(1, .55, k)); x.m.visible = s < 1.9; });
    const kb = ease(seg(s, 1.3, 2.0)); b.pl.mesh.scale.setScalar(Math.max(.01, kb)); b.pl.hideG = kb < .5; b.pl.mesh.material.emissiveIntensity = .22 + (1 - kb) * 1.2;
    // pull back so both planets are in frame, then the gold light runs from the source to the new star
    tgtGo.copy(b.src.mesh.position).lerp(b.center, .5); distGo = Math.max(12, b.src.mesh.position.distanceTo(b.center) * 2.6);
    planets.forEach(p => { if (p !== b.pl && p !== b.src) p.fade = seg(s, 1.5, 2.4) * .45; else p.fade = 1; }); b.src.mesh.material.opacity = Math.max(b.src.mesh.material.opacity, seg(s, 1.5, 2.0)); b.src.hideG = s <= 1.6;
    const kl = seg(s, 2.2, 3.4); b.line.geometry.setDrawRange(0, Math.floor(kl * 81)); b.spark.visible = kl > 0 && kl < 1; b.spark.position.copy(b.curve.getPoint(kl));
    if (s > 3.4 && !b.done) { b.done = true; clearRing(); liveUI(b); }
  }
  function liveUI(b) {
    const src = opened.d, link = location.origin + location.pathname + '?u=' + encodeURIComponent(b.nd.id) + '#inspo';
    focusEl.innerHTML = `<div class="ttl">${tr('live')}</div><div class="sub">${om.esc(src.author ? tr('inspired', { a: src.author, n: src.name }) : tr('inspiredNoA', { n: src.name }))}</div>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:12px"><button class="go" data-l="view">${tr('view')}</button><button class="gh" data-l="copy">${tr('copy')}</button><button class="gh" data-l="more">${tr('explore2')}</button></div>`;
    lblFor = [[b.src, src.author, false], [b.pl, tr('you'), true]]; say(tr('live'));
    focusEl.onclick = e => { const c = e.target.closest('[data-l]'); if (!c) return;
      if (c.dataset.l === 'copy') { navigator.clipboard?.writeText(link).then(() => om.toast(tr('copied')), () => prompt('', link)); }
      else if (c.dataset.l === 'view') { focusEl.onclick = null; finishBirth(); opened = { pl: b.pl, d: b.nd }; crackNow(b.pl); }
      else { focusEl.onclick = null; finishBirth(); setFocus(b.pl); } };
  }
  function finishBirth() { if (!born) return; scene.remove(born.line, born.spark); born.line.geometry.dispose(); born = null; lblFor = null; mode = 'explore'; opened = null; uctl.style.opacity = '1'; uctl.style.pointerEvents = ''; uhead.style.opacity = '1'; planets.forEach(p => p.fade = 1); }
  function crackNow(pl) { mode = 'explore'; crack(pl); }

  /* ---------- labels and live text ---------- */
  let lblFor = null;
  function labels() {
    const want = lblFor || (focus && mode === 'explore' ? [[focus, focus.d.author, focus.d.mine]] : []);
    lbls.innerHTML = want.map(([pl, txt, me]) => { const v = pl.mesh.position.clone(); v.y -= pl.r * 1.25; v.project(cam); if (v.z > 1) return ''; return `<div class="lbl${me ? ' me' : ''}" style="left:${(v.x + 1) / 2 * W()}px;top:${(1 - v.y) / 2 * H() + 8}px">${om.esc(txt)}</div>`; }).join('');
  }
  function say(m) { S.say(m); }

  /* ---------- loop ---------- */
  let raf = 0, last = performance.now(), paused = false;
  const onVis = () => { paused = document.hidden; if (!paused) { last = performance.now(); loop(); } }; document.addEventListener('visibilitychange', onVis);
  function loop() {
    if (!alive() || paused) return; raf = requestAnimationFrame(loop);
    const t = performance.now(), dt = Math.min(.05, (t - last) / 1000); last = t;
    if (mode === 'explore' && !ptrs.size) { th += vth; ph = clamp(ph + vph, .35, 2.8); vth *= .93; vph *= .93; if (!low && !focus) th += dt * .02; }
    tgt.lerp(tgtGo, low ? 1 : Math.min(1, dt * 5)); dist = lerp(dist, distGo, low ? 1 : Math.min(1, dt * 4.5));
    cam.position.set(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)).multiplyScalar(dist).add(tgt); cam.lookAt(tgt);
    if (mode === 'explore') { // a planet between the camera and the focused one steps out of the way
      const fwd = tgt.clone().sub(cam.position).normalize();
      planets.forEach(p => { let f = 1; if (focus && p !== focus) { const v = p.mesh.position.clone().sub(cam.position), dc = v.length(); if (dc < dist - focus.r && v.normalize().dot(fwd) > Math.cos(Math.atan((p.r + focus.r) / dc) + .05)) f = 0; } p.fade = lerp(p.fade, f, low ? 1 : Math.min(1, dt * 6)); });
    }
    planets.forEach(p => { p.mesh.rotation.y += dt * (low ? 0 : .12); if (p.ring) p.ring.rotation.z += dt * .05;
      const f = p.fade; if (!opened || p !== opened.pl) p.mesh.material.opacity = f; p.halo.material.opacity = .35 * f; p.mesh.visible = f > .02; p.g.visible = !p.hideG && f > .02; });
    if (mode === 'crack') tickCrack(t); if (mode === 'remix' || mode === 'detail') { tickSwap(t); if (ringG && !low) ringG.rotation.z += 0; }
    if (mode === 'birth') tickBirth(t);
    renderer.render(scene, cam); labels();
  }

  /* ---------- open: cards lift off the list and gather into planets ---------- */
  build();
  if (!opts.focus && list.length === 1) setFocus(planets[0], true);
  if (opts.focus) { const pl = planets.find(p => p.d.id === opts.focus); if (pl) setFocus(pl, true); else om.toast(tr('gone')); }
  else if (list.length > 1) hint(true);
  if (!low && opts.cards && opts.cards.length) lift(opts.cards);
  // a remix kept across a sign-in comes back as it was (only one started in the last 20 minutes)
  if (opts.resume) try {
    const r = JSON.parse(sessionStorage.getItem('omg_remix') || 'null'); sessionStorage.removeItem('omg_remix');
    const pl = r && Date.now() - (r.at || 0) < 20 * 60e3 && planets.find(p => p.d.id === r.from);
    if (pl) { setFocus(pl, true); crack(pl); t0 -= 3000; const wait = () => { if (!alive()) return; if (mode !== 'detail') return requestAnimationFrame(wait); startRemix(opened.d, { ...r, before: r.before || null }); }; wait(); }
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
    token++; cancelAnimationFrame(raf); removeEventListener('resize', resize); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
    try { disposeTree(scene); box.dispose(); edgeG.dispose(); scene.environment.dispose(); disposeTextures(); renderer.dispose(); renderer.forceContextLoss(); } catch (e) { }
  }

  /* ---------- textures: a planet's mineral bands come from the bracelet's own beads and their share ---------- */
  function planetTex(s, w) {
    const h = w / 2, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
    const cnt = new Map(); s.forEach(id => cnt.set(id, (cnt.get(id) || 0) + 1));
    const bands = [...cnt.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => { const b = om.bead(id); return { n: n / s.length, c: (b?.c || ['#fff', '#ccc', '#999']).map(hex) }; });
    const r = seeded(hash(s.join(','))), nz = noise(r);
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const u = xx / w, v = yy / h, warp = nz(u * 4, v * 6) * .22 + nz(u * 11, v * 13) * .07;
      let f = ((v * 1.6 + warp) % 1 + 1) % 1, k = 0, acc = 0; for (; k < bands.length - 1; k++) { acc += bands[k].n; if (f < acc) break; }
      const bd = bands[k], sh = nz(u * 20, v * 20) * .5 + .5, col = sh < .33 ? bd.c[0] : sh < .7 ? bd.c[1] : bd.c[2], cl = Math.max(0, nz(u * 6 + 3, v * 3) - .35) * 1.6;
      const i = (yy * w + xx) * 4; im.data[i] = Math.min(255, col[0] + cl * 120); im.data[i + 1] = Math.min(255, col[1] + cl * 120); im.data[i + 2] = Math.min(255, col[2] + cl * 120); im.data[i + 3] = 255;
    }
    x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function hex(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mixHex(s) { const a = [0, 0, 0]; s.forEach(id => { const c = hex(om.bead(id)?.c?.[1] || '#cccccc'); a[0] += c[0]; a[1] += c[1]; a[2] += c[2]; }); return new THREE.Color(`rgb(${a.map(v => Math.round(v / s.length)).join(',')})`); }
  function noise(r) {
    const N = 64, g = Array.from({ length: N * N }, () => r() * 2 - 1), sm = t => t * t * (3 - 2 * t);
    return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, at = (a, b) => g[((b % N + N) % N) * N + ((a % N + N) % N)];
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1), u = sm(xf), v = sm(yf); return lerp(lerp(a, b, u), lerp(c, d, u), v); };
  }
  function nebulaTex() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#100a29'; x.fillRect(0, 0, 1024, 512); const r = seeded(11);
    for (let i = 0; i < 60; i++) { const px = r() * 1024, py = 120 + r() * 280, rad = 60 + r() * 220, g = x.createRadialGradient(px, py, 0, px, py, rad); const col = [[90, 50, 170], [40, 60, 150], [150, 70, 180], [60, 30, 110]][i % 4];
      g.addColorStop(0, `rgba(${col},${.12 + r() * .14})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function dots(n, at, size, color, op, kind) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = at(i); a.set([v.x, v.y, v.z], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ size, color, map: spriteTex(kind), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  }
  function ringDots(r, seed) {
    const R = seeded(seed), n = 380, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const ang = R() * Math.PI * 2, rad = r * (1.55 + R() * .5); a.set([Math.cos(ang) * rad, (R() - .5) * .04, Math.sin(ang) * rad], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size: .07, color: '#fff3d6', map: spriteTex(), transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending }));
    p.rotation.x = 1.2 + R() * .4; p.rotation.y = R() * .6; return p;
  }
}
