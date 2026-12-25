/* The flying machines of the two 1962 bomber games (alert-force.html and
   v-force.html). Ed, 24/12/2026: "make all these games much better in every way".
   Everything that flies is built here: lofted bodies, real aerofoils with open
   engine intakes, control surfaces that move with the stick, and one painted
   skin per aeroplane (panels, rivets, markings, grime) drawn on a canvas.
   Usage: var AIR = BomberAircraft({...}). Sizes are metres, noses point to -Z. */
(function () {
"use strict";
window.BomberAircraft = function (X) {
var THREE = window.THREE, W = X.W, S = X.S, TAU = Math.PI * 2, D2R = Math.PI / 180;
var HI = S.gfx > 0, LITE = !HI || X.touch, V = new THREE.Vector3(), V2 = new THREE.Vector3(), M4 = new THREE.Matrix4(), TMP = new THREE.Object3D(), COL = new THREE.Color();
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function sm(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
var seed = 1; function R() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }      // our own dice, so the missions' dice are left alone
function rr(a, b) { return a + R() * (b - a); }
function canvas(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

/* ================= parts bin: everything of one material becomes one mesh ================= */
function Bag() { this.k = {}; }
Bag.prototype.add = function (key, geo, o) {
  o = o || {}; TMP.position.set(o.x || 0, o.y || 0, o.z || 0); TMP.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, o.ord || "XYZ"); var s = o.s || 1; if (s.length) TMP.scale.set(s[0], s[1], s[2]); else TMP.scale.set(s, s, s); TMP.updateMatrix();
  var g = geo.clone(); g.applyMatrix4(TMP.matrix); if (o.m) g.applyMatrix4(o.m);
  var flip = (TMP.matrix.determinant() < 0) !== !!(o.m && o.m.determinant() < 0), n = g.attributes.position.count, i;
  if (!g.index) { var ix = []; for (i = 0; i < n; i++) ix.push(i); g.setIndex(ix); }
  if (flip) { var a = g.index.array; for (i = 0; i < a.length; i += 3) { var t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } }
  if (!g.attributes.color) { COL.setHex(o.c == null ? 0xffffff : o.c); var c = new Float32Array(n * 3); for (i = 0; i < n; i++) { c[i * 3] = COL.r; c[i * 3 + 1] = COL.g; c[i * 3 + 2] = COL.b; } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); }
  else if (o.c != null) { COL.setHex(o.c); var q = g.attributes.color.array; for (i = 0; i < n; i++) { q[i * 3] *= COL.r; q[i * 3 + 1] *= COL.g; q[i * 3 + 2] *= COL.b; } }
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  (this.k[key] = this.k[key] || []).push(g); return this;
};
Bag.prototype.build = function (mats, par) {
  for (var key in this.k) { var L = this.k[key], n = 0, m = 0, i, j; for (i = 0; i < L.length; i++) { n += L[i].attributes.position.count; m += L[i].index.count; }
    var p = new Float32Array(n * 3), q = new Float32Array(n * 3), c = new Float32Array(n * 3), u = new Float32Array(n * 2), ix = n > 65535 ? new Uint32Array(m) : new Uint16Array(m), a = 0, b = 0;
    for (i = 0; i < L.length; i++) { var g = L[i], G = g.attributes; p.set(G.position.array, a * 3); q.set(G.normal.array, a * 3); c.set(G.color.array, a * 3); u.set(G.uv.array, a * 2); var I = g.index.array; for (j = 0; j < I.length; j++) ix[b + j] = I[j] + a; a += G.position.count; b += I.length; }
    var o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.BufferAttribute(p, 3)); o.setAttribute("normal", new THREE.BufferAttribute(q, 3)); o.setAttribute("color", new THREE.BufferAttribute(c, 3)); o.setAttribute("uv", new THREE.BufferAttribute(u, 2)); o.setIndex(new THREE.BufferAttribute(ix, 1));
    par.add(new THREE.Mesh(o, mats[key])); }
  return par;
};
// simple shapes. lathe: [[z, radius], ...] nose first; tube: along Z from z0 to z1; rod: between two points
function lathe(prof, seg) { var g = new THREE.LatheGeometry(prof.map(function (p) { return new THREE.Vector2(p[1], p[0]); }), seg || (LITE ? 12 : 20)); g.rotateX(Math.PI / 2); return g; }
function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
function rod(a, b, r0, r1, seg) { var A = new THREE.Vector3(a[0], a[1], a[2]), B = new THREE.Vector3(b[0], b[1], b[2]), g = new THREE.CylinderGeometry(r1 == null ? r0 : r1, r0, A.distanceTo(B), seg || (LITE ? 6 : 10)); var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q)); A.add(B).multiplyScalar(0.5); g.translate(A.x, A.y, A.z); return g; }
function grid(nr, nc, fn, flip) { // rows by columns of [x, y, z, u, v, shade]
  var p = [], uv = [], c = [], ix = [], r, k; for (r = 0; r < nr; r++) for (k = 0; k < nc; k++) { var q = fn(r, k); p.push(q[0], q[1], q[2]); uv.push(q[3] || 0, q[4] || 0); var s = q[5] == null ? 1 : q[5]; c.push(s, s, s); }
  for (r = 0; r < nr - 1; r++) for (k = 0; k < nc - 1; k++) { var A = r * nc + k, B = A + nc; if (flip) ix.push(A, B, A + 1, B, B + 1, A + 1); else ix.push(A, A + 1, B, B, A + 1, B + 1); }
  return { p: p, uv: uv, c: c, ix: ix, nc: nc };
}
function geoOf(d) { var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(d.p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(d.uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(d.c, 3)); g.setIndex(d.ix); g.computeVertexNormals(); return g; }

/* ================= bodies =================
   Stations are [z, half width, top, bottom, height of the widest point, roundness above, roundness below].
   Roundness 2 is an ellipse, more is boxier. Values between stations run smoothly without overshoot. */
function Body(ST) { this.S = ST.map(function (s) { return [s[0], s[1], s[2], s[3], s[4], s[5] || 2, s[6] || 2]; }); this.z0 = ST[0][0]; this.z1 = ST[ST.length - 1][0]; var n = ST.length, i, k; this.m = [];
  for (k = 1; k < 7; k++) { var d = [], m = []; for (i = 0; i < n - 1; i++) d.push((this.S[i + 1][k] - this.S[i][k]) / (this.S[i + 1][0] - this.S[i][0])); m.push(d[0]); for (i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); m.push(d[n - 2]); this.m.push(m); } }
Body.prototype.at = function (z) { var S = this.S, n = S.length, i = 0; z = clamp(z, this.z0, this.z1); while (i < n - 2 && S[i + 1][0] < z) i++; var h = S[i + 1][0] - S[i][0], t = (z - S[i][0]) / h, t2 = t * t, t3 = t2 * t, o = []; for (var k = 1; k < 7; k++) { var m = this.m[k - 1]; o.push((2 * t3 - 3 * t2 + 1) * S[i][k] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * S[i + 1][k] + (t3 - t2) * h * m[i + 1]); } return o; };
Body.prototype.pt = function (z, a, grow) { var s = this.at(z), c = Math.cos(a), q = Math.sin(a), g = grow || 0, n = q > 0 ? s[4] : s[5]; return [(s[0] + g) * (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), 2 / n), q > 0 ? s[3] + (s[1] - s[3] + g) * Math.pow(q, 2 / n) : s[3] - (s[3] - s[2] + g) * Math.pow(-q, 2 / n), z]; };
Body.prototype.geo = function (nA, step, hole, uvf) {
  var S = this.S, me = this, Z = [], AN = [], i, k, ab = null, z0 = this.z0, len = this.z1 - z0;
  for (i = 0; i < S.length - 1; i++) { var d = S[i + 1][0] - S[i][0], n = Math.max(i < 3 || i > S.length - 5 ? (LITE ? 1 : 2) : 1, Math.round(d / step)); for (k = 0; k < n; k++) Z.push(S[i][0] + d * k / n); } Z.push(this.z1);
  for (i = 0; i <= nA; i++) AN.push(-90 + i * 360 / nA);
  if (hole) { var w = this.at((hole.z0 + hole.z1) / 2); ab = -Math.acos(Math.pow(hole.w / w[0], w[5] / 2)) / D2R; AN = AN.filter(function (a) { return Math.abs(a - ab) > 3 && Math.abs(a - 180 + ab) > 3; }); AN.push(ab, 180 - ab); AN.sort(function (a, b) { return a - b; }); Z = Z.filter(function (z) { return Math.abs(z - hole.z0) > 0.12 && Math.abs(z - hole.z1) > 0.12; }); Z.push(hole.z0, hole.z1); Z.sort(function (a, b) { return a - b; }); }
  var nc = AN.length, d2 = grid(Z.length, nc, function (r, c) { var q = me.pt(Z[r], AN[c] * D2R), u = (Z[r] - z0) / len, v = (AN[c] + 90) / 360, t = uvf ? uvf(u, v) : [u, v]; return [q[0], q[1], q[2], t[0], t[1]]; });
  if (hole) { var ix = [], r, c; for (r = 0; r < Z.length - 1; r++) for (c = 0; c < nc - 1; c++) { if (Z[r] >= hole.z0 - 0.01 && Z[r + 1] <= hole.z1 + 0.01 && (AN[c + 1] <= ab + 0.01 || AN[c] >= 180 - ab - 0.01)) continue; var A = r * nc + c, B = A + nc; ix.push(A, A + 1, B, B, A + 1, B + 1); } d2.ix = ix; hole.a = ab * D2R; }
  var g = geoOf(d2), N = g.attributes.normal; for (r = 0; r < Z.length; r++) { var a0 = r * nc, a1 = a0 + nc - 1; V.set(N.getX(a0) + N.getX(a1), N.getY(a0) + N.getY(a1), N.getZ(a0) + N.getZ(a1)).normalize(); N.setXYZ(a0, V.x, V.y, V.z); N.setXYZ(a1, V.x, V.y, V.z); }
  return g;
};
// a pane of glass lying on a body: four corners as [z, degrees above the horizontal on that side]
function pane(body, q, sd, grow) { var n = LITE ? 3 : 5; return geoOf(grid(n, n, function (r, c) { var u = r / (n - 1), v = c / (n - 1), z = lerp(lerp(q[0][0], q[1][0], u), lerp(q[3][0], q[2][0], u), v), e = lerp(lerp(q[0][1], q[1][1], u), lerp(q[3][1], q[2][1], u), v); return body.pt(z, (sd > 0 ? e : 180 - e) * D2R, grow || 0.012).concat([u, v]); }, sd > 0)); }

/* ================= wings, fins and tailplanes =================
   o: xs stations along the span, LE/TE edges, Y height, T thickness, map (span, height, z) to space, uv (span, z, top),
   mouths: engine intakes in the leading edge, cuts: where a control surface is cut out of the trailing edge. */
function naca(c, t) { return 5 * t * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c); }
function wing(o) {
  var N = LITE ? 7 : 12, L = [], ms = o.mouths || [], cs = o.cuts || [], st = o.xs.slice(), K = LITE ? 2 : 4;
  ms.forEach(function (m) { [-1, -0.985, -0.93, -0.8, -0.5, 0, 0.5, 0.8, 0.93, 0.985, 1].forEach(function (u) { st.push(lerp(m.a, m.b, (u + 1) / 2)); }); });
  cs.forEach(function (c) { st.push(c.a, c.b); }); st.sort(function (a, b) { return a - b; });
  st = st.filter(function (x, i) { return !i || x - st[i - 1] > 0.004; });
  st.forEach(function (x) { var h = 0, d = 0, f0 = 1, f1 = 1; ms.forEach(function (m) { var u = Math.abs((x - m.a) / (m.b - m.a) * 2 - 1); if (u < 0.999) { h = m.h * Math.pow(1 - Math.pow(u, m.p || 4), 1 / (m.p || 4)); d = m.d || 2; } }); cs.forEach(function (c) { if (x > c.a + 0.002 && x < c.b + 0.002) f0 = c.f; if (x > c.a - 0.002 && x < c.b - 0.002) f1 = c.f; });
    L.push({ x: x, h: h, d: d, f: f0 }); if (f1 !== f0) L.push({ x: x, h: h, d: d, f: f1 }); });
  var tip = L[L.length - 1]; L.push({ x: tip.x + (o.round || 0.06), h: 0, d: 0, f: tip.f, z: 1 });
  var nc = (N + 1) * 2 + (K + 1) * 2;
  function row(s, k) { var le = o.LE(s.x), c = o.TE(s.x) - le, t = o.T(s.x), y = o.Y(s.x), top = k < nc / 2, j = top ? k : nc - 1 - k, z, th, sh = 1; if (s.z) t *= 0.15;
    if (j <= N) { var f = s.f * Math.pow(1 - j / N, 1.9); th = naca(f, t) * c; if (s.h) { var w = sm(f / 0.3); if (f < 0.3) th = Math.max(th, lerp(s.h + 0.03, naca(0.3, t) * c, w)); z = le + f * c + (j === N ? 0.05 : 0); } else z = le + f * c; }
    else { j -= N + 1; if (!s.h) { z = le; th = 0; sh = j > 1 ? 0.05 : 1; } else { var q = j / K; z = le + (j === 0 ? 0 : q * q * s.d); th = Math.max(0.01, (s.h - (j ? 0.05 : 0.02)) * (1 - q * 0.25)); sh = j === 0 ? 0.85 : Math.max(0.02, 0.32 * (1 - q)); } }
    return [s.x, y + (top ? th * (o.up || 1.1) : -th * (o.dn || 0.9)), z, sh, top]; }
  var d = grid(L.length, nc, function (r, k) { var q = row(L[r], k), P = o.map(q[0], q[1], q[2]), u = o.uv(q[0], q[2], q[4]); return [P[0], P[1], P[2], u[0], u[1], q[3]]; }, !o.flip);
  // the blunt face left where a control surface has been cut away
  if (cs.length) for (var r = 0; r < L.length - 1; r++) if (L[r].f < 1 && L[r + 1].f < 1) { var b = d.p.length / 3; [[r, 0], [r, nc - 1], [r + 1, 0], [r + 1, nc - 1]].forEach(function (q) { var i = (q[0] * nc + q[1]) * 3; d.p.push(d.p[i], d.p[i + 1], d.p[i + 2]); d.uv.push(d.uv[i / 3 * 2], d.uv[i / 3 * 2 + 1]); d.c.push(0.25, 0.25, 0.25); }); if (!o.flip) d.ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); else d.ix.push(b, b + 2, b + 1, b + 2, b + 3, b + 1); }
  return geoOf(d);
}
// the moving part that fills a cut. Returns a pivot whose rotation.x swings the trailing edge (positive: down, or right for a rudder).
function flapOf(o, c, mat, par, gap) {
  var N = LITE ? 3 : 5, g = gap == null ? 0.03 : gap, xs = [c.a + g, lerp(c.a, c.b, 0.5), c.b - g]; o.xs.forEach(function (x) { if (x > c.a + 0.2 && x < c.b - 0.2) xs.push(x); }); xs.sort(function (a, b) { return a - b; });
  function hp(x) { var le = o.LE(x); return o.map(x, o.Y(x), le + (o.TE(x) - le) * c.f); }
  var A = hp(xs[0]), B = hp(xs[xs.length - 1]), H = new THREE.Vector3(A[0], A[1], A[2]), ax = new THREE.Vector3(B[0], B[1], B[2]).sub(H).normalize(); if (o.fin ? ax.y < 0 : ax.x < 0) ax.negate();
  var y = new THREE.Vector3(0, 0, 1).cross(ax).normalize(), z = ax.clone().cross(y), m = new THREE.Matrix4().makeBasis(ax, y, z), inv = m.clone(); inv.setPosition(H); inv.invert();
  var nc = N * 2 + 3, d = grid(xs.length + 2, nc, function (r, k) { var end = r === 0 || r > xs.length, x = xs[clamp(r - 1, 0, xs.length - 1)], le = o.LE(x), ch = o.TE(x) - le, t = o.T(x), top = k <= N, j = top ? k : nc - 1 - k, f, th; if (k === N + 1) { f = c.f - 0.012; th = 0; } else { f = lerp(1, c.f + 0.004, j / N); th = naca(f, t) * ch * 0.97; } if (end) th = 0;
    V.set.apply(V, o.map(x, o.Y(x) + (top ? th * (o.up || 1.1) : -th * (o.dn || 0.9)), le + f * ch)).applyMatrix4(inv); var u = o.uv(x, le + f * ch, top); return [V.x, V.y, V.z, u[0], u[1], k === N + 1 ? 0.4 : 1]; }, !o.flip);
  var hold = new THREE.Group(), piv = new THREE.Group(); hold.position.copy(H); hold.quaternion.setFromRotationMatrix(m); piv.add(new THREE.Mesh(geoOf(d), mat)); hold.add(piv); par.add(hold); return piv;
}
/* ================= painted skins ================= */
var FW = LITE ? 1024 : 2048, FH = FW / 2, WS = LITE ? 1024 : 2048, SKINS = {};
function hex(c, k) { COL.setHex(c); k = k == null ? 1 : k; return "rgb(" + Math.round(clamp(COL.r * k, 0, 1) * 255) + "," + Math.round(clamp(COL.g * k, 0, 1) * 255) + "," + Math.round(clamp(COL.b * k, 0, 1) * 255) + ")"; }
function camoAt(P, x, z) { x = Math.abs(x); var h = Math.sin(z * 0.31 + x * 0.52) + Math.sin(z * 0.11 - x * 0.37 + 2) + 0.55 * Math.sin(x * 0.9 - z * 0.2) + 0.25 * Math.sin(z * 0.9 + x * 0.4); return P.camo.length > 2 ? (h > 0.75 ? 1 : h < -0.6 ? 2 : 0) : h > 0.15 ? 1 : 0; }
function camoFill(x, w, h, P, dx, dy, dw, dh, fn) { var c = canvas(w, h), g = c.getContext("2d"), im = g.createImageData(w, h), i, j, p; for (j = 0; j < h; j++) for (i = 0; i < w; i++) { p = fn(i / w, j / h); COL.setHex(p == null ? P.belly : P.camo[camoAt(P, p[0], p[1])]); var k = (j * w + i) * 4; im.data[k] = COL.r * 255; im.data[k + 1] = COL.g * 255; im.data[k + 2] = COL.b * 255; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); x.imageSmoothingEnabled = true; x.drawImage(c, dx, dy, dw, dh); }
function streak(x, X0, Y0, w, l, col, a) { var g = x.createLinearGradient(X0, 0, X0 + l, 0); g.addColorStop(0, "rgba(" + col + "," + a + ")"); g.addColorStop(1, "rgba(" + col + ",0)"); x.fillStyle = g; x.beginPath(); x.moveTo(X0, Y0 - w / 2); x.quadraticCurveTo(X0 + l * 0.5, Y0 - w * 0.6, X0 + l, Y0 - w * 0.2); x.lineTo(X0 + l, Y0 + w * 0.2); x.quadraticCurveTo(X0 + l * 0.5, Y0 + w * 0.6, X0, Y0 + w / 2); x.fill(); }

