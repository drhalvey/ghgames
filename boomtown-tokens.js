/* ===================================================================
   BOOMTOWN TOKENS: the playing pieces.
   Every piece is modelled in code as one smooth skin with bones in it,
   so it costs one draw call and can still blink, hop, flap and sulk.
     const f = BTTokens.make("roo", "#ff5d5d")   -> { mesh, update(dt, T, state) }
     BTTokens.STYLE[id]                          -> how it travels between squares
     BTTokens.night(0..1)                        -> lamps and shine for the time of day
     BTTokens.portraits(col, (id, url) => ...)   -> small pictures for the picker
   A new piece needs three things: MODEL (its shape), STYLE (how it
   travels) and MOVES (what its bones do each frame).
   =================================================================== */
window.BTTokens = (function () {
"use strict";
const THREE = window.THREE, PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, u) => a + (b - a) * u;
const ss = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const LC = {}, lin = c => typeof c !== "string" ? c : LC[c] || (LC[c] = (k => [k.r, k.g, k.b])(new THREE.Color(c).convertSRGBToLinear()));
const mixC = (a, b, u) => [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)];
const TINT = "tint"; // "paint this in the player's colour"
const SIDES = [-1, 1];

/* ===================================================================
   SOFT SHAPES: blobs and limbs that melt into each other, like clay
   =================================================================== */
function invRot(r) { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2])).transpose(); return m.elements; }
function shape(o) { // fills in what the distance sums need
  if (o.rot) o.m = invRot(o.rot);
  if (o.t === "limb") { const [ax, ay, az] = o.a, [bx, by, bz] = o.b; o.ba = [bx - ax, by - ay, bz - az]; o.l2 = o.ba[0] ** 2 + o.ba[1] ** 2 + o.ba[2] ** 2; o.rr = o.ra - o.rb; o.a2 = o.l2 - o.rr * o.rr; o.il2 = 1 / o.l2; o.c = [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2]; o.R = Math.sqrt(o.l2) / 2 + Math.max(o.ra, o.rb); }
  else o.R = o.t === "box" ? Math.hypot(o.r[0], o.r[1], o.r[2]) : Math.max(o.r[0], o.r[1], o.r[2]);
  return o;
}
function dist(o, x, y, z) {
  if (o.t === "limb") {
    const px = x - o.a[0], py = y - o.a[1], pz = z - o.a[2], ba = o.ba, yy = px * ba[0] + py * ba[1] + pz * ba[2], zz = yy - o.l2;
    const qx = px * o.l2 - ba[0] * yy, qy = py * o.l2 - ba[1] * yy, qz = pz * o.l2 - ba[2] * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * o.l2, z2 = zz * zz * o.l2;
    const k = Math.sign(o.rr) * o.rr * o.rr * x2;
    if (Math.sign(zz) * o.a2 * z2 > k) return Math.sqrt(x2 + z2) * o.il2 - o.rb;
    if (Math.sign(yy) * o.a2 * y2 < k) return Math.sqrt(x2 + y2) * o.il2 - o.ra;
    return (Math.sqrt(x2 * o.a2 * o.il2) + yy * o.rr) * o.il2 - o.ra;
  }
  let px = x - o.c[0], py = y - o.c[1], pz = z - o.c[2]; const m = o.m, r = o.r;
  if (m) { const a = px, b = py, c = pz; px = m[0] * a + m[4] * b + m[8] * c; py = m[1] * a + m[5] * b + m[9] * c; pz = m[2] * a + m[6] * b + m[10] * c; }
  if (o.t === "box") { const e = o.e || 0.01, qx = abs(px) - r[0] + e, qy = abs(py) - r[1] + e, qz = abs(pz) - r[2] + e; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - e; }
  const a = px / r[0], b = py / r[1], c = pz / r[2], k0 = Math.sqrt(a * a + b * b + c * c); if (k0 < 1e-5) return -Math.min(r[0], r[1], r[2]);
  const a2 = a / r[0], b2 = b / r[1], c2 = c / r[2]; return k0 * (k0 - 1) / Math.sqrt(a2 * a2 + b2 * b2 + c2 * c2);
}
class Clay {
  constructor() { this.s = []; this.paint = []; this.cuts = []; }
  // ball: centre, radii, bone, colour, k = how softly it melts into the rest
  ball(c, r, bone, col, k, rot) { this.s.push(shape({ t: "ball", c, r: r.length ? r : [r, r, r], bone, col, k: k == null ? 0.03 : k, rot })); return this; }
  limb(a, b, ra, rb, bone, col, k) { this.s.push(shape({ t: "limb", a, b, ra, rb, bone, col, k: k == null ? 0.02 : k })); return this; }
  box(c, r, e, bone, col, k, rot) { this.s.push(shape({ t: "box", c, r, e, bone, col, k: k == null ? 0.01 : k, rot })); return this; }
  chain(pts, bone, col, k) { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; this.limb(a.slice(0, 3), b.slice(0, 3), a[3], b[3], typeof bone === "string" ? bone : bone[Math.min(i - 1, bone.length - 1)], typeof col === "string" ? col : col[Math.min(i - 1, col.length - 1)], k); } return this; }
  dye(c, r, col, soft, rot, bones) { this.paint.push(Object.assign(shape({ t: "ball", c, r: r.length ? r : [r, r, r], rot }), { col: lin(col), soft: soft || 0.015, bones })); return this; }
  only(...bones) { const c = new Clay(); c.s = this.s.filter(o => bones.includes(o.bone)); return c; }
  cut(c, r, k, rot) { this.cuts.push(shape({ t: "ball", c, r: r.length ? r : [r, r, r], k: k || 0.01, rot })); return this; }
  d(x, y, z) {
    let d = 9; const S = this.s;
    for (let i = 0; i < S.length; i++) {
      const o = S[i], c = o.c, far = Math.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) - o.R; if (far > d + o.k) continue;
      const e = dist(o, x, y, z), k = o.k; if (k > 0 && d < 8) { const h = Math.max(k - abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } else d = Math.min(d, e);
    }
    for (const o of this.cuts) { const e = -dist(o, x, y, z), h = Math.max(o.k - abs(d - e), 0) / o.k; d = Math.max(d, e) + h * h * o.k * 0.25; }
    return d;
  }
  n(x, y, z) { const e = 0.0015, a = this.d(x + e, y, z) - this.d(x - e, y, z), b = this.d(x, y + e, z) - this.d(x, y - e, z), c = this.d(x, y, z + e) - this.d(x, y, z - e), l = Math.sqrt(a * a + b * b + c * c) || 1; return [a / l, b / l, c / l]; }
  // follow a straight line until it meets the skin
  cast(o, dir, lift) {
    const l = Math.hypot(dir[0], dir[1], dir[2]), D = [dir[0] / l, dir[1] / l, dir[2] / l]; let t = 0, best = 9, bt = 0;
    for (let i = 0; i < 40; i++) { const d = this.d(o[0] + D[0] * t, o[1] + D[1] * t, o[2] + D[2] * t); if (d < best) { best = d; bt = t; } if (d < 0.0004) break; t += d * 0.9; if (t > 1.5) break; }
    const p = [o[0] + D[0] * bt, o[1] + D[1] * bt, o[2] + D[2] * bt], n = this.n(p[0], p[1], p[2]), k = (lift || 0) - Math.max(0, best); return [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];
  }
}

/* ===================================================================
   A FIGURE: skin, bones and all its hard bits in one list of triangles
   =================================================================== */
class Fig {
  constructor(bones) {
    this.names = Object.keys(bones); this.bones = bones; this.ix = {}; this.names.forEach((n, i) => this.ix[n] = i);
    this.P = []; this.N = []; this.K = []; this.M = []; this.SI = []; this.SW = []; this.I = []; this.lids = {};
    this.near = this.names.map(n => { const s = new Set([n, bones[n][0]]); this.names.forEach(m => { if (bones[m][0] === n) s.add(m); }); return s; });
  }
  // how much each bone pulls on a point of the clay
  pull(clay, x, y, z, only) {
    const w = {}, c = {}; let lo = 9, dom = null; const ds = clay.s.map(o => { const e = dist(o, x, y, z); if (e < lo) { lo = e; dom = o; } return e; }), ok = this.near[this.ix[dom.bone]]; let cs = 0; const col = [0, 0, 0];
    clay.s.forEach((o, i) => { const e = ds[i] - lo; if (e > 0.12) return; const a = Math.exp(-e / 0.014); if (ok.has(o.bone)) w[o.bone] = (w[o.bone] || 0) + a; const b = Math.exp(-e / 0.009), k = lin(o.col); cs += b; col[0] += k[0] * b; col[1] += k[1] * b; col[2] += k[2] * b; });
    let L = Object.keys(w).map(k => [this.ix[k], w[k]]).sort((a, b) => b[1] - a[1]).slice(0, 4); const t = L.reduce((a, b) => a + b[1], 0); L = L.map(a => [a[0], a[1] / t]);
    let k = [col[0] / cs, col[1] / cs, col[2] / cs]; if (!only) for (const p of clay.paint) { if (p.bones && !p.bones.includes(dom.bone)) continue; const u = ss(p.soft, -p.soft, dist(p, x, y, z)); if (u > 0) k = mixC(k, p.col, u); }
    return { w: L, k };
  }
  put(p, n, k, m, w) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.K.push(k[0], k[1], k[2]); this.M.push(m[0], m[1], m[2], m[3]); for (let i = 0; i < 4; i++) { this.SI.push(w[i] ? w[i][0] : 0); this.SW.push(w[i] ? w[i][1] : 0); } return this.P.length / 3 - 1; }
  mat(o) { return [o.rough == null ? 0.6 : o.rough, o.fur || 0, o.glow || 0, o.metal || 0]; }
  // turn clay into triangles: h = size of the squares
  skin(clay, h, o) {
    o = Object.assign({ rough: 0.86, fur: 1 }, o); const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const s of clay.s) for (let a = 0; a < 3; a++) { const A = s.t === "limb" ? Math.min(s.a[a] - s.ra, s.b[a] - s.rb) : s.c[a] - (s.m ? s.R : s.r[a]), B = s.t === "limb" ? Math.max(s.a[a] + s.ra, s.b[a] + s.rb) : s.c[a] + (s.m ? s.R : s.r[a]); lo[a] = Math.min(lo[a], A); hi[a] = Math.max(hi[a], B); }
    const n = lo.map((l, a) => Math.ceil((hi[a] - l) / h) + 4), O = lo.map(l => l - h * 1.5), sx = n[0], sxy = n[0] * n[1], F = new Float32Array(sxy * n[2]);
    // big empty (or solid) areas are skipped in blocks of four
    const B = 4, R = h * B * 0.9; for (let kz = 0; kz < n[2]; kz += B) for (let ky = 0; ky < n[1]; ky += B) for (let kx = 0; kx < n[0]; kx += B) {
      const c = clay.d(O[0] + (kx + 1.5) * h, O[1] + (ky + 1.5) * h, O[2] + (kz + 1.5) * h), skip = abs(c) > R * 1.6;
      for (let z = kz; z < Math.min(kz + B, n[2]); z++) for (let y = ky; y < Math.min(ky + B, n[1]); y++) for (let x = kx; x < Math.min(kx + B, n[0]); x++) F[x + y * sx + z * sxy] = skip ? c : clay.d(O[0] + x * h, O[1] + y * h, O[2] + z * h);
    }
    const id = new Int32Array(F.length).fill(-1), m = this.mat(o), top = hi[1], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], v = new Array(8);
    for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
      const i = x + y * sx + z * sxy; let neg = 0; for (let c = 0; c < 8; c++) { v[c] = F[i + (c & 1) + ((c >> 1) & 1) * sx + (c >> 2) * sxy]; if (v[c] < 0) neg++; } if (!neg || neg === 8) continue;
      let px = 0, py = 0, pz = 0, k = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); px += mix(a & 1, b & 1, t); py += mix((a >> 1) & 1, (b >> 1) & 1, t); pz += mix(a >> 2, b >> 2, t); k++; }
      px = O[0] + (x + px / k) * h; py = O[1] + (y + py / k) * h; pz = O[2] + (z + pz / k) * h; let N = clay.n(px, py, pz);
      const d = clamp(clay.d(px, py, pz), -h, h); px -= N[0] * d; py -= N[1] * d; pz -= N[2] * d; N = clay.n(px, py, pz);
      const q = this.pull(clay, px, py, pz); let c = q.k;
      if (o.shade !== 0) { const u = (o.shade || 1) * (0.1 * N[1] - 0.05 + 0.05 * sin(px * 61 + pz * 37) * sin(py * 47 + pz * 23) - 0.16 * ss(0.12, 0, py) * (N[1] < 0.2 ? 1 : 0)); c = [c[0] * (1 + u), c[1] * (1 + u), c[2] * (1 + u)]; }
      id[i] = this.put([px, py, pz], N, o.col ? o.col([px, py, pz], N, c) : c, m, o.bone ? [[this.ix[o.bone], 1]] : q.w);
    }
    const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) this.I.push(a, b, c, a, c, d); else this.I.push(a, c, b, a, d, c); };
    for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
      const i = x + y * sx + z * sxy, s = F[i] < 0;
      if (s !== F[i + 1] < 0) quad(id[i - sx - sxy], id[i - sxy], id[i], id[i - sx], s);
      if (s !== F[i + sx] < 0) quad(id[i - 1 - sxy], id[i - 1], id[i], id[i - sxy], s);
      if (s !== F[i + sxy] < 0) quad(id[i - 1 - sx], id[i - sx], id[i], id[i - 1], s);
    }
    return this;
  }
  /* a bendy sheet: f(u, v) gives a point. o.ring joins the two ends of u.
     o.col and o.bone can be functions of (u, v, point); o.out is a point the sheet should face away from */
  sheet(nu, nv, f, o) {
    const cols = nu + (o.ring ? 0 : 1), P = [], base = this.P.length / 3, T = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) P.push(f(o.us ? o.us[i] : i / nu, o.vs ? o.vs[j] : j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * cols + i, b = j * cols + (i + 1) % cols, c = a + cols, d = b + cols; T.push(a, b, d, a, d, c); }
    const N = P.map(() => [0, 0, 0]); let sgn = 0;
    for (let k = 0; k < T.length; k += 3) { const a = P[T[k]], b = P[T[k + 1]], c = P[T[k + 2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (let q = 0; q < 3; q++) { const m = N[T[k + q]]; m[0] += nx; m[1] += ny; m[2] += nz; } if (o.out) sgn += nx * (a[0] - o.out[0]) + ny * (a[1] - o.out[1]) + nz * (a[2] - o.out[2]); }
    const fl = o.out && sgn < 0 ? -1 : 1, m = this.mat(o), cs = typeof o.col === "function" ? null : this.tone(o.col, o.shade), bw = typeof o.bone === "string" ? [[this.ix[o.bone], 1]] : null;
    P.forEach((p, k) => { const n = N[k], l = (Math.hypot(n[0], n[1], n[2]) || 1) * fl, u = (k % cols) / nu, v = Math.floor(k / cols) / nv; this.put(p, [n[0] / l, n[1] / l, n[2] / l], cs || this.tone(o.col(u, v, p)), m, bw || this.weigh(o.bone, p, u, v)); });
    for (let k = 0; k < T.length; k += 3) { if (fl < 0) this.I.push(base + T[k], base + T[k + 2], base + T[k + 1]); else this.I.push(base + T[k], base + T[k + 1], base + T[k + 2]); }
    return this;
  }
  tone(c, shade) { if (Array.isArray(c) && c[0] === TINT) return [-1, c[1], 0]; if (c === TINT) return [-1, shade == null ? 1 : shade, 0]; return lin(c); } // a red of -1 marks "player's colour"
  weigh(b, p, u, v) { if (b instanceof Clay) return this.pull(b, p[0], p[1], p[2], 1).w; const r = b(u, v, p); return typeof r === "string" ? [[this.ix[r], 1]] : r.filter(a => a[1] > 0.001).map(a => [this.ix[a[0]], a[1]]); }
  // any ready-made three.js shape
  geo(g, o, x, y, z, sx, sy, sz, rx, ry, rz) {
    const m = new THREE.Matrix4().compose(V(x || 0, y || 0, z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), V(sx == null ? 1 : sx, sy == null ? sx == null ? 1 : sx : sy, sz == null ? sx == null ? 1 : sx : sz)); if (o.m) m.premultiply(o.m);
    const nm = new THREE.Matrix3().getNormalMatrix(m), p = V(0, 0, 0), A = g.attributes, base = this.P.length / 3, mt = this.mat(o), bw = typeof o.bone === "string" ? [[this.ix[o.bone], 1]] : null, flip = m.determinant() < 0, c0 = typeof o.col === "function" ? null : this.tone(o.col, o.shade);
    for (let i = 0; i < A.position.count; i++) { const l = [A.position.getX(i), A.position.getY(i), A.position.getZ(i)]; p.set(l[0], l[1], l[2]).applyMatrix4(m); const q = [p.x, p.y, p.z]; p.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize(); this.put(q, [p.x, p.y, p.z], c0 || this.tone(o.col(l, q)), mt, bw || this.weigh(o.bone, q)); }
    const n = g.index ? g.index.count : A.position.count, at = k => base + (g.index ? g.index.getX(k) : k);
    for (let k = 0; k < n; k += 3) { if (flip) this.I.push(at(k), at(k + 2), at(k + 1)); else this.I.push(at(k), at(k + 1), at(k + 2)); }
    return this;
  }
  ball(c, r, o, rot, q) { r = r.length ? r : [r, r, r]; rot = rot || [0, 0, 0]; return this.geo(orb(q || 10), o, c[0], c[1], c[2], r[0], r[1], r[2], rot[0], rot[1], rot[2]); }
  // a tube through points [x, y, z, radius]; flat < 1 squashes it (along the third axis)
  tube(pts, n, o) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], p[2]))), m = o.seg || (pts.length - 1) * 4, ts = [], ps = []; for (let i = 0; i <= m; i++) { ps.push(c.getPoint(i / m)); ts.push(c.getTangent(i / m)); }
    const up = V(0, 0, 0), sd = V(0, 0, 0), R = i => { const f = i / m * (pts.length - 1), a = Math.min(pts.length - 2, Math.floor(f)); return mix(pts[a][3], pts[a + 1][3], ss(0, 1, f - a) * 0.5 + (f - a) * 0.5); }; const ref = o.ref || [1, 0, 0];
    return this.sheet(n, m + 2, (u, v) => { const j = Math.round(v * (m + 2)), i = clamp(j - 1, 0, m), r = j === 0 || j === m + 2 ? 0 : R(i), a = u * 2 * PI; sd.set(ref[0], ref[1], ref[2]); up.crossVectors(ts[i], sd).normalize(); sd.crossVectors(up, ts[i]).normalize(); const x = cos(a) * r, y = sin(a) * r * (o.flat || 1); return [ps[i].x + sd.x * x + up.x * y, ps[i].y + sd.y * x + up.y * y, ps[i].z + sd.z * x + up.z * y]; }, Object.assign({}, o, { ring: true, out: o.out || (p => [p.x, p.y, p.z])(c.getPoint(0.5)) }));
  }
  // something flat stuck onto the clay: g(u, v) gives [x, y] on a card held in front of it, looking along dir
  decal(clay, at, dir, nu, nv, g, o) {
    const D = V(dir[0], dir[1], dir[2]).normalize(), X = V(0, 1, 0).cross(D).normalize(), Y = D.clone().cross(X), far = o.far || 0.12;
    return this.sheet(nu, nv, (u, v) => { const [x, y, up] = g(u, v), q = [0, 1, 2].map(a => at[a] + X.getComponent(a) * x + Y.getComponent(a) * y + D.getComponent(a) * far); return clay.cast(q, [-D.x, -D.y, -D.z], (o.lift || 0.0018) + (up || 0)); }, Object.assign({ bone: clay, out: [at[0] - D.x * 0.3, at[1] - D.y * 0.3, at[2] - D.z * 0.3] }, o));
  }
  // cloth wrapped round the clay: at angle a (0 = front) it reaches from lo(a) to hi(a) above the centre
  wrap(clay, c, tilt, lo, hi, thick, o) {
    const q = new THREE.Euler(tilt || 0, 0, 0), nu = o.nu || 28, nv = o.nv || 5, p = V(0, 0, 0), a0 = o.from || 0, a1 = o.to == null ? 2 * PI : o.to;
    return this.sheet(nu, nv, (u, v) => { const a = a0 + (a1 - a0) * u, h = mix(lo(a), hi(a), v), far = o.far || 0.25; p.set(sin(a) * far, h, cos(a) * far).applyEuler(q); const s = [c[0] + p.x, c[1] + p.y, c[2] + p.z]; p.set(-sin(a), 0, -cos(a)).applyEuler(q); return clay.cast(s, [p.x, p.y, p.z], v < 0.01 || v > 0.99 ? -0.001 : thick * (o.puff ? Math.sqrt(sin(v * PI)) : 1) * (1 + (o.fold || 0) * sin(a * 7 + v * 5))); }, Object.assign({ ring: a1 - a0 > 6.28, bone: clay, out: c, rough: 0.8 }, o));
  }
  // a feather or leaf: root, direction, facing, length, width
  leaf(at, dir, face, len, w, o) {
    const D = V(dir[0], dir[1], dir[2]).normalize(), F = V(face[0], face[1], face[2]), S = V(0, 0, 0).crossVectors(D, F).normalize(); F.crossVectors(S, D).normalize(); const nv = o.nv || 4, curl = o.curl || 0, tip = o.tip == null ? 0.55 : o.tip;
    return this.sheet(2, nv, (u, v) => { const a = (u - 0.5) * 2, wd = w * 0.5 * (v > 0.98 ? 0.04 : Math.pow(sin(PI * Math.pow(0.06 + v * 0.92, tip)), 0.7)), b = curl * v * v * len, k = (1 - abs(a)) * w * (o.ridge == null ? 0.16 : o.ridge); return [0, 1, 2].map(i => at[i] + D.getComponent(i) * v * len + S.getComponent(i) * a * wd + F.getComponent(i) * (b + k)); }, Object.assign({ rough: 0.62 }, o));
  }
  // an eye that can look about, with a lid that can close
  eye(c, r, look, name, o) {
    const L = V(look[0], look[1], look[2]).normalize(), X = V(0, 1, 0).cross(L).normalize(), Y = L.clone().cross(X), th = [0, o.pupil - 0.03, o.pupil + 0.03, o.iris - 0.03, o.iris + 0.03, 1.25, 1.7], cs = ["#0b0a0d", "#0b0a0d", o.col, o.col2 || o.col, o.white || "#f6f2ea", o.white || "#f6f2ea", o.white || "#f6f2ea"], b = "eye" + name;
    const at = (a, t, R) => [0, 1, 2].map(i => c[i] + (L.getComponent(i) * cos(t) + (X.getComponent(i) * cos(a) + Y.getComponent(i) * sin(a)) * sin(t)) * R);
    this.sheet(12, 6, (u, v) => at(u * 2 * PI, th[Math.round(v * 6)], r), { ring: true, out: c, bone: b, rough: 0.08, col: (u, v) => cs[Math.round(v * 6)] });
    this.ball(at(1.05, 0.52, r * 0.93), r * 0.23, { col: "#fff", glow: 0.55, rough: 0.2, bone: b }, null, 5).ball(at(-2.0, 0.6, r * 0.95), r * 0.1, { col: "#fff", glow: 0.3, rough: 0.2, bone: b }, null, 4);
    // the lid is half a shell; open, it is tucked back inside the brow
    const up = V(0, 0, 0).addScaledVector(L, cos(2.5)).addScaledVector(Y, sin(2.5)), uz = X.clone().cross(up);
    this.sheet(9, 3, (u, v) => { const t = v * 1.62, a = u * 2 * PI; return [0, 1, 2].map(i => c[i] + (up.getComponent(i) * cos(t) + (X.getComponent(i) * cos(a) + uz.getComponent(i) * sin(a)) * sin(t)) * r * 1.1); }, { ring: true, out: c, bone: "lid" + name, rough: 0.8, fur: o.fur == null ? 0.6 : o.fur, col: o.lid });
    this.lids["lid" + name] = X; return this;
  }
  done() {
    // a rougher, slightly slimmer copy, used only to cast the shadow
    const cell = {}, to = [], S = [], cnt = this.P.length / 3, near = i => { const k = this.SI[i * 4] + "," + [0, 1, 2].map(a => Math.round(this.P[i * 3 + a] / 0.027)).join(); if (k in cell) return cell[k]; const at = q => [0, 1, 2].map(a => q[i * 3 + a]), n = at(this.N), w = [0, 1, 2, 3].map(a => [this.SI[i * 4 + a], this.SW[i * 4 + a]]); return cell[k] = this.put(at(this.P).map((x, a) => x - n[a] * 0.0065), n, [0, 0, 0], [1, 0, 0, 0], w); };
    for (let i = 0; i < cnt; i++) to.push(near(i)); for (let k = 0; k < this.I.length; k += 3) { const a = to[this.I[k]], b = to[this.I[k + 1]], c = to[this.I[k + 2]]; if (a !== b && b !== c && a !== c) S.push(a, b, c); }
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); F("position", this.P, 3); F("normal", this.N, 3); F("color", this.K, 3); F("aM", this.M, 4); F("skinWeight", this.SW, 4); g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.SI, 4));
    const all = this.I.length; g.setIndex(this.I.concat(S)); g.boundingSphere = new THREE.Sphere(V(0, 0.3, 0), 0.9); g.boundingBox = new THREE.Box3(V(-0.7, -0.4, -0.7), V(0.7, 1, 0.7));
    return { geo: g, names: this.names, bones: this.bones, lids: this.lids, tris: all / 3, all, soft: S.length };
  }
}
const ORB = {}, orb = q => ORB[q] || (ORB[q] = new THREE.SphereGeometry(1, q, Math.max(3, Math.round(q * 0.6))));
// smooth shading that keeps hard edges hard
function crease(g, deg) {
  g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, n = P.count, F = [], map = {}, lim = cos(deg * PI / 180), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), key = i => Math.round(P.getX(i) * 5e3) + "," + Math.round(P.getY(i) * 5e3) + "," + Math.round(P.getZ(i) * 5e3);
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); const f = b.clone().cross(c), l = f.length(); f.divideScalar(l || 1); f.w = l; F.push(f); for (let k = 0; k < 3; k++) (map[key(i + k)] = map[key(i + k)] || []).push(F.length - 1); }
  const N = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const f = F[Math.floor(i / 3)]; a.set(0, 0, 0); for (const j of map[key(i)]) if (F[j].dot(f) >= lim) a.addScaledVector(F[j], F[j].w); if (a.lengthSq() < 1e-16) a.copy(f); a.normalize(); N[i * 3] = a.x; N[i * 3 + 1] = a.y; N[i * 3 + 2] = a.z; }
  g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); return g;
}
// a side view pushed out sideways with rounded edges, then smoothed: pts are [z, y] or a THREE.Shape
function slab(sh, wide, round, seg, curve) {
  if (Array.isArray(sh)) { const p = sh; sh = new THREE.Shape(); p.forEach((q, i) => i ? sh.lineTo(q[0], q[1]) : sh.moveTo(q[0], q[1])); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: wide - 2 * round, bevelEnabled: round > 0, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: seg || 2, curveSegments: curve || 6 }); g.translate(0, 0, -(wide - 2 * round) / 2); g.rotateY(-PI / 2); g.scale(-1, 1, 1);
  const P = g.attributes.position; for (let i = 0; i < P.count; i += 3) for (let k = 0; k < 3; k++) { const a = P.array, x = a[(i + 1) * 3 + k]; a[(i + 1) * 3 + k] = a[(i + 2) * 3 + k]; a[(i + 2) * 3 + k] = x; } return g; // mirrored, so turn the triangles back round
}

