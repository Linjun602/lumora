// Home page: the bracelet on the plate turns slowly counter-clockwise and every bead rolls on the cord.
// One small transparent WebGL canvas over the drawn plate. Without WebGL, or if anything fails, the still picture stays.
const TURN = .11, ROLL = .55; // radians per second
const VS = `#version 300 es
in vec2 a; uniform vec2 c; uniform float r; out vec2 p;
void main(){ p=a; vec2 q=(c+a*r)/200.-1.; gl_Position=vec4(q.x,-q.y,0.,1.); }`;
// soft contact shadow, the same as under the drawn beads
const FS_SHADOW = `#version 300 es
precision mediump float; in vec2 p; out vec4 o;
void main(){ float d=length(p); float a=d<.6?mix(.62,.36,d/.6):mix(.36,0.,clamp((d-.6)/.4,0.,1.)); o=vec4(vec3(.18,.125,.07)*a,a); }`;
const FS_BEAD = `#version 300 es
precision highp float; in vec2 p; out vec4 o;
uniform sampler2D tex, veil; uniform vec2 t; uniform float roll, px, clear_;
vec3 at(vec2 q){ return texture(tex,.5+q*.47).rgb; }
void main(){
  float d2=dot(p,p), d=sqrt(d2); if(d>1.) discard;
  float z=sqrt(1.-d2), al=dot(p,t), ac=dot(p,vec2(t.y,-t.x)), c=cos(roll), s=sin(roll);
  // the catalogue photo turns about the drill hole, which follows the cord
  vec3 rolled=at(vec2(al,ac*c+z*s));
  // clear quartz: the drill hole runs through the middle and stays there, only the fine veils inside turn
  vec2 v1=vec2(al,(ac*c+z*s))*.8, v2=vec2(al*.9+.08,(ac*c-z*s*.6))*.55;
  float veils=0.;
  veils+=max(0.,dot(texture(veil,.5+v1*.47).rgb-textureLod(veil,.5+v1*.47,4.).rgb,vec3(.333)));
  veils+=.6*max(0.,dot(texture(veil,.5+v2*.47).rgb-textureLod(veil,.5+v2*.47,4.).rgb,vec3(.333)));
  vec3 still=at(vec2(al,ac))+veils*.9*smoothstep(.0,.5,z);
  vec3 col=mix(rolled,still,clear_);
  // light stays where it is while the stone turns
  vec3 n=vec3(p.x,-p.y,z);
  col*=mix(.80,1.06,smoothstep(-.6,.9,dot(n,normalize(vec3(-.45,.6,.65)))));
  col*=1.-.30*pow(1.-z,3.);
  vec2 w=(n.xy-vec2(-.36,.40))*mat2(.94,-.34,.34,.94);
  vec2 pane=abs(abs(w)-vec2(.075,.095)); float e=.012+2./px;
  float win=smoothstep(.062+e,.062-e,pane.x)*smoothstep(.082+e,.082-e,pane.y);
  float glow=smoothstep(.16,0.,abs(d-.74))*smoothstep(.2,.95,dot(normalize(n.xy+1e-4),vec2(.6,-.8)));
  col+=win*.42+(col*.45+.08)*glow*.6;
  float a=smoothstep(1.,1.-2.4/px,d); o=vec4(min(col,1.)*a,a);
}`;

const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

export async function homeRing(box, beads, R) {
  const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return;
  const names = [...new Set(beads.map(b => b.img))], imgs = await Promise.all(names.map(load));
  const prog = fs => {
    const p = gl.createProgram();
    for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}; for (const k of ['c', 'r', 'tex', 'veil', 't', 'roll', 'px', 'clear_']) u[k] = gl.getUniformLocation(p, k); return { p, u };
  };
  const sh = prog(FS_SHADOW), bd = prog(FS_BEAD);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  imgs.forEach((im, i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  });
  const veil = Math.max(0, names.indexOf(beads.find(b => !b.clear)?.img));
  beads.forEach((b, i) => { b.tex = names.indexOf(b.img); b.roll = i * 2.4; b.v = ROLL * (.85 + .3 * ((i * .618) % 1)); });

  let turn = 0, time = 0, W = 0, last = 0, raf = 0, seen = false, dead = false;
  const size = () => {
    const css = box.clientWidth, dpr = Math.min(devicePixelRatio || 1, css < 600 ? 2 : 1.5), w = Math.min(1500, Math.round(css * dpr));
    if (w && w !== W) { W = cv.width = cv.height = w; gl.viewport(0, 0, w, w); }
  };
  function draw() {
    gl.clear(gl.COLOR_BUFFER_BIT);
    const at = b => { const a = b.th - turn; return [200 + Math.cos(a) * R, 200 + Math.sin(a) * R, a]; };
    gl.useProgram(sh.p);
    for (const b of beads) { const [x, y] = at(b); gl.uniform2f(sh.u.c, x + b.r * .34, y + b.r * .42); gl.uniform1f(sh.u.r, b.r * 1.18); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.useProgram(bd.p); gl.uniform1i(bd.u.veil, veil);
    for (const b of beads) {
      const [x, y, a] = at(b); gl.uniform2f(bd.u.c, x, y); gl.uniform1f(bd.u.r, b.r); gl.uniform2f(bd.u.t, -Math.sin(a), Math.cos(a));
      gl.uniform1f(bd.u.roll, b.roll + time * b.v); gl.uniform1f(bd.u.px, b.r * W / 400); gl.uniform1f(bd.u.clear_, b.clear ? 1 : 0); gl.uniform1i(bd.u.tex, b.tex);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
  function tick(now) {
    raf = 0; if (!seen || dead || document.hidden) return;
    // an opened 3D scene covers the page: leave the graphics chip to it and look again shortly
    if (document.querySelector('.scn')) { last = 0; setTimeout(go, 400); return; }
    if (last && now - last < 12) { go(); return; } // 60 pictures a second are enough on fast screens
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; turn += dt * TURN; time += dt; draw(); go();
  }
  function go() { if (!raf && seen && !dead) raf = requestAnimationFrame(tick); }
  size(); draw(); box.appendChild(cv); requestAnimationFrame(() => box.classList.add('live'));
  new ResizeObserver(() => { size(); if (!dead) draw(); }).observe(box);
  new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; last = 0; go(); }).observe(box);
  document.addEventListener('visibilitychange', () => { last = 0; if (!document.hidden) go(); });
  cv.addEventListener('webglcontextlost', () => { dead = true; box.classList.remove('live'); cv.remove(); });
}
