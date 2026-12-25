/* Soldiers, horses, guns and colours for the musket battle engine.
   Every man is one smooth, rounded model baked for each pose, drawn in one go for everyone who shares it,
   so a thousand men stay quick on a phone. Uniform colours come per man; legs swing in the vertex shader.
   Body measurements are in the units of the older Fontenoy skeleton (a man is about 11 high) and scaled to metres. */
(function (root) {
"use strict";
const T3 = root.THREE; if (!T3) return;
const V = (x, y, z) => new T3.Vector3(x, y, z), S = 0.163, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const SKIN = 0xd9a487, BELT = 0xe9e4d4, BLACK = 0x1b1714, WOOD = 0x5a3518, STEEL = 0xb9c0c8, BRASS = 0xb98f3e, GAITER = 0xe6e1d3, GOLD = 0xd8ac45;

// ---------- a small sculptor: rounded limbs, turned shapes and boxes, all in one mesh ----------
class Clay {
  constructor(q) { this.q = q; this.p = []; this.nm = []; this.c = []; this.s = []; this.b = []; this.w = []; this.X = null; this.cur = { col: 0xffffff, slot: 0, bone: null }; }
  set(col, slot, bone) { this.cur = { col, slot: slot || 0, bone: bone === undefined ? this.cur.bone : bone }; return this; }
  vert(v, n, shade) {
    if (this.X) { v = v.clone().applyMatrix4(this.X); n = n.clone().transformDirection(this.X); }
    this.p.push(v.x * S, v.y * S, v.z * S); this.nm.push(n.x, n.y, n.z);
    const c = new T3.Color(this.cur.col), k = shade == null ? 1 : shade; this.c.push(c.r * k, c.g * k, c.b * k); this.s.push(this.cur.slot);
    const b = this.cur.bone; if (b) { this.b.push(b.hy * S, b.hz * S, b.ky * S, b.ph); this.w.push(1, b.shin ? 1 : 0); } else { this.b.push(0, 0, 0, 0); this.w.push(0, 0); }
  }
  tri(a, b, c, na, nb, nc, sa, sb, sc) { this.vert(a, na, sa); this.vert(b, nb, sb); this.vert(c, nc, sc); }
  quad(a, b, c, d, na, nb, nc, nd, s1, s2) { this.tri(a, b, c, na, nb, nc, s1, s1, s2); this.tri(a, c, d, na, nc, nd, s1, s2, s2); }
  // a limb through points with radii: [[x,y,z,r], ...]; flat squashes it front to back
  limb(pts, n, flat) {
    n = this.q > 1 ? 3 : n || (this.q ? 4 : 7); const P = pts.map(p => V(p[0], p[1], p[2])), rings = [];
    for (let i = 0; i < P.length; i++) {
      const d = V(0, 0, 0).subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize(), ref = Math.abs(d.z) > 0.9 ? V(1, 0, 0) : V(0, 0, 1);
      const a = V(0, 0, 0).crossVectors(d, ref).normalize(), b = V(0, 0, 0).crossVectors(d, a).normalize(), ring = [];
      for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2 + Math.PI / n, nn = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t) * (flat || 1)); ring.push([P[i].clone().addScaledVector(nn, pts[i][3]), nn.clone().normalize()]); }
      rings.push(ring);
    }
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n, A = rings[i], B = rings[i + 1]; this.quad(A[k][0], B[k][0], B[j][0], A[j][0], A[k][1], B[k][1], B[j][1], A[j][1]); }
    for (const [ring, e, sg] of [[rings[0], P[0], -1], [rings[rings.length - 1], P[P.length - 1], 1]]) { const o = P[sg > 0 ? P.length - 2 : 1], d = V(0, 0, 0).subVectors(e, o).normalize(); for (let k = 0; k < n; k++) { const j = (k + 1) % n; if (sg > 0) this.tri(e, ring[j][0], ring[k][0], d, d, d); else this.tri(e, ring[k][0], ring[j][0], d, d, d); } }
    return this;
  }
  // a turned shape standing on y: rows of [y, rx, rz, z offset, shade]; wave makes cloth folds
  turned(rows, n, cx, cz, wave, open) {
    n = this.q > 1 ? 5 : n || (this.q ? 6 : 12); cx = cx || 0; cz = cz || 0; const R = rows.map((r, i) => { const o = []; for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2 + Math.PI / n, f = wave && i > 0 ? 1 + wave * i / rows.length * (k % 2 ? 1 : -0.6) : 1; const pv = rows[Math.max(0, i - 1)], nx = rows[Math.min(rows.length - 1, i + 1)], sl = (pv[1] - nx[1]) / ((nx[0] - pv[0]) || 1); o.push([V(cx + Math.sin(t) * r[1] * f, r[0], cz + (r[3] || 0) + Math.cos(t) * r[2] * f), V(Math.sin(t) / Math.max(0.05, r[1]), sl / Math.max(0.3, r[1]), Math.cos(t) / Math.max(0.05, r[2])).normalize(), r[4]]); } return o; });
    const up = rows[rows.length - 1][0] > rows[0][0];
    for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n, A = R[i], B = R[i + 1]; const f = (a, b, c, d, s1, s2) => this.quad(a[0], b[0], c[0], d[0], a[1], b[1], c[1], d[1], s1, s2); if (up) f(A[k], A[j], B[j], B[k], A[k][2], B[k][2]); else f(A[j], A[k], B[k], B[j], A[k][2], B[k][2]); }
    if (!open) for (const e of [0, R.length - 1]) { const r = rows[e], c = V(cx, r[0], cz + (r[3] || 0)), d = V(0, (e === 0) === up ? -1 : 1, 0), ring = R[e]; for (let k = 0; k < n; k++) { const j = (k + 1) % n; if (d.y > 0) this.tri(c, ring[k][0], ring[j][0], d, d, d, r[4], r[4], r[4]); else this.tri(c, ring[j][0], ring[k][0], d, d, d, r[4], r[4], r[4]); } }
    return this;
  }
  box(x, y, z, w, h, d, rx, ry, rz) {
    const m = new T3.Matrix4().compose(V(x, y, z), new T3.Quaternion().setFromEuler(new T3.Euler(rx || 0, ry || 0, rz || 0, "YXZ")), V(w / 2, h / 2, d / 2));
    for (const [n, u, v] of [[V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)], [V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0)], [V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)], [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], [V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)], [V(0, 0, -1), V(0, 1, 0), V(1, 0, 0)]]) {
      const c = (a, b) => n.clone().addScaledVector(u, a).addScaledVector(v, b).applyMatrix4(m), nn = n.clone().transformDirection(m); this.quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1), nn, nn, nn, nn);
    } return this;
  }
  ball(x, y, z, rx, ry, rz, seg, rows) { const n = this.q > 1 ? 2 : rows || (this.q ? 3 : 6), R = []; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI; R.push([y - Math.cos(t) * ry, Math.max(0.01, Math.sin(t) * rx), Math.max(0.01, Math.sin(t) * rz)]); } return this.turned(R, seg || (this.q ? 5 : 9), x, z, 0, true); }
  geometry() {
    const g = new T3.BufferGeometry(), f = (a, n) => new T3.BufferAttribute(new Float32Array(a), n);
    g.setAttribute("position", f(this.p, 3)); g.setAttribute("normal", f(this.nm, 3)); g.setAttribute("color", f(this.c, 3)); g.setAttribute("aSlot", f(this.s, 1)); g.setAttribute("aBone", f(this.b, 4)); g.setAttribute("aW", f(this.w, 2)); return g;
  }
}