// the fuselage skin: nose at the left, belly at the top and bottom edges, right side in the upper half of the angle range
function FusPen(body, P, o) {
  var c = canvas(FW, FH), x = c.getContext("2d"), L = body.z1 - body.z0, mz = FW / L, F = { x: x, body: body, mz: mz, c: c }, i, j; o = o || {};
  F.px = function (z) { return (z - body.z0) * mz; }; F.py = function (s, el) { return (1 - ((s > 0 ? el : 180 - el) + 90) / 360) * FH; };
  F.vy = function (z, el) { var a = body.pt(z, (el - 4) * D2R), b = body.pt(z, (el + 4) * D2R); return FH / 360 * 8 / Math.max(0.05, Math.hypot(a[0] - b[0], a[1] - b[1])); };
  F.side = function (s, z, el, fn) { x.save(); x.translate(F.px(z), F.py(s, el)); var vy = F.vy(z, el); x.scale(s > 0 ? -mz : mz, s > 0 ? vy : -vy); fn(x); x.restore(); };
  F.split = o.split == null ? -17 : o.split;
  F.rect = function (z0, z1, s, e0, e1, st) { x.fillStyle = st; x.fillRect(F.px(z0), Math.min(F.py(s, e0), F.py(s, e1)), (z1 - z0) * mz, Math.abs(F.py(s, e0) - F.py(s, e1))); };
  // paint
  if (P.camo) camoFill(x, 512, 256, P, 0, 0, FW, FH, function (u, v) { var a = (1 - v) * 360 - 90, el = a > 90 ? 180 - a : a; if (el < F.split - 3) return null; var q = body.pt(body.z0 + u * L, a * D2R); return [q[0], q[2]]; });
  else { x.fillStyle = hex(P.top); x.fillRect(0, 0, FW, FH); [1, -1].forEach(function (s) { F.rect(body.z0, body.z1, s, -90, F.split, hex(P.belly)); }); }
  // sheets of metal, no two quite the same
  var m = P.metal || 0, amp = m > 0.5 ? 0.11 : 0.028, nz = Math.round(L / 1.15), na = 18; F.nz = nz; F.na = na;
  for (i = 0; i < nz; i++) for (j = 0; j < na; j++) if (R() < 0.75) { var w = R() < 0.35 ? 2 : 1, q = rr(-amp, amp); x.fillStyle = q > 0 ? "rgba(255,255,255," + q * 1.2 + ")" : "rgba(20,26,34," + -q + ")"; x.fillRect(i * FW / nz, j * FH / na, w * FW / nz, FH / na); }
  // seams: a dark line with a light edge beside it, and rows of rivets
  function seam(a, b, c2, d) { x.strokeStyle = "rgba(24,30,38," + (m > 0.5 ? 0.42 : 0.3) + ")"; x.lineWidth = FW / 1900; x.beginPath(); x.moveTo(a, b); x.lineTo(c2, d); x.stroke(); x.strokeStyle = "rgba(255,255,255,.3)"; var e = FW / 1500; x.beginPath(); x.moveTo(a + e, b + e); x.lineTo(c2 + e, d + e); x.stroke(); }
  for (i = 1; i < nz; i++) seam(i * FW / nz, 0, i * FW / nz, FH); for (j = 0; j < na; j++) for (i = 0; i < nz; i++) if ((i + j * 3) % 5) seam(i * FW / nz, j * FH / na, (i + 1) * FW / nz, j * FH / na);
  if (!LITE) { x.strokeStyle = "rgba(24,30,38,.2)"; x.lineWidth = 1.1; x.setLineDash([1.2, 4]); for (i = 1; i < nz; i++) [-5, 6].forEach(function (d) { x.beginPath(); x.moveTo(i * FW / nz + d, 0); x.lineTo(i * FW / nz + d, FH); x.stroke(); }); for (j = 0; j < na; j++) { x.beginPath(); x.moveTo(0, j * FH / na + 5); x.lineTo(FW, j * FH / na + 5); x.stroke(); } x.setLineDash([]); }
  F.hatch = function (s, z, el, w, h) { F.side(s, z, el, function (g) { g.strokeStyle = "rgba(16,20,26,.62)"; g.lineWidth = 0.028; var r = 0.07; g.beginPath(); g.moveTo(-w / 2 + r, -h / 2); g.lineTo(w / 2 - r, -h / 2); g.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); g.lineTo(w / 2, h / 2 - r); g.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); g.lineTo(-w / 2 + r, h / 2); g.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); g.lineTo(-w / 2, -h / 2 + r); g.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); g.stroke(); }); };
  // everyday grime: rain streaks down the sides, oil and dust under the belly
  F.grime = function (k) { for (i = 0; i < 46; i++) { var s = R() < 0.5 ? 1 : -1, z = rr(body.z0 + 2, body.z1 - 3), e = rr(-75, 30), l = rr(0.5, 2.6); streak(x, F.px(z), F.py(s, e), rr(3, 9) * FH / 1024, l * mz, "38,34,28", rr(0.05, 0.16) * k); } [1, -1].forEach(function (s) { var g, y0 = F.py(s, -90), y1 = F.py(s, -40); g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, "rgba(44,40,34," + 0.24 * k + ")"); g.addColorStop(1, "rgba(44,40,34,0)"); x.fillStyle = g; x.fillRect(0, Math.min(y0, y1), FW, Math.abs(y1 - y0)); }); };
  return F;
}
// the sheet that holds the wing top, wing underside, both sides of the fin, the tailplane and the pods
function Reg(sheet, ox, oy, size, a0, a1, z0, z1, kind) {
  var pad = 6, k = (size - pad * 2) / Math.max(a1 - a0, z1 - z0), q = WS / 2048, r = { a0: a0, a1: a1, z0: z0, z1: z1, k: k * q };
  r.uv = kind === "finR" ? function (a, z) { return [(ox + pad + (z1 - z) * k) / 2048, 1 - (oy + pad + (a1 - a) * k) / 2048]; } : kind === "finL" ? function (a, z) { return [(ox + pad + (z - z0) * k) / 2048, 1 - (oy + pad + (a1 - a) * k) / 2048]; } : function (a, z) { return [(ox + pad + (a - a0) * k) / 2048, 1 - (oy + pad + (z - z0) * k) / 2048]; };
  r.C = kind.slice(0, 3) === "fin" ? function (a, z) { return [z, -a]; } : function (a, z) { return [a, z]; };
  r.draw = function (fn) { var x = sheet.x; x.save(); x.beginPath(); x.rect(ox * q, oy * q, size * q, size * q); x.clip(); if (kind === "finR") x.transform(-k * q, 0, 0, k * q, (ox + pad + z1 * k) * q, (oy + pad + a1 * k) * q); else if (kind === "finL") x.transform(k * q, 0, 0, k * q, (ox + pad - z0 * k) * q, (oy + pad + a1 * k) * q); else x.transform(k * q, 0, 0, k * q, (ox + pad - a0 * k) * q, (oy + pad - z0 * k) * q); fn(x, r); x.restore(); };
  r.fill = function (P, col, camo) { var x = sheet.x; if (camo && P.camo) camoFill(x, 192, 192, P, ox * q, oy * q, size * q, size * q, function (u, v) { var s = size / k; if (kind === "finR") return [v * s + 5, z1 - u * s]; if (kind === "finL") return [v * s + 5, z0 + u * s]; return [a0 + u * s, z0 + v * s]; }); else { x.fillStyle = hex(col); x.fillRect(ox * q, oy * q, size * q, size * q); } };
  r.text = function (x, t, a, z, h, col, w) { var c = r.C(a, z); x.save(); x.translate(c[0], c[1]); if (kind === "finR") x.scale(-1, 1); x.scale(h / 100, h / 100); x.font = "bold 138px Arial,Helvetica,sans-serif"; x.textAlign = "center"; x.fillStyle = col; x.fillText(t, 0, 50, w ? w * 100 / h : undefined); x.restore(); };
  return r;
}
// panel lines, control surface gaps, rivets and dirt for one lifting surface
function plan(r, o, P, k) {
  r.draw(function (x) {
    var m = P.metal || 0, amp = m > 0.5 ? 0.11 : 0.03, xs = [], a, i, fr = [0.02, 0.17, 0.34, 0.52, 0.7, 0.86, 1], st = o.ribs || 0.95; for (a = r.a0; a < r.a1; a += st) xs.push(a); xs.push(r.a1);
    function P2(a2, f) { var le = o.LE(a2), z = le + (o.TE(a2) - le) * f; return r.C(a2, z); }
    function poly(f, w, col) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); xs.forEach(function (q, n) { var c = P2(q, f); if (n) x.lineTo(c[0], c[1]); else x.moveTo(c[0], c[1]); }); x.stroke(); }
    for (i = 0; i < xs.length - 1; i++) for (var j = 0; j < fr.length - 1; j++) { if (R() < 0.2) continue; var q = rr(-amp, amp), A = P2(xs[i], fr[j]), B = P2(xs[i + 1], fr[j]), C = P2(xs[i + 1], fr[j + 1]), D = P2(xs[i], fr[j + 1]); x.fillStyle = q > 0 ? "rgba(255,255,255," + q * 1.2 + ")" : "rgba(20,26,34," + -q + ")"; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.lineTo(C[0], C[1]); x.lineTo(D[0], D[1]); x.fill(); }
    var dk = "rgba(24,30,38," + (m > 0.5 ? 0.45 : 0.32) + ")", lw = Math.max(0.018, 1 / r.k);
    fr.slice(1, -1).forEach(function (f) { poly(f, lw, dk); poly(f + 0.0035, lw, "rgba(255,255,255,.3)"); if (!LITE) { x.setLineDash([lw, 0.09]); poly(f - 0.007, lw * 1.2, "rgba(24,30,38,.28)"); x.setLineDash([]); } });
    xs.forEach(function (q) { var A2 = P2(q, 0.02), B2 = P2(q, o.hinge || 0.99); x.strokeStyle = dk; x.lineWidth = lw; x.beginPath(); x.moveTo(A2[0], A2[1]); x.lineTo(B2[0], B2[1]); x.stroke(); if (!LITE) { x.strokeStyle = "rgba(24,30,38,.24)"; x.lineWidth = lw * 1.2; x.setLineDash([lw, 0.09]); x.beginPath(); x.moveTo(A2[0] + 0.05, A2[1] + 0.05); x.lineTo(B2[0] + 0.05, B2[1] + 0.05); x.stroke(); x.setLineDash([]); } });
    (o.cuts || []).forEach(function (c) { var q = [P2(c.a, 1), P2(c.a, c.f), P2(c.b, c.f), P2(c.b, 1)]; x.strokeStyle = "rgba(10,12,16,.62)"; x.lineWidth = 0.045; x.beginPath(); q.forEach(function (p, n) { if (n) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.stroke(); });
    // fuel fillers, small access panels
    for (i = 0; i < 9 && !o.fin; i++) { var u = rr(r.a0 + 1.5, r.a1 - 1), c2 = P2(u, rr(0.2, 0.62)); x.strokeStyle = "rgba(16,20,26,.4)"; x.lineWidth = lw; x.beginPath(); if (i % 2) x.arc(c2[0], c2[1], 0.13, 0, TAU); else x.rect(c2[0], c2[1], 0.42, 0.26); x.stroke(); }
    // dirt runs back from the hinges, leading edge a little sand-blasted
    k = k == null ? 1 : k; for (i = 0; i < 30; i++) { var a3 = rr(r.a0, r.a1), f3 = rr(0.35, 0.9), c3 = P2(a3, f3), ln = rr(0.4, 1.7); x.save(); x.translate(c3[0], c3[1]); if (!o.fin) x.rotate(Math.PI / 2); streak(x, 0, 0, rr(0.04, 0.16), ln, "40,36,30", rr(0.06, 0.18) * k); x.restore(); }
    poly(0.004, 0.16, "rgba(70,72,74,.22)");
  });
}
function Sheet(P) { var c = canvas(WS, WS), s = { c: c, x: c.getContext("2d"), q: WS / 2048 }; s.x.fillStyle = hex(P.top); s.x.fillRect(0, 0, WS, WS);
  // pods and tanks: two strips along the bottom, wrapped round like a label on a tin
  s.pod = function (n) { return function (u, v) { return [(n * 1024 + 6 + u * 1012) / 2048, 1 - (1714 + (1 - v) * 326) / 2048]; }; };
  s.podDraw = function (n, len, fn) { var x = s.x, q = s.q, kx = 1012 / len; x.save(); x.scale(q, q); x.beginPath(); x.rect(n * 1024, 1708, 1024, 340); x.clip(); x.fillStyle = hex(P.top); x.fillRect(n * 1024, 1708, 1024, 340); x.fillStyle = hex(P.belly); x.fillRect(n * 1024, 1708, 1024, 62); x.fillRect(n * 1024, 1978, 1024, 70);
    x.strokeStyle = "rgba(24,30,38,.36)"; x.lineWidth = 1.6; for (var i = 1; i < len / 0.62; i++) { x.beginPath(); x.moveTo(n * 1024 + 6 + i * 0.62 * kx, 1708); x.lineTo(n * 1024 + 6 + i * 0.62 * kx, 2048); x.stroke(); } for (i = 1; i < 8; i++) { x.beginPath(); x.moveTo(n * 1024, 1714 + i * 326 / 8); x.lineTo(n * 1024 + 1024, 1714 + i * 326 / 8); x.stroke(); } for (i = 0; i < 26; i++) streak(x, n * 1024 + rr(0, 800), rr(1714, 2040), rr(4, 12), rr(60, 300), "36,32,28", rr(0.06, 0.2));
    if (fn) fn(x, n * 1024 + 6, 1714, kx); x.restore(); };
  return s; }
function texOf(c) { var t = new THREE.CanvasTexture(c); t.anisotropy = LITE ? 4 : 8; return t; }
function skins(key, make) { if (!SKINS[key]) { seed = 77; var k = Object.keys(SKINS); if (k.length > 5) { SKINS[k[0]].forEach(function (t) { t.dispose(); }); delete SKINS[k[0]]; } SKINS[key] = make().map(texOf); } return SKINS[key]; }

/* ================= markings ================= */
function roundelRAF(x, X0, Y0, r, pale) { function c(q, f) { x.fillStyle = f; x.beginPath(); x.arc(X0, Y0, r * q, 0, TAU); x.fill(); } c(1, pale ? "#8fb0d2" : "#1c3578"); c(pale ? 0.66 : 0.66, pale ? "#e6e6e2" : "#ecebe4"); c(pale ? 0.36 : 0.36, pale ? "#dd9a98" : "#b81a2a"); }
function star5(x, cx, cy, r) { x.beginPath(); for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.382 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); x.fill(); }
function starBar(x, cx, cy, r) { var b = "#1b2c5e"; x.fillStyle = b; x.fillRect(cx - r * 2.06, cy - r * 0.32, r * 4.12, r * 0.64 + r * 0.0); x.fillStyle = "#e8e8e4"; x.fillRect(cx - r * 1.98, cy - r * 0.24, r * 3.96, r * 0.48); x.fillStyle = "#a81f2b"; x.fillRect(cx - r * 1.98, cy - r * 0.085, r * 3.96, r * 0.17); x.fillStyle = b; x.beginPath(); x.arc(cx, cy, r * 1.06, 0, TAU); x.fill(); x.fillStyle = "#e8e8e4"; star5(x, cx, cy, r); }
function txt(x, t, h, col, w, al) { x.save(); x.scale(h / 100, h / 100); x.font = "bold 138px Arial,Helvetica,sans-serif"; x.textAlign = al || "center"; x.fillStyle = col; x.fillText(t, 0, 50, w ? w * 100 / h : undefined); x.restore(); }

/* ================= materials ================= */
var GLASS_T = null, SPOT = null, NOISE = null, FLAME = null;
function mats(P, sk) {
  var env = X.env(), m = P.metal || 0, white = m < 0.3;
  function st(o, e) { var q = new THREE.MeshStandardMaterial(o); q.vertexColors = true; if (env) { q.envMap = env; q.envMapIntensity = e == null ? 1 : e; } return q; }
  var kw = P.camo ? 0.95 : white ? 0.74 : m > 0.5 ? 0.92 : 0.85, c = new THREE.Color(kw, kw, kw), M = { P: P };
  M.fu = st({ map: sk[0], color: c, metalness: m, roughness: m > 0.5 ? 0.6 : P.camo ? 0.72 : 0.46 }, white ? 0.42 : 1);
  M.wi = st({ map: sk[1], color: c, metalness: m, roughness: m > 0.5 ? 0.7 : P.camo ? 0.74 : 0.62 }, white ? 0.36 : 1);
  M.pt = st({ color: new THREE.Color(P.top).multiplyScalar(kw), metalness: m, roughness: 0.45 }, white ? 0.4 : 1);
  M.be = st({ color: new THREE.Color(P.belly).multiplyScalar(white || P.belly > 0xd00000 ? 0.74 : kw), metalness: m * 0.5, roughness: 0.5 }, 0.4);
  M.mt = st({ metalness: 0.75, roughness: 0.36 }, 1);
  M.bk = st({ metalness: 0.1, roughness: 0.85 }, 0.3);
  M.gl = st({ metalness: 0.6, roughness: 0.05 }, 0.9);
  M.em = new THREE.MeshBasicMaterial({ vertexColors: true });
  M.hot = new THREE.MeshBasicMaterial({ map: hotTex(), color: 0x2a1a12 });
  return M;
}
function hotTex() { if (!FLAME) { var c = canvas(128, 128), x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64), i; g.addColorStop(0, "#5a3a28"); g.addColorStop(0.3, "#8a5030"); g.addColorStop(0.36, "#ffb070"); g.addColorStop(0.8, "#ff8848"); g.addColorStop(1, "#401c10"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); x.strokeStyle = "rgba(30,12,6,.65)"; x.lineWidth = 2.2; for (i = 0; i < 26; i++) { var a = i * TAU / 26; x.beginPath(); x.moveTo(64 + Math.cos(a) * 22, 64 + Math.sin(a) * 22); x.lineTo(64 + Math.cos(a) * 64, 64 + Math.sin(a) * 64); x.stroke(); } FLAME = new THREE.CanvasTexture(c); } return FLAME; }

/* ================= shared parts ================= */
// a jet pipe: steel ring, burnt inside, turbine glowing at the bottom
function nozzle(bag, x, y, z, r, len) { var s = LITE ? 12 : 20; bag.add("mt", lathe([[-len, r * 1.06], [-len * 0.35, r * 1.04], [0, r * 0.94], [0.03, r * 0.9], [0.0, r * 0.86]], s), { x: x, y: y, z: z, c: 0x6d655e });
  var g = lathe([[0.0, r * 0.86], [-0.5, r * 0.84], [-1.1, r * 0.8]], s); bag.add("bk", g, { x: x, y: y, z: z, c: 0x1a1512 }); bag.add("hot", new THREE.CircleGeometry(r * 0.8, s), { x: x, y: y, z: z - 0.95 }); bag.add("bk", lathe([[-0.95, r * 0.3], [-0.5, r * 0.2], [-0.25, 0.01]], 10), { x: x, y: y, z: z, c: 0x3a302a }); }
var TYRE = null;
function wheel(bag, x, y, z, r, w) { var s = LITE ? 14 : 22; bag.add("bk", lathe([[-w * 0.38, r * 0.56], [-w * 0.5, r * 0.72], [-w * 0.46, r * 0.9], [-w * 0.28, r * 0.985], [0, r], [w * 0.28, r * 0.985], [w * 0.46, r * 0.9], [w * 0.5, r * 0.72], [w * 0.38, r * 0.56]], s), { x: x, y: y, z: z, ry: Math.PI / 2, c: 0x202224 });
  [1, -1].forEach(function (q) { bag.add("mt", lathe([[0, 0.001], [-0.02, r * 0.16], [w * 0.1, r * 0.24], [w * 0.16, r * 0.44], [w * 0.0, r * 0.52], [w * 0.02, r * 0.6]], s), { x: x + q * w * 0.4, y: y, z: z, ry: -q * Math.PI / 2 * -1 + (q > 0 ? Math.PI : Math.PI), c: 0xa9b0b5 }); }); }
// one undercarriage leg in its own group, so it can fold: pivot at the top, wheels at the bottom
// a gear door: a curved piece of skin with rounded lower corners, outside (inn = 0) or its lining
function doorG(h, l, sd, inn) { var n = LITE ? 5 : 9, m = LITE ? 6 : 10; return geoOf(grid(n, m, function (r, c) { var v = r / (n - 1), u = c / (m - 1) * 2 - 1, k = v > 0.72 ? 1 - 0.16 * Math.pow((v - 0.72) / 0.28, 2) : 1; return [sd * (h * 0.16 * (1 - Math.pow(v * 2 - 1, 2)) - inn), h * (0.5 - v), u * l / 2 * k, 0, 0, 1]; }, (sd > 0) === !!inn)); }
function leg(o, M, par) { var G = new THREE.Group(), g = new Bag(), h = o.h, yb = -h, r = o.r, i, j; G.position.set(o.x, o.y, o.z);
  g.add("mt", rod([0, 0.1, 0], [0, yb * 0.55, 0], 0.15 * (o.k || 1)), { c: 0xbfc4c6 }); g.add("mt", rod([0, yb * 0.5, 0], [0, yb, 0], 0.095 * (o.k || 1)), { c: 0xe6eaec });
  g.add("mt", rod([0, -0.05, -0.06 - h * 0.5], [0, yb * 0.6, 0], 0.055), { c: 0x9aa0a4 }); g.add("mt", rod([0.0, yb * 0.55, 0.12], [0, yb * 0.76, 0.34], 0.04), { c: 0x9aa0a4 }); g.add("mt", rod([0, yb * 0.76, 0.34], [0, yb * 0.95, 0.1], 0.04), { c: 0x9aa0a4 }); if (o.side) g.add("mt", rod([-o.side * h * 0.5, 0, 0], [0, yb * 0.5, 0], 0.06), { c: 0x9aa0a4 });
  if (!LITE) g.add("bk", rod([0.13, 0, 0.1], [0.1, yb * 0.9, 0.1], 0.022, 0.022, 5), { c: 0x17181a });
  var tr = o.cols > 1 ? o.track || 0.56 : 0, bw = o.w || 0.3, dz = o.pitch || r * 2.12; if (o.rows > 1) g.add("mt", box(0.17, 0.2, dz * (o.rows - 1) + 0.2), { y: yb, c: 0x8f959a });
  for (i = 0; i < o.rows; i++) { var z = (i - (o.rows - 1) / 2) * dz; g.add("mt", rod([-tr / 2 - bw * 0.4, yb, z], [tr / 2 + bw * 0.4 + 0.01, yb, z], 0.075), { c: 0x8f959a }); for (j = 0; j < o.cols; j++) wheel(g, (j - (o.cols - 1) / 2) * tr, yb, z, r, bw); }
  (o.doors || []).forEach(function (d) { var sd = Math.sign(d[0] || 1), at = { x: d[0], y: d[1], z: d[2], rz: d[6] || 0 }; g.add("be", doorG(d[4], d[5], sd, 0), at);
    at.c = 0x7c8876; g.add("bk", doorG(d[4], d[5], sd, 0.045), at); [-0.36, 0, 0.36].forEach(function (q) { g.add("bk", box(0.05, d[4] * 0.8, 0.05), { x: d[0] - sd * 0.02, y: d[1], z: d[2] + q * d[5], rz: d[6] || 0, c: 0x5c6757 }); }); });
  g.build(M, G); G.userData.fold = o.fold; par.add(G); return G; }
