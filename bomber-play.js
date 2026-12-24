/* Extra flying and fighting for the two 1962 bomber games (alert-force.html and
   v-force.html). Ed, 24/12/2026: "massively improve the game play, graphics etc".
   Adds: anti-aircraft guns, the low-level bonus, hard break turns, slow motion on
   a near miss, engine fires, Hound Dog missiles (B-52 only), wing vapour and
   ground spray, a livelier camera, and flying the bomber home to land.
   Usage: var PLAY = BomberPlay(ctx), with ctx giving access to the game. */
(function () {
"use strict";
window.BomberPlay = function (X) {
var THREE = window.THREE, W = X.W, G = X.G, S = X.S, $ = X.$, D2R = Math.PI / 180, TAU = Math.PI * 2;
var A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function P() { return X.plane(); }
function fresh() { return { nerve: 0, lvl: 1, low: 0, wires: 0, rings: 0, land: 0, hound: 0, near: 0, flakN: 0, landTxt: "", streak: 0, bestStreak: 0, top: 1 }; }
var st = fresh(), guns = [], shells = [], hounds = [], fire = null, slow = 0, brkCd = 0, wireSide = 0, flakSaid = false, vapT = 0, sprayT = 0, turb = 0, houndN = 0;

/* ---- extra pieces of the display ---- */
var css = document.createElement("style");
css.textContent = "#nerve{position:absolute;left:50%;transform:translateX(-50%);top:calc(max(10px,env(safe-area-inset-top)) + 78px);background:var(--panel);border:2px solid var(--line);border-radius:12px;padding:3px 10px 5px;font-weight:900;font-size:12px;text-align:center;min-width:136px;transition:border-color .2s,transform .15s}" +
  "#nerve b{color:var(--gold);font-size:15px}#nerve.up{transform:translateX(-50%) scale(1.18);border-color:var(--gold)}#nerve .bar{margin-top:2px}#nerve .bar i{background:var(--gold)}" +
  "#fireBtn{position:absolute;left:50%;top:63%;transform:translate(-50%,-50%);pointer-events:auto;border:4px solid #ffd34d;border-radius:18px;padding:12px 22px;font-family:var(--display);font-size:20px;color:#fff;background:repeating-linear-gradient(45deg,#c2261b 0 14px,#a01b12 14px 28px);box-shadow:0 6px 0 #5a0d08;animation:blink .6s steps(2) infinite}" +
  "#keysTip{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));background:var(--panel);border:2px solid var(--line);border-radius:12px;padding:6px 10px;font-weight:900;font-size:12px;color:var(--muted);line-height:1.6;text-align:right}#keysTip b{color:#fff}#keysTip i{font-style:normal;color:var(--gold)}" +
  "@media (max-height:500px){#nerve{top:calc(max(10px,env(safe-area-inset-top)) + 40px);left:calc(50% + 152px);min-width:92px;font-size:10px;padding:2px 6px 4px}#fireBtn{font-size:15px;padding:8px 14px}}@media (max-width:560px){#nerve{top:calc(max(10px,env(safe-area-inset-top)) + 112px)}#fireBtn{top:45%;font-size:16px;white-space:nowrap}}";
css.textContent += "#warn{top:18%}#banner{top:35%}" +
  "#pops{position:absolute;left:50%;top:60%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:2px}#pops div{font-family:var(--display);font-size:20px;color:var(--gold);text-shadow:0 2px 0 #000,0 0 12px rgba(0,0,0,.7);white-space:nowrap;animation:popUp 1.5s ease-out forwards}#pops div.pg{color:#7dffa0}#pops div.pr{color:#ff8a7a}" +
  "@keyframes popUp{0%{opacity:0;transform:translateY(16px) scale(.7)}12%{opacity:1;transform:translateY(0) scale(1.1)}25%{transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:translateY(-22px)}}" +
  "#thr{position:absolute;inset:0}.thr{position:absolute;left:0;top:0;width:0;height:0;color:#ffb02e;will-change:transform}.thr svg{position:absolute;left:-15px;top:-15px;width:30px;height:30px;overflow:visible;filter:drop-shadow(0 1px 2px #000)}.thr b{position:absolute;left:-60px;width:120px;top:15px;text-align:center;font-size:11px;font-weight:900;color:#fff;text-shadow:0 1px 2px #000,0 0 4px #000;white-space:nowrap}.thr.m{color:#ff4a3a}.thr.run{color:#ff7a4a}.thr.now{color:#ffe14a}.thr.now svg{animation:nowP .3s steps(2) infinite}.thr.now b{color:#ffe14a;font-size:14px}.thr.p{color:#7fd4ff}.thr .bx{display:none}.thr.on .bx{display:block}.thr.on .ch{display:none}@keyframes nowP{50%{transform:scale(1.35)}}" +
  "#hitDir{position:absolute;left:50%;top:50%;width:min(62vh,62vw);height:min(62vh,62vw);transform:translate(-50%,-50%);opacity:0;pointer-events:none}#hitDir i{position:absolute;inset:0;border-radius:50%;background:radial-gradient(closest-side,transparent 82%,rgba(255,40,20,.95) 84%,rgba(255,40,20,.25) 97%,transparent 98%);-webkit-mask:conic-gradient(from -32deg,transparent,#000 24deg 40deg,transparent 64deg);mask:conic-gradient(from -32deg,transparent,#000 24deg 40deg,transparent 64deg)}" +
  "@media (max-height:500px){#pops{top:64%}#pops div{font-size:15px}.thr b{font-size:10px}}@media (max-width:560px){#pops{top:56%}#pops div{font-size:16px}}"; document.head.appendChild(css);
function add(tag, id, html) { var e = document.createElement(tag); e.id = id; e.className = "hide"; e.innerHTML = html; $("hud").appendChild(e); return e; }
add("div", "nerve", 'LOW LEVEL <b id="nerveX">x1</b><div class="bar"><i id="nerveBar" style="width:0"></i></div>');
add("button", "fireBtn", "🔥 PULL FIRE HANDLE" + (X.touch ? "" : " (G)")).addEventListener("pointerdown", function (e) { e.preventDefault(); pullFire(); });
add("div", "keysTip", "");
add("div", "thr", ""); add("div", "hitDir", "<i></i>"); add("div", "pops", ""); $("thr").classList.remove("hide"); $("hitDir").classList.remove("hide"); $("pops").classList.remove("hide"); $("hud").insertBefore($("thr"), $("hud").firstChild);
// a short word of praise or warning that floats up the middle of the screen
function pop(txt, cls) { var b = $("pops"), d = document.createElement("div"); d.className = cls ? "p" + cls : ""; d.textContent = txt; b.appendChild(d); while (b.children.length > 3) b.removeChild(b.firstChild); setTimeout(function () { if (d.parentNode) b.removeChild(d); }, 1500); }
function streakUp(n) { st.streak += n; st.bestStreak = Math.max(st.bestStreak, st.streak); if (st.streak > 1) pop(st.streak + " IN A ROW!", "g"); }
var hitT = 0;
function from(q) { var p = P(), a = Math.atan2(-(q.x - p.pos.x), -(q.z - p.pos.z)) - p.yaw; $("hitDir").style.transform = "translate(-50%,-50%) rotate(" + Math.round(-a / D2R) + "deg)"; hitT = 1.1; }

/* ---- threat markers: a ring of arrows showing where each fighter and missile is, turning gold when it is the moment to act ---- */
var marks = [], thrT = 0;
function mark(i) { var m = marks[i]; if (m) return m; var e = document.createElement("div"); e.className = "thr"; e.innerHTML = '<svg viewBox="-15 -15 30 30"><g class="ch"><path d="M0 -14L11 6L0 0L-11 6Z" fill="currentColor" stroke="#000" stroke-width="1.5"/></g><path class="bx" d="M-13 -6V-13H-6M6 -13H13V-6M13 6V13H6M-6 13H-13V6" fill="none" stroke="currentColor" stroke-width="2.5"/></svg><b></b>'; $("thr").appendChild(e); return marks[i] = { e: e, g: e.querySelector(".ch"), b: e.lastChild, c: "", t: "" }; }
function put(i, q, cls, txt) {
  var m = mark(i), cam = X.cam(), w = innerWidth, h = innerHeight, p = P(), x, y, on = false; A.copy(q).project(cam); B.copy(q).applyMatrix4(cam.matrixWorldInverse);
  if (B.z < 0 && Math.abs(A.x) < 0.86 && Math.abs(A.y) < 0.72) { on = true; x = (A.x * 0.5 + 0.5) * w; y = (-A.y * 0.5 + 0.5) * h; }
  else { var a = Math.atan2(-(q.x - p.pos.x), -(q.z - p.pos.z)) - p.yaw; x = w / 2 - Math.sin(a) * Math.min(w * 0.36, h * 0.5); y = h * 0.53 - Math.cos(a) * h * (h < 500 ? 0.2 : 0.25); m.g.setAttribute("transform", "rotate(" + Math.round(-a / D2R) + ")"); }
  m.e.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)"; var c = "thr " + cls + (on ? " on" : ""); if (c !== m.c) { m.c = c; m.e.className = c; } if (txt !== m.t) { m.t = txt; m.b.textContent = txt; }
}
var hot = null; // what the player should press this instant, if anything
function threats(dt) {
  if (hitT > 0) { hitT -= dt; $("hitDir").style.opacity = Math.max(0, hitT).toFixed(2); }
  if ((thrT -= dt) > 0) return; thrT = 0.04; var n = 0, p = P(), i; hot = null;
  if (G.phase === "pen" && G.station === 0 && !p.dead && !(G.curt && G.curt.want)) {
    var ms = X.missiles(); for (i = 0; i < ms.length && n < 6; i++) { var m = ms[i]; if (m.tgt !== "plane") continue; var d = m.pos.distanceTo(p.pos), cm = !m.tried && d > 300 && d < 1700, bk = !m.brk && d > 220 && d < 1000 && brkCd <= 0 && (X.houndPos || m.kind === "heat"), t = Math.round(d / 100) / 10 + " km"; if (cm && m.kind === "radar") t = X.houndPos ? (X.touch ? "CHAFF!" : "CHAFF (C)") : X.touch ? "WINDOW!" : "WINDOW (C)"; else if (cm && X.houndPos) t = X.touch ? "FLARES!" : "FLARES (X)"; else if (bk) t = X.touch ? "BREAK!" : "BREAK (" + (X.houndPos ? "Q" : "X") + ")"; else cm = bk = false; if (cm || bk) hot = m; put(n++, m.pos, "m" + (cm || bk ? " now" : ""), t); }
    var fs = X.fighters(); for (i = 0; i < fs.length && n < 7; i++) { var f = fs[i]; if (f.state !== "in" || f.dist > 4200) continue; var gun = f.mode === "run" && f.kind === "gun" && f.dist < 900; put(n++, f.pos, gun ? "now" : f.mode === "run" ? "run" : "", gun ? "WEAVE!" : (f.dist / 1000).toFixed(1) + " km"); }
    var q = X.spot && X.spot(); if (q) put(n++, q, "p", q.label + " " + (Math.hypot(q.x - p.pos.x, q.z - p.pos.z) / 1000).toFixed(1) + " km");
  }
  for (i = n; i < marks.length; i++) if (marks[i].c !== "hide") { marks[i].c = "hide"; marks[i].e.className = "hide"; }
}
function show(id, on) { $(id).classList.toggle("hide", !on); }

/* ---- anti-aircraft guns ---- */
function gunPit(x, y, z) { // four 57 mm guns in a ring of earth
  var K = W.kit(), i, b = new THREE.TorusGeometry(15, 2.4, 5, 18); b.rotateX(Math.PI / 2); K.add(b, 0x5f5a42, 0, 0.6, 0);
  for (i = 0; i < 4; i++) { var a = i * TAU / 4 + 0.4, gx = Math.cos(a) * 9, gz = Math.sin(a) * 9; K.box(2.4, 1.3, 2.4, gx, gz, 0x4a5138, a); K.box(2.6, 1.6, 0.2, gx, gz - 1, 0x59613f, 0, 1.1);
    var r = new THREE.CylinderGeometry(0.12, 0.2, 7, 6); r.translate(0, 3.5, 0); r.rotateX(-0.8); r.translate(gx, 1.9, gz); K.add(r, 0x2f332c); }
  var m = K.mesh(); m.position.set(x, y, z); X.scene().add(m); W.adopt(m); return m;
}
function placeGuns() {
  guns = []; var R = G.route, n = G.mis.guns != null ? G.mis.guns : Math.max(1, Math.min(8, 2 + Math.floor(G.mi * 0.6) + (G.gunK || 0))), i, spots = [];
  for (i = 0; i < n; i++) { var t = 0.3 + (i + Math.random() * 0.6) / n * 0.6, f = t * 3, k = Math.min(2, Math.floor(f)), u = f - k; spots.push([lerp(R[k].x, R[k + 1].x, u) + rnd(420, 1250) * (Math.random() < 0.5 ? -1 : 1), lerp(R[k].z, R[k + 1].z, u)]); }
  var tn = G.mis.guns === 0 ? 0 : 1 + Math.floor(G.mi / 4), a0 = Math.random() * TAU; for (i = 0; i < tn; i++) { var a = a0 + i * TAU / tn; spots.push([R[3].x + Math.cos(a) * 820, R[3].z + Math.sin(a) * 820]); }
  spots.forEach(function (s) { var y = Math.max(1, W.H(s[0], s[1])); guns.push({ m: gunPit(s[0], y, s[1]), p: new THREE.Vector3(s[0], y + 4, s[1]), cd: rnd(0.5, 3), n: 0, gap: 0 }); });
}
function gunsStep(dt) {
  var p = P(), i, k;
  for (i = 0; i < guns.length; i++) { var g = guns[i]; if (g.dead) continue; g.cd -= dt; if (g.cd > 0 || p.dead) continue;
    var d = g.p.distanceTo(p.pos); if (d > (X.real() ? 2700 : 2300) || (G.flash && G.flash.t < 12)) { g.cd = 0.4; continue; }
    if (!g.n) { var hid = false; for (k = 1; k < 5; k++) { A.lerpVectors(g.p, p.pos, k / 5); if (W.H(A.x, A.z) > A.y + 1) hid = true; } if (hid) { g.cd = 0.5; continue; } g.n = X.real() ? 7 : 5; }
    g.n--; g.cd = g.n ? 0.2 : rnd(1.8, 3.4);
    // the gunners aim where you will be if you keep flying straight, so weaving works
    var tof = d / 820, err = ((X.real() ? 24 : 36) + d * 0.02) * (p.pos.y - W.H(p.pos.x, p.pos.z) < 55 ? 1.4 : 1); A.copy(p.pos).addScaledVector(p.vel, tof); A.x += rnd(-err, err); A.y += rnd(-err, err) * 0.7 + 6; A.z += rnd(-err, err);
    B.copy(A).sub(g.p).multiplyScalar(1 / tof); W.puff(g.p, { color: 0xffc070, add: 1, hot: 4, size: 11, grow: 0.5, life: 0.1, op: 1 });
    W.puff(g.p, { color: 0xff7a40, add: 1, hot: 4, size: 5.5, grow: -0.2, life: tof * 1.5, op: 1, drag: 0, v: B });
    shells.push({ p: A.clone(), t: tof }); X.burst(0.12, 240, clamp(260 / d, 0.03, 0.22), 1);
    if (!flakSaid) { flakSaid = true; X.radio("<b>Co-pilot:</b> Flak! They aim where we're going to be, so keep weaving!", "r", "Flak! Keep weaving!"); } }
  for (i = shells.length - 1; i >= 0; i--) { var s = shells[i]; s.t -= dt; if (s.t > 0) continue; shells.splice(i, 1); W.flak(s.p); var dd = s.p.distanceTo(p.pos); X.burst(0.3, 170, clamp(70 / dd, 0.02, 0.5), 0.8);
    if (dd < 22) { st.flakN++; from(s.p); X.damage(X.real() ? 3 : 2, "flak"); } else if (dd < 75) p.shake = Math.max(p.shake, 0.28); }
}

/* ---- low-level bonus: the longer you stay down among the hills, the more it pays ---- */
function nerveStep(dt, agl) {
  var p = P(); if (p.dead || p.pos.z > -700) return;
  var ok = agl < 78 && p.speed > 95; if (ok) st.low += dt * (G.station === 0 ? 1 : 0.5); else st.low = Math.max(0, st.low - dt * (agl > 130 ? 6 : 1.5));
  var l = clamp(1 + Math.floor(st.low / 8), 1, 5); if (st.low > 40) st.low = 40;
  if (l > st.lvl) { X.beep(660 + l * 110, 0.12, 0.05, "sine"); $("nerve").classList.add("up"); setTimeout(function () { $("nerve").classList.remove("up"); }, 260); if (l === 5) X.banner("NERVES OF STEEL", "Low-level bonus x5", 1500); }
  st.lvl = l; st.top = Math.max(st.top, l); if (ok) st.nerve += dt * 2 * l * (G.station === 0 ? 1 : 0.5);
  var side = p.pos.x > W.wireX(p.pos.z) ? 1 : -1; if (wireSide && side !== wireSide && agl < 22 && Math.abs(p.pos.x - W.wireX(p.pos.z)) < 60) { st.wires++; X.banner("UNDER THE WIRES!", "+200", 1500); X.beep(1200, 0.2, 0.06, "sine"); } wireSide = side;
}

/* ---- hard break turn (Q): throws off a missile if you time it well ---- */
function breakTurn() {
  var p = P(); if (G.phase !== "pen" || !p || p.dead) return; if (brkCd > 0) { X.beep(220, 0.08, 0.05); return; }
  var s = X.stick().x; p.breakT = 1.7; p.breakDir = Math.abs(s) > 0.2 ? (s > 0 ? 1 : -1) : (Math.random() < 0.5 ? -1 : 1); brkCd = X.real() ? 11 : 8; p.shake = Math.max(p.shake, 0.35); X.burst(1.1, 260, 0.3, 0.4);
  var shook = 0; X.missiles().forEach(function (m) { if (m.tgt !== "plane" || m.brk) return; var d = m.pos.distanceTo(p.pos); if (d > 1500) return; m.brk = true; var good = d > 220 && d < 1000; if (Math.random() < (good ? (X.real() ? 0.6 : 0.8) : 0.3)) { m.tgt = null; m.fooled = true; shook++; } });
  X.radio(shook ? "<b>Co-pilot:</b> It can't turn with us! Missile's gone wide!" : "<b>You:</b> Breaking!", shook ? "g" : null, shook ? "It's gone wide!" : null);
}
function nearMiss(d) { if (d < 120) { st.near++; if (!X.real()) slow = 0.75; X.burst(0.7, 900, 0.4, 0.5); X.banner("NEAR MISS!", "+50", 900); } else pop("Missile beaten", "g"); }

/* ---- engine fires ---- */
function onHit(n) {
  if (st.streak > 2) pop("Streak lost", "r"); st.streak = 0; for (var h = 0; h < 5; h++) W.puff(A.copy(P().pos).add(B.set(rnd(-8, 8), rnd(-1, 3), rnd(-8, 8))), { color: 0xffc070, add: 1, hot: 3, size: rnd(2, 5), grow: 0.8, life: 0.35, v: C.set(rnd(-20, 20), rnd(4, 24), rnd(-20, 20)).add(P().vel) });
  W.look.hurt = Math.min(0.8, W.look.hurt + 0.12 + n * 0.014); st.low = Math.max(0, st.low - 8); var p = P();
  if (G.phase === "pen" && !fire && n >= 10 && p.hp > 0 && p.hp < p.hpMax * 0.8 && Math.random() < 0.5) startFire();
}
function startFire() { var e = X.bomber().userData.exhaust; fire = { t: 0, e: e[Math.floor(Math.random() * e.length)], out: 0 }; show("fireBtn", true); X.beep(880, 0.4, 0.09, "square"); X.radio("<b>Co-pilot:</b> Engine fire! Pull the fire handle!", "r", "Engine fire! Pull the fire handle!"); }
function pullFire(ai) { if (!fire || fire.out) return; fire.out = 1.6; show("fireBtn", false); X.burst(1.4, 3000, 0.3, 0.3); X.radio(ai ? "<b>Co-pilot:</b> I've got it. Fire handle pulled." : "<b>You:</b> Fire handle pulled. Extinguisher away.", "g", ai ? "Fire handle pulled." : null); }
function fireStep(dt) {
  if (!fire) return; var p = P(), b = X.bomber(); fire.t += dt; if (p.dead) { show("fireBtn", false); return; }
  A.copy(fire.e).applyQuaternion(b.quaternion).add(p.pos); B.copy(p.vel).multiplyScalar(0.7);
  if (!fire.out) { W.puff(A, { color: Math.random() < 0.5 ? 0xffa040 : 0xff6020, add: 1, hot: 2.6, size: rnd(5, 9), grow: 0.8, life: 0.35, v: B }); if (Math.random() < dt * 30) W.puff(A, { color: 0x1c1a19, size: 5, grow: 4.5, life: 2.4, op: 0.7, v: B.multiplyScalar(0.4) });
    if (!X.special) p.hp = Math.max(5, p.hp - dt * 1.4); if (fire.t > 9) pullFire(true); }
  else { W.puff(A, { color: 0xe8e8e8, size: 4, grow: 4, life: 1, op: 0.5, v: B }); fire.out -= dt; if (fire.out <= 0) { fire = null; X.radio("<b>Co-pilot:</b> Fire's out.", "g", "Fire's out."); } }
}

/* ---- AGM-28 Hound Dog: the B-52's own cruise missile, for clearing radars and missile sites out of the way ---- */
function houndGeo() { var K = W.kit(), wht = 0xe4e7ea, gr = 0x8d959c; K.add(new THREE.CylinderGeometry(0.42, 0.36, 9.4, 10).rotateX(Math.PI / 2), wht, 0, 0, 0); K.add(new THREE.ConeGeometry(0.42, 3.4, 10).rotateX(-Math.PI / 2), wht, 0, 0, -6.4);
  [1, -1].forEach(function (s) { var w = new THREE.BufferGeometry(); w.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.6, s * 1.9, 0, 4.3, 0, 0, 4.3], 3)); w.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); K.add(w, gr); var c = new THREE.BufferGeometry(); c.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -5, s * 0.9, 0, -3.6, 0, 0, -3.6], 3)); c.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); K.add(c, gr); });
  K.box(0.12, 1.9, 1.8, 0, 3.7, gr, 0, 0.2); K.add(new THREE.CylinderGeometry(0.42, 0.36, 4.4, 10).rotateX(Math.PI / 2), gr, 0, -1, 2.3); return K.mesh(); }
