// Real-time 3D bead renderer (Three.js, physically based materials).
// Renders one image per material that has no photo, and hands back blob: URLs.
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const SIZE = 256;
const rnd = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const hash = str => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) % 2147483647; return h || 1 };
const col = h => new T.Color(h);
const mix = (a, b, t) => col(a).lerp(col(b), t);

// stones that are opaque even though their effect is "dots"/"stripe"/"cloud"
const OPAQUE = new Set(['lp', 'ave', 'bd', 'fen', 'sun', 'tqs', 'how', 'sod', 'lar', 'mal', 'te', 'car', 'rho', 'ny', 'tq', 'ony', 'nep', 'wjb', 'kya']);
const TRANSLUCENT = new Set(['kun', 'flu', 'car', 'rho', 'apa', 'pr', 'aq', 'wch', 'pq', 'lv', 'wa', 'wph']);

/* ---------- procedural surface textures (equirectangular 512×256) ---------- */
function canvasTex(draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d'); draw(g, c.width, c.height);
  const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.wrapS = T.RepeatWrapping; t.anisotropy = 4; return t;
}
function blobs(g, w, h, R, n, color, a0, a1, r0, r1) {
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, r = r0 + R() * (r1 - r0), gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = a0 + R() * (a1 - a0); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    if (x < r) g.fillRect(x - r + w, y - r, 2 * r, 2 * r); else if (x > w - r) g.fillRect(x - r - w, y - r, 2 * r, 2 * r);
  }
  g.globalAlpha = 1;
}
function bands(g, w, h, R, colors, n, wob, amin, amax) {
  for (let i = 0; i < n; i++) {
    const y0 = R() * h, amp = wob * (0.3 + R()), f = 1 + (R() * 3 | 0), ph = R() * 6.28;
    g.beginPath();
    for (let x = 0; x <= w; x += 8) { const y = y0 + Math.sin(x / w * 6.283 * f + ph) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y) }
    g.strokeStyle = colors[i % colors.length]; g.globalAlpha = amin + R() * (amax - amin); g.lineWidth = 2 + R() * 22; g.stroke();
  }
  g.globalAlpha = 1;
}
function veins(g, w, h, R, color, n) {
  g.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y);
    for (let j = 0; j < 7; j++) { x += (R() - .5) * 120; y += (R() - .5) * 60; g.lineTo(x, y) }
    g.globalAlpha = .35 + R() * .45; g.lineWidth = .6 + R() * 2.2; g.stroke();
  }
  g.globalAlpha = 1;
}
function specks(g, w, h, R, color, n, r0, r1) {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) { g.globalAlpha = .5 + R() * .5; g.beginPath(); g.arc(R() * w, R() * h, r0 + R() * (r1 - r0), 0, 6.283); g.fill() }
  g.globalAlpha = 1;
}
function surface(b, R) {
  const [c0, c1, c2] = b.c, k = b.k || c2, id = b.m, fx = b.fx;
  return canvasTex((g, w, h) => {
    g.fillStyle = c1; g.fillRect(0, 0, w, h);
    blobs(g, w, h, R, 40, c0, .15, .45, 20, 90);           // soft light mottling
    blobs(g, w, h, R, 25, c2, .08, .25, 20, 80);           // and darker zones
    if (fx === 'cloud' || fx === 'sheen') blobs(g, w, h, R, 30, '#ffffff', .12, .35, 15, 70);
    if (fx === 'stripe') {
      if (['tqs', 'how', 'sod', 'lar'].includes(id)) veins(g, w, h, R, k, id === 'lar' ? 26 : 18);
      else if (id === 'te') bands(g, w, h, R, [k, c2, c0], 26, 10, .35, .7);
      else if (id === 'mal') bands(g, w, h, R, [k, c0, c2], 40, 30, .4, .8);
      else bands(g, w, h, R, [k, c0, c2], 18, 18, .2, .5);
    }
    if (fx === 'dots') {
      if (id === 'lp') specks(g, w, h, R, k, 90, .6, 2.4);
      else if (id === 'ave' || id === 'sun') specks(g, w, h, R, k, 400, .3, 1.3);
      else specks(g, w, h, R, k, 60, 1, 3.5);
    }
    if (fx === 'wood') {
      g.strokeStyle = k;
      for (let i = 0; i < 70; i++) { const y = R() * h; g.globalAlpha = .12 + R() * .3; g.lineWidth = .5 + R() * 2.5; g.beginPath(); for (let x = 0; x <= w; x += 16) { const yy = y + Math.sin(x / 40 + i) * 2 + (R() - .5) * 1.5; x ? g.lineTo(x, yy) : g.moveTo(x, yy) } g.stroke() }
      if (id === 'nan') specks(g, w, h, R, '#fff3c4', 220, .3, 1);
      g.globalAlpha = 1;
    }
  });
}
function bumpFor(b, R) {
  if (b.fx !== 'wood' && b.m !== 'rud') return null;
  return canvasTex((g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    if (b.m === 'rud') { g.strokeStyle = '#202020'; for (let i = 0; i < 10; i++) { const x = i / 10 * w; g.lineWidth = 6; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= h; y += 8) g.lineTo(x + Math.sin(y / 12 + i) * 6, y); g.stroke() } blobs(g, w, h, R, 300, '#000000', .2, .5, 2, 6) }
    else { g.strokeStyle = '#5a5a5a'; for (let i = 0; i < 60; i++) { const y = R() * h; g.lineWidth = .5 + R() * 2; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (R() - .5) * 4); g.stroke() } }
  }, false);
}

