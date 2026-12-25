/* The rules of the turn-based campaigns: towns, taxes, building, recruiting, research, generals, spies,
   sieges and the computer's moves. No page here, so it also runs in Node for testing.
   The wars themselves (maps, armies, events) are in musket-wars.js; the screen is musket-war.js. */
(function (root) {
"use strict";
const node = typeof require !== "undefined" && typeof module !== "undefined", MM = root.MusketMaps || (node ? require("./musket-maps.js") : null), MB = root.MusketBattle || (node ? require("./musket-battle.js") : null);
const { clamp, mulberry } = MB, MAX = 12, FIELD = 16;

// what a regiment is worth when a battle is settled without fighting it
const POW = { line: 10, guard: 14, gren: 12.5, high: 13, clan: 11.5, militia: 5.5, light: 8.5, skirm: 8, dragoon: 11.5, horse: 14, gun: 13, how: 13 };
const TAX = [["Low", 0.72, 10], ["Fair", 1, 0], ["High", 1.36, -17]]; // name, money, mood

const BUILD = {
  fort:     { name: "Walls", max: 3, cost: [220, 320, 440], turns: 3, text: ["Earthworks and felled trees", "A fort with ramparts", "A great fortress"], why: "Harder to storm, longer to starve out" },
  barracks: { name: "Barracks", max: 2, cost: [160, 260], turns: 2, text: ["Trains line and light infantry", "Trains guards, grenadiers and Highlanders"], why: "Better soldiers, faster refills" },
  stables:  { name: "Stables", max: 1, cost: [190], turns: 2, text: ["Trains cavalry and dragoons"], why: "Horsemen for the flanks" },
  foundry:  { name: "Foundry", max: 1, cost: [210], turns: 2, text: ["Casts cannon"], why: "Guns win sieges" },
  market:   { name: "Market", max: 2, cost: [180, 280], turns: 2, text: ["A quarter more money", "Half as much money again"], why: "Pays for itself in a few turns" },
  church:   { name: "Church", max: 1, cost: [120], turns: 1, text: ["People are happier"], why: "Stops riots" },
  hospital: { name: "Hospital", max: 1, cost: [150], turns: 2, text: ["Wounded men come back sooner"], why: "Rest an army here to refill it" }
};
const NEED = { militia: null, line: ["barracks", 1], clan: null, light: ["barracks", 1], skirm: null, guard: ["barracks", 2], gren: ["barracks", 2], high: ["barracks", 2], horse: ["stables", 1], dragoon: ["stables", 1], gun: ["foundry", 1], how: ["foundry", 1] };

const TECH = {
  ranks:   { b: 0, name: "Firing by ranks", text: "Unlocks the By ranks order: a steady roll of fire." },
  drill:   { b: 0, name: "Loading drill", text: "Your men load 8% faster." },
  aim:     { b: 0, name: "Aimed fire", text: "Your muskets hit 10% more often." },
  bayonet: { b: 0, name: "Bayonet drill", text: "12% stronger hand to hand." },
  pride:   { b: 0, name: "Regimental pride", text: "Every regiment keeps its nerve for longer." },
  stakes:  { b: 1, name: "Sharpened stakes", text: "Before a battle, plant stakes in front of three regiments to stop horses." },
  sap:     { b: 1, name: "Siege trenches", text: "Towns under siege give in sooner." },
  how:     { b: 1, name: "Howitzers", text: "Foundries can cast howitzers, whose shells fly over walls." },
  wedge:   { b: 1, name: "Cavalry wedge", text: "Unlocks the Wedge, which cuts through a line." },
  roads:   { b: 1, name: "Military roads", text: "Every army marches one town further each turn." },
  books:   { b: 2, name: "Honest accounts", text: "12% more money from every town." },
  surgeon: { b: 2, name: "Army surgeons", text: "More of your wounded return after a battle." },
  recruit: { b: 2, name: "Recruiting parties", text: "Regiments cost 15% less." },
  spies:   { b: 2, name: "Secret service", text: "Two agents each turn instead of one, and they fail less." },
  press:   { b: 2, name: "Newspapers", text: "People are happier in every town." }
};
const BRANCH = ["The drill square", "The engineers", "The ministry"], TKEYS = Object.keys(TECH);
const techBefore = k => { const l = TKEYS.filter(x => TECH[x].b === TECH[k].b), i = l.indexOf(k); return i ? l[i - 1] : null; };

const TRAIT = {
  bold: { name: "Bold", text: "Stronger charges", att: 0.1 }, careful: { name: "Careful", text: "Much stronger when defending", hold: 0.14 }, drill: { name: "Drillmaster", text: "Men load faster", reload: 0.06 },
  marks: { name: "Sharp-eyed", text: "Men shoot straighter", acc: 0.08 }, loved: { name: "Loved by the men", text: "Regiments keep their nerve", morale: 5 }, march: { name: "Fast marcher", text: "Moves one town further", mv: 1 },
  siege: { name: "Siege expert", text: "Towns give in sooner", siege: 1 }, supply: { name: "Good provider", text: "Regiments refill faster", fill: 0.08 }
};
const STAR = [0, 3, 8, 15, 24, 36], XP = [0, 2, 5, 9, 14, 20], level = (x, T) => { let i = 0; while (i < 5 && x >= T[i + 1]) i++; return i; };

function create(W, me, lv, seed) {
  const S = { v: 1, war: W.id, me, level: lv || "normal", turn: 0, seed: seed || 1, n: 0, uid: 1, R: {}, A: [], G: [], P: [], lean: {}, log: [], over: null, mission: null, stats: { won: 0, lost: 0, taken: 0 }, done: {} };
  for (const k in W.regions) { const r = W.regions[k], b = {}; (r.b || "").split(" ").filter(Boolean).forEach(q => { b[{ f: "fort", b: "barracks", s: "stables", g: "foundry", m: "market", c: "church", h: "hospital" }[q[0]]] = +q[1] || 1; }); S.R[k] = { o: r.own, home: r.home == null ? r.own : r.home, ord: r.own < 0 ? 60 : 66, b, build: null, q: [], gar: 1, siege: null, seen: 0, dmg: 0, held: 0 }; if (r.own < 0) S.lean[k] = r.lean || 0; } // lean: + towards side 0, - towards side 1
  for (const p of [0, 1]) S.P.push({ money: W.sides[p].money, tax: 1, tech: {}, res: null, agent: 1 });
  for (const g of W.generals) S.G.push({ id: g.id, side: g.side, name: g.name, xp: STAR[g.stars || 0], tr: g.traits.slice(), out: g.at ? 0 : 99, pick: 0 });
  const api = game(W, S); for (const g of W.generals) if (g.at) api.arrive(g.side, g.at, g.units, g.id); if (W.start) W.start(S, api);
  api.mission(); return S;
}

function game(W, S) {
  const me = S.me, R = () => { const r = mulberry((S.seed * 7919 + ++S.n * 104729) >>> 0); r(); return r(); }, rnd = (a, b) => a + R() * (b - a), reg = k => W.regions[k], foe = p => 1 - p;
  const LV = { easy: 0.78, normal: 1, hard: 1.22 }[S.level] || 1;
  const links = k => W.links.filter(l => l[0] === k || l[1] === k).map(l => ({ to: l[0] === k ? l[1] : l[0], type: l[2] || "land", only: l[3] ? l[3].only : null, as: l[3] && l[3].as && l[1] === k ? null : l[3] && l[3].as, title: l[3] && l[3].title }));
  const date = t => { const T = W.time, m = T.m - 1 + Math.floor((t * T.step) / 2), y = T.y + Math.floor(m / 12), M = m % 12; return { m: M, y, half: T.step % 2 ? (t * T.step) % 2 : -1 }; };
  const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const when = t => { const d = date(t == null ? S.turn : t); return (d.half === 0 ? "Early " : d.half === 1 ? "Late " : "") + MON[d.m] + " " + d.y; };
  const winter = t => [11, 0, 1].includes(date(t == null ? S.turn : t).m), season = () => { const m = date(S.turn).m; return m === 11 || m < 2 ? "winter" : m > 7 ? "autumn" : "may"; };
  const say = (txt, kind, at) => { S.log.unshift({ t: S.turn, txt, kind: kind || "", at }); if (S.log.length > 60) S.log.length = 60; };
  const army = id => S.A.find(a => a.id === id), gen = id => S.G.find(g => g.id === id), armiesAt = (k, p) => S.A.filter(a => a.at === k && (p == null || a.side === p)), stars = g => g ? level(g.xp, STAR) : 0, exp = u => level(u.xp || 0, XP), has = (p, t) => !!S.P[p].tech[t], tr = (a, k) => { const g = gen(a.gen); return g ? g.tr.reduce((s, t) => s + (TRAIT[t][k] || 0), 0) : 0; };
  const besieger = k => armiesAt(k).find(a => a.side !== S.R[k].o), fort = k => Math.max(0, (S.R[k].b.fort || 0) - S.R[k].dmg), men = a => a.units.reduce((s, u) => s + Math.round((MB.TYPES[u.t].cls === "gun" ? 90 : 600 * MB.TYPES[u.t].size) * u.str), 0);
  const mvMax = a => (winter() ? 1 : 2) + (has(a.side, "roads") ? 1 : 0) + tr(a, "mv"), towns = p => Object.keys(S.R).filter(k => S.R[k].o === p);
  const name = a => { const g = gen(a.gen); return g ? g.name + "'s army" : "The " + reg(a.at).n + " column"; };

  // ---------- money and mood ----------
  const cost = (p, t) => Math.round(MM.COST[t] * (W.cheap && W.cheap[t] ? W.cheap[t] : 1) * (has(p, "recruit") ? 0.85 : 1) / 5) * 5, upkeep = p => Math.round(S.A.filter(a => a.side === p).reduce((s, a) => s + a.units.reduce((q, u) => q + MM.COST[u.t] * 0.1, 0), 0));
  const income1 = k => { const r = S.R[k], p = r.o; if (p < 0 || besieger(k)) return 0; return Math.round(reg(k).inc * TAX[S.P[p].tax][1] * (1 + 0.25 * (r.b.market || 0)) * (has(p, "books") ? 1.12 : 1) * (r.ord < 35 ? 0.55 : 1) * (W.sides[p].pay || 1) * (p === me ? 1 : LV)); };
  const income = p => towns(p).reduce((s, k) => s + income1(k), 0) + Math.round((W.sides[p].grant || 0) * (p === me ? 1 : LV)), net = p => income(p) - upkeep(p);
  function mood(k) { const r = S.R[k], p = r.o; if (p < 0) return []; const troops = Math.min(16, armiesAt(k, p).reduce((s, a) => s + a.units.length, 0) * 2), L = [["Everyday life", 60], ["Taxes: " + TAX[S.P[p].tax][0].toLowerCase(), TAX[S.P[p].tax][2]], ["Your soldiers in town", troops], ["Church", r.b.church ? 14 : 0], ["Newspapers", has(p, "press") ? 9 : 0], ["Loyal to the other side", r.home === foe(p) ? -Math.max(0, 26 - r.held * 2) : r.home < 0 ? -Math.max(0, 14 - r.held * 2) : 0]]; return L.filter(l => l[1]); }
  const moodGoal = k => clamp(mood(k).reduce((s, l) => s + l[1], 0), 0, 100);
  function canBuild(k, b) { const r = S.R[k], d = BUILD[b], lv = r.b[b] || 0; if (W.noCav && b === "stables") return "None in this war"; if (lv >= d.max) return "Finished"; if (r.build) return "Busy building"; if (besieger(k)) return "Under siege"; if (S.P[r.o].money < d.cost[lv]) return "Costs " + d.cost[lv]; return ""; }
  function build(k, b) { if (canBuild(k, b)) return false; const r = S.R[k], d = BUILD[b]; S.P[r.o].money -= d.cost[r.b[b] || 0]; r.build = { k: b, t: d.turns }; return true; }
  const roster = (p, k) => (W.sides[p].roster).filter(t => !(t === "how" && !has(p, "how"))).filter(t => { const w = W.where && W.where[t]; return !w || w.includes(k); });
  const needs = t => W.need && t in W.need ? W.need[t] : NEED[t];
  function canRecruit(k, t) { const r = S.R[k], n = needs(t); if (r.o < 0) return "Not yours"; if (besieger(k)) return "Under siege"; if (r.home === foe(r.o) && r.held < 3 && t !== "militia") return "People here are not loyal yet"; if (n && (r.b[n[0]] || 0) < n[1]) return "Needs " + (n[1] > 1 ? "bigger " : "") + BUILD[n[0]].name.toLowerCase(); if (r.q.length >= 2 + (r.b.barracks || 0)) return "Already busy training"; if (S.P[r.o].money < cost(r.o, t)) return "Costs " + cost(r.o, t); return ""; }
  function recruit(k, t) { if (canRecruit(k, t)) return false; const p = S.R[k].o; S.P[p].money -= cost(p, t); S.R[k].q.push(t); return true; }

  // ---------- armies ----------
  const unit = (t, o) => Object.assign({ id: "u" + S.uid++, t, v: S.uid % 23, str: 1, xp: 0 }, o);
  function arrive(p, at, list, g) { // new regiments join whoever is there
    const us = list.map(q => typeof q === "string" ? unit(q) : Array.isArray(q) ? unit(q[0], { name: q[1], xp: XP[q[2] || 0], str: q[3] || 1, f: q[4] || undefined }) : q); let a = g ? null : armiesAt(at, p).find(x => x.units.length < MAX); if (g && gen(g)) gen(g).out = 0;
    while (us.length || g) { if (!a) { a = { id: "a" + S.uid++, side: p, at, gen: g || null, units: [], mv: 0 }; g = null; a.mv = mvMax(a); S.A.push(a); } while (us.length && a.units.length < MAX) a.units.push(us.shift()); if (us.length) a = null; else break; } return a;
  }
  function merge(a, b, ids) { for (const u of a.units.slice()) if ((!ids || ids.includes(u.id)) && b.units.length < MAX) { a.units.splice(a.units.indexOf(u), 1); b.units.push(u); b.mv = Math.min(b.mv, a.mv); } if (!b.gen && a.gen && !a.units.length) { b.gen = a.gen; a.gen = null; } tidy(); }
  function split(a, ids) { const u = a.units.filter(q => ids.includes(q.id)); if (!u.length || u.length === a.units.length) return null; a.units = a.units.filter(q => !ids.includes(q.id)); const b = { id: "a" + S.uid++, side: a.side, at: a.at, gen: null, units: u, mv: a.mv }; S.A.push(b); return b; }
  function tidy() { for (const a of S.A) if (!a.units.length) { const g = gen(a.gen); a.gen = null; if (g && !g.out) { const o = armiesAt(a.at, a.side).find(x => x !== a && !x.gen && x.units.length); if (o) o.gen = g.id; else g.out = 1; } } S.A = S.A.filter(a => a.units.length); }
  const idle = p => S.G.filter(g => g.side === p && !g.out && !S.A.some(a => a.gen === g.id));
  function give(a, id) { const o = S.A.find(x => x.gen === id); if (o) o.gen = a.gen; a.gen = id; }
  const open = l => !(winter() && W.ice && l.type !== "land");
  function reach(a) { // every town this army can get to: { town: {cost, from, link} }
    const out = {}; if (a.mv <= 0) return out; let q = [[a.at, 0]]; const seen = { [a.at]: 0 }, p = a.side, held = besieger(a.at) && S.R[a.at].o === p; while (q.length) { const [k, c] = q.shift(); for (const l of links(k)) { if (l.only != null && l.only !== p || !open(l)) continue; const d = c + 1; if (d > a.mv || (seen[l.to] != null && seen[l.to] <= d)) continue; const o = S.R[l.to].o; if (o < 0 && reg(l.to).talk) continue; seen[l.to] = d; out[l.to] = { cost: d, from: k, link: l }; if (o === p && !besieger(l.to) && !held) q.push([l.to, d]); } if (held) break; } return out;
  }
  const hidden = k => { if (S.R[k].o === me || S.R[k].seen > 0 || armiesAt(k, me).length) return false; return !links(k).some(l => armiesAt(l.to, me).length || S.R[l.to].o === me && (S.R[l.to].b.fort || 0) > 0); }; // out of sight of your towns and armies
  const TYPE0 = p => p < 0 ? "militia" : W.sides[p].militia || "militia";
  function garrison(k) { // townsfolk with muskets, and real soldiers behind real walls
    const r = S.R[k], F = r.b.fort || 0, n = r.o < 0 ? 2 + (reg(k).guard || 0) : 2 + F * 2, nm = reg(k).n, kind = i => i < 2 ? TYPE0(r.o) : i === 3 || i === 7 ? "gun" : "line";
    return Array.from({ length: n }, (_, i) => ({ id: "g" + k + i, t: kind(i), v: i + k.length, str: Math.max(0.15, 0.85 * r.gar), xp: 0, name: nm + (kind(i) === "gun" ? " guns" : i ? " " + (i + 1) : " garrison") }));
  }

  /* A fight waiting to happen. side 0 of the battle is always the attacker.
     { reg, att:[armies], def:[armies], gar, kind, title, relief } */
  function fightAt(a, k, how) {
    const r = S.R[k], p = a.side, sea = how && how.link && how.link.type === "sea"; if (r.o === p) { const b = besieger(k); if (!b) return null; const inside = armiesAt(k, p).filter(x => x !== a); return { reg: k, att: [a.id].concat(inside.map(x => x.id)), def: armiesAt(k, b.side).map(x => x.id), kind: reg(k).g, relief: true, title: reg(k).relief, from: how ? how.from : a.at }; }
    const others = armiesAt(k, p).filter(x => x !== a).map(x => x.id), def = r.o < 0 ? [] : armiesAt(k, r.o).map(x => x.id), F = fort(k), as = how && how.link && how.link.as;
    return { reg: k, att: [a.id].concat(others), def, gar: true, kind: as || (sea && F < 2 ? "landing" : F >= 2 ? "siege" : F === 1 ? "entrench" : reg(k).g), sea, title: def.length && how && how.link ? how.link.title : undefined, from: how ? how.from : a.at };
  }
  const sideOf = (f, s) => { const ids = s ? f.def : f.att, L = ids.map(army).filter(Boolean); let u = L.flatMap(a => a.units); if (s && f.gar) u = garrison(f.reg).concat(u); u = u.slice(0, 40).sort((x, y) => POW[y.t] * y.str - POW[x.t] * x.str).slice(0, FIELD); const lead = L.filter(a => a.gen).sort((x, y) => stars(gen(y.gen)) - stars(gen(x.gen)))[0]; return { L, u, lead, p: L.length ? L[0].side : S.R[f.reg].o }; };
  const HOLD = { field: 1.04, village: 1.18, hills: 1.16, forest: 1.1, moor: 1.02, entrench: 1.36, siege: 1.6, landing: 1.4 };
  function power(f, s) {
    const q = sideOf(f, s), p = q.p; let n = 0; for (const u of q.u) { let w = POW[u.t]; if (f.kind === "siege") w *= u.t === "how" ? 2 : u.t === "gun" ? 1.7 : (u.t === "horse" || u.t === "dragoon") ? 0.45 : 1; if (f.kind === "forest") w *= u.t === "skirm" || u.t === "light" ? 1.5 : (u.t === "horse" || u.t === "dragoon") ? 0.5 : 1; if (f.kind === "moor" && u.t === "clan") w *= 1.1; n += w * u.str * (1 + 0.07 * exp(u)); }
    if (p >= 0) for (const t of ["drill", "aim", "bayonet", "pride", "ranks"]) if (has(p, t)) n *= 1.045; if (q.lead) n *= (1 + 0.06 * stars(gen(q.lead.gen))) * (1 + tr(q.lead, "att") + tr(q.lead, "reload") + tr(q.lead, "acc") + tr(q.lead, "morale") * 0.012 + (s ? tr(q.lead, "hold") : 0));
    if (s) n *= HOLD[f.kind] * (f.gar && f.kind === "siege" ? 1.1 : 1); return Math.max(0.5, n);
  }
  const odds = f => { const a = power(f, 0), d = power(f, 1); return a / (a + d); };
  function auto(f) { // settle it on paper, giving back the same shape as a fought battle
    const o = odds(f), win = o + (R() - 0.5) * 0.15 > 0.5 ? 0 : 1, k = win ? (1 - o) / Math.max(0.05, o) : o / Math.max(0.05, 1 - o), wl = clamp(0.36 / Math.pow(Math.max(1, k), 1.15), 0.04, 0.42), ll = clamp(0.42 + 0.12 * Math.min(2.5, k), 0.4, 0.8), U = {}; const kills = [0, 0];
    for (const s of [0, 1]) for (const u of sideOf(f, s).u) { const n0 = Math.round(60 * MB.TYPES[u.t].size || 12) * u.str, l = clamp((s === win ? wl : ll) * rnd(0.6, 1.4), 0, 0.97); U[s + ":" + u.id] = { n: n0 * (1 - l), n0, kills: 0, ran: s !== win }; kills[1 - s] += n0 * l; }
    for (const s of [0, 1]) { const l = sideOf(f, s).u; for (const u of l) U[s + ":" + u.id].kills = kills[s] / l.length * rnd(0.5, 1.5); } return { winner: win, units: U, genDown: [win === 1 && R() < 0.16, win === 0 && R() < 0.16], stars: 0, auto: true };
  }
  function spec(f) { // the same fight as a 3D battlefield
    const A = [sideOf(f, 0), sideOf(f, 1)], you = A[0].p === me ? 0 : 1, rg = reg(f.reg), w = R(), wx = winter() ? (w < 0.4 ? "snow" : "clear") : w < 0.12 ? "fog" : w < 0.3 ? "rain" : "clear", my = A[you], B = lead => { const p = lead.p, h = k => has(p, k) ? 1 : 0; return { reload: 0.08 * h("drill") + (lead.lead ? tr(lead.lead, "reload") : 0), acc: 0.1 * h("aim") + (lead.lead ? tr(lead.lead, "acc") : 0), morale: 6 * h("pride") + (lead.lead ? tr(lead.lead, "morale") : 0) + (lead.lead && lead === A[1] ? tr(lead.lead, "hold") * 40 : 0), att: 0.12 * h("bayonet") + (lead.lead ? tr(lead.lead, "att") : 0), speed: 0, men: 0, steady: 0 }; };
    const side = (q, s) => { const P = W.sides[q.p < 0 ? 1 - me : q.p], g = q.lead && gen(q.lead.gen); return { faction: rg.fac && q.p < 0 ? rg.fac : P.faction, label: q.p < 0 ? rg.n : P.name, general: g ? g.name : q.p < 0 ? "The governor" : "The colonel", stars: g ? stars(g) : 0, boost: B(q), stakes: s && q.p === 1 - me && has(q.p, "stakes") ? 2 : 0, units: q.u.map(u => ({ id: u.id, type: u.t, v: u.v, name: u.name, str: u.str, exp: exp(u), faction: u.f })) }; };
    
    return { title: f.title || (f.relief ? "The relief of " + rg.n : f.kind === "siege" ? "The storming of " + rg.n : f.kind === "landing" ? "The landing at " + rg.n : "The battle of " + rg.n), kind: f.kind, theme: winter() ? "winter" : f.kind === "moor" ? "moor" : season(), weather: wx, seed: (S.seed + S.turn * 131 + f.reg.length * 17 + S.n) % 1e6, timber: W.timber, you, level: S.level, size: S.size || 60, sides: [side(A[0], 0), side(A[1], 1)], boost: B(my), stakes: has(me, "stakes") ? 3 : 0, lock: { ranks: !has(me, "ranks"), wedge: !has(me, "wedge"), stakes: !has(me, "stakes") } };
  }
  function flee(a, from) { // beaten armies fall back to a friendly town, or are lost
    const L = links(a.at).filter(l => l.to !== from && S.R[l.to].o === a.side && !besieger(l.to) && (l.only == null || l.only === a.side)), b = L.sort((x, y) => armiesAt(y.to, a.side).length - armiesAt(x.to, a.side).length || reg(y.to).inc - reg(x.to).inc)[0]; if (b) { a.at = b.to; a.mv = 0; return true; } for (const u of a.units) if (R() < 0.35) { const h = towns(a.side)[0]; if (h && u.str > 0.2) arrive(a.side, W.sides[a.side].cap && S.R[W.sides[a.side].cap].o === a.side ? W.sides[a.side].cap : h, [Object.assign(u, { str: u.str * 0.5 })]); } a.units = []; const g = gen(a.gen); if (g) { g.out = 3; a.gen = null; say(g.name + "'s army is scattered. The general slips away.", a.side === me ? "bad" : "good", a.at); } return false;
  }
  function settle(f, res) { // write the result of a battle back onto the map
    const Q = [sideOf(f, 0), sideOf(f, 1)], win = res.winner, lose = 1 - win, r = S.R[f.reg], news = { reg: f.reg, win: Q[win].p === me, mine: Q[0].p === me || Q[1].p === me, lost: [0, 0], xp: [], star: [], taken: false, out: [], gone: [] };
    for (const s of [0, 1]) { const back = (s === win ? 0.45 : 0.25) + (Q[s].p >= 0 && has(Q[s].p, "surgeon") ? 0.15 : 0), cap = Q[s].p; let garN = 0, garK = 0;
      for (const u of Q[s].u) { const o = res.units[s + ":" + u.id]; if (!o) continue; const left = clamp(o.n / Math.max(1, o.n0), 0, 1), men0 = (MB.TYPES[u.t].cls === "gun" ? 90 : 600 * MB.TYPES[u.t].size) * u.str; news.lost[s] += Math.round(men0 * (1 - left)); if (u.id[0] === "g") { garN++; garK += left; continue; } const e0 = exp(u); u.str = u.str * (left + (1 - left) * back); u.xp = (u.xp || 0) + clamp(o.kills / 14, 0, 5) + (s === win ? 1 : 0.4); if (left < 0.1) u.str = 0; if (cap === me && exp(u) > e0 && u.str > 0.1) news.xp.push(u); if (u.str <= 0.1 && cap === me) news.gone.push(u); }
      if (garN) r.gar = s === win ? clamp(r.gar * garK / garN, 0.2, 1) : 0.2;
      for (const a of Q[s].L) { a.units = a.units.filter(u => u.str > 0.1); const g = gen(a.gen); if (g) { const s0 = stars(g), lead = a === Q[s].lead; g.xp += lead ? (s === win ? 2 + clamp((s ? odds(f) : 1 - odds(f)) * 4, 0, 3) : 0.6) : 0.5; if (stars(g) > s0) { g.pick = (g.pick || 0) + 1; if (g.side === me) news.star.push(g.id); else pickTrait(g, choices(g)[0]); } if (lead && res.genDown[s]) { g.out = 2; a.gen = null; news.out.push(g.name); } } a.mv = 0; } }
    tidy(); const nm = reg(f.reg).n;
    if (news.mine) { S.stats[news.win ? "won" : "lost"]++; }
    if (f.relief) { if (win === 0) { Q[1].L.forEach(a => { if (a.units.length) flee(a, f.from); }); Q[0].L.forEach(a => { a.at = f.reg; }); } }
    else if (win === 0) { Q[1].L.forEach(a => { if (a.units.length) flee(a, f.from); }); tidy(); for (const a of Q[0].L) a.at = f.reg; take(f.reg, Q[0].p); news.taken = true; }
    else for (const a of Q[0].L) if (a.at === f.reg && f.from && f.from !== f.reg) a.at = f.from; else if (a.at === f.reg && a.units.length && S.R[f.reg].o !== a.side) flee(a, null);
    tidy(); say((Q[win].p < 0 ? nm : W.sides[Q[win].p].name) + (win === 0 ? (f.relief ? " break the siege of " + nm : " take " + nm) : " hold the field at " + nm) + ".", news.mine ? (news.win ? "good" : "bad") : "", f.reg); return news;
  }
  function take(k, p) { const r = S.R[k]; r.o = p; r.held = 0; r.siege = null; r.dmg = Math.min(r.b.fort || 0, 1); r.gar = 0.5; r.q = []; r.build = null; r.ord = r.home === p ? 70 : 40; if (p === me) S.stats.taken++; const gold = Math.round(reg(k).inc * 1.2); S.P[p].money += gold; return gold; }
  const choices = g => { const l = Object.keys(TRAIT).filter(t => !g.tr.includes(t)), i = (g.id.length * 7 + Math.floor(g.xp) * 3) % l.length; return [l[i], l[(i + 3) % l.length]]; };
  function pickTrait(g, t) { if (!t || g.tr.includes(t)) return; g.tr.push(t); g.pick = Math.max(0, (g.pick || 0) - 1); }

  /* Order an army to a town. Gives back { moved }, or { fight } if someone is in the way. */
  function order(a, k) { const q = reach(a)[k]; if (!q) return null; const o = S.R[k].o; if (o === a.side && !besieger(k)) { a.at = k; a.mv -= q.cost; return { moved: true }; } const f = fightAt(a, k, q); f.cost = q.cost; return { fight: f }; }
  function besiege(a, k) { a.at = k; a.mv = 0; const r = S.R[k]; if (!r.siege) r.siege = { t: 0 }; say(W.sides[a.side].name + " lay siege to " + reg(k).n + ".", a.side === me ? "" : "bad", k); }
  const siegeTurns = k => { const b = besieger(k), F = fort(k); return Math.max(1, 1 + F * 2 - (b && has(b.side, "sap") ? 1 : 0) - (b ? tr(b, "siege") : 0)); };

  // ---------- agents ----------
  const agentCost = { scout: 25, wreck: 60, stir: 60, envoy: 50 }, agentsMax = p => has(p, "spies") ? 2 : 1;
  function agent(p, job, k) {
    const P = S.P[p]; if (P.agent <= 0 || P.money < agentCost[job]) return null; P.agent--; P.money -= agentCost[job]; const r = S.R[k], ok = R() < (job === "scout" ? 0.97 : 0.62) + (has(p, "spies") ? 0.18 : 0), nm = reg(k).n;
    if (job === "envoy") { const add = Math.round(rnd(18, 38)) + (has(p, "spies") ? 8 : 0); S.lean[k] = clamp(S.lean[k] + (p ? -add : add), -100, 100); if (Math.abs(S.lean[k]) >= 100) { join(k, S.lean[k] > 0 ? 0 : 1); return { ok: true, txt: nm + " joins your side!" }; } return { ok: true, txt: "The people of " + nm + " listen. Friendship is now " + Math.max(0, p ? -S.lean[k] : S.lean[k]) + " of 100." }; }
    if (!ok) { if (p !== me) say("An enemy agent was caught in " + nm + ".", "good", k); return { ok: false, txt: "Your agent was spotted in " + nm + " and had to run." }; }
    if (job === "scout") { r.seen = 3; return { ok: true, txt: "Your scout is watching " + nm + "." }; }
    if (job === "wreck") { if (fort(k) > 0) { r.dmg++; if (p !== me) say("Enemy agents blew up part of the walls at " + nm + ".", "bad", k); return { ok: true, txt: "Boom! The walls of " + nm + " are weaker until they are mended." }; } r.build = null; r.q = []; if (p !== me) say("Enemy agents wrecked the workshops at " + nm + ".", "bad", k); return { ok: true, txt: "Work in " + nm + " has stopped." }; }
    r.ord = Math.max(0, r.ord - 24); if (p !== me) say("Strangers are stirring up trouble in " + nm + ".", "bad", k); return { ok: true, txt: "Angry crowds fill the streets of " + nm + "." };
  }
  function join(k, p) { const r = S.R[k]; r.o = p; r.home = p; r.held = 9; r.ord = 75; delete S.lean[k]; say(reg(k).n + " joins " + W.sides[p].the + ".", p === me ? "good" : "bad", k); if (reg(k).gives) arrive(p, k, reg(k).gives); }

  // ---------- jobs from the government ----------
  function mission() { const T = Object.keys(S.R).filter(k => S.R[k].o === foe(me) && links(k).some(l => S.R[l.to].o === me)); if (!T.length) { S.mission = null; return; } const k = T[Math.floor(R() * T.length)]; S.mission = { k, end: S.turn + 6, pay: 150 + reg(k).inc * 3 }; }

  // ---------- the turn ----------
  function newTurn() { // after both sides have moved
    S.turn++; const W0 = winter();
    for (const g of S.G) if (g.out > 0 && g.out < 90) { g.out--; if (!g.out && g.side === me) say(g.name + " is fit to command again.", "good"); }
    for (const p of [0, 1]) { const P = S.P[p]; P.money += net(p); P.agent = agentsMax(p); if (P.res && --P.res.t <= 0) { P.tech[P.res.k] = 1; if (p === me) say("New idea finished: " + TECH[P.res.k].name + ".", "good"); P.res = null; }
      if (P.money < 0) { const L = S.A.filter(a => a.side === p && a.units.length > 1); if (L.length && P.money < -60) { const a = L[Math.floor(R() * L.length)], u = a.units.reduce((m, q) => POW[q.t] * q.str < POW[m.t] * m.str ? q : m); a.units.splice(a.units.indexOf(u), 1); if (p === me) say("No money for wages: a regiment has gone home.", "bad", a.at); P.money = Math.max(P.money, -120); } } }
    for (const k in S.R) { const r = S.R[k], b = besieger(k), p = r.o; if (r.seen > 0) r.seen--; r.held++;
      if (b) { if (!r.siege) r.siege = { t: 0 }; r.siege.t++; r.gar = Math.max(0.2, r.gar - 0.2); for (const a of armiesAt(k, p)) for (const u of a.units) u.str = Math.max(0.12, u.str - 0.07); if (r.siege.t >= siegeTurns(k)) { for (const a of armiesAt(k, p)) { a.units = []; const g = gen(a.gen); if (g) { g.out = 3; a.gen = null; } } tidy(); say(reg(k).n + " has run out of food and opens its gates to " + W.sides[b.side].the + ".", b.side === me ? "good" : "bad", k); take(k, b.side); } continue; }
      r.siege = null; if (p < 0) { r.gar = Math.min(1, r.gar + 0.2); continue; } r.gar = Math.min(r.home === foe(p) && r.held < 8 ? 0.8 : 1, r.gar + 0.25); if (r.dmg && r.held > 2 && R() < 0.5) r.dmg--;
      if (r.build && --r.build.t <= 0) { r.b[r.build.k] = (r.b[r.build.k] || 0) + 1; if (p === me) say(BUILD[r.build.k].name + " finished in " + reg(k).n + ".", "good", k); r.build = null; }
      if (r.q.length) { const n = 1 + (r.b.barracks > 1 ? 1 : 0), us = r.q.splice(0, n); arrive(p, k, us); if (p === me) say(us.length > 1 ? "Two new regiments are ready in " + reg(k).n + "." : "A new regiment is ready in " + reg(k).n + ".", "good", k); }
      const g = moodGoal(k); r.ord += clamp(g - r.ord, -9, 7); if (r.ord < 24 && !armiesAt(k, p).some(a => a.units.length > 2) && R() < 0.4) { const to = r.home === p ? foe(p) : r.home; say("The people of " + reg(k).n + " rise up and throw out the garrison!", p === me ? "bad" : "good", k); r.o = to < 0 ? -1 : to; if (to < 0) S.lean[k] = 0; r.ord = 60; r.gar = 0.6; r.held = 0; r.q = []; r.build = null; armiesAt(k, p).forEach(a => flee(a)); tidy(); } else if (r.ord < 32 && p === me) say("People in " + reg(k).n + " are close to rioting. Lower taxes or bring soldiers.", "bad", k); }
    for (const a of S.A) { a.mv = mvMax(a); const r = S.R[a.at], own = r.o === a.side, sieged = own && besieger(a.at); for (const u of a.units) { if (own && !sieged && u.str < 1) { const q = Math.min(1 - u.str, 0.1 + (r.b.barracks ? 0.07 : 0) + (r.b.hospital ? 0.12 : 0) + tr(a, "fill")), c = q * MM.COST[u.t] * 0.55; if (S.P[a.side].money > c) { u.str += q; S.P[a.side].money -= c; u.xp = Math.max(0, (u.xp || 0) * (1 - q * 0.35)); } } else if (!own && W0) u.str = Math.max(0.12, u.str - 0.05); } } for (const P of S.P) P.money = Math.round(P.money);
    for (const g of idle(foe(me))) { const a = S.A.filter(x => x.side === g.side && !x.gen).sort((x, y) => y.units.length - x.units.length)[0]; if (a) a.gen = g.id; }
    const news = []; for (const [i, e] of (W.events || []).entries()) if (!S.done[i] && S.turn >= e.t && (!e.if || e.if(S, api))) { S.done[i] = 1; if (e.go) e.go(S, api); if (e.side == null || e.side === me || e.all) news.push({ title: e.title, text: e.text, kind: "history" }); if (e.log !== false) say(e.title + ".", "history"); }
    if (S.mission) { if (S.R[S.mission.k].o === me) { S.P[me].money += S.mission.pay; news.push({ title: "Job done", text: "You took " + reg(S.mission.k).n + " as the government asked. £" + S.mission.pay + " has been sent to your war chest." }); mission(); } else if (S.turn > S.mission.end) { S.mission = null; } } else if (S.turn % 4 === 0) { mission(); if (S.mission) news.push({ title: "A job from the government", text: "Take " + reg(S.mission.k).n + " by " + when(S.mission.end).toLowerCase().replace(/^./, c => c.toUpperCase()).replace(/(early|late) (.)/i, (m, a, b) => a + " " + b.toUpperCase()) + " and £" + S.mission.pay + " is yours." }); }
    if (S.turn % 5 === 3 && !S.over) { const D = DILEMMA[Math.floor(R() * DILEMMA.length)]; S.ask = DILEMMA.indexOf(D); } check(); return news;
  }
  const holds = (p, L, n) => L.filter(k => S.R[k].o === p).length >= (n || L.length);
  function check() { if (S.over) return; for (const p of [0, 1]) { if (holds(p, W.goals[p].need, W.goals[p].n)) { S.over = { win: p, why: "goal" }; return; } if (!towns(p).length || (!S.A.some(a => a.side === p) && towns(p).length < 2)) { S.over = { win: foe(p), why: "wiped" }; return; } } if (S.turn >= W.time.turns) S.over = { win: holds(W.late.side, W.late.need, W.late.n) ? W.late.side : foe(W.late.side), why: "time" }; }
  const score = () => { const win = S.over && S.over.win === me, L = { easy: 1, normal: 1.5, hard: 2 }[S.level]; return Math.round(((win ? 2000 + (W.time.turns - S.turn) * 90 : 0) + towns(me).length * 60 + S.stats.won * 120 + S.stats.taken * 80) * L); };

  // ---------- the computer's turn: a generator that stops at each battle and is handed the result ----------
  function* think(p) {
    const P = S.P[p], L = towns(p), front = k => links(k).some(l => S.R[l.to].o === foe(p)), dist = to => { const d = { }; let q = to.slice(); q.forEach(k => d[k] = 0); while (q.length) { const k = q.shift(); for (const l of links(k)) if (d[l.to] == null && (l.only == null || l.only === p) && !(S.R[l.to].o < 0 && reg(l.to).talk)) { d[l.to] = d[k] + 1; q.push(l.to); } } return d; };
    const low = L.filter(k => S.R[k].ord < 38).length; P.tax = low > 1 ? 0 : P.money < 60 && !low ? 2 : 1;
    if (!P.res) { const o = TKEYS.filter(t => !P.tech[t] && (!techBefore(t) || P.tech[techBefore(t)]) && !(W.noCav && t === "wedge")); if (o.length) study(p, o[Math.floor(R() * o.length)]); }
    // agents: friendship first, then trouble
    const nk = Object.keys(S.lean).filter(k => S.R[k].o < 0).sort((a, b) => (p ? S.lean[a] - S.lean[b] : S.lean[b] - S.lean[a]))[0]; while (P.agent > 0 && P.money > 140 && R() < 0.75 * LV) { if (nk && S.R[nk].o < 0) agent(p, "envoy", nk); else { const t = towns(foe(p)).filter(k => links(k).some(l => S.R[l.to].o === p)); if (!t.length) break; const k = t[Math.floor(R() * t.length)]; agent(p, R() < 0.5 ? "stir" : "wreck", k); } }
    // spend
    const goal = W.goals[p].need, keep = W.late.side === p ? W.late.need : W.goals[foe(p)].need; const want = clamp(income(p) * 0.62, 60, 900); let guard0 = 0;
    const spots = L.filter(k => !besieger(k)).sort((a, b) => (S.R[b].b.barracks || 0) - (S.R[a].b.barracks || 0) + (front(b) ? 0.6 : 0) - (front(a) ? 0.6 : 0));
    while (guard0++ < 14 && P.money > 70) { const pend = L.reduce((s, k) => s + S.R[k].q.reduce((q, t) => q + MM.COST[t] * 0.1, 0), 0); if (upkeep(p) + pend < want) { let done = false; const mine = S.A.filter(a => a.side === p).flatMap(a => a.units), guns = mine.filter(u => u.t === "gun" || u.t === "how").length; for (const k of spots) { const o = roster(p, k).filter(t => !canRecruit(k, t)); if (!o.length) continue; o.sort((a, b) => (POW[b] / cost(p, b) * (b === "gun" && guns > mine.length * 0.2 ? 0.3 : 1) + R() * 0.05) - (POW[a] / cost(p, a) * (a === "gun" && guns > mine.length * 0.2 ? 0.3 : 1) + R() * 0.05)); const pickT = R() < 0.7 ? o[0] : o[Math.floor(R() * o.length)]; done = recruit(k, pickT); if (done) break; } if (!done) break; } else if (P.money > 260) { const cand = []; for (const k of L) for (const b in BUILD) if (!canBuild(k, b)) cand.push([k, b, (b === "market" ? reg(k).inc / 30 : b === "barracks" ? reg(k).inc / 40 : b === "fort" ? (front(k) && keep.includes(k) ? 2 : 0.3) : b === "church" ? (S.R[k].ord < 50 ? 2 : 0.1) : b === "hospital" ? (front(k) ? 1.1 : 0.1) : 0.7) + R() * 0.8]); if (!cand.length) break; cand.sort((a, b) => b[2] - a[2]); build(cand[0][0], cand[0][1]); } else break; }
    // move
    for (const a of S.A.filter(x => x.side === p).sort((x, y) => y.units.length - x.units.length)) {
      const calm = S.turn < (W.sides[p].wait || 0); let hops = 0; while (S.A.includes(a) && a.mv > 0 && hops++ < 4 && !S.over) {
        const here = S.R[a.at]; for (const o of armiesAt(a.at, p)) if (o !== a && o.units.length + a.units.length <= MAX && !(o.gen && a.gen)) { if (o.gen && !a.gen) { const g = o.gen; o.gen = null; a.gen = g; } merge(o, a); }
        if (here.o !== p) { const f = fightAt(a, a.at, null), o = odds(f); if (o > 0.6 || (o > 0.53 && here.siege && here.siege.t > 1)) { a.mv = 0; yield* clash(f); } else if (o < 0.3) { flee(a, null); tidy(); } a.mv = 0; break; }
        if (besieger(a.at)) { const f = { reg: a.at, att: armiesAt(a.at, p).map(x => x.id), def: armiesAt(a.at, foe(p)).map(x => x.id), kind: reg(a.at).g, relief: true, from: a.at }; if (odds(f) > 0.5) yield* clash(f); else a.mv = 0; break; }
        const avg = a.units.reduce((s, u) => s + u.str, 0) / a.units.length, RR = reach(a), prize = goal.filter(k => S.R[k].o !== p), way = dist(prize), near0 = links(a.at).some(l => armiesAt(l.to, foe(p)).reduce((s, x) => s + x.units.length, 0) > 3); let best = null;
        const pin = (goal.includes(a.at) || keep.includes(a.at) || reg(a.at).star) && near0 && here.gar < 0.7 && armiesAt(a.at, p).length < 2; // a town just taken needs holding
        for (const k in RR) { const o = S.R[k].o; if (o === p && !besieger(k)) continue; if (calm && o !== p) continue; const f = fightAt(a, k, RR[k]), od = odds(f), val = (reg(k).inc / 40 + (goal.includes(k) ? 2.4 : 0) + (way[k] != null && way[a.at] != null && way[k] < way[a.at] ? 1 : 0) + (S.R[k].home === p ? 0.8 : 0) + (o === p ? 2.2 : 0)) * (o < 0 ? 0.45 : 1); if (od > 0.57) { const s = val * (od - 0.42) * 6 - RR[k].cost * 0.1; if (!best || s > best.s) best = { s, k, f }; } else if (f.kind === "siege" && avg > 0.55) { const g = Object.assign({}, f, { kind: "field" }); if (odds(g) > 0.6) { const s = val * 0.8 * (odds(g) - 0.4) * 4; if (!best || s > best.s) best = { s, k, siege: true }; } } }
        if (pin && best && !goal.includes(best.k)) break;
        if (best && best.s > 0.45 + (1 - LV) + (avg < 0.6 ? 0.8 : 0)) { if (best.siege) { besiege(a, best.k); break; } yield* clash(best.f); break; }
        // stand between the enemy and the towns that matter, or march to the front
        const near = k => armiesAt(k, foe(p)).length || links(k).some(l => armiesAt(l.to, foe(p)).reduce((s, x) => s + x.units.length, 0) > 3), risk = keep.filter(k => S.R[k].o === p && near(k) && armiesAt(k, p).reduce((s, x) => s + x.units.length, 0) < 5); const aim = avg < 0.55 ? L.filter(k => !front(k) || S.R[k].b.hospital) : risk.length ? risk : Object.keys(S.R).filter(k => S.R[k].o === foe(p) && goal.includes(k) || S.R[k].o === foe(p) && !prize.length); if (pin || !aim.length) break; const d = dist(aim), h = d[a.at]; if (h == null || (h <= 1 && !risk.length) || h === 0) break;
        const go = Object.keys(RR).filter(k => S.R[k].o === p && !besieger(k) && d[k] != null && d[k] < h).sort((x, y) => d[x] - d[y] || RR[x].cost - RR[y].cost)[0]; if (!go || (a.units.length < 3 && front(go) && !armiesAt(go, p).length)) break; order(a, go);
      }
    }
  }
  function* clash(f) { const D = sideOf(f, 1), mineIn = sideOf(f, 0).p === me || D.p === me; let res; if (mineIn) res = yield f; else res = auto(f); if (res === "retreat") { for (const a of D.L) flee(a, f.from); tidy(); const A = f.att.map(army).filter(Boolean); if (f.relief) A.forEach(a => { a.at = f.reg; a.mv = 0; }); else if (A.length) { const g2 = { reg: f.reg, att: f.att, def: [], gar: f.gar, kind: f.kind, from: f.from }; if (odds(g2) > 0.55) settle(g2, auto(g2)); } return true; } if (res && res.done) return res.winner === 0; settle(f, res); return res.winner === 0; }
  function study(p, k) { const P = S.P[p], c = techCost(p); if (P.res || P.tech[k] || (techBefore(k) && !P.tech[techBefore(k)]) || P.money < c) return false; P.money -= c; P.res = { k, t: 2 }; return true; }
  const techCost = p => 60 + 12 * Object.keys(S.P[p].tech).length;
  const api = { W, S, me, foe, reg, links, date, when, winter, season, say, army, gen, armiesAt, stars, exp, has, tr, besieger, fort, men, mvMax, towns, name, cost, upkeep, income, income1, net, mood, moodGoal, canBuild, build, roster, canRecruit, recruit, arrive, merge, split, tidy, idle, give, reach, hidden, garrison, fightAt, sideOf, power, odds, auto, spec, settle, take, choices, pickTrait, order, besiege, siegeTurns, agent, agentCost, agentsMax, join, mission, newTurn, check, score, think, study, techCost, flee, unit, holds, R };
  return api;
}

// small choices that land on the general's desk
const DILEMMA = [
  { title: "Boots", text: "Half the army is marching in worn-out shoes.", a: ["Buy new boots", "£120. Every regiment gains strength.", (S, g) => { S.P[g.me].money -= 120; S.A.filter(a => a.side === g.me).forEach(a => a.units.forEach(u => { u.str = Math.min(1, u.str + 0.12); })); }], b: ["They will manage", "Free, but some men fall out on the road.", (S, g) => S.A.filter(a => a.side === g.me).forEach(a => a.units.forEach(u => { u.str = Math.max(0.2, u.str - 0.06); }))] },
  { title: "A rich merchant", text: "A merchant offers to lend you money, but the town will grumble about paying it back.", a: ["Take the loan", "£260 now. People everywhere are less happy.", (S, g) => { S.P[g.me].money += 260; g.towns(g.me).forEach(k => { S.R[k].ord -= 10; }); }], b: ["No, thank you", "People like an honest general.", (S, g) => g.towns(g.me).forEach(k => { S.R[k].ord = Math.min(100, S.R[k].ord + 5); })] },
  { title: "Volunteers", text: "Farm boys have walked for two days to join you. They have never held a musket.", a: ["Welcome them", "£40 for coats. A militia regiment joins.", (S, g) => { S.P[g.me].money -= 40; const a = S.A.filter(x => x.side === g.me).sort((x, y) => x.units.length - y.units.length)[0], k = a ? a.at : g.towns(g.me)[0]; if (k) g.arrive(g.me, k, [g.W.sides[g.me].militia || "militia"]); }], b: ["Send them home", "Their families are grateful.", (S, g) => g.towns(g.me).forEach(k => { S.R[k].ord = Math.min(100, S.R[k].ord + 7); })] },
  { title: "Harvest time", text: "The farms need hands to bring in the crops, and your soldiers are strong.", a: ["Lend a hand", "People are happier. Armies move less this turn.", (S, g) => { g.towns(g.me).forEach(k => { S.R[k].ord = Math.min(100, S.R[k].ord + 12); }); S.A.filter(a => a.side === g.me).forEach(a => { a.mv = Math.max(1, a.mv - 1); }); }], b: ["Buy the crops", "£70. Every regiment eats well.", (S, g) => { S.P[g.me].money -= 70; S.A.filter(a => a.side === g.me).forEach(a => a.units.forEach(u => { u.str = Math.min(1, u.str + 0.05); })); }] },
  { title: "Target practice", text: "A sergeant asks for extra powder so that the men can practise.", a: ["Give them the powder", "£90. Every regiment gains experience.", (S, g) => { S.P[g.me].money -= 90; S.A.filter(a => a.side === g.me).forEach(a => a.units.forEach(u => { u.xp = (u.xp || 0) + 1.5; })); }], b: ["Save it for the battle", "Free. Nothing changes.", () => {}] },
  { title: "A locked chest", text: "Your scouts find an enemy pay chest hidden in a barn.", a: ["Share it with the men", "£60 for you. The best army gains experience.", (S, g) => { S.P[g.me].money += 60; const a = S.A.filter(x => x.side === g.me).sort((x, y) => y.units.length - x.units.length)[0]; if (a) a.units.forEach(u => { u.xp = (u.xp || 0) + 2; }); }], b: ["Send it to the war chest", "£170.", (S, g) => { S.P[g.me].money += 170; }] }
];
const API = { create, game, BUILD, TECH, TKEYS, BRANCH, TRAIT, TAX, POW, MAX, XP, STAR, DILEMMA, techBefore, NEED };
if (node) module.exports = API; root.MusketCampaign = API;
})(typeof window !== "undefined" ? window : globalThis);