function hangHounds(b) { if (!X.houndPos) return; b.userData.hounds = X.houndPos.map(function (q) { var h = houndGeo(); h.position.set(q[0], q[1], q[2]); b.add(h); return h; }); }
function houndTarget() { var p = P(), best = null, bd = 13000; X.fwd(C); X.sites().forEach(function (s) { if (s.hd) return; A.copy(s.pos).sub(p.pos); var d = A.length(); if (d < 1200 || d > bd) return; A.y = 0; A.normalize(); B.copy(C).setY(0).normalize(); if (A.dot(B) < 0.5) return; bd = d; best = s; }); return best; }
function hound() {
  var p = P(); if (!X.houndPos || G.phase !== "pen" || !p || p.dead) return; if (houndN <= 0) { X.radio("<b>Navigator:</b> No Hound Dogs left.", "r"); return; }
  var t = houndTarget(); if (!t) { X.radio("<b>Navigator:</b> No radar or missile site ahead for the Hound Dog.", null); X.beep(220, 0.1, 0.05); return; }
  houndN--; t.hd = true; var b = X.bomber(), h = b.userData.hounds && b.userData.hounds[houndN], m = houndGeo(); if (h) { h.visible = false; m.position.copy(h.position).applyQuaternion(b.quaternion).add(p.pos); } else m.position.copy(p.pos);
  X.scene().add(m); W.adopt(m); hounds.push({ m: m, d: X.fwd(new THREE.Vector3()).clone(), s: t, sp: p.speed, t: 0 }); X.sfx("missile-launch", 0.6, 0.8); X.radio("<b>Navigator:</b> Hound Dog away, heading for the " + (t.type === "sam" ? "missile site" : "radar") + "!", "g", "Hound Dog away!");
}
function houndStep(dt) {
  for (var i = hounds.length - 1; i >= 0; i--) { var h = hounds[i], o = h.m.position, s = h.s; h.t += dt; h.sp = Math.min(420, h.sp + dt * 90); var d = Math.hypot(s.pos.x - o.x, s.pos.z - o.z);
    A.copy(s.pos).sub(o); if (d > 900) { A.y = Math.max(W.H(o.x + h.d.x * 500, o.z + h.d.z * 500), W.H(o.x, o.z)) + 130 - o.y; A.y *= 2; } A.normalize(); if (h.t > 0.7) h.d.lerp(A, Math.min(1, dt * (d < 900 ? 5 : 1.6))).normalize(); else h.d.y -= dt * 0.08;
    o.addScaledVector(h.d, h.sp * dt); h.m.lookAt(B.copy(o).sub(h.d)); if (h.t > 0.4) { A.copy(o).addScaledVector(h.d, -6); W.puff(A, { color: 0xffa050, add: 1, hot: 3, size: 5, grow: 0.3, life: 0.12 }); if (Math.random() < 0.7) W.puff(A, { color: 0xc8c8c8, size: 3, grow: 4, life: 2, op: 0.4 }); }
    if (A.copy(s.pos).sub(o).length() < 45 || o.y < W.H(o.x, o.z) || h.t > 60) { X.scene().remove(h.m); hounds.splice(i, 1); siteDown(s); } }
}
function siteDown(s) {
  A.copy(s.pos); W.explode(A, true); W.explode(B.copy(A).add(C.set(20, 6, -14)), true); W.boomLight(A, 2); for (var i = 0; i < 16; i++) W.puff(A, { color: 0x6d6250, size: 30, grow: 3, life: rnd(3, 6), op: 0.6, v: B.set(rnd(-40, 40), rnd(10, 40), rnd(-40, 40)) });
  X.boom(false); var L = X.sites(), k = L.indexOf(s); if (k >= 0) L.splice(k, 1); s.obj.visible = false; guns.forEach(function (g) { if (g.p.distanceTo(s.pos) < 1100) g.dead = true; }); st.hound++; X.banner(s.type === "sam" ? "MISSILE SITE KNOCKED OUT" : "RADAR KNOCKED OUT", "+200", 1700); X.radio("<b>Navigator:</b> Hound Dog on target. That site is off the air.", "g", "Site is off the air.");
}