/* ---------- shapes ---------- */
function geometry(b, R) {
  if (b.fx === 'facet') { const g = new T.IcosahedronGeometry(1, 2); g.computeVertexNormals(); return g }
  if (b.fx === 'nugget') {
    const g = new T.IcosahedronGeometry(1, 5), p = g.attributes.position, v = new T.Vector3();
    const lobes = Array.from({ length: 6 }, () => [new T.Vector3(R() - .5, R() - .5, R() - .5).normalize(), .12 + R() * .2]);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const n = v.clone().normalize(); let s = .86;
      for (const [d, a] of lobes) s += a * Math.max(0, n.dot(d)) ** 3;
      v.copy(n).multiplyScalar(s); v.y *= .82; p.setXYZ(i, v.x, v.y, v.z);
    }
    // smooth normals (the icosahedron is non-indexed, so computeVertexNormals would give flat facets):
    // average the face normals of every vertex that shares a position
    g.computeVertexNormals(); const nr = g.attributes.normal, acc = new Map(), keyOf = i => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    for (let i = 0; i < p.count; i++) { const k = keyOf(i), a = acc.get(k) || [0, 0, 0]; a[0] += nr.getX(i); a[1] += nr.getY(i); a[2] += nr.getZ(i); acc.set(k, a) }
    for (let i = 0; i < p.count; i++) { const a = acc.get(keyOf(i)), l = Math.hypot(...a) || 1; nr.setXYZ(i, a[0] / l, a[1] / l, a[2] / l) }
    g.computeBoundingSphere(); const r = g.boundingSphere.radius; g.scale(1 / r, 1 / r, 1 / r); return g;
  }
  return new T.SphereGeometry(1, 96, 64);
}

