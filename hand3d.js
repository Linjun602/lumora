// 3D try-on: the bracelet on a lifelike hand (a woman's or a man's), drag to turn, pinch / wheel to zoom.
// The hand is a signed distance field – forearm, palm, knuckles, tendons, fingers with joints and nails –
// meshed in the browser with surface nets, so it ships as code, not as a model file. Units: millimetres.
// Creases get baked ambient occlusion and fingertips / knuckles a touch of colour, stored as vertex colours.
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

/* ---------------------------------------------------------------- small vector helpers */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => mul(a, 1 / Math.hypot(a[0], a[1], a[2]));
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25 };
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) };

/* ---------------------------------------------------------------- primitives */
// round cone between a (radius r1) and b (radius r2) – Inigo Quilez
function roundCone(px, py, pz, c) {
  const pax = px - c.a[0], pay = py - c.a[1], paz = pz - c.a[2];
  const y = pax * c.ba[0] + pay * c.ba[1] + paz * c.ba[2], z = y - c.l2;
  const xx = pax * c.l2 - c.ba[0] * y, xy = pay * c.l2 - c.ba[1] * y, xz = paz * c.l2 - c.ba[2] * y;
  const x2 = xx * xx + xy * xy + xz * xz, y2 = y * y * c.l2, z2 = z * z * c.l2;
  const k = Math.sign(c.rr) * c.rr * c.rr * x2;
  if (Math.sign(z) * c.a2 * z2 > k) return Math.sqrt(x2 + z2) * c.il2 - c.r2;
  if (Math.sign(y) * c.a2 * y2 < k) return Math.sqrt(x2 + y2) * c.il2 - c.r1;
  return (Math.sqrt(x2 * c.a2 * c.il2) + y * c.rr) * c.il2 - c.r1;
}
function cone(a, b, r1, r2) {
  const ba = sub(b, a), l2 = dot(ba, ba), rr = r1 - r2;
  return { a, b, r1, r2, ba, l2, rr, a2: l2 - rr * rr, il2: 1 / l2,
    lo: [Math.min(a[0] - r1, b[0] - r2), Math.min(a[1] - r1, b[1] - r2), Math.min(a[2] - r1, b[2] - r2)],
    hi: [Math.max(a[0] + r1, b[0] + r2), Math.max(a[1] + r1, b[1] + r2), Math.max(a[2] + r1, b[2] + r2)] };
}
function ellipsoid(px, py, pz, c, r) {
  const x = px - c[0], y = py - c[1], z = pz - c[2];
  const k0 = len3(x / r[0], y / r[1], z / r[2]), k1 = len3(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2]));
  return k0 * (k0 - 1) / k1;
}
// ellipsoid in its own frame (axes u, v, w with radii r)
function ellipsoidF(px, py, pz, e) {
  const q = [px - e.c[0], py - e.c[1], pz - e.c[2]];
  return ellipsoid(dot(q, e.u), dot(q, e.v), dot(q, e.w), [0, 0, 0], e.r);
}
const sphere = (px, py, pz, c, r) => len3(px - c[0], py - c[1], pz - c[2]) - r;
const boxDist = (px, py, pz, lo, hi) => len3(Math.max(lo[0] - px, 0, px - hi[0]), Math.max(lo[1] - py, 0, py - hi[1]), Math.max(lo[2] - pz, 0, pz - hi[2]));

