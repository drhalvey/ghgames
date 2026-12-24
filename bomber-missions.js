/* Missions for the two 1962 bomber games (alert-force.html and v-force.html):
   a choice of routes with a chart, side objectives, a character for each of the
   ten missions, things that go wrong in the air, exercises that end in a
   stand-down or a recall, a daily challenge, a training flight, a debrief with
   the track you flew, medals and rank.
   Side objectives, medals, exercises and the daily challenge never add to the
   ten mission scores or the leaderboard: they pay mission pay and rank points.
   Usage: var MIS = BomberMissions(PLAY.X, { ... }). */
(function () {
"use strict";
window.BomberMissions = function (X, Y) {
var THREE = window.THREE, W = X.W, G = X.G, S = X.S, $ = X.$, PLAY = X.play, UK = X.british, TOUCH = X.touch, D2R = Math.PI / 180, TAU = Math.PI * 2, MONEY = UK ? "£" : "$";
var A = new THREE.Vector3(), B = new THREE.Vector3();
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function fmt(n) { return Math.round(n).toLocaleString("en-GB"); }
function wrapA(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
function show(id, on) { $(id).classList.toggle("hide", !on); }
function P() { return X.plane(); }
function key(k, t) { return TOUCH ? t : k; }
var CREW = UK ? { nav: "Nav plotter", ew: "AEO", co: "Co-pilot", hq: "Bomber Controller" } : { nav: "Navigator", ew: "EW", co: "Co-pilot", hq: "Command post" };
function say(who, txt, cls, spoken) { X.radio("<b>" + who + ":</b> " + txt, cls || null, spoken || null); }

/* ================= save: only new fields, all with defaults ================= */
["obj", "med", "sp"].forEach(function (k) { if (!S[k] || typeof S[k] !== "object") S[k] = {}; }); if (!S.daily) S.daily = { d: "", best: 0, run: 0, n: 0 }; if (S.tr == null) S.tr = 0; if (S.objN == null) S.objN = 0;
if (S.xp == null) { S.xp = (S.wins || 0) * 60; (S.best || []).forEach(function (b) { S.xp += Math.round((b || 0) / 20); }); (S.stars || []).forEach(function (s) { S.xp += (s || 0) * 40; }); }

/* ================= what makes each of the ten missions different ================= */
var CH = [
  { tw: "A quiet way in. Learn to hug the ground and listen to your crew.", ob: ["low3", "hand"], ev: [] },
  { tw: "Two interceptors will take off from the airfield as you come in. Be low and fast.", ob: ["fight1", "bull"], ev: [], jets: 2 },
  { tw: "The storm clutters their radar, so you are harder to see. Lightning, rough air and ice are the price.", ob: ["wires1", "photo"], ev: ["ice"], radarK: 0.62 },
  { tw: "Thick snow hides you from fighters more than a mile away. It hides the hills from you too.", ob: ["silent", "hand"], ev: ["door"], murk: 1700 },
  { tw: "Open plain, and the radars take turns to sweep. Watch the radar bar and move when it falls.", ob: ["tot", "low5"], ev: ["engine"], blink: 1 },
  { tw: "Fighters hunt in pairs here. When one dives in, look for his wingman.", ob: ["fight2", "photo"], ev: ["ice"], pairs: 1 },
  { tw: "Rock walls and darkness. The Doppler may lose its lock in the mountains, so trust your compass.", ob: ["wires2", "silent"], ev: ["fix"] },
  { tw: "Seven radars side by side make a wall right across your track. Find a gap, or make one.", ob: [UK ? "cm" : "hound", "tot"], ev: ["engine"], wall: 1 },
  { tw: "The missile sites stand in a ring round the port. Pick your side and stay in the fjord.", ob: ["nohit", "photo"], ev: ["door", "ice"], ring: 1 },
  { tw: "Everything they have, and fog waiting at home. This is what all the training was for.", ob: ["bull", "nohit"], ev: ["fix", "engine"], pairs: 1, fog: 1 }
];
var OB = {
  low3: { t: "Reach a low-level bonus of x3", f: function (s) { return s.p.top >= 3; } },
  low5: { t: "Reach a low-level bonus of x5", f: function (s) { return s.p.top >= 5; } },
  hand: { t: "Land the bomber yourself, firm or better", e: 1, f: function (s) { return /Perfect|Good|Firm/.test(s.p.landTxt); } },
  fight1: { t: UK ? "Shake off a fighter" : "Shoot down a fighter", f: function (s) { return s.st.bandits >= 1; } },
  fight2: { t: UK ? "Shake off two fighters" : "Shoot down two fighters", f: function (s) { return s.st.bandits >= 2; } },
  bull: { t: "Put the weapon in the bullseye", e: 1, f: function (s) { return s.st.bull; } },
  wires1: { t: "Fly under the power lines", f: function (s) { return s.p.wires >= 1; } },
  wires2: { t: "Fly under the power lines twice", f: function (s) { return s.p.wires >= 2; } },
  silent: { t: "Never let the radar bar pass half way", e: 1, f: function (s) { return s.r.detMax < 50; }, x: function (s) { return s.r.detMax >= 50; } },
  tot: { t: "Be over the target on time", f: function (s) { return G.released && s.r.relT <= s.r.par; }, x: function (s) { return !G.released && G.t > s.r.par; }, n: function (r) { return "Be over the target within " + mmss(r.par); } },
  nohit: { t: "Bring her home with 90% hull", e: 1, f: function () { return P().hp >= P().hpMax * 0.9; }, x: function () { return P().hp < P().hpMax * 0.9; } },
  hound: { t: "Knock out a radar with a Hound Dog", f: function (s) { return s.p.hound >= 1; } },
  cm: { t: "Beat three missiles", f: function (s) { return s.st.beat >= 3; } },
  photo: { t: "Photograph the marked site, low and close", f: function (s) { return s.r.photo && s.r.photo.done; } }
};
function mmss(t) { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ":" + ("0" + t % 60).slice(-2); }
function obText(id) { var o = OB[id]; return o.n && G.run ? o.n(G.run) : o.t; }
function obState() { return { p: PLAY.st, st: G.stats, r: G.run }; }
function obPay() { return 80 + 20 * (G.mi || 0); }

/* ================= special flights ================= */
var FLAT = { radars: 0, sams: 0, patrol: 0, alert: [0, 0, 0], samRe: 20, guns: 0, safe: 1 };
function sp(o) { for (var k in FLAT) if (o[k] == null) o[k] = FLAT[k]; if (o.lv == null) o.lv = 0; return o; }
var TRAIN = sp({ sp: "train", custom: 1, title: "FIRST FLIGHT", name: "The practice range", code: "TRAINING FLIGHT", tod: "day", wx: "fair", theme: "forest", len: 15000, radars: 1, tgt: "radar", coast: 1,
  blurb: "A gentle flight with your crew to learn the ropes. Nobody is shooting, the ground cannot hurt you, and the weapon is a concrete practice shape. It takes about three minutes." });
var SPECIAL = UK ? [
  sp({ sp: "mick", custom: 1, title: "EXERCISE MICK", name: "Readiness check", code: "EXERCISE MICK", tod: "dusk", wx: "fair", theme: "forest", len: 13000, tgt: "radar", ground: 1, need: 1, blurb: "A no-notice test of Quick Reaction Alert. The tannoy sounds, the clock starts: run, start all four, roll on to the runway, then stop when the Bomber Controller calls the stand-down.",
    fact: "Exercise Mick tested how fast the V-force could be made ready at its home bases. Crews could be called from their beds, brought to Readiness 02 with engines running, and sent rolling before they learned it was only a test. They were always told in time." }),
  sp({ sp: "sky", custom: 1, title: "EXERCISE SKYSHIELD II", name: "New York, 14 October 1961", code: "SKYSHIELD II", tod: "day", wx: "clear", theme: "forest", len: 13000, tgt: "radar", cruise: "sky", need: 2, blurb: "North America tests its air defences, and eight Vulcans play the attackers at 56,000 feet. No weapons, only cunning: beat their radar with your jammers and their fighters with Window, and slip through to the coast.",
    fact: "This really happened. On 14 October 1961 eight Vulcan B.2s of 27 and 83 Squadrons, from Bermuda and Lossiemouth, flew against the whole North American air defence system at 56,000 feet. Every airliner over the USA and Canada was grounded for the day. The Vulcans got through, and one landed at Plattsburgh, New York, while the fighters were still chasing its jamming friends." }),
  sp({ sp: "finn", custom: 1, title: "EXERCISE MICKY FINN", name: "Dispersal and recall", code: "MICKY FINN", tod: "dusk", wx: "fair", theme: "forest", len: 13000, tgt: "radar", cruise: "recall", need: 3, blurb: "The whole V-force scatters to airfields all over Britain, then scrambles towards its start line. Fly the turning points, listen for the Bomber Controller, and turn back the moment a true recall arrives.",
    fact: "Micky Finn exercises scattered the V-force to small airfields round Britain so that no single attack could catch it. Bombers flew out under positive control: without a checked order to go on, every crew had to turn back. After the Cuban crisis, Bomber Command came down from its high alert on 5 November 1962." })
] : [
  sp({ sp: "coco", custom: 1, title: "COCO ALERT", name: "Klaxon drill", code: "COCO EXERCISE", tod: "dusk", wx: "fair", theme: "forest", len: 13000, tgt: "radar", ground: 1, need: 1, blurb: "The klaxon does not say if it is real. Run, start all eight, roll on to the runway, then chop the power when the command post calls the stand-down. The stopwatch is running.",
    fact: "SAC tested its alert crews all the time. In a Bravo exercise they started engines. In a Coco exercise they taxied to the runway and began to roll before throttling back. Crews treated every klaxon as real, because they were never told first." }),
  sp({ sp: "oil", custom: 1, title: "OIL BURNER ROUTE", name: "Low-level training route", code: "OIL BURNER", tod: "day", wx: "fair", theme: "forest", len: 17000, tgt: "radar", coast: 1, gates: 11, need: 2, blurb: "A peacetime race through the hills back home in the United States. Fly the gates low and fast, then make a radar-scored bomb run. Nothing leaves the bay: the scoring radar listens for a tone, and works out where a bomb would have landed.",
    fact: "SAC opened its Oil Burner low-level routes in 1959. Bombers flew them to a Radar Bomb Scoring site, some of them mounted on trains so that crews could never learn the scenery. The bomber sent a steady radio tone, cut it at the moment of release, and the site plotted the score." }),
  sp({ sp: "chrome", custom: 1, title: "CHROME DOME", name: "Airborne alert and recall", code: "CHROME DOME", tod: "dusk", wx: "clear", theme: "forest", len: 13000, tgt: "radar", cruise: "recall", refuel: 1, need: 3, blurb: "A 24-hour airborne alert over the ocean, October 1962. Fill up from the tanker, fly the turning points and wait for orders. When a true recall comes, check it and bring her home.",
    fact: "During the Cuban crisis about 65 armed B-52s were in the air at every moment of the day and night. They flew to a turning point and came back, unless a checked order told them to go on. No such order ever came. In late November 1962 SAC stood down and the crews went home to their families." })
];
var ALLSP = SPECIAL.concat([TRAIN]);
function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
function dayNo(s) { var a = s.split("-"); return Math.round(Date.UTC(+a[0], a[1] - 1, +a[2]) / 864e5); }
function seeded(seed, fn) { var old = Math.random, s = (seed * 48271) % 2147483647 || 7; Math.random = function () { return (s = s * 16807 % 2147483647) / 2147483647; }; try { return fn(); } finally { Math.random = old; } }
var RULES = [["Their radar is sharp today", { radarK: 1.4 }], ["Fighters in pairs", { pairs: 1 }], ["Fog waiting at home", { fog: 1 }], ["The radars take turns", { blink: 1 }], ["A radar wall", { wall: 1 }], ["Thick weather hides you", { murk: 1700, wx: "snow", theme: "snow" }]];
function daily() {
  var d = today(), n = dayNo(d); return seeded(n * 97 + 13, function () {
    var r = pick(RULES), m = { sp: "daily", seed: n * 31 + 5, title: "DAILY CHALLENGE", name: pick(["Coastal Battery", "Inland Airfield", "Radar Control Centre", "Rocket Range", "Naval Yard"]), code: d.split("-").reverse().join("/"), tod: pick(["day", "dusk", "night"]), wx: pick(["clear", "fair", "rain", "storm"]), theme: pick(["tundra", "forest", "snow", "mountain"]), len: 15000 + Math.floor(Math.random() * 5) * 1000, radars: 3 + Math.floor(Math.random() * 3), sams: 2 + Math.floor(Math.random() * 3), patrol: 1 + Math.floor(Math.random() * 2), alert: [1, 2, 2], samRe: 12, tgt: pick(["radar", "airfield", "hq", "pens", "missiles"]), lv: 4, coast: 1, ch: { tw: "Today's rule: " + r[0].charAt(0).toLowerCase() + r[0].slice(1) + ".", ob: [pick(["photo", "low5", "cm"]), pick(["tot", "silent", "nohit"])], ev: [pick(["engine", "ice", "fix", "door"])] } };
    for (var k in r[1]) if (k === "wx" || k === "theme") m[k] = r[1][k]; else m.ch[k] = r[1][k];
    m.blurb = "Everyone gets the same weather, the same defences and the same route today. You start at the enemy coast. How high can you score before midnight?"; return m;
  });
}

/* ================= routes and defences ================= */
var RN = [
  { n: "PLANNED ROUTE", d: "The navigator's choice. It zigzags between the worst of the defences.", pay: 1, gun: 0, pat: 0 },
  { n: "STRAIGHT IN", d: "The shortest way, through the thick of it. Pays a quarter more.", pay: 1.25, gun: 1, pat: 0 },
  { n: "WIDE SWEEP", d: "The long way round, far from most sites, but fighters patrol the gap and it burns more fuel.", pay: 0.9, gun: -2, pat: 1 }
];
function segD(x, z, a, b) { var dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); }
function pathD(x, z, R) { return Math.min(segD(x, z, R[0], R[1]), segD(x, z, R[1], R[2]), segD(x, z, R[2], R[3])); }
function pathL(R) { var l = 4200; for (var i = 0; i < 3; i++) l += Math.hypot(R[i + 1].x - R[i].x, R[i + 1].z - R[i].z); return l; }
function along(R, t) { var f = t * 3, i = Math.min(2, Math.floor(f)), u = f - i; return { x: lerp(R[i].x, R[i + 1].x, u), z: lerp(R[i].z, R[i + 1].z, u) }; }
function start() { // called as a mission is chosen, before its briefing
  clear(); nx = null; $("debBox").innerHTML = "";
  var m = G.mis, c = m.ch || (m.sp ? {} : CH[G.mi]) || {}, R = G.route, L = m.len, i, r = G.run = { ch: c, sites: [], routes: [], ri: 0, trk: [], hits: [], detMax: 0, seenT: 0, seenLeg: [0, 0, 0, 0, 0], ob: (c.ob || []).map(function (id) { return { id: id, s: 0 }; }), evs: [], ev: null, rows: [], t0: 0, gate: 0 };
  function lay() {
    var t, p, off;
    if (c.wall) { for (i = 0; i < m.radars; i++) r.sites.push({ type: "radar", x: (i - (m.radars - 1) / 2) * 2500 + rnd(-350, 350), z: -L * 0.42 + rnd(-500, 500) }); }
    else for (i = 0; i < m.radars; i++) put("radar", (i + 0.5) / m.radars * 0.95);
    for (i = 0; i < m.sams; i++) if (c.ring && i < 3) { t = rnd(0, 0.6) + i * 2.1; r.sites.push({ type: "sam", x: R[3].x + Math.cos(t) * 2900, z: R[3].z + Math.sin(t) * 2900 }); } else put("sam", 0.18 + (i + 0.5) / m.sams * 0.8);
    function put(type, t) { p = along(R, t); var mid = R[3].x * t, s = p.x > mid ? -1 : 1; if (Math.random() < 0.3) s = -s; off = rnd(1300, 3600) * s; r.sites.push({ type: type, x: p.x + off, z: p.z + rnd(-500, 500) }); }
    // the three ways in
    var ws = 0; r.sites.forEach(function (q) { ws += q.x > R[3].x * (-q.z / L) ? 1 : -1; }); var sd = ws > 0 ? -1 : 1;
    r.routes = [R, [R[0], { x: R[3].x * 0.33 + rnd(-350, 350), z: -L * 0.34 }, { x: R[3].x * 0.68 + rnd(-350, 350), z: -L * 0.68 }, R[3], R[4]], [R[0], { x: sd * rnd(4700, 5400), z: -L * 0.3 }, { x: R[3].x * 0.5 + sd * rnd(4700, 5400), z: -L * 0.74 }, R[3], R[4]]];
    var ph = along(R, rnd(0.42, 0.6)), sg = Math.random() < 0.5 ? -1 : 1; r.photo = { x: ph.x + sg * rnd(500, 850), z: ph.z, y: 0, label: "PHOTO" }; if (!r.ob.some(function (o) { return o.id === "photo"; })) r.photo = null;
    var n = c.ev ? c.ev.slice() : []; if (!m.sp && X.real() && G.mi >= 3) { var q = ["engine", "ice", "fix", "door"].filter(function (k) { return n.indexOf(k) < 0; }); n.push(pick(q)); }
    n = n.filter(function (k) { return k !== "ice" || /rain|snow|storm/.test(m.wx) || m.theme === "snow"; }); var at = [rnd(0.26, 0.4), rnd(0.52, 0.66), rnd(0.74, 0.82)], j = 0; n.forEach(function (k) { r.evs.push({ k: k, at: k === "door" ? 9 : at[j++] }); });
  }
  if (m.seed) seeded(m.seed, lay); else lay();
  G.murk = c.murk || 0; route(0); r.fuelK = Math.min(1, 110 / r.par);
}
function route(i) {
  var r = G.run, m = G.mis; r.ri = i; G.route = r.routes[i]; G.gunK = RN[i].gun; r.patrol = (m.patrol0 == null ? (m.patrol0 = m.patrol) : m.patrol0) + (m.sp && m.sp !== "daily" ? 0 : RN[i].pat); m.patrol = r.patrol; r.par = pathL(G.route) / (X.real() ? 146 : 152) + 4;
  if (r.photo) { var p = along(G.route, 0.5), q = r.photo; if (r.px == null) { r.px = q.x; r.pz = q.z; } q.x = r.px; q.z = r.pz; if (pathD(q.x, q.z, G.route) > 1300) { q.x = p.x + (r.px > p.x ? 700 : -700); q.z = p.z; } }
}
function threat(R) { var a = 0, b = 0; G.run.sites.forEach(function (s) { if (pathD(s.x, s.z, R) < 3300) { if (s.type === "sam") b++; else a++; } }); return [a, b]; }

/* ================= the chart: used for the briefing and the debrief ================= */
function chart(cv, o) {
  o = o || {}; var r = G.run, R = G.route, m = G.mis, w = cv.width = innerWidth < 560 ? 740 : 1120, h = cv.height = innerWidth < 560 ? 430 : o.debrief ? 520 : 440, x = cv.getContext("2d"), L = m.len, zoom, i;
  var x0 = 1e9, x1 = -1e9; r.routes.forEach(function (Q) { Q.forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); }); }); r.sites.forEach(function (s) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); });
  if (o.debrief) r.trk.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }); x0 = Math.max(x0, -13000); x1 = Math.min(x1, 13000);
  zoom = Math.min((w - 70) / (L + 5600), (h - 60) / (x1 - x0 + 1400)); var cx = (x0 + x1) / 2, ox = 40 + ((w - 70) - (L + 5600) * zoom) / 2;
  function U(z) { return ox + (3000 - z) * zoom; } function V(q) { return h / 2 + (q - cx) * zoom; }      // north is to the right: we fly from left to right
  x.fillStyle = "#e7dcb9"; x.fillRect(0, 0, w, h);
  if (r.hills) { x.globalAlpha = 0.85; x.drawImage(r.hills.c, U(r.hills.z0), V(r.hills.x0), (r.hills.z0 - r.hills.z1) * zoom, (r.hills.x1 - r.hills.x0) * zoom); x.globalAlpha = 1; }
  // the sea, with a ruled coast like an old chart
  var sx = U(-500); x.fillStyle = "#a9c3c9"; x.beginPath(); x.moveTo(0, 0); for (i = 0; i <= 20; i++) x.lineTo(sx + Math.sin(i * 1.7 + (m.len % 7)) * 7 + Math.sin(i * 0.6) * 9, i / 20 * h); x.lineTo(0, h); x.closePath(); x.fill(); x.strokeStyle = "#5d7d86"; x.lineWidth = 2.5; x.stroke(); x.save(); x.clip(); x.lineWidth = 1; for (i = 1; i < 6; i++) { x.globalAlpha = 0.4 - i * 0.06; x.translate(-6 - i, 0); x.stroke(); } x.restore();
  x.strokeStyle = "rgba(90,70,30,.2)"; x.lineWidth = 1; for (i = -2; i < 40; i++) { x.beginPath(); x.moveTo(U(i * -2000), 0); x.lineTo(U(i * -2000), h); x.stroke(); } for (i = -8; i < 9; i++) { x.beginPath(); x.moveTo(0, V(i * 2000)); x.lineTo(w, V(i * 2000)); x.stroke(); }
  function line(Q, n, col, wd, dash) { x.strokeStyle = col; x.lineWidth = wd; x.setLineDash(dash || []); x.lineJoin = "round"; x.beginPath(); x.moveTo(U(2600), V(Q[0].x + (Q[1].x - Q[0].x) / (Q[1].z - Q[0].z) * 2600)); for (var k = 0; k < n; k++) x.lineTo(U(Q[k].z), V(Q[k].x)); x.stroke(); x.setLineDash([]); }
  if (!o.debrief) r.routes.forEach(function (Q, k) { if (k !== r.ri) line(Q, 4, "rgba(60,50,30,.4)", 3, [4, 8]); });
  // defences
  r.sites.forEach(function (s) { var a = U(s.z), b = V(s.x), c = s.type === "sam" ? "#b3321f" : "#8a5a00", rr = (s.type === "sam" ? 2600 : 3300) * zoom; if (s.x < x0 - 700 || s.x > x1 + 700) return;
    x.globalAlpha = 0.13; x.fillStyle = c; x.beginPath(); x.arc(a, b, rr, 0, TAU); x.fill(); x.globalAlpha = 0.5; x.strokeStyle = c; x.lineWidth = 1.5; x.setLineDash([3, 5]); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; x.lineWidth = 3; x.fillStyle = c;
    if (s.type === "sam") { x.beginPath(); x.moveTo(a, b - 10); x.lineTo(a + 10, b + 8); x.lineTo(a - 10, b + 8); x.closePath(); x.fill(); } else { x.beginPath(); x.arc(a, b, 4.5, 0, TAU); x.fill(); x.beginPath(); x.arc(a, b, 10, -2.4, -0.7); x.stroke(); x.beginPath(); x.arc(a, b, 16, -2.3, -0.8); x.stroke(); }
    if (s.dead) { x.strokeStyle = "#1d1a12"; x.beginPath(); x.moveTo(a - 12, b - 12); x.lineTo(a + 12, b + 12); x.moveTo(a + 12, b - 12); x.lineTo(a - 12, b + 12); x.stroke(); } });
  if (o.debrief) PLAY.guns().forEach(function (g) { x.strokeStyle = "#5a4a2a"; x.lineWidth = 2; var a = U(g.p.z), b = V(g.p.x); x.beginPath(); x.moveTo(a - 5, b); x.lineTo(a + 5, b); x.moveTo(a, b - 5); x.lineTo(a, b + 5); x.stroke(); });
  line(R, 4, o.debrief ? "rgba(40,60,110,.55)" : "#1f3f8a", o.debrief ? 2.5 : 5, o.debrief ? [9, 7] : null); if (!o.debrief) line([R[3], R[4]].map(function (p) { return p; }), 0, "#000", 1);
  x.strokeStyle = o.debrief ? "rgba(40,60,110,.55)" : "rgba(46,120,70,.8)"; x.lineWidth = 3; x.setLineDash([8, 7]); x.beginPath(); x.moveTo(U(R[3].z), V(R[3].x)); x.lineTo(U(R[4].z), V(R[4].x)); x.stroke(); x.setLineDash([]);
  x.fillStyle = "#fff"; x.strokeStyle = "#1f3f8a"; x.lineWidth = 3; for (i = 1; i < 3; i++) { x.beginPath(); x.arc(U(R[i].z), V(R[i].x), 7, 0, TAU); x.fill(); x.stroke(); }
  if (r.photo) { var pa = U(r.photo.z), pb = V(r.photo.x); x.fillStyle = r.photo.done ? "#2e8b57" : "#1c6f9c"; x.fillRect(pa - 10, pb - 7, 20, 14); x.fillStyle = "#e7dcb9"; x.beginPath(); x.arc(pa, pb, 4.5, 0, TAU); x.fill(); }
  // target
  var ta = U(R[3].z), tb = V(R[3].x); x.strokeStyle = "#b31f1f"; x.lineWidth = 4; x.beginPath(); x.arc(ta, tb, 15, 0, TAU); x.moveTo(ta - 24, tb); x.lineTo(ta + 24, tb); x.moveTo(ta, tb - 24); x.lineTo(ta, tb + 24); x.stroke();
  x.font = "900 19px 'Courier New', monospace"; x.fillStyle = "#7a1410"; x.textAlign = "center"; x.fillText("TARGET", clamp(ta, 50, w - 50), tb + 46 > h - 6 ? tb - 32 : tb + 46); x.fillStyle = "#23563a"; var ea = U(R[4].z), eb = clamp(V(R[4].x), 18, h - 12); x.beginPath(); x.arc(ea, eb, 7, 0, TAU); x.fill(); x.fillText("EXIT", clamp(ea, 30, w - 30), eb > h / 2 ? eb - 14 : eb + 26);
  if (o.debrief) {
    x.lineWidth = 6; x.lineCap = "round"; x.strokeStyle = "rgba(255,250,230,.8)"; x.lineWidth = 9; x.beginPath(); r.trk.forEach(function (p, k) { if (k) x.lineTo(U(p[1]), V(p[0])); else x.moveTo(U(p[1]), V(p[0])); }); x.stroke();
    for (i = 1; i < r.trk.length; i++) { var p = r.trk[i - 1], q = r.trk[i]; x.lineWidth = 5; x.strokeStyle = q[3] ? "#d3281a" : q[2] > 130 ? "#c98512" : "#2b8a4c"; x.beginPath(); x.moveTo(U(p[1]), V(p[0])); x.lineTo(U(q[1]), V(q[0])); x.stroke(); }
    r.hits.forEach(function (g) { var a = U(g.z), b = V(g.x), k; x.fillStyle = "#d3281a"; x.strokeStyle = "#fff6d6"; x.lineWidth = 2; x.beginPath(); for (k = 0; k < 16; k++) { var an = k * TAU / 16, rr = k % 2 ? 6 : 13; x.lineTo(a + Math.cos(an) * rr, b + Math.sin(an) * rr); } x.closePath(); x.fill(); x.stroke(); });
  } else { x.fillStyle = "#1f3f8a"; x.save(); x.translate(U(1900), V(R[0].x + (R[1].x - R[0].x) / (R[1].z - R[0].z) * 1900)); x.rotate(Math.atan2(R[1].x - R[0].x, R[0].z - R[1].z)); x.beginPath(); x.moveTo(18, 0); x.lineTo(-12, -11); x.lineTo(-5, 0); x.lineTo(-12, 11); x.closePath(); x.fill(); x.restore(); }
  // scale and north
  x.fillStyle = x.strokeStyle = "#4a3f25"; x.lineWidth = 3; x.beginPath(); x.moveTo(24, h - 20); x.lineTo(24 + 5000 * zoom, h - 20); x.stroke(); x.font = "900 15px 'Courier New', monospace"; x.textAlign = "left"; x.fillText("5 km", 24, h - 28); x.textAlign = "center"; x.beginPath(); x.moveTo(w - 22, 26); x.lineTo(w - 44, 18); x.lineTo(w - 44, 34); x.closePath(); x.fill(); x.fillText("N", w - 56, 31);
  x.strokeStyle = "#7a6b46"; x.lineWidth = 6; x.strokeRect(0, 0, w, h);
}
function hillMap() { // a small shaded picture of the ground, for the debrief chart
  var m = G.mis, nx = 150, ny = 76, c = document.createElement("canvas"), x, d, z0 = 0, z1 = -m.len - 3000, x0 = -9000, x1 = 9000, i, j; c.width = nx; c.height = ny; x = c.getContext("2d"); d = x.createImageData(nx, ny); var prev = 0;
  for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { var y = W.H(lerp(x0, x1, j / ny), lerp(z0, z1, i / nx)), k = (j * nx + i) * 4, s = clamp((y - prev) * 0.35, -26, 26), v = clamp(y / 420, 0, 1); prev = y; if (y < 4) { d.data[k] = 150; d.data[k + 1] = 178; d.data[k + 2] = 184; } else { d.data[k] = 226 - v * 66 + s; d.data[k + 1] = 218 - v * 86 + s; d.data[k + 2] = 178 - v * 82 + s; } d.data[k + 3] = 255; }
  x.putImageData(d, 0, 0); G.run.hills = { c: c, x0: x0, x1: x1, z0: z0, z1: z1 };
}

