/* Battlefields and armies made to order, for campaigns, custom battles and the Seven Years' War.
   MusketMaps.make(spec) turns a plain description into the same kind of field that musket-fields.js holds.

   spec: { kind, theme, weather, seed, title, you: 0 | 1, level, size, limit, stakes, night,
           sides: [ { faction, general, stars, boost, units: [{ id, type, name, short, str, exp, faction }] }, {...} ] }
   Side 0 is always the attacker and starts in the south. In a landing it starts in its boats. */
(function (root) {
"use strict";
const node = typeof require !== "undefined" && typeof module !== "undefined", MB = root.MusketBattle || (node ? require("./musket-battle.js") : null), MF = root.MusketFields || (node ? require("./musket-fields.js") : null);
const { clamp, mulberry } = MB, sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const RED = 0xb3202a, WHITE = 0xe4dfd0, BLUE = 0x24357a, BUFF = 0xd8c990, YEL = 0xd9bc42, GREY = 0x8d9299, TAN = 0xd9c9a0, SKIN = 0xd9a883;

/* Who fights for whom: coats, colours, and the regiments that were really there. */
const F = {
  british: { name: "British", col: "#b3202a", lang: "en", flag: "union", go: "Forward!", base: { coat: RED, face: BLUE, legs: 0xb3202a }, faces: [BLUE, YEL, 0xe8e2d0, 0x2e6a3a, BUFF, 0xd07a34, 0x2a2422],
    line: ["Royal Scots", "King's Own", "Old Buffs", "8th Foot", "Royal Fusiliers", "11th Foot", "13th Foot", "Royal Irish", "20th Foot", "Royal Welch", "28th Foot", "31st Foot", "33rd Foot", "34th Foot", "43rd Foot", "47th Foot", "48th Foot", "58th Foot"], guard: ["1st Foot Guards", "Coldstream Guards", "3rd Foot Guards"], gren: ["Grenadier Battalion", "Louisbourg Grenadiers", "2nd Grenadiers"], militia: ["Loyal Volunteers", "County Militia", "Provincials"], light: ["Light Infantry", "Rangers", "Marksmen"], high: ["Black Watch", "Fraser's Highlanders", "Montgomerie's"], horse: ["Royal Horse Guards", "Ligonier's Horse", "Honeywood's"], dragoon: ["Royal Dragoons", "Scots Greys", "Cobham's Dragoons", "Kingston's Horse"], gun: ["Royal Artillery", "Battalion guns", "Heavy battery"], how: ["Howitzers", "Mortar battery"] },
  hanover: { name: "Hanoverians", like: "british", flag: "hanover", line: ["Böselager's", "Zastrow's", "Spörcken's", "Oberg's"], horse: ["Hanover Horse"], base: { coat: RED, face: 0xe8e2d0, legs: 0xe8e2d0 }, faces: [0xe8e2d0, YEL, 0x2e6a3a] },
  dutch: { name: "Dutch", like: "british", flag: "dutch", line: ["Dutch Guards", "Orange-Stad", "Holstein-Gottorp", "Smissaert's"], horse: ["Dutch Horse"], gun: ["Dutch guns"], base: { coat: 0x3a4a72, face: 0xe8e2d0, legs: 0xded8c6 }, faces: [0xe8e2d0, 0xd07a34, 0xb3202a] },
  austria: { name: "Austrians", like: "british", flag: "austria", line: ["Los Rios", "Prié", "Arenberg", "Gaisruck"], light: ["Croats", "Pandours"], horse: ["Styrum Dragoons"], gun: ["Austrian guns"], base: { coat: WHITE, face: 0xb3202a, legs: 0xded8c6 }, faces: [0xb3202a, BLUE, 0x2e6a3a] },
  france: { name: "French", col: "#2f51a8", lang: "fr", flag: "france", base: { coat: WHITE, face: BLUE, legs: 0xded8c6 }, faces: [BLUE, 0xb3202a, BLUE, 0x5a7bc0, YEL, WHITE],
    line: ["Du Roi", "Aubeterre", "Navarre", "Normandie", "Piémont", "Champagne", "La Sarre", "Béarn", "Guyenne", "Languedoc", "Royal-Roussillon", "La Reine", "Berry", "Bourgogne", "Auvergne", "Touraine"], guard: ["Gardes Françaises", "Gardes Suisses", "Gardes Fr. II"], gren: ["Grenadiers de France", "Grenadiers Royaux", "Grenadiers"], militia: ["Milice de Québec", "Milice de Montréal", "Milice"], light: ["Grassins", "Volontaires", "Fischer's Chasseurs"], skirm: ["Canadian sharpshooters", "Woodsmen", "Coureurs de bois"], high: ["Royal Écossais"], horse: ["Maison du Roi", "Carabiniers", "Royal Cravates"], dragoon: ["Dragons du Roi", "Beaufremont", "Royal Dragons"], gun: ["Royal-Artillerie", "Batterie du Parc", "Field guns"], how: ["Mortiers", "Obusiers"] },
  irish: { name: "Irish Brigade", like: "france", flag: "irish", line: ["Clare's", "Dillon's", "Bulkeley's", "Berwick's", "Lally's"], base: { coat: 0xa8242c, face: YEL, legs: 0xded8c6 }, faces: [YEL, 0x1c1a1a, 0x2e6a3a, BLUE] },
  canada: { name: "Canadians", like: "france", flag: "france", base: { coat: 0x74808c, face: 0x6f7f96, legs: 0x8a7a5e }, faces: [0x6f7f96, 0x8a6a4a] },
  nations: { name: "First Nations allies", like: "france", flag: "france", skirm: ["Abenaki warriors", "Huron-Wendat", "Odawa warriors", "Mohawk warriors", "Anishinaabe warriors"], base: { coat: 0x8a5f3c, face: 0x7a5030, legs: 0x6a4a30 }, faces: [0x7a5030] },
  jacobite: { name: "Jacobites", col: "#2f6a78", lang: "gd", flag: "saltire", base: { coat: 0x4d6a4a, face: 0x4d6a4a, legs: SKIN }, faces: [0x4d6a4a, 0x8e2a2a, 0xa04530, 0x743044, 0xb05a2a, 0x3f5f92, 0x2f6a40, 0x2a5140],
    clan: ["Camerons", "MacDonalds", "Atholl Brigade", "Frasers", "Clan Chattan", "Macleans", "Stewarts of Appin", "MacPhersons", "Mackintoshes", "Glengarry", "Keppoch", "Clanranald"], line: ["Royal Écossais", "Irish Picquets", "Lord Lewis Gordon's"], militia: ["Lord Ogilvy's", "Duke of Perth's", "Manchester Regiment", "Edinburgh Regiment"], light: ["Highland scouts"], guard: ["Royal Écossais"], horse: ["Fitz-James's Horse", "Life Guards"], dragoon: ["Lord Elcho's", "Balmerino's"], gun: ["Prince's guns", "French guns"], how: ["Captured mortars"] }
};
const fac = k => { const f = F[k] || F.british; return f.like ? Object.assign({}, F[f.like], f) : f; };
function namesFor(k, type) { const f = fac(k); return f[type] || (type === "drfoot" ? f.dragoon : null) || (F[k] && F[k].like && F[F[k].like][type]) || f.line || ["Regiment"]; }

// what a regiment of this kind wears in this army
function dress(k, type, v, side) {
  const f = fac(k), b = f.base, face = f.faces[v % f.faces.length], d = { coat: b.coat, face, legs: b.legs, flag: f.flag }, root0 = F[k] && F[k].like || k;
  if (type === "gun" || type === "how") return Object.assign(d, { coat: root0 === "jacobite" ? 0x6b6456 : BLUE, face: 0xb3202a, legs: root0 === "jacobite" ? 0x8a8070 : BLUE });
  if (type === "clan") return Object.assign(d, { coat: face, plaid: face, legs: SKIN, flag: v % 5 === 2 ? "appin" : "saltire" });
  if (type === "high") return Object.assign(d, { coat: RED, legs: SKIN, kilt: true, plaid: 0x2a4a3a, hat: "bonnet" });
  if (type === "horse" || type === "dragoon") { d.legs = TAN; d.horse = [0x241812, 0x3a2314, 0x4a2d1a, 0x2e1d12][v % 4]; if (k === "france" || k === "jacobite") d.coat = v % 2 ? 0xa8242c : BLUE; if (k === "british") d.coat = v % 3 === 0 && type === "horse" ? BLUE : RED; return d; }
  if (type === "guard" && k === "france") return Object.assign(d, v % 2 ? { coat: 0xa8242c, face: BLUE, legs: BLUE } : { coat: BLUE, face: 0xb3202a });
  if (type === "guard" && k === "british") return Object.assign(d, { face: BLUE, legs: BLUE });
  if (type === "gren") return Object.assign(d, { hat: "mitre" });
  if (type === "militia") return Object.assign(d, root0 === "jacobite" ? { coat: 0x5a3f5e, legs: SKIN, hat: "bonnet" } : root0 === "france" ? { coat: v % 2 ? 0x86684a : 0x74808c, legs: 0x8a7a5e, hat: "toque" } : { coat: v % 2 ? 0x5a6270 : 0x6e5a42, legs: 0x8a7a5e });
  if (type === "skirm") return Object.assign(d, k === "nations" ? { coat: 0x8a5f3c, face: 0x7a5030, legs: 0x6a4a30, hat: "none" } : { coat: v % 2 ? 0x5f6a5a : 0x7a5f42, face: 0x7a5a3a, legs: 0x5f523e, hat: "toque" });
  if (type === "light") return Object.assign(d, root0 === "british" && k === "british" ? { coat: 0x35503a, face: 0x2a4030, legs: 0x5f523e, hat: "cap" } : root0 === "jacobite" ? { coat: 0x4a4f3a, legs: SKIN, kilt: true, plaid: 0x4a4f3a, hat: "bonnet" } : { coat: k === "austria" ? 0x7a4a34 : 0x3f5f92, face: 0xb3202a, legs: 0xded8c6, hat: "cap" });
  if (k === "jacobite") return Object.assign(d, v % 2 ? { coat: 0xa8242c, face: BLUE, legs: 0xded8c6, flag: "irish" } : { coat: BLUE, face: 0xb3202a, legs: 0xded8c6, flag: "france" });
  return d;
}

const KINDS = {
  field:    { name: "Open fields", text: "Farmland with crops and a few cottages. Room for cavalry." },
  hills:    { name: "Ridge", text: "The defender holds the crest. Shots carry further downhill and climbing tires men." },
  village:  { name: "Village", text: "Put infantry inside the houses: stout walls, windows on every side." },
  forest:   { name: "Deep forest", text: "Trees hide whole regiments. Light troops rule here and cavalry struggle." },
  moor:     { name: "Moor", text: "Heather, bog and stone dykes. The bog swallows a charge." },
  entrench: { name: "Log walls", text: "The defender waits behind logs and felled trees that slow everyone down." },
  siege:    { name: "Fort", text: "Cannon knock down a stretch of rampart, then the infantry storms the gap. Ladders work too, slowly." },
  landing:  { name: "Landing", text: "The attacker rows for the beach under fire from the earthworks." }
};

function ground(spec) {
  const R = mulberry((spec.seed || 1) * 7 + 11), rnd = (a, b) => a + R() * (b - a), k = spec.kind, a = R() * 6, b = R() * 6, zones = [], walls = [], houses = [], roads = [], tents = []; let church = null, sea = null, fort = null, extra = () => 0;
  const base = (x, z) => 1.3 * Math.sin(x / 74 + a) * Math.cos(z / 82 + b) + 0.5 * Math.sin(x / 27 + z / 33 + a);
  const wood = (x, z, r, sx, sz) => zones.push({ k: "wood", x, z, r, sx: sx || 1, sz: sz || 1 }), crop = (x, z, w, d, hide) => zones.push({ k: "crop", x, z, w, d, hide }), sides = () => { wood(-262, rnd(-90, 60), rnd(34, 50), 1, rnd(1.5, 2.6)); wood(262, rnd(-90, 60), rnd(34, 50), 1, rnd(1.5, 2.6)); };
  const D = { 0: { x0: -210, x1: 210, z0: 84, z1: 222 }, 1: { x0: -210, x1: 210, z0: -222, z1: -70 } };
  roads.push([[rnd(-60, 60), 260], [rnd(-90, 90), 90], [rnd(-70, 70), -60], [rnd(-60, 60), -260]]);
  if (k === "field" || k === "hills") {
    sides(); for (let i = 0; i < 4; i++) crop(-165 + i * 110 + rnd(-18, 18), rnd(-50, 60), rnd(46, 74), rnd(34, 56), R() < 0.25); const hx = rnd(-120, 120); for (let i = 0; i < 3; i++) houses.push([hx + (i - 1) * 24, rnd(-20, 40) + i * 5, rnd(10, 13), 7, rnd(-0.4, 0.4)]);
    if (R() < 0.6) wood(rnd(-110, 110), rnd(-20, 30), rnd(18, 28)); if (k === "hills") extra = (x, z) => sst(90, -70, z) * 13 - sst(-150, -300, z) * 4; else extra = (x, z) => sst(70, -40, z) * 2.5;
    const wx = rnd(-120, 40); if (R() < 0.7) walls.push({ x0: wx, z0: -54, x1: wx + rnd(60, 110), z1: -58, cover: 0.5, kind: "stone" });
  } else if (k === "village") {
    sides(); church = [rnd(-8, 8), -22, rnd(-0.2, 0.2)]; const P = [[-70, 10], [-42, 26], [-46, -22], [-78, -34], [38, 24], [68, 6], [44, -26], [76, -40], [-20, 48], [20, 50], [-104, -8], [104, -14]]; for (const [x, z] of P) houses.push([x + rnd(-4, 4), z + rnd(-4, 4), rnd(11, 14), rnd(7, 9), rnd(-0.35, 0.35)]);
    walls.push({ x0: -92, z0: 40, x1: -58, z1: 46, cover: 0.5, kind: "stone" }, { x0: 58, z0: 42, x1: 92, z1: 34, cover: 0.5, kind: "stone" }); crop(-160, 40, 60, 60); crop(160, 30, 56, 70); crop(0, 96, 90, 28); extra = (x, z) => 3 * Math.exp(-((x / 150) ** 2) - (((z + 5) / 80) ** 2)); D[1].z1 = 20;
  } else if (k === "forest") {
    for (let i = 0; i < 7; i++) wood(-250 + i * 83 + rnd(-12, 12), rnd(-150, -96), rnd(30, 42), 1.1, 1); for (let i = 0; i < 8; i++) { const x = -245 + i * 70; if (Math.abs(x) > 40) wood(x, rnd(-40, 30), rnd(30, 44), 1, 1.4); } for (let i = 0; i < 6; i++) { const x = -240 + i * 96; if (Math.abs(x) > 50) wood(x, rnd(90, 150), rnd(28, 38)); } houses.push([rnd(60, 100), -70, 9, 6, 0.3]);
  } else if (k === "moor") {
    zones.push({ k: "bog", x: rnd(50, 110), z: rnd(-20, 10), r: 48, sx: 1.3, sz: 0.85 }, { k: "bog", x: rnd(-90, -20), z: rnd(-10, 20), r: 26 }); wood(250, 170, 42); walls.push({ x0: -186, z0: 90, x1: -190, z1: -110, cover: 0.5, kind: "stone" }, { x0: 198, z0: -40, x1: 204, z1: -150, cover: 0.5, kind: "stone" }); houses.push([-160, 60, 11, 5.5, 0.1, "thatch"], [170, 30, 10, 5.5, 0.5, "thatch"], [-222, -30, 10, 5.5, 0.6, "thatch"]); extra = (x, z) => sst(40, -120, z) * 3;
  } else if (k === "entrench") {
    sides(); const n = 9; for (let i = 0; i < n; i++) { const x0 = -170 + i * 340 / n, x1 = x0 + 340 / n, y = x => -62 + Math.sin(x * 0.03 + a) * 7; walls.push({ x0, z0: y(x0), x1, z1: y(x1), cover: 0.66, kind: "log" }); } zones.push({ k: "abatis", x: 0, z: -38, w: 340, d: 20 }); extra = (x, z) => sst(30, -90, z) * 6; D[1].z1 = -66;
    houses.push([rnd(-60, 60), -186, 14, 8, 0]);
  } else if (k === "siege") {
    sides(); const P = [[-90, -86], [-118, -72], [-112, -30], [-72, -46], [-25, -46], [25, -46], [72, -46], [112, -30], [118, -72], [90, -86], [90, -146], [90, -206], [30, -206], [-30, -206], [-90, -206], [-90, -146]]; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; walls.push({ x0: p[0], z0: p[1], x1: q[0], z1: q[1], cover: 0.74, kind: spec.timber ? "stockade" : "fort", solid: true, side: 1 }); });
    fort = (x, z) => z < -48 && z > -206 && Math.abs(x) < 90 || (z < -36 && z > -80 && Math.abs(x) < 112 && Math.abs(x) > 74); houses.push([-46, -176, 22, 9, 0], [40, -176, 24, 9, 0], [0, -140, 12, 9, 0]); tents.push([-10, 216, 11, 2]); D[1] = { x0: -80, x1: 80, z0: -196, z1: -52 }; D[0].z0 = 92; roads[0] = [[10, 260], [30, 80], [0, -46], [0, -190]];
    const dw = (x, z) => { let d = 1e9; for (const w of walls) { const dx = w.x1 - w.x0, dz = w.z1 - w.z0, t = clamp(((x - w.x0) * dx + (z - w.z0) * dz) / (dx * dx + dz * dz), 0, 1); d = Math.min(d, Math.hypot(w.x0 + dx * t - x, w.z0 + dz * t - z)); } return d; }; const inP = (x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if (((zi > z) !== (zj > z)) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    const G = new Map(), cell = (i, j) => { const q = i * 4096 + j; let v = G.get(q); if (v == null) { const x = i * 2.5, z = j * 2.5, d = Math.abs(x) < 140 && z < 0 && z > -230 ? dw(x, z) : 99, ins = d < 99 && inP(x, z); v = ins ? 1.2 + 1.5 * sst(9, 3, d) : -1.7 * sst(1, 3.5, d) * sst(11, 6, d); G.set(q, v); } return v; }; // rampart walk inside, dry ditch outside
    extra = (x, z) => { const fx = x / 2.5, fz = z / 2.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; return (cell(i, j) * (1 - u) + cell(i + 1, j) * u) * (1 - v) + (cell(i, j + 1) * (1 - u) + cell(i + 1, j + 1) * u) * v; };
  } else if (k === "landing") {
    sea = { z: 112, y: -1.1 }; wood(-250, -20, 44, 1, 1.8); wood(255, -30, 44, 1, 1.8); for (let i = 0; i < 7; i++) if (i !== 3) { const x0 = -160 + i * 46; walls.push({ x0, z0: 6 + Math.sin(i + a) * 5, x1: x0 + 40, z1: 6 + Math.sin(i + 1 + a) * 5, cover: 0.6, kind: "earth" }); } houses.push([rnd(-120, -60), -80, 11, 7, 0.2], [rnd(50, 110), -96, 10, 7, -0.3]);
    D[0] = { x0: -200, x1: 200, z0: 158, z1: 222 }; D[1].z1 = 0; roads[0] = [[0, 100], [10, 40], [-20, -90], [0, -260]]; const flat = z => sst(112, 40, z);
    return { w: 600, d: 480, theme: spec.theme || "may", weather: spec.weather, zones, walls, houses, church, roads, tents, deploy: D, sea, height: (x, z) => z > 112 ? -1.1 - Math.min(3, (z - 112) * 0.12) : (base(x, z) + 3.4) * flat(z) - 1.1 * (1 - flat(z)) + sst(30, -40, z) * 2 };
  }
  return { w: 600, d: 480, theme: spec.theme || "may", weather: spec.weather, zones, walls, houses, church, roads, tents, deploy: D, sea, fort, height: (x, z) => base(x, z) * (k === "siege" ? 0.35 : 1) + extra(x, z) };
}

function army(spec, s, field, size) {
  const S = spec.sides[s], k = spec.kind, up = s ? 1 : -1, used = {}, L = { line: [], loose: [], cav: [], gun: [] }, blocks = field.houses.map(h => h);
  for (const [i, u] of (S.units || []).entries()) {
    if (u.str != null && u.str <= 0.02) continue; const fk = u.faction || S.faction, v = u.v != null ? u.v : i, T = MB.TYPES[u.type], nl = namesFor(fk, u.type); let nm = u.name; if (!nm) { nm = nl[v % nl.length]; let q = 0; while (used[nm] && q++ < nl.length) nm = nl[(v + q) % nl.length]; if (used[nm]) nm += " (" + ++used[nm] + ")"; } used[nm] = (used[nm] || 0) + 1;
    const d = Object.assign(dress(fk, u.type, v, s), { key: u.id, name: nm, short: u.short || nm.replace(/ (Foot|Regiment|Battalion|warriors|sharpshooters)$/, "").slice(0, 14), type: u.type, side: s, str: u.str == null ? 1 : Math.max(0.08, u.str), exp: Math.min(5, u.exp || 0), stars: 0 });
    if (T.cls === "gun") d.guns = Math.max(1, Math.round((u.guns || 3) * d.str)); if (u.type === "high" && fk === "british") d.dash = true; (T.cls === "gun" ? L.gun : T.cls === "cav" ? L.cav : T.loose ? L.loose : L.line).push(d);
  }
  const out = [], put = (list, z, o) => { for (const u of MF.row(list, z, o, size)) out.push(u); }, wide = l => l.reduce((a, d) => a + Math.ceil(size * MB.TYPES[d.type].size * d.str / MB.TYPES[d.type].ranks) * MB.TYPES[d.type].sp + 7, 0);
  const rowZ = s === 0 ? (k === "landing" ? 166 : k === "siege" ? 146 : k === "village" ? 126 : 112) : k === "siege" ? -50.5 : k === "entrench" ? -67 : k === "landing" ? 0 : k === "village" ? -66 : k === "forest" ? -112 : k === "hills" ? -74 : -92, maxW = k === "siege" && s ? 146 : k === "entrench" && s ? 330 : 370;
  if (k === "village" && s === 1) { const order = [9, 8, 4, 1, 0, 5]; let q = 0; for (const d of L.line.slice()) { if (q >= Math.min(4, Math.floor(L.line.length * 0.6)) || MB.TYPES[d.type].size * size * d.str > 95 || d.type === "clan") continue; const h = order[q++]; d.house = h; d.x = field.houses[h][0]; d.z = field.houses[h][1]; out.push(d); L.line.splice(L.line.indexOf(d), 1); } }
  const front = [], back = []; const rank = { guard: 3, gren: 3, high: 2, clan: 2, line: 1, militia: 0 }; for (const d of L.line.slice().sort((a, b) => (rank[b.type] || 0) + b.exp - (rank[a.type] || 0) - a.exp)) { if (wide(front.concat(d)) <= maxW && (front.length < 4 || front.length < L.line.length * 0.72)) front.push(d); else back.push(d); }
  put(front, rowZ, { gap: k === "landing" && !s ? 26 : front.length < 4 ? 14 : 8 }); if (back.length) { back.forEach(d => { d.role = "reserve"; }); put(back, rowZ - up * -0 + (s ? -1 : 1) * (k === "siege" && s ? 34 : 42), { gap: 24 }); }
  const w = Math.min(maxW, wide(front)) / 2; if (k === "siege" && s) { put(L.gun, -58, { gap: 60 }); put(L.loose, -112, { gap: 20 }); put(L.cav, -126, { gap: 60 }); }
  else {
    L.gun.forEach((d, i) => { const n = L.gun.length, x = n === 1 ? 0 : -Math.min(w, 120) + i * 2 * Math.min(w, 120) / (n - 1); out.push(Object.assign(d, { x, z: rowZ + (s ? 1 : -1) * (k === "entrench" && s ? -13 : k === "landing" ? (s ? -14 : -4) : k === "siege" ? 8 : k === "village" && s ? 6 : 11) })); });
    L.loose.forEach((d, i) => { const sg = i % 2 ? 1 : -1, j = i >> 1; out.push(Object.assign(d, k === "forest" && s ? { x: sg * (70 + j * 62), z: -14 - j * 14, h: sg * -0.5 } : { x: sg * Math.min(225, w + 30 + j * 34), z: rowZ + (s ? 1 : -1) * (k === "landing" && !s ? 0 : 16) })); });
    L.cav.forEach((d, i) => { const sg = i % 2 ? 1 : -1, j = i >> 1; out.push(Object.assign(d, { x: sg * Math.min(205, w + 20 + j * 40), z: rowZ + (s ? -1 : 1) * (k === "landing" ? 30 : 52) })); });
  }
  const fk = fac(S.faction), Gd = { british: ["The general", RED], france: ["Le général", BLUE], jacobite: ["The Prince", 0x7a2f3a] }[F[S.faction] && F[S.faction].like || S.faction] || ["The general", RED];
  out.push({ key: "gen", name: S.general || Gd[0], short: (S.general || Gd[0]).replace(/^(The |General |Marshal |Lord |Duke of |Marquis de |Chevalier de |Marshal de |Prince )+/, "").slice(0, 13), type: "staff", role: "staff", stars: S.stars || 0, exp: Math.min(5, S.stars || 0), side: s, coat: Gd[1], face: 0xd8a63a, legs: 0xe8e2cc, horse: [0xb9b2a6, 0x3a2314, 0x1f1712][(spec.seed || 0) % 3], flag: S.faction === "jacobite" ? "standard" : fk.flag, x: 6, z: k === "siege" && s ? -118 : rowZ + (s ? -1 : 1) * (k === "landing" && !s ? 40 : 62) });
  const Z = field.deploy[s]; for (const d of out) { d.x = clamp(d.x, Z.x0 + 4, Z.x1 - 4); if (d.house == null) d.z = clamp(d.z, Z.z0 + 2, Z.z1 - 2 + (d.role === "staff" ? 0 : 1)); }
  if (S.stakes) { let n = 0; for (const d of front) if (n < S.stakes && MB.TYPES[d.type].cls === "inf") { d.stakes = true; n++; } }
  return out;
}

function make(spec) {
  const field = ground(spec), k = spec.kind, you = spec.you || 0, foe = 1 - you, fk = spec.sides.map(s => fac(s.faction));
  const def = k === "field" || k === "forest" || k === "moor" ? { posture: k === "moor" && spec.sides[1].faction === "jacobite" ? "charge" : "defend", hold: 95, wait: 0, wait2: k === "forest" ? 120 : 25, latest: 90, bear: 30 } : { posture: "defend", hold: k === "forest" ? 60 : 95, wait: 0, wait2: k === "siege" || k === "entrench" || k === "landing" ? 0 : k === "village" ? 420 : 300, fort: field.fort };
  const att = { posture: spec.sides[0].faction === "jacobite" && k !== "siege" ? "charge" : "attack", wait: 10, latest: 60, bear: 25, siege: k === "siege" }; const eb = spec.sides[foe].boost || {};
  return { names: spec.sides.map((s, i) => s.label || fk[i].name), lang: fk.map(f => f.lang), attacker: 0, plan: { 0: att, 1: def }, edge: { [foe]: { nerve: (eb.morale || 0) + (foe ? 0 : 5), att: eb.att || 0, acc: (eb.acc || 0) + (foe ? 0 : 0.08) } }, field, army: size => [0, 1].flatMap(s => army(spec, s, field, size)), limit: spec.limit || (k === "siege" ? 900 : 1080), stakes: spec.stakes, weather: spec.weather };
}
const COST = { line: 100, guard: 150, gren: 140, high: 145, clan: 105, militia: 60, light: 90, skirm: 80, dragoon: 130, horse: 160, gun: 140, how: 150 };
const M = { make, COST, F, fac, KINDS, dress, namesFor, use(spec) { MF.FIELDS._spec = make(spec); return "_spec"; } };
if (node) module.exports = M; root.MusketMaps = M;
})(typeof window !== "undefined" ? window : globalThis);