/* ---- things the air does to the aeroplane ---- */
function airStep(dt, agl) {
  var p = P(), b = X.bomber(); if (p.dead) return; vapT -= dt; sprayT -= dt;
  if (vapT <= 0 && (p.breakT > 0 || Math.abs(p.roll) > 0.6) && !X.cockpit()) { vapT = 0.03; [1, -1].forEach(function (s) { var t = X.tip(); A.set(t[0] * s, t[1], t[2]).applyQuaternion(b.quaternion).add(p.pos); W.puff(A, { color: 0xf2f6fa, size: 1.5, grow: 1.6, life: 0.9, op: 0.45, drag: 0 }); }); }
  if (sprayT <= 0 && agl < 42) { sprayT = 0.045; var k = 1 - agl / 42, T = W.ter; X.fwd(C); for (var i = -1; i <= 1; i += 2) { var x = p.pos.x - C.x * 26 + C.z * i * 9 + rnd(-6, 6), z = p.pos.z - C.z * 26 - C.x * i * 9 + rnd(-6, 6); A.set(x, Math.max(0, W.H(x, z)) + 2, z); W.puff(A, { color: T && T.frozen ? 0xeef3f8 : 0xb7a98a, size: 9, grow: 2.6, life: 1.5, op: 0.42 * k, v: B.set(rnd(-6, 6), rnd(4, 12), rnd(-6, 6)) }); } }
}
function steer(o, dt) { // called while the player or autopilot is flying: bumps in bad weather, extra bite in a break
  var p = P(); turb += dt; if (W.cur.wx.fall === "rain") { o.steer += (Math.sin(turb * 1.7) + Math.sin(turb * 4.3 + 1)) * 0.07; o.climb += Math.sin(turb * 2.9) * 0.05; } if (p.breakT > 0 && X.houndPos) { p.breakT -= dt; o.steer = p.breakDir * 1.5; o.climb = Math.max(o.climb, 0.12); p.yaw -= p.breakDir * 0.16 * dt; } if (X.feel) X.feel(o, dt); return o;
}

