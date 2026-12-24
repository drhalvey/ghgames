/* All the sound in the two 1962 bomber games (alert-force.html and v-force.html).
   Ed, 24/12/2026: "make all these games much better in every way".
   Everything here is made in the browser: a Worker works out a set of short sound
   loops and one-shots when the sound first starts (engines, wind, flak, thunder,
   strings, piano), and Web Audio mixes them live. The only recordings are the clips
   that were already in sounds/. The music is original, written for these games.
   Usage: var SND = BomberSound(ctx), then SND.step(dt) once a frame.

   Mix:  world  (outside: other aircraft, explosions; muffled from inside) \
         air    (our own aeroplane: engines, wind, hits, motors)            > duck > master > limiter
         rev    (one reverb: hangar, silo, cockpit or open country)        /
         ui     (headset tones, HF radio), voice (radio filter), music               > master        */
(function () {
"use strict";

/* ================= the synthesis, run in a Worker ================= */
function lib() {
  var PI = Math.PI, TAU = PI * 2, SR = 32000, CH = 2, LN = 17;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function fft(re, im) { // in place, power of two; used for loops built from a spectrum
    var n = re.length, i, j = 0, k, m, t;
    for (i = 1; i < n; i++) { for (k = n >> 1; j & k; k >>= 1) j ^= k; j ^= k; if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (m = 2; m <= n; m <<= 1) { var h = m >> 1, a = TAU / m, cs = Math.cos(a), sn = Math.sin(a), stp = 256;
      for (k = 0; k < h; k += stp) { var wr = Math.cos(a * k), wi = Math.sin(a * k), e = Math.min(h, k + stp);
        for (j = k; j < e; j++) { for (i = j; i < n; i += m) { var q = i + h, xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr; re[q] = re[i] - xr; im[q] = im[i] - xi; re[i] += xr; im[i] += xi; } t = wr * cs - wi * sn; wi = wr * sn + wi * cs; wr = t; } } }
  }
  function norm(chs, rms, pk) { var s = 0, m = 0, n = 0; chs.forEach(function (c) { for (var i = 0; i < c.length; i++) { s += c[i] * c[i]; var a = c[i] < 0 ? -c[i] : c[i]; if (a > m) m = a; } n += c.length; }); var g = rms ? rms / Math.sqrt(s / n + 1e-12) : pk / (m + 1e-9); if (rms && m * g > 0.95) g = 0.95 / m; chs.forEach(function (c) { for (var i = 0; i < c.length; i++) c[i] *= g; }); return chs; }
  /* a perfect loop from a spectrum: noise(f) gives a noise level, tones is a list of [Hz, level, width in Hz].
     Every partial has a random phase, so eight engines or a string section never sound like one oscillator. */
  function loop(noise, tones, o) {
    o = o || {}; var n = 1 << (o.ln || LN), re = new Float64Array(n), im = new Float64Array(n), mag = new Float64Array(n / 2), df = SR / n, k, i;
    if (noise) for (k = 1; k < n / 2; k++) mag[k] = noise(k * df) || 0;
    (tones || []).forEach(function (t) { if (t[0] > SR * 0.47 || t[0] < 12) return; var w = Math.max(t[2] || 1, df * 0.6), c = t[0] / df, r = Math.ceil(w * 3.2 / df), g = t[1] / Math.sqrt(w / df) * 160; for (i = Math.max(1, Math.floor(c - r)); i <= c + r && i < n / 2; i++) { var x = (i - c) * df / w; mag[i] = Math.sqrt(mag[i] * mag[i] + Math.pow(g * Math.exp(-0.5 * x * x), 2)); } });
    for (k = 1; k < n / 2; k++) { var p = Math.random() * TAU, q = (CH < 2 || k * df < 140) ? p : Math.random() * TAU, a = mag[k], ar = a * Math.cos(p), ai = a * Math.sin(p), br = a * Math.cos(q), bi = a * Math.sin(q); re[k] = ar - bi; im[k] = ai + br; re[n - k] = ar + bi; im[n - k] = br - ai; }
    fft(re, im); var L = new Float32Array(re), R = CH > 1 && !o.mono ? new Float32Array(im) : null, out = R ? [L, R] : [L];
    (o.am || []).forEach(function (m) { out.forEach(function (c, ci) { var ph = Math.random() * TAU + ci * (m[2] || 0); for (var i = 0; i < n; i++) c[i] *= 1 + m[1] * Math.sin(TAU * m[0] * i / n + ph); }); }); // [whole cycles per loop, depth]
    if (o.drive) out.forEach(function (c) { var s = 0, i; for (i = 0; i < n; i++) s += c[i] * c[i]; s = o.drive / Math.sqrt(s / n); for (i = 0; i < n; i++) c[i] = Math.tanh(c[i] * s); });
    return norm(out, o.rms || 0.2);
  }
  function hay(f, fp, up, dn) { var x = f / fp; return Math.pow(x, up) / Math.pow(1 + x * x, (up + dn) / 2); } // the hump-shaped spectrum of jet noise
  function bump(f, c, w) { var x = Math.log(f / c) / w; return Math.exp(-0.5 * x * x); }
  /* ---- one-shots, in the time domain ---- */
  function buf(s) { return new Float32Array(Math.ceil(s * SR)); }
  function filt(d, type, f, q, f2) { // RBJ biquad, frequency may glide
    var x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0, b1, b2, a1, a2, n = d.length; q = q || 0.7;
    for (var i = 0; i < n; i++) { if (!(i & 63)) { if (i && !f2) { /* fixed */ } else { var fr = Math.min(SR * 0.45, f2 ? f * Math.pow(f2 / f, i / n) : f), w = TAU * fr / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al; if (type === "lp") { b1 = (1 - c) / a0; b0 = b2 = b1 / 2; } else if (type === "hp") { b1 = -(1 + c) / a0; b0 = b2 = -b1 / 2; } else { b0 = al / a0; b1 = 0; b2 = -b0; } a1 = -2 * c / a0; a2 = (1 - al) / a0; } }
      var x = d[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; } return d;
  }
  function nz(s, atk, dec, type, f, q, f2) { var d = buf(s), i; for (i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; if (type) { filt(d, type, f, q, f2); if (type !== "bp") filt(d, type, f, q, f2); norm([d], 0, 1); } for (i = 0; i < d.length; i++) { var t = i / SR; d[i] *= Math.min(1, t / atk) * Math.exp(-Math.max(0, t - atk) / dec); } return d; }
  function mix(d, s, g, at) { var o = Math.round((at || 0) * SR), n = Math.min(s.length, d.length - o); for (var i = 0; i < n; i++) d[o + i] += s[i] * g; return d; }
  function ring(d, at, f, dec, g, f2) { var o = Math.round(at * SR), n = Math.min(d.length - o, Math.ceil(dec * 6.5 * SR)), ph = 0; for (var i = 0; i < n; i++) { var t = i / SR; ph += TAU * (f2 ? f2 + (f - f2) * Math.exp(-t / (dec * 0.6)) : f) / SR; d[o + i] += Math.sin(ph) * g * Math.exp(-t / dec) * Math.min(1, t / 0.0015); } return d; }
  function sat(d, g) { var k = Math.tanh(g); for (var i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * g) / k; return d; }
  function fin(d, pk) { norm([d], 0, pk || 0.9); var n = Math.min(d.length, Math.round(0.02 * SR)); for (var i = 0; i < n; i++) d[d.length - 1 - i] *= i / n; return [d]; }
  function tail(d, s, dec, wet, lp) { // reverb printed into a one-shot, so the music needs no reverb of its own
    var ir = nz(s, 0.012, dec, "lp", lp || 3500, 0.6), n = 1, len = d.length + ir.length; while (n < len) n <<= 1; var ar = new Float64Array(n), ai = new Float64Array(n), i; for (i = 0; i < d.length; i++) ar[i] = d[i]; for (i = 0; i < ir.length; i++) ai[i] = ir[i]; fft(ar, ai);
    var r = new Float64Array(n), m = new Float64Array(n); for (i = 0; i < n; i++) { var j = (n - i) & (n - 1), xr = (ar[i] + ar[j]) / 2, xi = (ai[i] - ai[j]) / 2, yr = (ai[i] + ai[j]) / 2, yi = (ar[j] - ar[i]) / 2; r[i] = xr * yr - xi * yi; m[i] = -(xr * yi + xi * yr); } fft(r, m);
    var w = new Float32Array(len); for (i = 0; i < len; i++) w[i] = r[i]; norm([w], 0, wet); norm([d], 0, 1); return mix(w, d, 1, 0);
  }
  /* an engine set: whine(f0) is what you hear from ahead, roar from behind, cabin from the seats */
  var ENG = {
    b52:     { n: 8, fp: 185, n1: 100, n2: 162, bpf: 2300, whn: 0.8, moan: 0, spread: 0.011, hiss: 0.5 },   // P&W J57
    valiant: { n: 4, fp: 235, n1: 134, n2: 0, bpf: 3580, whn: 1, moan: 800, spread: 0.014, hiss: 0.5 },      // Avon 204, single spool
    victor:  { n: 4, fp: 140, n1: 107, n2: 164, bpf: 2310, whn: 1.5, moan: 0, spread: 0.006, hiss: 0.35 },   // Conway, the first bypass engine: soft roar, piercing whine
    vulcan:  { n: 4, fp: 165, n1: 108, n2: 146, bpf: 2450, whn: 0.6, moan: 0, spread: 0.009, hiss: 0.6 }     // Olympus 201
  };
  function choir(e, list) { var t = []; for (var i = 0; i < e.n; i++) { var k = 1 + (i - (e.n - 1) / 2) / e.n * 2 * e.spread + rnd(-0.0012, 0.0012); list.forEach(function (p) { t.push([p[0] * k, p[1] / Math.sqrt(e.n), p[2]]); }); } return t; }
  var R = {
    crackle: function () { var n = 1 << (LN - 1), d = new Float32Array(n), i, c = Math.round(n / SR * 95); for (i = 0; i < c; i++) { var o = Math.floor(Math.random() * n), g = 0.25 + Math.pow(Math.random(), 3), w = rnd(0.0006, 0.0022) * SR; for (var j = 0; j < w * 7; j++) d[(o + j) % n] += g * (Math.min(1, j / 4) * Math.exp(-j / w) - 0.42 * Math.exp(-Math.pow((j - w * 3) / w, 2) / 2)); } return norm([d], 0, 0.95); },
    howl: function () { // measured from the film of a real Vulcan passing: a note near 310 Hz with a stronger octave above it
      var t = []; [[1, 0.62, 5], [2, 1, 7], [3, 0.5, 11], [4, 0.16, 16], [5, 0.2, 22], [6, 0.08, 26], [8, 0.05, 40]].forEach(function (p) { t.push([310 * p[0], p[1], p[2]]); t.push([310 * p[0] * 1.007, p[1] * 0.5, p[2]]); }); return loop(function (f) { return 5 * bump(f, 620, 0.1) + 2.4 * bump(f, 930, 0.1) + 0.6 * bump(f, 1500, 0.4); }, t, { am: [[9, 0.12, 0.6], [23, 0.09, 1]] }); },
    air: function () { return loop(function (f) { return hay(f, 260, 0.9, 1.15) + 0.05 * bump(f, 4200, 0.5); }, null, { am: [[2, 0.12, 1], [5, 0.08, 2]] }); },
    buffet: function () { return loop(function (f) { return f < 14 ? 0 : hay(f, 42, 1.4, 1.9) + 0.03 * bump(f, 210, 0.4); }, null, { am: [[23, 0.45, 0.3], [31, 0.3, 0.4], [6, 0.35, 0]], drive: 0.9 }); },
    rain: function () { var o = loop(function (f) { return 0.5 * bump(f, 2600, 0.8) + 0.25 * bump(f, 420, 0.5); }, null, { ln: LN - 1, rms: 0.09 }), n = o[0].length, c = Math.round(n / SR * 520); for (var i = 0; i < c; i++) { var a = Math.floor(Math.random() * n), g = 0.75 * Math.pow(Math.random(), 4) + 0.03, f = Math.random() < 0.25 ? rnd(320, 800) : rnd(1500, 5200), w = f < 1000 ? 0.006 : 0.0016, ch = o[i % o.length]; for (var j = 0; j < w * 6 * SR; j++) ch[(a + j) % n] += g * Math.sin(TAU * f * j / SR) * Math.exp(-j / (w * SR)); } return norm(o, 0.14); },
    jet: function () { var t = []; [[2950, 1.2, 14], [3010, 0.8, 14], [1480, 0.5, 9], [5900, 0.3, 30]].forEach(function (p) { t.push(p); }); return loop(function (f) { return 26 * hay(f, 330, 1.1, 1.5); }, t, { ln: LN - 1, am: [[7, 0.14, 1]] }); },
    rocket: function () { return loop(function (f) { return hay(f, 150, 1.2, 1.05); }, null, { ln: LN - 1, am: [[41, 0.2, 1], [67, 0.16, 2]], drive: 1.3 }); },
    launch: function () { return loop(function (f) { return hay(f, 58, 1.3, 1.2); }, null, { am: [[37, 0.22, 1], [59, 0.2, 2], [3, 0.12, 1]], drive: 1.6, rms: 0.26 }); },
    roll: function () { var o = loop(function (f) { return hay(f, 70, 1.2, 1.5) + 0.05 * bump(f, 700, 0.6); }, null, { ln: LN - 1, am: [[29, 0.2, 0.5]] }), n = o[0].length, th = nz(0.16, 0.003, 0.035, "lp", 190, 0.8); o.forEach(function (c) { [0, 0.045, 0.333, 0.378, 0.667, 0.712].forEach(function (p, q) { var a = Math.round(p * n); for (var j = 0; j < th.length; j++) c[(a + j) % n] += th[j] * (q % 2 ? 0.5 : 0.75); }); }); return norm(o, 0.2); },
    screech: function () { return loop(function (f) { return 0.6 * bump(f, 1150, 0.09) + 0.4 * bump(f, 1720, 0.08) + 0.16 * bump(f, 2900, 0.2); }, [[1130, 2, 30], [1690, 1.4, 45]], { ln: LN - 2, mono: 1, am: [[11, 0.4], [29, 0.25]] }); },
    flutter: function () { var o = loop(function (f) { return hay(f, 190, 1, 0.8); }, null, { ln: LN - 2, mono: 1 }), c = o[0], n = c.length; for (var i = 0; i < n; i++) { var p = i / n * 13 % 1, q = i / n * 21 % 1; c[i] *= 0.22 + Math.exp(-p * 9) + 0.6 * Math.exp(-q * 12); } return norm(o, 0.16); },
    vent: function () { var t = []; [[60, 1.4, 0.3], [120, 1.6, 0.3], [180, 0.5, 0.3], [240, 0.7, 0.4], [358, 0.35, 1], [400, 0.4, 0.3], [59.2, 0.9, 0.3], [29.3, 0.8, 0.4]].forEach(function (p) { t.push([p[0], p[1] * 0.5, p[2]]); }); return loop(function (f) { return 6 * hay(f, 160, 0.8, 1.25); }, t, { am: [[1, 0.1, 1]] }); },
    bed: function () { return loop(function (f) { return bump(f, 1300, 0.6); }, [[400, 0.06, 0.5], [1200, 0.03, 0.5]], { ln: LN - 1, mono: 1, am: [[3, 0.3], [8, 0.2]] }); },
    hyd: function () { return loop(function (f) { return 0.5 * bump(f, 2700, 0.4) + 0.3 * bump(f, 900, 0.6); }, [[235, 2, 1.5], [470, 1.5, 2], [705, 1.1, 3], [940, 0.5, 4], [2115, 0.7, 10], [2350, 0.4, 10]], { ln: LN - 2, mono: 1, am: [[17, 0.12], [43, 0.1]] }); },
    /* tones an electronics officer really listened to: the radar's own pulses turned into sound */
    fan: function () { var n = SR, d = new Float32Array(n), i; for (i = 0; i < 828; i++) { var a = Math.round(i * n / 828), e = Math.pow(Math.max(0, Math.sin(TAU * 8 * i / 828)), 4) + 0.8 * Math.pow(Math.max(0, -Math.sin(TAU * 8 * i / 828)), 6) + 0.04; for (var j = 0; j < 9; j++) d[(a + j) % n] += e * (j < 4 ? 1 : -0.7) * Math.exp(-j / 4); } return norm([d], 0, 0.8); },  // SA-2 "Fan Song" tracking beams: a rattlesnake
    guide: function () { var n = SR, d = new Float32Array(n), i; for (i = 0; i < 1656; i++) { var a = Math.round(i * n / 1656), e = 0.55 + 0.45 * (Math.floor(i / 1656 * 32) % 2); for (var j = 0; j < 7; j++) d[(a + j) % n] += e * (j < 3 ? 1 : -0.7) * Math.exp(-j / 3); } return norm([d], 0, 0.7); },                               // the command link, once a missile is on its way
    sweep: function () { var d = buf(0.5), n = d.length, c = Math.round(0.5 * 375); for (var i = 0; i < c; i++) { var t = i / c, e = Math.exp(-Math.pow((t - 0.5) / 0.15, 2)), a = Math.round(i * n / c); for (var j = 0; j < 16 && a + j < n; j++) d[a + j] += e * Math.sin(TAU * j / 12) * Math.exp(-j / 6); } return fin(d, 0.8); },                       // a search radar's beam sweeping across us
    klax: function () { // RAF station alarm hooter: a steel diaphragm, buzzing
      var n = Math.round(1.35 * SR), d = new Float32Array(n), on = 0.98 * SR, ph = 0; for (var i = 0; i < on; i++) { var t = i / SR, f = 372 * (1 - 0.32 * Math.exp(-t / 0.055)) * (t > 0.86 ? 1 - (t - 0.86) * 1.6 : 1); ph += f / SR; var p = ph % 1; d[i] = ((p < 0.32 ? 1 : -0.47) + 0.35 * Math.sin(TAU * p * 3)) * Math.min(1, t / 0.03) * Math.min(1, (0.98 - t) / 0.08); } var a = filt(new Float32Array(d), "bp", 1120, 3), b = filt(new Float32Array(d), "bp", 2350, 4); filt(d, "lp", 1500); for (i = 0; i < n; i++) d[i] = d[i] * 0.35 + a[i] * 1.2 + b[i] * 0.8; return norm([d], 0, 0.8); },
    bell: function () { var n = Math.round(SR * 0.8), d = new Float32Array(n), k, j; for (k = 0; k < 12; k++) { var o = Math.round(k * n / 12); [[1640, 1, 0.09], [2760, 0.7, 0.07], [4130, 0.45, 0.045], [5320, 0.25, 0.03], [830, 0.3, 0.05]].forEach(function (p) { for (j = 0; j < 0.3 * SR; j++) d[(o + j) % n] += p[1] * Math.sin(TAU * p[0] * j / SR) * Math.exp(-j / SR / p[2]); }); } return norm([d], 0, 0.8); },
    /* bangs */
    crack: function () { var d = nz(0.5, 0.0006, 0.028, "hp", 900); mix(d, nz(0.45, 0.001, 0.09, "bp", 1500, 0.5), 0.6, 0.002); mix(d, nz(0.5, 0.004, 0.12, "lp", 700), 0.55, 0.004); return fin(sat(d, 1.8)); },
    thump: function () { var d = nz(1.1, 0.006, 0.16, "lp", 260); ring(d, 0, 128, 0.15, 0.9, 52); ring(d, 0, 262, 0.07, 0.5, 120); mix(d, nz(1, 0.004, 0.09, "bp", 420, 0.5), 0.8); mix(d, nz(1, 0.05, 0.28, "lp", 210), 0.4, 0.02); return fin(sat(d, 2.2)); },
    patter: function () { var d = buf(0.8); for (var i = 0; i < 26; i++) { var t = Math.pow(Math.random(), 1.6) * 0.55; ring(d, t, rnd(1400, 5200), rnd(0.004, 0.014), rnd(0.1, 0.6) * (1 - t)); if (i % 3 === 0) ring(d, t, rnd(300, 620), 0.02, 0.5); } return fin(mix(d, nz(0.5, 0.01, 0.12, "bp", 3200, 0.7), 0.25), 0.8); },
    rattle: function () { var d = buf(0.9), g = 1, t = 0; while (t < 0.75) { [[205, 0.02, 0.6], [412, 0.018, 0.5], [890, 0.01, 0.4], [1770, 0.006, 0.3]].forEach(function (p) { ring(d, t, p[0] * rnd(0.94, 1.06), p[1], p[2] * g * rnd(0.5, 1)); }); t += rnd(0.028, 0.06); g *= 0.88; } return fin(d, 0.8); },
    hit: function () { var d = nz(1.6, 0.0008, 0.06, "lp", 3800); ring(d, 0, 132, 0.17, 0.75, 54); [[288, 0.24, 0.6], [431, 0.18, 0.55], [707, 0.13, 0.45], [1183, 0.09, 0.4], [1931, 0.06, 0.3]].forEach(function (p) { ring(d, 0.001, p[0], p[1], p[2]); }); mix(d, R.patter()[0], 0.45, 0.07); return fin(sat(d, 1.9)); },
    clang: function () { var d = nz(2.6, 0.002, 0.03, "lp", 1500); [[92, 0.45, 0.8], [187, 0.6, 0.6], [263, 0.5, 0.5], [418, 0.42, 0.4], [611, 0.3, 0.28], [983, 0.2, 0.16], [1540, 0.12, 0.1]].forEach(function (p) { ring(d, 0, p[0], p[1], p[2]); ring(d, 0.045, p[0] * 1.004, p[1] * 0.8, p[2] * 0.4); }); return fin(sat(d, 1.4)); },
    latch: function () { var d = nz(0.45, 0.001, 0.02, "lp", 1100); ring(d, 0, 104, 0.06, 0.9, 52); ring(d, 0.002, 640, 0.02, 0.25); mix(d, nz(0.2, 0.001, 0.012, "bp", 1900, 1), 0.35, 0.055); return fin(sat(d, 1.5), 0.85); },
    boomS: function () { var d = nz(3, 0.001, 0.05, "hp", 500); mix(d, nz(3, 0.004, 0.4, "lp", 1100, 0.6, 130), 0.9); mix(d, nz(3, 0.003, 0.3, "bp", 520, 0.4, 260), 1); ring(d, 0, 92, 0.3, 0.7, 36); [0.21, 0.5, 0.9].forEach(function (t, i) { mix(d, nz(1.6, 0.05, 0.35, "bp", 380 - i * 70, 0.5), 0.5 / (i + 1), t); }); return fin(sat(d, 2.2)); },
    boomL: function () { // the shock front: one hard blow, the suction after it, then a long roll
      var d = nz(9, 0.0015, 0.045, "lp", 5200); ring(d, 0, 66, 0.8, 1.1, 27); mix(d, nz(9, 0.012, 1.1, "bp", 460, 0.4, 170), 1.2); mix(d, nz(9, 0.03, 1.3, "lp", 420, 0.6, 80), 0.9); mix(d, nz(8, 0.6, 1.9, "bp", 210, 0.5, 90), 1, 0.5); mix(d, nz(0.5, 0.002, 0.07, "lp", 900), 0.7, 0.17); return fin(sat(d, 2.4)); },
    rollL: function () { var d = buf(14), t = 0, g = 1; while (t < 11) { mix(d, nz(3.4, rnd(0.12, 0.5), rnd(0.5, 1.1), Math.random() < 0.55 ? "bp" : "lp", rnd(110, 330), 0.6, 70), g * rnd(0.5, 1), t); t += rnd(0.35, 1.15); g *= 0.86; } return fin(sat(d, 1.7), 0.9); },
    thunderA: function () { var d = buf(8), i, t = 0; for (i = 0; i < 9; i++) { mix(d, nz(0.3, 0.001, rnd(0.02, 0.05), "bp", rnd(700, 2600), 0.4), rnd(0.4, 1) * (1 - i * 0.07), t); t += rnd(0.015, 0.1); } var g = 1; t = 0.12; while (t < 6) { mix(d, nz(2.4, rnd(0.03, 0.25), rnd(0.25, 0.8), Math.random() < 0.6 ? "bp" : "lp", rnd(170, 640), 0.6, 85), g * rnd(0.45, 1), t); t += rnd(0.2, 0.75); g *= 0.87; } return fin(sat(d, 1.8)); },
    whoosh: function () { var d = buf(1.3), s = nz(1.3, 0.001, 9, "bp", 420, 0.6, 1500), n = d.length; for (var i = 0; i < n; i++) { var t = i / SR; d[i] = s[i] * Math.exp(-Math.pow((t - 0.42) / 0.2, 2)); } filt(d, "lp", 5200, 0.7, 700); return fin(d); },
    canopy: function () { var d = nz(1.1, 0.03, 0.06, "lp", 900); ring(d, 0.03, 82, 0.11, 1, 45); mix(d, nz(0.8, 0.01, 0.16, "bp", 700, 0.6), 0.5, 0.05); return fin(sat(d, 1.6)); },
    light: function () { var d = nz(2.2, 0.09, 0.38, "lp", 420, 0.7, 160); ring(d, 0.04, 62, 0.35, 0.6, 44); return fin(sat(d, 1.5), 0.85); },              // an engine lighting up
    /* music */
    str38: function () { return strs(38); }, str50: function () { return strs(50); }, str62: function () { return strs(62); }, str74: function () { return strs(74); },
    horn: function () { var f = 220, t = [], h; for (h = 1; h < 14; h++) { var a = (h < 4 ? [0.8, 1, 0.72][h - 1] : 0.6 * Math.exp(-(h - 3) * 0.42)); [0, 0.004, -0.0045].forEach(function (k) { t.push([f * h * (1 + k), a * 0.6, 0.5 + h * 0.35]); }); } return loop(null, t, { ln: LN - 1, am: [[4, 0.05, 1]] }); },
    pno43: function () { return pno(43); }, pno57: function () { return pno(57); }, pno69: function () { return pno(69); }, pno81: function () { return pno(81); },
    timp: function () { var d = nz(2.4, 0.001, 0.018, "lp", 900); [[1, 1, 0.55], [1.504, 0.6, 0.4], [1.99, 0.35, 0.3], [2.44, 0.2, 0.22]].forEach(function (p) { ring(d, 0, 73.4 * p[0], p[2], p[1], 73.4 * p[0] * 0.985); }); return fin(tail(sat(d, 1.3), 1.7, 0.5, 0.3, 1200)); },
    pulse: function () { var d = buf(0.6); ring(d, 0, 73.4, 0.12, 1); ring(d, 0, 146.8, 0.09, 0.7); ring(d, 0, 220.2, 0.06, 0.45); ring(d, 0, 367, 0.03, 0.22); mix(d, nz(0.1, 0.002, 0.012, "lp", 700), 0.25); return fin(sat(d, 1.5)); },
    tick: function () { var d = nz(0.12, 0.0004, 0.005, "bp", 3400, 1.4); ring(d, 0, 2150, 0.007, 0.35); return fin(tail(d, 0.5, 0.12, 0.12, 5000), 0.8); },
    snare: function () { var d = nz(0.35, 0.002, 0.055, "bp", 2300, 0.4); ring(d, 0, 190, 0.05, 0.5, 160); return fin(tail(d, 0.9, 0.24, 0.16, 3500), 0.8); },
    /* rooms */
    ir_hangar: function () { return room(2.2, 0.55, 2600, [[0.031, 0.9], [0.047, 0.8], [0.068, 0.65], [0.094, 0.55], [0.13, 0.4]], 0.35); },
    ir_silo: function () { var o = room(2.4, 0.62, 1700, [[0.011, 1], [0.019, 0.9], [0.027, 0.85], [0.043, 0.7], [0.061, 0.6]], 0.5); o.forEach(function (d) { [92, 141, 227, 318].forEach(function (f) { ring(d, 0.01, f, 0.45, 0.12); }); }); return o; },
    ir_cockpit: function () { return room(0.18, 0.035, 2400, [[0.003, 1], [0.0052, 0.8], [0.0081, 0.6]], 0.6); },
    ir_open: function () { return room(2.6, 0.3, 1500, [[0.29, 0.5], [0.52, 0.36], [0.83, 0.3], [1.21, 0.2], [1.7, 0.13]], 0.03, 1); }
  };
  function room(s, dec, lp, taps, diff, smear) { var o = []; if (SR < 30000) { s *= 0.6; dec *= 0.7; } for (var c = 0; c < CH; c++) { var d = nz(s, smear ? 0.15 : 0.006, dec, "lp", lp, 0.6), i; for (i = 0; i < d.length; i++) d[i] *= diff; taps.forEach(function (t) { if (t[0] < s - 0.3 || !smear && t[0] < s) mix(d, nz(smear ? 0.3 : 0.004, smear ? 0.03 : 0.0004, smear ? 0.07 : 0.001, "lp", smear ? 900 : 5000), t[1], t[0] * rnd(0.93, 1.07)); }); o.push(d); } return norm(o, 0, 0.9); }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function strs(m) { var f = mtof(m), t = []; for (var h = 1; h * f < 7500 && h < 34; h++) { var fr = h * f, a = Math.pow(h, -1.05) * (1 + 1.1 * bump(fr, 300, 0.4) + 0.7 * bump(fr, 550, 0.3) + 0.5 * bump(fr, 2700, 0.3)); t.push([fr, a, 0.35 + fr * 0.0036]); } return loop(function (x) { return x > f * 2 ? 0.02 * bump(x, 2600, 0.7) : 0; }, t, { ln: LN - 1, am: [[1, 0.06, 1], [3, 0.05, 2]] }); }
  function pno(m) { var f = mtof(m), d = buf(m < 60 ? 3.2 : 2.6), h; for (h = 1; h < 12 && h * f < 6000; h++) { var fr = f * h * Math.sqrt(1 + 0.00035 * h * h), a = Math.pow(h, -1.35) * Math.exp(-h * 0.12), dc = 1.25 / (1 + h * 0.42) * Math.pow(220 / f, 0.35); ring(d, 0, fr, dc, a); ring(d, 0, fr * 1.0007, dc * 1.5, a * 0.35); } mix(d, nz(0.08, 0.001, 0.012, "lp", 900), 0.12); return fin(tail(d, 2, 0.55, 0.16, 2600), 0.8); }
  Object.keys(ENG).forEach(function (k) { var e = ENG[k];
    R["roar_" + k] = function () { return loop(function (f) { return hay(f, e.fp, 1.15, 1.02) + (e.n < 5 && k === "vulcan" ? 0.35 * bump(f, 330, 0.3) : 0) + 0.0012 * e.hiss * bump(f, 6000, 0.5); }, null, { am: [[5, 0.1, 1], [13, 0.09, 2], [31, 0.07, 1]], drive: 0.7 }); };
    R["whine_" + k] = function () { var L = [[e.bpf, 1 * e.whn, 5], [e.bpf * 0.5, 0.35, 4], [e.bpf * 1.94, 0.3 * e.whn, 16], [e.bpf * 1.37, 0.28, 10], [e.bpf * 0.72, 0.16, 8]]; if (e.moan) L.push([e.moan, 1.1, 6], [e.moan * 2.16, 0.7, 10]); return loop(function (f) { return 0.9 * e.hiss * bump(f, e.bpf * 1.2, 0.5); }, choir(e, L), { am: [[3, 0.1, 1.4], [11, 0.06, 1]] }); };
    R["cabin_" + k] = function () { var L = [[e.n1, 2.4, 0.18], [e.n1 * 2, 1.2, 0.3], [e.n1 * 3, 0.4, 0.5]]; if (e.n2) L.push([e.n2, 1.6, 0.25], [e.n2 * 2, 0.6, 0.5]); if (e.moan) L.push([e.moan, 0.3, 4]); return loop(function (f) { return 19 * hay(f, 110, 1.1, 1.05) + 1.5 * bump(f, 2500, 0.65); }, choir(e, L).concat([[400, 0.28, 0.2], [800, 0.1, 0.2], [1200, 0.08, 0.2]])); }; // 400 Hz: the aircraft's own electrics
  });
  return function (name, q) { SR = q ? 32000 : 22050; CH = q ? 2 : 1; LN = q ? 17 : 16; return { sr: SR, ch: R[name]() }; };
}

/* ================= the mixer and everything that plays ================= */
window.BomberSound = function (X) {
var G = X.G || {}, S = X.S, AC = null, HI = S.gfx !== 0, B = {}, SFX = {}, SFXP = {}, BUF = {}, want = {}, wk = null, off = null, jobs = [], live = [], T = {}, SND;
var D = { t: 0, acc: 0, view: "out", rpm: 0, lvl: 0, eng: false, thr: 0, dist: 60, dop: 1, asp: -1, hp: null, shake: 0, danger: 0, flakT: -99, hitT: -99, nearT: -99, ground: true, talk: 0, agl: 999, warn: 0, lastSweep: 0 };
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function now() { return AC.currentTime; }
function ok() { return !!AC && !S.mute; }
function hid(id) { var e = document.getElementById(id); return !e || e.classList.contains("hide"); }
/* an audio parameter that is only touched when its target really changes */
function par(p, v) { p.value = v; return { p: p, v: v }; }
function to(q, v, tc) { if (!isFinite(v)) return; if (Math.abs(v - q.v) <= Math.abs(q.v) * 0.008 && (v !== 0 || q.v === 0)) return; q.v = v; q.p.setTargetAtTime(v, now(), tc || 0.15); }
function gain(v, dest) { var g = AC.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; }
function bq(type, f, q, dest) { var b = AC.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; if (dest) b.connect(dest); return b; }

function audio() {
  if (AC) { wake(); return AC; } G = X.G;
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  B.master = gain(S.mute ? 0 : 0.8);
  try { // limiter, then a soft clipper, so stacked sounds can never clip the output
    var lim = AC.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 5; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.2;
    var clip = AC.createWaveShaper(), cv = new Float32Array(2049); for (var i = 0; i < 2049; i++) { var x = i / 1024 - 1, a = Math.abs(x); cv[i] = (a < 0.6 ? a : 0.6 + 0.34 * (1 - Math.exp(-(a - 0.6) / 0.34))) * (x < 0 ? -1 : 1); } clip.curve = cv;
    var post = gain(0.72); B.master.connect(lim); lim.connect(post); post.connect(clip); clip.connect(AC.destination); // post takes back the limiter's automatic make-up gain
  } catch (e) { B.master.connect(AC.destination); }
  B.duckN = gain(1, B.master); B.duck = par(B.duckN.gain, 1);
  B.airN = gain(1, B.duckN); B.worldLP = bq("lowpass", 16000, 0.5); B.worldG = gain(1, B.duckN); B.worldLP.connect(B.worldG); B.wf = par(B.worldLP.frequency, 16000); B.wg = par(B.worldG.gain, 1);
  B.world = gain(1, B.worldLP); B.air = B.airN; B.ui = gain(1, B.master);
  B.musicG = gain(0, B.master); B.mus = par(B.musicG.gain, 0);
  try { B.conv = AC.createConvolver(); B.revG = gain(0, B.duckN); B.rev = gain(1, B.conv); B.conv.connect(B.revG); B.rv = par(B.revG.gain, 0); B.wSend = gain(0.3, B.rev); B.worldLP.connect(B.wSend); B.aSend = gain(0.5, B.rev); } catch (e) { B.rev = gain(0, B.duckN); B.aSend = B.rev; }
  // voices: a radio channel, 300 to 3000 Hz, a little overdriven
  B.voice = gain(1.1); var hp = bq("highpass", 300, 0.7), pk = bq("peaking", 1900, 0.9), lp = bq("lowpass", 3000, 0.7), ws = AC.createWaveShaper(), cu = new Float32Array(513), k = Math.tanh(1.6); pk.gain.value = 4; for (i = 0; i < 513; i++) cu[i] = Math.tanh(1.6 * (i / 256 - 1)) / k; ws.curve = cu;
  B.voice.connect(hp); hp.connect(pk); pk.connect(lp); lp.connect(ws); ws.connect(gain(0.8, B.master));
  wake(); (X.british ? CLIPS_UK : CLIPS_US).forEach(sfxLoad); preload();
  return AC;
}
// the sound rests while muted, paused or hidden, which also saves battery
function wake() { if (!AC) return; var run = !S.mute && !G.paused && !document.hidden; try { if (run && AC.state !== "running") { var q = AC.resume(); if (q && q.catch) q.catch(function () {}); } else if (!run && AC.state === "running") AC.suspend(); } catch (e) {} }
document.addEventListener("visibilitychange", wake);
["pointerdown", "keydown"].forEach(function (e) { addEventListener(e, function () { if (!AC && !S.mute) audio(); }, { once: true, capture: true }); }); // browsers only allow sound after a touch or a key
function mute(m) { if (!AC) return; B.master.gain.setTargetAtTime(m ? 0 : 0.8, now(), 0.02); clearTimeout(mute.t); if (m) mute.t = setTimeout(wake, 150); else wake(); }

/* ---- made sounds: ask the Worker, fall back to doing it here ---- */
function put(name, r) { try { var b = AC.createBuffer(r.ch.length, r.ch[0].length, r.sr); r.ch.forEach(function (c, i) { b.getChannelData(i).set(c); }); BUF[name] = b; } catch (e) {} }
function need(name) {
  if (BUF[name]) return BUF[name]; if (want[name] || !AC) return null; want[name] = 1; jobs.push(name);
  if (!wk && off === null) { try { var src = "var make=(" + lib.toString() + ")();onmessage=function(e){var n=e.data;try{var r=make(n[0],n[1]);postMessage({n:n[0],r:r},r.ch.map(function(c){return c.buffer;}));}catch(x){postMessage({n:n[0]});}};"; var url = URL.createObjectURL(new Blob([src], { type: "text/javascript" })); wk = new Worker(url); wk.onmessage = function (e) { var i = jobs.indexOf(e.data.n); if (i >= 0) jobs.splice(i, 1); if (e.data.r) put(e.data.n, e.data.r); }; wk.onerror = function () { wk = null; off = lib(); slow(); }; } catch (e) { wk = null; off = lib(); } }
  if (wk) wk.postMessage([name, HI ? 1 : 0]); else slow(); return null;
}
function slow() { if (slow.on) return; slow.on = 1; (function nx() { var n = jobs.shift(); if (!n) { slow.on = 0; return; } try { put(n, off(n, HI ? 1 : 0)); } catch (e) {} setTimeout(nx, 40); })(); }
function preload() { var t = X.type(); ["str50", "str38", "pno57", "pno69", "horn", "str62", "pno43", "pno81", "ir_hangar", "pulse", "timp", "tick", "latch", "roar_" + t, "whine_" + t, "cabin_" + t, "light", "ir_open", "air", "roll", "crackle", "hyd", "bed", "snare", "str74"].concat(t === "vulcan" ? ["howl"] : [], X.british ? ["klax"] : [], ["crack", "thump", "hit", "patter", "rattle", "boomS", "fan", "guide", "sweep", "jet", "rocket", "whoosh", "buffet", "ir_cockpit"]).forEach(need); }
function late() { ["boomL", "rollL", "rain", "thunderA", "bell", "screech", "flutter", "canopy"].forEach(need); } // asked for once we are flying

/* ---- recordings, all public domain or approved: see sounds/ ---- */
var CLIPS_US = ["klaxon", "engine-start", "engine-start-2", "engine-roar-loop", "takeoff-roar", "teletype", "command-count", "crew-30-seconds", "crew-pdi", "crew-bombs-away", "flyby-low", "cockpit-drone-loop", "gun-50cal", "fighter-pass", "missile-launch", "refuel-contact", "radio-1", "radio-2", "radio-3", "radio-4", "radio-5", "radio-6"];
var CLIPS_UK = ["engine-roar-loop", "takeoff-roar", "teletype", "flyby-low", "cockpit-drone-loop", "fighter-pass", "missile-launch", "gun-50cal", "vf-valiant-engines", "vf-vulcan-flypast", "vf-victor-low-flyby", "vf-victor-flypast-a", "vf-victor-flypast-b", "vf-victor-flypast-c"];
var OUTSIDE = /takeoff|flyby|missile|fighter|^vf|klaxon|engine-start/;
function sfxLoad(name) {
  if (SFX[name]) return Promise.resolve(SFX[name]); if (SFXP[name]) return SFXP[name]; if (!AC) return Promise.resolve(null);
  SFXP[name] = fetch((name.indexOf("vf-") === 0 ? "sounds/v-force/" : "sounds/alert-force/") + name + ".mp3").then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { return new Promise(function (res, rej) { AC.decodeAudioData(b, res, rej); }); }).then(function (b) { SFX[name] = b; return b; }).catch(function () { return null; });
  return SFXP[name];
}
function sfxPlay(name, o) {
  o = o || {}; if (!AC || (S.mute && !o.loop)) return null; var buf = SFX[name]; if (!buf) { sfxLoad(name); return null; }
  var s = AC.createBufferSource(); s.buffer = buf; var g = gain(o.vol == null ? 0.8 : o.vol, o.dest || (OUTSIDE.test(name) ? B.world : name === "teletype" ? B.ui : B.air)); s.connect(g);
  if (o.loop) { s.loop = true; s.loopStart = o.ls || 0.06; s.loopEnd = o.le || (buf.duration - 0.08); }
  if (o.rate) s.playbackRate.value = o.rate;
  var t = now() + (o.at || 0); s.start(t, o.off || 0); if (o.dur) { g.gain.setTargetAtTime(0, t + o.dur - 0.06, 0.02); s.stop(t + o.dur + 0.04); } if (!o.loop) tidy(s, g);
  return { s: s, g: g };
}
function tidy(s) { var a = arguments; s.addEventListener("ended", function () { for (var i = 1; i < a.length; i++) if (a[i]) try { a[i].disconnect(); } catch (e) {} }); }

/* ---- one-shots ---- */
function room4() { var t = now(), n = 0; for (var i = live.length - 1; i >= 0; i--) { if (live[i] < t) live.splice(i, 1); else n++; } return n; }
function pan(v) { if (!AC.createStereoPanner) return null; var p = AC.createStereoPanner(); p.pan.value = clamp(v, -1, 1); return p; }
function shot(name, vol, o) { // o: at, rate, lp, pan, to, rev, off, dur, must
  o = o || {}; if (!ok()) return; var buf = need(name); if (!buf || vol < 0.004) return; if (!o.must && room4() > (HI ? 26 : 14)) return;
  var t = now() + (o.at || 0), r = o.rate || 1, len = o.dur || buf.duration / r, s = AC.createBufferSource(), g = AC.createGain(), f = null, p = null, n = s; s.buffer = buf; s.playbackRate.value = r; g.gain.value = vol;
  if (o.lp && o.lp < 12000) { f = bq("lowpass", o.lp, 0.5); n.connect(f); n = f; } n.connect(g); n = g; if (o.pan) { p = pan(o.pan); if (p) { n.connect(p); n = p; } } n.connect(o.to || B.air); if (o.rev) { var rg = gain(o.rev, B.rev); n.connect(rg); tidy(s, rg); }
  if (o.dur) { s.loop = true; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.25, len * 0.25)); g.gain.setValueAtTime(vol, t + len - Math.min(0.35, len * 0.3)); g.gain.linearRampToValueAtTime(0.0001, t + len); if (o.rate2) { s.playbackRate.setValueAtTime(r, t); s.playbackRate.linearRampToValueAtTime(o.rate2, t + len * 0.8); } }
  s.start(t, o.off || 0); if (o.dur) s.stop(t + len + 0.02); live.push(t + len); tidy(s, f, g, p); return s;
}
var nb = null;
function noise() { if (nb) return nb; var n = AC.sampleRate * 2, b = 0; nb = AC.createBuffer(1, n, AC.sampleRate); var d = nb.getChannelData(0); for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = b * 2.1 + w * 0.4; } return nb; }
function nz(at, dur, freq, vol, q, type, atk, f2, dest) { // filtered noise with a soft edge
  if (!audio() || S.mute || room4() > (HI ? 34 : 20)) return; var t = now() + (at || 0), s = AC.createBufferSource(); s.buffer = noise(); s.loop = true;
  var f = bq(type || "bandpass", freq, q || 0.7), g = AC.createGain(); f.frequency.setValueAtTime(freq, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (atk || 0.004)); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  s.connect(f); f.connect(g); g.connect(dest || B.air); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.03); live.push(t + dur); tidy(s, f, g);
}
function tone(at, dur, f1, f2, vol, type, lpf, dest) {
  if (!audio() || S.mute || room4() > (HI ? 34 : 20)) return; var t = now() + (at || 0), o = AC.createOscillator(); o.type = type || "sine"; o.frequency.setValueAtTime(f1, t); if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  var g = AC.createGain(), e = Math.min(0.05, dur * 0.25), f = null; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + e); g.gain.setValueAtTime(vol, t + dur - e); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  if (lpf) { f = bq("lowpass", lpf); o.connect(f); f.connect(g); } else o.connect(g); g.connect(dest || B.ui); o.start(t); o.stop(t + dur + 0.03); live.push(t + dur); tidy(o, f, g);
}