/* ---------- materials ---------- */
function material(b, R) {
  const [c0, c1, c2] = b.c, id = b.m, fx = b.fx, k = b.k || (id === 'nu7' ? '#8fb7ff' : c2);
  const P = new T.MeshPhysicalMaterial({ envMapIntensity: 1.25, specularIntensity: 1 });
  // dark tints absorb over a longer distance so smoky / deep stones stay see-through
  const glass = (tint, rough = .03, thick = 1.8) => { const l = tint.r * .3 + tint.g * .59 + tint.b * .11; return Object.assign(P, { color: col('#ffffff'), transmission: 1, thickness: thick, ior: 1.544, roughness: rough, attenuationColor: tint, attenuationDistance: l < .2 ? 2.4 : l < .4 ? 1.4 : .9, specularColor: col('#ffffff') }) };
  if (fx === 'metal') return Object.assign(P, { color: col(c1), metalness: 1, roughness: id === 'hem' ? .08 : .16, envMapIntensity: 1.6 });
  if (fx === 'pearl' || id === 'plb') return Object.assign(P, { color: col(c0), roughness: .28, clearcoat: .6, clearcoatRoughness: .15, iridescence: .55, iridescenceIOR: 1.6, iridescenceThicknessRange: [250, 650], sheen: 1, sheenColor: col(k || '#ffd9e3'), sheenRoughness: .4 });
  if (fx === 'wood') return Object.assign(P, { map: surface(b, R), bumpMap: bumpFor(b, R), bumpScale: 2, roughness: .55, clearcoat: .3, clearcoatRoughness: .4 });
  if (fx === 'sheen' && ['ob', 'gob', 'rob', 'lb', 'gms'].includes(id) || id === 'nu8') {
    // dark glassy stones with a play of colour
    return Object.assign(P, { map: surface(b, R), roughness: .06, clearcoat: 1, clearcoatRoughness: .03, iridescence: id === 'lb' || id === 'nu8' ? 1 : .55, iridescenceIOR: 1.8, iridescenceThicknessRange: id === 'gob' ? [500, 700] : [250, 900], sheen: 1, sheenColor: col(k), sheenRoughness: .25 });
  }
  if (fx === 'sheen' || id === 'nu7') {
    // moonstone family: milky glass with a blue / white glow
    glass(mix(c1, '#ffffff', .2), .14, 1.2);
    return Object.assign(P, { map: surface(b, R), transmission: .55, iridescence: .45, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 420], sheen: 1, sheenColor: col(k), sheenRoughness: .35, emissive: col(k), emissiveIntensity: .07 });
  }
  if (OPAQUE.has(id) && !TRANSLUCENT.has(id)) return Object.assign(P, { map: surface(b, R), roughness: id === 'ny' ? .3 : .18, clearcoat: 1, clearcoatRoughness: .08, anisotropy: id === 'te' ? 1 : 0, sheen: id === 'te' ? 1 : 0, sheenColor: col(k) });
  if (TRANSLUCENT.has(id) || fx === 'cloud' || fx === 'stripe') {
    glass(col(c1), .1, 1.4);
    return Object.assign(P, { map: surface(b, R), transmission: fx === 'cloud' ? .62 : .55 });
  }
  // clear, needle, dots, facet, nugget: transparent crystal — refracts the studio (inverted, sharp) + a glossy shell
  P.dispose();
  const tint = id === 'rtm' ? col('#f2c4d8') : mix(c1, '#ffffff', col(c1).getHSL({}).l > .8 ? .15 : .25);
  const busy = fx === 'needle' || fx === 'dots';     // let inclusions (and the drill channel) show through
  const G = new T.MeshBasicMaterial({ color: tint, envMap: CUBE, refractionRatio: 1 / 1.544, combine: T.MultiplyOperation, reflectivity: 1, transparent: true, opacity: busy ? .72 : .8 });
  G.userData.clear = true;
  if (id === 'ame') G.map = canvasTex(g => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#c9a2ee'); gr.addColorStop(.45, '#e6d2fb'); gr.addColorStop(.58, '#fbe3a8'); gr.addColorStop(1, '#f0c66a'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256) });
  G.userData.shell = new T.MeshPhysicalMaterial({ color: '#000000', roughness: .03, clearcoat: 1, clearcoatRoughness: .02, transparent: true, blending: T.AdditiveBlending, depthWrite: false, envMapIntensity: 1.5, flatShading: fx === 'facet' });
  return G;
}

