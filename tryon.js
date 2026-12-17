// AR try-on: shows a bracelet on the viewer's wrist.
//  - camera mode: live video + MediaPipe hand landmarks → 3D ring placed and oriented on the wrist,
//    the back half hidden by an invisible "wrist" cylinder (depth-only occluder).
//  - photo mode: the viewer's own wrist photo; auto-placed if a hand is found, then drag / pinch / sliders.
// Everything runs on the device; no frame is uploaded anywhere.
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const PALM_MM = 58;            // index-knuckle to pinky-knuckle, average adult
const WRIST_OFFSET_MM = 14;    // bracelet sits a little up the forearm from the wrist crease

let detPromise = null, detMode = null;
async function detector(mode) {
  if (!detPromise) detPromise = (async () => {
    const V = await import(MP + '/vision_bundle.mjs');
    const fs = await V.FilesetResolver.forVisionTasks(MP + '/wasm');
    const mk = delegate => V.HandLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .5, minTrackingConfidence: .5 });
    // CPU (wasm) is fast enough for one hand and, unlike the GPU delegate, finds hands reliably on every device tested
    return await mk('CPU');
  })().catch(e => { detPromise = null; throw e });
  const d = await detPromise;
  if (detMode !== mode) { await d.setOptions({ runningMode: mode }); detMode = mode }
  return d;
}

const CSS = `
.to-wrap{position:fixed;inset:0;z-index:1000;background:#0c0716;color:#fff;font-family:inherit;touch-action:none;user-select:none;-webkit-user-select:none}
.to-stage{position:absolute;inset:0;overflow:hidden}
.to-stage.mirror{transform:scaleX(-1)}
.to-stage video,.to-stage img.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.to-stage canvas{position:absolute;inset:0;width:100%;height:100%}
.to-top{position:absolute;left:0;right:0;top:0;display:flex;justify-content:space-between;align-items:center;padding:max(12px,env(safe-area-inset-top)) 14px 12px;background:linear-gradient(#0009,#0000)}
.to-top b{font-size:15px}
.to-btn{border:0;border-radius:999px;min-height:44px;min-width:44px;padding:0 16px;font:700 15px/1 inherit;background:rgba(255,255,255,.18);color:#fff;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);cursor:pointer}
.to-btn.main{background:#f4d35e;color:#24113f}
.to-bot{position:absolute;left:0;right:0;bottom:0;padding:12px 14px max(16px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px;align-items:center;background:linear-gradient(#0000,#000a)}
.to-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center}
.to-hint{font-size:14px;text-align:center;max-width:420px;text-shadow:0 1px 3px #000}
.to-snap{width:68px;height:68px;border-radius:50%;border:4px solid #fff;background:rgba(255,255,255,.35);cursor:pointer}
.to-wrap label{display:flex;align-items:center;gap:8px;font-size:13px}
.to-wrap input[type=range]{width:140px;accent-color:#f4d35e}
.to-arm{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.to-frame{position:absolute;left:50%;top:45%;width:min(82vw,560px);height:min(34vh,300px);transform:translate(-50%,-50%);border:2px dashed rgba(255,255,255,.9);border-radius:30px;box-shadow:0 0 0 200vmax rgba(0,0,0,.38);pointer-events:none;transition:border-color .25s,box-shadow .25s}
.to-frame.ok{border:3px solid #7ee8c7;box-shadow:0 0 0 200vmax rgba(0,0,0,.12),0 0 26px rgba(126,232,199,.65)}
.to-frame span{position:absolute;left:50%;bottom:calc(100% + 12px);transform:translateX(-50%);white-space:nowrap;font-size:14px;font-weight:700;padding:7px 14px;border-radius:999px;background:rgba(0,0,0,.5)}
.to-frame.ok span{background:#7ee8c7;color:#0d3b30}
.to-shot{position:absolute;inset:0;background:#000d;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px}
.to-shot img{max-width:100%;max-height:70vh;border-radius:14px}
`;