// ---------- poses (carried over from the first Fontenoy, plus a few new ones) ----------
const POSES = {
  stand:   { gun: { B: [1.35, 6.1, 0.75], to: [0.1, 0.96, -0.24] }, hL: 0.04, hR: [-1.85, 5.4, 0.25], walk: 1 },
  ready:   { gun: { B: [-0.85, 5.3, 1.45], to: [0.06, 1, 0.13] }, hL: 0.43, hR: 0.21, walk: 1 },
  present: { lean: 0.08, gun: { B: [-0.85, 9.05, 0.45], to: [0.03, 0.025, 1] }, hL: 0.46, hR: 0.16, head: [-0.35, -0.2, 0.3, 0.12, -0.1], legs: "stance" },
  recoil:  { lean: -0.05, gun: { B: [-0.85, 9.25, -0.1], to: [0.03, 0.16, 1] }, hL: 0.46, hR: 0.16, head: [-0.3, -0.05, 0.05, -0.05, -0.1], legs: "stance" },
  prime:   { lean: 0.06, gun: { B: [-1.7, 6.0, -0.9], to: [0.28, 0.5, 1] }, hL: 0.48, hR: 0.27, head: [0, -0.1, 0.15, 0.35, 0] },
  ramUp:   { gun: { B: [-0.15, 0.3, 1.75], to: [0.03, 1, 0.04] }, hL: 0.64, hR: [0.05, 13.4, 2.3], ram: [[0.13, 9.0, 2.13], [0.14, 14.3, 2.3]], head: [0, 0.05, 0.1, 0.1, 0] },
  ramDn:   { gun: { B: [-0.15, 0.3, 1.75], to: [0.03, 1, 0.04] }, hL: 0.64, hR: [0.05, 11.2, 2.18], ram: [[0.11, 3.2, 1.9], [0.12, 11.5, 2.18]], head: [0, -0.05, 0.15, 0.3, 0] },
  charge:  { lean: 0.24, gun: { B: [-1.15, 6.9, -0.55], to: [0.05, 0.16, 1] }, hL: 0.42, hR: 0.06, walk: 1 },
  trail:   { lean: 0.22, gun: { B: [-1.7, 5.0, -2.8], to: [0, 0.12, 1] }, hL: [1.8, 6.3, 0.9], hR: 0.45, walk: 1 },
  flee:    { lean: 0.26, noGun: true, hL: [1.7, 6.9, 1.4], hR: [-1.8, 5.6, -1.1], walk: 1 },
  cheer:   { gun: { B: [-1.2, 10.2, 0.6], to: [0.05, 1, 0.1] }, hL: [2.2, 5.4, 0.2], hR: 0.18, head: [0, 0, 0, -0.25, 0] },
  kneelP:  { drop: -2.5, legs: "kneel", lean: 0.08, gun: { B: [-0.85, 9.05, 0.45], to: [0.03, 0.025, 1] }, hL: 0.46, hR: 0.16, head: [-0.35, -0.2, 0.3, 0.12, -0.1] },
  guard:   { lean: 0.12, legs: "stance", gun: { B: [-1.2, 7.0, -0.6], to: [0.08, 0.3, 1] }, hL: 0.42, hR: 0.06 },
  thrust:  { lean: 0.42, legs: "lunge", gun: { B: [-0.8, 7.6, 1.6], to: [0.04, 0.1, 1] }, hL: 0.45, hR: 0.07 },
  dead:    { noGun: true, hL: [3.6, 8.9, 0.5], hR: [-3.1, 10.4, -0.2], legs: "wide", head: [0, 0, 0, 0, 0.5] },
  deadB:   { noGun: true, hL: [2.4, 6.0, 1.2], hR: [-3.7, 8.1, 0.4], legs: "wide2", head: [0, 0, 0, -0.2, -0.4] },
  officer: { gun: { B: [-1.9, 0.3, 0.9], to: [-0.01, 1, 0.01], type: "spontoon", len: 13 }, hL: [1.7, 6.4, 0.5], hR: 0.47, walk: 1 },
  officerP:{ gun: { B: [-1.4, 9.6, 1.9], to: [0.0, 0.35, 1], type: "sword", len: 5.4 }, hL: [1.8, 5.6, 0.2], hR: 0.03, lean: 0.05, walk: 1 },
  ensign:  { noGun: true, hL: [0.35, 6.4, 1.5], hR: [-0.25, 8.0, 1.35], walk: 1 },
  drumA:   { noGun: true, drum: true, hL: [0.75, 7.7, 1.75], hR: [-0.4, 7.0, 1.95], walk: 1 },
  drumB:   { noGun: true, drum: true, hL: [0.75, 7.0, 1.95], hR: [-0.4, 7.8, 1.75], walk: 1 },
  piper:   { noGun: true, pipes: true, hL: [0.55, 7.7, 1.9], hR: [-0.35, 6.9, 1.8], walk: 1 },
  gunner:  { noGun: true, hL: [1.7, 6.4, 1.2], hR: [-1.8, 5.6, 0.7], walk: 1 },
  rammer:  { lean: 0.3, legs: "stance", gun: { B: [-0.6, 6.6, -1.6], to: [0.02, 0.0, 1], type: "rammer", len: 11 }, hL: 0.38, hR: 0.12 },
  linstock:{ gun: { B: [-1.4, 6.2, 1.2], to: [-0.1, 0.2, 1], type: "linstock", len: 6 }, hL: [1.75, 5.5, 0.3], hR: 0.06 },
  // broadsword and targe
  clanRun: { lean: 0.26, gun: { B: [-1.9, 9.8, -0.4], to: [-0.1, 1, -0.35], type: "broad", len: 5.6 }, hL: [1.25, 7.9, 1.9], hR: 0.03, targe: true, walk: 1 },
  clanUp:  { lean: 0.02, legs: "stance", gun: { B: [-1.7, 11.6, 0.2], to: [0.12, 0.8, -0.6], type: "broad", len: 5.6 }, hL: [1.1, 8.0, 2.0], hR: 0.03, targe: true },
  clanCut: { lean: 0.4, legs: "lunge", gun: { B: [-0.6, 8.6, 2.4], to: [0.35, -0.15, 1], type: "broad", len: 5.6 }, hL: [1.5, 7.4, 1.3], hR: 0.03, targe: true },
  // on horseback
  ride:    { legs: "ride", gun: { B: [-1.7, 6.7, 1.3], to: [-0.05, 1, -0.1], type: "sword", len: 6 }, hL: [0.35, 6.8, 2.1], hR: 0.03 },
  rideC:   { legs: "ride", lean: 0.3, gun: { B: [-1.5, 10.0, 2.4], to: [0.02, 0.12, 1], type: "sword", len: 6 }, hL: [0.35, 7.0, 2.3], hR: 0.03 },
  rideCut: { legs: "ride", lean: 0.1, gun: { B: [-2.2, 11.4, 0.6], to: [-0.25, 0.75, 0.4], type: "sword", len: 6 }, hL: [0.35, 7.0, 2.1], hR: 0.03 },
  rideG:   { legs: "ride", noGun: true, hL: [0.35, 6.8, 2.1], hR: [-1.6, 5.9, 0.9] }
};
const LEGS = {
  stand: { fl: [0.72, 0.5, 0.05], fr: [-0.72, 0.5, 0.05] }, wide: { fl: [1.5, 0.5, 0.3], fr: [-1.0, 0.5, -0.2] }, wide2: { fl: [0.9, 0.5, 0.2], fr: [-1.5, 1.4, 0.9] },
  stance: { fl: [0.8, 0.5, 1.35], fr: [-0.75, 0.5, -1.2], drop: -0.35 }, lunge: { fl: [0.85, 0.5, 2.7], fr: [-0.75, 0.5, -2.1], drop: -0.9 },
  kneel: { fl: [0.75, 0.5, 2.3], fr: [-0.68, 0.45, -2.4], kr: [-0.66, 0.6, 0.55] }, ride: { fl: [2.25, 0.7, 0.9], fr: [-2.25, 0.7, 0.9], kl: [2.2, 4.1, 2.2], kr: [-2.2, 4.1, 2.2] }
};
const GUNLEN = 10, HIP = 6.05;
function ik(a, h, l1, l2, pole) { const d = Math.max(0.01, Math.min(a.distanceTo(h), l1 + l2 - 1e-3)), n = V(0, 0, 0).subVectors(h, a).normalize(), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), r = Math.sqrt(Math.max(0, l1 * l1 - k * k)), q = pole.clone().addScaledVector(n, -pole.dot(n)); if (q.lengthSq() < 1e-6) q.set(0, 0, 1); return a.clone().addScaledVector(n, k).addScaledVector(q.normalize(), r); }