// lights: glow sprites, a steady one stays on and a blinking one flashes
function lamp(par, col, x, y, z, size, set) { var q = new THREE.Sprite(new THREE.SpriteMaterial({ map: X.glowTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); q.scale.setScalar(size); q.position.set(x, y, z); q.userData.s = size; par.add(q); if (set) set.push(q); return q; }
function lampK() { var b = X.scene() && X.scene().background, l = b && b.isColor ? (b.r + b.g + b.b) / 3 : 0.6; return l < 0.3 ? 1.9 : l < 0.6 ? 1.35 : 0.55; }
function inside(w, h, d) { var g = new THREE.BoxGeometry(w, h, d), a = g.index.array, n = g.attributes.normal.array, i; for (i = 0; i < a.length; i += 3) { var t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } for (i = 0; i < n.length; i++) n[i] = -n[i]; g.index.array = a.slice(0); var ix = []; for (i = 0; i < a.length; i++) if (i < 18 || i >= 24) ix.push(a[i]); g.setIndex(ix); return g; }
// the bomb bay: painted frames and pipework, open at the bottom
function bay(bag, B, w, y, top) { var len = B[1] - B[0], h = top - y, z = (B[0] + B[1]) / 2, n = Math.round(len / 0.9), i; bag.add("bk", inside(w * 2, h, len), { y: y + h / 2, z: z, c: 0x7c8876 });
  for (i = 0; i <= n; i++) { var q = lerp(B[0] + 0.1, B[1] - 0.1, i / n); [1, -1].forEach(function (s) { bag.add("bk", box(0.09, h, 0.07), { x: s * (w - 0.045), y: y + h / 2, z: q, c: 0x5c6757 }); }); bag.add("bk", box(w * 2, 0.1, 0.07), { y: top - 0.05, z: q, c: 0x5c6757 }); }
  [[-0.8, 0.3, 0x9a8a4a], [-0.8, 0.45, 0x3a3f3a], [0.8, 0.38, 0xa9adb0], [0.8, 0.6, 0x3a3f3a]].forEach(function (p) { bag.add("bk", rod([p[0] * w * 1.12, y + h * p[1] + 0.2, B[0] + 0.1], [p[0] * w * 1.12, y + h * p[1] + 0.2, B[1] - 0.1], 0.03, 0.03, 5), { c: p[2] }); }); }
function bayDoor(body, hole, s, mat) { var hx = hole.w * s, a = s > 0 ? hole.a : -Math.PI - hole.a, hp = body.pt((hole.z0 + hole.z1) / 2, a), G = new THREE.Group(), n = LITE ? 4 : 7, z0 = body.z0, L = body.z1 - z0; G.position.set(hx, hp[1], (hole.z0 + hole.z1) / 2);
  function skin(inn) { return geoOf(grid(3, n, function (r, c) { var q = lerp(a, -Math.PI / 2, c / (n - 1)), z = lerp(hole.z0, hole.z1, r / 2), p = body.pt(z, q, inn ? -0.07 : 0); return [p[0] - hx, p[1] - hp[1], z - G.position.z, (z - z0) / L, ((s > 0 ? q : (q < -Math.PI / 2 ? q + TAU : q)) / D2R + 90) / 360, inn ? 0.6 : 1]; }, (s > 0) === !inn)); }
  var b = new Bag(); b.add("fu", skin(false)); b.add("bk", skin(true), {}); b.build(mat, G); return G; }

/* ================= the V-bombers =================
   Vickers Valiant B.1, Handley Page Victor B.2, Avro Vulcan B.2, in the gloss anti-flash white of October 1962. */
var VB = {
  vulcan: {
    body: [[-15.45, .03, -.28, -.34, -.31], [-15.2, .27, -.05, -.57, -.31], [-14.5, .56, .26, -.85, -.27], [-13.4, .89, .66, -1.12, -.19], [-12, 1.17, 1.08, -1.33, -.07], [-10.4, 1.4, 1.44, -1.46, .05], [-8.6, 1.5, 1.62, -1.5, .1], [-5, 1.5, 1.66, -1.5, .1], [-3.4, 1.5, 1.66, -1.5, .1], [5, 1.5, 1.62, -1.5, .1], [8.5, 1.4, 1.5, -1.3, .12], [11.4, 1.14, 1.32, -.95, .2], [13.3, .94, 1.14, -.74, .2], [14.3, .72, .92, -.52, .2], [14.7, .4, .6, -.2, .2], [14.78, .02, .22, .18, .2]],
    hood: [[-12.35, .08, 1.0, .6, .8], [-11.8, .5, 1.42, .6, .95], [-11.1, .78, 1.92, .6, 1.1], [-10.3, .88, 2.24, .6, 1.2], [-9.3, .86, 2.3, .7, 1.2], [-8.2, .72, 2.14, .8, 1.2], [-7, .46, 1.9, .9, 1.2], [-5.8, .06, 1.68, 1.3, 1.45]],
    panes: [[[-11.95, 91], [-11.2, 91], [-11.2, 80], [-11.95, 78]], [[-11.92, 74], [-11.15, 77], [-11.02, 48], [-11.72, 36]], [[-11.66, 31], [-10.98, 43], [-10.72, 14], [-11.3, 6]], [[-10.45, 34], [-9.95, 36], [-9.95, 13], [-10.4, 12]]],
    LE: function (x) { return x < 8.6 ? -7.9 + (x - 1.4) * 1.25 : x < 13.4 ? 1.1 + (x - 8.6) * 0.92 : 5.516 + (x - 13.4) * 0.86; }, TE: function (x) { return 10.5 + (x - 1.4) / 15.5 * 0.4; }, Y: function (x) { return -0.18 - (x - 1.4) / 15.5 * 0.1; }, T: function (x) { return 0.135 - (x - 1.4) / 15.5 * 0.07 + 0.03 * Math.exp(-(x - 1.2) * 1.6); },
    xs: [1.1, 2, 3, 4.7, 5.6, 6.6, 7.6, 8.6, 11, 13.4, 15.4, 16.8], mouths: [{ a: 1.62, b: 4.78, h: 0.5, p: 7, d: 2.6 }], vanes: [3.2], round: 0.12, span: 16.92,
    cuts: [{ a: 5.0, b: 7.7, f: 0.87, p: .8, r: .5 }, { a: 7.72, b: 10.4, f: 0.84, p: .8, r: .6 }, { a: 10.42, b: 13.1, f: 0.78, p: .5, r: 1 }, { a: 13.12, b: 15.8, f: 0.7, p: .5, r: 1 }],
    pipes: [[2.4, -0.24, 11.25, 0.5], [3.85, -0.26, 11.3, 0.5]], fairZ: [4.5, 11.2], exZ: 0.4,
    fin: { h0: 1.2, h1: 5.62, LE: function (h) { return 5.0 + (h - 1.25) / 4.35 * 4.9; }, TE: function (h) { return 13.5 - (h - 1.25) / 4.35 * 1.4; }, t: 0.1, cut: { a: 1.75, b: 5.2, f: 0.76 }, flash: [2.95, 9.0, 1.5], cap: 5.2 },
    roundel: [12.4, 7.2, 1.3], fusR: [-8.9, -6, 0.72], ser: [11.7, 12, 2.5], bay: [-3.4, 5.0, 1.0], top: 0.55, bombY: -0.76, probe: [-0.13, -15.1, -17.6],
    nose: { z: -9.4, r: .45, w: .3 }, main: { x: 4.9, z: 2.2, r: .48, rows: 4, cols: 2 }, hatch: [0.6, -1.5, -8.6], tailZ: 14.8, noseZ: -15.4, wingY: -0.2, radome: -14.2, tail: [0.35, 14.9], hatches: [[1, -8.6, -72, 1.5, 1.0]]
  },
  victor: {
    body: [[-17.6, .04, -.3, -.4, -.35], [-17.3, .4, .02, -.78, -.36], [-16.6, .8, .52, -1.18, -.3], [-15.6, 1.17, 1.1, -1.58, -.2], [-14.4, 1.46, 1.56, -1.88, -.1], [-13, 1.6, 1.8, -2.0, 0], [-11.6, 1.62, 1.84, -1.94, 0], [-10, 1.6, 1.8, -1.76, 0], [-8, 1.56, 1.7, -1.6, 0], [-6.5, 1.52, 1.62, -1.56, 0], [4.5, 1.52, 1.56, -1.56, 0], [9.5, 1.34, 1.48, -1.26, .1], [13.6, 1.0, 1.28, -.74, .28], [16.6, .64, 1.04, -.2, .42], [17.4, .34, .78, .1, .44], [17.62, .03, .48, .42, .45]],
    panes: [[[-16.12, 88], [-15.3, 88], [-15.2, 66], [-15.95, 64]], [[-15.92, 60], [-15.16, 62], [-14.86, 38], [-15.62, 34]], [[-15.56, 30], [-14.8, 34], [-14.35, 12], [-15.1, 6]], [[-15.12, 86], [-14.62, 86], [-14.55, 68], [-15.04, 67]], [[-14.98, 62], [-14.5, 63], [-14.3, 46], [-14.72, 43]], [[-14.1, 32], [-13.55, 32], [-13.55, 14], [-14.0, 13]],
      [[-17.35, -30], [-16.72, -26], [-16.72, -50], [-17.35, -55]], [[-17.35, -60], [-16.72, -54], [-16.72, -87], [-17.35, -87]], [[-17.35, 2], [-16.72, -2], [-16.72, -22], [-17.35, -25]], [[-16.66, -26], [-16.0, -28], [-16.0, -50], [-16.66, -50]], [[-16.66, -54], [-16.0, -54], [-16.0, -87], [-16.66, -87]]],
    LE: function (x) { return x < 5.2 ? -6.4 + (x - 1.5) * 1.11 : x < 9.4 ? -2.293 + (x - 5.2) * 0.76 : 0.9 + (x - 9.4) * 0.58; }, TE: function (x) { return x < 5.2 ? 5.6 + (x - 1.5) * 0.12 : x < 13 ? 6.04 + (x - 5.2) * 0.27 : 8.15 + (x - 13) * 0.05; }, Y: function (x) { return -0.55 + (x - 1.5) / 16.8 * 0.15; }, T: function (x) { return 0.15 - (x - 1.5) / 16.8 * 0.085 + 0.03 * Math.exp(-(x - 1.2) * 1.6); },
    xs: [1.1, 2, 3.3, 5.2, 6.2, 7.2, 9.4, 11.6, 13.8, 16.2, 18.2], mouths: [{ a: 1.72, b: 4.92, h: 0.47, p: 5, d: 2.6 }], vanes: [2.55, 3.32, 4.1], round: 0.1, span: 18.3,
    cuts: [{ a: 5.3, b: 9.6, f: 0.76, fl: 1 }, { a: 9.7, b: 13.6, f: 0.72, r: .8 }, { a: 13.62, b: 17.4, f: 0.7, r: 1 }],
    pipes: [[2.5, -0.6, 7.5, 0.55], [3.85, -0.6, 7.7, 0.55]], fairZ: [2.5, 7.4], exZ: 0.4,
    fin: { h0: 1.1, h1: 6.25, LE: function (h) { return 8.4 + (h - 1.3) / 4.9 * 5.2; }, TE: function (h) { return 15.2 + (h - 1.3) / 4.9 * 2.0; }, t: 0.09, cut: { a: 1.9, b: 5.5, f: 0.74 }, flash: [3.0, 11.7, 1.6] },
    tail: null, plane: { a: 0.12, b: 6.0, LE: function (x) { return 13.55 + x * 0.85; }, TE: function (x) { return 16.85 + x * 0.56; }, Y: function (x) { return 6.2 + x * 0.27; }, t: 0.085, cut: { a: 0.5, b: 5.7, f: 0.62 } },
    roundel: [13.4, 5.0, 1.2], fusR: [-9.4, 6, 0.85], ser: [8.3, 2, 3.2], bay: [-6.5, 4.5, 1.1], top: 0.5, bombY: -0.81, probe: [1.15, -15.9, -18.7],
    nose: { z: -12.8, r: .42, w: .26 }, main: { x: 5.6, z: 1.6, r: .45, rows: 4, cols: 2 }, hatch: [1.4, -0.6, -13.4], tailZ: 17.6, noseZ: -17.6, wingY: -0.5, radome: null, tailL: [0.45, 17.8], hatches: [[-1, -13.4, -22, 1.0, 1.5]]
  },
  valiant: {
    body: [[-16.5, .04, -.2, -.28, -.24], [-16.2, .42, .15, -.68, -.24], [-15.4, .87, .62, -1.1, -.2], [-14.2, 1.23, 1.04, -1.4, -.12], [-12.6, 1.45, 1.42, -1.54, -.02], [-11, 1.5, 1.55, -1.55, 0], [-5.5, 1.5, 1.55, -1.55, 0], [5, 1.5, 1.55, -1.55, 0], [6, 1.5, 1.55, -1.54, 0], [10, 1.36, 1.5, -1.3, .1], [13.5, .98, 1.3, -.75, .25], [15.8, .58, 1.0, -.2, .38], [16.4, .3, .72, .12, .42], [16.55, .03, .45, .4, .42]],
    hood: [[-14.1, .08, 1.0, .5, .8], [-13.5, .55, 1.42, .5, .9], [-12.7, .87, 1.94, .5, 1.0], [-11.7, .97, 2.14, .6, 1.05], [-10.4, .88, 2.06, .7, 1.05], [-9, .62, 1.84, .8, 1.1], [-7.4, .08, 1.58, 1.2, 1.35]],
    panes: [[[-13.62, 90], [-12.8, 90], [-12.78, 74], [-13.58, 72]], [[-13.55, 68], [-12.76, 71], [-12.62, 45], [-13.36, 36]], [[-13.32, 32], [-12.58, 41], [-12.34, 14], [-13.02, 6]], [[-12.5, 42], [-11.75, 43], [-11.75, 14], [-12.26, 14]], [[-11.65, 41], [-10.95, 40], [-10.95, 15], [-11.65, 15]], [[-12.6, 87], [-12.05, 87], [-12.05, 66], [-12.58, 67]]],
    LE: function (x) { return x < 6 ? -4.6 + (x - 1.4) * 1.0 : x < 11 ? (x - 6) * 0.62 : 3.1 + (x - 11) * 0.45; }, TE: function (x) { return 5.4 + (x - 1.4) * 0.13; }, Y: function (x) { return 0.95 - (x - 1.4) / 16 * 0.05; }, T: function (x) { return 0.13 - (x - 1.4) / 16 * 0.05 + 0.02 * Math.exp(-(x - 1.2) * 1.6); },
    xs: [1.0, 1.6, 3, 4.6, 6, 7.2, 8.5, 11, 14.2, 17.3], mouths: [{ a: 1.72, b: 3.1, h: 0.4, p: 2.8, d: 2.2 }, { a: 3.24, b: 4.62, h: 0.39, p: 2.8, d: 2.2 }], vanes: [], round: 0.1, span: 17.42,
    cuts: [{ a: 5.0, b: 8.0, f: 0.76, fl: 1 }, { a: 8.02, b: 11, f: 0.76, fl: 1 }, { a: 11.1, b: 16.7, f: 0.74, r: 1 }],
    pipes: [[2.4, 0.8, 6.95, 0.47], [3.8, 0.8, 7.2, 0.47]], fairZ: [1.6, 6.85], exZ: 0.4,
    fin: { h0: 1.1, h1: 6.92, LE: function (h) { return 9.6 + (h - 1.3) / 5.6 * 4.3; }, TE: function (h) { return 16.2 + (h - 1.3) / 5.6 * 0.9; }, t: 0.095, cut: { a: 3.75, b: 6.5, f: 0.72 }, flash: [2.15, 12.3, 1.6] },
    plane: { a: 0.12, b: 5.35, LE: function (x) { return 12.0 + x * 0.62; }, TE: function (x) { return 15.4 + x * 0.28; }, Y: function (x) { return 3.1 + x * 0.17; }, t: 0.085, cut: { a: 0.7, b: 5.0, f: 0.64 } },
    roundel: [13.6, 5.0, 1.15], fusR: [-7.6, 2, 0.85], ser: [9.3, 4, 3.0], bay: [-5.5, 5.0, 1.05], top: 0.75, bombY: -0.7, probe: [0.1, -15.9, -19],
    nose: { z: -12.6, r: .42, w: .26 }, main: { x: 4.3, z: 0.6, r: .55, rows: 2, cols: 1, w: 0.42 }, hatch: [1.2, -1.0, -11.0], tailZ: 16.6, noseZ: -16.5, wingY: 0.95, radome: null, tailL: [0.42, 16.7], hatches: [[-1, -11, -20, 1.0, 1.45]], tanks: 9.2
  }
};
function up(x, y, z) { return [x, y, z]; } function lt(x, y, z) { return [-x, y, z]; } function vert(h, t, z) { return [t, h, z]; }
var ACT = []; // every aeroplane that is alive, so its moving parts can be worked each frame
function vbomber(type, P, pi, opt, A) {
  var D = VB[type], g = new THREE.Group(), bag = new Bag(), u = { type: type, gearH: A.gearH }, body = new Body(D.body), wo, fo, po, i, nA = LITE ? 26 : 44, pale = !!P.pale, F1 = D.fin;
  var sheet = { x: null }, r = {}; function regs(sh) { r.top = Reg(sh, 0, 0, 1024, 1, D.span + 0.2, D.LE(1.1) - 0.2, 11.3, "wing"); r.bot = Reg(sh, 1024, 0, 1024, 1, D.span + 0.2, D.LE(1.1) - 0.2, 11.3, "wing"); var fz0 = F1.LE(F1.h0) - 0.2, fz1 = F1.TE(F1.h1) + 0.9; r.fL = Reg(sh, 0, 1024, 682, F1.h0, F1.h1 + 0.2, fz0, fz1, "finL"); r.fR = Reg(sh, 682, 1024, 682, F1.h0, F1.h1 + 0.2, fz0, fz1, "finR"); r.tp = Reg(sh, 1364, 1024, 682, 0, 6.4, D.plane ? D.plane.LE(0) - 0.2 : 0, D.plane ? D.plane.TE(6.2) + 0.2 : 6, "wing"); }
  regs(sheet);
  wo = { xs: D.xs, LE: D.LE, TE: D.TE, Y: D.Y, T: D.T, mouths: D.mouths, cuts: D.cuts, round: D.round, map: up, uv: function (x, z, top) { return (top ? r.top : r.bot).uv(x, z); } };
  fo = { fin: 1, xs: [F1.h0, F1.h0 + 0.6, lerp(F1.h0, F1.h1, 0.33), lerp(F1.h0, F1.h1, 0.66), F1.h1], LE: F1.LE, TE: F1.TE, Y: function () { return 0; }, T: function (h) { return F1.t + 0.04 * Math.exp(-(h - F1.h0) * 2); }, cuts: [F1.cut], up: 1, dn: 1, round: 0.07, map: vert, flip: true, uv: function (h, z, top) { return (top ? r.fR : r.fL).uv(h, z); } };
  if (D.plane) po = { xs: [D.plane.a, 1.4, 2.8, 4.2, D.plane.b], LE: D.plane.LE, TE: D.plane.TE, Y: D.plane.Y, T: function () { return D.plane.t; }, cuts: [D.plane.cut], up: 1, dn: 1, round: 0.07, map: up, uv: function (x, z) { return r.tp.uv(x, z); } };
  var sk = skins(type + pi, function () {
    var F = FusPen(body, P, { split: P.camo ? -12 : -17 }), x = F.x, sh = Sheet(P), rr0 = r; regs(sh);
    if (D.radome != null || type !== "vulcan") { if (P.radome) { var rz = D.radome != null ? D.radome : null; if (rz != null) { x.fillStyle = "#24272a"; x.fillRect(0, 0, F.px(rz), FH); } } }
    F.grime(P.metal > 0.5 ? 0.8 : 1); D.hatches.forEach(function (h) { F.hatch(h[0], h[1], h[2], h[3], h[4]); });
    [[1, -4.2, 30, .8, .5], [-1, -3, 24, .7, .5], [1, 6.4, -24, .9, .6], [-1, 6.9, -24, .9, .6], [1, 10.4, 16, .6, .5], [-1, 1.8, 40, 1.1, .5], [1, 1, 52, .5, .5], [-1, -6.6, 50, .8, .5]].forEach(function (h) { if (Math.abs(h[1] - D.ser[0]) < 2.4 && h[2] < 30) return; F.hatch(h[0], h[1], h[2], h[3], h[4]); });
    // the wing root is oily and warm behind the engines
    [1, -1].forEach(function (s) { for (var n = 0; n < 7; n++) streak(x, F.px(rr(5, 8)), F.py(s, rr(-34, -4)), FH / 60, rr(2, 6) * F.mz, "42,36,30", 0.13);
      F.side(s, D.fusR[0], D.fusR[1], function (c) { roundelRAF(c, 0, 0, D.fusR[2], pale); }); F.side(s, D.ser[0], D.ser[1], function (c) { txt(c, A.serial, 0.62, pale ? "#7d9dc2" : "#14181c", D.ser[2]); });
      F.side(s, D.hatches[0][1] + (s > 0 ? 1.9 : -1.9), 12, function (c) { c.fillStyle = "#c02a2a"; c.fillRect(-0.22, -0.1, 0.44, 0.045); c.fillRect(-0.16, 0, 0.32, 0.04); }); });
    if (!P.metal || P.metal < 0.5) [1, -1].forEach(function (s) { F.side(s, D.hood ? D.hood[4][0] : -13, D.hood ? 30 : 8, function (c) { c.strokeStyle = "rgba(190,150,30,.8)"; c.lineWidth = 0.035; c.strokeRect(-0.35, -0.2, 0.7, 0.4); }); });
    // wings
    r.top.fill(P, P.top, true); r.bot.fill(P, P.belly, false); r.fL.fill(P, P.top, true); r.fR.fill(P, P.top, true); r.tp.fill(P, P.top, true);
    plan(r.top, { LE: D.LE, TE: D.TE, cuts: D.cuts, hinge: 0.8 }, P); plan(r.bot, { LE: D.LE, TE: D.TE, cuts: D.cuts, hinge: 0.8 }, P, 1.7);
    var fopt = { LE: F1.LE, TE: F1.TE, cuts: [F1.cut], hinge: 0.75, fin: 1, ribs: 0.62 }; plan(r.fL, fopt, P); plan(r.fR, fopt, P); if (D.plane) plan(r.tp, { LE: D.plane.LE, TE: D.plane.TE, cuts: [D.plane.cut], hinge: 0.64, ribs: 0.7 }, P);
    [r.top, r.bot].forEach(function (q, n) { q.draw(function (c) { roundelRAF(c, D.roundel[0], D.roundel[1], D.roundel[2], pale);
      // undercarriage doors, airbrakes, soot round the jet pipes, a shadow where the wing meets the body
      if (n) { c.strokeStyle = "rgba(14,18,22,.6)"; c.lineWidth = 0.04; var m = D.main, w = m.rows * m.r * 1.15 + 0.4; c.strokeRect(m.x - 0.75, m.z - w, 1.5, w * 2); c.beginPath(); c.moveTo(m.x, m.z - w); c.lineTo(m.x, m.z + w); c.stroke(); } else { c.strokeStyle = "rgba(20,26,32,.5)"; c.lineWidth = 0.035; c.strokeRect(5.4, D.LE(5.4) + 3.1, 1.7, 0.42); c.strokeRect(5.4, D.LE(5.4) + 3.9, 1.7, 0.42); }
      var gr = c.createLinearGradient(1.1, 0, 2.2, 0); gr.addColorStop(0, "rgba(26,30,36,.5)"); gr.addColorStop(0.4, "rgba(26,30,36,.32)"); gr.addColorStop(1, "rgba(26,30,36,0)"); c.fillStyle = gr; c.fillRect(1, -9, 1.3, 22);
      D.pipes.forEach(function (p) { var z = D.TE(p[0]), g2 = c.createLinearGradient(0, z - 3.2, 0, z); g2.addColorStop(0, "rgba(40,32,26,0)"); g2.addColorStop(1, "rgba(40,32,26,.42)"); c.fillStyle = g2; c.fillRect(p[0] - 0.62, z - 3.2, 1.24, 3.4); }); }); });
    [r.fL, r.fR].forEach(function (q) { q.draw(function (c, me) { var f = F1.flash, w = f[2], w3 = w / 3, p = q === r.fL ? 1 : 1, C = me.C(f[0], f[1]); c.save(); c.translate(C[0], C[1]); var cl = pale ? ["#dd9a98", "#e6e6e2", "#8fb0d2"] : ["#b81a2a", "#ecebe4", "#1c3578"]; for (var k = 0; k < 3; k++) { c.fillStyle = cl[k]; c.fillRect(-w / 2 + k * w3, -w / 2, w3 + 0.01, w); } c.restore();
      if (F1.cap) { c.fillStyle = "rgba(60,58,52,.28)"; c.fillRect(F1.LE(F1.h0), -F1.h1 - 0.4, 12, F1.h1 + 0.4 - F1.cap); } }); });
    sh.podDraw(0, 6, function (c, ox, oy, kx) { var g2 = c.createLinearGradient(ox + kx * 3.5, 0, ox + 1012, 0); g2.addColorStop(0, "rgba(46,36,28,0)"); g2.addColorStop(1, "rgba(46,36,28,.6)"); c.fillStyle = g2; c.fillRect(ox + kx * 3.5, 1700, 1012, 350); }); sh.podDraw(1, 9.6);
    regs(sheet); return [F.c, sh.c]; });
  var M = mats(P, sk), hole = opt.tanker ? null : { z0: D.bay[0], z1: D.bay[1], w: D.bay[2] };
  bag.add("fu", body.geo(nA, LITE ? 1.4 : 0.7, hole));
  var glassOn = body; if (D.hood) { glassOn = new Body(D.hood); bag.add("pt", glassOn.geo(LITE ? 20 : 34, LITE ? 0.6 : 0.3)); }
  D.panes.forEach(function (q) { [1, -1].forEach(function (s) { bag.add("bk", pane(glassOn, grow4(q), s, 0.008), { c: 0x565c60 }); bag.add("gl", pane(glassOn, q, s, 0.018), { c: 0x2a3a48 }); }); });
  // wings with their open intakes and the vanes that share the air between two engines
  var ctl = [], left = Object.assign({}, wo, { map: lt, flip: true }); bag.add("wi", wing(wo)); bag.add("wi", wing(left));
  [1, -1].forEach(function (s) {
    D.vanes.forEach(function (x) { var le = D.LE(x); bag.add("be", box(0.07, D.mouths[0].h * 1.94, 1.5), { x: x * s, y: D.Y(x) + 0.02, z: le + 0.92 }); bag.add("pt", rod([x * s, D.Y(x) - D.mouths[0].h * 0.96, le + 0.17], [x * s, D.Y(x) + D.mouths[0].h, le + 0.17], 0.035, 0.035, 6)); });
    D.cuts.forEach(function (c) { ctl.push({ o: flapOf(s > 0 ? wo : left, c, M.wi, g), p: c.p || 0, r: (c.r || 0) * s, f: c.fl || 0 }); });
    D.pipes.forEach(function (p) { var a = D.fairZ[0], b = D.fairZ[1], y = p[1]; bag.add("wi", new Body([[a, .05, y + .05, y - .05, y], [lerp(a, b, .3), p[3] * 1.02, y + p[3] * .9, y - p[3] * 1.0, y], [lerp(a, b, .7), p[3] * 1.3, y + p[3] * 1.18, y - p[3] * 1.22, y], [b, p[3] * 1.1, y + p[3] * 1.08, y - p[3] * 1.08, y], [b + 0.02, p[3] * 0.95, y + p[3] * 0.95, y - p[3] * 0.95, y]]).geo(LITE ? 14 : 22, 0.8, null, sheetPod(0)), { x: p[0] * s }); nozzle(bag, p[0] * s, y, p[2], p[3], 0.4); });
    if (D.tanks) { var tx = D.tanks, tz = D.LE(tx) + 1.4; bag.add("wi", new Body([[-4.8, .02, .02, -.02, 0], [-4.4, .24, .24, -.24, 0], [-3.2, .5, .5, -.5, 0], [-0.8, .64, .64, -.64, 0], [1.6, .62, .62, -.62, 0], [3.4, .42, .42, -.42, 0], [4.8, .02, .02, -.02, 0]]).geo(LITE ? 14 : 24, 0.7, null, sheetPod(1)), { x: tx * s, y: 0.3, z: tz }); bag.add("pt", new Body([[-1.8, .02, .7, -.2, 0.2], [-1.0, .1, .7, -.2, 0.2], [1, .11, .7, -.2, 0.2], [2.4, .02, .7, -.2, 0.2]]).geo(12, 0.8), { x: tx * s, y: 0.35, z: tz }); }
  });
  bag.add("wi", wing(fo)); ctl.push({ o: flapOf(fo, F1.cut, M.wi, g), y: 1 });
  if (po) { var pl = Object.assign({}, po, { map: lt, flip: true }); bag.add("wi", wing(po)); bag.add("wi", wing(pl)); ctl.push({ o: flapOf(po, D.plane.cut, M.wi, g), p: 1 }, { o: flapOf(pl, D.plane.cut, M.wi, g), p: 1 }); }
  if (type === "victor") { bag.add("pt", new Body([[13.0, .02, .02, -.02, 0], [13.7, .22, .24, -.22, 0], [15.2, .3, .3, -.3, 0], [17, .2, .2, -.2, 0], [17.9, .02, .02, -.02, 0]]).geo(18, 0.5), { y: 6.24 });
    bag.add("pt", new Body([[5.6, .02, 1.5, 1.3, 1.4], [6.4, .26, 1.95, 1.2, 1.5], [8.4, .3, 2.1, 1.1, 1.5], [10.6, .12, 1.9, 1.0, 1.4]]).geo(16, 0.6)); bag.add("bk", new THREE.CircleGeometry(0.17, 14), { y: 1.68, z: 5.92, ry: Math.PI, s: [1, 0.8, 1], c: 0x101214 }); }   // cooling intake at the root of the fin
  if (type !== "victor") { var bz = type === "vulcan" ? -10.5 : -12.3; bag.add("pt", new Body([[bz - 1.9, .1, -.95, -1.26, -1.1], [bz - 1.5, .42, -.95, -1.62, -1.1], [bz - 0.7, .52, -.95, -1.82, -1.1], [bz + 0.8, .46, -.95, -1.78, -1.1], [bz + 1.9, .06, -.95, -1.5, -1.3]]).geo(LITE ? 14 : 22, 0.4)); // the visual bomb aimer's blister, with his flat window
    bag.add("bk", box(0.62, 0.34, 0.03), { y: -1.5, z: bz - 1.63, rx: 0.62, c: 0x565c60 }); bag.add("gl", box(0.54, 0.27, 0.035), { y: -1.5, z: bz - 1.64, rx: 0.62, c: 0x2a3a48 }); }
  // refuelling probe, pitot heads, aerials, static wicks
  var pb = D.probe; bag.add("pt", rod([0, pb[0], pb[1] + 1.2], [0, pb[0], pb[1] - 0.9], 0.14, 0.085), {}); bag.add("mt", rod([0, pb[0], pb[1] - 0.9], [0, pb[0], pb[2] + 0.42], 0.07, 0.055), { c: 0xb9c0c5 }); bag.add("mt", lathe([[0, 0.04], [0.05, 0.075], [0.2, 0.11], [0.34, 0.11], [0.45, 0.06]], 12), { y: pb[0], z: pb[2], c: 0xd8dde0 }); u.probe = new THREE.Vector3(0, pb[0], pb[2]);
  [[1, D.noseZ + 2.5, -8], [-1, D.noseZ + 2.5, -8]].forEach(function (q) { var p = body.pt(q[1], (q[0] > 0 ? q[2] : 180 - q[2]) * D2R); bag.add("mt", rod(p, [p[0] + q[0] * 0.22, p[1], p[2] - 0.05], 0.025), { c: 0x9aa0a4 }); bag.add("mt", rod([p[0] + q[0] * 0.22, p[1], p[2] + 0.1], [p[0] + q[0] * 0.22, p[1], p[2] - 0.5], 0.022), { c: 0x9aa0a4 }); });
  [[-4.6, 1], [2.6, 1], [7.2, -1], [-7.4, -1]].forEach(function (q) { var s = body.at(q[0]); bag.add("bk", new Body([[-0.28, .01, .34, 0, 0.1], [0, .035, .36, 0, 0.1], [0.3, .01, .34, 0, 0.1]]).geo(8, 0.2), { y: q[1] > 0 ? s[1] - 0.03 : s[2] + 0.03, z: q[0], s: [1, q[1], 1], c: 0x3a3e42 }); });
  bag.add("bk", new THREE.SphereGeometry(0.24, 14, 8, 0, TAU, 0, 1.4), { y: body.at(-5.8)[1] - 0.06, z: -6.0, c: 0x23282c });
  // bomb bay and doors
  if (!opt.tanker) { var dl = bayDoor(body, hole, -1, M), dr = bayDoor(body, hole, 1, M), hy = dl.position.y, mid = (D.bay[0] + D.bay[1]) / 2; u.bay = [D.bay[0], D.bay[1]]; u.bayW = D.bay[2]; u.bayY = hy; bay(bag, D.bay, D.bay[2], hy, D.top); g.add(dl); g.add(dr); u.doorL = dl; u.doorR = dr; u.bombs = [];
    if (type === "valiant") [-0.45, 0.45].forEach(function (x) { var b = b28(); b.position.set(x, D.bombY, mid); g.add(b); u.bombs.push(b); bag.add("bk", box(0.14, 0.5, 2.0), { x: x, y: D.bombY + 0.48, z: mid, c: 0x4a5248 }); }); else { var ys = yellowSun(); ys.position.set(0, D.bombY, mid); g.add(ys); u.bombs.push(ys); bag.add("bk", box(0.3, 0.5, 2.8), { y: D.bombY + 0.8, z: mid, c: 0x4a5248 }); [-1, 1].forEach(function (q) { bag.add("bk", new THREE.TorusGeometry(0.66, 0.04, 6, 20, Math.PI), { y: D.bombY, z: mid + q, c: 0x4a5248 }); }); } }
  else { // the Mk 16 hose drum unit in the bomb bay, with its signal lights
    bag.add("pt", new Body([[-0.3, .04, -1.3, -1.5, -1.4], [0.5, .74, -1.2, -1.82, -1.4, 3, 3], [3.4, .78, -1.2, -1.95, -1.4, 3, 3], [4.6, .3, -1.2, -1.75, -1.4, 3, 3]]).geo(24, 0.4)); bag.add("bk", new THREE.CircleGeometry(0.24, 18), { y: -1.68, z: 4.42, c: 0x0c0d0e, rx: 0.25 }); bag.add("mt", new THREE.TorusGeometry(0.25, 0.035, 6, 20), { y: -1.68, z: 4.42, c: 0xaab0b4, rx: 0.25 }); u.lights = [0xff3030, 0xffb020, 0x30ff60].map(function (c, n) { var L = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.5) })), q = lamp(L, c, 0, -0.05, 0.15, 1.3); q.userData.keep = 1; L.position.set(-0.4 + n * 0.4, -1.93, 3.75); g.add(L); bag.add("bk", new THREE.SphereGeometry(0.12, 8, 6), { x: -0.4 + n * 0.4, y: -1.9, z: 3.75, c: 0x26282a }); return L; }); u.hosePivot = new THREE.Vector3(0, -1.7, 4.4); }
  // undercarriage
  var gear = new THREE.Group(), n = D.nose, m = D.main, GH = A.gearH; leg({ x: 0, y: -0.9, z: n.z, h: GH - 0.9 - n.r, r: n.r, rows: 1, cols: 2, w: n.w, track: 0.5, fold: [-1.7, 0], doors: [[0.62, -0.75, 0.5, 0.04, 0.95, 1.9, 0.16], [-0.62, -0.75, 0.5, 0.04, 0.95, 1.9, -0.16]] }, M, gear);
  [1, -1].forEach(function (s) { var wy = D.Y(m.x) - 0.15; leg({ x: m.x * s, y: wy, z: m.z, h: GH + wy - m.r, r: m.r, rows: m.rows, cols: m.cols, w: m.w || 0.27, track: 0.6, k: 1.25, side: s, fold: type === "valiant" ? [0, 1.5 * s] : [-1.5, 0], doors: [[0.82 * s, -0.62, 0, 0.05, 1.0, m.rows * m.r * 2.3, 0.14 * s]] }, M, gear); });
  g.add(gear); bag.build(M, g);
  // lights
  var k = lampK(), bl = [], y0 = D.Y(D.span); lamp(g, 0xff2a1c, -D.span, y0, D.LE(D.span) + 0.7, 1.1 * k); lamp(g, 0x2cff66, D.span, y0, D.LE(D.span) + 0.7, 1.1 * k); var tl = D.tailL || D.tail; lamp(g, 0xffffff, 0, tl[0], tl[1] + 0.1, 0.9 * k); lamp(g, 0xff2a1a, 0, body.at(1)[1] + 0.15, 1, 1.5 * k, bl); lamp(g, 0xff2a1a, 0, body.at(7)[2] - 0.12, 7.4, 1.5 * k, bl);
  finish(g, u, M, ctl, bl, { gear: gear, exhaust: exhOf(D.pipes, D.exZ), land: [[m.x - 1.4, D.Y(5) - 0.55, D.LE(5) + 2], [-m.x + 1.4, D.Y(5) - 0.55, D.LE(5) + 2]], trail: D.pipes.map(function (p) { return p; }) });
  u.hatch = new THREE.Vector3(D.hatch[0], D.hatch[1], D.hatch[2]); u.tailZ = D.tailZ; u.noseZ = D.noseZ; u.wingY = D.wingY; g.userData = u; return g;
}
function grow4(q) { var cz = 0, ce = 0; q.forEach(function (p) { cz += p[0] / 4; ce += p[1] / 4; }); return q.map(function (p) { return [p[0] + Math.sign(p[0] - cz) * 0.055, p[1] + Math.sign(p[1] - ce) * 3]; }); }
function sheetPod(n) { return function (u, v) { return [(n * 1024 + 6 + u * 1012) / 2048, 1 - (1714 + (1 - v) * 326) / 2048]; }; }
function exhOf(p, d) { var o = []; [1, -1].forEach(function (s) { p.forEach(function (q) { o.push(new THREE.Vector3(q[0] * s, q[1], q[2] + d)); }); }); return o; }