/* ---------- things inside clear stones (seen through the glass) ---------- */
function inclusions(b, R) {
  const grp = new T.Group(), k = b.k || b.c[2], id = b.m, fx = b.fx;
  if (fx === 'needle') {
    const m = new T.MeshStandardMaterial({ color: col(k), metalness: k === '#ffffff' ? 0 : .7, roughness: .3, emissive: col(k), emissiveIntensity: .15 });
    const n = id === 'rhq' ? 60 : id === 'wqc' ? 0 : id === 'ti' ? 8 : 16;
    for (let i = 0; i < n; i++) {
      const len = .5 + R() * .9, rad = id === 'ti' ? .022 : id === 'rhq' ? .004 : .007;
      const c = new T.Mesh(new T.CylinderGeometry(rad, rad, len, 5), m);
      c.position.set((R() - .5) * 1.1, (R() - .5) * 1.1, (R() - .5) * 1.1).clampLength(0, .6);
      c.rotation.set(R() * 3.14, R() * 3.14, R() * 3.14); grp.add(c);
    }
    if (id === 'wqc') { // crackle: thin bright planes
      // crackle: many thin, bright, slightly iridescent fracture planes catching the light
      const pm = new T.MeshPhysicalMaterial({ color: '#b9c2ca', metalness: .85, roughness: .12, side: T.DoubleSide, iridescence: 1, iridescenceIOR: 1.5, iridescenceThicknessRange: [250, 800] });
      for (let i = 0; i < 22; i++) { const p = new T.Mesh(new T.CircleGeometry(.12 + R() * .3, 6), pm); p.position.set((R() - .5), (R() - .5), (R() - .5)).clampLength(0, .62); p.rotation.set(R() * 3, R() * 3, R() * 3); p.scale.set(1, .25 + R() * .6, 1); grp.add(p) }
    }
    if (id === 'gp') phantom(grp, R, '#4f8a46');
  }
  if (fx === 'dots' && !OPAQUE.has(id)) {
    const m = new T.MeshStandardMaterial({ color: col(k), roughness: .4, emissive: col(k), emissiveIntensity: .1 });
    const n = id === 'sb' ? 120 : 60;
    for (let i = 0; i < n; i++) { const s = new T.Mesh(new T.IcosahedronGeometry(.006 + R() * .012, 0), m); s.position.set(R() - .5, R() - .5, R() - .5).multiplyScalar(1.6).clampLength(0, .78); s.scale.set(1, 1 + R() * 1.5, 1); s.rotation.set(R() * 3, R() * 3, 0); grp.add(s) }
    if (id === 'fsp') phantom(grp, R, '#5f9a52');
    if (id === 'gdq') phantom(grp, R, '#6c7a3a');
  }
  if (id === 'wph' || id === 'fsp') phantom(grp, R, id === 'wph' ? '#ffffff' : '#c0503c');
  return grp;
}
function phantom(grp, R, color) {
  // layered "garden" inside the crystal: a few soft opaque flakes stacked low in the bead
  const m = new T.MeshStandardMaterial({ color: col(color), roughness: .8, emissive: col(color), emissiveIntensity: .12 });
  for (let i = 0; i < 40; i++) { const s = new T.Mesh(new T.IcosahedronGeometry(.03 + R() * .07, 0), m); const a = R() * 6.283, r = R() * .6; s.position.set(Math.cos(a) * r, -.15 - R() * .45, Math.sin(a) * r); s.scale.y = .4; grp.add(s) }
}

/* ---------- studio lighting (soft-box room, built without addons) ---------- */
function studio(renderer) {
  const env = new T.Scene(), room = new T.Mesh(new T.BoxGeometry(10, 10, 10), new T.MeshBasicMaterial({ color: '#8d8a86', side: T.BackSide }));
  env.add(room);
  const panel = (w, h, x, y, z, s) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(1, 1, 1).multiplyScalar(s), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m) };
  panel(3.2, 3.2, -3, 3.6, 2.5, 9);   // key, top-left front
  panel(4, 1.6, 3.8, 1.5, 1, 3.5);    // right fill strip
  panel(5, 5, 0, 4.9, -1, 2.2);       // overhead
  panel(3, 2, -2, -3, 3, 1.4);        // low bounce (warm table)
  panel(2, 4, -4.5, 0, -2, 2.5);      // rim
  const pm = new T.PMREMGenerator(renderer), tex = pm.fromScene(env, .035).texture; pm.dispose();
  // a sharper, moodier copy of the same studio for clear stones to refract: darker walls, cream table below
  room.material.color.set('#a9a49d');
  const floor = new T.Mesh(new T.PlaneGeometry(10, 10), new T.MeshBasicMaterial({ color: '#f6f2ea' })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.6; env.add(floor);
  const dark = (w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: '#3a3530', side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m) };
  dark(1.2, 6, 4.2, .4, 3.2); dark(.7, 6, -4.6, 0, -1); dark(.5, 5, 1.5, .5, -4.8);   // thin vertical dark strips = crisp refracted lines
  const rt = new T.WebGLCubeRenderTarget(256); new T.CubeCamera(.1, 50, rt).update(renderer, env);
  rt.texture.mapping = T.CubeRefractionMapping; CUBE = rt.texture;
  return tex;
}
let CUBE = null;