// kind: { fit: "coat" | "kilt" | "plain" | "civil", hat, belts }
function sculptMan(C, spec, kind, off) {
  const q = C.q, lean = spec.lean || 0, L = LEGS[spec.legs || "stand"], drop = (spec.drop || 0) + (L.drop || 0), kilt = kind.fit === "kilt", clan = kind.fit === "clan", civil = kind.fit === "civil", base = C.X ? C.X.clone() : new T3.Matrix4();
  const U = new T3.Matrix4().makeTranslation(0, drop, 0).multiply(new T3.Matrix4().makeTranslation(0, HIP, 0)).multiply(new T3.Matrix4().makeRotationX(lean)).multiply(new T3.Matrix4().makeTranslation(0, -HIP, 0));
  const u = (x, y, z) => V(x, y, z).applyMatrix4(U), top = () => { C.X = base.clone().multiply(U); }, own = () => { C.X = base.clone(); };
  const bare = kilt || clan;
  // legs: breeches and gaiters, or bare knees and hose under a kilt
  own();
  for (const s of [1, -1]) {
    const f = s > 0 ? L.fl : L.fr, kn = s > 0 ? L.kl : L.kr, H = V(0.66 * s, HIP + drop + 0.1, 0), F = V(f[0], f[1], f[2]), K = kn ? V(...kn) : ik(H, F, 2.85, 2.85, V(0.05 * s, 0.1, 1));
    const bone = spec.walk ? { hy: HIP + drop, hz: 0, ky: K.y, ph: s > 0 ? 0 : Math.PI } : null, shin = bone && Object.assign({ shin: 1 }, bone);
    if (bare) C.set(SKIN, 0, bone); else C.set(0xffffff, 3, bone); C.limb([[H.x, H.y, H.z, 0.82], [K.x, K.y, K.z, 0.56]]);
    const kn2 = K.clone().lerp(F, 0.12), calf = K.clone().lerp(F, 0.4);
    if (bare) C.set(0xb4453c, 0, shin); else if (off || kind.boots) C.set(0x1d1712, 0, shin); else if (civil) C.set(0x8b6f4c, 0, shin); else C.set(GAITER, 0, shin);
    if (q > 1) { C.limb([[K.x, K.y, K.z, 0.57], [F.x, F.y - 0.4, F.z, 0.45]]); continue; }
    C.limb([[K.x, K.y, K.z, 0.57], [kn2.x, kn2.y, kn2.z, 0.56], [calf.x, calf.y, calf.z - 0.1, 0.55], [F.x, F.y + 0.25, F.z, 0.34]]);
    C.set(BLACK, 0, shin); const fw = kn && F.z < K.z && F.y < 0.6 ? -1 : 1; if (q) C.box(F.x, F.y - 0.22, F.z + 0.35 * fw, 0.7, 0.5, 1.5); else C.limb([[F.x, F.y - 0.12, F.z - 0.35, 0.36], [F.x, F.y - 0.2, F.z + 0.5 * fw, 0.36], [F.x, F.y - 0.28, F.z + 1.0 * fw, 0.22]], 6);
  }
  C.cur.bone = null; top();
  // body: shirt of the coat, waistcoat showing in front, skirts with turned back corners, or a belted plaid
  C.set(0xffffff, 1, null);
  C.turned([[5.8, 1.28, 0.95, 0, 0.8], [6.5, 1.22, 0.92, 0, 0.9], [7.8, 1.5, 1.05, 0.02], [8.9, 1.62, 1.02, 0], [9.5, 1.25, 0.8, -0.02], [9.8, 0.55, 0.5, 0]]);
  if (bare) {
    C.set(0xffffff, 4); C.turned([[6.5, 1.3, 1.02, 0, 0.95], [5.6, 1.5, 1.25, 0, 1], [3.75, 1.85, 1.6, 0, 0.72]], q ? 8 : 16, 0, 0, 0.1);
    if (!q) { C.set(BLACK, 0); C.turned([[6.35, 1.36, 1.08], [6.7, 1.33, 1.04]], 10, 0, 0, 0, true); C.set(0x7a6a58, 0); C.ball(0, 5.55, 1.35, 0.42, 0.55, 0.22, 6, 4); }
    if (clan) { C.set(0xffffff, 4); C.limb([[1.0, 6.4, 1.05, 0.42], [0.2, 8.0, 1.2, 0.46], [-1.0, 9.5, 0.4, 0.44], [-0.9, 9.2, -0.75, 0.46], [0.5, 7.4, -1.2, 0.5], [1.0, 5.4, -1.15, 0.42]], q ? 4 : 6, 0.5); }
  } else {
    C.set(0xffffff, 1); const sk = spec.legs === "ride" ? 4.4 : 3.45; C.turned([[6.35, 1.24, 0.95, 0, 0.92], [5.4, 1.5, 1.2, -0.08, 0.95], [sk, 1.72, 1.5, -0.18, 0.72]], q ? 8 : 14, 0, 0, 0.05);
    if (!civil && q < 2) { C.set(0xffffff, 2); for (const s of [1, -1]) { C.box(0.95 * s, 4.45, 1.12, 0.75, 1.9, 0.1, -0.12, 0.3 * s, 0.16 * s); if (!q) C.box(0.8 * s, 4.4, -1.6, 0.8, 1.9, 0.1, 0.12, -0.2 * s, -0.12 * s); } }
    C.set(0xffffff, civil ? 3 : 3); if (q) C.box(0, 6.6, q > 1 ? 0.8 : 0.95, 0.95, 4.2, 0.4); else C.turned([[4.9, 0.72, 0.3, 0.98], [6.2, 0.62, 0.3, 0.8], [8.2, 0.58, 0.3, 0.92], [9.3, 0.34, 0.24, 0.7]], 8);
    if (!civil && !q) { C.set(0xffffff, 2); for (const s of [1, -1]) C.box(0.82 * s, 7.95, 0.94, 0.52, 2.7, 0.16, 0, 0.32 * s, -0.04 * s); C.set(GOLD, 0); for (const s of [1, -1]) for (let i = 0; i < 4; i++) C.box(0.98 * s, 6.95 + i * 0.62, 0.99, 0.13, 0.13, 0.12); }
  }
  // belts, cartridge box, neck stock
  if (off) { C.set(kind.french ? 0xe9e4d4 : 0x9c1f2c, 0); C.turned([[6.2, 1.34, 1.08], [6.75, 1.32, 1.05]], q ? 6 : 10, 0, 0, 0, true); if (!q) { C.set(GOLD, 0); C.box(0, 9.15, 0.93, 0.7, 0.4, 0.14); } }
  else if (q > 1) { C.set(civil || clan ? 0x5b4028 : BELT, 0); C.box(0, 7.8, 0.75, 0.45, 4.4, 0.75, 0, 0, 0.5); }
  else if (kind.belts !== false) { C.set(civil || clan ? 0x5b4028 : BELT, 0); C.limb([[1.3, 9.35, 0.35, 0.24], [0.55, 8.4, 1.12, 0.25], [-0.75, 6.8, 1.12, 0.25], [-1.35, 6.0, 0.2, 0.24], [-0.7, 6.9, -1.05, 0.24], [0.8, 8.8, -1.0, 0.24], [1.3, 9.35, -0.2, 0.24]], 4, 0.6); C.set(BLACK, 0); C.box(-1.3, 5.75, -0.6, 0.55, 0.95, 1.2, 0, 0.3, 0); }
  if (q < 2) { C.set(civil ? 0xb7a88c : clan ? 0xd8d0bd : BLACK, 0); C.turned([[9.5, 0.56, 0.56], [9.95, 0.5, 0.5]], q ? 5 : 8); }
  if (!q && !civil && !clan) { C.set(BLACK, 0); C.limb([[1.45, 6.3, -0.2, 0.17], [1.75, 3.5, -1.1, 0.12]], 5); }
  // the gun, sword or tool he is holding
  let B = null, M = null; const g = spec.gun; if (g && !spec.noGun) { const d = V(...g.to).normalize(); B = V(...g.B); M = B.clone().addScaledVector(d, g.len || GUNLEN); }
  const along = f => B.clone().lerp(M, f).add(V(0, -0.12, 0)), hand = (h, s) => typeof h === "number" && B ? along(h) : V(...(h || [1.75 * s, 5.6, 0.3])), HL = hand(spec.hL, 1), HR = hand(spec.hR, -1);
  for (const [s, H] of [[1, HL], [-1, HR]]) {
    const Sh = V(1.5 * s, 9.05, 0), E = ik(Sh, H, 2.25, 2.2, V(0.55 * s, -0.6, -0.6)), W = E.clone().lerp(H, 0.72), D = H.clone().sub(E).normalize(), E2 = H.clone().addScaledVector(D, 0.25);
    C.set(0xffffff, 1); if (q > 1) { C.limb([[Sh.x, Sh.y, Sh.z, 0.66], [E.x, E.y, E.z, 0.5], [H.x, H.y, H.z, 0.42]]); continue; }
    { const s1 = Sh.clone().lerp(E, 0.22); if (!q) C.ball(Sh.x - 0.08 * s, Sh.y - 0.1, Sh.z, 0.62, 0.62, 0.64, 8, 5); C.limb([[Sh.x - 0.1 * s, Sh.y - 0.02, Sh.z, 0.5], [s1.x, s1.y, s1.z, 0.63], [E.x, E.y, E.z, 0.5], [W.x, W.y, W.z, 0.44]], q ? 4 : 7); }
    if (!civil && !clan) { const w0 = E.clone().lerp(H, 0.42), w1 = E.clone().lerp(H, 0.86); C.set(0xffffff, 2); C.limb([[w0.x, w0.y, w0.z, 0.62], [w1.x, w1.y, w1.z, 0.58]], q ? 4 : 7); }
    C.set(SKIN, 0); if (q) C.box(H.x, H.y, H.z, 0.55, 0.55, 0.55); else C.limb([[W.x, W.y, W.z, 0.26], [H.x, H.y, H.z, 0.33], [E2.x, E2.y, E2.z, 0.2]], 6);
  }
  if (B) {
    const seg = (a, b, r0, r1, n) => { const A = B.clone().lerp(M, a), Z = B.clone().lerp(M, b); C.limb([[A.x, A.y, A.z, r0], [Z.x, Z.y, Z.z, r1]], n || (q ? 3 : 5)); };
    if (g.type === "spontoon") { C.set(WOOD, 0); seg(0, 1, 0.14, 0.12); C.set(STEEL, 0); seg(0.99, 1.14, 0.3, 0.02, 4); }
    else if (g.type === "sword") { C.set(BRASS, 0); seg(0, 0.12, 0.2, 0.26); C.set(STEEL, 0); seg(0.12, 1, 0.16, 0.04, 4); }
    else if (g.type === "broad") { C.set(0x7d858c, 0); const p = along(0.05); C.ball(p.x, p.y, p.z, 0.45, 0.5, 0.5, 7, 4); C.set(0xd0d6dc, 0); seg(0.1, 1, 0.2, 0.06, 4); }
    else if (g.type === "rammer") { C.set(WOOD, 0); seg(0, 1, 0.14, 0.14); C.set(0x8d8472, 0); seg(0.92, 1.03, 0.42, 0.42, 6); }
    else if (g.type === "linstock") { C.set(WOOD, 0); seg(0, 1, 0.12, 0.1); C.set(0xff8a3a, 0); seg(0.97, 1.03, 0.16, 0.1); }
    else {
      const Du = M.clone().sub(B).normalize(), dn = V(0, -1, 0).addScaledVector(Du, Du.y).normalize(); if (dn.lengthSq() < 0.5) dn.set(0, 0, -1);
      C.set(WOOD, 0); if (q) { seg(0, 0.88, 0.28, 0.18); C.set(STEEL, 0); seg(0.85, 1.25, 0.12, 0.05, 3); }
      else { const b0 = B.clone().addScaledVector(dn, 0.55), b1 = B.clone().lerp(M, 0.13).addScaledVector(dn, 0.28), b2 = B.clone().lerp(M, 0.25); C.limb([[b0.x, b0.y, b0.z, 0.42], [b1.x, b1.y, b1.z, 0.26], [b2.x, b2.y, b2.z, 0.25]], 6); seg(0.24, 0.9, 0.24, 0.17); C.set(STEEL, 0); const up = dn.clone().multiplyScalar(-0.14), a = B.clone().lerp(M, 0.27).add(up), z = M.clone().add(up); C.limb([[a.x, a.y, a.z, 0.13], [z.x, z.y, z.z, 0.1]], 5); C.set(BRASS, 0); for (const f of [0.45, 0.62, 0.8]) seg(f, f + 0.012, 0.21, 0.21); C.set(0x8f969c, 0); const l = B.clone().lerp(M, 0.25); C.box(l.x - 0.18, l.y, l.z, 0.12, 0.4, 0.6);
        if (g.bayonet !== false) { C.set(0xccd3da, 0); const s = V(0, 0, 0).crossVectors(Du, dn).multiplyScalar(0.2), e = M.clone().add(s), t = e.clone().addScaledVector(Du, 2.6); C.limb([[M.x, M.y, M.z, 0.15], [e.x, e.y, e.z, 0.1], [t.x, t.y, t.z, 0.02]], 4); } }
    }
  }
  if (spec.ram && !q) { C.set(STEEL, 0); C.limb(spec.ram.map(r => [...r, 0.07]), 4); }
  if (spec.targe) { const H = HL, X0 = C.X.clone(); C.X = X0.clone().multiply(new T3.Matrix4().makeTranslation(H.x + 0.1, H.y + 0.1, H.z + 0.45)).multiply(new T3.Matrix4().makeRotationX(Math.PI / 2 - 0.15)); C.set(0x5e3c20, 0); C.turned([[0, 1.6, 1.6], [0.2, 1.5, 1.5], [0.32, 0.4, 0.4]], q ? 7 : 14); C.set(BRASS, 0); C.turned([[0.3, 0.4, 0.4], [0.55, 0.05, 0.05]], 6); C.X = X0; }
  if (spec.drum) { const X0 = C.X.clone(); C.X = X0.clone().multiply(new T3.Matrix4().makeTranslation(0.5, 5.7, 1.95)).multiply(new T3.Matrix4().makeRotationZ(0.22)); C.set(BRASS, 0); C.turned([[-1.0, 1.08, 1.08], [-0.8, 1.08, 1.08]], 12); C.set(0xffffff, 2); C.turned([[-0.8, 1.02, 1.02], [0.7, 1.02, 1.02]], 12); C.set(BRASS, 0); C.turned([[0.7, 1.08, 1.08], [0.9, 1.08, 1.08]], 12); C.set(0xe9e2cf, 0); C.turned([[0.9, 0.95, 0.95], [0.94, 0.95, 0.95]], 12); C.X = X0; }
  if (spec.pipes) { C.set(0x7a2f2a, 0); C.ball(0.95, 7.4, 1.0, 0.75, 0.95, 0.6, 7, 5); C.set(0x2a1c12, 0); for (const k of [0, 1, 2]) C.limb([[1.2, 8.0, 0.6, 0.12], [1.9 + k * 0.5, 12.2 - k * 0.3, -0.7 - k * 0.3, 0.16]], 5); C.limb([[0.6, 7.6, 1.6, 0.1], [0.0, 5.4, 2.2, 0.16]], 5); }
  // head, hair and hat
  const hd = spec.head || [0, 0, 0, 0, 0]; C.X = C.X.clone().multiply(new T3.Matrix4().makeTranslation(hd[0], 10.55 + hd[1], 0.08 + hd[2])).multiply(new T3.Matrix4().makeRotationFromEuler(new T3.Euler(hd[3], hd[4], 0, "YXZ")));
  C.set(SKIN, 0); if (q) C.ball(0, 0, 0.02, 0.66, 0.88, 0.72, 6, 4); else {
    C.turned([[-0.95, 0.3, 0.32, 0.18], [-0.78, 0.46, 0.5, 0.16], [-0.4, 0.62, 0.68, 0.06], [0.1, 0.68, 0.74, 0], [0.55, 0.64, 0.7, -0.03], [0.85, 0.4, 0.45, -0.05]], 12);
    C.limb([[0, 0.18, 0.68, 0.09], [0, -0.14, 0.86, 0.14]], 5); C.set(0xb06d58, 0); C.box(0, -0.46, 0.7, 0.36, 0.07, 0.08); C.set(0xf2ece0, 0); for (const s of [1, -1]) C.box(0.26 * s, 0.14, 0.69, 0.2, 0.11, 0.06, 0, 0.3 * s, 0); C.set(0x2a2420, 0); for (const s of [1, -1]) { C.box(0.26 * s, 0.14, 0.72, 0.09, 0.11, 0.05); C.box(0.27 * s, 0.3, 0.7, 0.3, 0.06, 0.08, 0, 0.3 * s, 0.1 * s); } C.set(0xc98d74, 0); for (const s of [1, -1]) C.ball(0.68 * s, 0.0, 0.0, 0.1, 0.2, 0.14, 5, 3);
  }
  const hair = off || kind.french ? 0xcdc6b8 : 0x4a3220; C.set(hair, 0); if (q > 1) {} else if (q) C.box(0, 0.1, -0.55, 1.1, 1.0, 0.5); else { C.turned([[-0.5, 0.62, 0.42, -0.36], [0.1, 0.74, 0.56, -0.24], [0.6, 0.72, 0.62, -0.14], [0.8, 0.55, 0.5, -0.1]], 10); if (!clan && !civil) C.limb([[0, -0.3, -0.75, 0.2], [0, -1.5, -0.95, 0.1]], 5); for (const s of [1, -1]) C.ball(0.7 * s, -0.05, -0.12, 0.13, 0.22, 0.26, 5, 3); }
  hat(C, kind.hat, off, kind);
  C.X = base;
}
function hat(C, h, off, kind) {
  const q = C.q;
  if (h === "none") { C.set(0x1b1512, 0); C.turned([[0.45, 0.7, 0.75], [0.9, 0.45, 0.5]], 7); C.set(0xd9d2c2, 0); C.limb([[0, 0.7, -0.5, 0.08], [0.25, 2.0, -0.9, 0.14], [0.3, 2.3, -0.9, 0.02]], 4); C.set(0x9c2f26, 0); C.limb([[-0.1, 0.7, -0.5, 0.06], [-0.35, 1.8, -0.9, 0.12], [-0.4, 2.0, -0.95, 0.02]], 4); return; }
  if (h === "mitre") { C.set(0xffffff, 2); C.turned([[0.35, 0.8, 0.82], [0.75, 0.78, 0.78], [1.7, 0.6, 0.5, 0.08], [2.5, 0.3, 0.2, 0.18], [2.8, 0.05, 0.05, 0.2]], q ? 6 : 10); C.set(0x9c1f2c, 0); C.box(0, 0.72, 0.8, 1.05, 0.6, 0.12); C.set(0xe9e2cf, 0); C.box(0, 1.55, 0.6, 0.45, 0.6, 0.1, -0.2, 0, 0); C.ball(0, 2.85, 0.2, 0.17, 0.17, 0.17, 5, 3); return; }
  if (h === "bonnet") { C.set(0x25344f, 0); C.turned([[0.4, 0.74, 0.78], [0.6, 1.05, 1.08], [0.85, 1.0, 1.02], [1.0, 0.4, 0.4]], q ? 7 : 12, 0.1, -0.05); C.set(0xa8302c, 0); C.ball(0.1, 1.05, -0.05, 0.16, 0.13, 0.16, 5, 3); C.set(off ? 0xe9e2cf : 0xe8e4da, 0); C.box(0.75, 0.72, 0.55, 0.36, 0.36, 0.12, 0, 0.8, 0.7); return; }
  if (h === "toque") { C.set(0xa33a30, 0); C.turned([[0.35, 0.74, 0.8], [0.7, 0.74, 0.78], [1.15, 0.55, 0.6, -0.05], [1.5, 0.25, 0.3, -0.25], [1.55, 0.05, 0.05, -0.5]], q ? 6 : 10); C.set(0xd9d2c2, 0); C.turned([[0.3, 0.78, 0.84], [0.52, 0.78, 0.84]], q ? 6 : 10); return; }
  if (h === "cap") { C.set(0x1b1714, 0); C.turned([[0.35, 0.74, 0.8], [1.1, 0.66, 0.72], [1.3, 0.3, 0.3]], q ? 6 : 10); C.box(0, 0.75, 0.82, 0.85, 0.75, 0.1); return; }
  // the three-cornered hat, laced along the edge
  const lace = kind.french || off ? 0xd8ac45 : 0xe9e4d6; C.set(0x191512, 0); C.turned([[0.42, 0.76, 0.8, -0.03], [1.0, 0.68, 0.7, -0.03], [1.18, 0.35, 0.35, -0.03]], q ? 6 : 10);
  const P = [V(0, 0.55, 1.45), V(1.38, 0.62, -0.72), V(-1.38, 0.62, -0.72)], mid = (a, b, r, y) => { const m = a.clone().add(b).multiplyScalar(0.5); const l = Math.hypot(m.x, m.z); return V(m.x / l * r, y, m.z / l * r); };
  for (let i = 0; i < 3; i++) { const a = P[i], b = P[(i + 1) % 3], m = mid(a, b, 0.86, 1.28), n = V(m.x, 0.25, m.z).normalize(), lo = mid(a, b, 0.72, 0.42), inn = n.clone().negate(); C.set(0x211c18, 0); C.tri(a, b, m, n, n, n); C.tri(b, a, m, inn, inn, inn); C.tri(b, a, lo, V(0, -1, 0), V(0, -1, 0), V(0, -1, 0)); C.set(lace, 0); if (!q) { C.limb([[a.x, a.y, a.z, 0.055], [m.x, m.y, m.z, 0.06], [b.x, b.y, b.z, 0.055]], 4); } }
  if (!q) { C.set(kind.french ? 0xf1ede2 : 0x14110f, 0); C.box(0.62, 1.1, 0.62, 0.36, 0.36, 0.1, 0, 0.7, 0.7); }
}
function sculptHorse(C, legs) {
  C.X = null; const q = C.q, n = q ? 5 : 9; C.set(0xffffff, 3, null);
  C.limb([[0, 8.0, -4.6, 0.7], [0, 8.2, -4.0, 1.55], [0, 7.9, -2.2, 1.7], [0, 7.7, 0, 1.6], [0, 7.8, 2.2, 1.65], [0, 8.3, 3.6, 1.35], [0, 8.6, 4.2, 0.6]], n);
  C.limb([[0, 8.5, 3.1, 1.25], [0, 10.3, 4.4, 0.95], [0, 12.0, 5.3, 0.72], [0, 12.6, 5.6, 0.55]], n);
  C.limb([[0, 12.9, 5.2, 0.45], [0, 12.5, 5.9, 0.62], [0, 11.5, 7.0, 0.46], [0, 10.8, 7.8, 0.38], [0, 10.6, 8.0, 0.2]], n); if (!q) { for (const s of [1, -1]) C.limb([[0.3 * s, 13.0, 5.3, 0.16], [0.35 * s, 13.7, 5.3, 0.03]], 4); C.set(0x120d0a, 0); for (const s of [1, -1]) C.ball(0.5 * s, 12.35, 6.2, 0.1, 0.13, 0.13, 5, 3); }
  C.set(0x15100c, 0); C.limb([[0, 13.2, 5.0, 0.12], [0, 12.4, 4.5, 0.4], [0, 10.8, 3.4, 0.45], [0, 9.6, 2.5, 0.2]], q ? 4 : 5, 1); C.limb([[0, 8.9, -4.8, 0.3], [0, 7.6, -5.8, 0.48], [0, 4.6, -6.1, 0.2]], q ? 4 : 6);
  for (const [s, z, ph] of [[1, 3.0, 0], [-1, 3.0, 0.7], [1, -3.4, Math.PI], [-1, -3.4, Math.PI + 0.7]]) {
    const b = legs ? { hy: 7, hz: z, ky: 3.7, ph } : null, sh = b && Object.assign({ shin: 1 }, b), x = 0.85 * s, bk = z < 0 ? -0.45 : 0; C.set(0xffffff, 3, b); C.limb([[x, 7.6, z, 0.95], [x, 5.6, z + bk * 0.4, 0.62], [x, 3.7, z + bk, 0.38]], q ? 4 : 7); C.set(0x1a130e, 3, sh); C.cur.col = 0xaaaaaa; C.limb([[x, 3.7, z + bk, 0.4], [x, 1.2, z + bk * 0.3, 0.27], [x, 0.6, z + 0.15, 0.32]], q ? 4 : 6); C.set(0x17110d, 0, sh); C.limb([[x, 0.65, z + 0.15, 0.36], [x, 0.05, z + 0.3, 0.45]], q ? 4 : 6);
  }
  C.set(0xffffff, 1, null); C.turned([[7.2, 1.78, 2.6, -0.4], [9.0, 1.5, 2.4, -0.4], [9.55, 0.7, 2.1, -0.4]], q ? 6 : 12); C.set(GOLD, 0); if (!q) C.turned([[7.1, 1.8, 2.64, -0.4], [7.4, 1.8, 2.64, -0.4]], 12, 0, 0, 0, true); C.set(0x3f2716, 0); C.turned([[9.2, 0.9, 1.4], [9.75, 0.75, 1.25]], q ? 5 : 8); if (!q) { C.limb([[0.42, 11.2, 7.3, 0.07], [0.7, 10.4, 4.6, 0.07], [0.4, 10.6, 2.2, 0.07]], 4); C.limb([[-0.42, 11.2, 7.3, 0.07], [-0.7, 10.4, 4.6, 0.07], [-0.4, 10.6, 2.2, 0.07]], 4); C.limb([[0, 9.0, 4.2, 0.09], [1.4, 8.0, 3.4, 0.09]], 4); }
}
function sculptGun(C) {
  C.X = null; C.cur.bone = null; const q = C.q, w = 0x5f6d72; C.set(w, 0);
  for (const s of [1, -1]) {
    const x = 3.9 * s; C.set(0x4b4038, 0); const n = q ? 10 : 18, r = 3.7, pts = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pts.push([x, 3.8 + Math.cos(a) * r, Math.sin(a) * r, 0.3]); } C.limb(pts, 4); C.set(0x6b5a48, 0); for (let i = 0; i < (q ? 4 : 10); i++) { const a = i / (q ? 4 : 10) * Math.PI * 2; C.limb([[x, 3.8, 0, 0.2], [x, 3.8 + Math.cos(a) * (r - 0.1), Math.sin(a) * (r - 0.1), 0.15]], 4); } C.set(0x3a322c, 0); C.limb([[x - 0.45 * s, 3.8, 0, 0.55], [x + 0.6 * s, 3.8, 0, 0.45]], 7);
    C.set(w, 0); C.limb([[1.35 * s, 5.0, 2.2, 0.55], [1.3 * s, 4.7, -0.5, 0.6], [0.9 * s, 2.4, -6, 0.5], [0.5 * s, 0.6, -10.5, 0.45]], 4, 1.3);
  }
  C.set(0x3a322c, 0); C.limb([[-3.7, 3.8, 0, 0.35], [3.7, 3.8, 0, 0.35]], 6); C.set(w, 0); C.box(0, 0.75, -10.2, 1.6, 0.6, 1.4); C.box(0, 3.9, -2.4, 2.2, 0.4, 1.2);
  C.set(0xa67c35, 0); C.limb([[0, 5.75, -4.0, 0.28], [0, 5.75, -3.6, 0.45], [0, 5.75, -3.2, 0.95], [0, 5.8, 0, 0.9], [0, 5.95, 3.4, 0.72], [0, 6.1, 6.4, 0.6], [0, 6.12, 6.7, 0.8], [0, 6.14, 7.1, 0.74]], q ? 6 : 12); C.set(0x1b1613, 0); C.limb([[0, 6.14, 7.05, 0.45], [0, 6.14, 7.16, 0.45]], 8); C.set(0xa67c35, 0); C.limb([[-1.4, 5.6, 0.3, 0.28], [1.4, 5.6, 0.3, 0.28]], 6); for (const z of [-2.6, 0.9, 3.6]) C.limb([[0, 5.77 + z * 0.03, z, 0.98 - z * 0.04], [0, 5.77 + z * 0.03, z + 0.28, 0.98 - z * 0.04]], q ? 6 : 12);
}