/* ---------------------------------------------------------------- the hand, as parameters */
// A right hand standing upright, back of the hand towards +z (the viewer), thumb to -x, fingers relaxed
// and gently curled towards the palm (-z). Wrist crease at y = 0.
const HANDS = {
  f: { base: -170, box: [[-86, -174, -50], [62, 214, 64]], size: [1, 1, 1], rad: 1, bend: 13, nailExt: 10,
       arm: { a: 29.5, b: 20, ka: .045, kb: .05 },
       palm: { hx0: 29.5, hx1: 36, hz0: 20, hz1: 12, cy: 43, hy: 43, r: 11.5 },
       thenar: [[-17, 24, -8], [13, 22, 10.5]], hypo: [[20, 28, -6], [9.5, 23, 8]], styloid: [[24, -9, 6.5], 5],
       tendon: 1.3, knuckle: .62,
       fingers: [
         // a jeweller's display hand: fingers long and relaxed, fanning out, the curl growing towards the pinky
         { m: [-23, 83, .5], s: -.17, c: [2, 7, 10], l: [43, 27, 22], r: [8.0, 7.0, 6.1, 5.0] },
         { m: [-7.5, 86.5, 1], s: -.05, c: [3, 10, 14], l: [48, 31, 23], r: [8.3, 7.3, 6.4, 5.2] },
         { m: [7.5, 83.5, .5], s: .09, c: [5, 15, 19], l: [45, 30, 22], r: [7.8, 6.8, 6.0, 4.9] },
         { m: [21.5, 75, 0], s: .27, c: [8, 20, 24], l: [35, 22, 19], r: [6.8, 6.0, 5.2, 4.4] }],
       thumb: { j: [[-21, 16, -6], [-45, 47, -9], [-59, 70, -12], [-66, 89, -13]], r: [11.3, 9.2, 7.7, 6.0] } },
  m: { base: -180, box: [[-92, -184, -58], [68, 216, 50]], size: [1.14, 1.08, 1.12], rad: 1.2, bend: 6, nailExt: 0,
       arm: { a: 33, b: 22.5, ka: .07, kb: .075 },
       palm: { hx0: 33, hx1: 42, hz0: 23, hz1: 14.5, cy: 47, hy: 47, r: 13 },
       thenar: [[-19, 26, -9], [15.5, 25, 12.5]], hypo: [[23, 30, -7], [11, 26, 9.5]], styloid: [[27.5, -9, 7.5], 6.2],
       tendon: 2, knuckle: .75,
       fingers: [
         // a silicone display hand: fingers almost straight and slightly spread, thumb out to the side
         { m: [-27, 91, .5], s: -.13, c: [2, 5, 7], l: [46, 28, 23], r: [9.7, 8.7, 7.6, 6.4] },
         { m: [-8.5, 95, 1], s: -.03, c: [2, 5, 7], l: [51, 32, 24], r: [10.1, 9.0, 7.9, 6.6] },
         { m: [8.5, 91.5, .5], s: .08, c: [3, 6, 8], l: [48, 31, 23], r: [9.5, 8.5, 7.4, 6.2] },
         { m: [24.5, 82, 0], s: .22, c: [4, 8, 10], l: [37, 23, 20], r: [8.3, 7.4, 6.5, 5.5] }],
       thumb: { j: [[-23, 17, -7], [-50, 50, -10], [-65, 76, -12], [-72, 97, -13]], r: [13.6, 11.1, 9.3, 7.3] } },
};

