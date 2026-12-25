"use strict";
/* =====================================================================
   IRON COMMAND: special powers, planes, mines, crates, spies, neutral
   buildings and mission goals. Only functions live here; the battle
   state (G, ME, NET...) belongs to iron-command.html.
   ===================================================================== */

/* ---------------- small helpers ---------------- */
function neutralI() { return G.players.length - 1; }                 // the last player owns houses and barrels
function isFlying(e) { return isAir(e) && (e.z || 0) > .25; }
function revealDisc(team, x, y, r) {                                  // x, y in pixels, r in tiles; only touches this device's map
  if (G.players[ME].team !== team) return;
  const cx = Math.floor(x / TILE), cy = Math.floor(y / TILE), off = circ(r);
  for (let k = 0; k < off.length; k += 2) if (inMap(cx + off[k], cy + off[k + 1])) G.explored[idx(cx + off[k], cy + off[k + 1])] = 1;
}
function edgePoint(x, y) {                                            // nearest spot on the map edge, in pixels
  const W = G.W * TILE, H = G.H * TILE, d = [[x, 0], [W - x, 1], [y, 2], [H - y, 3]].sort((a, b) => a[0] - b[0])[0][1];
  return d === 0 ? [0, y] : d === 1 ? [W, y] : d === 2 ? [x, 0] : [x, H];
}

/* ---------------- ore storage ---------------- */
function addOre(p, v) {
  if (p.ai && !p.human) { p.credits += v; p.harvested += v; return; }
  const room = Math.max(0, (p.cap || 0) - (p.stored || 0)), got = Math.min(room, v);
  p.credits += got; p.stored = (p.stored || 0) + got; p.harvested += got; p.lc = p.credits;
  if (got < v && G.time - (p.siloT || -99) > 25) { p.siloT = G.time; note(p.i, "Silos needed", "silos"); }
}
function trackOre(p) {                                                // spending uses up the ore in the silos first
  if (p.lc != null && p.credits < p.lc) p.stored = Math.max(0, (p.stored || 0) - (p.lc - p.credits));
  p.lc = p.credits;
}
function storeLost(b, taker) {                                        // a refinery or silo was destroyed or captured with ore inside
  const st = B[b.t].store, p = G.players[b.o]; if (!st || !p.stored || !p.cap) return 0;
  const v = Math.min(p.credits, p.stored * Math.min(1, st / p.cap));
  p.credits -= v; p.stored = Math.max(0, p.stored - v); p.lc = p.credits;
  if (taker) { taker.credits += v; }
  return v;
}