/* ================= styles and extra screens ================= */
var css = document.createElement("style"); css.textContent =
  ".trio{display:flex;gap:8px;margin:0 0 12px}.trio button{flex:1;border:0;border-radius:14px;padding:9px 4px 8px;font-family:var(--display);font-size:13px;letter-spacing:.5px;color:#fff;background:linear-gradient(180deg,#46586b,#2c3a49);box-shadow:0 5px 0 #1a2430;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}.trio button:active{transform:translateY(3px);box-shadow:0 2px 0 #1a2430}.trio svg{width:26px;height:26px}.trio small{font-family:var(--body);font-weight:900;font-size:10px;color:#ffcb3d;letter-spacing:0}" +
  "#mapWrap{margin:10px 0 0}#mapWrap canvas,.dmap{width:100%;display:block;border-radius:4px}.legend{display:flex;flex-wrap:wrap;gap:3px 12px;font:900 11px/1.4 var(--body);margin:5px 0 0;color:#4a3f25}.legend i{display:inline-block;width:14px;height:4px;border-radius:2px;margin-right:5px;vertical-align:middle}" +
  ".routes{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin:8px 0 0}.routes button{border:2px solid #9c8b5e;border-radius:8px;background:#f7f0d9;color:#2a2416;padding:7px 6px;font:800 11px/1.3 var(--body);text-align:left}.routes button b{display:block;font-family:var(--display);font-weight:400;font-size:13px;letter-spacing:.3px}.routes button.on{border-color:#1f3f8a;background:#dfe7f6;box-shadow:0 0 0 2px rgba(31,63,138,.35)}.routes em{font-style:normal;display:block;color:#7a5a10;margin-top:2px}" +
  ".obl{margin:8px 0 0;border-top:2px dashed #b9a877;padding-top:7px}.obl div{display:flex;gap:7px;align-items:flex-start;margin:2px 0}.obl i{flex:none;width:15px;height:15px;border:2px solid currentColor;border-radius:3px;margin-top:1px;font:900 12px/11px var(--body);text-align:center}.obl i.x{opacity:.45}.obl b{margin-left:auto;white-space:nowrap}" +
  ".twist{margin:8px 0 0;background:#fff6d6;border-left:5px solid #c8961c;padding:6px 9px;font:800 13px/1.4 var(--body)}" +
  "#pauseOb{background:rgba(255,255,255,.06);border-radius:12px;padding:8px 12px;margin:8px 0 12px;font-weight:800;font-size:14px}#pauseOb .obl{border:0;margin:0;padding:0}" +
  "#train{position:absolute;left:50%;top:calc(max(10px,env(safe-area-inset-top)) + 84px);transform:translateX(-50%);width:min(430px,56vw);background:#efe6c9;color:#231e12;border:3px solid #7a6b46;border-radius:10px;padding:8px 12px 9px;font-weight:800;font-size:14px;line-height:1.35;box-shadow:0 8px 22px rgba(0,0,0,.45);text-align:center}#train small{display:block;font:900 10px/1.2 var(--body);letter-spacing:1px;color:#8a6a1a}#train b{font-family:var(--display);font-weight:400;font-size:18px;display:block}#train kbd{font:900 13px 'Courier New',monospace;background:#1d1a12;color:#ffcb3d;border-radius:4px;padding:1px 6px}#train .tb2{height:6px;border-radius:3px;background:rgba(0,0,0,.15);margin-top:6px;overflow:hidden}#train .tb2 i{display:block;height:100%;width:0;background:#2e9e4f}#train.ok{border-color:#2e9e4f;background:#e0f0d8}#trSkip{position:absolute;right:max(12px,env(safe-area-inset-right));top:calc(max(10px,env(safe-area-inset-top)) + 58px);pointer-events:auto;background:var(--panel);border:2px solid var(--line);border-radius:12px;color:#fff;font-weight:900;font-size:12px;padding:7px 11px}" +
  "#choice{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,92vw);pointer-events:auto;background:#efe6c9;color:#231e12;border:3px solid #7a6b46;border-radius:12px;padding:14px 16px;box-shadow:0 20px 60px rgba(0,0,0,.6);z-index:9;font-weight:800;font-size:14px;line-height:1.4}#choice h4{margin:0 0 4px;font-family:var(--display);font-weight:400;font-size:21px}#choice .cb{display:flex;gap:10px;margin-top:10px}#choice button{flex:1;border:0;border-radius:12px;padding:10px;font:800 12px/1.3 var(--body);color:#fff;background:linear-gradient(180deg,#5aa9ff,#2b74d6);box-shadow:0 4px 0 #1a4c91}#choice button b{display:block;font-family:var(--display);font-weight:400;font-size:17px}#choice button+button{background:linear-gradient(180deg,#ffd255,#f39a12);box-shadow:0 4px 0 #a85f00;color:#3b2100}" +
  "#frost{position:absolute;inset:0;pointer-events:none;opacity:0;background-size:100% 100%}" +
  "#mini{position:absolute;left:50%;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 150px);transform:translateX(-50%);width:min(420px,88vw);pointer-events:auto;background:linear-gradient(180deg,#34383d,#1f2226);border:2px solid #4a5057;border-radius:12px;padding:10px 12px;box-shadow:0 8px 24px rgba(0,0,0,.55);font-weight:900;font-size:13px;text-align:center;color:#e6eaee}#mini .rpm{position:relative;height:26px;border-radius:6px;background:#0c0d0e;border:2px solid #5b626a;margin:7px 0;overflow:hidden}#mini .rpm i{position:absolute;top:0;bottom:0;background:linear-gradient(180deg,#6dffa0,#1fa64b)}#mini .rpm b{position:absolute;top:-2px;bottom:-2px;width:5px;margin-left:-2.5px;background:#ffcb3d;box-shadow:0 0 8px #ffcb3d}#mini .lm{display:flex;justify-content:center;gap:7px}#mini .lm span{flex:1;border-radius:6px;background:#17191c;border:1px solid #0a0a0a;color:#8a929a;padding:5px 2px;font:900 11px/1.2 'Courier New',monospace}#mini .lm span.on{color:#022b10;background:radial-gradient(circle,#8dffb0,#1fa64b)}#mini .sw{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:7px}#mini .sw button{border:2px solid #5b626a;border-radius:9px;background:#23272c;color:#fff;font:900 13px/1.2 var(--body);padding:11px 6px}#mini .sw button.ok{background:#1fa64b;border-color:#8dffb0}#mini .sw button.no{background:#a3160d}" +
  "#breath{position:absolute;left:50%;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 60px);transform:translateX(-50%);width:150px;font-weight:900;font-size:10px;letter-spacing:1px;text-align:center;color:#fff;text-shadow:0 1px 2px #000}" +
  ".rankc{display:flex;gap:14px;align-items:center;background:rgba(255,255,255,.06);border:2px solid var(--line);border-radius:14px;padding:11px 13px;margin:0 0 12px}.rankc svg{width:64px;height:64px;flex:none}.rankc .tx{flex:1;font-weight:800;font-size:13px;color:var(--muted)}.rankc .tx b{display:block;font-family:var(--display);font-weight:400;font-size:21px;color:#fff}.rankc .bar{margin:6px 0 4px}.rankc .bar i{background:var(--gold)}" +
  ".meds{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:9px;margin:0 0 14px}.med{background:rgba(255,255,255,.05);border:2px solid var(--line);border-radius:12px;padding:9px 6px;text-align:center;font-weight:800;font-size:11px;color:var(--muted);line-height:1.25}.med b{display:block;color:#fff;font-size:13px;margin:3px 0 2px}.med svg{width:50px;height:76px}.med.off svg{filter:grayscale(1) brightness(.55);opacity:.6}.med.off b{color:var(--muted)}.sts{display:grid;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));gap:8px;margin:0 0 14px}.sts div{background:rgba(255,255,255,.05);border-radius:10px;padding:8px;text-align:center;font-weight:800;font-size:11px;color:var(--muted)}.sts b{display:block;color:#fff;font-size:18px}" +
  ".deb{background:#efe6c9;color:#231e12;border:3px solid #7a6b46;border-radius:10px;padding:10px 12px;margin:0 0 12px;font-weight:800;font-size:13px;line-height:1.4}.deb h4{margin:0 0 6px;font-family:var(--display);font-weight:400;font-size:17px}.deb ul{margin:7px 0 0;padding-left:18px}.earn{display:flex;gap:10px;align-items:center;background:linear-gradient(90deg,rgba(255,203,61,.22),rgba(255,203,61,.05));border:2px solid var(--gold);border-radius:12px;padding:7px 12px;margin:0 0 9px;font-weight:800;font-size:13px}.earn svg{width:34px;height:50px;flex:none}.earn b{display:block;color:var(--gold);font-size:15px}.mis .ob{color:#7fd4ff;font-size:13px;letter-spacing:1px}.mis.sp .n svg{width:30px;height:30px;vertical-align:middle}" +
  "#mprog{display:block;font:900 11px/1.2 var(--body);color:#7fd4ff}" +
  "#hud:has(#train:not(.hide)) #radio{display:none}" +
  // upright phones: one thing per place, nothing on top of anything else
  "@media (max-width:560px) and (min-height:501px){#hudTop{flex-wrap:wrap;gap:7px}#hudTop .hgroup:first-child{order:2;width:100%}#hudTop .hgroup:last-child{order:1;margin-left:auto}#objPill{max-width:none;flex:1;min-width:0;padding:3px 10px}.g small{white-space:nowrap;font-size:9px;letter-spacing:0}#director{top:auto;transform:none;right:12px;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 150px)}#misTxt{display:none}#objTxt{font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#hudTop .icon-btn{height:38px;min-width:38px}#scorePill{padding:2px 8px}" +
  "#radarMeter{left:12px;transform:none;width:calc(100vw - 268px);top:calc(max(10px,env(safe-area-inset-top)) + 4px)}#radarMeter small{white-space:nowrap;font-size:9px}#gauges{top:calc(max(10px,env(safe-area-inset-top)) + 82px)}#wpt{left:auto;right:12px;transform:none;top:calc(max(10px,env(safe-area-inset-top)) + 82px);white-space:nowrap}#nerve{left:auto;right:12px;transform:none;top:calc(max(10px,env(safe-area-inset-top)) + 120px)}#bayCam{top:calc(max(10px,env(safe-area-inset-top)) + 168px)}" +
  "#radio{top:calc(max(10px,env(safe-area-inset-top)) + 256px);bottom:auto!important;left:12px;right:12px;width:auto;max-width:none}#radio div:nth-last-child(n+3){display:none}#warn{font-size:21px;top:calc(max(10px,env(safe-area-inset-top)) + 338px)}#banner{top:44%;width:94vw}#ew,#h2s{top:calc(max(10px,env(safe-area-inset-top)) + 122px)}#ammo{top:calc(max(10px,env(safe-area-inset-top)) + 82px)!important}#gunScope{left:auto;right:12px;top:calc(max(10px,env(safe-area-inset-top)) + 150px);width:96px;height:96px}#hud:has(#ew:not(.hide)) #nerve,#hud:has(#gun:not(.hide)) #nerve,#hud:has(#gun:not(.hide)) #wpt{display:none}#hud:has(#gun:not(.hide)) #radio{top:calc(max(10px,env(safe-area-inset-top)) + 300px)}#hud:has(#ew:not(.hide)) #radio{top:calc(max(10px,env(safe-area-inset-top)) + 408px)}#hud:has(#ew:not(.hide)) #warn,#hud:has(#gun:not(.hide)) #warn{top:calc(max(10px,env(safe-area-inset-top)) + 480px)}" +
  "#bigAct{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 286px);font-size:19px;padding:12px 18px}#train{top:calc(max(10px,env(safe-area-inset-top)) + 252px);width:92vw;font-size:13px}#trSkip{top:calc(max(10px,env(safe-area-inset-top)) + 166px);right:12px}#mini{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 356px)}#breath{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 226px)}#hud:has(#mini:not(.hide)) #radio{display:none}}" +
  "@media (max-width:560px),(max-height:500px){body:has(#hud:not(.hide)) .gha-pill{display:none}#hud.landing #bigAct{left:auto;right:max(12px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));transform:none;font-size:16px;padding:12px 14px}}" +
  "@media (max-width:560px){.routes{grid-template-columns:1fr}.routes button b{display:inline}.trio button{font-size:11.5px}}" +
  "@media (max-height:500px){#banner{top:53%}#objPill{max-width:calc(50vw - 146px)}#objTxt{font-size:12px;line-height:1.15}#train{top:calc(max(8px,env(safe-area-inset-top)) + 70px);width:min(320px,42vw);font-size:12px;padding:5px 9px}#train b{font-size:14px}#mini{bottom:auto;top:calc(max(10px,env(safe-area-inset-top)) + 62px);padding:7px 10px}#mini .sw button{padding:8px 5px;font-size:12px}#breath{bottom:14px}#choice{padding:9px 12px;font-size:12px}#choice h4{font-size:17px}#trSkip{top:calc(max(10px,env(safe-area-inset-top)) + 54px)}}";