function buildModel(H) {
  // ---- fingers: two cones per phalanx (slimmer in the middle, fuller at the joints), knuckle bumps, a nail
  const dorsalOf = (s, phi) => [Math.sin(s) * Math.sin(phi), Math.cos(s) * Math.sin(phi), Math.cos(phi)];
  const digits = [], tips = [], knuckles = [], nails = [];
  const makeDigit = (J, r, dors) => {
    const cones = [];
    for (let i = 0; i < 3; i++) {
      const mid = mul(add(J[i], J[i + 1]), .5), rm = (r[i] + r[i + 1]) / 2 * (i === 2 ? .99 : .965);
      cones.push(cone(J[i], mid, r[i], rm), cone(mid, J[i + 1], rm, r[i + 1]));
    }
    const bumps = [];
    // nail plate on the last phalanx: a thin ellipsoid lying on the back of the finger
    const d = norm(sub(J[3], J[2])), w = norm(sub(dors[2], mul(d, dot(dors[2], d)))), u = cross(d, w), L = Math.hypot(...sub(J[3], J[2]));
    const nr = lerp(r[2], r[3], .6);
    // long almond nails reach past the fingertip (nailExt mm); short ones stay on the finger
    const ext = H.nailExt || 0, n0 = L * .38, n1 = L + ext;
    const nail = { c: add(add(J[2], mul(d, (n0 + n1) / 2)), mul(w, nr * .62)), u, v: d, w, r: [nr * .8, (n1 - n0) / 2, ext ? 1.9 : 2.2], tip: J[3], d };
    nails.push(nail); tips.push(J[3]);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const c of cones) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c.lo[k]); hi[k] = Math.max(hi[k], c.hi[k]) }
    const dg = { cones, bumps, nail, lo, hi };
    digits.push(dg); return dg;
  };
  const S = H.size, R = H.rad;
  const sc = p => [p[0] * S[0], p[1] * S[1], p[2] * S[2]];
  for (const f of H.fingers) {
    const J = [f.m]; const dors = [];
    for (let j = 0; j < 3; j++) {
      const phi = f.c[j] * Math.PI / 180;
      const d = [Math.sin(f.s) * Math.cos(phi), Math.cos(f.s) * Math.cos(phi), -Math.sin(phi)];
      dors.push(dorsalOf(f.s, phi)); J.push(add(J[j], mul(d, f.l[j])));
    }
    const dg = makeDigit(J, f.r, dors);
    // knuckle heads on the back of the hand (MCP) and the middle joints (PIP)
    const mcp = add(J[0], mul(dors[0], f.r[0] * .5));
    dg.bumps.push({ c: mcp, r: f.r[0] * H.knuckle, k: 3.2 }, { c: add(J[1], mul(dors[1], f.r[1] * .3)), r: f.r[1] * .62, k: 3 });
    knuckles.push(mcp, J[1]);
  }
  {
    const t = H.thumb, J = t.j, dors = [];
    for (let i = 0; i < 3; i++) { const d = norm(sub(J[i + 1], J[i])); dors.push(norm(sub([-.72, -.05, .7], mul(d, dot([-.72, -.05, .7], d))))) }
    const dg = makeDigit(J, t.r, dors);
    dg.bumps.push({ c: add(J[1], mul(dors[1], t.r[1] * .35)), r: t.r[1] * .7, k: 2.5 });
    knuckles.push(J[1], J[2]);
  }
  // tendons on the back of the hand, from the wrist to each knuckle
  const tendons = H.fingers.map((f, i) => { const k = knuckles[i * 2]; return cone([f.m[0] * .42, 10, H.palm.hz0 - 3.2], [k[0], k[1] - 6, k[2] + f.r[0] * .25], H.tendon, H.tendon * .8) });

  const A = H.arm, P = H.palm, BASE = H.base;
  function forearm(px, py, pz) {
    const t = Math.max(0, -py), up = sstep(0, 70, py);         // above the wrist it tapers away inside the palm
    const a = A.a + t * A.ka - up * (A.a - 6), b = A.b + t * A.kb - up * (A.b - 4);
    const k0 = Math.sqrt((px / a) ** 2 + (pz / b) ** 2);
    return Math.max((k0 - 1) * Math.min(a, b), py - 70, BASE - py);
  }
  function palm(px, py, pz) {
    const hx = lerp(P.hx0, P.hx1, sstep(0, 60, py)), hz = lerp(P.hz0, P.hz1, sstep(0, 75, py));
    // cross-section between an ellipse and a rectangle: the back of the hand arches, the edges stay rounded
    const qz = pz + .003 * px * px - 1, n = 2.5;                // a slight cup towards the palm
    const k0 = Math.pow(Math.pow(Math.abs(px - 1) / hx, n) + Math.pow(Math.abs(qz) / hz, n), 1 / n);
    const side = (k0 - 1) * Math.min(hx, hz) * .9;
    const top = py - (P.cy + P.hy) + .004 * px * px;             // the knuckle line arches too
    return -smin(-side, -Math.max(top, -py - 30), P.r);
  }
  function digit(px, py, pz, dg, best) {
    if (boxDist(px, py, pz, dg.lo, dg.hi) > best + 8) return 1e9;
    let d = 1e9;
    for (const c of dg.cones) {
      if (d < 1e8 && boxDist(px, py, pz, c.lo, c.hi) > d + .5) continue;
      const e = roundCone(px, py, pz, c); d = d > 1e8 ? e : smin(d, e, .5);   // collinear pieces: a soft blend would bulge at every seam
    }
    for (const b of dg.bumps) { const e = sphere(px, py, pz, b.c, b.r); if (e < d + b.k) d = smin(d, e, b.k) }
    const e = ellipsoidF(px, py, pz, dg.nail); if (e < d + 1.5) d = smin(d, e, 1.2);
    return d;
  }
  // the shapes are defined around a "female-sized" layout; the man's hand is the same layout scaled
  function sdf0(px, py, pz) {
    let d = smin(forearm(px, py, pz), palm(px, py, pz), 16);
    if (py > -30 && py < 100) {
      d = smin(d, ellipsoid(px, py, pz, H.thenar[0], H.thenar[1]), 10);
      d = smin(d, ellipsoid(px, py, pz, H.hypo[0], H.hypo[1]), 9);
      if (py < 15) d = smin(d, sphere(px, py, pz, H.styloid[0], H.styloid[1]), 6);
      if (pz > 0 && py > 0) for (const c of tendons) if (boxDist(px, py, pz, c.lo, c.hi) < 6) d = smin(d, roundCone(px, py, pz, c), 5);
    }
    let f = 1e9;
    if (py > 40) for (let i = 0; i < 4; i++) f = Math.min(f, digit(px, py, pz, digits[i], Math.min(f, d)));
    d = smin(d, f, 7);
    if (px < 15 && py > -20) d = smin(d, digit(px, py, pz, digits[4], d), 9);
    return d;
  }
  // the hand tilts back a little at the wrist (like a display hand), bending smoothly above the crease
  const th = (H.bend || 0) * Math.PI / 180;
  const unbend = (y, z) => { const a = th * sstep(-6, 28, y), c = Math.cos(a), s = Math.sin(a); return [y * c + z * s, -y * s + z * c] };
  const sdf = (x, y, z) => { if (y < -6) return sdf0(x, y, z); const [qy, qz] = unbend(y, z); return sdf0(x, qy, qz) };
  return { sdf, H, tips, knuckles, nails, box: H.box, base: BASE, unbend };
}