// ---------- shader: colour slots and swinging legs ----------
const HEAD = "attribute float aSlot;attribute vec4 aBone;attribute vec2 aW;attribute vec3 iCoat;attribute vec3 iFace;attribute vec3 iLeg;attribute vec3 iPlaid;attribute vec4 iAnim;\n" +
  "vec3 mbRot(vec3 p,float hy,float hz,float a){float c=cos(a),s=sin(a);p.y-=hy;p.z-=hz;p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);p.y+=hy;p.z+=hz;return p;}\n" +
  "vec3 mbPose(vec3 p){float ph=iAnim.x+aBone.w;float a=-iAnim.y*sin(ph)*aW.x;float k=iAnim.y*aW.y*(0.25+max(0.0,cos(ph))*1.5);if(aW.y>0.5)p=mbRot(p,aBone.z,aBone.y,k);if(aW.x>0.5)p=mbRot(p,aBone.x,aBone.y,a);p.y+=abs(cos(iAnim.x))*iAnim.y*0.06;return p;}\n";
function patch(m, colour) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = HEAD + sh.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = mbPose(position);");
    if (colour) sh.vertexShader = sh.vertexShader.replace("#include <color_vertex>", "vColor=color;if(aSlot>3.5)vColor*=iPlaid*(0.78+0.44*step(0.5,fract(position.x*5.5+position.z*3.0)));else if(aSlot>2.5)vColor*=iLeg;else if(aSlot>1.5)vColor*=iFace;else if(aSlot>0.5)vColor*=iCoat;else if(color.r>0.8&&color.g>0.55&&color.g<0.7)vColor*=0.86+0.2*fract(iAnim.z*7.3);vColor*=0.93+0.12*fract(iAnim.z*3.7);");
  }; return m;
}
const MAT = patch(new T3.MeshLambertMaterial({ vertexColors: true, side: T3.DoubleSide }), true), DMAT = patch(new T3.MeshDepthMaterial({ depthPacking: T3.RGBADepthPacking, side: T3.DoubleSide }), false);
const _c = new T3.Color(), CC = {}; const rgb = h => CC[h] || (CC[h] = (_c.setHex(h), [_c.r, _c.g, _c.b]));
const _m = new T3.Matrix4();