/* ---- a loop that exists only while it can be heard ---- */
function Loop(name, dest, lp) { this.n = name; this.d = dest; this.lp = lp; this.s = null; this.q = 0; }
Loop.prototype.set = function (vol, rate, lpf, tc, pn) {
  if (!this.s) { if (vol < 0.003) return; var b = this.n[0] === "@" ? SFX[this.n.slice(1)] : need(this.n); if (!b) { if (this.n[0] === "@") sfxLoad(this.n.slice(1)); return; }
    var s = AC.createBufferSource(); s.buffer = b; s.loop = true; if (this.n[0] === "@") { s.loopStart = 0.06; s.loopEnd = b.duration - 0.08; } var g = gain(0, null), n = s; if (this.lp) { this.f = bq("lowpass", lpf || 8000, 0.5); n.connect(this.f); n = this.f; this.fq = par(this.f.frequency, lpf || 8000); } n.connect(g); this.pn = null; if (pn != null && (this.pn = pan(pn))) { g.connect(this.pn); this.pn.connect(typeof this.d === "function" ? this.d() : this.d); this.pq = par(this.pn.pan, pn); } else g.connect(typeof this.d === "function" ? this.d() : this.d);
    this.g = par(g.gain, 0); this.gn = g; this.r = par(s.playbackRate, rate || 1); this.s = s; s.start(0, Math.random() * b.duration * 0.8); }
  if (vol < 0.003) { if (!this.q) this.q = D.t; to(this.g, 0, tc || 0.2); if (D.t - this.q > 2) this.stop(); return; }
  this.q = 0; to(this.g, vol, tc || 0.2); if (rate) to(this.r, rate, tc || 0.2); if (lpf && this.f) to(this.fq, lpf, tc || 0.2); if (pn != null && this.pn) to(this.pq, clamp(pn, -1, 1), 0.08);
};
Loop.prototype.stop = function () { if (!this.s) return; var s = this.s, t = now(); this.gn.gain.cancelScheduledValues(t); this.gn.gain.setTargetAtTime(0, t, 0.03); s.stop(t + 0.2); tidy(s, this.f, this.gn, this.pn); this.s = null; this.f = null; this.q = 0; };
var L = {};
function lp(key, name, dest, filt) { return L[key] || (L[key] = new Loop(name, dest, filt)); }
function A_() { return B.air; } function W_() { return B.world; } function U_() { return B.ui; }

