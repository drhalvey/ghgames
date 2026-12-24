/* The view from the crew's seats for the two 1962 bomber games (alert-force.html
   and v-force.html). Ed, 24/12/2026: "make all these games much better in every way".
   A real 3D flight deck for the B-52, Vulcan, Victor and Valiant: window frames,
   coaming, live dials, moving controls, sun and shadow crossing the panel, red night
   lighting, rain on the glass, flash curtains, and the B-52 tail gunner's cabin.
   It is a small scene of its own, drawn over the outside world by BomberWorld.render.
   Usage: var CKP = BomberCockpit(ctx); CKP.frame(dt, camera) once a frame after the
   camera is placed, then CKP.render(scene, camera) in place of W.render. */
(function () {
"use strict";
window.BomberCockpit = function (X) {
var THREE = window.THREE, W = X.W, G = X.G, S = X.S, HI = S.gfx > 0, D = Math.PI / 180, TAU = Math.PI * 2;
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function V(x, y, z) { return new THREE.Vector3(x, y, z); }
function canvas(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
function tex(c) { var t = new THREE.CanvasTexture(c); t.anisotropy = HI ? 8 : 2; return t; }

/* ================= the four flight decks =================
   Everything is in metres from the captain's eye: x right, y up, -z ahead. "win" lists the
   windows on the captain's side as he sees them, in degrees (left/right, up/down); the other
   side is mirrored about the centre line. Facts: the B-52D had eight throttles on the aisle
   stand and rows of eight engine dials; the Vulcan had three small windscreens, portholes at
   the side and a fighter's stick; the Victor was a greenhouse, with throttles on the outboard
   consoles; the Valiant had handwheels on curved arms and four throttles between the pilots. */
var DECK = {
  b52: { cx: 0.54, c: [0.54, -0.1, 0.45], r: [1.42, 0.98, 1.72], n: 2.5, eng: 8, wall: 0x59605a, panel: "#5b625d", ink: "#d9dccb", coam: 0x151716, frame: 0x474d48, stick: "wheel", thr: "mid", lip: -0.166, us: 1, wipe: 1, rows: ["epr", "rpm", "egt", "ff"], plate: "B-52D",
    win: [[[-13, -17], [20.5, -17], [19, 24], [-9, 25.5]], [[-51, -13], [-17, -17], [-13, 25.5], [-46, 23]], [[-92, -9], [-55, -12], [-50, 22], [-90, 19]], [[-7, 29.5], [17, 28], [14, 50], [-4, 52]], [[-42, 28], [-12, 30], [-9, 52], [-34, 51]]] },
  vulcan: { cx: 0.44, c: [0.44, -0.12, 0.4], r: [1.02, 0.8, 1.5], n: 2.9, eng: 4, wall: 0x2b2e30, panel: "#4d5357", ink: "#e4e6e2", coam: 0x101112, frame: 0x222426, stick: "stick", thr: "mid", lip: -0.16, wipe: 1, rows: ["rpm", "jpt", "oil"], plate: "VULCAN",
    win: [[[-44, -10], [10, -17], [11.5, 14.5], [-36, 16]], { mid: [[14.5, -17], [15, 14.5]] }, { round: [-78, 1, 12.5, 11] }] },
  victor: { cx: 0.5, c: [0.5, -0.15, 0.2], r: [1.36, 1.12, 1.95], n: 2.4, eng: 4, wall: 0x3b4144, panel: "#43484b", ink: "#e4e6e2", coam: 0x121314, frame: 0x363b3e, stick: "wheel", thr: "out", lip: -0.185, wipe: 1, rows: ["rpm", "jpt", "oil"], plate: "VICTOR",
    win: [[[-15, -20], [14.5, -20], [14, 14], [-13, 14.5]], [[-41, -16], [-18, -19], [-16, 14.5], [-38, 15]], [[-68, -12], [-44, -15], [-41, 15], [-66, 15]], [[-100, -8], [-71, -11], [-69, 15], [-99, 15]],
      [[-12.5, 17.5], [13.5, 17], [12.5, 41], [-9, 43]], [[-37, 18], [-15.5, 17.5], [-12, 43], [-32, 44]], [[-65, 18], [-40, 18], [-35, 44], [-61, 43]]] },
  valiant: { cx: 0.5, c: [0.5, -0.1, 0.4], r: [1.24, 0.9, 1.62], n: 2.5, eng: 4, wall: 0x40453f, panel: "#3c4140", ink: "#e2e4da", coam: 0x131514, frame: 0x33382f, stick: "arms", thr: "mid", lip: -0.166, wipe: 1, rows: ["rpm", "jpt", "oil"], plate: "VALIANT",
    win: [[[-17, -17], [18, -17], [17, 17], [-13, 18]], [[-52, -12], [-22, -16], [-17.5, 18], [-48, 18]], [[-92, -8], [-57, -11], [-53, 18], [-90, 16]], [[-30, 27], [-4, 26], [-3, 40], [-26, 41]]] }
};
var GUN = { cx: 0, c: [0, -0.1, 0.35], r: [0.98, 0.98, 1.3], n: 2.7, wall: 0x59605a, frame: 0x474d48,
  win: [{ mid: [[-27, -31], [-24, 31]] }, [[-72, -24], [-33, -30], [-29, 30], [-68, 26]], [[-118, -18], [-79, -23], [-75, 25], [-114, 20]], { mid: [[-19, 37], [-15, 58]] }] };

/* ---- shell: the inside of the cabin as a rounded box, with holes where the windows are ---- */
function dirOf(az, el, o) { var c = Math.cos(el * D); return o.set(Math.sin(az * D) * c, Math.sin(el * D), -Math.cos(az * D) * c); }
var T1 = V(), T2 = V(), T3 = V(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E1 = new THREE.Euler(0, 0, 0, "YXZ"), M1 = new THREE.Matrix4();
function reach(K, d) { var a = 0, b = 6; for (var i = 0; i < 26; i++) { var m = (a + b) / 2, x = Math.abs((d.x * m - K.c[0]) / K.r[0]), y = Math.abs((d.y * m - K.c[1]) / K.r[1]), z = Math.abs((d.z * m - K.c[2]) / K.r[2]); if (Math.pow(x, K.n) + Math.pow(y, K.n) + Math.pow(z, K.n) < 1) a = m; else b = m; } return a; }
function onShell(K, az, el, off) { dirOf(az, el, T3); return T3.clone().multiplyScalar(reach(K, T3) + (off || 0)); }
function mirror(K, q) { var p = onShell(K, q[0], q[1]); p.x = 2 * K.cx - p.x; var l = p.length(); return [Math.atan2(p.x, -p.z) / D, Math.asin(p.y / l) / D]; }
function chord(K, a, b, t) { var p = onShell(K, a[0], a[1]).lerp(onShell(K, b[0], b[1]), t), l = p.length(); return [Math.atan2(p.x, -p.z) / D, Math.asin(p.y / l) / D]; }
function cut(K, poly, rad) { // round the corners and split the long edges, so panes follow the curve of the cabin
  var o = [], n = poly.length, i, k;
  for (i = 0; i < n; i++) { var a = poly[(i + n - 1) % n], b = poly[i], c = poly[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(rad, la * 0.4, lc * 0.4), p = [b[0] + (a[0] - b[0]) / la * r, b[1] + (a[1] - b[1]) / la * r], q = [b[0] + (c[0] - b[0]) / lc * r, b[1] + (c[1] - b[1]) / lc * r];
    for (k = 0; k <= 4; k++) { var t = k / 4, u = 1 - t; o.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]); }
    var r2 = Math.min(rad, lc * 0.4), e = [c[0] + (b[0] - c[0]) / lc * r2, c[1] + (b[1] - c[1]) / lc * r2], m = Math.floor(Math.hypot(e[0] - q[0], e[1] - q[1]) / 5); for (k = 1; k < m; k++) o.push(chord(K, q, e, k / m)); }
  return o;
}
function panes(K) {
  var out = [];
  K.win.forEach(function (w) {
    if (w.mid) { var a = w.mid, m0 = mirror(K, a[0]), m1 = mirror(K, a[1]); out.push(cut(K, [a[0], m0, m1, a[1]], 2)); return; }
    if (w.round) { var c = [], c2 = [], i; for (i = 0; i < 22; i++) { var t = i / 22 * TAU; c.push([w.round[0] + Math.cos(t) * w.round[2], w.round[1] + Math.sin(t) * w.round[3]]); } c.forEach(function (q) { c2.unshift(mirror(K, q)); }); out.push(c, c2); return; }
    var p = cut(K, w, 2.4); out.push(p, p.map(function (q) { return mirror(K, q); }).reverse());
  });
  return out.filter(function (p) { return p.every(function (q) { return Math.abs(q[0]) < 150; }); });
}
function flat(poly) { var s = new THREE.Shape(); poly.forEach(function (q, i) { if (i) s.lineTo(q[0], q[1]); else s.moveTo(q[0], q[1]); }); return s; }
function bend(K, g, off, uvK) { // lift a flat (degrees) shape on to the cabin wall
  var p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal, q, a, b;
  for (var i = 0; i < p.count; i++) { var az = p.getX(i), el = p.getY(i); q = onShell(K, az, el, off); a = onShell(K, az + 0.5, el); b = onShell(K, az, el + 0.5); a.sub(q); b.sub(q); if (off) { a = onShell(K, az + 0.5, el, off).sub(q); b = onShell(K, az, el + 0.5, off).sub(q); } a.cross(b).normalize(); if (a.dot(q) > 0) a.negate();
    p.setXYZ(i, q.x, q.y, q.z); n.setXYZ(i, a.x, a.y, a.z); if (uv) uv.setXY(i, az * uvK, el * uvK); }
  return g;
}
function shell(K, ps) { // a grid of small quads in degrees; cells that touch a window are cut exactly by the triangulator
  var A0 = -150, A1 = 150, E0 = -62, E1 = 80, step = 15, list = [], a, e;
  // one shape per vertical band keeps the triangles short and the curve smooth
  var s = flat([[A0, E0], [A1, E0], [A1, E1], [A0, E1]]); ps.forEach(function (p) { s.holes.push(new THREE.Path(p.map(function (q) { return new THREE.Vector2(q[0], q[1]); }))); });
  // extra tiny points stop long flat triangles across the roof and the walls
  var g = new THREE.ShapeGeometry(s); g = g.index ? g.toNonIndexed() : g; g = split(g, 14); return bend(K, g, 0, 1 / 24);
}
function split(g, max) { // cut triangles in half until no edge is longer than max degrees
  var p = g.attributes.position.array, st = [], out = [], i; for (i = 0; i < p.length; i += 9) st.push([p[i], p[i + 1], p[i + 3], p[i + 4], p[i + 6], p[i + 7]]);
  while (st.length) { var t = st.pop(), a = Math.hypot(t[0] - t[2], t[1] - t[3]), b = Math.hypot(t[2] - t[4], t[3] - t[5]), c = Math.hypot(t[4] - t[0], t[5] - t[1]), m = Math.max(a, b, c);
    if (m <= max) { out.push(t[0], t[1], 0, t[2], t[3], 0, t[4], t[5], 0); continue; }
    if (b === m) t = [t[2], t[3], t[4], t[5], t[0], t[1]]; else if (c === m) t = [t[4], t[5], t[0], t[1], t[2], t[3]];
    var mx = (t[0] + t[2]) / 2, my = (t[1] + t[3]) / 2; st.push([t[0], t[1], mx, my, t[4], t[5]], [mx, my, t[2], t[3], t[4], t[5]]); }
  var o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(out, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(out.length), 3)); o.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(out.length / 3 * 2), 2)); return o;
}
function frames(K, ps, wide) { // a bevelled metal frame round each pane, with real depth, and its screws
  var pos = [], list = [], i, j;
  ps.forEach(function (p) {
    var n = p.length, area = 0; for (i = 0; i < n; i++) area += p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1]; var sg = area > 0 ? 1 : -1;
    var out = p.map(function (q, i) { var a = p[(i + n - 1) % n], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l * sg, -dx / l * sg]; });
    function ring(o, r) { return p.map(function (q, i) { return onShell(K, q[0] + out[i][0] * o, q[1] + out[i][1] * o, r); }); }
    var R = [ring(wide, 0.004), ring(wide * 0.85, -0.026), ring(0.35, -0.026), ring(-0.1, 0.006), ring(-0.1, 0.05)];
    for (j = 0; j < 4; j++) for (i = 0; i < n; i++) { var a = R[j][i], b = R[j][(i + 1) % n], c = R[j + 1][(i + 1) % n], d = R[j + 1][i]; [a, b, c, a, c, d].forEach(function (v) { pos.push(v.x, v.y, v.z); }); }
    if (HI) for (i = 0; i < n; i += 2) { var q = p[i], c0 = onShell(K, q[0] + out[i][0] * wide * 0.6, q[1] + out[i][1] * wide * 0.6, -0.027), s = new THREE.CircleGeometry(0.0042, 6); T1.set(0, 0, 1); T2.copy(c0).negate().normalize(); Q1.setFromUnitVectors(T1, T2); s.applyMatrix4(M1.makeRotationFromQuaternion(Q1)); s.translate(c0.x, c0.y, c0.z); list.push(s); }
  });
  var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return [g].concat(list);
}