/* ================= weapons ================= */
var WM = null; function wm() { if (!WM) WM = {}; var env = X.env(), k = env ? env.uuid : 0; if (WM.k !== k) { WM.k = k; WM.mt = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.42, envMap: env || null, envMapIntensity: 0.6 }); WM.sh = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.34, envMap: env || null }); WM.bk = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.85 }); WM.gl = WM.sh; WM.em = new THREE.MeshBasicMaterial({ vertexColors: true }); } return WM; }
// one flat fin with a sharp edge: root chord, tip chord, sweep, span; base on the X-Z plane growing along +Y
function finG(rc, tc, sw, sp, th) { var h = th / 2, p = [[0, 0, 0], [h, 0, rc * 0.3], [h, 0, rc * 0.85], [0, 0, rc], [-h, 0, rc * 0.85], [-h, 0, rc * 0.3]], q = [[0, sp, sw], [h * 0.5, sp, sw + tc * 0.3], [h * 0.5, sp, sw + tc * 0.85], [0, sp, sw + tc], [-h * 0.5, sp, sw + tc * 0.85], [-h * 0.5, sp, sw + tc * 0.3]], P = [], i; function tri(a, b, c) { P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); } for (i = 0; i < 6; i++) { var j = (i + 1) % 6; tri(p[i], q[i], p[j]); tri(p[j], q[i], q[j]); if (i > 1) tri(q[0], q[i], q[i - 1]); } var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; }
function fins(bag, key, n, a0, r, z, f, c) { for (var i = 0; i < n; i++) { var a = a0 + i * TAU / n, m = new THREE.Matrix4().makeRotationZ(a - Math.PI / 2); m.setPosition(Math.cos(a) * r, Math.sin(a) * r, z); bag.add(key, finG(f[0], f[1], f[2], f[3], f[4]), { m: m, c: c }); } }
// B28 thermonuclear weapon, the laydown version with a parachute in the tail
function b28() { var g = new THREE.Group(), b = new Bag(); b.add("mt", lathe([[-1.52, .2], [-1.25, .255], [-1, .26], [1.05, .26], [1.55, .2], [1.8, .185], [1.83, .17], [1.83, 0]]), { c: 0xc9ccca }); b.add("bk", lathe([[-1.86, 0], [-1.83, .07], [-1.7, .155], [-1.52, .201]]), { c: 0x6b4a35 }); [[-.95, 0xb99a20], [-1.02, 0x8b2a22], [.2, 0x7e8488], [1.06, 0x7e8488]].forEach(function (q) { b.add("bk", lathe([[q[0], .262], [q[0] + .015, .267], [q[0] + .06, .267], [q[0] + .075, .262]]), { c: q[1] }); }); [-.3, .3].forEach(function (z) { b.add("sh", new THREE.TorusGeometry(.05, .016, 5, 10), { y: .29, z: z, ry: Math.PI / 2, c: 0x8d9498 }); }); fins(b, "mt", 4, Math.PI / 4, .19, 1.1, [.72, .5, .2, .3, .035], 0xb4b8ba); b.add("bk", lathe([[1.84, .15], [1.86, .12], [1.86, 0]]), { c: 0x2b2d2b }); return b.build(wm(), g); }
// Yellow Sun Mk 2: a blunt white drum 6.4 m long and 1.2 m wide, the flat nose slowed it as it fell
function yellowSun() { var g = new THREE.Group(), b = new Bag(), s = LITE ? 20 : 32; b.add("mt", lathe([[-2.95, .585], [-2.7, .6], [2.2, .6], [2.7, .53], [3.05, .38], [3.2, .24], [3.2, 0]], s), { c: 0xc9cbc7 }); b.add("mt", lathe([[-3.22, 0], [-3.22, .34], [-3.18, .46], [-3.08, .55], [-2.95, .586]], s), { c: 0xaeb1ad }); [-2.6, -1.2, .4, 1.6].forEach(function (z) { b.add("sh", lathe([[z, .601], [z + .01, .606], [z + .07, .606], [z + .08, .601]], s), { c: 0x8f959a }); }); for (var i = 0; i < 18; i++) b.add("bk", box(.025, .025, .02), { x: Math.cos(i * TAU / 18) * .5, y: Math.sin(i * TAU / 18) * .5, z: -3.17, c: 0x5a5e60 }); [-.7, .7].forEach(function (z) { b.add("sh", new THREE.TorusGeometry(.09, .025, 6, 12), { y: .66, z: z, ry: Math.PI / 2, c: 0x6e7478 }); }); fins(b, "mt", 4, Math.PI / 4, .42, 1.75, [1.3, .95, .3, .55, .05], 0xb9bcb8); b.add("bk", box(.5, .012, .3), { y: .6, z: 1.0, c: 0x8b2a22 }); return b.build(wm(), g); }