/* ---- things that happen later, on the game's clock (they wait while paused) ---- */
var Q = [];
function later(s, fn) { Q.push({ t: D.t + s, f: fn }); }

/* ================= our own aeroplane ================= */
var CH = { b52: { roar: 1.2, whine: 0.18, crack: 0.5, howl: 0 }, valiant: { roar: 0.85, whine: 0.24, crack: 0.25, howl: 0.0 }, victor: { roar: 0.8, whine: 0.22, crack: 0.12, howl: 0 }, vulcan: { roar: 1, whine: 0.15, crack: 0.55, howl: 1 } };
function engineStart() { if (!audio()) return; D.eng = true; D.lvl = 0.35; D.rpm = 0.08; late(); }
function engineSet(level) { D.lvl = level; if (AC && !D.eng && /takeoff|refuel|pen|land/.test(G.phase)) { D.eng = true; D.rpm = level; late(); } }
function engineStop() { D.eng = false; }
function engines(dt, P) {
  var ty = X.type(), c = CH[ty] || CH.b52, on = D.eng ? 1 : 0; if (D.forceL != null) D.lvl = D.forceL; if (on && D.ty !== ty) { D.ty = ty; ["roar_", "whine_", "cabin_"].forEach(function (k) { need(k + ty); }); if (ty === "vulcan") need("howl"); ["roar", "whine", "cabin"].forEach(function (k) { if (L[k]) L[k].stop(); delete L[k]; }); }
  var want = on ? D.lvl : 0; D.rpm += (want - D.rpm) * Math.min(1, dt * (want > D.rpm ? 0.9 : 0.75)); var r = D.rpm; if (!on && r < 0.02) r = D.rpm = 0;
  var v = D.view, IN = v === "in", TL = v === "tail", dist = v === "out" ? clamp(Math.pow(70 / Math.max(40, D.dist), 0.85), 0, 1.15) : 1, behind = v === "out" ? 0.5 - D.asp * 0.5 : TL ? 1 : 0.4, dp = v === "out" ? D.dop : 1; // asp: +1 the listener is ahead of the nose, -1 behind the tail
  var pw = Math.pow(r, 1.5), wet = clamp((r - 0.86) / 0.12, 0, 1);
  var rv = pw * c.roar * dist * (IN ? 0.3 : TL ? 0.5 : 0.3 + 0.36 * behind);
  lp("roar", "roar_" + ty, A_, 1).set(rv, (0.8 + r * 0.26) * dp, IN ? 230 + r * 330 : TL ? 700 + r * 900 : (900 + r * 6500) * (0.35 + 0.65 * dist), 0.25);
  lp("film", "@engine-roar-loop", A_, 1).set(pw * dist * (IN ? 0.07 : TL ? 0.16 : 0.2) * c.roar, (0.82 + r * 0.26) * dp, IN ? 500 : 1300 + r * 3200, 0.3);
  lp("whine", "whine_" + ty, A_, 1).set((0.25 + 0.75 * r) * on * c.whine * dist * (IN ? 0.16 : TL ? 0.1 : 0.45 + 0.75 * (1 - behind)), (0.42 + r * 0.6) * dp, IN ? 1900 : 9000, 0.35);
  lp("cabin", "cabin_" + ty, A_, 1).set((IN ? 0.15 + r * 0.29 : TL ? 0.13 + r * 0.2 : 0) * (r > 0.02 ? 1 : 0), 0.72 + r * 0.3, 900 + r * 2300, 0.35);
  lp("drone", "@cockpit-drone-loop", A_, 0).set(IN || TL ? 0.05 + r * 0.13 : 0, 0.9 + r * 0.12, 0, 0.4);
  lp("crk", "crackle", A_, 1).set((wet * 0.85 + 0.25 * clamp((r - 0.6) / 0.3, 0, 1)) * c.crack * dist * (IN ? 0.05 : 0.22 + 0.3 * behind), (0.9 + r * 0.2) * dp, IN ? 500 : 5200, 0.4);
  if (c.howl) { D.held = Math.abs(want - D.rpm) < 0.01 ? (D.held || 0) + dt : 0; var pk = (0.28 + 0.72 * Math.exp(-Math.max(0, D.held - 5) / 4)) * Math.exp(-Math.pow((r - 0.8) / 0.105, 2)), wob = Math.sin(D.t * 1.9) * 0.008 + Math.sin(D.t * 0.63) * 0.012; lp("howl", "howl", A_, 1).set((pk * 0.44 + 0.035 * r) * dist * (IN ? 0.26 : TL ? 0.3 : 0.8 + 0.35 * (1 - behind)) * on, (0.7 + r * 0.38 + wob) * dp, IN ? 1100 : 7000, 0.3); }
}
function airframe(dt, P) {
  var fly = P && !P.ground && G.phase !== "result" && G.phase !== "menu", sp = P && fly ? P.speed || 0 : P && P.ground ? (P.speed || 0) * 0.5 : 0, IN = D.view !== "out", k = clamp((sp - 25) / 230, 0, 1);
  var doors = G.doorsOpen && G.phase === "pen" && !G.released ? 1 : 0, pull = fly ? Math.abs(P.roll || 0) * 0.35 + (P.breakT > 0 ? 0.7 : 0) : 0;
  lp("air", "air", A_, 1).set(Math.pow(k, 1.4) * (IN ? 0.5 : 0.3) * (1 + pull * 0.5 + doors * 0.35), 0.62 + k * 0.75, IN ? 700 + k * 1500 : 1200 + k * 5200, 0.4);
  D.agl = fly && X.ground ? P.pos.y - X.ground(P.pos.x, P.pos.z) : 999; var low = fly ? clamp(1 - D.agl / 170, 0, 1) * clamp((sp - 95) / 100, 0, 1) : 0, wx = X.wx(), wet = wx && wx.fall === "rain", storm = wx && wx.bolts;
  D.low = low; lp("buf", "buffet", A_, 0).set(low * 0.42 + (P && P.breakT > 0 && fly ? 0.5 : 0) + (fly && wet ? 0.1 : 0) + doors * 0.16, 0.85 + k * 0.3, 0, 0.35);
  lp("rain", "rain", A_, 1).set(wet && G.phase !== "menu" && G.phase !== "result" && G.phase.indexOf("silo") ? (IN ? 0.34 + k * 0.4 : 0.16 + k * 0.1) * (storm ? 1.25 : 1) : 0, 1 + k * 0.25, IN ? 3200 : 7000, 0.6);
  var run = P && P.ground && P.speed > 1 && (G.phase === "takeoff" || G.phase === "land"); lp("roll", "roll", A_, 1).set(run ? clamp(P.speed / 60, 0.1, 1) * 0.5 : 0, run ? clamp(P.speed / 52, 0.25, 1.5) : 0.4, 500 + (P ? P.speed || 0 : 0) * 22, 0.12);
  // the wheels meet the runway
  if (P && G.phase === "land") { if (P.ground && !D.ground) { var hard = clamp((X.play().L && X.play().L.sink || 2) / 7, 0.2, 1); shot("thump", 0.5 + hard * 0.4, { must: 1 }); chirp(0, 0.34); chirp(0.17, 0.26); shot("latch", 0.4, { at: 0.05 }); shot("rattle", 0.18 + hard * 0.35, { at: 0.06 }); if (X.type() === "b52") chirp(0.42, 0.2); } } D.ground = P ? P.ground : true;
  var LL = X.play() && X.play().L, ch = G.phase === "land" && LL && LL.chute; if (ch && !D.chute) { D.chute = 1; shot("canopy", 0.7, { at: 0.35, must: 1 }); } if (!ch) D.chute = 0;
  lp("flap", "flutter", A_, 1).set(ch && !ch.gone ? clamp(P.speed / 60, 0, 1) * 0.3 : 0, 0.8 + (P ? clamp(P.speed / 90, 0, 0.6) : 0), 2600, 0.3);
  // gear and flaps, heard whenever they start to move
  var u = X.bomber() && X.bomber().userData; if (u && fly && D.gt != null && D.u === u) { if (u.gearT !== D.gt && u.gearT != null) gear(); if (u.flapT !== D.ft && u.flapT != null) flaps(); } if (u) { D.u = u; D.gt = u.gearT; D.ft = u.flapT; }
  // hits and strain
  if (P) { if (D.hp != null && D.hpP === P && D.hp - P.hp >= 2.5) hull(D.hp - P.hp); D.hp = P.hp; D.hpP = P; if ((P.shake || 0) > D.shake + 0.2 && D.t - D.hitT > 0.25 && fly) shot("rattle", clamp(P.shake * 0.3, 0.05, 0.4) * (IN ? 1 : 0.6), { rate: rnd(0.85, 1.15) }); D.shake = P.shake || 0; }
  if (fly && P.speed < 66 && D.agl > 8 && !P.dead && G.phase !== "land" || fly && G.phase === "pen" && D.agl < 28 && P.vel && P.vel.y < -2.5 && !P.dead) { if (D.t > (D.hornT || 0)) { D.hornT = D.t + 0.52; tone(0, 0.3, 296, 296, 0.07, "square", 1600); tone(0, 0.3, 301, 301, 0.06, "sawtooth", 1600); } } // stall, or sinking at low level
}
function chirp(at, v) { shot("screech", v, { at: at, dur: rnd(0.3, 0.45), rate: rnd(0.95, 1.12), rate2: 0.8, rev: 0.3, must: 1 }); }
function hull(n) { D.hitT = D.t; shot("hit", clamp(0.3 + n * 0.028, 0.3, 0.95), { rate: rnd(0.85, 1.1), must: 1 }); shot("rattle", 0.3, { at: 0.12, rate: rnd(0.8, 1) }); if (n > 10) shot("thump", 0.6, { at: 0.02 }); }
function hydr(at, dur, a, b, v) { shot("hyd", v, { at: at, dur: dur, rate: a, rate2: b, lp: D.view === "out" ? 5000 : 2600 }); }
function gear() { if (!audio() || D.t - (T.gear || -9) < 2) return; T.gear = D.t; shot("latch", 0.5); hydr(0.1, 4.1, 0.95, 1.35, 0.3); nz(0.2, 3.9, 900, 0.09, 0.5, "bandpass", 0.8); shot("thump", 0.42, { at: 4.15, rate: 1.25 }); shot("latch", 0.42, { at: 4.2 }); shot("latch", 0.3, { at: 4.7, rate: 1.15 }); shot("latch", 0.24, { at: 4.83, rate: 1.25 }); }
function flaps() { if (!audio() || D.t - (T.flap || -9) < 2) return; T.flap = D.t; hydr(0, 6, 0.74, 0.82, 0.24); shot("latch", 0.2, { at: 6, rate: 1.3 }); }
function doorsS() { if (!audio()) return; hydr(0, 1.55, 0.65, 1.15, 0.36); nz(0.25, 3, 380, 0.22, 0.5, "bandpass", 0.7); shot("latch", 0.65, { at: 1.52 }); shot("thump", 0.35, { at: 1.53, rate: 1.4 }); }
function release() { if (!audio()) return; shot("latch", 0.7, { must: 1 }); shot("thump", 0.45, { at: 0.03, rate: 1.1 }); shot("rattle", 0.18, { at: 0.1 }); }
function boomLatch() { if (!audio()) return; shot("latch", 0.6, { must: 1 }); shot("thump", 0.3, { at: 0.02, rate: 1.4 }); nz(0.16, 2.4, 3800, 0.05, 0.8, "bandpass", 0.3); }
function cartStart() { // cartridge start: a bang and a hiss of powder gas, then each engine lights in turn
  if (!audio()) return; var n = X.type() === "b52" ? 8 : 4; if (!X.british) { sfxPlay("engine-start", { vol: 0.6 }); sfxPlay("engine-start-2", { vol: 0.35, at: 1.6 }); shot("boomS", 0.4, { rate: 1.3, to: B.world }); }
  nz(0, 2.6, 2200, 0.12, 0.4, "bandpass", 0.03, 900, B.world); for (var i = 0; i < n; i++) { if (!X.british && i < 4) shot("crack", 0.2, { at: i * 0.09, lp: 2500, to: B.world }); shot("light", 0.34, { at: 0.7 + i * 0.27 + rnd(0, 0.1), rate: rnd(0.9, 1.1), pan: (i / (n - 1) - 0.5) * 0.9, to: B.world, must: 1 }); }
}

