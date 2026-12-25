/* Turns a musket battle (musket-battle.js) into soldiers, smoke, colours and noise on a field (musket-world.js).
   It only watches the battle: it never changes what happens. */
(function (root) {
"use strict";
const T3 = root.THREE, MB = root.MusketBattle, MA = root.MusketArmy; if (!T3 || !MA) return;
const PI = Math.PI, clamp = MB.clamp, rnd = (a, b) => a + Math.random() * (b - a), hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function dress(u) { // what a regiment wears
  const d = u.def, t = u.type, fr = d.side === 1 && (d.flag === "france" || d.flag === "irish");
  const kind = u.cls === "cav" ? { fit: "coat", hat: d.hat || "tricorne", french: fr ? 1 : 0, boots: 1 } : { fit: d.kilt ? "kilt" : t === "clan" ? "clan" : t === "militia" || t === "skirm" ? "civil" : "coat", hat: d.hat || (t === "gren" ? "mitre" : t === "clan" ? "bonnet" : "tricorne"), french: fr ? 1 : 0 };
  const col = { coat: d.coat, face: d.face, legs: u.cls === "cav" ? d.horse || 0x3a2314 : d.legs, plaid: d.plaid || d.face };
  return { kind, col, foot: { coat: d.coat, face: d.face, legs: 0xcdbd95, plaid: d.plaid || d.face } };
}

function make(B, W, o) {
  const field = B.field, boats = []; let seaT = false; const scene = W.scene, H = W.H, coarse = o.coarse, S = o.sound, army = o.army, you = B.you, units = B.units; army.clear();
  const mat = new T3.Matrix4(), mr = new T3.Matrix4(), e1 = new T3.Euler(0, 0, 0, "YXZ"), fr = new T3.Frustum(), pm = new T3.Matrix4(), sph = new T3.Sphere();
  const falling = [], loose = []; let time = 0, tune = { steel: 0, pop: 0, step: 0, hoof: 0, drum: 0, cheer: -9 };
  for (const u of units) { u.look = dress(u); u.pos = B.centre(u); u.flags = []; const d = u.def; if (u.cls !== "gun" && !(u.T.loose && u.type !== "light")) { const n = u.cls === "inf" && u.type !== "light" ? 2 : 1; for (let i = 0; i < n; i++) u.flags.push(new MA.Flag(scene, i && d.flag === "union" ? "union" : d.flag || "union", i ? (d.flag === "union" ? 0x24357a : d.face) : d.face, d.coat, u.cls === "cav")); } for (const m of u.men) { m.px = m.x; m.pz = m.z; m.ps = m.i * 1.7; m.sd = hash(m.i + u.id * 31); } }
  const hear = (x, z) => { const c = W.camera.position; return clamp(1.25 - Math.hypot(x - c.x, z - c.z) / 380, 0.12, 1); }, side = (x, z) => { const c = W.camera, dx = x - c.position.x, dz = z - c.position.z, e = c.matrixWorld.elements, l = Math.hypot(dx, dz) || 1; return clamp((dx * e[0] + dz * e[2]) / l * 1.2, -0.9, 0.9); };
  const flying = f => o.live() && f();

  function before() { for (const u of units) for (const m of u.men) { m.px = m.x; m.pz = m.z; } }

  function pose(u, m, v) {
    const clan = u.type === "clan", r = m.role;
    if (B.result && u.st === "ok" && u.side === B.result.win && B.t - B.result.t > 0.6 && v < 0.4) return (m.i + Math.floor(time * 1.2 + m.sd * 3)) % 3 ? "cheer" : r === 2 || r === 4 ? "ensign" : clan ? "clanUp" : "cheer";
    if (u.st === "rout") return r === 2 ? "ensign" : "flee";
    if (r === 2 || r === 4) return "ensign";
    if (r === 3) return clan || u.type === "high" ? "piper" : (u.moving || (u.buff.steady || 0) > 0) && (time * 5 + m.sd * 2 | 0) % 2 ? "drumB" : "drumA";
    if (m.act) return m.act === 2 ? (clan ? "clanCut" : "thrust") : clan ? "clanUp" : "guard";
    if (u.mel > 0) return clan ? "clanRun" : "charge";
    if (r === 1) return clan ? "clanUp" : u.volley > 0 || u.chg ? "officerP" : "officer";
    if (u.chg) return clan ? "clanRun" : "charge";
    if ((u.buff.cheer || 0) > time) return "cheer";
    if (v > 0.35) { const at = u.order && u.order.k === "atk" && u.order.melee; if (clan && at) return "clanRun"; return u.run || v > 3.3 ? "trail" : at ? "ready" : "stand"; }
    if (m.flash > 0 || (m.rl0 && m.rl0 - m.rl < 0.45 && m.rl > 0)) return "recoil";
    if (m.rl > 0 && m.rl0) { const p = 1 - m.rl / m.rl0; return p < 0.34 ? "prime" : p < 0.84 ? (Math.floor(p * 26 + m.sd * 2) % 2 ? "ramUp" : "ramDn") : "ready"; }
    if ((u.volley > 0 || (u.aimT > 0.35 && u.tgt && u.fire)) && m.ammo > 0) return u.T.ranks > 2 && m.rk === 0 && u.form !== "column" ? "kneelP" : "present";
    return u.st === "ok" && (u.tgt || B.t - u.underShot < 8) ? "ready" : u.form === "square" ? (m.rk === 0 ? "guard" : "ready") : "stand";
  }

  // enough boats to hold the men who are still on the water
  function afloat(u) { const d = u._d || B.dims(u), s = Math.sin(u.h), c = Math.cos(u.h), nx = Math.max(1, Math.ceil(d.hw * 2 / 3.4)), len = d.f + d.b, nz = Math.max(1, Math.ceil(len / 9.4)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const l = ((i + 0.5) / nx - 0.5) * d.hw * 2, f = d.f - (j + 0.5) / nz * len, x = u.x + s * f - c * l, z = u.z + c * f + s * l; if (z > field.sea.z - 5) boats.push([x, z, u.h]); } }
  function frame(a, dt) { // a: how far we are between two steps of the battle
    time += dt; MA.wind.value = time; const cam = W.camera; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); army.begin(cam.position); const secret = B.phase === "deploy"; boats.length = 0;
    for (const u of units) {
      const gone = u.n <= 0 || u.st === "gone" || (u.reserve > 0) || (u.side !== you && u.hidden && !o.showAll); if (u.lookT !== u.type) { u.lookT = u.type; u.look = dress(u); } let sx = 0, sz = 0, n = 0, far = 0;
      if (u.n > 0) for (const m of u.men) if (m.up) { sx += m.x; sz += m.z; n++; } if (n) { u.pos[0] = sx / n; u.pos[1] = sz / n; }
      u.seen = !gone; const d = u._d || B.dims(u); sph.center.set(u.pos[0], H(u.pos[0], u.pos[1]) + 2, u.pos[1]); sph.radius = Math.hypot(d.hw, d.b) + (u.st === "rout" || u.lag > 3 ? 40 : 12); u.vis = !gone && fr.intersectsSphere(sph);
      for (const f of u.flags) f.g.visible = false; if (!u.vis) continue;
      const cav = u.cls === "cav", k = u.look.kind, c = u.look.col, wet = field.sea && u.z > field.sea.z - 14; if (wet) afloat(u);
      for (const m of u.men) {
        if (!m.up) continue; if (u.house && m.rk > 0) continue; const x = m.px + (m.x - m.px) * a, z = m.pz + (m.z - m.pz) * a, boat = wet && z > field.sea.z, y = boat ? field.sea.y + 0.35 : H(x, z), v = boat ? 0 : m.v; let p, amp = 0;
        if (v > 0.25) { const run = v > 3.2; m.ps += v * dt * (cav ? (v > 7 ? 1.5 : 2.4) : run ? 2.6 : 3.7); amp = cav ? clamp(v * 0.09, 0.2, 0.75) : clamp(v * 0.22, 0.2, 0.85); }
        if (cav) { p = u.type === "staff" && m.role === 5 ? "rideG" : m.act === 2 ? "rideCut" : m.role === 2 ? "rideG" : u.chg || u.mel > 0 ? "rideC" : "ride"; if (m.act && v < 0.3) { m.ps += dt * 3; amp = 0.12; } }
        else if (u.guns) { const g = u.guns[Math.floor(m.slot / MB.CREW) % u.guns.length], q = m.slot % MB.CREW; p = u.st === "rout" ? "flee" : m.act === 2 ? "thrust" : v > 0.35 || !g || g.rl <= 0 || !u.tgt ? (q === 2 ? "linstock" : "gunner") : q === 0 && g.rl > 2.5 && g.rl < 7 ? "rammer" : q === 2 ? "linstock" : "gunner"; }
        else p = pose(u, m, v);
        army.man(x, y, z, m.h, k, p, c, m.ps, amp, m.sd, 0.97 + m.sd * 0.06);
        if ((m.role === 2 || m.role === 4) && u.st !== "rout") { const f = u.flags[m.role === 4 ? 1 : 0]; if (f) f.at(x + Math.sin(m.h) * 0.24, y + (cav ? 0.9 : 0.12) + (v > 0.3 ? Math.abs(Math.sin(m.ps)) * 0.05 : 0), z + Math.cos(m.h) * 0.24, 0.25 + Math.sin(time * 0.6 + u.id) * 0.22); }
      }
      if (u.guns) for (const g of u.guns) { const r = g.rec > 0 ? Math.sin(Math.min(1, g.rec / 0.6) * PI) * 0.9 : 0, x = g.x - Math.sin(g.h) * r, z = g.z - Math.cos(g.h) * r; army.man(x, H(x, z), z, g.h, k, "cannon", c, 0, 0, 0.5, 1); }
    }
    for (let i = falling.length - 1; i >= 0; i--) { const f = falling[i]; f.t += dt; const q = Math.min(1, f.t / f.len), s = f.fwd ? 1 : -1; e1.set(s * q * q * PI / 2 * 0.97, f.yaw, f.roll * q); mr.makeRotationFromEuler(e1); mat.copy(mr); mat.setPosition(f.x, H(f.x, f.z) + 0.16 * q + f.up * (1 - q), f.z); if (q < 1) army.manM(mat, f.kind, f.pose, f.col, f.sd); else { army.bury(mat, f.kind, f.pose, f.col, f.sd); falling.splice(i, 1); } }
    for (let i = loose.length - 1; i >= 0; i--) { const h = loose[i]; h.t += dt; h.x += Math.sin(h.h) * 9 * dt; h.z += Math.cos(h.h) * 9 * dt; h.ps += 13 * dt; if (h.t > 9) { loose.splice(i, 1); continue; } army.man(h.x, H(h.x, h.z), h.z, h.h, h.kind, "horse", h.col, h.ps, 0.75, h.sd, 1); }
    army.end(); if (field.sea) W.boats(boats); if (B.stakes.length !== seaT || secret) { seaT = B.stakes.length; W.stakes(B.stakes); }
    W.balls(B.balls.map(b => [b.x, H(b.x, b.z) + b.y + (b.shell ? Math.sin(Math.min(1, b.d / b.land) * PI) * b.land * 0.17 : 0) + Math.abs(Math.sin(b.d * 0.09)) * (b.g ? 0.5 : 0.8), b.z]));
    dust(dt); hum(dt);
  }
  function dust(dt) { for (const u of units) { if (!u.vis) continue; if (u.cls === "cav" && u.moving && u.run && Math.random() < dt * u.n * 0.35) { const m = u.men[Math.floor(Math.random() * u.men.length)]; if (m.up) W.puff(m.x, H(m.x, m.z) + 0.3, m.z, 0.6, 0.28, 1.6, 1.2, 0, 0, 1); } } }
  function hum(dt) { // feet, hooves and drums near the camera
    if (!o.live() || B.phase !== "battle") return; tune.step -= dt; tune.hoof -= dt; tune.drum -= dt; let foot = null, horse = null, fd = 130, hd = 190; const c = W.camera.position;
    for (const u of units) { if (!u.seen || !u.moving && u.st !== "rout") continue; const d = Math.hypot(u.pos[0] - c.x, u.pos[1] - c.z); if (u.cls === "cav") { if (d < hd) { hd = d; horse = u; } } else if (d < fd) { fd = d; foot = u; } }
    if (foot && tune.step <= 0) { tune.step = foot.run ? 0.34 : 0.52; S.noise(0.07, 300, "lowpass", 0.1 * (1 - fd / 140), 1, 0, side(foot.pos[0], foot.pos[1])); }
    if (foot && !foot.run && foot.type !== "clan" && tune.drum <= 0) { tune.drum = 2.08; for (let i = 0; i < 8; i++) if ([1, 0, 1, 1, 1, 0, 1, 1][i]) S.sfx.drum(i % 4 === 0, 0.32 * (1 - fd / 150), i * 0.26); }
    if (horse && tune.hoof <= 0) { tune.hoof = horse.run ? 0.09 : 0.2; S.hoof(0.2 * (1 - hd / 200), side(horse.pos[0], horse.pos[1])); }
  }
  // the smoke a volley makes, thinned out when a lot is already hanging about
  function shotFx(x, z, h, low) { const s = Math.sin(h), c = Math.cos(h), y = H(x, z) + (low ? 1.05 : 1.5); W.flash(x + s * 1.75, y, z + c * 1.75, 0.55, 0.08); const n = coarse ? (Math.random() < 0.55 ? 1 : 0) : 1; for (let i = 0; i < n; i++) W.puff(x + s * 2, y, z + c * 2, rnd(0.3, 0.5), rnd(0.5, 0.75), rnd(5, 9), rnd(0.45, 0.85), s * rnd(2, 5), c * rnd(2, 5)); if (Math.random() < 0.4) W.puff(x + s * 0.3, y + 0.15, z + c * 0.3, 0.16, 0.5, 1.4, 0.5, 0, 0); }
  function event(e) {
    const k = e.k, u = e.u;
    if (k === "shot") { shotFx(e.x, e.z, e.h); if (tune.pop < 7) { tune.pop++; flying(() => S.sfx.pop(0.09 * hear(e.x, e.z), side(e.x, e.z))); } }
    else if (k === "volley") { if (e.n > 9) flying(() => { const v = hear(u.pos[0], u.pos[1]); if (v > 0.45) S.sfx.volley(clamp(e.n / 16 * v, 0.6, 4)); else { S.noise(0.9, 420, "lowpass", 0.5 * v + 0.08, 1, 0, side(u.pos[0], u.pos[1])); } }); }
    else if (k === "gun") { const s = Math.sin(e.h), c = Math.cos(e.h), y = H(e.x, e.z) + 1.05, n = coarse ? 7 : 13; W.flash(e.x + s * 2, y, e.z + c * 2, 1.7, 0.12); for (let i = 0; i < n; i++) { const v = rnd(1, 15), q = 1.6 + i * 0.32; W.puff(e.x + s * q + rnd(-0.4, 0.4), y + rnd(-0.3, 0.5), e.z + c * q + rnd(-0.4, 0.4), rnd(0.35, 0.95), rnd(0.4, 0.7), rnd(4, 11), rnd(0.7, 1.5), s * v + rnd(-1.6, 1.6), c * v + rnd(-1.6, 1.6)); } flying(() => S.sfx.boom(side(e.x, e.z), hear(e.x, e.z) > 0.7)); }
    else if (k === "graze") { W.furrow(e.x, e.z, e.h); flying(() => { if (hear(e.x, e.z) > 0.55) S.sfx.thud(side(e.x, e.z)); }); }
    else if (k === "burst") { W.burst(e.x, e.z); flying(() => S.sfx.boom(side(e.x, e.z), false)); }
    else if (k === "wallhit") { const y = H(e.x, e.z) + 1.6; for (let i = 0; i < 5; i++) W.puff(e.x, y + Math.random(), e.z, 0.6, 0.7, 2.2, 1.5, rnd(-3, 3), rnd(-3, 3), 1); flying(() => S.sfx.thud(side(e.x, e.z))); }
    else if (k === "breach") { W.breach(e.i, e.w); flying(() => { S.sfx.boom(side(e.x, e.z), true); S.sfx.thud(side(e.x, e.z)); }); }
    else if (k === "inspire") { u.buff.cheer = time + 2; flying(() => S.huzzah(0.7 * hear(u.pos[0], u.pos[1]))); }
    else if (k === "steel") { if (tune.steel < 3) { tune.steel++; flying(() => { if (hear(e.x, e.z) > 0.5) S.sfx.clash(side(e.x, e.z)); }); } }
    else if (k === "die") {
      const m = e.m, cav = u.cls === "cav", run = e.run || u.st === "rout"; if (!u.vis && falling.length > 30) return; const L = u.look;
      falling.push({ x: e.x, z: e.z, t: 0, len: rnd(0.5, 0.8), fwd: run, yaw: run ? e.h : e.dir + PI + rnd(-0.5, 0.5), roll: rnd(-0.25, 0.25), up: cav ? 1.2 : 0, kind: cav ? { fit: L.kind.fit, hat: L.kind.hat, french: L.kind.french } : L.kind, pose: m.i % 2 ? "dead" : "deadB", col: cav ? L.foot : L.col, sd: m.sd });
      if (cav && loose.length < 14) loose.push({ x: e.x, z: e.z, h: (u.side ? PI : 0) + rnd(-1.2, 1.2), t: 0, ps: 0, kind: L.kind, col: L.col, sd: m.sd }); flying(() => { if (hear(e.x, e.z) > 0.8 && Math.random() < 0.2) S.grunt(0.12, side(e.x, e.z)); });
    }
    else if (k === "charge") flying(() => { if (time - tune.cheer < 3) return; tune.cheer = time; const v = hear(u.pos[0], u.pos[1]), p = side(u.pos[0], u.pos[1]); if (u.cls === "cav") S.trumpet(0, p); else { S.sfx.roar(3 * v, p); if (u.type === "clan" || u.type === "high") S.pipes(0.2, v); else S.sfx.chargeDrum(0.1); } });
    else if (k === "rallied" || k === "rally") { if (u) u.buff.cheer = time + 2.5; flying(() => S.huzzah(0.5 * hear(u.pos[0], u.pos[1]))); }
    else if (k === "steady") flying(() => S.sfx.chargeDrum(0));
    else if (k === "present") flying(() => S.sfx.cock());
  }
  function tick() { tune.steel = Math.max(0, tune.steel - 1); tune.pop = Math.max(0, tune.pop - 2); }
  function dispose() { for (const u of units) for (const f of u.flags) { scene.remove(f.g); f.tex.dispose(); f.cloth.geometry.dispose(); f.cloth.material.dispose(); } army.clear(); army.begin(W.camera.position); army.end(); W.clearFx(); W.balls([]); W.stakes([]); if (field.sea) W.boats([]); W.marks([], [], []); W.fansOff(0); }
  return { before, frame, event, tick, dispose, side, hear };
}
root.MusketDraw = { make, dress };
})(window);