/* ================= life: control surfaces, undercarriage, heat, lights, smoke and contrails ================= */
function trailTex() { if (!NOISE) { var c = canvas(256, 32), x = c.getContext("2d"), im = x.createImageData(256, 32), i, j; seed = 9; var ph = [rr(0, 6), rr(0, 6), rr(0, 6), rr(0, 6)]; for (j = 0; j < 32; j++) for (i = 0; i < 256; i++) { var u = i / 256 * TAU, v = Math.abs(j - 15.5) / 15.5, n = 0.55 + 0.2 * Math.sin(u * 3 + ph[0] + j * 0.16) + 0.16 * Math.sin(u * 7 + ph[1] - j * 0.25) + 0.12 * Math.sin(u * 13 + ph[2] + j * 0.4) + 0.1 * Math.sin(u * 23 + ph[3]), a = clamp((1 - Math.pow(v, 1.6)) * n * (1.25 - v * 0.6), 0, 1), k = (j * 256 + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = a * 255 * Math.min(1, (1 - v) * 4); } x.putImageData(im, 0, 0); NOISE = new THREE.CanvasTexture(c); NOISE.wrapS = THREE.RepeatWrapping; } return NOISE; }
// a trail is two crossed ribbons fixed behind the engine, with drifting wisps painted on them
function trails(list, len, w0, w1, col, op, z0) {
  var p = [], uv = [], c = [], ix = [], N = 12, C = new THREE.Color(col); list.forEach(function (e) { for (var q = 0; q < 2; q++) { var b = p.length / 3; for (var i = 0; i <= N; i++) { var t = i / N, z = e.z + (z0 || 0) + len * t * t, w = lerp(w0, w1, Math.sqrt(t)), a = Math.min(1, t * 9) * Math.pow(1 - t, 1.3), y = e.y - (z0 ? 0 : t * w1 * 0.1); [-1, 1].forEach(function (s) { p.push(e.x + (q ? 0 : s * w), y + (q ? s * w : 0), z); uv.push((z - e.z) / (w1 * 9), s * 0.5 + 0.5); c.push(C.r, C.g, C.b, a); }); if (i < N) { var k = b + i * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } } } });
  var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 4)); g.setIndex(ix);
  var t2 = trailTex().clone(); t2.needsUpdate = true; var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t2, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: op })); m.frustumCulled = false; m.userData.noShadow = true; m.renderOrder = 6; return m;
}
function finish(g, u, M, ctl, bl, o) {
  u.exhaust = o.exhaust; u.gear = o.gear; u.air = { M: M, ctl: ctl, blink: bl, t: rr(0, 1.3), th: 0.6, p: 0, r: 0, y: 0, f: 0, gk: 1, vis: null, len: o.smoke || 46 }; u.mats = []; u.geos = [];
  var pairs = [], e = o.exhaust, i; for (i = 0; i < e.length; i += o.single ? 1 : 2) pairs.push(o.single ? e[i] : new THREE.Vector3((e[i].x + e[i + 1].x) / 2, (e[i].y + e[i + 1].y) / 2, Math.max(e[i].z, e[i + 1].z))); u.air.pairs = pairs;
  u.air.fire = new THREE.Group(); e.forEach(function (q) { var s = lamp(u.air.fire, 0xff8a44, q.x, q.y, q.z - 0.35, 2.2); s.material.opacity = 0; }); g.add(u.air.fire);
  if (o.land) { u.air.land = new THREE.Group(); o.land.forEach(function (q) { lamp(u.air.land, 0xfff2d8, q[0], q[1], q[2], 2.6); u.air.land.add(beam(q)); }); u.air.land.visible = false; g.add(u.air.land); }
  if (!u.lights) u.lights = null; ACT.push(g);
}
function beam(q) { if (!SPOT) { SPOT = canvas(8, 64); var x = SPOT.getContext("2d"), gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, "rgba(255,240,210,.85)"); gr.addColorStop(0.25, "rgba(255,240,210,.2)"); gr.addColorStop(1, "rgba(255,240,210,0)"); x.fillStyle = gr; x.fillRect(0, 0, 8, 64); SPOT = new THREE.CanvasTexture(SPOT); } var c = new THREE.ConeGeometry(3.4, 34, 20, 1, true); c.rotateX(Math.PI / 2); c.translate(0, 0, -17); c.rotateX(-0.09); var m = new THREE.Mesh(c, new THREE.MeshBasicMaterial({ map: SPOT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0.16 })); m.position.set(q[0], q[1], q[2]); m.userData.noShadow = true; return m; }
function gearPose(u) { var a = u.air, e = sm(a.gk); u.gear.children.forEach(function (l) { var f = l.userData.fold; if (!f) return; l.rotation.set(f[0] * (1 - e), 0, f[1] * (1 - e)); l.scale.setScalar(0.55 + 0.45 * e); }); u.gear.visible = a.gk > 0.03; }
function gear(b, on, snap) { var a = b && b.userData.air; if (!a) return; a.gt = on ? 1 : 0; if (snap) { a.gk = a.gt; gearPose(b.userData); } }
// o: { stick:{x,y} for the aeroplane you fly, mine: that aeroplane, thr: its throttle, alt: height, high: contrails wanted, land: lights on }
function step(dt, o) {
  var sc = X.scene(), i, t = performance.now() / 1000;
  for (i = ACT.length - 1; i >= 0; i--) { var g = ACT[i], u = g.userData, a = u.air; if (!a || (g.parent !== sc && (a.age = (a.age || 0) + 1) > 4)) { ACT.splice(i, 1); continue; }
    var me = g === o.mine, k = Math.min(1, dt * 5), px = me ? o.x : Math.sin(t * 0.7 + i) * 0.06, py = me ? o.y : Math.sin(t * 0.9 + i * 2) * 0.08, th = me ? o.thr : 0.75;
    a.p += (py - a.p) * k; a.r += (px - a.r) * k; a.th += (th - a.th) * Math.min(1, dt * 1.5); if (a.fT != null) a.f += clamp(a.fT - a.f, -dt * 0.3, dt * 0.3);
    if (a.gt != null && a.gk !== a.gt) { a.gk = clamp(a.gk + (a.gt > a.gk ? 1 : -1) * dt * 0.4, 0, 1); gearPose(u); }
    for (var j = 0; j < a.ctl.length; j++) { var c = a.ctl[j]; c.o.rotation.x = -(c.p || 0) * a.p * 0.36 - (c.r || 0) * a.r * 0.34 + (c.y || 0) * a.r * 0.24 + (c.f || 0) * a.f * 0.7; }
    a.t += dt; var on = a.t % 1.3; for (j = 0; j < a.blink.length; j++) a.blink[j].visible = j ? on > 0.65 && on < 0.79 : on < 0.14;
    var h = 0.1 + a.th * a.th * (lampK() > 1 ? 0.95 : 0.34), fl = 0.94 + 0.06 * Math.sin(t * 31 + i * 5); a.M.hot.color.setRGB(h * 1.5 * fl, h * 0.75 * fl, h * 0.42); var dk = lampK() > 1 ? 1 : 0.2; for (j = 0; j < a.fire.children.length; j++) { var s = a.fire.children[j]; s.material.opacity = a.th * dk * 0.55 * fl; s.scale.setScalar(1.5 + a.th * 1.3); }
    if (a.flame) { var fz = 0.8 + 0.25 * Math.sin(t * 47 + i) + 0.12 * Math.sin(t * 91); a.flame.scale.set(1, 1, fz); }
    if (a.land) a.land.visible = !!(me && o.land && a.gk > 0.5);
    // dirty engine smoke low down, clean white contrails high up
    if (a.pairs && HI) { if (!a.smoke) { a.smoke = trails(a.pairs, a.len, 0.55, 3.2, u.dirty ? 0x2b2826 : 0x4a4744, 0.3, 0); g.add(a.smoke); } a.smoke.visible = !o.high && a.th > 0.2; a.smoke.material.opacity = (u.dirty ? 0.3 : 0.2) * a.th * (g.visible ? 1 : 0); a.smoke.material.map.offset.x -= dt * 1.6; }
    if (o.high && a.pairs) { if (!a.con) { a.con = trails(a.pairs, 620, 0.5, 7.5, lampK() > 1.1 ? 0xd8b8a8 : 0xf4f7fa, 0.5, 26); g.add(a.con); } a.con.material.map.offset.x -= dt * 1.1; if (o.conA != null) a.con.material.opacity = o.conA; } if (a.con) a.con.visible = !!o.high;
  }
}
/* ================= the common frame for the American and Soviet aeroplanes =================
   Makes the skin, body, wings, fin and tailplane from a table of numbers; each aeroplane then adds its own parts. */
function frame(key, D, P, paintF, paintS) {
  var F1 = D.fin, r = {}, sheet = { x: null }, body = new Body(D.body), wsp = D.span + 0.3, T = D.plane, A = { D: D, body: body, r: r, bag: new Bag(), g: new THREE.Group(), ctl: [] };
  function regs(sh) { r.top = Reg(sh, 0, 0, 1024, D.x0, wsp, D.LE(D.x0) - 0.2, Math.max(D.TE(D.x0), D.TE(D.span)) + 0.2, "wing"); r.bot = Reg(sh, 1024, 0, 1024, D.x0, wsp, D.LE(D.x0) - 0.2, Math.max(D.TE(D.x0), D.TE(D.span)) + 0.2, "wing"); var a = F1.LE(F1.h0) - 0.2, b = Math.max(F1.TE(F1.h0), F1.TE(F1.h1)) + 0.2; r.fL = Reg(sh, 0, 1024, 682, F1.h0, F1.h1 + 0.2, a, b, "finL"); r.fR = Reg(sh, 682, 1024, 682, F1.h0, F1.h1 + 0.2, a, b, "finR"); r.tp = Reg(sh, 1364, 1024, 682, 0, T.b + 0.3, T.LE(0) - 0.2, T.TE(T.b) + 0.3, "wing"); }
  regs(sheet);
  A.wo = { xs: D.xs, LE: D.LE, TE: D.TE, Y: D.Y, T: D.T, cuts: D.cuts, round: D.round || 0.08, map: up, uv: function (x, z, top) { return (top ? r.top : r.bot).uv(x, z); } }; A.wl = Object.assign({}, A.wo, { map: lt, flip: true });
  A.fo = { fin: 1, xs: [F1.h0, lerp(F1.h0, F1.h1, 0.2), lerp(F1.h0, F1.h1, 0.5), F1.h1], LE: F1.LE, TE: F1.TE, Y: function () { return 0; }, T: function () { return F1.t; }, cuts: F1.cut ? [F1.cut] : [], up: 1, dn: 1, round: 0.07, map: vert, flip: true, uv: function (h, z, top) { return (top ? r.fR : r.fL).uv(h, z); } };
  A.po = { xs: [T.a, lerp(T.a, T.b, 0.35), lerp(T.a, T.b, 0.7), T.b], LE: T.LE, TE: T.TE, Y: T.Y, T: function () { return T.t; }, cuts: T.cut ? [T.cut] : [], up: 1, dn: 1, round: 0.06, map: up, uv: function (x, z) { return r.tp.uv(x, z); } }; A.pl = Object.assign({}, A.po, { map: lt, flip: true });
  A.sk = skins(key, function () { var F = FusPen(body, P, { split: P.split == null ? D.split || -24 : P.split }), sh = Sheet(P); regs(sh); if (paintF) paintF(F, F.x);
    r.top.fill(P, P.top, true); r.bot.fill(P, P.belly, false); r.fL.fill(P, P.top, true); r.fR.fill(P, P.top, true); r.tp.fill(P, P.top, true);
    plan(r.top, { LE: D.LE, TE: D.TE, cuts: D.cuts, hinge: 0.8, ribs: D.ribs }, P); plan(r.bot, { LE: D.LE, TE: D.TE, cuts: D.cuts, hinge: 0.8, ribs: D.ribs }, P, 1.6);
    var f = { LE: F1.LE, TE: F1.TE, cuts: A.fo.cuts, hinge: F1.cut ? F1.cut.f : 0.98, fin: 1, ribs: F1.ribs || 0.7 }; plan(r.fL, f, P); plan(r.fR, f, P); plan(r.tp, { LE: T.LE, TE: T.TE, cuts: A.po.cuts, hinge: T.cut ? T.cut.f : 0.98, ribs: T.ribs || 0.7 }, P);
    if (paintS) paintS(r, sh); regs(sheet); return [F.c, sh.c]; });
  A.M = mats(P, A.sk); return A;
}
// a marking laid on a wing: follows the curve of the skin
var MARKS = null;
function markMat(P) { if (!MARKS) { var c = canvas(512, 256), x = c.getContext("2d"); starBar(x, 256, 64, 56); x.save(); x.translate(256, 192); txt(x, "USAF", 92, "#1b2430", 400); x.restore(); MARKS = texOf(c); } var m = new THREE.MeshStandardMaterial({ map: MARKS, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 0.6, metalness: 0.1 }); return m; }
function mark(o, sd, top, xc, zc, w, n) { var h = w / 4; return geoOf(grid(9, 6, function (r, c) { var u = r / 8, v = c / 5, x = xc + (u - 0.5) * w * 1.0, z = zc + (v - 0.5) * h * 2 * 0.5 + (x - xc) * 0, le = o.LE(x), ch = o.TE(x) - le, f = clamp((z - le) / ch, 0.01, 0.99), th = naca(f, o.T(x)) * ch, y = o.Y(x) + (top ? th * (o.up || 1.1) + 0.02 : -th * (o.dn || 0.9) - 0.02), uu = sd > 0 ? u : 1 - u; if (!top) uu = 1 - uu; return [x * sd, y, z, uu, (n ? 0.5 : 1) - v * 0.5]; }, (sd > 0) !== top)); }
function podUV(n) { return sheetPod(n); }
// a podded jet engine with a polished lip, guide vanes and a bullet in the intake
function pod(bag, x, y, z, r, len, tail, n) { var L = LITE ? 14 : 24, f = z - len / 2, b = z + len / 2; bag.add("wi", new Body([[f + 0.1, r * .84, r * .84, -r * .84, 0], [f + 0.5, r * .97, r * .97, -r * .97, 0], [f + len * .35, r, r, -r, 0], [f + len * .68, r * .94, r * .92, -r * .94, 0], [b - 0.05, tail * 1.08, tail * 1.08, -tail * 1.08, 0], [b, tail, tail, -tail, 0]]).geo(L, 0.55, null, sheetPod(n || 0)), { x: x, y: y });
  bag.add("mt", lathe([[f + 0.75, r * .66], [f + 0.2, r * .69], [f + 0.04, r * .72], [f, r * .77], [f + 0.03, r * .82], [f + 0.14, r * .865]], L), { x: x, y: y, c: 0xd2d6d8 }); bag.add("bk", new THREE.CircleGeometry(r * .7, L), { x: x, y: y, z: f + 0.72, ry: Math.PI, c: 0x15181b }); bag.add("mt", lathe([[f + 0.2, 0.01], [f + 0.3, r * .12], [f + 0.72, r * .24]], 12), { x: x, y: y, c: 0x9aa1a6 });
  if (!LITE) for (var i = 0; i < 14; i++) { var a = i * TAU / 14; bag.add("mt", box(0.018, r * .46, 0.12), { x: x + Math.cos(a) * r * .46, y: y + Math.sin(a) * r * .46, z: f + 0.62, rz: a - Math.PI / 2, c: 0x646b70 }); }
  nozzle(bag, x, y, b + 0.3, tail * .93, 0.35); }
function pylonG(x, y0, z0, z1, y1, z2, z3, w) { return geoOf(grid(3, 13, function (r, c) { var v = r / 2, a = c / 12 * TAU, f = 0.5 - 0.5 * Math.cos(a), s = Math.sin(a), za = lerp(z0, z2, v), zb = lerp(z1, z3, v); return [x + s * w * (1 - f * 0.35), lerp(y0, y1, v), lerp(za, zb, f)]; }, true)); }