/* ================= everything outside ================= */
var cam = null, EM = [], vA = null;
function where(p) { // distance, direction and muffling of a point, from where the player is listening
  var c = X.camera(), e = c.matrixWorld.elements, x = p.x - c.position.x, y = p.y - c.position.y, z = p.z - c.position.z, d = Math.sqrt(x * x + y * y + z * z) || 1; where.d = d; where.p = clamp((x * e[0] + y * e[1] + z * e[2]) / d, -1, 1) * 0.8; return d;
}
function emit(o, name, pos, ref, vol, base) { // a moving noise source: loudness, muffling, left and right, and Doppler
  var d = where(pos), v = vol * Math.min(1, Math.pow(ref / Math.max(d, 1), 1.25)), i, e = null, free = null, weak = null; if (v < 0.006) return;
  for (i = 0; i < EM.length; i++) { if (EM[i].o === o) e = EM[i]; else if (!EM[i].o) free = EM[i]; if (!weak || EM[i].v < weak.v) weak = EM[i]; }
  if (!e) { if (!free && EM.length < (HI ? 5 : 3)) { free = { l: null }; EM.push(free); } e = free || (weak && weak.v < v * 0.6 ? weak : null); if (!e) return; if (e.l) e.l.stop(); e.o = o; e.l = new Loop(name, W_, 1); e.d = d; e.k = 1; }
  var vr = (d - e.d) / Math.max(0.02, D.dt); if (Math.abs(vr) > 900) vr = 0; e.d = d; e.k += (clamp(343 / (343 + clamp(vr, -170, 700)), 0.5, 1.75) - e.k) * 0.4; e.v = v; e.seen = D.t; e.l.set(v, base * e.k, 700 + 15000 * Math.exp(-d / 800), 0.1, where.p);
}
function traffic(P) {
  var i, a = X.fighters(), n = 0, near = 9e9; for (i = 0; i < a.length; i++) { var f = a[i]; if (f.pos) { emit(f, "jet", f.pos, 260, 0.75, f.state === "down" ? 0.7 : 1); if (f.state === "in" && P) { var fd = f.pos.distanceTo(P.pos); near = Math.min(near, fd); if (fd < 3000) n++; } } }
  D.fn = n; a = X.missiles(); D.mn = 0; D.md = 9e9; for (i = 0; i < a.length; i++) { var m = a[i]; emit(m, "rocket", m.pos, 200, 0.85, 1.05); if (m.tgt === "plane" && P) { D.mn++; D.md = Math.min(D.md, m.pos.distanceTo(P.pos)); } }
  if (G.phase === "takeoff" && X.lead && X.lead()) emit(X.lead(), "roar_" + X.type(), X.lead().position, 190, 0.55, 1); if (G.phase === "refuel" && X.tanker && X.tanker()) emit(X.tanker(), X.british ? "roar_valiant" : "roar_b52", X.tanker().position, 45, 0.3, 0.92);
  for (i = 0; i < EM.length; i++) if (EM[i].o && D.t - EM[i].seen > 0.12) { EM[i].l.stop(); EM[i].o = null; EM[i].v = 0; }
}
function flak(p) { // a shell bursting: crack, then thump, then bits on the skin; all three by distance
  D.eat = D.t; D.flakT = D.t; if (!ok()) return; var d = where(p), del = Math.min(2.2, d / 343); if (d > 1500) return; var pn = where.p, r = rnd(0.85, 1.2);
  shot("crack", clamp(95 / d, 0, 0.8), { at: del, lp: 900 + 13000 * Math.exp(-d / 260), rate: r, pan: pn, to: B.world }); shot("thump", clamp(150 / d, 0.05, 0.75), { at: del + 0.025 + d * 0.00016, rate: r * 0.9, pan: pn * 0.6, to: B.world });
  if (d < 170) { shot("patter", clamp(60 / d, 0.08, 0.55), { at: del + 0.06, rate: rnd(0.85, 1.2) }); shot("rattle", clamp(45 / d, 0.05, 0.4), { at: del + 0.03, rate: rnd(0.9, 1.1) }); }
}
function explodeAt(p, big) { if (D.t === D.exT) return; D.exT = D.t; D.exN = 1; if (!ok()) return; var d = where(p); if (d > 9000) return; shot(big ? "boomS" : "thump", clamp((big ? 330 : 190) / d, 0.03, 0.8), { at: Math.min(6, d / 343), lp: 500 + 13000 * Math.exp(-d / 600), rate: rnd(0.85, 1.1), pan: where.p, to: B.world }); }
function boom(big) { if (!audio()) return; if (big) { shot("boomL", 0.8, { must: 1, to: B.air }); return; } if (D.t === D.exT) return; shot("boomS", 0.5, { rate: rnd(0.95, 1.1), to: B.world }); }
function rumble(len, vol) { // the long roll after the shock wave
  if (!audio()) return; shot("rollL", clamp(vol, 0.05, 0.95), { at: len > 8 ? 0.35 : 0, rate: len > 8 ? 0.86 : 1.2, must: 1, rev: 0.35 }); if (len > 8) { shot("rollL", 0.4, { at: 7.5, rate: 0.72, must: 1, lp: 160 }); shot("rattle", 0.5, { at: 0.1, rate: 0.8 }); shot("rattle", 0.4, { at: 0.6, rate: 0.7 }); D.quake = 1; } }