/* ===================================================================
   ONE MATERIAL FOR THE LOT
   aM = roughness, fur, glow (below 0: a warm window, only at night), metal
   =================================================================== */
const U = { night: { value: 0 } };
const SKIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, side: THREE.DoubleSide, skinning: true }); SKIN.shadowSide = THREE.BackSide;
SKIN.onBeforeCompile = s => {
  s.uniforms.uNight = U.night;
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aM;varying vec4 vM;varying vec3 vR;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvM=aM;vR=position;");
  s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
    varying vec4 vM;varying vec3 vR;uniform float uNight;
    float tH(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float tN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(tH(i),tH(i+vec3(1,0,0)),f.x),mix(tH(i+vec3(0,1,0)),tH(i+vec3(1,1,0)),f.x),f.y),mix(mix(tH(i+vec3(0,0,1)),tH(i+vec3(1,0,1)),f.x),mix(tH(i+vec3(0,1,1)),tH(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
    .replace("#include <color_fragment>", "#include <color_fragment>\nfloat fz=vM.y;if(fz>.01){float a=tN(vR*vec3(210.,75.,150.)),b=tN(vR*vec3(38.,26.,38.)+7.);diffuseColor.rgb*=1.+fz*((a-.5)*.34+(b-.5)*.2);}")
    .replace("#include <roughnessmap_fragment>", "float roughnessFactor=vM.x;")
    .replace("#include <metalnessmap_fragment>", "float metalnessFactor=vM.w;")
    .replace("#include <emissivemap_fragment>", "float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);totalEmissiveRadiance+=diffuseColor.rgb*(fz*rim*(.5-.36*uNight)+max(vM.z,0.)*mix(.35,1.6,uNight))+vec3(1.,.5,.13)*max(-vM.z,0.)*uNight;");
};
function night(n) { U.night.value = n; }

/* ===================================================================
   THE PIECES
   =================================================================== */
const DARK = "#17141a", MODEL = {}, STYLE = {}, MOVES = {};
const eyes = ["eyeL", "eyeR", "lidL", "lidR"], sd = s => s < 0 ? "L" : "R";
function eyeBones(b, head, x, y, z) { for (const s of SIDES) b["eye" + sd(s)] = b["lid" + sd(s)] = [head, s * x, y, z]; return b; }
// a curled mouth line, stuck to the face
function smile(f, clay, at, dir, w, up, thick, col, o) { return f.decal(clay, at, dir, 12, 2, (u, v) => { const a = u * 2 - 1, t = thick * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - a * a))); return [a * w, a * a * up + (v - 0.5) * t]; }, Object.assign({ col, rough: 0.5 }, o)); }
// a neckerchief with a knot behind and a point in front
function bandana(f, clay, c, tilt, h, drop, o) {
  o = o || {}; const lo = a => { const k = Math.min(a, 2 * PI - a); return -h * 0.5 - drop * Math.pow(Math.max(0, 1 - k / 0.95), 1.15); };
  f.wrap(clay, c, tilt, lo, () => h * 0.5, 0.009, Object.assign({ nu: 32, nv: 5, puff: true, fold: 0.18, col: (u, v) => [TINT, (v > 0.7 ? 1.12 : 0.92) + (v < 0.25 && v > 0.1 ? -0.3 : 0)] }, o));
  // white spots
  if (drop > 0.03) for (const [x, y] of [[0, -0.6], [-0.42, -0.2], [0.42, -0.2], [0, -0.02]]) f.decal(clay, [c[0] + x * drop, c[1] - h * 0.5 + y * drop + drop * 0.02, c[2]], [0, 0.1, 1], 6, 1, (u, v) => [cos(u * 6.283) * v * 0.0052, sin(u * 6.283) * v * 0.0052], { col: "#fff8ec", rough: 0.8, lift: 0.0105, ring: true, far: 0.25 });
  const k = clay.cast([c[0], c[1] + 0.005, c[2] - 0.25], [0, 0, 1], 0.006); f.ball(k, [0.014, 0.012, 0.01], { col: TINT, bone: o.knot || "chest", rough: 0.8 }, null, 7);
  for (const s of SIDES) f.leaf(k, [s * 0.75, -0.6, -0.55], [0, 0.4, -1], 0.055, 0.03, { col: [TINT, 0.95], bone: o.knot || "chest", curl: -0.25, tip: 0.8, rough: 0.8 });
}
function claws(f, bone, pts, r, len, dir, col) { for (const p of pts) f.tube([[p[0], p[1], p[2], r], [p[0] + dir[0] * len * 0.6, p[1] + dir[1] * len * 0.4, p[2] + dir[2] * len * 0.6, r * 0.8], [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len, r * 0.15]], 5, { col, bone, rough: 0.35, seg: 2 }); }
// a cupped ear: c = root, len, width, lean (sideways), face (which way the hollow looks)
function ear(f, bone, c, len, w, lean, face, col, inn, o) {
  o = o || {}; const D = V(sin(lean), cos(lean), o.back || 0).normalize(), F = V(face[0], face[1], face[2]).normalize(), S = V(0, 0, 0).crossVectors(D, F).normalize(); F.crossVectors(S, D).normalize(); const pt = o.pt == null ? 0.62 : o.pt;
  for (const k of [0, 1]) f.sheet(6, 7, (u, v) => { const a = u * 2 - 1, wd = w * 0.5 * (pt ? Math.pow(Math.max(0, sin(PI * Math.pow(0.14 + v * 0.86, pt))), 0.75) : Math.sqrt(Math.max(0, 1 - Math.pow(v * 1.75 - 0.75, 2)))) * (k ? 0.76 : 1), cup = a * a * w * (o.cup == null ? 0.42 : o.cup) * (1 - v * 0.55) - v * v * len * (o.curl || 0.05), t = k ? 0.004 + (1 - a * a) * 0.002 : -0.006 * (1 - a * a), vv = k ? 0.08 + v * 0.82 : v; return [0, 1, 2].map(i => c[i] + D.getComponent(i) * vv * len + S.getComponent(i) * a * wd + F.getComponent(i) * (cup + t)); }, { col: k ? (u, v) => mixC(lin(inn), lin(col), 0.55 * Math.pow(abs(u * 2 - 1), 3) + 0.25 * v) : col, bone, rough: 0.85, fur: k ? 0.5 : 1 });
}

/* ---------------- kangaroo, with a joey in the pouch ---------------- */
MODEL.roo = () => {
  const fur = "#b8703c", pale = "#f0d4a8", deep = "#7d4628", paw = "#5b3423";
  const b = eyeBones({ root: ["", 0, 0.14, -0.04], chest: ["root", 0, 0.27, -0.03], head: ["chest", 0, 0.455, 0.03], earL: ["head", -0.026, 0.552, 0.02], earR: ["head", 0.026, 0.552, 0.02], joey: ["root", 0, 0.2, 0.07], tail1: ["root", 0, 0.13, -0.11], tail2: ["tail1", 0, 0.05, -0.215] }, "head", 0.0405, 0.527, 0.077);
  for (const s of SIDES) { const n = sd(s); b["arm" + n] = ["chest", s * 0.062, 0.36, 0.015]; b["fore" + n] = ["arm" + n, s * 0.088, 0.28, 0.03]; b["leg" + n] = ["root", s * 0.075, 0.2, -0.04]; b["foot" + n] = ["leg" + n, s * 0.1, 0.045, -0.045]; }
  const f = new Fig(b), c = new Clay();
  c.ball([0, 0.2, -0.04], [0.098, 0.115, 0.105], "root", fur, 0).limb([0, 0.24, -0.03], [0, 0.375, 0.005], 0.094, 0.06, "chest", fur, 0.05).limb([0, 0.37, 0.005], [0, 0.5, 0.035], 0.048, 0.03, "chest", fur, 0.05)
    .ball([0, 0.522, 0.04], [0.05, 0.047, 0.058], "head", fur, 0.03).limb([0, 0.513, 0.075], [0, 0.496, 0.142], 0.036, 0.0225, "head", fur, 0.03).ball([0, 0.489, 0.14], [0.0235, 0.017, 0.022], "head", pale, 0.012).limb([0, 0.487, 0.09], [0, 0.48, 0.132], 0.02, 0.013, "head", pale, 0.015)
    .chain([[0, 0.14, -0.1, 0.062], [0, 0.06, -0.195, 0.042], [0, 0.032, -0.275, 0.027], [0, 0.034, -0.36, 0.013]], ["tail1", "tail2", "tail2"], [fur, fur, deep], 0.03);
  for (const s of SIDES) { const n = sd(s);
    c.limb([s * 0.07, 0.205, -0.035], [s * 0.098, 0.15, 0.055], 0.074, 0.04, "leg" + n, fur, 0.03).limb([s * 0.099, 0.145, 0.05], [s * 0.1, 0.05, -0.045], 0.034, 0.019, "leg" + n, fur, 0.014).limb([s * 0.1, 0.034, -0.045], [s * 0.106, 0.02, 0.09], 0.021, 0.02, "foot" + n, fur, 0.012).ball([s * 0.107, 0.018, 0.115], [0.022, 0.017, 0.038], "foot" + n, paw, 0.012)
      .limb([s * 0.058, 0.357, 0.015], [s * 0.087, 0.282, 0.03], 0.029, 0.02, "arm" + n, fur, 0.022).limb([s * 0.087, 0.28, 0.032], [s * 0.064, 0.262, 0.105], 0.019, 0.0125, "fore" + n, fur, 0.01).ball([s * 0.061, 0.258, 0.119], [0.0155, 0.012, 0.02], "fore" + n, paw, 0.008); }
  c.dye([0, 0.25, 0.075], [0.06, 0.17, 0.09], pale, 0.02, [-0.12, 0, 0], ["root", "chest"]).dye([0, 0.4, 0.075], [0.035, 0.09, 0.04], pale, 0.018, null, ["chest", "head"]).dye([0, 0.545, 0.115], [0.014, 0.03, 0.05], deep, 0.014, [0.28, 0, 0], ["head"]);
  for (const s of SIDES) c.dye([s * 0.033, 0.5, 0.105], [0.018, 0.013, 0.04], pale, 0.01, null, ["head"]);
  f.skin(c, 0.0165);
  // nose, mouth, eyes, ears
  f.ball([0, 0.5055, 0.1615], [0.0135, 0.0095, 0.0085], { col: DARK, rough: 0.22, bone: "head" }); smile(f, c, [0, 0.482, 0.1], [0, 0.1, 1], 0.017, 0.007, 0.0045, "#5d3020");
  for (const s of SIDES) { const n = sd(s); f.eye([s * 0.0405, 0.527, 0.077], 0.0185, [s * 0.62, 0.12, 1], n, { pupil: 0.62, iris: 1.05, col: "#6b3a1c", col2: "#3a1c0d", lid: "#c98650" }); ear(f, "ear" + n, [s * 0.026, 0.55, 0.018], 0.125, 0.054, s * 0.3, [s * 0.35, 0, 1], fur, "#eab39c", { cup: 0.5 });
    claws(f, "foot" + n, [-1, 0, 1].map(k => [s * 0.107 + k * 0.012, 0.014, 0.142 - abs(k) * 0.006]), 0.0065, 0.022, [0, -0.15, 1], DARK); claws(f, "fore" + n, [-1, 0, 1].map(k => [s * 0.061 + k * 0.0075, 0.255, 0.133]), 0.0045, 0.013, [0, -0.5, 1], DARK); }
  bandana(f, c, [0, 0.405, 0.014], 0.12, 0.03, 0.062);
  // the pouch and its passenger
  f.wrap(c, [0, 0.2, 0.0], 0, a => -0.012 + 0.03 * Math.pow(sin(a), 2), a => 0.012 + 0.03 * Math.pow(sin(a), 2), 0.014, { from: -0.62, to: 0.62, nu: 12, nv: 4, puff: true, col: "#e6bf8d", fur: 1, rough: 0.86 });
  const j = new Clay(); j.ball([0, 0.246, 0.083], [0.031, 0.029, 0.031], "joey", "#c98650", 0).limb([0, 0.241, 0.1], [0, 0.234, 0.125], 0.018, 0.0115, "joey", "#dba671", 0.015).limb([0, 0.19, 0.055], [0, 0.23, 0.075], 0.03, 0.024, "joey", "#c98650", 0.01);
  for (const s of SIDES) j.ball([s * 0.024, 0.212, 0.103], [0.009, 0.008, 0.011], "joey", paw, 0.004); f.skin(j, 0.0115);
  f.ball([0, 0.2365, 0.1355], [0.006, 0.0045, 0.004], { col: DARK, rough: 0.25, bone: "joey" }, null, 6);
  for (const s of SIDES) { f.ball([s * 0.0175, 0.252, 0.107], 0.0068, { col: DARK, rough: 0.08, bone: "joey" }, null, 7).ball([s * 0.0165, 0.2555, 0.1125], 0.0019, { col: "#fff", glow: 0.5, bone: "joey" }, null, 4); ear(f, "joey", [s * 0.017, 0.266, 0.078], 0.05, 0.026, s * 0.45, [s * 0.3, 0, 1], "#c98650", "#eab39c"); }
  return f.done();
};
STYLE.roo = { hop: 0.62, dust: "#e9dcc0" };
MOVES.roo = (p, m, T) => {
  const w = sin(T * 1.7), a = m.go, up = m.up, h = m.joy;
  p.chest.rx = 0.03 * w + a * 0.3 - h * 0.1 + m.low * 0.22; p.root.rx = a * (0.16 - 0.3 * (m.v - 0.5)); p.tail1.ry = 0.16 * sin(T * 1.3) * (1 - a); p.tail2.ry = 0.25 * sin(T * 1.3 - 0.8) * (1 - a); p.tail1.rx = a * (0.15 + 0.55 * up) + h * 0.15; p.tail2.rx = a * (0.5 - 0.7 * up); p.root.y += -a * 0.02 * (1 - up);
  for (const n of ["L", "R"]) { const s = n === "L" ? -1 : 1; p["leg" + n].rx = a * mix(0.75, -0.75, ss(0.2, 0.95, m.v)); p["foot" + n].rx = a * mix(0.9, -0.15, ss(0.35, 0.9, m.v)); p["arm" + n].rx = -0.06 * w - a * 0.35 - h * (1.25 + 0.55 * sin(T * 11 + s)) + m.low * 0.25; p["arm" + n].rz = s * h * 0.6; p["fore" + n].rx = 0.08 * sin(T * 1.7 + 1) - a * 0.3 + h * 0.5 - (n === "R" ? m.trick * (0.5 + 0.35 * sin(T * 16)) : 0); p["ear" + n].rx = -a * 0.75 - m.low * 0.7; p["ear" + n].rz = -s * (m["tw" + n] * 0.5 + m.low * 0.55); }
  p.head.rx -= a * 0.2 + 0.06; p.joey.y = 0.005 * sin(T * 2.1) - a * 0.022 - m.low * 0.03 + h * 0.012 * sin(T * 12); p.joey.ry = 0.5 * sin(T * 0.7 + 2) * (1 - a); p.joey.rx = 0.06 * w;
};