var tipT = 0, lastBeat = 0;
function reset() { st = fresh(); shells = []; hounds = []; fire = null; slow = 0; brkCd = 0; wireSide = 0; flakSaid = false; houndN = X.houndPos && !G.mis.sp ? 2 : 0; lastBeat = 0; G.pst = st; placeGuns(); hangHounds(X.bomber()); show("fireBtn", false); }
function pen(dt) {
  var p = P(), agl = p.pos.y - Math.max(0, W.H(p.pos.x, p.pos.z)); brkCd = Math.max(0, brkCd - dt);
  gunsStep(dt); nerveStep(dt, agl); if (G.stats.beat > lastBeat) { streakUp(G.stats.beat - lastBeat); lastBeat = G.stats.beat; } fireStep(dt); houndStep(dt); airStep(dt, agl);
  if ((tipT -= dt) < 0) { tipT = 0.15; $("nerveX").textContent = "x" + st.lvl; $("nerveBar").style.width = (st.lvl >= 5 ? 100 : (st.low / 8 % 1) * 100) + "%";
    if (!X.touch) $("keysTip").innerHTML = (X.houndPos ? "<b>Q</b> hard break " + (brkCd > 0 ? "<i>" + Math.ceil(brkCd) + "s</i>" : "<i>ready</i>") + "<br><b>H</b> Hound Dog <i>x" + houndN + "</i>" + (houndN && houndTarget() ? " <i>TARGET</i>" : "") + "<br>" : "") + "<b>C</b> " + (X.houndPos ? "chaff" : "Window") + " <b>X</b> " + (X.houndPos ? "flares" : "break") + " <b>J</b> jammer";
    var e = $("tb_brk"); if (e) e.style.opacity = brkCd > 0 ? 0.45 : 1; e = $("tb_hound"); if (e) { e.style.opacity = houndN ? 1 : 0.4; e.querySelector("span").nextSibling.textContent = "HOUND x" + houndN; } }
}
// once a frame, before the game moves on: returns how fast time runs
function time(dt) { if (G.phase !== "pen" && G.phase !== "land") { show("nerve", false); show("keysTip", false); show("fireBtn", false); slow = 0; return 1; } show("nerve", G.phase === "pen"); show("keysTip", G.phase === "pen" && !X.touch && G.station === 0); if (slow > 0) { slow -= dt; return slow > 0.15 ? 0.32 : 0.7; } return 1; }
// once a frame, after the camera has been placed
var fov = 62;
function lens(dt, cam) {
  if (P()) threats(dt);
  if (G.phase === "view") return; var p = P(), t = 62, sp = 0;
  if (p && G.phase === "pen" && G.station === 0 && !p.dead) { var agl = p.pos.y - Math.max(0, W.H(p.pos.x, p.pos.z)), k = clamp((p.speed - 90) / 90, 0, 1), l = clamp(1 - agl / 170, 0, 1); t = 60 + 11 * k * (0.4 + 0.6 * l) + (p.breakT > 0 ? 6 : 0); sp = k * l; if (!X.cockpit()) cam.rotateZ(p.roll * 0.2); }
  else if (p && G.phase === "takeoff") { t = 58 + clamp(p.speed / 80, 0, 1) * 10; if (p.ground && p.speed > 8 && !X.cockpit()) { cam.position.y += rnd(-1, 1) * p.speed * 0.0011; cam.position.x += rnd(-1, 1) * p.speed * 0.0008; } }
  W.look.speed += (sp * 0.5 - W.look.speed) * Math.min(1, dt * 3); fov += (t - fov) * Math.min(1, dt * 2.5); if (Math.abs(cam.fov - fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); }
}