function thunder(d) { later(d / 343, function () { if (G.phase === "menu" || G.phase === "result") return; shot("thunderA", clamp(1700 / d, 0.2, 0.75), { lp: 260 + 9000 * Math.exp(-d / 1500), rate: rnd(0.85, 1.05), pan: rnd(-0.5, 0.5), to: B.world, must: 1 }); }); } // sound takes three seconds a kilometre, so count after the flash
function gun(cannon) { if (!audio()) return; var c = SFX["gun-50cal"]; if (!cannon && c) { if (D.t - (T.gun || -9) > 0.5 || D.t < T.gun) { T.gun = D.t; sfxPlay("gun-50cal", { vol: 0.42, off: rnd(0, 0.4), dur: 0.55, rate: rnd(0.95, 1.05) }); } shot("latch", 0.1, { rate: 1.9 }); return; } shot("crack", cannon ? 0.4 : 0.2, { rate: cannon ? 0.7 : 1.1, lp: 3500 }); if (cannon) shot("thump", 0.3, { rate: 1.5 }); }
function pop() { if (!audio()) return; shot("latch", 0.4, { rate: 1.5 }); shot("thump", 0.22, { rate: 1.7 }); nz(0.03, 0.5, 5200, 0.07, 0.8, "bandpass", 0.02); }
function nearRocket() { if (D.mn && D.md < 160 && D.t - D.nearT > 1.2) { D.nearT = D.t; shot("whoosh", 0.7, { rate: 1.15 }); } }

