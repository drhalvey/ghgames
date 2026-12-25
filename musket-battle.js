/* The musket battle engine behind Fontenoy, Culloden, Plains of Abraham, their campaigns, custom battles and
   the land battles of the Seven Years' War: the rules only, no drawing.
   Regiments move freely over the field in line, column or square. Every man is simulated: he walks to his
   place in the ranks, loads, fires, fights with the bayonet, falls or runs. Morale decides battles, not
   casualties: losses, flank attacks, tiredness and fleeing friends break a regiment; a general, steady
   neighbours and good officers hold it together.

   Units are metres and seconds. A heading h points along (sin h, cos h). Side 0 starts in the south (+z).
   MusketBattle.create(cfg) returns a battle; call step(dt) with a fixed dt and drain battle.events. */
(function (root) {
"use strict";
const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const angd = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; else if (d < -PI) d += TAU; return d; };
const hyp = (x, z) => Math.sqrt(x * x + z * z);
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* What each kind of unit can do. size is a share of the chosen regiment size.
   sp / rk: metres between files / ranks. acc: musketry. att / def: hand to hand. push: the shock of its charge. */
const TYPES = {
  line:    { label: "Line infantry",   cls: "inf", size: 1,    ranks: 3, sp: 0.95, rk: 1.25, walk: 2.5, run: 4.5, range: 95,  reload: 12, acc: 1,    att: 10, def: 10, push: 10, morale: 60, ammo: 40, value: 1 },
  guard:   { label: "Guards",          cls: "inf", size: 1,    ranks: 3, sp: 0.95, rk: 1.25, walk: 2.5, run: 4.5, range: 95,  reload: 11, acc: 1.12, att: 13, def: 12, push: 13, morale: 76, ammo: 40, value: 1.4 },
  gren:    { label: "Grenadiers",      cls: "inf", size: 0.8,  ranks: 3, sp: 0.95, rk: 1.25, walk: 2.5, run: 4.7, range: 95,  reload: 11, acc: 1.1,  att: 14, def: 12, push: 15, morale: 74, ammo: 40, value: 1.3 },
  militia: { label: "Militia",         cls: "inf", size: 0.9,  ranks: 3, sp: 1.1,  rk: 1.35, walk: 2.5, run: 4.6, range: 95,  reload: 14, acc: 0.85, att: 7,  def: 7,  push: 6,  morale: 44, ammo: 32, value: 0.6 },
  light:   { label: "Light infantry",  cls: "inf", size: 0.6,  ranks: 2, sp: 1.9,  rk: 2.2,  walk: 3,   run: 5.2, range: 115, reload: 11, acc: 1.35, att: 8,  def: 8,  push: 7,  morale: 58, ammo: 45, value: 0.9, loose: true },
  skirm:   { label: "Skirmishers",     cls: "inf", size: 0.55, ranks: 2, sp: 2.1,  rk: 2.4,  walk: 3.1, run: 5.5, range: 115, reload: 11, acc: 1.3,  att: 9,  def: 7,  push: 8,  morale: 50, ammo: 45, value: 0.8, loose: true, stealth: true },
  high:    { label: "Highlanders",     cls: "inf", size: 1,    ranks: 3, sp: 1,    rk: 1.3,  walk: 2.7, run: 5.1, range: 90,  reload: 12, acc: 0.95, att: 16, def: 11, push: 20, morale: 70, ammo: 40, value: 1.3 },
  clan:    { label: "Clan warriors",   cls: "inf", size: 1.1,  ranks: 4, sp: 1.05, rk: 1.3,  walk: 2.8, run: 5.9, range: 60,  reload: 20, acc: 0.8,  att: 19, def: 9,  push: 26, morale: 62, ammo: 2,  value: 1.1, targe: true },
  horse:   { label: "Cavalry",         cls: "cav", size: 0.5,  ranks: 2, sp: 1.9,  rk: 3.4,  walk: 4.4, run: 10.5, range: 0,  reload: 0,  acc: 0,    att: 20, def: 13, push: 30, morale: 64, ammo: 0,  value: 1.7 },
  dragoon: { label: "Dragoons",        cls: "cav", size: 0.5,  ranks: 2, sp: 1.9,  rk: 3.4,  walk: 4.6, run: 11,  range: 0,   reload: 0,  acc: 0,    att: 17, def: 12, push: 24, morale: 60, ammo: 0,  value: 1.5 },
  gun:     { label: "Artillery",       cls: "gun", size: 0,    ranks: 1, sp: 1,    rk: 1,    walk: 1.9, run: 2.6, range: 420, reload: 11,  acc: 1,    att: 5,  def: 5,  push: 0,  morale: 56, ammo: 60, value: 2 },
  how:     { label: "Howitzers",       cls: "gun", size: 0,    ranks: 1, sp: 1,    rk: 1,    walk: 1.9, run: 2.6, range: 340, reload: 15, acc: 1,    att: 5,  def: 5,  push: 0,  morale: 56, ammo: 36, value: 2, shell: true },
  drfoot:  { label: "Dismounted dragoons", cls: "inf", size: 0.5, ranks: 2, sp: 0.98, rk: 1.25, walk: 2.6, run: 4.7, range: 85, reload: 12, acc: 0.95, att: 10, def: 9, push: 9, morale: 60, ammo: 24, value: 1.4 },
  staff:   { label: "General",         cls: "cav", size: 0,    ranks: 2, sp: 2.2,  rk: 3.4,  walk: 4.6, run: 10.5, range: 0,  reload: 0,  acc: 0,    att: 18, def: 20, push: 18, morale: 95, ammo: 0,  value: 1.5 }
};
const CREW = 4, GUNSP = 8;
const CAN_RANGE = 130;                       // canister beyond this is wasted
const AURA = 60;                             // how far a general's presence reaches
const FORMS = ["line", "column", "square", "wedge", "house"];
const boxed = u => u.form === "square" || u.form === "house"; // faces every way, so has no flank
/* Rain wets the powder, snow tires men, fog hides whole regiments until they are close. */
const WEATHER = { clear: {}, sleet: {}, rain: { acc: 0.85, reload: 1.28, fat: 1.15 }, snow: { acc: 0.94, reload: 1.1, speed: 0.92, fat: 1.35 }, fog: { acc: 0.92, see: 135 } };
const MORALE = [[45, "Steady"], [30, "Holding"], [16, "Shaken"], [0, "Wavering"]];
const FATIGUE = [[0.15, "Fresh"], [0.35, "Active"], [0.55, "Winded"], [0.78, "Tired"], [2, "Exhausted"]];

/* easy, normal, hard: how the computer fights. Its men only get a small edge at the top level. */
const LEVELS = {
  easy:   { react: 2.4, acc: 0.82, nerve: -4, flank: 0.25, square: 0.35, mult: 1 },
  normal: { react: 1.4, acc: 0.96, nerve: 0,  flank: 0.7,  square: 0.75, mult: 1.5 },
  hard:   { react: 0.7, acc: 1.1,  nerve: 6,  flank: 1,    square: 1,    mult: 2 }
};

function create(cfg) {
  const R = mulberry(cfg.seed || 1), rnd = (a, b) => a + R() * (b - a);
  const field = cfg.field, SIZE = cfg.size || 60, L = LEVELS[cfg.level] || LEVELS.normal;
  const heightAt = field.height || (() => 0), WX = WEATHER[cfg.weather || field.weather] || {}, sea = field.sea;
  const B = {
    t: 0, n: 0, units: [], events: [], balls: [], phase: "deploy", result: null, stakes: [], walls: (field.walls || []).map(w => Object.assign({ hp: 100, down: false }, w)), you: cfg.you, level: cfg.level, cfg,
    sides: [0, 1].map(i => ({ i, ai: null, str0: 1, lost: 0, kills: 0, gen: null, genDead: -1 }))
  };
  const ev = (k, o) => { o.k = k; B.events.push(o); if (B.events.length > 3000) B.events.shift(); return o; };

  // ---------- units ----------
  function makeUnit(def, side, id) {
    const T = def.ranks ? Object.assign({}, TYPES[def.type], { ranks: def.ranks }) : TYPES[def.type], u = {
      id, side, def, T, type: def.type, cls: T.cls, name: def.name, short: def.short || def.name,
      men: [], guns: null, n0: 0, n: 0, x: def.x, z: def.z, h: def.h != null ? def.h : (side ? 0 : PI),
      files: 1, form: def.form || "line", order: null, queue: [], run: false, fire: true, ranksFire: false, volley: 0,
      st: "ok", morale: 0, mGoal: 0, why: [], fat: 0, hurt: 0, kills: 0, foes: new Set(), mel: 0, chg: 0, chgBonus: 0,
      cd: {}, buff: {}, tgt: null, aimT: 0, thinkT: rnd(0, 0.4), rkPh: 0, rkT: 0, dressT: rnd(0, 1.5), moving: false,
      fired: -99, hidden: false, routs: 0, routT: 0, underShot: 0, under: -99, ammoK: "auto", setT: 0, vol: 0, arrived: true,
      mAcc: 1, mReload: 1, mMorale: 0, mAtt: 1, exp: def.exp || 0, reserve: def.reserve || 0, cover: 0, slow: 1, lag: 0, house: null, skirm: !!T.loose && side === B.you && !cfg.auto, guard: false, wall: null, boat: false
    };
    if (side === B.you && !cfg.auto) { const b = cfg.boost || {}; u.mAcc = 1 + (b.acc || 0); u.mReload = 1 - (b.reload || 0); u.mMorale = b.morale || 0; u.mAtt = 1 + (b.att || 0); u.spd = 1 + (b.speed || 0); }
    else { const e = !cfg.auto && (cfg.edge || {})[side] || {}; u.mAcc = L.acc + (e.acc || 0); u.mMorale = L.nerve + (e.nerve || 0); u.mAtt = 1 + (e.att || 0); u.spd = 1; }
    if (WX.acc) u.mAcc *= WX.acc; if (WX.reload && T.cls === "inf") u.mReload *= WX.reload; if (WX.speed) u.spd *= WX.speed;
    u.mAcc *= (1 + u.exp * 0.06) * (def.acc || 1); u.mMorale += u.exp * 3; u.mAtt *= 1 + u.exp * 0.05;
    const men0 = T.cls === "gun" ? (def.guns || 3) * CREW : def.type === "staff" ? 7 : Math.round(SIZE * T.size * (def.str || 1) * (side === B.you && cfg.boost && cfg.boost.men ? 1 + cfg.boost.men : 1));
    for (let i = 0; i < men0; i++) u.men.push({ i, u, x: 0, z: 0, h: u.h, tx: 0, tz: 0, th: 0, up: true, rl: 0, rk: 0, fl: 0, v: 0, ph: R() * TAU, tm: null, hit: rnd(0, 1), fight: 0, flash: 0, ammo: T.ammo, act: 0, role: 0 });
    if (T.cls === "gun") { u.guns = []; for (let i = 0; i < (def.guns || 3); i++) u.guns.push({ x: 0, z: 0, h: u.h, rl: rnd(0, 3), rec: 0, i }); u.ammo = T.ammo; }
    u.n0 = u.n = men0; u.files = def.files || defFiles(u, u.form); u.morale = baseMorale(u);
    layout(u, true);
    return u;
  }
  const baseMorale = u => u.T.morale + u.mMorale;
  function defFiles(u, form) {
    if (u.cls === "gun") return u.guns.length;
    if (form === "wedge") return 1;
    if (form === "column") return Math.max(4, Math.round(Math.sqrt(u.n * (u.cls === "cav" ? 0.9 : 0.8))));
    return Math.max(3, Math.ceil(u.n / u.T.ranks));
  }
  const rowsOf = u => Math.max(1, Math.ceil(u.n / Math.max(1, u.files)));
  // the unit's box: half width, depth behind the front rank (a square is centred on its anchor)
  function dims(u) {
    if (u.form === "square") { const a = sqM(u) * u.T.sp / 2 + 1; return { hw: a, f: a, b: a }; }
    if (u.form === "house" && u.house) { const a = Math.max(u.house.w, u.house.d) / 2 + 0.4; return { hw: a, f: a, b: a }; }
    if (u.form === "wedge") { const q = Math.ceil(Math.sqrt(u.n)); return { hw: (q - 1) * u.T.sp * 0.62 + 0.5, f: 0.5, b: (q - 1) * u.T.rk * 0.7 + 0.5 }; }
    if (u.cls === "gun") return { hw: Math.max(3, (u.guns.length - 1) * GUNSP / 2 + 3), f: 2, b: 4 };
    return { hw: Math.max(1, (u.files - 1) * u.T.sp / 2 + 0.5), f: 0.5, b: (rowsOf(u) - 1) * u.T.rk + 0.5 };
  }
  const sqM = u => Math.max(3, Math.ceil(u.n / 12));
  const width = u => dims(u).hw * 2;
  // distance from a point to a unit's box
  function distTo(u, x, z) {
    const s = Math.sin(u.h), c = Math.cos(u.h), dx = x - u.x, dz = z - u.z, f = dx * s + dz * c, l = -dx * c + dz * s, d = u._d || (u._d = dims(u));
    return hyp(Math.max(0, Math.abs(l) - d.hw), Math.max(0, f - d.f, -d.b - f));
  }
  function centre(u) { if (boxed(u)) return [u.x, u.z]; const d = u._d || dims(u), b = d.b / 2; return [u.x - Math.sin(u.h) * b, u.z - Math.cos(u.h) * b]; }
  function gap(a, b) { const c = centre(a), e = centre(b); return Math.max(0, Math.min(distTo(a, e[0], e[1]) - (b._d || dims(b)).b / 2, distTo(b, c[0], c[1]) - (a._d || dims(a)).b / 2)); }

  // where slot i stands, in the unit's own frame: l to the soldiers' right, f forward, and which way he faces
  function slotPos(u, i, o) {
    const T = u.T;
    if (u.cls === "gun") { const g = Math.floor(i / CREW) % u.guns.length, k = i % CREW, gl = (g - (u.guns.length - 1) / 2) * GUNSP; o.l = gl + (k % 2 ? 1.5 : -1.5); o.f = k < 2 ? 0.5 : -2.2; o.h = 0; o.r = k < 2 ? 0 : 1; return o; }
    if (u.form === "square") {
      const m = sqM(u), per = m * 4, lay = Math.floor(i / per), k = i % per, sd = Math.floor(k / m), a = m * T.sp / 2 - lay * T.rk, w = ((k % m) + 0.5) / m * 2 - 1;
      const L2 = w * Math.max(0.5, a - 0.3);
      if (sd === 0) { o.f = a; o.l = L2; o.h = 0; } else if (sd === 1) { o.f = -L2; o.l = a; o.h = -PI / 2; } else if (sd === 2) { o.f = -a; o.l = -L2; o.h = PI; } else { o.f = L2; o.l = -a; o.h = PI / 2; }
      o.r = lay; return o;
    }
    if (u.form === "house" && u.house) { // at the windows and doors, all the way round
      const b = u.house, per = Math.max(8, Math.floor(2 * (b.w + b.d) / 1.1)), lay = Math.floor(i / per), q = (i % per) / per * 2 * (b.w + b.d), in0 = 0.45 + lay * 0.9, hw = Math.max(0.4, b.w / 2 - in0), hd = Math.max(0.4, b.d / 2 - in0); o.r = lay;
      if (q < b.w) { o.f = hd; o.l = clamp(q - b.w / 2, -hw, hw); o.h = 0; } else if (q < b.w + b.d) { o.l = hw; o.f = clamp(q - b.w - b.d / 2, -hd, hd); o.h = -PI / 2; } else if (q < 2 * b.w + b.d) { o.f = -hd; o.l = clamp(q - 1.5 * b.w - b.d, -hw, hw); o.h = PI; } else { o.l = -hw; o.f = clamp(q - 2 * b.w - 1.5 * b.d, -hd, hd); o.h = PI / 2; }
      return o;
    }
    if (u.form === "wedge") { const q = Math.floor(Math.sqrt(i)), k = i - q * q; o.f = -q * T.rk * 0.7; o.l = (k - q) * T.sp * 0.62; o.h = 0; o.r = q; return o; }
    const r = Math.floor(i / u.files), inRow = Math.min(u.files, u.n - r * u.files), k = i % u.files;
    o.l = (k - (inRow - 1) / 2) * T.sp; o.f = -r * T.rk; o.h = 0; o.r = r;
    if (T.loose) { const q = Math.sin(i * 91.7 + u.id * 13.1) * 43758.5; const j = q - Math.floor(q); o.l += (j - 0.5) * T.sp * 0.7; o.f += (((q * 7) % 1 + 1) % 1 - 0.5) * T.rk * 0.7; }
    return o;
  }
  const _o = { l: 0, f: 0, h: 0, r: 0 };
  // give every living man the nearest sensible place: front to back, then left to right
  function layout(u, snap) {
    u._d = null; const live = u.men.filter(m => m.up); u.n = live.length; if (!u.n) return;
    u.files = clamp(u.files, 1, Math.max(1, u.n));
    const s = Math.sin(u.h), c = Math.cos(u.h);
    if (!snap) {
      if (boxed(u)) live.sort((a, b) => angSq(u, a) - angSq(u, b));
      else {
        for (const m of live) { const dx = m.x - u.x, dz = m.z - u.z; m._f = dx * s + dz * c; m._l = -dx * c + dz * s; }
        live.sort((a, b) => b._f - a._f);
        const F = u.cls === "gun" ? CREW : u.files;
        if (u.cls === "gun") live.sort((a, b) => a._l - b._l); else for (let i = 0; i < live.length; i += F) { const row = live.slice(i, i + F).sort((a, b) => a._l - b._l); for (let k = 0; k < row.length; k++) live[i + k] = row[k]; }
      }
    }
    live.forEach((m, i) => { m.slot = i; slotPos(u, i, _o); m.sl = _o.l; m.sf = _o.f; m.sh = _o.h; m.rk = _o.r; m.role = 0; });
    // the colours go in the middle of the front rank, an officer on its right, a drummer in the rear
    if (u.cls === "inf") {
      const F = u.form === "square" ? sqM(u) : Math.min(u.files, u.n), mid = Math.floor((F - 1) / 2);
      if (live[mid]) live[mid].role = 2; if (F > 3 && live[F - 1]) live[F - 1].role = 1; if (u.n > 8) live[u.n - 1].role = 3;
      if (F > 6 && u.n > 20 && live[mid + 1] && !u.T.loose) live[mid + 1].role = 4;
    } else if (u.type === "staff") { live[0].role = B.sides[u.side].genDead >= 0 ? 0 : 5; if (live[1]) live[1].role = 2; }
    else if (u.cls === "cav") { const mid = Math.floor((Math.min(u.files, u.n) - 1) / 2); if (live[mid]) live[mid].role = 2; if (live[0]) live[0].role = 1; }
    if (snap) for (const m of live) { place(u, m, s, c); m.x = m.tx; m.z = m.tz; m.h = m.th; }
    if (snap && u.guns) setGuns(u, true);
    dims(u); u._d = dims(u);
  }
  function angSq(u, m) { const s = Math.sin(u.h), c = Math.cos(u.h), dx = m.x - u.x, dz = m.z - u.z; return Math.floor(-hyp(dx, dz) / 100) * 10 + Math.atan2(-dx * c + dz * s, dx * s + dz * c); }
  function place(u, m, s, c) { m.tx = u.x + s * m.sf - c * m.sl; m.tz = u.z + c * m.sf + s * m.sl; m.th = u.h + m.sh; }
  function setGuns(u, snap) {
    const s = Math.sin(u.h), c = Math.cos(u.h);
    u.guns.forEach((g, i) => { const l = (i - (u.guns.length - 1) / 2) * GUNSP, x = u.x - c * l, z = u.z + s * l; if (snap) { g.x = x; g.z = z; g.h = u.h; } g.tx = x; g.tz = z; });
  }

  (cfg.units || []).forEach((d, i) => { const u = makeUnit(d, d.side, i); B.units.push(u); if (d.type === "staff") B.sides[d.side].gen = u; });
  const strength = u => u.n * u.T.value * (u.cls === "gun" ? 1.4 : u.type === "staff" ? 0.4 : 1);
  const active = u => u.st === "ok" && u.n > 0 && !u.reserve;
  const fighting = u => u.st === "ok" && u.n > 0;
  for (const s of B.sides) s.str0 = B.units.filter(u => u.side === s.i).reduce((a, u) => a + strength(u), 0) || 1;
  const enemiesOf = (side, any) => B.units.filter(u => u.side !== side && u.n > 0 && !u.reserve && u.st !== "gone" && (any || u.st === "ok"));

  // ---------- ground ----------
  const zones = field.zones || [], walls = B.walls, solid = walls.filter(w => w.solid), blocks = field.blocks || [];
  const inZone = (q, x, z) => q.r != null ? hyp((x - q.x) / (q.sx || 1), (z - q.z) / (q.sz || 1)) < q.r : Math.abs(x - q.x) < q.w / 2 && Math.abs(z - q.z) < q.d / 2;
  function groundAt(x, z) { let slow = 1, cover = 0, wood = false, bog = false; for (const q of zones) if (inZone(q, x, z)) { if (q.k === "wood") { slow = Math.min(slow, 0.7); cover = Math.max(cover, 0.45); wood = true; } else if (q.k === "bog") { slow = Math.min(slow, 0.52); bog = true; } else if (q.k === "crop") { slow = Math.min(slow, 0.9); cover = Math.max(cover, 0.1); if (q.hide) wood = true; } else if (q.k === "abatis") { slow = Math.min(slow, 0.34); cover = Math.max(cover, 0.1); } }
    for (const w of solid) if (w.down && segDist(w, x, z) < 7) slow = Math.min(slow, 0.6); const water = !!sea && z > sea.z; if (sea && !water && z > sea.z - 9) slow = Math.min(slow, 0.7); return { slow, cover, wood, bog, water }; }
  const segDist = (w, x, z) => { const dx = w.x1 - w.x0, dz = w.z1 - w.z0, k = clamp(((x - w.x0) * dx + (z - w.z0) * dz) / (dx * dx + dz * dz), 0, 1); return hyp(w.x0 + dx * k - x, w.z0 + dz * k - z); };
  // the first standing rampart between two points (its own garrison walks through the gate)
  function barred(ax, az, bx, bz, side) { for (const w of solid) { if (w.down || w.side === side) continue; const rx = bx - ax, rz = bz - az, sx = w.x1 - w.x0, sz = w.z1 - w.z0, q = rx * sz - rz * sx; if (!q) continue; const t = ((w.x0 - ax) * sz - (w.z0 - az) * sx) / q, v = ((w.x0 - ax) * rz - (w.z0 - az) * rx) / q; if (t >= 0 && t <= 1 && v >= 0 && v <= 1) return w; } return null; }
  function shut(ax, az, bx, bz) { for (const w of solid) if (!w.down && barred1(w, ax, az, bx, bz) && segDist(w, ax, az) > 9 && segDist(w, bx, bz) > 9) return true; return false; }
  function barred1(w, ax, az, bx, bz) { const rx = bx - ax, rz = bz - az, sx = w.x1 - w.x0, sz = w.z1 - w.z0, q = rx * sz - rz * sx; if (!q) return false; const t = ((w.x0 - ax) * sz - (w.z0 - az) * sx) / q, v = ((w.x0 - ax) * rz - (w.z0 - az) * rx) / q; return t >= 0 && t <= 1 && v >= 0 && v <= 1; }
  function batterWall(w, k) { if (w.down) return; w.hp -= k; if (w.hp <= 0) { w.down = true; ev("breach", { w, i: walls.indexOf(w), x: (w.x0 + w.x1) / 2, z: (w.z0 + w.z1) / 2 }); for (const u of B.units) if (u.wall === w) u.wall = null; } }
  const breached = () => solid.some(w => w.down);
  // round by the nearest breach, if there is one, rather than up the ladders
  function via(u, x, z) { if (!solid.length || !breached() || !barred(u.x, u.z, x, z, u.side)) return null; let b = null, bd = 1e9; for (const w of solid) if (w.down) { const mx = (w.x0 + w.x1) / 2, mz = (w.z0 + w.z1) / 2, d = hyp(mx - u.x, mz - u.z) + hyp(mx - x, mz - z); if (d < bd) { bd = d; b = [mx, mz]; } } return b; }
  const LADDER = 6; // seconds for a man to get over a standing rampart
  function overWall(u, o, x0, z0, dt) { if (!u.byWall) return; const w = barred(x0, z0, o.x, o.z, u.side); if (!w) { if (o.climb > 0) o.climb = Math.max(0, o.climb - dt * 0.5); return; } if (u.cls === "inf") { o.climb = (o.climb || 0) + dt; if (o.climb > LADDER) { o.climb = 0; const dx = o.x - x0, dz = o.z - z0, d = hyp(dx, dz) || 1; o.x = x0 + dx / d * 1.2; o.z = z0 + dz / d * 1.2; return; } } o.x = x0; o.z = z0; }
  function wallCover(u) { // a wall or earthwork just in front of the men
    for (const w of walls) {
      if (w.down) continue; const dx = w.x1 - w.x0, dz = w.z1 - w.z0, len2 = dx * dx + dz * dz, k = clamp(((u.x - w.x0) * dx + (u.z - w.z0) * dz) / len2, 0, 1), px = w.x0 + dx * k - u.x, pz = w.z0 + dz * k - u.z, d = hyp(px, pz);
      if (d < 5 && (d < 1.5 || (px * Math.sin(u.h) + pz * Math.cos(u.h)) / d > 0.3)) return w.cover || 0.5;
    }
    return 0;
  }
  function pushOut(o, r, skip) { for (const b of blocks) { if (b === skip) continue; const dx = o.x - b.x, dz = o.z - b.z, c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), l = dx * c - dz * s, f = dx * s + dz * c, w = b.w / 2 + r, d = b.d / 2 + r; if (Math.abs(l) < w && Math.abs(f) < d) { let nl = l, nf = f; if (w - Math.abs(l) < d - Math.abs(f)) nl = l < 0 ? -w : w; else nf = f < 0 ? -d : d; o.x = b.x + nl * c + nf * s; o.z = b.z - nl * s + nf * c; return true; } } return false; }
  const inField = (x, z, m) => { m = m || 0; return Math.abs(x) < field.w / 2 - m && Math.abs(z) < field.d / 2 - m; };

  // ---------- orders (the only way in for the player and the computer general alike) ----------
  const O = {
    move(u, x, z, h, files, run, queue) {
      if (!fighting(u)) return false; x = clamp(x, -field.w / 2 + 8, field.w / 2 - 8); z = clamp(z, -field.d / 2 + 8, field.d / 2 - 8);
      const o = { k: "move", x, z, h, files, run: !!run };
      if (queue && u.order) { u.queue.push(o); return true; }
      if (u.reserve) u.reserve = 0;
      u.queue.length = 0; begin(u, o); return true;
    },
    attack(u, t, melee, run, queue) {
      if (!fighting(u) || !t || t.side === u.side || t.st === "gone") return false;
      const o = { k: "atk", t, melee: !!melee || u.cls === "cav" || (u.type === "clan" && (melee !== false || noAmmo(u))), run: !!run || u.cls === "cav" };
      if (u.cls === "gun") o.melee = false;
      if (queue && u.order) { u.queue.push(o); return true; }
      if (u.reserve) u.reserve = 0;
      u.queue.length = 0; begin(u, o); return true;
    },
    // into a house: the men take the windows and doors
    garrison(u, b, run) { if (!fighting(u) || u.cls !== "inf" || !b || u.house === b || B.units.some(q => q !== u && q.house === b && q.n > 0 && q.st === "ok" && q.side === u.side)) return false; if (B.phase === "deploy") { enter(u, b, true); return true; } u.queue.length = 0; begin(u, { k: "move", x: b.x, z: b.z, h: null, run: !!run, house: b }); return true; },
    batter(u, w) { if (!fighting(u) || u.cls !== "gun" || !w || w.down || !w.solid || w.side === u.side) return false; u.wall = w; u.wallSet = true; if (u.order) O.halt(u); u.hGoal = Math.atan2((w.x0 + w.x1) / 2 - u.x, (w.z0 + w.z1) / 2 - u.z); return true; },
    // sharpened stakes, set out before the battle: horses will not face them and men pick their way through
    stake(u) { if (B.phase !== "deploy" || u.cls !== "inf") return false; const i = B.stakes.findIndex(s => s.u === u); if (i >= 0) { B.stakes.splice(i, 1); return "off"; } if (B.stakes.filter(s => s.side === u.side).length >= (cfg.stakes == null ? 3 : cfg.stakes)) return false; const s = { u, side: u.side }; B.stakes.push(s); setStake(s); return true; },
    dismount(u) { // dragoons fight on foot with muskets, or get back in the saddle
      if (!fighting(u) || u.mel > 0 || (u.type !== "dragoon" && u.type !== "drfoot") || (u.cd.saddle || 0) > 0) return false; const foot = u.type === "dragoon"; u.type = foot ? "drfoot" : "dragoon"; u.T = TYPES[u.type]; u.cls = u.T.cls; u.cd.saddle = 6; u.formT = B.t + 3; u.order = null; u.queue.length = 0; u.chg = 0; u.volley = 0; u.tgt = null; u.form = "line"; u.files = defFiles(u, "line"); if (foot && !u.carb) { u.carb = true; for (const m of u.men) { m.ammo = u.T.ammo; m.rl = 0; } } u.ammoLeft = 1; layout(u); ev("saddle", { u, foot }); return true;
    },
    skirmish(u, on) { u.skirm = on; }, guard(u, on) { u.guard = on; if (on && u.order && u.order.chase) O.halt(u); },
    inspire(u) { // the general rides along the line and lifts it
      if (u.type !== "staff" || !fighting(u) || (u.cd.inspire || 0) > 0) return 0; let n = 0; u.cd.inspire = 90; for (const f of B.units) if (f.side === u.side && f !== u && f.st === "ok" && f.n > 0 && hyp(f.x - u.x, f.z - u.z) < aura(u) * 1.25) { f.buff.inspire = 22; f.morale = Math.min(baseMorale(f) + 6, f.morale + 6); n++; } ev("inspire", { u, n }); return n;
    },
    halt(u) { u.queue.length = 0; if (u.order) { u.order = null; u.run = false; } u.chg = 0; if (u.foes.size === 0) { u.hGoal = u.h; } },
    face(u, h) { if (!fighting(u)) return; u.queue.length = 0; const o = { k: "move", x: u.x, z: u.z, h, run: false, turn: true }; begin(u, o); },
    form(u, f, files) {
      if (!fighting(u) || u.cls === "gun" || u.house || (f === "wedge" && u.cls !== "cav") || (f === "square" && (u.cls !== "inf" || u.T.loose || u.type === "clan"))) return false;
      if (u.form === f && !files) return false;
      const d0 = u._d || dims(u), c = centre(u), was = u.form; u.form = f; u.files = files || defFiles(u, f); u._d = dims(u);
      if (f === "square") { u.x = c[0]; u.z = c[1]; if (u.order && u.order.k === "atk") u.order = null; }
      else if (was === "square") { u.x += Math.sin(u.h) * d0.f * 0.3; u.z += Math.cos(u.h) * d0.f * 0.3; }
      layout(u); u.formT = B.t; ev("form", { u, f }); return true;
    },
    fire(u, on) { u.fire = on; if (!on) u.ranksFire = false; },
    byRanks(u, on) { u.ranksFire = on; if (on) { u.fire = true; u.rkPh = 0; u.rkT = 0; } },
    volley(u) { // hold, level the muskets together, fire together
      if (!fighting(u) || u.cls !== "inf" || !u.T.range || u.mel || noAmmo(u)) return false;
      const load = u.men.filter(m => m.up && m.rl <= 0 && m.ammo > 0).length; if (load < u.n * 0.3 || u.volley > 0) return false;
      if (u.order && u.order.k === "move") O.halt(u);
      u.volley = 1.5; u.volT = 0; ev("present", { u }); return true;
    },
    steady(u) { // the officers dress the ranks and calm the men
      if (!fighting(u) || (u.cd.steady || 0) > 0) return false;
      u.cd.steady = 60 * (u.side === B.you && cfg.boost && cfg.boost.steady ? 1 - cfg.boost.steady : 1); u.buff.steady = 15; u.morale = Math.min(baseMorale(u), u.morale + 10); ev("steady", { u }); return true;
    },
    rally(u) { // the general calls the runaways back
      if (u.type !== "staff" || !fighting(u) || (u.cd.rally || 0) > 0) return 0;
      let n = 0; u.cd.rally = 75;
      for (const f of B.units) if (f.side === u.side && f !== u && f.n > 0 && hyp(f.x - u.x, f.z - u.z) < aura(u) * 1.5) { if (f.st === "rout" && f.n > f.n0 * 0.2) { rejoin(f, 34); n++; } else if (f.st === "ok") { f.buff.steady = Math.max(f.buff.steady || 0, 15); f.morale = Math.min(baseMorale(f), f.morale + 8); } }
      ev("rally", { u, n }); return n;
    },
    ammo(u, k) { u.ammoK = k; }
  };
  B.orders = O;
  const aura = g => AURA * (1 + 0.08 * (g.def.stars || 0));
  function setStake(s) { const u = s.u, c = Math.sin(u.h), k = Math.cos(u.h); s.h = u.h; s.w = width(u) + 4; s.x = u.x + c * 7; s.z = u.z + k * 7; }
  const inStake = (s, x, z, r) => { const dx = x - s.x, dz = z - s.z, a = Math.sin(s.h), c = Math.cos(s.h); return Math.abs(dx * a + dz * c) < 1.6 + (r || 0) && Math.abs(-dx * c + dz * a) < s.w / 2 + (r || 0); };
  function enter(u, b, now) { if (B.units.some(q => q !== u && q.house === b && q.n > 0)) { const f = B.units.find(q => q !== u && q.house === b && q.n > 0); if (f.side === u.side) { finish(u); return; } if (f.st === "ok") { u.order = { k: "atk", t: f, melee: true, run: true }; return; } } u.house = b; u.form = "house"; u.x = b.x; u.z = b.z; u.h = b.rot || 0; u.order = null; u.run = false; u.hGoal = null; u.chg = 0; u._d = null; u.formT = B.t; layout(u, now); ev("house", { u, b }); }
  function leave(u) { const b = u.house; if (!b) return; u.house = null; u.form = "line"; u.files = defFiles(u, "line"); u.h = u.side ? 0 : PI; const o = Math.max(b.w, b.d) / 2 + 3; u.x = b.x + Math.sin(u.h) * o; u.z = b.z + Math.cos(u.h) * o; u._d = null; layout(u); u.formT = B.t; }
  const noAmmo = u => u.cls === "gun" ? u.ammo <= 0 : u.ammoLeft === 0;

  function begin(u, o) {
    if (u.house && !(o.k === "atk" && !o.melee)) leave(u); if (o.k !== "atk" || u.cls !== "gun") u.wall = null; else u.wall = null; u.wallSet = false;
    u.order = o; u.run = o.run; u.arrived = false; u.chg = 0; u.chgBonus = 0;
    if (o.k === "move") {
      if (o.files && u.cls !== "gun" && u.form !== "square" && Math.abs(o.files - u.files) > 0) { u.files = clamp(Math.round(o.files), 3, u.n); u._d = null; layout(u); }
      if (u.mel > 0 || u.foes.size) { u.foes.clear(); u.mel = 0; u.flee2 = 3; u.morale -= 5; } // breaking off a fight is costly
    }
    if (o.k === "atk" && u.form === "square") O.form(u, "line");
  }
  function finish(u) { u.order = null; u.run = false; u.arrived = true; u.moving = false; if (u.queue.length) begin(u, u.queue.shift()); }
  // where the regiment will stand if ordered to face h at x, z (for the ghost markers)
  B.preview = function (u, x, z, h, files) {
    const keep = u.files, kh = u.form; const out = []; if (files && u.cls !== "gun" && u.form !== "square") u.files = clamp(Math.round(files), 3, u.n);
    const s = Math.sin(h), c = Math.cos(h); for (let i = 0; i < u.n; i++) { slotPos(u, i, _o); out.push(x + s * _o.f - c * _o.l, z + c * _o.f + s * _o.l); }
    u.files = keep; u.form = kh; return out;
  };

  // ---------- moving a regiment ----------
  function aboutFace(u) { // turn every man on the spot: the rear rank becomes the front
    const d = u._d || dims(u); if (u.form !== "square" && u.cls !== "gun") { u.x -= Math.sin(u.h) * (d.b - 0.5); u.z -= Math.cos(u.h) * (d.b - 0.5); }
    u.h = u.h + PI; layout(u);
  }
  function turnTo(u, h, dt) {
    let d = angd(h, u.h); if (Math.abs(d) < 0.01) { u.h = h; return true; }
    if (boxed(u)) return true;
    if (Math.abs(d) > 2.1 && u.cls !== "gun") { aboutFace(u); d = angd(h, u.h); }
    const hw = (u._d || dims(u)).hw, rate = u.cls === "gun" ? 0.7 : clamp(speedOf(u) * 1.15 / Math.max(3, hw), 0.12, 1.6), st = clamp(d, -rate * dt, rate * dt);
    if (u.lag > 5) return false;
    u.h += st; return Math.abs(d) < 0.04;
  }
  function speedOf(u) { if (u.boat) return 3.6; const v = (u.run || u.chg ? u.T.run * (u.chg ? 1.15 : 1) : u.T.walk) * (u.spd || 1) * u.slow * (1 - 0.35 * clamp((u.fat - 0.4) / 0.6, 0, 1)) * (u.form === "square" ? 0.5 : u.form === "column" ? 1.15 : 1); return u.order && u.order.cap && !u.run ? Math.min(v, u.order.cap) : v; }
  function advance(u, x, z, dt, stop) { // walk the anchor towards a point, waiting for stragglers
    const w0 = via(u, x, z); if (w0 && hyp(w0[0] - u.x, w0[1] - u.z) > 5) { x = w0[0]; z = w0[1]; stop = 0; } const dx = x - u.x, dz = z - u.z, d = hyp(dx, dz); if (d <= (stop || 0.15)) return !w0;
    const hill = (heightAt(u.x + dx / d * 6, u.z + dz / d * 6) - heightAt(u.x, u.z)) / 6;
    const v = speedOf(u) * clamp(1.45 - u.lag / 4, 0.12, 1) * clamp(1 - hill * 1.6, 0.55, 1.08), st = Math.min(d, v * dt);
    let mx = dx / d, mz = dz / d;
    const x0 = u.x, z0 = u.z;
    for (const b of blocks) { // steer round buildings
      if (u.order && (u.order.house === b || (u.order.t && u.order.t.house === b))) continue;
      const r = hyp(b.w, b.d) / 2 + Math.min(10, (u._d || dims(u)).hw * 0.6), ox = b.x - u.x, oz = b.z - u.z, al = ox * mx + oz * mz; if (al < 0 || al > r + 14 || al > d) continue;
      const la = ox * mz - oz * mx; if (Math.abs(la) < r) { const sg = la > 0 ? -1 : 1, k = clamp((r - Math.abs(la)) / r + 0.35, 0, 1.4) * clamp(1.2 - (al - r) / 14, 0, 1); const nx = mx + mz * sg * k, nz = mz - mx * sg * k, q = hyp(nx, nz) || 1; mx = nx / q; mz = nz / q; }
    }
    u.x += mx * st; u.z += mz * st; u.moving = true; u.hill = hill; overWall(u, u, x0, z0, dt);
    return false;
  }
  function stepOrder(u, dt) {
    const o = u.order; u.moving = false;
    if (u.cls === "gun" && u.setT > 0 && !o) u.setT -= dt;
    if (!o) { if (u.hGoal != null) { if (turnTo(u, u.hGoal, dt)) u.hGoal = null; else u.moving = true; } return; }
    if (u.cls === "gun") u.setT = 3.5;
    if (o.k === "move") {
      if (o.house && hyp(o.x - u.x, o.z - u.z) < Math.max(o.house.w, o.house.d) / 2 + 7) { enter(u, o.house); return; }
      const dx = o.x - u.x, dz = o.z - u.z, d = hyp(dx, dz), dir = Math.atan2(dx, dz), far = d > Math.max(8, (u._d || dims(u)).hw * 1.1);
      if (o.turn || (d < 0.6)) { u.x = d < 0.6 ? o.x : u.x; u.z = d < 0.6 ? o.z : u.z; if (o.h == null || turnTo(u, o.h, dt)) finish(u); else u.moving = true; return; }
      const back = o.h != null && Math.abs(angd(dir, o.h)) > 1.9 && d < 30 && !o.run; // step back facing the enemy
      const want = far && !back ? dir : (o.h != null ? o.h : dir), ok = turnTo(u, want, dt);
      if (!ok && Math.abs(angd(want, u.h)) > 0.7) { u.moving = true; return; }
      if (advance(u, o.x, o.z, dt)) { if (o.h == null || turnTo(u, o.h, dt)) finish(u); else u.moving = true; }
      return;
    }
    // attacking
    const t = o.t; if (t.st === "gone" || t.n <= 0 || (t.st === "rout" && !o.melee)) { finish(u); return; }
    if (t.st === "rout" && u.cls === "inf" && !o.chase) { o.chase = B.t; } if (o.chase && B.t - o.chase > 9) { finish(u); return; }
    if (t.hidden && t.side !== u.side && !o.melee) { finish(u); return; }
    if (u.mel > 0 || u.house) return;
    if (u.guard && o.chase) { finish(u); return; }
    const c = centre(t), dx = c[0] - u.x, dz = c[1] - u.z, dir = Math.atan2(dx, dz), d = distTo(t, u.x, u.z);
    if (o.melee) {
      const cr = u.cls === "cav" ? 62 : u.type === "clan" ? 70 : 34; o.d = d;
      if (d < cr && Math.abs(angd(dir, u.h)) < 0.9 && !u.chg) { u.chg = 1; u.chgBonus = 1; u.chgT = B.t; ev("charge", { u, t }); }
      if (u.chg && u.type === "clan" && !u.shotGiven && d < 32 && u.ammoLeft) { u.shotGiven = true; fireAll(u, t, 1); }
      turnTo(u, dir, dt); if (Math.abs(angd(dir, u.h)) < 1) { advance(u, c[0], c[1], dt, 0.5); } else u.moving = true;
      return;
    }
    const want = (u.cls === "gun" ? u.T.range * 0.95 : u.T.range * (o.close || 0.62)); if (noAmmo(u) && u.cls === "inf") { o.melee = true; return; }
    const facing = Math.abs(angd(dir, u.h)) < 0.35;
    if (!u.boat && (d <= want || (o.set && d <= u.T.range * 0.93))) { o.set = true; if (!facing) { turnTo(u, dir, dt); u.moving = Math.abs(angd(dir, u.h)) > 0.5; } if (u.cls === "gun" && facing && u.setT > 0) u.setT = Math.max(0, u.setT - dt - 0); if (u.cls === "gun" && facing) u.setT = (o.sT = (o.sT == null ? 3.5 : o.sT - dt)) > 0 ? o.sT : 0; return; }
    o.set = false; o.sT = null; turnTo(u, dir, dt); if (Math.abs(angd(dir, u.h)) < 0.7) advance(u, c[0], c[1], dt, want); else u.moving = true;
  }

  // ---------- fire ----------
  const ARC = 0.72;
  function sees(u, t) { return !t.hidden || t.side === u.side; }
  function clearShot(u, t) { // no friends standing in the way, no rampart either
    const c = centre(t), a = centre(u); if (solid.length && !u.T.shell && shut(a[0], a[1], c[0], c[1])) return false; const dx = c[0] - a[0], dz = c[1] - a[1], L2 = hyp(dx, dz) || 1, ux = dx / L2, uz = dz / L2, need = u.cls === "gun" ? 2 : Math.min(8, (u._d || dims(u)).hw * 0.55);
    for (const f of B.units) {
      if (f === u || f.side !== u.side || f.n <= 0 || f.st !== "ok" || f.reserve || f.T.loose) continue;
      const e = centre(f), al = (e[0] - a[0]) * ux + (e[1] - a[1]) * uz; if (al < 3 || al > L2 - 2) continue;
      const la = Math.abs((e[0] - a[0]) * uz - (e[1] - a[1]) * ux), fw = (f._d || dims(f)).hw * Math.abs(Math.cos(angd(f.h, Math.atan2(ux, uz)))) + 1;
      if (la < fw - need * 0.6 && (u.cls !== "gun" || heightAt(a[0], a[1]) - heightAt(e[0], e[1]) < 4)) return false;
    }
    return true;
  }
  function inArc(u, t) { if (boxed(u)) return true; const c = centre(t), d = t._d || dims(t); const a = Math.atan2(c[0] - u.x, c[1] - u.z), ex = Math.atan2(d.hw * 0.7, Math.max(4, hyp(c[0] - u.x, c[1] - u.z))); return Math.abs(angd(a, u.h)) < ARC + ex; }
  function pickTarget(u) {
    const o = u.order && u.order.k === "atk" ? u.order.t : null, range = u.cls === "gun" && ammoFor(u, null) === "can" ? CAN_RANGE : u.T.range;
    if (o && o.st !== "gone" && o.n > 0 && distTo(o, u.x, u.z) <= range && inArc(u, o) && sees(u, o) && clearShot(u, o)) return o;
    let best = null, bd = 1e9;
    for (const t of enemiesOf(u.side, true)) {
      if (!sees(u, t)) continue; let d = distTo(t, u.x, u.z); if (d > range || !inArc(u, t)) continue;
      if (t.foes.size && u.cls === "inf" && t.mel > 1) d += 60; // don't shoot into a fight if there is anything else
      if (t.st === "rout") d += 70; if (u.cls === "gun" && t.cls === "gun") d += 40;
      if (d < bd && clearShot(u, t)) { bd = d; best = t; }
    }
    return best;
  }
  function hitChance(r, R0) { return r >= R0 ? 0 : 0.012 + 0.15 * Math.pow(1 - r / R0, 1.55); }
  function victim(t, x, z) { let b = null, bd = 1e9; for (let i = 0; i < 4; i++) { const m = t.men[Math.floor(R() * t.men.length)]; if (!m.up) continue; const d = (m.x - x) ** 2 + (m.z - z) ** 2 + (b ? 0 : 0); if (d < bd) { bd = d; b = m; } } if (!b) b = t.men.find(m => m.up) || null; return b; }
  function shootMan(u, m, t, k) {
    m.ammo--; m.rl = u.T.reload * u.mReload * (u.buff.inspire > 0 ? 0.85 : 1) * rnd(0.9, 1.12) * (1 + 0.35 * clamp(u.fat - 0.35, 0, 1)) * (u.morale < 16 ? 1.25 : 1); m.rl0 = m.rl; m.flash = 0.12; m.act = 0; u.fired = B.t;
    const v = victim(t, m.x, m.z); if (!v) return; const r = hyp(v.x - m.x, v.z - m.z);
    let p = hitChance(r, u.T.range * 1.08) * u.T.acc * u.mAcc * k;
    p *= (1 - t.cover) * (t.T.loose ? 0.6 : 1) * (t.form === "column" || t.form === "square" ? 1.25 : 1) * (t.cls === "gun" ? 0.55 : t.cls === "cav" ? 1.15 : 1) * (t.T.targe ? 0.9 : 1);
    if (u.morale < 16) p *= 0.7; const dh = heightAt(m.x, m.z) - heightAt(v.x, v.z); p *= clamp(1 + dh * 0.02, 0.85, 1.2);
    const flank = Math.abs(angd(Math.atan2(m.x - t.x, m.z - t.z), t.h)); if (flank > 1.2 && !boxed(t)) p *= 1.3; // firing down the length of a line
    ev("shot", { x: m.x, z: m.z, h: m.h, u }); u.vol++;
    if (R() < p) kill(v, u, m, "ball"); else if (R() < 0.15) t.under = B.t;
    t.under = B.t;
  }
  function fireAll(u, t, k) { let n = 0; for (const m of u.men) if (m.up && m.rl <= 0 && m.ammo > 0) { shootMan(u, m, t, k); n++; } if (n) ev("volley", { u, n, t }); return n; }
  function stepFire(u, dt) {
    for (const m of u.men) { if (m.flash > 0) m.flash -= dt; }
    if (u.cls === "gun") { stepGuns(u, dt); return; }
    if (!u.T.range) return;
    const still = !u.boat && !u.moving && !u.chg && u.mel <= 0 && u.st === "ok" && B.t - (u.formT || -9) > 2.2;
    if (still) for (const m of u.men) if (m.up && m.rl > 0) m.rl -= dt;
    if (u.thinkT <= 0) u.tgt = still ? pickTarget(u) : null;
    if (!still) { u.aimT = 0; if (u.volley > 0) { u.volley = 0; } return; }
    const t = u.tgt;
    if (!t || t.n <= 0) { u.aimT = Math.max(0, u.aimT - dt); if (u.volley > 0) { u.volT += dt; if (u.volT > 5) { u.volley = 0; ev("novolley", { u }); } } return; }
    if (u.volley > 0) { u.volley -= dt; if (u.volley <= 0) { u.volley = 0; const n = fireAll(u, t, 1.45); u.lastVol = B.t; if (n > u.n * 0.5) t.shock = Math.max(t.shock || 0, 7); } return; }
    if (!u.fire) return;
    u.aimT += dt; if (u.aimT < 1) return;
    if (u.ranksFire && u.form === "line") { // rear, middle, front, and round again
      u.rkT -= dt; if (u.rkT > 0) return; const rows = rowsOf(u); let n = 0; const r = rows - 1 - (u.rkPh % rows);
      for (const m of u.men) if (m.up && m.rk === r && m.rl <= 0 && m.ammo > 0) { shootMan(u, m, t, 1.18); n++; }
      if (n) ev("volley", { u, n, t, rank: r }); u.rkPh++; u.rkT = n ? u.T.reload * u.mReload / Math.max(1, rows) * 1.02 : 0.3; return;
    }
    let n = 0;
    for (const m of u.men) { if (!m.up || m.rl > 0 || m.ammo <= 0) continue; if (hyp(m.tx - m.x, m.tz - m.z) > 1.5) continue; if (m.hold == null) m.hold = rnd(0, 0.9); m.hold -= dt; if (m.hold <= 0) { m.hold = null; shootMan(u, m, t, 1); n++; } }
    if (n > 5) ev("volley", { u, n, t });
  }
  function ammoFor(u, t) { const far = u.T.shell ? "shell" : "shot"; if (u.ammoK !== "auto") return u.ammoK === "can" ? "can" : far; if (!t) return far; return distTo(t, u.x, u.z) < CAN_RANGE * 0.8 && t.cls !== "gun" && !t.house ? "can" : far; }
  function stepGuns(u, dt) {
    const crew = u.n, working = Math.min(u.guns.length, Math.ceil(crew / 2)); setGuns(u);
    for (const g of u.guns) { const dx = g.tx - g.x, dz = g.tz - g.z, d = hyp(dx, dz), v = 3.4 * dt; if (d > 0.05) { const k = Math.min(1, v / d); g.x += dx * k; g.z += dz * k; } g.h += clamp(angd(u.h, g.h), -1.2 * dt, 1.2 * dt); if (g.rec > 0) g.rec -= dt; }
    if (u.st !== "ok" || u.mel > 0 || u.moving || u.setT > 0 || u.boat) { u.tgt = null; return; }
    if (u.thinkT <= 0) {
      u.tgt = pickTarget(u);
      if (solid.length && !u.wallSet && !(u.order && u.order.k === "atk")) { u.wall = null; if (solid.filter(w => w.down).length < 2) { let bd = u.T.range; for (const w of solid) { if (w.down || w.side === u.side) continue; const mx = (w.x0 + w.x1) / 2, mz = (w.z0 + w.z1) / 2, d = hyp(mx - u.x, mz - u.z) - (100 - w.hp) * 0.6; if (d < bd && Math.abs(angd(Math.atan2(mx - u.x, mz - u.z), u.h)) < 0.8) { bd = d; u.wall = w; } } } }
      if (u.wall && u.wall.down) u.wall = null;
    }
    const near = u.tgt && distTo(u.tgt, u.x, u.z) < CAN_RANGE * 0.7;
    u.guns.forEach((g, i) => { if (i < working && g.rl > 0) g.rl -= dt * (crew >= u.guns.length * 3 ? 1 : 0.7); });
    if ((!u.tgt && !u.wall) || !u.fire || u.ammo <= 0) return;
    for (let i = 0; i < working; i++) { const g = u.guns[i]; if (g.rl > 0) continue; g.rl = u.T.reload * u.mReload * rnd(0.9, 1.25); g.rec = 0.6; u.ammo -= 1 / u.guns.length; if (u.wall && !near) fireWall(u, g, u.wall); else if (u.tgt) fireGun(u, g, u.tgt); }
  }
  function fireWall(u, g, w) { const k = rnd(0.2, 0.8), x = w.x0 + (w.x1 - w.x0) * k, z = w.z0 + (w.z1 - w.z0) * k, d = hyp(x - g.x, z - g.z), a = Math.atan2(x - g.x, z - g.z); u.fired = B.t; g.h = a; ev("gun", { x: g.x, z: g.z, h: a, kind: "shot", u }); B.balls.push({ x: g.x, z: g.z, x0: g.x, z0: g.z, h: a, v: u.T.shell ? 85 : 150, d: 0, land: d + 30, max: d + 60, hit: new Set(), n: 0, u, y: 1.4, wall: w, end: d }); }
  function burst(b) { // a shell goes off among the enemy
    ev("burst", { x: b.x, z: b.z }); let n = 0; for (const w of solid) if (!w.down && w.side !== b.u.side && segDist(w, b.x, b.z) < 6) batterWall(w, 2);
    for (const e of B.units) { if (e.side === b.u.side || e.n <= 0 || e.reserve || e.st === "gone" || distTo(e, b.x, b.z) > 7) continue; e.under = e.underShot = B.t; e.shock = Math.max(e.shock || 0, 5); for (const m of e.men) { if (!m.up || n > 7) continue; const r = hyp(m.x - b.x, m.z - b.z); if (r < 6.5 && R() < 0.4 * (1 - r / 7.5) * b.u.mAcc) { n++; kill(m, b.u, null, "can", Math.atan2(m.x - b.x, m.z - b.z)); } } }
  }
  function fireGun(u, g, t) {
    const kind = ammoFor(u, t), v = victim(t, g.x, g.z); if (!v) return; const d = hyp(v.x - g.x, v.z - g.z); u.fired = B.t;
    const spread = kind === "can" ? 0.05 : (0.018 + 0.00005 * d) / u.mAcc, a = Math.atan2(v.x - g.x, v.z - g.z) + (R() + R() - 1) * spread; g.h = a;
    ev("gun", { x: g.x, z: g.z, h: a, kind, u });
    if (kind === "shell") { B.balls.push({ x: g.x, z: g.z, x0: g.x, z0: g.z, h: a + (R() - 0.5) * 0.05, v: 78, d: 0, land: Math.max(40, d + rnd(-15, 15) / u.mAcc), max: 1e4, hit: new Set(), n: 0, u, y: 1.2, shell: 1 }); return; }
    if (kind === "can") {
      let hits = 0; const rng = CAN_RANGE;
      for (const e of B.units) { if (e.n <= 0 || e.reserve || e.st === "gone" || e.side === u.side || distTo(e, g.x, g.z) > rng) continue;
        for (const m of e.men) { if (!m.up) continue; const dx = m.x - g.x, dz = m.z - g.z, r = hyp(dx, dz); if (r > rng) continue; if (Math.abs(angd(Math.atan2(dx, dz), a)) > 0.115) continue; if (hits < 14 && R() < 0.3 * Math.pow(1 - r / rng, 0.8) * u.mAcc * (1 - e.cover * 0.6) * (e.T.loose ? 0.7 : 1)) { hits++; kill(m, u, null, "can", a); } } e.under = e.underShot = B.t; }
      return;
    }
    const over = rnd(-10, 14) * (d / 200); B.balls.push({ x: g.x, z: g.z, x0: g.x, z0: g.z, h: a, v: 150, d: 0, land: Math.max(20, d + over - 5), max: d + 90, hit: new Set(), n: 0, u, y: 1.2 });
  }
  function stepBalls(dt) {
    for (let i = B.balls.length - 1; i >= 0; i--) {
      const b = B.balls[i], u0 = b.u, st = b.v * dt, s = Math.sin(b.h), c = Math.cos(b.h); b.d += st; const ox = b.x, oz = b.z; b.x += s * st; b.z += c * st;
      if (b.shell) { if (b.d >= b.land) { burst(b); B.balls.splice(i, 1); } continue; }
      if (b.wall && b.d >= b.end - 1) { batterWall(b.wall, 3.4 * u0.mAcc); ev("wallhit", { x: b.x, z: b.z, h: b.h }); B.balls.splice(i, 1); continue; }
      if (solid.length && !b.wall) { const w = barred(ox, oz, b.x, b.z, u0.side); if (w && R() < 0.65) { batterWall(w, 1.5); ev("wallhit", { x: b.x, z: b.z, h: b.h }); B.balls.splice(i, 1); continue; } }
      if (b.d > b.land && !b.g) { b.g = 1; ev("graze", { x: b.x, z: b.z, h: b.h }); }
      if (b.d > b.land - 6) {
        if (b.v > 40) b.v -= 150 * dt;
        for (const e of B.units) { if (e.side === b.u.side || e.n <= 0 || e.reserve || e.st === "gone" || distTo(e, b.x, b.z) > st + 2) continue; e.underShot = e.under = B.t;
          for (const m of e.men) { if (!m.up || b.hit.has(m) || b.n > 3) continue; const dx = m.x - b.x, dz = m.z - b.z, al = dx * s + dz * c, la = Math.abs(dx * c - dz * s); if (al > -st - 0.3 && al < 0.5 && la < 0.55) { b.hit.add(m); if (R() < 0.5 * u0.mAcc * (1 - e.cover * 0.5)) { b.n++; b.v *= 0.93; kill(m, b.u, null, "shot", b.h); } } } }
      }
      if (b.d > b.max || b.v < 35 || b.n > 3) { if (b.g) ev("graze", { x: b.x, z: b.z, h: b.h }); B.balls.splice(i, 1); }
    }
  }
  function kill(m, by, man, how, dir) {
    if (!m.up) return; m.up = false; const u = m.u; u.n--; u.hurt += 100 / u.n0; if (by) { by.kills++; B.sides[by.side].kills++; } B.sides[u.side].lost++;
    ev("die", { m, u, x: m.x, z: m.z, h: m.h, how, dir: dir != null ? dir : man ? Math.atan2(m.x - man.x, m.z - man.z) : m.h + PI, run: m.v > 3.5 });
    u.dirty = true; u._d = null;
    if (u.type === "staff" && m.role === 5) { B.sides[u.side].genDead = B.t; B.sides[u.side].gen = null; ev("general", { u, side: u.side }); }
    if (u.n <= 0) { u.st = "gone"; u.foes.clear(); ev("destroyed", { u }); }
  }

  // ---------- hand to hand ----------
  function contact() { // who is touching whom
    const live = B.units.filter(u => u.n > 0 && u.st !== "gone" && !u.reserve);
    for (let i = 0; i < live.length; i++) { const a = live[i]; for (let j = i + 1; j < live.length; j++) { const b = live[j]; if (a.side === b.side) continue; if (a.st !== "ok" && b.st !== "ok") continue;
      const close = !!(a.foes.has(b.id) || b.foes.has(a.id));
      const eager = (a.st === "ok" && (a.chg || (a.order && a.order.k === "atk" && a.order.melee))) || (b.st === "ok" && (b.chg || (b.order && b.order.k === "atk" && b.order.melee))) || a.mel > 0 || b.mel > 0;
      if (!close && !eager) { if (gap(a, b) > 2.5) continue; } else if (gap(a, b) > (close ? 16 : 5)) { if (close) { a.foes.delete(b.id); b.foes.delete(a.id); } continue; }
      let md = 1e9; for (const m of a.men) { if (!m.up) continue; for (const q of b.men) { if (!q.up) continue; const d = (m.x - q.x) ** 2 + (m.z - q.z) ** 2; if (d < md) md = d; } if (md < 4) break; }
      md = Math.sqrt(md);
      if (md < 2.3 && !close) { if (a.st === "ok") a.foes.add(b.id); if (b.st === "ok") b.foes.add(a.id); clash(a, b); }
      else if (md > 9 && close) { a.foes.delete(b.id); b.foes.delete(a.id); }
    } }
    for (const u of live) { if (u.flee2 > 0) { u.foes.clear(); } const was = u.mel > 0; u.mel = u.foes.size && u.st === "ok" ? Math.max(u.mel, 0.01) : 0; if (was && !u.mel) { u.chg = 0; u.chgBonus = 0; if (u.order && u.order.k === "atk" && (u.order.t.st !== "ok" || u.order.t.n <= 0)) { if (u.cls === "cav" && u.order.t.n > 0 && u.order.t.st === "rout") { /* ride them down */ } else finish(u); } regroup(u); } }
  }
  function regroup(u) { // re-form where the men now are
    if (u.n <= 0) return; if (u.house) { layout(u); return; } let x = 0, z = 0; for (const m of u.men) if (m.up) { x += m.x; z += m.z; } x /= u.n; z /= u.n; const d = u._d || dims(u); if (u.form === "square") { u.x = x; u.z = z; } else { u.x = x + Math.sin(u.h) * d.b / 2; u.z = z + Math.cos(u.h) * d.b / 2; } u._d = null; layout(u); u.formT = B.t; }
  function clash(a, b) {
    for (const [p, q] of [[a, b], [b, a]]) {
      if (!p.chg || p.st !== "ok") continue; let k = p.T.push * (0.6 + 0.4 * Math.min(1, (B.t - (p.chgT || B.t)) / 3));
      const cav = p.cls === "cav", ang = Math.abs(angd(Math.atan2(p.x - q.x, p.z - q.z), q.h));
      if (boxed(q) && cav) { p.morale -= 22; p.chgBonus = 0; k = 0; ev("repulse", { u: p, t: q }); }
      else { if (q.house) k *= 0.35; if (p.form === "wedge") k *= q.form === "square" ? 1 : 1.25; if (p.buff.inspire > 0) k *= 1.12; if (!boxed(q)) k *= ang > 2.2 ? 2.1 : ang > 1.1 ? 1.6 : 1; if (cav && q.cls === "inf" && q.form === "line") k *= 1.25; }
      if (q.st === "ok") { q.morale -= k; q.shock = Math.max(q.shock || 0, k * 0.6); }
    }
    ev("clash", { a, b, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  }
  function stepMelee(u, dt) {
    u.mel += dt; u.moving = true; const foes = [...u.foes].map(i => B.units[i]).filter(f => f && f.n > 0 && f.st !== "gone"); if (!foes.length) { u.foes.clear(); u.mel = 0; return; }
    const cav = u.cls === "cav", sq = boxed(u), in0 = u.house; let cx = 0, cz = 0;
    for (const m of u.men) {
      if (!m.up) continue; cx += m.x; cz += m.z; const ox = m.x, oz = m.z;
      if (!m.tm || !m.tm.up || m.fight <= 0) { m.fight = rnd(0.3, 0.6); let b = null, bd = 1e9; for (const f of foes) for (const q of f.men) { if (!q.up) continue; const d = (q.x - m.x) ** 2 + (q.z - m.z) ** 2; if (d < bd) { bd = d; b = q; } } m.tm = b; } m.fight -= dt;
      const q = m.tm; if (!q) continue; const dx = q.x - m.x, dz = q.z - m.z, d = hyp(dx, dz) || 0.01, reach = cav || q.u.cls === "cav" ? 2.3 : 1.65; m.h += clamp(angd(Math.atan2(dx, dz), m.h), -7 * dt, 7 * dt);
      if (d > reach) { if (sq && hyp(m.tx - m.x, m.tz - m.z) > 1.2) { const e = hyp(m.tx - m.x, m.tz - m.z); m.x += (m.tx - m.x) / e * 2 * dt; m.z += (m.tz - m.z) / e * 2 * dt; } else if (!sq) { const v = (u.chgBonus > 0 ? u.T.run : u.T.walk * 1.2) * u.slow; m.x += dx / d * Math.min(v * dt, d - reach + 0.1); m.z += dz / d * Math.min(v * dt, d - reach + 0.1); m.v = v; } m.act = 0; if (u.byWall) overWall(u, m, ox, oz, dt); }
      else {
        m.v = 0; m.hit -= dt; m.act = m.hit < 0.35 ? 2 : 1;
        if (m.hit <= 0) {
          m.hit = rnd(0.9, 1.5); const w = q.u; let a = u.T.att * u.mAtt * (1 + u.chgBonus * u.T.push / 14) * (1 - 0.35 * clamp(u.fat - 0.3, 0, 0.7)), df = w.T.def * (w.st === "rout" ? 0.35 : 1);
          if (cav && w.cls === "inf") a *= w.form === "square" ? 0.22 : 1.25; if (!cav && w.cls === "cav") a *= sq ? 1.8 : 0.75;
          if (Math.abs(angd(Math.atan2(m.x - q.x, m.z - q.z), q.h)) > 1.9) a *= 1.5; if (w.T.targe) df *= 1.15; if (w.house) df *= 1.7; else if (w.cover >= 0.6) df *= 1.35; if (w.guard) df *= 1.1; if (u.buff.inspire > 0) a *= 1.15; if (u.form === "wedge") a *= 1.12; if (w.form === "wedge") df *= 0.85; if (u.morale < 16) a *= 0.8;
          if (w.type === "staff" && q.role === 5) a *= 0.35;
          if (R() < 0.07 * a / (df * 0.9 + 1.5)) kill(q, u, m, "steel"); if (R() < 0.12) ev("steel", { x: m.x, z: m.z });
        }
      }
    }
    if (u.chgBonus > 0) u.chgBonus = Math.max(0, u.chgBonus - dt / 6);
    if (u.n) { cx /= u.n; cz /= u.n; if (!sq) { const f = foes[0]; u.h += clamp(angd(Math.atan2(f.x - cx, f.z - cz), u.h), -0.6 * dt, 0.6 * dt); const d = u._d || dims(u); u.x += (cx + Math.sin(u.h) * d.b / 2 - u.x) * Math.min(1, dt * 2); u.z += (cz + Math.cos(u.h) * d.b / 2 - u.z) * Math.min(1, dt * 2); } }
    if (!in0) jostle(u, dt);
  }
  function jostle(u, dt) { // men in the press don't stand inside each other
    const cs = u.cls === "cav" ? 1.7 : 0.8, H = new Map(); for (const m of u.men) if (m.up) { const k = Math.floor(m.x / cs) * 9973 + Math.floor(m.z / cs), q = H.get(k); if (q) { const dx = m.x - q.x, dz = m.z - q.z, d = hyp(dx, dz) || 0.01; if (d < cs) { const p = (cs - d) * 3 * dt / d; m.x += dx * p + 1e-4; m.z += dz * p; q.x -= dx * p; q.z -= dz * p; } } else H.set(k, m); }
  }

  // ---------- the men ----------
  function stepMen(u, dt) {
    if (u.mel > 0 && u.st === "ok") { stepMelee(u, dt); return; }
    if (u.st === "rout") { stepRout(u, dt); return; }
    const s = Math.sin(u.h), c = Math.cos(u.h), top = speedOf(u) * (u.moving ? 1.45 : 1.3) + 0.4, gun = u.cls === "gun"; let lag = 0, n = 0;
    for (const m of u.men) {
      if (!m.up) continue; place(u, m, s, c); m.act = 0; const dx = m.tx - m.x, dz = m.tz - m.z, d = hyp(dx, dz); lag += d; n++;
      if (d > 0.12) {
        const v = Math.min(top * (d > 4 ? 1.1 : 1), d / dt, u.moving ? 99 : Math.max(0.8, d * 2.2)), st = Math.min(d, v * dt); const ox = m.x, oz = m.z; m.x += dx / d * st; m.z += dz / d * st; if (u.byWall) overWall(u, m, ox, oz, dt); m.v += (v - m.v) * Math.min(1, dt * 8);
        const face = d > 1.6 && v > 1 ? Math.atan2(dx, dz) : m.th; m.h += clamp(angd(face, m.h), -6 * dt, 6 * dt);
      } else { m.v *= 0.7; m.h += clamp(angd(m.th, m.h), -5 * dt, 5 * dt); }
      if (gun) m.v = Math.max(m.v, u.moving ? 1.5 : 0);
    }
    u.lag = n ? lag / n : 0;
  }
  function stepRout(u, dt) {
    u.routT += dt; const back = u.side ? -1 : 1, v = u.T.run * 0.98 * u.slow; let ex = 0, ez = back; // away from the nearest enemies, towards home
    if (u.thinkT <= 0) { let nx = 0, nz = 0; for (const e of enemiesOf(u.side)) { const dx = u.x - e.x, dz = u.z - e.z, d = hyp(dx, dz) || 1; if (d < 90) { nx += dx / d * (90 - d) / 60; nz += dz / d * (90 - d) / 60; } } const l = hyp(nx, nz + back) || 1; u.rx = nx / l; u.rz = (nz + back) / l; }
    ex = u.rx || 0; ez = u.rz || back; let cx = 0, cz = 0, n = 0, out = 0; const hb = Math.atan2(ex, ez);
    for (const m of u.men) { if (!m.up) continue; const j = Math.sin(m.i * 7.3 + B.t * 0.5) * 0.3, h = hb + j; m.h += clamp(angd(h, m.h), -6 * dt, 6 * dt); const w = v * (0.86 + (m.i % 7) * 0.045); m.x += Math.sin(m.h) * w * dt; m.z += Math.cos(m.h) * w * dt; m.v = w; m.act = 0; cx += m.x; cz += m.z; n++; if (!inField(m.x, m.z, -6)) out++; }
    if (!n) return; u.x = cx / n; u.z = cz / n; u.h = hb; u._d = null;
    if (out > n * 0.6) { u.st = "gone"; u.foes.clear(); ev("fled", { u }); }
  }
  function rejoin(u, mor) { u.house = null; u.st = "ok"; u.morale = Math.max(u.morale, mor); u.order = null; u.queue.length = 0; u.h = u.side ? 0 : PI; u.form = "line"; u.files = defFiles(u, "line"); u.lag = 0; regroup(u); ev("rallied", { u }); }

  // ---------- morale ----------
  function stepMorale(u, dt) {
    u.hurt *= Math.exp(-dt / 9); if (u.shock) u.shock = Math.max(0, u.shock - dt * 1.4);
    for (const k in u.buff) if (u.buff[k] > 0) u.buff[k] -= dt; for (const k in u.cd) if (u.cd[k] > 0) u.cd[k] -= dt;
    if (u.thinkT > 0) return; const W = [], add = (v, w) => { if (Math.abs(v) >= 1) W.push([Math.round(v), w]); return v; }; let g = baseMorale(u);
    const lost = 1 - u.n / u.n0; g += add(-92 * Math.pow(lost, 1.2), "Losses"); g += add(-Math.min(30, u.hurt * 1.15), "Heavy fire"); if (u.shock) g += add(-u.shock, "Shaken by a shock");
    g += add(-14 * clamp((u.fat - 0.35) / 0.65, 0, 1), "Tired"); if (B.t - u.underShot < 5) g += add(-5, "Under cannon fire");
    let fl = 0; const C = centre(u);
    for (const e of enemiesOf(u.side)) { if (e.hidden) continue; const d = distTo(e, C[0], C[1]) - 2, rr = u.foes.has(e.id) ? 30 : e.cls === "cav" ? 45 : 32; if (d > rr || boxed(u)) continue; const a = Math.abs(angd(Math.atan2(e.x - C[0], e.z - C[1]), u.h)), on = u.foes.has(e.id) || e.chg || e.tgt === u || (e.order && e.order.t === u); if (a > 2.2) fl = Math.max(fl, on ? 20 : 9); else if (a > 1.15 && d < 28) fl = Math.max(fl, on ? 13 : 5); }
    if (fl) g += add(-fl, fl > 14 ? "Attacked in the rear" : fl > 8 && fl !== 9 ? "Attacked in the flank" : "Enemy round the side");
    let near = 0, run = 0; for (const f of B.units) { if (f.side !== u.side || f === u || f.n <= 0 || f.reserve) continue; const d = hyp(f.x - u.x, f.z - u.z); if (f.st === "rout" && f.routT < 25 && d < 75) run++; else if (f.st === "ok" && f.cls !== "gun" && d < 45) near++; }
    if (near) g += add(Math.min(9, near * 3.5), "Friends close by"); if (run) g += add(-Math.min(15, run * 5), "Friends running away");
    const S = B.sides[u.side]; if (S.gen && S.gen !== u && S.gen.st === "ok" && hyp(S.gen.x - u.x, S.gen.z - u.z) < aura(S.gen)) g += add(10 + (S.gen.def.stars || 0) * 1.5, "The general is here"); if (S.genDead >= 0) g += add(B.t - S.genDead < 40 ? -14 : -5, "The general is down");
    if (u.cover > 0.2 && !u.mel) g += add(u.house ? 12 : 5, u.house ? "Behind stout walls" : "In cover"); if (u.buff.inspire > 0) g += add(6, "Inspired by the general"); if (u.chg || u.chgBonus > 0) g += add(9, "Charging!"); if (u.buff.steady > 0) g += add(20, "Steadied by officers"); if (noAmmo(u) && u.T.range && u.type !== "clan" && u.cls !== "cav") g += add(-6, "Out of ammunition");
    if (u.mel > 2) { let theirs = 0; for (const i of u.foes) { const f = B.units[i]; if (f) theirs += f.n * f.T.att * (f.st === "ok" ? 1 : 0.2); } const r = u.n * u.T.att / Math.max(1, theirs); g += add(clamp(Math.log(r) * 13, -14, 12), r > 1 ? "Winning the fight" : "Losing the fight"); }
    u.mGoal = g; u.why = W.sort((a, b) => a[0] - b[0]);
    const th = 0.4, m = u.morale; u.morale = g < m ? Math.max(g, m - 15 * th) : Math.min(g, m + 5 * th);
    if (u.st === "ok" && u.morale <= 0) rout(u);
    else if (u.st === "rout" && u.routT > 9 && u.routs < (S.genDead >= 0 ? 2 : 3) && u.n > u.n0 * 0.28 && !enemiesOf(u.side).some(e => hyp(e.x - u.x, e.z - u.z) < 75) && g > 14) { rejoin(u, 22); }
  }
  function rout(u) {
    if (u.house) { u.house = null; u.form = "line"; u._d = null; } u.st = "rout"; u.routs++; u.routT = 0; u.order = null; u.queue.length = 0; u.chg = 0; u.mel = 0; u.foes.clear(); u.tgt = null; u.volley = 0; u.rx = 0; u.rz = u.side ? -1 : 1; if (u.routs >= 3 || u.n < u.n0 * 0.25) u.routs = 3; if (u.cls === "gun") { u.routs = 3; } ev("rout", { u });
  }
  const moraleWord = u => { if (u.st === "rout") return u.routs >= 3 ? "Shattered" : "Running!"; for (const [v, w] of MORALE) if (u.morale >= v) return w; return "Wavering"; };
  const fatWord = u => { for (const [v, w] of FATIGUE) if (u.fat < v) return w; return "Exhausted"; };

  // ---------- one step ----------
  B.step = function (dt) {
    B.n++; if (B.phase !== "battle") return; B.t += dt;
    if (B.n % 8 === 0) contact();
    for (const u of B.units) {
      if (u.n <= 0 || u.st === "gone" || u.reserve) { if (u.reserve && u.reserve > 0 && u.reserve < 1e6 && B.t > u.reserve) { u.reserve = 0; ev("arrive", { u }); } continue; }
      u.thinkT -= dt; if (u.flee2 > 0) u.flee2 -= dt;
      if (u.thinkT <= 0) {
        const G = groundAt(u.x, u.z); u.slow = G.slow; u.wood = G.wood; if (u.boat && !G.water) { u.boat = false; u.formT = B.t; if (u.form === "column" && u.cls !== "gun") { u.form = "line"; u.files = defFiles(u, "line"); layout(u); } ev("ashore", { u }); } else if (G.water) u.boat = true;
        u.byWall = solid.length > 0 && solid.some(w => !w.down && w.side !== u.side && segDist(w, u.x, u.z) < (u._d || dims(u)).hw + (u._d || dims(u)).b + 14);
        for (const s of B.stakes) if (u.st === "ok" && distTo(u, s.x, s.z) < 4 + s.w / 2) { let k = 0; for (const m of u.men) if (m.up && inStake(s, m.x, m.z)) k++; if (k > 1) { if (u.cls === "cav") { if (u.side !== s.side && (u.chg || u.run) && B.t - (u.stuck || -99) > 8) { u.stuck = B.t; u.chg = 0; u.chgBonus = 0; u.morale -= 26; let q = 0; for (const m of u.men) if (m.up && q < 3 && inStake(s, m.x, m.z, 1)) { q++; kill(m, s.u.n > 0 ? s.u : null, null, "steel"); } ev("staked", { u }); } u.slow *= 0.35; } else u.slow *= 0.55; } } u.bog = G.bog; u.cover = u.house ? 0.72 : u.moving ? G.cover * 0.6 : Math.max(G.cover, wallCover(u)); if (u.cls === "cav" && G.wood) u.slow *= 0.7;
        u.ammoLeft = u.T.range && u.cls === "inf" ? u.men.reduce((a, m) => a + (m.up ? m.ammo : 0), 0) : 0;
        let hid = false; if (WX.see && !u.mel && B.t - u.fired > 5) { hid = true; for (const e of enemiesOf(u.side)) if (distTo(e, u.x, u.z) < WX.see) { hid = false; break; } } if (!hid && u.wood && u.cls === "inf" && !u.run && !u.mel && B.t - u.fired > 7) { hid = true; const nr = u.T.stealth ? 34 : 52; for (const e of enemiesOf(u.side)) if (distTo(e, u.x, u.z) < nr) { hid = false; break; } } if (u.hidden && !hid) ev("found", { u }); u.hidden = hid;
        // a regiment left alone turns to meet an enemy it can't see down its muskets
        if (u.skirm && u.T.loose && u.st === "ok" && !u.mel && !u.house && !(u.order && u.order.melee) && !(u.order && u.order.back)) { let b = null, bd = 1e9; for (const e of enemiesOf(u.side)) { if (e.hidden || e.cls === "gun") continue; const d = distTo(e, u.x, u.z) - (e.cls === "cav" ? 38 : 0); if (d < bd) { bd = d; b = e; } } if (b && bd < 40) { const c = centre(b), a = Math.atan2(u.x - c[0], u.z - c[1]); begin(u, { k: "move", x: clamp(u.x + Math.sin(a) * 42, -field.w / 2 + 8, field.w / 2 - 8), z: clamp(u.z + Math.cos(a) * 42, -field.d / 2 + 8, field.d / 2 - 8), h: a + PI, run: true, back: true }); } }
        if (u.st === "ok" && !u.order && !u.mel && !u.guard && !u.wallSet && !boxed(u) && u.hGoal == null && u.fire && u.T.range && u.cls !== "gun" && !u.tgt) { let b = null, bd = u.T.range * 0.8; for (const e of enemiesOf(u.side)) { if (e.hidden) continue; const d = distTo(e, u.x, u.z); if (d < bd) { bd = d; b = e; } } if (b && !inArc(u, b)) { const c = centre(b); u.hGoal = Math.atan2(c[0] - u.x, c[1] - u.z); } }
      }
      if (u.st === "ok") stepOrder(u, dt);
      if (u.st === "ok") stepFire(u, dt); else if (u.guns) for (const g of u.guns) if (g.rec > 0) g.rec -= dt;
      stepMen(u, dt); stepMorale(u, dt);
      const hard = u.mel > 0 ? 0.0105 : u.chg ? 0.017 : u.moving && u.run ? (u.cls === "cav" ? 0.006 : 0.0095) : u.moving ? 0.0014 : u.st === "rout" ? 0.004 : -0.006; u.fat = clamp(u.fat + hard * dt * (hard > 0 && WX.fat || 1) * (u.bog ? 1.6 : 1) * (u.hill > 0.08 ? 1.4 : 1) * (hard > 0 && u.cls === "gun" ? 0.4 : 1), 0, 1);
      u.dressT -= dt; if (u.dirty && u.dressT <= 0 && !u.mel && u.st === "ok") { u.dirty = false; u.dressT = 1.6; if (u.form !== "square" && u.cls !== "gun") u.files = clamp(u.files, 3, Math.max(3, Math.ceil(u.n / 2))); layout(u); }
      if (blocks.length && B.n % 3 === 0) { const q = u.house || (u.order && u.order.house); if (!u.mel && !u.house) pushOut(u, 1, q); if (!u.house) for (const m of u.men) if (m.up) pushOut(m, 0.4, q); }
      if (u.thinkT <= 0) u.thinkT = 0.4;
    }
    stepBalls(dt);
    for (const s of B.sides) if (s.ai) s.ai(dt);
    if (B.n % 30 === 0) judge();
  };
  B.balance = function () { const p = [0, 0]; for (const u of B.units) if (u.n > 0 && u.st === "ok") p[u.side] += strength(u) * (0.45 + 0.55 * clamp(u.morale / Math.max(1, baseMorale(u)), 0, 1)); return p; };
  function judge() {
    if (B.result) return; const live = [0, 0]; for (const u of B.units) if (u.n > 0 && u.st === "ok" && u.type !== "staff") live[u.side] += strength(u);
    const f = [live[0] / B.sides[0].str0, live[1] / B.sides[1].str0], p = B.balance(); let lose = -1;
    for (const s of [0, 1]) { const o = 1 - s; if (f[s] <= 0.02 || (f[s] < 0.3 && p[s] < p[o] * 0.45)) lose = lose < 0 || f[s] < f[lose] ? s : lose; }
    if (lose < 0 && cfg.limit && B.t > cfg.limit) lose = cfg.attacker != null ? cfg.attacker : (p[0] < p[1] ? 0 : 1);
    if (lose < 0) return; over(lose);
  }
  function over(lose, left) {
    B.result = { left: !!left, win: 1 - lose, t: B.t, late: !!(cfg.limit && B.t > cfg.limit) };
    for (const u of B.units) if (u.side === lose && u.st === "ok" && u.n > 0 && !u.reserve) { u.routs = 2; rout(u); } ev("end", { win: 1 - lose });
  }
  B.withdraw = side => { if (B.phase === "battle" && !B.result) over(side, true); }; // save the army for another day
  B.start = function () { if (B.phase !== "deploy") return; B.phase = "battle"; for (const u of B.units) { layout(u, true); u.order = null; u.hGoal = null; if (sea && u.z > sea.z) u.boat = true; } for (const s of B.stakes) setStake(s); ev("start", {}); };
  // before the battle: put a regiment straight where you want it, inside your own half
  B.deploy = function (u, x, z, h, files) { const Z = field.deploy[u.side]; if (u.house) leave(u); u.x = clamp(x, Z.x0, Z.x1); u.z = clamp(z, Z.z0, Z.z1); if (h != null) u.h = h; if (files && u.cls !== "gun" && u.form !== "square") u.files = clamp(Math.round(files), 3, u.n); pushOut(u, 3); u._d = null; layout(u, true); for (const s of B.stakes) setStake(s); };
  for (const u of B.units) { if (u.def.house != null && blocks[u.def.house]) enter(u, blocks[u.def.house], true); if (u.def.stakes) { const s = { u, side: u.side }; B.stakes.push(s); setStake(s); } if (sea && u.z > sea.z && u.cls !== "gun") { u.form = "column"; u.files = defFiles(u, "column"); u._d = null; layout(u, true); } } B.events.length = 0;
  Object.assign(B, { solid, breached, barred, blocks, aura, setStake, dims, distTo, centre, gap, width, groundAt, active, fighting, enemiesOf, moraleWord, fatWord, noAmmo, strength, baseMorale, defFiles, inArc, ammoFor, clearShot, rnd, rowsOf, field, heightAt, L, kill });
  for (const s of B.sides) if (s.i !== B.you || cfg.auto) s.ai = general(B, s.i, (cfg.plan || {})[s.i] || {});
  return B;
}

/* ---------- the computer general ----------
   It keeps a battle line and moves it as one, keeps cavalry on the wings for flank attacks and runaways,
   sends reserves into gaps, forms square against horse, charges men who are wavering, and rallies the broken.
   plan: { posture: "attack" | "defend" | "charge", wait: seconds before it moves, hold: metres before a defender reacts } */
function general(B, side, plan) {
  const O = B.orders, L = B.L, R = B.rnd, foe = 1 - side, st = { t: 0.5, posture: plan.posture || "attack", line: null, since: 0, adv: 0 };
  const d2 = (a, b) => hyp(a.x - b.x, a.z - b.z);
  const mine = f => B.units.filter(u => u.side === side && B.active(u) && (!f || f(u)));
  const seen = () => B.enemiesOf(side).filter(e => !e.hidden);
  const isLine = u => u.cls === "inf" && !u.T.loose;
  const ease = u => u.morale > 24;
  const role = u => u.def.role || (u.cls === "gun" ? "guns" : u.type === "staff" ? "staff" : u.cls === "cav" ? "cav" : u.T.loose ? "skirm" : "line");
  function nearest(u, L2, f) { let b = null, bd = 1e9; for (const e of L2) { if (f && !f(e)) continue; const d = B.distTo(e, u.x, u.z); if (d < bd) { bd = d; b = e; } } return [b, bd]; }
  function lane(u, L2) { let b = null, bd = 1e9; for (const e of L2) { const dx = Math.abs(e.x - u.x), d = B.distTo(e, u.x, u.z) + dx * 0.55 + (e.type === "staff" ? 60 : 0) + (e.cls === "cav" ? 25 : 0) + ganged(e, u) * 14; if (d < bd) { bd = d; b = e; } } return b; }
  function ganged(e, u) { let n = 0; for (const f of B.units) if (f !== u && f.side === side && f.st === "ok" && f.order && f.order.t === e) n++; return n; }
  function formLine() { const l = mine(u => role(u) === "line"); l.sort((a, b) => a.x - b.x); const w = l.reduce((a, u) => a + B.width(u) + 4, 0); st.line = l.map(u => ({ u, x: u.x, z: u.z })); st.w = w; }
  return function (dt) {
    st.t -= dt; st.since += dt; if (st.t > 0) return; const gapT = L.react * R(0.8, 1.2); st.t = gapT;
    const E = seen(); if (!E.length) { if (st.posture !== "defend" && B.t > (plan.wait || 0) + 30) for (const u of mine(isLine)) if (!u.order) O.move(u, u.x, u.z + (side ? 25 : -25), side ? 0 : Math.PI, 0); return; }
    if (!st.line) formLine();
    const fwd = side ? 1 : -1, guns = E.filter(e => e.cls === "gun"), eInf = E.filter(e => e.cls === "inf"), eCav = E.filter(e => e.cls === "cav" && e.type !== "staff"), my = mine();
    const pressed = my.some(u => B.t - u.underShot < 6), lineU = mine(u => role(u) === "line");
    // a defender being pounded or left alone too long comes out to fight; a charger can only be held so long
    if (st.posture === "defend" && plan.wait2 && (B.t > plan.wait2)) st.posture = "attack";
    if (st.posture === "charge" && pressed) st.adv += gapT;
    const go = B.t > (plan.wait || 0) && (!plan.siege || B.breached() || B.t > 240) && (st.posture !== "charge" || B.t > (plan.latest || 60) || st.adv > (plan.bear || 25) || my.some(u => nearest(u, E)[1] < 110));

    // nobody has fired for a while: stop waiting and settle it
    if (B.units.some(u => B.t - u.fired < 40 || u.mel > 0)) st.quiet = B.t; const settle = B.t > 150 && B.t - (st.quiet || 0) > 25; if (settle) st.posture = st.posture === "charge" ? "charge" : "attack";
    for (const u of my) {
      const rl = role(u), [n, nd] = nearest(u, E); if (!n) continue; const o = u.order, busy = u.mel > 0;
      if (u.house) { if (settle && nd > 130) { const t = lane(u, E); if (t) O.attack(u, t, false); } continue; }
      if (u.boat && rl !== "staff" && !o) { O.move(u, u.x, B.field.sea.z - 26, side ? 0 : Math.PI, 0); continue; }
      // the garrison mans the ramparts and throws itself at anyone who gets in
      if (plan.fort && rl !== "guns" && rl !== "staff") { const inn = E.filter(e => plan.fort(e.x, e.z)); if (inn.length && !busy) { const [t, td] = nearest(u, inn); if (td < 90 && u.morale > 16 && (!o || o.t !== t)) O.attack(u, t, td < 45 || u.cls === "cav", td < 45); } else if (!inn.length) { if (o && o.k === "atk") O.move(u, u.def.x, u.def.z, u.def.h != null ? u.def.h : 0, 0, true); else if (!o && !u.tgt && nd < 95 && !B.inArc(u, n) && u.hGoal == null) { const c = B.centre(n); O.face(u, Math.atan2(c[0] - u.x, c[1] - u.z)); } } continue; }
      if (plan.siege && go && !busy && rl !== "guns" && rl !== "staff" && u.cls === "inf" && !u.T.loose && (B.breached() || B.t > 330) && u.id % 3 !== 0 && ease(u)) { const t = o && o.k === "atk" && o.t.st === "ok" ? o.t : lane(u, E); if (t && (!o || !o.melee)) O.attack(u, t, true, B.distTo(t, u.x, u.z) < 120); continue; }
      // calm wavering men
      if (u.morale < 22 && u.cls !== "gun" && R(0, 1) < 0.5 * L.square) O.steady(u);
      if (rl === "guns" && u.wall) continue; if (rl === "guns") { if (!o && u.setT <= 0 && !u.tgt && st.posture !== "defend" && nd > 330) O.move(u, u.x, u.z + fwd * 40, side ? 0 : Math.PI); else if (!o && !u.tgt && nd < 330 && u.hGoal == null) { const c = B.centre(n); if (!B.inArc(u, n)) O.face(u, Math.atan2(c[0] - u.x, c[1] - u.z)); } continue; }
      if (rl === "staff") {
        const run = B.units.some(f => f.side === side && f.st === "rout" && f.n > f.n0 * 0.3 && hyp(f.x - u.x, f.z - u.z) < 85); if (run && (u.cd.rally || 0) <= 0) O.rally(u); else if ((u.cd.inspire || 0) <= 0 && L.flank > 0.5 && B.units.filter(f => f.side === side && f.st === "ok" && (f.mel > 0 || B.t - f.fired < 5) && hyp(f.x - u.x, f.z - u.z) < 65).length > 1) O.inspire(u);
        if (nd < 40) { O.move(u, u.x, u.z - fwd * 50, side ? 0 : Math.PI, 0, true); continue; }
        const l = lineU.length ? lineU : my.filter(q => q !== u); if (l.length) { let x = 0, z = 0; for (const q of l) { x += q.x; z += q.z; } x /= l.length; z /= l.length; const w = l.reduce((a, q) => q.morale < a.morale ? q : a, l[0]); x = x * 0.5 + w.x * 0.5; z = z * 0.5 + w.z * 0.5 - fwd * 34; if (hyp(x - u.x, z - u.z) > 22) O.move(u, x, z, side ? 0 : Math.PI, 0, hyp(x - u.x, z - u.z) > 90); } continue;
      }
      // square against horse, and out of it again
      if (isLine(u) && u.type !== "clan") {
        const cv = nearest(u, eCav, e => e.st === "ok"), c = cv[0], ps = B.enemiesOf(side).some(e => isLine(e) && B.distTo(e, u.x, u.z) < 75);
        if (u.form !== "square" && c && cv[1] < 75 && !busy && (c.chg || (c.order && c.order.t === u)) && !ps) { if (u.sqTry !== c.chgT) { u.sqTry = c.chgT; if (R(0, 1) < L.square) { O.form(u, "square"); continue; } } }
        if (u.form === "square" && (!c || cv[1] > 105 || ps) && !busy) O.form(u, "line");
        if (u.form === "square") continue;
      }
      if (rl === "cav") { cavalry(u, E, eInf, eCav, guns, nd, n, busy, go); continue; }
      if (busy) continue;
      if (rl === "skirm") {
        if (nd < 42 && n.cls !== "gun" && u.n) { const c = B.centre(n), a = Math.atan2(u.x - c[0], u.z - c[1]); if (!o || o.k !== "move") O.move(u, u.x + Math.sin(a) * 40, u.z + Math.cos(a) * 40, a + Math.PI, 0, true); continue; }
        if (!o && !u.tgt && go && nd > 90 && st.posture !== "defend") { const t = lane(u, E); if (t) O.attack(u, t, false); }
        if (!o && !u.tgt && nd < 110 && u.hGoal == null && !B.inArc(u, n)) { const c = B.centre(n); O.face(u, Math.atan2(c[0] - u.x, c[1] - u.z)); }
        continue;
      }
      // reserves: plug a gap or back up whoever is weakest
      if (rl === "reserve") {
        const weak = B.units.filter(f => f.side === side && f !== u && role(f) === "line" && (f.st !== "ok" || f.morale < 22 || f.n < f.n0 * 0.5)); if ((weak.length || nd < 70 || lineU.length === 0) && go) { u.def.role = null; } else { const l = lineU[Math.floor(lineU.length / 2)]; if (l && d2(l, u) > 95 && !o) O.move(u, u.x, l.z - fwd * 60, side ? 0 : Math.PI); continue; }
      }
      // a chance with the bayonet: the enemy is wavering, or we are born chargers
      const t = o && o.k === "atk" ? o.t : lane(u, E); if (!t) continue; const td = B.distTo(t, u.x, u.z);
      const born = u.type === "clan" || (u.def.dash && ease(u));
      if (born && go && (st.posture !== "defend" || td < 80)) { if (!o || !o.melee || o.t !== t) O.attack(u, t, true, td < 130 || B.t - u.underShot < 5); continue; }
      if (ease(u) && u.n > u.n0 * 0.35 && td < 52 && t.cls !== "cav" && u.fat < 0.7 && ((t.morale < 20 && u.morale > t.morale + 12) || t.st === "rout" || t.cls === "gun" || B.noAmmo(u) || (t.mel > 0 && L.flank > R(0, 1)))) { if (!o || !o.melee) O.attack(u, t, true, true); continue; }
      if (st.posture === "defend") {
        if (o && o.k === "atk" && td > 110) { O.halt(u); continue; }
        if (!o && !u.tgt && nd < (plan.hold || 85)) { if (!B.inArc(u, n)) { const c = B.centre(n); O.face(u, Math.atan2(c[0] - u.x, c[1] - u.z)); } else if (!B.clearShot(u, n)) O.attack(u, n, false); }
        const lone = lineU.filter(q => q !== u && q.st === "ok" && d2(q, u) < 60).length; if (!o && !u.tgt && go && lone >= 0 && L.flank > 0.5) { const f = E.find(e => e.mel > 0 && B.distTo(e, u.x, u.z) < 90); if (f && nd > 90) O.attack(u, f, true, true); }
        continue;
      }
      if (!go) { if (!o && !u.tgt && nd < 85 && !B.inArc(u, n)) { const c = B.centre(n); O.face(u, Math.atan2(c[0] - u.x, c[1] - u.z)); } continue; }
      if (td < 125 || (o && o.k === "atk")) { if (!o || o.k !== "atk") { O.attack(u, t, false); if (u.order) u.order.close = u.def.close || R(0.5, 0.68); } else if (o.t.st !== "ok" || (nd < 45 && n !== o.t && !busy && n.cls !== "cav")) O.attack(u, n, false); continue; }
      if (st.line && lineU.length > 1 && !settle) continue; // moves with the line, below
      if (!o) O.attack(u, t, false);
    }
    // the line steps off together, in bounds, dressing as it goes
    if (go && st.posture !== "defend" && !settle) {
      const adv = lineU.filter(u => !u.mel && u.form !== "square" && !(u.order && u.order.k === "atk") && u.type !== "clan"); if (adv.length) {
        const ahead = adv.map(u => u.z * fwd), slow = Math.min(...ahead), hi = Math.max(...ahead), wait = hi - slow > 26; let ex = 0; for (const e of eInf.length ? eInf : E) ex += e.x; ex /= (eInf.length || E.length);
        const cx = adv.reduce((a, u) => a + u.x, 0) / adv.length, drift = clamp((ex - cx) * 0.18, -9, 9);
        for (const u of adv) { const lead = u.z * fwd - slow; if (wait && lead > 16) { if (u.order && lead > 30) O.halt(u); continue; } if (!u.order || hyp(u.order.x - u.x, u.order.z - u.z) < 14) O.move(u, u.x + drift, u.z + fwd * 42, side ? 0 : Math.PI, 0); }
      }
    }
  };
  function cavalry(u, E, eInf, eCav, guns, nd, n, busy, go) {
    if (u.type === "drfoot") return; if (L.flank >= 1 && u.form === "line" && !busy && nd > 90) O.form(u, "wedge");
    const o = u.order; if (busy) { const f = B.units[[...u.foes][0]]; if (f && u.mel > 9 && (f.form === "square" || (u.morale < 26 && f.morale > u.morale)) && u.cls === "cav") pull(u); return; }
    if (o && o.k === "atk") { const t = o.t; if (t.form === "square" && !u.chg) { O.halt(u); } else if (t.form === "square" && B.distTo(t, u.x, u.z) > 18) { pull(u); return; } else if (t.st === "rout" && B.distTo(t, u.x, u.z) > 90) O.halt(u); else return; }
    if (u.pull && B.t < u.pull) return; if (u.fat > 0.72 || u.morale < 24) { if (nd < 60 && !o) pull(u); return; }
    let best = null, bs = 0;
    for (const e of B.enemiesOf(side, true)) { if (e.hidden || e.form === "square") continue; const d = B.distTo(e, u.x, u.z); if (d > (u.def.reach || 210)) continue; const a = Math.abs(angd(Math.atan2(u.x - e.x, u.z - e.z), e.h)); let s = 0;
      if (e.st === "rout") s = 32; else if (e.cls === "gun") s = 46; else if (e.cls === "cav") s = e.type === "staff" ? 30 : 34 + (u.n - e.n); else { s = 10 + (e.mel > 0 ? 24 : 0) + (a > 1.9 ? 34 : a > 1.1 ? 20 : -14) + (e.morale < 25 ? 18 : 0) + (e.moving ? 5 : 0) + (e.T.loose ? 26 : 0) - (B.t - e.fired < 4 && a < 1.1 ? 0 : 0) + (e.def.role === "guns" ? 0 : 0); }
      s -= d * 0.1; s -= ganged(e, u) * 9; let mates = 0; for (const f of E) if (f !== e && f.cls === "inf" && hyp(f.x - e.x, f.z - e.z) < 40) mates++; s -= mates * (3 + 3 * L.flank); if (s > bs) { bs = s; best = e; } }
    const joined = B.units.some(q => q.side === side && role(q) === "line" && (q.mel > 0 || B.t - q.fired < 20)); const need = 24 - 10 * L.flank + (go ? 0 : 14) + (joined ? 0 : 22); if (best && bs > need) { const a = angd(Math.atan2(u.x - best.x, u.z - best.z), best.h); if (best.cls === "inf" && best.st === "ok" && !best.T.loose && Math.abs(a) < 1.1 && best.mel <= 0 && R(0, 1) < L.flank && B.distTo(best, u.x, u.z) > 45) { const sg = a >= 0 ? 1 : -1, ha = best.h + sg * 1.9, x = best.x + Math.sin(ha) * 62, z = best.z + Math.cos(ha) * 62; O.move(u, x, z, null, 0, true); O.attack(u, best, true, true, true); } else O.attack(u, best, true, true); return; }
    if (!o && nd > 120 && go && st.posture !== "defend") { const l = B.units.filter(f => f.side === side && f.st === "ok" && f.cls === "inf"); if (l.length) { const z = l.reduce((a, f) => a + f.z, 0) / l.length; if (Math.abs(z - u.z) > 45 && (z - u.z) * (side ? 1 : -1) > 0) O.move(u, u.x, z - (side ? 1 : -1) * 18, side ? 0 : Math.PI); } }
  }
  function pull(u) { u.pull = B.t + 14; const [e] = [B.enemiesOf(side).reduce((a, q) => !a || hyp(q.x - u.x, q.z - u.z) < hyp(a.x - u.x, a.z - u.z) ? q : a, null)]; const a = e ? Math.atan2(u.x - e.x, u.z - e.z) : side ? Math.PI : 0; O.move(u, u.x + Math.sin(a) * 85, u.z + Math.cos(a) * 85, a + Math.PI, 0, true); }
}

const api = { create, WEATHER, TYPES, LEVELS, FORMS, AURA, CAN_RANGE, CREW, GUNSP, angd, clamp, mulberry };
if (typeof module !== "undefined" && module.exports) module.exports = api; root.MusketBattle = api;
})(typeof window !== "undefined" ? window : globalThis);