/* ---- a kit of plain parts, baked into one mesh ---- */
function Kit() { var L = [], C = [], k = { L: L, C: C,
  add: function (g, c, x, y, z, rx, ry, rz) { if (rx || ry || rz) { E1.set(rx || 0, ry || 0, rz || 0); g.applyMatrix4(M1.makeRotationFromEuler(E1)); } if (x || y || z) g.translate(x || 0, y || 0, z || 0); L.push(g); C.push(c); return k; },
  box: function (w, h, d, c, x, y, z, rx, ry, rz) { return k.add(soft(w, h, d), c, x, y, z, rx, ry, rz); },
  cyl: function (a, b, h, c, x, y, z, rx, ry, rz, n) { return k.add(new THREE.CylinderGeometry(a, b, h, n || 14), c, x, y, z, rx, ry, rz); },
  tube: function (pts, r, c, n, m) { return k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n || 24, r, m || 8), c); },
  geo: function () { return W.geoJoin(L, C); } }; return k; }
function soft(w, h, d) { // a box with its front edges shaved off, so it catches the light
  var b = Math.min(w, h, d) * 0.22, s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + b, -y); s.lineTo(x - b, -y); s.lineTo(x, -y + b); s.lineTo(x, y - b); s.lineTo(x - b, y); s.lineTo(-x + b, y); s.lineTo(-x, y - b); s.lineTo(-x, -y + b); s.closePath();
  var g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelOffset: -b * 0.8, bevelSegments: 1 }); g.translate(0, 0, -d / 2 + b); return g; }

