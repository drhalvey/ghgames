"use strict";
/* =====================================================================
   IRON COMMAND: the rule book (loaded before iron-command.html's script).
   Old-school base-building RTS numbers. Speeds are pixels a second
   (32 px = 1 tile), ranges and sight are in tiles, rof is seconds
   between shots. All names and art are our own.
   ===================================================================== */
const IC_R = 1 / 25;                                   // one tick of weapon reload time
const IC_MIN = 36;                                     // seconds of game time per "minute" of power recharge

/* ---------------- sides and countries ---------------- */
const SIDES = {
  blue: { name: "Blue Alliance", color: "#3d8bff", foes: ["#e8383d", "#ff8a1f", "#b04ae0"] },
  red:  { name: "Red Legion",    color: "#e8383d", foes: ["#3d8bff", "#1fc4a8", "#d6c21f"] }
};
const NATIONS = {
  albion:  { side: "blue", name: "Albion",   perk: "10% tougher armour",  arm: 1.1 },
  brandt:  { side: "blue", name: "Brandtmark", perk: "10% more firepower", fp: 1.1 },
  gaul:    { side: "blue", name: "Gaulmont", perk: "10% faster firing",   rof: 1.1 },
  volgrad: { side: "red",  name: "Volgrad",  perk: "Everything 10% cheaper", cost: .9 },
  steppe:  { side: "red",  name: "Steppeland", perk: "10% faster units",  spd: 1.1 }
};
function natOf(p) { return p && NATIONS[p.nat] || {}; }

/* ---------------- warheads against armour ---------------- */
const VERSUS = {
  sa:    { none: 1,   wood: .5,  light: .6,  heavy: .25, concrete: .25 },
  he:    { none: .9,  wood: .75, light: .6,  heavy: .25, concrete: 1 },
  ap:    { none: .3,  wood: .75, light: .75, heavy: 1,   concrete: .5 },
  fire:  { none: .9,  wood: 1,   light: .6,  heavy: .25, concrete: .5 },
  hollow:{ none: 1,   wood: .05, light: .05, heavy: .05, concrete: .05 },
  zap:   { none: 1,   wood: 1,   light: 1,   heavy: 1,   concrete: 1 },
  bite:  { none: 1,   wood: 0,   light: 0,   heavy: 0,   concrete: 0 },
  blast: { none: 1,   wood: 1,   light: 1,   heavy: .8,  concrete: 1 }
};
const WARHEAD = { bullet: "sa", chain: "sa", snipe: "hollow", shell: "ap", rocket: "ap", arty: "he", nade: "he", flame: "fire", zap: "zap", bite: "bite", torp: "ap", depth: "ap", flak: "he", bomb: "blast" };
function versus(type, armor) { const w = VERSUS[type] || VERSUS[WARHEAD[type]] || VERSUS.he; return w[armor] || 0; }

