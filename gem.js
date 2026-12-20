// A · Inside the Gem. Hover an amethyst over night water, fly through the cave inside it, collect one bead,
// watch the whole cave shrink into that bead, let it drop onto the white plate, string a preview and hand it to the design page.
// Only window.OMG (index.html) is used to read beads and to change the design, and only after the customer confirms.
import { THREE, reduced, seeded, ease, clamp, seg, lerp, webgl, makeRenderer, envFrom, spriteTex, beadMaterial, beadTexture, ringLayout, disposeTree, disposeTextures, shell } from './scene-kit.js';
import { T } from './scenes-i18n.js';

const O = () => window.OMG;
const tr = (k, o) => T(O().lang, k, o);
const HERO_MAT = 'amu', PREVIEW = 'HCLLVCVLLCVCLLVCVLLC', CODE = { H: 'amu', V: 'amu', L: 'lv', C: 'wq' };
let token = 0;

export function openGem() {
  const my = ++token, om = O(), low = reduced();
  const S = shell({ cls: 'gem', label: tr('close'), onClose: stop });
  const el = S.el, canvas = el.querySelector('canvas');
  const heroMat = om.mat(HERO_MAT), variants = heroMat.vs.map(v => om.bead(v));
  let heroId = heroMat.cur;
  const alive = () => my === token && !S.closed;
  const recipe = () => PREVIEW.split('').map(c => c === 'H' ? heroId : om.mat(CODE[c]).cur);
  let phase = 'browse';

  /* ---------- overlay UI ---------- */
  el.insertAdjacentHTML('beforeend', `
    <div class="flash"></div><div class="ring"></div>
    <div class="cap" id="gCap" style="bottom:calc(max(22px,env(safe-area-inset-bottom)) + 128px)"><div class="kick">${tr('inside')}</div><div class="ttl">${tr('amethyst')}</div></div>
    <div class="cap" id="gHead" style="top:calc(max(14px,env(safe-area-inset-top)) + 70px);opacity:0"><div class="ttl s"></div><div class="sub"></div></div>
    <div class="bot" id="gBot"></div>`);
  const bot = el.querySelector('#gBot'), cap = el.querySelector('#gCap'), head = el.querySelector('#gHead'), flash = el.querySelector('.flash'), ringEl = el.querySelector('.ring');
  const touchy = matchMedia('(pointer:coarse)').matches;
  const enterUI = () => {
    bot.innerHTML = `<button class="hint" data-a="enter"><span>${tr(touchy ? 'swipe' : 'scroll')}</span><i></i></button><div style="display:flex;gap:6px"><button class="lnk" data-a="enter">${tr('enter')}</button><button class="lnk" data-a="skip">${tr('skip')}</button><button class="lnk" data-a="diy">${om.t('ctaDiy')}</button></div>`;
  };
  enterUI();

  if (!webgl()) return fallback();

  /* ---------- renderer and the two worlds ---------- */
  let renderer;
  try { renderer = makeRenderer(canvas); } catch (e) { return fallback(); }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const W = () => el.clientWidth, H = () => el.clientHeight;
  const cam = new THREE.PerspectiveCamera(50, W() / H(), .05, 200);
  const R = seeded(20261220);

  // night world: crystal, water, cave
  const night = new THREE.Scene();
  night.background = new THREE.Color('#100a29');
  night.fog = new THREE.FogExp2('#2a1650', .035);
  night.environment = envFrom(renderer, [[0, '#3a1f6e'], [.42, '#8a5cd6'], [.5, '#c9a8ff'], [.56, '#3a1f6e'], [1, '#0a0618']], [[120, 70, 90, 'rgba(255,220,255,.9)'], [380, 100, 70, 'rgba(255,229,158,.6)']]);
  night.add(new THREE.HemisphereLight('#c9a8ff', '#1a0d33', .6));
  const key = new THREE.DirectionalLight('#f3e6ff', 3.2); key.position.set(-4, 8, 3); night.add(key);
  const rim = new THREE.PointLight('#ff9be8', 18, 14); rim.position.set(3, 3, -2); night.add(rim);

  // water with a moving ripple normal map
  const nrm = rippleNormal(); nrm.colorSpace = THREE.NoColorSpace; nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; nrm.repeat.set(24, 24);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ color: '#140a2c', metalness: .9, roughness: .2, normalMap: nrm, normalScale: new THREE.Vector2(.35, .35), envMapIntensity: .75, transparent: true, opacity: .8, depthWrite: false }));
  water.rotation.x = -Math.PI / 2; water.renderOrder = -1; night.add(water);

  // the hovering amethyst: a hexagonal point, faceted, colour-banded, with ice cracks inside
  const crystal = new THREE.Group(); crystal.position.set(0, 1.75, 0); crystal.rotation.z = .42; crystal.scale.setScalar(1.18); night.add(crystal);
  const prof = [[0, -1.45], [.74, -.9], [.8, .5], [.76, .85], [0, 1.6]].map(([r, y]) => new THREE.Vector2(r, y));
  const cg = new THREE.LatheGeometry(prof, 6).toNonIndexed(); cg.computeVertexNormals();
  const cmat = new THREE.MeshPhysicalMaterial({ map: bandTex(), color: '#e6d2ff', roughness: .1, metalness: 0, transmission: .22, thickness: 1.2, ior: 1.55, attenuationColor: new THREE.Color('#a070f0'), attenuationDistance: 2.5, clearcoat: 1, emissive: '#7440d0', emissiveMap: bandTex(), emissiveIntensity: .75, flatShading: true, envMapIntensity: 1.6 });
  crystal.add(new THREE.Mesh(cg, cmat));
  const inner = new THREE.Mesh(cg.clone().scale(.9, .96, .9), new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false }));
  crystal.add(inner);
  const mirror = crystal.clone(true); mirror.scale.y = -1; mirror.position.y = -1.75; mirror.rotation.z = -crystal.rotation.z; mirror.traverse(m => { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = .28; m.material.depthWrite = false; } });
  night.add(mirror);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex(), color: '#b98cff', transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(7, 7, 1); halo.position.set(0, 1.9, -1.2); night.add(halo);
  const stars = points(320, () => new THREE.Vector3((R() - .5) * 60, 2 + R() * 22, -12 - R() * 30), .14, '#ffffff', .8); night.add(stars);

  // the cave inside: crystal columns on both banks, light shafts, gold dust, and the bead waiting at the end
  const cave = new THREE.Group(); cave.visible = false; night.add(cave);
  const colG = new THREE.LatheGeometry([[0, 0], [.5, .25], [.5, 2.4], [0, 3.1]].map(([r, y]) => new THREE.Vector2(r, y)), 6).toNonIndexed(); colG.computeVertexNormals();
  const colM = new THREE.MeshStandardMaterial({ color: '#7d4fd0', roughness: .22, metalness: .15, flatShading: true, emissive: '#2b1060', emissiveIntensity: .5, envMapIntensity: 1.4 });
  const NCOL = low ? 260 : 520, cols = new THREE.InstancedMesh(colG, colM, NCOL), colsR = new THREE.InstancedMesh(colG, colM.clone(), NCOL);
  colsR.material.transparent = true; colsR.material.opacity = .25; colsR.material.depthWrite = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), tint = new THREE.Color();
  for (let i = 0; i < NCOL; i++) {
    const side = i % 2 ? 1 : -1, z = 4 - R() * 72, gapW = 2.3 + Math.max(0, (-z - 40) * .03), x = side * (gapW + Math.pow(R(), 1.4) * 8), sc = .4 + R() * 1.5 * (1 + Math.abs(x) * .12);
    e3.set((R() - .5) * .4, R() * 6, side * (.05 + R() * .4)); q.setFromEuler(e3); v3.set(x, -.3 + R() * .4, z); s3.set(sc * (.7 + R() * .6), sc * (.8 + R() * 1.4), sc * (.7 + R() * .6));
    m4.compose(v3, q, s3); cols.setMatrixAt(i, m4);
    v3.y = -v3.y; s3.y = -s3.y; e3.x = -e3.x; e3.z = -e3.z; q.setFromEuler(e3); m4.compose(v3, q, s3); colsR.setMatrixAt(i, m4);
    tint.setHSL(.73 + R() * .06, .5, .38 + R() * .28 + Math.min(.2, -z * .004)); cols.setColorAt(i, tint); colsR.setColorAt(i, tint);
  }
  cave.add(cols, colsR);
  const beamT = beamTex(), beams = [];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.25, 2.6, 26, 24, 1, true), new THREE.MeshBasicMaterial({ map: beamT, color: '#e8d6ff', transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    b.position.set(-4 + i * 2.2, 10, -14 - i * 11); b.rotation.z = -.45; b.rotation.x = .12; cave.add(b); beams.push(b);
  }
  const dust = points(low ? 120 : 260, () => new THREE.Vector3((R() - .5) * 7, .2 + R() * 3.2, 2 - R() * 60), .07, '#ffe59e', .9, 'star'); cave.add(dust);
  const goal = new THREE.Vector3(0, 1.1, -55.5);
  const caveBead = new THREE.Mesh(new THREE.SphereGeometry(.42, 48, 32), new THREE.MeshPhysicalMaterial({ map: beadTexture(om.bead(heroId)), color: '#c7a0ff', roughness: .08, clearcoat: 1, emissive: '#6a2fd0', emissiveIntensity: .45, envMapIntensity: 1.8 }));
  caveBead.position.copy(goal); cave.add(caveBead);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex(), color: '#c9a0ff', transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.scale.set(2.6, 2.6, 1); glow.position.copy(goal); cave.add(glow);

  // table world: lavender cloth, white plate with a gold rim, the preview beads
  const table = new THREE.Scene();
  table.background = clothTex();
  table.environment = envFrom(renderer, [[0, '#ffffff'], [.45, '#efe6ff'], [.55, '#d9c8f5'], [1, '#b9a2e6']], [[140, 60, 80, 'rgba(255,255,255,1)']]);
  table.add(new THREE.HemisphereLight('#ffffff', '#cbb6ea', 1.1));
  const sun = new THREE.DirectionalLight('#ffffff', 2.4); sun.position.set(-3, 9, 4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = sun.shadow.camera.bottom = -4; sun.shadow.camera.right = sun.shadow.camera.top = 4; sun.shadow.radius = 6; sun.shadow.bias = -.0005; table.add(sun);
  const plateG = new THREE.Group(); table.add(plateG);
  const plate = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [2.55, 0], [2.78, .05], [2.92, .2], [2.98, .24], [3.02, .2], [2.94, -.04], [2.4, -.12], [0, -.12]].map(([r, y]) => new THREE.Vector2(r, y)), 96), new THREE.MeshPhysicalMaterial({ color: '#fffbfa', roughness: .32, clearcoat: .8, clearcoatRoughness: .25, map: speckTex(), transparent: true, opacity: 0 }));
  plate.receiveShadow = true; plateG.add(plate);
  const rimGold = new THREE.Mesh(new THREE.TorusGeometry(2.985, .018, 10, 160), new THREE.MeshStandardMaterial({ color: '#d9b25f', metalness: 1, roughness: .25, transparent: true, opacity: 0 })); rimGold.rotation.x = Math.PI / 2; rimGold.position.y = .235; plateG.add(rimGold);
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .5), new THREE.MeshBasicMaterial({ map: markTex(), transparent: true, opacity: 0, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.y = .004; plateG.add(mark);
  const BR = .21, beadGeo = new THREE.SphereGeometry(BR, 40, 28);
  let tray = [], heroMesh = null, heroShader = null, shadowBlob = null;
  function buildTray() {
    tray.forEach(m => { plateG.remove(m.mesh); }); tray = [];
    const ids = recipe(), RR = seeded(77), spots = [], heroSpot = new THREE.Vector3(.25, BR, .75);
    spots.push(heroSpot);
    for (let i = 1; i < ids.length; i++) { let p, k = 0; do { const a = RR() * Math.PI * 2, r = .5 + Math.sqrt(RR()) * 1.75; p = new THREE.Vector3(Math.cos(a) * r, BR, Math.sin(a) * r); k++; } while (k < 200 && spots.some(s => s.distanceTo(p) < BR * 2.6)); spots.push(p); }
    ids.forEach((id, i) => {
      const b = om.bead(id), mesh = new THREE.Mesh(beadGeo, beadMaterial(b, { fade: true })); mesh.castShadow = true; mesh.position.copy(spots[i]); mesh.rotation.set(RR() * 6, RR() * 6, 0);
      if (i === 0) mesh.visible = false; plateG.add(mesh); tray.push({ id, mesh, home: spots[i].clone() });
    });
  }
  buildTray();

  // the hero: a sphere whose inside is the cave, rendered live into a texture
  const rt = new THREE.WebGLRenderTarget(16, 16, { samples: 4 });
  heroShader = new THREE.ShaderMaterial({
    uniforms: { tScene: { value: rt.texture }, uMix: { value: 0 }, uFade: { value: 0 } }, side: THREE.DoubleSide, toneMapped: true,
    vertexShader: `varying vec3 vN;varying vec3 vV;varying vec4 vC;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*mv;vC=gl_Position;}`,
    fragmentShader: `uniform sampler2D tScene;uniform float uMix;uniform float uFade;varying vec3 vN;varying vec3 vV;varying vec4 vC;
      void main(){vec2 s=vC.xy/vC.w*.5+.5;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vV);float ndv=max(dot(n,v),0.);
      vec2 b=.5+n.xy*(.40+.08*ndv);vec2 uv=mix(s,b,uMix);
      vec3 c=texture2D(tScene,uv).rgb;
      c=mix(c,c*vec3(.86,.72,1.05)+vec3(.03,0,.06),.3*uMix);
      float fr=pow(1.-ndv,2.6);c+=vec3(1.,.97,1.)*fr*.85*uMix;
      vec3 L=normalize(vec3(-.45,.75,.5));vec3 h=normalize(L+v);c+=pow(max(dot(n,h),0.),90.)*1.6*uMix;
      float arc=smoothstep(.02,0.,abs(length(n.xy-vec2(-.05,.08))-.82))*step(n.y,.6)*step(-.2,n.x);c+=arc*.35*uMix;
      gl_FragColor=vec4(c,1.-uFade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`, transparent: true
  });
  const heroR = .34;
  heroMesh = new THREE.Mesh(new THREE.SphereGeometry(heroR, 64, 48), heroShader); heroMesh.visible = false; table.add(heroMesh);
  const heroSkin = new THREE.Mesh(new THREE.SphereGeometry(heroR * 1.002, 48, 32), beadMaterial(om.bead(heroId), { fade: true })); heroSkin.castShadow = true; heroMesh.add(heroSkin);
  shadowBlob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spriteTex(), color: '#3a2266', transparent: true, opacity: 0, depthWrite: false })); shadowBlob.rotation.x = -Math.PI / 2; shadowBlob.position.y = .006; table.add(shadowBlob);
  const sparks = points(10, () => new THREE.Vector3(0, -9, 0), .32, '#ffe59e', 1, 'star'); sparks.material.opacity = 0; table.add(sparks);

  /* ---------- state ---------- */
  let mode = 'night', p = 0, pT = 0, auto = 0, t0 = 0, raf = 0, last = performance.now(), paused = false, stringT = -1, ringPos = null;
  const tableCam = { pos: new THREE.Vector3(), at: new THREE.Vector3() };
  const ovPos = () => W() < H() ? new THREE.Vector3(0, 7.9, 7.6) : new THREE.Vector3(0, 5.2, 5.4), topPos = () => W() < H() ? new THREE.Vector3(0, 10.6, .01) : new THREE.Vector3(0, 7.4, .01);

  function resize() {
    const w = W(), h = H(); renderer.setSize(w, h, false); cam.aspect = w / h;
    cam.fov = w < h ? 62 : 48; cam.updateProjectionMatrix();
    rt.setSize(Math.round(w * renderer.getPixelRatio()), Math.round(h * renderer.getPixelRatio()));
  }
  resize(); addEventListener('resize', resize); const ro = new ResizeObserver(() => resize()); ro.observe(el);
  if (location.hostname === 'localhost') window.__gem = { cam, caveBead, renderer, night, get p() { return p; } };

  /* ---------- camera along the progress p (0..1, scroll/swipe/keys) ---------- */
  const A = new THREE.Vector3(), Bv = new THREE.Vector3(), look = new THREE.Vector3();
  function nightCam(pp, t) {
    const portrait = W() < H();
    if (pp < .33) { // approach, then push into a facet
      const k1 = ease(seg(pp, 0, .22)), k2 = ease(seg(pp, .22, .33));
      A.set(lerp(0, .35, k1), lerp(portrait ? 1.25 : 1.15, 1.6, k1), lerp(portrait ? 8.2 : 9.6, 3.4, k1));
      Bv.set(.06, 1.75, .85); cam.position.lerpVectors(A, Bv, k2); look.set(0, lerp(portrait ? 1.5 : 1.2, 1.75, Math.max(k1 * .6, k2)), 0);
      crystal.visible = mirror.visible = halo.visible = stars.visible = true; cave.visible = false;
    } else { // inside: skim the water down the cave, swing a little, straighten, then the bead
      const k = seg(pp, .33, .85), kf = ease(seg(pp, .85, 1)), z = lerp(1.5, -47, k), sway = Math.sin(k * Math.PI * 1.6) * 1.1 * (1 - k);
      cam.position.set(sway, .78 + Math.sin(t * .0011) * .03 + kf * .18, lerp(z, -51.6, kf)); look.set(sway * .4 * (1 - kf), lerp(.95, goal.y, kf), cam.position.z - 6);
      crystal.visible = mirror.visible = halo.visible = stars.visible = false; cave.visible = true;
    }
    cam.lookAt(look);
    // the facet: a soft lavender refraction instead of a white flash, peaking as the camera passes the surface
    const f = Math.max(0, 1 - Math.abs(pp - .33) / .06); flash.style.opacity = (f * .9).toFixed(3);
    cap.style.opacity = (1 - seg(pp, .0, .08)).toFixed(3); cap.style.transform = `translateY(${-seg(pp, 0, .08) * 20}px)`;
    night.fog.density = pp < .33 ? .012 : lerp(.028, .04, seg(pp, .85, 1)); night.fog.color.set(pp < .33 ? '#2a1650' : '#6a4bb0'); night.background.set(pp < .33 ? '#100a29' : '#4a2f8a');
    caveBead.position.y = lerp(.7, goal.y, seg(pp, .8, 1)); glow.position.y = caveBead.position.y;
  }

  /* ---------- input: only inside this overlay ---------- */
  const setP = v => { if (phase !== 'browse') return; pT = clamp(v); auto = 0; };
  const onWheel = e => { e.preventDefault(); if (phase === 'browse') setP(pT + e.deltaY / (e.deltaMode ? 30 : 2600)); };
  let ty = null;
  const onTS = e => { if (e.touches.length === 1) ty = e.touches[0].clientY; };
  const onTM = e => { if (ty == null || phase !== 'browse') return; e.preventDefault(); const y = e.touches[0].clientY; setP(pT + (ty - y) / (H() * 1.1)); ty = y; };
  const onTE = () => { ty = null; };
  const onKey = e => {
    if (phase !== 'browse') return;
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); setP(pT + .08); }
    else if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); setP(pT - .08); }
    else if (e.key === 'Enter' && e.target === canvas) { e.preventDefault(); auto = 1; }
  };
  el.addEventListener('wheel', onWheel, { passive: false }); el.addEventListener('touchstart', onTS, { passive: true }); el.addEventListener('touchmove', onTM, { passive: false }); el.addEventListener('touchend', onTE); el.addEventListener('keydown', onKey);
  const onVis = () => { paused = document.hidden; if (!paused) { last = performance.now(); loop(); } };
  document.addEventListener('visibilitychange', onVis);

  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || !alive()) return; const a = b.dataset.a;
    if (a === 'enter') { if (low) pT = p = 1; else auto = 1; }
    else if (a === 'skip') { pT = p = 1; }
    else if (a === 'diy') { S.closeQuiet(); location.hash = 'diy'; }
    else if (a === 'collect') collect();
    else if (a === 'string') stringIt();
    else if (a === 'import') showImport();
    else if (a === 'size') { heroId = b.dataset.v; bot.querySelectorAll('[data-a=size]').forEach(x => x.setAttribute('aria-pressed', x === b)); caveBead.material.map = beadTexture(om.bead(heroId)); heroSkin.material.map = beadTexture(om.bead(heroId)); buildTray(); }
  });

  function waitUI() {
    if (bot.dataset.st === 'wait') return; bot.dataset.st = 'wait';
    const multi = variants.length > 1 && new Set(variants.map(v => v.d)).size > 1;
    bot.innerHTML = (multi ? `<div class="chips" role="group" aria-label="${tr('size')}">${variants.map(v => `<button data-a="size" data-v="${v.id}" aria-pressed="${v.id === heroId}">${v.d} mm</button>`).join('')}</div>` : '') +
      `<button class="go" data-a="collect">${tr('collect')} <span aria-hidden="true">＋</span></button>`;
    S.say(om.esc(heroMat.name));
  }

  /* ---------- collect: the cave becomes the inside of the bead ---------- */
  function collect() {
    if (phase !== 'browse' || p < .97) return; phase = 'collect'; t0 = performance.now(); bot.innerHTML = ''; bot.dataset.st = '';
    // light ring where the bead is
    const sp = caveBead.position.clone().project(cam); ringEl.style.left = ((sp.x + 1) / 2 * W()) + 'px'; ringEl.style.top = ((1 - sp.y) / 2 * H()) + 'px';
    ringEl.classList.remove('go2'); void ringEl.offsetWidth; ringEl.classList.add('go2');
    try { history.replaceState({ scn: 1, gem: 'preview' }, ''); } catch (e) { }
    if (low) { toTable(); landNow(); }
  }
  const heroCave = { pos: new THREE.Vector3(0, .95, -37), at: new THREE.Vector3(0, 1.15, -54) };
  function renderCaveRT() {
    // the full cave seen from inside, without the bead: this frame is what the bead contains
    const saveP = cam.position.clone(), saveQ = cam.quaternion.clone();
    cam.position.copy(heroCave.pos); cam.lookAt(heroCave.at);
    caveBead.visible = glow.visible = false; cave.visible = true; crystal.visible = mirror.visible = halo.visible = stars.visible = false;
    renderer.setRenderTarget(rt); renderer.render(night, cam); renderer.setRenderTarget(null);
    caveBead.visible = glow.visible = true; cam.position.copy(saveP); cam.quaternion.copy(saveQ);
  }
  function toTable() {
    mode = 'table'; el.classList.add('light'); heroMesh.visible = true;
    heroMesh.position.set(.25, 2.5, .75); tableCam.at.copy(heroMesh.position);
    tableCam.pos.copy(heroMesh.position).add(new THREE.Vector3(0, 0, .02));
  }
  function landNow() {
    heroMesh.position.set(tray[0].home.x, heroR, tray[0].home.z); heroShader.uniforms.uMix.value = 1; heroShader.uniforms.uFade.value = 1; heroSkin.material.opacity = 1; heroSkin.material.transparent = false;
    [plate.material, rimGold.material, ...tray.map(x => x.mesh.material)].forEach(m => { m.opacity = 1; m.transparent = false; m.needsUpdate = true; }); mark.material.opacity = .55;
    tableCam.pos.copy(ovPos()); tableCam.at.set(0, 0, .2); phase = 'plate'; t0 = performance.now(); plateUI();
  }
  function plateUI() {
    head.style.opacity = '0';
    bot.innerHTML = `<span class="tag">${tr('preview')}</span><button class="go" data-a="string">${tr('stringIt')} <svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg></button>`;
    S.say(tr('hero') + ': ' + om.esc(heroMat.name));
  }

  function tickCollect(t) {
    const s = (t - t0) / 1000, fadeIn = m => { m.opacity = Math.max(m.opacity, 0); };
    if (s < .38) { // back to the whole cave for a moment
      const k = ease(s / .38); cam.position.lerpVectors(cam.position, heroCave.pos, k * .5); cam.lookAt(heroCave.at); renderer.render(night, cam); return;
    }
    if (mode !== 'table') toTable();
    renderCaveRT();
    const k = ease(seg(s, .38, 2.05));
    // pull back from inside the bead; keep the cave's vanishing point in the middle
    const d = lerp(.001, 1.55, k); tableCam.pos.set(heroMesh.position.x + d * .12, heroMesh.position.y + d * .2, heroMesh.position.z + d); tableCam.at.copy(heroMesh.position);
    heroShader.uniforms.uMix.value = ease(seg(s, .5, 1.6));
    const vis = ease(seg(s, 1.25, 2.2)); plate.material.opacity = rimGold.material.opacity = vis; mark.material.opacity = vis * .55; tray.forEach(x => { x.mesh.material.opacity = vis; });
    // hold the bead with the cave inside (~0.3 s), then drop it onto the plate with two small bounces
    const drop = s - 2.45, home = tray[0].home;
    if (drop > 0) {
      const kc = ease(seg(s, 2.3, 3.7)); A.set(.25 + 1.55 * .12, 2.5 + 1.55 * .2, .75 + 1.55); Bv.copy(ovPos()); tableCam.pos.lerpVectors(A, Bv, kc);
      look.set(.25, 2.5, .75).lerp(new THREE.Vector3(0, 0, .2), kc); tableCam.at.copy(look);
      heroMesh.position.x = lerp(.25, home.x, seg(drop, 0, .56)); heroMesh.position.z = lerp(.75, home.z, seg(drop, 0, .56));
      heroMesh.position.y = heroR + bounceY(drop) * (2.5 - heroR);
      const h = heroMesh.position.y - heroR; shadowBlob.position.set(heroMesh.position.x, .006, heroMesh.position.z); const sc = .55 + h * .5; shadowBlob.scale.set(sc, sc, 1); shadowBlob.material.opacity = clamp(.55 - h * .18, .05, .55) * vis;
      if (drop > .56) tray.slice(1).forEach(x => { const dv = x.home.clone().sub(home); dv.y = 0; const dist = dv.length(); if (dist < .9) { dv.normalize().multiplyScalar(.07 * (1 - dist / .9) * Math.sin(Math.min(1, (drop - .56) / .5) * Math.PI)); x.mesh.position.copy(x.home).add(dv); } });
      const sk = seg(drop, 1.0, 1.6); heroShader.uniforms.uFade.value = sk; heroSkin.material.opacity = sk;
    }
    if (drop > 1.7) { heroSkin.material.transparent = false; heroSkin.material.needsUpdate = true; [plate.material, rimGold.material, ...tray.map(x => x.mesh.material)].forEach(m => { m.opacity = 1; m.transparent = false; m.needsUpdate = true; }); phase = 'plate'; t0 = t; plateUI(); }
  }
  // contact at 0.56 s, light bounces settling by ~1.15 s (the reference: 13.07 drop, 13.63 contact, 14.04 / 14.21 bounces)
  function bounceY(t) {
    if (t < .56) { const k = t / .56; return 1 - k * k; }
    if (t < .86) { const k = (t - .56) / .3; return .06 * 4 * k * (1 - k); }
    if (t < 1.06) { const k = (t - .86) / .2; return .018 * 4 * k * (1 - k); }
    return 0;
  }

  /* ---------- string it: scattered beads slide along staggered arcs into one closed ring ---------- */
  function stringIt() {
    if (phase !== 'plate') return; phase = 'string'; t0 = performance.now(); bot.innerHTML = '';
    const ids = recipe(), lay = ringLayout(ids.map(() => BR));
    ringPos = ids.map((_, i) => new THREE.Vector3(Math.cos(lay.ang[i]) * lay.R, BR, Math.sin(lay.ang[i]) * lay.R));
    tray[0].mesh.position.copy(heroMesh.position); tray[0].mesh.visible = true; heroMesh.visible = false; shadowBlob.visible = false;
    tray[0].mesh.material.opacity = 1; tray[0].mesh.material.transparent = false; tray[0].mesh.scale.setScalar(heroR / BR);
    tray.forEach(x => x.from = x.mesh.position.clone());
    if (low) { tray.forEach((x, i) => { x.mesh.position.copy(ringPos[i]); x.mesh.scale.setScalar(1); }); tableCam.pos.copy(topPos()); tableCam.at.set(0, 0, 0); return finishString(); }
  }
  function tickString(t) {
    const s = (t - t0) / 1000, kc = ease(seg(s, 0, 1.0));
    tableCam.pos.lerpVectors(ovPos(), topPos(), kc); tableCam.at.set(0, 0, lerp(.2, 0, kc));
    let doneAll = true;
    tray.forEach((x, i) => {
      // the beads furthest out move first, so the ring closes without collisions
      const k = ease(seg(s, .05 + i * .022, .95 + i * .022)); if (k < 1) doneAll = false;
      const a = x.from, b = ringPos[i], mid = a.clone().lerp(b, .5); const side = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).multiplyScalar(.18);
      const pnt = a.clone().lerp(mid.add(side), k).lerp(b.clone().lerp(mid, 1 - k), k); pnt.y = BR + Math.sin(k * Math.PI) * .35; x.mesh.position.copy(pnt);
      if (i === 0) x.mesh.scale.setScalar(lerp(heroR / BR, 1, k));
    });
    if (doneAll) finishString();
  }
  function finishString() {
    phase = 'strung'; t0 = performance.now();
    head.querySelector('.ttl').textContent = om.t('heroH'); head.querySelector('.sub').textContent = tr('preview'); head.style.opacity = '1';
    bot.innerHTML = `<button class="go" data-a="import">${om.esc(om.t('ctaDiy'))} <svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg></button>`;
    S.say(om.t('heroH'));
  }
  function tickSparks(t) { // four-point stars run around the closed ring two or three times, then fade
    const s = (t - t0) / 1000; if (!ringPos || s > 2.4) { sparks.material.opacity = 0; return; }
    const pos = sparks.geometry.attributes.position, R0 = ringPos[0].length();
    for (let i = 0; i < pos.count; i++) { const a = -Math.PI / 2 + s * 6.5 + i * Math.PI * 2 / pos.count; pos.setXYZ(i, Math.cos(a) * R0, BR * 2.2, Math.sin(a) * R0); }
    pos.needsUpdate = true; sparks.material.opacity = Math.sin(seg(s, 0, 2.4) * Math.PI);
  }

  /* ---------- hand-off to the design page: one confirmed choice, one edit ---------- */
  function showImport() {
    if (phase !== 'strung') return; phase = 'import';
    const dr = om.draft(), has = dr.s.length > 0, unit = recipe().slice(0, 10), whole = om.fitWrist(unit, 20);
    const wholeTxt = om.wrist ? tr('wholeP', { n: whole.length, v: om.netCm(whole).toFixed(1).replace('.', ['en', 'zh'].includes(om.lang) ? '.' : ',') + ' cm', p: om.fmt(om.price(whole)) }) : tr('wholeNoWrist', { n: whole.length, p: om.fmt(om.price(whole)) });
    const opts = has ? [['keep', tr('keep'), ''], ['add', tr('addTo'), tr('addToP')], ['new', tr('asNew'), tr('asNewP') + ' · ' + wholeTxt]]
      : [['one', tr('onlyOne'), tr('onlyOneP') + ' · ' + om.fmt(om.bead(heroId).price)], ['all', tr('whole'), wholeTxt]];
    const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', tr('impH'));
    sh.innerHTML = `<h3>${tr('impH')}</h3><div role="radiogroup">${opts.map((o, i) => `<button class="opt" role="radio" data-o="${o[0]}" aria-checked="${i === 0}"><i></i><span><b>${om.esc(o[1])}</b>${o[2] ? `<small>${om.esc(o[2])}</small>` : ''}</span></button>`).join('')}</div><div class="acts"><button class="lnk" data-c="back">${tr('back')}</button><button class="go" data-c="ok">${tr('go')}</button></div>`;
    el.appendChild(sh); requestAnimationFrame(() => sh.classList.add('in')); bot.innerHTML = ''; head.style.opacity = '0';
    let pick = opts[0][0], busy = false; sh.querySelector('.opt').focus();
    sh.onclick = e => {
      const o = e.target.closest('.opt'); if (o) { pick = o.dataset.o; sh.querySelectorAll('.opt').forEach(x => x.setAttribute('aria-checked', x === o)); return; }
      const c = e.target.closest('[data-c]'); if (!c || busy) return;
      if (c.dataset.c === 'back') { sh.remove(); phase = 'strung'; finishString(); return; }
      busy = true; c.disabled = true;
      let ok = true, msg = '';
      // re-read the design right now: it may have changed in another tab since the sheet opened
      if (pick === 'one' || pick === 'add') { ok = om.importBeads([heroId], 'add'); msg = tr('added'); }
      else if (pick === 'all') { ok = om.importBeads(om.fitWrist(recipe().slice(0, 10), 20), 'new'); msg = tr('added'); }
      else if (pick === 'new') { ok = om.importBeads(om.fitWrist(recipe().slice(0, 10), 20), 'new'); msg = tr('started'); }
      if (!ok) { busy = false; c.disabled = false; return; }
      S.closeQuiet(); location.hash = 'diy'; if (msg) setTimeout(() => om.toast(msg), 450);
    };
  }

  /* ---------- loop ---------- */
  function loop() {
    if (!alive() || paused) return; raf = requestAnimationFrame(loop);
    const t = performance.now(), dt = Math.min(.05, (t - last) / 1000); last = t;
    nrm.offset.x += dt * .02; nrm.offset.y += dt * .035;
    if (mode === 'night') {
      if (auto && phase === 'browse') { pT = Math.min(1, pT + dt / 3.4); }
      p += (pT - p) * Math.min(1, dt * (low ? 60 : 4.5)); if (Math.abs(pT - p) < .0005) p = pT;
      crystal.rotation.y += dt * (low ? 0 : .18); mirror.rotation.y = crystal.rotation.y;
      const dp = dust.geometry.attributes.position; for (let i = 0; i < dp.count; i++) { let z = dp.getZ(i) + dt * 1.2; if (z > cam.position.z + 1) z -= 60; dp.setZ(i, z); } dp.needsUpdate = true;
      caveBead.rotation.y += dt * .3;
      if (phase === 'browse') {
        nightCam(p, t); renderer.render(night, cam);
        if (p > .97) waitUI(); else if (bot.dataset.st === 'wait') { bot.dataset.st = ''; enterUI(); }
        if (p > .05 && bot.querySelector('.hint')) bot.querySelector('.hint').style.opacity = String(1 - seg(p, .05, .15));
      } else if (phase === 'collect') tickCollect(t);
      return;
    }
    if (phase === 'collect') tickCollect(t); else if (phase === 'string') tickString(t);
    if (phase === 'strung' || phase === 'import') tickSparks(t);
    cam.position.lerp(tableCam.pos, phase === 'collect' ? 1 : Math.min(1, dt * 6)); cam.lookAt(tableCam.at);
    renderer.render(table, cam);
  }
  loop();

  function stop() {
    token++; cancelAnimationFrame(raf); removeEventListener('resize', resize); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
    try { disposeTree(night); disposeTree(table); rt.dispose(); night.environment.dispose(); table.environment.dispose(); disposeTextures(); renderer.dispose(); renderer.forceContextLoss(); } catch (e) { }
  }

  /* ---------- no WebGL: the same choices with the bead photo ---------- */
  function fallback() {
    const b = om.bead(heroId); cap.style.opacity = '1';
    el.classList.add('light'); el.style.background = 'linear-gradient(#efe6ff,#d9c8f5)';
    el.insertAdjacentHTML('beforeend', `<div class="spin" style="text-align:center;max-width:320px">${b.img ? `<img src="${b.img}" alt="" style="width:160px;height:160px;border-radius:50%;display:block;margin:0 auto 14px">` : `<div style="width:160px;height:160px;border-radius:50%;margin:0 auto 14px;background:radial-gradient(circle at 35% 30%,${b.c[0]},${b.c[1]} 55%,${b.c[2]})"></div>`}<p>${tr('noGL')}</p></div>`);
    cap.remove(); bot.innerHTML = `<button class="go" data-a="fbgo">${tr('collect')} ＋</button>`;
    phase = 'strung';
    el.addEventListener('click', e => { if (e.target.closest('[data-a=fbgo]')) { bot.innerHTML = ''; el.querySelector('.spin').remove(); showImport(); } });
  }

  /* ---------- procedural textures ---------- */
  function cv(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  function bandTex() { return cv(64, 256, (x, w, h) => { const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#5a1fb0'); g.addColorStop(.3, '#9a62ea'); g.addColorStop(.48, '#e2ccff'); g.addColorStop(.6, '#a873f0'); g.addColorStop(.8, '#d7bcff'); g.addColorStop(1, '#f4eaff'); x.fillStyle = g; x.fillRect(0, 0, w, h); }); }
  function crackTex() { return cv(256, 256, (x, w, h) => { const r = seeded(9); x.strokeStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 40; i++) { x.lineWidth = r() * 1.4 + .3; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - .5) * 50; py += (r() - .5) * 50; x.lineTo(px, py); } x.stroke(); } x.fillStyle = 'rgba(255,240,255,.8)'; for (let i = 0; i < 120; i++) x.fillRect(r() * w, r() * h, 1.2, 1.2); }); }
  function beamTex() { return cv(8, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.35, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }); }
  function clothTex() { return cv(512, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#cdb8f0'); g.addColorStop(.5, '#e9dcfb'); g.addColorStop(1, '#c4aceb'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.filter = 'blur(18px)'; for (let i = 0; i < 7; i++) { x.strokeStyle = `rgba(255,255,255,${.25 + i % 3 * .1})`; x.lineWidth = 30 + i * 6; x.beginPath(); x.moveTo(-50, i * 90); x.bezierCurveTo(150, i * 90 - 60, 330, i * 90 + 70, 560, i * 90 - 20); x.stroke(); } }); }
  function speckTex() { return cv(512, 512, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); const r = seeded(5); for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(120,100,90,${r() * .25})`; x.fillRect(r() * w, r() * h, 1.3, 1.3); } }); }
  function markTex() { return cv(512, 160, (x, w, h) => { x.fillStyle = 'rgba(150,128,118,.9)'; x.font = '700 104px "Dancing Script",cursive'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('OMGem!', w / 2, h / 2); }); }
  function rippleNormal() {
    const N = 128, hgt = new Float32Array(N * N), r = seeded(3), waves = Array.from({ length: 7 }, () => [r() * 6.28, 1 + Math.floor(r() * 5), 1 + Math.floor(r() * 5), r() * 6.28]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) hgt[y * N + x] = waves.reduce((a, [, kx, ky, ph]) => a + Math.sin((x * kx + y * ky) / N * 6.283 + ph), 0);
    return cv(N, N, (ctx) => { const im = ctx.createImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = hgt[y * N + (x + 1) % N] - hgt[y * N + (x + N - 1) % N], dy = hgt[((y + 1) % N) * N + x] - hgt[((y + N - 1) % N) * N + x], i = (y * N + x) * 4; im.data[i] = 128 + dx * 18; im.data[i + 1] = 128 + dy * 18; im.data[i + 2] = 255; im.data[i + 3] = 255; } ctx.putImageData(im, 0, 0); });
  }
  function points(n, at, size, color, op, kind) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = at(i); a.set([v.x, v.y, v.z], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ size, color, map: spriteTex(kind), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  }
}