/* ================= dial faces ================= */
var FACE = { // a0, a1: degrees clockwise from the top at the lowest and highest reading
  asi: { a0: 0, a1: 330, lo: 0, hi: 500, big: 50, small: 10, num: 100, div: 1, t: "KNOTS", t2: "AIRSPEED" },
  alt: { a0: 0, a1: 360, lo: 0, hi: 10, big: 1, small: 0.2, num: 1, div: 1, t: "FEET", t2: "ALT", wrap: 1 },
  vsi: { a0: -80, a1: -80 + 340, lo: -6, hi: 6, big: 1, small: 0.5, num: 2, div: 1, abs: 1, t: "1000 FT PER MIN", t2: "CLIMB", c: 1 },
  ralt: { a0: -140, a1: 140, lo: 0, hi: 1000, big: 100, small: 20, num: 200, div: 1, t: "FEET", t2: "RADIO ALT", green: [40, 230], red: [0, 40] },
  mach: { a0: -130, a1: 130, lo: 0.2, hi: 1, big: 0.1, small: 0.02, num: 0.2, div: 1, dec: 1, t: "MACH", red: [0.93, 1] },
  rpm: { a0: -130, a1: 130, lo: 0, hi: 110, big: 10, small: 5, num: 20, div: 1, t: "RPM %", s: 1, red: [103, 110], green: [40, 98] },
  egt: { a0: -130, a1: 130, lo: 0, hi: 1000, big: 200, small: 50, num: 200, div: 100, t: "EGT", s: 1, red: [660, 1000], green: [250, 580] },
  jpt: { a0: -130, a1: 130, lo: 0, hi: 1000, big: 200, small: 50, num: 200, div: 100, t: "JPT", s: 1, red: [660, 1000], green: [250, 600] },
  epr: { a0: -130, a1: 130, lo: 1, hi: 3.4, big: 0.4, small: 0.2, num: 0.8, div: 1, dec: 1, t: "EPR", s: 1 },
  ff: { a0: -130, a1: 130, lo: 0, hi: 12, big: 2, small: 1, num: 4, div: 1, t: "FUEL FLOW", s: 1 },
  oil: { a0: -130, a1: 130, lo: 0, hi: 60, big: 10, small: 5, num: 20, div: 1, t: "OIL", s: 1, red: [0, 8], green: [15, 45] },
  fuel: { a0: -130, a1: 130, lo: 0, hi: 100, big: 25, small: 5, num: 50, div: 1, t: "FUEL %", t2: "TOTAL", red: [0, 20] },
  clock: { a0: 0, a1: 360, lo: 0, hi: 12, big: 1, small: 0.2, num: 3, div: 1, t: "", wrap: 1, clk: 1 },
  accel: { a0: -210, a1: 90, lo: -2, hi: 4, big: 1, small: 0.2, num: 1, div: 1, t: "G", red: [2.5, 4] }
};
var FK = Object.keys(FACE);
function ang(f, v) { return (f.a0 + (f.a1 - f.a0) * clamp((v - f.lo) / (f.hi - f.lo), 0, 1)) * D; }
function drawFaces(us) { FACE.ralt.t2 = us ? "RADAR ALT" : "RADIO ALT"; // one picture holding every face: 4 across, 4 down (the last cells are the compass card and the blank)
  var c = HI ? 384 : 192, cv = canvas(c * 4, c * 4), x = cv.getContext("2d");
  x.fillStyle = "#0b0c0d"; x.fillRect(0, 0, cv.width, cv.height); x.textAlign = "center"; x.textBaseline = "middle";
  var font = function (s, w) { return (w || 700) + " " + Math.round(s) + "px 'Arial Narrow','Helvetica Neue',Arial,sans-serif"; }, ink = "#f1f0e6";
  FK.forEach(function (k, i) {
    var f = FACE[k], R = c * 0.47; x.save(); x.translate((i % 4 + 0.5) * c, (Math.floor(i / 4) + 0.5) * c);
    var g = x.createRadialGradient(0, -R * 0.3, R * 0.1, 0, 0, R); g.addColorStop(0, "#1b1d1f"); g.addColorStop(1, "#090a0b"); x.fillStyle = g; x.beginPath(); x.arc(0, 0, c / 2, 0, TAU); x.fill();
    function arc(b, col) { x.strokeStyle = col; x.lineWidth = R * (f.s ? 0.1 : 0.06); x.beginPath(); x.arc(0, 0, R * 0.95, ang(f, b[0]) - Math.PI / 2, ang(f, b[1]) - Math.PI / 2); x.stroke(); }
    if (f.green) arc(f.green, "#3fae5c"); if (f.red) arc(f.red, "#d8402e");
    var n = Math.round((f.hi - f.lo) / f.small), every = Math.round(f.big / f.small), q; x.strokeStyle = ink;
    for (q = 0; q <= n; q++) { if (f.wrap && q === n) break; var a = ang(f, f.lo + q * f.small), B = q % every === 0; x.lineWidth = R * (B ? (f.s ? 0.055 : 0.034) : 0.017); if (f.s && !B && c < 200) continue; x.beginPath(); x.moveTo(Math.sin(a) * R * 0.93, -Math.cos(a) * R * 0.93); x.lineTo(Math.sin(a) * R * (B ? 0.76 : 0.84), -Math.cos(a) * R * (B ? 0.76 : 0.84)); x.stroke(); }
    x.fillStyle = ink; x.font = font(R * (f.s ? 0.34 : f.wrap ? 0.29 : 0.23)); var m = Math.round((f.hi - f.lo) / f.num);
    for (q = 0; q <= m; q++) { var v = f.lo + q * f.num; if (f.wrap && q === (f.clk ? 0 : m)) continue; if (f.c && q === m) continue; var b = ang(f, v), r2 = R * (f.s ? 0.52 : 0.58), t = f.abs ? Math.abs(Math.round(v)) : v / f.div; x.fillText(f.dec ? t.toFixed(1).replace(/^0/, "") : Math.round(t), Math.sin(b) * r2, -Math.cos(b) * r2 + R * 0.01); }
    x.fillStyle = "#c9c9bd"; x.font = font(R * (f.s ? 0.2 : 0.105), 600); if (f.t) x.fillText(f.t, 0, f.s ? R * 0.74 : f.c ? R * 0.24 : R * 0.36); if (f.t2) x.fillText(f.t2, 0, -R * 0.3);
    if (f.c) { x.fillText("UP", -R * 0.3, -R * 0.16); x.fillText("DOWN", -R * 0.3, R * 0.16); }
    x.restore();
  });
  // compass card
  x.save(); x.translate(2.5 * c, 3.5 * c); var R = c * 0.47; x.fillStyle = "#0b0c0d"; x.beginPath(); x.arc(0, 0, c / 2, 0, TAU); x.fill(); x.strokeStyle = ink; x.fillStyle = ink;
  for (var i = 0; i < 72; i++) { x.save(); x.rotate(i * 5 * D); x.lineWidth = R * (i % 2 ? 0.014 : 0.026); x.beginPath(); x.moveTo(0, -R * 0.95); x.lineTo(0, -R * (i % 2 ? 0.87 : 0.81)); x.stroke(); if (i % 6 === 0) { var s = { 0: "N", 18: "E", 36: "S", 54: "W" }[i]; x.font = font(R * (s ? 0.27 : 0.19)); x.fillText(s || i / 2, 0, -R * 0.64); } x.restore(); } x.restore();
  return tex(cv);
}
function cellUV(k, u, v) { var i = k === "card" ? 14 : k === "blank" ? 15 : FK.indexOf(k); return [(i % 4 + 0.5 + u * 0.47) / 4, 1 - (Math.floor(i / 4) + 0.5 - v * 0.47) / 4]; }
function disc(k, x, y, z, r, n) { var g = new THREE.CircleGeometry(r, n || 28).toNonIndexed(), p = g.attributes.position, uv = g.attributes.uv; for (var i = 0; i < p.count; i++) { var q = cellUV(k, p.getX(i) / r, p.getY(i) / r); uv.setXY(i, q[0], q[1]); } g.translate(x, y, z); return g; }
function ballTex(us) { // the attitude ball: sky above, earth below, a line every ten degrees
  var cv = canvas(HI ? 1024 : 512, HI ? 512 : 256), x = cv.getContext("2d"), w = cv.width, h = cv.height, i, k; var g = x.createLinearGradient(0, 0, 0, h / 2); g.addColorStop(0, us ? "#8fa0ac" : "#5d92c4"); g.addColorStop(1, us ? "#b3bec4" : "#86b2d6"); x.fillStyle = g; x.fillRect(0, 0, w, h / 2); x.fillStyle = us ? "#17181a" : "#4b3826"; x.fillRect(0, h / 2, w, h / 2);
  x.fillStyle = "#fff"; x.fillRect(0, h / 2 - h * 0.006, w, h * 0.012); x.textAlign = "center"; x.textBaseline = "middle"; x.font = "700 " + Math.round(h * 0.036) + "px Arial,sans-serif";
  for (k = 0; k < 8; k++) { var cx = (k + 0.5) * w / 8; for (i = -80; i <= 80; i += 5) { if (!i) continue; var y = h / 2 - i / 180 * h, l = w * (i % 10 ? 0.008 : 0.017) / Math.max(0.35, Math.cos(i * D)); x.fillStyle = i > 0 && us ? "#111" : "#f2f2ea"; x.fillRect(cx - l, y - 1, l * 2, i % 10 ? 1.4 : 2.4); if (i % 10 === 0 && Math.abs(i) < 60) x.fillText(Math.abs(i), cx + l + w * 0.012, y); } }
  return tex(cv);
}
function panelArt(K, P) { // paint, seams, screws and engraved labels
  var w = HI ? 2048 : 1024, h = Math.round(w * P.h / P.w), cv = canvas(w, h), x = cv.getContext("2d"), s = w / P.w, i; function px(u) { return (u - P.x0) * s; } function py(v) { return (P.y1 - v) * s; }
  x.fillStyle = K.panel; x.fillRect(0, 0, w, h); for (i = 0; i < w * h / 260; i++) { x.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.025)" : "rgba(0,0,0,.05)"; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  P.plates.forEach(function (p) { var a = px(p[0]), b = py(p[3]), c = (p[1] - p[0]) * s, d = (p[3] - p[2]) * s, r = s * 0.012; x.strokeStyle = "rgba(0,0,0,.65)"; x.lineWidth = s * 0.0035; rr(a, b, c, d, r); x.stroke(); x.strokeStyle = "rgba(255,255,255,.09)"; x.lineWidth = s * 0.0015; rr(a + s * 0.003, b + s * 0.003, c - s * 0.006, d - s * 0.006, r); x.stroke();
    [[0.012, 0.012], [0.012, -0.012], [-0.012, 0.012], [-0.012, -0.012]].forEach(function (q) { screw(q[0] > 0 ? a + q[0] * s : a + c + q[0] * s, q[1] > 0 ? b + q[1] * s : b + d + q[1] * s); }); });
  function rr(a, b, c, d, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + c, b, a + c, b + d, r); x.arcTo(a + c, b + d, a, b + d, r); x.arcTo(a, b + d, a, b, r); x.arcTo(a, b, a + c, b, r); x.closePath(); }
  function screw(a, b) { var r = s * 0.0042; x.fillStyle = "#8b908c"; x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); x.strokeStyle = "#1a1b1c"; x.lineWidth = r * 0.45; var t = Math.random() * 3; x.beginPath(); x.moveTo(a - Math.cos(t) * r, b - Math.sin(t) * r); x.lineTo(a + Math.cos(t) * r, b + Math.sin(t) * r); x.stroke(); }
  P.dials.forEach(function (d) { var r = d.r * s, g = x.createRadialGradient(px(d.x), py(d.y) + r * 0.12, r * 0.9, px(d.x), py(d.y) + r * 0.12, r * 1.42); g.addColorStop(0, "rgba(0,0,0,.6)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.beginPath(); x.arc(px(d.x), py(d.y), r * 1.5, 0, TAU); x.fill(); });
  x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = K.ink; P.text.forEach(function (t) { x.font = "700 " + Math.round(t[3] * s) + "px 'Arial Narrow',Arial,sans-serif"; x.fillText(t[0], px(t[1]), py(t[2])); });
  return tex(cv);
}

/* ================= building a flight deck ================= */
var wallTex = null;
function wall() { if (wallTex) return wallTex; var n = HI ? 512 : 256, cv = canvas(n, n), x = cv.getContext("2d"), i; x.fillStyle = "#cfcfcf"; x.fillRect(0, 0, n, n); for (i = 0; i < n * 14; i++) { x.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.07)"; x.fillRect(Math.random() * n, Math.random() * n, 2, 2); }
  x.strokeStyle = "rgba(0,0,0,.45)"; x.lineWidth = n / 170; x.strokeRect(n * 0.03, n * 0.03, n * 0.94, n * 0.94); x.strokeStyle = "rgba(255,255,255,.25)"; x.lineWidth = n / 340; x.strokeRect(n * 0.036, n * 0.036, n * 0.93, n * 0.93); for (i = 0; i < 14; i++) [[0.07, 0], [0.93, 0], [0, 0.07], [0, 0.93]].forEach(function (q) { var u = q[0] || 0.07 + i / 13 * 0.86, v = q[1] || 0.07 + i / 13 * 0.86; x.fillStyle = "rgba(0,0,0,.35)"; x.beginPath(); x.arc(u * n, v * n + 1, n / 150, 0, TAU); x.fill(); x.fillStyle = "rgba(255,255,255,.45)"; x.beginPath(); x.arc(u * n, v * n, n / 190, 0, TAU); x.fill(); });
  wallTex = tex(cv); wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping; return wallTex; }
var LAMPS = [["BOMB DOORS", "a"], ["FUEL LOW", "r"], ["MISSILE", "r"], ["RADAR", "a"], ["FIRE", "r"], ["DAMAGE", "r"], ["GEAR DOWN", "g"], ["CURTAINS", "a"]];
var RAINVS = "varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }";
var glassU = { uT: { value: 0 }, uRain: { value: 0 }, uSnow: { value: 0 }, uSp: { value: 0 }, uSky: { value: new THREE.Color() }, uSun: { value: V(0, 1, 0) }, uSunK: { value: 0 }, uPiv: { value: new THREE.Vector4(5, -22, 27, 0) }, uAct: { value: 0 } };
var curtU = { uK: { value: 0 }, uGlow: { value: 0 }, uLit: { value: new THREE.Color() }, uCol: { value: new THREE.Color(0x9aa0a2) } };
function common(K, st) { // shell, frames, glass and curtains shared by the flight decks and the gunner's cabin
  var ps = panes(K), sc = st.sc, m;
  m = st.shell = new THREE.Mesh(shell(K, ps), new THREE.MeshLambertMaterial({ color: K.wall, map: wall(), side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = HI; sc.add(m);
  var fr = frames(K, ps, st.gun ? 2.2 : 1.7), cols = fr.map(function (g, i) { return i ? 0x8e948e : K.frame; }); m = new THREE.Mesh(W.geoJoin(fr, cols), new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 26, specular: 0x2c2e2e })); m.castShadow = m.receiveShadow = HI; sc.add(m);
  var gl = ps.map(function (p) { return bend(K, split(new THREE.ShapeGeometry(flat(p)).toNonIndexed(), 16), 0.03, 1); });
  st.glass = new THREE.Mesh(W.geoJoin(gl, null, true), new THREE.ShaderMaterial({ uniforms: glassU, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: RAINVS, fragmentShader: [
    "varying vec2 vU; varying vec3 vP; uniform float uT,uRain,uSnow,uSp,uSunK,uAct; uniform vec3 uSky,uSun; uniform vec4 uPiv;",
    "float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } vec2 h2(vec2 p){ return vec2(h1(p),h1(p+17.3)); }",
    // beads that sit, and runners that the wind drives up the glass
    "vec3 drops(vec2 u,float s,float seed,float dens){ vec2 g=u*s, i=floor(g), f=fract(g); vec2 r=h2(i+seed); if(h1(i*1.7+seed)>dens) return vec3(0.); float life=fract(uT*(.12+.2*r.x)+r.y); vec2 c=.3+.4*r; float rad=(.13+.17*r.y)*(1.-life*life*.8); vec2 d=(f-c)/rad; float l=dot(d,d); return l<1.?vec3(d,1.-l):vec3(0.); }",
    "vec4 run(vec2 u,float seed){ float sp=.35+uSp*2.2; vec2 g=vec2(u.x*.55,u.y*.09); float col=floor(g.x), r=h1(vec2(col,seed)); float y=g.y-uT*sp*(.14+.24*r)+r*9.; float iy=floor(y), fy=fract(y); float k=h1(vec2(col,iy)+seed); if(k>.5) return vec4(0.); float x=fract(g.x)-.5-(sin(u.y*.8+r*30.)*.10+sin(u.y*.27+k*9.)*.16); float head=smoothstep(.11,.0,length(vec2(x,(fy-.86)*.9)/vec2(1.,1.))); float tail=smoothstep(.05,.0,abs(x))*smoothstep(.0,.8,fy)*step(fy,.86); return vec4(x*7.,(fy-.86)*6.,head,tail*.6); }",
    "void main(){ float a=0.; vec3 c=uSky; vec2 u=vU; float wet=uRain;",
    " vec3 v=normalize(vP); float mu=max(dot(v,uSun),0.); float gl=pow(mu,14.)*.16*uSunK; float sm=.5+.5*sin(u.x*.9+sin(u.y*.5)*2.); a=.014+gl*(.7+.3*sm); c=mix(uSky,vec3(1.,.95,.85),.4);",
    " if(wet>.01){ vec2 pd=u-uPiv.xy; float ra=length(pd), an=atan(pd.x,pd.y); float sw=uAct>.5&&ra<uPiv.z&&abs(an)<1.05?smoothstep(.0,1.5,abs(an-uPiv.w))*.75:1.; float dn=wet*sw;",
    "  vec3 n=drops(u,.62,3.,dn*.75); if(n.z<=0.) n=drops(u,1.15,8.,dn*.7); if(n.z<=0.) n=drops(u,2.1,21.,dn*.55)*.8; vec4 r=run(u,5.)*step(uSnow,.5); r.zw*=dn;",
    "  float k=max(n.z>0.?1.:0.,0.); vec3 dc=uSky*(.55+.5*smoothstep(-.6,.7,-n.y))+vec3(.55)*smoothstep(.5,.1,length(n.xy-vec2(-.35,.4)))*uSky.b; float da=k*(.30+.35*(1.-n.z));",
    "  if(uSnow>.5){ dc=uSky*1.25; da=k*n.z*.75; }",
    "  c=mix(c,dc,step(.001,da)); a=max(a,da); float rr=max(r.z,r.w*.55); if(rr>.02){ c=mix(c,uSky*(.75+.5*smoothstep(.3,-.6,r.x)),rr); a=max(a,rr*.42); } a+=wet*.03; }",
    " gl_FragColor=vec4(c,a); }"].join("\n") })); st.glass.renderOrder = 1; sc.add(st.glass);
  // thermal curtains: pleated cloth that drops over each window
  var cu = []; ps.forEach(function (p) { var a = 1e9, b = -1e9, c = 1e9, d = -1e9; p.forEach(function (q) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }); var g = new THREE.PlaneGeometry(b - a + 2.6, d - c + 2.6, 16, 6).toNonIndexed(), uv = g.attributes.uv.clone(); g.translate((a + b) / 2, (c + d) / 2, 0); bend(K, g, -0.03, 1); g.setAttribute("uv", uv); cu.push(g); });
  st.curt = new THREE.Mesh(W.geoJoin(cu, null, true), new THREE.ShaderMaterial({ uniforms: curtU, side: THREE.DoubleSide, vertexShader: RAINVS, fragmentShader: "varying vec2 vU; varying vec3 vP; uniform float uK,uGlow; uniform vec3 uLit,uCol; void main(){ float y=1.-vU.y; if(y>uK) discard; float az=atan(vP.x,-vP.z)*57.3; float pl=.5+.5*sin(az*3.1+sin(y*5.+az*.4)*.5); vec3 c=uCol*uLit*(.42+.5*pl*pl)*(1.-.25*y); c*=1.-.35*smoothstep(.93,1.,y/max(uK,.01)); float e=min(min(vU.x,1.-vU.x)*3.,min(vU.y,1.-vU.y)*2.); c+=vec3(1.,.9,.68)*uGlow*(1.6*smoothstep(.09,.0,e)+.16+.12*pl); gl_FragColor=vec4(c,1.); }" })); st.curt.visible = false; sc.add(st.curt);
}
function lights(st) {
  st.sun = new THREE.DirectionalLight(0xffffff, 1); st.hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.6); st.red = new THREE.PointLight(0xff2a14, 0, 2.4, 1.6); st.red.position.set(0.15, -0.16, -0.5); st.red2 = new THREE.PointLight(0xff2a14, 0, 2.2, 1.6); st.red2.position.set(0.5, 0.45, 0.2);
  if (HI) { var s = st.sun; s.castShadow = true; s.shadow.mapSize.set(1024, 1024); var c = s.shadow.camera; c.left = c.bottom = -1.9; c.right = c.top = 1.9; c.near = 0.1; c.far = 8; s.shadow.bias = -0.0016; s.shadow.normalBias = 0.012; s.shadow.radius = 2.2; }
  st.sc.add(st.sun); st.sc.add(st.sun.target); st.sc.add(st.hemi); st.sc.add(st.red); st.sc.add(st.red2);
}
function wheelGeo(K, arms) { // the B-52 and Victor yoke, and the Valiant's handwheel
  var k = Kit(), blk = 0x17181a, m = [V(-0.135, 0.075, 0.012), V(-0.15, 0.03, 0.012), V(-0.145, -0.03, 0.006), V(-0.1, -0.052, 0), V(-0.045, -0.02, 0), V(0, -0.012, 0)];
  k.tube(m, 0.0135, blk, 26, HI ? 10 : 7); k.tube(m.map(function (p) { return V(-p.x, p.y, p.z); }), 0.0135, blk, 26, HI ? 10 : 7);
  [-1, 1].forEach(function (s) { k.add(new THREE.SphereGeometry(0.0165, 10, 8), 0x2a2c2e, s * 0.134, 0.08, 0.012); k.cyl(0.006, 0.006, 0.008, s < 0 ? 0xb32b20 : 0x8d9290, s * 0.134, 0.082, 0.028, Math.PI / 2, 0, 0, 10); k.box(0.02, 0.012, 0.012, 0x3a3d40, s * 0.118, 0.055, 0.02); for (var i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.0142, 0.0016, 5, 12), 0x0e0f10, s * (0.15 - i * 0.0005), 0.036 - i * 0.017, 0.0115, Math.PI / 2); });
  k.box(0.088, 0.062, 0.034, blk, 0, -0.014, -0.004); k.box(0.05, 0.022, 0.006, 0xb9bdb6, 0, -0.012, 0.016); k.cyl(0.024, 0.026, 0.06, 0x2c2f31, 0, -0.014, -0.045, Math.PI / 2);
  return k.geo(); }