/* ---------------- units ---------------- */
const _s = v => v * 8;
const U = {
  // infantry
  rifle:     { name: "Rifle Infantry", cat: "inf", cost: 100, hp: 50, speed: _s(4), armor: "none", sight: 4, r: 5, req: ["barracks"], wp: { dmg: 15, rof: 20 * IC_R, range: 3, type: "bullet" } },
  grenadier: { name: "Grenadier", side: "red", cat: "inf", cost: 160, hp: 50, speed: _s(5), armor: "none", sight: 4, r: 5, req: ["barracks"], wp: { dmg: 50, rof: 60 * IC_R, range: 4, type: "nade", splash: 26 } },
  rocket:    { name: "Rocket Soldier", cat: "inf", cost: 300, hp: 45, speed: _s(3), armor: "none", sight: 4, r: 5, req: ["barracks"], wp: { dmg: 35, rof: 50 * IC_R, range: 5, type: "rocket" }, wp2: { dmg: 50, rof: 50 * IC_R, range: 7.5, type: "rocket", aa: "only" } },
  flamer:    { name: "Flame Trooper", side: "red", cat: "inf", cost: 300, hp: 40, speed: _s(3), armor: "none", sight: 4, r: 5, req: ["barracks", "tech"], explode: true, wp: { dmg: 70, rof: 50 * IC_R, range: 3.5, type: "flame", splash: 30 } },
  engineer:  { name: "Engineer", cat: "inf", cost: 500, hp: 25, speed: _s(4), armor: "none", sight: 4, r: 5, req: ["barracks"], engineer: true },
  dog:       { name: "Attack Dog", side: "red", cat: "inf", cost: 200, hp: 20, speed: _s(10), armor: "none", sight: 5, r: 5, from: "kennel", req: ["kennel"], dog: true, wp: { dmg: 100, rof: 10 * IC_R, range: 1.4, type: "bite" } },
  medic:     { name: "Field Medic", side: "blue", cat: "inf", cost: 800, hp: 80, speed: _s(4), armor: "none", sight: 3, r: 5, req: ["barracks"], medic: true },
  spy:       { name: "Spy", side: "blue", cat: "inf", cost: 500, hp: 25, speed: _s(4), armor: "none", sight: 5, r: 5, req: ["barracks", "radar"], spy: true },
  thief:     { name: "Thief", side: "blue", cat: "inf", cost: 500, hp: 25, speed: _s(4), armor: "none", sight: 5, r: 5, req: ["barracks", "tech"], thief: true },
  commando:  { name: "Commando", cat: "inf", cost: 1200, hp: 100, speed: _s(5), armor: "none", sight: 6, r: 5, req: ["barracks", "tech"], c4: true, limit: 1, wp: { dmg: 50, rof: 7 * IC_R, range: 5.75, type: "snipe" } },
  // vehicles
  buggy:     { name: "Scout Jeep", side: "blue", cat: "veh", cost: 600, hp: 150, speed: _s(10), armor: "light", sight: 6, r: 10, turn: 7, req: ["factory"], turret: true, wp: { dmg: 15, rof: 20 * IC_R, range: 4, type: "bullet" } },
  ltank:     { name: "Light Tank", side: "blue", cat: "veh", cost: 700, hp: 300, speed: _s(9), armor: "heavy", sight: 4, r: 11, turn: 4.5, req: ["factory"], turret: true, crush: true, wp: { dmg: 25, rof: 40 * IC_R, range: 4, type: "shell" } },
  mtank:     { name: "Medium Tank", side: "blue", cat: "veh", cost: 800, hp: 400, speed: _s(8), armor: "heavy", sight: 5, r: 12, turn: 4, req: ["factory"], turret: true, crush: true, wp: { dmg: 30, rof: 50 * IC_R, range: 4.75, type: "shell" } },
  htank:     { name: "Heavy Tank", side: "red", cat: "veh", cost: 950, hp: 400, speed: _s(7), armor: "heavy", sight: 5, r: 13, turn: 4, req: ["factory"], turret: true, crush: true, wp: { dmg: 60, rof: 70 * IC_R, range: 4.75, type: "shell", twin: true } },
  titan:     { name: "Titan Tank", side: "red", cat: "veh", cost: 1700, hp: 600, speed: _s(4), armor: "heavy", sight: 6, r: 16, turn: 3, req: ["factory", "tech"], turret: true, crush: true, heal: true, wp: { dmg: 80, rof: 80 * IC_R, range: 4.75, type: "shell", twin: true }, wp2: { dmg: 75, rof: 80 * IC_R, range: 5, type: "rocket", wh: "he", salvo: 2, splash: 26, aa: true, vsInf: true } },
  apc:       { name: "APC", side: "blue", cat: "veh", cost: 800, hp: 200, speed: _s(10), armor: "heavy", sight: 5, r: 12, turn: 5, req: ["factory", "barracks"], turret: true, crush: true, carry: 5, infOnly: true, wp: { dmg: 15, rof: 20 * IC_R, range: 4, type: "bullet" } },
  arty:      { name: "Artillery", side: "blue", cat: "veh", cost: 600, hp: 75, speed: _s(6), armor: "light", sight: 5, r: 12, turn: 3, req: ["factory"], crush: true, wp: { dmg: 150, rof: 65 * IC_R, range: 6.5, min: 1.5, type: "arty", splash: 34 } },
  scud:      { name: "Long Rocket Truck", side: "red", cat: "veh", cost: 700, hp: 150, speed: _s(7), armor: "light", sight: 5, r: 13, turn: 3, req: ["factory", "radar"], wp: { dmg: 500, rof: 330 * IC_R, range: 10, min: 2.5, type: "arty", big: true, splash: 58 } },
  minelayer: { name: "Mine Layer", cat: "veh", cost: 800, hp: 100, speed: _s(9), armor: "heavy", sight: 5, r: 12, turn: 4, req: ["factory", "depot"], crush: true, mines: 5 },
  jammer:    { name: "Radar Jammer", side: "blue", cat: "veh", cost: 600, hp: 110, speed: _s(9), armor: "light", sight: 7, r: 12, turn: 4, req: ["factory", "radar"], jam: 15 },
  shroud:    { name: "Shroud Truck", side: "blue", cat: "veh", cost: 600, hp: 110, speed: _s(9), armor: "light", sight: 4, r: 12, turn: 4, req: ["factory", "tech"], gap: 5 },
  harvester: { name: "Ore Truck", cat: "veh", cost: 1400, hp: 600, speed: _s(6), armor: "heavy", sight: 4, r: 14, turn: 3.5, req: ["refinery", "factory"], harvester: true, crush: true },
  mcv:       { name: "MCV", cat: "veh", cost: 2500, hp: 600, speed: _s(6), armor: "light", sight: 4, r: 16, turn: 3, req: ["factory", "depot"], mcv: true, crush: true },
  // aircraft
  hawk:      { name: "Hawk Gunship", side: "blue", cat: "air", cost: 1200, hp: 225, speed: _s(16), armor: "heavy", sight: 5, r: 14, from: "helipad", req: ["helipad"], air: true, ammo: 6, wp: { dmg: 40, rof: 60 * IC_R * .5, range: 4, type: "rocket", wh: "ap" } },
  bear:      { name: "Bear Gunship", side: "red", cat: "air", cost: 1200, hp: 225, speed: _s(12), armor: "heavy", sight: 5, r: 15, from: "helipad", req: ["helipad"], air: true, ammo: 12, wp: { dmg: 40, rof: 3 * IC_R * 3, range: 5, type: "chain" } },
  copter:    { name: "Cargo Copter", cat: "air", cost: 1200, hp: 90, speed: _s(12), armor: "light", sight: 4, r: 17, from: "helipad", req: ["helipad"], air: true, ammo: 0, carry: 5, infOnly: true },
  yak:       { name: "Strafe Plane", side: "red", cat: "air", cost: 800, hp: 60, speed: _s(16), armor: "light", sight: 5, r: 13, from: "airfield", req: ["airfield"], air: true, plane: true, ammo: 15, wp: { dmg: 40, rof: 3 * IC_R, range: 5, type: "chain" } },
  mig:       { name: "Comet Jet", side: "red", cat: "air", cost: 1200, hp: 50, speed: _s(20), armor: "light", sight: 5, r: 14, from: "airfield", req: ["airfield"], air: true, plane: true, ammo: 3, wp: { dmg: 100, rof: 8 * IC_R, range: 6, type: "rocket", wh: "ap" } },
  // ships
  gunboat:   { name: "Gunboat", side: "blue", cat: "sea", cost: 500, hp: 200, speed: _s(9), armor: "heavy", sight: 7, r: 12, turn: 3.5, from: "shipyard", req: ["shipyard"], sea: true, turret: true, sonar: true, wp: { dmg: 25, rof: 60 * IC_R, range: 5.5, type: "shell" }, wp2: { dmg: 80, rof: 60 * IC_R, range: 5, type: "depth", sub: "only" } },
  destroyer: { name: "Destroyer", side: "blue", cat: "sea", cost: 1000, hp: 400, speed: _s(6), armor: "heavy", sight: 6, r: 17, turn: 2.5, from: "shipyard", req: ["shipyard"], sea: true, turret: true, sonar: true, wp: { dmg: 30, rof: 60 * IC_R, range: 9, type: "rocket", salvo: 2, aa: true }, wp2: { dmg: 80, rof: 60 * IC_R, range: 5, type: "depth", sub: "only" } },
  cruiser:   { name: "Cruiser", side: "blue", cat: "sea", cost: 2000, hp: 700, speed: _s(4), armor: "heavy", sight: 7, r: 21, turn: 1.8, from: "shipyard", req: ["shipyard", "tech"], sea: true, turret: true, wp: { dmg: 420, rof: 160 * IC_R, range: 18, min: 3, type: "arty", big: true, splash: 52 } },
  sub:       { name: "Submarine", side: "red", cat: "sea", cost: 950, hp: 120, speed: _s(6), armor: "light", sight: 6, r: 14, turn: 3, from: "subpen", req: ["subpen"], sea: true, stealth: true, sonar: true, wp: { dmg: 90, rof: 60 * IC_R, range: 9, type: "torp" } },
  transport: { name: "Transport", cat: "sea", cost: 700, hp: 350, speed: _s(9), armor: "heavy", sight: 6, r: 15, turn: 2.5, from: "shipyard|subpen", req: [], sea: true, carry: 5 },
  // mission people and trucks (never on the build list)
  prof:      { name: "Professor", cat: "inf", cost: 0, hp: 40, speed: _s(4), armor: "none", sight: 3, r: 5, req: ["yard"], civ: true, noBuild: true },
  truck:     { name: "Supply Truck", cat: "veh", cost: 500, hp: 220, speed: _s(7), armor: "light", sight: 4, r: 12, turn: 4, req: ["yard"], civ: true, noBuild: true }
};