/* ---------------- quokka: the happiest animal in the world ---------------- */
MODEL.quokka = () => {
  const fur = "#a87545", pale = "#e3c08f", deep = "#7a4f2e", paw = "#58371f";
  const b = eyeBones({ root: ["", 0, 0.1, -0.02], chest: ["root", 0, 0.24, -0.01], head: ["chest", 0, 0.345, 0.0], earL: ["head", -0.064, 0.5, 0.0], earR: ["head", 0.064, 0.5, 0.0], tail1: ["root", 0, 0.07, -0.12], jaw: ["head", 0, 0.375, 0.06] }, "head", 0.0525, 0.443, 0.0985);
  for (const s of SIDES) { const n = sd(s); b["arm" + n] = ["chest", s * 0.08, 0.285, 0.03]; b["fore" + n] = ["arm" + n, s * 0.103, 0.235, 0.075]; b["foot" + n] = ["root", s * 0.075, 0.05, -0.02]; }
  const f = new Fig(b), c = new Clay();
  c.ball([0, 0.165, -0.025], [0.128, 0.135, 0.122], "root", fur, 0).ball([0, 0.265, -0.005], [0.094, 0.086, 0.086], "chest", fur, 0.05).ball([0, 0.425, 0.022], [0.099, 0.088, 0.09], "head", fur, 0.035).ball([0, 0.392, 0.092], [0.05, 0.038, 0.045], "head", pale, 0.03)
    .chain([[0, 0.07, -0.12, 0.026], [0, 0.035, -0.19, 0.017], [0, 0.03, -0.265, 0.008]], "tail1", deep, 0.02);
  for (const s of SIDES) { const n = sd(s);
    c.ball([s * 0.057, 0.388, 0.07], [0.043, 0.038, 0.043], "head", "#d09a63", 0.025).ball([s * 0.095, 0.105, 0.015], [0.05, 0.068, 0.075], "root", fur, 0.03).limb([s * 0.085, 0.026, -0.03], [s * 0.088, 0.022, 0.085], 0.025, 0.024, "foot" + n, deep, 0.016).ball([s * 0.089, 0.02, 0.105], [0.024, 0.018, 0.03], "foot" + n, paw, 0.012)
      .limb([s * 0.077, 0.283, 0.03], [s * 0.103, 0.237, 0.072], 0.031, 0.023, "arm" + n, fur, 0.02).limb([s * 0.102, 0.236, 0.075], [s * 0.05, 0.243, 0.126], 0.021, 0.0145, "fore" + n, deep, 0.012).ball([s * 0.039, 0.245, 0.134], [0.0175, 0.014, 0.016], "fore" + n, paw, 0.008); }
  c.dye([0, 0.19, 0.075], [0.082, 0.125, 0.09], pale, 0.028, null, ["root", "chest"]).dye([0, 0.5, 0.06], [0.05, 0.035, 0.07], deep, 0.04, [0.35, 0, 0], ["head"]);
  for (const s of SIDES) c.dye([s * 0.053, 0.468, 0.108], [0.026, 0.018, 0.03], "#cf9f68", 0.012, null, ["head"]);
  f.skin(c, 0.017);
  // that smile
  const mw = 0.062, my = 0.3795;
  f.decal(c, [0, my, 0.1], [0, 0.02, 1], 16, 5, (u, v) => { const a = u * 2 - 1, q = Math.sqrt(Math.max(0, 1 - a * a)), top = 0.021 * a * a, bot = top - 0.0265 * Math.pow(q, 1.2) - 0.0022; return [a * mw, mix(bot, top, v), -0.0006]; }, { col: (u, v) => lin(v > 0.85 ? "#3b1716" : v < 0.12 ? "#6b3527" : "#5a1f20"), rough: 0.55, bone: "head" });
  f.decal(c, [0, my - 0.0135, 0.1], [0, 0.02, 1], 8, 3, (u, v) => { const a = u * 2 - 1, q = Math.sqrt(Math.max(0, 1 - a * a)); return [a * 0.027, (v * 2 - 1) * 0.0078 * q + 0.004 * a * a, 0.0012 * q]; }, { col: "#f08d8d", rough: 0.35, bone: "head" });
  f.decal(c, [0, my - 0.0015, 0.1], [0, 0.02, 1], 4, 2, (u, v) => [(u * 2 - 1) * 0.0125, mix(-0.0062, 0.0025, v) - (abs(u * 4 - 2) < 0.1 ? -0.0012 : 0), 0.0022], { col: "#fffdf4", rough: 0.25, bone: "head" });
  f.decal(c, [0, 0.394, 0.1], [0, 0.02, 1], 2, 4, (u, v) => [(u * 2 - 1) * 0.0018, mix(-0.0195, 0.008, v)], { col: "#5b3423", bone: "head" });
  for (const s of SIDES) f.decal(c, [s * mw, my + 0.0225, 0.09], [s * 0.35, 0.05, 1], 5, 2, (u, v) => [s * mix(-0.003, 0.0045, sin(u * PI)), mix(-0.009, 0.0085, u) + (v - 0.5) * 0.001, 0], { col: "#8a5633", bone: "head" });
  f.ball([0, 0.411, 0.138], [0.0215, 0.0145, 0.0125], { col: DARK, rough: 0.2, bone: "head" }, [-0.25, 0, 0], 12); f.ball([-0.006, 0.4185, 0.1475], [0.005, 0.0025, 0.002], { col: "#fff", glow: 0.25, bone: "head" }, null, 5);
  for (const s of SIDES) { const n = sd(s); f.ball([s * 0.0105, 0.4075, 0.1475], [0.0038, 0.0026, 0.003], { col: "#000", rough: 0.9, bone: "head" }, null, 5); f.eye([s * 0.0525, 0.443, 0.0985], 0.0225, [s * 0.36, 0.1, 1], n, { pupil: 0.74, iris: 1.12, col: "#5d3015", col2: "#2c1408", lid: "#b98450" });
    ear(f, "ear" + n, [s * 0.062, 0.484, 0.002], 0.054, 0.068, s * 0.6, [s * 0.25, 0, 1], fur, "#eeb09f", { pt: 0, cup: 0.3 }); claws(f, "foot" + n, [-1, 0, 1].map(k => [s * 0.089 + k * 0.013, 0.015, 0.126 - abs(k) * 0.005]), 0.0062, 0.016, [0, -0.15, 1], DARK); claws(f, "fore" + n, [-1, 0, 1].map(k => [s * 0.036 + k * 0.007, 0.24, 0.146]), 0.0042, 0.01, [-s * 0.3, -0.6, 1], DARK); }
  // a warm scarf with a loose end
  f.wrap(c, [0, 0.312, 0.005], 0.16, () => -0.019, () => 0.019, 0.0155, { nu: 30, nv: 5, puff: true, fold: 0.12, col: (u, v) => Math.round(u * 30) % 5 === 0 ? lin("#fff4e0") : [TINT, 0.8 + 0.3 * v] });
  const tc = c.only("root", "chest"), kn = tc.cast([0.03, 0.288, 0.3], [0, 0, -1], 0.012); f.ball(kn, [0.02, 0.017, 0.013], { col: TINT, bone: "chest", rough: 0.85 }, null, 8);
  f.sheet(4, 7, (u, v) => { const q = tc.cast([0.031 + (u - 0.5) * 0.034 + v * 0.008, 0.288 - v * 0.085, 0.3], [0, 0, -1], 0.0075 + 0.003 * sin(u * PI)); return q; }, { out: [0.05, 0.27, -0.1], bone: "chest", rough: 0.85, col: (u, v) => v > 0.5 && v < 0.75 ? lin("#fff4e0") : [TINT, 0.95 + 0.1 * (1 - v)] });
  return f.done();
};
STYLE.quokka = { hop: 0.22, dust: "#e9dcc0", beats: 2 };
MOVES.quokka = (p, m, T) => {
  const w = sin(T * 2), a = m.go, h = m.joy, g = m.v * 4 * PI;
  p.chest.sx = 1 + 0.012 * w; p.chest.sy = 1 - 0.008 * w; p.root.rx = a * 0.26; p.root.rz = a * 0.13 * sin(g); p.chest.rx = a * 0.1 + m.low * 0.28; p.head.rx -= a * 0.22 + 0.17 * (1 - m.low); p.head.rz += 0.1 * sin(T * 0.6) * (1 - a) + h * 0.16 * sin(T * 9); p.tail1.rx = a * 0.5; p.tail1.ry = 0.3 * sin(T * (1.8 + h * 9));
  for (const n of ["L", "R"]) { const s = n === "L" ? -1 : 1; p["foot" + n].rx = a * 0.8 * sin(g + (s > 0 ? PI : 0)); p["foot" + n].z = a * 0.05 * cos(g + (s > 0 ? PI : 0)); p["foot" + n].y = a * 0.03 * Math.max(0, sin(g + (s > 0 ? PI : 0)));
    const wave = n === "R" ? m.trick : 0; p["arm" + n].rx = 0.05 * w - a * 0.5 * sin(g + s) - h * 1.7 - wave * 1.7; p["arm" + n].rz = s * (h * 0.5 + wave * (0.5 + 0.4 * sin(T * 13))); p["arm" + n].ry = s * (h * 0.5 + wave * 0.6); p["fore" + n].rx = h * 0.4 * sin(T * 13 + s) + m.low * 0.35; p["ear" + n].rz = -s * (m["tw" + n] * 0.45 + m.low * 0.8); p["ear" + n].rx = -a * 0.3; }
};

/* ---------------- wings and feathers ---------------- */
// a folded wing: rows of feathers lying on the body, tips to the back. at(t, h) = where the row starts
function foldedWing(f, clay, s, bone, rows) {
  for (const r of rows) for (let i = 0; i < r.n; i++) {
    const t = r.n > 1 ? i / (r.n - 1) : 0, y = mix(r.y[0], r.y[1], t), z = mix(r.z[0], r.z[1], t), an = mix(r.a[0], r.a[1], t), len = mix(r.len[0], r.len[1], t), w = r.w, cy = sin(an), cz = -cos(an), k = r.lift + i * 0.0011;
    f.sheet(2, 4, (u, v) => { const a = u * 2 - 1, wd = w * 0.5 * [0.75, 1, 1, 0.8, 0.18][Math.round(v * 4)], py = y + cy * v * len - cz * a * wd, pz = z + cz * v * len + cy * a * wd; return clay.cast([s * 0.3, py, pz], [-s, 0, 0], k * (0.25 + 0.75 * Math.min(1, v * 2)) + (1 - abs(a)) * 0.0045 + (r.flick || 0) * v * v); }, { bone, rough: r.rough || 0.55, out: [0, y, z], col: (u, v) => mixC(lin(r.col), lin(r.tip || r.col), ss(0.35, 1, v)) });
  }
}
// a spread wing: arm along +x (times s), feathers fanning from straight back to straight out
function openWing(f, s, at, span, chord, inner, outer, o) {
  const n = o.n || 13, el = 0.45;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), far = ss(0.42, 1, t), x = at[0] + s * span * 0.6 * Math.min(1, t * 1.35), z = at[2] + 0.02 * sin(t * PI) - 0.01, y = at[1] + 0.018 * sin(t * PI) + i * 0.0006, an = mix(-0.12, 1.3, far), len = chord * mix(0.85, 1.12, sin(t * PI * 0.8)), dx = s * sin(an), dz = -cos(an);
    f.leaf([x, y, z], [dx, -0.06, dz], [0, 1, 0], len, o.w * (1.05 - 0.2 * far), { col: (u, v) => mixC(lin(i >= n - (o.tips || 0) ? o.tipCol : o.col), lin(o.edge || o.col), 0.5 * v), bone: t < el ? inner : outer, tip: 0.75, ridge: 0.07, curl: -0.03, rough: 0.55 });
    if (i < n - 2) f.leaf([x, y + 0.006, z + 0.012], [dx * 0.7, -0.05, dz], [0, 1, 0], len * 0.52, o.w * 1.05, { col: o.cov || o.col, bone: t < el ? inner : outer, tip: 0.75, ridge: 0.07, rough: 0.55, nv: 3 });
  }
  const arm = t => [at[0] + s * span * 0.6 * t, at[1] + 0.02 * sin(t * PI * 0.8) + 0.002, at[2] + 0.022 * sin(t * PI)];
  f.tube([0, 0.33, 0.66, 1].map((t, i) => arm(t).concat([0.024, 0.021, 0.018, 0.01][i])), 7, { col: o.cov || o.col, rough: 0.6, seg: 7, flat: 0.75, bone: (u, v) => { const k = ss(0.35, 0.6, v); return [[inner, 1 - k], [outer, k]]; } });
}
function puddle(f, r) { // a little pool to float in
  f.sheet(28, 4, (u, v) => { const a = u * 2 * PI, R = r * [0, 0.45, 0.78, 0.95, 1][Math.round(v * 4)] * (1 + 0.03 * sin(a * 5) * v); return [cos(a) * R, [0.007, 0.004, 0.009, 0.007, -0.002][Math.round(v * 4)], sin(a) * R]; }, { ring: true, out: [0, -1, 0], bone: "pool", rough: 0.08, col: (u, v) => lin(["#1f86b8", "#1f86b8", "#3aa7d2", "#d9f3fb", "#8fd3ea"][Math.round(v * 4)]) });
}