/* opts: {beads:[{src,d,h}], wristMm, mode:'camera'|'photo', file, txt:{...}, brand} */
export async function openTryOn(opts) {
  const tx = opts.txt;
  if (!document.getElementById('to-css')) { const s = document.createElement('style'); s.id = 'to-css'; s.textContent = CSS; document.head.append(s) }
  const wrap = document.createElement('div'); wrap.className = 'to-wrap'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', tx.title);
  wrap.innerHTML = `<div class="to-stage"></div><div class="to-top"><b>${tx.title}</b><button class="to-btn" data-x>${tx.close}</button></div><div class="to-bot"><div class="to-hint"></div><div class="to-row to-ctl"></div></div>`;
  document.body.append(wrap); document.documentElement.style.overflow = 'hidden';
  const stage = wrap.querySelector('.to-stage'), hint = wrap.querySelector('.to-hint'), ctl = wrap.querySelector('.to-ctl');
  const say = m => hint.textContent = m;

  /* ---------- three.js scene ---------- */
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene(), cam = new T.OrthographicCamera(0, 1, 0, -1, -5000, 5000); cam.position.z = 2000;
  const ring = new T.Group(); ring.visible = false; scene.add(ring);
  const loader = new T.TextureLoader();
  const L = opts.beads.reduce((a, b) => a + b.d, 0), R = L / (2 * Math.PI);   // centre-line radius, mm
  let c = 0; const sprites = [];
  for (const b of opts.beads) {
    const th = (c + b.d / 2) / L * Math.PI * 2; c += b.d;
    const tex = loader.load(b.src); tex.colorSpace = T.SRGBColorSpace;
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: true, depthWrite: true, alphaTest: .08 }));
    const size = b.d * (b.h || 1); sp.scale.set(size, size, 1); sp.position.set(Math.cos(th) * R, Math.sin(th) * R, 0); sp.renderOrder = 1; sp.userData.th = th;
    ring.add(sp); sprites.push(sp);
  }
  // wrist occluder: elliptic cylinder along the ring axis, writes depth only
  const C = (opts.wristMm || 160), sa = C / Math.PI * .58, sb = C / Math.PI * .42;
  const occ = new T.Mesh(new T.CylinderGeometry(1, 1, 260, 40, 1, true), new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide }));
  occ.rotation.x = Math.PI / 2; occ.scale.set(Math.min(sa, R * .92), 1, Math.min(sb, R * .8)); occ.renderOrder = 0; ring.add(occ);
  // soft contact shadow under the front beads
  stage.append(renderer.domElement);

  let W = 1, H = 1, srcW = 1, srcH = 1, mirror = false, bgEl = null, alive = true, raf = 0, stream = null, armOn = false;
  const fitCover = () => { const s = Math.max(W / srcW, H / srcH); return { s, ox: (W - srcW * s) / 2, oy: (H - srcH * s) / 2 } };
  function resize() {
    W = stage.clientWidth; H = stage.clientHeight; renderer.setSize(W, H, false);
    cam.left = 0; cam.right = W; cam.top = 0; cam.bottom = -H; cam.updateProjectionMatrix();
    renderer.render(scene, cam); layoutArm();
  }
  const ro = new ResizeObserver(resize); ro.observe(stage); resize();

  /* place the ring: centre (px, screen y down), axis n, palm direction u (vectors in three space), k = px per mm */
  const S = { c: new T.Vector3(), n: new T.Vector3(0, 1, 0), u: new T.Vector3(1, 0, 0), k: 1, ok: false };
  function apply(st) {
    const n = st.n.clone().normalize(), u = st.u.clone().sub(n.clone().multiplyScalar(st.u.dot(n))).normalize(), v = new T.Vector3().crossVectors(n, u);
    const m = new T.Matrix4().makeBasis(u, v, n);
    ring.quaternion.setFromRotationMatrix(m); ring.position.copy(st.c); ring.scale.setScalar(st.k); ring.visible = true;
  }
  const close = () => {
    alive = false; cancelAnimationFrame(raf); ro.disconnect(); stream && stream.getTracks().forEach(t => t.stop());
    renderer.dispose(); wrap.remove(); document.documentElement.style.overflow = ''; removeEventListener('keydown', onKey);
  };
  const onKey = e => { if (e.key === 'Escape') close() }; addEventListener('keydown', onKey);
  wrap.querySelector('[data-x]').onclick = close;

  /* landmarks (normalized to source image) → three-space points */
  function lmTo3(lm) {
    const { s, ox, oy } = fitCover();
    return p => new T.Vector3(p.x * srcW * s + ox, -(p.y * srcH * s + oy), -p.z * srcW * s);
  }
  function fromHand(lms, smooth) {
    const P = lmTo3(), w = P(lms[0]), mid = P(lms[9]), idx = P(lms[5]), pky = P(lms[17]);
    const n = w.clone().sub(mid).normalize(), palm = idx.clone().sub(pky);
    const k = palm.length() / PALM_MM;
    const c = w.clone().add(n.clone().multiplyScalar(WRIST_OFFSET_MM * k));
    if (smooth && S.ok) { const a = .45; S.c.lerp(c, a); S.n.lerp(n, a).normalize(); S.u.lerp(palm.normalize(), a).normalize(); S.k += (k - S.k) * a }
    else { S.c.copy(c); S.n.copy(n); S.u.copy(palm.normalize()); S.k = k; S.ok = true }
    apply(S);
  }

  /* ---------- capture ---------- */
  function snap() {
    const dpr = renderer.getPixelRatio(), cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d');
    g.save(); if (mirror) { g.translate(cw, 0); g.scale(-1, 1) }
    const { s, ox, oy } = fitCover(); g.drawImage(bgEl, ox * dpr, oy * dpr, srcW * s * dpr, srcH * s * dpr);
    renderer.render(scene, cam); g.drawImage(renderer.domElement, 0, 0, cw, ch); g.restore();
    g.font = `700 ${Math.round(18 * dpr)}px sans-serif`; g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'right';
    g.fillText(opts.brand || '', cw - 14 * dpr, ch - 16 * dpr);
    cv.toBlob(blob => {
      if (!blob) return; const url = URL.createObjectURL(blob), box = document.createElement('div'); box.className = 'to-shot';
      box.innerHTML = `<img alt="" src="${url}"><div class="to-row"><button class="to-btn main" data-share>${tx.share}</button><a class="to-btn" style="display:inline-flex;align-items:center;text-decoration:none" download="${(opts.brand || 'bracelet').replace(/\W+/g, '')}-tryon.jpg" href="${url}">${tx.save}</a><button class="to-btn" data-back>${tx.back}</button></div>`;
      wrap.append(box);
      const file = new File([blob], 'tryon.jpg', { type: 'image/jpeg' });
      const sh = box.querySelector('[data-share]'); if (!(navigator.canShare && navigator.canShare({ files: [file] }))) sh.remove();
      else sh.onclick = () => navigator.share({ files: [file], title: opts.brand }).catch(() => { });
      box.querySelector('[data-back]').onclick = () => { box.remove(); URL.revokeObjectURL(url) };
    }, 'image/jpeg', .9);
  }

  /* ---------- camera mode ---------- */
  async function startCamera(facing) {
    stream && stream.getTracks().forEach(t => t.stop());
    say(tx.starting);
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocam');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    let v = stage.querySelector('video'); if (!v) { v = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); stage.prepend(v) }
    v.srcObject = stream; await v.play(); bgEl = v; srcW = v.videoWidth; srcH = v.videoHeight;
    mirror = facing === 'user'; stage.classList.toggle('mirror', mirror);
    // no tracking: an upright arm outline, the bracelet fixed on its wrist and drawn at the viewer's wrist size.
    // Moving the phone nearer or further makes the real wrist fill the outline, so thick and thin wrists both fit.
    let arm = wrap.querySelector('.to-arm');
    if (!arm) {
      arm = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); arm.setAttribute('class', 'to-arm'); arm.setAttribute('aria-hidden', 'true');
      arm.innerHTML = `<defs><mask id="to-armM"><rect x="-1e4" y="-1e4" width="3e4" height="3e4" fill="#fff"/><path class="to-armP" d="${ARM_D}" fill="#000"/></mask></defs><rect x="-1e4" y="-1e4" width="3e4" height="3e4" fill="rgba(0,0,0,.42)" mask="url(#to-armM)"/><path class="to-armP" d="${ARM_D}" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="9 7" vector-effect="non-scaling-stroke"/>`;
      stage.after(arm);
    }
    armOn = true; layoutArm(); say(tx.frameHint);
    // the strand turns slowly round the wrist so every bead comes to the front; drag sideways to turn it by hand
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let ph = 0, tp = performance.now(), drag = null, idle = 0;
    stage.onpointerdown = e => { stage.setPointerCapture(e.pointerId); drag = e.clientX };
    stage.onpointermove = e => { if (drag === null) return; ph += (e.clientX - drag) / (R * S.k); drag = e.clientX };
    stage.onpointerup = stage.onpointercancel = () => { drag = null; idle = performance.now() + 1500 };
    const loop = () => {
      if (!alive || bgEl !== v) return; raf = requestAnimationFrame(loop);
      const now = performance.now(); if (!still && drag === null && now > idle) ph += (now - tp) / 1000 * .5; tp = now;
      spinTo(ph); renderer.render(scene, cam);
    };
    loop();
  }
  /* outline in design units: wrist centre (55,120), 52 units across; the forearm runs off the bottom of the screen */
  const ARM_D = 'M25 600L27 165C28 145 29 132 29 120C27 100 22 86 22 70C22 32 34 12 55 12C76 12 88 32 88 70C88 86 83 100 81 120C81 132 82 145 83 165L85 600Z';
  function spinTo(p) { for (const sp of sprites) { const a = sp.userData.th + p; sp.position.set(Math.cos(a) * R, Math.sin(a) * R, 0) } }
  function layoutArm() {
    const a = wrap.querySelector('.to-arm'); if (!armOn || !a) return;
    const u = Math.min(W * .36 / 52, H * .4 / 108, 4.6), cx = W / 2, cy = H * .5;
    a.setAttribute('viewBox', `0 0 ${W} ${H}`);
    a.querySelectorAll('.to-armP').forEach(p => p.setAttribute('transform', `translate(${cx - 55 * u} ${cy - 120 * u}) scale(${u})`));
    // the occluder (the wrist inside the strand) is exactly as wide as the outline's wrist
    const tilt = .3, n = new T.Vector3(0, -Math.cos(tilt), Math.sin(tilt));
    S.c.set(cx, -(cy + 6 * u), 0); S.n.copy(n); S.u.copy(new T.Vector3().crossVectors(n, new T.Vector3(0, 0, 1)).normalize());
    S.k = 52 * u / (2 * occ.scale.x); S.ok = true; apply(S); renderer.render(scene, cam);
  }

  /* ---------- photo mode ---------- */
  async function startPhoto(file) {
    stream && stream.getTracks().forEach(t => t.stop()); stream = null; cancelAnimationFrame(raf);
    stage.querySelector('video')?.remove(); spinTo(0); wrap.querySelector('.to-arm')?.remove(); armOn = false; mirror = false; stage.classList.remove('mirror');
    const img = document.createElement('img'); img.className = 'bg'; img.alt = '';
    img.src = URL.createObjectURL(file); await img.decode(); stage.querySelector('img.bg')?.remove(); stage.prepend(img);
    bgEl = img; srcW = img.naturalWidth; srcH = img.naturalHeight; resize();
    // manual pose: angle in screen plane, tilt toward camera, size
    const M = { x: W / 2, y: H / 2, k: Math.min(W, H) * .42 / (2 * R), ang: Math.PI / 2, tilt: .22 };
    const put = () => {
      const n = new T.Vector3(Math.cos(M.ang) * Math.cos(M.tilt), -Math.sin(M.ang) * Math.cos(M.tilt), Math.sin(M.tilt));
      const u = new T.Vector3().crossVectors(n, new T.Vector3(0, 0, 1)).normalize();
      S.c.set(M.x, -M.y, 0); S.n.copy(n); S.u.copy(u); S.k = M.k; apply(S); renderer.render(scene, cam);
    };
    put(); say(tx.placing);
    ctl.innerHTML = `<label>${tx.size}<input type="range" data-k min="20" max="300" value="100"></label><label>${tx.angle}<input type="range" data-a min="0" max="360" value="90"></label><label>${tx.tilt}<input type="range" data-t min="0" max="80" value="13"></label>`;
    const k0 = M.k;
    ctl.querySelector('[data-k]').oninput = e => { M.k = k0 * e.target.value / 100; put() };
    ctl.querySelector('[data-a]').oninput = e => { M.ang = e.target.value * Math.PI / 180; put() };
    ctl.querySelector('[data-t]').oninput = e => { M.tilt = e.target.value * Math.PI / 180; put() };
    const pts = new Map(); let g0 = null;
    stage.onpointerdown = e => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); g0 = null };
    stage.onpointermove = e => {
      if (!pts.has(e.pointerId)) return; const p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) { M.x += dx; M.y += dy }
      else if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(b.x - a.x, b.y - a.y), an = Math.atan2(b.y - a.y, b.x - a.x);
        if (g0) { M.k *= d / g0.d; M.ang -= an - g0.an } g0 = { d, an };
      }
      put();
    };
    stage.onpointerup = stage.onpointercancel = e => { pts.delete(e.pointerId); g0 = null };
    stage.onwheel = e => { e.preventDefault(); M.k *= e.deltaY < 0 ? 1.06 : 1 / 1.06; put() };
    // try to find the hand automatically
    try {
      const det = await detector('IMAGE'); if (!alive) return;
      // the palm detector misses hands in large photos and at the edge: scale down to ~512 px and pad
      const m = 512, sc = m / Math.max(srcW, srcH), w = srcW * sc, h = srcH * sc, P = Math.round(m * .2);
      const cv = document.createElement('canvas'); cv.width = Math.round(w + 2 * P); cv.height = Math.round(h + 2 * P);
      const g = cv.getContext('2d'); g.fillStyle = '#777'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, P, P, w, h);
      const r = det.detect(cv);
      if (r.landmarks && r.landmarks.length) {
        const lms = r.landmarks[0].map(p => ({ x: (p.x * cv.width - P) / w, y: (p.y * cv.height - P) / h, z: p.z * cv.width / w }));
        fromHand(lms, false); M.x = S.c.x; M.y = -S.c.y; M.k = S.k;
        M.ang = Math.atan2(-S.n.y, S.n.x); M.tilt = Math.asin(Math.max(-1, Math.min(1, S.n.z)));
        ctl.querySelector('[data-a]').value = ((M.ang * 180 / Math.PI) + 360) % 360; ctl.querySelector('[data-t]').value = Math.max(0, M.tilt * 180 / Math.PI);
        renderer.render(scene, cam); say(tx.placedAuto)
      }
    } catch (e) { /* manual placement still works */ }
  }

  /* ---------- controls ---------- */
  const filePick = () => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => ok(i.files[0] || null); i.click() });
  const photoFlow = async f => { f = f || await filePick(); if (!f) return; try { await startPhoto(f); addSnap() } catch (e) { say(tx.photoFail) } };
  function addSnap() {
    if (wrap.querySelector('.to-snap')) return;
    const row = document.createElement('div'); row.className = 'to-row';
    row.innerHTML = `<button class="to-btn" data-photo>${tx.usePhoto}</button><button class="to-snap" aria-label="${tx.snap}"></button>${opts.mode === 'camera' ? `<button class="to-btn" data-flip>${tx.flip}</button>` : ''}`;
    wrap.querySelector('.to-bot').append(row);
    row.querySelector('.to-snap').onclick = () => bgEl && snap();
    row.querySelector('[data-photo]').onclick = () => photoFlow();
    const fl = row.querySelector('[data-flip]'); let facing = 'environment';
    if (fl) fl.onclick = async () => { facing = facing === 'user' ? 'environment' : 'user'; try { await startCamera(facing) } catch (e) { say(tx.camFail) } };
  }

  if (opts.mode === 'photo') { await photoFlow(opts.file); if (!bgEl) close(); return }
  addSnap();
  try { await startCamera('environment') }
  catch (e) {
    say(e && e.name === 'NotAllowedError' ? tx.camDenied : tx.camFail);
    ctl.innerHTML = `<button class="to-btn main" data-p2>${tx.usePhoto}</button>`;
    ctl.querySelector('[data-p2]').onclick = () => { ctl.innerHTML = ''; photoFlow() };
  }
}