/* ---------------------------------------------------------------- surface nets mesher */
function buildGeometry(M, h = 1.5) {
  const sdf = M.sdf, [lo, hi] = M.box;
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const F = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  const B = 4, far = B * h * .87 * 1.3 + 3 * h;
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const dc = sdf(lo[0] + (bi + B / 2) * h, lo[1] + (bj + B / 2) * h, lo[2] + (bk + B / 2) * h);
    const ei = Math.min(nx, bi + B), ej = Math.min(ny, bj + B), ek = Math.min(nz, bk + B);
    for (let k = bk; k < ek; k++) for (let j = bj; j < ej; j++) for (let i = bi; i < ei; i++)
      F[id(i, j, k)] = Math.abs(dc) > far ? dc : sdf(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const C = new Int32Array(nx * ny * nz).fill(-1), P = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0;
    for (let c = 0; c < 8; c++) { cv[c] = F[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2 & 1))]; if (cv[c] < 0) m |= 1 << c }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((cv[a] < 0) === (cv[b] < 0)) continue;
      const t = cv[a] / (cv[a] - cv[b]);
      sx += lerp(a & 1, b & 1, t); sy += lerp(a >> 1 & 1, b >> 1 & 1, t); sz += lerp(a >> 2 & 1, b >> 2 & 1, t); n++;
    }
    C[id(i, j, k)] = P.length / 3;
    P.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
  }
  const I = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d) };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const f0 = F[id(i, j, k)], in0 = f0 < 0;
    if (in0 !== (F[id(i + 1, j, k)] < 0)) quad(C[id(i, j - 1, k - 1)], C[id(i, j, k - 1)], C[id(i, j, k)], C[id(i, j - 1, k)], !in0);
    if (in0 !== (F[id(i, j + 1, k)] < 0)) quad(C[id(i - 1, j, k - 1)], C[id(i - 1, j, k)], C[id(i, j, k)], C[id(i, j, k - 1)], !in0);
    if (in0 !== (F[id(i, j, k + 1)] < 0)) quad(C[id(i - 1, j - 1, k)], C[id(i, j - 1, k)], C[id(i, j, k)], C[id(i - 1, j, k)], !in0);
  }
  // pull every vertex onto the surface; normal from the field's gradient; then bake occlusion and colour
  const nv = P.length / 3, N = new Float32Array(P.length), skinC = new Float32Array(P.length), plainC = new Float32Array(P.length), e = .25;
  const near = (p, list, s) => { let m = 0; for (const q of list) { const d2 = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; m = Math.max(m, Math.exp(-d2 / (2 * s * s))) } return m };
  for (let v = 0; v < P.length; v += 3) {
    let x = P[v], y = P[v + 1], z = P[v + 2], gx = 0, gy = 1, gz = 0;
    for (let it = 0; it < 2; it++) {
      const d = sdf(x, y, z);
      gx = sdf(x + e, y, z) - sdf(x - e, y, z); gy = sdf(x, y + e, z) - sdf(x, y - e, z); gz = sdf(x, y, z + e) - sdf(x, y, z - e);
      const gl = len3(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
      if (Math.abs(d) < h) { x -= gx * d; y -= gy * d; z -= gz * d }
    }
    P[v] = x; P[v + 1] = y; P[v + 2] = z; N[v] = gx; N[v + 1] = gy; N[v + 2] = gz;
    let occ = 0;
    for (const [s, w] of [[3, .15], [6, .28], [10, .25], [16, .18]]) occ += w * Math.max(0, s - sdf(x + gx * s, y + gy * s, z + gz * s)) / s;
    const [uy, uz] = y < -6 ? [y, z] : M.unbend(y, z), ao = Math.max(.42, 1 - occ * 1.15), p = [x, uy, uz];
    let nailT = 0;
    for (const n of M.nails) if (ellipsoidF(x, uy, uz, { ...n, r: [n.r[0] * .98, n.r[1] * 1.02, n.r[2] + 1] }) < 0) nailT = dot(sub(p, n.tip), n.d) > -1 && M.H.nailExt ? 2 : 1;
    const red = Math.max(near(p, M.tips, 8), .55 * near(p, M.knuckles, 6));
    if (nailT === 2) { skinC[v] = 1.28 * ao; skinC[v + 1] = 1.3 * ao; skinC[v + 2] = 1.36 * ao }   // French tip
    else if (nailT) { skinC[v] = 1.07 * ao; skinC[v + 1] = .97 * ao; skinC[v + 2] = .98 * ao }
    else { skinC[v] = ao; skinC[v + 1] = ao * (1 - .1 * red); skinC[v + 2] = ao * (1 - .13 * red) }
    const a2 = lerp(1, ao, .75); plainC[v] = plainC[v + 1] = plainC[v + 2] = a2;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new T.BufferAttribute(N, 3));
  g.userData = { skin: new T.BufferAttribute(skinC, 3), plain: new T.BufferAttribute(plainC, 3) };
  g.setAttribute('color', g.userData.skin);
  // make sure faces point outwards (compare the first triangle with the field normal)
  if (I.length) {
    const a = I[0] * 3, b = I[1] * 3, c = I[2] * 3;
    const u = sub([P[b], P[b + 1], P[b + 2]], [P[a], P[a + 1], P[a + 2]]), w = sub([P[c], P[c + 1], P[c + 2]], [P[a], P[a + 1], P[a + 2]]);
    if (dot(cross(u, w), [N[a], N[a + 1], N[a + 2]]) < 0) for (let t = 0; t < I.length; t += 3) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s }
  }
  g.setIndex(I);
  return g;
}
// wrist circumference of a model at a given height, by casting rays outwards in the horizontal plane
function girth(sdf, y) {
  let per = 0, prev = null, first = null;
  for (let i = 0; i <= 72; i++) {
    const a = i / 72 * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a); let r = 5;
    for (let it = 0; it < 60; it++) { const d = sdf(dx * r, y, dz * r); if (Math.abs(d) < .02) break; r += d }
    const p = [dx * r, dz * r]; if (prev) per += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; if (!first) first = p;
  }
  return per;
}
const MODELS = {};
function getModel(g) {
  if (!MODELS[g]) {
    const M = buildModel(HANDS[g]); M.geo = buildGeometry(M); M.girth = girth(M.sdf, -20);
    MODELS[g] = M;
  }
  return MODELS[g];
}