/* ---------------- special powers ---------------- */
function hasPower(p, id) {
  const d = POWERS[id];
  if (d.side && d.side !== p.side) return false;
  if (d.spyOnly) return !!(p.spied && p.spied.sonar);
  if (!p.has[d.need]) return false;
  return !d.also || !!p.has[d.also];
}
function updPowers(p, dt) {
  if (p.neutral) return;
  for (const id of POWER_IDS) {
    const d = POWERS[id], s = p.pws[id];
    if (!hasPower(p, id) || (id === "gps" && G.gps[p.team])) { if (s) { delete p.pws[id]; if (p.i === ME && G.swAim === id) G.swAim = false; } continue; }
    if (!s) { p.pws[id] = { c: 0, r: false }; continue; }
    if (s.r) continue;
    if (!p.low || d.spyOnly) s.c += dt;
    if (s.c >= d.charge) {
      s.r = true;
      if (d.auto) { usePower(p, id); continue; }
      note(p.i, d.name + " ready", "pw" + id, "ready");
    }
  }
}
function powerSource(p, id) { const n = POWERS[id].need; return G.ents.find(b => !b.dead && b.k === "b" && b.o === p.i && b.t === n && b.rise >= 1); }
function usePower(p, id, a, b, c) {
  const s = p.pws[id]; if (!s || !s.r || !hasPower(p, id)) return false;
  const src = powerSource(p, id); let x = a, y = b;
  if (id === "warp") {
    const u = ent(a); if (!u || u.o !== p.i || u.k !== "u" || U[u.t].air || U[u.t].cat === "inf") { note(p.i, "Choose one of your vehicles", "warpno"); return false; }
    const f = freeTileNear(Math.floor(b / TILE), Math.floor(c / TILE), 4, true, !!U[u.t].sea);
    if (!f) { note(p.i, "Can't warp there", "warpno"); return false; }
    const ox = u.x, oy = u.y;
    u.wb = { x: ox, y: oy, t: 3 * IC_MIN };
    warpTo(u, (f[0] + .5) * TILE, (f[1] + .5) * TILE);
    x = u.x; y = u.y;
  } else if (id === "shield") {
    const t = ent(a); if (!t || t.o !== p.i || (t.k === "u" && (U[t.t].cat === "inf" || U[t.t].air))) { note(p.i, "Choose a vehicle or building", "shno"); return false; }
    t.inv = 30; x = t.x; y = t.y; G.bDirty = true;
  } else if (id === "sonar") {
    G.sonar[p.team] = G.time + 25; x = y = 0;
  } else if (id !== "gps") { if (!isFinite(x) || !isFinite(y)) return false; x = clamp(x, 0, G.W * TILE); y = clamp(y, 0, G.H * TILE); }
  s.r = false; s.c = 0;
  const bx = src ? src.x : 0, by = src ? src.y : 0;
  netEv(["pow", p.i, id, Math.round(x || 0), Math.round(y || 0), Math.round(bx), Math.round(by)]);
  powerFx(p.i, id, x || 0, y || 0, bx, by);
  if (id === "nuke") for (const q of G.players) if (hostile(q.i, p.i)) { note(q.i, "Warning. Atomic missile launched", "nukewarn", "alarm"); ping(q.i, x, y); }
  if (id === "paras" || id === "parabomb") for (const q of G.players) if (hostile(q.i, p.i)) note(q.i, "Enemy planes approaching", "planes", "alarm");
  note(p.i, { nuke: "Atomic missile launched", paras: "Paratroopers on the way", parabomb: "Bombers on the way", spyplane: "Spy plane on the way", gps: "GPS satellite launched", sonar: "Sonar pulse sent", warp: "Warp complete", shield: "Iron Shield active" }[id], "pwgo");
  return true;
}
function warpTo(u, x, y) {
  G.fx.push({ t: "warp", x: u.x, y: u.y, life: .9, max: .9 }); G.fx.push({ t: "warp", x, y, life: .9, max: .9 });
  u.x = x; u.y = y; u.path = null; u.pq = false; goIdle(u); if (U[u.t].harvester) u.ord = { c: "harvest" };
}
/* pictures and sound of a power; also moves the planes that carry it out. Runs on every device */
function powerFx(pi, id, x, y, bx, by) {
  const team = G.players[pi].team;
  if (id === "nuke") startSWfx(pi, "missile", x, y, bx, by);
  else if (id === "spyplane" || id === "paras" || id === "parabomb") {
    const [ex, ey] = edgePoint(bx || x, by || y), a = Math.atan2(y - ey, x - ex), L = Math.hypot(x - ex, y - ey), far = G.W * TILE * .8;
    const sp = id === "spyplane" ? 330 : 210;
    G.proj.push({ t: "fly", kind: id, o: pi, sx: ex - Math.cos(a) * 200, sy: ey - Math.sin(a) * 200, a, sp, L: L + 200, far: L + 200 + far, el: 0, x: ex, y: ey, n: 0 });
    sfx("plane", x, y);
  } else if (id === "gps") { G.gps[team] = true; G.fx.push({ t: "gpsup", x: bx, y: by, life: 3, max: 3 }); sfx("launch", bx, by); if (G.players[ME].team === team) G.explored.fill(1); }
  else if (id === "sonar") { G.sonar[team] = G.time + 25; sfx("sonar"); }
  else if (id === "warp") { G.fx.push({ t: "warp", x, y, life: .9, max: .9 }); sfx("warp", x, y); G.flashScreen = Math.max(G.flashScreen, .35); }
  else if (id === "shield") { G.fx.push({ t: "ring", x, y, r: TILE * 2, life: .7, max: .7, c: "#ff6a5a" }); sfx("shield", x, y); }
}
function updFly(q, dt) {
  q.el += dt; const s = q.el * q.sp;
  q.x = q.sx + Math.cos(q.a) * s; q.y = q.sy + Math.sin(q.a) * s;
  const near = s - q.L;                                               // pixels past the target
  if (q.kind === "spyplane") { if (near > -6 * TILE && near < 6 * TILE) { q.n -= dt; if (q.n <= 0) { q.n = .12; revealDisc(G.players[q.o].team, q.x, q.y, 6); if (Math.abs(near) < TILE) G.fx.push({ t: "flash", x: q.x, y: q.y, life: .2, max: .2, r: 26 }); } } }
  else if (q.kind === "paras") { while (q.n < 5 && near > (q.n - 2) * TILE * 1.1) { q.n++; if (!isClient()) dropPara(q.o, q.x, q.y); } }
  else if (q.kind === "parabomb") { while (q.n < 7 && near > (q.n - 5) * TILE * .9) { q.n++; const fx = q.x + Math.cos(q.a) * 40, fy = q.y + Math.sin(q.a) * 40; G.proj.push({ t: "arty", drop: true, x: q.x, y: q.y, sx: q.x, sy: q.y, ex: fx + (rnd() - .5) * 26, ey: fy + (rnd() - .5) * 26, dur: 1.5, el: 0, dmg: 250, w: "bomb", splash: 54, big: true, o: q.o, src: 0 }); } }
  if (s > q.far) q.done = true;
}
function dropPara(o, x, y) {
  const f = freeTileNear(Math.floor(x / TILE), Math.floor(y / TILE), 3, true); if (!f) return;
  const u = addUnit("rifle", o, (f[0] + .5) * TILE, (f[1] + .5) * TILE, rnd() * TAU);
  goIdle(u); u.chute = 2.6; G.dirty = true;
  const p = G.players[o]; if (p.ai && !p.human) { u.hunt = true; const t = aiTarget(p, u.x, u.y); if (t) u.after = [t.x, t.y]; }
}