/* ================= Boeing B-52, Strategic Air Command, bare metal with a white belly ================= */
// Shape checked against drawings: a deep body with flat sides and a level back, a short blunt nose set low, and the flight deck
// windows right at the front under the top of the roof. Stations are [z, half width, top, bottom, height of the widest point, roundness above, below].
function b52D() {
  var LE = function (x) { return -12.95 + (x - 1.6) * 0.751; }, CH = function (x) { return 9.1 - (x - 1.6) * 0.201; };
  return { body: [[-24.76, .02, .05, -.01, .02], [-24.72, .15, .17, -.13, .03], [-24.62, .3, .31, -.27, .05], [-24.45, .46, .46, -.42, .07], [-24.2, .63, .62, -.59, .1], [-23.85, .8, .79, -.78, .13], [-23.5, .94, .95, -.94, .16], [-23.2, 1.05, 1.13, -1.06, .19, 2.2, 2.1], [-22.95, 1.13, 1.36, -1.15, .21, 2.8, 2.2], [-22.7, 1.2, 1.59, -1.23, .23, 3.4, 2.2], [-22.45, 1.26, 1.81, -1.31, .24, 3.6, 2.3], [-22.2, 1.31, 1.93, -1.37, .22, 3.4, 2.3], [-21.9, 1.36, 2.0, -1.45, .16, 3.2, 2.35], [-21.3, 1.43, 2.1, -1.57, .02, 3.05, 2.4], [-20.5, 1.48, 2.19, -1.68, -.14, 2.95, 2.45], [-19.2, 1.51, 2.28, -1.74, -.26, 2.8, 2.5], [-17.4, 1.53, 2.32, -1.76, -.3, 2.7, 2.5], [-14, 1.53, 2.33, -1.76, -.3, 2.7, 2.5], [-8.4, 1.53, 2.33, -1.76, -.3, 2.7, 2.5], [.2, 1.53, 2.33, -1.76, -.3, 2.7, 2.5], [6, 1.52, 2.33, -1.72, -.29, 2.7, 2.5], [9, 1.44, 2.34, -1.5, -.17, 2.6, 2.4], [12, 1.25, 2.37, -1.11, .1, 2.5, 2.3], [16, .97, 2.41, -.57, .47, 2.4, 2.2], [20, .7, 2.45, -.03, .84, 2.4, 2.2], [21.6, .6, 2.45, .1, .94, 2.5, 2.2], [22.6, .53, 2.42, .16, .98, 2.6, 2.2], [23.1, .46, 2.24, .24, 1, 2.5, 2.2], [23.6, .37, 1.98, .36, 1.05, 2.3, 2.1], [23.8, .3, 1.84, .44, 1.08]],
    split: -7, x0: 0, span: 28.2, LE: LE, TE: function (x) { return LE(x) + CH(x); }, Y: function (x) { return 1.5 - 0.05 * (x - 1.6); }, T: function (x) { return 0.125 - 0.045 * (x - 1.6) / 26.6 + 0.02 * Math.exp(-(x - 1.2) * 1.2); }, xs: [0, 0.8, 1.6, 3, 5, 8, 10.35, 14, 18.15, 21, 25, 28.1], ribs: 1.15,
    cuts: [{ a: 1.75, b: 9.6, f: 0.78, fl: 1 }, { a: 9.64, b: 12.4, f: 0.82, r: 1 }, { a: 12.44, b: 18.6, f: 0.76, fl: 1 }],
    fin: { h0: 2.1, h1: 11.7, LE: function (h) { return 12.52 + (h - 2.6) * 0.8236; }, TE: function (h) { return 20.22 + (h - 2.6) * 0.158; }, t: 0.075, cut: { a: 2.75, b: 11.2, f: 0.88 }, ribs: 0.95 },
    plane: { a: 0.2, b: 8, LE: function (x) { return 14.0 + (x - 0.3) * 0.72; }, TE: function (x) { return 20.9 + (x - 0.3) * 0.12; }, Y: function (x) { return 1.2 - (x - 0.3) * 0.014; }, t: 0.08, cut: { a: 1.2, b: 7.6, f: 0.84 } } };
}
function sash(F) { // the Strategic Air Command "Milky Way" sash with its shield
  [1, -1].forEach(function (s) { var x = F.x; for (var e = -44; e < 91; e += 0.5) { var z = -18.3 + 0.9 * Math.sin(e * D2R), y = F.py(s, e); x.fillStyle = "#1c2d66"; x.fillRect(F.px(z - 0.62), y - FH / 700, 1.24 * F.mz, FH / 360); x.fillStyle = "#c9ccd0"; x.fillRect(F.px(z - 0.67), y - FH / 700, 0.05 * F.mz, FH / 360); x.fillRect(F.px(z + 0.62), y - FH / 700, 0.05 * F.mz, FH / 360); }
    for (e = -38; e < 88; e += 7) for (var n = 0; n < 2; n++) if (Math.abs(e - 12) > 17) F.side(s, -18.3 + 0.9 * Math.sin(e * D2R) + (n ? 0.3 : -0.26), e + n * 3.4, function (c) { c.fillStyle = "#e6e8ea"; star5(c, 0, 0, 0.13); });
    F.side(s, -18.12, 14, function (c) { c.scale(1.1, 1.1); c.fillStyle = "#e4e4df"; shield(c, 0.56); c.fillStyle = "#5b93cf"; shield(c, 0.5); c.fillStyle = "#e9ecee"; c.beginPath(); c.ellipse(-0.16, 0.24, 0.24, 0.07, 0, 0, TAU); c.ellipse(0.2, 0.28, 0.2, 0.06, 0, 0, TAU); c.fill(); c.fillStyle = "#a3aab0"; c.fillRect(-0.09, -0.02, 0.2, 0.34); c.beginPath(); c.arc(0.01, -0.04, 0.13, 0, TAU); c.fill(); c.strokeStyle = "#e0b52c"; c.lineWidth = 0.04; c.beginPath(); c.moveTo(-0.3, -0.36); c.lineTo(-0.12, -0.18); c.lineTo(-0.2, -0.15); c.lineTo(0.02, 0.04); c.stroke(); c.strokeStyle = "#4d8a40"; c.lineWidth = 0.035; c.beginPath(); c.moveTo(0.04, -0.02); c.quadraticCurveTo(0.28, -0.12, 0.32, -0.34); c.stroke(); }); });
}
function shield(c, r) { c.beginPath(); c.moveTo(-r * 0.86, -r); c.lineTo(r * 0.86, -r); c.lineTo(r * 0.86, r * 0.1); c.quadraticCurveTo(r * 0.72, r * 0.8, 0, r * 1.15); c.quadraticCurveTo(-r * 0.72, r * 0.8, -r * 0.86, r * 0.1); c.closePath(); c.fill(); }
function b52(P, pi, H) {
  var D = b52D(), A = frame("b52" + pi, D, P, function (F, x) {
    [1, -1].forEach(function (s) { for (var e = -90; e < 90; e += 0.5) F.rect(-24.76, -23.62 + 0.8 * Math.max(0, Math.sin(-e * D2R)), s, e, e + 0.7, "#1f2225"); F.rect(-23.7, -23.12, s, 34, 90, "#24282a"); }); // the black radome runs back under the chin; matt black ahead of the windscreen
    F.grime(0.9); [[1, -17.2, -62, 1.1, .8], [-1, -9.6, -14, 1.2, .7], [1, -7, 28, .9, .5], [-1, 2.6, 34, 1.3, .6], [1, 5, -20, 1.4, .8], [-1, 6, -22, 1.4, .8], [1, 14, 10, .9, .7], [-1, 15, 14, .8, .6], [1, -20.2, -30, .8, .6], [-1, -20.2, -30, .8, .6], [1, 19.4, 20, .7, .5], [1, 9.4, 52, 1.8, .7], [-1, 9.4, 52, 1.8, .7]].forEach(function (h) { F.hatch(h[0], h[1], h[2], h[3], h[4]); });
    if (!P.camo) sash(F); [1, -1].forEach(function (s) { F.side(s, -14.5, 17, function (c) { txt(c, "U.S. AIR FORCE", 0.62, P.camo ? "#101410" : "#1c2430", 5.6); }); F.side(s, 10.6, 12, function (c) { starBar(c, 0, 0, 0.62); }); F.side(s, -21.9, 0, function (c) { txt(c, "962", 0.26, "#1c2430"); });
      for (var n = 0; n < 9; n++) streak(x, F.px(rr(-8, 14)), F.py(s, rr(-40, -10)), FH / 70, rr(1.5, 5) * F.mz, "36,32,28", 0.13); F.side(s, -19.0, -6, function (c) { c.fillStyle = "#b02424"; c.fillRect(-0.2, -0.08, 0.4, 0.04); c.fillRect(-0.15, 0, 0.3, 0.035); }); });
    x.fillStyle = "rgba(30,34,38,.85)"; x.strokeStyle = "#d8dadb"; x.lineWidth = 2; var a = F.py(1, 90), h = 0.36 * F.vy(-19.6, 88); x.fillRect(F.px(-20.7), a - h, 2.1 * F.mz, h * 2); x.strokeRect(F.px(-20.7), a - h, 2.1 * F.mz, h * 2); x.fillStyle = "#d8dadb"; x.fillRect(F.px(-21.5), a - 1.5, 0.7 * F.mz, 3); // boom slipway
    for (var n = 0; n < 30; n++) { var z = lerp(-14.4, 11, n / 29); if (n % 4 === 0) [1, -1].forEach(function (s) { F.side(s, z, 62, function (c) { c.fillStyle = "rgba(20,24,28,.5)"; c.fillRect(-0.03, -0.12, 0.06, 0.24); }); }); }
  }, function (r, sh) {
    [r.fL, r.fR].forEach(function (q) { q.draw(function (c) { q.text(c, "U.S. AIR FORCE", 5.9, 18.1, 0.38, P.camo ? "#11150f" : "#1c2430", 3.5); q.text(c, "21962", 4.95, 17.8, 0.95, P.camo ? "#11150f" : "#1c2430", 3.3); c.fillStyle = "rgba(36,40,38,.8)"; c.fillRect(14, -12, 14, 0.95); }); });
    r.top.draw(function (c) { c.strokeStyle = "rgba(14,18,22,.55)"; c.lineWidth = 0.05; for (var i = 0; i < 7; i++) { var x = 12.6 + i * 0.95, z = D.LE(x) + (D.TE(x) - D.LE(x)) * 0.66; c.save(); c.translate(x, z); c.rotate(0.5); c.strokeRect(0, 0, 0.92, 0.7); c.restore(); }
      c.strokeStyle = "rgba(20,24,28,.5)"; c.setLineDash([0.3, 0.2]); [0.2, 0.74].forEach(function (f) { c.beginPath(); c.moveTo(2, D.LE(2) + (D.TE(2) - D.LE(2)) * f); c.lineTo(27, D.LE(27) + (D.TE(27) - D.LE(27)) * f); c.stroke(); }); c.setLineDash([]); });
    [r.top, r.bot].forEach(function (q, n) { q.draw(function (c) { var g = c.createLinearGradient(1.1, 0, 2.6, 0); g.addColorStop(0, "rgba(22,26,32,.5)"); g.addColorStop(0.3, "rgba(22,26,32,.4)"); g.addColorStop(1, "rgba(22,26,32,0)"); c.fillStyle = g; c.fillRect(0.8, -14, 1.9, 24); if (n) [10.35, 18.15].forEach(function (x) { var z = D.LE(x) + 1.6, g2 = c.createLinearGradient(0, z, 0, D.TE(x)); g2.addColorStop(0, "rgba(34,28,24,0)"); g2.addColorStop(1, "rgba(34,28,24,.5)"); c.fillStyle = g2; c.fillRect(x - 1.5, z, 3, 9); }); }); });
    sh.podDraw(0, 5.4, function (c, ox, oy, kx) { var g = c.createLinearGradient(ox + kx * 3.4, 0, ox + 1012, 0); g.addColorStop(0, "rgba(40,32,26,0)"); g.addColorStop(1, "rgba(40,32,26,.6)"); c.fillStyle = g; c.fillRect(ox + kx * 3.4, 1700, 900, 350); }); sh.podDraw(1, 9.2);
  });
  var g = A.g, bag = A.bag, M = A.M, body = A.body, u = { gearH: H }, hole = { z0: -8.4, z1: 0.2, w: 0.94 }; M.dc = markMat(P);
  bag.add("fu", body.geo(LITE ? 28 : 46, LITE ? 1.6 : 0.8, hole));
  // Flight deck glass: a narrow centre pane, a big pane each side of it, three side windows in a row and two eyebrow windows above.
  // Corners are [z, distance out from the middle] on the front and [z, height] on the sides.
  function deg(q, side) { var t = body.at(q[0]), n = t[4] / 2, k; if (side) { k = Math.pow(clamp((q[1] - t[3]) / (t[1] - t[3]), 0, 1), n); return Math.asin(k) / D2R; } k = Math.pow(clamp(q[1] / t[0], 0, 1), n); return Math.acos(k) / D2R; }
  [[0, [-23.17, 0], [-22.49, 0], [-22.48, .3], [-23.15, .3]], [0, [-23.14, .37], [-22.48, .37], [-22.4, .93], [-22.98, .9]], [1, [-22.36, 1.62], [-22.08, 1.66], [-22.08, 1.1], [-22.84, 1.06]], [1, [-22.0, 1.66], [-21.42, 1.67], [-21.42, 1.12], [-22.0, 1.1]], [1, [-21.34, 1.67], [-20.94, 1.67], [-20.94, 1.16], [-21.34, 1.12]], [0, [-22.34, .32], [-21.98, .32], [-21.96, .62], [-22.32, .62]], [0, [-22.3, .69], [-21.95, .69], [-21.9, .94], [-22.24, .95]]].forEach(function (w) { var q = w.slice(1).map(function (c) { return [c[0], deg(c, w[0])]; }); [1, -1].forEach(function (s) { bag.add("bk", pane(body, q.map(function (p, i) { var o = q[(i + 2) % 4]; return [p[0] + (p[0] > o[0] ? .045 : -.045), Math.min(90, p[1] + (p[1] > o[1] ? 1.9 : -1.9))]; }), s, 0.01), { c: 0x50565a }); bag.add("gl", pane(body, q, s, 0.022), { c: 0x1c2833 }); }); });
  bag.add("gl", new THREE.SphereGeometry(0.28, 14, 8, 0, TAU, 0, 1.5), { y: 2.24, z: -16.6, c: 0x2a3a48 }); bag.add("mt", new THREE.TorusGeometry(0.28, 0.03, 6, 18), { y: 2.3, z: -16.6, rx: Math.PI / 2, c: 0x9aa0a4 });
  // wings, each in its own group so it can bend; pods, pylons and tip gear hang from it
  var WG = {}, piv = [], outr = [], ctl = A.ctl;
  [1, -1].forEach(function (s) { var o = new THREE.Group(), n = new THREE.Group(), b = new Bag(), w = s > 0 ? A.wo : A.wl; o.position.set(s * 1.3, 1.5, -6); n.position.set(-s * 1.3, -1.5, 6); o.add(n); g.add(o); WG[s] = n; piv.push({ o: o, s: s });
    b.add("wi", wing(w)); D.cuts.forEach(function (c) { ctl.push({ o: flapOf(w, c, M.wi, n), r: (c.r || 0) * s, f: c.fl || 0 }); });
    [10.35, 18.15].forEach(function (sp) { var zc = D.LE(sp) - 0.75, yc = D.Y(sp) - 1.6; [-0.64, 0.64].forEach(function (q) { pod(b, sp * s + q, yc, zc, 0.67, 5.9, 0.42); }); // two J57 engines side by side under one pylon
      b.add("pt", new Body([[-1.9, .05, .1, -.1, 0], [-1.2, .3, .34, -.34, 0], [1, .3, .34, -.34, 0], [2.4, .04, .1, -.1, 0]]).geo(12, 0.7), { x: sp * s, y: yc, z: zc });
      b.add("pt", pylonG(sp * s, yc + 0.42, zc - 2.2, zc + 2.3, D.Y(sp) - 0.02, D.LE(sp) + 0.3, D.LE(sp) + 5.0, 0.13)); });
    var tx = 24.1, tz = D.LE(tx) + 1.8, ty = D.Y(tx) - 1.0; b.add("wi", new Body([[-4.6, .02, .02, -.02, 0], [-4.1, .28, .28, -.28, 0], [-2.9, .55, .55, -.55, 0], [-1, .66, .66, -.66, 0], [1.2, .64, .64, -.64, 0], [2.9, .48, .48, -.48, 0], [4.2, .2, .2, -.2, 0], [4.6, .02, .02, -.02, 0]]).geo(LITE ? 14 : 24, 0.6, null, sheetPod(1)), { x: tx * s, y: ty, z: tz }); b.add("pt", pylonG(tx * s, ty + 0.55, tz - 1.5, tz + 1.6, D.Y(tx) - 0.02, D.LE(tx) + 0.3, D.LE(tx) + 3.4, 0.08)); [-1, 1].forEach(function (q) { b.add("pt", finG(1.2, .7, .5, .75, .05), { x: tx * s, y: ty, z: tz + 3.2, rz: q * Math.PI / 2 }); });
    [2, 0.5].forEach(function (q, k2) { b.add("bk", rod([(28 - k2 * 2.6) * s, D.Y(27), D.TE(28 - k2 * 2.6) - 0.05], [(28 - k2 * 2.6) * s, D.Y(27), D.TE(28 - k2 * 2.6) + 0.35], 0.012, 0.012, 4), { c: 0x22252a }); });
    b.add("dc", mark(w, s, true, 20.8, D.LE(20.8) + 2.5, s < 0 ? 6.2 : 7.2, s > 0 ? 1 : 0)); b.add("dc", mark(w, s, false, 20.8, D.LE(20.8) + 2.5, s > 0 ? 6.2 : 7.2, s < 0 ? 1 : 0)); b.build(M, n);
    // wing tip protection gear
    var ox = 22.4, top = D.Y(ox) - 0.15, og = new THREE.Group(), ob = new Bag(), len = top + H - 0.36; og.position.set(ox * s, top, D.LE(ox) + 3.1); ob.add("mt", rod([0, 0, 0], [0, -len, 0], 0.09, 0.065), { c: 0xbfc4c6 }); ob.add("mt", rod([0, -0.1, 0.9], [0, -len * 0.55, 0], 0.045), { c: 0x9aa0a4 }); wheel(ob, 0, -len, 0, 0.36, 0.24); ob.add("pt", box(0.05, 0.9, 0.6), { x: 0.16 * s, y: -0.5 }); ob.build(M, og); n.add(og); outr.push(og); });
  bag.add("wi", wing(A.fo)); ctl.push({ o: flapOf(A.fo, D.fin.cut, M.wi, g), y: 1 }); bag.add("wi", wing(A.po)); bag.add("wi", wing(A.pl)); ctl.push({ o: flapOf(A.po, D.plane.cut, M.wi, g), p: 1 }, { o: flapOf(A.pl, D.plane.cut, M.wi, g), p: 1 });
  // the tail gunner's place: glazed cabin, turret with four .50 inch guns, search and gun-laying radars
  // His windows sit high under the fin, facing back and to each side, with the four guns low down and the radar domes between.
  [[1, [21.75, 2.24], [22.25, 2.24], [22.25, 1.86], [21.75, 1.86]], [1, [22.32, 2.22], [22.72, 2.18], [22.72, 1.84], [22.32, 1.86]], [0, [22.72, 0], [23.25, 0], [23.25, .19], [22.72, .3]]].forEach(function (w) { var q = w.slice(1).map(function (c) { return [c[0], deg(c, w[0])]; }); [1, -1].forEach(function (s) { bag.add("bk", pane(body, grow4(q), s, 0.01), { c: 0x50565a }); bag.add("gl", pane(body, q, s, 0.02), { c: 0x1c2833 }); }); });
  bag.add("bk", new THREE.SphereGeometry(0.3, 18, 12), { y: 1.62, z: 23.72, s: [1, 1, 1.15], c: 0x202326 }); bag.add("bk", new Body([[23.3, .36, 1.22, .42, .82], [23.8, .37, 1.2, .43, .82], [24.1, .3, 1.1, .52, .82], [24.24, .14, .95, .68, .82], [24.27, .02, .83, .8, .82]]).geo(LITE ? 14 : 22, 0.2), { c: 0x54595c }); bag.add("bk", new THREE.SphereGeometry(0.17, 14, 8), { y: 1.17, z: 24.0, c: 0x202326 });
  [[-0.2, .1], [0.2, .1], [-0.2, -.16], [0.2, -.16]].forEach(function (q) { bag.add("mt", rod([q[0], .82 + q[1], 23.9], [q[0], .82 + q[1], 25.25], 0.032, 0.026, 8), { c: 0x2a2d30 }); bag.add("mt", rod([q[0], .82 + q[1], 23.95], [q[0], .82 + q[1], 24.55], 0.05, 0.05, 8), { c: 0x3a3e42 }); });
  // aerials
  [[-13.4, 1], [4, 1], [9, 1], [-13.6, -1], [6.4, -1]].forEach(function (q) { var s = body.at(q[0]); bag.add("bk", new Body([[-.26, .012, .1, 0, .05], [-.12, .03, .3, 0, .1], [.06, .03, .4, 0, .1], [.24, .012, .38, 0, .1]]).geo(8, .1), { y: q[1] > 0 ? s[1] - .03 : s[2] + .03, z: q[0], s: [1, q[1], 1], c: 0x2c3034 }); }); if (!LITE) bag.add("bk", rod([0, 2.35, -15.4], [0, 6.2, 15.6], 0.012, 0.012, 4), { c: 0x22252a });
  [1, -1].forEach(function (s) { bag.add("mt", rod([s * 1.18, .05, -22.5], [s * 1.46, .05, -22.62], .022), { c: 0x9aa0a4 }); bag.add("mt", rod([s * 1.46, .05, -22.5], [s * 1.46, .05, -23.05], .018), { c: 0x9aa0a4 }); });
  // bomb bay with a clip of four weapons, and folding doors
  var hy = body.pt(-4, hole.a)[1], mid = -4.1; bay(bag, [hole.z0, hole.z1], hole.w, hy, 0.3); u.bay = { x: hole.w, y: hy, z0: hole.z0, z1: hole.z1 }; u.bombs = [];
  [[-.36, -1.12], [.36, -1.12], [-.36, -.46], [.36, -.46]].forEach(function (q, i) { var b = b28(); b.position.set(q[0], q[1], mid - 0.6 + (i > 1 ? 0.25 : 0)); g.add(b); u.bombs.push(b); }); bag.add("bk", box(0.14, 1.5, 3.0), { y: -0.6, z: mid - 0.6, c: 0x5c6757 });
  u.doors = [1, -1].map(function (s) { var am = lerp(hole.a, -Math.PI / 2, 0.5), h = body.pt(mid, hole.a), m2 = body.pt(mid, am), o = new THREE.Group(), pO = new THREE.Group(), pI = new THREE.Group(), z0 = body.z0, L = body.z1 - z0; o.position.set(s * h[0], h[1], mid); if (s < 0) o.scale.x = -1; pI.position.set(m2[0] - h[0], m2[1] - h[1], 0); pO.add(pI); o.add(pO); g.add(o);
    [[hole.a, am, h, pO], [am, -Math.PI / 2, m2, pI]].forEach(function (q) { [0, 1].forEach(function (inn) { var b = new Bag(); b.add(inn ? "bk" : "fu", geoOf(grid(3, 4, function (r, c) { var a = lerp(q[0], q[1], c / 3), z = lerp(hole.z0, hole.z1, r / 2), p = body.pt(z, a, inn ? -0.05 : 0); return [p[0] - q[2][0], p[1] - q[2][1], z - mid, (z - z0) / L, (a / D2R + 90) / 360, inn ? 0.55 : 1]; }, !inn))); b.build(M, q[3]); }); });
    var aO = Math.atan2(h[1] - m2[1], h[0] - m2[0]), low = body.pt(mid, -Math.PI / 2), aI = Math.atan2(m2[1] - low[1], m2[0] - low[0]); return { o: pO, i: pI, oA: Math.PI / 2 + 0.12 - aO, iA: -Math.PI + 0.1 + (aO - aI) }; });
  // four twin-wheel trucks under the body
  var gear = new THREE.Group(); [-11.35, 3.55].forEach(function (z) { [-1, 1].forEach(function (s) { var zc = z + s * 0.3, lg = leg({ x: 1.12 * s, y: -1.3, z: zc, h: H - 1.3 - 0.68, r: 0.68, w: 0.42, rows: 1, cols: 2, track: 0.8, k: 1.3, fold: [0, 0] }, M, gear);
    // the wheel well, and its door: a piece of the belly skin swung out on its upper edge
    var a0 = -40 * D2R, a1 = -84 * D2R, hp = body.pt(zc, a0), dg = new THREE.Group(), dr = new THREE.Group(), z0 = body.z0, L = body.z1 - z0, nb = LITE ? 4 : 8; function skin(inn, off, za, zb, ox, oy) { return geoOf(grid(4, nb, function (r2, c) { var a = lerp(a0, a1, c / (nb - 1)), q = lerp(za, zb, r2 / 3), p = body.pt(q, a, off); return [p[0] - ox, p[1] - oy, q - zc, (q - z0) / L, (a / D2R + 90) / 360, inn ? 0.62 : 1]; }, !inn)); }
    if (s < 0) dg.scale.x = -1; dg.position.set(-1.12 * s, 1.3, 0); var w = new Bag(), d = new Bag(); w.add("bk", skin(false, 0.012, zc - 1.25, zc + 1.25, 0, 0), { c: 0x2a302a }); w.build(M, dg); d.add("fu", skin(false, 0, zc - 1.25, zc + 1.25, hp[0], hp[1])); d.add("bk", skin(true, -0.05, zc - 1.25, zc + 1.25, hp[0], hp[1]), { c: 0x7c8876 }); [-0.8, 0, 0.8].forEach(function (q) { d.add("bk", skin(true, -0.1, zc + q - 0.05, zc + q + 0.05, hp[0], hp[1]), { c: 0x5c6757 }); }); d.build(M, dr); dr.position.set(hp[0], hp[1], 0); dr.rotation.z = 1.05; dg.add(dr); lg.add(dg); }); }); g.add(gear);
  bag.build(M, g);
  var k = lampK(), bl = []; lamp(g, 0xff2a1a, 0, 2.5, -2, 1.5 * k, bl); lamp(g, 0xff2a1a, 0, -1.9, 6, 1.5 * k, bl); lamp(WG[-1], 0xff2a1c, -28.1, D.Y(28.1), D.LE(28.1) + 1.2, 1.2 * k); lamp(WG[1], 0x2cff66, 28.1, D.Y(28.1), D.LE(28.1) + 1.2, 1.2 * k); lamp(g, 0xffffff, 0, 2.3, 23.3, k);
  var ex = []; [10.35, 18.15].forEach(function (sp) { [1, -1].forEach(function (s) { [-0.64, 0.64].forEach(function (q) { ex.push(new THREE.Vector3(sp * s + q, D.Y(sp) - 1.6, D.LE(sp) - 0.75 + 3.4)); }); }); });
  u.dirty = 1; finish(g, u, M, ctl, bl, { gear: gear, exhaust: ex, smoke: 70, land: [[0.95, -1.7, -9.6], [-0.95, -1.7, -9.6]] }); u.wingPiv = piv; u.outr = outr; u.doorK = -1; u.gearK = 1; u.flapK = 0; u.flexK = 0; u.noseZ = -24.8; u.tailZ = 25; g.userData = u; return g;
}
/* ================= Boeing KC-135A Stratotanker: bare metal with day-glo orange bands and the flying boom ================= */
function kc135() {
  var P = { top: 0xc2c8cd, belly: 0xb4bac0, metal: 0.72 }, LE = function (x) { return -9.2 + (x - 1.7) * 0.767; }, CH = function (x) { return 8.6 - (x - 1.7) * 0.318; }, DAY = "#e8551e";
  var D = { body: [[-20.75, .03, -.42, -.5, -.46], [-20.45, .4, -.04, -.88, -.46], [-19.8, .84, .42, -1.3, -.38], [-19, 1.17, .86, -1.58, -.25], [-18.4, 1.36, 1.32, -1.72, -.15], [-17.6, 1.56, 1.78, -1.84, -.07], [-16.4, 1.75, 2.0, -1.92, 0], [-14, 1.83, 2.08, -1.95, 0], [8, 1.83, 2.08, -1.95, 0], [11, 1.76, 2.06, -1.82, .08], [14, 1.52, 1.98, -1.42, .25], [17, 1.1, 1.8, -.84, .5], [19.3, .6, 1.56, .1, .85], [20.5, .2, 1.28, .78, 1.02], [20.75, .02, 1.1, 1.02, 1.06]],
    x0: 1.0, span: 19.95, LE: LE, TE: function (x) { return LE(x) + CH(x) + 0; }, Y: function (x) { return -0.95 + (x - 1.7) * 0.12; }, T: function (x) { return 0.125 - 0.04 * x / 20 + 0.02 * Math.exp(-(x - 1.4) * 1.3); }, xs: [1.0, 1.7, 3, 5, 7.3, 9.5, 12.4, 15.5, 18, 19.9],
    cuts: [{ a: 2.1, b: 6.2, f: 0.76, fl: 1 }, { a: 6.25, b: 8.3, f: 0.78, r: 1 }, { a: 8.35, b: 12.6, f: 0.76, fl: 1 }, { a: 12.7, b: 18.0, f: 0.8, r: .6 }],
    fin: { h0: 1.5, h1: 7.9, LE: function (h) { return 12.6 + (h - 1.6) / 6.3 * 5.2; }, TE: function (h) { return 19 + (h - 1.6) / 6.3 * 1.5; }, t: 0.1, cut: { a: 2.3, b: 7.5, f: 0.7 } },
    plane: { a: 0.4, b: 6.1, LE: function (x) { return 15.2 + (x - 0.4) / 5.7 * 3.6; }, TE: function (x) { return 19.8 + (x - 0.4) / 5.7 * 0.8; }, Y: function (x) { return 0.95 + (x - 0.4) / 5.7 * 0.7; }, t: 0.09, cut: { a: 1.1, b: 5.8, f: 0.7 } } };
  var A = frame("kc135", D, P, function (F, x) {
    x.fillStyle = "#1f2225"; x.fillRect(0, 0, F.px(-20.05), FH); x.fillStyle = DAY; x.fillRect(F.px(-20.05), 0, 1.35 * F.mz, FH); x.fillRect(F.px(11.2), 0, 2.1 * F.mz, FH); [1, -1].forEach(function (s) { F.rect(-18.72, -18.2, s, 56, 90, "#24282a"); });
    F.grime(0.9); [[1, -16.8, 4, 1.0, 1.7], [-1, -13.6, 8, 3.0, 1.9], [1, -4, 4, .7, 1.0], [-1, -4, 4, .7, 1.0], [1, 6, -40, 1.6, .8], [1, 9.4, 6, .8, 1.5], [-1, 3, -44, 1.3, .8]].forEach(function (h) { F.hatch(h[0], h[1], h[2], h[3], h[4]); });
    [1, -1].forEach(function (s) { F.side(s, -8.6, 14, function (c) { txt(c, "U.S. AIR FORCE", 0.8, "#1c2430", 7.6); }); F.side(s, 9.0, 12, function (c) { starBar(c, 0, 0, 0.62); }); [-3.2, 0.4, 4].forEach(function (z) { F.side(s, z, 18, function (c) { c.fillStyle = "#1a2630"; c.beginPath(); c.arc(0, 0, 0.14, 0, TAU); c.fill(); }); }); F.side(s, -13.1, 14, function (c) { c.fillStyle = "#1c2d66"; c.fillRect(-0.5, -2.6, 1.0, 5.2); for (var i = -4; i < 5; i++) { c.fillStyle = "#e6e8ea"; if (Math.abs(i) > 1) star5(c, i % 2 ? 0.2 : -0.2, i * 0.5, 0.12); } c.fillStyle = "#e4e4df"; shield(c, 0.5); c.fillStyle = "#5b93cf"; shield(c, 0.43); c.strokeStyle = "#e0b52c"; c.lineWidth = 0.05; c.beginPath(); c.moveTo(-0.25, -0.3); c.lineTo(0, 0); c.lineTo(-0.1, 0.02); c.lineTo(0.12, 0.3); c.stroke(); }); });
  }, function (r, sh) {
    [r.fL, r.fR].forEach(function (q) { q.draw(function (c) { q.text(c, "U.S. AIR FORCE", 5.2, 17.4, 0.3, "#1c2430", 2.7); q.text(c, "38021", 4.4, 17.1, 0.66, "#1c2430", 2.5); }); });
    [r.top, r.bot].forEach(function (q, n) { q.draw(function (c) { c.fillStyle = DAY; c.globalAlpha = 0.93; c.beginPath(); c.moveTo(17.6, LE(17.6) - 0.3); c.lineTo(20.6, LE(20.6) - 0.3); c.lineTo(20.6, 15); c.lineTo(17.6, 15); c.fill(); c.globalAlpha = 1; var g = c.createLinearGradient(1.1, 0, 2.9, 0); g.addColorStop(0, "rgba(22,26,32,.5)"); g.addColorStop(0.4, "rgba(22,26,32,.36)"); g.addColorStop(1, "rgba(22,26,32,0)"); c.fillStyle = g; c.fillRect(0.9, -12, 2, 14); if (n) [7.3, 12.4].forEach(function (x) { var z = LE(x) + 1.4, g2 = c.createLinearGradient(0, z, 0, D.TE(x)); g2.addColorStop(0, "rgba(34,28,24,0)"); g2.addColorStop(1, "rgba(34,28,24,.5)"); c.fillStyle = g2; c.fillRect(x - 0.7, z, 1.4, 8); }); }); });
    sh.podDraw(0, 5.2, function (c, ox, oy, kx) { var g = c.createLinearGradient(ox + kx * 3.4, 0, ox + 1012, 0); g.addColorStop(0, "rgba(40,32,26,0)"); g.addColorStop(1, "rgba(40,32,26,.55)"); c.fillStyle = g; c.fillRect(ox + kx * 3.4, 1700, 900, 350); }); });
  var g = A.g, bag = A.bag, M = A.M, body = A.body, ctl = A.ctl, u = {}; M.dc = markMat(P); bag.add("fu", body.geo(LITE ? 26 : 42, LITE ? 1.7 : 0.9));
  [[[-18.72, 91], [-18.08, 91], [-18.04, 71], [-18.68, 69]], [[-18.66, 66], [-18.02, 68], [-17.86, 46], [-18.5, 42]], [[-18.46, 39], [-17.82, 43], [-17.5, 26], [-18.12, 19]], [[-17.66, 42], [-17.06, 42], [-17.06, 24], [-17.4, 24]], [[-17.9, 88], [-17.5, 88], [-17.48, 72], [-17.86, 71]]].forEach(function (q) { [1, -1].forEach(function (s) { bag.add("bk", pane(body, grow4(q), s, 0.008), { c: 0x50565a }); bag.add("gl", pane(body, q, s, 0.018), { c: 0x2a3a48 }); }); });
  [1, -1].forEach(function (s) { var w = s > 0 ? A.wo : A.wl; bag.add("wi", wing(w)); D.cuts.forEach(function (c) { ctl.push({ o: flapOf(w, c, M.wi, g), r: (c.r || 0) * s, f: 0 }); });
    [7.3, 12.4].forEach(function (sp) { var y = D.Y(sp) - 1.25, z = LE(sp) - 1.4; pod(bag, sp * s, y, z, 0.62, 5.1, 0.38); bag.add("pt", pylonG(sp * s, y + 0.45, z - 1.5, z + 2.1, D.Y(sp) - 0.02, LE(sp) + 0.3, LE(sp) + 4.2, 0.12)); });
    bag.add("dc", mark(w, s, true, 14.2, LE(14.2) + 1.7, 5.4, s > 0 ? 1 : 0)); bag.add("dc", mark(w, s, false, 14.2, LE(14.2) + 1.7, 5.4, s < 0 ? 1 : 0)); });
  bag.add("wi", wing(A.fo)); ctl.push({ o: flapOf(A.fo, D.fin.cut, M.wi, g), y: 1 }); bag.add("wi", wing(A.po)); bag.add("wi", wing(A.pl)); ctl.push({ o: flapOf(A.po, D.plane.cut, M.wi, g), p: 1 }, { o: flapOf(A.pl, D.plane.cut, M.wi, g), p: 1 });
  bag.add("mt", rod([0, 7.75, 17.9], [0, 7.75, 16.2], 0.05, 0.03), { c: 0x9aa0a4 }); // the long HF aerial at the top of the fin
  // the boom operator lies in this pod and looks out of the windows at the back
  var bp = new Body([[11.2, .06, -1.4, -1.66, -1.5], [12.2, .52, -1.0, -2.14, -1.5], [14.6, .62, -.9, -2.3, -1.45], [15.8, .55, -.8, -2.08, -1.4], [16.8, .34, -.6, -1.55, -1.1], [17.8, .08, -.5, -.95, -.7]]); bag.add("pt", bp.geo(LITE ? 14 : 24, 0.4)); [[[15.2, -88], [16.5, -88], [16.4, -52], [15.2, -50]], [[15.1, -46], [16.3, -46], [16.0, -14], [15.1, -14]]].forEach(function (q) { [1, -1].forEach(function (s) { bag.add("bk", pane(bp, grow4(q), s, 0.008), { c: 0x50565a }); bag.add("gl", pane(bp, q, s, 0.018), { c: 0x2a3a48 }); }); });
  // pilot director lights under the belly: two rows of lamps with letters at the ends
  [-0.42, 0.42].forEach(function (x, i) { bag.add("bk", box(0.3, 0.05, 5.0), { x: x, y: -1.93, z: -5, c: 0x1b1e20 }); for (var n = 0; n < 9; n++) { var c = n < 2 || n > 6 ? 0xff4a30 : n === 4 ? 0x58ff78 : 0xffc040; bag.add("em", box(0.16, 0.04, 0.32), { x: x, y: -1.965, z: -7.1 + n * 0.53, c: c }); } });
  [[-14.6, 1], [-6, 1], [3, 1], [-9, -1]].forEach(function (q) { var s = body.at(q[0]); bag.add("bk", new Body([[-.26, .012, .1, 0, .05], [-.12, .03, .3, 0, .1], [.06, .03, .4, 0, .1], [.24, .012, .38, 0, .1]]).geo(8, .1), { y: q[1] > 0 ? s[1] - .03 : s[2] + .03, z: q[0], s: [1, q[1], 1], c: 0x2c3034 }); });
  bag.build(M, g);
  // the flying boom: a fixed tube, a sliding inner tube, and two little wings the operator steers it with
  var boom = new THREE.Group(), b = new Bag(); boom.position.set(0, -1.4, 17.2); b.add("pt", new Body([[-0.4, .12, .14, -.14, 0], [0.6, .27, .3, -.3, 0], [9.8, .25, .28, -.28, 0], [12.9, .19, .21, -.21, 0], [13.0, .13, .14, -.14, 0]]).geo(LITE ? 10 : 18, 1.5)); b.add("mt", rod([0, 0, 12.8], [0, 0, 16.4], 0.115), { c: 0xd9dee0 }); b.add("bk", lathe([[16.3, .12], [16.5, .16], [16.9, .16], [17.1, .1], [17.4, .085], [17.4, 0]], 12), { c: 0x3a3e42 });
  [[13.2, .117, 0xd94a1c], [14.0, .117, 0xe8c23c], [14.8, .117, 0x3c9a50], [15.6, .117, 0xd94a1c]].forEach(function (q) { b.add("em", lathe([[q[0], q[1]], [q[0] + 0.5, q[1] + .003]], 12), { c: q[2] }); }); [1, -1].forEach(function (s) { b.add("pt", finG(1.15, .8, .35, 1.75, .1), { x: 0.1 * s, y: 0.16, z: 10.6, rz: -s * 0.98 }); b.add("em", box(.02, .02, .02), { c: 0 }); });
  b.build(M, boom); lamp(boom, 0xfff4d8, 0, 0, 17.5, 0.8); boom.rotation.x = 0.52; g.add(boom);
  var k = lampK(), bl = [], ex = []; lamp(g, 0xff2a1a, 0, 2.25, 0, 1.5 * k, bl); lamp(g, 0xff2a1a, 0, -2.1, 3, 1.5 * k, bl); lamp(g, 0xff2a1c, -19.9, D.Y(19.9), LE(19.9) + 0.8, 1.2 * k); lamp(g, 0x2cff66, 19.9, D.Y(19.9), LE(19.9) + 0.8, 1.2 * k); lamp(g, 0xffffff, 0, 1.1, 20.8, k);
  [7.3, 12.4].forEach(function (sp) { [1, -1].forEach(function (s) { ex.push(new THREE.Vector3(sp * s, D.Y(sp) - 1.25, LE(sp) + 1.6)); }); }); u.dirty = 1; finish(g, u, M, ctl, bl, { exhaust: ex, single: 1 }); u.gear = null; u.boom = boom; u.len = 17.4; g.userData = u; return g;
}