/* ---------------- black swan ---------------- */
MODEL.swan = () => {
  const blk = "#24262f", edge = "#4a4e5e", red = "#d8222c";
  const b = eyeBones({ pool: ["", 0, 0, 0], root: ["", 0, 0.1, -0.03], neck1: ["root", 0, 0.19, 0.115], neck2: ["neck1", 0, 0.36, 0.16], head: ["neck2", 0, 0.555, 0.125], tail: ["root", 0, 0.16, -0.18] }, "head", 0.0275, 0.572, 0.166);
  for (const s of SIDES) { const n = sd(s); b["fold" + n] = ["root", s * 0.07, 0.2, 0.05]; b["wing" + n] = ["root", s * 0.075, 0.19, 0.03]; b["tip" + n] = ["wing" + n, s * 0.225, 0.2, 0.04]; }
  const f = new Fig(b), c = new Clay();
  c.ball([0, 0.105, -0.03], [0.122, 0.098, 0.18], "root", blk, 0).ball([0, 0.13, 0.075], [0.093, 0.092, 0.09], "root", blk, 0.05).limb([0, 0.135, -0.14], [0, 0.18, -0.235], 0.062, 0.02, "tail", blk, 0.05)
    .limb([0, 0.15, 0.1], [0, 0.205, 0.15], 0.07, 0.047, "root", blk, 0.05);
  const nk = new THREE.CatmullRomCurve3([V(0, 0.2, 0.148), V(0, 0.265, 0.175), V(0, 0.345, 0.168), V(0, 0.43, 0.118), V(0, 0.51, 0.092), V(0, 0.562, 0.112), V(0, 0.57, 0.14)]).getSpacedPoints(16), nr = t => mix(0.046, 0.0235, Math.pow(t, 0.55));
  for (let i = 1; i <= 16; i++) c.limb([0, nk[i - 1].y, nk[i - 1].z], [0, nk[i].y, nk[i].z], nr((i - 1) / 16), nr(i / 16), i < 7 ? "neck1" : "neck2", blk, i === 1 ? 0.03 : 0.002); c.ball([0, 0.569, 0.148], [0.0325, 0.031, 0.044], "head", blk, 0.02);
  f.skin(c, 0.0165, { rough: 0.55, fur: 0.35, bone: null });
  // beak with its white band, nostrils, and a red eye
  f.sheet(10, 9, (u, v) => { const a = u * 2 * PI, r = [0, 0.021, 0.0205, 0.0185, 0.0165, 0.0148, 0.014, 0.0135, 0.011, 0][Math.round(v * 9)], z = [0.17, 0.176, 0.192, 0.21, 0.226, 0.238, 0.243, 0.253, 0.262, 0.266][Math.round(v * 9)], d = Math.max(0, z - 0.19); return [cos(a) * r * (1 + d * 1.5), 0.5655 + sin(a) * r * (0.95 - d * 5) - d * 0.32, z]; }, { ring: true, out: [0, 0.56, 0.2], bone: "head", rough: 0.32, col: (u, v) => lin(Math.round(v * 9) === 5 || Math.round(v * 9) === 6 ? "#fff6ee" : red) });
  for (const s of SIDES) { const n = sd(s); f.eye([s * 0.0275, 0.5745, 0.164], 0.0098, [s, 0.05, 0.45], n, { pupil: 0.62, iris: 1.25, col: "#e23a30", col2: "#a3141a", white: "#2a2c36", lid: "#33363f", fur: 0.2 }); f.ball([s * 0.0085, 0.573, 0.202], [0.0025, 0.002, 0.005], { col: "#6d0f14", bone: "head" }, null, 5);
    foldedWing(f, c, s, "fold" + n, [
      { n: 5, y: [0.085, 0.15], z: [-0.02, -0.07], a: [0.16, 0.3], len: [0.18, 0.175], w: 0.045, lift: 0.003, col: "#e9e6df", tip: "#ffffff" },
      { n: 6, y: [0.07, 0.17], z: [0.045, 0.0], a: [0.12, 0.3], len: [0.19, 0.19], w: 0.05, lift: 0.01, col: "#23252e", tip: edge },
      { n: 5, y: [0.08, 0.185], z: [0.095, 0.05], a: [0.05, 0.3], len: [0.14, 0.14], w: 0.058, lift: 0.0165, col: "#23252e", tip: edge },
      { n: 4, y: [0.1, 0.19], z: [0.125, 0.085], a: [0, 0.3], len: [0.1, 0.11], w: 0.062, lift: 0.021, col: "#2b2d38", tip: "#565b6d" }]);
    // the curly ruffles along the back
    for (let i = 0; i < 9; i++) { const t = i / 8, q = i % 2; f.leaf([s * (0.03 + 0.028 * q), 0.19 - 0.012 * t - 0.012 * q, 0.03 - t * 0.17], [s * (0.35 + 0.35 * q), 0.42, -0.95], [s * 0.3, 1, 0.3], 0.082 + 0.01 * sin(i * 1.7), 0.05, { col: (u, v) => mixC(lin("#2b2d38"), lin("#70768b"), v), bone: "fold" + n, curl: 0.42, tip: 1, rough: 0.5, ridge: 0.2 }); }
    openWing(f, s, [s * 0.07, 0.185, 0.03], 0.42, 0.2, "wing" + n, "tip" + n, { n: 14, w: 0.062, col: "#262832", edge: "#4a4e5e", cov: "#2f323e", tips: 6, tipCol: "#f6f4ee" });
    for (let i = 0; i < 3; i++) f.leaf([s * (0.012 + i * 0.012), 0.165 - i * 0.008, -0.19], [s * (0.1 + i * 0.22), 0.42 - i * 0.1, -1], [0, 1, 0.3], 0.1 - i * 0.012, 0.04, { col: (u, v) => mixC(lin("#262832"), lin(edge), v), bone: "tail" }); }
  // a ribbon in the player's colour, tied in a bow
  f.wrap(c, [0, 0.262, 0.172], 0.12, () => -0.014, () => 0.014, 0.0075, { nu: 22, nv: 4, puff: true, col: TINT, rough: 0.35 });
  const k = c.cast([0, 0.255, 0.4], [0, 0, -1], 0.009); f.ball(k, [0.011, 0.012, 0.009], { col: [TINT, 0.8], bone: "neck1", rough: 0.35 }, null, 8);
  for (const s of SIDES) { f.ball([k[0] + s * 0.027, k[1] + 0.006, k[2] + 0.001], [0.022, 0.0155, 0.0085], { col: (l) => [TINT, 0.85 + 0.25 * l[1]], bone: "neck1", rough: 0.35 }, [0, s * 0.25, s * 0.28], 9); f.sheet(2, 4, (u, v) => [k[0] + s * (0.006 + v * 0.024) + (u - 0.5) * (0.012 + v * 0.012), k[1] - v * 0.06 + (v > 0.9 ? abs(u - 0.5) * -0.014 : 0), k[2] + 0.002 - 0.012 * v * v], { out: [0, 0.2, 0], col: (u, v) => [TINT, 1.02 - 0.2 * v], bone: "neck1", rough: 0.35 }); }
  puddle(f, 0.215); return f.done();
};
STYLE.swan = { air: 0.42, spray: true, hop: 0.12 };
function flap(p, m, T, open, speed, amp) { // open = 0 folded, 1 flying
  const o = ss(0.3, 0.7, open), w = sin(T * speed), w2 = sin(T * speed - 0.9);
  for (const n of ["L", "R"]) { const s = n === "L" ? -1 : 1, F = p["fold" + n], W = p["wing" + n], Q = p["tip" + n]; F.sx = F.sy = F.sz = 1 - o; W.sx = W.sy = W.sz = 0.15 * open + 0.85 * o; if (open < 0.05) W.sx = W.sy = W.sz = 0; W.rz = s * (0.25 + w * amp); Q.rz = s * w2 * amp * 0.75; W.ry = s * (1 - o) * 1.2; }
  return w;
}
MOVES.swan = (p, m, T) => {
  const fly = Math.max(m.go, m.fly), open = Math.max(fly, m.joy), w = flap(p, m, T, open, 17, 0.75), s = sin(T * 1.5), q = m.trick * (1 - open);
  p.pool.sx = p.pool.sy = p.pool.sz = Math.max(0, 1 - fly * 1.3); p.pool.ry = T * 0.1; p.root.y += -fly * w * 0.03 + 0.006 * s * (1 - fly); p.root.rx = fly * 0.12 + 0.02 * s - m.joy * (1 - fly) * 0.35; p.root.rz = 0.025 * sin(T * 1.1); p.tail.ry = 0.35 * sin(T * 13) * q + 0.1 * s; p.tail.rx = m.joy * 0.3;
  for (const n of ["L", "R"]) { const k = n === "L" ? -1 : 1; p["fold" + n].rz = -k * q * (0.1 + 0.1 * sin(T * 15)); p["fold" + n].y = q * 0.01; }
  p.neck1.rx = fly * 0.62 + 0.03 * s + m.low * 0.55 - m.joy * (1 - fly) * 0.15; p.neck2.rx = fly * 0.42 + m.low * 0.75 + 0.04 * sin(T * 1.5 + 1); p.neck1.rz = 0.07 * sin(T * 0.7) * (1 - fly); p.head.rx += -fly * 0.85 - m.low * 0.35; p.head.rz = m.joy * 0.2 * sin(T * 8);
};

/* ---------------- cockatoo with a sulphur crest ---------------- */
MODEL.cocky = () => {
  const wht = "#f7f5ee", shade = "#d5dae2", yel = "#ffd22e", gry = "#4a4d59";
  const b = eyeBones({ root: ["", 0, 0.1, -0.01], head: ["root", 0, 0.37, 0.02], jaw: ["head", 0, 0.42, 0.095], tail: ["root", 0, 0.14, -0.1] }, "head", 0.0655, 0.462, 0.07);
  for (let i = 1; i < 4; i++) b["crest" + i] = ["head", 0, 0.52, 0.045 - i * 0.012]; for (const s of SIDES) { const n = sd(s); b["fold" + n] = ["root", s * 0.08, 0.31, 0.03]; b["wing" + n] = ["root", s * 0.085, 0.3, 0.01]; b["tip" + n] = ["wing" + n, s * 0.215, 0.31, 0.02]; b["foot" + n] = ["root", s * 0.045, 0.08, 0.015]; }
  const f = new Fig(b), c = new Clay();
  c.ball([0, 0.225, -0.02], [0.103, 0.135, 0.1], "root", wht, 0, [0.22, 0, 0]).ball([0, 0.27, 0.022], [0.092, 0.095, 0.082], "root", wht, 0.05).limb([0, 0.33, 0.015], [0, 0.42, 0.022], 0.072, 0.066, "root", wht, 0.05).ball([0, 0.447, 0.028], [0.0815, 0.079, 0.079], "head", wht, 0.035).ball([0, 0.418, 0.078], [0.043, 0.036, 0.032], "head", wht, 0.025).limb([0, 0.15, -0.075], [0, 0.085, -0.145], 0.055, 0.026, "tail", wht, 0.04);
  for (const s of SIDES) { const n = sd(s); c.ball([s * 0.05, 0.42, 0.055], [0.035, 0.034, 0.035], "head", wht, 0.02).limb([s * 0.048, 0.135, 0.0], [s * 0.05, 0.068, 0.012], 0.044, 0.024, "foot" + n, wht, 0.025); c.dye([s * 0.075, 0.418, 0.05], [0.024, 0.028, 0.034], "#ffe98f", 0.02, null, ["head"]); }
  f.skin(c, 0.0165, { rough: 0.72, fur: 0.3 });
  // hooked beak in two halves
  f.tube([[0, 0.445, 0.085, 0.026], [0, 0.447, 0.118, 0.026], [0, 0.428, 0.143, 0.0195], [0, 0.398, 0.146, 0.0095], [0, 0.382, 0.1385, 0.002]], 9, { col: (u, v, q) => mixC(lin("#5d606d"), lin("#2b2d36"), ss(0.45, 0.38, q[1])), bone: "head", rough: 0.3, seg: 10, out: [0, 0.42, 0.115] });
  f.tube([[0, 0.418, 0.085, 0.02], [0, 0.405, 0.112, 0.018], [0, 0.4, 0.13, 0.006]], 8, { col: "#383a45", bone: "jaw", rough: 0.35, seg: 5 });
  for (const s of SIDES) { const n = sd(s); f.ball([s * 0.01, 0.462, 0.116], [0.0035, 0.003, 0.004], { col: DARK, bone: "head" }, null, 5);
    f.decal(c, [s * 0.066, 0.462, 0.07], [s, 0.08, 0.75], 14, 1, (u, v) => { const a = u * 2 * PI, r = mix(0.016, 0.0265, v); return [cos(a) * r, sin(a) * r]; }, { ring: true, col: "#c5d3e2", rough: 0.6, bone: "head", lift: 0.002 }); f.eye([s * 0.0635, 0.462, 0.0705], 0.0185, [s, 0.06, 0.8], n, { pupil: 0.72, iris: 1.05, col: "#4b2c1b", col2: "#1d100a", white: "#2b1a12", lid: "#dfe5ee", fur: 0.1 });
    foldedWing(f, c, s, "fold" + n, [
      { n: 5, y: [0.19, 0.215], z: [0.03, -0.055], a: [-1.12, -0.9], len: [0.11, 0.17], w: 0.05, lift: 0.004, col: "#e6e9ef", tip: shade },
      { n: 6, y: [0.21, 0.255], z: [0.065, -0.045], a: [-1.3, -0.95], len: [0.115, 0.13], w: 0.046, lift: 0.011, col: "#f1f2f3", tip: "#d9dee6" },
      { n: 5, y: [0.265, 0.3], z: [0.065, -0.03], a: [-1.35, -1], len: [0.09, 0.1], w: 0.047, lift: 0.0165, col: wht, tip: "#e1e5ea" },
      { n: 4, y: [0.31, 0.33], z: [0.05, -0.02], a: [-1.4, -1.1], len: [0.07, 0.08], w: 0.045, lift: 0.0195, col: wht, tip: "#e9ebee" }]);
    openWing(f, s, [s * 0.08, 0.3, 0.01], 0.38, 0.19, "wing" + n, "tip" + n, { n: 13, w: 0.062, col: "#f3f3f1", edge: "#ffe27a", cov: wht });
    // feet: two toes in front, one behind
    const y0 = -0.0; f.tube([[s * 0.05, 0.075, 0.012, 0.0105], [s * 0.05, 0.03, 0.014, 0.0095], [s * 0.05, 0.014, 0.018, 0.0105]], 7, { col: gry, bone: "foot" + n, rough: 0.6, seg: 4 });
    for (const [an, l] of [[-0.35, 0.062], [0.35, 0.062], [PI, 0.045]]) { const dx = sin(an), dz = cos(an); f.tube([[s * 0.05, 0.013, 0.018, 0.0105], [s * 0.05 + dx * l * 0.6, 0.015 + y0, 0.018 + dz * l * 0.6, 0.0095], [s * 0.05 + dx * l, 0.0085, 0.018 + dz * l, 0.0075], [s * 0.05 + dx * l * 1.28, 0.003, 0.018 + dz * l * 1.28, 0.0015]], 6, { col: (u, v) => lin(v > 0.78 ? DARK : gry), bone: "foot" + n, rough: 0.55, seg: 5 }); } }
  // tail and that famous crest
  for (let i = -2; i <= 2; i++) f.leaf([i * 0.013, 0.125, -0.125 - 0.004 * abs(i)], [i * 0.1, -0.72, -0.7], [0, 0.7, -0.7], 0.15 - abs(i) * 0.012, 0.045, { col: (u, v) => mixC(lin(wht), lin(shade), v * 0.7), bone: "tail", tip: 1 });
  for (let i = 0; i < 9; i++) { const t = i / 8, sx = i % 2 ? 1 : -1, bn = 1 + Math.floor(i / 3), sp = i ? sx * (0.05 + 0.05 * (i % 3)) : 0; f.leaf([i ? sx * 0.009 : 0, 0.515 - t * 0.012, 0.062 - t * 0.052], [sp, 0.95 - t * 0.35, 0.05 - t * 0.75], [0, 0.4 + t * 0.4, 1], 0.118 - t * 0.02, 0.03, { nv: 6, col: (u, v) => mixC(lin("#fff3b0"), lin(yel), ss(0, 0.35, v)), bone: "crest" + bn, curl: i === 0 ? 0.34 : 0.4 + t * 0.12, tip: 0.85, rough: 0.6, ridge: 0.22 }); }
  bandana(f, c, [0, 0.352, 0.016], 0.16, 0.032, 0.058, { knot: "root", far: 0.3 });
  return f.done();
};
STYLE.cocky = { air: 0.55, hop: 0.1 };
MOVES.cocky = (p, m, T) => {
  const fly = Math.max(m.go, m.fly), open = Math.max(fly, m.joy), w = flap(p, m, T, open, 19, 0.8), s = sin(T * 1.9), up = Math.max(m.joy, m.trick), lean = 1 - fly;
  p.root.y += -fly * w * 0.035; p.root.rx = fly * 0.85 + m.low * 0.12 + 0.015 * s; p.root.rz = lean * 0.05 * sin(T * 0.8) + m.joy * 0.2 * sin(T * 8); p.head.rx += -fly * 0.75 + (m.win ? 0.35 * sin(T * 11) : 0); p.head.rz = lean * (0.2 * sin(T * 0.55) + m.trick * 0.35 * sin(T * 3)); p.jaw.rx = Math.max(m.joy, m.trick * 0.8) * (0.25 + 0.25 * sin(T * 14)); p.tail.rx = -fly * 0.75 + 0.05 * s; p.root.sx = 1 + 0.008 * s;
  for (let i = 1; i < 4; i++) p["crest" + i].rx = mix(-0.62, 0.02 - (i - 2) * 0.22, up) + 0.04 * sin(T * 2.4 - i) - fly * 0.3 - m.low * 0.35;
  for (const n of ["L", "R"]) { const k = n === "L" ? -1 : 1; p["foot" + n].rx = fly * 0.9; p["foot" + n].y = Math.max(0, sin(T * 11 + k * 1.57)) * 0.02 * m.win; p["fold" + n].rz = -k * Math.max(0, m["tw" + n]) * 0.12; }
};

/* ---------------- numbat: Western Australia's own stripy termite hunter ---------------- */
MODEL.numbat = () => {
  const red = "#b95f33", dk = "#4b2d22", pale = "#f4e4c6", paw = "#8c4c2e";
  const b = eyeBones({ root: ["", 0, 0.13, -0.09], chest: ["root", 0, 0.16, 0.02], head: ["chest", 0, 0.225, 0.095], jaw: ["head", 0, 0.225, 0.2], tail1: ["root", 0, 0.17, -0.17], tail2: ["tail1", 0, 0.24, -0.255], earL: ["head", -0.034, 0.288, 0.105], earR: ["head", 0.034, 0.288, 0.105] }, "head", 0.0335, 0.262, 0.163);
  for (const s of SIDES) { b["fl" + sd(s)] = ["chest", s * 0.05, 0.12, 0.055]; b["bl" + sd(s)] = ["root", s * 0.062, 0.12, -0.11]; }
  const f = new Fig(b), c = new Clay();
  c.ball([0, 0.135, -0.1], [0.081, 0.08, 0.1], "root", dk, 0).ball([0, 0.142, -0.02], [0.074, 0.073, 0.085], "root", "#7a4029", 0.04).ball([0, 0.158, 0.045], [0.066, 0.068, 0.07], "chest", red, 0.045).limb([0, 0.18, 0.07], [0, 0.243, 0.112], 0.052, 0.045, "chest", red, 0.04).ball([0, 0.254, 0.133], [0.0475, 0.043, 0.053], "head", red, 0.025).limb([0, 0.249, 0.16], [0, 0.2275, 0.247], 0.032, 0.0125, "head", red, 0.02)
    .chain([[0, 0.15, -0.17, 0.034], [0, 0.185, -0.225, 0.036], [0, 0.26, -0.262, 0.044], [0, 0.345, -0.262, 0.042], [0, 0.42, -0.232, 0.02]], ["tail1", "tail1", "tail2", "tail2"], ["#8a4a2d", "#a5623c", "#b87a4d", "#c99a6e"], 0.03);
  for (const s of SIDES) { const n = sd(s);
    c.limb([s * 0.048, 0.13, 0.055], [s * 0.06, 0.065, 0.062], 0.034, 0.02, "fl" + n, red, 0.025).limb([s * 0.06, 0.065, 0.062], [s * 0.061, 0.02, 0.07], 0.019, 0.0165, "fl" + n, paw, 0.012).ball([s * 0.062, 0.015, 0.086], [0.02, 0.014, 0.026], "fl" + n, paw, 0.01)
      .ball([s * 0.062, 0.115, -0.105], [0.036, 0.055, 0.052], "bl" + n, dk, 0.025).limb([s * 0.068, 0.08, -0.12], [s * 0.071, 0.022, -0.125], 0.028, 0.0175, "bl" + n, paw, 0.015).ball([s * 0.072, 0.016, -0.1], [0.021, 0.015, 0.036], "bl" + n, paw, 0.01); }
  c.dye([0, 0.075, 0.0], [0.05, 0.035, 0.2], pale, 0.02, null, ["root", "chest"]).dye([0, 0.18, 0.112], [0.036, 0.075, 0.034], pale, 0.018, [0.35, 0, 0], ["chest", "head"]).dye([0, 0.222, 0.185], [0.03, 0.017, 0.09], pale, 0.008, [0.24, 0, 0], ["head"]);
  f.skin(c, 0.0135);
  // white stripes over the back, set in dark bands
  const tc = c.only("root", "chest"), str = (z, w, a, lift, col, lean) => f.sheet(14, 1, (u, v) => { const an = (u * 2 - 1) * a, k = Math.sqrt(1 - Math.pow(u * 2 - 1, 4)), y0 = 0.14, q = z + (v - 0.5) * w * Math.max(0.12, k) + lean * abs(sin(an)) * 0.03; return tc.cast([sin(an) * 0.25, y0 + cos(an) * 0.25, q], [-sin(an), -cos(an), 0], lift); }, { col, bone: tc, rough: 0.86, fur: 1, out: [0, 0.14, z] });
  [-0.158, -0.127, -0.096, -0.065, -0.034, -0.003].forEach((z, i) => { str(z, 0.0145 - i * 0.0008, 1.55 - i * 0.07, 0.0022, "#f7ebd6", 0.6 - i * 0.1); if (i > 2) str(z + 0.0155, 0.017, 1.5 - i * 0.06, 0.0014, i > 4 ? "#6a3826" : "#552f22", 0.55 - i * 0.1); });
  // the dark stripe through the eye, with a white one above it
  const hc = c.only("head"), line = (y, w, col, lift, z0, z1) => { for (const s of SIDES) f.sheet(9, 1, (u, v) => { const z = mix(z0, z1, u), yy = y - (z - 0.163) * 0.2 - Math.pow(Math.max(0, z - 0.2), 2) * 1.5 + (v - 0.5) * w * Math.pow(sin(PI * (0.1 + u * 0.85)), 0.5); return hc.cast([s * 0.2, yy, z], [-s, 0, 0], lift); }, { col, bone: "head", rough: 0.86, fur: 0.7, out: [0, y, 0.15] }); };
  line(0.262, 0.0145, "#33201a", 0.0018, 0.1, 0.236); line(0.2755, 0.0085, "#f7ebd6", 0.0022, 0.11, 0.2);
  f.ball([0, 0.2295, 0.2575], [0.0085, 0.007, 0.007], { col: DARK, rough: 0.2, bone: "head" }, null, 8);
  f.tube([[0, 0.2215, 0.21, 0.0055], [0, 0.2185, 0.255, 0.005], [0, 0.212, 0.285, 0.004]], 6, { col: "#f07f86", bone: "jaw", rough: 0.3, seg: 5, flat: 0.5 });
  for (const s of SIDES) { const n = sd(s); f.eye([s * 0.0325, 0.262, 0.163], 0.0125, [s, 0.12, 0.75], n, { pupil: 0.8, iris: 1.1, col: "#3c2113", col2: "#1d0f08", white: "#1d0f08", lid: "#c1683a" }); ear(f, "ear" + n, [s * 0.031, 0.283, 0.105], 0.066, 0.042, s * 0.28, [s * 0.35, 0, 1], red, "#f0b9a0", { pt: 0.72, cup: 0.45 });
    claws(f, "fl" + n, [-1, 0, 1].map(k => [s * 0.062 + k * 0.0105, 0.012, 0.105 - abs(k) * 0.004]), 0.005, 0.017, [0, -0.3, 1], DARK); claws(f, "bl" + n, [-1, 0, 1].map(k => [s * 0.072 + k * 0.011, 0.012, -0.07 - abs(k) * 0.004]), 0.005, 0.014, [0, -0.3, 1], DARK); }
  // bristles on the bottlebrush tail
  const tp = [[0.185, -0.225], [0.26, -0.262], [0.345, -0.262], [0.42, -0.23]]; for (let i = 0; i < 56; i++) { const t = (i + 0.5) / 56 * 2.99, j = Math.floor(t), u = t - j, y = mix(tp[j][0], tp[j + 1][0], u), z = mix(tp[j][1], tp[j + 1][1], u), a = i * 2.4, r = mix(0.031, 0.012, ss(2.2, 3, t)); f.leaf([cos(a) * r, y, z + sin(a) * r], [cos(a) * 0.42, 0.9, sin(a) * 0.42 + (t - 1.4) * 0.22], [cos(a), 0, sin(a)], 0.058 + 0.02 * sin(i * 5), 0.013, { nv: 2, col: (q, v) => mixC(lin(["#a5623c", "#b87a4d", "#c08a5c"][j]), lin(i % 4 ? "#ecd3ad" : "#8f5a3a"), v), bone: j < 1 ? "tail1" : "tail2", rough: 0.9, fur: 1, curl: 0.16, tip: 0.8 }); }
  bandana(f, c.only("chest", "head"), [0, 0.203, 0.083], 0.62, 0.026, 0.05, { far: 0.2, nu: 26 }); return f.done();
};
STYLE.numbat = { size: 1.1, hop: 0.12, dust: "#e9dcc0", beats: 2 };
MOVES.numbat = (p, m, T) => {
  const a = m.go, g = m.v * 4 * PI, h = m.joy, s = sin(T * 1.8), sit = Math.max(h, m.trick * 0) * (1 - a);
  p.root.rx = a * 0.1 * sin(g) - sit * 0.75; p.root.y += a * 0.035 * abs(sin(g)) + sit * 0.05; p.root.z = -sit * 0.02; p.chest.rx = -a * 0.16 * sin(g) + 0.02 * s - sit * 0.15 + m.low * 0.12; p.chest.sx = 1 + 0.01 * s; p.head.rx += sit * 0.7 - a * 0.1 + m.trick * 0.3 * (1 - a) + 0.05 * sin(T * 9) * m.trick; p.head.rz = 0.1 * sin(T * 0.7) * (1 - a);
  p.tail1.rx = 0.12 * sin(T * 1.6) + a * -0.35 + m.low * -0.9 + sit * 0.6; p.tail1.ry = 0.28 * sin(T * (1.4 + h * 8)); p.tail2.rx = 0.12 * sin(T * 1.6 - 1) - a * 0.35 - m.low * 0.5; p.tail2.ry = 0.25 * sin(T * (1.4 + h * 8) - 0.8);
  const lick = Math.max(0, sin(T * 14)) * m.trick; p.jaw.sz = 0.05 + lick * 1.6; p.jaw.z = -0.035 + 0.012 * lick;
  for (const n of ["L", "R"]) { const k = n === "L" ? 0 : 1; p["fl" + n].rx = a * 0.95 * sin(g + k * 0.7) - sit * (0.7 + 0.5 * sin(T * 11 + k * 3)); p["bl" + n].rx = -a * 0.95 * sin(g + k * 0.7) + sit * 0.72; p["ear" + n].rz = (k ? -1 : 1) * (m["tw" + n] * 0.5 + m.low * 0.6); p["ear" + n].rx = -a * 0.4; }
};