function columnGeo(arms) { var k = Kit(); if (arms) k.tube([V(0, -0.014, -0.06), V(-0.02, -0.05, -0.16), V(-0.12, -0.16, -0.27), V(-0.16, -0.34, -0.3)], 0.022, 0x3a3e3c, 20, 10); else { k.tube([V(0, -0.014, -0.06), V(0, -0.05, -0.085), V(0, -0.2, -0.09), V(0, -0.5, -0.06)], 0.027, 0x44494a, 14, 12); k.cyl(0.038, 0.038, 0.05, 0x2b2e30, 0, -0.17, -0.09); } return k.geo(); }
function stickGeo() { var k = Kit(), blk = 0x16171a, L = [[0.012, -0.21], [0.0135, -0.12], [0.017, -0.105], [0.019, -0.09], [0.0165, -0.075], [0.0185, -0.045], [0.0175, -0.02], [0.02, 0.0], [0.0225, 0.018], [0.0215, 0.034], [0.013, 0.043], [0, 0.045]].map(function (q) { return new THREE.Vector2(q[0], q[1]); });
  var g = new THREE.LatheGeometry(L, 16); g.scale(1, 1, 1.18); k.add(g, blk); for (var i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.0185, 0.0022, 5, 14), 0x0d0e0f, 0, -0.068 + i * 0.016, 0, Math.PI / 2);
  k.cyl(0.0065, 0.0065, 0.012, 0xb32b20, -0.011, 0.04, 0.012, 0.5, 0, 0.3, 10); k.cyl(0.009, 0.009, 0.007, 0x6c7270, 0.007, 0.047, 0.004, 0.1); k.cyl(0.004, 0.0055, 0.012, 0x2c2e30, 0.007, 0.054, 0.004, 0.1); k.box(0.009, 0.034, 0.012, 0x3a3d3f, 0, 0.0, -0.03, 0.12); k.box(0.012, 0.02, 0.01, 0x8d9290, 0.02, 0.012, 0.004); k.cyl(0.02, 0.024, 0.03, 0x2a2d2f, 0, -0.215, 0);
  k.tube([V(0, -0.21, 0), V(0, -0.36, -0.02), V(0, -0.55, 0.02)], 0.0155, 0x4a4f50, 10, 10); return k.geo(); }