/* ---------------- buildings ---------------- */
const B = {
  yard:     { name: "Construction Yard", cat: "bld", w: 3, h: 3, hp: 1000, armor: "heavy", cost: 2500, power: 0, sight: 5, noBuild: true },
  power:    { name: "Power Plant", cat: "bld", w: 2, h: 2, hp: 400, armor: "wood", cost: 300, power: 100, sight: 4, req: [] },
  apower:   { name: "Advanced Power Plant", cat: "bld", w: 3, h: 2, hp: 700, armor: "wood", cost: 500, power: 200, sight: 4, req: ["power", "refinery"] },
  refinery: { name: "Ore Refinery", cat: "bld", w: 3, h: 3, hp: 900, armor: "wood", cost: 2000, power: -30, sight: 6, store: 2000, req: ["power"] },
  oresilo:  { name: "Ore Silo", cat: "bld", w: 1, h: 1, hp: 300, armor: "wood", cost: 150, power: -10, sight: 4, store: 1500, req: ["refinery"] },
  barracks: { name: "Barracks", cat: "bld", w: 2, h: 2, hp: 400, armor: "wood", cost: 300, power: -20, sight: 5, req: ["power"] },
  kennel:   { name: "Kennel", side: "red", cat: "bld", w: 1, h: 1, hp: 400, armor: "wood", cost: 200, power: -10, sight: 4, req: ["barracks"] },
  factory:  { name: "War Factory", cat: "bld", w: 3, h: 3, hp: 1000, armor: "light", cost: 2000, power: -30, sight: 4, req: ["refinery"] },
  shipyard: { name: "Naval Yard", side: "blue", cat: "bld", w: 3, h: 3, hp: 1000, armor: "light", cost: 650, power: -30, sight: 4, req: ["power"], naval: true },
  subpen:   { name: "Sub Pen", side: "red", cat: "bld", w: 3, h: 3, hp: 1000, armor: "light", cost: 650, power: -30, sight: 4, req: ["power"], naval: true },
  radar:    { name: "Radar Dome", cat: "bld", w: 2, h: 2, hp: 1000, armor: "wood", cost: 1000, power: -40, sight: 10, req: ["refinery"] },
  depot:    { name: "Service Depot", cat: "bld", w: 3, h: 3, hp: 800, armor: "wood", cost: 1200, power: -30, sight: 5, req: ["factory"], flat: true },
  helipad:  { name: "Helipad", cat: "bld", w: 2, h: 2, hp: 800, armor: "wood", cost: 1500, power: -10, sight: 5, req: ["radar"] },
  airfield: { name: "Airfield", side: "red", cat: "bld", w: 3, h: 2, hp: 1000, armor: "heavy", cost: 600, power: -30, sight: 7, req: ["radar"] },
  tech:     { name: "Tech Centre", cat: "bld", w: 2, h: 2, hp: 500, armor: "wood", cost: 1500, power: -150, sight: 10, req: ["factory", "radar"] },
  // special
  warp:     { name: "Warp Sphere", side: "blue", cat: "def", w: 2, h: 2, hp: 400, armor: "wood", cost: 2800, power: -200, sight: 10, req: ["tech"], limit: 1 },
  shield:   { name: "Iron Shield", side: "red", cat: "def", w: 2, h: 2, hp: 400, armor: "wood", cost: 2800, power: -200, sight: 10, req: ["tech"], limit: 1 },
  silo:     { name: "Missile Silo", cat: "def", w: 2, h: 1, hp: 400, armor: "heavy", cost: 2500, power: -100, sight: 5, req: ["tech"], limit: 1 },
  gapgen:   { name: "Shroud Generator", side: "blue", cat: "def", w: 1, h: 1, hp: 1000, armor: "wood", cost: 500, power: -60, sight: 10, req: ["tech"], gap: 9 },
  // defences
  sandbag:  { name: "Sandbags", side: "blue", cat: "def", w: 1, h: 1, hp: 100, armor: "none", cost: 25, power: 0, sight: 1, req: [], wall: true },
  fence:    { name: "Barbed Wire", side: "red", cat: "def", w: 1, h: 1, hp: 80, armor: "none", cost: 25, power: 0, sight: 1, req: [], wall: true },
  wall:     { name: "Concrete Wall", cat: "def", w: 1, h: 1, hp: 300, armor: "concrete", cost: 100, power: 0, sight: 1, req: ["barracks"], wall: true },
  pillbox:  { name: "Pillbox", side: "blue", cat: "def", w: 1, h: 1, hp: 400, armor: "wood", cost: 400, power: -15, sight: 5, req: ["barracks"], wp: { dmg: 40, rof: 40 * IC_R, range: 5, type: "bullet", splash: 20 } },
  hbox:     { name: "Hidden Pillbox", side: "blue", cat: "def", w: 1, h: 1, hp: 600, armor: "wood", cost: 600, power: -15, sight: 5, req: ["barracks"], camo: true, wp: { dmg: 40, rof: 40 * IC_R, range: 5, type: "bullet", splash: 20 } },
  turret:   { name: "Gun Turret", side: "blue", cat: "def", w: 1, h: 1, hp: 400, armor: "heavy", cost: 600, power: -40, sight: 6, req: ["barracks"], turret: true, wp: { dmg: 40, rof: 50 * IC_R, range: 6, type: "shell" } },
  flakgun:  { name: "AA Gun", side: "blue", cat: "def", w: 1, h: 2, hp: 400, armor: "heavy", cost: 600, power: -50, sight: 6, req: ["radar"], turret: true, needPower: true, wp: { dmg: 25, rof: 10 * IC_R, range: 7, type: "flak", aa: "only" } },
  ftower:   { name: "Flame Tower", side: "red", cat: "def", w: 1, h: 1, hp: 400, armor: "heavy", cost: 600, power: -20, sight: 6, req: ["barracks"], explode: true, wp: { dmg: 125, rof: 80 * IC_R, range: 4, type: "flame", splash: 34 } },
  zap:      { name: "Lightning Tower", side: "red", cat: "def", w: 1, h: 2, hp: 400, armor: "heavy", cost: 1500, power: -150, sight: 8, req: ["factory"], needPower: true, wp: { dmg: 100, rof: 120 * IC_R, range: 8.5, type: "zap", burst: 1 } },
  sam:      { name: "SAM Site", side: "red", cat: "def", w: 2, h: 1, hp: 400, armor: "heavy", cost: 750, power: -20, sight: 5, req: ["radar"], turret: true, needPower: true, wp: { dmg: 50, rof: 20 * IC_R, range: 7.5, type: "rocket", aa: "only", wh: "ap" } },
  // decoys: look real to the enemy, fall over at a touch
  fakeyard:    { name: "Decoy Yard", side: "blue", cat: "def", w: 3, h: 3, hp: 30, armor: "wood", cost: 50, power: -2, sight: 4, req: ["barracks"], fake: "yard" },
  fakefactory: { name: "Decoy Factory", side: "blue", cat: "def", w: 3, h: 3, hp: 30, armor: "wood", cost: 50, power: -2, sight: 4, req: ["barracks"], fake: "factory" },
  fakeradar:   { name: "Decoy Radar", side: "blue", cat: "def", w: 2, h: 2, hp: 30, armor: "wood", cost: 50, power: -2, sight: 4, req: ["barracks"], fake: "radar" },
  // things that belong to nobody
  prison:   { name: "Prison Block", cat: "civ", w: 2, h: 2, hp: 300, armor: "wood", cost: 0, power: 0, sight: 3, noBuild: true },
  barrel:   { name: "Fuel Barrels", cat: "civ", w: 1, h: 1, hp: 10, armor: "none", cost: 0, power: 0, sight: 0, noBuild: true, civ: true, explode: true },
  hut:      { name: "House", cat: "civ", w: 2, h: 1, hp: 250, armor: "wood", cost: 0, power: 0, sight: 0, noBuild: true, civ: true },
  farm:     { name: "Farmhouse", cat: "civ", w: 2, h: 2, hp: 350, armor: "wood", cost: 0, power: 0, sight: 0, noBuild: true, civ: true },
  church:   { name: "Chapel", cat: "civ", w: 2, h: 2, hp: 400, armor: "wood", cost: 0, power: 0, sight: 0, noBuild: true, civ: true }
};
function defOf(t) { return U[t] || B[t]; }
const BUILD_RATE = 35;                                  // $ of work a second from one factory
function buildTime(def) { return Math.max(2, def.cost / BUILD_RATE); }
function costOf(p, def) { return Math.round(def.cost * (natOf(p).cost || 1)); }