class Pool { // everyone in the same pose and kit, drawn together
  constructor(scene, geo, n, shadow) { this.scene = scene; this.geo = geo; this.shadow = shadow; this.alloc(n); this.n = 0; }
  alloc(n) {
    const old = this.mesh, g = new T3.BufferGeometry(); for (const k in this.geo.attributes) g.setAttribute(k, this.geo.attributes[k]);
    const A = {}; for (const [k, s] of [["iCoat", 3], ["iFace", 3], ["iLeg", 3], ["iPlaid", 3], ["iAnim", 4]]) { const a = new T3.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(T3.DynamicDrawUsage); if (this.A) a.array.set(this.A[k].array); g.setAttribute(k, a); A[k] = a; }
    const m = new T3.InstancedMesh(g, MAT, n); m.instanceMatrix.setUsage(T3.DynamicDrawUsage); if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); this.scene.remove(old); old.geometry.dispose(); old.dispose && old.dispose(); }
    m.customDepthMaterial = DMAT; m.castShadow = this.shadow; m.receiveShadow = !!this.shadow; m.frustumCulled = false; m.count = 0; this.scene.add(m); this.mesh = m; this.A = A; this.cap = n;
  }
  add(col, ph, amp, seed) { if (this.n >= this.cap) this.alloc(this.cap * 2); const i = this.n++, A = this.A; for (const [k, c] of [["iCoat", col.coat], ["iFace", col.face], ["iLeg", col.legs], ["iPlaid", col.plaid || col.face]]) { const v = rgb(c || 0xffffff), a = A[k].array; a[i * 3] = v[0]; a[i * 3 + 1] = v[1]; a[i * 3 + 2] = v[2]; } const a = A.iAnim.array; a[i * 4] = ph; a[i * 4 + 1] = amp; a[i * 4 + 2] = seed; return i; }
  flush() { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (!this.n) return; m.instanceMatrix.updateRange.count = this.n * 16; m.instanceMatrix.needsUpdate = true; for (const k in this.A) { const a = this.A[k]; a.updateRange.count = this.n * a.itemSize; a.needsUpdate = true; } }
}
const GEO = {};
function geometry(kind, pose, lod) {
  const id = [kind.fit, kind.hat, kind.french ? 1 : 0, kind.boots ? 1 : 0, pose, lod].join("|"); if (GEO[id]) return [id, GEO[id]]; const C = new Clay(lod);
  if (pose === "cannon") sculptGun(C); else if (pose === "horse") sculptHorse(C, true);
  else if (pose.indexOf("ride") === 0) { sculptHorse(C, true); C.X = new T3.Matrix4().makeTranslation(0, 3.7, -0.3); const k = Object.assign({}, kind, { boots: true, fit: "rider" }); sculptMan(C, POSES[pose], k, kind.off); recolourRider(C); }
  else sculptMan(C, POSES[pose] || POSES.stand, kind, pose.indexOf("officer") === 0 || pose === "ensign");
  return [id, GEO[id] = C.geometry()];
}
// a rider's breeches are buff, because the third colour slot is his horse
function recolourRider(C) { /* legs use slot 3; the man's own were added after the horse, so retint them */ const b = new T3.Color(0xcdbd95); for (let i = C.horseEnd || 0; i < C.s.length; i++) if (C.s[i] === 3 && C.w[i * 2] === 0 && C.rider) { C.s[i] = 0; C.c[i * 3] = b.r; C.c[i * 3 + 1] = b.g; C.c[i * 3 + 2] = b.b; } }
const _hs = sculptHorse; sculptHorse = function (C, l) { _hs(C, l); C.horseEnd = C.s.length; C.rider = true; };