document.head.appendChild(css);
function el(tag, id, par, html, before) { var e = document.createElement(tag); e.id = id; e.innerHTML = html || ""; if (before) par.insertBefore(e, before); else par.appendChild(e); return e; }
["frost", "train", "choice", "mini", "breath"].forEach(function (id) { el("div", id, $("hud"), "", id === "frost" ? $("hud").firstChild : null).className = "hide"; }); $("breath").innerHTML = 'BREATH<div class="bar"><i id="brBar"></i></div>'; $("frost").classList.remove("hide");
el("button", "trSkip", $("hud"), "SKIP TRAINING").className = "hide"; $("trSkip").onclick = function () { S.tr = 1; Y.save(); Y.quit(); };
var IC = { day: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3" fill="none" stroke="#fff" stroke-width="2"/><path d="M3 10H21M8 2V7M16 2V7" stroke="#fff" stroke-width="2"/><path d="M12 11.5l1.2 2.6 2.8.3-2.1 1.9.6 2.8L12 17.7 9.5 19.1l.6-2.8L8 14.4l2.8-.3z" fill="#ffcb3d"/></svg>',
  ex: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="13.5" r="8"/><path d="M12 13.5L15.5 10M12 5.5V2.5M9.5 2.5H14.5M18 6.5L19.8 4.8" stroke-linecap="round"/><circle cx="12" cy="13.5" r="1.4" fill="#ffcb3d" stroke="none"/></svg>',
  rec: '<svg viewBox="0 0 24 24"><path d="M7 2H17L14.5 10H9.5Z" fill="#c2432f"/><path d="M11 2H13L12.6 10H11.4Z" fill="#fff"/><circle cx="12" cy="16" r="6" fill="#ffcb3d" stroke="#8a5a00" stroke-width="1.2"/><path d="M12 12.4l1.1 2.4 2.6.3-1.9 1.8.5 2.6-2.3-1.3-2.3 1.3.5-2.6-1.9-1.8 2.6-.3z" fill="#8a5a00"/></svg>',
  tr: '<svg viewBox="0 0 24 24"><path d="M2 13L22 3L16 21L11 15Z" fill="#fff"/><path d="M11 15L22 3L8 13.5L9 20Z" fill="#9fb4c8"/></svg>' };