/* ---------- public: render every material without a photo ---------- */
export async function renderBeads(mats, onEach) {
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
  const renderer = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(1); renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new T.Scene(); scene.environment = studio(renderer);
  const key = new T.DirectionalLight('#ffffff', 1.4); key.position.set(-3, 4, 5); scene.add(key);
  const cam = new T.PerspectiveCamera(22, 1, .1, 50); cam.position.set(0, .35, 5.6); cam.lookAt(0, 0, 0);
  // what clear stones refract: a ceramic-plate-like backdrop (rendered, then cut away with a mask pass)
  const back = new T.Mesh(new T.PlaneGeometry(9, 9), new T.MeshBasicMaterial({ map: canvasTex(g => {
    // high-contrast surroundings so clear stones show dark refracted rims and bright windows, like a studio photo
    // (the bead covers only the middle ~170px of this texture, so all the contrast lives there)
    g.fillStyle = '#2f2b27'; g.fillRect(0, 0, 512, 256);
    const gr = g.createRadialGradient(250, 118, 4, 256, 128, 92); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.35, '#f1ebe1'); gr.addColorStop(.62, '#9b9184'); gr.addColorStop(.85, '#3e3934'); gr.addColorStop(1, '#2f2b27');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(196, 84, 20, 40); g.fillRect(300, 128, 12, 30);   // soft-box windows
    g.fillStyle = 'rgba(20,18,16,.6)'; g.fillRect(170, 168, 172, 10);                                  // dark streak (table edge)
  }) }));
  back.position.set(0, -.2, -2.6); back.lookAt(cam.position); scene.add(back);
  const maskMat = new T.MeshBasicMaterial({ color: '#ffffff' });
  const out = document.createElement('canvas'); out.width = out.height = SIZE; const o2 = out.getContext('2d');
  for (const b of mats) {
    const R = rnd(hash(b.m));
    const geo = geometry(b, R), mat = material(b, R), mesh = new T.Mesh(geo, mat), inner = inclusions(b, R), holder = new T.Group();
    holder.add(mesh, inner);
    if (mat.userData.shell) { const s = new T.Mesh(geo, mat.userData.shell); s.scale.setScalar(1.003); s.renderOrder = 2; holder.add(s) }
    // drill channel: a frosted tube through the bead with darker walls. Hidden by opaque stones,
    // clearly visible through clear and translucent ones — that is what makes a bead read as a bead.
    { const ch = new T.Group(), len = b.fx === 'nugget' ? 1.35 : 1.96;
      ch.add(new T.Mesh(new T.CylinderGeometry(.11, .11, len, 28, 1, true), new T.MeshStandardMaterial({ color: '#f4f6f8', roughness: .5, side: T.DoubleSide })));
      ch.add(new T.Mesh(new T.CylinderGeometry(.13, .13, len * .985, 28, 1, true), new T.MeshStandardMaterial({ color: '#5d666e', roughness: .35, metalness: .3, side: T.BackSide })));
      ch.rotation.z = Math.PI / 2; holder.add(ch) }
    if (mat.userData.clear || TRANSLUCENT.has(b.m) || b.fx === 'cloud') holder.rotation.set(.18 + R() * .12, (R() - .5) * .7, (R() - .5) * .25);   // hole runs sideways, like a catalogue shot
    else holder.rotation.set(.25 + R() * .3, R() * 6.28, (R() - .5) * .4);
    if (b.fx === 'pearl') holder.scale.set(1, .96, 1);
    scene.add(holder);
    back.visible = true; scene.overrideMaterial = null; renderer.render(scene, cam);
    o2.globalCompositeOperation = 'copy'; o2.drawImage(cv, 0, 0);
    back.visible = false; inner.visible = false; scene.overrideMaterial = maskMat; renderer.render(scene, cam);
    o2.globalCompositeOperation = 'destination-in'; o2.drawImage(cv, 0, 0);
    scene.overrideMaterial = null;
    const blob = await new Promise(r => out.toBlob(r, 'image/png'));
    scene.remove(holder);
    holder.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const t of ['map', 'bumpMap']) o.material[t]?.dispose(); o.material.dispose() } });
    if (blob) onEach(b, URL.createObjectURL(blob));
    await new Promise(r => setTimeout(r, 0));   // keep the page responsive
  }
  renderer.dispose(); scene.environment.dispose();
}