class Army {
  constructor(scene, o) { this.scene = scene; this.pools = {}; this.dead = {}; this.lod = (o && o.lod) || 45; this.shadow = !(o && o.shadow === false); this.cam = V(0, 0, 0); this.deadN = 0; this.deadMax = (o && o.deadMax) || 1400; }
  begin(cam) { this.cam.copy(cam); this.l0 = this.lod * this.lod; this.l1 = this.l0 * 7; for (const k in this.pools) this.pools[k].n = 0; }
  pool(set, kind, pose, lod) { const kk = kind._k || (kind._k = [kind.fit, kind.hat, kind.french ? 1 : 0, kind.boots ? 1 : 0].join("|")), id = kk + "|" + pose + "|" + lod; return set[id] || (set[id] = new Pool(this.scene, geometry(kind, pose, lod)[1], lod ? 128 : 32, set === this.pools ? this.shadow : false)); }
  man(x, y, z, yaw, kind, pose, col, ph, amp, seed, scale) {
    const c = this.cam, d2 = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2, P = this.pool(this.pools, kind, pose, d2 < this.l0 ? 0 : d2 < this.l1 ? 1 : 2), i = P.add(col, ph, amp, seed), s = scale || 1, a = P.mesh.instanceMatrix.array, o = i * 16, co = Math.cos(yaw) * s, si = Math.sin(yaw) * s;
    a[o] = co; a[o + 1] = 0; a[o + 2] = -si; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = s; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = si; a[o + 9] = 0; a[o + 10] = co; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  }
  manM(m, kind, pose, col, seed) { const c = this.cam, e = m.elements, d2 = (e[12] - c.x) ** 2 + (e[13] - c.y) ** 2 + (e[14] - c.z) ** 2, P = this.pool(this.pools, kind, pose, d2 < this.l0 ? 0 : d2 < this.l1 ? 1 : 2), i = P.add(col, 0, 0, seed); m.toArray(P.mesh.instanceMatrix.array, i * 16); }
  bury(m, kind, pose, col, seed) { // he stays where he fell
    const P = this.pool(this.dead, kind, pose, 1); if (this.deadN >= this.deadMax) return; this.deadN++; const i = P.add(col, 0, 0, seed); m.toArray(P.mesh.instanceMatrix.array, i * 16); P.dirty = true; }
  end() { for (const k in this.pools) this.pools[k].flush(); for (const k in this.dead) if (this.dead[k].dirty) { this.dead[k].flush(); this.dead[k].dirty = false; } }
  clear() { for (const k in this.dead) { this.dead[k].n = 0; this.dead[k].flush(); } this.deadN = 0; }
  shadows(on) { this.shadow = on; for (const k in this.pools) { this.pools[k].shadow = on; this.pools[k].mesh.castShadow = on; } }
}