/* ---- old general-purpose sounds the games still call ---- */
function beep(f, dur, vol, type) { if (!audio()) return; tone(0, dur, f, f, (vol || 0.08) * 0.8, type || "square", (type || "square") === "square" || type === "sawtooth" ? 3400 : 0); }
function burst(dur, freq, vol, q) {
  if (!audio()) return; freq = freq || 600; if (freq === 170 && D.t === D.eat) return; // that flak burst has just been played properly
  if (freq === 240) { shot("thump", (vol || 0.1) * 1.6, { rate: rnd(1, 1.3), lp: 500, to: B.world }); return; } // a gun firing, down on the ground
  if (freq === 900 && dur === 0.7) { shot("whoosh", 0.8, { must: 1 }); return; } // near miss
  nz(0, dur, freq, vol || 0.3, q || 0.7, "bandpass", 0.004, 0, G.code || freq > 1300 ? B.ui : B.air); if (freq < 330 && vol > 0.2) shot("thump", vol * 0.5, { rate: 1.3 });
}

/* ---- warnings ---- */
function warn() { D.warn = 1; } function warnOff() { D.warn = 0; }
function samWarn(kind) { if (!audio()) return; if (kind === "radar") { tone(0, 0.12, 1040, 1040, 0.07, "square", 2600); tone(0.15, 0.12, 720, 720, 0.07, "square", 2600); tone(0.3, 0.12, 1040, 1040, 0.07, "square", 2600); tone(0.45, 0.25, 720, 720, 0.07, "square", 2600); } else for (var i = 0; i < 6; i++) tone(i * 0.1, 0.07, i % 2 ? 1500 : 1900, 0, 0.06, "square", 3000); }
function headset(P) {
  var pen = G.phase === "pen", panel = pen && G.station === 1, radar = false, i, a = X.missiles(); for (i = 0; i < a.length; i++) if (a[i].kind === "radar" && a[i].tgt === "plane") radar = true;
  if (D.warn && !pen) { if (D.t > (T.buz || 0)) { T.buz = D.t + 0.5; tone(0, 0.28, 440, 440, 0.06, "square", 1800); tone(0, 0.28, 554, 554, 0.04, "square", 1800); } } // the silo's tank pressure alarm
  var on = D.warn && pen && !P.dead, close = clamp(1 - D.md / 2500, 0, 1);
  lp("fan", "fan", U_, 1).set(on && radar ? panel ? 0.3 : 0.15 : 0, 1, panel ? 4200 : 2400, 0.03); lp("gui", "guide", U_, 1).set(on && radar ? (0.04 + close * 0.13) * (panel ? 1.4 : 1) : 0, 1 + close * 0.12, 3200, 0.05);
  if (on && !radar && D.t > (T.heat || 0)) { T.heat = D.t + 0.42 - close * 0.27; tone(0, 0.08, 1250, 1250, 0.05, "square", 3200); }
  if (pen && !P.dead && D.t - D.lastSweep > (panel ? 1.3 : 3.1) && P.pos) { D.lastSweep = D.t; var s = X.sites(), best = 9e9, sam = 0; for (i = 0; i < s.length; i++) { var d = s[i].pos.distanceTo(P.pos); if (d < best) { best = d; sam = s[i].type === "sam"; } } if (best < 9000) shot("sweep", clamp(1 - best / 9000, 0.1, 1) * (D.agl > 60 ? 1 : 0.4) * (panel ? 0.2 : 0.055), { to: B.ui, rate: sam ? 1.7 : 1 }); } // search radars painting us, louder at the panel
  if (P && P.jam && pen) { lp("jam", "bed", U_, 1).set(panel ? 0.09 : 0.035, 1.5 + Math.sin(D.t * 5) * 0.4, 2600, 0.05); } else if (L.jam) L.jam.set(0);
  lp("bell", "bell", A_, 0).set(pen && P && !P.dead && !hid("fireBtn") ? 0.24 : 0, 1, 0, 0.03);
}
function klaxon(on) { if (!on && !AC || !audio()) return; D.klax = on ? 1 : 0; if (!on && T.kl) { try { T.kl.g.gain.setTargetAtTime(0, now(), 0.04); T.kl.s.stop(now() + 0.25); tidy(T.kl.s, T.kl.g); } catch (e) {} T.kl = null; } klaxStep(); }
function klaxStep() { if (!D.klax || T.kl) { if (T.kl && T.kl.uk) to(T.kl.q, S.mute ? 0 : 0.34, 0.1); return; }
  if (X.british) { var b = need("klax"); if (!b) return; var s = AC.createBufferSource(); s.buffer = b; s.loop = true; var g = gain(0.34, B.world); s.connect(g); s.start(); T.kl = { s: s, g: g, uk: 1, q: par(g.gain, 0.34) }; }
  else { var k = sfxPlay("klaxon", { vol: 0.5, loop: true, ls: 10.6, le: 13.6 }); if (k) { T.kl = k; } } }

/* ---- the missile silo ---- */
function silo() {
  var on = D.amb ? 1 : 0; lp("vent", "vent", A_, 0).set(on ? 0.2 : 0, 1, 0, 0.6); lp("lift", "launch", A_, 1).set(D.roar ? 0.8 : 0, D.roar ? 1 : 0.8, D.roar ? 5200 : 500, D.roar ? 0.7 : 2); lp("liftc", "crackle", A_, 1).set(D.roar ? 0.4 : 0, 0.75, 6000, D.roar ? 1 : 1.5);
  if (on && Math.random() < 0.004) shot("latch", rnd(0.04, 0.1), { rate: rnd(0.5, 0.9), rev: 0.8, pan: rnd(-0.8, 0.8) }); // the building creaks on its springs
}
function clang() { if (!audio()) return; shot("clang", 0.8, { rev: 0.7, must: 1 }); shot("thump", 0.4); }
function motor(dur, f0, f1, vol) { if (!audio()) return; shot("hyd", (vol || 0.06) * 5, { dur: dur, rate: f0 / 90, rate2: f1 / 90, lp: 2200, rev: 0.4, must: 1 }); nz(0, dur, 240, (vol || 0.06) * 2.2, 1, "lowpass", 0.6); shot("latch", 0.3, { at: dur, rev: 0.5 }); }
function hiss(dur, vol) { if (audio()) nz(0, dur, 3400, (vol || 0.05) * 3.5, 0.4, "bandpass", 0.5, 2300); }
function chime() { if (!audio()) return; tone(0, 0.7, 660, 660, 0.05, "sine", 0, B.air); tone(0.38, 0.9, 523, 523, 0.05, "sine", 0, B.air); shot("pno69", 0.12, { rev: 0.6, rate: 0.75 }); shot("pno69", 0.12, { at: 0.38, rev: 0.6, rate: 0.595 }); nz(0, 0.06, 2000, 0.06, 1); }
function gens() { if (!audio()) return; for (var i = 0; i < 26; i++) shot("thump", 0.24 * Math.min(1, 0.4 + i * 0.05), { at: 0.6 * Math.log(1 + i * 0.75) + i * 0.055, rate: 1.7, rev: 0.25 }); shot("hyd", 0.12, { dur: 5, rate: 0.2, rate2: 0.55, lp: 900 }); }