function screen(id, html) { var e = el("div", id, document.body, '<div class="card">' + html + "</div>", $("scrResult")); e.className = "screen hide"; return e; }
screen("scrEx", '<h3>Exercises and special flights</h3><p class="muted">Peacetime flights as they really happened. Every one ends in a stand-down or a recall. They have their own best scores and do not change your mission total.</p><div id="exList"></div><button class="big grey" id="btnExBack">BACK</button>');
screen("scrRec", '<h3>Service record</h3><div id="recBox"></div><button class="big grey" id="btnRecBack">BACK</button>');
$("btnExBack").onclick = $("btnRecBack").onclick = function () { Y.screen("scrTitle"); };
(function () { // new buttons on the title screen
  var t = document.createElement("button"); t.id = "btnTrain"; t.className = "big gold"; t.textContent = "FIRST FLIGHT TRAINING"; t.onclick = function () { fly(TRAIN); }; $("btnPlay").parentNode.insertBefore(t, $("btnPlay"));
  var d = document.createElement("div"); d.className = "trio"; d.innerHTML = '<button id="btnDaily">' + IC.day + 'DAILY<small id="dayTxt"></small></button><button id="btnEx">' + IC.ex + 'EXERCISES<small id="exTxt"></small></button><button id="btnRec">' + IC.rec + 'RECORD<small id="recTxt"></small></button>'; var row = $("btnMissions").parentNode; row.parentNode.insertBefore(d, row.nextSibling);
  $("btnDaily").onclick = function () { fly(daily()); }; $("btnEx").onclick = function () { drawEx(); Y.screen("scrEx"); }; $("btnRec").onclick = function () { drawRec(); Y.screen("scrRec"); };
  el("div", "pauseOb", $("scrPause").firstElementChild, "", $("btnResume")); el("div", "debBox", $("btnNext").parentNode, "", $("btnNext"));
})();
function fly(m) { Y.audio(); Y.start(m); }
function title() { // refreshes the labels whenever the title screen is shown
  $("btnTrain").classList.toggle("hide", !!S.tr || S.flown > 2); var d = S.daily, k = 0; $("dayTxt").textContent = d.d === today() ? "best " + fmt(d.best) : "new today"; SPECIAL.forEach(function (m) { k += (S.sp[m.sp] || {}).s || 0; }); $("exTxt").textContent = k + " / 9 stars"; $("recTxt").textContent = RANK[rank()][1];
}
function row(m, i) { var q = S.sp[m.sp] || {}, lock = (S.unlocked || 1) < (m.need || 0); return '<button class="mis sp' + (lock ? " lock" : "") + '" data-i="' + i + '"' + (lock ? " disabled" : "") + '><span class="n">' + (m.sp === "train" ? IC.tr : IC.ex) + '</span><span class="tx"><b>' + m.name + "</b><span>" + m.title + " · " + (lock ? "unlocks with mission " + m.need : q.b ? "best " + fmt(q.b) : m.sp === "train" ? (S.tr ? "done, fly it again any time" : "start here") : "not flown yet") + '</span></span><span class="s">' + (lock ? "🔒" : m.sp === "train" ? (S.tr ? "✓" : "") : "★★★".slice(0, q.s || 0) + "☆☆☆".slice(0, 3 - (q.s || 0))) + "</span></button>"; }
function drawEx() { var L = [TRAIN].concat(SPECIAL); $("exList").innerHTML = L.map(row).join(""); $("exList").querySelectorAll(".mis").forEach(function (b) { b.onclick = function () { fly(L[+b.dataset.i]); }; }); }
function misRow(i) { var n = 0, b = S.obj[i] || 0, c = CH[i].ob.length; for (var k = 0; k < c; k++) if (b & (1 << k)) n++; return n ? ' <i class="ob" style="font-style:normal" title="Side objectives done">' + "◆◆◆".slice(0, n) + "◇◇◇".slice(0, c - n) + "</i>" : ""; }

/* ================= rank and medals ================= */
var RANK = UK ? [[0, "Pilot Officer"], [400, "Flying Officer"], [1200, "Flight Lieutenant"], [2600, "Squadron Leader"], [5000, "Wing Commander"], [9000, "Group Captain"], [15000, "Air Commodore"]] : [[0, "Second Lieutenant"], [400, "First Lieutenant"], [1200, "Captain"], [2600, "Major"], [5000, "Lieutenant Colonel"], [9000, "Colonel"], [15000, "Brigadier General"]];
function rank(x) { x = x == null ? S.xp : x; var i = 0; while (i < RANK.length - 1 && x >= RANK[i + 1][0]) i++; return i; }
function badge(i) {
  var s = '<svg viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="10" fill="' + (UK ? "#3d4a5c" : "#2b3d5a") + '" stroke="#5f7084" stroke-width="2"/>';
  if (UK) { var bar = function (y, h) { s += '<rect x="6" y="' + (y - h / 2 - 1.5) + '" width="52" height="' + (h + 3) + '" fill="#11151b"/><rect x="6" y="' + (y - h / 2) + '" width="52" height="' + h + '" fill="#a9c4dc"/>'; }; [[[32, 3]], [[32, 7]], [[24, 7], [40, 7]], [[20, 7], [32, 3], [44, 7]], [[18, 7], [32, 7], [46, 7]], [[13, 7], [26, 7], [39, 7], [52, 7]], [[32, 18]]][i].forEach(function (b) { bar(b[0], b[1]); }); }
  else { var g = '<linearGradient id="rk' + i + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + (i === 0 || i === 3 ? "#ffe9a0" : "#ffffff") + '"/><stop offset="1" stop-color="' + (i === 0 || i === 3 ? "#c48a12" : "#93a1ae") + '"/></linearGradient>', f = 'fill="url(#rk' + i + ')" stroke="#1a2536" stroke-width="1.5"'; s += "<defs>" + g + "</defs>";
    if (i < 2) s += '<rect x="26" y="12" width="12" height="40" rx="2" ' + f + "/>"; else if (i === 2) s += '<rect x="17" y="12" width="11" height="40" rx="2" ' + f + '/><rect x="36" y="12" width="11" height="40" rx="2" ' + f + '/><path d="M28 21H36M28 43H36" stroke="#c9d2da" stroke-width="4"/>';
    else if (i < 5) s += '<path d="M32 55L33.5 45C40 49 45 46 44 41C51 42 54 36 49 32C55 28 52 20 45 22C46 15 39 11 35 15C34.500 11 33 9 32 8C31 9 29.500 11 29 15C25 11 18 15 19 22C12 20 9 28 15 32C10 36 13 42 20 41C19 46 24 49 30.500 45Z" ' + f + '/><path d="M32 14V50M32 26L41 21M32 26L23 21M32 37L43 34M32 37L21 34" stroke="#1a2536" stroke-opacity=".5" stroke-width="1.6" fill="none"/>';
    else if (i === 5) s += '<path d="M32 14C35 14 36 17 35 20C42 14 50 14 59 18C56 21 56 23 53 24C54 27 50 28 49 29C49 32 44 32 42 32C41 35 38 35 37 35L41 47L35 44L32 51L29 44L23 47L27 35C26 35 23 35 22 32C20 32 15 32 15 29C14 28 10 27 11 24C8 23 8 21 5 18C14 14 22 14 29 20C28 17 29 14 32 14Z" ' + f + "/>";
    else s += '<path d="' + star(32, 33, 22, 8.6) + '" ' + f + "/>"; }
  return s + "</svg>";
}
function star(cx, cy, r, q) { var p = "M"; for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? q : r; p += (cx + Math.cos(a) * k).toFixed(1) + " " + (cy + Math.sin(a) * k).toFixed(1) + (i < 9 ? "L" : "Z"); } return p; }
var SY = { star: star(25, 52, 13, 5.4), plane: "M25 38L27 45L39 52V55L27 52.500L26.500 60L30 63V65L25 63.500L20 65V63L23.500 60L23 52.500L11 55V52L23 45Z", ring: "M25 40A12 12 0 1 0 25.100 40ZM25 45A7 7 0 1 1 24.900 45ZM25 49.500A2.500 2.500 0 1 0 25.100 49.500Z", bolt: "M28 38L16 54H24L21 66L34 49H26Z", moon: "M30 40A13 13 0 1 0 36 58A11 11 0 0 1 30 40Z", wing: "M10 46C16 47 20 47 25 52C30 47 34 47 40 46C38 53 33 57 27 57L25 63L23 57C17 57 12 53 10 46Z", wire: "M15 40L17 64M35 40L33 64M11 44H39M12 50H38M14 57C20 61 30 61 36 57", shield: "M25 39L36 43C36 53 32 60 25 65C18 60 14 53 14 43Z", cloud: "M16 60A6 6 0 0 1 16 48A9 9 0 0 1 33 46A7 7 0 0 1 35 60ZM12 65H30M34 65H38", key: "M20 41A7 7 0 1 0 25 53L34 62L38 58L35 55L37 53L34 50L32 52L28 48A7 7 0 0 0 20 41ZM19 45A2.500 2.500 0 1 1 18.900 45Z", cal: "M14 42H36V64H14ZM14 48H36M19 39V44M31 39V44", ten: "M17 42V62M13 46L17 42M31 42A6 10 0 1 0 31.100 42Z" };
var MED = [
  ["first", "First Sortie", "Complete a mission", "wing", 2, ["#2b5aa8", "#fff", "#2b5aa8"]], ["bull", "Bullseye", "Put the weapon in the bullseye", "ring", 1, ["#b32d22", "#ffcb3d", "#b32d22"]], ["low", "Hedgehopper", "Reach a low-level bonus of x5", "plane", 1, ["#2f7a45", "#e9e6c0", "#2f7a45"]], ["feather", "Feather Touch", "Make a perfect landing", "wing", 1, ["#8fc3e8", "#fff", "#8fc3e8"]],
  ["wires", "Under the Wires", "Fly under power lines three times in one sortie", "wire", 1, ["#d98b1c", "#222", "#d98b1c"]], ["streak", "Five in a Row", "Beat five missiles in a row without a hit", "bolt", 1, ["#6a3fa0", "#ffcb3d", "#6a3fa0"]], ["night", "Night Owl", "Complete a night mission", "moon", 2, ["#1c2550", "#8fa8e0", "#1c2550"]], ["clean", "Not a Scratch", "Bring her home with a perfect hull", "shield", 1, ["#d8dde2", "#2b5aa8", "#d8dde2"]],
  ["real", "The Real Thing", "Complete a mission in Realistic", "shield", 0, ["#7a1410", "#d8a020", "#7a1410"]], ["fog", "Talk-Down", "Land by hand in thick fog", "cloud", 0, ["#7f8a94", "#fff", "#7f8a94"]], ["code", "Positive Control", "Check a true recall and turn back", "key", 0, ["#ffcb3d", "#1f3f8a", "#ffcb3d"]], ["obj", "Extra Mile", "Complete ten side objectives", "star", 1, ["#1c8a8a", "#fff", "#1c8a8a"]],
  ["daily", "Every Day", "Fly the daily challenge three days in a row", "cal", 1, ["#c2432f", "#fff", "#1f3f8a"]], ["drill", "Beat the Clock", "Three stars in the readiness drill", "bolt", 1, ["#e07a20", "#fff", "#e07a20"]], ["ten", "Full Tour", "Complete all ten missions", "ten", 0, ["#1f3f8a", "#ffcb3d", "#b32d22"]], ["all", "Thirty Stars", "Three stars on every mission", "star", 0, ["#ffcb3d", "#fff6d6", "#ffcb3d"]]
];
function medal(m) { var c = [["#fff0a8", "#e0a21a", "#8a5a00"], ["#ffffff", "#aab6c0", "#55626e"], ["#f3c195", "#b5713a", "#6a3a14"]][m[4]], r = m[5], id = "mg" + m[0], line = m[3] === "wire" || m[3] === "cal" || m[3] === "ten" || m[3] === "cloud";
  return '<svg viewBox="0 0 50 76"><defs><radialGradient id="' + id + '" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="' + c[0] + '"/><stop offset=".6" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></radialGradient></defs><path d="M9 0H41L33 32H17Z" fill="' + r[0] + '"/><path d="M19 0H31L28.500 32H21.500Z" fill="' + r[1] + '"/><path d="M14 0H17.500L20.500 32H19Z" fill="' + r[2] + '"/><path d="M36 0H32.500L29.500 32H31Z" fill="' + r[2] + '"/><path d="M9 0H41L40 4H10Z" fill="#000" opacity=".25"/><circle cx="25" cy="34" r="3.200" fill="none" stroke="' + c[1] + '" stroke-width="2"/><circle cx="25" cy="52" r="21" fill="url(#' + id + ')" stroke="' + c[2] + '" stroke-width="1.500"/><circle cx="25" cy="52" r="17.500" fill="none" stroke="' + c[2] + '" stroke-opacity=".5"/><path d="' + SY[m[3]] + '" fill="' + (line ? "none" : c[2]) + '" stroke="' + c[2] + '" stroke-width="' + (line ? 2.6 : 0.8) + '" stroke-linecap="round" stroke-linejoin="round" fill-rule="evenodd"/></svg>'; }
function drawRec() {
  var i = rank(), a = RANK[i], n = RANK[i + 1], got = 0; MED.forEach(function (m) { if (S.med[m[0]]) got++; });
  $("recBox").innerHTML = '<div class="rankc">' + badge(i) + '<div class="tx"><b>' + a[1] + "</b>" + (n ? '<div class="bar"><i style="width:' + Math.round((S.xp - a[0]) / (n[0] - a[0]) * 100) + '%"></i></div>' + fmt(n[0] - S.xp) + " points to " + n[1] : "The highest rank in the game") + "</div></div>" +
    '<div class="sts"><div><b>' + fmt(S.flown || 0) + "</b>sorties flown</div><div><b>" + fmt(S.wins || 0) + "</b>missions won</div><div><b>" + fmt(S.objN) + "</b>side objectives</div><div><b>" + got + " / " + MED.length + "</b>medals</div><div><b>" + fmt(S.daily.run || 0) + '</b>daily run</div></div><div class="meds">' + MED.map(function (m) { return '<div class="med' + (S.med[m[0]] ? "" : " off") + '">' + medal(m) + "<b>" + m[1] + "</b>" + m[2] + "</div>"; }).join("") + "</div>";
}

/* ================= the briefing ================= */
function brief(box) {
  var m = G.mis, r = G.run, h = box.querySelector("h4"), full = !m.custom, twist, d;
  if (m.sp) { h.textContent = m.title + (m.sp === "daily" ? ": " + m.code : ""); box.querySelectorAll("ul").forEach(function (u) { u.remove(); }); var last = box.lastElementChild; if (last && /opacity/.test(last.getAttribute("style") || "")) last.remove(); if (m.custom) { var t = h.nextElementSibling; t.textContent = m.name.toUpperCase(); box.querySelector(".stamp").textContent = m.sp === "train" ? "TRAINING" : "EXERCISE"; } }
  $("btnScramble").textContent = m.coast ? "TAKE THE CONTROLS" : "SCRAMBLE!"; $("btnBriefBack").onclick = function () { if (m.custom && m.sp !== "train") { drawEx(); Y.screen("scrEx"); } else Y.screen("scrTitle"); };
  twist = m.custom ? "" : r.ch.tw; if (twist) { d = document.createElement("div"); d.className = "twist"; d.innerHTML = twist; box.appendChild(d); }
  if (!full) return;
  d = document.createElement("div"); d.id = "mapWrap"; d.innerHTML = '<canvas id="briefMap" aria-label="Chart of the route"></canvas><div class="legend"><span><i style="background:#8a5a00"></i>radar</span><span><i style="background:#b3321f"></i>missile site</span><span><i style="background:#1f3f8a"></i>your route</span>' + (r.photo ? '<span><i style="background:#1c6f9c"></i>photograph this</span>' : "") + '</div><div class="routes">' + RN.map(function (q, i) { var th = threat(r.routes[i]), km = Math.round(pathL(r.routes[i]) / 1000); return '<button data-r="' + i + '"><b>' + q.n + "</b> " + q.d + "<em>" + km + " km · " + th[0] + " radar" + (th[0] === 1 ? "" : "s") + ", " + th[1] + " missile site" + (th[1] === 1 ? "" : "s") + " close by</em></button>"; }).join("") + '</div><div class="obl"><b>SIDE OBJECTIVES</b>' + r.ob.map(function (o, k) { return '<div><i>' + (S.obj[G.mi] & (1 << k) && !m.sp ? "✓" : "") + "</i><span data-ob='" + o.id + "'>" + obText(o.id) + "</span><b>" + MONEY + obPay() + "</b></div>"; }).join("") + "</div>";
  box.appendChild(d);
  function upd() { chart($("briefMap")); d.querySelectorAll("[data-r]").forEach(function (b) { b.classList.toggle("on", +b.dataset.r === r.ri); }); d.querySelectorAll("[data-ob]").forEach(function (b) { b.textContent = obText(b.dataset.ob); }); }
  d.querySelectorAll("[data-r]").forEach(function (b) { b.onclick = function () { route(+b.dataset.r); X.beep(700, 0.06, 0.05, "sine"); upd(); }; }); upd();
}
function go() { // the red button under the briefing: true if this file starts the flight itself
  var m = G.mis; if (!m.coast) return false; coast(m.sp === "train" ? "The practice range" : m.sp === "oil" ? "Entering the Oil Burner route" : "Hours later: the enemy coast"); return true;
}
function coast(t) { Y.screen(null); X.fade(t, G.mis.title ? G.mis.title : G.mis.code + " · " + G.mis.name, 1500, function () { Y.noPlane(); if (G.mis.seed) seeded(G.mis.seed + 3, Y.pen); else Y.pen(); }); }
function retry() { // another go at the low-level part, keeping the points from the scramble, the tanker and the code
  var sc = G.sc, old = G.run, i = old.ri; G.stats = { scrambleT: 0, refuelT: 0, disc: 0, codeOk: true, lowT: 0, bandits: 0, beat: 0, bull: false, hit: false }; G.sc = sc; PLAY.clear();
  old.trk = []; old.hits = []; old.detMax = 0; old.seenT = 0; old.seenLeg = [0, 0, 0, 0, 0]; old.ev = null; old.jets = 0; old.pat = 0; old.sites.forEach(function (s) { s.dead = false; }); old.evs.forEach(function (e) { e.done = 0; }); old.ob.forEach(function (o) { o.s = 0; }); if (old.photo) old.photo.done = false; old.relT = null; route(i); coast("Back to the enemy coast");
}