/* ---------------- footy with boots on ---------------- */
const SKINC = "#e9b183";
function glove(c, s, bone, x, y, z, col) { // a round cartoon hand
  c.ball([x, y, z], [0.0225, 0.0265, 0.02], bone, col, 0.012); for (const k of [-1, 0, 1]) c.limb([x + k * 0.0115 * 0.4, y - 0.012, z + k * 0.0115], [x + k * 0.002, y - 0.036, z + k * 0.013], 0.0095, 0.0085, bone, col, 0.006); c.limb([x - s * 0.006, y + 0.002, z + 0.014], [x - s * 0.019, y - 0.012, z + 0.03], 0.0095, 0.0085, bone, col, 0.008);
}
MODEL.footy = () => {
  const red = "#c62f27", b = eyeBones({ root: ["", 0, 0.2, 0], head: ["root", 0, 0.24, 0] }, "head", 0.0415, 0.4, 0.104);
  for (const s of SIDES) { const n = sd(s); b["arm" + n] = ["root", s * 0.118, 0.33, 0]; b["fore" + n] = ["arm" + n, s * 0.175, 0.265, 0.01]; b["leg" + n] = ["root", s * 0.05, 0.19, 0]; b["foot" + n] = ["leg" + n, s * 0.062, 0.11, 0.005]; }
  const f = new Fig(b), c = new Clay(), L = 0.2, R = 0.126, Y = 0.35; c.ball([0, Y, 0], [R, L, R], "head", red, 0);
  const rad = v => R * Math.pow(Math.max(0, 1 - Math.pow(abs(v * 2 - 1), 2)), 0.5), us = []; for (let q = 0; q < 4; q++) for (const d of [-0.008, -0.004, 0.004, 0.008, 0.07, 0.125, 0.18]) us.push((q * 0.25 + 0.125 + d + 1) % 1); us.sort((a, b) => a - b);
  f.sheet(us.length, 20, (u, v) => { const t = v < 0.5 ? Math.pow(v * 2, 1.4) / 2 : 1 - Math.pow((1 - v) * 2, 1.4) / 2, a = u * 2 * PI, k = abs((u * 4 + 0.5) % 1 - 0) , e = Math.min(k, 1 - k), r = rad(t) * (e < 0.02 ? 0.982 : 1); return [sin(a) * r, Y - L + t * 2 * L, cos(a) * r]; }, { ring: true, us, out: [0, Y, 0], bone: "head", rough: 0.42, fur: 0.45, col: (u, v, q) => { const a = Math.atan2(q[0], q[2]) / (2 * PI) + 1, k = (a * 4 + 0.5) % 1, e = Math.min(k, 1 - k); return lin(e < 0.02 ? "#5e120f" : red); } });
  // laces and stitching on the forehead
  f.decal(c, [0, 0.493, 0.06], [0, 0.55, 1], 2, 6, (u, v) => [(u - 0.5) * 0.007, (v - 0.5) * 0.078, 0.003], { col: "#fff8ea", bone: "head", rough: 0.6 }); for (let i = 0; i < 5; i++) f.decal(c, [0, 0.493, 0.06], [0, 0.55, 1], 6, 2, (u, v) => [(u - 0.5) * 0.043, (i - 2) * 0.0155 + (v - 0.5) * 0.0065, 0.0025 + 0.0035 * sin(u * PI)], { col: "#fff8ea", bone: "head", rough: 0.6 });
  // sweatband
  f.wrap(c, [0, 0.4555, 0], -0.05, () => -0.0135, () => 0.0135, 0.0095, { nu: 30, nv: 6, puff: true, col: (u, v) => abs(v - 0.5) < 0.05 ? lin("#fffaf0") : TINT, bone: "head" });
  for (const s of SIDES) { const n = sd(s); f.eye([s * 0.0405, 0.392, 0.1035], 0.0275, [s * 0.16, 0.06, 1], n, { pupil: 0.42, iris: 0.72, col: "#3f8fd8", col2: "#1f5aa0", white: "#ffffff", lid: "#a8241e", fur: 0.4 });
    f.decal(c, [s * 0.0425, 0.4335, 0.09], [s * 0.3, 0.2, 1], 6, 2, (u, v) => [(u - 0.5) * 0.045, (s * (u - 0.5)) * -0.008 + 0.006 * sin(u * PI) + (v - 0.5) * 0.0085, 0.004 * sin(u * PI)], { col: "#3b1512", bone: "head" }); f.decal(c, [s * 0.082, 0.345, 0.08], [s * 0.8, 0, 1], 10, 1, (u, v) => [cos(u * 2 * PI) * v * 0.017, sin(u * 2 * PI) * v * 0.011], { ring: true, col: "#e8604f", bone: "head", rough: 0.6, lift: 0.0015 }); }
  // grin
  f.decal(c, [0, 0.333, 0.1], [0, 0, 1], 14, 5, (u, v) => { const a = u * 2 - 1, q = Math.sqrt(Math.max(0, 1 - a * a)), top = 0.019 * a * a; return [a * 0.053, mix(top - 0.036 * q - 0.001, top, v), 0.0005]; }, { col: (u, v) => lin(v < 0.1 || v > 0.95 ? "#3d0d0c" : "#5c1416"), bone: "head", rough: 0.5 });
  f.decal(c, [0, 0.333, 0.1], [0, 0, 1], 10, 1, (u, v) => { const a = (u * 2 - 1) * 0.84; return [a * 0.053, 0.019 * a * a - (1 - v) * 0.0095, 0.0022]; }, { col: "#fffdf6", bone: "head", rough: 0.25 }); f.decal(c, [0, 0.3065, 0.1], [0, 0, 1], 10, 2, (u, v) => { const a = u * 2 - 1; return [a * 0.024, (v * 2 - 1) * 0.0068 * Math.sqrt(Math.max(0, 1 - a * a)), 0.0018]; }, { col: "#ef7f80", bone: "head", rough: 0.35 });
  // arms, legs, socks and boots
  const l = new Clay(); for (const s of SIDES) { const n = sd(s); l.limb([s * 0.108, 0.335, 0], [s * 0.172, 0.268, 0.008], 0.0165, 0.0155, "arm" + n, SKINC, 0).limb([s * 0.172, 0.267, 0.008], [s * 0.196, 0.212, 0.036], 0.0155, 0.0145, "fore" + n, SKINC, 0.004); glove(l, s, "fore" + n, s * 0.2, 0.188, 0.044, "#fbfaf5"); l.limb([s * 0.045, 0.21, 0], [s * 0.061, 0.115, 0.006], 0.026, 0.0215, "leg" + n, SKINC, 0).limb([s * 0.061, 0.113, 0.006], [s * 0.064, 0.045, -0.004], 0.0215, 0.019, "foot" + n, SKINC, 0.004); }
  f.skin(l, 0.0125, { rough: 0.6, fur: 0.12, shade: 0.5 });
  for (const s of SIDES) { const n = sd(s), x = s * 0.0635; f.tube([[x - s * 0.0015, 0.1, 0.004, 0.0265], [x, 0.092, 0.003, 0.0262], [x, 0.07, 0, 0.0245], [x, 0.045, -0.003, 0.0235]], 12, { col: (u, v, q) => q[1] > 0.088 ? lin("#fffaf0") : q[1] > 0.077 ? TINT : q[1] > 0.066 ? lin("#fffaf0") : TINT, bone: "foot" + n, rough: 0.85, seg: 12, ref: [1, 0, 0] }); const bt = new Clay(); bt.ball([x, 0.034, -0.008], [0.029, 0.03, 0.03], "foot" + n, "#22232b", 0).limb([x, 0.026, 0], [x + s * 0.004, 0.022, 0.052], 0.027, 0.0245, "foot" + n, "#22232b", 0.015).limb([x, 0.012, -0.018], [x + s * 0.004, 0.011, 0.056], 0.0245, 0.026, "foot" + n, "#22232b", 0.004).cut([x, -0.022, 0.02], [0.2, 0.028, 0.2], 0.004); f.skin(bt, 0.0125, { rough: 0.3, fur: 0, shade: 0.3 });
    for (const k of [0, 1, 2]) f.tube([0, 1, 2, 3].map(i => { const q = bt.cast([x + s * 0.1, 0.012 + i * 0.012, 0.006 + k * 0.0125 - i * 0.004], [-s, 0.0, 0], 0.001); return [q[0], q[1], q[2], 0.0024]; }), 4, { col: "#ffffff", bone: "foot" + n, rough: 0.4, seg: 4 }); for (let k = 0; k < 3; k++) f.decal(bt, [x + s * 0.002, 0.05, 0.022 + k * 0.011], [0, 1, 0.35], 3, 1, (u, v) => [(u - 0.5) * 0.022, (v - 0.5) * 0.004, 0.001], { col: "#fff", bone: "foot" + n }); f.wrap(l, [s * 0.19, 0.226, 0.029], -0.45, () => -0.009, () => 0.009, 0.006, { nu: 12, nv: 3, puff: true, col: TINT, bone: "fore" + n, far: 0.06 }); }
  return f.done();
};
STYLE.footy = { hop: 0.3, dust: "#dfe9c8" };
MOVES.footy = (p, m, T) => {
  const a = m.go, h = m.joy, side = (m.k || 0) % 2 ? 1 : -1, g = m.v * PI, w = sin(T * 2), t = m.trick * (1 - a);
  p.root.rx = a * 0.3 + m.low * 0.2; p.root.sy = 1 + 0.01 * w - a * 0.06 * (1 - m.up); p.root.y += -0.006 * m.low + t * 0.05 * abs(sin(T * 7)); p.root.rz = a * side * 0.12 * m.up + h * 0.22 * sin(T * 8); p.head.rx = p.head.rx * 0.45 - 0.1 * (1 - m.low); p.head.ry *= 0.5; p.head.sy = 1 - 0.03 * m.low;
  for (const n of ["L", "R"]) { const s = n === "L" ? -1 : 1, q = s * side; p["leg" + n].rx = -a * q * 1.0 * cos(g) - t * 0.25 * abs(sin(T * 7)) + (m.win ? 0.5 * sin(T * 8 + s) * h : 0); p["foot" + n].rx = a * (0.55 + 0.75 * Math.max(0, q * -cos(g))) + t * 0.4 * abs(sin(T * 7)) + (m.win ? 0.5 * Math.max(0, sin(T * 8 + s)) : 0); p["arm" + n].rx = a * q * 1.1 * cos(g) + 0.06 * w; p["arm" + n].rz = s * (0.05 * w + h * (2.0 + 0.4 * sin(T * 10 + s)) + 0.08 - m.low * 0.35 + t * 0.4); p["fore" + n].rx = -a * 1.1 - h * 0.3 - m.low * 0.1; p["fore" + n].rz = s * h * 0.25; }
};