/* the computer decides when to fire its powers */
function aiPowers(p) {
  if (p.ai.lvl < 1) return;
  for (const id in p.pws) {
    const s = p.pws[id]; if (!s.r) { s.at = 0; continue; }
    if (!s.at) { s.at = G.time + 6 + rnd() * 30; continue; }
    if (G.time < s.at) continue;
    s.at = 0;
    if (id === "nuke" || id === "parabomb") {
      if (G.goal && G.goal.type === "sabotage") continue;
      let best = null, bs = -1;
      for (const b of G.ents) if (!b.dead && b.k === "b" && hostile(p.i, b.o) && !B[b.t].wall) {
        let v = rnd(); for (const o of G.ents) if (!o.dead && o.k === "b" && o.o === b.o && Math.hypot(o.x - b.x, o.y - b.y) < 4 * TILE) v += o.t === "yard" ? 3 : B[o.t].wall ? 0 : 1;
        if (v > bs) { bs = v; best = b; }
      }
      if (best) usePower(p, id, best.x, best.y);
    } else if (id === "paras") { const t = G.ents.filter(b => !b.dead && b.k === "b" && hostile(p.i, b.o) && (b.t === "refinery" || b.t === "power" || b.t === "apower")); if (t.length) { const b = t[(rnd() * t.length) | 0]; usePower(p, id, b.x + 60, b.y + 60); } }
    else if (id === "spyplane") { const t = aiTarget(p, p.home.x, p.home.y, true); if (t) usePower(p, id, t.x, t.y); }
    else if (id === "shield") { const t = G.ents.find(u => !u.dead && u.k === "u" && u.o === p.i && u.hunt && (u.t === "titan" || u.t === "htank") && G.time - (u.lastHit || -99) < 2); if (t) usePower(p, id, t.id); else s.at = G.time + 2; }
    else if (id === "warp") { const t = G.ents.find(u => !u.dead && u.k === "u" && u.o === p.i && u.t === "mtank" && u.ord.c === "idle"), b = G.ents.find(b => !b.dead && b.k === "b" && hostile(p.i, b.o) && b.t === "refinery"); if (t && b) usePower(p, id, t.id, b.x + 80, b.y + 80); }
    else if (id === "sonar") usePower(p, id);
  }
}