function panelPlan(K) { // where every dial goes, in panel coordinates (x from the captain's eye, y up from the top edge of the panel)
  var P = { x0: -0.62, y1: 0.0, dials: [], text: [], plates: [] }, m = K.cx, r = 0.05, i, j; P.w = 2 * (m - P.x0); P.h = 0.62;
  function d(k, x, y, r, n) { var o = { k: k, x: x, y: y, r: r, n: n }; P.dials.push(o); return o; }
  [0, 1].forEach(function (side) { var o = side ? 2 * m : 0, dx = 0.118; // six flight instruments in front of each pilot
    d("asi", o - dx, -0.075, r); d("ball", o, -0.073, r * 1.08); d("alt", o + dx, -0.075, r); d("ralt", o - dx, -0.196, r); d("hdg", o, -0.2, r * 1.08); d("vsi", o + dx, -0.196, r);
    var s = side ? 1 : -1; d("mach", o + s * 0.232, -0.105, 0.037); d("accel", o + s * 0.232, -0.2, 0.034); d("clock", o + s * 0.318, -0.115, 0.028);
    P.plates.push([o - 0.186, o + 0.186, -0.272, -0.008]); P.plates.push(side ? [o + 0.192, o + 0.36, -0.272, -0.03] : [o - 0.36, o - 0.192, -0.272, -0.03]); });
  var e = K.eng, rows = K.rows.length, w = e === 8 ? 0.0465 : 0.078, rr = e === 8 ? 0.0205 : 0.031, rh = e === 8 ? 0.0495 : 0.076, y0 = -0.075 - (e === 8 ? 0 : 0.008);
  for (j = 0; j < rows; j++) for (i = 0; i < e; i++) d(K.rows[j], m + (i - (e - 1) / 2) * w, y0 - j * rh, rr, i);
  P.plates.push([m - w * e / 2 - 0.014, m + w * e / 2 + 0.014, -0.272, -0.008]);
  for (i = 0; i < e; i++) P.text.push([String(i + 1), m + (i - (e - 1) / 2) * w, y0 + rr + 0.012, 0.0125]);
  d("fuel", m - 0.09, -0.335, 0.04); d("oil", m + 0.0, -0.335, 0.03, 0); d("accel", m + 0.085, -0.335, 0.03); P.plates.push([m - 0.17, m + 0.17, -0.4, -0.28]);
  [0, 2 * m].forEach(function (o) { P.text.push(["AIRSPEED", o - 0.118, -0.0165, 0.0085], [K.us ? "ATTITUDE" : "DIRECTOR HORIZON", o, -0.0125, 0.0085], ["ALTIMETER", o + 0.118, -0.0165, 0.0085], [K.us ? "RADAR ALT" : "RADIO ALT", o - 0.118, -0.2575, 0.0085], [K.us ? "COMPASS" : "BEAM COMPASS", o, -0.264, 0.0085], ["VERTICAL SPEED", o + 0.118, -0.2575, 0.0085]); });
  P.text.push([K.plate, -0.276, -0.235, 0.014], [K.us ? "STRATOFORTRESS" : "ROYAL AIR FORCE", -0.276, -0.253, 0.0085], [K.us ? "FUEL TOTALISER" : "FUEL CONTENTS", m - 0.09, -0.287, 0.0085]);
  return P;
}
function setInst(mesh, i, x, y, z, a, w, l) { M1.makeRotationZ(-a); var e = M1.elements; e[0] *= w; e[1] *= w; e[4] *= l; e[5] *= l; e[12] = x; e[13] = y; e[14] = z; mesh.setMatrixAt(i, M1); }
var red = new THREE.Color(0xff3a1c), white = new THREE.Color(1, 1, 1);
function build(type) {
  var K = DECK[type], st = { K: K, type: type, sc: new THREE.Scene(), eng: [], head: V() }, sc = st.sc, i, k, m, P = panelPlan(K); st.P = P;
  common(K, st); lights(st);
  /* the instrument panel and everything fixed to it */
  var pg = st.panel = new THREE.Group(); pg.position.set(0, K.lip - 0.053, -0.8); pg.rotation.x = -0.2; sc.add(pg);
  var art = panelArt(K, P), pl = new THREE.PlaneGeometry(P.w, P.h); pl.translate(P.x0 + P.w / 2, P.y1 - P.h / 2, 0); st.pMat = new THREE.MeshLambertMaterial({ map: art, emissiveMap: art, emissive: 0x000000 }); m = new THREE.Mesh(pl, st.pMat); m.receiveShadow = HI; pg.add(m);
  var faces = [], bez = Kit(), glass = [], nd = st.needles = [], n = HI ? 32 : 20;
  P.dials.forEach(function (d) {
    var z = 0.004; if (d.k !== "ball") faces.push(disc(d.k === "hdg" ? "blank" : d.k, d.x, d.y, z, d.r, n));
    var R = d.r, b = [[R * 0.94, 0.005], [R * 0.97, 0.013], [R * 1.05, 0.0155], [R * 1.13, 0.012], [R * 1.15, 0.0]].map(function (q) { return new THREE.Vector2(q[0], q[1]); }); var L = new THREE.LatheGeometry(b, n); L.rotateX(Math.PI / 2); L.translate(d.x, d.y, 0); bez.L.push(L); bez.C.push(K.us ? 0x2a2c2d : 0x232527);
    if (HI) glass.push((function () { var g = new THREE.CircleGeometry(R * 0.96, 20).toNonIndexed(); g.translate(d.x, d.y, 0.0125); return g; })());
    function add(v, f, l, w, c, dz) { nd.push({ d: d, v: v, f: f, l: l * d.r, w: w * d.r, c: c || 0xf4f3ea, z: z + 0.0025 + (dz || 0) }); }
    if (d.k === "alt") { add("alt4", FACE.alt, 0.36, 0.16, 0xc9c9c0); add("alt3", FACE.alt, 0.55, 0.13, 0xf4f3ea, 0.0008); add("alt2", FACE.alt, 0.86, 0.07, 0xf4f3ea, 0.0016); }
    else if (d.k === "clock") { add("hr", FACE.clock, 0.5, 0.12); add("min", FACE.clock, 0.78, 0.08, 0, 0.0008); }
    else if (d.k === "hdg") add("crs", null, 0.93, 0.12, 0xffb52a, 0.004);
    else if (d.k !== "ball") add(d.k === "oil" && d.n === 0 && d.y < -0.3 ? "hyd" : d.k, FACE[d.k], FACE[d.k].s ? 0.84 : 0.86, FACE[d.k].s ? 0.12 : 0.075);
  });
  var fm = drawFaces(K.us); st.fMat = new THREE.MeshLambertMaterial({ map: fm, emissiveMap: fm, emissive: 0x333333 }); m = new THREE.Mesh(W.geoJoin(faces, null, true), st.fMat); m.receiveShadow = HI; pg.add(m);
  // knobs, switches and guards along the panel
  function tog(k, x, y, z, up) { k.cyl(0.0052, 0.0058, 0.005, 0x9aa09c, x, y, z + 0.0025, Math.PI / 2, 0, 0, 8); k.cyl(0.0026, 0.0017, 0.017, 0xc9cdc8, x, y + (up ? 0.005 : -0.005), z + 0.011, Math.PI / 2 + (up ? -0.55 : 0.55), 0, 0, 7); }
  for (i = 0; i < 6; i++) { tog(bez, -0.34 + i * 0.024, -0.3, 0, i % 3); if (i < 3) { bez.cyl(0.009, 0.011, 0.014, 0x111213, -0.33 + i * 0.05, -0.345, 0.007, Math.PI / 2); bez.box(0.002, 0.009, 0.002, 0xe8e8e0, -0.33 + i * 0.05, -0.341, 0.0145); } }
  for (i = 0; i < 7; i++) tog(bez, -0.12 + i * 0.04, -0.305, 0, (i * 5) % 3);
  for (i = 0; i < 4; i++) { bez.cyl(0.0075, 0.009, 0.012, 0x111213, 2 * K.cx - 0.15 + i * 0.1, -0.31, 0.006, Math.PI / 2); tog(bez, 2 * K.cx - 0.1 + i * 0.1, -0.31, 0, 1); }
  m = new THREE.Mesh(bez.geo(), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x3c3f40 })); m.receiveShadow = HI; m.castShadow = HI; pg.add(m);
  // needles: one instanced mesh
  var ng = new THREE.BufferGeometry(); ng.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.2, 0, 0.5, -0.2, 0, 0.42, 0.72, 0, -0.5, -0.2, 0, 0.42, 0.72, 0, -0.42, 0.72, 0, -0.42, 0.72, 0, 0.42, 0.72, 0, 0, 1, 0], 3)); ng.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  st.nMat = new THREE.MeshLambertMaterial({ emissive: 0x444444 }); st.nMesh = new THREE.InstancedMesh(ng, st.nMat, nd.length); st.nMesh.frustumCulled = false; var col = new THREE.Color(); nd.forEach(function (o, i) { st.nMesh.setColorAt(i, col.set(o.c)); setInst(st.nMesh, i, o.d.x, o.d.y, o.z, 0, o.w, o.l); }); pg.add(st.nMesh);
  // hubs over the needle roots, the fixed aeroplane marks and the compass lubber lines
  k = Kit(); nd.forEach(function (o) { if (o.v !== "alt4" && o.v !== "alt3" && o.v !== "hr") k.cyl(o.d.r * 0.085, o.d.r * 0.1, 0.004, 0x1c1e1f, o.d.x, o.d.y, o.z + 0.0015, Math.PI / 2, 0, 0, 12); });
  st.balls = []; st.cards = []; var bm = new THREE.MeshLambertMaterial({ map: ballTex(K.us), emissive: 0x222222 }); bm.emissiveMap = bm.map; st.bMat = bm;
  P.dials.forEach(function (d) {
    if (d.k === "ball") { var h = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(d.r * 0.985, 28, 20), bm); s.rotation.order = "ZXY"; h.scale.z = 0.3; h.position.set(d.x, d.y, -0.004); h.add(s); pg.add(h); st.balls.push(s); var y = 0xffb52a, R = d.r;
      [-1, 1].forEach(function (q) { k.box(R * 0.42, R * 0.055, 0.0015, y, d.x + q * R * 0.55, d.y, 0.013); k.box(R * 0.055, R * 0.17, 0.0015, y, d.x + q * R * 0.36, d.y - R * 0.07, 0.013); }); k.box(R * 0.09, R * 0.09, 0.0015, y, d.x, d.y, 0.0133); for (i = -60; i <= 60; i += i > -30 && i < 30 ? 10 : 30) k.box(R * 0.03, R * (i % 30 ? 0.08 : 0.14), 0.001, 0xf4f3ea, d.x + Math.sin(i * D) * R * 0.87, d.y + Math.cos(i * D) * R * 0.87, 0.0128, 0, 0, -i * D); }
    if (d.k === "hdg") { var c = new THREE.Mesh(disc("card", 0, 0, 0, d.r * 0.96, 36), st.fMat); c.position.set(d.x, d.y, 0.0052); pg.add(c); st.cards.push(c); k.box(d.r * 0.05, d.r * 0.26, 0.0012, 0xf4f3ea, d.x, d.y + d.r * 0.85, 0.011); [[0, 0.02, 0.06, 0.5], [0, 0.06, 0.44, 0.06], [0, -0.18, 0.2, 0.05]].forEach(function (q) { k.box(d.r * q[2], d.r * q[3], 0.0012, 0xf4f3ea, d.x + q[0], d.y + d.r * q[1], 0.0115); }); }
  });
  st.kMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x222222 }); pg.add(new THREE.Mesh(k.geo(), st.kMat));
  if (HI) { var rc = canvas(64, 64), rx = rc.getContext("2d"), gr = rx.createLinearGradient(0, 0, 50, 64); gr.addColorStop(0, "#777"); gr.addColorStop(0.34, "#2a2a2a"); gr.addColorStop(0.36, "#0a0a0a"); gr.addColorStop(1, "#000"); rx.fillStyle = gr; rx.fillRect(0, 0, 64, 64); st.shine = tex(rc); st.sMat = new THREE.MeshBasicMaterial({ map: st.shine, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.2 }); m = new THREE.Mesh(W.geoJoin(glass, null, true), st.sMat); m.renderOrder = 2; pg.add(m); }
  /* coaming: a padded shelf over the panel, raised in front of each pilot, with the warning lamps on top */
  var cw = 44, prof = [[-1.4, -0.09], [-1.12, -0.035], [-0.88, 0.0], [-0.74, 0.006], [-0.655, -0.001], [-0.64, -0.012], [-0.645, -0.028], [-0.7, -0.032]], cp = [], X0 = K.c[0] - K.r[0] * 0.99, X1 = K.c[0] + K.r[0] * 0.99;
  function lipY(x) { var a = Math.min(Math.abs(x), Math.abs(x - 2 * K.cx)); return K.lip + 0.0 - 0.03 * Math.pow(clamp((a - 0.2) / 0.3, 0, 1), 2) * (Math.abs(x - K.cx) > K.cx + 0.2 ? 0.8 : 0.6); }
  st.lipY = lipY; function cpt(i, j) { var x = lerp(X0, X1, i / cw); return [x, lipY(x) + prof[j][1], prof[j][0]]; }
  for (i = 0; i < cw; i++) for (var j = 0; j < prof.length - 1; j++) { var a = cpt(i, j), b = cpt(i + 1, j), c = cpt(i + 1, j + 1), d = cpt(i, j + 1); cp.push(a, d, c, a, c, b); }
  var cg = new THREE.BufferGeometry(), arr = []; cp.forEach(function (q) { arr.push(q[0], q[1], q[2]); }); cg.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3)); cg.computeVertexNormals(); cg = smoothN(cg);
  k = Kit(); k.L.push(cg); k.C.push(K.coam);
  // stitched edge, the standby compass on the centre post, and the consoles down both sides
  k.tube((function () { var o = []; for (i = 0; i <= 20; i++) { var x = lerp(X0, X1, i / 20); o.push(V(x, lipY(x) - 0.012, -0.638)); } return o; })(), 0.0075, 0x1d1f1f, 60, 6);
  var cz = K.cx, sb = onShell(K, Math.atan2(cz, K.type === "vulcan" ? 1.05 : 1.15) / D, type === "vulcan" ? 17.5 : 16, -0.05); k.box(0.07, 0.06, 0.05, 0x18191a, sb.x, sb.y, sb.z); k.box(0.05, 0.026, 0.006, 0xd8d6c6, sb.x, sb.y, sb.z + 0.026); k.box(0.0025, 0.026, 0.002, 0x111111, sb.x, sb.y, sb.z + 0.03); k.cyl(0.006, 0.006, 0.07, 0x2b2e2f, sb.x, sb.y + 0.05, sb.z);
  [-1, 1].forEach(function (s) { var x = K.cx + s * (K.cx + 0.44); k.box(0.2, 0.05, 1.0, 0x33383a, x, -0.47, -0.36, 0.06); k.box(0.17, 0.012, 0.28, 0x191b1c, x, -0.442, -0.62, 0.06); k.box(0.17, 0.012, 0.28, 0x191b1c, x, -0.452, -0.31, 0.06);
    for (i = 0; i < 12; i++) { var tx = x - 0.055 + (i % 4) * 0.036, tz = -0.7 + Math.floor(i / 4) * 0.07; k.cyl(i % 5 ? 0.0055 : 0.012, i % 5 ? 0.0065 : 0.014, 0.014, i % 5 ? 0x9aa09c : 0x0f1011, tx, -0.432, tz); if (i % 5) k.cyl(0.0028, 0.0018, 0.018, 0xd2d5d0, tx, -0.42, tz + 0.004, 0.5); } });
  [-1, 1].forEach(function (s) { var g = new THREE.Matrix4().makeRotationY(-s * 0.95), ws = onShell(K, -38, -25, -0.13), at = V(s < 0 ? ws.x : 2 * K.cx - ws.x, ws.y + 0.02, ws.z), kk = Kit(); // oxygen regulator and station box
    kk.box(0.19, 0.15, 0.05, 0x3f4547, 0, 0, 0); kk.cyl(0.032, 0.034, 0.012, 0x141516, -0.045, 0.025, 0.028, Math.PI / 2, 0, 0, 20); kk.cyl(0.027, 0.027, 0.002, 0x0c0d0e, -0.045, 0.025, 0.035, Math.PI / 2, 0, 0, 20); kk.box(0.003, 0.022, 0.002, 0xf1f0e6, -0.049, 0.033, 0.0365, 0, 0, 0.5); for (i = 0; i < 9; i++) kk.box(0.002, 0.006, 0.001, 0xf1f0e6, -0.045 + Math.sin((i - 4) * 0.55) * 0.022, 0.025 + Math.cos((i - 4) * 0.55) * 0.022, 0.0365, 0, 0, -(i - 4) * 0.55);
    [0xb32b20, 0xd9d9cf, 0x3f7d4e].forEach(function (c, i) { kk.box(0.011, 0.026, 0.012, c, 0.018 + i * 0.026, 0.035, 0.032, -0.25); }); for (i = 0; i < 5; i++) { kk.cyl(0.0052, 0.006, 0.005, 0x9aa09c, -0.066 + i * 0.033, -0.042, 0.027, Math.PI / 2, 0, 0, 8); kk.cyl(0.0026, 0.0018, 0.018, 0xd2d5d0, -0.066 + i * 0.033, -0.042 + (i % 2 ? 0.005 : -0.005), 0.035, Math.PI / 2 + (i % 2 ? -0.5 : 0.5), 0, 0, 7); }
    kk.L.forEach(function (q, i) { q = q.applyMatrix4(g); q.translate(at.x, at.y, at.z); k.L.push(q); k.C.push(kk.C[i]); }); });
  k.box(P.w + 0.5, 0.5, 0.02, 0x1b1d1e, K.cx, -0.86, -0.72); // the dark under the panel
  k.box(0.3, 0.05, 0.36, 0x33383a, K.cx, -0.625, -0.5, 0.35); // pedestal
  k.box(0.285, 0.082, 0.05, 0x191b1c, K.cx, lipY(K.cx) + 0.044, -0.735); // the warning panel stands on the coaming between the pilots
  m = new THREE.Mesh(k.geo(), new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 12, specular: 0x1a1b1b })); m.castShadow = m.receiveShadow = HI; sc.add(m);
  /* warning lamps */
  var lc = canvas(1024, 64), lx = lc.getContext("2d"); lx.fillStyle = "#fff"; lx.fillRect(0, 0, 1024, 64); lx.fillStyle = "#111"; lx.textAlign = "center"; lx.textBaseline = "middle"; lx.font = "800 24px 'Arial Narrow',Arial,sans-serif"; LAMPS.forEach(function (l, i) { l[0].split(" ").forEach(function (t, q, all) { lx.font = "800 " + (t.length > 7 ? 19 : 23) + "px 'Arial Narrow',Arial,sans-serif"; lx.fillText(t, i * 128 + 64, all.length > 1 ? 20 + q * 27 : 34); }); lx.strokeStyle = "#000"; lx.lineWidth = 8; lx.strokeRect(i * 128, 0, 128, 64); });
  var lp = [], ln = [], lu = [], lcv = [], ly0 = lipY(K.cx) + 0.044; for (i = 0; i < 8; i++) { var x0 = K.cx - 0.0975 + (i % 4) * 0.065, w2 = 0.0305, yy = ly0 + (i < 4 ? 0.0165 : -0.0165), h2 = 0.0145, zz = -0.7065; [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(function (q) { lp.push(x0 + q[0] * w2, yy + q[1] * h2, zz); ln.push(0, 0, 1); lu.push((i + 0.5 + q[0] * 0.5) / 8, 0.5 + q[1] * 0.5); lcv.push(0.1, 0.1, 0.1); }); }
  var lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute("normal", new THREE.Float32BufferAttribute(ln, 3)); lg.setAttribute("uv", new THREE.Float32BufferAttribute(lu, 2)); lg.setAttribute("color", new THREE.Float32BufferAttribute(lcv, 3)); st.lamps = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ map: tex(lc), vertexColors: true })); sc.add(st.lamps); st.lampS = "";
  /* the controls */
  var cm = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 48, specular: 0x4a4d4e }); st.yokes = [];
  [0, 2 * K.cx].forEach(function (o) { var g = new THREE.Group(), a, b = null; g.position.set(o, K.stick === "stick" ? -0.36 : -0.375, K.stick === "stick" ? -0.47 : -0.5); if (K.stick === "stick") a = new THREE.Mesh(stickGeo(), cm); else { a = new THREE.Mesh(wheelGeo(K), cm); b = new THREE.Mesh(columnGeo(K.stick === "arms"), cm); g.add(b); if (b) b.castShadow = HI; } g.add(a); a.castShadow = a.receiveShadow = HI; sc.add(g); st.yokes.push({ g: g, w: a, y: g.position.y, z: g.position.z }); });
  // throttles: one lever, drawn as many times as there are engines
  k = Kit(); k.box(0.0055, 0.1, 0.012, 0x565b59, 0, 0.05, 0); var e8 = K.eng === 8; k.cyl(0.0105, 0.0105, e8 ? 0.0175 : 0.03, e8 ? 0xdedfd6 : 0x141517, 0, 0.106, 0, 0, 0, Math.PI / 2, 14); if (!e8) k.box(0.02, 0.006, 0.012, 0xb32b20, 0, 0.118, 0);
  var tg = k.geo(), sides = K.thr === "out" ? [-0.38, 2 * K.cx + 0.38] : [K.cx]; st.thr = new THREE.InstancedMesh(tg, cm, K.eng * sides.length); st.thr.frustumCulled = false; st.thrX = []; k = Kit();
  sides.forEach(function (sx) { var w = e8 ? 0.024 : 0.036, W2 = w * K.eng + 0.03, q = new THREE.CylinderGeometry(0.085, 0.085, W2, 26, 1, false, 0, Math.PI); k.add(q, 0x2a2d2e, sx, -0.5, -0.56, 0, 0, Math.PI / 2); for (i = 0; i < K.eng; i++) { var x = sx + (i - (K.eng - 1) / 2) * w; st.thrX.push(x); k.add(new THREE.CylinderGeometry(0.0856, 0.0856, 0.007, 26, 1, true, 0, Math.PI), 0x08090a, x, -0.5, -0.56, 0, 0, Math.PI / 2); } k.box(W2 + 0.03, 0.2, 0.2, 0x33383a, sx, -0.6, -0.56); });
  sc.add(st.thr); m = new THREE.Mesh(k.geo(), new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 20, specular: 0x222424 })); m.receiveShadow = HI; sc.add(m);
  // windscreen wipers, parked at the foot of the captain's window
  if (K.wipe) { k = Kit(); k.box(0.006, 0.42, 0.006, 0x101112, 0, 0.21, 0); k.box(0.012, 0.3, 0.008, 0x0a0a0b, 0, 0.29, 0.004); st.wipe = new THREE.Mesh(k.geo(), new THREE.MeshLambertMaterial({ vertexColors: true })); var wp = onShell(K, 5, -20, 0.06); st.wipe.position.copy(wp); st.wipe.lookAt(0, 0.1, 0); st.wq = st.wipe.quaternion.clone(); sc.add(st.wipe); }
  st.eye = X.eye(type); st.eng = new Float32Array(K.eng).fill(0.3); return st;
}
function smoothN(g) { // average the normals of points that share a place
  var p = g.attributes.position, n = g.attributes.normal, m = {}, i, k; for (i = 0; i < p.count; i++) { k = p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3); (m[k] = m[k] || V()).add(T1.set(n.getX(i), n.getY(i), n.getZ(i))); p.k = 0; } for (i = 0; i < p.count; i++) { k = p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3); T1.copy(m[k]).normalize(); n.setXYZ(i, T1.x, T1.y, T1.z); } return g; }