/* ---------------- surfer with a board as tall as the sky ---------------- */
MODEL.surf = () => {
  const sk = "#e6a877", hair = "#f3cf73", b = eyeBones({ root: ["", 0, 0.2, 0], chest: ["root", 0, 0.255, 0], head: ["chest", 0, 0.375, 0], board: ["", 0.128, 0.31, -0.035], wave: ["", 0, 0, 0], sand: ["", 0, 0, 0] }, "head", 0.0275, 0.446, 0.056);
  for (const s of SIDES) { const n = sd(s); b["arm" + n] = ["chest", s * 0.052, 0.345, 0]; b["fore" + n] = ["arm" + n, s * 0.092, 0.283, 0.004]; b["leg" + n] = ["root", s * 0.028, 0.19, 0]; b["foot" + n] = ["leg" + n, s * 0.036, 0.102, 0.004]; }
  const f = new Fig(b), c = new Clay();
  c.limb([0, 0.195, 0], [0, 0.255, 0], 0.046, 0.041, "root", sk, 0).limb([0, 0.255, 0], [0, 0.325, 0.002], 0.043, 0.047, "chest", sk, 0.02).limb([-0.03, 0.335, 0], [0.03, 0.335, 0], 0.029, 0.029, "chest", sk, 0.02).limb([0, 0.35, 0], [0, 0.39, 0.004], 0.022, 0.021, "chest", sk, 0.015).ball([0, 0.443, 0.008], [0.058, 0.063, 0.058], "head", sk, 0.012).ball([0, 0.417, 0.024], [0.041, 0.035, 0.036], "head", sk, 0.02).ball([0, 0.435, 0.069], [0.0095, 0.0085, 0.009], "head", sk, 0.01);
  for (const s of SIDES) { const n = sd(s); c.ball([s * 0.0585, 0.439, 0.006], [0.009, 0.015, 0.011], "head", sk, 0.006).limb([s * 0.052, 0.338, 0], [s * 0.092, 0.283, 0.004], 0.0225, 0.0155, "arm" + n, sk, 0.012).limb([s * 0.092, 0.283, 0.004], [s * 0.098, 0.223, 0.03], 0.0155, 0.0115, "fore" + n, sk, 0.004).ball([s * 0.099, 0.206, 0.037], [0.0125, 0.0165, 0.0145], "fore" + n, sk, 0.008).limb([s * 0.095, 0.21, 0.044], [s * 0.088, 0.196, 0.054], 0.006, 0.005, "fore" + n, sk, 0.004)
    .limb([s * 0.026, 0.185, 0], [s * 0.036, 0.103, 0.004], 0.0315, 0.021, "leg" + n, sk, 0.01).limb([s * 0.036, 0.103, 0.004], [s * 0.038, 0.03, -0.004], 0.021, 0.0135, "foot" + n, sk, 0.004).limb([s * 0.038, 0.016, -0.008], [s * 0.043, 0.012, 0.036], 0.0145, 0.0165, "foot" + n, sk, 0.01); }
  f.skin(c, 0.0135, { rough: 0.55, fur: 0.1, shade: 0.5 });
  // tousled hair
  const h = new Clay(); h.ball([0, 0.462, -0.008], [0.0645, 0.058, 0.0605], "head", hair, 0).ball([0, 0.487, 0.022], [0.052, 0.034, 0.042], "head", hair, 0.012); for (const [x, y, z, r] of [[-0.035, 0.487, 0.047, 0.018], [-0.008, 0.489, 0.058, 0.02], [0.024, 0.49, 0.05, 0.019], [0.045, 0.478, 0.032, 0.0175], [-0.052, 0.465, 0.022, 0.0165], [0.0, 0.516, 0.0, 0.024], [0.028, 0.51, -0.012, 0.021], [-0.03, 0.508, -0.01, 0.022], [0, 0.415, -0.045, 0.028], [0.03, 0.42, -0.038, 0.022], [-0.03, 0.42, -0.038, 0.022]]) h.ball([x, y, z], [r, r * 0.95, r], "head", y > 0.5 ? "#ffe6a0" : hair, 0.009);
  h.cut([0, 0.44, 0.075], [0.047, 0.039, 0.05], 0.008); f.skin(h, 0.0145, { rough: 0.7, fur: 0.9, shade: 1.4 });
  for (const s of SIDES) { const n = sd(s); f.eye([s * 0.0225, 0.4455, 0.0555], 0.0112, [s * 0.18, 0, 1], n, { pupil: 0.5, iris: 0.86, col: "#3e9bd0", col2: "#23648f", white: "#ffffff", lid: "#d8996a", fur: 0 }); f.decal(c, [s * 0.024, 0.4635, 0.05], [s * 0.3, 0.1, 1], 5, 1, (u, v) => [(u - 0.5) * 0.023, 0.004 * sin(u * PI) + (v - 0.5) * 0.0042, 0.001], { col: "#b98235", bone: "head" }); f.decal(c, [s * 0.036, 0.4205, 0.045], [s * 0.6, 0, 1], 8, 1, (u, v) => [cos(u * 2 * PI) * v * 0.0105, sin(u * 2 * PI) * v * 0.0075], { ring: true, col: "#ee9a78", bone: "head", rough: 0.6, lift: 0.0008 }); }
  // zinc on the nose, a big grin, and swimming shorts
  f.decal(c, [0, 0.4385, 0.07], [0, 0.1, 1], 8, 3, (u, v) => [(u * 2 - 1) * 0.0215, (v - 0.5) * 0.0115 * (1 - 0.4 * abs(u * 2 - 1)), 0], { col: "#fdfdfd", bone: "head", rough: 0.6, lift: 0.0012 }); f.decal(c, [0, 0.4075, 0.05], [0, 0, 1], 10, 3, (u, v) => { const a = u * 2 - 1, top = 0.0075 * a * a; return [a * 0.0215, mix(top - 0.0125 * Math.sqrt(Math.max(0, 1 - a * a)) - 0.0006, top, v)]; }, { col: (u, v) => lin(v > 0.5 ? "#fffdf6" : "#8a2a2a"), bone: "head", rough: 0.4 });
  const bod = c.only("root", "legL", "legR"); f.wrap(bod, [0, 0.215, 0], 0, () => -0.052, () => 0.018, 0.0075, { nu: 26, nv: 6, col: (u, v) => v > 0.9 ? lin("#fffaf0") : [TINT, 0.86 + 0.12 * v] });
  for (const s of SIDES) { const n = sd(s), lc = c.only("leg" + n, "foot" + n); f.wrap(lc, [s * 0.03, 0.15, 0.001], 0, () => -0.03, a => 0.045 - 0.0 * a, 0.0085, { nu: 16, nv: 5, far: 0.1, col: (u, v, q) => q[1] < 0.128 ? lin("#fffaf0") : [TINT, 0.86 + 0.12 * v] }); for (const [a, y] of [[0.5, 0.165], [2.4, 0.15], [4.2, 0.17]]) { const o = lc.cast([s * 0.03 + sin(a) * 0.1, y, cos(a) * 0.1], [-sin(a), 0, -cos(a)], 0.0098); for (let k = 0; k < 5; k++) { const w = k / 5 * 2 * PI; f.leaf(o, [cos(w) * cos(a), sin(w), -cos(w) * sin(a)], [sin(a), 0, cos(a)], 0.0115, 0.0085, { nv: 2, col: "#fffaf0", bone: "leg" + n, tip: 1 }); } } }
  // the board: stood in the sand, or under his feet
  const bx = 0.128, by = 0.31, bz = -0.035, BL = 0.315, wd = t => 0.066 * Math.pow(Math.max(0, 1 - Math.pow(abs(t), 2.6)), 0.62) * (1 - 0.1 * t), rock = t => 0.022 * Math.pow(Math.max(0, t), 2) + 0.006 * t * t;
  const bus = [0, 0.07, 0.14, 0.2, 0.3, 0.34, 0.44, 0.456, 0.544, 0.56, 0.66, 0.7, 0.8, 0.86, 0.93, 1]; for (const k of [1, -1]) f.sheet(15, 18, (u, v) => { const t = -cos(v * PI), a = u * 2 - 1, w = wd(t); return [bx + a * w, by + t * BL, bz + rock(t) + k * 0.0105 * Math.pow(Math.max(0, 1 - a * a), 0.42) * Math.pow(Math.max(0, 1 - t * t), 0.25)]; }, { us: bus, out: [bx, by, bz - k * 0.2], bone: "board", rough: 0.16, col: (u, v) => { const t = -cos(v * PI), a = abs(u * 2 - 1); if (k < 0) return lin("#fffaf0"); return a < 0.1 ? lin("#fffaf0") : a < 0.42 && t < 0.98 ? TINT : lin("#fffaf0"); } });
  for (let q = 0; q < 2; q++) for (let k = 0; k < 5; k++) { const w = k / 5 * 2 * PI + q; f.leaf([bx, by + 0.115 - q * 0.0, bz + 0.0125 + q * 0.001], [cos(w), sin(w), 0], [0, 0, 1], q ? 0.017 : 0.038, q ? 0.012 : 0.026, { nv: 3, col: (u, v) => q ? lin("#ffd23f") : mixC(lin("#ff7f9d"), lin("#fff1f3"), v), bone: "board", tip: 1, rough: 0.3 }); }
  for (const [x, l] of [[0, 0.05], [-0.035, 0.034], [0.035, 0.034]]) f.sheet(4, 4, (u, v) => [bx + x + (u === 0 || u === 1 ? 0 : 0.0025), by - 0.235 + (x ? 0.02 : 0) - v * l * 0.45 + (u - 0.5) * l * (1 - v * 0.65), bz + 0.004 - 0.008 - v * l], { col: TINT, bone: "board", rough: 0.3 });
  // a mound of sand with a shell and a starfish
  f.sheet(22, 4, (u, v) => { const a = u * 2 * PI, r = 0.205 * v * (1 + 0.05 * sin(a * 3 + 1)); return [cos(a) * r, 0.022 * Math.pow(1 - v, 0.8) + 0.004 * sin(a * 4) * v * (1 - v) - (v > 0.99 ? 0.004 : 0) + 0.012 * Math.exp(-((cos(a) * r - bx) ** 2 + (sin(a) * r - bz) ** 2) / 0.0016), sin(a) * r]; }, { ring: true, out: [0, -1, 0], bone: "sand", rough: 0.95, fur: 1.2, col: (u, v) => mixC(lin("#f1dba6"), lin("#e2c384"), v) });
  for (let k = 0; k < 5; k++) { const w = k / 5 * 2 * PI; f.leaf([-0.115, 0.017, 0.095], [cos(w), 0.02, sin(w)], [0, 1, 0], 0.03, 0.016, { nv: 2, col: "#ff8a5c", bone: "sand", ridge: 0.45, tip: 0.6, rough: 0.8 }); }
  // the wave he rides: curls over behind the board, foam on the lip
  f.sheet(14, 11, (u, v) => { const t = u * 2 - 1, e = Math.pow(Math.max(0, 1 - t * t), 0.55), H = 0.3 * e + 0.012, q = v / 0.45, w = (v - 0.45) / 0.55 * 2.75; return v < 0.45 ? [0.06 + 0.1 * e - (0.04 + 0.24 * e) * q, 0.004 + H * 0.68 * Math.pow(q, 1.9), t * 0.31] : [0.02 - 0.15 * e - 0.02 * sin(w) + 0.085 * e * (1 - cos(w)) / 2 * 1.3, 0.004 + H * (0.68 + 0.32 * sin(w)), t * 0.31]; }, { bone: "wave", rough: 0.12, out: [-0.3, -0.2, 0], col: (u, v) => { const k = [[0, "#1788b8"], [0.3, "#24a0c6"], [0.6, "#4cc6d6"], [0.82, "#b9f1ef"], [0.9, "#ffffff"], [1, "#ffffff"]]; let i = 0; while (v > k[i + 1][0]) i++; return mixC(lin(k[i][1]), lin(k[i + 1][1]), (v - k[i][0]) / (k[i + 1][0] - k[i][0])); } });
  f.sheet(14, 4, (u, v) => { const t = u * 2 - 1, e = Math.pow(Math.max(0, 1 - t * t), 0.55), H = 0.3 * e + 0.012, k = Math.pow(1 - v, 1.5); return [0.012 - 0.158 * e - 0.055 * v * v, 0.002 + H * 0.92 * k, t * (0.31 + 0.02 * v)]; }, { bone: "wave", rough: 0.15, out: [0.3, 0, 0], col: (u, v) => mixC(lin("#8fe3e6"), lin("#1788b8"), ss(0, 0.7, v)) });
  for (let i = 0; i < 12; i++) { const t = (i / 11 * 2 - 1) * 0.93, e = Math.pow(1 - t * t, 0.55), H = 0.3 * e; f.ball([0.02 - 0.05 * e + 0.012 * sin(i * 3), H * 0.83 + 0.012, t * 0.31], [0.022 + 0.01 * abs(sin(i * 2.1)), 0.017 + 0.007 * abs(sin(i * 1.3)), 0.026], { col: "#ffffff", bone: "wave", rough: 0.9 }, null, 8); f.ball([0.05 + 0.1 * e + 0.008 * sin(i * 2.3), 0.006, t * 0.3], [0.026, 0.011, 0.032], { col: "#f4fdff", bone: "wave", rough: 0.9 }, null, 7); }
  return f.done();
};
STYLE.surf = { hop: 0.1, spray: true, glide: true };
MOVES.surf = (p, m, T) => {
  const r = ss(0, 1, Math.max(m.go, m.fly)), a = 1 - r, h = m.joy * a, s = sin(T * 1.8), t = T * 6, k = m.trick * a;
  p.wave.sx = p.wave.sy = p.wave.sz = r < 0.03 ? 0 : r; p.sand.sx = p.sand.sy = p.sand.sz = a < 0.03 ? 0 : a; p.wave.rz = 0; p.wave.y = 0.012 * sin(t * 1.3) - 0.03 * a;
  p.board.x = -0.128 * r + 0.03 * r; p.board.y = (-0.31 + 0.055 + 0.012 * sin(t)) * r; p.board.z = 0.035 * r; p.board.rx = (PI / 2 - 0.1 + 0.05 * sin(t)) * r; p.board.rz = 0.03 * a; p.board.ry = (PI - 0.22) * r;
  if (m.win) { p.board.y += 0.05 * abs(sin(T * 5.5)); }
  p.root.x = -0.045 * a + 0.03 * r; p.root.y += r * (0.045 + 0.012 * sin(t)) - m.low * 0.004; p.root.ry += 1.15 * r; p.root.rz = 0.14 * r * sin(t * 0.7) - 0.1 * r; p.chest.rx = 0.12 * r + 0.015 * s + m.low * 0.22; p.chest.ry = -0.35 * r; p.head.ry += -0.55 * r; p.head.rz = 0.05 * sin(T * 0.8) * a + h * 0.18 * sin(T * 9);
  for (const n of ["L", "R"]) { const q = n === "L" ? -1 : 1; p["leg" + n].rz = q * 0.36 * r; p["leg" + n].rx = -0.4 * r - h * 0.25 * Math.max(0, sin(T * 9 + q)); p["foot" + n].rx = 0.75 * r + h * 0.4 * Math.max(0, sin(T * 9 + q)); p["foot" + n].rz = -q * 0.12 * r; p["arm" + n].rz = q * (1.15 * r + 0.18 * r * sin(t + q)); }
  // right hand on the board, left hand free to wave
  p.armR.rz += 0.16 * a; p.armR.rx = 0.16 * a; p.foreR.rx = 0.05 * a; p.foreR.rz = 0.1 * a; p.armL.rz += -(h * 2.3 + k * 2.1) - 0.05 * s; p.foreL.rz = -(h + k) * (0.35 + 0.45 * sin(T * 12)); p.armL.rx = -m.low * 0.35 * a; p.foreL.rx = -m.low * 0.5 * a;
};

/* ---------------- dolphin with a beach ball ---------------- */
MODEL.dolphin = () => {
  const top = "#5f7f9e", mid = "#8fa9c0", pale = "#f0f4f6", b = eyeBones({ pool: ["", 0, 0, 0], root: ["", 0, 0.13, -0.01], tail1: ["root", 0, 0.03, -0.035], tail2: ["tail1", 0, -0.13, -0.085], head: ["root", 0, 0.32, 0.01], jaw: ["head", 0, 0.395, 0.07], ball: ["head", 0, 0.5375, 0.166] }, "head", 0.056, 0.404, 0.049);
  for (const s of SIDES) b["fin" + sd(s)] = ["root", s * 0.075, 0.225, 0.04]; const f = new Fig(b), c = new Clay();
  c.ball([0, 0.2, -0.012], [0.08, 0.14, 0.086], "root", top, 0).limb([0, 0.27, -0.01], [0, 0.375, 0.008], 0.074, 0.06, "head", top, 0.05).ball([0, 0.4, 0.024], [0.06, 0.057, 0.059], "head", top, 0.03).ball([0, 0.4335, 0.05], [0.041, 0.034, 0.038], "head", top, 0.018).limb([0, 0.411, 0.07], [0, 0.463, 0.163], 0.026, 0.0145, "head", top, 0.009).limb([0, 0.392, 0.07], [0, 0.444, 0.158], 0.0215, 0.0115, "jaw", pale, 0.005)
    .limb([0, 0.13, -0.012], [0, 0.01, -0.04], 0.07, 0.047, "tail1", top, 0.05).limb([0, 0.01, -0.04], [0, -0.13, -0.09], 0.047, 0.024, "tail1", top, 0.03).limb([0, -0.13, -0.09], [0, -0.21, -0.125], 0.024, 0.014, "tail2", top, 0.02);
  // smooth swept fins: root, span direction, chord direction, length, chord, thickness
  const fin = (at, sp, ch, len, cd, th, bone, col, hook) => { const S = V(...sp).normalize(), C = V(...ch).normalize(), N = V(0, 0, 0).crossVectors(S, C).normalize(); f.sheet(12, 8, (u, v) => { const a = u * 2 * PI, k = Math.pow(1 - Math.pow(v, 2.2), 0.8), x = cos(a) * cd * 0.5 * k + hook * v * v * len - 0.0 * v, n = sin(a) * th * k * (0.6 + 0.4 * cos(a)); return [0, 1, 2].map(i => at[i] + S.getComponent(i) * (v * len - 0.02) + C.getComponent(i) * x + N.getComponent(i) * n); }, { ring: true, out: at.map((q, i) => q + S.getComponent(i) * len * 0.4), bone, col: col || top, rough: 0.24 }); };
  fin([0, 0.215, -0.08], [0, -0.1, -1], [0, 1, 0], 0.1, 0.105, 0.0115, "root", "#547391", -0.62); for (const s of SIDES) { fin([s * 0.068, 0.225, 0.035], [s, -0.75, 0.25], [0, 0.65, 0.4], 0.115, 0.058, 0.0085, "fin" + sd(s), "#547391", -0.3); fin([s * 0.004, -0.2, -0.12], [s, -0.2, -0.1], [0, 0.85, 0.4], 0.125, 0.07, 0.0085, "tail2", "#547391", -0.32); }
  c.dye([0, 0.17, 0.07], [0.06, 0.21, 0.06], pale, 0.02).dye([0, 0.36, 0.075], [0.046, 0.045, 0.045], pale, 0.015); for (const s of SIDES) c.dye([s * 0.085, 0.2, 0.02], [0.03, 0.15, 0.045], mid, 0.022, null, ["root", "head", "tail1"]);
  f.skin(c, 0.0155, { rough: 0.24, fur: 0, shade: 0.7 });
  for (const s of SIDES) { const n = sd(s); f.eye([s * 0.0545, 0.404, 0.049], 0.0135, [s, 0.1, 0.62], n, { pupil: 0.72, iris: 1.05, col: "#33414f", col2: "#131a22", white: "#f4f6f8", lid: "#6d8cab", fur: 0 }); f.sheet(8, 1, (u, v) => { const q = c.cast([s * 0.2, 0.394 + u * 0.06 + 0.02 * Math.pow(1 - u, 3) + (v - 0.5) * 0.0036, 0.066 + u * 0.094], [-s, 0, 0], 0.0012); return q; }, { col: "#33475c", bone: "head", rough: 0.4, out: [0, 0.42, 0.1] }); }
  f.ball(c.cast([0, 0.6, 0.006], [0, -1, 0], 0), [0.007, 0.002, 0.007], { col: "#26323e", bone: "head" }, [-0.1, 0, 0], 8);
  // beach ball: six slices, a white cap at each pole
  const bs = []; for (let i = 0; i < 6; i++) bs.push(i / 6 + 0.001, i / 6 + 0.055, i / 6 + 0.11, i / 6 + 0.1655); f.sheet(24, 10, (u, v) => { const t = v * PI, a = u * 2 * PI; return [0.062 * sin(t) * cos(a), 0.5375 + 0.062 * cos(t) * 0.94 - 0.062 * 0.3 * sin(t) * cos(a) * 0, 0.166 + 0.062 * sin(t) * sin(a)]; }, { ring: true, us: bs, out: [0, 0.5375, 0.166], bone: "ball", rough: 0.25, col: (u, v) => v < 0.08 || v > 0.92 ? lin("#ffffff") : Math.floor(Math.round(u * 24) / 4) % 2 ? lin("#fffdf6") : TINT });
  f.wrap(c, [0, 0.312, 0.008], 0.05, () => -0.012, () => 0.012, 0.008, { nu: 28, nv: 4, puff: true, col: TINT, rough: 0.4 }); f.ball(c.cast([0, 0.295, 0.3], [0, 0, -1], 0.008), [0.0135, 0.0165, 0.005], { col: "#ffd23f", bone: "head", rough: 0.25, metal: 0.4 }, null, 10);
  puddle(f, 0.215); f.sheet(30, 3, (u, v) => { const a = u * 2 * PI, k = 1 + 0.5 * sin(a * 7) * v, r = 0.05 + 0.045 * v + 0.008 * v * sin(a * 7 + 1); return [cos(a) * r, 0.002 + 0.024 * v * v * k, sin(a) * r - 0.034]; }, { ring: true, bone: "pool", rough: 0.15, out: [0, 0.2, 0], col: (u, v) => mixC(lin("#4fb6d6"), lin("#ffffff"), v) });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.11 + 0.02 * sin(i * 3); f.ball([cos(a) * r, 0.012 + 0.03 * abs(sin(i * 1.9)), sin(a) * r - 0.015], 0.0055 + 0.0035 * abs(sin(i * 2.7)), { col: "#e8fbff", rough: 0.1, bone: "pool" }, null, 6); }
  return f.done();
};
STYLE.dolphin = { hop: 0.75, spray: true };
MOVES.dolphin = (p, m, T) => {
  const a = Math.max(m.go, m.fly), i = 1 - a, h = m.joy * i, s = sin(T * 2), k = m.trick * i, toss = Math.max(h * abs(sin(T * 5.5)), k * abs(sin(T * 4)));
  p.pool.sx = p.pool.sy = p.pool.sz = Math.max(0, i * 1.3 - 0.3); p.pool.ry = -T * 0.15; p.root.y += i * 0.012 * s + a * 0.06 - m.low * 0.07 * i; p.root.rz = i * 0.07 * sin(T * 1.2); p.root.rx = a * mix(0.1, 2.0, m.go > 0.5 ? m.v : 0.5) + i * 0.04 * s; p.tail1.rx = a * mix(0.6, -0.5, m.v) + 0.12 * sin(T * 3) * i; p.tail2.rx = a * mix(0.7, -0.7, m.v) + 0.2 * sin(T * 3 - 1) * i; p.head.rx += -a * 0.25 + 0.05 * sin(T * 1.6) * i; p.head.ry *= 0.35 + 0.65 * m.low; p.head.rz = h * 0.15 * sin(T * 8); p.jaw.rx = 0.05 + Math.max(h, k, a * 0.5) * 0.28 * (0.6 + 0.4 * sin(T * 13));
  for (const n of ["L", "R"]) { const q = n === "L" ? -1 : 1; p["fin" + n].rz = q * (0.12 * s - a * 0.25 + h * (0.6 + 0.6 * sin(T * 14)) - m.low * 0.35); p["fin" + n].ry = -q * 0; }
  // the ball sits on the beak, unless it has been tossed, dropped or he is swimming
  p.ball.y = toss * 0.16 + 0.006 * abs(sin(T * 1.6)) * i - m.low * i * 0.36; p.ball.z = m.low * i * 0.05; p.ball.x = 0.006 * sin(T * 1.9) * i; p.ball.ry = T * 1.4; const z = 1 - a; p.ball.sx = p.ball.sy = p.ball.sz = Math.max(0, z);
};

