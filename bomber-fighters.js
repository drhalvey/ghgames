/* How the enemy interceptors fly in the two 1962 bomber games (alert-force.html
   and v-force.html). They hunt like real fighters did: a pair is steered in by
   radar, sits high on a "perch" behind you, and takes turns to dive in. A pass
   ends in a missile shot or a burst of cannon, then an overshoot and a wide
   turn to set up again. Only one (or two in Realistic) attacks at a time.
   Usage: var FIGHT = BomberFighters(PLAY.X, { ... }). */
(function () {
"use strict";
window.BomberFighters = function (X, Y) {
var THREE = window.THREE, W = X.W, G = X.G, D2R = Math.PI / 180;
var F = new THREE.Vector3(), R = new THREE.Vector3(), REL = new THREE.Vector3(), WANT = new THREE.Vector3(), T = new THREE.Vector3(), D = new THREE.Vector3(), O = new THREE.Vector3();
var callT = 0, wing = 0, NAMES = ["Red Kite", "Grey Wolf", "Snow Fox", "Iron Hawk", "Night Owl", "Storm Crow", "Black Swift", "White Lynx"];
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function call(txt, cls, spoken, gap) { if (callT > 0) return; callT = gap || 5; X.radio(txt, cls, spoken); }
function who() { return X.british ? "<b>AEO:</b> " : "<b>Tail gunner:</b> "; }
function clock(p, q) { var b = Math.atan2(-(q.x - p.pos.x), -(q.z - p.pos.z)) - p.yaw, h = Math.round(-b / Math.PI * 6); h = ((h % 12) + 12) % 12; return (h || 12) + " o'clock"; }

// ahead: a patrol coming head on. at: a point to start from (a fighter taking off from its airfield)
function spawn(ahead, at) {
  var p = X.plane(), L = Y.list(), a = p.yaw + (ahead ? rnd(-0.35, 0.35) : Math.PI + rnd(-0.9, 0.9)), d = ahead ? 8500 : 7000, pos;
  if (at) pos = at.clone(); else { pos = new THREE.Vector3(p.pos.x - Math.sin(a) * d, p.pos.y + 500, p.pos.z - Math.cos(a) * d); pos.y = Math.max(pos.y, Y.ground(pos.x, pos.z) + 300); }
  var o = Y.make(); X.scene().add(o); W.adopt(o);
  var f = { obj: o, pos: pos, dir: D.copy(p.pos).sub(pos).normalize().clone(), vel: new THREE.Vector3(), spd: at ? 120 : 300, hp: X.real() ? 7 : 5, ms: 2, cd: rnd(1, 3), gun: 0, bursts: 0, t: 0, state: "in", mode: ahead ? "front" : "vec", mt: 0, side: (wing++ % 2) ? 1 : -1, bank: 0, rate: 0, passes: 0, hits: 0, lead: null, spoilt: 0, name: NAMES[Math.floor(Math.random() * NAMES.length)] };
  // a second fighter arriving at the same moment becomes a wingman
  for (var i = L.length - 1; i >= 0; i--) { var l = L[i]; if (l.t < 0.5 && !l.lead && !l.wing && l.state === "in") { f.lead = l; l.wing = f; f.side = l.side; f.cd = l.cd + rnd(3, 5); f.pos.copy(l.pos); f.pos.x += 130; f.pos.y += 25; f.pos.z += 110; f.name = l.name.split(" ")[0] + " Two"; break; } }
  L.push(f); return f;
}
function mode(f, m) { f.mode = m; f.mt = 0; }
function busy(L) { var n = 0; for (var i = 0; i < L.length; i++) if (L[i].state === "in" && (L[i].mode === "run" || L[i].mode === "front")) n++; return n; }
function endPass(f, hitUs) {
  f.passes++; if (!hitUs) { f.spoilt++; if (G.phase === "pen") X.shook && X.shook(f); }
  var lim = X.real() ? 4 : 3;
  if (f.passes >= lim || (X.british && f.spoilt >= 2)) { f.lost = true; f.state = "leave"; if (X.british && f.spoilt >= 1) { G.stats.bandits++; X.radio("<b>AEO:</b> " + f.name + " is out of fuel and going home!", "g", "He's out of fuel. Going home."); } else X.radio(who() + f.name + " is breaking off. Low on fuel.", "g"); }
}
function step(dt) {
  var L = Y.list(), p = X.plane(), near = 0, i, real = X.real(), agl = p.pos.y - Y.ground(p.pos.x, p.pos.z), maxRun = real ? 2 : 1, dodge = p.breakT > 0 ? 1 : clamp((Math.abs(p.roll) - 0.22) * 2, 0, 0.75);
  callT -= dt; F.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); R.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
  for (i = L.length - 1; i >= 0; i--) {
    var f = L[i]; f.t += dt; f.mt += dt; f.cd -= dt; f.gun -= dt; REL.copy(p.pos).sub(f.pos); var d = REL.length(), turn = 0.95, wantBank = 0;
    if (f.state === "down") {
      f.dir.y = Math.max(-0.8, f.dir.y - dt * 0.4); f.dir.normalize(); f.pos.addScaledVector(f.dir, f.spd * dt); f.obj.rotation.z += dt * 3;
      if (Math.random() < dt * 25) W.puff(f.pos, { color: 0x333333, size: 6, grow: 4, life: 2.5, op: 0.6 }); if (Math.random() < dt * 20) W.puff(f.pos, { color: 0xff8030, add: 1, hot: 2.4, size: 5, grow: 0.6, life: 0.3 });
      if (!f.ej && f.t > 0.8) { f.ej = true; Y.chute(f.pos.clone().add(T.set(0, 20, 0)), false); }
      if (f.wing) { f.wing.lead = null; f.wing = null; } if (f.lead) { f.lead.wing = null; f.lead = null; }
      if (f.pos.y < Y.ground(f.pos.x, f.pos.z) + 2) { W.explode(f.pos, true); X.scene().remove(f.obj); L.splice(i, 1); continue; }
      f.obj.position.copy(f.pos); continue;
    }
    var ahead = -(REL.x * F.x + REL.z * F.z);            // how far in front of the bomber he is
    if (f.state !== "leave" && !p.dead) {
      if (X.british && ahead < 0 && d < 3400 && !f.warned) { f.warned = true; X.beep(1500, 0.08, 0.05, "square"); setTimeout(function () { X.beep(1500, 0.08, 0.05, "square"); }, 160); X.radio("<b>AEO:</b> Red Steer contact, " + clock(p, f.pos) + ", " + (d / 1852).toFixed(1) + " miles, closing!", "r", "Red Steer contact. Closing."); }
      // low behind a hill, or in thick snow, the fighter loses sight of you
      f.lookT = (f.lookT || 0) - dt; if (f.lookT <= 0) { f.lookT = 0.4; f.hid = f.mode !== "run" && ((agl < 90 && d > 1100 && Y.hill(f.pos, p.pos)) || (G.murk && d > G.murk)); }
      f.hidT = f.hid ? (f.hidT || 0) + dt : Math.max(0, (f.hidT || 0) - dt * 2);
      if (f.hidT > (X.british ? (real ? 5 : 3.5) : real ? 8 : 6) && !f.lost) { f.lost = true; f.state = "leave"; if (X.british) G.stats.bandits++; X.radio(who() + f.name + " has lost us" + (G.murk ? " in the murk!" : " in the hills!"), "g", "He's lost us."); }
    }
    if (f.state === "leave" || f.t > 120 || p.dead) {
      WANT.copy(f.pos).sub(p.pos).setY(0).normalize(); WANT.y = 0.22; f.spd += (300 - f.spd) * dt; if (d > 9500) { X.scene().remove(f.obj); L.splice(i, 1); if (f.wing) f.wing.lead = null; if (f.lead) f.lead.wing = null; continue; }
    } else if (f.mode === "front") {                      // head on: one burst as you flash past each other
      T.copy(p.pos).addScaledVector(p.vel, d / 520); if (d < 420) T.y += 70; WANT.copy(T).sub(f.pos).normalize(); f.spd += (270 - f.spd) * dt;
      if (d < 1500 && d > 380 && ahead > 0 && f.gun <= 0 && f.dir.dot(D.copy(REL).normalize()) > 0.985) fire(f, d, dodge, agl, 0.6);
      if (ahead < 60) { call(who() + f.name + " went right over us! He's coming round behind.", "r", "He's coming round behind us!"); mode(f, "ext"); f.cd = rnd(2, 4); }
    } else if (f.mode === "vec" || f.mode === "perch") {
      // the perch: high, behind and off to one side. A wingman flies on his leader until it is his turn
      T.copy(p.pos).addScaledVector(F, -1650 - (f.lead ? 350 : 0)).addScaledVector(R, f.side * (f.lead ? 950 : 620)); T.y += (f.lead ? 340 : 240) + Math.sin(f.t * 0.7 + i) * 30;
      if (f.lead && f.lead.mode === "vec" && f.mode === "vec") { T.copy(f.lead.pos).addScaledVector(R, 130 * f.side); T.y += 25; }
      var db = T.distanceTo(f.pos); if (f.mode === "vec") { T.addScaledVector(p.vel, clamp(db / 420, 0, 6)); if (db < 480 && !(f.lead && f.lead.mode === "vec")) mode(f, "perch"); if (f.mt > 3 && ahead > 900) { mode(f, "ext"); } }
      WANT.copy(T).addScaledVector(F, 260).sub(f.pos).normalize(); f.spd += (clamp(p.speed + (db - 90) * 0.13 * (ahead > -1650 ? -0.5 : 1), p.speed - 45, 300) - f.spd) * Math.min(1, dt * 1.6);
      if (f.mode === "perch" && f.cd <= 0 && f.mt > 1 && busy(L) < maxRun && !(G.flash && G.flash.t < 14)) { mode(f, "run"); f.kind = f.ms > 0 ? "heat" : "gun"; f.bursts = 0; f.hits = 0; f.near = false; call(who() + f.name + " is rolling in, " + clock(p, f.pos) + " high!", "r", "Bandit rolling in!", 4); }
      if (f.mode === "perch" && db > 1500) mode(f, "vec");
    } else if (f.mode === "run") {
      T.copy(p.pos).addScaledVector(p.vel, clamp(d / 700, 0, 1.2)); T.y += d > 900 ? 40 : 6; WANT.copy(T).sub(f.pos).normalize(); f.spd += (p.speed + (real ? 95 : 72) + clamp((d - 800) * 0.09, 0, 75) - f.spd) * Math.min(1, dt * 1.4); turn = p.breakT > 0 ? 0.34 : real ? 0.8 : 0.66;
      var on = f.dir.dot(D.copy(REL).normalize());
      if (f.kind === "heat" && d < (real ? 1900 : 1650) && d > 620 && on > 0.965 && f.mt > 1) { Y.launch(f.pos.clone().addScaledVector(f.dir, 10), "heat", "plane"); f.ms--; f.passes++; mode(f, "ext"); f.cd = real ? rnd(4, 7) : rnd(7, 11); if (f.passes >= (real ? 6 : 5)) f.state = "leave"; }
      if (f.kind === "gun" && d < 760 && d > 90 && on > 0.955 && f.gun <= 0 && f.bursts < (real ? 5 : 4)) fire(f, d, dodge, agl, 1);
      if (d < 230 && !f.near) { f.near = true; p.shake = Math.max(p.shake, 0.35); }
      if (ahead > 25 || (d < 120 && f.mt > 1) || f.mt > 26 || (p.breakT > 0 && d < 1000 && on < 0.9)) { var over = ahead > -260; mode(f, "over"); if (over) call(who() + "He's overshot! " + (dodge > 0.4 ? "He couldn't turn with us!" : "He's out in front."), "g", "He's overshot!", 4); endPass(f, f.hits > 0); f.ms = Math.max(f.ms, (f.passes % 2) ? 0 : 1); }
    } else if (f.mode === "over") {                       // shoots past, pulls up hard and away
      var past = f.mt > 1.7; WANT.copy(F).addScaledVector(R, f.side * (past ? -0.85 : -0.16)).normalize(); WANT.y = past ? 0.42 : 0.13; WANT.normalize(); f.spd += (p.speed + 150 - f.spd) * Math.min(1, dt * 2); turn = 1.15; if (f.mt > 4.2) mode(f, "ext");
    } else {                                              // extend: a wide turn out to the side and back round
      if (f.mt < 0.05) f.side = (f.pos.x - p.pos.x) * R.x + (f.pos.z - p.pos.z) * R.z > 0 ? 1 : -1;
      T.copy(p.pos).addScaledVector(R, f.side * 2300).addScaledVector(F, -1500); T.y += 420; WANT.copy(T).sub(f.pos).normalize(); f.spd += (235 - f.spd) * dt; if (f.mt > 5.5 && (ahead < -500 || f.mt > 12)) { mode(f, "vec"); if (Math.random() < 0.4) f.side *= -1; f.cd = Math.max(f.cd, rnd(1, 3)); }
    }
    // keep off the hills and off each other
    var low = f.mode === "run" ? 45 : 95, gy = Math.max(Y.ground(f.pos.x, f.pos.z), Y.ground(f.pos.x + f.dir.x * 420, f.pos.z + f.dir.z * 420)); if (f.pos.y < gy + low) { WANT.y += (gy + low - f.pos.y) * 0.02; WANT.normalize(); }
    for (var j = 0; j < L.length; j++) if (j !== i) { O.copy(f.pos).sub(L[j].pos); var dd = O.length(); if (dd < 90 && dd > 0.1) WANT.addScaledVector(O, 0.5 / dd).normalize(); }
    if (d < 45 && f.mode !== "over") WANT.y += 0.6;
    // turn, and bank into the turn like a real aeroplane
    var a2 = f.dir.angleTo(WANT); T.copy(f.dir); f.rate += (Math.min(turn, a2 * 2.2) - f.rate) * Math.min(1, dt * 3.5); if (a2 > 1e-4) f.dir.lerp(WANT, Math.min(1, f.rate * dt / a2)).normalize();
    var yr = dt > 0 ? (T.z * f.dir.x - T.x * f.dir.z) / dt : 0; wantBank = clamp(yr * 2.1, -1.35, 1.35); f.bank += (wantBank - f.bank) * Math.min(1, dt * 3.2);
    f.vel.copy(f.dir).multiplyScalar(f.spd); f.pos.addScaledVector(f.vel, dt); if (f.pos.y < gy + 12 && f.t > 6) f.pos.y = gy + 12;
    f.obj.position.copy(f.pos); f.obj.lookAt(T.copy(f.pos).sub(f.dir)); f.obj.rotateZ(f.bank);
    if (d < 420 && !f.passed) { f.passed = true; X.sfx("fighter-pass", 0.65, 1); } else if (d > 1500) f.passed = false;
    f.dist = d; if (d < 3000 && f.state === "in") near++;
  }
  return near;
}
function fire(f, d, dodge, agl, k) {
  var real = X.real(), p = X.plane(); f.gun = real ? 0.75 : 0.95; f.bursts++; var hit = Math.random() < (real ? 0.5 : 0.36) * k * (1 - 0.88 * dodge) * (agl < 55 ? 0.7 : 1), sp = hit ? 0.012 : 0.05;
  for (var n = 0; n < 5; n++) { D.copy(p.pos).addScaledVector(p.vel, d / 900).sub(f.pos).normalize(); D.x += rnd(-sp, sp); D.y += rnd(-sp, sp) + (hit ? 0 : 0.03); D.z += rnd(-sp, sp); D.normalize(); Y.shoot(f.pos.clone().addScaledVector(f.dir, 8 + n * 14), D, f.vel, "enemy"); }
  W.puff(T.copy(f.pos).addScaledVector(f.dir, 8), { color: 0xffc060, add: 1, hot: 3, size: 5, grow: 0.4, life: 0.12 }); X.burst(0.25, 500, 0.12, 1); Y.gun();
  if (hit) { f.hits++; X.from(f.pos); X.damage(real ? 6 : 4, "guns"); }
}
return { spawn: spawn, step: step, reset: function () { callT = 0; } };
};
})();