/* ---------------------------------------------------------------- viewer */
const TONES = [
  { k: 'light', c: '#f2cdb3', rough: .42, coat: .12, sheen: .35, skin: true },   // soft peach, like a silicone display hand
  { k: 'medium', c: '#c99572', rough: .5, coat: .06, sheen: .3, skin: true },
  { k: 'deep', c: '#7f5039', rough: .48, coat: .08, sheen: .3, skin: true },
  { k: 'ivory', c: '#efe7dc', rough: .32, coat: .5, sheen: 0 },
  { k: 'velvet', c: '#2b2528', rough: .9, coat: 0, sheen: 1 },
];
const CSS = `
.h3-wrap{position:fixed;inset:0;z-index:1000;background:radial-gradient(120% 90% at 50% 35%,#fbf6ef 0%,#eadfd2 60%,#d9cabb 100%);color:#24113f;font-family:inherit;touch-action:none;user-select:none;-webkit-user-select:none}
.h3-wrap canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab}
.h3-wrap canvas:active{cursor:grabbing}
.h3-top{position:absolute;left:0;right:0;top:0;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:max(12px,env(safe-area-inset-top)) 14px 10px}
.h3-top b{font-size:15px}
.h3-seg{display:flex;background:rgba(36,17,63,.08);border-radius:999px;padding:3px;gap:2px}
.h3-seg button{border:0;background:none;border-radius:999px;padding:8px 14px;font:700 14px/1 inherit;color:#24113f;cursor:pointer;min-height:36px}
.h3-seg button[aria-pressed=true]{background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.12)}
.h3-load{position:absolute;inset:0;display:grid;place-items:center;font-weight:700;font-size:15px;color:#24113f;pointer-events:none}
.h3-load[hidden]{display:none}
.h3-btn{border:0;border-radius:999px;min-height:44px;min-width:44px;padding:0 16px;font:700 15px/1 inherit;background:rgba(36,17,63,.08);color:#24113f;cursor:pointer}
.h3-btn.main{background:#24113f;color:#fff}
.h3-bot{position:absolute;left:0;right:0;bottom:0;padding:10px 14px max(14px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px;align-items:center;pointer-events:none}
.h3-bot>*{pointer-events:auto}
.h3-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center}
.h3-hint{font-size:13px;opacity:.75;text-align:center}
.h3-fit{font-size:14px;font-weight:700;padding:6px 12px;border-radius:999px;background:rgba(255,255,255,.7)}
.h3-sw{width:30px;height:30px;border-radius:50%;border:2px solid rgba(36,17,63,.15);cursor:pointer;padding:0}
.h3-sw[aria-pressed=true]{outline:3px solid #24113f;outline-offset:2px}
.h3-wrap label{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600}
.h3-wrap input[type=range]{width:150px;accent-color:#24113f}
.h3-shot{position:absolute;inset:0;background:rgba(20,10,30,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;color:#fff}
.h3-shot img{max-width:100%;max-height:70vh;border-radius:14px}
.h3-shot .h3-btn{background:rgba(255,255,255,.18);color:#fff}
.h3-shot .h3-btn.main{background:#f4d35e;color:#24113f}
`;

function studioEnv(renderer) {
  const s = new T.Scene(), box = new T.BoxGeometry(1, 1, 1);
  const room = new T.Mesh(box, new T.MeshBasicMaterial({ color: 0x8a8076, side: T.BackSide })); room.scale.set(20, 14, 20); room.position.y = 5; s.add(room);
  const panel = (x, y, z, sx, sy, sz, v) => { const m = new T.Mesh(box, new T.MeshBasicMaterial({ color: new T.Color(v, v, v * .96) })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); s.add(m) };
  panel(-6, 7, 4, .2, 6, 6, 6); panel(7, 5, 2, .2, 4, 8, 3); panel(0, 11.8, 0, 8, .2, 8, 4); panel(0, 4, -9.8, 10, 6, .2, 1.6);
  const pm = new T.PMREMGenerator(renderer), rt = pm.fromScene(s, .04); pm.dispose(); return rt.texture;
}