/* ================= the low-level run: events, objectives, the track ================= */
var trkT = 0, obT = 0, lock = null, ov = null, spotV = { x: 0, y: 0, z: 0, label: "" }, frost = 0, frostS = -1;
function setLock(label, fn, red) { lock = null; X.act(null); if (label) { X.act(label, fn, red); lock = label; } }
function penReady() { // the scene has just been built
  var m = G.mis, r = G.run; trkT = obT = 0; ov = null; lock = null; frost = 0; r.ev = null; r.photoK = 0; P().engK = 1; G.radarK = r.ch.radarK || 1; r.alt = 0; r.pat = 0; X.slow = 0; r.sites0 = X.sites().slice();
  show("train", false); show("trSkip", m.sp === "train"); show("choice", false); if (!m.custom) hillMap();
  if (r.photo) { r.photo.y = Math.max(2, W.H(r.photo.x, r.photo.z)) + 30; }
  if (m.safe) X.banner(m.sp === "train" ? "" : m.title, m.sp === "train" ? "" : "Follow the green gates, low and fast", m.sp === "train" ? 10 : 2600); if (m.gates) gates(m.gates); if (m.sp === "train") trainBegin(); if (r.ch.tw && !m.custom) setTimeout(function () { if (G.phase === "pen" && G.run === r && G.t < 12) say(CREW.nav, r.ch.tw, null); }, 5200);
}
var EV = {
  engine: { begin: function (e) { var n = 1 + Math.floor(Math.random() * (UK ? 4 : 8)); e.n = n; e.left = X.real() ? 10 : 14; say(CREW.co, "Oil pressure is dropping on number " + n + ". Shut it down before it burns!", "r", "Oil pressure dropping on number " + n + "!"); X.beep(520, 0.4, 0.07, "square"); setLock("SHUT DOWN No. " + n + (TOUCH ? "" : " (E)"), function () { P().engK *= UK ? 0.94 : 0.97; say("You", "Number " + n + " shut down. " + (UK ? "Three good engines left." : "Seven good engines left."), "g", "Number " + n + " shut down."); e.good = true; end(); }, true); ov = "Engine " + n + " is failing. Shut it down!"; },
    step: function (e, dt) { e.left -= dt; if (e.left <= 0) { end(); PLAY.startFire(); } } },
  ice: { begin: function (e) { e.v = 0; e.left = X.real() ? 24 : 17; say(CREW.co, "We're picking up ice. She's getting heavy!", "r", "We're picking up ice!"); setLock("ANTI-ICE ON" + (TOUCH ? "" : " (E)"), function () { iceOn(e, false); }, true); ov = "Icing up! Switch on the anti-ice!"; },
    step: function (e, dt) { if (!e.on) { e.v = Math.min(1, e.v + dt / (X.real() ? 9 : 14)); e.left -= dt; if (e.left <= 0) iceOn(e, true); } else { e.v -= dt / 6; if (e.v <= 0) { frost = 0; e.good = true; end(); say(CREW.co, "Ice is gone. She feels light again.", "g"); return; } } frost = e.v; } },
  fix: { begin: function (e) { e.hold = 0; e.t = 0; e.brg = null; say(CREW.nav, (UK ? "Green Satin has unlocked. " : "Doppler has lost its lock. ") + "I need a steady heading to find us again.", "r", "I've lost our fix. Fly a steady heading."); X.beep(300, 0.3, 0.05, "sine"); },
    step: function (e, dt) { var p = P(), w = G.route[Math.min(G.wpi, 4)], t; e.t -= dt; if (e.t <= 0 || e.brg == null) { e.t = 7; e.brg = Math.atan2(-(w.x - p.pos.x), -(w.z - p.pos.z)) + rnd(-0.05, 0.05); } var er = wrapA(e.brg - p.yaw), c = deg(p.yaw), q = deg(e.brg); if (Math.abs(er) < 0.2 || G.station !== 0) e.hold += dt; t = Math.abs(er) < 0.2 ? "steady " + Math.round(clamp(e.hold / (X.real() ? 11 : 7), 0, 1) * 100) + "%" : er > 0 ? "come left" : "come right"; ov = "No fix. Steer " + q + "° by compass"; $("wptTxt").textContent = c + "° · " + t; $("wptArrow").style.opacity = 0; Y.beacons(false);
      if (e.hold > (X.real() ? 11 : 7) || G.wpi >= 3) { e.good = true; end(); say(CREW.nav, "Got it! I have us on the chart again.", "g", "Got it. I have a fix."); PLAY.pop("FIX REGAINED", "g"); } }, end: function () { $("wptArrow").style.opacity = 1; Y.beacons(true); } },
  door: { begin: function (e) { e.v = 0.38; e.n = 0; X.burst(0.3, 160, 0.5, 2); say(UK ? "Nav radar" : "Radar navigator", "Bomb doors have jammed! Wind them open by hand!", "r", "Bomb doors have jammed! Wind them open!"); setLock("WIND THE DOORS" + (TOUCH ? " (TAP)" : " (E, E, E)"), function () { e.v += 0.095; X.beep(180 + e.v * 200, 0.07, 0.07, "triangle"); X.burst(0.08, 900, 0.2, 2); }, true); },
    step: function (e, dt) { e.v += dt * (X.real() ? 0.025 : 0.05); ov = "Doors " + Math.round(clamp(e.v, 0, 1) * 100) + "% open. Keep winding!"; G.doorK = Math.min(G.doorK, e.v); if (e.v >= 1) { G.doorK = 1; e.good = true; end(); say(UK ? "Nav radar" : "Radar navigator", "Doors are open! Well done.", "g", "Doors are open!"); } } }
};
function deg(yaw) { return ("00" + ((Math.round(-yaw / D2R) % 360 + 360) % 360)).slice(-3); }
function iceOn(e, crew) { if (e.on) return; e.on = 1; setLock(null); ov = "Anti-ice is on. The ice is melting"; say(crew ? CREW.co : "You", "Anti-ice on. Hot air to the wings.", crew ? null : "g", crew ? "Anti-ice on." : null); }
function begin(k) { var r = G.run; r.ev = { k: k }; EV[k].begin(r.ev); }
function end() { var r = G.run, e = r.ev; if (!e) return; r.ev = null; ov = null; if (lock) setLock(null); if (EV[e.k].end) EV[e.k].end(); if (e.good) { r.fixed = (r.fixed || 0) + 1; S.pay += 40; PLAY.pop("CREWMANSHIP +" + MONEY + "40", "g"); } }
function pen(dt) {
  var p = P(), r = G.run, m = G.mis, c = r.ch, R = G.route, i; if (p.dead) { if (r.ev) end(); frostSet(0); show("train", false); return; }
  var prog = clamp(-p.pos.z / m.len, 0, 1), seen = false, L = X.sites(); for (i = 0; i < L.length; i++) if (L[i].sees) seen = true;
  // the flight recorder
  if (seen) { r.seenT += dt; r.seenLeg[G.wpi] += dt; } r.detMax = Math.max(r.detMax, G.det); if ((trkT -= dt) <= 0) { trkT = 0.6; if (r.trk.length < 900) r.trk.push([p.pos.x, p.pos.z, Math.round(p.pos.y - Math.max(0, W.H(p.pos.x, p.pos.z))), seen ? 1 : 0]); }
  // mission characters
  if (c.blink) for (i = 0; i < L.length; i++) if (L[i].type === "radar") L[i].off = Math.floor(G.t / 7 + i * 0.5) % 2 === 1;
  if (c.jets && !r.jets && G.wpi === 3 && Math.hypot(R[3].x - p.pos.x, R[3].z - p.pos.z) < 7000) { r.jets = 1; for (i = 0; i < c.jets; i++) { var f = Y.fighter(false, A.set(R[3].x + 60 * i, W.H(R[3].x, R[3].z) + 40 + i * 20, R[3].z - 200 - i * 160)); f.cd = 7 + i * 5; f.ms = 1; } say(CREW.ew, "Two jets taking off from the target!", "r", "Two jets taking off from the target!"); }
  if (c.pairs && G.patrolDone > r.pat) { r.pat = G.patrolDone; if (X.fighters().length < (X.real() ? 6 : 4)) Y.fighter(true); say(CREW.ew, "There are two of them. Watch for the wingman!", "r"); }
  // photograph the marked site
  if (r.photo && !r.photo.done) { var q = r.photo, d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z); if (d < 420 && p.pos.y - W.H(p.pos.x, p.pos.z) < 190) { q.done = true; $("flash").style.transition = "opacity .25s"; $("flash").style.opacity = 0.5; setTimeout(function () { if (!G.flash) $("flash").style.opacity = 0; }, 60); X.beep(1800, 0.05, 0.06, "square"); X.burst(0.12, 3000, 0.25, 2); say(CREW.nav, "Camera running... got it! A lovely clear picture.", "g", "Got the photograph."); } }
  // things that go wrong, one at a time and never with a missile on the way
  if (r.ev) EV[r.ev.k].step(r.ev, dt);
  else if (!G.released && m.sp !== "train") for (i = 0; i < r.evs.length; i++) { var e = r.evs[i]; if (e.done) continue; if (e.k === "door" ? (G.doorsOpen && G.doorK > 0.36) : (prog > e.at && !PLAY.fire && !X.missiles().some(function (q) { return q.tgt === "plane"; }) && G.wpi < 4)) { e.done = 1; if (e.k === "fix" && G.wpi === 3) continue; begin(e.k); break; } }
  if (!r.ev || r.ev.k !== "ice") frost = Math.max(0, frost - dt * 0.4); frostSet(frost); p.iceK = frost;
  // side objectives
  if ((obT -= dt) < 0) { obT = 0.3; objs(false); }
  if (m.gates) gatesStep(dt); if (m.sp === "train") trainStep(dt);
}
function frostArt() { // ferns of ice growing in from the edges of the screen, drawn once when first needed
  var c = document.createElement("canvas"), x, i, w = c.width = 640, h = c.height = 400; x = c.getContext("2d"); var g = x.createRadialGradient(w / 2, h * 0.52, h * 0.3, w / 2, h * 0.52, w * 0.58); g.addColorStop(0, "rgba(220,236,246,0)"); g.addColorStop(0.55, "rgba(220,236,246,.3)"); g.addColorStop(1, "rgba(238,247,252,.92)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
  function fern(px, py, a, l, d) { var n = 7, k; for (k = 0; k < n; k++) { var qx = px + Math.cos(a) * l / n, qy = py + Math.sin(a) * l / n; x.globalAlpha = 0.5 * (1 - k / n) + 0.08; x.lineWidth = d === 0 ? 1.8 - k * 0.18 : 0.8; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy; a += rnd(-0.1, 0.1); if (d < 2 && k) { fern(px, py, a + rnd(0.6, 0.95), l * 0.34 * (1 - k / n), d + 1); fern(px, py, a - rnd(0.6, 0.95), l * 0.34 * (1 - k / n), d + 1); } } }
  x.strokeStyle = "#ffffff"; for (i = 0; i < 74; i++) { var t = Math.random() * 4, e = Math.floor(t), u = t - e, px = e === 0 ? u * w : e === 1 ? w : e === 2 ? u * w : 0, py = e === 0 ? 0 : e === 1 ? u * h : e === 2 ? h : u * h; fern(px, py, Math.atan2(h * 0.52 - py, w / 2 - px) + rnd(-0.5, 0.5), rnd(50, 150), 0); }
  $("frost").style.backgroundImage = "url(" + c.toDataURL() + ")"; frostArt.done = 1;
}
function frostSet(k) { if (k > 0 && !frostArt.done) frostArt(); k = Math.round(k * 50) / 50; if (k !== frostS) { frostS = k; $("frost").style.opacity = k; } }
function objs(final) { var r = G.run, s = obState(); r.ob.forEach(function (o) { if (o.s) return; var q = OB[o.id]; if (q.x && q.x(s)) { o.s = -1; if (!final) say(CREW.nav, "We've lost a side objective: " + obText(o.id).toLowerCase() + ".", null); return; } if (q.e && !final) return; if (q.f(s)) { o.s = 1; if (!final) { PLAY.pop("SIDE OBJECTIVE DONE", "g"); X.beep(1040, 0.14, 0.05, "sine"); say(CREW.nav, "Side objective done: " + obText(o.id).toLowerCase() + ".", "g"); } } }); }
function obHtml() { var r = G.run; return r && r.ob.length ? '<div class="obl">' + r.ob.map(function (o) { return "<div><i" + (o.s < 0 ? ' class="x"' : "") + ">" + (o.s > 0 ? "✓" : o.s < 0 ? "×" : "") + "</i><span>" + obText(o.id) + "</span><b>" + (o.s > 0 ? "+" + MONEY + obPay() : "") + "</b></div>"; }).join("") + "</div>" : ""; }
function pause() { var t = G.mode !== "silo" && G.mis && !G.mis.custom ? obHtml() : ""; $("pauseOb").innerHTML = t ? "<b>Side objectives</b>" + t : ""; show("pauseOb", !!t); }
function spot() { var r = G.run; if (!r) return null; if (G.phase === "pen" && r.photo && !r.photo.done && r.ob.length && Math.hypot(r.photo.x - P().pos.x, r.photo.z - P().pos.z) < 5000 && r.photo.z < P().pos.z + 600) return r.photo; return null; }
function release(auto) { // true: do not drop the weapon (jammed doors, or an exercise)
  var r = G.run, m = G.mis; if (r.ev && r.ev.k === "door") { if (!auto) say(UK ? "Nav radar" : "Radar navigator", "The doors are not open yet. Keep winding!", "r"); return true; }
  if (!m.safe) { if (r.ev) end(); r.relT = G.t; return false; }
  var R = G.route, d = Math.hypot(R[3].x - P().pos.x, R[3].z - P().pos.z); if (d > G.relR) { if (!auto) say("Navigator", "Not yet! Wait for the yellow circle.", "r"); return true; }
  G.released = true; X.act(null); G.stats.acc = d; G.stats.hit = true; G.stats.bull = d < G.relR * 0.45; r.relT = G.t; G.wpi = 4; G.doorsOpen = false; Y.beaconsNext(); X.beep(1000, 0.12, 0.08, "sine"); Y.bay(false);
  X.banner(m.sp === "train" ? "PRACTICE DROP!" : "TONE CUT", Math.round(d) + " m from the centre", 2400); say(m.sp === "train" ? CREW.nav : "Scoring site", (d < G.relR * 0.45 ? "Bullseye! " : "Good run. ") + Math.round(d) + " metres.", "g", d < G.relR * 0.45 ? "Bullseye!" : "Good run."); r.rows.push(["Bomb run, " + Math.round(d) + " m from centre", Math.round(600 * (1 - clamp(d / G.relR, 0, 1))) + 200]); return true;
}
function text(t) { // the objective line at the top left
  if (G.phase === "pen" || G.phase === "cruise") { if (ov) return ov; if (G.mis && G.mis.safe && G.phase === "pen") return G.mis.sp === "oil" ? (G.wpi < 4 ? (G.wpi === 3 ? "Cut the tone over the middle of the yellow circle" : "Fly through the green gates, low and fast") : "Route complete. Fly to the green exit point") : "Training flight"; }
  return t;
}
function hit(n, why) { var r = G.run, p = P(); if (r && G.phase === "pen" && n > 0 && r.hits.length < 60) r.hits.push({ x: p.pos.x, z: p.pos.z, why: why || "" }); }
function home() { // past the exit point: true if this file takes over
  var r = G.run, m = G.mis; if (r.ev) end(); show("train", false); show("trSkip", false);
  if (m.sp === "oil") { Y.end(true); return true; }
  if (!r.ch.fog) return false;
  X.slow = 0.04; $("banner").classList.remove("show"); X.act(null); $("choice").innerHTML = "<h4>FOG AT HOME</h4>The base weather man says visibility is a few hundred metres and getting worse. " + (UK ? "GCA" : "Ground Controlled Approach") + " can talk you down by radar, or you can divert to an airfield in the clear." + '<div class="cb"><button id="chA"><b>DIVERT</b>Clear skies, an easy landing' + (TOUCH ? "" : " (1)") + '</button><button id="chB"><b>TALK ME DOWN</b>Land blind on the controller\'s voice, +' + MONEY + "150" + (TOUCH ? "" : " (2)") + "</button></div>"; show("choice", true);
  $("chA").onclick = function () { choose(0); }; $("chB").onclick = function () { choose(1); }; return true;
}
function choose(k) { if ($("choice").classList.contains("hide")) return; show("choice", false); X.slow = 0; G.run.gca = k; PLAY.beginLanding(k ? { fog: true } : { away: true }); }
function keyDown(c) { if (!$("choice").classList.contains("hide")) { if (c === "Digit1" || c === "Digit2") { choose(c === "Digit2" ? 1 : 0); return true; } return /^Digit|^Key[EBCXQ]$/.test(c); } if (mini && mini.key && mini.key(c)) return true; return false; }

/* ---- gates for the low-level race ---- */
function gates(n) {
  var r = G.run, R = G.route, g = new THREE.TorusGeometry(46, 2.2, 8, 44), i; r.gs = []; r.gate = 0; r.got = 0;
  for (i = 0; i < n; i++) { var t = 0.05 + i / (n - 1) * 0.86, q = along(R, t), q2 = along(R, Math.min(1, t + 0.02)), x = q.x, z = q.z, k = W.riverX(z); if (Math.abs(k - x) < 900) x = lerp(x, k, 0.6); var y = Math.max(0, W.H(x, z)); for (var a = -2; a <= 2; a++) y = Math.max(y, W.H(x + a * 22, z)); var o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.2, 0.9), transparent: true, opacity: 0.9, fog: false })); o.position.set(x, y + 58, z); o.rotation.y = Math.atan2(-(q2.x - q.x), -(q2.z - q.z)); o.userData.noShadow = true; o.visible = i < 3; X.scene().add(o); r.gs.push(o); }
}
function gatesStep(dt) {
  var r = G.run, p = P(), g = r.gs[r.gate]; if (!g) return; spotV.x = g.position.x; if (p.pos.z < g.position.z) { var ok = Math.hypot(p.pos.x - g.position.x, p.pos.y - g.position.y) < 56; if (ok) { r.got++; PLAY.pop("GATE " + (r.gate + 1), "g"); X.beep(700 + r.got * 45, 0.14, 0.06, "sine"); g.material.color.setRGB(3, 2.4, 0.5); } else { PLAY.pop("MISSED GATE " + (r.gate + 1), "r"); X.beep(220, 0.14, 0.05); } g.material.opacity = 0.25; r.gate++; if (r.gs[r.gate + 2]) r.gs[r.gate + 2].visible = true; }
}