/* ---------------- planes: never stop in the air, one airfield each ---------------- */
function updPlane(u, d, dt) {
  if (u.cd > 0) u.cd -= dt;
  if (u.hit > 0) u.hit -= dt;
  if (u.flash > 0) u.flash -= dt;
  const o = u.ord, p = G.players[u.o], sp = d.speed * (natOf(p).spd || 1) * (u.spm || 1);
  let pad = ent(u.pad);
  if (!pad || pad.o !== u.o || pad.t !== "airfield") { pad = padFor(u); u.pad = pad ? pad.id : 0; }
  if (o.c === "landed") {
    if (!pad) { u.ord = { c: "idle" }; return; }
    u.z = Math.max(0, u.z - dt * 1.2); u.x = pad.x; u.y = pad.y; u.dir = turnTo(u.dir, 0, dt * 2); u.tdir = u.dir;
    u.ht = (u.ht || 0) + dt;
    if (u.ht > .7) { u.ht = 0; if (u.ammo < d.ammo) u.ammo = Math.min(d.ammo, u.ammo + Math.max(1, Math.ceil(d.ammo / 6))); if (u.hp < u.mhp) u.hp = Math.min(u.mhp, u.hp + u.mhp * .05); }
    if (p.ai && (!p.human || p.away) && u.ammo >= d.ammo && u.hp > u.mhp * .7 && G.time > (u.nextGo || 0)) {
      const t = u.t === "mig" ? aiTarget(p, u.x, u.y, rnd() < .5) : G.ents.find(e => !e.dead && e.k === "u" && hostile(u.o, e.o) && (e.t === "harvester" || U[e.t].cat === "inf"));
      u.nextGo = G.time + 25 + rnd() * 30; if (t && p.ai.lvl > 0) { u.ord = { c: "attack", tid: t.id }; }
    }
    return;
  }
  u.z = Math.min(1, u.z + dt * .8);
  let gx, gy, land = false;
  if (u.ovr > 0) { u.ovr -= dt; gx = u.x + Math.cos(u.dir) * 200; gy = u.y + Math.sin(u.dir) * 200; }
  else if ((o.c === "attack" || o.c === "aground") && u.ammo > 0) {
    const t = o.c === "aground" ? groundT(o.x, o.y) : ent(o.tid);
    if (!t || (o.c === "attack" && !canHitE(u, t))) { u.ord = { c: "rearm" }; return; }
    gx = t.x; gy = t.y;
    const w = pickWp(d, t), dd = distTo(u, t), al = Math.abs(angDiff(u.dir, Math.atan2(t.y - u.y, t.x - u.x)));
    if (dd <= w.range * TILE && al < .3 && u.cd <= 0) shoot(u, t);
    if (dd < TILE * 1.2) u.ovr = 1.1;
  } else if (o.c === "move" || o.c === "amove") {
    gx = u.mx; gy = u.my;
    if (o.c === "amove" && u.ammo > 0 && (u.scan -= dt) <= 0) { u.scan = .4; const t = findTarget(u, d.sight + 2, d.wp); if (t) { u.ord = { c: "attack", tid: t.id }; return; } }
    if (Math.hypot(gx - u.x, gy - u.y) < TILE) { u.ord = { c: "rearm" }; return; }
  } else {
    if (o.c !== "rearm") u.ord = { c: "rearm" };
    if (!pad) { gx = p.home.x + Math.cos(G.time * .7 + u.id) * 160; gy = p.home.y + Math.sin(G.time * .7 + u.id) * 160; u.fuel = (u.fuel == null ? 40 : u.fuel) - dt; if (u.fuel <= 0) { kill(u, null); return; } }
    else { gx = pad.x; gy = pad.y; land = true; u.fuel = 40; }
  }
  const a = Math.atan2(gy - u.y, gx - u.x), dist = Math.hypot(gx - u.x, gy - u.y), before = u.dir;
  if (land && dist < TILE * 1.3) { u.x = lerp(u.x, gx, Math.min(1, dt * 4)); u.y = lerp(u.y, gy, Math.min(1, dt * 4)); u.z = Math.max(0, u.z - dt * 2.2); if (dist < 7) { u.ord = { c: "landed" }; u.ht = 0; } return; }
  u.dir = turnTo(u.dir, a, (land && dist < TILE * 5 ? 4.5 : 2.3) * dt); u.tdir = u.dir;
  u.bank = clamp(angDiff(before, u.dir) / Math.max(dt, .001) * .28, -.8, .8);
  const v = sp * (land && dist < TILE * 5 ? .55 : 1);
  u.x = clamp(u.x + Math.cos(u.dir) * v * dt, -60, G.W * TILE + 60); u.y = clamp(u.y + Math.sin(u.dir) * v * dt, -60, G.H * TILE + 60);
}