/* ---- the B-52 tail gunner's cabin: he sat in the very tail behind four .50 calibre guns, facing backwards ---- */
function buildGun() {
  var st = { K: GUN, gun: 1, sc: new THREE.Scene(), eng: [] }, sc = st.sc, i, m, k; common(GUN, st); lights(st); st.red.position.set(0, -0.35, -0.3);
  k = Kit(); for (i = 0; i < 9; i++) k.box(0.2, 0.03, 0.01, 0x3a3f3b, -0.8 + i * 0.2, -0.62, -0.8);
  k.box(1.5, 0.05, 0.3, 0x3a3f3b, 0, -0.62, -0.68, 0.25); [-1, 1].forEach(function (s) { k.box(0.24, 0.2, 0.22, 0x2b2f2d, s * 0.62, -0.5, -0.62, 0, s * -0.45); for (i = 0; i < 8; i++) k.cyl(i % 3 ? 0.006 : 0.013, i % 3 ? 0.007 : 0.015, 0.016, i % 3 ? 0xaab0ab : 0x101112, s * (0.56 + (i % 4) * 0.035), -0.392, -0.66 + Math.floor(i / 4) * 0.06); });
  m = new THREE.Mesh(k.geo(), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 14, specular: 0x1c1d1d })); m.castShadow = m.receiveShadow = HI; sc.add(m);
  // the turret: four barrels with cooling jackets, turning with the sight
  k = Kit(); [[-0.3, 0.05], [-0.18, -0.05], [0.18, -0.05], [0.3, 0.05]].forEach(function (q) { var a = q[0], b = q[1]; k.cyl(0.026, 0.026, 0.62, 0x2d3032, a, b, -0.55, Math.PI / 2, 0, 0, 14); k.cyl(0.0165, 0.0165, 0.95, 0x1b1d1e, a, b, -0.95, Math.PI / 2, 0, 0, 12); k.cyl(0.024, 0.018, 0.07, 0x141516, a, b, -1.44, Math.PI / 2, 0, 0, 12); for (i = 0; i < 9; i++) k.add(new THREE.TorusGeometry(0.0265, 0.0035, 5, 14), 0x17191a, a, b, -0.3 - i * 0.06); });
  k.box(0.78, 0.2, 0.34, 0x555b56, 0, 0, -0.16); k.cyl(0.2, 0.2, 0.86, 0x4b514c, 0, 0, -0.04, 0, 0, Math.PI / 2, 20); st.tur = new THREE.Mesh(k.geo(), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x55595a })); st.tur.position.set(0, -0.66, -0.75); st.tur.castShadow = st.tur.receiveShadow = HI; sc.add(st.tur);
  // muzzle flashes
  var fc = canvas(64, 64), fx = fc.getContext("2d"), g = fx.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, "#fff"); g.addColorStop(0.25, "#ffdc82"); g.addColorStop(0.6, "#b04a10"); g.addColorStop(1, "#000"); fx.fillStyle = g; fx.beginPath(); for (i = 0; i < 16; i++) { var a = i / 16 * TAU, r = i % 2 ? 11 : 31; fx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } fx.fill(); fx.globalAlpha = 0.6; fx.beginPath(); fx.arc(32, 32, 15, 0, TAU); fx.fill();
  st.fl = [-0.3, -0.18, 0.18, 0.3].map(function (x, i) { var s = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: tex(fc), color: new THREE.Color(3, 2.4, 1.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.position.set(x, i === 0 || i === 3 ? 0.05 : -0.05, -1.52); s.visible = false; st.tur.add(s); return s; });
  st.gl = new THREE.PointLight(0xffb050, 0, 3, 1.5); st.gl.position.set(0, -0.5, -1.7); sc.add(st.gl);
  // the optical sight in front of the gunner's eye: a slanted glass in a sturdy frame, carried with his aim
  k = Kit(); k.tube([V(-0.075, 0.062, -0.5), V(-0.083, -0.02, -0.5), V(-0.075, -0.066, -0.5)], 0.0045, 0x17191a, 12, 8); k.tube([V(0.075, 0.062, -0.5), V(0.083, -0.02, -0.5), V(0.075, -0.066, -0.5)], 0.0045, 0x17191a, 12, 8); k.tube([V(-0.075, -0.066, -0.5), V(-0.045, -0.092, -0.5), V(0, -0.1, -0.5), V(0.045, -0.092, -0.5), V(0.075, -0.066, -0.5)], 0.0055, 0x17191a, 16, 8); k.box(0.05, 0.03, 0.05, 0x26292b, 0, -0.118, -0.5); k.cyl(0.013, 0.015, 0.02, 0x111213, 0, -0.1, -0.5); k.cyl(0.009, 0.009, 0.016, 0x0f1011, 0.032, -0.118, -0.49, 0, 0, Math.PI / 2); k.tube([V(0, -0.13, -0.5), V(0, -0.24, -0.52), V(0, -0.45, -0.58)], 0.0095, 0x33373a, 12, 10);
  st.sight = new THREE.Group(); m = new THREE.Mesh(k.geo(), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x3a3c3c })); st.sight.add(m); var sg = new THREE.Mesh(new THREE.PlaneGeometry(0.155, 0.13), new THREE.MeshBasicMaterial({ color: 0xbfe0d0, transparent: true, opacity: 0.05, depthWrite: false })); sg.position.set(0, 0, -0.502); st.sight.add(sg); sc.add(st.sight);
  return st;
}

