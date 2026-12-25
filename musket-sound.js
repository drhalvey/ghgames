/* Sounds for the musket battle games: muskets, cannon, drums, fifes, pipes, cheers and spoken orders.
   All made in the browser, no sound files. Nobody screams: these games are for children too. */
(function (root) {
"use strict";
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, vrnd = (a, b) => a + Math.random() * (b - a), vpick = a => a[Math.floor(Math.random() * a.length)];
const COARSE = matchMedia("(pointer:coarse)").matches; let quiet = false; const muted = () => quiet;
try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {} // iPhone/iPad: play even with the silent switch on
let AC = null, NB = null, MASTER = null;
try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {} // iPhone/iPad: play even with the silent switch on
function audio() {
  if (muted()) return null;
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      const len = AC.sampleRate * 2; NB = AC.createBuffer(1, len, AC.sampleRate);
      const ch = NB.getChannelData(0); for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      const comp = AC.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.25;
      MASTER = AC.createGain(); MASTER.gain.value = 1.15; MASTER.connect(comp); comp.connect(AC.destination);
    } catch (e) { return null; }
  }
  if (AC.state === "suspended") AC.resume();
  return AC;
}
function out(a, pan) { // where a sound plugs in; pan -1 left .. 1 right
  if (pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(MASTER); return p; }
  return MASTER;
}
function noise(dur, freq, type, vol, q, when, pan) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + (when || 0), src = a.createBufferSource(); src.buffer = NB;
  const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(out(a, pan)); src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.05);
}
function tone(freq, dur, type, vol, when, endFreq, pan) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain();
  o.type = type || "sine"; o.frequency.setValueAtTime(freq, t); if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out(a, pan)); o.start(t); o.stop(t + dur + 0.05);
}
// voices made from a buzzing voice box shaped into vowels by two mouth filters (no screams: this is for children)
const VOWEL = { a: [760, 1220], o: [500, 900], u: [340, 820], e: [540, 1750], i: [300, 2250], ay: [620, 1650], r: [460, 1300], w: [320, 700] };
let voiceBudget = 0;
setInterval(() => { voiceBudget = Math.max(0, voiceBudget - 14); }, 1000);
function voice(f0, syl, vol, delay, pan) {
  const a = audio(); if (!a || vol <= 0.002 || voiceBudget > 44) return; voiceBudget++;
  const t0 = a.currentTime + (delay || 0); let t = t0;
  const o = a.createOscillator(); o.type = "sawtooth"; o.frequency.value = f0;
  const vib = a.createOscillator(), vg = a.createGain(); vib.frequency.value = vrnd(4.5, 7.5); vg.gain.value = f0 * 0.035; vib.connect(vg); vg.connect(o.frequency);
  const f1 = a.createBiquadFilter(), f2 = a.createBiquadFilter(), g2 = a.createGain(), g = a.createGain();
  f1.type = f2.type = "bandpass"; f1.Q.value = 5; f2.Q.value = 7; g2.gain.value = 0.55;
  o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g2); g2.connect(g); g.connect(out(a, pan));
  g.gain.setValueAtTime(0.0001, t0);
  for (const [v, d, pm] of syl) {
    const F = VOWEL[v]; f1.frequency.setTargetAtTime(F[0], t, 0.025); f2.frequency.setTargetAtTime(F[1], t, 0.025);
    o.frequency.setTargetAtTime(f0 * pm, t, 0.05);
    if (v === "r") { for (let k = 0; k < d; k += 0.04) { g.gain.setTargetAtTime(vol * 0.9, t + k, 0.006); g.gain.setTargetAtTime(vol * 0.3, t + k + 0.02, 0.006); } }
    else g.gain.setTargetAtTime(vol, t, 0.03);
    t += d;
  }
  g.gain.setTargetAtTime(0.0001, t - 0.05, 0.08);
  o.start(t0); vib.start(t0); o.stop(t + 0.6); vib.stop(t + 0.6);
}
// a man hit: a short "oof", not a scream
let screamBudget = 0;
function grunt(vol, pan, when) {
  if (screamBudget > 6) return; screamBudget++;
  voice(vrnd(95, 150), [["u", 0.06, 1.1], ["o", vrnd(0.08, 0.16), 0.8]], vol, when, pan);
  noise(0.12, 600, "lowpass", vol * 0.5, 1, when, pan);
}
// crowds: British "Huzzah! Huzzah!", French "Vive le Roi!", and the Irish Brigade's roar
function crowd(side, vol, when, pan) {
  const n = COARSE ? 8 : 12, w = when || 0; pan = pan || 0;
  if (side === "f") {
    for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const d = w + r * 1.25 + vrnd(0, 0.22), f = vrnd(115, 190), p = clamp(pan + vrnd(-0.5, 0.5), -1, 1);
      voice(f, [["i", 0.16, 1.15], ["w", 0.05, 1.1], ["e", 0.1, 1.05], ["u", 0.08, 1], ["r", 0.06, 1.1], ["w", 0.07, 1.25], ["a", vrnd(0.5, 0.75), 1.4]], 0.12 * vol, d, p); }
  } else {
    for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const d = w + r * 1.0 + vrnd(0, 0.2), f = vrnd(110, 185), p = clamp(pan + vrnd(-0.5, 0.5), -1, 1);
      voice(f, [["u", 0.14, 1], ["a", 0.06, 1.05], ["a", vrnd(0.45, 0.7), 1.38], ["a", 0.15, 1.1]], 0.12 * vol, d, p); }
  }
  noise(1.6, 800, "bandpass", 0.06 * vol, 1.2, w, pan);
}
// the men shouting as they go in with the bayonet, in the browser's English or French voice (never over an order)
const SHOUTS = {
  b: ["Charge!", "Come on, lads!", "At them!", "Forward, the Guards!", "Huzzah!", "Steady, and in!", "God save the King!"],
  f: ["En avant!", "À la baïonnette!", "Vive le Roi!", "Chargez!", "Allons, mes enfants!", "Tue! Tue!"],
  gd: ["Claymore!", "Charge, lads!", "Forward, the clans!", "For the Prince!", "Come on!"],
  irish: ["Remember Limerick!", "Forward, the Brigade!", "Charge, boys!", "At them, lads!"]
};
function chargeShout(key, vol) {
  if (muted() || !window.speechSynthesis || speechSynthesis.speaking || speechSynthesis.pending) return;
  say(vpick(SHOUTS[key]), { fr: key === "f", cut: false, rate: vrnd(1.15, 1.35), pitch: vrnd(0.55, 1.0) });
}
// a crowd of soldiers cheering "huz-ZAH!"
function huzzah(vol, when) {
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + (when || 0);
  for (let i = 0; i < 14; i++) {
    const t = t0 + vrnd(0, 0.12), f = vrnd(120, 230), o = a.createOscillator(), g = a.createGain(), bp = a.createBiquadFilter();
    o.type = "sawtooth"; bp.type = "bandpass"; bp.Q.value = 3;
    o.frequency.setValueAtTime(f, t); o.frequency.setValueAtTime(f * 1.25, t + 0.2); o.frequency.linearRampToValueAtTime(f * 1.45, t + 0.45); o.frequency.exponentialRampToValueAtTime(f * 1.0, t + 1.1);
    bp.frequency.setValueAtTime(450, t); bp.frequency.setValueAtTime(800, t + 0.2);
    const v = vol / 6;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.6, t + 0.03); g.gain.exponentialRampToValueAtTime(v * 0.2, t + 0.17);
    g.gain.exponentialRampToValueAtTime(v, t + 0.26); g.gain.setValueAtTime(v, t + 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
    o.connect(bp); bp.connect(g); g.connect(out(a, vrnd(-0.8, 0.8))); o.start(t); o.stop(t + 1.2);
  }
  noise(1.1, 900, "bandpass", vol * 0.35, 0.6, (when || 0) + 0.2);
}
// Highland pipes: drones plus a short charging tune on the chanter
function pipes(when, vol) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + (when || 0), len = 4.2, pan = 0;
  const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400; lp.connect(out(a, pan));
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * (vol || 1), t + 0.2); g.gain.setValueAtTime(0.09 * (vol || 1), t + len - 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(lp);
  for (const f of [110, 110.4, 220]) { const o = a.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + len + 0.05); }
  const ch = a.createOscillator(); ch.type = "square"; const cg = a.createGain(); cg.gain.value = 0.55; ch.connect(cg); cg.connect(g);
  const N = { G: 392, A: 440, B: 494, C: 554, D: 587, E: 659, F: 740, g: 784, a: 880 };
  const tune = "A-.4 g-.06 A-.3 B-.3 C-.4 g-.06 E-.5 D-.3 C-.3 B-.4 g-.06 A-.7 a-.25 g-.25 E-.6".split(" ");
  let tt = t + 0.25; for (const n of tune) { const [k, d] = n.split("-"); ch.frequency.setValueAtTime(N[k], tt); tt += +d; }
  ch.start(t); ch.stop(t + len);
}
// fifes and drums of the British line playing a quick march at dawn
function fife(when) {
  const N = { D: 587, E: 659, F: 740, G: 784, A: 880, B: 988, c: 1047, d: 1175, e: 1319 };
  const tune = "D-.5 G-.5 G-.25 A-.25 B-.5 G-.5 A-.5 F-.5 D-1 G-.5 B-.5 d-.75 c-.25 B-.5 A-.5 G-1 B-.5 c-.5 d-.5 B-.5 A-.5 G-.5 F-.5 D-.5 G-.5 B-.5 A-.5 F-.5 G-1.5";
  let t = when || 0;
  for (const n of tune.split(" ")) {
    const [k, d] = n.split("-"), dur = +d * 0.3;
    tone(N[k], dur * 0.92, "triangle", 0.05, t, 0, -0.2); tone(N[k] * 2, dur * 0.85, "sine", 0.014, t, 0, 0.2); t += dur;
  }
  const beats = Math.round((t - (when || 0)) / 0.15);
  for (let i = 0; i < beats; i++) if ([1, 0, 1, 1, 1, 0, 1, 0][i % 8]) sfx.drum(i % 8 === 0, 0.5, (when || 0) + i * 0.15);
}
// French cavalry trumpet call
function trumpet(when, pan) {
  let t = when || 0;
  for (const [f, d] of [[523, 0.13], [659, 0.13], [784, 0.13], [1047, 0.5], [784, 0.13], [1047, 0.6]]) { tone(f, d, "square", 0.045, t, 0, pan); tone(f * 2, d, "sine", 0.018, t, 0, pan); t += d * 0.95; }
}
function hoof(vol, pan) { noise(0.08, 150, "lowpass", vol, 1, 0, pan); tone(vrnd(60, 80), 0.07, "sine", vol * 0.5, 0, 40, pan); }
function whinny(pan) {
  const a = audio(); if (!a) return;
  const t = a.currentTime, o = a.createOscillator(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain(), bp = a.createBiquadFilter();
  o.type = "sawtooth"; o.frequency.setValueAtTime(820, t); o.frequency.exponentialRampToValueAtTime(1250, t + 0.18); o.frequency.exponentialRampToValueAtTime(480, t + 1);
  lfo.frequency.value = 13; lg.gain.value = 90; lfo.connect(lg); lg.connect(o.frequency);
  bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 2;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
  o.connect(bp); bp.connect(g); g.connect(out(a, pan)); o.start(t); lfo.start(t); o.stop(t + 1.1); lfo.stop(t + 1.1);
}
// a low wind over the plain for the whole battle
let AMB = null;
function ambience(on) {
  if (!on) { if (AMB) { try { AMB.g.gain.setTargetAtTime(0.0001, AC.currentTime, 0.4); AMB.s.stop(AC.currentTime + 2); } catch (e) {} AMB = null; } return; }
  const a = audio(); if (!a || AMB) return;
  try {
    const s = a.createBufferSource(); s.buffer = NB; s.loop = true;
    const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420;
    const g = a.createGain(); g.gain.value = 0.0001; g.gain.setTargetAtTime(on === 2 ? 0.1 : 0.04, a.currentTime, 1.2);
    s.connect(f); f.connect(g); g.connect(MASTER); s.start(); AMB = { s, g };
  } catch (e) {}
}
// officers shouting orders: the browser's own voice, the most British one it has
const VOICES = { en: null, fr: null };
function findVoices() {
  if (!window.speechSynthesis) return;
  const vs = speechSynthesis.getVoices(); if (!vs.length) return;
  const byName = (names, lang) => { for (const n of names) { const v = vs.find(v => v.name.indexOf(n) === 0 && v.lang.replace("_", "-").indexOf(lang) === 0); if (v) return v; } return vs.find(v => v.lang.replace("_", "-").indexOf(lang) === 0) || null; };
  VOICES.en = byName(["Daniel", "Arthur", "Oliver", "Google UK English Male", "Microsoft George", "Microsoft Ryan", "Malcolm", "Fred"], "en-GB") || byName([], "en");
  VOICES.fr = byName(["Thomas", "Google français", "Microsoft Paul", "Microsoft Henri"], "fr");
}
if (window.speechSynthesis) { findVoices(); speechSynthesis.onvoiceschanged = findVoices; }
function say(text, o) {
  o = o || {};
  if (muted() || !window.speechSynthesis) return;
  try {
    if (!VOICES.en) findVoices();
    if (o.cut !== false) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = o.fr ? VOICES.fr : VOICES.en; if (v) u.voice = v;
    u.lang = o.fr ? "fr-FR" : "en-GB"; u.rate = o.rate || 1.15; u.pitch = o.pitch || 0.75; u.volume = 1;
    speechSynthesis.speak(u);
  } catch (e) {}
}
const sfx = {
  volley(n) { // a crashing volley: hundreds of muskets crackling into one roar
    noise(0.6 + 0.14 * n, 650, "lowpass", Math.min(1, 0.3 + 0.14 * n));
    tone(70, 0.5, "sine", Math.min(0.7, 0.2 + 0.1 * n), 0, 38);
    noise(0.25, 2600, "bandpass", Math.min(0.55, 0.14 + 0.07 * n), 0.7);
    for (let i = 0; i < 6 + n * 3; i++) noise(vrnd(0.08, 0.18), vrnd(1200, 3200), "bandpass", vrnd(0.08, 0.18), 1.2, vrnd(0, 0.06 + 0.04 * n), vrnd(-0.9, 0.9));
  },
  pop(v, pan) { noise(0.25, 2000, "bandpass", v || 0.07, 0.9, 0, pan); noise(0.12, 500, "lowpass", (v || 0.07) * 0.8, 1, 0, pan); },
  boom(pan, near) { // a cannon going off
    tone(near ? 75 : 55, near ? 0.9 : 1.2, "sine", near ? 0.85 : 0.6, 0, 28, pan);
    noise(near ? 1.0 : 1.5, near ? 260 : 160, "lowpass", near ? 0.8 : 0.55, 1, 0, pan);
    noise(0.15, 1500, "bandpass", near ? 0.35 : 0.12, 0.8, 0, pan);
  },
  whistle(dur, pan) { tone(1400, dur, "sine", 0.05, 0.1, 380, pan); },
  thud(pan) { tone(90, 0.4, "sine", 0.6, 0, 35, pan); noise(0.45, 220, "lowpass", 0.5, 1, 0, pan); noise(0.3, 1200, "bandpass", 0.18, 0.7, 0.02, pan); },
  drum(acc, v, when) { noise(acc ? 0.16 : 0.1, acc ? 260 : 420, "lowpass", (acc ? 0.32 : 0.16) * v, 1, when); tone(acc ? 110 : 150, 0.12, "sine", 0.12 * v, when, 70); },
  cheer() { crowd("b", 0.8); },
  cock() { for (let i = 0; i < 18; i++) { const w = vrnd(0, 0.45), p = vrnd(-0.9, 0.9); noise(0.03, 3200, "highpass", 0.12, 0.8, w, p); tone(vrnd(1500, 2200), 0.04, "square", 0.02, w, 0, p); } },
  roar(n, pan) { // the men yell as they bring their muskets down, with the clatter of wood and steel
    const a = audio(); if (!a) return;
    const t0 = a.currentTime, voices = 8 + Math.min(16, n * 3);
    for (let i = 0; i < voices; i++) {
      const t = t0 + vrnd(0.05, 0.22), f = vrnd(110, 210), o = a.createOscillator(), g = a.createGain(), bp = a.createBiquadFilter();
      o.type = "sawtooth"; bp.type = "bandpass"; bp.Q.value = 2.5; bp.frequency.value = vrnd(650, 950);
      o.frequency.setValueAtTime(f * 0.9, t); o.frequency.linearRampToValueAtTime(f * 1.35, t + 0.12); o.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.7);
      const v = 0.07; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.04); g.gain.setValueAtTime(v, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
      o.connect(bp); bp.connect(g); g.connect(out(a, clamp((pan || 0) + vrnd(-0.5, 0.5), -1, 1))); o.start(t); o.stop(t + 0.8);
    }
    noise(0.6, 900, "bandpass", 0.25, 0.6, 0.06, (pan || 0));
    for (let i = 0; i < 14; i++) noise(0.05, vrnd(1800, 3000), "bandpass", 0.12, 1.5, vrnd(0, 0.3), vrnd(-0.9, 0.9)); // musket clatter
  },
  clicks() { // bayonets snapping onto muzzles all down the line
    for (let i = 0; i < 26; i++) { const w = vrnd(0, 0.7), p = vrnd(-0.9, 0.9); noise(0.035, 4200, "highpass", 0.16, 0.8, w, p); tone(vrnd(2300, 3400), 0.07, "triangle", 0.035, w + 0.01, 0, p); }
  },
  steel(pan) { // blades clashing
    const w = vrnd(0, 0.05);
    for (const f of [vrnd(2200, 2600), vrnd(3500, 3900), vrnd(5000, 5600)]) tone(f, vrnd(0.18, 0.35), "sine", 0.07, w, f * 0.98, pan);
    noise(0.05, 3500, "highpass", 0.2, 0.8, w, pan);
  },
  tramp(pan) { for (let i = 0; i < 4; i++) noise(0.06, 300, "lowpass", 0.08, 1, i * 0.25 + vrnd(0, 0.03), pan); }, // marching feet
  click() { tone(720, 0.05, "triangle", 0.05); },
  good() { tone(880, 0.12, "sine", 0.08); }
};
setInterval(() => { screamBudget = Math.max(0, screamBudget - 3); thudBudget = Math.max(0, thudBudget - 4); }, 1000);
let thudBudget = 0;
Object.assign(sfx, {
  zip(pan, when) { // a musket ball flying past: a soft buzzing whirr, not the crack of a modern bullet
    const a = audio(); if (!a) return; const t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain(), f = vrnd(380, 620);
    o.type = "triangle"; o.frequency.setValueAtTime(f * 1.15, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.22);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.07); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g); g.connect(out(a, pan)); o.start(t); o.stop(t + 0.3);
    noise(0.18, 2200, "bandpass", 0.025, 3, when, pan);
  },
  smack(pan, when) { noise(0.05, 500, "lowpass", 0.12, 0.8, when, pan); noise(0.03, 1500, "bandpass", 0.05, 2, when, pan); }, // a ball into the turf
  whirr(dur, pan) { // a roundshot rushing through the air
    const a = audio(); if (!a) return; const t = a.currentTime;
    const s = a.createBufferSource(); s.buffer = NB; const f = a.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 4; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(260, t + dur);
    const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 26; lg.gain.value = 0.5;
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const am = a.createGain(); am.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
    s.connect(f); f.connect(am); am.connect(g); g.connect(out(a, pan)); s.start(t, Math.random()); s.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
  },
  echo(pan, vol) { noise(1.6, 180, "lowpass", 0.16 * (vol || 1), 0.8, 0.55, -pan * 0.5); noise(1.2, 140, "lowpass", 0.1 * (vol || 1), 0.8, 1.2, pan * 0.3); }, // the boom coming back off the woods
  distant(pan) { tone(48, 1.3, "sine", 0.22, 0, 26, pan); noise(1.8, 120, "lowpass", 0.18, 0.8, 0.02, pan); }, // the guns over the river at Antoing
  fall(pan, vol) { tone(80, 0.18, "sine", 0.2 * vol, 0, 45, pan); noise(0.14, 400, "lowpass", 0.22 * vol, 0.8, 0, pan); noise(0.08, 2200, "bandpass", 0.04 * vol, 1.5, 0.03, pan); }, // a man hitting the ground, his musket clattering
  chargeDrum(when) { const w = when || 0; for (let i = 0; i < 16; i++) if ([1, 1, 0, 1, 1, 1, 0, 1][i % 8]) sfx.drum(i % 4 === 0, 0.55, w + i * 0.11); }, // the drums beating the charge, faster
  clash(pan) { sfx.steel(pan); if (Math.random() < 0.5) noise(0.07, 900, "bandpass", 0.12, 1.5, 0.05, pan); },
  swish(pan) { noise(0.16, 1800, "bandpass", 0.08, 1.4, 0, pan); },
  clank(pan) { for (const f of [vrnd(1900, 2300), vrnd(3100, 3500)]) tone(f, 0.18, "triangle", 0.08, 0, f * 0.97, pan); noise(0.04, 3000, "highpass", 0.18, 0.8, 0, pan); },
  thump(pan) { tone(70, 0.22, "sine", 0.45, 0, 40, pan); noise(0.14, 300, "lowpass", 0.35, 1, 0, pan); }
});
root.MusketSound = { sfx, audio, noise, tone, crowd, chargeShout, huzzah, pipes, fife, trumpet, hoof, whinny, grunt, ambience, say,
  mute(on) { quiet = on; if (on) { ambience(false); try { speechSynthesis.cancel(); } catch (e) {} if (AC) AC.suspend(); } else if (AC) AC.resume(); },
  pause(on) { if (AC && !quiet) on ? AC.suspend() : AC.resume(); } };
})(window);