/* ---------------- spies and thieves walking into enemy buildings ---------------- */
function infiltrate(u, t) {
  const me = G.players[u.o], foe = G.players[t.o];
  if (U[u.t].thief) {
    if (!B[t.t].store) { note(u.o, "Nothing to steal there", "thief"); return false; }
    const v = Math.floor(foe.credits * .5); foe.credits -= v; foe.stored = (foe.stored || 0) * .5; foe.lc = foe.credits; me.credits += v; me.lc = me.credits;
    note(u.o, "Cash stolen: " + fmtMoney(v), "thief", "cash"); note(foe.i, "Our money has been stolen", "stolen", "alarm");
  } else {
    me.spied = me.spied || {}; me.spied[t.t] = foe.i;
    if (t.t === "radar") { me.spyEye = me.spyEye || []; if (!me.spyEye.includes(foe.i)) me.spyEye.push(foe.i); }
    if (t.t === "subpen" || t.t === "shipyard") me.spied.sonar = 1;
    if (POWERS.nuke.need === t.t || t.t === "warp" || t.t === "shield") for (const id in foe.pws) if (POWERS[id].need === t.t) { foe.pws[id].c = 0; foe.pws[id].r = false; }
    const made = ["inf", "veh", "air", "sea"].map(c => foe.q[c].items[0]).filter(Boolean).map(x => U[x].name);
    note(u.o, t.t === "radar" ? "Radar tapped. We see what they see" : B[t.t].store ? "The enemy has " + fmtMoney(foe.credits) : t.t === "subpen" || t.t === "shipyard" ? "Sonar Pulse unlocked" : IS_MAKER[t.t] ? (made.length ? "They are making: " + made.join(", ") : "They are making nothing") : "Building infiltrated", "spyin", "ready");
  }
  u.dead = true; G.dirty = true; removeSel(u.id);
  return true;
}

/* ---------------- mines ---------------- */
function layMine(u) {
  const [tx, ty] = tileAt(u.x, u.y);
  if (u.mines == null) u.mines = U[u.t].mines;
  if (u.mines <= 0) { note(u.o, "Out of mines. Go to a Service Depot", "nomines"); return; }
  if (!passable(tx, ty) || G.mines.some(m => m.tx === tx && m.ty === ty)) return;
  u.mines--; G.mines.push({ tx, ty, o: u.o }); G.bDirty = true; if (u.o === ME) sfx("build");
}
function updMines() {
  if (!G.mines.length && !G.crates.length) return;
  for (const u of G.ents) {
    if (u.dead || u.k !== "u" || U[u.t].air || U[u.t].sea || u.chute > 0) continue;
    const tx = Math.floor(u.x / TILE), ty = Math.floor(u.y / TILE);
    for (const m of G.mines) if (!m.x && m.tx === tx && m.ty === ty && hostile(m.o, u.o)) {
      const at = G.players[m.o].side === "blue";                      // Blue lays anti-tank mines, Red lays mines for soldiers
      if (at && U[u.t].cat === "inf") continue;
      m.x = true; const x = (tx + .5) * TILE, y = (ty + .5) * TILE, src = { o: m.o, x, y, k: "x" };
      netEv(["bm", Math.round(x), Math.round(y)]); boomFx(x, y, 2); sfx("boom", x, y); scorch(x, y, 14);
      damage(u, at ? 600 : 100, at ? "ap" : "he", src); if (!at) splash(x, y, 44, 100, "he", src, u);
    }
    if (G.crates.length && !G.players[u.o].neutral) for (const c of G.crates) if (!c.x && c.tx === tx && c.ty === ty) { c.x = true; openCrate(u, c); }
  }
  const nm = G.mines.length + G.crates.length;
  G.mines = G.mines.filter(m => !m.x); G.crates = G.crates.filter(c => !c.x);
  if (G.mines.length + G.crates.length !== nm) G.bDirty = true;
}