/* ---------------- the ute, with a kelpie in the tray ---------------- */
MODEL.ute = () => {
  const blk = "#202229", chr = "#dfe4ea", b = { root: ["", 0, 0.08, 0], dog: ["root", 0.045, 0.135, -0.16], dogh: ["dog", 0.045, 0.232, -0.14], tail: ["dog", 0.045, 0.16, -0.215], flag: ["root", -0.108, 0.21, 0.15] }, WZ = [0.172, -0.168], WX = 0.119, WR = 0.074;
  for (const s of SIDES) for (const k of [0, 1]) b["w" + k + sd(s)] = ["", s * WX, WR, WZ[k]]; const f = new Fig(b);
  const paint = { col: TINT, bone: "root", rough: 0.2, metal: 0.05 }, black = { col: blk, bone: "root", rough: 0.65 }, chrome = { col: chr, bone: "root", rough: 0.16, metal: 0.85 };
  // body side, wheel arches cut out
  const sh = new THREE.Shape(), ar = 0.089; sh.moveTo(-0.285, 0.092); sh.lineTo(WZ[1] - ar + 0.004, 0.084); sh.absarc(WZ[1], WR, ar, PI - 0.12, 0.12, true); sh.lineTo(WZ[0] - ar + 0.004, 0.084); sh.absarc(WZ[0], WR, ar, PI - 0.12, 0.12, true); sh.lineTo(0.277, 0.092); sh.quadraticCurveTo(0.296, 0.13, 0.285, 0.172); sh.quadraticCurveTo(0.275, 0.2, 0.235, 0.206); sh.lineTo(0.118, 0.218); sh.lineTo(-0.06, 0.216); sh.lineTo(-0.064, 0.135); sh.lineTo(-0.285, 0.135); sh.lineTo(-0.285, 0.092);
  const body = slab(sh, 0.252, 0.014, 2, 6), sc = body.attributes.position; for (let i = 0; i < sc.count; i++) if (sc.getY(i) > 0.15) sc.setX(i, sc.getX(i) * (1 - (sc.getY(i) - 0.15) * 0.75)); f.geo(crease(body, 38), paint);
  // tray: sides, tailgate, floor, headboard and ladder rack
  for (const s of SIDES) f.geo(crease(slab([[-0.284, 0.125], [-0.284, 0.212], [-0.062, 0.212], [-0.062, 0.125]], 0.017, 0.005, 2), 40), paint, s * 0.112, 0, 0); f.geo(crease(slab([[-0.29, 0.122], [-0.29, 0.21], [-0.274, 0.21], [-0.274, 0.122]], 0.212, 0.005, 2), 40), paint); f.geo(new THREE.BoxGeometry(0.21, 0.006, 0.215), black, 0, 0.139, -0.168); for (let k = 0; k < 5; k++) f.geo(new THREE.BoxGeometry(0.012, 0.006, 0.21), { col: "#343741", bone: "root", rough: 0.7 }, -0.08 + k * 0.04, 0.143, -0.168);
  // cab, then dark trim, then glass, each a touch prouder than the last
  const cab = (pts, w, r, o, seg) => { const g = slab(pts, w, r, seg || 3), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) * (1 - Math.max(0, P.getY(i) - 0.2) * 1.25)); f.geo(crease(g, 40), o); };
  const cs = new THREE.Shape(); cs.moveTo(-0.066, 0.2); cs.lineTo(0.13, 0.2); cs.quadraticCurveTo(0.105, 0.25, 0.066, 0.302); cs.quadraticCurveTo(0.058, 0.316, 0.036, 0.318); cs.lineTo(-0.03, 0.318); cs.quadraticCurveTo(-0.052, 0.318, -0.056, 0.3); cs.lineTo(-0.066, 0.2); cab(cs, 0.236, 0.016, paint);
  cab([[-0.05, 0.215], [0.1, 0.215], [0.053, 0.298], [-0.042, 0.298]], 0.2385, 0.003, black, 1); cab([[0.016, 0.222], [0.088, 0.222], [0.049, 0.291], [0.016, 0.291]], 0.241, 0.002, { col: "#2b4a63", bone: "root", rough: 0.05, metal: 0.35 }, 1); cab([[-0.043, 0.222], [0.006, 0.222], [0.006, 0.291], [-0.036, 0.291]], 0.241, 0.002, { col: "#2b4a63", bone: "root", rough: 0.05, metal: 0.35 }, 1);
  const pane = (w0, w1, a, c, o, n, lift) => f.sheet(2, 3, (u, v) => { const x = (u - 0.5) * mix(w0, w1, v); return [x, mix(a[0], c[0], v), mix(a[1], c[1], v) + n * lift]; }, Object.assign({ bone: "root", out: [0, 0.2, 0] }, o)); const glass = { col: (u, v) => mixC(lin("#27465f"), lin("#6fa3c4"), v), rough: 0.05, metal: 0.3 };
  pane(0.206, 0.176, [0.217, 0.121], [0.302, 0.065], black, 1, 0.0035); pane(0.194, 0.166, [0.223, 0.1185], [0.2965, 0.0705], glass, 1, 0.0058); pane(0.19, 0.172, [0.228, -0.0635], [0.299, -0.0575], black, -1, 0.0035); pane(0.176, 0.16, [0.234, -0.0645], [0.293, -0.0595], glass, -1, 0.0058);
  f.tube([[-0.07, 0.224, 0.123, 0.0018], [0.0, 0.254, 0.1045, 0.0018]], 4, Object.assign({ seg: 2 }, black)); f.tube([[0.02, 0.224, 0.123, 0.0018], [0.085, 0.25, 0.1065, 0.0018]], 4, Object.assign({ seg: 2 }, black));
  // nose: grille, lamps, bull bar, number plate
  f.geo(crease(slab([[0.27, 0.124], [0.293, 0.124], [0.291, 0.176], [0.268, 0.176]], 0.214, 0.004, 2), 40), black); for (let k = 0; k < 3; k++) f.geo(new THREE.BoxGeometry(0.105, 0.0045, 0.004), chrome, 0, 0.136 + k * 0.0135, 0.2945); f.geo(crease(slab([[0.262, 0.084], [0.302, 0.084], [0.3, 0.122], [0.262, 0.122]], 0.262, 0.01, 3), 40), { col: "#3a3d47", bone: "root", rough: 0.5 });
  for (const s of SIDES) { f.ball([s * 0.079, 0.15, 0.288], [0.0235, 0.0205, 0.0105], chrome, null, 12).ball([s * 0.079, 0.15, 0.2915], [0.0185, 0.016, 0.0105], { col: "#fff3c8", bone: "root", glow: 1.6, rough: 0.1 }, null, 12); f.geo(new THREE.BoxGeometry(0.02, 0.016, 0.006), { col: "#ff9f2e", bone: "root", glow: 0.4, rough: 0.2 }, s * 0.112, 0.15, 0.283, 1, 1, 1, 0, s * 0.5); f.geo(new THREE.BoxGeometry(0.0165, 0.045, 0.006), { col: "#ff2a2a", bone: "root", glow: 1.1, rough: 0.2 }, s * 0.111, 0.172, -0.291);
    f.ball([s * 0.133, 0.232, 0.095], [0.0085, 0.0155, 0.0115], black, null, 8); f.tube([[s * 0.108, 0.222, 0.1, 0.003], [s * 0.128, 0.228, 0.097, 0.003]], 4, Object.assign({ seg: 2 }, black)); f.geo(new THREE.BoxGeometry(0.004, 0.006, 0.026), chrome, s * 0.1215, 0.197, -0.02);
    f.sheet(1, 5, (u, v) => [s * 0.1268, 0.095 + v * 0.105, 0.012 + (u - 0.5) * 0.0025], { col: "#15161b", bone: "root", out: [0, 0.1, 0], rough: 0.8 });
    for (const z of WZ) f.sheet(3, 12, (u, v) => { const a = mix(-0.16, PI + 0.16, v), r = [0.0885, 0.0905, 0.1, 0.099][Math.round(u * 3)], x = [0.118, 0.133, 0.133, 0.119][Math.round(u * 3)]; return [s * x, WR + sin(a) * r, z + cos(a) * r]; }, { col: blk, bone: "root", rough: 0.75, out: [0, WR, z] }); f.geo(new THREE.BoxGeometry(0.02, 0.006, 0.14), { col: "#3a3d47", bone: "root", rough: 0.5 }, s * 0.128, 0.078, 0.003); }
  for (const [y, z, w] of [[0.108, 0.312, 0.118], [0.158, 0.316, 0.104], [0.196, 0.3, 0.09]]) f.tube([[-w, y - 0.004, z - 0.03, 0.006], [-w * 0.9, y, z - 0.004, 0.0065], [0, y, z + 0.006, 0.0065], [w * 0.9, y, z - 0.004, 0.0065], [w, y - 0.004, z - 0.03, 0.006]], 6, Object.assign({ seg: 12, ref: [0, 1, 0] }, chrome)); for (const s of SIDES) f.tube([[s * 0.046, 0.1, 0.314, 0.006], [s * 0.046, 0.15, 0.321, 0.006], [s * 0.044, 0.197, 0.305, 0.006]], 6, Object.assign({ seg: 5 }, chrome)); f.geo(new THREE.BoxGeometry(0.062, 0.019, 0.003), { col: "#ffe14d", bone: "root", rough: 0.4 }, 0, 0.1325, 0.3265); for (let k = 0; k < 5; k++) f.geo(new THREE.BoxGeometry(0.0065, 0.0105, 0.001), black, -0.021 + k * 0.0105, 0.1325, 0.3284);
  // spotties on the roof, rack, aerial with a flag, tow bar
  f.geo(new THREE.BoxGeometry(0.17, 0.007, 0.01), black, 0, 0.322, 0.03); for (const x of [-0.06, -0.02, 0.02, 0.06]) f.geo(orb(10), chrome, x, 0.336, 0.031, 0.0155, 0.0155, 0.011).geo(orb(10), { col: "#fff8dc", bone: "root", glow: 1.4, rough: 0.1 }, x, 0.336, 0.0345, 0.0125, 0.0125, 0.01);
  f.tube([[-0.095, 0.205, -0.068, 0.0055], [-0.09, 0.32, -0.07, 0.0055], [0, 0.328, -0.07, 0.0055], [0.09, 0.32, -0.07, 0.0055], [0.095, 0.205, -0.068, 0.0055]], 6, Object.assign({ seg: 16, ref: [0, 0, 1] }, chrome));
  f.tube([[-0.108, 0.205, 0.15, 0.0022], [-0.109, 0.33, 0.145, 0.0016], [-0.11, 0.405, 0.135, 0.0013]], 4, { col: blk, bone: "flag", seg: 5 }); f.sheet(5, 1, (u, v) => [-0.11 + 0.004 * sin(u * 6), 0.4 - 0.036 * v - (v - 0.5) * u * 0.012, 0.135 - u * 0.055], { col: TINT, bone: "flag", rough: 0.7 });
  // an esky and a swag
  f.geo(crease(slab([[-0.265, 0.142], [-0.205, 0.142], [-0.205, 0.192], [-0.265, 0.192]], 0.085, 0.006, 2), 40), { col: "#f4f6f8", bone: "root", rough: 0.4 }, -0.05); f.geo(crease(slab([[-0.268, 0.19], [-0.202, 0.19], [-0.202, 0.205], [-0.268, 0.205]], 0.091, 0.005, 2), 40), { col: "#2f7fd6", bone: "root", rough: 0.4 }, -0.05); f.tube([[-0.092, 0.168, -0.12, 0.024], [-0.05, 0.168, -0.12, 0.025], [-0.008, 0.168, -0.12, 0.024]], 10, { col: (u, v) => lin(abs(v - 0.3) < 0.06 || abs(v - 0.7) < 0.06 ? "#5b3a22" : "#6f8a4d"), bone: "root", rough: 0.9, seg: 10, ref: [0, 1, 0] });
  // wheels: chunky tread, dished rim, five spokes
  for (const s of SIDES) for (const k of [0, 1]) { const w = "w" + k + sd(s), cx = s * WX, cz = WZ[k], prof = [[-0.02, 0.046], [-0.022, 0.06], [-0.0185, 0.0695], [-0.01, 0.0735], [0.01, 0.0735], [0.0185, 0.0695], [0.022, 0.06], [0.02, 0.046]];
    f.sheet(30, 7, (u, v) => { const q = Math.round(v * 7), a = u * 2 * PI, lug = q > 1 && q < 6 ? ((Math.round(u * 30) + (q > 3 ? 1 : 0)) % 2 ? 0.0012 : -0.004) : 0, r = prof[q][1] + lug; return [cx + prof[q][0], WR + sin(a) * r, cz + cos(a) * r]; }, { ring: true, col: (u, v) => lin(abs(v - 0.5) < 0.4 ? "#1a1b20" : "#25272e"), bone: w, rough: 0.9, out: [cx, WR, cz] });
    f.sheet(20, 4, (u, v) => { const a = u * 2 * PI, [r, x] = [[0.0475, 0.0195], [0.0445, 0.0195], [0.041, 0.008], [0.014, 0.0085], [0, 0.0085]][Math.round(v * 4)]; return [cx + s * x, WR + sin(a) * r, cz + cos(a) * r]; }, { ring: true, col: (u, v) => lin(v < 0.4 ? "#dfe4ea" : "#4a4e59"), bone: w, rough: 0.25, metal: 0.6, out: [0, WR, cz] });
    for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI; f.geo(new THREE.BoxGeometry(0.006, 0.036, 0.0125), { col: "#e8ecf1", bone: w, rough: 0.2, metal: 0.6 }, cx + s * 0.0135, WR + cos(a) * 0.025, cz + sin(a) * 0.025, 1, 1, 1, a, 0, 0); } f.ball([cx + s * 0.0145, WR, cz], [0.0065, 0.0125, 0.0125], { col: TINT, bone: w, rough: 0.25 }, null, 8); }
  // the dog
  const kel = "#a4512a", tan = "#dc9a5c", d = new Clay(), x = 0.045; d.limb([x, 0.165, -0.2], [x, 0.205, -0.145], 0.032, 0.029, "dog", kel, 0).limb([x, 0.205, -0.142], [x, 0.243, -0.128], 0.022, 0.019, "dogh", kel, 0.015).ball([x, 0.258, -0.122], [0.0265, 0.0245, 0.0275], "dogh", kel, 0.012).limb([x, 0.253, -0.105], [x, 0.247, -0.073], 0.0155, 0.0105, "dogh", tan, 0.012).limb([x, 0.16, -0.225], [x + 0.01, 0.185, -0.262], 0.0105, 0.006, "tail", kel, 0.01);
  for (const s of SIDES) d.limb([x + s * 0.017, 0.19, -0.13], [x + s * 0.018, 0.148, -0.122], 0.0125, 0.0105, "dog", tan, 0.01).ball([x + s * 0.026, 0.158, -0.196], [0.014, 0.018, 0.026], "dog", kel, 0.01); d.dye([x, 0.2, -0.112], [0.018, 0.03, 0.016], tan, 0.01); f.skin(d, 0.0125);
  f.ball([x, 0.2535, -0.063], [0.0065, 0.005, 0.005], { col: DARK, bone: "dogh", rough: 0.2 }, null, 7); f.sheet(2, 4, (u, v) => [x + 0.006 + (u - 0.5) * 0.0105, 0.2385 - v * v * 0.02, -0.079 + v * 0.013], { col: "#f07f86", bone: "dogh", rough: 0.3 });
  for (const s of SIDES) { f.ball([x + s * 0.0125, 0.265, -0.0975], 0.0045, { col: DARK, bone: "dogh", rough: 0.08 }, null, 7).ball([x + s * 0.0118, 0.2672, -0.0938], 0.0014, { col: "#fff", bone: "dogh", glow: 0.5 }, null, 4); ear(f, "dogh", [x + s * 0.0165, 0.274, -0.127], 0.034, 0.021, s * 0.35, [s * 0.4, 0, 1], kel, "#e8b79a"); } f.wrap(d.only("dogh"), [x, 0.226, -0.134], 0.4, () => -0.005, () => 0.005, 0.0035, { nu: 12, nv: 2, puff: true, col: TINT, bone: "dogh", far: 0.08 });
  return f.done();
};
STYLE.ute = { hop: 0.05, dust: "#d9b98c", glide: true };
MOVES.ute = (p, m, T, dt) => {
  const a = Math.max(m.go, m.fly), i = 1 - a, h = m.joy, t = T * 22, k = m.trick * i; m.spin = (m.spin || 0) + m.dist / (0.074 * 1.45) + (h * 6) * (dt || 0) * (m.win || 0);
  p.root.y += a * 0.007 * abs(sin(t)) + i * 0.0012 * sin(T * 38); p.root.rx = -a * 0.045 + 0.02 * a * sin(t * 0.5) - m.low * 0.02; p.root.rz = 0.03 * a * sin(t * 0.37) + h * 0.09 * sin(T * 9); p.root.sy = 1 - 0.03 * m.low;
  for (const n of ["L", "R"]) for (const q of [0, 1]) { const w = p["w" + q + n]; w.raw = true; w.rx = m.spin % (2 * PI); if (!q) { w.sx = 1; } w.y = p.root.y > 0.03 ? p.root.y : 0; w.ry = 0; }
  p.flag.rx = -a * 0.5 + 0.1 * sin(T * 3) - 0.1 * a * sin(t); p.dog.y = k * 0.012 * abs(sin(T * 11)) + a * 0.005 * abs(sin(t)); p.dogh.rx = -0.15 * k * abs(sin(T * 11)) + m.low * 0.5 - 0.12 * a; p.dogh.ry = (0.45 * sin(T * 0.8) + 0.2 * sin(T * 1.9)) * i - 0.3 * a; p.dogh.rz = 0.12 * sin(T * 1.1); p.tail.ry = (0.3 + 0.7 * Math.max(k, h)) * sin(T * 13) * (1 - m.low);
  if (h && !m.win) for (const n of ["L", "R"]) for (const q of [0, 1]) p["w" + q + n].y = p.root.y;
};