/* ================= home: the approach and landing ================= */
var L = null;
function path(z) { return Math.max(0, (z - 60) * 0.058); }           // the glide path, down to the runway's touchdown zone
// o.fog: thick fog, talked down by the ground controller's radar. o.away: another airfield with clear weather
function beginLanding(o) {
  o = o || {}; var aw = o.away && o.away.length ? o.away : null; X.fade(aw ? aw[0] : o.away ? "Diverting" : "Course for home", aw ? aw[1] : o.away ? "Clear skies at the other airfield" : o.fog ? "Fog on the ground. The talk-down controller has you on radar" : "Many hours later, the runway lights are ahead", 1900, function () {
    var hp = P().hp, tod = { day: "dusk", dusk: "night", night: "day" }[G.mis.tod], wx = o.fog ? "mist" : o.away || G.mis.sp === "train" ? "fair" : Math.random() < 0.25 ? "rain" : Math.random() < 0.4 ? "mist" : "fair";
    fire = null; show("fireBtn", false); G.curt = { want: 0, k: 0 }; $("curt").classList.remove("shut", "lit"); $("curt").style.display = "none"; show("adi", false); X.scene(true); G.phase = "land"; G.t = 0; G.station = 0; X.setupSky(tod, wx); var b = X.landScene(tod);
    var p = X.newPlane(rnd(-160, 160), path(5200) + rnd(-20, 40) + X.gh(), 5200, 0, 84); p.hp = hp; p.fuel = 12; p.thr = 0.16; p.pitch = -0.05;
    L = { fog: !!o.fog, gca: 2, down: false, stop: 0, wind: rnd(1, X.real() ? 4.5 : 2) * (Math.random() < 0.5 ? -1 : 1), rings: [], chute: null, sink: 0, x: 0, off: false, msg: 0, b: b, near: false, tries: 0 };
    rings(); if (o.fog) { var sc = X.scene(); L.murk = new THREE.Mesh(new THREE.SphereGeometry(2600, 16, 10), new THREE.MeshBasicMaterial({ color: 0x9aa4ac, side: THREE.BackSide, depthWrite: false })); L.murk.renderOrder = -5; L.murk.userData.noShadow = true; sc.add(L.murk); sc.fog.near = 30; sc.fog.far = X.real() ? 900 : 1300; if (X.sky()) X.sky().visible = false; if (X.cloudG()) X.cloudG().visible = false; L.rings.forEach(function (r) { r.material.fog = true; }); } X.sync(); W.adopt(X.scene()); W.focus(p.pos, 150); X.hud("land"); X.buttons(X.real() && X.touch ? ["thrUp", "thrDn"] : []); show("nerve", false);
    X.objective(o.fog ? "Listen to the controller. He can see you on radar" : "Fly through the green rings down to the runway"); X.banner(o.fog ? "TALK-DOWN" : o.away && !aw ? "DIVERSION AIRFIELD" : "HOME AT LAST", o.fog ? "Follow the controller's voice through the fog" : "Bring her down gently on the runway", 2600); X.radio("<b>Tower:</b> You are cleared to land. Wind across the runway from the " + (L.wind > 0 ? "left" : "right") + ".", null, "You are cleared to land.");
    X.act("LET THE CO-PILOT LAND (E)", function () { X.act(null); st.landTxt = "Co-pilot landed"; finish(); }); X.engine(0.4);
  });
}
function rings() { var g = new THREE.TorusGeometry(34, 1.1, 8, 40), i; for (i = 0; i < 6; i++) { var z = 4500 - i * 720, m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.2, 0.9), transparent: true, opacity: 0.85, fog: false })); m.position.set(0, path(z) + X.gh() + 3, z); m.userData.noShadow = true; X.scene().add(m); L.rings.push(m); } }
function finish() { if (G.phase !== "land" || L.fin) return; L.fin = true; X.end(); }
function dragChute() { if (!L || L.chute) return; X.act(null); var g = new THREE.Group(), cv = document.createElement("canvas"); cv.width = 128; cv.height = 8; var x = cv.getContext("2d"); for (var i = 0; i < 16; i++) { x.fillStyle = i % 2 ? "#e9e6dc" : X.british ? "#d8d8d2" : "#d9622b"; x.fillRect(i * 8, 0, 8, 8); }
  var c = new THREE.Mesh(new THREE.SphereGeometry(5.2, 24, 9, 0, TAU, 0, Math.PI * 0.52), new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(cv), side: THREE.DoubleSide })); c.rotation.x = -Math.PI / 2; c.position.z = 25; g.add(c);
  var pts = []; for (i = 0; i < 10; i++) { var a = i / 10 * TAU; pts.push(0, 0, 0, Math.cos(a) * 5.2, Math.sin(a) * 5.2, 25); } var lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xe0e0d8 })));
  g.position.set(0, 1, X.tailZ()); g.scale.setScalar(0.1); X.bomber().add(g); W.adopt(g); L.chute = { g: g, t: 0 }; X.burst(0.5, 500, 0.4, 0.5); X.radio("<b>Co-pilot:</b> Drag chute streamed!", "g", "Drag chute streamed."); }