/* ---- radio and interphone ---- */
var cur = null;
function key(at) { if (!audio() || S.mute) return; nz(at || 0, 0.03, 2200, 0.32, 1.2, "bandpass", 0.002, 0, B.voice); nz((at || 0) + 0.02, 0.09, 1500, 0.14, 0.5, "bandpass", 0.004, 0, B.voice); }
function squelch() { if (!AC || S.mute) return; nz(0, 0.17, 1700, 0.3, 0.4, "bandpass", 0.004, 1200, B.voice); nz(0.16, 0.025, 900, 0.24, 1.5, "bandpass", 0.002, 0, B.voice); }
function voicePlay(name, delay) { var v = sfxPlay(name, { vol: 1, at: delay || 0, dest: B.voice }); if (!v) return null; v.end = now() + (delay || 0) + SFX[name].duration; v.beg = now() + (delay || 0); SND.voice = cur = v; key(delay); v.s.addEventListener("ended", function () { if (cur === v) { SND.voice = cur = null; squelch(); } }); return v; }
function hush() { var v = cur; SND.voice = cur = null; if (v) try { v.s.stop(); } catch (e) {} }
function crewCall(name, delay) { if (X.british || S.mute || !S.voice || !AC) return false; if (!SFX[name]) { sfxLoad(name); return false; } hush(); return !!voicePlay(name, delay); }
function crewSeq(a, b, gap, delay) { if (X.british || S.mute || !S.voice || !AC) return false; if (!SFX[a]) { sfxLoad(a); sfxLoad(b); return crewCall(b, delay); } hush(); var v = voicePlay(a, delay); if (!v) return false; later((delay || 0) + SFX[a].duration + (gap || 0.4), function () { if (!cur || cur === v) crewCall(b, 0); }); return true; }
function speech(dt) { // turn everything down a little while anyone is talking
  var ss = window.speechSynthesis, t = now(), sp = ss && ss.speaking || cur && t > cur.beg - 0.1 && t < cur.end, hf = G.code && !hid("codeBox"); D.talk = sp || hf ? 1 : 0;
  to(B.duck, hf ? 0.34 : sp ? 0.52 : 1, D.talk ? 0.09 : 0.45); lp("bed", "bed", U_, 1).set(sp && !hf ? 0.03 : 0, 1, 2600, 0.05); D.hf = hf;
}

/* ---- which room are we in ---- */
function space() {
  var ph = G.phase, v = "out"; if (ph === "pen" || ph === "takeoff" || ph === "land" || ph === "refuel") v = X.cockpit() ? "in" : G.station === 0 || ph !== "pen" ? "out" : G.station === 2 && !X.british ? "tail" : "in"; if (D.force) v = D.force; D.view = v;
  var r = ph === "silo" ? "silo" : ph === "menu" || ph === "result" ? "hangar" : ph === "scramble" ? "hangar" : v !== "out" ? "cockpit" : "open", mix = { silo: 0.55, hangar: 0.35, cockpit: 0.3, open: 0.35 }[r];
  to(B.wf, v === "in" ? 1100 : v === "tail" ? 2600 : 16000, 0.12); to(B.wg, v === "in" ? 0.62 : v === "tail" ? 0.8 : 1, 0.12);
  if (B.conv) { if (D.room !== r) { to(B.rv, 0, 0.05); var b = need("ir_" + r); if (b && (D.roomT = (D.roomT || 0) + 1) > 4) { try { B.conv.buffer = b; } catch (e) {} D.room = r; D.roomT = 0; } } else to(B.rv, mix, 0.2); }
}
function listen(P, dt) { // the bomber as heard from the camera
  var b = X.bomber(), c = X.camera(); if (!b || !P || !P.pos || D.view !== "out") { D.dist = 60; D.dop = 1; D.lastD = null; return; }
  var x = c.position.x - P.pos.x, y = c.position.y - P.pos.y, z = c.position.z - P.pos.z, d = Math.sqrt(x * x + y * y + z * z) || 1, e = b.matrixWorld.elements; D.asp = clamp(-(x * e[8] + y * e[9] + z * e[10]) / d, -1, 1);
  var vr = D.lastD == null ? 0 : (d - D.lastD) / Math.max(0.02, dt); if (Math.abs(vr) > 500) vr = 0; D.lastD = d; D.dist = d; D.dop += (clamp(343 / (343 + clamp(vr, -150, 500)), 0.6, 1.6) - D.dop) * 0.3;
}

/* ================= the music =================
   Two original themes. Alert Force: an open, rising tune in D. V-Force: a folk-like
   tune in G with a flattened seventh, three beats to the bar. The tense pieces are
   made from the same notes in the minor, so it all belongs together. */
var UK = X.british, KEY = UK ? 43 : 38;                          // G2 or D2
var TH = UK ? { bar: 12, n: [[0, 2], [2, 1], [4, 2], [7, 1], [5, 1], [4, 1], [2, 1], [0, 3], [-2, 2], [0, 1], [2, 3], [-5, 1], [0, 1], [2, 1], [4, 2], [2, 1], [0, 3], [null, 3]], c: ["I", "vi", "IV", "vi", "VII", "v", "I", "IV", "I", "I"] }
            : { bar: 16, n: [[0, 2], [7, 2], [5, 1.5], [4, 0.5], [2, 2], [-3, 2], [4, 2], [2, 4], [0, 2], [7, 1], [11, 1], [9, 3], [7, 1], [5, 1], [2, 1], [4, 2], [0, 4]], c: ["I", "ii", "vi", "V", "I", "IV", "ii", "I"] };