/* ---------------- river ferry ---------------- */
MODEL.ferry = () => {
  const b = { pool: ["", 0, 0, 0], root: ["", 0, 0.02, 0], radar: ["root", 0, 0.367, 0.045], flag: ["root", 0, 0.24, -0.232], wake: ["", 0, 0, 0], cap: ["root", 0, 0.305, 0.1] }, f = new Fig(b), white = "#fbfaf6", W = { col: white, bone: "root", rough: 0.35 }, glass = { col: "#25445c", bone: "root", rough: 0.06, metal: 0.3, glow: -0.6 };
  // hull: slices from stern to bow, flared, with a sheer line
  const half = t => t < 0.45 ? 0.098 + 0.012 * sin(t / 0.45 * PI / 2) : 0.11 * Math.pow(Math.max(0, 1 - Math.pow((t - 0.45) / 0.55, 2.3)), 0.72), top = t => 0.108 + 0.034 * Math.pow(Math.max(0, t - 0.4) / 0.6, 1.8), zz = t => -0.262 + t * 0.55;
  const q0 = (y, t) => y < 0.04 ? Math.max(y, 0.034 * ss(0.3, 0, t) + y * 0.3) : y;
  for (const s of SIDES) f.sheet(20, 7, (u, v) => { const t = Math.pow(u, 0.85), y = [-0.024, 0.0, 0.028, 0.046, 0.049, 0.086, 0.089, 1][Math.round(v * 7)], h = y === 1 ? top(t) : Math.min(q0(y, t), top(t)), k = clamp((h + 0.03) / 0.14, 0, 1), fl = mix(0.62, 1.03, Math.pow(k, 0.6)); return [s * half(t) * fl, h, zz(t) - (1 - k) * 0.085 * ss(0.55, 1, t)]; }, { bone: "root", rough: 0.28, out: [0, 0.06, 0], col: (u, v) => { const q = Math.round(v * 7); return q < 3 ? lin("#8d2f2a") : q < 4 ? lin("#fffaf0") : q < 6 ? TINT : lin("#fffaf0"); } });
  f.sheet(10, 1, (u, v) => [(u - 0.5) * 2 * 0.098 * mix(0.8, 1.02, v), mix(0.03, 0.108, v), -0.262], { col: TINT, bone: "root", rough: 0.28, out: [0, 0.05, 0] }); f.sheet(20, 2, (u, v) => { const t = Math.pow(u, 0.85); return [(v * 2 - 1) * half(t) * 1.0, top(t) - 0.012, zz(t)]; }, { col: "#c99a62", bone: "root", rough: 0.7, out: [0, -1, 0] });
  f.tube([0, 0.25, 0.5, 0.75, 0.9, 1].map(t => [half(Math.pow(t, 0.85)) * 1.03, top(Math.pow(t, 0.85)) + 0.001, zz(Math.pow(t, 0.85)), 0.0045]), 5, Object.assign({ seg: 16, ref: [0, 1, 0] }, W)); f.tube([0, 0.25, 0.5, 0.75, 0.9, 1].map(t => [-half(Math.pow(t, 0.85)) * 1.03, top(Math.pow(t, 0.85)) + 0.001, zz(Math.pow(t, 0.85)), 0.0045]), 5, Object.assign({ seg: 16, ref: [0, 1, 0] }, W));
  // lower saloon, upper deck, wheelhouse: rounded boxes with bands of windows
  const house = (x0, x1, z0, z1, y0, y1, r, o, rake) => { const s = new THREE.Shape(), q = x1; s.moveTo(-q + r, z0); s.lineTo(q - r, z0); s.quadraticCurveTo(q, z0, q, z0 + r); s.lineTo(q, z1 - r * 1.6); s.quadraticCurveTo(q * 0.96, z1, q - r * 1.8, z1); s.lineTo(-q + r * 1.8, z1); s.quadraticCurveTo(-q * 0.96, z1, -q, z1 - r * 1.6); s.lineTo(-q, z0 + r); s.quadraticCurveTo(-q, z0, -q + r, z0); const bv = Math.min(0.006, (y1 - y0) * 0.3), g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, y0 + bv); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getY(i), y = P.getZ(i); P.setXYZ(i, -x, y, z - (rake || 0) * (y - y0) * (z > (z0 + z1) / 2 ? 1 : 0)); } f.geo(crease(g, 40), o); };
  house(0, 0.086, -0.215, 0.155, 0.095, 0.178, 0.022, W, 0.25); house(0, 0.0875, -0.2, 0.151, 0.121, 0.16, 0.022, glass, 0.25); house(0, 0.1, -0.24, 0.165, 0.176, 0.19, 0.03, W); house(0, 0.07, -0.13, 0.115, 0.188, 0.262, 0.02, W, 0.3); house(0, 0.0715, -0.115, 0.1125, 0.21, 0.246, 0.02, glass, 0.3); house(0, 0.084, -0.155, 0.128, 0.26, 0.272, 0.028, { col: TINT, bone: "root", rough: 0.35 });
  house(0, 0.046, 0.0, 0.098, 0.27, 0.326, 0.014, W, 0.35); house(0, 0.0475, 0.012, 0.0965, 0.289, 0.317, 0.014, glass, 0.35); house(0, 0.056, -0.012, 0.106, 0.324, 0.334, 0.018, { col: TINT, bone: "root", rough: 0.35 });
  for (const s of SIDES) { // mullions, people inside, life rings, bollards
    for (let k = 0; k < 7; k++) f.geo(new THREE.BoxGeometry(0.004, 0.042, 0.007), W, s * 0.0868, 0.1405, -0.17 + k * 0.045); for (let k = 0; k < 4; k++) f.geo(new THREE.BoxGeometry(0.004, 0.038, 0.007), W, s * 0.0708, 0.228, -0.07 + k * 0.045);
    for (let k = 0; k < 3; k++) f.ball([s * 0.0855, 0.137, -0.1475 + k * 0.09], [0.0035, 0.0105, 0.0095], { col: ["#ffcf9c", "#8a5a3a", "#f2b98a"][k], bone: "root", rough: 0.6 }, null, 7).ball([s * 0.0855, 0.1255, -0.1475 + k * 0.09], [0.0035, 0.0075, 0.013], { col: ["#ff6b6b", "#ffd23f", "#5fc7a0"][k], bone: "root", rough: 0.7 }, null, 6);
    f.sheet(16, 6, (u, v) => { const a = u * 2 * PI, q = v * 2 * PI, r = 0.0155 + 0.0045 * cos(q); return [s * (0.0935 + 0.0045 * sin(q)), 0.225 + sin(a) * r, -0.16 + cos(a) * r]; }, { ring: true, bone: "root", rough: 0.5, out: [0, 0.225, -0.16], col: u => lin(Math.floor(u * 8 + 0.5) % 2 ? "#ff6a2b" : "#ffffff") });
    f.ball([s * 0.03, 0.146, 0.222], [0.005, 0.011, 0.005], { col: "#33363f", bone: "root" }, null, 6); f.ball([s * 0.06, 0.279, 0.129], [0.0065, 0.0065, 0.007], { col: s < 0 ? "#38e06b" : "#ff3b3b", bone: "root", glow: 1.2, rough: 0.1 }, null, 7); }
  // rails on the sun deck, funnel, mast with a turning radar, stern flag, bow lamp
  const rail = (pts, r) => f.tube(pts.map(p => p.concat(r || 0.0028)), 4, Object.assign({ seg: pts.length * 3, ref: [0, 1, 0] }, W)); for (const y of [0.206, 0.222]) rail([[-0.075, y, -0.14], [-0.093, y, -0.17], [-0.09, y, -0.225], [0, y, -0.236], [0.09, y, -0.225], [0.093, y, -0.17], [0.075, y, -0.14]]); for (const [x, z] of [[-0.093, -0.17], [-0.09, -0.225], [-0.045, -0.234], [0, -0.236], [0.045, -0.234], [0.09, -0.225], [0.093, -0.17]]) f.geo(new THREE.BoxGeometry(0.004, 0.034, 0.004), W, x, 0.206, z);
  for (const s of SIDES) rail([[s * 0.088, 0.146, 0.13], [s * 0.07, 0.156, 0.19], [s * 0.038, 0.166, 0.245], [0, 0.17, 0.275]]);
  f.tube([[0, 0.262, -0.075, 0.025], [0, 0.3, -0.08, 0.024], [0, 0.332, -0.087, 0.0235], [0, 0.334, -0.0875, 0.019]], 14, { bone: "root", rough: 0.35, seg: 9, col: (u, v, q) => q[1] > 0.32 ? lin("#23252d") : q[1] > 0.303 || q[1] < 0.284 ? lin(white) : TINT });
  f.tube([[0, 0.33, 0.045, 0.0055], [0, 0.4, 0.04, 0.0035]], 6, Object.assign({ seg: 3 }, W)); f.geo(new THREE.BoxGeometry(0.066, 0.0075, 0.01), { col: "#33363f", bone: "radar", rough: 0.5 }, 0, 0.367, 0.045); f.ball([0, 0.4045, 0.04], 0.0075, { col: "#fff6d8", bone: "root", glow: 1.6 }, null, 7);
  f.tube([[0, 0.19, -0.234, 0.0028], [0, 0.3, -0.246, 0.0022]], 5, Object.assign({ seg: 2 }, W)); f.sheet(6, 2, (u, v) => [0.007 * sin(u * 7), 0.296 - 0.042 * v, -0.247 - u * 0.062], { col: (u, v) => v < 0.4 ? TINT : v > 0.6 ? TINT : lin("#fffaf0"), bone: "flag", rough: 0.7 });
  // a pelican having a rest on the wheelhouse roof
  const c = new Clay(); c.ball([0, 0.352, 0.092], [0.0165, 0.0145, 0.024], "cap", "#ffffff", 0).limb([0, 0.36, 0.108], [0, 0.385, 0.108], 0.0085, 0.007, "cap", "#ffffff", 0.01).ball([0, 0.391, 0.111], [0.009, 0.0085, 0.01], "cap", "#ffffff", 0.006); f.skin(c, 0.0095, { rough: 0.7, fur: 0.2, shade: 0.4 }); f.tube([[0, 0.39, 0.116, 0.0055], [0, 0.383, 0.135, 0.006], [0, 0.376, 0.156, 0.002]], 6, { col: "#ff9f5c", bone: "cap", seg: 5, rough: 0.4 }); for (const s of SIDES) { f.ball([s * 0.0075, 0.393, 0.115], 0.0022, { col: DARK, bone: "cap", rough: 0.1 }, null, 5); f.ball([s * 0.0145, 0.3535, 0.088], [0.0045, 0.0095, 0.021], { col: "#23252d", bone: "cap", rough: 0.6 }, [0.2, 0, 0], 7); }
  // water, and the bow wave when she is under way
  puddle(f, 0.25); for (const s of SIDES) { f.sheet(10, 3, (u, v) => { const t = u, x = 0.02 + 0.13 * Math.pow(t, 0.75), h = 0.05 * Math.pow(sin(PI * Math.pow(t * 0.9 + 0.05, 0.6)), 1.3); return [s * (x + v * 0.045 * (0.3 + t)), 0.004 + h * sin(v * PI * 0.8 + 0.25), 0.29 - t * 0.5 - v * 0.02]; }, { bone: "wake", rough: 0.3, out: [0, -0.5, 0], col: (u, v) => mixC(lin("#ffffff"), lin("#9fe0f0"), v * 0.7) }); for (let i = 0; i < 6; i++) f.ball([s * (0.045 + i * 0.02), 0.02 + 0.012 * sin(i * 2), 0.255 - i * 0.085], 0.0125 + 0.004 * sin(i * 3), { col: "#ffffff", bone: "wake", rough: 0.9 }, null, 6); }
  return f.done();
};
STYLE.ferry = { size: 0.94, hop: 0.04, spray: true, glide: true };
MOVES.ferry = (p, m, T) => {
  const a = Math.max(m.go, m.fly), i = 1 - a, h = m.joy, s = sin(T * 1.4), k = m.trick * i; p.root.y += 0.005 * s - 0.004 + a * 0.012 * (1 + sin(T * 9)) - m.low * 0.028; p.root.rx = 0.018 * sin(T * 1.1) - a * (0.07 + 0.03 * sin(T * 9)) + m.low * 0.07; p.root.rz = 0.03 * sin(T * 0.9) + h * 0.16 * sin(T * 7) + m.low * 0.09;
  p.pool.sx = p.pool.sz = 1 - 0.25 * a; p.pool.sy = 1; p.wake.sx = p.wake.sy = p.wake.sz = a < 0.03 ? 0 : a * (0.95 + 0.08 * sin(T * 15)); p.radar.ry = (T * (2 + 6 * h)) % (2 * PI); p.radar.raw = true; p.flag.ry = 0.35 * sin(T * (3 + a * 8)); p.flag.rx = 0.1 * sin(T * 2);
  p.cap.ry = 0.7 * sin(T * 0.6) * i; p.cap.y = -0.0 + (k + h) * 0.012 * abs(sin(T * 9)); p.cap.rx = m.low * 0.4 + k * 0.15 * sin(T * 9);
};

/* ===================================================================
   BRINGING THEM TO LIFE
   =================================================================== */
function make(id, col) {
  if (!MODEL[id]) id = "roo"; let M = MODEL[id]; if (typeof M === "function") M = MODEL[id] = M();
  const g = new THREE.BufferGeometry(), src = M.geo.attributes, C = new Float32Array(src.color.array), k = lin(col); for (const n in src) if (n !== "color") g.setAttribute(n, src[n]); g.setIndex(M.geo.index); g.boundingSphere = M.geo.boundingSphere; g.boundingBox = M.geo.boundingBox;
  for (let i = 0; i < C.length; i += 3) if (C[i] < 0) { const s = C[i + 1]; C[i] = k[0] * s; C[i + 1] = k[1] * s; C[i + 2] = k[2] * s; } g.setAttribute("color", new THREE.BufferAttribute(C, 3));
  const mesh = new THREE.SkinnedMesh(g, SKIN), B = {}, L = []; mesh.castShadow = mesh.receiveShadow = true;
  g.setDrawRange(M.all, M.soft); mesh.onBeforeRender = () => g.setDrawRange(0, M.all); mesh.onAfterRender = () => g.setDrawRange(M.all, M.soft);
  M.names.forEach(n => { const [par, x, y, z] = M.bones[n], b = new THREE.Bone(), o = M.bones[par]; b.position.set(x - (o ? o[1] : 0), y - (o ? o[2] : 0), z - (o ? o[3] : 0)); B[n] = b; L.push(b); (o ? B[par] : mesh).add(b); });
  const inv = M.names.map(n => new THREE.Matrix4().makeTranslation(-M.bones[n][1], -M.bones[n][2], -M.bones[n][3])); mesh.bind(new THREE.Skeleton(L, inv), new THREE.Matrix4());
  const rest = L.map(b => b.position.clone()), p = {}, now = {}, KEYS = ["x", "y", "z", "rx", "ry", "rz", "sx", "sy", "sz"]; M.names.forEach(n => { p[n] = {}; now[n] = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }; });
  const R = Math.random, seed = R() * 20, m = { go: 0, fly: 0, v: 0, up: 0, joy: 0, low: 0, win: 0, trick: 0, twL: 0, twR: 0, night: 0, roll: 0, on: 0, seed }, look = { x: 0, y: 0, t: R() * 2 }, tm = { blink: 1 + R() * 3, trick: 3 + R() * 6, tr: 0, tw: 1 + R() * 3, tws: "L", twk: 0, bl: 0 }, qx = new THREE.Quaternion(); let first = true;
  function update(dt, T, st) {
    T += seed; const e = (n, want, r) => { m[n] += (want - m[n]) * (1 - Math.exp(-dt * r)); };
    const going = st.mode && st.mode !== "idle"; e("go", going && st.mode !== "jump" && st.mode !== "ride" ? 1 : 0, 26); e("fly", st.mode === "jump" ? 1 : 0, 14); m.v = st.v || 0; m.up = sin(m.v * PI); m.k = st.k || 0; m.per = st.per || 0.2; e("on", st.on ? 1 : 0, 6);
    e("win", st.win ? 1 : 0, 6); e("joy", st.win || st.happy > 0 ? 1 : 0, 12); e("low", st.jail ? 1 : st.sad > 0 ? 0.85 : st.lose ? 0.45 : 0, 7); m.jail = !!st.jail; m.sad = st.sad > 0; m.dt = dt; m.dist = st.dist || 0;
    // looking about, blinking, twitching, and now and then a little trick
    look.t -= dt; if (look.t < 0) { look.t = 1.2 + R() * 2.6; look.y = (R() - 0.5) * 1.1; look.x = (R() - 0.5) * 0.3; } const calm = (1 - m.go) * (1 - m.low * 0.7) * (1 - m.joy);
    tm.blink -= dt; if (tm.blink < 0) { tm.blink = R() < 0.2 ? 0.25 : 2 + R() * 3.5; tm.bl = 0.17; } tm.bl = Math.max(0, tm.bl - dt); m.shut = tm.bl > 0 ? sin(tm.bl / 0.17 * PI) : 0;
    tm.trick -= dt; if (tm.trick < 0) { tm.trick = 6 + R() * 8; tm.tr = 1.7; } tm.tr = Math.max(0, tm.tr - dt); e("trick", tm.tr > 0 && calm > 0.6 ? 1 : 0, 9);
    tm.tw -= dt; if (tm.tw < 0) { tm.tw = 1 + R() * 3; tm.tws = R() < 0.5 ? "L" : "R"; tm.twk = 0.4; } tm.twk = Math.max(0, tm.twk - dt); m.twL = tm.tws === "L" ? sin(tm.twk / 0.4 * PI * 3) * tm.twk / 0.4 : 0; m.twR = tm.tws === "R" ? sin(tm.twk / 0.4 * PI * 3) * tm.twk / 0.4 : 0;
    for (const n in p) for (const key of KEYS) p[n][key] = key[0] === "s" ? 1 : 0;
    if (p.head) { p.head.ry = look.y * calm; p.head.rx = look.x * calm + m.low * 0.42; if (m.sad && !m.jail) p.head.ry += 0.35 * sin(T * 15); }
    if (p.eyeL) { const y = clamp(look.y * 0.45, -0.35, 0.35) * calm, x = look.x * 0.5 * calm + m.low * 0.12; p.eyeL.ry = p.eyeR.ry = y; p.eyeL.rx = p.eyeR.rx = x; }
    if (st.happy > 0 || st.win) { const b = st.win ? T * 5.5 : st.happy * 9; p.root.y += abs(sin(b)) * (st.win ? 0.09 : 0.17) * m.joy; if (!st.win) p.root.ry += st.happy * 8.98; else p.root.ry += 0.5 * sin(T * 2.75); }
    p.root.y += m.on * calm * 0.014 * abs(sin(T * 4.2));
    MOVES[id](p, m, T, dt);
    const f = first ? 1 : 1 - Math.exp(-dt * 32); first = false;
    M.names.forEach((n, i) => { const o = now[n], w = p[n], b = L[i]; for (const key of KEYS) { if (key === "ry" && n === "root" && abs(w.ry - o.ry) > 3) o.ry += 2 * PI * Math.round((w.ry - o.ry) / (2 * PI)); o[key] = w.raw ? w[key] : o[key] + (w[key] - o[key]) * f; } b.position.set(rest[i].x + o.x, rest[i].y + o.y, rest[i].z + o.z); b.scale.set(Math.max(1e-4, o.sx), Math.max(1e-4, o.sy), Math.max(1e-4, o.sz));
      if (M.lids[n]) b.quaternion.setFromAxisAngle(M.lids[n], Math.max(m.shut, m.low * 0.36, p[n].rx) * 2.15); else b.rotation.set(o.rx, o.ry, o.rz); });
  }
  update(0, 0, {}); return { mesh, update, look: (x, y) => { look.x = x; look.y = y; look.t = 9; tm.blink = tm.trick = tm.tw = 9; tm.bl = tm.tr = 0; }, dispose: () => { g.dispose(); mesh.skeleton.dispose && mesh.skeleton.dispose(); }, tris: M.tris + "+" + M.soft / 3, bones: B, m, id };
}
/* ---- little portraits for the token picker, drawn one at a time so nothing stalls ---- */
const PIC = {}; let picJob = null, picFail = false;
function portraits(col, done) { // done(id, url) is called as each one is ready
  const todo = Object.keys(MODEL).filter(id => { if (PIC[id]) { done(id, PIC[id]); return false; } return true; }); if (!todo.length || picJob || picFail) { if (picJob) picJob.push(done); return; } picJob = [done];
  let R, S, C; const px = 128, quit = () => { picJob = null; if (R) { R.dispose(); if (R.forceContextLoss) R.forceContextLoss(); } };
  const step = () => {
    try {
      if (!R) { R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(px, px); R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; S = new THREE.Scene(); S.add(new THREE.HemisphereLight(0xffffff, 0x9a8a76, 1)); const a = new THREE.DirectionalLight(0xfff4e0, 2.1), b = new THREE.DirectionalLight(0xbfdcff, 0.7); a.position.set(-3, 6, 7); b.position.set(5, 3, -4); S.add(a, b); C = new THREE.PerspectiveCamera(20, 1, 0.1, 20); }
      const id = todo.shift(), f = make(id, col), o = f.mesh, [y, d, h] = STYLE[id].pic || [0.45, 2.05, 0.31]; o.scale.setScalar(STYLE[id].size || 1); o.rotation.y = y; S.add(o); f.update(0.03, 0, {}); f.look(0, 0); f.update(1, 0, {}); C.position.set(0, h + 0.42, d); C.lookAt(0, h, 0); R.render(S, C); PIC[id] = R.domElement.toDataURL("image/png"); S.remove(o); f.dispose(); picJob.forEach(fn => fn(id, PIC[id]));
    } catch (e) { picFail = true; quit(); return; }
    if (todo.length) setTimeout(step, 30); else quit();
  }; setTimeout(step, 60);
}
return { make, night, portraits, pic: id => PIC[id] || "", STYLE, MODEL, ids: Object.keys(MODEL) };
})();
