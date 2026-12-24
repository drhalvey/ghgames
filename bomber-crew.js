/* The people in the two 1962 bomber games: aircrew, missile crews and War Room officers.
   Each figure is sculpted from smooth distance shapes, turned into one skinned mesh and
   moved by a small skeleton, so knees, elbows and backs bend as they run.
   BomberCrew.make({ suit, kind, i }) gives a group about 1.85 m tall that stands on y = 0 and
   faces +z. kind: "us" and "raf" aircrew, "pilot" (enemy flyer), "silo" crew, "army", "airforce".
   BomberCrew.move(group, speed, dt) runs, walks or idles; BomberCrew.pose(group, name) holds a pose. */
(function () {
"use strict";
var T = window.THREE, TAU = Math.PI * 2, cache = {}, fine = 1, NEAR = 0.8, FAR = 0.42;
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function step(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }

/* ---- distance shapes ---- */
function cap(x, y, z, a, b) { // a tapered capsule: a and b are [x, y, z, radius]
  var bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  var h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); px -= bx * h; py -= by * h; pz -= bz * h;
  return Math.sqrt(px * px + py * py + pz * pz) - (a[3] + (b[3] - a[3]) * h);
}
function ell(x, y, z, c, r) {
  var px = x - c[0], py = y - c[1], pz = z - c[2], ax = px / r[0], ay = py / r[1], az = pz / r[2], bx = ax / r[0], by = ay / r[1], bz = az / r[2];
  var k = Math.sqrt(ax * ax + ay * ay + az * az), q = Math.sqrt(bx * bx + by * by + bz * bz); return q < 1e-6 ? -Math.min(r[0], r[1], r[2]) : k * (k - 1) / q;
}
function box(x, y, z, c, h, r) { var ax = Math.abs(x - c[0]) - h[0] + r, ay = Math.abs(y - c[1]) - h[1] + r, az = Math.abs(z - c[2]) - h[2] + r, mx = Math.max(ax, 0), my = Math.max(ay, 0), mz = Math.max(az, 0); return Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(ax, ay, az), 0) - r; }
function un(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
function both(a, b, k) { return -un(-a, -b, k); } // where two shapes overlap, with a rounded edge
function cut(a, b, k) { return -un(-a, b, k); } // a with b carved out

/* ---- turning a shape into triangles (surface nets), with normals taken from the shape itself ---- */
function net(f, lo, hi, s, out) {
  var nx = Math.ceil((hi[0] - lo[0]) / s) + 1, ny = Math.ceil((hi[1] - lo[1]) / s) + 1, nz = Math.ceil((hi[2] - lo[2]) / s) + 1, V = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), i, j, k, n = 0, sx = 1, sy = nx, sz = nx * ny;
  for (k = 0; k < nz; k++) for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) V[n++] = f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
  var E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8), base = out.p.length / 3, e = 0.004;
  for (k = 0; k < nz - 1; k++) for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
    var o = i + j * sy + k * sz, m = 0, q; for (q = 0; q < 8; q++) { c[q] = V[o + (q & 1) + (q >> 1 & 1) * sy + (q >> 2) * sz]; if (c[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue; var x = 0, y = 0, z = 0, w = 0;
    for (q = 0; q < 12; q++) { var a = E[q][0], b = E[q][1]; if ((c[a] < 0) === (c[b] < 0)) continue; var t = c[a] / (c[a] - c[b]); x += lerp(a & 1, b & 1, t); y += lerp(a >> 1 & 1, b >> 1 & 1, t); z += lerp(a >> 2, b >> 2, t); w++; }
    x = lo[0] + (i + x / w) * s; y = lo[1] + (j + y / w) * s; z = lo[2] + (k + z / w) * s;
    for (q = 0; q < 2; q++) { // settle the point on to the true surface
      var d = f(x, y, z), gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l; if (q === 0) { d = clamp(d, -s * 0.5, s * 0.5); x -= gx * d; y -= gy * d; z -= gz * d; } }
    id[o] = out.p.length / 3; out.p.push(x, y, z); out.n.push(gx, gy, gz);
  }
  function quad(a, b, c2, d, flip) { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (flip) out.i.push(a, c2, b, a, d, c2); else out.i.push(a, b, c2, a, c2, d); }
  for (k = 1; k < nz - 1; k++) for (j = 1; j < ny - 1; j++) for (i = 1; i < nx - 1; i++) {
    var p = i + j * sy + k * sz, v = V[p] < 0;
    if (v !== V[p + sx] < 0) quad(id[p - sy - sz], id[p - sz], id[p], id[p - sy], !v);
    if (v !== V[p + sy] < 0) quad(id[p - sx - sz], id[p - sx], id[p], id[p - sz], !v);
    if (v !== V[p + sz] < 0) quad(id[p - sx - sy], id[p - sy], id[p], id[p - sx], !v);
  }
  return base;
}

/* ---- the skeleton: [name, parent, x, y, z] standing with the arms a little out ---- */
var BONES = [["hips", -1, 0, 0.96, 0], ["spine", 0, 0, 1.1, -0.01], ["chest", 1, 0, 1.27, -0.01], ["head", 2, 0, 1.53, 0],
  ["armL", 2, 0.178, 1.415, -0.012], ["foreL", 4, 0.282, 1.15, -0.02], ["handL", 5, 0.362, 0.905, 0.005],
  ["armR", 2, -0.178, 1.415, -0.012], ["foreR", 7, -0.282, 1.15, -0.02], ["handR", 8, -0.362, 0.905, 0.005],
  ["legL", 0, 0.092, 0.92, 0], ["shinL", 10, 0.104, 0.5, 0.008], ["footL", 11, 0.112, 0.1, -0.02],
  ["legR", 0, -0.092, 0.92, 0], ["shinR", 13, -0.104, 0.5, 0.008], ["footR", 14, -0.112, 0.1, -0.02]];
var IDX = {}; BONES.forEach(function (b, i) { IDX[b[0]] = i; });

/* ---- the body, in a loose flying suit ---- */
function folds(x, y, z) { // creases where cloth bunches: elbows, knees, waist and ankles
  var ax = Math.abs(x), k = Math.exp(-Math.pow((y - 0.5) / 0.09, 2)) * (ax < 0.22 ? 1 : 0) + Math.exp(-Math.pow((y - 0.3) / 0.06, 2)) * (ax < 0.22 ? 1.1 : 0) + Math.exp(-Math.pow((y - 1.1) / 0.06, 2)) * (ax < 0.2 ? 0.8 : 0) + Math.exp(-Math.pow((y - 1.15) / 0.07, 2)) * (ax > 0.2 ? 1 : 0) + Math.exp(-Math.pow((y - 0.98) / 0.05, 2)) * (ax > 0.3 ? 1 : 0) + 0.12;
  return k * 0.004 * (Math.sin(y * 97 + x * 26 + Math.sin(x * 37 + z * 41 + y * 13) * 2.6) + 0.7 * Math.sin(y * 57 - z * 61 + x * 43 + 2 * Math.sin(y * 19)));
}
function torso(x, y, z) {
  var ax = Math.abs(x), d = ell(ax, y, z, [0, 0.965, -0.008], [0.165, 0.125, 0.122]);
  d = un(d, cap(ax, y, z, [0.07, 0.925, -0.045, 0.092], [0.09, 0.9, -0.02, 0.09]), 0.05);
  d = un(d, ell(ax, y, z, [0, 1.1, 0], [0.152, 0.17, 0.112]), 0.07);
  d = un(d, ell(ax, y, z, [0, 1.285, -0.004], [0.172, 0.2, 0.124]), 0.07);
  d = un(d, cap(ax, y, z, [0, 1.425, -0.02, 0.074], [0.152, 1.392, -0.014, 0.066]), 0.05);
  return un(d, cap(ax, y, z, [0, 1.4, -0.012, 0.078], [0, 1.49, -0.004, 0.068]), 0.04);
}
function arm(x, y, z) { var ax = Math.abs(x); return un(cap(ax, y, z, [0.17, 1.394, -0.012, 0.065], [0.282, 1.15, -0.02, 0.054]), cap(ax, y, z, [0.282, 1.15, -0.02, 0.053], [0.357, 0.925, 0.002, 0.041]), 0.03); }
function leg(x, y, z) {
  var ax = Math.abs(x), d = cap(ax, y, z, [0.09, 0.9, 0, 0.096], [0.104, 0.51, 0.008, 0.069]);
  d = un(d, cap(ax, y, z, [0.104, 0.5, 0.006, 0.068], [0.112, 0.24, -0.02, 0.058]), 0.03); return un(d, ell(ax, y, z, [0.108, 0.38, -0.036], [0.056, 0.1, 0.054]), 0.04);
}
function suit(x, y, z) { return un(un(torso(x, y, z), arm(x, y, z), 0.035), leg(x, y, z), 0.045); }
function cloth(x, y, z, plain) {
  var ax = Math.abs(x), d = suit(x, y, z) - 0.006;
  if (y < 0.86 && y > 0.6 && ax < 0.24) d = un(d, box(ax, y, z, [0.112, 0.72, 0.078], [0.052, 0.075, 0.014], 0.012), 0.012);  // thigh pockets
  if (!plain && y > 1.2 && y < 1.42) d = un(d, box(ax, y, z, [0.085, 1.31, 0.112], [0.046, 0.05, 0.016], 0.012), 0.014);               // chest pockets
  d = Math.max(d, 0.2 - y); return d + folds(x, y, z);
}
function plainCloth(x, y, z) { return cloth(x, y, z, true); }
function boot(x, y, z) {
  var ax = Math.abs(x), d = cap(ax, y, z, [0.112, 0.1, -0.02, 0.056], [0.112, 0.27, -0.022, 0.066]);
  d = un(d, cap(ax, y, z, [0.112, 0.06, -0.04, 0.05], [0.122, 0.048, 0.13, 0.05]), 0.05); if (y > 0.09 && y < 0.24) d += 0.0022 * Math.sin(y * 190) * step(-0.02, 0.03, z); return Math.max(d, -y);
}
function sole(x, y, z) { var ax = Math.abs(x); return Math.max(cap(ax, y, z, [0.112, 0.04, -0.045, 0.052], [0.123, 0.04, 0.134, 0.054]), y - 0.024, -y); }
function hand(x, y, z) { // a loosely closed gloved fist
  var ax = Math.abs(x), d = box(ax, y, z, [0.378, 0.856, 0.012], [0.021, 0.04, 0.036], 0.018), i;
  d = un(d, cap(ax, y, z, [0.36, 0.915, 0.003, 0.034], [0.37, 0.88, 0.008, 0.029]), 0.02);
  for (i = 0; i < 4; i++) { var q = -0.017 + i * 0.0185; d = un(d, cap(ax, y, z, [0.388, 0.822, 0.012 + q, 0.0115], [0.372, 0.795, 0.013 + q, 0.0108]), 0.005); d = un(d, cap(ax, y, z, [0.372, 0.795, 0.013 + q, 0.0108], [0.354, 0.812, 0.014 + q, 0.0098]), 0.004); }
  return un(d, cap(ax, y, z, [0.366, 0.868, 0.046, 0.0135], [0.354, 0.83, 0.05, 0.0108]), 0.012);
}
function cuff(x, y, z) { return Math.max(cap(Math.abs(x), y, z, [0.33, 1.005, -0.006, 0.052], [0.366, 0.895, 0.004, 0.044]), y - 0.965 - (Math.abs(x) - 0.345) * 0.3, 0.9 - y); }
function face(x, y, z) {
  var ax = Math.abs(x), d = ell(ax, y, z, [0, 1.675, -0.004], [0.077, 0.1, 0.095]);
  d = un(d, ell(ax, y, z, [0, 1.602, 0.032], [0.056, 0.062, 0.06]), 0.035); d = un(d, ell(ax, y, z, [0, 1.565, 0.068], [0.024, 0.018, 0.02]), 0.025); // jaw and chin
  d = un(d, cap(ax, y, z, [0.012, 1.692, 0.088, 0.009], [0.045, 1.692, 0.073, 0.009]), 0.02);                                                // brow
  d = cut(d, ell(ax, y, z, [0.031, 1.671, 0.1], [0.018, 0.0105, 0.02]), 0.014);                                                                 // eye sockets
  d = un(d, cap(ax, y, z, [0, 1.68, 0.09, 0.0075], [0, 1.642, 0.108, 0.0115]), 0.016); d = un(d, ell(ax, y, z, [0.011, 1.638, 0.098], [0.009, 0.007, 0.01]), 0.008);
  d = un(d, ell(ax, y, z, [0.046, 1.628, 0.062], [0.024, 0.022, 0.022]), 0.03);                                                              // cheeks
  d = un(d, cap(ax, y, z, [0, 1.606, 0.0905, 0.0065], [0.02, 1.604, 0.082, 0.004]), 0.008); d = cut(d, cap(ax, y, z, [0, 1.6, 0.099, 0.002], [0.024, 1.6005, 0.089, 0.002]), 0.005); // mouth
  d = un(d, ell(ax, y, z, [0.08, 1.655, -0.006], [0.01, 0.031, 0.018]), 0.01);                                                               // ears
  return un(d, cap(ax, y, z, [0, 1.44, -0.014, 0.055], [0, 1.6, -0.004, 0.052]), 0.03);
}
function eye(x, y, z) { return ell(Math.abs(x), y, z, [0.031, 1.671, 0.0712], [0.0135, 0.0125, 0.0125]); }
function lids(x, y, z) { var d = ell(Math.abs(x), y, z, [0.031, 1.671, 0.0712], [0.0165, 0.0146, 0.0146]); return both(d, Math.min(1.6735 - y + Math.abs(Math.abs(x) - 0.031) * 0.25, y - 1.6655), 0.002); }
function brows(x, y, z) { var ax = Math.abs(x); return cap(ax, y, z, [0.015, 1.6925, 0.0935, 0.0036], [0.046, 1.694, 0.0775, 0.0024]); }
var HC = [0, 1.7, -0.01], HR = [0.123, 0.138, 0.142];
function opening(x, y, z) { return ell(Math.abs(x), y, z, [0, 1.63, 0.15], [0.086, 0.086, 0.135]); }
function shell(x, y, z) { var ax = Math.abs(x), d = ell(ax, y, z, HC, HR); d = un(d, ell(ax, y, z, [0.085, 1.645, -0.005], [0.042, 0.062, 0.06]), 0.03); return Math.max(d, 1.575 - y - Math.max(0, z) * 0.1); }
function helmet(x, y, z) { return cut(shell(x, y, z), opening(x, y, z), 0.008); }
function housing(x, y, z) { var d = shell(x, y, z) - 0.012; return both(d, Math.max(1.722 - y + z * 0.1, 0.0 - z), 0.008); }
function stripe(x, y, z) { return both(housing(x, y, z) - 0.0045, Math.max(Math.abs(x) - 0.019, 1.735 - y), 0.004); }
function liner(x, y, z) { return cut(shell(x, y, z) + 0.004, ell(Math.abs(x), y, z, [0, 1.63, 0.15], [0.078, 0.078, 0.135]), 0.006); }
function visor(x, y, z) { return Math.max(shell(x, y, z) - 0.009, 1.702 - y + z * 0.08, y - 1.735, 0.03 - z); }
function mask(x, y, z) { // the oxygen mask, unclipped and hanging on its hose
  var d = un(ell(x, y, z, [0.062, 1.475, 0.135], [0.034, 0.042, 0.03]), cap(x, y, z, [0.062, 1.475, 0.155, 0.018], [0.066, 1.43, 0.16, 0.019]), 0.02);
  var h = Math.min(cap(x, y, z, [0.066, 1.43, 0.16, 0.0145], [0.05, 1.31, 0.168, 0.0145]), cap(x, y, z, [0.05, 1.31, 0.168, 0.0145], [-0.02, 1.2, 0.155, 0.0145]), cap(x, y, z, [-0.02, 1.2, 0.155, 0.0145], [-0.08, 1.13, 0.125, 0.0145]));
  return un(d, h + 0.0024 * Math.sin((y + x * 0.4) * 420), 0.008);
}
function straps(x, y, z) { // parachute harness: over the shoulders, round the chest and between the legs
  var ax = Math.abs(x), b = Math.abs(ax - 0.088 + (y - 1.3) * 0.12) - 0.018; if (y < 1.04) b = 1;
  if (z > 0) b = Math.min(b, Math.max(Math.abs(y - 1.245) - 0.017, ax - 0.13)); b = Math.min(b, Math.max(Math.abs(y - 1.055) - 0.02, ax - 0.19));
  b = Math.min(b, Math.max(Math.abs(y - 0.86 - (ax - 0.08) * 0.75) - 0.018, ax - 0.2, y - 1)); return both(suit(x, y, z) - 0.02, b, 0.007);
}
function buckle(x, y, z) { return Math.min(box(Math.abs(x), y, z, [0, 1.245, 0.147], [0.026, 0.022, 0.012], 0.006), box(Math.abs(x), y, z, [0.09, 1.12, 0.128], [0.016, 0.02, 0.012], 0.005)); }
function jacket(x, y, z) { // RAF life preserver, worn over the suit
  var ax = Math.abs(x), d = torso(x, y, z) - 0.034, b = Math.max(1.13 - y, y - 1.485, ax - 0.15); b = Math.max(b, 0.028 - ax * (z > 0 ? 1 : -9) - step(1.42, 1.2, y) * 0.012); d = both(d, b * 0.8, 0.016); return d + 0.003 * Math.sin(y * 96) * step(1.16, 1.2, y);
}
function patch(x, y, z) { return both(cloth(x, y, z) - 0.006, Math.max(Math.abs(x - 0.085) - 0.042, Math.abs(y - 1.385) - 0.015, -z), 0.003); }
function badge(x, y, z) { return both(cloth(x, y, z) - 0.006, Math.max(Math.sqrt(Math.pow(x + 0.085, 2) + Math.pow(y - 1.385, 2)) - 0.03, -z), 0.003); }
function hair(x, y, z) { var ax = Math.abs(x), d = ell(ax, y, z, [0, 1.683, -0.012], [0.083, 0.106, 0.1]); d = Math.max(d, z - 0.045 - (y - 1.68) * 0.5, 1.615 - y + z * 0.35, (ax > 0.07 && z > -0.02) ? 1.67 - y : -1); return d + 0.0014 * Math.sin(x * 330 + y * 90) * Math.sin(z * 210); }
function fatigue(x, y, z) { var ax = Math.abs(x), d = Math.max(ell(ax, y, z, [0, 1.722, -0.008], [0.092, 0.078, 0.108]), 1.712 - y); return un(d, Math.max(ell(ax, y, z, [0, 1.717, 0.105], [0.07, 0.016, 0.068]), 0.03 - z), 0.012); }
function peaked(x, y, z) { var ax = Math.abs(x), d = Math.max(ell(ax, y, z, [0, 1.772, 0.0], [0.135, 0.034, 0.142]), -1); return un(d, Math.max(ell(ax, y, z, [0, 1.72, -0.004], [0.092, 0.08, 0.108]), 1.708 - y, y - 1.77), 0.012); }
function peak(x, y, z) { var ax = Math.abs(x); return Math.max(ell(ax, y, z - (1.72 - y) * 0.6, [0, 1.71, 0.09], [0.078, 0.014, 0.068]), 0.05 - z); }
function tunic(x, y, z) { // a service dress jacket: skirted below the belt, open at the neck
  var ax = Math.abs(x), d = un(torso(x, y, z), arm(x, y, z), 0.035); d = un(d, cap(ax, y, z, [0.045, 0.98, -0.006, 0.128], [0.06, 0.84, -0.004, 0.128]), 0.05) - 0.011;
  d = Math.max(d, 0.82 - y, -(Math.max(ax - (y - 1.31) * 0.42, 1.31 - y, 0.03 - z)) * (y > 1.3 ? 1 : 0) - (y > 1.3 ? 0 : 9)); return d + folds(x, y, z) * 0.6;
}
function shirt(x, y, z) { return Math.max(torso(x, y, z) - 0.002, 1.24 - y, Math.abs(x) - 0.1); }
function tie(x, y, z) { return Math.max(torso(x, y, z) - 0.013, Math.abs(x) - 0.013 - (1.47 - y) * 0.09, 1.26 - y, y - 1.475, -z); }
function buttons(x, y, z) { var d = 1, i; for (i = 0; i < 4; i++) d = Math.min(d, ell(x, y, z, [0, 1.25 - i * 0.075, (i < 1 ? 0.137 : i < 2 ? 0.134 : 0.139)], [0.0095, 0.0095, 0.006])); return d; }
function shoes(x, y, z) { return un(cap(Math.abs(x), y, z, [0.112, 0.05, -0.05, 0.047], [0.122, 0.042, 0.13, 0.045]), cap(Math.abs(x), y, z, [0.112, 0.09, -0.02, 0.05], [0.112, 0.12, -0.02, 0.05]), 0.03); }
function trousers(x, y, z) { var d = un(leg(x, y, z), Math.max(torso(x, y, z), y - 1.02), 0.045) - 0.005; d = un(d, cap(Math.abs(x), y, z, [0.112, 0.26, -0.02, 0.066], [0.112, 0.1, -0.018, 0.07]), 0.03); return Math.max(d, 0.06 - y) - 0.002 * step(0.03, 0.0, Math.abs(Math.abs(x) - 0.108)) * step(0, 0.03, z); }

/* ---- which bone moves which point ---- */
function weigh(x, y, z, W) {
  var s = x >= 0 ? "L" : "R", ax = Math.abs(x), r, out = {}, armD = arm(x, y, z), body = Math.min(torso(x, y, z), leg(x, y, z)), a;
  if (y > 0.76 && ax > 0.15 && armD < body + 0.012) {                      // the arm, shading into the shoulder
    a = step(0.13, 0.215, ax + (1.41 - y) * 0.25); r = (x < 0 ? -1 : 1) && ((ax - 0.282) * 0.372 - (y - 1.15) * 0.928);
    var el = step(-0.045, 0.045, r), wr = step(-0.02, 0.02, 0.915 - y); out["arm" + s] = a * (1 - el); out["fore" + s] = a * el * (1 - wr); out["hand" + s] = a * el * wr; out.chest = 1 - a;
  } else if (y > 0.98) { var c = step(1.13, 1.26, y), sp = step(1.0, 1.12, y), h = step(1.5, 1.56, y); out.hips = 1 - sp; out.spine = sp * (1 - c); out.chest = sp * c * (1 - h); out.head = h; }
  else { var hp = step(0.99, 0.84, y + ax * 0.25 - 0.02) * step(-0.004, 0.03, ax), kn = step(0.555, 0.445, y), an = step(0.15, 0.085, y); out.hips = 1 - hp; out["leg" + s] = hp * (1 - kn); out["shin" + s] = hp * kn * (1 - an); out["foot" + s] = hp * kn * an; }
  var L = Object.keys(out).filter(function (k) { return out[k] > 0.001; }).sort(function (p, q) { return out[q] - out[p]; }).slice(0, 4), t = 0, i; L.forEach(function (k) { t += out[k]; });
  for (i = 0; i < 4; i++) { W.si.push(i < L.length ? IDX[L[i]] : 0); W.sw.push(i < L.length ? out[L[i]] / t : 0); }
}
function rigid(W, bone, n) { for (var i = 0; i < n; i++) { W.si.push(IDX[bone], 0, 0, 0); W.sw.push(1, 0, 0, 0); } }

/* ---- what each kind of person wears ---- */
var LIP = new T.Color(0x9a4a40), SKIN = [0xc68f6c, 0xb67a58, 0xd09c7c, 0x7a4c34, 0xc08562], HAIR = [0x2c2018, 0x4a3322, 0x17130f, 0x6e4c2a];
var BODY = [[-0.44, 0.17, -0.2], [0.44, 1.54, 0.2]], HEAD = [[-0.16, 1.42, -0.18], [0.16, 1.88, 0.19]];
function look(kind, suitC, v) {
  var L = [], skin = SKIN[v % SKIN.length], hairC = HAIR[(v * 3 + 1) % HAIR.length];
  function put(f, b, s, col, gloss, bone) { L.push({ f: f, b: b, s: s, col: col, gloss: gloss || 0, bone: bone }); }
  var faceCol = function (x, y, z, c) { c.set(skin); var ax = Math.abs(x); if (z > 0.06 && ax < 0.027 && y > 1.592 && y < 1.613) c.lerp(LIP, 0.32); if (y < 1.62 && z > -0.03 && y > 1.545) c.multiplyScalar(0.93); if (y < 1.53) c.multiplyScalar(0.8); };
  put(face, [[-0.1, 1.42, -0.115], [0.1, 1.79, 0.135]], 0.0085, faceCol, 0, "head");
  put(eye, [[-0.05, 1.65, 0.055], [0.05, 1.695, 0.1]], 0.0045, function (x, y, z, c) { var dx = Math.abs(x) - 0.031, dy = y - 1.67; c.set(dx * dx + dy * dy < 0.00004 ? 0x1e1a16 : 0xaaa49c); }, 1, "head"); put(lids, [[-0.055, 1.65, 0.05], [0.055, 1.695, 0.095]], 0.0045, new T.Color(skin).multiplyScalar(0.86), 0, "head"); put(brows, [[-0.055, 1.683, 0.065], [0.055, 1.703, 0.105]], 0.0045, hairC, 0, "head");
  if (kind === "army" || kind === "airforce") {
    var army = kind === "army", coat = army ? 0x3d4030 : 0x2c3c58, band = army ? 0x8d7f5c : 0x2c3c58;
    put(tunic, [[-0.44, 0.8, -0.2], [0.44, 1.54, 0.2]], 0.0165, coat); put(trousers, [[-0.24, 0.04, -0.17], [0.24, 1.06, 0.16]], 0.0165, army ? 0x6d6550 : 0x2c3c58); put(shoes, [[-0.2, -0.02, -0.12], [0.2, 0.16, 0.2]], 0.012, 0x15110e, 1);
    put(shirt, [[-0.12, 1.22, -0.02], [0.12, 1.57, 0.16]], 0.013, army ? 0xb3a57f : 0x8ea3bd); put(tie, [[-0.05, 1.24, 0.03], [0.05, 1.5, 0.17]], 0.0085, army ? 0x57502f : 0x18202e); put(buttons, [[-0.02, 1.0, 0.12], [0.02, 1.27, 0.155]], 0.0048, 0xc09a3a, 1);
    put(hand, [[0.31, 0.77, -0.05], [0.42, 0.95, 0.09]], 0.0085, skin, 0, "handL"); put(hand, [[-0.42, 0.77, -0.05], [-0.31, 0.95, 0.09]], 0.0085, skin, 0, "handR"); put(hair, HEAD, 0.0115, hairC, 0, "head");
    put(peaked, HEAD, 0.0115, function (x, y, z, c) { c.set(y < 1.755 ? (army ? band : 0x1d2636) : coat); if (z > 0.09 && Math.abs(x) < 0.018 && y > 1.728 && y < 1.768) c.set(0xc09a3a); }, 0, "head"); put(peak, [[-0.1, 1.66, 0.03], [0.1, 1.76, 0.18]], 0.0085, 0x14110f, 1, "head"); return L;
  }
  var silo = kind === "silo", raf = kind === "raf", foe = kind === "pilot", dark = new T.Color(suitC).multiplyScalar(0.66);
  put(raf ? plainCloth : cloth, BODY, 0.0165, function (x, y, z, c) { c.set(suitC); var ax = Math.abs(x); if (z > 0 && ax < 0.0095 && y > 0.98 && y < 1.5) c.copy(dark).multiplyScalar(0.7); if (z > 0.03 && Math.abs(y - 0.79) < 0.007 && ax > 0.055 && ax < 0.17) c.copy(dark); if (z > 0.06 && Math.abs(y - 1.352) < 0.007 && ax < 0.135 && ax > 0.035) c.copy(dark); });
  put(boot, [[-0.2, -0.02, -0.13], [0.2, 0.36, 0.21]], 0.0135, function (x, y, z, c) { c.set(0x1c1815); if (z > 0.03 && y > 0.09 && y < 0.25 && Math.abs(Math.abs(x) - 0.113) < 0.012) c.set(0x37302a); }, 1); put(sole, [[-0.2, -0.02, -0.13], [0.2, 0.05, 0.21]], 0.0115, 0x0c0b0a);
  var gl = silo ? skin : raf ? 0xc9c2ae : foe ? 0x3a2a1c : 0x5b6147; put(hand, [[0.31, 0.77, -0.05], [0.42, 0.95, 0.09]], 0.0085, gl, 0, "handL"); put(hand, [[-0.42, 0.77, -0.05], [-0.31, 0.95, 0.09]], 0.0085, gl, 0, "handR");
  if (!silo) put(cuff, [[-0.43, 0.87, -0.07], [0.43, 1.02, 0.07]], 0.011, new T.Color(gl).multiplyScalar(0.85));
  put(patch, [[0.03, 1.355, 0.03], [0.14, 1.415, 0.19]], 0.0065, silo ? 0x24314a : 0x4a2f1c); put(badge, [[-0.13, 1.34, 0.03], [-0.04, 1.43, 0.19]], 0.0065, function (x, y, z, c) { var r = Math.sqrt(Math.pow(x + 0.085, 2) + Math.pow(y - 1.385, 2)); c.set(r > 0.023 ? 0xb58d2c : r > 0.012 ? 0x24406e : 0xb9bec4); });
  if (silo) { put(hair, HEAD, 0.0115, hairC, 0, "head"); put(fatigue, HEAD, 0.0115, v % 2 ? 0x24314a : 0x39465f, 0, "head"); return L; }
  put(straps, [[-0.26, 0.76, -0.2], [0.26, 1.54, 0.2]], fine < 1 ? 0.0145 : 0.0115, raf ? 0x9c9a86 : foe ? 0x6b5a3a : 0x8f845f); put(buckle, [[-0.12, 1.08, 0.1], [0.12, 1.28, 0.17]], 0.0065, 0x9aa0a4, 1); put(mask, [[-0.11, 1.09, 0.08], [0.12, 1.54, 0.2]], 0.0082, 0x33392f);
  if (raf) put(jacket, [[-0.19, 1.1, -0.2], [0.19, 1.52, 0.2]], 0.0125, 0x9a8a4c);
  var white = foe ? 0x9fa6a8 : 0xbfc0ba, trim = raf ? 0xbfc0ba : [0x9c2a22, 0x23487e, 0xb98a22, 0x2f6a44][v % 4], lining = raf ? 0x4f4336 : foe ? 0x3a2a1c : 0x23241f;
  put(helmet, HEAD, 0.0105, function (x, y, z, c) { c.set(white); }, 1, "head");
  put(liner, HEAD, 0.0105, lining, 0, "head"); if (!raf && !foe) put(stripe, [[-0.03, 1.72, -0.02], [0.03, 1.88, 0.19]], 0.0062, trim, 1, "head"); put(housing, HEAD, 0.0105, function (x, y, z, c) { c.set(white); if (y < 1.738) c.multiplyScalar(0.7); }, 1, "head"); put(visor, [[-0.15, 1.69, 0.02], [0.15, 1.75, 0.16]], 0.0064, 0x15181c, 1, "head"); return L;
}
function build(kind, suitC, v, f) {
  fine = f;   var key = kind + suitC + "/" + v + "/" + fine; if (cache[key]) return cache[key];
  var P = [[], []], shape = kind + "/" + fine, out = [{ p: [], n: [], i: [], c: [], si: [], sw: [] }, { p: [], n: [], i: [], c: [], si: [], sw: [] }], col = new T.Color();
  look(kind, suitC, v).forEach(function (o, k) {
    var ck = shape + "/" + k, m = cache[ck]; if (!m) { m = { p: [], n: [], i: [], si: [], sw: [] }; net(o.f, o.b[0], o.b[1], o.s / (o.bone === "head" || o.s < 0.0136 ? Math.max(fine, Math.min(0.62, NEAR * 0.8)) : fine), m); var n = m.p.length / 3, q; if (o.bone) rigid(m, o.bone, n); else for (q = 0; q < n; q++) weigh(m.p[q * 3], m.p[q * 3 + 1], m.p[q * 3 + 2], m); cache[ck] = m; } // the shapes are shared, only the colours differ
    var g = out[o.gloss], b = g.p.length / 3, i; for (i = 0; i < m.i.length; i++) g.i.push(m.i[i] + b);
    ["p", "n", "si", "sw"].forEach(function (a) { for (i = 0; i < m[a].length; i++) g[a].push(m[a][i]); });
    for (i = 0; i < m.p.length; i += 3) { if (typeof o.col === "function") o.col(m.p[i], m.p[i + 1], m.p[i + 2], col); else col.set(o.col); g.c.push(col.r, col.g, col.b); }
  });
  var base = out[0].p.length / 3, all = {}; ["p", "n", "c", "si", "sw"].forEach(function (a) { all[a] = out[0][a].concat(out[1][a]); }); all.i = out[0].i.concat(out[1].i.map(function (i) { return i + base; }));
  var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(all.p, 3)); geo.setAttribute("normal", new T.Float32BufferAttribute(all.n, 3)); geo.setAttribute("color", new T.Float32BufferAttribute(all.c, 3)); geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(all.si, 4)); geo.setAttribute("skinWeight", new T.Float32BufferAttribute(all.sw, 4));
  geo.setIndex(all.i); geo.addGroup(0, out[0].i.length, 0); geo.addGroup(out[0].i.length, out[1].i.length, 1); return cache[key] = geo;
}
var MATS = null, GHOST = new T.MeshBasicMaterial({ visible: false }), count = 0;
function make(o) {
  o = o || {}; var kind = o.kind || "us", v = o.i == null ? count++ % 5 : o.i, g = new T.Group(), root = new T.Group(), B = [], i;
  if (!MATS) MATS = [new T.MeshLambertMaterial({ vertexColors: true, skinning: true }), new T.MeshPhongMaterial({ vertexColors: true, skinning: true, specular: 0x50545a, shininess: 38 })];
  var suitC = o.suit || (kind === "raf" ? 0x4c5a70 : 0x59614a), m = new T.SkinnedMesh(build(kind, suitC, v, FAR), MATS);
  BONES.forEach(function (b, k) { var n = new T.Bone(), p = b[1] < 0 ? [0, 0, 0, 0, 0] : BONES[b[1]]; n.position.set(b[2] - p[2], b[3] - p[3], b[4] - p[4]); n.userData.y0 = n.position.y; B.push(n); if (b[1] >= 0) B[b[1]].add(n); else m.add(n); });
  m.bind(new T.Skeleton(B)); m.frustumCulled = false; m.castShadow = true; m.onBeforeRender = function (rn, sc, cam) { var e = cam.matrixWorld.elements, w = m.matrixWorld.elements, dx = e[12] - w[12], dy = e[13] - w[13], dz = e[14] - w[14], fv = cam.fov ? cam.fov / 50 : 1; dx = Math.sqrt(dx * dx + dy * dy + dz * dz) * fv; if (cam.isPerspectiveCamera && !u.wait && (u.near ? dx > 12 : dx < 9)) { u.wait = true; setTimeout(function () { u.wait = false; u.lod(!u.near); }, 0); } }; root.add(m); g.add(root); var u = { root: root, mesh: m, near: false, lod: function (n) { if (n === u.near) return; u.near = n; m.geometry = build(kind, suitC, v, n ? NEAR : FAR); }, head: B[3], torso: B[2], phase: Math.random() * TAU, a: 0, t: Math.random() * 9, nod: B[3], posed: "" }; for (i = 0; i < B.length; i++) u[BONES[i][0]] = B[i];
  function stand(bone, w, h, d, y, z) { var p = new T.Mesh(new T.BoxGeometry(w, h, d), GHOST); p.position.set(0, y - BONES[bone][3], z); var a = new T.Group(); a.add(p); B[bone].add(a); return a; } // unseen boxes that tell gear.js where hats and packs go
  u.head = stand(3, 0.25, 0.2, 0.27, 1.74, 0); u.torso = stand(2, 0.38, 0.5, 0.28, 1.25, 0); g.userData = u; move(g, 0, 0); return g;
}
var L1 = 0.42, L2 = 0.4;
function legs(u, side, f, a, run) { // one leg at phase f: swing forward with the knee up, plant, push off
  var s = Math.sin(f), c = Math.cos(f), th = -(0.18 * run + (0.42 + 0.36 * run) * s) * a, kn = (0.12 + 0.2 * run + (0.75 + 0.95 * run) * Math.pow(Math.max(0, Math.cos(f + 0.35)), 1.4)) * a;
  u["leg" + side].rotation.x = th; u["shin" + side].rotation.x = kn; u["foot" + side].rotation.x = (-th - kn) * 0.55 + (c < 0 ? -s * 0.35 * a : 0.2 * a); u["leg" + side].rotation.z = (side === "L" ? -1 : 1) * 0.02 * a;
  return L1 * Math.cos(th) + L2 * Math.cos(th + kn);
}
function move(c, spd, dt) {
  var u = c.userData; u.t += dt; u.phase += dt * (spd > 3.5 ? 4.6 + spd * 0.92 : spd * 2.9); u.a += (Math.min(1, spd / 1.6) - u.a) * (dt ? Math.min(1, dt * 9) : 1);
  var a = u.a, run = step(2.2, 5.5, spd) * a, f = u.phase, s = Math.sin(f), br = Math.sin(u.t * 1.7), i = 1 - a;
  var low = Math.max(legs(u, "L", f, a, run), legs(u, "R", f + Math.PI, a, run)); u.root.position.y = Math.max(low - L1 - L2, -0.3 + 0.25 * run) + Math.max(0, Math.cos(2 * f + 0.5)) * 0.045 * run;
  if (i > 0.01) { u.legL.rotation.z += 0.035 * i; u.legR.rotation.z -= 0.035 * i; u.legL.rotation.x -= 0.03 * i; }
  u.hips.rotation.set(0.05 * run, -s * 0.13 * a, 0.03 * Math.cos(f) * a); u.spine.rotation.set(0.1 * run + br * 0.008 * i, s * 0.1 * a, 0); u.chest.rotation.set(0.09 * run + br * 0.012 * i, s * 0.17 * a, 0); u.nod.rotation.set(-0.17 * run + 0.02 * br * i, -s * 0.14 * a + Math.sin(u.t * 0.43) * 0.28 * i, 0);
  ["L", "R"].forEach(function (d, k) { var m = k ? -1 : 1, w = k ? s : -s, A = u["arm" + d], F = u["fore" + d]; A.rotation.set((0.18 * run - w * (0.42 + 0.42 * run)) * a, 0, -m * (0.29 - 0.1 * run)); F.rotation.set(-(0.16 + 0.2 * a + 1.25 * run + Math.max(0, w) * 0.25 * run), 0, -m * 0.28 * run); });
}
function pose(c, name) {
  var u = c.userData; move(c, 0, 0);
  if (name === "chute") ["L", "R"].forEach(function (d, k) { var m = k ? -1 : 1; u["arm" + d].rotation.set(-0.25, 0, m * 2.15); u["fore" + d].rotation.set(-0.35, 0, m * 0.55); u["leg" + d].rotation.set(-0.35 - k * 0.12, 0, m * 0.03); u["shin" + d].rotation.x = 0.5 + k * 0.18; u["foot" + d].rotation.x = 0.35; });
  if (name === "lie") ["L", "R"].forEach(function (d, k) { var m = k ? -1 : 1; u["arm" + d].rotation.set(-0.5, 0, -m * 0.2); u["fore" + d].rotation.set(-1.1, 0, -m * 0.7); });
  if (name === "desk") { ["L", "R"].forEach(function (d, k) { var m = k ? -1 : 1; u["arm" + d].rotation.set(-0.7, 0, -m * 0.25); u["fore" + d].rotation.set(-0.75, 0, -m * 0.12); }); u.spine.rotation.x = 0.12; u.nod.rotation.x = 0.1; }
  if (name === "back") ["L", "R"].forEach(function (d, k) { var m = k ? -1 : 1; u["arm" + d].rotation.set(0.42, 0, -m * 0.2); u["fore" + d].rotation.set(-0.35, 0, -m * 1.0); });
  return c;
}
function warm(kind, suitC) { [FAR, NEAR].forEach(function (f, i) { setTimeout(function () { build(kind, suitC || (kind === "raf" ? 0x4c5a70 : 0x59614a), 0, f); }, 1500 + i * 700); }); } // sculpt ahead of time, so the scramble starts without a hitch
window.BomberCrew = { make: make, warm: warm, move: move, pose: pose, quality: function (high) { NEAR = high ? 0.8 : 0.55; FAR = high ? 0.42 : 0.33; }, stats: function (k) { var g = build(k || "us", 0x59614a, 0, arguments[1] || NEAR); return { tris: g.index.count / 3, verts: g.attributes.position.count }; } };
})();