(function () { var t = 0; TH.at = {}; TH.n.forEach(function (n) { if (n[0] !== null) TH.at[Math.round(t * 4)] = n; t += n[1]; }); TH.len = Math.round(t * 4); })();
var CD = { I: [0, 7, 16, 19], ii: [2, 9, 17, 21], IV: [5, 12, 16, 21], vi: [-3, 4, 12, 16], V: [-5, 7, 14, 19], v: [-5, 2, 10, 14], VII: [-2, 5, 14, 17], II: [0, 9, 14, 18], i: [0, 7, 15, 19], bVI: [-4, 3, 12, 15], bII: [1, 8, 13, 17], iv: [5, 12, 15, 20], sus: [0, 7, 12, 14], five: [0, 7, 12, 19] };
var INS = { str: { z: [38, 50, 62, 74], n: "str", loop: 1, a: 0.5, r: 0.9, g: 0.27 }, horn: { z: [57], n: "horn", loop: 1, a: 0.14, r: 0.4, g: 0.24, one: 1 }, pno: { z: [43, 57, 69, 81], n: "pno", g: 0.34 }, timp: { z: [38], n: "timp", g: 0.27, one: 1 }, pulse: { z: [38], n: "pulse", g: 0.36, one: 1 } };
function note(c, ins, m, t, dur, vel, o) {
  var I = INS[ins], z = I.z[0], i; for (i = 1; i < I.z.length; i++) if (Math.abs(I.z[i] - m) < Math.abs(z - m)) z = I.z[i]; var b = need(I.one ? I.n : I.n + z); if (!b || vel < 0.02 || c.k > (HI ? 30 : 18)) return; o = o || {};
  var s = AC.createBufferSource(), g = AC.createGain(), v = vel * I.g; s.buffer = b; s.playbackRate.value = Math.pow(2, (m - z) / 12); s.connect(g); g.connect(ins === "str" ? c.f : c.g);
  if (I.loop) { var a = o.a || I.a, r = o.r || I.r; s.loop = true; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(v, t, a / 2.5); g.gain.setTargetAtTime(0, t + dur, r / 2.5); s.start(t, Math.random() * b.duration * 0.9); s.stop(t + dur + r * 2.4); } else { g.gain.value = v; s.start(t); }
  c.k++; s.addEventListener("ended", function () { c.k--; g.disconnect(); });
}
function hit(c, name, t, vel, rate) { var b = need(name); if (!b || vel < 0.02) return; var s = AC.createBufferSource(), g = gain(vel, c.g); s.buffer = b; s.playbackRate.value = rate || 1; s.connect(g); s.start(t); c.k++; s.addEventListener("ended", function () { c.k--; g.disconnect(); }); }
function chord(c, name, t, dur, vel, up, o) { CD[name].forEach(function (n, i) { note(c, "str", KEY + n + (up || 0), t, dur, vel * (i ? 0.8 : 1), o); }); }
function theme(c, i, t, ins, up, vel, len) { var n = TH.at[i % TH.len]; if (n) note(c, ins, KEY + up + n[0], t, n[1] * c.st * 4 * (len || 0.92), vel); }
var CUES = { // each is called once every sixteenth note: i is the count, t the time to play at, x how tense things are (0 to 1)
  menu: { bpm: 58, v: 0.9, cut: 2300, f: function (c, i, t) { var b = TH.bar, k = Math.floor(i / b), all = TH.c.length, pass = Math.floor(k / all); if (i % b === 0) { chord(c, TH.c[k % all], t, c.st * b * 0.97, 0.5, 12, { a: 1.6, r: 1.6 }); note(c, "str", KEY + CD[TH.c[k % all]][0], t, c.st * b, 0.5, { a: 1.2, r: 1.4 }); } if (pass % 3 === 1) theme(c, i, t, "pno", 36, 0.5); if (pass % 3 === 2) theme(c, i, t, "horn", 24, 0.42); } },
  scramble: { bpm: 126, v: 0.9, cut: 2000, f: function (c, i, t, x) { // low strings, urgent but held down
      var s = i % 16, b = Math.floor(i / 16), up = [0, 0, 1, 0][Math.floor(b / 4) % 4], P1 = [0, null, 0, 3, null, 0, 1, null, 0, null, 0, 3, null, 5, 3, 1][s]; if (P1 != null) note(c, "str", KEY + P1 + up + 12, t, c.st * 0.55, 0.62 + (s % 8 ? 0 : 0.3), { a: 0.03, r: 0.1 }); if (s === 0) { note(c, "timp", KEY + up, t, 1, 0.6); note(c, "str", KEY + up, t, c.st * 15, 0.4, { a: 0.3, r: 0.3 }); } if (s === 10) note(c, "timp", KEY + up, t, 1, 0.32); if (s % 4 === 2) hit(c, "snare", t, 0.05 + x * 0.05);
      if (b % 4 === 2 && s === 0) { note(c, "horn", KEY + 24 + up, t, c.st * 14, 0.42); note(c, "horn", KEY + 31 + up, t + c.st * 8, c.st * 7, 0.42); } if (b % 4 === 3 && s === 0) note(c, "horn", KEY + 27 + up, t, c.st * 12, 0.4); if (b > 3 && s === 0) note(c, "str", KEY + 36 + up + (b % 2 ? 1 : 0), t, c.st * 15, 0.16 + x * 0.2, { a: 1, r: 0.5 }); } },
  takeoff: { bpm: 104, v: 0.95, cut: 2400, f: function (c, i, t, x) { var s = i % 16, b = Math.floor(i / 16), up = !X.plane() || X.plane().ground; if (up) { if (s % 2 === 0) note(c, "str", KEY + (s % 8 === 6 ? 19 : 12), t, c.st * 1.2, 0.35 + x * 0.45, { a: 0.03, r: 0.12 }); if (s === 0) { chord(c, "sus", t, c.st * 15.5, 0.25 + x * 0.4, 12, { a: 0.8, r: 0.5 }); note(c, "timp", KEY, t, 1, 0.35 + x * 0.4); } if (s === 8 && x > 0.5) note(c, "timp", KEY, t, 1, 0.4); c.b0 = i + 16 - s; }
      else { var j = i - (c.b0 || 0); if (j < 0) return; var k = Math.floor(j / TH.bar); if (j % TH.bar === 0) { chord(c, TH.c[k % TH.c.length], t, c.st * TH.bar * 0.98, 0.7, 12, { a: 0.35, r: 0.8 }); note(c, "timp", KEY, t, 1, 0.4); note(c, "str", KEY + CD[TH.c[k % TH.c.length]][0], t, c.st * TH.bar, 0.7, { a: 0.2 }); } theme(c, j, t, "horn", 24, 0.62); } } },
  sky: { bpm: 50, v: 0.9, cut: 2600, f: function (c, i, t) { // wide open: long chords high above the clouds
      var Pg = ["I", "II", "vi", "IV", "I", "II", "IV", "V"], s = i % 32, k = Math.floor(i / 32); if (s === 0) { chord(c, Pg[k % 8], t, c.st * 31, 0.5, 24, { a: 3, r: 3 }); note(c, "str", KEY + CD[Pg[k % 8]][0] + 12, t, c.st * 31, 0.45, { a: 2, r: 2.5 }); } var m = [null, 0, null, 7, null, null, 14, null][Math.floor(s / 4)]; if (s % 4 === 0 && m != null && k % 2) note(c, "pno", KEY + 48 + m, t, 1, 0.24); if (k % 4 === 2 && s === 0) note(c, "horn", KEY + 24, t, c.st * 11, 0.34, { a: 0.5 }); if (k % 4 === 2 && s === 12) note(c, "horn", KEY + 31, t, c.st * 18, 0.36, { a: 0.4, r: 1.5 }); } },
  pen: { bpm: 100, v: 1, cut: 750, f: function (c, i, t, x) { // the pulse: a heartbeat that fills out as the danger grows
      var s = i % 16, b = Math.floor(i / 16), ch = ["i", "i", "bVI", "i", "i", "bII", "iv", "i"][Math.floor(b / 2) % 8], r = CD[ch][0]; if (s === 0 || s === 3) note(c, "pulse", KEY, t, 1, (s ? 0.42 : 0.62) + x * 0.35); if (x > 0.25 && (s === 8 || s === 11)) note(c, "pulse", KEY, t, 1, 0.2 + x * 0.5);
      if (s === 0 && b % 2 === 0) { chord(c, ch, t, c.st * 31, 0.34 + x * 0.2, 0, { a: 1.6, r: 1.4 }); } if (x > 0.22) { var o = [0, null, 7, null, 8, null, 7, 3, 0, null, 7, null, 2, null, 3, null][s]; if (x > 0.6 && o == null) o = 0; if (o != null) note(c, "str", KEY + 12 + (r > 6 ? 0 : 0) + o, t, c.st * 0.5, clamp((x - 0.15) * 1.1, 0, 0.8) * (s % 4 ? 0.75 : 1), { a: 0.02, r: 0.09 }); }
      if (x > 0.5) { if (s === 0 || (s === 6 && b % 2) || (s === 12 && x > 0.75)) note(c, "timp", KEY, t, 1, x * 0.7); if (s % 4 === 2) hit(c, "snare", t, (x - 0.4) * 0.16); } if (x > 0.65 && s === 0) note(c, "str", KEY + 36 + (b % 2 ? 1 : 0), t, c.st * 15.5, (x - 0.5) * 0.8, { a: 0.5, r: 0.3 }); if (x > 0.8 && s === 0 && b % 4 === 0) { note(c, "horn", KEY + 12, t, c.st * 10, 0.6); note(c, "horn", KEY + 18, t + c.st * 10, c.st * 5, 0.6); } } },
  after: { bpm: 46, v: 1, cut: 1300, f: function (c, i, t) { var s = i % 32, k = Math.floor(i / 32); if (k < 1 && i < 24) return; if (s === 0) chord(c, ["five", "bVI", "iv", "i"][k % 4], t, c.st * 30, 0.42, 0, { a: 3, r: 2.5 }); var m = { 8: 24, 14: 27, 18: 26, 22: 19 }[s]; if (m != null && k % 2) note(c, "horn", KEY + m, t, c.st * 4.5, 0.32, { a: 0.4, r: 0.9 }); } }, // after the flash: almost nothing
  home: { bpm: 70, v: 0.95, cut: 2600, f: function (c, i, t) { var b = TH.bar, k = Math.floor(i / b), q = TH.c[k % TH.c.length], pass = Math.floor(k / TH.c.length); if (i % b === 0) { chord(c, q, t, c.st * b * 0.98, 0.5, 12, { a: 0.9, r: 1.3 }); note(c, "str", KEY + CD[q][0], t, c.st * b, 0.55, { a: 0.6 }); } theme(c, i, t, pass % 2 ? "str" : "horn", 24, pass % 2 ? 0.7 : 0.5); var ar = CD[q][[0, 1, 2, 3, 2, 1][Math.floor(i / 2) % 6]]; if (i % 2 === 0) note(c, "pno", KEY + 24 + ar, t, 1, 0.13); } },
  won: { bpm: 60, v: 0.95, cut: 2000, f: function (c, i, t) { var b = TH.bar, k = Math.floor(i / b), q = TH.c[k % TH.c.length]; if (k >= TH.c.length * 2) return; if (i % b === 0) { chord(c, q, t, c.st * b, 0.28, 12, { a: 1.5, r: 1.8 }); note(c, "pno", KEY + 12 + CD[q][0], t, 1, 0.34); } if (i % b === b / 2) note(c, "pno", KEY + 12 + CD[q][1], t, 1, 0.2); theme(c, i, t, "pno", 36, 0.5); } },
  lost: { bpm: 52, v: 0.95, cut: 1500, f: function (c, i, t) { var s = i % 32, k = Math.floor(i / 32), q = ["i", "bVI", "iv", "sus"][k % 4]; if (k >= 8) return; if (s === 0) { chord(c, q, t, c.st * 31, 0.3, 12, { a: 2, r: 2 }); note(c, "pno", KEY + 12 + CD[q][0], t, 1, 0.35); } var m = { 4: 36, 10: 43, 14: 41, 18: 39, 24: 38 }[s]; if (m != null && k % 2 === 0) note(c, "pno", KEY + m, t, 1, 0.36); } },
  silo: { bpm: 60, v: 0.9, cut: 900, f: function (c, i, t, x) { var s = i % 32, k = Math.floor(i / 32); if (i % 4 === 0) hit(c, "tick", t, i % 8 ? 0.05 : 0.08, i % 8 ? 0.94 : 1); if (s === 0) chord(c, ["i", "five", "bVI", "sus"][k % 4], t, c.st * 31, 0.36, 0, { a: 3, r: 2 }); var m = [[6, 39], [12, 38], [20, 31]]; m.forEach(function (n) { if (n[0] === s && k % 2) note(c, "pno", KEY + n[1], t, 1, 0.24); }); if (x > 0.3 && i % 4 === 0) note(c, "pulse", KEY, t, 1, x * 0.6); } },
  code: { bpm: 60, v: 0.45, cut: 380, f: function (c, i, t) { if (i % 32 === 0) chord(c, "five", t, c.st * 32, 0.4, 0, { a: 3, r: 3 }); } }
};
var cue = null, dying = [];
function pick(P) {
  var ph = G.phase; if (SND.war) return "silo"; if (ph === "result") return D.won ? "won" : "lost"; if (G.code && !hid("codeBox")) return "code";
  if (ph === "menu") return "menu"; if (ph === "scramble" || ph === "takeoff") return ph; if (ph === "refuel") return "sky"; if (ph === "land") return "home"; if (ph === "silo") return "silo"; if (ph === "siloTop") return D.flown ? "after" : "silo";
  if (ph === "pen") return G.flash && G.flash.t < 45 ? "after" : "pen"; return null;
}
function danger(dt, P) {
  var x = 0, ph = G.phase; if (ph === "pen" && P) { x = 0.08 + D.low * 0.12 + (D.mn ? 0.42 + 0.12 * (D.mn - 1) + 0.15 * clamp(1 - D.md / 1500, 0, 1) : 0) + Math.min(2, D.fn) * 0.2 + (D.t - D.flakT < 3.5 ? 0.22 : 0) + (P.hp < P.hpMax * 0.4 ? 0.15 : 0) + (G.wpi === 3 && !G.released ? 0.16 : 0) + (hid("fireBtn") ? 0 : 0.2); } else if (ph === "takeoff" && P) x = clamp(P.speed / 75, 0, 1); else if (ph === "scramble") x = clamp(G.t / 45, 0, 1); else if (ph === "siloTop") x = 0.7; else if (ph === "silo") x = D.klax ? 0.7 : 0;
  x = clamp(x, 0, 1); D.danger += (x - D.danger) * Math.min(1, dt * (x > D.danger ? 1.1 : 0.16)); return D.danger;
}
function drop(c, tc) { c.g.gain.cancelScheduledValues(now()); c.g.gain.setTargetAtTime(0, now(), tc); dying.push([c, D.t + tc * 7 + 4]); }
function music(P) {
  for (var i = dying.length - 1; i >= 0; i--) if (D.t > dying[i][1]) { dying[i][0].f.disconnect(); dying[i][0].g.disconnect(); dying.splice(i, 1); }
  var on = S.music !== 0 && !S.mute; to(B.mus, on ? D.talk ? 0.3 : 0.58 : 0, D.talk ? 0.15 : 0.6);
  var n = on ? pick(P) : null; if (cue && cue.n !== n) { drop(cue, n === "after" ? 0.12 : n === null ? 0.3 : 0.9); cue = null; }
  if (!n) return; var C = CUES[n]; if (!cue) { if (!BUF.str38 || !BUF.str50) return; cue = { n: n, g: gain(C.v, B.musicG), i: 0, st: 15 / C.bpm, t: now() + (n === "menu" || n === "scramble" || n === "takeoff" ? 0.3 : 1.2), k: 0 }; cue.f = bq("lowpass", C.cut, 0.4, cue.g); cue.fq = par(cue.f.frequency, C.cut); }
  to(cue.fq, C.cut * (1 + D.danger * (n === "pen" ? 4 : 1)), 0.6); if (cue.t < now() - 0.3) { cue.t = now() + 0.05; } // after a stall, carry on rather than rush to catch up
  while (cue.t < now() + 0.32) { C.f(cue, cue.i, cue.t, D.danger); cue.i++; cue.t += cue.st; }
}

/* ================= once a frame ================= */
function step(dt) {
  if (!AC) return; D.t += dt; D.acc += dt; if (Q.length) for (var i = Q.length - 1; i >= 0; i--) if (Q[i].t <= D.t) { var q = Q.splice(i, 1)[0]; q.f(); }
  if (D.acc < 0.045) return; if (AC.state !== "running") { if (D.acc > 0.6) { D.acc = 0; wake(); } return; } dt = D.dt = D.acc; D.acc = 0; var P = X.plane();
  if (D.ph !== G.phase) { D.ph = G.phase; if (G.phase === "menu" || G.phase === "result") { Q = []; if (P) D.won = !P.dead && !X.failed(); } if (G.phase === "menu") { D.eng = false; D.rpm = Math.min(D.rpm, 0.1); preload(); } if (G.phase === "pen" || G.phase === "land" || G.phase === "takeoff") late(); D.hp = null; if (G.phase === "siloTop") ["launch", "clang", "crackle", "boomL", "rollL", "vent"].forEach(need); if (G.phase === "silo") D.flown = 0; if (G.phase === "silo") ["vent", "clang", "ir_silo", "launch"].forEach(need); }
  space(); speech(dt); listen(P, dt); engines(dt, P); airframe(dt, P); traffic(P); nearRocket(); headset(P); klaxStep(); silo(); danger(dt, P); music(P);
}
function bind(W) { // the shared world draws the shells and the explosions; listen in, so each one sounds where it is seen
  G = X.G; var f = W.flak, e = W.explode; W.flak = function (p) { flak(p); return f.apply(W, arguments); }; W.explode = function (p, big) { explodeAt(p, big); return e.apply(W, arguments); };
}
SND = { SFX: SFX, B: B, D: D, voice: null, war: false, audio: audio, get ctx() { return AC; }, get ui() { return B.ui; }, wake: wake, mute: mute, step: step, bind: bind, noise: function () { return noise(); }, sfxLoad: sfxLoad, sfxPlay: sfxPlay, crewCall: crewCall, crewSeq: crewSeq, hush: hush, key: key, squelch: squelch,
  engineStart: engineStart, engineSet: engineSet, engineStop: engineStop, klaxon: klaxon, beep: beep, burst: burst, boom: boom, rumble: rumble, thunder: thunder, doors: doorsS, gear: gear, flaps: flaps, release: release, latch: boomLatch, samWarn: samWarn, gun: gun, pop: pop, warn: warn, warnOff: warnOff, cartStart: cartStart,
  ambOn: function () { if (audio()) D.amb = 1; }, ambOff: function () { D.amb = 0; }, roar: function (on) { if ((on || AC) && audio()) { D.roar = on ? 1 : 0; if (on) D.flown = 1; } }, chime: chime, gens: gens, clang: clang, motor: motor, hiss: hiss,
  play: shot, tone: tone, noiseShot: nz, need: need, pending: function () { return jobs.length; }, stats: function () { var n = 0, k; for (k in L) if (L[k].s) n++; return { loops: n, em: EM.filter(function (e) { return e.o; }).length, shots: AC ? room4() : 0, dop: EM.filter(function (e) { return e.o; }).map(function (e) { return +e.k.toFixed(2); }), cue: cue && cue.n, notes: cue ? cue.k : 0, dying: dying.length, danger: +D.danger.toFixed(2), rpm: +D.rpm.toFixed(2), view: D.view, room: D.room, buf: Object.keys(BUF).length }; } };
return SND;
};
window.BomberSound.lib = lib;
})();