/* ================= training ================= */
var TR = null, tk = { t: 0 };
function trainBegin() { TR = { i: -1, wait: 0.5, k: 0, a: 0, b: 0 }; show("nerve", false); G.wpi = 1; next(); }
var STEPS = [
  { h: "STEER", t: function () { return key("Press <kbd>←</kbd> and <kbd>→</kbd> to bank left, then right.", "Push the stick on the left of the screen left, then right."); }, f: function (p, dt) { if (p.roll > 0.3) TR.a = 1; if (p.roll < -0.3) TR.b = 1; return (TR.a + TR.b) / 2; } },
  { h: "CLIMB", t: function () { return key("Hold <kbd>" + (S.inv ? "↓" : "↑") + "</kbd> to climb above 200 metres. HEIGHT is on the left.", (S.inv ? "Pull the stick down" : "Push the stick up") + " to climb above 200 metres. HEIGHT is on the left."); }, f: function (p, dt, agl) { return clamp(agl / 200, 0, 1); } },
  { h: "NOW GET LOW", t: function () { return "Enemy radar can see you up here: watch the bar at the top fill. Drop below <b style='display:inline;font-size:inherit'>70 metres</b> and stay there. The bomber will not let you hit the hills."; }, on: function () { G.det = 25; }, f: function (p, dt, agl) { if (agl < 78) TR.k += dt / 3.5; return TR.k; } },
  { h: "FULL POWER", t: function () { return key("Hold <kbd>Shift</kbd> for more throttle. <kbd>Z</kbd> slows down.", "Hold THROTTLE on the right for more speed."); }, on: function () { P().thr = Math.min(P().thr, 0.55); }, f: function (p) { return clamp((p.thr - 0.55) / 0.4, 0, 1); } },
  { h: UK ? "WINDOW" : "CHAFF", t: function () { return "A practice rocket is on its way! When its arrow turns gold, " + key("press <kbd>C</kbd>", "tap " + (UK ? "WINDOW" : "CHAFF")) + " to drop foil strips that fool its radar."; }, on: function () { shootAt("radar"); TR.c0 = P().chaff; }, f: function (p) { rocket("radar"); return p.chaff < TR.c0 ? 1 : 0; } },
  { h: "HARD BREAK", t: function () { return "Another one. This time turn hard to throw it off: " + key("press <kbd>" + (UK ? "X" : "Q") + "</kbd>", "tap BREAK") + " when the arrow turns gold."; }, on: function () { TR.bk = 0; shootAt("heat"); }, f: function (p) { rocket("heat"); if (p.breakT > 0) TR.bk = 1; return TR.bk; } },
  { h: "CHANGE SEATS", t: function () { return "You can take any seat. " + key("Press <kbd>2</kbd>", "Tap " + (UK ? "AEO" : "EW") + " at the bottom") + " for the " + (UK ? "AEO's" : "electronic warfare") + " panel, then " + key("<kbd>1</kbd>", "PILOT") + " to come back. The autopilot flies while you are away."; }, f: function () { if (G.station === 1) TR.s1 = 1; return TR.s1 ? (G.station === 0 ? 1 : 0.5) : 0; } },
  { h: "THE BOMB RUN", t: function () { return "Follow the yellow arrow to the target. Over the yellow circle, " + key("press <kbd>B</kbd>", "tap RELEASE") + " as near the middle as you can. It is only a practice shape."; }, on: function () { runIn(); }, f: function () { return G.released ? 1 : 0; } },
  { h: "WELL FLOWN", t: function () { return "That is the job. One thing is left: fly to the green light, then bring her home and land."; }, on: function () { TR.k = 0; }, f: function (p, dt) { TR.k += dt / 6; return Math.min(TR.k, 0.99); } }
];
function shootAt(kind) { var p = P(); X.fwd(A); TR.rk = kind; Y.launch(B.copy(p.pos).addScaledVector(A, kind === "radar" ? 2600 : -2300).add({ x: 700, y: kind === "radar" ? 60 : 260, z: 0 }).clone(), kind, "plane"); }
function rocket(kind) { var h = PLAY.hot(); X.slow = h ? 0.4 : 0; if (!X.missiles().some(function (m) { return m.tgt === "plane"; })) { TR.rt = (TR.rt || 0) + 0.016; if (TR.rt > 1.4) { TR.rt = 0; shootAt(kind); } } }
function runIn() { var R = G.route, p = P(); G.wpi = 3; Y.beaconsNext(); var d = Math.hypot(R[3].x - p.pos.x, R[3].z - p.pos.z); if (d > 6500) { X.fade("Lining up on the range", "", 700, function () { if (G.phase !== "pen") return; var a = Math.atan2(R[2].x - R[3].x, R[2].z - R[3].z), x = R[3].x + Math.sin(a) * 6000, z = R[3].z + Math.cos(a) * 6000; P().pos.set(x, Math.max(0, W.H(x, z)) + 120, z); P().yaw = a; P().pitch = 0; P().roll = 0; Y.terrain(); }); } }
function next() { TR.i++; TR.k = 0; X.slow = 0; var s = STEPS[TR.i]; if (!s) return; $("train").className = ""; $("train").innerHTML = "<small>TRAINING " + (TR.i + 1) + " OF " + STEPS.length + "</small><b>" + s.h + "</b>" + s.t() + '<div class="tb2"><i></i></div>'; TR.bar = $("train").querySelector("i"); if (s.on) s.on(); X.beep(600, 0.08, 0.05, "sine"); }
function trainStep(dt) {
  if (!TR) return; var p = P(), agl = p.pos.y - Math.max(0, W.H(p.pos.x, p.pos.z)), s = STEPS[TR.i]; $("nerve").classList.add("hide"); p.hp = p.hpMax; if (G.wpi < 3 && TR.i < 7) { G.det = Math.min(G.det, 60); if (p.pos.z < G.route[2].z + 1200) { p.pos.z += 5200; p.pos.y = Math.max(0, W.H(p.pos.x, p.pos.z)) + Math.max(60, agl); Y.terrain(); } G.wpi = 1; }
  if (TR.wait > 0) { TR.wait -= dt; if (TR.wait <= 0 && TR.go) { TR.go = 0; next(); } return; }
  if (!s) return; var k = clamp(s.f(p, dt, agl), 0, 1); if (TR.bar) TR.bar.style.width = Math.round(k * 100) + "%"; if (k >= 1) { X.slow = 0; $("train").className = "ok"; X.beep(988, 0.16, 0.06, "sine"); PLAY.pop("GOOD!", "g"); TR.wait = 0.9; TR.go = 1; }
}

/* ================= the scramble: sprinting, and starting up ================= */
var br = 1, mini = null;
function sprint(l, dt) { var on = !G.aboard && l > 0.9 && (TOUCH ? l > 0.97 : (Y.keys().ShiftLeft || Y.keys().ShiftRight)) && br > 0 && !G.puff; if (on) { br -= dt / 4.5; if (br <= 0) { br = 0; G.puff = true; } } else { br = Math.min(1, br + dt / 6); if (br > 0.35) G.puff = false; } if (G.phase === "scramble") { show("breath", !G.aboard && br < 0.99); $("brBar").style.width = Math.round(br * 100) + "%"; $("brBar").style.background = G.puff ? "#ff5050" : "#46d36f"; } return on ? 1.38 : 1; }
function scrambleBegin() { br = 1; G.puff = false; mini = null; show("mini", false); if (!TOUCH) say(CREW.co, "Hold <b>Shift</b> to sprint. Save some breath for the end!", null); }
function aboard(first) { show("breath", false); G.run.first = first; if (first) { PLAY.pop("FIRST ABOARD!", "g"); S.pay += 30; } }
// B-52: bring each pair of engines up as its rpm comes into the green
function startUp(fn) {
  if (G.run.eng) return false; G.run.eng = 1; if (UK) return false; var k = 0, t = 0, good = 0, last = performance.now(), miss = 0, W0 = X.real() ? 15 : 27, at = rnd(50, 74), sp = X.real() ? 105 : 72;
  $("mini").innerHTML = '<div>ENGINE START: ' + key("press E", "tap START") + ' as the needle crosses the green</div><div class="rpm"><i></i><b></b></div><div class="lm"><span>1 2</span><span>3 4</span><span>5 6</span><span>7 8</span></div>'; show("mini", true); var gi = $("mini").querySelector(".rpm i"), nb = $("mini").querySelector(".rpm b"), lm = $("mini").querySelectorAll(".lm span");
  function band() { gi.style.left = at + "%"; gi.style.width = W0 + "%"; } band(); X.objective("Start the engines, two at a time"); X.act("START 1 AND 2", hitIt, true);
  function hitIt() { if (!mini) return; var n = needle(), ok = n >= at - 1 && n <= at + W0 + 1; if (ok || miss > 2) { if (ok && !miss) good++; miss = 0; lm[k].className = "on"; k++; X.burst(0.9, 500 + k * 160, 0.35, 0.6); X.beep(420 + k * 130, 0.12, 0.06, "sine"); if (k >= 4) return fin(); at = rnd(30, 68); band(); t = 0; X.act("START " + (k * 2 + 1) + " AND " + (k * 2 + 2), hitIt, true); } else { miss++; X.beep(190, 0.2, 0.07); t = 0; } }
  function needle() { var q = (t * sp) % 200; return q > 100 ? 200 - q : q; }
  function loop(now) { if (!mini || mini.run !== G.run || G.phase !== "scramble") { show("mini", false); mini = null; return; } if (!G.paused) t += Math.min(0.05, (now - last) / 1000); last = now; nb.style.left = needle() + "%"; if (t > 14) hitAuto(); requestAnimationFrame(loop); }
  function hitAuto() { miss = 3; hitIt(); }
  function fin() { mini = null; show("mini", false); if (good === 4) { PLAY.pop("PERFECT START!", "g"); S.pay += 40; G.run.perfect = 1; } fn(); }
  mini = { run: G.run }; requestAnimationFrame(loop); return true;
}
// V-bombers: the co-pilot reads the strapping-in checks while you wait for Readiness 02
function checks(fn) {
  var ALL = [["Canopy", "LOCKED"], ["Oxygen", "ON"], ["Ejection seat pins", "OUT"], ["Hatch", "CLOSED"], ["Brakes", "ON"], ["Intercom", "ON"], ["Battery", "ON"], ["Fuel cocks", "OPEN"]], run = G.run, k = 0, n = X.real() ? 5 : 3, bad = 0, t0 = performance.now(), q; mini = { run: run };
  function nx() { if (!mini || mini.run !== run || G.phase !== "scramble") return stop(); if (k >= n) { stop(); if (!bad) { PLAY.pop("CHECKS COMPLETE", "g"); S.pay += 30; run.perfect = 1; } return fn(); } ALL.sort(function () { return Math.random() - 0.5; }); var o = ALL.slice(0, 4); q = o[Math.floor(Math.random() * 4)]; X.beep(740, 0.05, 0.04, "sine"); $("mini").innerHTML = '<div>CO-PILOT: "' + q[0] + '?"</div><div class="sw">' + o.map(function (a, i) { return "<button data-k='" + i + "'>" + (TOUCH ? "" : (i + 1) + "  ") + a[0].toUpperCase() + " " + a[1] + "</button>"; }).join("") + "</div>"; show("mini", true); $("mini").querySelectorAll("button").forEach(function (b, i) { b.onclick = function () { ans(b, o[i] === q); }; }); mini.key = function (c) { var m = /^Digit([1-4])$/.exec(c); if (!m) return false; $("mini").querySelectorAll("button")[m[1] - 1].click(); return true; }; }
  function ans(b, ok) { if (b.className || !mini) return; b.className = ok ? "ok" : "no"; X.beep(ok ? 880 : 200, 0.1, 0.06, "sine"); if (ok) { k++; setTimeout(nx, 260); } else bad++; }
  function stop() { mini = null; show("mini", false); }
  setTimeout(nx, 700); setTimeout(function () { if (mini && mini.run === run && k < n) { k = 99; bad = 1; nx(); } }, 14000);
}