/* ================= MiG-21F-13: the silver delta that guarded Soviet skies in 1962 ================= */
function mig21() {
  var P = { top: 0xbcc2c6, belly: 0xb2b8bc, metal: 0.78 }, D = { body: [[-6.4, .472, .472, -.472, 0], [-6.3, .486, .486, -.486, 0], [-5.4, .57, .58, -.58, 0], [-4.4, .64, .67, -.66, 0], [-3, .68, .76, -.7, 0], [-1, .68, .84, -.72, 0], [1.5, .68, .86, -.72, 0], [4, .67, .74, -.7, 0], [5.6, .62, .64, -.64, 0], [6.75, .53, .54, -.54, 0]],
    x0: 0.4, span: 3.58, LE: function (x) { return -1.9 + (x - 0.5) * 1.51; }, TE: function (x) { return 3.7 - (x - 0.5) * 0.032; }, Y: function () { return -0.14; }, T: function () { return 0.045; }, xs: [0.4, 1.2, 2, 2.8, 3.55], ribs: 0.45, round: 0.03, cuts: [{ a: 0.75, b: 1.9, f: 0.82, fl: 1 }, { a: 1.95, b: 3.3, f: 0.78, r: 1 }],
    fin: { h0: 0.55, h1: 3.35, LE: function (h) { return 1.7 + (h - 0.6) / 2.75 * 3.9; }, TE: function (h) { return 6.6 + (h - 0.6) / 2.75 * 0.3; }, t: 0.05, cut: { a: 0.95, b: 3.0, f: 0.78 }, ribs: 0.4 },
    plane: { a: 0.45, b: 1.87, LE: function (x) { return 4.4 + (x - 0.45) * 1.338; }, TE: function (x) { return 6.7 + (x - 0.45) * 0.246; }, Y: function () { return 0.02; }, t: 0.05, ribs: 0.4 } };
  function rstar(c, x, y, r) { c.fillStyle = "#e4e4e0"; star5(c, x, y, r); c.fillStyle = "#b8141c"; star5(c, x, y, r * 0.84); }
  var A = frame("mig21", D, P, function (F, x) { F.grime(0.7); [1, -1].forEach(function (s) { F.side(s, -4.9, 6, function (c) { txt(c, "17", 0.52, "#b8141c"); }); F.hatch(s, -2.2, -8, .6, .4); F.hatch(s, 0.4, -20, .8, .4); F.hatch(s, 2.6, 14, .5, .35); F.hatch(s, -5.7, 0, .3, .22); F.side(s, 5.4, 0, function (c) { var g = c.createLinearGradient(-1.3, 0, 1.3, 0); c.fillStyle = "rgba(70,56,44,.35)"; c.fillRect(-1.4, -1.2, 2.8, 2.4); }); }); },
    function (r) { [r.top, r.bot].forEach(function (q) { q.draw(function (c) { rstar(c, 2.15, 2.4, 0.56); }); }); [r.fL, r.fR].forEach(function (q) { q.draw(function (c) { rstar(c, 5.35, -1.95, 0.52); c.fillStyle = "#3f5a44"; c.fillRect(2, -3.7, 6, 0.55); }); }); });
  var g = A.g, bag = A.bag, M = A.M, body = A.body, ctl = A.ctl, u = {}; bag.add("fu", body.geo(LITE ? 18 : 32, LITE ? 0.8 : 0.4));
  // open nose intake with its shock cone
  bag.add("bk", lathe([[-4.6, .3], [-5.6, .37], [-6.4, .39], [-6.5, .43]], LITE ? 14 : 26), { c: 0x23272a }); bag.add("mt", lathe([[-6.53, .41], [-6.5, .432], [-6.38, .478]], LITE ? 14 : 26), { c: 0xd4d8da }); bag.add("bk", lathe([[-7.2, 0], [-6.6, .16], [-5.9, .27], [-5, .26]], 18), { c: 0x47604a }); bag.add("mt", rod([0, -.46, -5.9], [0, -.46, -8.6], .03, .018), { c: 0x9aa0a4 }); bag.add("mt", finG(.2, .1, .1, .12, .01), { y: -.46, z: -8.0, c: 0x9aa0a4 });
  var hood = new Body([[-4.75, .04, .72, .5, .6], [-4.3, .3, .92, .5, .62], [-3.6, .41, 1.12, .5, .66], [-2.9, .42, 1.16, .5, .7], [-2.2, .36, 1.08, .6, .75], [-1.7, .3, .98, .6, .78]]); bag.add("gl", hood.geo(LITE ? 14 : 24, .2), { c: 0x35454f }); [-4.12, -1.98].forEach(function (z) { var s = hood.at(z); bag.add("pt", new THREE.TorusGeometry(1, .06, 5, 20, Math.PI), { y: s[3], z: z, s: [s[0] * 1.02, (s[1] - s[3]) * 1.02, 1] }); });
  bag.add("pt", new Body([[-2.0, .3, .98, .4, .7], [-1.2, .26, 1.0, .4, .7], [1, .2, 1.0, .4, .7], [3, .12, .96, .4, .7], [4.4, .04, .84, .4, .7]]).geo(16, .5));
  [1, -1].forEach(function (s) { var w = s > 0 ? A.wo : A.wl; bag.add("wi", wing(w)); D.cuts.forEach(function (c) { ctl.push({ o: flapOf(w, c, M.wi, g, 0.012), r: (c.r || 0) * s, f: 0 }); }); bag.add("wi", wing(s > 0 ? A.po : A.pl)); bag.add("pt", new Body([[-1.1, .02, .12, -.12, 0], [-.6, .05, .14, -.14, 0], [.6, .05, .14, -.14, 0], [1, .02, .12, -.12, 0]]).geo(8, .5), { x: 2.0 * s, y: -.3, z: 1.3 }); atollInto(bag, 2.0 * s, -.5, 1.2, "bk", "mt"); });
  bag.add("wi", wing(A.fo)); ctl.push({ o: flapOf(A.fo, D.fin.cut, M.wi, g, 0.012), y: 1 }); bag.add("pt", finG(2.6, 1.7, .7, .5, .06), { y: -.62, z: 3.6, rz: Math.PI }); bag.add("mt", rod([.32, -.7, -1.2], [.32, -.7, -2.5], .035), { c: 0x3a3e42 }); bag.add("bk", new Body([[-1.9, .03, -.6, -.7, -.65], [-1.5, .12, -.55, -.8, -.65], [.6, .12, -.55, -.8, -.65], [1.0, .03, -.6, -.7, -.65]]).geo(10, .5), { x: .3, c: 0x9aa0a4 });
  nozzle(bag, 0, 0, 6.95, .52, .3); bag.build(M, g);
  // reheat: a pale blue-white core inside an orange plume
  var fl = new THREE.Group(); [[.4, 3.2, 0xff8a40, .55], [.26, 1.9, 0xbfd4ff, .7]].forEach(function (q) { var c = new THREE.ConeGeometry(q[0], q[1], 14, 1, true); c.rotateX(Math.PI / 2); c.translate(0, 0, q[1] / 2); var m = new THREE.Mesh(c, new THREE.MeshBasicMaterial({ color: q[2], transparent: true, opacity: q[3], blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.position.z = 6.7; m.userData.noShadow = true; fl.add(m); }); g.add(fl);
  var gl = lamp(g, 0xffa060, 0, 0, 7.3, 1.8), k = lampK(); lamp(g, 0xff2a1c, -3.55, -.14, 3.1, .7 * k); lamp(g, 0x2cff66, 3.55, -.14, 3.1, .7 * k); finish(g, u, M, ctl, [], { exhaust: [new THREE.Vector3(-.01, 0, 7.4), new THREE.Vector3(.01, 0, 7.4)], smoke: 60 }); u.air.pairs = [new THREE.Vector3(0, 0, 7.4)]; u.air.flame = fl; u.glow = gl; u.gear = null; g.userData = u; return g;
}

/* ================= missiles and drones ================= */
function atollInto(b, x, y, z, k, k2) { var o = { x: x, y: y, z: z, c: 0xc9ccca }; b.add(k, lathe([[-1.42, 0], [-1.38, .04], [-1.3, .062]], 10), { x: x, y: y, z: z, c: 0x16202a }); b.add(k, lathe([[-1.3, .063], [1.35, .063], [1.4, .05], [1.4, 0]], 10), o); [[-.75, 0x8b2a22], [.35, 0xb99a20]].forEach(function (q) { b.add(k, lathe([[q[0], .0645], [q[0] + .06, .0645]], 10), { x: x, y: y, z: z, c: q[1] }); }); for (var i = 0; i < 4; i++) { var a = Math.PI / 4 + i * Math.PI / 2, m = new THREE.Matrix4().makeRotationZ(a - Math.PI / 2); m.setPosition(x + Math.cos(a) * .06, y + Math.sin(a) * .06, z); b.add(k, finG(.2, .05, .14, .15, .014), { m: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -1.1)), c: 0x4a4f52 }); b.add(k, finG(.48, .32, .16, .22, .014), { m: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, .86)), c: 0xb8bcba }); } }
function atoll() { var b = new Bag(); atollInto(b, 0, 0, 0, "bk"); return b.build(wm(), new THREE.Group()); }
// S-75 Dvina (NATO called it the SA-2 Guideline): 10.6 m, a fat solid booster behind a slim second stage
function sa2() { var g = new THREE.Group(), b = new Bag(), s = LITE ? 14 : 24, w = 0xa6aaa2, gr = 0x59614a, o = Math.PI / 4;
  b.add("mt", lathe([[-5.3, .012], [-5.0, .035], [-4.95, .05], [-4.4, .15], [-3.7, .23], [-3.0, .25], [2.3, .25], [2.42, .235], [2.45, .2]], s), { c: w }); b.add("bk", lathe([[-4.95, .053], [-4.4, .153], [-4.05, .197]], s), { c: 0x6e7466 });
  [-3.0, -1.6, -.4, 1.1, 2.2].forEach(function (z) { b.add("bk", lathe([[z, .2535], [z + .05, .2535]], s), { c: 0x70766c }); }); b.add("bk", lathe([[-2.35, .254], [-2.2, .254]], s), { c: 0x8b2a22 }); b.add("bk", box(.09, .05, 3.6), { y: .27, z: -.2, c: 0x9aa094 }); b.add("bk", box(.09, .05, 3.6), { y: -.27, z: -.2, c: 0x9aa094 });
  b.add("mt", lathe([[2.4, .22], [2.62, .3], [2.75, .327], [5.0, .327], [5.1, .3], [5.25, .22], [5.32, .19]], s), { c: gr }); [2.9, 4.0, 4.9].forEach(function (z) { b.add("bk", lathe([[z, .331], [z + .05, .331]], s), { c: 0x3b4034 }); }); b.add("bk", lathe([[5.12, .16], [5.3, .19], [5.55, .245], [5.5, .22], [5.2, .13], [5.2, 0]], s), { c: 0x2c2a27 });
  fins(b, "mt", 4, o, .21, -3.95, [.42, .16, .26, .26, .03], 0x8f958a); fins(b, "mt", 4, o, .24, -.5, [2.1, .75, 1.3, .62, .045], w); fins(b, "mt", 4, o, .24, 1.95, [.4, .28, .12, .36, .03], 0x8f958a); fins(b, "mt", 4, o, .32, 3.6, [1.55, .95, .5, .98, .06], gr); fins(b, "bk", 4, o, .33, 5.0, [.18, .18, 0, .8, .03], 0x3b4034);
  return b.build(wm(), g); }
