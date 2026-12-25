// Sky of the Crystal Universe: a 360 degree volumetric nebula rendered in Blender
// (tools/render-universe-pano.py) on a sphere around the visitor, so it turns with the view like a real
// place, plus sharp star points in front of it.
import { THREE as T, seeded } from './scene-kit.js?v=4';

export function panoSky(cam, renderer, still) {
  const g = new T.Group(), base = new T.Color('#0d0824'), rnd = seeded(7071);
  const u = { map: { value: null }, mixv: { value: 0 }, time: { value: 0 }, base: { value: base } };
  const ball = new T.Mesh(new T.SphereGeometry(400, 48, 32), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthTest: false, toneMapped: false, uniforms: u,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float mixv, time; uniform vec3 base; varying vec3 d;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec3 n = normalize(d);
        // the clouds drift through themselves, very slowly
        n = normalize(n + .012 * vec3(sin(n.y * 7. + time * .11), sin(n.z * 6. - time * .09), sin(n.x * 8. + time * .07)));
        vec2 uv = vec2(atan(n.z, n.x) / 6.2831853 + .5, asin(clamp(n.y, -1., 1.)) / 3.14159265 + .5);
        vec3 c = mix(base, texture2D(map, uv).rgb, mixv);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (h(gl_FragCoord.xy) + h(gl_FragCoord.yx + 9.7) - 1.) / 255.;   // no steps in the dark gradients
      }` }));
  ball.renderOrder = -20; ball.frustumCulled = false; g.add(ball);

  // stars: most of them faint, a few bright and coloured, denser along the river of cloud
  const N = 2600, p = new Float32Array(N * 3), c = new Float32Array(N * 3), s = new Float32Array(N * 2), axis = new T.Vector3(.34, .91, -.22).normalize(), v = new T.Vector3();
  const tint = ['#ffffff', '#dfe8ff', '#bcd2ff', '#ffe9cf', '#ffd2b0', '#e6d2ff'].map(x => new T.Color(x));
  for (let i = 0; i < N; i++) {
    do { v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < .05 || (v.normalize(), rnd() < Math.abs(v.dot(axis)) * .75));
    p.set([v.x * 380, v.y * 380, v.z * 380], i * 3);
    const m = Math.pow(rnd(), 7), k = tint[Math.floor(rnd() * tint.length)], b = .28 + .72 * Math.min(1, m * 2 + rnd() * .35);
    c.set([k.r * b, k.g * b, k.b * b], i * 3); s.set([1.15 + m * 5.2, rnd() * 6.28], i * 2);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(p, 3)); geo.setAttribute('col', new T.BufferAttribute(c, 3)); geo.setAttribute('sz', new T.BufferAttribute(s, 2));
  const su = { time: u.time, pr: { value: 1 } };
  const stars = new T.Points(geo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, toneMapped: false, blending: T.AdditiveBlending, uniforms: su,
    vertexShader: `attribute vec3 col; attribute vec2 sz; uniform float time, pr; varying vec3 k; varying float big;
      void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); big = smoothstep(2.6, 5., sz.x);
        k = col * (.86 + .14 * sin(time * (.6 + sz.y * .25) + sz.y * 9.)); gl_PointSize = max(1.6, sz.x * pr * (1. + big * 1.6)); }`,
    fragmentShader: `varying vec3 k; varying float big;
      void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard;
        float core = exp(-r * mix(3.2, 22., big)), glow = big * .28 * exp(-r * 4.) , ray = big * .5 * (exp(-abs(q.x) * 26.) + exp(-abs(q.y) * 26.)) * (1. - r) * (1. - r);
        gl_FragColor = vec4(k * (core + glow + ray), 1.); }` }));
  stars.renderOrder = -19; stars.frustumCulled = false; g.add(stars);

  let dead = false, from = 0;
  const max = renderer.capabilities.maxTextureSize, sharp = max >= 8192 && !renderer.userData.mobile && innerWidth > 900;
  new T.TextureLoader().load(`./bg/universe-pano-${sharp ? 6144 : 4096}.webp?v=1`, t => {
    if (dead) return t.dispose();
    t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.generateMipmaps = false; t.minFilter = t.magFilter = T.LinearFilter;
    u.map.value = t; from = performance.now();
  });
  return {
    group: g, map: u.map, on: u.mixv, // shared with the clear beads, which show the sky through them
    tick(t) { g.position.copy(cam.position); su.pr.value = renderer.getPixelRatio(); if (!still) u.time.value = t / 1000 % 3600; if (from) u.mixv.value = still ? 1 : Math.min(1, (t - from) / 700); },
    dispose() { dead = true; u.map.value?.dispose(); }
  };
}