/* which buildings can make a thing: any one of these */
const PRODUCER = { bld: "yard", def: "yard", inf: "barracks", veh: "factory", air: "helipad", sea: "shipyard" };
function makersOf(def) { return (def.from || PRODUCER[def.cat] || "yard").split("|"); }
const IS_MAKER = { barracks: 1, kennel: 1, factory: 1, helipad: 1, airfield: 1, shipyard: 1, subpen: 1 };

/* ---------------- the build strips: buildings on the left, everything else on the right ---------------- */
const STRIP_L = ["power", "apower", "refinery", "oresilo", "barracks", "kennel", "factory", "radar", "shipyard", "subpen", "depot", "helipad", "airfield", "tech",
  "sandbag", "fence", "wall", "pillbox", "hbox", "turret", "ftower", "flakgun", "zap", "sam", "gapgen", "warp", "shield", "silo", "fakeyard", "fakefactory", "fakeradar"];
const STRIP_R = ["rifle", "grenadier", "rocket", "engineer", "dog", "medic", "flamer", "spy", "thief", "commando",
  "buggy", "ltank", "mtank", "htank", "titan", "apc", "arty", "scud", "harvester", "minelayer", "jammer", "shroud", "mcv",
  "hawk", "bear", "yak", "mig", "copter", "gunboat", "destroyer", "cruiser", "sub", "transport"];

