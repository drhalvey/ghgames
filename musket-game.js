/* Commanding the battle: camera, picking regiments, giving orders, cards, mini-map, menus, score and saving.
   Shared by fontenoy.html, culloden.html, plains-of-abraham.html and musket-field.html (campaign and custom battles). Rules: musket-battle.js. Fields: musket-fields.js.
   Pictures: musket-world.js, musket-army.js, musket-draw.js. Sound: musket-sound.js. */
(function (root) {
"use strict";
const MB = root.MusketBattle, MF = root.MusketFields, MA = root.MusketArmy, MW = root.MusketWorld, MD = root.MusketDraw, S0 = root.MusketSound;
const $ = id => document.getElementById(id), PI = Math.PI, { clamp, angd } = MB, fmt = n => Math.round(n).toLocaleString("en-GB"), mmss = t => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0"), esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const COARSE = matchMedia("(pointer:coarse)").matches, DT = 1 / 30;
const UPS = [
  { id: "drill", ic: "🥁", name: "Drill sergeants", desc: "Muskets and cannon reload 4% faster", max: 5, cost: 40 },
  { id: "aim", ic: "🎯", name: "Dry powder", desc: "4% more musket and cannon shots hit", max: 5, cost: 45 },
  { id: "heart", ic: "🎖️", name: "Old soldiers", desc: "Every regiment starts with 2 more morale", max: 5, cost: 50 },
  { id: "blade", ic: "⚔️", name: "Sharp steel", desc: "5% stronger with bayonet, sword and sabre", max: 5, cost: 50 },
  { id: "feet", ic: "👢", name: "Good boots", desc: "Everybody moves 3% faster", max: 4, cost: 45 },
  { id: "men", ic: "➕", name: "Recruiting party", desc: "4% more men in every regiment", max: 5, cost: 60 }
];
const LEVEL = { easy: ["Recruit", "slow to react, misses more"], normal: ["Captain", "a fair fight"], hard: ["General", "flanks you, forms square, never dithers"] };
const SIZES = { 40: ["Quick", "small regiments"], 60: ["Standard", "full regiments"], 90: ["Huge", "best on a computer"] };

function start(P) {
  // ---------- saving: the older version's shillings and wins stay where they were; ours sit under "tw" ----------
  let S; try { S = JSON.parse(localStorage.getItem(P.save)); } catch (e) {} if (!S || typeof S !== "object") S = {}; if (typeof S.coins !== "number") S.coins = 0;
  if (!S.tw) { const o = Object.assign({}, S.up, S.upj), l = (...k) => Math.max(0, ...k.map(q => +o[q] || 0)); S.tw = { battles: 0, wins: [0, 0], best: 0, stars: {}, level: "easy", side: 0, size: COARSE ? 40 : 60, up: { drill: Math.min(5, l("drill")), aim: Math.min(5, l("musket", "powder", "aim")), heart: Math.min(5, l("vets", "chiefs")), blade: Math.min(5, l("bayo", "blade")), feet: Math.min(4, l("feet")), men: Math.min(5, l("reinf")) }, music: 1 }; }
  const T = S.tw; T.up = T.up || {}; const save = () => { try { localStorage.setItem(P.save, JSON.stringify(S)); } catch (e) {} };
  S0.mute(!!S.mute);
  const HOST = !!P.onResult, LOCK = P.lock || {}; // HOST: one battle handed to us by a campaign, which wants the result back
  const boost = () => { if (P.boost) return P.boost; const u = k => T.up[k] || 0; return { reload: u("drill") * 0.04, acc: u("aim") * 0.04, morale: u("heart") * 2, att: u("blade") * 0.05, speed: u("feet") * 0.03, men: u("men") * 0.04, steady: 0 }; };

  // ---------- the field ----------
  const FD = MF.config(P.id, {}).field, stage = $("stage"), W = MW.make($("view"), FD, { coarse: COARSE });
  if (!W) { $("nogl").hidden = false; stage.classList.add("off"); return; }
  const army = new MA.Army(W.scene, { lod: COARSE ? 26 : 44, deadMax: COARSE ? 700 : 1600 });
  let B = null, D = null, live = false, paused = false, speed = 1, acc = 0, SEL = [], MODE = "", multi = false, G = null, hoverT = null, endT = 0, over = false;
  const TEAM = P.colours, YOU = () => B.you, mine = u => u.side === B.you, ok = u => u.st === "ok" && u.n > 0 && !(u.reserve > 0);

  // ---------- camera ----------
  const cam = { x: 0, z: 0, yaw: PI, pitch: 0.5, dist: 150 }, goal = { x: 0, z: 0, yaw: PI, dist: 150, tilt: 0 };
  const pitchFor = d => clamp(0.2 + Math.pow(clamp((d - 12) / 290, 0, 1), 0.62) * 0.78, 0.14, 1.05);
  let shift = 0; function camStep(dt) { const want = live ? $("low").offsetHeight * 0.42 : 0; shift += (want - shift) * (1 - Math.exp(-dt * 5)); if (Math.abs(shift) > 1 || W.camera.view) W.camera.setViewOffset(vw, vh, 0, Math.round(shift), vw, vh); goal.x = clamp(goal.x, -FD.w / 2, FD.w / 2); goal.z = clamp(goal.z, -FD.d / 2, FD.d / 2); goal.dist = clamp(goal.dist, 12, 330); const k = 1 - Math.exp(-dt * 11), k2 = 1 - Math.exp(-dt * 7); cam.x += (goal.x - cam.x) * k; cam.z += (goal.z - cam.z) * k; cam.yaw += angd(goal.yaw, cam.yaw) * k2; cam.dist += (goal.dist - cam.dist) * k2; cam.pitch = clamp(pitchFor(cam.dist) + goal.tilt, 0.09, 1.35); W.look(cam); }
  let ride = null, page2 = false; // riding along behind one regiment
  function rideStep(dt) { if (!ride) return; if (ride.n <= 0 || ride.st === "gone") { ride = null; goal.tilt = 0; return; } const k = 1 - Math.exp(-dt * 5); goal.x += (ride.pos[0] - goal.x) * k; goal.z += (ride.pos[1] - goal.z) * k; goal.yaw += angd(ride.h, goal.yaw) * (1 - Math.exp(-dt * 1.4)); }
  function rideOff() { if (ride) { ride = null; goal.tilt = 0; goal.dist = Math.max(goal.dist, 60); } }
  const homeYaw = () => B.you ? 0 : PI;
  function flyTo(x, z, d) { goal.x = x; goal.z = z; if (d) goal.dist = d; }
  const goUnit = u => flyTo(u.pos[0], u.pos[1], Math.min(goal.dist, W.camera.aspect < 1 ? 95 : 70));

  // ---------- starting and ending ----------
  function build(auto) {
    if (D) D.dispose(); const seed = Date.now() % 1e9; B = MB.create(MF.config(P.id, { you: auto ? 0 : HOST ? P.you : T.side, level: auto ? "normal" : T.level, size: auto ? 40 : +T.size, seed: P.seed || seed, boost: auto ? null : boost(), auto }));
    D = MD.make(B, W, { coarse: COARSE, sound: S0, army, live: () => live && !S.mute && !document.hidden, showAll: auto }); SEL = []; MODE = ""; multi = false; paused = false; speed = 1; acc = 0; endT = 0; over = false; ride = null; page2 = false; G = null; hoverT = null; W.deployBox(null); NOTE.length = 0; TIP.reset();
  }
  let demoYaw = 2.6, demoU = null;
  function menu() { live = false; S0.ambience(false); document.body.classList.remove("battle"); build(true); B.start(); goal.x = cam.x = 0; goal.z = cam.z = 0; goal.dist = cam.dist = 90; goal.tilt = -0.16; for (let i = 0; i < 900; i++) { B.step(1 / 15); B.events.length = 0; if (B.units.some(u => u.cls === "inf" && B.t - u.fired < 1 && B.t > 40)) break; } { let b = null; for (const u of B.units) if (u.n > 0 && u.cls === "inf" && (!b || u.fired > b.fired)) b = u; const c = b ? B.centre(b) : [0, 0]; goal.x = cam.x = c[0]; goal.z = cam.z = c[1]; goal.dist = cam.dist = 62; demoYaw = b ? b.h + 0.9 : 2.6; demoU = b; } showMenu(); fit(); W.sun.castShadow = W.q.level < 3; }
  function battle() {
    S0.audio(); live = true; document.body.classList.add("battle"); window.scrollTo(0, 0); fit(); build(false); hideAll();
    const Z = FD.deploy[B.you], my = B.units.filter(mine), mx = my.reduce((a, u) => a + u.x, 0) / my.length, mz = my.reduce((a, u) => a + u.z, 0) / my.length; goal.yaw = cam.yaw = homeYaw(); goal.tilt = 0; goal.x = cam.x = mx; goal.z = mz + (B.you ? 14 : -14); cam.z = goal.z + (B.you ? -70 : 70); goal.dist = W.camera.aspect < 1 ? 205 : 150; cam.dist = 300; W.deployBox(Z);
    S0.ambience(FD.weather && FD.weather !== "clear" ? 2 : 1); if ((P.pipes != null ? P.pipes : P.id === "culloden" ? 1 : -1) === B.you) S0.pipes(0.4); else S0.fife(0.4);
    $("bal").style.setProperty("--us", TEAM[B.you]); $("bal").style.setProperty("--them", TEAM[1 - B.you]); $("usN").textContent = P.names[B.you]; $("themN").textContent = P.names[1 - B.you]; cards(); hud(true); say(P.brief[B.you]);
  }
  function begin() { if (B.phase !== "deploy") return; B.start(); W.deployBox(null); S0.say(B.you ? P.go[1] : P.go[0], { fr: P.fr[B.you] }); S0.sfx.chargeDrum(0); say("The battle has begun."); hud(true); }
  // ---------- what the campaign needs to know ----------
  function outcome() { const r = B.result, o = { win: r.win === B.you, left: !!r.left, t: r.t, units: {}, genDown: [B.sides[0].genDead >= 0, B.sides[1].genDead >= 0], stars: 0 }; let n = 0, n0 = 0; for (const u of B.units) { if (u.def.key == null) continue; o.units[u.side + ":" + u.def.key] = { n: u.n, n0: u.n0, kills: u.kills, ran: u.st !== "ok" }; if (mine(u)) { n += u.n; n0 += u.n0; } } const left = n / Math.max(1, n0); o.stars = o.win ? 1 + (left > 0.6 ? 1 : 0) + (left > 0.78 && !o.genDown[B.you] ? 1 : 0) : 0; return o; }
  function withdraw() { if (B.phase === "deploy") { B.start(); W.deployBox(null); } hideAll(); paused = false; S0.pause(false); B.withdraw(B.you); hud(true); }
  function finish() {
    const r = B.result, win = r.win === B.you, my = B.sides[B.you], M = MB.LEVELS[T.level].mult, us = B.units.filter(mine), them = B.units.filter(u => !mine(u)), men0 = us.reduce((a, u) => a + u.n0, 0), men = us.reduce((a, u) => a + u.n, 0), left = men / men0, kills = them.reduce((a, u) => a + u.n0 - u.n, 0), broke = them.filter(u => u.routs > 0 || u.n <= 0).length, genOk = my.genDead < 0;
    const stars = win ? 1 + (left > 0.6 ? 1 : 0) + (left > 0.78 && genOk ? 1 : 0) : 0, score = Math.max(0, Math.round((win ? 1000 + left * 1500 + kills * 3 + broke * 40 + (genOk ? 200 : 0) + 500 * (1 - Math.min(1, r.t / 1200)) : kills * 2 + broke * 40) * M)), coins = Math.round((win ? 40 + stars * 25 : 10 + kills / 20) * M);
    if (!HOST) S.coins += coins; T.battles++; if (win) { T.wins[B.you]++; const k = B.you + T.level; T.stars[k] = Math.max(T.stars[k] || 0, stars); } const best = score > T.best; if (best) T.best = score; save();
    if (root.Leaderboard && score > 0) root.Leaderboard.submit(score).then(() => { if (root.PhatCoin && root.Leaderboard.getName()) root.PhatCoin.leaderboard(root.Leaderboard.getName(), "desc"); }).catch(() => {});
    if (win && root.PhatCoin) root.PhatCoin.earn("win", Math.min(5, stars + 2), P.winWhy);
    $("endTitle").textContent = win ? P.won[B.you] : P.lost[B.you]; $("endStars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars); $("endSub").textContent = (r.late && !win && B.cfg.attacker === B.you ? "Night fell before you broke their line. " : r.late && win ? "You held on until night fell. " : "") + (r.left ? "You marched off in good order and saved the army." : (win ? P.winText : P.loseText)[B.you]);
    $("endStats").innerHTML = [["Score", fmt(score) + (best ? " (your best!)" : "")], ...(HOST ? [] : [["Shillings", "+" + fmt(coins)]]), ["Battle time", mmss(r.t)], ["Your men still standing", Math.round(left * 100) + "%"], ["Enemy out of the fight", fmt(kills)], ["Enemy regiments broken", broke + " of " + them.length]].map(q => "<div>" + q[0] + "<b>" + q[1] + "</b></div>").join("");
    const row = u => "<tr" + (u.n <= 0 || u.st !== "ok" ? " class=out" : "") + "><td>" + esc(u.name) + "</td><td>" + u.n + " / " + u.n0 + "</td><td>" + u.kills + "</td></tr>";
    $("endTable").innerHTML = "<tr><th>Your regiments</th><th>Men</th><th>Hits</th></tr>" + us.sort((a, b) => b.kills - a.kills).map(row).join("") + "<tr><th>" + P.names[1 - B.you] + "</th><th>Men</th><th>Hits</th></tr>" + them.sort((a, b) => b.kills - a.kills).map(row).join("");
    $("endHint").textContent = win ? (stars < 3 ? "For three stars keep more than three quarters of your men and your general safe." : "Three stars! " + (T.level !== "hard" ? "Try the next level up." : "")) : P.tips[B.you]; show("endOv");
  }

  // ---------- messages ----------
  const NOTE = []; let feedDirty = true;
  function say(t, c, u) { NOTE.push({ t, c: c || "", u, at: performance.now() }); if (NOTE.length > 4) NOTE.shift(); feedDirty = true; }
  function feed() { const now = performance.now(), n = NOTE.length; while (NOTE.length && now - NOTE[0].at > 7000) NOTE.shift(); if (!feedDirty && n === NOTE.length) return; feedDirty = false; const el = $("feed"); el.innerHTML = ""; for (const q of NOTE.slice(-3)) { const b = document.createElement("button"); b.className = "note " + q.c; b.textContent = q.t; if (q.u) b.onclick = () => { goUnit(q.u); }; else b.style.pointerEvents = "none"; el.appendChild(b); } }
  const LAST = {}; function once(key, gap, f) { const n = performance.now(); if (LAST[key] && n - LAST[key] < gap) return; LAST[key] = n; f(); }
  function tell(e) {
    const u = e.u, m = u && mine(u), nm = u && u.short, bad = "bad", good = "good";
    if (e.k === "rout") { say(m ? nm + " are running!" : nm + " have broken!", m ? bad : good, u); once("rout", 2500, () => m ? S0.sfx.drum(true, 1) : S0.huzzah(0.35)); }
    else if (e.k === "rallied" && m) say(nm + " have rallied.", good, u);
    else if (e.k === "fled" || e.k === "destroyed") say(nm + (e.k === "fled" ? " have left the field." : " are finished as a regiment."), m ? bad : good, u);
    else if (e.k === "general") say(m ? "Your general is down! Morale drops across the army." : "Their general is down!", m ? bad : good, u);
    else if (e.k === "breach") say("A stretch of rampart is down! " + (B.cfg.attacker === B.you ? "Storm the gap." : "Fill the gap!"), B.cfg.attacker === B.you ? good : bad);
    else if (e.k === "house" && m && B.phase === "battle") say(nm + " are in the house. They can fire from every window.", good, u);
    else if (e.k === "ashore" && m) say(nm + " are ashore and forming line.", good, u);
    else if (e.k === "staked") say(m ? nm + " have run onto the stakes!" : nm + " were stopped by the stakes!", m ? bad : good, u);
    else if (e.k === "repulse") say(mine(e.u) ? nm + " can't break that square!" : e.t.short + " threw back the cavalry!", mine(e.u) ? bad : good, u);
    else if (e.k === "found" && !m) say(nm + " found hiding in cover!", bad, u);
    else if (e.k === "arrive" && m) say(nm + " have arrived.", good, u);
    else if (e.k === "novolley" && m) say(nm + ": no target for a volley.", "", u);
    else if (e.k === "present" && m) S0.say(P.fr[B.you] ? "Apprêtez! En joue!" : "Make ready! Present!", { fr: P.fr[B.you], rate: 1.4 });
    else if (e.k === "charge" && m) once("charge", 5000, () => S0.chargeShout(P.shout[B.you], 1));
    else if (e.k === "charge" && !m && e.t && mine(e.t)) { say(nm + " are charging " + e.t.short + "!", bad, e.t); }
    else if (e.k === "end") { const w = e.win === B.you; say(w ? "The enemy army is running! The field is yours." : "Your army has broken.", w ? good : bad); if (w) S0.crowd(P.fr[B.you] ? "f" : "b", 1); paused = false; speed = 1; SEL = []; }
  }
  function warn() { for (const u of B.units) { if (!mine(u) || !ok(u)) continue; if (u.morale < 16 && !u._w) { u._w = 1; say(u.short + " are wavering!", "bad", u); } else if (u.morale > 28) u._w = 0; if (u.cls === "inf" && u.T.range && u.type !== "clan" && B.noAmmo(u) && !u._a) { u._a = 1; say(u.short + " are out of ammunition.", "bad", u); } } }

  // ---------- giving orders ----------
  const sel = () => SEL.filter(ok), deploying = () => B.phase === "deploy";
  function pick(u, add) { if (!u) { if (!add) SEL = []; } else if (add) { const i = SEL.indexOf(u); i >= 0 ? SEL.splice(i, 1) : SEL.push(u); } else SEL = [u]; MODE = ""; if (u) S0.sfx.click(); hud(true); }
  const mean = us => { let x = 0, z = 0, s = 0, c = 0; for (const u of us) { x += u.x; z += u.z; s += Math.sin(u.h); c += Math.cos(u.h); } return { x: x / us.length, z: z / us.length, h: Math.atan2(s, c) }; };
  function facing(x, z, m) { let sx = 0, sz = 0, n = 0; for (const e of B.enemiesOf(B.you)) { if (e.hidden) continue; const d = Math.hypot(e.pos[0] - x, e.pos[1] - z); if (d < 170) { const w = 1 / (d + 8); sx += (e.pos[0] - x) * w; sz += (e.pos[1] - z) * w; n++; } } if (n) return Math.atan2(sx, sz); return Math.hypot(x - m.x, z - m.z) > 30 ? Math.atan2(x - m.x, z - m.z) : m.h; }
  // where each chosen regiment goes when the group is sent to x, z facing h
  function plan(us, x, z, h) { const m = mean(us), a = angd(h, m.h), s = Math.sin(a), c = Math.cos(a); return us.map(u => { const dx = u.x - m.x, dz = u.z - m.z; return { u, x: x + dx * c + dz * s, z: z - dx * s + dz * c, h: h + angd(u.h, m.h) * (us.length > 1 && Math.abs(angd(u.h, m.h)) < 0.5 ? 0 : us.length > 1 ? 0 : 0), files: 0 }; }); }
  // dragging out a line: left end to right end, everybody shares it
  function planLine(us, a, b) {
    let dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; const h = Math.atan2(dz, -dx), list = us.slice().sort((p, q) => (p.x * dx + p.z * dz) - (q.x * dx + q.z * dz)), wide = u => u.cls === "gun" || u.type === "staff" ? 0 : u.n * u.T.sp / u.T.ranks, fixed = list.reduce((s, u) => s + (wide(u) ? 0 : B.width(u)), 0) + 4 * (list.length - 1), flex = list.reduce((s, u) => s + wide(u), 0) || 1, room = Math.max(8, L - fixed); let t = 0; const out = [];
    for (const u of list) { let f = 0, w = B.width(u); if (wide(u)) { f = clamp(Math.round(room * wide(u) / flex / u.T.sp) + 1, Math.max(4, Math.ceil(u.n / 8)), u.n); if (u.form === "square") f = 0; else w = (f - 1) * u.T.sp + 1; } out.push({ u, x: a.x + dx * (t + w / 2), z: a.z + dz * (t + w / 2), h, files: f }); t += w + 4; } return out;
  }
  function send(list, run, queue) { const cap = list.length > 1 && !run ? Math.min(...list.map(p => p.u.T.walk)) : 0; for (const p of list) { if (deploying()) B.deploy(p.u, p.x, p.z, p.h, p.files); else { B.orders.move(p.u, p.x, p.z, p.h, p.files || 0, run, queue); if (cap && p.u.order) p.u.order.cap = cap; } } if (list.length) { S0.sfx.click(); TIP.did("move"); if (!deploying()) once("march", 6000, () => S0.say(P.fr[B.you] ? "En avant, marche!" : run ? "At the double!" : "Forward, march!", { fr: P.fr[B.you], cut: false })); } }
  function strike(t, melee, run, queue) { const us = sel(); if (!us.length || !t) return; if (deploying()) { say("Press START first, then attack."); return; } for (const u of us) B.orders.attack(u, t, melee, run, queue); t._hit = performance.now(); S0.sfx.good(); TIP.did("attack"); }
  function near(u, max) { let b = null, bd = max; for (const e of B.enemiesOf(B.you, true)) { if (e.hidden) continue; const d = B.distTo(e, u.x, u.z); if (d < bd) { bd = d; b = e; } } return b; }
  const DO = {
    fire() { const us = sel().filter(u => u.T.range), a = us[0]; if (!a) return; const now = !a.fire ? 2 : a.ranksFire ? 1 : 0, next = now === 0 && LOCK.ranks ? 2 : (now + 1) % 3, gun = u => u.cls === "gun"; for (const u of us) { const n = gun(u) && next === 1 ? 2 : next; if (n === 0) { B.orders.fire(u, true); B.orders.byRanks(u, false); } else if (n === 1) B.orders.byRanks(u, true); else B.orders.fire(u, false); } say(next === 0 ? "Fire at will." : next === 1 && !gun(a) ? "Fire by ranks: a steady roll of shots, each a little surer." : "Hold your fire. Press VOLLEY when they are close."); },
    volley() { let n = 0; for (const u of sel()) if (u.cls === "inf" && B.orders.volley(u)) n++; if (!n) say(sel().some(u => u.moving) ? "Halt first, then give the volley." : "Not enough muskets loaded yet."); else { S0.audio(); TIP.did("volley"); } },
    charge() { const us = sel().filter(u => u.cls !== "gun"); if (!us.length) return; if (MODE === "charge") { MODE = ""; return; } let n = 0; for (const u of us) { const t = (u.order && u.order.k === "atk" && u.order.t.n > 0 && u.order.t) || (u.tgt && u.tgt.n > 0 ? u.tgt : near(u, u.cls === "cav" ? 130 : 70)); if (t) { B.orders.attack(u, t, true, true); t._hit = performance.now(); n++; } } if (n) { TIP.did("attack"); once("charge", 5000, () => S0.chargeShout(P.shout[B.you], 1)); } else { MODE = "charge"; say("Now pick the enemy to charge."); } },
    run() { const us = sel(), on = !us.every(u => u.run); for (const u of us) { u.run = on; if (u.order) u.order.run = on; } if (on && !us.some(u => u.order)) say("They will run on their next order: double-tap the ground."); },
    halt() { for (const u of sel()) B.orders.halt(u); MODE = ""; },
    line() { form("line"); }, column() { form("column"); }, square() { form("square"); },
    steady() { let n = 0; for (const u of sel()) if (B.orders.steady(u)) n++; if (n) S0.say(P.fr[B.you] ? "Tenez ferme!" : "Steady, lads!", { fr: P.fr[B.you] }); },
    draw() { MODE = MODE === "draw" ? "" : "draw"; if (MODE) say(COARSE ? "Drag a finger along the ground to draw their line." : "Drag along the ground to draw their line."); },
    multi() { multi = !multi; if (multi) say("Tap more regiments to add them."); },
    all() { SEL = B.units.filter(u => mine(u) && ok(u) && u.type !== "staff" && u.cls !== "gun"); hud(true); },
    rally() { for (const u of sel()) if (u.type === "staff") { const n = B.orders.rally(u); TIP.did("rally"); say(n ? n + (n > 1 ? " regiments have" : " regiment has") + " turned back to the colours!" : "The general calls the men around him to stand firm.", "good", u); } },
    ammo() { const us = sel().filter(u => u.cls === "gun"), k = { auto: us[0] && us[0].T.shell ? "shell" : "shot", shot: "can", shell: "can", can: "auto" }[us[0] ? us[0].ammoK : "auto"]; for (const u of us) B.orders.ammo(u, k); say({ auto: "Gunners choose: canister up close, roundshot further off.", shot: "Roundshot: iron balls that bounce through ranks, long range.", shell: "Shells: they fly over walls and burst among the enemy.", can: "Canister: a tin of musket balls. Deadly within 130 metres, useless beyond." }[k]); },
    wedge() { form("wedge"); },
    guard() { const us = sel(), on = !us.every(u => u.guard); for (const u of us) B.orders.guard(u, on); say(on ? "Guard: they hold this ground, never chase, and are harder to push back." : "They will turn to meet the enemy and chase runaways again."); },
    skirm() { const us = sel().filter(u => u.T.loose), on = !us.every(u => u.skirm); for (const u of us) B.orders.skirmish(u, on); say(on ? "Skirmish: they shoot, then slip away when the enemy comes close." : "They will stand and fight."); },
    mount() { let n = 0, f = false; for (const u of sel()) if (B.orders.dismount(u)) { n++; f = u.type === "drfoot"; } if (n) say(f ? "Dragoons on foot, muskets ready." : "Back in the saddle."); hud(true); },
    stake() { let on = 0, off = 0, no = 0; for (const u of sel()) if (u.cls === "inf") { const q = B.orders.stake(u); q === true ? on++ : q === "off" ? off++ : no++; } say(on ? "Stakes set out in front. Horses will not face them." : off ? "Stakes taken away." : "No more stakes to spare."); },
    inspire() { for (const u of sel()) if (u.type === "staff") { const n = B.orders.inspire(u); say(n ? "The general rides along the line: " + n + (n > 1 ? " regiments" : " regiment") + " cheer and fight harder." : "No regiments close enough to hear the general."); if (n) S0.huzzah(0.7); } },
    ride() { const u = sel()[0] || SEL[0]; if (ride) { rideOff(); return; } if (!u) return; ride = u; goal.dist = u.cls === "cav" ? 20 : 17; goal.tilt = -0.07; goal.yaw = cam.yaw + angd(u.h, cam.yaw); say("Riding with " + u.short + ". Drag the ground to leave them."); },
    array() { const us = sel().length > 1 ? sel() : B.units.filter(u => mine(u) && ok(u) && !u.house); arr = (arr + 1) % ARRAYS.length; const A = ARRAYS[arr]; send(arrange(us, A[0])); say(A[1] + ": " + A[2]); },
    more() { page2 = !page2; },
    back() { for (const u of sel()) { const h = homeYaw(); B.orders.move(u, u.x - Math.sin(h) * 80, u.z - Math.cos(h) * 80, h, 0, true); } }
  };
  // the whole army into a set formation, in one press
  let arr = -1; const ARRAYS = [["line", "Battle line", "foot in one line, guns between them, horse on the wings."], ["two", "Two lines", "a second line ready to fill the gaps."], ["left", "Left held back", "the left hangs back and the right strikes."], ["right", "Right held back", "the right hangs back and the left strikes."], ["screen", "Light troops ahead", "skirmishers and guns in front, the line behind."]];
  function arrange(us, k) {
    const m = mean(us), h = deploying() ? homeYaw() : facing(m.x, m.z, m), s = Math.sin(h), c = Math.cos(h), out = [], put = (u, l, f, a) => out.push({ u, x: m.x + s * f - c * l, z: m.z + c * f + s * l, h: h + (a || 0), files: 0 }), side = u => (u.x - m.x) * -c + (u.z - m.z) * s, by = (a, b) => side(a) - side(b);
    const L = us.filter(u => u.cls === "inf" && !u.T.loose && !u.house).sort(by), S = us.filter(u => u.T.loose).sort(by), G2 = us.filter(u => u.cls === "gun").sort(by), C = us.filter(u => u.cls === "cav" && u.type !== "staff").sort(by), Z = us.filter(u => u.type === "staff");
    const n2 = k === "two" ? Math.floor(L.length * 0.42) : 0, second = L.filter((_, i) => n2 && i % 2 && Math.floor(i / 2) < n2), first = L.filter(u => !second.includes(u)), w = first.reduce((a, u) => a + B.width(u) + 5, 0); let x = -w / 2;
    for (const u of first) { const q = B.width(u), l = x + q / 2, t = w ? l / (w / 2) : 0, bk = k === "left" ? Math.min(0, t) * 46 : k === "right" ? -Math.max(0, t) * 46 : 0; put(u, l, bk, 0); x += q + 5; }
    second.forEach((u, i) => put(u, second.length > 1 ? (i / (second.length - 1) - 0.5) * w * 0.7 : 0, -40)); const wing = Math.max(26, w / 2 + 6);
    G2.forEach((u, i) => put(u, G2.length > 1 ? (i / (G2.length - 1) - 0.5) * Math.max(40, w * 0.7) : 0, k === "screen" ? 22 : 9)); S.forEach((u, i) => k === "screen" ? put(u, (i + 0.5) / S.length * w - w / 2, 34) : put(u, (i % 2 ? 1 : -1) * (wing + 14 + (i >> 1) * 26), 8)); C.forEach((u, i) => { const sg = side(u) >= 0 ? 1 : -1; put(u, sg * (wing + 18 + (i >> 1) * 30), k === "left" && sg < 0 || k === "right" && sg > 0 ? -70 : -34); }); Z.forEach(u => put(u, 0, k === "two" ? -66 : -40)); return out;
  }
  function form(f) { let n = 0; for (const u of sel()) { if (deploying() && f === "square") continue; if (B.orders.form(u, f)) n++; } if (f === "square" && !n && !deploying()) say("Only close-order infantry can form square."); if (deploying()) for (const u of sel()) B.deploy(u, u.x, u.z, u.h, 0); }

  // buttons for whatever is chosen: [id, icon, label, key, who it is for]
  const BTN = [["fire", "🔥", "At will", "F", u => u.T.range], ["volley", "💥", "Volley", "V", u => u.cls === "inf" && u.type !== "clan"], ["charge", "⚔️", "Charge", "C", u => u.cls !== "gun"], ["rally", "🎺", "Rally", "Y", u => u.type === "staff"], ["ammo", "⚫", "Shot", "X", u => u.cls === "gun"], ["run", "🏃", "Run", "R", () => true], ["halt", "✋", "Halt", "H", () => true], ["draw", "✏️", "Draw line", "Z", () => true], ["line", "▬", "Line", "L", u => u.cls !== "gun" && u.type !== "staff"], ["column", "▮", "Column", "K", u => u.cls !== "gun" && u.type !== "staff"], ["square", "◻", "Square", "G", u => u.cls === "inf" && !u.T.loose && u.type !== "clan"], ["steady", "🥁", "Steady", "T", u => u.type !== "staff"], ["wedge", "◣", "Wedge", "N", u => u.cls === "cav" && u.type !== "staff" && !LOCK.wedge], ["inspire", "📣", "Inspire", "I", u => u.type === "staff"], ["mount", "🐎", "Dismount", "J", u => u.type === "dragoon" || u.type === "drfoot"], ["skirm", "🌲", "Skirmish", "M", u => u.T.loose], ["guard", "🛡️", "Guard", "U", u => u.type !== "staff", 1], ["stake", "🪵", "Stakes", "P", u => u.cls === "inf" && !LOCK.stakes], ["array", "🗺️", "Form up", "O", () => true, 1], ["ride", "👁️", "Ride along", "`", () => true, 1], ["back", "↩️", "Fall back", "B", u => u.cls === "cav", 1], ["more", "⋯", "More", "", () => true], ["multi", "➕", "Add more", "", () => true]];
  const orderEl = $("orders"), BE = {}; for (const [id, ic, label, key] of BTN) { const b = document.createElement("button"); b.className = "ob"; b.innerHTML = "<i>" + ic + "</i><span>" + label + "</span>" + (key && !COARSE ? "<kbd>" + key + "</kbd>" : ""); b.onclick = () => { if (paused || B.phase === "deploy" || B.phase === "battle") { DO[id](); hud(true); } }; orderEl.appendChild(b); BE[id] = b; }
  if (!COARSE) BE.multi.hidden = true; const P2 = new Set(["guard", "array", "ride", "back", "column", "skirm", "mount", "draw"]);

  // ---------- regiment cards ----------
  let CARD = [];
  function glyph(g, k, x, y, s, col) { // crossed muskets, a horse's head, a cannon, a star
    g.save(); g.translate(x, y); g.scale(s / 20, s / 20); g.strokeStyle = g.fillStyle = col; g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = 2.6;
    if (k === "inf") { g.beginPath(); g.moveTo(-7, 7); g.lineTo(6, -8); g.moveTo(7, 7); g.lineTo(-6, -8); g.stroke(); g.lineWidth = 4.4; g.beginPath(); g.moveTo(-7, 7); g.lineTo(-4, 3.6); g.moveTo(7, 7); g.lineTo(4, 3.6); g.stroke(); }
    else if (k === "light") { g.beginPath(); g.moveTo(-7, 6); g.lineTo(6, -7); g.stroke(); g.lineWidth = 4.4; g.beginPath(); g.moveTo(-7, 6); g.lineTo(-4, 3); g.stroke(); g.beginPath(); g.arc(4, 5, 2, 0, 7); g.fill(); }
    else if (k === "clan") { g.beginPath(); g.moveTo(-6, 7); g.lineTo(6, -8); g.stroke(); g.beginPath(); g.moveTo(-7, 2.5); g.lineTo(-1.5, 7.2); g.stroke(); g.lineWidth = 2.2; g.beginPath(); g.arc(4, 4, 4, 0, 7); g.stroke(); }
    else if (k === "cav") { g.beginPath(); g.moveTo(-6, 8); g.quadraticCurveTo(-6, -4, 0, -8); g.lineTo(2, -10); g.lineTo(2.5, -6.5); g.quadraticCurveTo(7, -4, 8, 1); g.lineTo(5.5, 3); g.lineTo(1.5, 0.5); g.quadraticCurveTo(1.5, 4, 5, 8); g.closePath(); g.fill(); }
    else if (k === "gun") { g.lineWidth = 4; g.beginPath(); g.moveTo(-6, 0); g.lineTo(8, -5); g.stroke(); g.lineWidth = 2.2; g.beginPath(); g.arc(-1, 3.5, 4.2, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-3, 3); g.lineTo(-9, 7); g.stroke(); }
    else { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 - PI / 2, r = i % 2 ? 3.8 : 9; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); } g.restore();
  }
  const kindOf = u => u.type === "staff" ? "gen" : u.cls === "cav" ? "cav" : u.cls === "gun" ? "gun" : u.type === "clan" ? "clan" : u.T.loose ? "light" : "inf", hex = c => "#" + (c || 0).toString(16).padStart(6, "0"), moraleCol = u => { const k = clamp(u.morale / Math.max(30, B.baseMorale(u)), 0, 1); return u.st !== "ok" ? "#fff" : k > 0.6 ? "#6fd66a" : k > 0.33 ? "#f2c14e" : "#ff5a48"; };
  function cards() {
    const el = $("cards"); el.innerHTML = ""; const rank = { gen: 0, inf: 1, clan: 1, light: 2, gun: 3, cav: 4 }, rk = u => rank[kindOf(u)] + (u.def.role === "reserve" ? 0.5 : 0); CARD = B.units.filter(mine).sort((a, b) => rk(a) - rk(b) || (B.you ? b.x - a.x : a.x - b.x)).map(u => {
      const b = document.createElement("button"); b.className = "card"; b.setAttribute("aria-label", u.name); b.innerHTML = '<canvas width="60" height="44"></canvas><span></span><em></em><u><s></s></u>'; const g = b.firstChild.getContext("2d"), c = u.def; g.fillStyle = hex(c.coat); g.fillRect(0, 0, 60, 44); g.fillStyle = hex(c.plaid || c.face); g.fillRect(0, 0, 60, 8); g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(0, 8, 60, 36); g.fillStyle = "#ffd36b"; for (let i = 0; i < Math.min(5, u.exp); i++) { g.beginPath(); g.moveTo(3 + i * 7, 41); g.lineTo(6 + i * 7, 36); g.lineTo(9 + i * 7, 41); g.lineTo(9 + i * 7, 43); g.lineTo(6 + i * 7, 38.5); g.lineTo(3 + i * 7, 43); g.fill(); } glyph(g, kindOf(u), 30, 26, 24, "#fff"); b.children[1].textContent = u.short; if (u.short.length > 9) b.children[1].classList.add("long");
      let t = 0; b.onclick = e => { const n = performance.now(), dbl = n - t < 380; t = n; if (dbl) { goUnit(u); return; } pick(u, multi || e.shiftKey || e.ctrlKey || e.metaKey); if (COARSE && !u.vis) goUnit(u); }; el.appendChild(b); return { u, b, key: "" }; });
  }
  function cardUi() { for (const c of CARD) { const u = c.u, dead = u.n <= 0 || u.st === "gone", st = dead ? "gone" : u.st === "rout" ? "rout" : u.mel > 0 ? "mel" : u.morale < 16 ? "wav" : B.t - u.fired < 2.5 && B.t > 1 ? "fire" : "", key = u.n + st + Math.round(u.morale) + SEL.includes(u); if (c.key === key) continue; c.key = key; const on = SEL.includes(u); if (on && !c.on && SEL.length === 1) { const el = $("cards"), l = c.b.offsetLeft - el.offsetLeft; if (l < el.scrollLeft || l + c.b.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = l - el.clientWidth / 2 + c.b.offsetWidth / 2; } c.on = on; c.b.className = "card " + st + (on ? " on" : ""); c.b.children[2].textContent = dead ? "" : { rout: "🏳️", mel: "⚔️", fire: "🔥", wav: "❗" }[st] || ""; const bar = c.b.children[3]; bar.firstChild.style.width = clamp(u.morale / Math.max(30, B.baseMorale(u)), 0, 1) * 100 + "%"; bar.firstChild.style.background = moraleCol(u); bar.dataset.n = dead ? "–" : u.n; c.b.disabled = dead; } }

  // ---------- the panel ----------
  let hudT = 0;
  function hud(now) {
    if (!live) return; const t = performance.now(); if (!now && t - hudT < 180) return; hudT = t; SEL = SEL.filter(u => u.n > 0 && u.st !== "gone"); cardUi(); warn(); feed(); TIP.ui(); map();
    const p = B.balance(), a = p[B.you], b = p[1 - B.you], k = a / Math.max(1, a + b); $("balA").style.width = k * 100 + "%"; $("clock").textContent = deploying() ? "Set out your army" : mmss(Math.max(0, B.cfg.limit - B.t)); $("pauseB").textContent = paused ? "▶" : "⏸"; $("speedB").textContent = (speed < 1 ? "½" : speed) + "×"; $("startB").hidden = !deploying(); $("pausedTag").hidden = !paused || deploying(); $("pauseB").hidden = $("speedB").hidden = deploying();
    const us = sel(), panel = $("panel"); panel.classList.toggle("open", SEL.length > 0); document.body.classList.toggle("chosen", SEL.length > 0); if (!SEL.length) return;
    const narrow = COARSE && vw < 900;
    for (const [id, , , , who] of BTN) { let show = us.some(who) && !(id === "multi" && !COARSE) && !(deploying() && !["draw", "line", "column", "multi", "stake", "array"].includes(id)) && !(id === "stake" && !deploying()); const p2 = P2.has(id); if (narrow && !deploying()) { if (id !== "more" && p2 !== page2 && !(id === "multi")) show = false; } else if (id === "more") show = false; BE[id].hidden = !show; }
    const u = us[0] || SEL[0], lab = (id, s, on, dis) => { const e = BE[id]; if (e._s !== s) { e._s = s; e.children[1].textContent = s; } e.classList.toggle("on", !!on); e.disabled = !!dis; };
    const f = us.find(q => q.T.range); if (f) lab("fire", !f.fire ? "Holding" : f.ranksFire && f.cls === "inf" ? "By ranks" : "At will", !f.fire); lab("volley", "Volley", us.some(q => q.volley > 0), !us.some(q => q.cls === "inf" && !q.moving && !q.mel && !B.noAmmo(q))); lab("charge", MODE === "charge" ? "Pick enemy" : "Charge", MODE === "charge" || us.some(q => q.chg)); lab("run", "Run", us.length && us.every(q => q.run)); lab("draw", "Draw line", MODE === "draw"); lab("multi", "Add more", multi); for (const q of ["line", "column", "square"]) lab(q, q[0].toUpperCase() + q.slice(1), us.length && us.filter(v => v.cls !== "gun" && v.type !== "staff").every(v => v.form === q)); const cd = Math.min(99, ...us.filter(q => q.type !== "staff").map(q => q.cd.steady || 0)); lab("steady", cd > 0 && cd < 99 ? Math.ceil(cd) + "s" : "Steady", false, cd > 0); const g = us.find(q => q.type === "staff"); if (g) lab("rally", (g.cd.rally || 0) > 0 ? Math.ceil(g.cd.rally) + "s" : "Rally", false, (g.cd.rally || 0) > 0); const gn = us.find(q => q.cls === "gun"); if (gn) lab("ammo", { auto: "Any shot", shot: "Roundshot", shell: "Shells", can: "Canister" }[gn.ammoK], gn.ammoK !== "auto"); lab("more", page2 ? "Back" : "More", page2); lab("guard", "Guard", us.length && us.every(q => q.guard)); const lo = us.filter(q => q.T.loose); lab("skirm", "Skirmish", lo.length && lo.every(q => q.skirm)); lab("mount", us.some(q => q.type === "drfoot") ? "Mount" : "Dismount", us.some(q => q.type === "drfoot"), !us.some(q => (q.cd.saddle || 0) <= 0 && !q.mel)); lab("ride", ride ? "Leave" : "Ride along", !!ride); lab("wedge", "Wedge", us.some(q => q.form === "wedge")); lab("stake", "Stakes", us.some(q => B.stakes.some(z => z.u === q))); if (g) lab("inspire", (g.cd.inspire || 0) > 0 ? Math.ceil(g.cd.inspire) + "s" : "Inspire", false, (g.cd.inspire || 0) > 0);
    $("info").innerHTML = SEL.length > 1 ? "<b>" + SEL.length + " regiments</b><span>" + fmt(SEL.reduce((s, q) => s + q.n, 0)) + " men</span>" : card(u);
  }
  function card(u) {
    const why = (u.why || []).slice().sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 2).map(w => '<i class="' + (w[0] < 0 ? "dn" : "up") + '">' + (w[0] < 0 ? "▼" : "▲") + " " + esc(w[1]) + "</i>").join("");
    const am = u.cls === "gun" ? Math.max(0, Math.round(u.ammo)) + " rounds" : u.T.range ? (B.phase === "deploy" ? u.T.ammo : Math.round(u.ammoLeft / Math.max(1, u.n))) + " shots each" : "";
    return "<b>" + esc(u.name) + "</b><span>" + u.T.label + "</span><span>" + u.n + " men</span><span style=color:" + moraleCol(u) + ">" + B.moraleWord(u) + "</span><span>" + B.fatWord(u) + "</span>" + (am ? "<span>" + am + "</span>" : "") + (u.kills ? "<span>" + u.kills + (u.kills === 1 ? " hit" : " hits") + "</span>" : "") + (u.exp ? '<span class="xp">' + "▲".repeat(Math.min(5, u.exp)) + "</span>" : "") + (u.house ? "<span>In a house</span>" : u.boat ? "<span>In boats</span>" : u.cover > 0.1 ? "<span>In cover</span>" : "") + (u.wall ? "<span>Battering the wall: " + Math.max(0, Math.round(u.wall.hp)) + "% left</span>" : "") + why;
  }

  // ---------- mini-map ----------
  const mp = $("map"), mg = mp.getContext("2d"), MWd = 240, MH = Math.round(240 * FD.d / FD.w); mp.width = MWd; mp.height = MH; const flip = () => B.you ? -1 : 1, toMap = (x, z) => [MWd / 2 + x / FD.w * MWd * flip(), MH / 2 + z / FD.d * MH * flip()];
  function map() {
    mg.save(); if (flip() < 0) { mg.translate(MWd, MH); mg.rotate(PI); } const q = W.map.width / (2 * W.EXT); mg.drawImage(W.map, (W.EXT - FD.w / 2) * q, (W.EXT - FD.d / 2) * q, FD.w * q, FD.d * q, 0, 0, MWd, MH); mg.restore();
    for (const z of FD.zones) if (z.k === "wood") { const [x, y] = toMap(z.x, z.z); mg.fillStyle = "rgba(24,52,22,.6)"; mg.beginPath(); mg.ellipse(x, y, z.r * (z.sx || 1) / FD.w * MWd, z.r * (z.sz || 1) / FD.d * MH, 0, 0, 7); mg.fill(); }
    for (const b of FD.blocks) { const [x, y] = toMap(b.x, b.z); mg.fillStyle = "#c9bfa8"; mg.fillRect(x - 2, y - 1.5, 4, 3); }
    if (B.solid.length) { mg.lineWidth = 3; for (const w of B.solid) { const a = toMap(w.x0, w.z0), b = toMap(w.x1, w.z1); mg.strokeStyle = w.down ? "rgba(255,120,80,.9)" : "#d9d0bb"; mg.setLineDash(w.down ? [2, 3] : []); mg.beginPath(); mg.moveTo(...a); mg.lineTo(...b); mg.stroke(); } mg.setLineDash([]); } if (FD.sea) { const a = toMap(-FD.w / 2, FD.sea.z), b = toMap(FD.w / 2, FD.d / 2); mg.fillStyle = "rgba(70,110,135,.85)"; mg.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); }
    for (const u of B.units) { if (!u.seen) continue; const [x, y] = toMap(u.pos[0], u.pos[1]), s = SEL.includes(u), w = Math.max(6, B.width(u) / FD.w * MWd); mg.save(); mg.translate(x, y); mg.rotate(-u.h + (flip() < 0 ? PI : 0)); mg.fillStyle = u.st === "rout" ? "#fff" : TEAM[u.side]; mg.strokeStyle = s ? "#ffe28a" : "rgba(0,0,0,.65)"; mg.lineWidth = s ? 3 : 1.4; if (u.type === "staff" || u.cls === "gun") { mg.beginPath(); mg.arc(0, 0, 4, 0, 7); mg.stroke(); mg.fill(); } else { mg.strokeRect(-w / 2, -3, w, 6); mg.fillRect(-w / 2, -3, w, 6); } mg.restore(); }
    const [cx, cy] = toMap(cam.x, cam.z), a = -cam.yaw + PI + (flip() < 0 ? PI : 0), r = 10 + cam.dist * 0.16; mg.save(); mg.translate(cx, cy); mg.rotate(a); mg.strokeStyle = "rgba(255,255,255,.95)"; mg.lineWidth = 2; mg.beginPath(); mg.moveTo(-r * 0.35, r * 0.6); mg.lineTo(-r, -r * 0.7); mg.lineTo(r, -r * 0.7); mg.lineTo(r * 0.35, r * 0.6); mg.closePath(); mg.stroke(); mg.restore();
  }
  function mapTo(e) { const r = mp.getBoundingClientRect(); goal.x = ((e.clientX - r.left) / r.width - 0.5) * FD.w * flip(); goal.z = ((e.clientY - r.top) / r.height - 0.5) * FD.d * flip(); } mp.addEventListener("pointerdown", e => { e.preventDefault(); mp.setPointerCapture(e.pointerId); mapTo(e); }); mp.addEventListener("pointermove", e => { if (e.buttons) mapTo(e); });

  // ---------- drawn over the picture: banners, arrows, the selection box ----------
  const ov = $("over"), og = ov.getContext("2d"); let vw = 1, vh = 1, pr = 1, TAGS = [];
  function tags() {
    og.setTransform(pr, 0, 0, pr, 0, 0); og.clearRect(0, 0, vw, vh); TAGS = []; if (!live) return; const list = [], now = performance.now();
    for (const u of B.units) { if (!u.seen || u.n <= 0) continue; const y = W.H(u.pos[0], u.pos[1]), p = W.screen(u.pos[0], y + (u.house ? 9 : u.cls === "cav" ? 5.4 : 4.6), u.pos[1]); if (!p || p[0] < -20 || p[0] > vw + 20 || p[1] < -10 || p[1] > vh) continue; list.push({ u, x: p[0], y: p[1], d: p[2] }); }
    og.lineWidth = 2; for (const u of SEL) { const o = u.order; if (!o || !u.seen) continue; const t = o.k === "atk" ? o.t.pos : [o.x, o.z], a = W.screen(u.pos[0], W.H(u.pos[0], u.pos[1]) + 0.5, u.pos[1]), b = W.screen(t[0], W.H(t[0], t[1]) + 0.5, t[1]); if (!a || !b) continue; og.strokeStyle = o.k === "atk" ? "rgba(255,90,72,.85)" : "rgba(246,240,200,.6)"; og.setLineDash([7, 6]); og.lineDashOffset = -now / 40; og.beginPath(); og.moveTo(a[0], a[1]); og.lineTo(b[0], b[1]); og.stroke(); } og.setLineDash([]);
    list.sort((a, b) => b.d - a.d); const base = clamp(30 - cam.dist * 0.035, 20, 28) * (vw < 600 ? 0.94 : 1);
    for (const t of list) { const u = t.u, on = SEL.includes(u), s = on ? base * 1.15 : base, w = s, h = s * 1.12, x = t.x, y = t.y - h / 2 - 6, rout = u.st === "rout", wav = !rout && u.morale < 16 && now % 700 < 350, m = mine(u); og.globalAlpha = rout ? 0.75 : 1; og.strokeStyle = "rgba(20,14,10,.75)"; og.lineWidth = 1.5; og.beginPath(); og.moveTo(x, y + h / 2); og.lineTo(x, y + h / 2 + 7); og.stroke();
      og.beginPath(); if (m) og.roundRect ? og.roundRect(x - w / 2, y - h / 2, w, h, 4) : og.rect(x - w / 2, y - h / 2, w, h); else { og.moveTo(x - w / 2, y - h / 2); og.lineTo(x + w / 2, y - h / 2); og.lineTo(x + w / 2, y + h * 0.28); og.lineTo(x, y + h * 0.56); og.lineTo(x - w / 2, y + h * 0.28); og.closePath(); }
      og.fillStyle = rout ? "#f4f0e6" : wav ? "#ff8a3c" : TEAM[u.side]; og.fill(); og.lineWidth = on ? 3 : 1.6; og.strokeStyle = on ? "#ffe28a" : now - (u._hit || 0) < 700 ? "#ff5a48" : "rgba(255,255,255,.8)"; og.stroke(); glyph(og, kindOf(u), x, y - h * 0.09, s * 0.62, rout ? "#555" : "#fff");
      if (!rout) { const bw = w - 6, by = m ? y + h / 2 - 5.5 : y + h * 0.16; og.fillStyle = "rgba(0,0,0,.5)"; og.fillRect(x - bw / 2, by, bw, 3); og.fillStyle = moraleCol(u); og.fillRect(x - bw / 2, by, bw * clamp(u.morale / Math.max(30, B.baseMorale(u)), 0.04, 1), 3); }
      if (u.mel > 0 || (u.cls === "inf" && B.t - u.fired < 1)) { og.font = "12px sans-serif"; og.textAlign = "center"; og.fillText(u.mel > 0 ? "⚔️" : "🔥", x + w / 2, y - h / 2 + 3); }
      if (on && u.buff.steady > 0) { og.font = "12px sans-serif"; og.fillText("🥁", x - w / 2, y - h / 2 + 3); } og.globalAlpha = 1; TAGS.push({ u, x, y, r: Math.max(w, h) / 2 }); }
    if (G && G.box) { og.strokeStyle = "#ffe28a"; og.fillStyle = "rgba(255,226,138,.14)"; og.lineWidth = 1.5; og.fillRect(G.x0, G.y0, G.x - G.x0, G.y - G.y0); og.strokeRect(G.x0, G.y0, G.x - G.x0, G.y - G.y0); }
    if (G && G.arrow && G.to) { const a = W.screen(G.from.x, W.H(G.from.x, G.from.z) + 0.6, G.from.z), b = W.screen(G.to.x, W.H(G.to.x, G.to.z) + 0.6, G.to.z); if (a && b) { const an = Math.atan2(b[1] - a[1], b[0] - a[0]); og.strokeStyle = og.fillStyle = "#ffe28a"; og.lineWidth = 5; og.lineCap = "round"; og.beginPath(); og.moveTo(a[0], a[1]); og.lineTo(b[0] - Math.cos(an) * 12, b[1] - Math.sin(an) * 12); og.stroke(); og.beginPath(); og.moveTo(b[0], b[1]); og.lineTo(b[0] - Math.cos(an - 0.45) * 20, b[1] - Math.sin(an - 0.45) * 20); og.lineTo(b[0] - Math.cos(an + 0.45) * 20, b[1] - Math.sin(an + 0.45) * 20); og.closePath(); og.fill(); } }
  }
  function marks() {
    if (!live) { W.marks([], [], []); W.fansOff(0); return; } const a = [], f = [], g = []; for (const u of SEL) if (u.st === "ok") for (const m of u.men) if (m.up) a.push(m.x, m.z, 0, u.cls === "cav" ? 2 : 1);
    const tg = new Set(); if (hoverT) tg.add(hoverT); for (const u of SEL) { if (u.order && u.order.k === "atk") tg.add(u.order.t); } for (const u of tg) if (u.n > 0 && u.seen) for (const m of u.men) if (m.up) f.push(m.x, m.z, 0, u.cls === "cav" ? 2 : 1);
    const put = p => { const s = B.preview(p.u, p.x, p.z, p.h, p.files || p.u.files); for (let i = 0; i < s.length; i += 2) g.push(s[i], s[i + 1], p.h, p.u.cls === "cav" ? 1.6 : 1); }; if (G && G.plan) G.plan.forEach(put); else for (const u of SEL) { const o = u.order; if (o && o.k === "move" && !o.turn) put({ u, x: o.x, z: o.z, h: o.h != null ? o.h : u.h, files: o.files }); }
    W.marks(a, f, g); let n = 0; for (const u of SEL) if (n < 6 && u.T.range && u.st === "ok" && u.form !== "square") { const p = G && G.plan && G.plan.find(q => q.u === u), hw = (u._d || B.dims(u)).hw, r = u.cls === "gun" ? MB.CAN_RANGE : u.T.range; if (p) W.fan(n++, p.x, p.z, p.h, p.files ? (p.files - 1) * u.T.sp / 2 : hw, r); else W.fan(n++, u.x, u.z, u.h, hw, r, u.tgt ? 0xff9a5a : 0xffe28a); } W.fansOff(n);
  }

  // ---------- fingers and mouse ----------
  const PT = new Map(); let two = null, lastTap = { t: 0, x: 0, y: 0 }, hold = 0;
  function at(x, y, touch) { // which regiment is under this spot
    let b = null, bd = touch ? 26 : 17; for (const t of TAGS) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; b = t.u; } } if (b) return b; const g = W.ground(x, y); if (!g) return null; const slack = (touch ? 1.6 : 0.8) + g.t * (touch ? 0.02 : 0.008); let bb = null, q = slack; for (const u of B.units) { if (!u.seen || u.n <= 0) continue; const d = u.st === "ok" && !u.mel ? B.distTo(u, g.x, g.z) : Math.max(0, Math.hypot(u.pos[0] - g.x, u.pos[1] - g.z) - 6); if (d < q) { q = d; bb = u; } } return bb;
  }
  const houseAt = p => B.blocks.find(b => { const dx = p.x - b.x, dz = p.z - b.z, c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0); return Math.abs(dx * c - dz * s) < b.w / 2 + 1 && Math.abs(dx * s + dz * c) < b.d / 2 + 1; }), segD = (w, p) => { const dx = w.x1 - w.x0, dz = w.z1 - w.z0, k = clamp(((p.x - w.x0) * dx + (p.z - w.z0) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(w.x0 + dx * k - p.x, w.z0 + dz * k - p.z); };
  const px = () => cam.dist * 2 * Math.tan(W.camera.fov * PI / 360) / vh;
  function pan(dx, dy) { rideOff(); const k = px(), s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), f = dy * k / Math.max(0.32, Math.sin(cam.pitch)), r = -dx * k; goal.x += s * f - c * r; goal.z += c * f + s * r; cam.x += s * f - c * r; cam.z += c * f + s * r; TIP.did("look"); }
  const spot = e => { const r = ov.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function drag() { // what the finger or mouse is drawing right now
    if (!G) return; const us = sel(); if (G.lineOn) { const b = W.ground(G.x, G.y); if (b && G.from && us.length) { G.to = b; G.plan = Math.hypot(b.x - G.from.x, b.z - G.from.z) > 5 ? planLine(us, G.from, b) : plan(us, G.from.x, G.from.z, mean(us).h); } }
    else if (G.arrow) { const b = W.ground(G.x, G.y); if (b && us.length) { G.to = b; const d = Math.hypot(b.x - G.from.x, b.z - G.from.z); G.hit = null; const t = at(G.x, G.y, true); if (t && !mine(t) && !deploying()) { G.hit = t; hoverT = t; G.plan = null; } else { hoverT = null; G.plan = d > 4 ? plan(us, b.x, b.z, Math.atan2(b.x - G.from.x, b.z - G.from.z)) : null; } } }
  }
  ov.addEventListener("pointerdown", e => {
    if (!live || over) return; e.preventDefault(); try { ov.setPointerCapture(e.pointerId); } catch (_) {} S0.audio(); const [x, y] = spot(e), touch = e.pointerType !== "mouse"; PT.set(e.pointerId, { x, y });
    if (PT.size === 2) { const [a, b] = [...PT.values()]; two = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, turn: 0 }; clearTimeout(hold); G = null; hoverT = null; return; } if (PT.size > 2) return;
    G = { id: e.pointerId, x0: x, y0: y, x, y, t: performance.now(), touch, btn: e.button, moved: false, add: e.shiftKey || e.ctrlKey || e.metaKey, alt: e.altKey };
    if (e.button === 1) { G.turn = true; return; } if (touch) { if (MODE === "draw" && sel().length) { G.lineArm = true; return; } const u = at(x, y, true); if (u && mine(u) && SEL.includes(u) && ok(u)) { G.arm = u; return; } if (sel().length) hold = setTimeout(() => { if (G && !G.moved) { G.lineArm = true; G.held = true; if (navigator.vibrate) navigator.vibrate(12); say("Drag to draw their line."); } }, 420); }
    else if (e.button === 2) G.lineArm = sel().length > 0; else if (MODE === "draw" && sel().length) G.lineArm = true;
  });
  ov.addEventListener("pointermove", e => {
    const [x, y] = spot(e), p = PT.get(e.pointerId); if (!p) { if (live && e.pointerType === "mouse") { const u = at(x, y); hoverT = u && !mine(u) ? u : null; ov.style.cursor = hoverT && SEL.length ? "crosshair" : u ? "pointer" : MODE === "draw" ? "cell" : "default"; } return; } const dx = x - p.x, dy = y - p.y; p.x = x; p.y = y;
    if (PT.size === 2 && two) { const [a, b] = [...PT.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; goal.dist = clamp(goal.dist * two.d / Math.max(20, d), 12, 330); const t = angd(an, two.a); two.turn += t; if (Math.abs(two.turn) > 0.12) { goal.yaw += t; cam.yaw += t; } pan(mx - two.x, my - two.y); two.d = d; two.a = an; two.x = mx; two.y = my; return; }
    if (!G || G.id !== e.pointerId) return; G.x = x; G.y = y; if (!G.moved && Math.hypot(x - G.x0, y - G.y0) > (G.touch ? 11 : 5)) { G.moved = true; clearTimeout(hold); if (G.lineArm) { G.lineOn = true; G.from = W.ground(G.x0, G.y0); } else if (G.arm) { G.arrow = true; const m = mean(sel()); G.from = { x: m.x, z: m.z }; } else if (!G.touch && G.btn === 0) G.box = true; else if (!G.turn && G.touch) G.pan = true; }
    if (G.turn) { goal.yaw -= dx * 0.005; goal.tilt = clamp(goal.tilt + dy * 0.004, -0.5, 0.6); } else if (G.pan) pan(dx, dy); else if (G.lineOn || G.arrow) drag();
  });
  function up(e) {
    PT.delete(e.pointerId); clearTimeout(hold); if (two) { if (PT.size < 2) two = null; G = null; return; } if (!G || G.id !== e.pointerId) return; const g = G; if (e.type === "pointercancel") { G = null; hoverT = null; return; }
    if (g.lineOn || g.arrow) { G.x = g.x; drag(); if (g.hit) strike(g.hit, false, false, e.shiftKey); else if (g.plan) send(g.plan, false, e.shiftKey); if (g.lineOn && g.plan) TIP.did("line"); MODE = ""; G = null; hoverT = null; hud(true); return; } G = null;
    if (g.box) { const [a, b, c, d] = [Math.min(g.x0, g.x), Math.max(g.x0, g.x), Math.min(g.y0, g.y), Math.max(g.y0, g.y)], inBox = (x, y) => x > a && x < b && y > c && y < d, got = B.units.filter(u => { if (!mine(u) || !ok(u) || !u.vis) return false; const t = TAGS.find(q => q.u === u); if (t && inBox(t.x, t.y)) return true; let n = 0, k = 0; for (let i = 0; i < u.men.length; i += 5) { const m = u.men[i]; if (!m.up) continue; const p = W.screen(m.x, W.H(m.x, m.z) + 0.8, m.z); k++; if (p && inBox(p[0], p[1])) n++; } return n > 0 && n >= k * 0.3; }); if (got.length || !g.add) SEL = g.add ? [...new Set([...SEL, ...got])] : got; hud(true); return; }
    if (g.moved || g.turn) return; if (g.held && g.touch) { MODE = "draw"; hud(true); return; } // a long press without a drag leaves the pencil on
    const now = performance.now(), dbl = now - lastTap.t < 360 && Math.hypot(lastTap.x - g.x, lastTap.y - g.y) < 24; lastTap = { t: now, x: g.x, y: g.y }; const u = at(g.x, g.y, g.touch), us = sel(), command = g.touch || g.btn === 2 || MODE === "charge";
    if (u && mine(u) && g.btn !== 2) { if (dbl && !multi) { SEL = TAGS.filter(t => mine(t.u) && ok(t.u) && kindOf(t.u) === kindOf(u)).map(t => t.u); hud(true); } else pick(u, g.add || multi); return; }
    if (u && !mine(u)) { if (command && us.length) { strike(u, MODE === "charge" || dbl || g.alt, MODE === "charge" || dbl, e.shiftKey); MODE = ""; } else say(u.name + ": " + u.T.label.toLowerCase() + ", " + u.n + " men, " + B.moraleWord(u).toLowerCase() + "."); hud(true); return; }
    if (command && us.length) { const p = W.ground(g.x, g.y), hs = p && houseAt(p), foot = us.filter(q => q.cls === "inf"), gn = us.filter(q => q.cls === "gun"), wl = p && gn.length && !deploying() && B.solid.find(w => !w.down && w.side !== B.you && segD(w, p) < 7);
      if (wl) { let n = 0; for (const q of gn) if (B.orders.batter(q, wl)) n++; if (n) { say("Guns will knock down that stretch of wall."); S0.sfx.good(); hud(true); return; } }
      if (hs && foot.length && MODE !== "charge") { let q = foot.slice().sort((a, b) => Math.hypot(a.x - hs.x, a.z - hs.z) - Math.hypot(b.x - hs.x, b.z - hs.z))[0]; if (B.orders.garrison(q, hs, dbl)) { S0.sfx.click(); if (!deploying()) say(q.short + " are making for the house."); hud(true); return; } }
      if (p && MODE !== "charge") { const m = mean(us); if (dbl && !deploying()) { for (const q of us) { q.run = true; if (q.order) q.order.run = true; } once("march", 6000, () => S0.say(P.fr[B.you] ? "Pas de charge!" : "At the double!", { fr: P.fr[B.you], cut: false })); } else send(plan(us, p.x, p.z, deploying() ? m.h : facing(p.x, p.z, m)), false, e.shiftKey); } MODE = ""; hud(true); return; }
    if (g.btn === 0 && !g.add) { SEL = []; MODE = ""; hud(true); }
  }
  ov.addEventListener("pointerup", up); ov.addEventListener("pointercancel", up); ov.addEventListener("contextmenu", e => e.preventDefault()); stage.addEventListener("wheel", e => { if (!live) return; e.preventDefault(); if (e.target.closest && e.target.closest("#cards")) { $("cards").scrollLeft += e.deltaY; return; } goal.dist *= Math.exp(clamp(e.deltaY, -120, 120) * 0.0016); TIP.did("look"); }, { passive: false });
  for (const k of ["gesturestart", "gesturechange"]) document.addEventListener(k, e => { if (live) e.preventDefault(); }); stage.addEventListener("touchmove", e => { if (live && !(e.target.closest && e.target.closest("#cards"))) e.preventDefault(); }, { passive: false });
  const KEY = {}, GROUPS = {};
  document.addEventListener("keydown", e => {
    if (!live || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName) || document.querySelector(".ov:not([hidden])")) { if (e.key === "Escape" && live && !$("pauseOv").hidden) resume(); return; } const k = e.key.toLowerCase(); KEY[k] = true;
    if (/^[1-9]$/.test(k)) { if (e.ctrlKey || e.metaKey) { GROUPS[k] = SEL.slice(); e.preventDefault(); say("Group " + k + " set."); } else if (GROUPS[k]) { SEL = GROUPS[k].filter(u => B.units.includes(u) && ok(u)); hud(true); } return; } if (e.repeat) return; if ((e.ctrlKey || e.metaKey) && k === "a") { e.preventDefault(); DO.all(); return; } if (e.ctrlKey || e.metaKey) return;
    if (k === " ") { e.preventDefault(); deploying() ? begin() : (paused = !paused); hud(true); return; } if (k === "escape") { SEL.length || MODE ? (SEL = [], MODE = "") : pauseMenu(); hud(true); return; } if (k === "+" || k === "=") { speed = Math.min(4, speed * 2); hud(true); return; } if (k === "-") { speed = Math.max(0.5, speed / 2); hud(true); return; }
    const b = BTN.find(q => q[3].toLowerCase() === k); if (b && k && SEL.length && !BE[b[0]].hidden && !BE[b[0]].disabled) { DO[b[0]](); hud(true); }
  }); document.addEventListener("keyup", e => { KEY[e.key.toLowerCase()] = false; }); window.addEventListener("blur", () => { for (const k in KEY) KEY[k] = false; });
  function keys(dt) { const v = 620 * dt, x = (KEY.a || KEY.arrowleft ? 1 : 0) - (KEY.d || KEY.arrowright ? 1 : 0), y = (KEY.w || KEY.arrowup ? 1 : 0) - (KEY.s || KEY.arrowdown ? 1 : 0); if (x || y) pan(x * v, y * v); if (KEY.q) goal.yaw += 1.6 * dt; if (KEY.e) goal.yaw -= 1.6 * dt; }

  // ---------- a first battle, step by step ----------
  const FIRST = [
    ["deploy", "look", COARSE ? "Drag the ground to look around. Pinch to zoom, twist two fingers to turn." : "W A S D to move the view, Q and E to turn, wheel to zoom."],
    ["deploy", () => SEL.length, COARSE ? "Tap a regiment, its flag or its card to choose it." : "Click a regiment to choose it, or drag a box round several."],
    ["deploy", "move", COARSE ? "Tap the ground to place it. To set its width, use Draw line and drag a finger." : "Right-click to place it. Right-drag to draw out its line."],
    ["deploy", () => !deploying(), "Happy with your army? Press START BATTLE."],
    ["battle", "attack", COARSE ? "Choose regiments, then tap an enemy to attack it. Double-tap to charge." : "Choose regiments, then right-click an enemy to attack. Double right-click to charge."],
    ["battle", () => B.units.some(u => u.st === "rout"), "Watch the coloured bars: that is morale. Hit a regiment from the side or behind and it breaks far sooner."],
    ["battle", () => B.t > 150, "Hold your fire, let them come close, then press VOLLEY. Charge when their bar is red."],
    ["battle", () => B.t > 175, "Choose your general and press INSPIRE near the fighting, or RALLY to call runaways back."],
    ["battle", () => B.t > 200, "Infantry in a line can't stop horsemen from the side. Form SQUARE, then back to LINE for muskets."]
  ];
  const TIP = { i: 0, done: {}, since: 0, reset() { TIP.i = T.battles > 1 ? 99 : 0; TIP.done = {}; TIP.since = performance.now(); }, did(k) { TIP.done[k] = 1; }, ui() { const el = $("tip"); for (;;) { const s = FIRST[TIP.i]; if (!s) { el.hidden = true; return; } const old = performance.now() - TIP.since; if (s[0] === "deploy" && !deploying()) { TIP.i++; continue; } if (s[0] === "battle" && deploying()) { el.hidden = true; return; } const hit = typeof s[1] === "function" ? s[1]() : TIP.done[s[1]]; if (old > 1800 && hit || old > 40000) { TIP.i++; TIP.since = performance.now(); continue; } el.hidden = false; if (el._t !== s[2]) { el._t = s[2]; $("tipT").textContent = s[2]; } return; } } };
  $("tipX").onclick = () => { TIP.i = 99; TIP.ui(); };

  // ---------- menus ----------
  const OVS = ["pauseOv", "endOv", "upOv", "howOv"]; let backTo = null; function hideAll() { for (const o of OVS) $(o).hidden = true; } function show(id) { hideAll(); $(id).hidden = false; $(id).scrollTop = 0; }
  function pauseMenu() { if (!live) return; paused = true; hud(true); $("muteT").textContent = S.mute ? "Sound is off" : "Sound is on"; show("pauseOv"); S0.pause(true); } function resume() { hideAll(); paused = false; S0.pause(false); hud(true); }
  const FLD = () => T.side;
  function showMenu() {
    hideAll(); $("coins").textContent = fmt(S.coins); $("best").textContent = fmt(T.best); $("wins").textContent = fmt(T.wins[0] + T.wins[1]);
    $("sidePick").innerHTML = ""; for (const i of [0, 1]) { const b = document.createElement("button"); b.className = "pick" + (T.side === i ? " on" : ""); b.style.setProperty("--c", TEAM[i]); b.innerHTML = "<b>" + P.names[i] + "</b><small>" + P.lead[i] + "</small>"; b.onclick = () => { T.side = i; save(); showMenu(); }; $("sidePick").appendChild(b); } $("sideText").textContent = P.sideText[T.side];
    const seg = (el, O, k, extra) => { $(el).innerHTML = ""; for (const v in O) { const b = document.createElement("button"); b.className = "pick sm" + (String(T[k]) === v ? " on" : ""); b.innerHTML = "<b>" + O[v][0] + "</b><small>" + O[v][1] + (extra ? extra(v) : "") + "</small>"; b.onclick = () => { T[k] = k === "size" ? +v : v; save(); showMenu(); }; $(el).appendChild(b); } }; seg("levelPick", LEVEL, "level", v => { const s = T.stars[T.side + v] || 0; return '<em class="st">' + "★".repeat(s) + "☆".repeat(3 - s) + "</em>"; }); seg("sizePick", SIZES, "size", v => " · " + fmt(MF.FIELDS[P.id].army(+v).reduce((a, d) => { const t = MB.TYPES[d.type]; return a + (t.cls === "gun" ? (d.guns || 3) * MB.CREW : d.type === "staff" ? 7 : +v * t.size * (d.str || 1)); }, 0)) + " men");
  }
  function ups() { $("upCoins").textContent = fmt(S.coins); const el = $("upList"); el.innerHTML = ""; for (const u of UPS) { const l = T.up[u.id] || 0, max = l >= u.max, c = Math.round(u.cost * Math.pow(1.8, l)), r = document.createElement("div"); r.className = "row"; r.innerHTML = "<i>" + u.ic + "</i><div><b>" + u.name + "</b><small>" + u.desc + "</small><em>" + "●".repeat(l) + "○".repeat(u.max - l) + "</em></div>"; const b = document.createElement("button"); b.className = "btn small"; b.textContent = max ? "Full" : c + " s"; b.disabled = max || S.coins < c; b.onclick = () => { S.coins -= c; T.up[u.id] = l + 1; save(); ups(); S0.sfx.good(); }; r.appendChild(b); el.appendChild(r); } }
  // the way into the campaign and custom battles
  if (P.war && $("upB")) { const d = document.createElement("div"); d.className = "btnrow modes"; d.innerHTML = '<a class="btn war" href="musket-war.html?war=' + P.war[0] + '"><b>Campaign</b><small>' + esc(P.war[1]) + '</small></a><a class="btn cus" href="musket-field.html?from=' + P.id + '"><b>Custom battle</b><small>any ground, any army</small></a>'; $("goB").after(d); }
  const click = (id, f) => { const e = $(id); if (e) e.onclick = f; };
  click("goB", battle); click("startB", begin); click("pauseB", () => { paused = !paused; hud(true); }); click("speedB", () => { speed = speed >= 4 ? 0.5 : speed * 2; hud(true); }); click("menuB", pauseMenu); click("resumeB", resume); click("againB", battle); click("retryB", battle); click("quitB", () => { if (HOST) { withdraw(); return; } S0.pause(false); menu(); }); click("endMenuB", () => HOST ? P.onResult(outcome()) : menu());
  click("upB", () => { ups(); show("upOv"); }); click("upBack", showMenu); click("howB", () => { backTo = null; show("howOv"); }); click("howP", () => { backTo = "pauseOv"; show("howOv"); }); click("howBack", () => backTo ? show(backTo) : showMenu()); click("muteB", () => { S.mute = !S.mute; S0.mute(S.mute); save(); $("muteT").textContent = S.mute ? "Sound is off" : "Sound is on"; if (!S.mute) S0.ambience(FD.weather ? 2 : 1); });
  click("allB", DO.all); click("homeB", () => { const g = B.sides[B.you].gen; goal.yaw = homeYaw(); goal.tilt = 0; if (g && g.n > 0) goUnit(g); }); document.addEventListener("visibilitychange", () => { if (document.hidden && live && B.phase === "battle" && !B.result) { paused = true; hud(true); } });

  // ---------- the clock ----------
  function fit() { W.camera.clearViewOffset(); const r = stage.getBoundingClientRect(); vw = Math.max(2, r.width); vh = Math.max(2, r.height); pr = Math.min(2, root.devicePixelRatio || 1); W.resize(vw, vh); ov.width = vw * pr; ov.height = vh * pr; }
  if (root.ResizeObserver) new ResizeObserver(fit).observe(stage); else addEventListener("resize", fit);
  function events() { for (const e of B.events) { D.event(e); if (live) tell(e); } B.events.length = 0; }
  function advance(dt) { if (paused || (B.phase === "battle" && document.querySelector(".ov:not([hidden])") && live)) return 0; acc += dt * speed; let n = 0; while (acc >= DT && n < 9) { D.before(); B.step(DT); D.tick(); events(); acc -= DT; n++; } if (n >= 9) acc = 0; events(); return n; }
  let last = 0, pages = 0;
  function frame(now) {
    root.requestAnimationFrame(frame); const dt = clamp((now - last) / 1000, 0.001, 0.1); last = now; const cover = document.querySelector(".ov:not([hidden])"); if (!live) { if (cover || document.hidden || stage.getBoundingClientRect().bottom < 0 || (COARSE && ++pages % 2)) return; }
    tickFrame(dt); W.pace(dt);
  }
  function tickFrame(dt) {
    advance(dt); if (live) { keys(dt); if (B.result && !over) { endT += dt; if (endT > 4.5) { over = true; finish(); } } } else { demoYaw += dt * 0.045; goal.yaw = cam.yaw = demoYaw; let b = null, bs = -1e9; for (const u of B.units) if (u.n > 0 && u.st === "ok" && u.type !== "staff") { const q = (u.mel > 0 ? 60 : 0) - (B.t - u.fired) * 1.5 - Math.abs(u.pos[0]) * 0.1 + (u === demoU ? 25 : 0); if (q > bs) { bs = q; b = u; } } demoU = b; if (b) { goal.x += (b.pos[0] - goal.x) * Math.min(1, dt * 0.8); goal.z += (b.pos[1] - goal.z) * Math.min(1, dt * 0.8); } goal.dist = W.camera.aspect < 1.2 ? 62 : 56; if (B.result && B.t - B.result.t > 12) { build(true); B.start(); goal.tilt = -0.16; } }
    rideStep(dt); camStep(dt); const fx = paused ? 0 : dt * Math.min(2, speed); W.uT.value += fx; D.frame(clamp(acc / DT, 0, 1), fx); W.stepFx(fx); marks(); W.render(); tags(); hud();
  }
  if (HOST) { T.level = P.level; T.size = P.size || T.size; T.side = P.you; battle(); } else menu();
  root.requestAnimationFrame(t => { last = t; frame(t); });
  root.__musket = { get B() { return B; }, get SEL() { return SEL; }, set SEL(v) { SEL = v; }, get live() { return live; }, S, T, W, D: () => D, cam, goal, battle, begin, menu, outcome, withdraw, arrange, get ride() { return ride; }, hud, tick: tickFrame, sim(sec) { const n = Math.round(sec / DT); for (let i = 0; i < n; i++) { D.before(); B.step(DT); events(); } }, set paused(v) { paused = v; }, finish, DO, strike, plan, planLine, send };
}
root.MusketGame = { start };
})(window);