/* ================= the tanker: a gentle weave, and faster flow when you hold steady ================= */
function tank(dt) { // up close you ride the same air as the tanker, so most of its weave is flown for you
  var a = (X.real() ? 6 : 2.5) + (G.mis.sp ? 3 : G.mi) * (X.real() ? 0.7 : 0.35), t = G.t, dx = Math.cos(t * 0.23) * a * 0.23 * dt, dy = Math.cos(t * 0.31) * a * 0.14 * dt, p = P(), k = (X.real() ? 0.7 : 0.92) * clamp((420 - p.pos.distanceTo(G.tk)) / 200, 0, 1); G.tk.x += dx; G.tk.y += dy; p.pos.x += dx * k; p.pos.y += dy * k; }
function flow(q) { G.flowK = lerp(G.flowK || 1, 0.9 + 0.8 * clamp(q, 0, 1), 0.06); return G.flowK; }     // q: 1 in the very middle, 0 at the edge
function flowTxt() { return "x" + (G.flowK || 1).toFixed(1); }

/* ================= exercises on the ground: roll, then stop when told ================= */
function takeoff(dt) {
  var m = G.mis; if (!m.ground) return false; var p = P(), r = G.run; r.gt = (r.gt || 0) + dt; if (!r.call) { p.thr = Math.min(1, p.thr + dt * 0.7); p.speed += p.thr * 6.2 * dt; X.objective("Full power, straight down the runway"); if (p.speed > 30) { r.call = r.gt; X.beep(880, 0.5, 0.08, "square"); say(CREW.hq, "This is an exercise. This is an exercise. Throttles back and stop on the runway.", "g", "This is an exercise. Throttles back. Stop on the runway."); X.banner("STAND DOWN!", "It was an exercise. Stop the bomber", 2600); X.act("THROTTLES BACK, BRAKES" + (TOUCH ? "" : " (E)"), function () { r.brk = r.gt; X.act(null); X.burst(1.6, 700, 0.3, 0.5); }, true); } }
  else if (r.brk) { p.thr = Math.max(0, p.thr - dt * 2); p.speed = Math.max(0, p.speed - 7.5 * dt); X.objective("Braking. Hold her straight"); } else { p.speed += p.thr * 5 * dt; X.objective("Throttles back and brake, now!"); if (r.gt - r.call > 5) { r.brk = r.gt; X.act(null); say(CREW.co, "I've got the brakes!", "r"); } }
  p.yaw = clamp(p.yaw - X.stick().x * 0.08 * dt, -0.2, 0.2) * Math.max(0, 1 - dt); X.fwd(p.vel).multiplyScalar(p.speed); p.vel.y = 0; p.pos.addScaledVector(p.vel, dt); p.pos.x *= Math.max(0, 1 - dt * 0.4); X.sync(); X.anim(dt); X.engine(0.3 + p.thr * 0.6); X.camera(dt, 70, 16, 40);
  if (r.brk && p.speed < 0.5 && !r.fin) { r.fin = 1; var run = G.stats.scrambleT, re = r.brk - r.call; r.rows.push(["Crew aboard in " + run.toFixed(1) + " s", Math.max(100, Math.round(1100 - (UK ? run : run - 13) * 34))]); if (r.first) r.rows.push(["First aboard", 150]); if (r.perfect) r.rows.push([UK ? "Checks without a mistake" : "Perfect engine start", 250]); r.rows.push(["Stopped " + re.toFixed(1) + " s after the call", Math.max(0, Math.round(500 - re * 150))]); say("Tower", "Stand-down confirmed. Well done, crew. Back to bed!", "g", "Stand down confirmed. Well done."); setTimeout(function () { if (G.run === r && G.phase === "takeoff") Y.end(true); }, 2600); }
  return true;
}

/* ================= long flights over the sea: turning points, and a recall or a penetration exercise ================= */
var CR = null;
function cruiseBegin() {
  var m = G.mis, sky = m.cruise === "sky"; X.scene(true); G.phase = "cruise"; G.t = 0; G.station = 0; Y.airScene(m.tod); var p = X.newPlane(0, sky ? 4200 : 3200, 0, 0, 150); p.thr = 0.75; p.fuel = 88; G.det = 0; X.sync();
  CR = { pts: [], i: 0, got: 0, t: 0, st: "fly", rings: [], con: null, conT: 7, beat: 0, seen: 0, n: 0, tr: 0, alt: p.pos.y }; var x = 0, z = -2600, y = p.pos.y, h = 0, n = sky ? 6 : 5, geo = new THREE.TorusGeometry(70, 2.6, 8, 48), i;
  for (i = 0; i < n; i++) { var o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.2, 0.9), transparent: true, opacity: 0.9, fog: false })); o.position.set(x, y, z); o.rotation.y = h; o.userData.noShadow = true; o.visible = i < 2; X.scene().add(o); CR.rings.push(o); h += rnd(0.25, 0.6) * (i % 2 ? -1 : 1); if (Math.abs(h) > 0.8) h *= 0.3; var d = rnd(3000, 3600); x -= Math.sin(h) * d; z -= Math.cos(h) * d; y = clamp(y + rnd(-160, 160), 2600, 4600); }
  W.adopt(X.scene()); W.focus(p.pos, 95); X.hud("cruise"); show("wpt", true); show("radarMeter", sky); X.buttons(TOUCH ? (sky ? ["thrUp", "thrDn", "jam", "chaff"] : ["thrUp", "thrDn"]) : []); ov = null; X.act(null);
  X.banner(sky ? "SKYSHIELD II" : UK ? "OUT TO THE START LINE" : "AIRBORNE ALERT", sky ? "Eight Vulcans against a continent" : "Fly the turning points and listen out", 3000);
  say(CREW.nav, sky ? "Fifty-six thousand feet. They will be hunting us from here to the coast." : "First turning point ahead. Fly through the green rings.", null, "First turning point ahead."); X.engine(0.6);
}
function cruise(dt) {
  var c = CR, p = P(), s = X.stick(), climb = S.inv ? -s.y : s.y, m = G.mis, sky = m.cruise === "sky", ring = c.rings[c.i], busy = c.st === "code"; G.t += dt; X.anim(dt);
  if (busy) { s = { x: 0 }; climb = clamp((c.alt - p.pos.y) / 60, -0.5, 0.5); } p.thr = clamp(p.thr + X.throttle() * dt * 0.4, 0.2, 1); if (!busy && Math.abs(climb) < 0.05) climb = clamp(-p.vel.y / 30, -0.4, 0.4); X.fly(dt, s.x, climb * 0.8, 1); p.pos.y = clamp(p.pos.y, 1800, 5200); X.sync(); Y.sea(p.pos);
  if ((c.tr -= dt) < 0) { c.tr = 0.05; var ex = X.bomber().userData.exhaust; for (var i = 0; i < ex.length; i += UK ? 1 : 2) { A.copy(ex[i]).applyQuaternion(X.bomber().quaternion).add(p.pos); W.puff(A, { color: 0xf4f8ff, hot: 1.9, size: 3.4, grow: 2, life: 4.5, op: 0.4, drag: 0 }); } }
  var tgt = ring ? ring.position : null, d = 0;
  if (c.st === "fly" && ring) {
    d = tgt.distanceTo(p.pos); B.copy(p.pos).sub(tgt); X.objective(sky && c.con ? c.con.txt : "Turning point " + (c.i + 1) + " of " + c.rings.length + ": fly through the green ring");
    if (d < 95) { c.got++; PLAY.pop("TURNING POINT " + (c.i + 1), "g"); X.beep(760 + c.i * 60, 0.15, 0.06, "sine"); ring.material.color.setRGB(3, 2.4, 0.5); nxt(ring); } else if ((B.x * Math.sin(ring.rotation.y) + B.z * Math.cos(ring.rotation.y)) < -40 && d < 1500) { say(CREW.nav, "We passed the turning point wide. Pressing on.", "r"); nxt(ring); }
  }
  if (sky) hunt(dt);
  if (c.st === "home") { var want = c.back, er = wrapA(want - p.yaw); X.objective(Math.abs(er) < 0.25 ? "Steady on the course for home" : "Turn " + (er > 0 ? "left" : "right") + " on to " + deg(want) + "°. Course for home"); if (Math.abs(er) < 0.25) { c.hold = (c.hold || 0) + dt; if (c.hold > 2.5) { c.st = "land"; PLAY.beginLanding({ away: UK ? ["Back to the dispersal airfield", "Clear skies all the way home"] : ["Twenty hours later: home base", "Another crew is already on its way up"] }); } } $("wptTxt").textContent = "HDG " + deg(p.yaw) + "°"; $("wptArrow").style.transform = "rotate(" + (-er / D2R) + "deg)"; }
  else if (tgt) { var b = wrapA(Math.atan2(-(tgt.x - p.pos.x), -(tgt.z - p.pos.z)) - p.yaw), up = tgt.y - p.pos.y; $("wptTxt").textContent = (d / 1000).toFixed(1) + " km" + (Math.abs(up) > 45 ? (up > 0 ? " · climb" : " · descend") : ""); $("wptArrow").style.transform = "rotate(" + (-b / D2R) + "deg)"; }
  if (G.tick) { G.tick = 0; $("altTxt").textContent = fmt((sky ? 56000 + (p.pos.y - 4200) * 1.2 : 31000 + (p.pos.y - 3200) * 3.28) / 100) + "00 ft"; $("altBar").style.width = "80%"; $("scoreTxt").textContent = fmt(c.got * 120 + c.beat * 150); }
  X.engine(0.4 + p.thr * 0.5); X.camera(dt, 74, 14, 60); if (ov) X.objective(ov);
  function nxt(o) { setTimeout(function () { o.visible = false; }, 400); c.i++; if (c.rings[c.i + 1]) c.rings[c.i + 1].visible = true; if (c.i === 1 && !sky) say("🎖 HOW IT REALLY WORKED", "bombers on positive control flew to a set point in the sky and <b>turned back</b> unless a checked order told them to go on.", null); if (c.i >= c.rings.length) { c.st = "wait"; if (sky) { c.con = null; say(CREW.nav, "Coast in sight. We're through! Let's find some breakfast.", "g", "We're through!"); X.banner("THROUGH THE SHIELD", c.beat + " of " + c.n + " intercepts beaten", 2600); setTimeout(function () { if (CR === c && G.phase === "cruise") { c.st = "land"; PLAY.beginLanding({ away: ["Plattsburgh, New York", "The Americans have breakfast waiting"] }); } }, 2600); } else { ov = "Hold your course. A message is coming in"; setTimeout(function () { if (CR === c && G.phase === "cruise") recall(c); }, 1200); } } }
}
function recall(c) {
  var T0 = Y.codeT, T = {}, k; for (k in T0) T[k] = T0[k]; c.st = "code"; c.alt = P().pos.y; c.back = wrapA(P().yaw + Math.PI); T.okShown = "AUTHENTICATED. ORDERS DECODED: RECALL. RETURN TO BASE."; T.goLabel = "▶ TURN FOR HOME"; T.checkFact = "A recall had to be checked just as carefully as a go code. An enemy might try to send a <b>false recall</b> to turn the bombers round, so the crew compared every message with the sealed card.";
  T.okFact = "The recall is real, so the bomber turns for home. In October 1962 the crisis ended peacefully. <b>Every bomber came back</b>, and no go code was ever sent."; T.done = function () { S.hf = 1; ov = null; G.run.mist = G.code.mistakes; Y.codeStop(); show("codeBox", false); G.run.recall = 1; c.st = "home"; X.banner("RECALL!", "Turn for home", 2400); say(CREW.nav, "Recall confirmed. Turn on to " + deg(c.back) + " degrees. We're going home!", "g", "Recall confirmed. We're going home!"); }; ov = "Copy the message and check it"; Y.openCode(T, !!S.hf);
}
function hunt(dt) { // Skyshield: radars that need jamming, fighters that need Window and a turn
  var c = CR, p = P(); p.heat = Math.max(0, Math.min(100, p.heat + (p.jam ? 12 : -9) * dt)); if (p.heat >= 100) { p.jam = false; p.hot = true; say("AEO", "Jammers are too hot. Let them cool!", "r"); } if (p.hot && p.heat < 40) p.hot = false; var j = $("tb_jam"); if (j) j.classList.toggle("go", p.jam);
  if (!c.con) { c.conT -= dt; G.det = Math.max(0, G.det - dt * 16); if (c.conT <= 0 && c.st === "fly" && c.i < c.rings.length) { c.n++; var kd = c.n % 2 ? "radar" : "fighter", a = p.yaw + rnd(-2.4, 2.4); c.con = { k: kd, left: kd === "radar" ? 12 : 16, need: 2, a: a, r: 5200, y: p.pos.y - 1500 }; c.con.txt = kd === "radar" ? "Radar sweeping us. " + key("Press J to jam it", "Tap JAMMERS") : "F-102 climbing for us. " + key("Press C for Window and turn hard", "Tap WINDOW and turn hard"); say("AEO", kd === "radar" ? "American ground radar has us. Jammers on!" : "Interceptor climbing, " + clock(a - p.yaw) + ". Stand by Window and turn!", "r", kd === "radar" ? "Ground radar has us. Jam it!" : "Interceptor climbing. Window and turn!"); X.beep(1300, 0.1, 0.05, "square"); } }
  else { var q = c.con; q.left -= dt; var r = 100 / (X.real() ? 9 : 13); if (q.k === "radar") { if (p.jam) { G.det = Math.max(0, G.det - dt * 14); q.jt = (q.jt || 0) + dt; } else G.det += r * dt; if ((q.jt || 0) > 4.5) return beat(); } else { q.r = Math.max(700, q.r - dt * 330); q.y += (p.pos.y - 60 - q.y) * dt * 0.25; A.set(p.pos.x - Math.sin(q.a) * q.r, q.y, p.pos.z - Math.cos(q.a) * q.r); W.puff(A, { color: 0xf4f8fc, size: 12, grow: 2.4, life: 7, op: 0.5, drag: 0 }); G.det += r * dt * (Math.abs(p.roll) > 0.35 ? 0.3 : 1); if (q.need <= 0) return beat(); }
    if (G.det >= 100) { c.seen++; c.con = null; c.conT = rnd(5, 8); G.det = 45; X.banner("SIMULATED INTERCEPT", "They got a camera on us", 1800); say("Umpire", "One intercept to the defenders. Carry on, please.", "r", "One intercept to the defenders."); } }
  $("detBar").style.width = G.det + "%";
  function beat() { c.beat++; c.con = null; c.conT = rnd(4, 7); PLAY.pop("INTERCEPT BEATEN", "g"); X.beep(980, 0.15, 0.06, "sine"); say("AEO", "He's lost us. Well flown.", "g", "He's lost us."); }
}
function clock(a) { var h = Math.round(-wrapA(a) / Math.PI * 6); h = ((h % 12) + 12) % 12; return (h || 12) + " o'clock"; }
function cm(kind) { // jammer or Window pressed outside the low-level run: true if used here
  if (G.phase !== "cruise") return false; var p = P(), c = CR; if (!c || G.mis.cruise !== "sky") return true; if (kind === "jam") { if (p.hot) { say("AEO", "Too hot. Let them cool!", "r"); return true; } p.jam = !p.jam; X.beep(p.jam ? 900 : 400, 0.12, 0.06, "sine"); return true; }
  if (kind !== "chaff" || p.chaff <= 0 || c.w > G.t) return true; c.w = G.t + 1.2; p.chaff--; X.burst(0.3, 2600, 0.25, 1); for (var i = 0; i < 9; i++) W.puff(A.copy(p.pos).add(B.set(rnd(-12, 12), rnd(-8, 4), 22)), { color: 0xeef4fa, size: 11, grow: 4, life: 3, op: 0.6, v: B.set(rnd(-10, 10), rnd(-8, 4), rnd(-10, 10)).clone() }); if (c.con && c.con.k === "fighter") { if (Math.abs(p.roll) > 0.3) { c.con.need--; G.det = Math.max(0, G.det - 30); PLAY.pop(c.con.need > 0 ? "GOOD. ONCE MORE!" : "HE'S LOST IT", "g"); } else say("AEO", "Turn as you drop it!", "r"); } return true;
}
function afterTakeoff() { if (!G.mis.cruise || G.mis.refuel) return false; X.fade(UK ? (G.mis.cruise === "sky" ? "Six hours later: 56,000 feet" : "Climbing out over the North Sea") : "Climbing out over the ocean", G.mis.title, 1800, cruiseBegin); return true; }
function afterRefuel() { if (!G.mis.cruise) return false; ov = null; X.objective("Tanks full. Fly out to your turning point"); setTimeout(function () { if (G.phase === "refuel") X.fade("Six hours later", "Over the ocean, on the turning point", 1600, cruiseBegin); }, 1800); return true; }