/* ---------------- special powers ---------------- */
// need: building that must stand and be powered. charge in seconds. side: who gets it
const POWERS = {
  spyplane: { name: "Spy Plane", need: "airfield", charge: 3 * IC_MIN, icon: "📷", tip: "Tap where to photograph" },
  paras:    { name: "Paratroopers", need: "airfield", charge: 7 * IC_MIN, icon: "🪂", tip: "Tap where to drop 5 riflemen" },
  parabomb: { name: "Parabombs", need: "airfield", also: "tech", charge: 14 * IC_MIN, icon: "💣", tip: "Tap where to bomb" },
  gps:      { name: "GPS Satellite", need: "tech", side: "blue", charge: 8 * IC_MIN, icon: "🛰", auto: true },
  sonar:    { name: "Sonar Pulse", need: "", spyOnly: true, charge: 10 * IC_MIN, icon: "〰", instant: true },
  warp:     { name: "Warp Vehicle", need: "warp", charge: 7 * IC_MIN, icon: "🌀", tip: "Tap one of your vehicles, then where to send it" },
  shield:   { name: "Iron Shield", need: "shield", charge: 11 * IC_MIN, icon: "🛡", tip: "Tap a vehicle or building to protect" },
  nuke:     { name: "Atomic Missile", need: "silo", charge: 13 * IC_MIN, icon: "☢", tip: "Tap where to fire the missile" }
};
const POWER_IDS = Object.keys(POWERS);