function land(dt) {
  if (!L) return; var p = P(), s = X.stick(), climb = S.inv ? -s.y : s.y, gh = X.gh(); G.t += dt; X.anim(dt); if (L.murk) L.murk.position.copy(p.pos);
  if (!L.down) {
    var h = p.pos.y - gh, easy = !X.real(); if (easy) { p.thr += (0.17 - p.thr) * dt; p.yaw *= Math.max(0, 1 - dt * (Math.abs(s.x) < 0.1 ? 0.9 : 0.1)); } else p.thr = clamp(p.thr + X.throttle() * dt * 0.4, 0.05, 1);
    var bias = h < 26 ? (easy ? -0.09 : -0.17) : -0.25; X.fly(dt, s.x, clamp(climb * 0.55 + bias, -0.8, 0.6), 0.6); p.pos.x += L.wind * dt * (h > 5 ? 1 : 0.3); X.sync();
    var hi = h - path(p.pos.z), wide = p.pos.x;
    if (L.fog && (L.gca -= dt) < 0 && h > 30) { L.gca = 3.4; var a1 = Math.abs(wide) < 22 ? "On centreline" : (Math.abs(wide) > 80 ? "Well " : "Slightly ") + (wide > 0 ? "right" : "left") + " of centreline, come " + (wide > 0 ? "left" : "right"), a2 = Math.abs(hi) < 16 ? "on glide path" : hi > 0 ? "above glide path, ease down" : "below glide path, ease up"; X.radio("<b>Talk-down:</b> " + a1 + ". " + a2.charAt(0).toUpperCase() + a2.slice(1) + ". " + (p.pos.z / 1852).toFixed(1) + " miles.", Math.abs(wide) < 45 && Math.abs(hi) < 28 ? "g" : "r", a1 + ", " + a2 + "."); }
    if ((L.msg -= dt) < 0) { L.msg = 0.25; X.objective(p.pos.z > 4600 ? "Fly through the green rings down to the runway" : h < 26 ? "Ease back gently... hold it off..." : Math.abs(wide) > 45 ? "Come " + (wide > 0 ? "left" : "right") + " to line up with the runway" : hi > 32 ? "Too high. Ease the nose down" : hi < -16 ? "Too low! Pull up a little" : "On the glide path. Lovely."); }
    L.rings.forEach(function (r) { if (r.userData.d) return; if (p.pos.z < r.position.z) { r.userData.d = 1; if (Math.hypot(p.pos.x - r.position.x, p.pos.y - r.position.y) < 38) { st.rings++; X.beep(880 + st.rings * 90, 0.15, 0.06, "sine"); r.material.color.setRGB(3, 2.4, 0.5); } setTimeout(function () { r.visible = false; }, 250); } });
    if (h < 60 && !L.near) { L.near = true; X.act(null); X.radio("<b>Co-pilot:</b> Over the threshold. Hold it off...", null, "Hold it off."); }
    if (p.pos.z < -2100 && !L.fin) { L.tries++; if (L.tries > 1) { st.landTxt = "Co-pilot landed"; X.radio("<b>Co-pilot:</b> I'll take this one, skipper.", null); return finish(); } X.banner("GO AROUND", "Too far down the runway. Try again", 2200); p.pos.set(rnd(-90, 90), path(3300) + gh, 3300); p.yaw = 0; p.pitch = -0.05; L.near = false; L.rings.forEach(function (r) { r.visible = false; }); X.sync(); }
    if (p.pos.y <= gh) touch();
  } else {
    // rolling out: brakes, drag chute and a little steering
    var br = 2.3 + (L.chute ? 3.4 * Math.min(1, L.chute.t) * clamp(p.speed / 50, 0.2, 1.2) : 0) + (L.off ? 4 : 0); p.speed = Math.max(0, p.speed - br * dt); p.yaw = clamp(p.yaw - s.x * 0.09 * dt, -0.25, 0.25) * (X.real() ? 1 : Math.max(0, 1 - dt)); p.roll *= Math.max(0, 1 - dt * 4); p.pitch += (0 - p.pitch) * Math.min(1, dt * 1.4);
    if (L.hop > 0 || p.pos.y > gh) { L.hop -= 9.8 * dt; p.pos.y += L.hop * dt; if (p.pos.y <= gh) { p.pos.y = gh; L.hop = 0; smoke(6); } }
    X.fwd(p.vel).multiplyScalar(p.speed); p.vel.y = 0; p.pos.addScaledVector(p.vel, dt); if (!X.real()) p.pos.x *= Math.max(0, 1 - dt * 0.35); if (L.off) p.shake = Math.max(p.shake, 0.25); X.sync();
    if (p.speed < 30 && L.chute && !L.chute.gone) { L.chute.gone = true; L.chute.g.visible = false; }
    if (p.speed < 2.5 && !L.stop) { L.stop = 0.01; X.objective("Welcome home, crew"); X.banner("WELCOME HOME", st.landTxt, 2600); X.radio("<b>Tower:</b> Welcome home. Everyone's glad to see you.", "g", "Welcome home."); } if (L.stop && (L.stop += dt) > 2.4) finish();
  }
  if (L.chute && !L.chute.gone) { L.chute.t += dt; L.chute.g.scale.setScalar(Math.min(1, 0.1 + L.chute.t * 1.6)); L.chute.g.rotation.set(Math.sin(G.t * 3) * 0.04, Math.sin(G.t * 2.2) * 0.05, 0); }
  X.engine(L.down ? 0.2 : 0.38); X.camera(dt, 66, 15, 60);
}
function smoke(n) { for (var i = 0; i < n; i++) { A.set(rnd(-6, 6), -X.gh() + 0.5, rnd(-8, 8)).add(P().pos); W.puff(A, { color: 0xdedede, size: 5, grow: 3.5, life: 1.8, op: 0.55, v: B.set(rnd(-4, 4), rnd(1, 4), -P().speed * 0.3) }); } }
function touch() {
  var p = P(), sink = Math.max(0, -p.vel.y); p.pos.y = X.gh(); p.ground = true; L.down = true; L.sink = sink; L.hop = sink > 3 ? sink * 0.35 : 0; L.off = Math.abs(p.pos.x) > 34 || p.pos.z > 440; smoke(16); X.act(null); X.burst(0.5, 1400, 0.5, 1); p.shake = Math.max(p.shake, clamp(sink / 6, 0.15, 1)); X.sfx("flyby-low", 0.25, 0.8);
  var q; if (L.off) { q = 0; X.damage(12, "landing"); st.landTxt = "Off the runway, but everyone is safe"; } else if (sink < 2.6) { q = 1; st.landTxt = "Perfect landing!"; } else if (sink < 5) { q = 0.7; st.landTxt = "Good landing"; } else if (sink < 8) { q = 0.4; st.landTxt = "Firm landing"; } else { q = 0.15; X.damage(8, "landing"); st.landTxt = "A real bone-shaker"; }
  st.land = Math.round(300 * q + (L.off ? 0 : 150 * clamp(1 - Math.abs(p.pos.x) / 25, 0, 1))); L.rings.forEach(function (r) { r.visible = false; }); X.banner("TOUCHDOWN", st.landTxt, 1800); X.objective("Stream the drag chute and brake"); X.act("DRAG CHUTE (E)", dragChute, true); 
}
function points() { return Math.round(st.nerve) + st.wires * 200 + st.near * 50 + st.hound * 200 + st.rings * 40 + st.land; }
function rows(row) { row("Low-level bonus", Math.round(st.nerve)); row("Under the wires x" + st.wires, st.wires * 200); row("Near misses x" + st.near, st.near * 50); row("Sites knocked out x" + st.hound, st.hound * 200); if (st.landTxt) row("Landing: " + st.landTxt.replace(/!$/, ""), st.rings * 40 + st.land); }
return { X: X, pop: pop, from: from, threats: threats, hot: function () { return hot; }, reset: reset, pen: pen, steer: steer, onHit: onHit, nearMiss: nearMiss, breakTurn: breakTurn, hound: hound, pullFire: pullFire, startFire: startFire, time: time, lens: lens, beginLanding: beginLanding, land: land, points: points, rows: rows, clear: function () { st = fresh(); G.pst = st; }, get st() { return st; }, get L() { return L; }, guns: function () { return guns; }, siteDown: siteDown, get fire() { return fire; }, get houndN() { return houndN; } };
};
})();