// ADM-20 Quail: a small jet drone that looked as big as a B-52 on radar
function quail() { var g = new THREE.Group(), b = new Bag(), c = 0xb9bdc0; b.add("sh", new Body([[-1.82, .17, .21, -.19, 0, 3, 3], [-1.8, .18, .22, -.2, 0, 3, 3], [-1.2, .31, .37, -.36, 0, 4, 4], [-.6, .34, .41, -.4, 0, 5, 5], [1.3, .34, .41, -.4, 0, 5, 5], [1.75, .25, .33, -.26, .03, 4, 4], [1.8, .2, .28, -.2, .03, 3, 3]]).geo(LITE ? 16 : 28, .25), { c: c }); b.add("bk", new Body([[-2.16, .012, .035, .005, .02], [-2.08, .075, .1, -.06, .01], [-1.95, .13, .165, -.13, 0], [-1.8, .186, .226, -.206, 0, 3, 3]]).geo(LITE ? 14 : 24, .06), { c: 0x2a2d30 });
  b.add("bk", lathe([[1.5, .1], [1.8, .17], [1.95, .16], [1.8, .13], [1.5, .1]], 14), { y: .03, c: 0x3a302a }); b.add("sh", new Body([[-.7, .15, -.36, -.62, -.5, 3, 3], [-.5, .17, -.34, -.62, -.5, 3, 3], [.6, .1, -.34, -.5, -.42], [1, .02, -.34, -.42, -.4]]).geo(14, .3), { c: c }); b.add("bk", box(.24, .18, .03), { y: -.49, z: -.7, c: 0x101214 });
  [1, -1].forEach(function (s) { var w = { xs: [.3, .82], LE: function (x) { return -.35 + (x - .3) * 1.7; }, TE: function () { return 1.45; }, Y: function () { return .3; }, T: function () { return .05; }, round: .02, map: s > 0 ? up : lt, flip: s < 0, uv: function () { return [0, 0]; } }; b.add("sh", wing(w), { c: c }); b.add("sh", finG(.75, .5, .28, .52, .035), { x: .82 * s, y: .3, z: .75, c: c }); b.add("sh", finG(.6, .4, .22, .3, .035), { x: .82 * s, y: .3, z: .85, rz: Math.PI, c: c }); b.add("bk", box(.012, .3, .5), { x: .345 * s, y: .05, z: -.4, c: 0xb0441e }); });
  for (var i = 0; i < 4; i++) b.add("bk", lathe([[-.2 + i * .45, .001], [-.19 + i * .45, .001]], 4), {}); b.build(wm(), g); g.userData.glow = lamp(g, 0xffa060, 0, .03, 1.95, 1.0); return g; }
// AGM-28 Hound Dog: 13 m long, small foreplanes, a delta wing at the back and a J52 engine slung underneath
function hound() { var g = new THREE.Group(), b = new Bag(), s = LITE ? 14 : 24, c = 0xbfc3c5, w = 0xc6c8c6, n; b.add("mt", lathe([[-8.1, .005], [-7.6, .07], [-6.6, .2], [-5.4, .31], [-4.2, .36], [3.2, .36], [4.2, .32], [4.75, .25], [4.78, 0]], s), { c: w }); b.add("bk", lathe([[-8.12, .005], [-7.6, .073], [-6.9, .165]], s), { c: 0x2a2d30 });
  [-4.4, -2.6, -.6, 1.4, 3.1].forEach(function (z) { b.add("bk", lathe([[z, .363], [z + .025, .363]], s), { c: 0x7b8286 }); }); b.add("bk", lathe([[-3.6, .3635], [-3.45, .3635]], s), { c: 0x9e2a22 });
  [1, -1].forEach(function (q) { var o = { xs: [.2, .8, 1.4, 1.86], LE: function (x) { return .7 + (x - .2) * 1.75; }, TE: function () { return 4.3; }, Y: function () { return .02; }, T: function () { return .045; }, round: .02, map: q > 0 ? up : lt, flip: q < 0, uv: function () { return [0, 0]; } }, f = { xs: [.2, .92], LE: function (x) { return -5.1 + (x - .2) * 1.4; }, TE: function (x) { return -3.75; }, Y: function () { return .02; }, T: function () { return .05; }, round: .02, map: o.map, flip: o.flip, uv: o.uv }; b.add("mt", wing(o), { c: c }); b.add("mt", wing(f), { c: c }); b.add("bk", box(1.0, .012, .03), { x: q * 1.2, y: .06, z: 3.75, c: 0x6a7074 }); });
  b.add("mt", finG(1.9, .75, 1.0, 1.05, .07), { y: .32, z: 2.6, c: c }); b.add("mt", new Body([[.2, .27, -.62, -1.18, -.9], [.4, .34, -.52, -1.26, -.9], [1.5, .41, -.48, -1.32, -.9], [3, .4, -.5, -1.3, -.9], [4.2, .29, -.6, -1.18, -.9], [4.5, .24, -.66, -1.14, -.9]]).geo(s, .35), { c: w }); b.add("mt", box(.12, .4, 3.1), { y: -.42, z: 2.3, c: c }); b.add("bk", lathe([[.25, .25], [.9, .22], [.92, 0]], s), { y: -.9, c: 0x15181b }); b.add("bk", lathe([[.12, 0], [.5, .12], [.92, .15]], 12), { y: -.9, c: 0x7b8286 }); b.add("bk", lathe([[3.9, 0], [4.0, .2], [4.5, .235]], s), { y: -.9, c: 0x2a211c });
  g.add(b.build(wm(), new THREE.Group())); if (!HOUNDT) { n = canvas(512, 64); var x = n.getContext("2d"); x.translate(256, 32); txt(x, "U.S. AIR FORCE", 44, "#1c2430", 400); HOUNDT = texOf(n); } [1, -1].forEach(function (q) { var m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .32), new THREE.MeshStandardMaterial({ map: HOUNDT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: .7 })); m.position.set(q * .368, .05, -1.6); m.rotation.y = q * Math.PI / 2; g.add(m); }); return g; }
var HOUNDT = null;

/* ================= parachutes =================
   A gored canopy that bulges between its seams, with a scalloped hem, an open vent and one line from every seam. */
var CHM = null, LNM = null;
function canopy(o) { // o: r radius, n gores, cols, lines: [[x, y, z], ...] where the lines meet, ribbon: rings of ribbon with gaps
  if (!CHM) { CHM = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x1c1a16 }); LNM = new THREE.LineBasicMaterial({ color: 0xd4d2c4, transparent: true, opacity: 0.75 }); }
  var r = o.r, n = LITE ? Math.min(o.n, 16) : o.n, sub = LITE ? 2 : 4, rows = o.ribbon ? (LITE ? 14 : 22) : LITE ? 6 : 10, P = [], C = [], ix = [], i, j, k, H = r * 0.78, hem = [];
  function at(g, t, u) { var a = (g + u) / n * TAU, b = 1 - 4 * (u - 0.5) * (u - 0.5), f = 0.07 + t * 0.93, th = f * 1.72, q = Math.sin(Math.min(th, 1.5708)) * (th > 1.5708 ? 1 - (th - 1.5708) * 0.42 : 1), m = r * q * (1 + b * 0.055 * t), y = H * (Math.cos(th) + 0.0) + b * 0.03 * r * t + (t > 0.94 ? b * 0.05 * r * (t - 0.94) / 0.06 : 0); return [Math.cos(a) * m, y, Math.sin(a) * m]; }
  for (i = 0; i < n; i++) { COL.setHex(o.cols[i % o.cols.length]); for (j = 0; j < rows; j++) { if (o.ribbon && j % 2 && j < rows - 1 && j > 1) continue; var t0 = j / rows, t1 = (j + 1) / rows - (o.ribbon ? 0.006 : 0), b0 = P.length / 3; for (k = 0; k <= sub; k++) { [t0, t1].forEach(function (t) { var p = at(i, t, k / sub), s = (0.8 + 0.2 * Math.sin(k / sub * Math.PI)) * (0.92 + 0.08 * t); if (o.ribbon) { COL.setHex(o.cols[(j >> 1) % o.cols.length]); } P.push(p[0], p[1], p[2]); C.push(COL.r * s, COL.g * s, COL.b * s); }); if (k < sub) { var q = b0 + k * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } } hem.push(at(i, 1, 0)); }
  if (o.ribbon) for (i = 0; i < n; i++) for (j = 0; j < 8; j++) { var A = at(i, j / 8, 0), B = at(i, (j + 1) / 8, 0), w = 0.012 * r, b1 = P.length / 3, a = i / n * TAU, dx = -Math.sin(a) * w, dz = Math.cos(a) * w; P.push(A[0] - dx, A[1] + .004 * r, A[2] - dz, A[0] + dx, A[1] + .004 * r, A[2] + dz, B[0] - dx, B[1] + .004 * r, B[2] - dz, B[0] + dx, B[1] + .004 * r, B[2] + dz); for (k = 0; k < 4; k++) C.push(.5, .48, .4); ix.push(b1, b1 + 1, b1 + 2, b1 + 1, b1 + 3, b1 + 2); }
  var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(ix); g.computeVertexNormals(); var G = new THREE.Group(); G.add(new THREE.Mesh(g, CHM));
  var L = []; hem.forEach(function (h, i2) { var e = o.lines[o.lines.length > 1 ? (h[0] > 0 ? 1 : 0) : 0]; L.push(h[0], h[1], h[2], e[0], e[1], e[2]); }); var lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(L, 3)); G.add(new THREE.LineSegments(lg, LNM)); return G;
}
// for a falling weapon: canopy at +Z behind it, lines gathered at z0
function weaponChute(r, dist, z0) { var g = new THREE.Group(), c = canopy({ r: r, n: r > 3 ? 32 : 16, cols: X.british ? [0xc9c5b8, 0xb9b4a4] : [0xa9a78c, 0x8f9070], ribbon: true, lines: [[0, z0 - dist, 0]] }); c.rotation.x = Math.PI / 2; c.position.z = dist; g.add(c); g.visible = false; return g; }
// for the crew: canopy overhead, lines down to the two shoulder risers
function crewChute(own) { return canopy({ r: 4.2, n: 28, cols: own ? (X.british ? [0xc9c8c0, 0xbdbcb4] : [0xc4c3ba, 0xc4c3ba, 0xc2561f, 0xc2561f, 0x6d7550, 0x6d7550, 0xb8a988]) : [0xb9b8b0, 0xc2561f], lines: [[-0.32, -5.9, 0], [0.32, -5.9, 0]] }); }
// the drogue: a padded ring held open by spring steel spokes, on the coupling at the end of the hose
function drogue() { var g = new THREE.Group(), b = new Bag(), n = LITE ? 12 : 24, i, pr = [[.13, 0], [.19, .1], [.3, .32], [.44, .58], [.56, .8], [.62, .92]]; for (i = 0; i < n; i++) { var a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); for (var j = 0; j < 5; j++) b.add("sh", rod([c * pr[j][0], s * pr[j][0], pr[j][1]], [c * pr[j + 1][0], s * pr[j + 1][0], pr[j + 1][1]], .013, .013, 4), { c: 0xc3c8ca }); }
  b.add("bk", new THREE.TorusGeometry(.62, .055, 8, LITE ? 20 : 36), { z: .93, c: 0xc9c5b6 }); b.add("bk", new THREE.TorusGeometry(.625, .02, 6, 36), { z: .99, c: 0xb0341e }); b.add("sh", new THREE.TorusGeometry(.375, .014, 6, 28), { z: .45, c: 0x9aa0a4 }); b.add("sh", lathe([[-.55, .08], [-.45, .13], [-.1, .16], [.05, .15], [.1, .1]], 18), { c: 0x8a9095 }); b.add("bk", lathe([[.1, .1], [-.1, .07], [-.12, 0]], 14), { c: 0x121416 });
  b.build(wm(), g); var f = new THREE.Mesh(new THREE.LatheGeometry([[.45, .6], [.57, .8], [.63, .93]].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 28), new THREE.MeshLambertMaterial({ color: 0xaeb0a6, side: THREE.DoubleSide, transparent: true, opacity: .55, depthWrite: false })); f.rotation.x = Math.PI / 2; g.add(f); return g; }
return { vbomber: vbomber, b52: b52, kc135: kc135, mig21: mig21, atoll: atoll, sa2: sa2, quail: quail, hound: hound, canopy: canopy, weaponChute: weaponChute, crewChute: crewChute, drogue: drogue, b28: b28, yellowSun: yellowSun, step: step, gear: gear, flap: function (b, k, snap) { var a = b && b.userData.air; if (a) { a.fT = k; if (snap) a.f = k; } }, acts: ACT };
};
})();