/* ---------------- crates ---------------- */
const CRATES = [["money", 40], ["reveal", 6], ["hide", 4], ["heal", 10], ["armour", 9], ["fire", 9], ["speed", 9], ["unit", 14], ["squad", 6], ["boom", 7], ["power", 5]];

/* ---------------- computer strength levels 0..5 ---------------- */
const AIL = [
  { name: "Very easy", income: .7, speed: .55, first: 780, every: 420, wave: 3, grow: 1, cap: 10, defs: 1 },
  { name: "Easy",      income: .85, speed: .7, first: 600, every: 330, wave: 4, grow: 1, cap: 14, defs: 2 },
  { name: "Normal",    income: 1,  speed: 1,   first: 440, every: 250, wave: 6, grow: 2, cap: 26, defs: 4 },
  { name: "Hard",      income: 1.3, speed: 1.3, first: 330, every: 190, wave: 8, grow: 2, cap: 36, defs: 6 },
  { name: "Brutal",    income: 1.7, speed: 1.7, first: 250, every: 150, wave: 10, grow: 3, cap: 48, defs: 8 },
  { name: "Insane",    income: 2.2, speed: 2.2, first: 180, every: 115, wave: 12, grow: 4, cap: 60, defs: 10 }
];
/* start units are written for both sides; swap to what each side really has */
const SWAP = {
  blue: { htank: "mtank", grenadier: "rifle", scud: "arty", titan: "mtank", dog: "rifle", yak: "hawk", mig: "hawk" },
  red:  { ltank: "htank", mtank: "htank", arty: "scud", buggy: "htank", apc: "htank", medic: "grenadier" }
};
function forSide(side, t) { return (SWAP[side] || {})[t] || t; }