/* ---------------- crates ---------------- */
function updCrates(dt) {
  if (!G.cfg.crates) return;
  G.crateT = (G.crateT == null ? 25 : G.crateT) - dt;
  if (G.crateT > 0) return;
  G.crateT = 45 + rnd() * 50;
  if (G.crates.length >= 2 + Math.round(G.W / 30)) return;
  for (let k = 0; k < 40; k++) { const x = 2 + (rnd() * (G.W - 4)) | 0, y = 2 + (rnd() * (G.H - 4)) | 0; if (passable(x, y) && !G.ore[idx(x, y)] && !unitOnTile(x, y)) { G.crates.push({ tx: x, ty: y }); G.bDirty = true; return; } }
}
function openCrate(u, c) {
  const p = G.players[u.o], x = u.x, y = u.y; let kind = wpick(CRATES);
  const group = f => { for (const e of G.ents) if (!e.dead && e.k === "u" && e.o === u.o && Math.hypot(e.x - x, e.y - y) < 4 * TILE) f(e); };
  const make = list => { for (const t of list) { const f = freeTileNear(c.tx, c.ty, 5, true); if (f) { const n = addUnit(t, u.o, (f[0] + .5) * TILE, (f[1] + .5) * TILE, u.dir); goIdle(n); if (p.ai && !p.human) aiNewUnit(p, n); } } G.dirty = true; };
  if (kind === "power" && !Object.keys(p.pws).length) kind = "money";
  let msg = "";
  switch (kind) {
    case "money": p.credits += 2000; p.lc = p.credits; msg = "+$2,000"; break;
    case "reveal": netEv(["rv", p.team, 1]); crateMap(p.team, 1); msg = "Map revealed"; break;
    case "hide": netEv(["rv", p.team, 0]); crateMap(p.team, 0); msg = "Map hidden"; break;
    case "heal": for (const e of G.ents) if (!e.dead && e.o === u.o) e.hp = e.mhp; msg = "Everything repaired"; break;
    case "armour": group(e => { e.arm = Math.min(4, (e.arm || 1) * 2); }); msg = "Armour upgrade"; break;
    case "fire": group(e => { e.fpm = Math.min(4, (e.fpm || 1) * 2); }); msg = "Firepower upgrade"; break;
    case "speed": group(e => { e.spm = Math.min(2, (e.spm || 1) * 1.5); }); msg = "Speed upgrade"; break;
    case "unit": make([forSide(p.side, ["htank", "arty", "ltank", "titan", "buggy"][(rnd() * 5) | 0])]); msg = "Free vehicle"; break;
    case "squad": make(["rifle", "rifle", "rifle", "rocket", "rocket"]); msg = "Free squad"; break;
    case "power": for (const id in p.pws) { p.pws[id].c = POWERS[id].charge; } msg = "Powers charged"; break;
    case "boom": { const src = { o: neutralI(), x, y, k: "x" }; boomFx(x, y, 3); splash(x, y, 60, 120, "he", src); netEv(["bm", Math.round(x), Math.round(y)]); sfx("boom", x, y); msg = "Booby trap"; break; }
  }
  netEv(["tx", Math.round(x), Math.round(y), msg]); G.fx.push({ t: "text", x, y, s: msg, c: "#ffd23a", life: 1.8, max: 1.8 });
  note(u.o, msg === "+$2,000" ? "Crate: two thousand dollars" : "Crate: " + msg, "crate", kind === "money" ? "cash" : "ready");
}
function crateMap(team, on) { if (G.players[ME].team !== team) return; if (on) G.explored.fill(1); else { G.explored.fill(0); updVis(true); } }

/* ---------------- houses, chapels and fuel barrels ---------------- */
function placeProps(cfg) {
  const R = mulberry(cfg.seed * 71 + 5), o = neutralI(), W = G.W, H = G.H;
  const far = (x, y, d) => G.map.starts.every(s => Math.hypot(s.x - x, s.y - y) > d);
  const free = (x, y, w, h) => { for (let j = y - 1; j <= y + h; j++) for (let i = x - 1; i <= x + w; i++) if (!inMap(i, j) || G.terr[idx(i, j)] !== 0 || G.occ[idx(i, j)] || G.map.oreMax[idx(i, j)]) return false; return true; };
  const put = (t, x, y) => { const d = B[t]; if (free(x, y, d.w, d.h)) { const b = addBuilding(t, o, x, y, 1, true); b.anim = 0; return true; } return false; };
  const nVil = Math.max(1, Math.round(W / 28));
  for (let v = 0; v < nVil; v++) for (let tr = 0; tr < 30; tr++) {
    const cx = 6 + R() * (W - 12) | 0, cy = 6 + R() * (H - 12) | 0; if (!far(cx, cy, 14) || !free(cx, cy, 2, 2)) continue;
    put(R() < .5 ? "church" : "farm", cx, cy);
    for (let k = 0; k < 5; k++) put(R() < .65 ? "hut" : R() < .5 ? "farm" : "barrel", cx + (R() * 11 - 5 | 0), cy + (R() * 11 - 5 | 0));
    break;
  }
  for (let k = 0; k < W / 7; k++) { const x = 4 + R() * (W - 8) | 0, y = 4 + R() * (H - 8) | 0; if (far(x, y, 10)) { if (put("barrel", x, y) && R() < .6 && inMap(x + 1, y) && G.occ[idx(x + 1, y)] === 0 && G.terr[idx(x + 1, y)] === 0) addBuilding("barrel", o, x + 1, y, 1, true); } }
}
function blowUp(t) {                                                  // barrels, flame towers and flame troopers go up with a bang
  const x = t.x, y = t.y, o = t.t === "barrel" ? neutralI() : t.o, r = t.t === "flamer" ? 40 : 62, dmg = t.t === "flamer" ? 60 : 130;
  setTimeout0(() => { splash(x, y, r, dmg, "fire", { o, x, y, k: "x" }); }, .12);
}