// ---------- colours: silk flags that ripple ----------
const hx = n => "#" + n.toString(16).padStart(6, "0");
function flagTexture(kind, face, coat) {
  const c = document.createElement("canvas"); c.width = 192; c.height = 128; const g = c.getContext("2d"), W = 192, H = 128;
  const cross = (col, w) => { g.fillStyle = col; g.fillRect(0, H / 2 - w / 2, W, w); g.fillRect(W / 2 - w / 2, 0, w, H); }, salt = (col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, H); g.moveTo(W, 0); g.lineTo(0, H); g.stroke(); };
  if (kind === "union") { // the regiment's own colour: its facing colour with the first Union flag in the corner
    const plain = face === 0x24357a || face === 0xa01c26 || face === coat; if (plain) { g.fillStyle = "#23408c"; g.fillRect(0, 0, W, H); salt("#f3efe4", 22); cross("#f3efe4", 34); cross("#b5202c", 20); g.fillStyle = "#d8ac45"; g.beginPath(); g.arc(W / 2, H / 2, 13, 0, 7); g.fill(); } else { g.fillStyle = hx(face); g.fillRect(0, 0, W, H); g.save(); g.beginPath(); g.rect(0, 0, 78, 52); g.clip(); g.fillStyle = "#23408c"; g.fillRect(0, 0, 78, 52); g.strokeStyle = "#f3efe4"; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(78, 52); g.moveTo(78, 0); g.lineTo(0, 52); g.stroke(); g.fillStyle = "#f3efe4"; g.fillRect(0, 19, 78, 14); g.fillRect(32, 0, 14, 52); g.fillStyle = "#b5202c"; g.fillRect(0, 22, 78, 8); g.fillRect(35, 0, 8, 52); g.restore(); g.strokeStyle = "#d8ac45"; g.lineWidth = 5; g.beginPath(); g.arc(124, 74, 20, 0, 7); g.stroke(); }
  } else if (kind === "france" || kind === "irish") { const q = coat === 0xe4dfd0 ? face : coat, r = kind === "irish" ? 0x2f6a3f : face; g.fillStyle = hx(q === 0xe4dfd0 ? 0x24357a : q); g.fillRect(0, 0, W, H); g.fillStyle = hx(r === 0xe4dfd0 ? 0xb3202a : r === q ? 0xd8ac45 : r); g.fillRect(0, 0, W / 2, H / 2); g.fillRect(W / 2, H / 2, W / 2, H / 2); cross("#f3efe4", 30); g.fillStyle = "#d8ac45"; for (const [x, y] of [[96, 20], [96, 108], [30, 64], [162, 64], [96, 64]]) { g.beginPath(); g.ellipse(x, y, 4, 8, 0, 0, 7); g.fill(); g.fillRect(x - 7, y + 2, 14, 3); } }
  else if (kind === "hanover") { g.fillStyle = "#b5202c"; g.fillRect(0, 0, W, H); g.fillStyle = "#f3efe4"; g.beginPath(); g.ellipse(96, 66, 34, 18, 0, 0, 7); g.fill(); g.fillRect(70, 70, 8, 26); g.fillRect(112, 70, 8, 26); g.fillRect(118, 42, 12, 24); }
  else if (kind === "dutch") { [["#d0702c", 0], ["#f3efe4", 1], ["#2b4d96", 2]].forEach(([c, i]) => { g.fillStyle = c; g.fillRect(0, i * H / 3, W, H / 3 + 1); }); }
  else if (kind === "austria") { g.fillStyle = "#e3bf4a"; g.fillRect(0, 0, W, H); g.fillStyle = "#1d1a18"; g.beginPath(); g.ellipse(W / 2, H * 0.52, W * 0.09, H * 0.24, 0, 0, 7); g.fill(); for (const q of [-1, 1]) { g.beginPath(); g.moveTo(W / 2, H * 0.4); g.quadraticCurveTo(W / 2 + q * W * 0.2, H * 0.12, W / 2 + q * W * 0.27, H * 0.34); g.quadraticCurveTo(W / 2 + q * W * 0.24, H * 0.7, W / 2, H * 0.62); g.fill(); g.beginPath(); g.arc(W / 2 + q * W * 0.05, H * 0.24, H * 0.065, 0, 7); g.fill(); } g.strokeStyle = "#b5202c"; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8); }
  else if (kind === "standard") { g.fillStyle = "#a81c2b"; g.fillRect(0, 0, W, H); g.fillStyle = "#f3efe4"; g.fillRect(58, 36, 76, 56); }
  else if (kind === "appin") { g.fillStyle = "#23408c"; g.fillRect(0, 0, W, H); salt("#d9b23c", 24); }
  else { g.fillStyle = hx(face === 0x24357a ? 0x23408c : face); g.fillRect(0, 0, W, H); salt("#f3efe4", 22); }
  g.strokeStyle = "rgba(216,172,69,.9)"; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4); const l = g.createLinearGradient(0, 0, W, 0); for (let i = 0; i <= 8; i++) l.addColorStop(i / 8, i % 2 ? "rgba(0,0,0,.13)" : "rgba(255,255,255,.08)"); g.fillStyle = l; g.fillRect(0, 0, W, H);
  const t = new T3.CanvasTexture(c); t.anisotropy = 4; return t;
}
const wind = { value: 0 };
class Flag {
  constructor(scene, kind, face, coat, cav) {
    const g = new T3.Group(), pole = new T3.Mesh(new T3.CylinderGeometry(0.022, 0.028, 3.1, 6), new T3.MeshLambertMaterial({ color: 0x4a2f18 })); pole.position.y = 1.55; g.add(pole); const tip = new T3.Mesh(new T3.ConeGeometry(0.06, 0.22, 6), new T3.MeshLambertMaterial({ color: 0xd8ac45 })); tip.position.y = 3.2; g.add(tip);
    const w = cav ? 0.8 : 1.65, h = cav ? 0.65 : 1.25, geo = new T3.PlaneGeometry(w, h, 12, 4); geo.translate(w / 2, 0, 0); this.tex = flagTexture(kind, face, coat);
    const m = new T3.MeshLambertMaterial({ map: this.tex, side: T3.DoubleSide }), seed = Math.random() * 9; m.onBeforeCompile = sh => { sh.uniforms.uT = wind; sh.vertexShader = "uniform float uT;\n" + sh.vertexShader.replace("#include <begin_vertex>", "float fx=position.x/" + w.toFixed(2) + ";float fw=sin(uT*5.0+" + seed.toFixed(2) + "-fx*7.0+position.y*1.5);vec3 transformed=vec3(position.x*0.96,position.y-fx*fx*0.12+fw*0.03*fx,fw*0.2*fx);"); }; m.customProgramCacheKey = () => "flag" + w + seed;
    const f = new T3.Mesh(geo, m); f.position.set(0.02, 3.05 - h / 2, 0); f.castShadow = true; g.add(f); g.visible = false; scene.add(g); this.g = g; this.cloth = f;
  }
  at(x, y, z, yaw) { this.g.visible = true; this.g.position.set(x, y, z); this.g.rotation.y = yaw; }
}
root.MusketArmy = { Army, Flag, POSES, wind, flagTexture, MAT, SCALE: S, count: () => Object.keys(GEO).length, tris: () => Object.entries(GEO).map(([k, g]) => k + " " + g.attributes.position.count / 3) };
})(window);