/* ---------------- campaign ---------------- */
// lvl = enemy strength on Normal (Easy is one lower, Hard one higher).
// goal: none = destroy everything. Others are run by iron-extra.js.
const MISSIONS = [
  { name: "First Strike", sub: "Wipe out a small enemy camp", size: 40, theme: "green", layout: "open", ore: 1, seed: 101,
    you: { start: "army", units: ["ltank", "ltank", "ltank", "ltank", "rifle", "rifle", "rifle", "rifle", "rifle", "rifle", "rocket", "rocket"] },
    foes: [{ start: "outpost", lvl: 0 }],
    brief: "Commander, welcome to the front.\n\nThe enemy has built a small camp to the north east. You have a few tanks and soldiers.\n\nDrag a box round your units or press Army to grab them all, then tap an enemy to attack. Tanks can drive straight over soldiers. Shoot fuel barrels when enemies stand next to them.\n\nDestroy everything in the camp." },
  { name: "Dig In", sub: "Build your first base", size: 48, theme: "green", layout: "open", ore: 1.2, seed: 202,
    you: { start: "mcv", credits: 6000, units: ["ltank", "rifle", "rifle", "rifle"] },
    foes: [{ start: "base1", lvl: 0 }],
    brief: "Time to build a base.\n\nSelect your MCV and tap it again to deploy. Then use the left strip: Power Plant first, then an Ore Refinery so your Ore Truck can make money. When the refinery fills up you will need Ore Silos.\n\nBuild Barracks and a War Factory, make an army, and destroy the enemy base." },
  { name: "The Professor", sub: "Commando rescue. No base, no backup", size: 48, theme: "green", layout: "lakes", ore: .7, seed: 303,
    you: { start: "army", units: ["commando", "rifle", "rifle", "rocket"] }, goal: { type: "rescue" },
    foes: [{ start: "prison", lvl: 1, passive: true }],
    brief: "Professor Halberd is held inside an enemy camp. You have one Commando and a handful of soldiers.\n\nThe Commando drops soldiers from long range and blows up any building she touches. Fuel barrels do the rest.\n\nBlow open the prison, then walk the Professor back to the flare where you started. If the Professor or the Commando is lost, the mission fails." },
  { tod: "dusk", name: "River Crossing", sub: "Only a few places to cross", size: 60, theme: "green", layout: "river", ore: 1, seed: 404,
    you: { start: "mcv", credits: 6000, units: ["ltank", "ltank", "rocket", "rifle", "rifle"] },
    foes: [{ start: "base1", lvl: 2 }],
    brief: "A wide river splits the map. Your tanks can only cross at the bridges and the shallow ford.\n\nGuard the crossings with towers, then push across.\n\nA Radar Dome turns on the map." },
  { name: "Convoy", sub: "Get the supply trucks through", size: 60, theme: "desert", layout: "open", ore: 1, seed: 505,
    you: { start: "army", units: ["ltank", "ltank", "ltank", "mtank", "mtank", "rocket", "rocket", "rifle", "rifle", "rifle", "rifle", "engineer"] }, goal: { type: "convoy", trucks: 4, need: 2 },
    foes: [{ start: "base1", lvl: 1, passive: true }],
    brief: "Four supply trucks must cross the desert to the flare at the far corner. Enemy patrols are waiting along the road.\n\nScout ahead with your tanks and clear the way before you move the trucks. At least two must get through." },
  { tod: "night", name: "Hold the Line", sub: "Survive for 12 minutes", size: 52, theme: "green", layout: "open", ore: 1.3, seed: 606, survive: 720,
    you: { start: "base", credits: 6000, units: ["ltank", "ltank", "rocket", "rocket", "rifle", "rifle"] },
    foes: [{ start: "base2", lvl: 3, rush: true }], reinf: [{ t: 240, units: ["ltank", "ltank", "rocket", "rocket"] }, { t: 480, units: ["mtank", "mtank", "mtank"] }],
    brief: "Big attacks are coming. Our reinforcements need 12 minutes to get here.\n\nBuild towers and keep your tanks near the base. Watch your power: a Lightning Tower or radar with no power is no use.\n\nStay alive." },
  { weather: "rain", name: "Two Fronts", sub: "Two enemy bases", size: 64, theme: "green", layout: "lakes", ore: 1.1, seed: 707,
    you: { start: "mcv", credits: 8000, units: ["ltank", "ltank", "ltank", "rocket", "rocket", "rifle", "rifle"] },
    foes: [{ start: "base1", lvl: 1 }, { start: "base1", lvl: 2 }],
    brief: "Two enemy commanders are working together. Expect attacks from two sides.\n\nBeat the weaker one first, then turn on the other." },
  { weather: "snow", name: "Steal the Secrets", sub: "Capture the Tech Centre in one piece", size: 64, theme: "snow", layout: "canyon", ore: 1, seed: 808,
    you: { start: "mcv", credits: 7000, units: ["htank", "ltank", "ltank", "rocket", "rocket", "engineer"] }, goal: { type: "capture", what: "tech" },
    foes: [{ start: "base3", lvl: 2 }],
    brief: "We need what is inside the enemy Tech Centre. Do not destroy it.\n\nEngineers can only take over a building once its health bar is red. An Engineer that walks into a healthy building damages it instead. So shoot it down to red, then send an Engineer in, or send several Engineers.\n\nCapture the Tech Centre." },
  { tod: "night", name: "Countdown", sub: "Stop the missile before it launches", size: 64, theme: "desert", layout: "lakes", ore: 1.2, seed: 909,
    you: { start: "base", credits: 9000, units: ["htank", "htank", "ltank", "rocket", "rocket"] }, goal: { type: "sabotage", what: "silo", time: 1500 },
    foes: [{ start: "base3", lvl: 2 }],
    brief: "The enemy is fuelling an atomic missile. In 25 minutes it will launch and the war is over.\n\nBuild up fast, break in and destroy the Missile Silo. Nothing else matters." },
  { weather: "dust", name: "Sand Storm", sub: "Two bases in the dunes", size: 72, theme: "desert", layout: "canyon", ore: 1.1, seed: 1010,
    you: { start: "mcv", credits: 9000, units: ["htank", "htank", "arty", "rocket", "rocket", "rifle", "rifle"] },
    foes: [{ start: "base2", lvl: 2 }, { start: "base2", lvl: 3 }],
    brief: "Two strong bases share this desert. They will both come for you.\n\nBuild a Service Depot to fix your tanks between fights." },
  { tod: "night", weather: "snow", name: "Ice Fortress", sub: "Break the fortress", size: 72, theme: "snow", layout: "river", ore: 1, seed: 1111,
    you: { start: "base", credits: 10000, units: ["htank", "htank", "htank", "arty", "arty", "rocket", "rocket"] },
    foes: [{ start: "base3", lvl: 3 }],
    brief: "The enemy's main fortress sits behind a frozen river, packed with towers.\n\nTowers need power. Knock out the power plants, or wear the towers down from long range, before the tanks go in." },
  { tod: "dusk", weather: "rain", name: "Final Assault", sub: "Three enemies. Win the war", size: 84, theme: "green", layout: "open", ore: 1.2, seed: 1212,
    you: { start: "base", credits: 12000, units: ["htank", "htank", "htank", "ltank", "ltank", "arty", "rocket", "rocket", "rocket", "engineer"] },
    foes: [{ start: "base2", lvl: 2 }, { start: "base2", lvl: 2 }, { start: "base3", lvl: 3 }],
    brief: "This is it, Commander. Three enemy armies hold the last of the land.\n\nDestroy all three to win the war." },
  { weather: "rain", name: "Naval Strike", sub: "Rule the sea", size: 72, theme: "green", layout: "sea", ore: 1.2, seed: 1313,
    you: { start: "base", credits: 12000, units: ["htank", "htank", "ltank", "rocket", "rocket", "rifle", "rifle"] },
    foes: [{ start: "base2", lvl: 2, navy: true }],
    brief: "A great inland sea lies between you and the enemy, and they are building warships.\n\nBlue builds a Naval Yard: Gunboats and Destroyers hunt submarines, Cruisers flatten the shore from far away. Red builds a Sub Pen: Submarines strike unseen.\n\nDestroy the enemy base." },
  { tod: "dusk", name: "Island Fortress", sub: "No bridges. Get across the water", size: 72, theme: "desert", layout: "islands", ore: 1.3, seed: 1414,
    you: { start: "base", credits: 14000, units: ["htank", "ltank", "ltank", "rocket", "rocket", "rifle", "rifle", "engineer"] },
    foes: [{ start: "base2", lvl: 2, navy: true }],
    brief: "The enemy has built a fortress on an island. There is no way across by land.\n\nBuild a Naval Yard or Sub Pen and a Transport. Load it, sail to the island and press Unload. A Cargo Copter can carry soldiers over the water too.\n\nDestroy the enemy." }
];
