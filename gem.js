import { makeNight } from './gem-night.js?v=3';
import { finishTable } from './gem-table.js?v=2';
// A · Inside the Gem. Hover an amethyst over night water, fly through the cave inside it, collect one bead,
// watch the whole cave shrink into that bead, let it drop onto the white plate, string a preview and hand it to the design page.
// Only window.OMG (index.html) is used to read beads and to change the design, and only after the customer confirms.
import { THREE, reduced, seeded, ease, clamp, seg, lerp, webgl, makeRenderer, envFrom, spriteTex, beadMaterial, beadTexture, ringLayout, disposeTree, disposeTextures, shell } from './scene-kit.js?v=4';
import { T } from './scenes-i18n.js?v=4';
import { crystalEntryById } from './crystal-entry-data.js';

const O = () => window.OMG;
const tr = (k, o) => T(O().lang, k, o);
const HERO_MAT = 'amu', PREVIEW = 'HCLVCVLLCVCLVCVL', CODE = { H: 'amu', V: 'amu', L: 'lv', C: 'wq' };
let token = 0;

export function openGem(opts = {}) {
  const my = ++token, om = O(), low = reduced();
  let selected = opts.crystal;
  if (!selected) try { selected = sessionStorage.getItem('omg_crystal_choice'); sessionStorage.removeItem('omg_crystal_choice'); } catch (e) { }
  const crystal = crystalEntryById(selected || 'amethyst');
  const S = shell({ cls: 'gem', label: tr('close'), onClose: stop });
  const el = S.el, canvas = el.querySelector('canvas');
  const heroBead = om.bead(crystal.hero), heroMat = om.mat(heroBead?.m || crystal.hero) || om.mat(HERO_MAT), variants = heroMat.vs.map(v => om.bead(v));
  let heroId = heroMat.cur;
  const alive = () => my === token && !S.closed;
  const customRecipe = crystal.id !== 'amethyst' && Array.isArray(crystal.beads) ? crystal.beads.slice() : null;
  const recipe = () => customRecipe ? Array.from({ length: 16 }, (_, i) => { const id = customRecipe[i % customRecipe.length]; return id === crystal.hero ? heroId : id; }).filter(id => om.bead(id)) : PREVIEW.split('').map(c => c === 'H' ? heroId : om.mat(CODE[c]).cur);
  let phase = 'browse', simple = false;
  function beadInfo() {
    const b = om.bead(heroId);
    return b.name + ' · ' + b.d + ' mm · ' + om.fmt(b.price);
  }

  /* ---------- overlay UI ---------- */
  el.insertAdjacentHTML('beforeend', `
    <div class="ring"></div>
    <div class="cap" id="gCap" style="bottom:calc(max(22px,env(safe-area-inset-bottom)) + 128px)"><div class="kick">${tr('inside')}</div><div class="ttl">${om.esc(crystal.label?.[om.lang] || crystal.label?.en || tr('amethyst'))}</div></div>
    <div class="cap" id="gHead" style="top:calc(max(14px,env(safe-area-inset-top)) + 70px);opacity:0"><div class="ttl s"></div><div class="sub"></div></div>
    <div class="bot" id="gBot"></div>`);
  const bot = el.querySelector('#gBot'), cap = el.querySelector('#gCap'), head = el.querySelector('#gHead'), ringEl = el.querySelector('.ring');
  const touchy = matchMedia('(pointer:coarse)').matches;
  const enterUI = () => {
    bot.innerHTML = `<button class="hint" data-a="enter"><span>${tr(touchy ? 'swipe' : 'scroll')}</span><i></i></button><div class="gem-nav"><button class="lnk" data-a="enter">${tr('enter')}</button><button class="lnk" data-a="skip">${tr('skip')}</button><button class="lnk" data-a="diy">${om.t('ctaDiy')}</button><button class="lnk" data-a="home">${om.t('nav_home')}</button></div>`;
  };
  enterUI();

  if (!webgl()) return fallback();

  /* ---------- renderer and the two worlds ---------- */
  let renderer;
  try { renderer = makeRenderer(canvas); } catch (e) { return fallback(); }

  const W = () => el.clientWidth, H = () => el.clientHeight;
  const cam = new THREE.PerspectiveCamera(50, W() / H(), .05, 200);
  const night = makeNight(renderer,cam,low,{ theme: crystal.id, palette: crystal.palette });
  const caveBead = night.bead;

  // table world: lavender cloth, white plate with a gold rim, the preview beads
  const table = new THREE.Scene();
  table.environment = envFrom(renderer, [[0, '#ffffff'], [.45, '#efe6ff'], [.55, '#d9c8f5'], [1, '#b9a2e6']], [[140, 60, 80, 'rgba(255,255,255,1)']]);
  // The focus pass renders the table into a texture. Keep a soft lavender
  // backdrop in that target so the snap zoom never exposes a black clear.
  table.background = new THREE.Color('#d9c8f5');
  table.add(new THREE.HemisphereLight('#ffffff', '#cbb6ea', 1.1));
  const sun = new THREE.DirectionalLight('#ffffff', 2.4); sun.position.set(-3, 9, 4); table.add(sun);
  const plateG = new THREE.Group(); table.add(plateG);
  const plate = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [2.55, 0], [2.78, .05], [2.92, .2], [2.98, .24], [3.02, .2], [2.94, -.04], [2.4, -.12], [0, -.12]].map(([r, y]) => new THREE.Vector2(r, y)), 96), new THREE.MeshPhysicalMaterial({ color: '#fffbfa', roughness: .32, clearcoat: .8, clearcoatRoughness: .25, map: speckTex(), transparent: true, opacity: 0 }));
  plate.receiveShadow = true; plateG.add(plate);
  const rimGold = new THREE.Mesh(new THREE.TorusGeometry(2.985, .018, 10, 160), new THREE.MeshStandardMaterial({ color: '#d9b25f', metalness: 1, roughness: .25, transparent: true, opacity: 0 })); rimGold.rotation.x = Math.PI / 2; rimGold.position.y = .235; plateG.add(rimGold);
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .5), new THREE.MeshBasicMaterial({ map: markTex(), transparent: true, opacity: 0, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.rotation.z = Math.PI; mark.position.y = .004; plateG.add(mark);
  const BR = .21, beadGeo = new THREE.SphereGeometry(BR, 40, 28);
  let tray = [], heroMesh = null, heroShader = null, shadowBlob = null;
  function buildTray() {
    tray.forEach(m => { m.mesh.material.dispose(); plateG.remove(m.mesh); }); tray.length = 0;
    const ids = recipe(), RR = seeded(77);
    // The plate begins with the loose scatter from the reference render.
    // stringIt() then carries these same beads into the closed ring.
    const layout=[
      [.18,.12],[-1.35,.78],[-.55,1.03],[.40,1.04],[1.23,.72],
      [-1.58,.08],[-.85,.30],[.62,.28],[1.56,.04],
      [-1.38,-.58],[-.55,-.45],[.42,-.54],[1.28,-.45],
      [-.78,-1.03],[.30,-1.10],[1.03,-.94]
    ];
    const spots=layout.map(([x,z])=>new THREE.Vector3(x+(RR()-.5)*.06,BR,z+(RR()-.5)*.06));
    ids.forEach((id, i) => {
      const b = om.bead(id), mesh = new THREE.Mesh(beadGeo, beadMaterial(b, { fade: true })); mesh.castShadow = true; mesh.position.copy(spots[i]); mesh.rotation.set(RR() * 6, RR() * 6, 0);
      if (i === 0) mesh.visible = false; plateG.add(mesh); tray.push({ id, mesh, home: spots[i].clone() });
    });
  }
  buildTray();

  // the hero: a sphere whose inside is the cave, rendered live into a texture
  const rt = new THREE.WebGLRenderTarget(16, 16);
  // A separate focal plane for the porcelain keeps the crystal in focus
  // as the camera withdraws, before focus settles onto the dish.
  // This target is sampled directly during the mobile transition. Mipmapped
  // render targets can be incomplete until their pyramid is generated and
  // produce a black frame on WebKit, so use the base level explicitly.
  const background=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false});
  const focusPlane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    // blur is the soft focus from the cave surface, radial is the short
    // crash-zoom streak that throws the surrounding plate outwards.
    uniforms:{image:{value:background.texture},blur:{value:0},radial:{value:0}},depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`uniform sampler2D image;uniform float blur;uniform float radial;varying vec2 v;
      void main(){
        vec2 q=v-.5, dir=normalize(q+vec2(1e-5));
        vec3 col=vec3(0.); float count=0.;
        for(int i=-4;i<=4;i++){
          float fi=float(i), w=1.-abs(fi)/5.;
          float focus=blur*.008;
          vec2 uv=clamp(v-dir*(radial*fi/4.+focus*fi/4.),.001,.999);
          col += texture2D(image,uv).rgb*w;
          count += w;
        }
        vec3 base=col/max(count,.001);
        // A cleared mobile render target must never turn the hand-off black.
        // Keep the lavender studio tone as a safe floor until the plate pass
        // has produced its first valid sample.
        float present=step(.008,max(base.r,max(base.g,base.b)));
        base=mix(vec3(.86,.78,.95),base,present);
        gl_FragColor=vec4(base,1.);
        #include <colorspace_fragment>
      }`
  }));
  focusPlane.frustumCulled=false;
  const postScene=new THREE.Scene();
  postScene.add(focusPlane);
  function renderStudio(t) {
    studio(phase,t,cam);
    const s=(t-t0)*.001;
    // Keep the cave legible, then snap the view away in a short half-second
    // burst. The radial pass only lives during that snap and fades before
    // the bead reaches the porcelain so the contact stays crisp.
    // Let the zoom breathe for a few more frames. This reads as a short
    // slow-motion pull instead of a one-frame flashback.
    const snap=ease(seg(s,.90,1.30))*(1-ease(seg(s,1.30,2.48)));
    // Keep the porcelain out of focus through the snap and the first landing.
    // The reference holds the soft radial wash until the camera is overhead.
    const focusBlur=3.0*(1-ease(seg(t-t0,920,2300)));
    const landingBlur=.82*(1-ease(seg(s,1.25,2.95)));
    const blur=phase==='collect'?Math.max(focusBlur,landingBlur):0;
    const radial=phase==='collect'?.105*snap:0;
    if(blur<.05 && radial<.001){renderer.render(table,cam);return;}
    background.setSize(rt.width,rt.height);
    heroMesh.visible=false;
    renderer.setRenderTarget(background);renderer.render(table,cam);
    renderer.setRenderTarget(null);
    focusPlane.material.uniforms.blur.value=blur;
    focusPlane.material.uniforms.radial.value=radial;
    renderer.render(postScene,cam);
    heroMesh.visible=true;
    renderer.autoClear=false;
    renderer.render(heroMesh,cam);
    renderer.autoClear=true;
  }
  heroShader = new THREE.ShaderMaterial({
    uniforms: { tScene: { value: rt.texture }, uMix: { value: 0 }, uFade: { value: 0 } }, side: THREE.FrontSide, toneMapped: false,
    vertexShader: `varying vec3 vN;varying vec3 vV;varying vec4 vC;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*mv;vC=gl_Position;}`,
    fragmentShader: `uniform sampler2D tScene;uniform float uMix;uniform float uFade;varying vec3 vN;varying vec3 vV;varying vec4 vC;
      void main(){vec2 s=vC.xy/vC.w*.5+.5;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vV);float ndv=max(dot(n,v),0.);
      vec3 bent=refract(-v,n,1./1.55);
      vec2 b=.5+n.xy*(.37+.08*ndv)-bent.xy*.095;
      vec2 uv=clamp(mix(s,b,uMix),.001,.999);
      vec3 c=texture2D(tScene,uv).rgb;
      float rim=pow(1.-ndv,1.14);
      c=mix(c,vec3(.70,.40,.96),.51*rim*uMix);
      c=mix(c,c*vec3(.86,.72,1.05)+vec3(.03,0,.06),.3*uMix);
      float fr=pow(1.-ndv,2.6);c+=vec3(1.,.97,1.)*fr*.54*uMix;
      vec3 L=normalize(vec3(-.45,.75,.5));vec3 h=normalize(L+v);c+=pow(max(dot(n,h),0.),150.)*.33*uMix;
      float arc=(1.-smoothstep(.0,.017,abs(length(n.xy-vec2(-.05,.08))-.82)))*step(n.y,.6)*step(-.2,n.x);c+=arc*.14*uMix;
      gl_FragColor=vec4(c,1.-uFade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`, transparent: true
  });
  const heroR = .34;
  heroMesh = new THREE.Mesh(new THREE.SphereGeometry(heroR, 64, 48), heroShader); heroMesh.visible = false; table.add(heroMesh);
  const heroSkin = new THREE.Mesh(new THREE.SphereGeometry(heroR * 1.002, 48, 32), beadMaterial(om.bead(heroId), { fade: true })); heroSkin.castShadow = true; heroMesh.add(heroSkin);
  plate.scale.set(.68,.4,.68);
  rimGold.scale.set(.68,.68,.4); rimGold.position.y=.094;
  mark.scale.set(.68,.68,1); mark.rotation.z=0;
  const studio=finishTable({table,plate,rimGold,mark,plateG,tray,heroSkin,om,renderer});
  shadowBlob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spriteTex(), color: '#3a2266', transparent: true, opacity: 0, depthWrite: false })); shadowBlob.rotation.x = -Math.PI / 2; shadowBlob.position.y = .006; table.add(shadowBlob);
  const sparks = points(10, () => new THREE.Vector3(0, -9, 0), .32, '#ffe59e', 1, 'star'); sparks.material.opacity = 0; table.add(sparks);

  /* ---------- state ---------- */
  let mode = 'night', p = 0, pT = 0, auto = opts.auto && !low ? 1 : 0, t0 = 0, raf = 0, last = performance.now(), paused = false, ringPos = null;
  const tableCam = { pos: new THREE.Vector3(), at: new THREE.Vector3() };
  const topDistance=()=>2.10/(Math.tan(cam.fov*Math.PI/360)*Math.min(.63,cam.aspect))+.09;
  const topPos=()=>new THREE.Vector3(0,topDistance(),.01);
  const platePos=()=>new THREE.Vector3(0,topDistance()*1.04,.62);
  const tabletop = new THREE.Vector3(0,.16,0);

  function resize() {
    const w = Math.max(1,W()), h = Math.max(1,H()); renderer.setSize(w, h, false); cam.aspect = w / h;
    cam.fov = 56;
    night.resize(w,h);
    if(phase==='plate') tableCam.pos.copy(platePos());
    if(phase==='strung'||phase==='import') tableCam.pos.copy(topPos());
    cam.updateProjectionMatrix();
    const scale=Math.min(renderer.getPixelRatio(),Math.sqrt(1000000/(w*h)));
    rt.setSize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
  }
  resize(); addEventListener('resize', resize); const ro = new ResizeObserver(() => resize()); ro.observe(el);
  if (location.hostname === 'localhost') window.__gem = { cam, caveBead, renderer, night, get p() { return p; } };

  /* ---------- camera along the progress p (0..1, scroll/swipe/keys) ---------- */
  function nightCam(pp,t) {
    night.draw(pp,t);
    cap.style.opacity = String(1-seg(pp,0,.1));
    cap.style.transform = 'translateY('+(-seg(pp,0,.1)*20)+'px)';
    el.classList.toggle('travelling',pp>.04 && pp<=.97);
    el.classList.toggle('manual',!auto);
    el.style.setProperty('--passage',pp.toFixed(3));
  }

  /* ---------- input: only inside this overlay ---------- */
  const setP = v => { if (phase !== 'browse') return; pT = clamp(v); auto = 0; };
  const onWheel = e => { if (phase !== 'browse') return; e.preventDefault(); setP(pT + e.deltaY / (e.deltaMode ? 30 : 2600)); };
  let ty = null;
  const onTS = e => { if (e.touches.length === 1) ty = e.touches[0].clientY; };
  const onTM = e => { if (ty == null || phase !== 'browse') return; e.preventDefault(); const y = e.touches[0].clientY; setP(pT + (ty - y) / (H() * 1.1)); ty = y; };
  const onTE = () => { ty = null; };
  const onKey = e => {
    if (phase !== 'browse' || e.target.closest('button,a')) return;
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); setP(pT + .08); }
    else if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); setP(pT - .08); }
    else if (e.key === 'Enter' && e.target === canvas) {
      e.preventDefault();
      if(p>.97) collect(); else if(low) pT=p=1; else auto=1;
    }
  };
  el.addEventListener('wheel', onWheel, { passive: false }); el.addEventListener('touchstart', onTS, { passive: true }); el.addEventListener('touchmove', onTM, { passive: false }); el.addEventListener('touchend', onTE); el.addEventListener('keydown', onKey);
  // A tap on the visible stone mirrors the labelled action. Never turn
  // a pan, a tap on the water or an animation in progress into a collection.
  const cursor=new THREE.Vector2(), picker=new THREE.Raycaster();
  let press=null;
  canvas.addEventListener('pointerdown',e=>{press=e.isPrimary?[e.clientX,e.clientY]:null;});
  canvas.addEventListener('pointercancel',()=>{press=null;});
  canvas.addEventListener('pointerup',e=>{
    if(!press||phase!=='browse'||!e.isPrimary||e.button!==0)return;
    const distance=Math.hypot(e.clientX-press[0],e.clientY-press[1]);press=null;
    if(distance>6)return;
    if(p<=.97){
      if(low)pT=p=1;
      else {pT=p; auto=auto?0:1;}
      return;
    }
    const rect=canvas.getBoundingClientRect();
    cursor.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
    picker.setFromCamera(cursor,cam);
    if(picker.intersectObject(caveBead,false).length)collect();
  });
  let hiddenAt=0;
  const onVis = () => {
    paused=document.hidden; cancelAnimationFrame(raf);
    if(paused){hiddenAt=performance.now();return;}
    last=performance.now();
    if(hiddenAt && t0) t0+=last-hiddenAt;
    hiddenAt=0; loop();
  };
  document.addEventListener('visibilitychange', onVis);

  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || !alive()) return; const a = b.dataset.a;
    if (a === 'enter') { if (low) pT = p = 1; else auto = 1; }
    else if (a === 'skip') { pT = p = 1; }
    else if (a === 'diy') { S.closeQuiet(); location.hash = 'diy'; }
    else if (a === 'home') { S.closeQuiet(); location.hash = 'home'; }
    else if (a === 'collect') collect();
    else if (a === 'string') stringIt();
    else if (a === 'import') showImport();
    else if (a === 'size') { heroId = b.dataset.v; bot.querySelectorAll('[data-a=size]').forEach(x => x.setAttribute('aria-pressed', x === b)); const map=beadTexture(om.bead(heroId)); heroSkin.material.map=tray[0].mesh.material.map=map; tray[0].id=heroId; bot.querySelector('.gem-info').textContent = beadInfo(); }
  });

  function waitUI() {
    if (bot.dataset.st === 'wait') return; bot.dataset.st = 'wait';
    const multi = variants.length > 1 && new Set(variants.map(v => v.d)).size > 1;
    bot.innerHTML = '<div class="gem-info">' + om.esc(beadInfo()) + '</div>' + (multi ? `<div class="chips" role="group" aria-label="${tr('size')}">${variants.map(v => `<button data-a="size" data-v="${v.id}" aria-pressed="${v.id === heroId}">${v.d} mm</button>`).join('')}</div>` : '') +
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
  function toTable() {
    mode = 'table'; el.classList.add('light'); heroMesh.visible = true;
    heroMesh.position.set(0,1.43,.15);
    tableCam.at.copy(heroMesh.position);
    tableCam.pos.copy(heroMesh.position).add(new THREE.Vector3(0,0,.90));
  }
  function landNow() {
    // Hand the rendered crystal to the real bead at the exact contact point.
    // Copying the transform prevents the old one-frame positional jump.
    tray[0].mesh.position.copy(heroMesh.position);
    tray[0].mesh.visible=true;
    heroMesh.visible=false; heroShader.uniforms.uMix.value = 1; heroShader.uniforms.uFade.value = 1; heroSkin.material.opacity = 0; heroSkin.material.transparent = true;
    shadowBlob.visible=false;
    [plate.material, rimGold.material, ...tray.map(x => x.mesh.material)].forEach(m => { m.opacity = 1; m.transparent = false; m.needsUpdate = true; }); mark.material.opacity = .55;
    tableCam.pos.copy(platePos()); tableCam.at.copy(tabletop); phase = 'plate'; t0 = performance.now(); plateUI();
  }
  function plateUI() {
    head.style.opacity = '0';
    bot.innerHTML = `<span class="tag">${tr('preview')}</span><button class="go" data-a="string">${tr('stringIt')} <svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg></button>`;
    S.say(tr('hero') + ': ' + om.esc(heroMat.name));
  }

  function tickCollect(t) {
    const s = (t-t0)*.001;
    const burst = Math.exp(-18*(s-.46)**2);
    if(s<1.10){
      const flashBlur=1.8*(1-ease(seg(s,.10,1.10)));
      canvas.style.filter=`blur(${flashBlur.toFixed(2)}px)`;
      night.draw(1,t,{empty:s>1.05,burst});
      return;
    }
    canvas.style.filter='none';
    if(mode!=='table') toTable();
    // Render the same viewpoint as the preceding full screen frame. Once it
    // has dissolved into the mineral skin the cave passes can stop entirely.
    if(s<1.72) {
      // night.draw renders the cave into the crystal texture and also moves
      // the shared camera. Restore the studio camera state before the blend.
      const holdPos=cam.position.clone(), holdQuat=cam.quaternion.clone();
      night.draw(1,t,{empty:true,to:rt});
      cam.position.copy(holdPos); cam.quaternion.copy(holdQuat); cam.updateMatrixWorld();
    }
    // Ease the pull-back into the plate so the camera and hero bead enter the
    // studio view with zero velocity at both ends of the move.
    // The rendered cut reaches the porcelain quickly. The bead starts its
    // physical fall as soon as the plate becomes readable.
    const k=ease(seg(s,.98,1.75)), drop=s-1.68;
    // Hold the hero close enough to read its contact and rebound. The old
    // pull-back made it a thumbnail before it reached the porcelain.
    const d=.85 + .70*k*Math.max(.78,.56/cam.aspect);
    // Keep the sphere over the entire frame on wide displays at the cut.
    const pitch=.13+.22*k;
    // Finish the bounce first, then pull to the overhead plate view. This
    // keeps the landing visible instead of cutting through the impact.
    // Crash zoom. Pull past the final overhead distance first, then settle
    // back onto the plate so the move has a photographic snap instead of a
    // slow dolly.
    // The reference pulls hard as soon as the plate appears, then lets the
    // last half of the move coast instead of accelerating into the overhead.
    const wideBase=ease(seg(s,1.08,2.55));
    const wide=Math.pow(wideBase,.94);
    const settleCam=ease(seg(s,2.45,2.68));
    const pulled=lerp(d,topDistance()*1.04,wide);
    const dist=lerp(pulled,topDistance()*1.04,settleCam);
    // The reference reveals the whole plate during the pull-back. In this
    // coordinate system a near-zero angle is a side view, so the snap rises
    // toward an overhead camera instead of flattening the porcelain edge-on.
    const angleWide=ease(seg(s,1.42,2.58));
    const angle=lerp(lerp(pitch,.72,angleWide),1.48,settleCam);
    // Keep the hero bead large through the crash-zoom and first contact,
    // then shrink into the exact tray bead during the settle.
    // Keep the hero large through both contacts. It becomes the tray-sized
    // bead only as the landing hand-off finishes.
    const radius=lerp(heroR,BR,ease(seg(s,2.20,2.60)));
    heroMesh.scale.setScalar(radius/heroR);
    const settle=ease(seg(s,1.00,1.92));
    heroMesh.position.x=lerp(0,tray[0].home.x,settle);
    heroMesh.position.z=lerp(0,tray[0].home.z,settle);
    heroMesh.position.y=radius+bounceY(Math.max(0,drop))*(1.43-radius);
    // Let the falling crystal carry a small rolling inertia into the impact.
    const fall=Math.max(0,drop);
    heroMesh.rotation.x=fall*1.15;
    heroMesh.rotation.y=fall*.38;
    heroMesh.rotation.z=-fall*.72;
    const focus=ease(seg(s,1.30,2.18));
    tableCam.at.copy(heroMesh.position).lerp(tabletop,focus);
    tableCam.pos.set(0,Math.sin(angle)*dist,Math.cos(angle)*dist).add(tableCam.at);
    heroShader.uniforms.uMix.value = ease(seg(s,.92,1.62));
    const vis=ease(seg(s,.98,1.72));
    plate.material.opacity=rimGold.material.opacity=vis;
    mark.material.opacity=vis*.64;
    tray.forEach((x,i)=>{
      const first=i===0?ease(seg(s,1.34,1.92)):1;
      if(i===0)x.mesh.visible=first>.001;
      if(i===0 && first>.001)x.mesh.position.copy(heroMesh.position);
      x.mesh.material.opacity=vis*first;
    });
    const sk=ease(seg(s,.98,1.70));
    heroShader.uniforms.uFade.value=0; heroSkin.material.opacity=sk;
    const h=heroMesh.position.y-radius;
    shadowBlob.position.set(heroMesh.position.x,.006,heroMesh.position.z);
    shadowBlob.scale.setScalar(.52+h*.5);
    shadowBlob.material.opacity=clamp(.43-h*.4,0,.43)*vis;
    // Let the first rebound finish before exposing String it.
    if(drop>1.12) landNow();
  }
  // contact at 0.56 s, light bounces settling by ~1.08 s (the reference: 13.27 contact, 13.40 / 13.50 rebounds)
  function bounceY(t) {
    // Gravity-like descent followed by two damped parabolic contacts.
    // The first rebound is visibly soft and the second is only a small settle.
    if (t < .56) { const k = clamp(t / .56, 0, 1); return 1 - k * k; }
    if (t < .90) { const k = (t - .56) / .34; return .095 * 4 * k * (1 - k); }
    if (t < 1.08) { const k = (t - .90) / .18; return .028 * 4 * k * (1 - k); }
    return 0;
  }

  /* ---------- string it: scattered beads slide along staggered arcs into one closed ring ---------- */
  function stringIt() {
    if (phase !== 'plate') return; phase = 'string'; t0 = performance.now(); bot.innerHTML = '';
    const ids = recipe(), lay = ringLayout(ids.map(() => BR));
    ringPos = ids.map((_, i) => new THREE.Vector3(Math.cos(lay.ang[i]) * lay.R, BR, Math.sin(lay.ang[i]) * lay.R));
    tray[0].mesh.position.copy(tray[0].home); tray[0].mesh.visible = true; heroMesh.visible = false; shadowBlob.visible = false;
    tray[0].mesh.material.opacity = 1; tray[0].mesh.material.transparent = false; tray[0].mesh.scale.setScalar(1);
    tray.forEach(x => x.from = x.mesh.position.clone());
    if (low) { tray.forEach((x, i) => { x.mesh.position.copy(ringPos[i]); x.mesh.scale.setScalar(1); }); tableCam.pos.copy(topPos()); tableCam.at.set(0, 0, 0); return finishString(); }
  }
  function tickString(t) {
    const s = (t - t0) / 1000, kc = ease(seg(s, 0, 1.0));
    tableCam.pos.lerpVectors(platePos(), topPos(), kc); tableCam.at.copy(tabletop).multiplyScalar(1-kc);
    let doneAll = true;
    tray.forEach((x, i) => {
      // the beads furthest out move first, so the ring closes without collisions
      const k = ease(seg(s, .05 + i * .022, .95 + i * .022)); if (k < 1) doneAll = false;
      const a = x.from, b = ringPos[i], mid = a.clone().lerp(b, .5); const side = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).multiplyScalar(.18);
      mid.add(side);
      const pnt = a.clone().lerp(mid,k).lerp(mid.clone().lerp(b,k),k);
      pnt.y = lerp(a.y,BR,k)+Math.sin(k*Math.PI)*(i===0?.85:.19); x.mesh.position.copy(pnt);
      x.mesh.rotation.z+=.02*Math.sin(k*Math.PI);
    });
    if (doneAll) finishString();
  }
  function finishString() {
    phase = 'strung'; t0 = performance.now();
    tray.forEach(x => { x.ringBase = x.mesh.position.clone(); x.ringRotX = x.mesh.rotation.x; x.ringRotY = x.mesh.rotation.y; x.ringRotZ = x.mesh.rotation.z; });
    head.querySelector('.ttl').textContent = om.t('heroH'); head.querySelector('.sub').textContent = [tr('preview'), tr('wholeP', { n: recipe().length, v: om.netCm(recipe()).toFixed(1) + ' cm', p: om.fmt(om.price(recipe())) })].join(' · '); head.style.opacity = '1';
    bot.innerHTML = `<button class="go" data-a="import">${om.esc(om.t('ctaDiy'))} <svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg></button>`;
    S.say(om.t('heroH'));
  }
  function tickRingSpin(t) {
    if (phase !== 'strung' || !ringPos) return;
    const s = (t - t0) / 1000, spin = s * .36;
    tray.forEach((x, i) => {
      const b = x.ringBase || ringPos[i], r = Math.hypot(b.x, b.z), a = Math.atan2(b.z, b.x) + spin;
      x.mesh.position.set(Math.cos(a) * r, b.y, Math.sin(a) * r);
      x.mesh.rotation.y = x.ringRotY + s * (.48 + i * .015);
      x.mesh.rotation.x = x.ringRotX + s * (.24 + (i % 3) * .03);
      x.mesh.rotation.z = x.ringRotZ + Math.sin(s * 1.1 + i) * .04;
    });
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
    const wholeTxt = om.wrist ? tr('wholeP', { n: whole.length, v: om.netCm(whole).toFixed(1).replace('.', ['en', 'zh', 'ja', 'ko'].includes(om.lang) ? '.' : ',') + ' cm', p: om.fmt(om.price(whole)) }) : tr('wholeNoWrist', { n: whole.length, p: om.fmt(om.price(whole)) });
    const opts = has ? [['keep', tr('keep'), ''], ['add', tr('addTo'), tr('addToP')], ['new', tr('asNew'), tr('asNewP') + ' · ' + wholeTxt]]
      : [['one', tr('onlyOne'), tr('onlyOneP') + ' · ' + om.fmt(om.bead(heroId).price)], ['all', tr('whole'), wholeTxt]];
    const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', tr('impH'));
    sh.innerHTML = `<h3>${tr('impH')}</h3><div role="radiogroup">${opts.map((o, i) => `<button class="opt" role="radio" data-o="${o[0]}" aria-checked="${i === 0}"><i></i><span><b>${om.esc(o[1])}</b>${o[2] ? `<small>${om.esc(o[2])}</small>` : ''}</span></button>`).join('')}</div><div class="acts"><button class="lnk" data-c="back">${tr('back')}</button><button class="go" data-c="ok">${tr('go')}</button></div>`;
    el.appendChild(sh); requestAnimationFrame(() => sh.classList.add('in')); bot.innerHTML = ''; head.style.opacity = '0';
    let pick = opts[0][0], busy = false; sh.querySelector('.opt').focus();
    sh.onclick = e => {
      const o = e.target.closest('.opt'); if (o) { pick = o.dataset.o; sh.querySelectorAll('.opt').forEach(x => x.setAttribute('aria-checked', x === o)); return; }
      const c = e.target.closest('[data-c]'); if (!c || busy) return;
      if (c.dataset.c === 'back') { sh.remove(); if (simple) fallback(); else finishString(); return; }
      busy = true; c.disabled = true;
      let ok = true, msg = '';
      // re-read the design right now: it may have changed in another tab since the sheet opened
      if (pick === 'one' || pick === 'add') { ok = om.importBeads([heroId], 'add'); msg = tr('added'); }
      else if (pick === 'all') { ok = om.importBeads(whole, 'new'); msg = tr('added'); }
      else if (pick === 'new') { ok = om.importBeads(whole, 'new'); msg = tr('started'); }
      if (!ok) { busy = false; c.disabled = false; return; }
      S.closeQuiet(); location.hash = 'diy'; if (msg) setTimeout(() => om.toast(msg), 450);
    };
  }

  /* ---------- loop ---------- */
  function loop() {
    if (!alive() || paused) return; raf = requestAnimationFrame(loop);
    const t = performance.now(), elapsed = Math.min(.32, (t-last)/1000), dt = Math.min(.05,elapsed); last = t;
    if(mode==='night' && phase==='browse') {
      // A click plays the shot at film speed; scroll and swipe take control at any point.
      if(auto) pT=Math.min(1,pT+elapsed/(pT<.30?5.5:9.15));
      p=auto?pT:lerp(p,pT,1-Math.exp(-elapsed*(low?60:6.5)));
      if(Math.abs(pT-p)<.0005)p=pT;
      nightCam(p,t);
      if (p>.97) waitUI();
      else if(bot.dataset.st==='wait'){bot.dataset.st='';enterUI();}
      return;
    }
    if (phase==='collect') {
      tickCollect(t); if(mode==='night')return;
    } else if(phase==='string') tickString(t);
    if (!low && phase === 'strung') { tickRingSpin(t); tickSparks(t); }
    else if (!low && phase === 'import') tickSparks(t);
    // The cave camera sits far behind the worktable. Blend quickly at the
    // hand-off so the plate is already readable while the crystal dissolves.
    // Keep the collect hand-off smooth even after the table scene is ready.
    // A one-frame blend here made the bead appear to blink out and drop.
    const cameraBlend=phase==='collect' ? Math.min(1,dt*22) : (low ? 1 : Math.min(1,dt*12));
    cam.position.lerp(tableCam.pos,cameraBlend); cam.lookAt(tableCam.at);
    renderStudio(t);
  }
  loop();

  function stop() {
    token++; if (simple) return; cancelAnimationFrame(raf); removeEventListener('resize', resize); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
    try { night.dispose(); disposeTree(table); disposeTree(focusPlane); rt.dispose(); background.dispose(); table.environment.dispose(); disposeTextures(); renderer.dispose(); renderer.forceContextLoss(); } catch (e) { }
  }

  /* ---------- no WebGL: the same choices with the bead photo ---------- */
  function fallback() {
    simple = true; const b = om.bead(heroId); cap.style.opacity = '1';
    el.classList.add('light'); el.style.background = 'linear-gradient(#efe6ff,#d9c8f5)';
    el.insertAdjacentHTML('beforeend', `<div class="spin" style="text-align:center;max-width:320px">${b.img ? `<img src="${b.img}" alt="" style="width:160px;height:160px;border-radius:50%;display:block;margin:0 auto 14px">` : `<div style="width:160px;height:160px;border-radius:50%;margin:0 auto 14px;background:radial-gradient(circle at 35% 30%,${b.c[0]},${b.c[1]} 55%,${b.c[2]})"></div>`}<p>${tr('noGL')}</p></div>`);
    cap.remove(); bot.innerHTML = `<div class="gem-info">${om.esc(beadInfo())}</div><button class="go" data-a="fbgo">${tr('collect')} ＋</button>`;
    phase = 'strung';
    bot.querySelector('[data-a=fbgo]').onclick = () => { bot.innerHTML = ''; el.querySelector('.spin').remove(); showImport(); };
  }

  /* ---------- procedural textures ---------- */
  function cv(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  function speckTex() { return cv(512, 512, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); const r = seeded(5); for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(120,100,90,${r() * .25})`; x.fillRect(r() * w, r() * h, 1.3, 1.3); } }); }
  function markTex() { return cv(512, 160, (x, w, h) => { x.fillStyle = 'rgba(150,128,118,.9)'; x.font = '700 104px "Dancing Script",cursive'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('OMGem!', w / 2, h / 2); }); }
  function points(n, at, size, color, op, kind) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = at(i); a.set([v.x, v.y, v.z], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ size, color, map: spriteTex(kind), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  }
}