/* the V-bomber's refuelling probe, seen over the nose (it lives in the outside world, so it can meet the basket) */
var nose = null;
function probe(b) { var u = b.userData.probe, sc = W.cur.scene; if (!u || !sc) return; if (!nose) { var k = Kit(), g; k.tube([V(0, 0, 0.3), V(0, 0, 1.3), V(0, -0.02, 2), V(0, -0.2, 2.7), V(0, -0.62, 3.3), V(0, -1.2, 3.7)], 0.07, 0x9aa2a6, 28, 14); k.cyl(0.105, 0.075, 0.2, 0x767d80, 0, 0, 0.26, -Math.PI / 2, 0, 0, 16); k.cyl(0.05, 0.1, 0.2, 0xb8bdbd, 0, 0, 0.07, -Math.PI / 2, 0, 0, 16); nose = new THREE.Mesh(k.geo(), new THREE.MeshLambertMaterial({ vertexColors: true })); nose.visible = false; }
  if (nose.parent !== sc) sc.add(nose); nose.position.copy(u).applyQuaternion(b.quaternion).add(b.position); nose.quaternion.copy(b.quaternion); }

/* ================= every frame ================= */
var cam = new THREE.PerspectiveCamera(62, 1.7, 0.03, 12), decks = {}, st = null, mode = "", on = false, head = { y: 0, p: 0, r: 0, x: 0, ey: 0, sy: 0, sp: 0 }, look = { on: false, id: 0, x: 0, y: 0, yaw: 0, pit: 0, t: 0 }, ctl = { x: 0, y: 0, thr: 0 }, sm = { vs: 0, ly: 0, g: 1, vp: 0, det: 0, tk: 0 }, tm = 0, lift = 0;
var val = { asi: 0, alt2: 0, alt3: 0, alt4: 0, vsi: 0, ralt: 0, mach: 0, fuel: 0, accel: 1, hr: 0, min: 0, hyd: 40, crs: 0 };
function flying() { return G.phase === "takeoff" || G.phase === "refuel" || G.phase === "pen" || G.phase === "land"; }
function want() { var p = X.plane(); if (!p || p.dead || !X.bomber() || !flying() || G.mode === "silo") return ""; if (G.phase === "pen" && G.station === 2) return X.tailGun ? "gun" : ""; if (G.station !== 0) return ""; return on || (G.phase === "pen" && G.curt && (G.curt.want || G.curt.k > 0.02)) ? "fly" : ""; }
function setMode(m) {
  if (m === mode) return; mode = m; document.body.classList.toggle("ckOn", m === "fly"); document.body.classList.toggle("gunOn", m === "gun"); st = null;
  if (m === "gun") st = decks.gun || (decks.gun = buildGun()); else if (m) { var t = X.bomber().userData.type; if (!DECK[t]) t = X.type || "b52"; st = decks[t] || (decks[t] = build(t)); sm.ly = X.plane().pos.y; sm.vp = 0; }
  if (st) { W.over = over; } else W.over = null; head.y = head.p = head.r = 0; look.yaw = look.pit = 0;
}
function shakeN(t, a) { return Math.sin(t * 37.1 + a) * 0.5 + Math.sin(t * 61.7 + a * 2.3) * 0.3 + Math.sin(t * 23.3 + a * 5.1) * 0.4; }
function frame(dt, main) {
  setMode(want()); if (!mode) return; var p = X.plane(), b = X.bomber(), cu = W.cur, i; tm += dt;
  var night = cu.night, dusk = cu.tod === "dusk", kt = p.speed * 1.944, agl = Math.max(0, X.agl());
  /* light: the sun in the aeroplane's own frame, so its patches slide across the panel in a turn */
  Q1.copy(b.quaternion); if (st.gun) { E1.set(0, Math.PI, 0); Q2.setFromEuler(E1); Q1.multiply(Q2); } Q2.copy(Q1).invert(); T1.copy(cu.sdir || T3.set(0.3, 0.8, 0.2)).applyQuaternion(Q2);
  var cl = G.phase === "pen" && G.curt && !st.gun ? G.curt.k : 0, bright = 1 - cl * 0.93, wd = cu.sun ? cu.sun.intensity : 1; if (cu.sun) st.sun.color.copy(cu.sun.color);
  st.sun.position.set(st.K.c[0], 0, -0.3).addScaledVector(T1, 4); st.sun.target.position.set(st.K.c[0], 0, -0.3); st.sun.intensity = wd * bright * (night ? 0.5 : 1.15) * (HI ? 1 : clamp(0.55 - T1.z * 0.6, 0.12, 0.8));
  var fl = cu.flash || 0; if (cu.hemi) { st.hemi.color.copy(cu.hemi.color); st.hemi.groundColor.copy(cu.hemi.groundColor); } st.hemi.intensity = ((night ? 0.36 : dusk ? 0.95 : 1.5) + fl * 1.4) * bright + cl * 0.1;
  var dark = Math.max(night ? 1 : dusk ? 0.35 : 0, cl), rI = dark * (st.gun ? 0.5 : 0.95); st.red.intensity = rI; st.red2.intensity = rI * 0.3;
  if (st.sMat) st.sMat.opacity = 0.2 * bright * (night ? 0.25 : 1);
  glassU.uT.value = tm; glassU.uRain.value = cu.wx.fall && G.phase !== "refuel" ? (cu.wx.fall === "snow" ? 0.45 : 0.85) : 0; glassU.uSnow.value = cu.wx.fall === "snow" ? 1 : 0; glassU.uSp.value = clamp(p.speed / 160, 0, 1); glassU.uSun.value.copy(T1); glassU.uSunK.value = night ? 0.15 : 1; if (cu.scene && cu.scene.fog) glassU.uSky.value.copy(cu.scene.fog.color).multiplyScalar(night ? 1.5 : 0.95); st.glass.visible = HI || glassU.uRain.value > 0;
  st.curt.visible = cl > 0.01; if (cl > 0.01) { curtU.uK.value = cl * 1.02; curtU.uGlow.value = parseFloat(X.glow() || 0); curtU.uLit.value.setRGB(0.16 + 0.35 * dark, 0.1 + 0.05 * dark, 0.09).multiplyScalar(0.9); }
  var sh = Math.max(0, Math.min(1.4, p.shake || 0)), rough = (p.ground ? clamp(p.speed / 60, 0, 1) * 0.9 : 0.16 + 0.5 * clamp(1 - agl / 160, 0, 1) * clamp(p.speed / 160, 0, 1) + (cu.wx.fall === "rain" ? 0.35 : 0)) + sh * 3.2;
  if (st.gun) { // the cabin stays with the aeroplane while the gunner turns his head
    cam.quaternion.copy(Q2).multiply(main.quaternion); cam.position.set(shakeN(tm, 1) * 0.0012 * rough, shakeN(tm, 4) * 0.0012 * rough, 0); if (G.gunFire) { E1.set(shakeN(tm * 1.7, 2) * 0.004, shakeN(tm * 1.9, 7) * 0.004, 0); Q1.setFromEuler(E1); cam.quaternion.multiply(Q1); main.quaternion.multiply(Q1); }
    st.sight.quaternion.copy(cam.quaternion); st.sight.position.copy(cam.position); st.tur.rotation.set(clamp(X.aim().pitch, -0.7, 0.7), X.aim().yaw, 0, "YXZ"); var f = !!G.gunFire; st.gl.intensity = f ? 1.4 * Math.random() : 0; for (i = 0; i < 4; i++) { st.fl[i].visible = f && Math.random() < 0.5; st.fl[i].rotation.z = Math.random() * 6; st.fl[i].scale.setScalar(0.7 + Math.random() * 0.6); }
    cam.fov = main.fov; match(main); return; }
  /* head: looks into the turn, sinks when you pull, nods with bumps; drag the picture to look round */
  var s = X.stick(), cy = S.inv ? s.y : -s.y, k = Math.min(1, dt * 7); ctl.x += (clamp(p.breakT > 0 ? p.breakDir : s.x, -1, 1) - ctl.x) * k; ctl.y += (clamp(cy, -1, 1) - ctl.y) * k; ctl.thr += (p.thr - ctl.thr) * Math.min(1, dt * 4);
  if (!look.on) { look.t -= dt; if (look.t < 0) { look.yaw *= Math.max(0, 1 - dt * 3); look.pit *= Math.max(0, 1 - dt * 3); } }
  var h = Math.min(1, dt * 2.6), port = main.aspect < 1, ref = G.phase === "refuel", tall = clamp((2.1 - main.aspect) / 1.6, 0, 1); if (ref && G.tk) { T1.copy(G.tk).sub(p.pos); sm.tk = clamp((Math.atan2(T1.y - 2, Math.max(8, -T1.z)) - p.pitch) * 0.62, 0.06, 0.42); } head.y += (p.roll * 0.17 - head.y) * h; head.p += (-p.pitch * 0.1 + (ref && !st.K.us ? 0.02 : ref ? sm.tk : 0) - (G.phase === "land" ? 0.03 : 0) - cl * 0.16 - head.p) * h; head.r += (-p.roll * 0.14 - head.r) * h; head.x += (-p.roll * 0.05 - head.x) * h;
  var base = (port ? -0.2 : -0.13) - tall * 0.01; E1.set(base + head.p + look.pit + shakeN(tm, 0) * 0.0011 * rough, head.y + look.yaw + shakeN(tm, 3) * 0.0009 * rough, head.r + shakeN(tm, 6) * 0.0008 * rough); cam.quaternion.setFromEuler(E1);
  cam.position.set(head.x + shakeN(tm * 0.8, 5) * 0.0011 * rough, shakeN(tm * 0.9, 9) * 0.0013 * rough - clamp((sm.g - 1) * 0.02, -0.02, 0.03), -Math.abs(look.yaw) * 0.03 - cl * 0.06);
  var hv = 27 * D, fov = 2 * Math.atan(Math.tan(hv) / main.aspect) / D; fov = clamp(fov, 60, 86) + (p.breakT > 0 ? 3 : 0); cam.fov += (fov - cam.fov) * Math.min(1, dt * 4 + (Math.abs(fov - cam.fov) > 15 ? 1 : 0));
  if (ref && !st.K.us) { lift += (1 - lift) * h; } else lift = 0; cam.position.y += lift * 0.1; cam.position.z -= lift * 0.1; // sit up to see the probe
  // the same head in the outside world
  if (!st.K.us) probe(b); main.position.set(st.eye[0], st.eye[1] + lift * 0.3, st.eye[2]).applyQuaternion(b.quaternion).add(b.position); main.quaternion.copy(b.quaternion).multiply(cam.quaternion); main.fov = cam.fov; match(main); if (cu.sky) cu.sky.position.copy(main.position);
  /* what the dials read */
  if (dt > 0) { var vy = (p.pos.y - sm.ly) / dt; sm.ly = p.pos.y; if (Math.abs(vy) < 200) sm.vs += (vy - sm.vs) * Math.min(1, dt * 4); var g = 1 + (vy - sm.vp) / dt * 0.02; sm.vp = vy; if (Math.abs(g) < 6) sm.g += ((p.ground ? 1 : clamp(1 / Math.max(0.5, Math.cos(p.roll)) + (g - 1) * 0.4, -1, 3.6)) - sm.g) * Math.min(1, dt * 2); }
  var ft = Math.max(0, p.pos.y * 3.281), now = new Date(); val.asi = kt; val.alt2 = ft / 100 % 10; val.alt3 = ft / 1000 % 10; val.alt4 = ft / 10000 % 10; val.vsi = sm.vs * 0.19685; val.ralt = agl * 3.281; val.mach = kt / 661; val.fuel = p.fuel; val.accel = sm.g; val.min = now.getMinutes() / 5 + now.getSeconds() / 300; val.hr = now.getHours() % 12 + now.getMinutes() / 60; val.hyd = 44 + shakeN(tm * 0.02, 2); val.crs = X.course();
  var nd = st.needles, N = st.eng.length; for (i = 0; i < N; i++) st.eng[i] += (((p.fuel > 0 ? p.thr : 0) - st.eng[i])) * Math.min(1, dt * (0.7 + ((i * 5) % 8) * 0.09));
  for (i = 0; i < nd.length; i++) { var o = nd[i], v, a; if (o.d.n != null && o.v !== "hyd") { var e = st.eng[o.d.n], jt = shakeN(tm * 0.12, i) * 0.004; v = o.v === "rpm" ? 58 + e * 41 + jt * 60 : o.v === "epr" ? 1.25 + e * 1.45 + jt : o.v === "ff" ? 1.5 + e * 7.5 + jt * 3 : o.v === "oil" ? 24 + e * 14 + jt * 60 : 330 + e * 270 + jt * 300; } else v = val[o.v]; a = o.f ? ang(o.f, v) : v; if (o.f && o.f.wrap) a = v / o.f.hi * TAU; if (o.s == null) o.s = a; var df = a - o.s; if (!o.f || o.f.wrap) df = Math.atan2(Math.sin(df), Math.cos(df)); o.s += df * Math.min(1, dt * 9); setInst(st.nMesh, i, o.d.x, o.d.y, o.z, o.s + (o.f && !o.f.wrap ? shakeN(tm, i) * 0.0035 * rough : 0), o.w, o.l); } st.nMesh.instanceMatrix.needsUpdate = true;
  for (i = 0; i < 2; i++) { st.balls[i].rotation.set(p.pitch * 1, -Math.PI / 2 - Math.PI / 8, p.roll * -1); st.cards[i].rotation.z = -p.yaw; }
  /* controls */
  for (i = 0; i < 2; i++) { var y = st.yokes[i]; if (st.K.stick === "stick") y.g.rotation.set(ctl.y * 0.2, 0, -ctl.x * 0.24); else { y.w.rotation.z = -ctl.x * 0.95; y.g.position.z = y.z + ctl.y * 0.055; y.g.position.y = y.y - ctl.y * 0.008; } }
  for (i = 0; i < st.thrX.length; i++) { a = 0.72 - ctl.thr * 1.3 + shakeN(0, i) * 0.02; M1.makeRotationX(a); M1.setPosition(st.thrX[i], -0.5, -0.56); T1.set(0, 0.07, 0).applyMatrix4(M1); M1.setPosition(T1); st.thr.setMatrixAt(i, M1); } st.thr.instanceMatrix.needsUpdate = true;
  if (st.wipe) { var act = glassU.uRain.value > 0 && !glassU.uSnow.value, wa = act ? Math.sin(tm * 4.2) * 0.95 : 1.25; glassU.uAct.value = act ? 1 : 0; glassU.uPiv.value.w = wa; Q1.setFromAxisAngle(T1.set(0, 0, 1), act ? wa : 1.42); st.wipe.quaternion.copy(st.wq).multiply(Q1); }
  if (st.shine) st.shine.offset.set(head.y * 0.6 + look.yaw * 0.4, look.pit * 0.4);
  /* instrument lighting: white in daylight, red after dark so the crew keep their night sight */
  var ek = night ? 0.85 : cl > 0.4 ? 0.8 : dusk ? 0.34 : 0.26; var col = dark > 0.5 ? red : white; st.fMat.emissive.copy(col).multiplyScalar(ek); st.nMat.emissive.copy(col).multiplyScalar(dark > 0.5 ? 0.6 : 0.25); st.kMat.emissive.copy(col).multiplyScalar(dark > 0.5 ? 0.22 : 0.08); st.bMat.emissive.copy(col).multiplyScalar(dark > 0.5 ? 0.42 : 0.18); st.pMat.emissive.copy(col).multiplyScalar(dark > 0.5 ? 0.17 : 0.03);
  /* warning lamps */
  var ms = 0, L = X.missiles(); for (i = 0; i < L.length; i++) if (L[i].tgt === "plane") ms++; var bl = Math.floor(tm * 5) % 2, pen = G.phase === "pen", stt = (pen && (G.doorK || 0) > 0.05 ? 1 : 0) + "" + (p.fuel < 20 ? 1 + bl : 0) + (pen && ms ? 1 + bl : 0) + (pen && (G.det || 0) > 45 ? 1 : 0) + (X.fire() ? 1 + bl : 0) + (p.hp < p.hpMax * 0.4 ? 1 : 0) + (p.ground || G.phase === "land" || (G.phase === "takeoff" && agl < 32) ? 1 : 0) + (cl > 0.5 ? 1 : 0) + (night ? "n" : "");
  if (stt !== st.lampS) { st.lampS = stt; var at = st.lamps.geometry.attributes.color, C = { a: [1.5, 0.85, 0.12], r: [1.9, 0.22, 0.12], g: [0.3, 1.5, 0.45] }; for (i = 0; i < 8; i++) { var q = +stt[i], c = q === 1 ? C[LAMPS[i][1]] : q === 2 ? [0.45, 0.07, 0.05] : night ? [0.07, 0.04, 0.035] : [0.36, 0.35, 0.32]; for (var j = 0; j < 6; j++) at.setXYZ(i * 6 + j, c[0], c[1], c[2]); } at.needsUpdate = true; }
}
function match(main) { cam.aspect = main.aspect; cam.updateProjectionMatrix(); main.updateProjectionMatrix(); }
function over(r) { if (st) r.render(st.sc, cam); }
// draws the outside world without your own aeroplane in the way, then the cockpit over it
function render(sc, main) { var b = X.bomber(), h = mode && b && b.visible, sp = W.look.speed; if (h) { b.visible = false; W.look.speed = 0; } if (nose) nose.visible = mode === "fly" && !st.K.us; W.render(sc, main); if (h) { b.visible = true; W.look.speed = sp; } }
/* drag anywhere on the picture to look round the flight deck */
var el = X.canvas; el.addEventListener("pointerdown", function (e) { if (mode !== "fly" || look.on) return; look.on = true; look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; });
addEventListener("pointermove", function (e) { if (!look.on || e.pointerId !== look.id) return; var k = cam.fov * D / innerHeight; look.yaw = clamp(look.yaw + (e.clientX - look.x) * k, -1.05, 1.05); look.pit = clamp(look.pit + (e.clientY - look.y) * k, -0.55, 0.5); look.x = e.clientX; look.y = e.clientY; });
function drop(e) { if (e.pointerId === look.id) { look.on = false; look.t = 1.2; } } addEventListener("pointerup", drop); addEventListener("pointercancel", drop);
return { frame: frame, render: render, get on() { return on; }, set on(v) { on = !!v; }, get mode() { return mode; }, look: look, get deck() { return st; }, DECK: DECK };
};
})();