/* =====================================================================
   MISSION GOALS
   ===================================================================== */
function goalSetup() {                                                 // called once for a new battle, after the bases are in place
  const c = G.cfg; G.goal = null;
  if (!c.goal) return;
  const g = G.goal = Object.assign({ st: "" }, c.goal), h = G.players[0].home, foe = G.players[1];
  if (g.type === "rescue") g.zone = { x: h.x, y: h.y };
  if (g.type === "convoy") {
    const s = G.map.starts[0], m = Math.max(7, Math.round(G.W * .14));
    let best = null, bl = -1;
    for (const [x, y] of [[m, m], [G.W - 1 - m, G.H - 1 - m], [G.W - 1 - m, m + 12], [G.W >> 1, m]]) {
      const f = freeTileNear(x, y, 8); if (!f) continue; const p = findPath(s.x, s.y, f[0], f[1], 0, false); if (!p || !p.length) continue;
      const e = p[p.length - 1], ex = e % G.W, ey = (e / G.W) | 0; if (Math.hypot(ex - f[0], ey - f[1]) > 2) continue;
      const L = Math.hypot(ex - s.x, ey - s.y); if (L > bl) { bl = L; best = [ex, ey, p]; }
    }
    g.zone = best ? { x: (best[0] + .5) * TILE, y: (best[1] + .5) * TILE } : { x: G.W * TILE / 2, y: G.H * TILE / 2 };
    g.saved = 0; g.lost = 0;
    for (let i = 0; i < g.trucks; i++) { const f = freeTileNear(s.x - 1 + (i % 2) * 2, s.y + 2 + (i >> 1), 6, true); if (f) goIdle(addUnit("truck", 0, (f[0] + .5) * TILE, (f[1] + .5) * TILE, -Math.PI / 2)); }
    // patrols and road blocks along the way
    const pts = best ? best[2] : [], at = k => { const i = pts[Math.min(pts.length - 1, Math.floor(pts.length * k))]; return i == null ? [G.W >> 1, G.H >> 1] : [i % G.W, (i / G.W) | 0]; };
    const squads = [["rifle", "rifle", "rifle"], ["rifle", "rifle", "rocket", "ltank"], ["ltank", "rifle", "grenadier", "grenadier"], ["mtank", "rocket", "rifle", "rifle"]];
    [.3, .5, .7, .9].forEach((k, i) => { const [x, y] = at(k); for (const t of squads[i].slice(0, 2 + c.diff + (i > 1 ? 1 : 0))) { const f = freeTileNear(x + (rnd() * 5 | 0) - 2, y + (rnd() * 5 | 0) - 2, 6, true); if (f) goIdle(addUnit(forSide(foe.side, t), 1, (f[0] + .5) * TILE, (f[1] + .5) * TILE, Math.PI / 2)); } });
  }
  if (g.type === "sabotage" || g.type === "capture") {
    if (!G.ents.some(e => e.k === "b" && e.t === g.what && e.o !== 0 && !G.players[e.o].neutral)) { const s = aiSpot(foe, g.what, true); if (s) addBuilding(g.what, 1, s[0], s[1], 1); }
  }
}
function goalWho(t) { return G.ents.filter(e => !e.dead && e.t === t && e.o === 0); }
function goalInside(t) { let n = goalWho(t).length; for (const e of G.ents) if (!e.dead && e.o === 0 && e.pass) n += e.pass.filter(q => q.t === t).length; return n; }
/* returns true (won), false (lost) or null (still going) */
function goalCheck() {
  const g = G.goal; if (!g) return null;
  const near = e => Math.hypot(e.x - g.zone.x, e.y - g.zone.y) < TILE * 2.6;
  switch (g.type) {
    case "rescue": {
      const pr = G.ents.find(e => !e.dead && e.t === "prison");
      if (g.st === "") {
        if (!goalInside("commando")) { g.why = "The Commando was lost."; return false; }
        if (!pr || pr.o === 0) {
          const f = freeTileNear(g.px, g.py, 5, true) || [g.px, g.py]; const u = addUnit("prof", 0, (f[0] + .5) * TILE, (f[1] + .5) * TILE, 0); u.inv = 12; goIdle(u); G.dirty = true; g.st = "free";
          note(0, "The Professor is free. Bring them to the flare", "goal", "ready"); ping(0, u.x, u.y);
        } else { g.px = pr.tx; g.py = pr.ty + 2; }
      } else {
        const w = goalWho("prof"); if (!goalInside("prof")) { g.why = "The Professor was lost."; return false; }
        if (w.some(near)) return true;
      }
      return null;
    }
    case "convoy": {
      for (const t of goalWho("truck")) if (near(t)) { t.dead = true; G.dirty = true; g.saved++; removeSel(t.id); note(0, "Truck through safely", "truck", "cash"); }
      const left = goalWho("truck").length;
      if (g.saved + left < g.need) { g.why = "Too many trucks were lost."; return false; }
      if (!left) return g.saved >= g.need;
      return null;
    }
    case "capture": {
      if (G.ents.some(e => !e.dead && e.t === g.what && e.o === 0 && e.cap)) return true;
      if (!G.ents.some(e => !e.dead && e.t === g.what && e.o !== 0)) { g.why = "The " + B[g.what].name + " was destroyed. We needed it in one piece."; return false; }
      return null;
    }
    case "sabotage": {
      if (!G.ents.some(e => !e.dead && e.t === g.what && e.o !== 0)) return true;
      if (G.time >= g.time) {
        if (!g.fired) { g.fired = G.time; const b = G.ents.find(e => !e.dead && e.t === g.what && e.o !== 0), y = G.ents.find(e => !e.dead && e.o === 0 && e.k === "b") || G.players[0].home; startSWfx(1, "missile", y.x, y.y, b.x, b.y); note(0, "The missile has launched", "goal", "alarm"); }
        else if (G.time - g.fired > 6) { g.why = "The missile was launched."; return false; }
      } else for (const m of [600, 300, 120, 60, 30]) if (g.time - G.time <= m && (g.said || 9999) > m) { g.said = m; note(0, m >= 120 ? m / 60 + " minutes to launch" : m + " seconds to launch", "cd" + m, "alarm"); break; }
      return null;
    }
  }
  return null;
}
function clock(s) { s = Math.max(0, s); return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"); }
function goalText() {
  const g = G.goal; if (!g) return "";
  if (g.type === "rescue") return g.st === "" ? "Blow open the Prison Block" : "Walk the Professor to the flare";
  if (g.type === "convoy") return "Trucks to the flare: <b>" + g.saved + "/" + g.need + "</b>";
  if (g.type === "capture") return "Capture the " + B[g.what].name;
  if (g.type === "sabotage") return "Destroy the Missile Silo <b>" + clock(g.time - G.time) + "</b>";
  return "";
}
function reinforce() {
  const r = G.cfg.reinf; if (!r) return;
  G.reinfN = G.reinfN || 0;
  while (G.reinfN < r.length && G.time >= r[G.reinfN].t) {
    const q = r[G.reinfN++], p = G.players[0], [ex, ey] = edgePoint(p.home.x, p.home.y), f0 = freeTileNear(clamp(Math.floor(ex / TILE), 1, G.W - 2), clamp(Math.floor(ey / TILE), 1, G.H - 2), 10);
    if (!f0) continue;
    for (const t of q.units) { const f = freeTileNear(f0[0], f0[1], 5, true); if (!f) continue; const u = addUnit(forSide(p.side, t), 0, (f[0] + .5) * TILE, (f[1] + .5) * TILE, 0); goIdle(u); orderMove([u], p.home.x + (rnd() - .5) * 200, p.home.y + (rnd() - .5) * 200, false); }
    G.dirty = true; note(0, "Reinforcements have arrived", "reinf", "ready"); ping(0, ex, ey);
  }
}