/* opts: {beads:[{src,d,h}], wristCm, brand, txt:{...}, onPhoto()} */
export async function openHand3D(opts) {
  const tx = opts.txt;
  if (!document.getElementById('h3-css')) { const s = document.createElement('style'); s.id = 'h3-css'; s.textContent = CSS; document.head.append(s) }
  const wrap = document.createElement('div'); wrap.className = 'h3-wrap'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', tx.title);
  wrap.innerHTML = `<div class="h3-top"><b>${tx.title}</b><div class="h3-seg" data-gender><button data-g="f">${tx.female}</button><button data-g="m">${tx.male}</button></div><button class="h3-btn" data-x>${tx.close}</button></div><div class="h3-load">${tx.loading}</div>
    <div class="h3-bot"><span class="h3-fit" hidden></span><div class="h3-hint">${tx.drag}</div>
    <div class="h3-row" data-tones>${TONES.map((t, i) => `<button class="h3-sw" style="background:${t.c}" data-tone="${i}" aria-label="${tx.tones[i]}" title="${tx.tones[i]}" aria-pressed="false"></button>`).join('')}</div>
    ${opts.fixedWrist ? '' : `<div class="h3-row"><label>${tx.wrist} <input type="range" min="10" max="22" step=".5" data-wr> <span data-wv></span></label></div>`}
    <div class="h3-row"><button class="h3-btn main" data-snap>${tx.snap}</button>${opts.onPhoto ? `<button class="h3-btn" data-photo>${tx.usePhoto}</button>` : ''}</div></div>`;
  document.body.append(wrap); document.documentElement.style.overflow = 'hidden';
  const fitEl = wrap.querySelector('.h3-fit'), hintEl = wrap.querySelector('.h3-hint');

  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  wrap.prepend(renderer.domElement);
  const scene = new T.Scene(); scene.environment = studioEnv(renderer); scene.environmentIntensity = .9;
  const cam = new T.PerspectiveCamera(28, 1, 10, 5000);

  scene.add(new T.HemisphereLight(0xfff6ec, 0x8c7a6a, .6));
  const key = new T.DirectionalLight(0xfff1e2, 2.1); key.position.set(-180, 320, 260); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; key.shadow.bias = -.0004; key.shadow.normalBias = .6;
  Object.assign(key.shadow.camera, { left: -150, right: 150, top: 220, bottom: -220, near: 50, far: 900 }); scene.add(key);
  const rim = new T.DirectionalLight(0xe8eeff, .7); rim.position.set(220, 120, -200); scene.add(rim);

  // hand + stand
  const world = new T.Group(); scene.add(world);
  const store = (k, v) => { try { v === undefined ? (v = localStorage.getItem(k)) : localStorage.setItem(k, v) } catch (e) { } return v };
  let gender = store('lumora-hand') === 'm' ? 'm' : 'f', toneI = Math.min(TONES.length - 1, +(store('lumora-tone') || 0) || 0);
  const skin = new T.MeshPhysicalMaterial({ color: TONES[0].c, vertexColors: true, specularIntensity: .45 });
  const hand = new T.Mesh(new T.BufferGeometry(), skin); hand.visible = false; hand.castShadow = hand.receiveShadow = true; world.add(hand);
  let M = null;
  const setTone = i => { const t = TONES[i]; toneI = i; skin.color.set(t.c); skin.roughness = t.rough; skin.clearcoat = t.coat; skin.clearcoatRoughness = .4; skin.sheen = t.sheen; skin.sheenRoughness = .55;
    t.skin ? skin.sheenColor.set('#ffb8a2') : skin.sheenColor.set(t.c).offsetHSL(0, 0, .15); skin.needsUpdate = true;
    if (M) hand.geometry.setAttribute('color', t.skin ? M.geo.userData.skin : M.geo.userData.plain);
    wrap.querySelectorAll('[data-tone]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.tone === i)); store('lumora-tone', i); dirty = 2 };
  const loadEl = wrap.querySelector('.h3-load');
  async function setGender(g) {
    gender = g; store('lumora-hand', g);
    wrap.querySelectorAll('[data-g]').forEach(x => x.setAttribute('aria-pressed', x.dataset.g === g));
    if (!MODELS[g]) { loadEl.hidden = false; await new Promise(r => setTimeout(r, 30)) }   // let the 'loading' text paint first
    M = getModel(g); loadEl.hidden = true;
    home.yaw = O.yaw = g === 'm' ? Math.PI - .35 : -.45; O.pitch = home.pitch; O.vy = O.vp = 0;   // the man's hand is shown palm first, like the reference
    hand.geometry = M.geo; hand.visible = true; setTone(toneI); rest();
  }
  const stand = new T.Mesh(new T.CylinderGeometry(62, 62, 14, 72), new T.MeshPhysicalMaterial({ color: '#fbfbf9', roughness: .12, clearcoat: 1, clearcoatRoughness: .05 }));   // white acrylic base
  stand.position.y = -178; stand.castShadow = stand.receiveShadow = true; world.add(stand);
  const floor = new T.Mesh(new T.CircleGeometry(400, 48), new T.ShadowMaterial({ opacity: .16 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -186; floor.receiveShadow = true; world.add(floor);

  // bracelet: camera-facing photo sprites, invisible spheres for the shadows, and the elastic cord
  const ring = new T.Group(); world.add(ring);
  const spin = new T.Group(); ring.add(spin); const SPIN = Math.PI * 2 / 24; let tPrev = performance.now();   // one turn every 24 s
  const maxR = Math.max(...opts.beads.map(b => b.d / 2));
  const L = opts.beads.reduce((a, b) => a + b.d, 0), R = L / (2 * Math.PI), loader = new T.TextureLoader();
  const beadPos = []; let c = 0; const ghost = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const sph = new T.SphereGeometry(1, 16, 12); let pending = opts.beads.length;
  for (const b of opts.beads) {
    const th = (c + b.d / 2) / L * Math.PI * 2; c += b.d;
    const tex = loader.load(b.src, () => { if (--pending <= 0) dirty = 2 }, undefined, () => { --pending }); tex.colorSpace = T.SRGBColorSpace;
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, alphaTest: .08, toneMapped: false }));
    const size = b.d * (b.h || 1), x = Math.cos(th) * R, z = Math.sin(th) * R;
    sp.scale.set(size, size, 1); sp.position.set(x, 0, z); spin.add(sp);
    const sh = new T.Mesh(sph, ghost); sh.scale.setScalar(b.d * .48); sh.position.set(x, 0, z); sh.castShadow = true; spin.add(sh);
    beadPos.push({ x, z, r: b.d / 2, sp });
  }
  const cord = new T.Mesh(new T.TorusGeometry(R, .45, 6, 96), new T.MeshStandardMaterial({ color: '#f2ede4', roughness: .6 }));
  cord.rotation.x = Math.PI / 2; ring.add(cord);

  // let the bracelet slide down the arm until it rests (the forearm gets wider further down)
  // same sizing rule as the DIY page: inner length (centre line minus π·bead) vs wrist; 0.3–1.6 cm = good
  const netCm = (L - Math.PI * L / opts.beads.length) / 10, fitOf = w => netCm - w;
  const userW = Math.min(22, Math.max(10, opts.wristCm || 16));
  let wristCm = userW;   // always the customer's own wrist (or the 16 cm default)
  const shownNote = wristCm !== userW ? tx.shownAt.replace('{u}', userW.toFixed(1)).replace('{w}', wristCm.toFixed(1)) : '';
  const tiltM = new T.Matrix4(), tmp = new T.Vector3(), camL = new T.Vector3();
  function rest() {
    if (!M) return;
    const s = wristCm * 10 / M.girth, P = 2 * Math.PI * (R - L / opts.beads.length / 2) / (wristCm * 10);  // inner length vs wrist
    hand.scale.setScalar(s); stand.scale.set(s * M.H.arm.a / 29.5, 1, s * M.H.arm.a / 29.5); stand.position.y = M.base * s - 8; floor.position.y = M.base * s - 16;
    const tilt = Math.min(.2, Math.max(.04, (P - 1) * .8));
    ring.rotation.set(tilt, 0, tilt * .35); ring.updateMatrix(); tiltM.makeRotationFromEuler(ring.rotation);
    // the beads keep turning, so test the whole circle with the largest bead
    const hits = y => { for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2; tmp.set(Math.cos(a) * R, 0, Math.sin(a) * R).applyMatrix4(tiltM); if (M.sdf(tmp.x / s, (tmp.y + y) / s, tmp.z / s) * s < maxR + .5) return true } return false };
    // start just below the wrist crease and let it slide down the forearm; the wrist bone stops it ~45 mm down
    let y = -14 * s; const low = -45 * s;
    while (y > low && !hits(y - 1)) y -= 1;
    ring.position.set(0, y, 0);
    const diff = fitOf(wristCm);
    fitEl.hidden = false; fitEl.textContent = diff < .3 ? tx.fitTight : diff > 1.6 ? tx.fitLoose : tx.fitGood;
    hintEl.textContent = shownNote && wristCm !== userW ? shownNote : tx.drag;
    target.set(0, y + 45 * s, 0); O.dist = home.dist = baseDist * wristCm / 16; dirty = 2;
  }

  // orbit
  const target = new T.Vector3(0, 30, 0);
  const O = { yaw: -.45, pitch: .22, dist: 560, vy: 0, vp: 0 }, home = { ...O };
  let W = 1, H = 1, dirty = 2, alive = true, raf = 0, baseDist = 620;
  function resize() {
    W = wrap.clientWidth; H = wrap.clientHeight; renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    baseDist = Math.max(620, 125 / (Math.tan(cam.fov * Math.PI / 360) * cam.aspect)); home.dist = O.dist = baseDist * wristCm / 16; dirty = 2;   // keep ~18 cm of width in view on narrow phones
  }
  const ro = new ResizeObserver(resize); ro.observe(wrap); resize();
  const ptr = new Map(); let pinch0 = 0, dist0 = 0, last = 0;
  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); O.vy = O.vp = 0;
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); dist0 = O.dist }
    const now = performance.now(); if (now - last < 300 && ptr.size === 1) Object.assign(O, home, { dist: home.dist }); last = now; dirty = 2 });
  cv.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptr.size === 1) { O.vy = -dx * .008; O.vp = dy * .006; O.yaw += O.vy; O.pitch += O.vp }
    else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; O.dist = dist0 * pinch0 / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }
    dirty = 2 });
  const up = e => { ptr.delete(e.pointerId) };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); O.dist *= Math.exp(e.deltaY * .0012); dirty = 2 }, { passive: false });

  function frame() {
    if (!alive) return; raf = requestAnimationFrame(frame);
    if (!ptr.size && (Math.abs(O.vy) > 1e-4 || Math.abs(O.vp) > 1e-4)) { O.yaw += O.vy; O.pitch += O.vp; O.vy *= .92; O.vp *= .92; dirty = 1 }
    const now = performance.now(); spin.rotation.y += SPIN * Math.min(.05, (now - tPrev) / 1000); tPrev = now; dirty = Math.max(dirty, 1);   // beads orbit the wrist at a steady pace
    if (!dirty) return; dirty = Math.max(0, dirty - 1);
    O.pitch = Math.min(.9, Math.max(-.35, O.pitch)); O.dist = Math.min(1100, Math.max(200, O.dist));
    cam.position.set(target.x + Math.sin(O.yaw) * Math.cos(O.pitch) * O.dist, target.y + Math.sin(O.pitch) * O.dist, target.z + Math.cos(O.yaw) * Math.cos(O.pitch) * O.dist);
    cam.lookAt(target);
    // a sprite is flat: bring each one forward by its bead's radius so depth is judged at the bead's front, not its centre
    world.updateMatrixWorld(); camL.copy(cam.position); spin.worldToLocal(camL);
    for (const b of beadPos) { tmp.set(camL.x - b.x, camL.y, camL.z - b.z).normalize().multiplyScalar(b.r * .95); b.sp.position.set(b.x + tmp.x, tmp.y, b.z + tmp.z) }
    renderer.render(scene, cam);
  }

  // controls
  const wr = wrap.querySelector('[data-wr]'), wv = wrap.querySelector('[data-wv]');
  if (wr) { wr.value = wristCm; wv.textContent = wristCm.toFixed(1) + ' cm';
    wr.oninput = () => { wristCm = +wr.value; wv.textContent = wristCm.toFixed(1) + ' cm'; rest() } }
  wrap.querySelector('[data-tones]').onclick = e => { const b = e.target.closest('[data-tone]'); if (b) setTone(+b.dataset.tone) };
  wrap.querySelector('[data-gender]').onclick = e => { const b = e.target.closest('[data-g]'); if (b && b.dataset.g !== gender) setGender(b.dataset.g) };
  const close = () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); wrap.remove(); document.documentElement.style.overflow = ''; removeEventListener('keydown', onKey) };
  const onKey = e => { if (e.key === 'Escape') close() }; addEventListener('keydown', onKey);
  wrap.querySelector('[data-x]').onclick = close;
  const ph = wrap.querySelector('[data-photo]'); if (ph) ph.onclick = () => { close(); opts.onPhoto() };
  wrap.querySelector('[data-snap]').onclick = () => {
    renderer.render(scene, cam);
    const dpr = renderer.getPixelRatio(), cw = Math.round(W * dpr), ch = Math.round(H * dpr), out = document.createElement('canvas'); out.width = cw; out.height = ch;
    const g = out.getContext('2d'), gr = g.createRadialGradient(cw / 2, ch * .35, 0, cw / 2, ch * .35, Math.max(cw, ch) * .8);
    gr.addColorStop(0, '#fbf6ef'); gr.addColorStop(.6, '#eadfd2'); gr.addColorStop(1, '#d9cabb'); g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
    g.drawImage(cv, 0, 0, cw, ch);
    g.font = `700 ${Math.round(26 * dpr)}px "Dancing Script","ZCOOL KuaiLe",cursive`; g.fillStyle = 'rgba(36,17,63,.7)'; g.textAlign = 'right'; g.fillText(opts.brand || '', cw - 16 * dpr, ch - 18 * dpr);
    out.toBlob(blob => {
      if (!blob) return; const url = URL.createObjectURL(blob), box = document.createElement('div'); box.className = 'h3-shot';
      box.innerHTML = `<img alt="" src="${url}"><div class="h3-row"><button class="h3-btn main" data-share>${tx.share}</button><a class="h3-btn" style="display:inline-flex;align-items:center;text-decoration:none" download="${(opts.brand || 'bracelet').replace(/\W+/g, '') || 'bracelet'}-3d.jpg" href="${url}">${tx.save}</a><button class="h3-btn" data-back>${tx.back}</button></div>`;
      wrap.append(box);
      const file = new File([blob], 'bracelet.jpg', { type: 'image/jpeg' }), sh = box.querySelector('[data-share]');
      if (!(navigator.canShare && navigator.canShare({ files: [file] }))) sh.remove(); else sh.onclick = () => navigator.share({ files: [file], title: opts.brand }).catch(() => { });
      box.querySelector('[data-back]').onclick = () => { box.remove(); URL.revokeObjectURL(url) };
    }, 'image/jpeg', .92);
  };
  frame(); setGender(gender);
  return { close };
}
