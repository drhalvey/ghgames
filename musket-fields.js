/* The three battlefields for the musket battle engine: ground, walls, woods, bog and the regiments that were there.
   South (+z) is where the British or government army starts, looking north (-z). Metres.
   Orders of battle come from the earlier versions of each game; unit sizes are set by the player. */
(function (root) {
"use strict";
const MB = root.MusketBattle || (typeof require !== "undefined" ? require("./musket-battle.js") : null);
const clamp = MB.clamp, sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const RED = 0xb3202a, WHITE = 0xe4dfd0, BLUE = 0x24357a;
// one line of units side by side, spaced to fit whatever regiment size was picked
function row(list, z, o, size) {
  o = o || {}; const T = MB.TYPES, wOf = d => { const t = T[d.type]; if (t.cls === "gun") return (d.guns || 3) * MB.GUNSP + 2; const r = d.form === "column" ? 0 : (d.ranks || t.ranks), n = size * t.size * (d.str || 1); return (r ? Math.ceil(n / r) : Math.sqrt(n * 0.8)) * t.sp; };
  const g = o.gap != null ? o.gap : 6, ws = list.map(wOf); let tot = ws.reduce((a, b) => a + b, 0) + g * (list.length - 1), x = (o.cx || 0) - tot / 2;
  return list.map((d, i) => { const u = Object.assign({ z: z + (d.dz || 0), x: x + ws[i] / 2 }, d); x += ws[i] + g; return u; });
}
const at = (d, x, z, h) => Object.assign({ x, z }, h != null ? { h } : {}, d);

const FIELDS = {};
/* ---------- Fontenoy, 11 May 1745 ---------- */
FIELDS.fontenoy = {
  names: ["British", "French"], you: ["The Duke of Cumberland's army", "Marshal Saxe's army"], lang: ["en", "fr"], attacker: 0,
  plan: { 0: { posture: "attack", wait: 14 }, 1: { posture: "defend", hold: 95, wait: 0, wait2: 420 } },
  field: {
    w: 600, d: 480, theme: "may",
    height: (x, z) => sst(170, -110, z) * 11 + 1.3 * Math.sin(x / 74 + 1.1) * Math.cos(z / 88) + 0.5 * Math.sin(x / 27 + z / 31) - sst(-240, -420, x) * 6 + sst(210, 380, x) * 5 - sst(-150, -330, z) * 3,
    zones: [
      { k: "wood", x: 262, z: -40, r: 58, sx: 1, sz: 2.3 }, { k: "wood", x: 226, z: -168, r: 34, sx: 1.2, sz: 1 },
      { k: "crop", x: -70, z: 60, w: 78, d: 46 }, { k: "crop", x: 92, z: 20, w: 66, d: 54 }, { k: "crop", x: -6, z: 148, w: 90, d: 34 }, { k: "crop", x: 165, z: 120, w: 60, d: 70 }
    ],
    walls: [
      { x0: -168, z0: -58, x1: -168, z1: -112, cover: 0.55, kind: "stone" }, { x0: -168, z0: -58, x1: -214, z1: -44, cover: 0.55, kind: "stone" },
      { x0: 142, z0: -62, x1: 158, z1: -50, cover: 0.6, kind: "earth" }, { x0: 158, z0: -50, x1: 180, z1: -50, cover: 0.6, kind: "earth" }, { x0: 180, z0: -50, x1: 194, z1: -64, cover: 0.6, kind: "earth" }
    ],
    houses: [[-196, -74, 11, 7, 0.1], [-212, -98, 10, 7, 1.4], [-190, -118, 12, 7, 0.2], [-226, -62, 9, 7, 0.5], [-236, -88, 12, 8, 1.2], [-214, -136, 10, 7, -0.2], [-242, -118, 11, 7, 0.4], [-252, -52, 10, 7, 1.7], [-232, -154, 9, 6, 0.9], [90, 226, 11, 7, 0.4], [120, 232, 10, 7, -0.3], [66, 234, 9, 6, 1.5]],
    church: [-184, -96, 0.15], roads: [[[-20, 260], [-60, 120], [-120, 20], [-178, -60], [-210, -240]], [[-300, 30], [-120, 20], [60, 74], [300, 60]]],
    tents: [[-60, -214, 9, 3], [70, -214, 9, 3]],
    deploy: { 0: { x0: -210, x1: 200, z0: 96, z1: 222 }, 1: { x0: -160, x1: 200, z0: -222, z1: -50 } }
  },
  army(size) {
    const g = (name, short, face, o) => Object.assign({ name, short, type: "line", coat: RED, face, legs: 0xb3202a, side: 0, flag: "union" }, o);
    const f = (name, short, coat, face, o) => Object.assign({ name, short, type: "line", coat, face, legs: coat === WHITE ? 0xded8c6 : coat === BLUE ? RED : 0xded8c6, side: 1, flag: "france" }, o);
    return [
      ...row([
        g("1st Foot Guards", "1st Guards", BLUE, { type: "guard", legs: BLUE }), g("Coldstream Guards", "Coldstream", BLUE, { type: "guard", legs: BLUE }), g("3rd Foot Guards", "3rd Guards", BLUE, { type: "guard", legs: BLUE }),
        g("Royal Scots", "Royal Scots", BLUE, { legs: BLUE }), g("Royal Scots Fusiliers", "21st", BLUE, { hat: "mitre" }), g("Royal Welch Fusiliers", "23rd", BLUE, { hat: "mitre", exp: 1 }), g("33rd Foot", "33rd", 0xa01c26)], 118, {}, size),
      ...row([g("20th Foot", "20th", 0xd9c04a, { role: "reserve" }), g("Böselager's Hanoverians", "Böselager", 0xe8e2d0, { role: "reserve", flag: "hanover" }), g("25th Foot", "25th", 0xd8c988, { role: "reserve" })], 156, { gap: 34 }, size),
      at(g("Royal Artillery", "Artillery", RED, { type: "gun", coat: BLUE, legs: BLUE, guns: 3 }), -26, 106), at(g("Battalion guns", "Guns", RED, { type: "gun", coat: BLUE, legs: BLUE, guns: 2 }), 62, 108),
      at(g("Royal Horse Guards (the Blues)", "The Blues", RED, { type: "horse", coat: BLUE, legs: 0xd9c9a0, horse: 0x241812 }), -118, 192), at(g("Royal Dragoons", "Dragoons", BLUE, { type: "dragoon", legs: 0xd9c9a0, horse: 0x3a2314 }), 128, 192),
      at(g("Duke of Cumberland", "Cumberland", BLUE, { type: "staff", legs: 0xe8e2cc, horse: 0xb9b2a6, role: "staff" }), 10, 184),
      ...row([
        f("Régiment du Roi", "Du Roi", WHITE, BLUE), f("Gardes Françaises, 1st", "Gardes Fr. I", BLUE, 0xb3202a, { type: "guard", mMor: 0 }), f("Gardes Françaises, 2nd", "Gardes Fr. II", BLUE, 0xb3202a, { type: "guard" }), f("Gardes Suisses", "Suisses", 0xa8242c, BLUE, { type: "guard", legs: BLUE }),
        f("Régiment d'Aubeterre", "Aubeterre", WHITE, 0xb3202a), f("Régiment de Courten", "Courten", 0xa8242c, 0xd9bc42)], -92, {}, size),
      at(f("Regiment in Fontenoy", "Dauphin", WHITE, BLUE), -178, -52, 0), at(f("Guns in Fontenoy", "Fontenoy guns", BLUE, 0xb3202a, { type: "gun", guns: 2 }), -150, -76, 0.55), at(f("Redoute d'Eu guns", "Redoubt guns", BLUE, 0xb3202a, { type: "gun", guns: 3 }), 169, -60, -0.4), at(f("Régiment d'Eu", "Eu", WHITE, 0x5a7bc0, { str: 0.8 }), 169, -80, -0.15),
      at(f("Clare's, Irish Brigade", "Clare's", 0xa8242c, 0xd9bc42, { flag: "irish", exp: 1, dash: true, role: "reserve" }), 62, -152), at(f("Dillon's, Irish Brigade", "Dillon's", 0xa8242c, 0x1c1a1a, { flag: "irish", exp: 1, dash: true, role: "reserve" }), 100, -152), at(f("Régiment de Normandie", "Normandie", WHITE, WHITE, { exp: 1, role: "reserve" }), -20, -152),
      at(f("Maison du Roi", "Maison du Roi", BLUE, 0xb3202a, { type: "horse", legs: 0xd9c9a0, horse: 0x2a1c14, exp: 1 }), -84, -196), at(f("Carabiniers", "Carabiniers", BLUE, 0xb3202a, { type: "horse", legs: 0xd9c9a0, horse: 0x4a2d1a }), 122, -196),
      at(f("Marshal de Saxe", "Saxe", BLUE, 0xd8a63a, { type: "staff", legs: 0xe8e2cc, horse: 0xcfc8bc, role: "staff" }), 14, -178)
    ];
  }
};
/* ---------- Culloden, 16 April 1746 ---------- */
FIELDS.culloden = {
  names: ["Government", "Jacobite"], you: ["The Duke of Cumberland's army", "Prince Charles's army"], lang: ["en", "gd"], attacker: 1,
  edge: { 1: { nerve: 7, att: 0.12, acc: 0.1 } }, // the computer attacks a player who can wait for it, so its men are a little steadier
  plan: { 0: { posture: "defend", hold: 95, wait: 0, wait2: 260 }, 1: { posture: "charge", wait: 10, latest: 70, bear: 30 } },
  field: {
    w: 600, d: 500, theme: "moor", weather: "sleet",
    height: (x, z) => 1.7 * Math.sin(x / 88 + 0.7) * Math.cos(z / 76) + 0.8 * Math.sin(x / 31 + z / 40) + sst(60, 260, z) * 4 + sst(-120, -260, z) * 3 - bog(x, z) * 0.9 + sst(-240, -420, x) * 8 - sst(260, 460, x) * 7,
    zones: [{ k: "bog", x: 92, z: -14, r: 56, sx: 1.35, sz: 0.85 }, { k: "bog", x: -6, z: 2, r: 27 }, { k: "wood", x: 250, z: 190, r: 46, sx: 1, sz: 1.2 }],
    walls: [{ x0: -196, z0: 118, x1: -196, z1: -118, cover: 0.5, kind: "stone" }, { x0: -196, z0: -118, x1: -300, z1: -118, cover: 0.5, kind: "stone" }, { x0: -152, z0: 122, x1: -186, z1: 122, cover: 0.35, kind: "turf" }, { x0: -152, z0: 122, x1: -152, z1: 100, cover: 0.35, kind: "turf" }, { x0: 212, z0: -120, x1: 212, z1: -250, cover: 0.5, kind: "stone" }, { x0: 212, z0: -120, x1: 300, z1: -120, cover: 0.5, kind: "stone" }],
    houses: [[-172, 108, 11, 5.5, 0.05, "thatch"], [-250, 0, 10, 5.5, 0.6, "thatch"], [-262, -160, 10, 5.5, -0.2, "thatch"], [252, -190, 12, 7, 0.3, "thatch"]],
    roads: [[[60, 260], [-30, 120], [-90, 0], [-60, -120], [20, -260]]], tents: [],
    deploy: { 0: { x0: -185, x1: 230, z0: 84, z1: 226 }, 1: { x0: -185, x1: 205, z0: -226, z1: -104 } }
  },
  army(size) {
    const g = (name, short, face, o) => Object.assign({ name, short, type: "line", coat: RED, face, legs: 0xb3202a, side: 0, flag: "union" }, o);
    const j = (name, short, plaid, o) => Object.assign({ name, short, type: "clan", coat: plaid, face: plaid, plaid, legs: 0xd9a883, side: 1, flag: "saltire" }, o);
    return [
      ...row([
        g("Barrell's (4th Foot)", "Barrell's", BLUE, { exp: 1 }), g("Munro's (37th Foot)", "Munro's", 0xd9bc42), g("Royal Scots Fusiliers", "Fusiliers", BLUE, { hat: "mitre" }), g("Price's (14th Foot)", "Price's", 0xd0ba88),
        g("Cholmondeley's (34th Foot)", "Cholmondeley's", 0xe0c640), g("The Royals (1st Foot)", "Royals", BLUE, { exp: 1 }), g("Pulteney's (13th Foot)", "Pulteney's", 0xc2ac48)], 100, { gap: 11 }, size),
      ...row([g("Wolfe's (8th Foot)", "Wolfe's", BLUE), g("Sempill's (25th Foot)", "Sempill's", 0xd2b840, { role: "reserve" }), g("Bligh's (20th Foot)", "Bligh's", 0xd8c990, { role: "reserve" })], 146, { cx: -72, gap: 22 }, size),
      at(g("Royal Artillery, left", "Guns (left)", RED, { type: "gun", coat: BLUE, legs: BLUE, guns: 3 }), -52, 88), at(g("Royal Artillery, right", "Guns (right)", RED, { type: "gun", coat: BLUE, legs: BLUE, guns: 3 }), 54, 88),
      at(g("Cobham's Dragoons", "Cobham's", 0xd9bc42, { type: "dragoon", legs: 0xd9c9a0, horse: 0x2e1d12 }), -140, 182), at(g("Kingston's Light Horse", "Kingston's", 0x2e6a3a, { type: "dragoon", legs: 0xd9c9a0, horse: 0x4a2d1a }), 150, 176),
      at(g("Campbells of Argyll", "Campbells", 0x2f4f3a, { type: "light", coat: 0x2f4f3a, legs: 0xd9a883, hat: "bonnet", kilt: true, plaid: 0x2f4f3a, flag: "union" }), -168, 142),
      at(g("Duke of Cumberland", "Cumberland", BLUE, { type: "staff", legs: 0xe8e2cc, horse: 0xb9b2a6, role: "staff" }), 34, 168),
      ...row([
        j("Atholl Brigade", "Atholl", 0x4d6a4a), j("Camerons of Lochiel", "Camerons", 0x8e2a2a, { exp: 1 }), j("Stewarts of Appin", "Appin", 0xa04530, { str: 0.8, flag: "appin" }), j("Frasers", "Frasers", 0x743044), j("Clan Chattan", "Clan Chattan", 0xb05a2a, { exp: 1 }),
        j("Macleans", "Macleans", 0x3f5f92), j("MacDonalds of Keppoch", "Keppoch", 0x2f6a40), j("MacDonalds of Glengarry", "Glengarry", 0x2a5140)], -122, { gap: 7 }, size),
      at(j("Royal Écossais", "Écossais", BLUE, { type: "guard", coat: BLUE, face: 0xb3202a, legs: 0xded8c6, plaid: 0, role: "reserve", flag: "france" }), 42, -168), at(j("Irish Picquets", "Picquets", 0xa8242c, { type: "guard", coat: 0xa8242c, face: 0x24357a, legs: 0xded8c6, plaid: 0, str: 0.8, role: "reserve", flag: "irish" }), 84, -168),
      at(j("Lord Ogilvy's", "Ogilvy's", 0x5a3f5e, { type: "militia", role: "reserve" }), -72, -168), at(j("Fitz-James's Horse", "Fitz-James", 0xa8242c, { type: "horse", coat: 0xa8242c, face: 0x24357a, legs: 0xd9c9a0, plaid: 0, str: 0.7, horse: 0x3a2314 }), -120, -196),
      at(j("Prince's guns", "Guns", 0x8a8070, { type: "gun", coat: 0x6b6456, legs: 0x8a8070, plaid: 0, guns: 3, str: 1, acc: 0.8 }), 4, -112),
      at(j("Prince Charles Edward Stuart", "The Prince", 0x8a2f3a, { type: "staff", coat: 0x7a2f3a, face: 0xd8a63a, legs: 0xe8e2cc, plaid: 0, horse: 0x8a8378, role: "staff", flag: "standard" }), 6, -196)
    ];
  }
};
const bog = (x, z) => Math.max(0, 1 - Math.hypot((x - 92) / 78, (z + 14) / 50)) + Math.max(0, 1 - Math.hypot((x + 6) / 30, (z - 2) / 30)) * 0.8;
/* ---------- Plains of Abraham, 13 September 1759 (no cavalry fought on the field) ---------- */
FIELDS.plains = {
  names: ["British", "French"], you: ["General Wolfe's army", "The Marquis de Montcalm's army"], lang: ["en", "fr"], attacker: 1,
  edge: { 1: { nerve: 9, att: 0.1, acc: 0.2 } },
  plan: { 0: { posture: "defend", hold: 95, wait: 0, wait2: 330 }, 1: { posture: "attack", wait: 12 } },
  field: {
    w: 600, d: 480, theme: "autumn", cliff: 262,
    height: (x, z) => 1.1 * Math.sin(x / 70 + 1.3) * Math.sin(z / 62) + 0.5 * Math.sin(x / 26 - z / 33) + sst(-60, -170, z) * 5 + sst(-240, -400, x) * -7 + 2.2 * Math.exp(-(((x + 60) / 70) ** 2) - (((z + 96) / 34) ** 2)),
    zones: [
      { k: "wood", x: -236, z: -30, r: 44, sx: 1, sz: 3.4 }, { k: "wood", x: 226, z: -72, r: 25, sx: 1, sz: 2.8 }, { k: "wood", x: 60, z: 232, r: 30, sx: 3, sz: 1 },
      { k: "crop", x: -156, z: -66, w: 66, d: 84, hide: true }, { k: "crop", x: 164, z: -112, w: 58, d: 70, hide: true }
    ],
    walls: [], houses: [[-190, 44, 12, 7, 0.2], [-168, 58, 9, 6, 1.3], [196, 30, 10, 7, 0.5], [-96, -190, 11, 7, -0.3]], roads: [[[-40, 260], [-70, 80], [-20, -80], [-50, -260]], [[-300, 20], [-150, 80], [-40, 100]]], tents: [], town: true,
    deploy: { 0: { x0: -200, x1: 215, z0: 58, z1: 212 }, 1: { x0: -215, x1: 215, z0: -222, z1: -78 } }
  },
  army(size) {
    const g = (name, short, face, o) => Object.assign({ name, short, type: "line", coat: RED, face, legs: 0xb3202a, side: 0, flag: "union", ranks: 2, exp: 2, acc: 1.25 }, o);
    const f = (name, short, face, o) => Object.assign({ name, short, type: "line", coat: WHITE, face, legs: 0xded8c6, side: 1, flag: "france" }, o);
    const s = size * 0.85;
    return [
      ...row([
        g("35th Foot", "35th", 0xd07a34), g("Louisbourg Grenadiers", "Grenadiers", BLUE, { type: "gren", hat: "mitre", ranks: 2 }), g("28th Foot", "28th", 0xd9bc42), g("43rd Foot", "43rd", 0xe8e2d0), g("47th Foot", "47th", 0xe8e2d0), g("78th Fraser's Highlanders", "78th", 0xe8e2d0, { type: "high", ranks: 2, legs: 0xd9a883, kilt: true, plaid: 0x2a4a3a, hat: "bonnet", dash: true }), g("58th Foot", "58th", 0x2a2422)].map(d => Object.assign(d, { str: 0.95 })), 76, { gap: 5 }, size),
      ...row([g("15th Foot", "15th", 0xd9bc42, { str: 0.85, role: "reserve" }), g("48th Foot", "48th", 0xc9ad70, { str: 0.85, role: "reserve" }), g("60th Royal Americans", "60th", BLUE, { str: 0.85, role: "reserve" })], 128, { gap: 26 }, size),
      at(g("Howe's Light Infantry", "Howe's Light", 0x2a2422, { type: "light", ranks: 0, hat: "cap" }), -158, 96), at(g("Royal Artillery", "Artillery", RED, { type: "gun", coat: BLUE, legs: BLUE, guns: 2, ranks: 0 }), 10, 68),
      at(g("General James Wolfe", "Wolfe", RED, { type: "staff", legs: 0xb3202a, horse: 0x3a2314, role: "staff", ranks: 0 }), 26, 108),
      ...row([
        f("La Sarre", "La Sarre", BLUE, { legs: 0xded8c6 }), f("Languedoc", "Languedoc", BLUE), f("Béarn", "Béarn", 0xb3202a), f("Guyenne", "Guyenne", 0xb3202a), f("Royal-Roussillon", "Roussillon", BLUE)], -112, { gap: 20 }, size),
      at(f("Montréal Militia", "Montréal", 0x6f7f96, { type: "militia", coat: 0x74808c, legs: 0x8a7a5e, hat: "toque" }), -132, -122), at(f("Québec Militia", "Québec", 0x8a6a4a, { type: "militia", coat: 0x86684a, legs: 0x6f624e, hat: "toque" }), 134, -122),
      at(f("Colonial Marines", "Marines", BLUE, { type: "line", legs: BLUE, role: "reserve", exp: 1 }), 52, -160),
      at(f("Canadian sharpshooters", "Canadians", 0x7a5a3a, { type: "skirm", coat: 0x7a5f42, legs: 0x5f523e, hat: "toque" }), 214, -24), at(f("First Nations warriors", "Warriors", 0x7a5030, { type: "skirm", coat: 0x8a5f3c, legs: 0x6a4a30, hat: "none", exp: 1 }), -214, -20), at(f("Milice in the corn", "Milice", 0x7a5a3a, { type: "skirm", coat: 0x5f6a5a, legs: 0x5f523e, hat: "toque" }), -156, -42),
      at(f("Montcalm's guns", "Guns", 0xb3202a, { type: "gun", coat: BLUE, legs: BLUE, guns: 3 }), 30, -100),
      at(f("Marquis de Montcalm", "Montcalm", 0xd8a63a, { type: "staff", coat: BLUE, legs: 0xe8e2cc, horse: 0x1f1712, role: "staff" }), -12, -146)
    ];
  }
};
const CFG = { FIELDS, row,
  config(id, o) { // o: { you, level, size, seed, boost, auto }
    const F = FIELDS[id], blocks = (F.field.houses || []).map(([x, z, w, d, rot]) => ({ x, z, w, d, rot })); if (F.field.church) { const [x, z, r] = F.field.church; blocks.push({ x, z, w: 12, d: 24, rot: r }); }
    return Object.assign({ field: Object.assign({ blocks }, F.field), units: F.army(o.size || 60).map(d => Object.assign({}, d)), plan: F.plan, edge: F.edge, attacker: F.attacker, limit: F.limit || 1200, stakes: F.stakes }, o);
  }
};
if (typeof module !== "undefined" && module.exports) module.exports = CFG; root.MusketFields = CFG;
})(typeof window !== "undefined" ? window : globalThis);