/* ================= the debrief ================= */
function tips(win) {
  var r = G.run, st = G.stats, p = PLAY.st, o = [], leg = 0, why = {}, i, hi = 0, n = 0; for (i = 1; i < 5; i++) if (r.seenLeg[i] > r.seenLeg[leg]) leg = i; r.trk.forEach(function (q) { if (q[3]) { hi += q[2]; n++; } }); r.hits.forEach(function (h) { why[h.why] = (why[h.why] || 0) + 1; });
  if (r.seenT > 4) o.push("Radar saw you for " + Math.round(r.seenT) + " seconds, mostly " + ["", "on the first leg", "on the second leg", "on the run to the target", "on the way out"][leg || 1] + (n ? ", at about " + Math.round(hi / n) + " m" : "") + ". Below 70 m it cannot."); else o.push("Radar hardly saw you at all. Beautiful low flying.");
  if (why.missile) o.push(why.missile + " missile hit" + (why.missile > 1 ? "s" : "") + ". Wait until the arrow turns gold, then " + (UK ? "drop Window or break." : "use chaff, flares or a hard break.")); if (why.flak) o.push("Flak found you " + why.flak + " time" + (why.flak > 1 ? "s" : "") + ". The guns aim where you will be, so change direction every couple of seconds."); if (why.guns) o.push("Fighters scored " + why.guns + " burst" + (why.guns > 1 ? "s" : "") + ". When one says WEAVE, bank hard one way and then the other."); if (why.ground) o.push("The hills hit back. Climb a little before a ridge."); if (why.blast) o.push("The shock wave caught you. Turn straight away from the target and use full power.");
  if (win && G.flash && !st.bull) o.push("Release a moment before the centre of the circle: the weapon drifts forward on its parachute."); if (!o[1] && p.top < 5) o.push("Stay low for longer to push the low-level bonus to x5."); if (r.ri !== 2 && r.hits.length > 5) o.push("Taking a beating? Try the wide sweep on the briefing chart."); return o.slice(0, 4);
}
function award(id) { if (S.med[id]) return null; S.med[id] = today(); return MED.filter(function (m) { return m[0] === id; })[0]; }
var nx = null;
function finish(win, o) { // fills in the lower half of the result screen. o: { tot, stars, earn: extra points }
  var r = G.run, m = G.mis, st = G.stats, p = PLAY.st, h = "", got = [], pay = 0, xp0 = S.xp, b = 0, un = $("btnNext"), i; if (!m.custom) objs(true);
  if (win || !m.custom) r.ob.forEach(function (q, k) { if (q.s > 0 && (win || !OB[q.id].e)) { pay += obPay(); b |= 1 << k; S.objN++; } else if (q.s > 0) q.s = 0; }); if (!m.sp && win) S.obj[G.mi] = (S.obj[G.mi] || 0) | b; if (!m.custom && win && RN[r.ri].pay !== 1) { var d = Math.round(o.pay * (RN[r.ri].pay - 1)); pay += d; r.payN = d; } if (r.gca && win) { if (!/^Co-pilot/.test(p.landTxt)) { pay += 150; r.gcaPay = 1; } }
  S.pay = Math.max(0, S.pay + pay); S.xp += Math.round((o.tot || 0) / 12) + (o.stars || 0) * 25 + (win ? 30 : 5) + pay / 10 | 0;
  function M(id, ok) { if (ok) { var q = award(id); if (q) got.push(q); } }
  var real = win && st.hit && !m.custom; M("first", real); M("bull", real && st.bull); M("low", p.top >= 5 && !m.custom); if (!m.custom) M("feather", /Perfect/.test(p.landTxt)); M("wires", p.wires >= 3 && !m.custom); M("streak", p.bestStreak >= 5 && !m.custom); M("night", real && m.tod === "night"); M("clean", real && P().hp >= P().hpMax - 0.5); M("real", real && X.real()); M("fog", win && r.gca && /Perfect|Good|Firm|shaker/.test(p.landTxt)); M("code", !!r.recall && win); M("obj", S.objN >= 10); var ss = 0, dn = 0; for (i = 0; i < 10; i++) { ss += S.stars[i] || 0; dn += S.best[i] ? 1 : 0; } M("ten", dn === 10); M("all", ss >= 30); M("drill", m.ground && o.stars === 3);
  if (m.sp === "daily") { var D = S.daily, t = today(); if (D.d !== t) { D.run = D.d && dayNo(t) - dayNo(D.d) === 1 ? (D.run || 0) + 1 : 1; D.n = (D.n || 0) + 1; D.best = 0; D.d = t; } var nb = o.tot > D.best; if (nb) D.best = o.tot; h += '<p class="why">' + (nb ? "New best for today: " : "Today's best: ") + fmt(D.best) + " · " + D.run + " day" + (D.run > 1 ? "s" : "") + " in a row</p>"; M("daily", D.run >= 3); }
  if (rank() > rank(xp0)) h += '<div class="earn">' + badge(rank()).replace("<svg", '<svg style="width:48px;height:48px"') + "<div><b>PROMOTED!</b>You are now " + (/^[AEIOU]/.test(RANK[rank()][1]) ? "an " : "a ") + RANK[rank()][1] + "</div></div>"; got.forEach(function (q) { h += '<div class="earn">' + medal(q) + "<div><b>" + q[1] + "</b>New medal: " + q[2].charAt(0).toLowerCase() + q[2].slice(1) + "</div></div>"; });
  if (!m.custom) { h += '<div class="deb"><h4>DEBRIEF</h4>' + (r.trk.length > 4 ? '<canvas class="dmap" id="debMap" aria-label="Chart of the track you flew"></canvas><div class="legend"><span><i style="background:#2b8a4c"></i>low and hidden</span><span><i style="background:#c98512"></i>high</span><span><i style="background:#d3281a"></i>seen by radar</span><span><i style="background:#1f3f8a"></i>planned</span></div>' : "") + obHtml() + (r.payN ? "<div class='obl'><div><span>" + RN[r.ri].n.charAt(0) + RN[r.ri].n.slice(1).toLowerCase() + "</span><b>" + (r.payN > 0 ? "+" : "-") + MONEY + Math.abs(r.payN) + "</b></div></div>" : "") + (r.trk.length > 4 ? "<ul>" + tips(win).map(function (q) { return "<li>" + q + "</li>"; }).join("") + "</ul>" : "") + "</div>"; }
  else if (m.fact && win) h += '<div class="deb"><h4>HOW IT REALLY WAS</h4>' + m.fact + "</div>";
  $("debBox").innerHTML = h; if ($("debMap")) { r.sites.forEach(function (s, k) { s.dead = r.sites0 && r.sites0[k] && r.sites0[k].hd && X.sites().indexOf(r.sites0[k]) < 0; }); chart($("debMap"), { debrief: true }); }
  if ((!win || !st.hit) && !m.custom && r.trk.length > 4) { un.classList.remove("hide"); un.textContent = "TRY AGAIN FROM THE COAST"; nx = retry; } else nx = null; if (m.sp && win) un.classList.add("hide"); if (m.sp === "train" && win) { S.tr = 1; un.classList.remove("hide"); un.textContent = "FLY MISSION 1"; nx = function () { Y.start(0); }; }
  frostSet(0); show("train", false); show("trSkip", false); Y.save(); $("debBox").parentNode.scrollTop = 0; return !!nx;
}
function finishEx(win, why) { // the result of an exercise or the training flight: true if handled here
  var m = G.mis, r = G.run; if (!m.custom) return false; var rows = [], tot = 0, stars = 0, c = CR, q; X.slow = 0;
  if (m.sp === "oil") { r.rows.unshift(["Gates " + (r.got || 0) + " of " + m.gates, (r.got || 0) * 120]); if (win && r.relT) r.rows.push(["Route time " + mmss(r.relT), Math.max(0, Math.round(900 - Math.max(0, r.relT - r.par * 0.9) * 22))]); r.rows.push(["Low-level bonus", Math.round(PLAY.st.nerve)]); }
  if (m.cruise && c) { r.rows.unshift(["Turning points " + c.got + " of " + c.rings.length, c.got * 120]); if (m.cruise === "sky") { r.rows.push(["Intercepts beaten " + c.beat + " of " + c.n, c.beat * 150]); if (c.got && !c.seen) r.rows.push(["Never caught", 400]); } else if (r.recall) r.rows.push(["Recall checked" + (r.mist ? "" : " first time"), r.mist ? 250 : 500]); if (PLAY.st.landTxt) r.rows.push(["Landing: " + PLAY.st.landTxt.replace(/!$/, ""), PLAY.st.rings * 40 + PLAY.st.land]); if (G.sc.scramble) r.rows.push(["Fast scramble", G.sc.scramble]); if (G.sc.refuel) r.rows.push(["Smooth refuelling", G.sc.refuel]); }
  if (m.sp === "train" && PLAY.st.landTxt) r.rows.push(["Landing: " + PLAY.st.landTxt.replace(/!$/, ""), PLAY.st.rings * 40 + PLAY.st.land]);
  r.rows.forEach(function (a) { if (a[1]) { tot += a[1]; rows.push("<span>" + a[0] + "</span><b>" + fmt(a[1]) + "</b>"); } }); if (win) { var g = { coco: [900, 1450], mick: [900, 1450], oil: [2300, 3300], chrome: [1100, 1700], finn: [1100, 1700], sky: [1800, 2900], train: [0, 0] }[m.sp]; stars = 1 + (tot >= g[0]) + (tot >= g[1]); }
  var pay = Math.round(tot / 15); S.pay += pay; S.flown++; rows.push('<span class="tot">Total</span><b class="tot">' + fmt(tot) + "</b>", "<span>Pay</span><b style='color:#46d36f'>" + MONEY + fmt(pay) + "</b>");
  if (win) { q = S.sp[m.sp] || (S.sp[m.sp] = { b: 0, s: 0, n: 0 }); q.b = Math.max(q.b, tot); q.s = Math.max(q.s, stars); q.n++; }
  $("resH").textContent = !win ? "NOT THIS TIME" : m.sp === "train" ? "READY TO FLY" : r.recall ? "RECALLED SAFELY" : "STAND-DOWN"; $("resH").className = "result-h " + (win ? "win" : "lose"); var si = $("resStars").children; for (var k = 0; k < 3; k++) si[k].className = k < stars ? "on" : ""; $("resWhy").textContent = !win ? (why || "") : m.sp === "train" ? "You know everything you need. Your crew is proud of you." : stars < 3 ? "Beat " + fmt({ coco: [900, 1450], mick: [900, 1450], oil: [2300, 3300], chrome: [1100, 1700], finn: [1100, 1700], sky: [1800, 2900] }[m.sp][stars - 1]) + " for the next star." : "Three stars. Outstanding!"; $("resTally").innerHTML = rows.join(""); show("btnNext", false); finish(win, { tot: tot, stars: stars, pay: pay }); setTimeout(function () { Y.screen("scrResult"); show("hud", false); }, win ? 600 : 200); return true;
}
function clear() { lock = null; ov = null; mini = null; CR = null; TR = null; X.slow = 0; frost = 0; frostSet(0); ["mini", "breath", "train", "trSkip", "choice"].forEach(function (id) { show(id, false); }); if (G.run) G.run.ev = null; $("wptArrow").style.opacity = 1; }
function feel(o, dt) { var p = P(); if (p.iceK > 0) { o.steer *= 1 - 0.45 * p.iceK; o.climb = o.climb > 0 ? o.climb * (1 - 0.35 * p.iceK) : o.climb; } if (G.mis.wx === "storm") { o.steer += Math.sin(G.t * 2.3) * 0.05; } }
X.feel = feel; X.spot = spot; X.shook = function (f) { PLAY.pop(f.mode === "over" ? "OVERSHOT!" : "SHOOK HIM OFF", "g"); };
return { start: start, brief: brief, go: go, retry: retry, title: title, misRow: misRow, penReady: penReady, pen: pen, text: text, hit: hit, release: release, home: home, key: keyDown, pause: pause, sprint: sprint, scrambleBegin: scrambleBegin, aboard: aboard, startUp: startUp, checks: checks, tank: tank, flow: flow, flowTxt: flowTxt, takeoff: takeoff, cruise: cruise, cruiseBegin: cruiseBegin, afterTakeoff: afterTakeoff, afterRefuel: afterRefuel, cm: cm, finish: finish, finishEx: finishEx, clear: clear, seeded: seeded, next: function () { if (!nx) return false; var f = nx; nx = null; f(); return true; }, get lost() { return !!(G.run && G.run.ev && G.run.ev.k === "fix"); }, get lock() { return lock; }, get CR() { return CR; }, get TR() { return TR; }, SPECIAL: SPECIAL, TRAIN: TRAIN, daily: daily, choose: choose, begin: begin, CH: CH, drawRec: drawRec };
};
})();
