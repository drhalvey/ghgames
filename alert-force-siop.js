/* Alert Force 1962: WAR ROOM (SIOP mode)
   Ed's request, 29/11/2026: "a SIOP mode where we can see the major
   strategies for nuclear war and we can pick one and see how it goes".
   The player picks one of six real strategies of the time, then watches it
   play out on a 1960s plotting board in a 3D war room, making two or three
   choices along the way. History-level, publicly known descriptions only.
   Strikes are abstract (markers, rings, simple counts), no casualties.
   Every path ends with the same lesson: a nuclear war cannot be won.
   Loaded by alert-force.html (deferred); uses window.AF (S save, G.noRender). */
(function () {
"use strict";
var AF, S, KEY = "alertforce-save", LBGAME = "alert-force-warroom";
var D2R = Math.PI / 180, TAU = Math.PI * 2;
var TOUCH = (window.matchMedia && matchMedia("(pointer:coarse)").matches) || ("ontouchstart" in window && navigator.maxTouchPoints > 0);
function $(id) { return document.getElementById(id); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function fmt(n) { return Math.round(n).toLocaleString("en-GB"); }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

/* ======================= places on the board =======================
   side: us (US and allies) / su (USSR and allies). kind: mil, city, sub, site (launch site that is also a target) */
var PL = {
  // US and allies
  omaha:     { n: "SAC HQ Omaha", lon: -96, lat: 41.2, side: "us", kind: "mil" },
  malmstrom: { n: "Minuteman field", lon: -111.2, lat: 47.5, side: "us", kind: "mil" },
  warren:    { n: "Atlas field", lon: -104.8, lat: 41.1, side: "us", kind: "mil" },
  lowry:     { n: "Titan field", lon: -104.4, lat: 39.4, side: "us", kind: "mil" },
  fairchild: { n: "Fairchild AFB", lon: -117.6, lat: 47.6, side: "us", kind: "mil" },
  loring:    { n: "Loring AFB", lon: -67.9, lat: 46.9, side: "us", kind: "mil" },
  barksdale: { n: "Barksdale AFB", lon: -93.7, lat: 32.5, side: "us", kind: "mil" },
  castle:    { n: "Castle AFB", lon: -120.6, lat: 37.4, side: "us", kind: "mil" },
  homestead: { n: "Homestead AFB", lon: -80.4, lat: 25.5, side: "us", kind: "mil" },
  thule:     { n: "Thule radar", lon: -68.7, lat: 76.5, side: "us", kind: "mil" },
  holyloch:  { n: "Holy Loch", lon: -4.9, lat: 56, side: "us", kind: "mil" },
  vforce:    { n: "V-bomber base", lon: -0.5, lat: 53.2, side: "us", kind: "mil" },
  jupiter:   { n: "Jupiter missiles", lon: 27.2, lat: 38.4, side: "us", kind: "mil" },
  washington:{ n: "Washington", lon: -77, lat: 38.9, side: "us", kind: "city" },
  newyork:   { n: "New York", lon: -74, lat: 40.7, side: "us", kind: "city" },
  chicago:   { n: "Chicago", lon: -87.6, lat: 41.9, side: "us", kind: "city" },
  la:        { n: "Los Angeles", lon: -118.2, lat: 34, side: "us", kind: "city" },
  london:    { n: "London", lon: -0.1, lat: 51.5, side: "us", kind: "city" },
  paris:     { n: "Paris", lon: 2.35, lat: 48.85, side: "us", kind: "city" },
  polarisN:  { n: "Polaris sub", lon: 4, lat: 69, side: "us", kind: "sub" },
  polarisM:  { n: "Polaris sub", lon: 32, lat: 34.5, side: "us", kind: "sub" },
  polarisP:  { n: "Polaris sub", lon: 160, lat: 40, side: "us", kind: "sub" },
  // USSR and allies
  moscow:    { n: "Moscow", lon: 37.6, lat: 55.75, side: "su", kind: "city" },
  leningrad: { n: "Leningrad", lon: 30.3, lat: 59.9, side: "su", kind: "city" },
  kiev:      { n: "Kiev", lon: 30.5, lat: 50.4, side: "su", kind: "city" },
  sverdlovsk:{ n: "Sverdlovsk", lon: 60.6, lat: 56.8, side: "su", kind: "city" },
  novosib:   { n: "Novosibirsk", lon: 82.9, lat: 55, side: "su", kind: "city" },
  beijing:   { n: "Beijing", lon: 116.4, lat: 39.9, side: "su", kind: "city", china: 1 },
  shenyang:  { n: "Shenyang", lon: 123.4, lat: 41.8, side: "su", kind: "city", china: 1 },
  plesetsk:  { n: "Plesetsk rockets", lon: 40.6, lat: 62.9, side: "su", kind: "mil" },
  tyuratam:  { n: "Tyuratam rockets", lon: 63.3, lat: 45.9, side: "su", kind: "mil" },
  engels:    { n: "Engels bombers", lon: 46.2, lat: 51.5, side: "su", kind: "mil" },
  olenya:    { n: "Olenya bombers", lon: 33.4, lat: 68.2, side: "su", kind: "mil" },
  ukrainka:  { n: "Ukrainka bombers", lon: 128, lat: 51.2, side: "su", kind: "mil" },
  severo:    { n: "Severomorsk fleet", lon: 33.4, lat: 69.1, side: "su", kind: "mil" },
  chinaAir:  { n: "Chinese airfield", lon: 112.5, lat: 37.8, side: "su", kind: "mil", china: 1 },
  cubaW:     { n: "Missile site (Cuba)", lon: -83.1, lat: 22.7, side: "su", kind: "mil" },
  cubaE:     { n: "Missile site (Cuba)", lon: -80.1, lat: 22.8, side: "su", kind: "mil" },
  subN:      { n: "Soviet sub", lon: -20, lat: 60, side: "su", kind: "sub" },
  subP:      { n: "Soviet sub", lon: -150, lat: 45, side: "su", kind: "sub" },
  subC:      { n: "Submarine B-59", lon: -68, lat: 26, side: "su", kind: "sub" }
};
var US_MIL = ["omaha", "malmstrom", "warren", "lowry", "fairchild", "loring", "barksdale", "castle", "homestead", "thule", "holyloch", "vforce", "jupiter"];
var US_CITY = ["washington", "newyork", "chicago", "la", "london", "paris"];
var SU_MIL = ["plesetsk", "tyuratam", "engels", "olenya", "ukrainka", "severo", "cubaW", "cubaE"];
var SU_CITY = ["moscow", "leningrad", "kiev", "sverdlovsk", "novosib"];
var CHINA = ["beijing", "shenyang", "chinaAir"];
var US_BOMB = ["fairchild", "loring", "barksdale", "castle"], US_ICBM = ["malmstrom", "warren", "lowry"], US_SUB = ["polarisN", "polarisM", "polarisP"];
var SU_BOMB = ["engels", "olenya", "ukrainka"], SU_ICBM = ["plesetsk", "tyuratam"], SU_SUB = ["subN", "subP"], CUBA = ["cubaW", "cubaE"];
function cat() { var o = []; for (var i = 0; i < arguments.length; i++) o = o.concat(arguments[i]); return o; }

/* ======================= continents (lon, lat), rough 1960s plotting board ======================= */
var LAND = [
 // North America
 [-168,66,-162,70,-156,71.3,-141,69.6,-128,70,-115,68.5,-95,68,-85,69.5,-82,66,-90,64,-94,59,-92,57,-85,55,-80,52,-78,56,-77,60,-73,62,-65,60,-61,56,-56,52,-59,47.5,-65,45,-67,44.5,-70,41.5,-74,40.5,-76,37,-75.5,35,-81,31.5,-80,27,-80.4,25.2,-82,26.5,-83,29.5,-85,30,-89,30.3,-94,29.5,-97.3,27.5,-97.5,22,-95,18.5,-91,18.8,-90.5,21,-87,21.5,-88,16,-83.5,15,-83.5,11,-79.5,9,-77.5,8,-72,12,-64,10.7,-60,8.5,-52,5,-50,0,-44,-2.5,-35,-5.5,-39,-13,-41,-22,-48,-26,-60,-30,-80,-30,-81,-6,-80,-1,-78,2.5,-77.5,7,-80,7.5,-83,8.5,-86,12,-91.5,14,-96,15.7,-105.5,20,-105.5,23,-109.5,26.5,-112.5,29.5,-114.7,31.5,-112.5,28,-110,24,-112,25,-115,28,-117,32.5,-120.5,34.5,-124,40.4,-124,46,-124.7,48.4,-127.5,50.5,-131,54,-134,58,-139,59.8,-146,60.7,-152,59,-157,57,-162,55,-158,58.5,-162,59.8,-165,62.5,-164.5,63.2,-168,65.6],
 // Canadian Arctic islands
 [-80,73.5,-68,70.5,-62,66.5,-65,63,-72,62.5,-78,64.5,-74,68,-84,70,-89,72],
 [-120,77,-100,79,-80,83,-62,82.5,-75,78,-80,76,-95,74.5,-110,72.5,-120,71.5,-125,74],
 // Greenland, Iceland
 [-73,78,-60,82,-40,83.5,-22,82,-18,77,-21,71,-26,68.5,-40,65,-43,60,-48,61,-53,66,-55,70,-58,75.5,-66,76.5],
 [-24,65.5,-22,66.4,-16,66.5,-13.5,65,-18,63.4,-22.5,63.8],
 // Britain, Ireland
 [-5.7,50,1.4,51.2,1.7,52.7,0,53.5,-1.5,55,-2,56,-1.8,57.6,-3,58.6,-5,58.6,-6.2,57,-5.6,55.3,-4.8,54.6,-3.2,54.2,-3,53.3,-4.6,52.8,-4.2,51.6],
 [-10,51.6,-6.2,52.2,-6,54.5,-8,55.3,-10,54.2],
 // Europe, Africa and Asia
 [-9,43,-9,37,-6,36,-5.6,36.1,-2,36.7,0.5,38.5,3,42,3.5,43.3,6,43,9,44.3,10.5,43,12.5,41.5,16,38,15.7,40,18.5,40.2,16,41.5,13.5,43.6,12.3,45.3,13.7,45.5,15.5,43.5,19.5,41.8,19.4,40.3,21,38,23,36.5,24,38,23,40.3,26,40.8,26.5,38.5,27.5,37,30,36.2,36,36.6,35.8,34.5,34.9,32.5,34.3,31.3,32,31.2,29,30.9,25,31.7,20,32,19,30.3,15.5,31.5,11.5,33,10.2,36.5,9.5,37.3,3,36.8,-2,35.1,-5.9,35.8,-9.8,30,-13,27.5,-17,21,-17.2,14.7,-15,10.5,-8,4.5,-2,4.7,5,6,9,4,9.5,1,9,-2,12,-6,13.5,-12,12,-18,14.5,-23,16.5,-28.6,18.5,-34.2,26,-33.7,31,-29,35.5,-24,40.5,-15,39.5,-5,41.5,-1.5,46,2,51,10.5,51,12,44,10.5,43.3,12.6,45,12.8,52,16,57,18.5,59.8,22.5,56.5,24.5,56,26.3,51.5,24.2,50,26.5,48,29.5,50,30,51.5,27.8,56.5,27.1,61.5,25.2,66.5,25.4,68.5,23.5,70.5,21,72.8,19,73.5,15.5,75.5,11,77.5,8,80,10,80.3,15.5,83.5,18,86.5,20,88.2,21.7,91.5,22.5,92.5,20.5,94.5,16,97.5,16.5,98.5,12,98.5,8,100.3,6,103.5,1.3,101,3,100.3,7.5,102,12.5,104.5,10.5,106.5,9.5,109,11.5,108.5,15.5,106,19,107.5,21.5,110,20.5,111,21.5,114,22.3,117,23.5,119.5,26,121.8,30.5,121,32,120.3,34.5,119.2,35,122.5,37,121,37.7,118,38,117.8,39.2,121,40.9,121.8,39,124.3,39.9,125.3,37.7,126.5,34.5,129.3,35.2,129.5,37,128.5,38.6,127.5,39.8,129.7,41,130.7,42.3,132,43.2,135.5,43.8,138.5,47,140.4,50,140.7,53,137.5,54,135,54.7,138,56.5,142.5,59.3,148,59.4,152,59,155,59.3,157,57.8,156,51,160,53,163,56,162,58,163.5,59.8,170,60,174,62,178,64.5,182,65.3,187,66,190,67,180,68.8,172,69.8,161,69.6,155,71,146,72.3,140,72.5,130,71,128,72.7,113,73.7,110,76.5,104,77.7,98,76,88,75.5,80.5,73.5,80,72.2,73,68.5,69,72.8,66,69,60,69.8,54,68.5,44,68.5,41,66.5,35,66.7,41,67.6,33.5,69.3,28,71,23.5,70.8,17,69.3,13,67.5,10,64,5,62,5.5,58.5,7,58,10.5,59.1,11.5,58,12.7,56,14.3,55.5,16,56.2,16.6,57.9,18.8,59.8,17.4,61,17.2,62.5,21,64.5,22.5,65.8,25.5,65,25,64,21.4,62.5,21.4,60.7,23,60,30,60.2,26.5,59.5,23.5,59.2,24,57.2,21.2,57,21,55.8,19.5,54.4,14,54,11,54,10,55.5,10.5,57.7,8.5,57.1,8.1,55.5,8.7,53.9,7,53.4,4.5,52,3,51.2,1.6,50.9,-1.5,49.7,-4.5,48.5,-2,47.3,-1.2,46,-1.5,43.5,-9,43.6],
 // Japan, Sakhalin, Arctic islands, Cuba
 [130,31.5,132,33.8,135,33.5,140,35,141,38.5,142,40.5,141.5,41.5,140,40.5,139.5,38,136.8,37,133,35.5,130.8,34.3],
 [140,41.5,141.5,45.4,145.5,43.3,143,42],
 [142,46,142,54.3,143.5,53,143,49,144,46.5],
 [52,71,57,75.5,68,76.8,60,74,56,70.5],
 [11,79,17,80.5,27,80,20,77,15,77],
 [-85,21.8,-81,23.1,-77,22.1,-74.2,20.2,-77.5,19.9,-80.5,21.7,-84,21.5]
];
var WATER = [
 [28,41.5,28,43.5,29.5,45.2,30.5,46.5,33,46,33.5,44.5,36.5,45.2,38,47,39.5,47,38,44.5,41.6,41.6,36,41.7,31,41.1], // Black Sea
 [47,44.5,49,46.5,53,46.8,53,45,51,44.3,52.5,41.8,53.9,40,53.5,37.3,50,37.4,48.8,38.5,49.5,40.3,47.5,42],          // Caspian
 [32.6,29.9,34.6,28,36.5,25,39.2,21.5,41,17,43.3,12.6,42.5,13.2,39.5,16,38,18.5,37.2,21,35.6,23.9,33.5,27]           // Red Sea
];

/* ======================= the six strategies =======================
   Script ops: say, wait, def, launch, wf (wait for flights), choice, lab, go, end, note, fx */
function intro() {
  return [
    { def: 3 },
    { say: "27 OCTOBER 1962. SOVIET MISSILES ARE IN CUBA.", who: "JCS" },
    { fx: "orbits" }, { def: 2 },
    { say: "SAC is at DEFCON 2, one step from war. B-52s are flying on airborne alert.", who: "SAC" },
    { note: "<b>How it really worked:</b> on 24 October 1962 SAC went to DEFCON 2, the only time it ever has. Bombers flew \"Chrome Dome\" airborne alert so some would always be in the air." }
  ];
}
var PLANS = [
 { id: "mr", name: "Massive Retaliation", year: "1954", who: "President Eisenhower and John Foster Dulles", ic: "💣",
   idea: "Any attack on America or its friends, even a small one, could be answered with everything at once.",
   how: "In January 1954 Secretary of State Dulles said America would answer an attack \"at places and with means of its own choosing\". It was cheaper than keeping big armies. The weak spot: would anyone believe America would start a world war over a small fight? Critics called it all or nothing, and Kennedy dropped it in 1961.",
   ops: function () { return intro().concat([
     { say: "Soviet tanks are rolling up to the line in Berlin.", who: "EUCOM" },
     { choice: "Massive Retaliation only has a very big answer. What do you do?", opts: [
       { t: "Threaten everything", s: "Tell Moscow any attack means all-out war.", go: "threat" },
       { t: "Ask for talks", s: "Not in the plan, but leaders can always talk.", go: "talk", wise: 1 } ] },
     { lab: "threat" },
     { say: "Washington warns Moscow: any attack will be met with massive retaliation.", who: "STATE" },
     { say: "Moscow does not believe America would really go to war over Berlin. The tanks keep coming.", who: "CIA" },
     { note: "<b>The problem:</b> a threat that is too big is hard to believe. This is called a <b>credibility</b> problem." },
     { choice: "Your bluff has been called.", opts: [
       { t: "Carry out Massive Retaliation", s: "Launch the whole force.", go: "war" },
       { t: "Back down", s: "No war, but the threat now means nothing.", go: "back", wise: 1 } ] },
     { lab: "back" }, { def: 3 },
     { say: "America backs down. No bombs fall, but nobody believes the threat any more.", who: "STATE" },
     { end: "close", why: "You avoided war, but Massive Retaliation failed as a threat. That is exactly why Kennedy swapped it for Flexible Response." },
     { lab: "talk" },
     { say: "Leaders talk on a secret back channel. The tanks stop at the line and both sides pull back.", who: "STATE" },
     { note: "<b>Real history:</b> this happened at Checkpoint Charlie in Berlin in October 1961. American and Soviet tanks faced each other for 16 hours, then backed away one at a time." },
     { fx: "standdown" },
     { end: "peace", why: "Talking worked where the giant threat could not." },
     { lab: "war" }, { def: 1 },
     { say: "EXECUTE. All bombers, missiles and submarines launch.", who: "SAC" },
     { launch: ["us", "bomber", US_BOMB, cat(SU_CITY, CHINA)] }, { launch: ["us", "icbm", US_ICBM, SU_MIL] }, { launch: ["us", "slbm", US_SUB, ["leningrad", "severo", "ukrainka"]] },
     { wait: 5 },
     { say: "Soviet rockets that got away in time fire back.", who: "NORAD" },
     { launch: ["su", "icbm", SU_ICBM, cat(US_CITY, ["omaha"])] }, { launch: ["su", "mrbm", CUBA, ["homestead", "barksdale", "washington"]] }, { launch: ["su", "bomber", SU_BOMB, ["loring", "vforce", "holyloch", "jupiter"]] },
     { wf: 1 }, { end: "war", why: "The threat was carried out. Both sides were ruined, over a fight in one city." }
   ]); } },
 { id: "siop62", name: "SIOP-62", year: "1960 to 1962", who: "The first Single Integrated Operational Plan", ic: "📋",
   idea: "One giant plan for every American nuclear weapon, all fired together at the USSR, China and their allies.",
   how: "Before 1960 the Air Force and Navy each had their own target lists and would have hit the same places twice. SIOP-62 joined them into one plan. The full attack used over 3,000 weapons on about 1,000 aim points, and it had almost no choices: China was in it even if China was not fighting. Kennedy's team was shocked, and SIOP-63 (ready in August 1962) added options.",
   ops: function () { return intro().concat([
     { say: "WARNING. Radar in Greenland reports many objects coming over the North Pole!", who: "NORAD" },
     { fx: "blips" },
     { choice: "The plan says: launch everything now, before their missiles land.", opts: [
       { t: "Execute SIOP-62", s: "Everything, at everyone, now.", go: "war" },
       { t: "Check the radar again", s: "Use a few of your precious minutes.", go: "check", wise: 1 } ] },
     { lab: "check" }, { wait: 2 },
     { say: "Thule radar: the echoes were the Moon rising over Norway. FALSE ALARM.", who: "NORAD" },
     { fx: "noblips" },
     { note: "<b>Real history:</b> on 5 October 1960 the new radar at Thule mistook the rising Moon for a missile attack. Officers checked, and nothing was launched." },
     { say: "But the crisis goes on. The missiles in Cuba are nearly ready.", who: "CIA" },
     { choice: "Some generals say: fire the whole plan first, before Cuba's missiles are ready.", opts: [
       { t: "Execute the whole plan", s: "There is no smaller choice in SIOP-62.", go: "war" },
       { t: "Blockade Cuba and talk", s: "Step outside the plan.", go: "talk", wise: 1 } ] },
     { lab: "talk" }, { fx: "quarantine" },
     { say: "Navy ships ring Cuba. Kennedy and Khrushchev trade letters.", who: "STATE" },
     { fx: "standdown" },
     { end: "peace", why: "You kept the giant plan in its safe. A plan with only one choice is a dangerous plan." },
     { lab: "war" }, { def: 1 },
     { say: "EXECUTE SIOP-62. Every weapon, every target.", who: "SAC" },
     { launch: ["us", "icbm", US_ICBM, SU_MIL] }, { launch: ["us", "bomber", US_BOMB, cat(SU_CITY, CHINA)] }, { launch: ["us", "slbm", US_SUB, ["leningrad", "olenya", "ukrainka"]] },
     { wait: 4 },
     { say: "Targets in China are on the list too, even though China is not fighting. The plan has no way to leave them out.", who: "JSTPS" },
     { say: "Surviving Soviet forces fire back.", who: "NORAD" },
     { launch: ["su", "icbm", SU_ICBM, cat(["washington", "newyork", "chicago"], ["omaha", "malmstrom"])] }, { launch: ["su", "mrbm", CUBA, ["homestead", "barksdale"]] }, { launch: ["su", "bomber", SU_BOMB, ["london", "paris", "vforce", "jupiter", "holyloch"]] },
     { wf: 1 }, { end: "war", why: "SIOP-62 worked exactly as written, and that was the horror of it: one big button, and no way to stop halfway." }
   ]); } },
 { id: "cf", name: "Counterforce: No Cities", year: "1962", who: "Defence Secretary Robert McNamara", ic: "🎯",
   idea: "Aim only at the enemy's bombers, missiles and bases, never at cities, and hope they do the same.",
   how: "McNamara explained it in a speech at Ann Arbor on 16 June 1962. Sparing cities was meant to give both sides a reason to stop. The problems: many bases were near cities, the USSR had so few missiles that it looked like a plan to disarm them first, and Moscow said there would be no rules in a nuclear war. McNamara soon moved on to assured destruction.",
   ops: function () { return intro().concat([
     { say: "Soviet bombers are taking off from their Arctic bases!", who: "NORAD" },
     { launch: ["su", "bomber", ["olenya", "engels"], ["thule", "loring"], { probe: 1 }] },
     { wait: 3 },
     { choice: "No Cities lets you hit military targets only. Strike their bases now?", opts: [
       { t: "Hit their bases only", s: "Rockets, bombers and the fleet. No cities.", go: "cf" },
       { t: "Wait: are they really attacking?", s: "Watch where the bombers go.", go: "watch", wise: 1 } ] },
     { lab: "watch" }, { wait: 3 },
     { fx: "recall" },
     { say: "The Soviet bombers turn back at the edge of our radar. It was a show of strength.", who: "NORAD" },
     { choice: "Both sides are on a hair trigger.", opts: [
       { t: "Talk to Moscow", s: "Calm things down before someone makes a mistake.", go: "talk", wise: 1 },
       { t: "Hit their bases while they are weak", s: "Counterforce strike.", go: "cf" } ] },
     { lab: "talk" },
     { say: "Kennedy and Khrushchev agree a deal. The missiles leave Cuba.", who: "STATE" },
     { note: "<b>Real history:</b> after the crisis both sides set up the \"hotline\" (June 1963), a direct link so leaders could talk fast in an emergency." },
     { fx: "standdown" },
     { end: "peace", why: "Waiting to be sure turned a scary moment into a deal." },
     { lab: "cf" }, { def: 1 },
     { say: "Counterforce strike. Military targets only.", who: "SAC" },
     { launch: ["us", "icbm", US_ICBM, ["plesetsk", "tyuratam", "engels"]] }, { launch: ["us", "bomber", US_BOMB, ["olenya", "ukrainka", "severo"]] }, { launch: ["us", "slbm", ["polarisM"], CUBA] },
     { wf: 1 },
     { say: "Most Soviet bases are hit. Their cities are spared, for now.", who: "SAC" },
     { say: "Moscow: there are no rules in a nuclear war. Hidden submarines are still at sea.", who: "CIA" },
     { choice: "Their submarines are aimed at our bases, and many bases are near our cities.", opts: [
       { t: "Offer to stop now", s: "Keep the cities safe, if they agree.", go: "stop", wise: 1 },
       { t: "Hunt their last forces", s: "Try to finish the job.", go: "more" } ] },
     { lab: "stop" },
     { say: "Moscow fires its submarines at our bases anyway, then agrees to stop.", who: "NORAD" },
     { launch: ["su", "slbm", SU_SUB, ["omaha", "castle", "barksdale", "loring"]] },
     { wf: 1 },
     { say: "The war stops. But dust from the bases drifts over the nearby cities.", who: "SAC" },
     { end: "limited", why: "No Cities kept the cities as hostages, and it nearly worked. But bases sit next to towns, and the other side never agreed to the rules." },
     { lab: "more" },
     { say: "Feeling cornered, Moscow fires everything it has left at everything.", who: "NORAD" },
     { launch: ["su", "slbm", SU_SUB, cat(["washington", "newyork", "la", "chicago"], ["omaha"])] }, { launch: ["su", "mrbm", CUBA, ["homestead"]] },
     { wait: 3 },
     { launch: ["us", "slbm", ["polarisN", "polarisP"], SU_CITY] },
     { wf: 1 }, { end: "war", why: "Once a war starts, it is very hard to keep it \"just military\". Each side feared losing everything, so each fired everything." }
   ]); } },
 { id: "fr", name: "Flexible Response", year: "1961 (NATO 1967)", who: "President Kennedy and General Maxwell Taylor", ic: "🪜",
   idea: "Have many steps between doing nothing and all-out war, and climb only as high as you must.",
   how: "General Taylor's book The Uncertain Trumpet (1959) asked for more choices than all or nothing. Kennedy built up ordinary forces as well as missiles. In October 1962 he chose a step: a naval \"quarantine\" around Cuba instead of bombing it. NATO made Flexible Response its official strategy in 1967. The danger: each step up can lead to the next one, like a ladder.",
   ops: function () { return intro().concat([
     { say: "Spy planes confirm it: Soviet missiles in Cuba can reach most of America.", who: "CIA" },
     { choice: "Pick your first step on the ladder.", opts: [
       { t: "Naval quarantine", s: "Ships stop more missiles reaching Cuba.", go: "q", wise: 1 },
       { t: "Air strike on Cuba", s: "Bomb the missile sites with ordinary bombs.", go: "air" },
       { t: "Top of the ladder", s: "Launch the whole nuclear plan.", go: "war" } ] },
     { lab: "q" }, { fx: "quarantine" }, { fx: "ships" },
     { say: "US Navy ships form a ring around Cuba. Soviet cargo ships are heading for it.", who: "NAVY" },
     { wait: 5 }, { fx: "shipsback" },
     { say: "The Soviet ships stop, then turn back!", who: "NAVY" },
     { note: "<b>Real history:</b> on 24 October 1962 Soviet ships stopped short of the line. Dean Rusk said: \"We're eyeball to eyeball, and I think the other fellow just blinked.\"" },
     { choice: "Khrushchev offers: missiles out of Cuba if America promises not to invade, and quietly takes its missiles out of Turkey.", opts: [
       { t: "Accept the deal", s: "This is what Kennedy did on 28 October 1962.", go: "deal", wise: 1 },
       { t: "Demand more", s: "Push for a better deal with an air strike.", go: "air" } ] },
     { lab: "deal" },
     { say: "Deal agreed. The missiles are taken out of Cuba and shipped home.", who: "STATE" },
     { fx: "standdown" },
     { end: "peace", why: "One small step gave both leaders time to think and a way to back down without losing face." },
     { lab: "air" },
     { say: "Fighter-bombers from Florida strike the missile sites in Cuba. Some missiles survive.", who: "TAC" },
     { launch: ["us", "jet", ["homestead"], ["cubaW"]] },
     { wf: 1 },
     { say: "Soviet commanders in Cuba fire a surviving missile at Florida.", who: "NORAD" },
     { launch: ["su", "mrbm", ["cubaE"], ["homestead"]] },
     { wf: 1 },
     { choice: "The ladder is climbing fast.", opts: [
       { t: "Stop and talk now", s: "Painful, but the war can still end here.", go: "halt", wise: 1 },
       { t: "Climb another step", s: "Hit Soviet forces in Europe.", go: "climb" } ] },
     { lab: "halt" }, { def: 3 },
     { say: "Both leaders hold fire and open emergency talks.", who: "STATE" },
     { end: "close", why: "The ladder let you stop part way up. But every step made the next one easier to take." },
     { lab: "climb" },
     { say: "The Soviets answer in Europe. The Jupiter missiles in Turkey are hit.", who: "EUCOM" },
     { launch: ["su", "mrbm", ["kiev"], ["jupiter", "vforce"]] },
     { wf: 1 },
     { say: "Each side now fears the other is about to go all-out, so both do.", who: "SAC" },
     { lab: "war" }, { def: 1 },
     { launch: ["us", "icbm", US_ICBM, SU_MIL] }, { launch: ["us", "bomber", US_BOMB, SU_CITY] },
     { wait: 3 },
     { launch: ["su", "icbm", SU_ICBM, cat(US_CITY, ["omaha"])] }, { launch: ["su", "slbm", SU_SUB, ["malmstrom", "castle", "loring"]] },
     { wf: 1 }, { end: "war", why: "Flexible Response gives you steps, but a ladder goes up as easily as down." }
   ]); } },
 { id: "mad", name: "Mutual Assured Destruction", year: "1964 onwards", who: "Robert McNamara (the nickname MAD came in 1969)", ic: "⚖️",
   idea: "Both sides keep enough hidden forces to destroy the other even after being hit first, so nobody dares to start.",
   how: "From 1964 McNamara said America must always be able to destroy an attacker, even after a surprise attack. Submarines like Polaris, hidden under the sea, made sure of it. The critic Donald Brennan made up the nickname MAD to show how mad it sounded. It was frightening, but it is part of why no nuclear war happened. The ABM Treaty (1972) even limited missile shields so neither side could hide.",
   ops: function () { return [
     { def: 3 },
     { say: "THE LATE 1960s. Both sides now have missiles in hidden submarines.", who: "JCS" },
     { fx: "subs" }, { fx: "orbits" },
     { say: "A general has a plan: a perfect surprise first strike to win the war in one go.", who: "JCS" },
     { choice: "Strike first?", opts: [
       { t: "Yes, strike first", s: "Hit every silo and bomber base they have.", go: "fs" },
       { t: "No: they would still fire back", s: "Their submarines cannot all be found.", go: "hold", wise: 1 } ] },
     { lab: "hold" },
     { say: "Your own submarines are safe too, so Moscow has exactly the same problem. Nobody can win by going first.", who: "SAC" },
     { note: "<b>How it really worked:</b> this is deterrence. Each side stays safe because starting a war would be suicide for whoever starts it." },
     { choice: "Moscow offers a treaty to limit missiles.", opts: [
       { t: "Sign it", s: "Like the SALT I treaty of 1972.", go: "sign", wise: 1 },
       { t: "Build more missiles instead", s: "Try to get ahead.", go: "race" } ] },
     { lab: "sign" },
     { say: "Both sides sign. Missile numbers are capped and the hotline stays busy.", who: "STATE" },
     { fx: "standdown" },
     { end: "peace", why: "MAD sounds mad, but because nobody could win, nobody started." },
     { lab: "race" },
     { say: "Moscow builds more too. Both sides spend a fortune and neither is any safer.", who: "CIA" },
     { end: "close", why: "An arms race: no war, but more weapons, more cost and more chances for an accident." },
     { lab: "fs" }, { def: 1 },
     { say: "Surprise first strike launched at every Soviet silo and bomber base.", who: "SAC" },
     { launch: ["us", "icbm", US_ICBM, SU_MIL] }, { launch: ["us", "slbm", US_SUB, ["severo", "olenya", "ukrainka"]] },
     { wf: 1 },
     { say: "Their silos and bases are hit. But their submarines were hidden at sea, and they fire.", who: "NORAD" },
     { launch: ["su", "slbm", SU_SUB, cat(US_CITY, ["omaha", "malmstrom"])] },
     { wf: 1 }, { end: "war", why: "Even a \"perfect\" first strike could not find the submarines. That is why it was called ASSURED destruction." }
   ]; } },
 { id: "su", name: "The Soviet View", year: "1962", who: "Marshal Vasily Sokolovsky's book Military Strategy", ic: "☭",
   idea: "If war is coming, strike first and hard with rockets, then fight on to win.",
   how: "Sokolovsky's Military Strategy (1962) said a world war would be nuclear from the first minute, with the new Strategic Rocket Forces (set up in 1959) as the main force. But in 1962 the USSR had only a few dozen missiles that could reach America, far fewer than the US, which is one reason Khrushchev sent missiles to Cuba. In the crisis, a Soviet submarine, B-59, nearly fired a nuclear torpedo; officer Vasili Arkhipov said no.",
   ops: function () { return [
     { def: 3 },
     { say: "YOU COMMAND THE SOVIET ROCKET FORCES. 27 OCTOBER 1962.", who: "MOSCOW" },
     { say: "You have far fewer long-range rockets than America. That is why the missiles went to Cuba.", who: "MOSCOW" },
     { fx: "orbits" }, { def: 2 },
     { say: "US Navy ships are dropping practice depth charges on submarine B-59 to make it come up.", who: "FLEET" },
     { choice: "B-59's captain thinks war has started and wants to fire its nuclear torpedo. All three senior officers must agree.", opts: [
       { t: "Agree: fire", s: "Follow the captain.", go: "war" },
       { t: "Say no, like Arkhipov", s: "Come up to the surface instead.", go: "surf", wise: 1 } ] },
     { lab: "surf" },
     { say: "B-59 comes up to the surface and turns for home. War has NOT started.", who: "FLEET" },
     { note: "<b>Real history:</b> this happened on 27 October 1962. Vasili Arkhipov's \"no\" is often called the moment that saved the world." },
     { choice: "Kennedy offers a deal: Soviet missiles out of Cuba, no invasion of Cuba, US missiles out of Turkey.", opts: [
       { t: "Accept the deal", s: "Khrushchev did, on 28 October 1962.", go: "deal", wise: 1 },
       { t: "Strike first", s: "Fire the rockets before America does.", go: "war" } ] },
     { lab: "deal" },
     { say: "Radio Moscow announces the missiles will come home from Cuba.", who: "MOSCOW" },
     { fx: "standdown" },
     { end: "peace", why: "The strongest move in 1962 was the one that stopped the war." },
     { lab: "war" }, { def: 1 },
     { say: "Rockets away. Torpedo fired at the US Navy ships.", who: "MOSCOW" },
     { launch: ["su", "icbm", SU_ICBM, ["washington", "newyork", "omaha"]] }, { launch: ["su", "mrbm", CUBA, ["homestead", "barksdale", "chicago"]] }, { launch: ["su", "bomber", SU_BOMB, ["london", "paris", "vforce", "holyloch", "jupiter"]] },
     { wait: 4 },
     { say: "America's much bigger force fires back.", who: "MOSCOW" },
     { launch: ["us", "icbm", US_ICBM, SU_MIL] }, { launch: ["us", "bomber", US_BOMB, SU_CITY] }, { launch: ["us", "slbm", US_SUB, ["severo", "ukrainka", "olenya"]] },
     { wf: 1 }, { end: "war", why: "Striking first did not stop the other side striking back. With fewer rockets, the USSR would have been hit hardest of all." }
   ]; } }
];
var ENDS = {
  peace:   { h: "PEACE KEPT", cls: "win", stars: 3, pts: 1000 },
  close:   { h: "CLOSE CALL", cls: "win", stars: 2, pts: 650 },
  limited: { h: "THE WAR STOPPED, BUT...", cls: "lose", stars: 1, pts: 350 },
  war:     { h: "NOBODY WON", cls: "lose", stars: 0, pts: 150 }
};
var FLIGHT = { bomber: 24, icbm: 8, slbm: 4.5, mrbm: 3, jet: 3.5 };

/* ======================= save ======================= */
function sv() { if (!S.siop) S.siop = { best: {}, stars: {}, ends: {}, runs: 0 }; return S.siop; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function total() { var t = 0, b = sv().best; PLANS.forEach(function (p) { t += b[p.id] || 0; }); return t; }
function starsAll() { var t = 0, s = sv().stars; PLANS.forEach(function (p) { t += s[p.id] || 0; }); return t; }

/* ======================= sound (tiny, own context) ======================= */
var AC = null;
function ac() { if (AF.S.mute) return null; try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch (e) { return null; } return AC; }
function tone(f, d, v, type, f2) { var a = ac(); if (!a) return; var o = a.createOscillator(), g = a.createGain(), t = a.currentTime; o.type = type || "square"; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v || 0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.02); }
function noise(d, v, lp) { var a = ac(); if (!a) return; var n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), c = b.getChannelData(0); for (var i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2); var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); f.type = "lowpass"; f.frequency.value = lp || 800; g.gain.value = v || 0.1; s.buffer = b; s.connect(f); f.connect(g); g.connect(a.destination); s.start(); }
function tick() { tone(1800 + Math.random() * 400, 0.025, 0.018, "square"); }
function alarm() { tone(660, 0.18, 0.05, "square"); setTimeout(function () { tone(880, 0.18, 0.05, "square"); }, 200); }

/* ======================= plotting board (canvas) ======================= */
var BS = TOUCH ? 768 : 1024, CX = BS / 2, CY = BS / 2, R = BS * 0.47, LON0 = -100, LATMIN = -5;
function proj(lon, lat) { var r = (90 - lat) / (90 - LATMIN) * R, a = (lon - LON0) * D2R; return [CX + r * Math.sin(a), CY + r * Math.cos(a)]; }
function pp(id) { var p = PL[id]; return proj(p.lon, p.lat); }
var board = document.createElement("canvas"); board.width = board.height = BS;
var bx = board.getContext("2d");
var base = document.createElement("canvas"); base.width = base.height = BS;
function poly(x, arr) { x.beginPath(); for (var i = 0; i < arr.length; i += 2) { var q = proj(arr[i], arr[i + 1]); if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); } x.closePath(); }
function drawBase() {
  var x = base.getContext("2d"), k = BS / 1024;
  x.fillStyle = "#05090f"; x.fillRect(0, 0, BS, BS);
  var g = x.createRadialGradient(CX, CY, 10, CX, CY, R); g.addColorStop(0, "#0d2233"); g.addColorStop(1, "#081521");
  x.save(); x.beginPath(); x.arc(CX, CY, R, 0, TAU); x.fillStyle = g; x.fill(); x.clip();
  // graticule
  x.strokeStyle = "rgba(120,190,255,.13)"; x.lineWidth = 1 * k;
  for (var lat = 75; lat > LATMIN; lat -= 15) { x.beginPath(); x.arc(CX, CY, (90 - lat) / (90 - LATMIN) * R, 0, TAU); x.stroke(); }
  for (var lon = 0; lon < 360; lon += 30) { var a = proj(lon, 90), b = proj(lon, LATMIN); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); }
  // land
  x.fillStyle = "#123b33"; x.strokeStyle = "#57d6a8"; x.lineWidth = 1.6 * k; x.lineJoin = "round";
  LAND.forEach(function (l) { poly(x, l); x.fill(); x.stroke(); });
  x.fillStyle = "#0b1d2b"; WATER.forEach(function (l) { poly(x, l); x.fill(); x.stroke(); });
  // labels
  x.fillStyle = "rgba(160,230,200,.5)"; x.font = "bold " + Math.round(17 * k) + "px 'Courier New',monospace"; x.textAlign = "center";
  [["UNITED STATES", -100, 40], ["CANADA", -105, 58], ["U.S.S.R.", 70, 60], ["EUROPE", 15, 48], ["CHINA", 102, 34], ["GREENLAND", -42, 74], ["ARCTIC OCEAN", 0, 85], ["ATLANTIC", -40, 35], ["PACIFIC", -165, 35]].forEach(function (L) { var q = proj(L[1], L[2]); x.fillText(L[0], q[0], q[1]); });
  x.restore();
  // rim with bearing ticks
  x.strokeStyle = "#8fb9d9"; x.lineWidth = 3 * k; x.beginPath(); x.arc(CX, CY, R, 0, TAU); x.stroke();
  x.lineWidth = 1.5 * k;
  for (var d = 0; d < 360; d += 5) { var an = d * D2R, r1 = R + 2 * k, r2 = R + (d % 30 ? 8 : 16) * k; x.beginPath(); x.moveTo(CX + Math.sin(an) * r1, CY - Math.cos(an) * r1); x.lineTo(CX + Math.sin(an) * r2, CY - Math.cos(an) * r2); x.stroke(); }
  x.fillStyle = "#8fb9d9"; x.font = "bold " + Math.round(14 * k) + "px 'Courier New',monospace"; x.textAlign = "left";
  x.fillText("STRATEGIC PLOTTING BOARD", 14 * k, 24 * k); x.fillText("POLAR PROJECTION", 14 * k, 42 * k);
  x.textAlign = "right"; x.fillText("TRAINING DISPLAY", BS - 14 * k, 24 * k); x.fillText("GH GAMES · 1962", BS - 14 * k, 42 * k);
  x.textAlign = "left"; x.fillStyle = "#6aa8ff"; x.fillText("■ US AND ALLIES", 14 * k, BS - 40 * k); x.fillStyle = "#ff6a5a"; x.fillText("■ USSR AND ALLIES", 14 * k, BS - 20 * k);
  x.textAlign = "right"; x.fillStyle = "#c9d6e2"; x.fillText("▲ BASE  ● CITY  ◆ SUB", BS - 14 * k, BS - 20 * k);
}

/* ======================= war state ======================= */
var W = null;
function newWar(plan) {
  W = { plan: plan, ops: plan ? plan.ops() : [], pc: 0, t: 0, wait: 0, wf: 0, choice: null, note: 0, over: null,
        defcon: 5, flights: [], rings: [], hit: {}, fired: {}, fx: {}, wise: 0, path: [], speed: 1, dust: 0, lines: [] };
  W.labels = {}; W.ops.forEach(function (o, i) { if (o.lab) W.labels[o.lab] = i; });
}
function setDefcon(n) { W.defcon = n; var e = $("wrDefN"); if (e) e.textContent = n; $("wrDef").className = "pill d" + n; if (n <= 2) alarm(); paintSide(); }
function say(text, who) {
  W.lines.push({ who: who || "", t: text, shown: 0 });
  if (W.lines.length > 4) W.lines.shift();
  paintTty();
}
function paintTty() {
  var h = ""; W.lines.forEach(function (l, i) { var last = i === W.lines.length - 1; h += '<div class="l' + (last ? " now" : "") + '"><b>' + esc(l.who) + "</b> " + esc(last ? l.t.slice(0, Math.floor(l.shown)) : l.t) + (last && l.shown < l.t.length ? "▌" : "") + "</div>"; });
  $("wrTty").innerHTML = h;
}
function launch(side, kind, from, to, opt) {
  opt = opt || {};
  var src = from.filter(function (id) { return !W.hit[id]; });
  if (!src.length) src = side === "su" ? SU_SUB : US_SUB;
  to.forEach(function (tid, i) {
    var f = src[i % src.length], a = pp(f), b = pp(tid);
    W.fired[f] = W.t;
    W.flights.push({ side: side, kind: kind, a: a, b: b, to: tid, t0: W.t + i * 0.25 + Math.random() * 0.4, dur: FLIGHT[kind] * (0.85 + Math.random() * 0.3), probe: opt.probe, u: 0, back: 0 });
  });
  if (kind === "icbm" || kind === "slbm" || kind === "mrbm") noise(0.9, 0.08, 500);
}
function landing(fl) {
  if (fl.probe) return;
  W.hit[fl.to] = 1; W.rings.push({ x: fl.b[0], y: fl.b[1], t: 0 });
  tone(70, 0.6, 0.12, "sine", 40); noise(0.5, 0.05, 300);
  W.dust = Math.min(1, W.dust + 0.03);
}
function doFx(name) {
  var f = W.fx;
  if (name === "orbits") f.orbits = 1;
  if (name === "blips") { f.blips = W.t; alarm(); }
  if (name === "noblips") f.blips = 0;
  if (name === "quarantine") f.quar = W.t;
  if (name === "ships") f.ships = W.t;
  if (name === "shipsback") f.shipsBack = W.t;
  if (name === "subs") f.subs = 1;
  if (name === "recall") W.flights.forEach(function (fl) { if (fl.probe && !fl.back) { fl.back = 1; fl.bt = W.t; fl.bu = fl.u; } });
  if (name === "standdown") { f.stand = W.t; f.orbits = 0; setDefcon(4); }
}
function runOps(dt) {
  if (W.over || W.choice) return;
  if (W.wait > 0) { W.wait -= dt; return; }
  if (W.wf) { if (W.flights.some(function (f) { return f.u < 1 && !f.back; })) return; W.wf = 0; W.wait = 1.2; return; }
  var guard = 0;
  while (W.pc < W.ops.length && guard++ < 50) {
    var o = W.ops[W.pc++];
    if (o.def) setDefcon(o.def);
    else if (o.say) { say(o.say, o.who); W.wait = 1.4 + o.say.length * 0.035; tick(); return; }
    else if (o.wait) { W.wait = o.wait; return; }
    else if (o.launch) launch.apply(null, o.launch);
    else if (o.wf) { W.wf = 1; return; }
    else if (o.fx) doFx(o.fx);
    else if (o.note) { showNote(o.note); W.wait = 3; return; }
    else if (o.go) W.pc = W.labels[o.go];
    else if (o.lab) { /* label passed through: a branch ends at an end op before the next label */ }
    else if (o.choice) { showChoice(o); return; }
    else if (o.end) { finish(o); return; }
  }
}
function showChoice(o) {
  W.choice = o;
  $("wrQ").textContent = o.choice;
  var h = ""; o.opts.forEach(function (op, i) { h += '<button data-i="' + i + '"><em>' + (i + 1) + "</em><b>" + esc(op.t) + "</b><span>" + esc(op.s || "") + "</span></button>"; });
  $("wrOpts").innerHTML = h;
  $("wrOpts").querySelectorAll("button").forEach(function (b) { b.onclick = function () { pick(+b.dataset.i); }; });
  $("wrChoice").classList.remove("hide");
  tone(520, 0.12, 0.05, "triangle"); setTimeout(function () { tone(780, 0.16, 0.05, "triangle"); }, 130);
}
function pick(i) {
  if (!W || !W.choice) return;
  var op = W.choice.opts[i]; if (!op) return;
  if (op.wise) W.wise++;
  W.path.push(op.t);
  W.choice = null; $("wrChoice").classList.add("hide");
  W.pc = W.labels[op.go];
  tone(900, 0.06, 0.04, "square");
}
var noteT = 0;
function showNote(html) { var n = $("wrNote"); n.innerHTML = "📜 " + html + '<small>tap to close</small>'; n.classList.remove("hide"); noteT = 14; }
function hideNote() { $("wrNote").classList.add("hide"); noteT = 0; }

/* ======================= drawing the board each frame ======================= */
function marker(x, kind, side, px, py, hit, glow) {
  var k = BS / 1024, s = (kind === "city" ? 7 : 7.5) * k;
  var col = side === "us" ? "#6aa8ff" : "#ff6a5a";
  if (hit) { x.strokeStyle = "rgba(200,200,200,.75)"; x.lineWidth = 2 * k; x.beginPath(); x.moveTo(px - s, py - s); x.lineTo(px + s, py + s); x.moveTo(px + s, py - s); x.lineTo(px - s, py + s); x.stroke(); return; }
  x.fillStyle = col; x.strokeStyle = glow ? "#fff" : "rgba(0,0,0,.6)"; x.lineWidth = (glow ? 2.5 : 1.2) * k;
  x.beginPath();
  if (kind === "city") x.arc(px, py, s * 0.8, 0, TAU);
  else if (kind === "sub") { x.moveTo(px, py - s); x.lineTo(px + s, py); x.lineTo(px, py + s); x.lineTo(px - s, py); x.closePath(); }
  else { x.moveTo(px, py - s); x.lineTo(px + s, py + s * 0.8); x.lineTo(px - s, py + s * 0.8); x.closePath(); }
  x.fill(); x.stroke();
}
function flightPos(f, u) {
  var dx = f.b[0] - f.a[0], dy = f.b[1] - f.a[1], len = Math.hypot(dx, dy) || 1;
  var bulge = (f.kind === "bomber" || f.kind === "jet") ? 0.06 : 0.22;
  var nx = -dy / len, ny = dx / len, h = bulge * len * 4 * u * (1 - u) * (f.side === "us" ? 1 : -1);
  return [f.a[0] + dx * u + nx * h, f.a[1] + dy * u + ny * h];
}
function drawBoard() {
  var x = bx, k = BS / 1024, t = W ? W.t : performance.now() / 1000;
  x.drawImage(base, 0, 0);
  // radar sweep
  var sa = (performance.now() / 1000) * 0.9;
  x.save(); x.beginPath(); x.arc(CX, CY, R, 0, TAU); x.clip();
  var sg = x.createLinearGradient(CX, CY, CX + Math.cos(sa) * R, CY + Math.sin(sa) * R); sg.addColorStop(0, "rgba(120,255,190,.0)"); sg.addColorStop(1, "rgba(120,255,190,.22)");
  x.strokeStyle = sg; x.lineWidth = 3 * k; x.beginPath(); x.moveTo(CX, CY); x.lineTo(CX + Math.cos(sa) * R, CY + Math.sin(sa) * R); x.stroke();
  if (W) {
    var f = W.fx;
    // dust: the sky greying over after a big war (abstract)
    if (W.dust > 0) { x.fillStyle = "rgba(90,90,96," + (W.dust * 0.55) + ")"; x.fillRect(0, 0, BS, BS); }
    // airborne alert orbits
    if (f.orbits) [[-45, 73], [18, 37], [-160, 62]].forEach(function (o, i) { var q = proj(o[0], o[1]); x.strokeStyle = "rgba(106,168,255,.45)"; x.setLineDash([5 * k, 5 * k]); x.lineWidth = 1.5 * k; x.beginPath(); x.ellipse(q[0], q[1], 24 * k, 12 * k, i, 0, TAU); x.stroke(); x.setLineDash([]); var an = t * 0.9 + i * 2; plane(x, q[0] + Math.cos(an) * 24 * k, q[1] + Math.sin(an) * 12 * k, an + Math.PI / 2, "#6aa8ff"); });
    // quarantine line around Cuba
    if (f.quar) { var c = proj(-79, 22.5), qr = Math.min(1, (W.t - f.quar) / 2) * 52 * k; x.strokeStyle = "#ffcb3d"; x.setLineDash([8 * k, 6 * k]); x.lineWidth = 2.5 * k; x.beginPath(); x.arc(c[0], c[1], qr, 0, TAU); x.stroke(); x.setLineDash([]); x.fillStyle = "#ffcb3d"; x.font = "bold " + Math.round(13 * k) + "px 'Courier New',monospace"; x.textAlign = "center"; x.fillText("QUARANTINE", c[0], c[1] - qr - 6 * k); }
    // Soviet ships heading for Cuba (and turning back)
    if (f.ships) { var st = proj(-25, 38), en = proj(-66, 25); for (var s = 0; s < 3; s++) { var u = clamp((W.t - f.ships) / 6 - s * 0.05, 0, 0.82); if (f.shipsBack) u = Math.max(0, 0.82 - (W.t - f.shipsBack) / 6); var sx = lerp(st[0], en[0], u) + s * 9 * k, sy = lerp(st[1], en[1], u) + s * 7 * k; x.fillStyle = "#ff6a5a"; x.beginPath(); x.ellipse(sx, sy, 7 * k, 3 * k, 0.3, 0, TAU); x.fill(); } }
    // incoming radar blips (the false alarm)
    if (f.blips) { for (var bI = 0; bI < 9; bI++) { var bq = proj(-60 + bI * 9 + Math.sin(bI) * 4, 82 - (bI % 3) * 2 - ((W.t - f.blips) * 0.8) % 6); if ((t * 3 + bI) % 2 < 1.4) { x.fillStyle = "#ff3b2f"; x.beginPath(); x.arc(bq[0], bq[1], 4 * k, 0, TAU); x.fill(); } } }
  }
  // places
  for (var id in PL) {
    var p = PL[id]; if (p.kind === "sub" && !(W && (W.fx.subs || W.fired[id]))) continue;
    var q = pp(id), glow = W && W.fired[id] != null && (W.t - W.fired[id]) < 1.5 && ((t * 8) % 2 < 1);
    marker(x, p.kind, p.side, q[0], q[1], W && W.hit[id], glow);
  }
  if (W) {
    // flights
    W.flights.forEach(function (fl) {
      if (W.t < fl.t0) return;
      var u = fl.back ? Math.max(0, fl.bu - (W.t - fl.bt) / 6) : fl.u;
      var col = fl.side === "us" ? "rgba(106,168,255," : "rgba(255,106,90,";
      x.strokeStyle = col + (fl.u >= 1 ? ".25)" : ".75)"); x.lineWidth = (fl.kind === "bomber" ? 1.6 : 2) * k;
      if (fl.kind === "bomber" || fl.kind === "jet") x.setLineDash([6 * k, 5 * k]);
      x.beginPath(); for (var i = 0; i <= 20; i++) { var pq = flightPos(fl, u * i / 20); if (i) x.lineTo(pq[0], pq[1]); else x.moveTo(pq[0], pq[1]); } x.stroke(); x.setLineDash([]);
      if (fl.u < 1 && u > 0) { var hp = flightPos(fl, u), hp2 = flightPos(fl, Math.max(0, u - 0.02)), ang = Math.atan2(hp[1] - hp2[1], hp[0] - hp2[0]) + Math.PI / 2;
        if (fl.kind === "bomber" || fl.kind === "jet") plane(x, hp[0], hp[1], fl.back ? ang + Math.PI : ang, fl.side === "us" ? "#9cc6ff" : "#ff9a8a");
        else { x.fillStyle = "#fff"; x.beginPath(); x.arc(hp[0], hp[1], 3.2 * k, 0, TAU); x.fill(); x.fillStyle = col + ".5)"; x.beginPath(); x.arc(hp[0], hp[1], 7 * k, 0, TAU); x.fill(); } }
    });
    // strike rings: a white flash that becomes a grey ring
    W.rings.forEach(function (r) {
      var a = Math.min(1, r.t / 1.2), rad = (6 + a * 22) * k;
      if (r.t < 0.5) { x.fillStyle = "rgba(255,250,220," + (1 - r.t * 2) + ")"; x.beginPath(); x.arc(r.x, r.y, (4 + r.t * 40) * k, 0, TAU); x.fill(); }
      x.strokeStyle = "rgba(255,210,120," + (1 - a) * 0.9 + ")"; x.lineWidth = 3 * k; x.beginPath(); x.arc(r.x, r.y, rad, 0, TAU); x.stroke();
      x.strokeStyle = "rgba(190,190,190,.35)"; x.lineWidth = 1.5 * k; x.beginPath(); x.arc(r.x, r.y, 14 * k, 0, TAU); x.stroke();
    });
    if (W.fx.stand) { var sa2 = Math.min(1, (W.t - W.fx.stand) / 1.5); x.fillStyle = "rgba(70,211,111," + sa2 * 0.9 + ")"; x.font = Math.round(64 * k) + "px 'Black Ops One','Arial Black',sans-serif"; x.textAlign = "center"; x.fillText("STAND DOWN", CX, CY + 22 * k); }
    if (W.over === "war") { x.fillStyle = "rgba(255,120,100,.9)"; x.font = Math.round(50 * k) + "px 'Black Ops One','Arial Black',sans-serif"; x.textAlign = "center"; x.fillText("ALL PLANS CARRIED OUT", CX, CY + 18 * k); }
  }
  x.restore();
  // clock in the corner
  if (W && W.plan) { x.fillStyle = "#ffcb3d"; x.font = "bold " + Math.round(20 * k) + "px 'Courier New',monospace"; x.textAlign = "right"; x.fillText(clockTxt(), BS - 14 * k, 70 * k); }
}
function plane(x, px, py, ang, col) { var k = BS / 1024; x.save(); x.translate(px, py); x.rotate(ang); x.fillStyle = col; x.beginPath(); x.moveTo(0, -8 * k); x.lineTo(7 * k, 5 * k); x.lineTo(0, 2 * k); x.lineTo(-7 * k, 5 * k); x.closePath(); x.fill(); x.restore(); }
function clockTxt() { var m = Math.floor(W.t * 4), h = Math.floor(m / 60); return "H+" + (h < 10 ? "0" : "") + h + ":" + ((m % 60) < 10 ? "0" : "") + (m % 60); }

/* ======================= side status boards ======================= */
var side = document.createElement("canvas"); side.width = 512; side.height = 768;
function counts() {
  var c = { usMil: 0, usMilT: 0, suMil: 0, suMilT: 0, city: 0, cityT: 0 };
  for (var id in PL) { var p = PL[id], h = W && W.hit[id] ? 1 : 0; if (p.kind === "mil") { if (p.side === "us") { c.usMilT++; c.usMil += h; } else { c.suMilT++; c.suMil += h; } } if (p.kind === "city") { c.cityT++; c.city += h; } }
  return c;
}
var sideTex = null, defTex = null;
function paintSide() {
  var x = side.getContext("2d"); x.fillStyle = "#0a0f15"; x.fillRect(0, 0, 512, 768);
  x.strokeStyle = "#8fb9d9"; x.lineWidth = 6; x.strokeRect(8, 8, 496, 752);
  x.fillStyle = "#8fb9d9"; x.font = "bold 34px 'Courier New',monospace"; x.textAlign = "center"; x.fillText("DEFENSE CONDITION", 256, 70);
  var d = W ? W.defcon : 5, cols = { 1: "#ff3b2f", 2: "#ff7a2f", 3: "#ffcb3d", 4: "#46d36f", 5: "#56a8ff" };
  for (var i = 1; i <= 5; i++) { var y = 100 + (i - 1) * 120; x.fillStyle = i === d ? cols[i] : "#1a222c"; x.fillRect(60, y, 392, 100); x.fillStyle = i === d ? "#0a0f15" : "#3a4654"; x.font = "bold 72px 'Courier New',monospace"; x.fillText(String(i), 256, y + 76); }
  if (defTex) defTex.needsUpdate = true;
}
var stat = document.createElement("canvas"); stat.width = 512; stat.height = 768;
function paintStat() {
  var x = stat.getContext("2d"), c = counts(); x.fillStyle = "#0a0f15"; x.fillRect(0, 0, 512, 768);
  x.strokeStyle = "#8fb9d9"; x.lineWidth = 6; x.strokeRect(8, 8, 496, 752);
  x.fillStyle = "#8fb9d9"; x.font = "bold 34px 'Courier New',monospace"; x.textAlign = "center"; x.fillText("FORCE STATUS", 256, 70);
  function bar(y, label, v, col) { x.fillStyle = "#c9d6e2"; x.font = "bold 28px 'Courier New',monospace"; x.textAlign = "left"; x.fillText(label, 40, y); x.fillStyle = "#1a222c"; x.fillRect(40, y + 14, 432, 40); x.fillStyle = col; x.fillRect(40, y + 14, 432 * v, 40); x.fillStyle = "#fff"; x.textAlign = "right"; x.fillText(Math.round(v * 100) + "%", 466, y + 45); }
  bar(150, "US FORCES", 1 - c.usMil / c.usMilT, "#6aa8ff");
  bar(270, "SOVIET FORCES", 1 - c.suMil / c.suMilT, "#ff6a5a");
  bar(390, "CITIES SAFE", 1 - c.city / c.cityT, "#46d36f");
  bar(510, "CLEAR SKY", 1 - (W ? W.dust : 0), "#ffcb3d");
  x.fillStyle = "#8fb9d9"; x.font = "bold 26px 'Courier New',monospace"; x.textAlign = "center"; x.fillText(W && W.plan ? W.plan.name.toUpperCase() : "NO PLAN SELECTED", 256, 680);
  if (sideTex) sideTex.needsUpdate = true;
}

/* ======================= the 3D war room ======================= */
var R3 = null;
function build3D() {
  var THREE = window.THREE, cv = $("wrC");
  var rd = new THREE.WebGLRenderer({ canvas: cv, antialias: !TOUCH });
  rd.setPixelRatio(Math.min(window.devicePixelRatio || 1, TOUCH ? 1.5 : 2));
  var sc = new THREE.Scene(); sc.background = new THREE.Color(0x05080c); sc.fog = new THREE.Fog(0x05080c, 18, 40);
  var cam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  sc.add(new THREE.AmbientLight(0x6f8094, 0.55));
  var key = new THREE.PointLight(0x9fc8ff, 0.9, 30); key.position.set(0, 7, 6); sc.add(key);
  var red = new THREE.PointLight(0xff2a1a, 0, 26); red.position.set(0, 9, 7); sc.add(red);
  function std(c, e) { return new THREE.MeshLambertMaterial({ color: c, emissive: e || 0 }); }
  // room
  var floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), std(0x1a1f26)); floor.rotation.x = -Math.PI / 2; floor.position.z = 6; sc.add(floor);
  var grid = new THREE.GridHelper(40, 40, 0x2a3440, 0x222a33); grid.position.set(0, 0.01, 6); sc.add(grid);
  var wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), std(0x141a21)); wall.position.set(0, 8, -0.4); sc.add(wall);
  [-1, 1].forEach(function (s) { var w = new THREE.Mesh(new THREE.PlaneGeometry(30, 16), std(0x10151b)); w.rotation.y = -s * Math.PI / 2; w.position.set(s * 16, 8, 8); sc.add(w); });
  for (var i = -3; i <= 3; i++) { var lt = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 10), new THREE.MeshBasicMaterial({ color: 0x8090a0 })); lt.position.set(i * 4, 14, 6); sc.add(lt); }
  // the big board
  var tex = new THREE.CanvasTexture(board); if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  var frame = new THREE.Mesh(new THREE.BoxGeometry(10.8, 10.8, 0.3), std(0x2b3440)); frame.position.set(0, 6.6, -0.25); sc.add(frame);
  var bd = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ map: tex, fog: false })); bd.position.set(0, 6.6, -0.08); sc.add(bd);
  // side boards
  defTex = new THREE.CanvasTexture(side); sideTex = new THREE.CanvasTexture(stat);
  [[-8.6, defTex], [8.6, sideTex]].forEach(function (b) { var m = new THREE.Mesh(new THREE.PlaneGeometry(5, 7.5), new THREE.MeshBasicMaterial({ map: b[1], fog: false })); m.position.set(b[0], 6.4, 0); m.rotation.y = -Math.sign(b[0]) * 0.18; sc.add(m);
    var fr = new THREE.Mesh(new THREE.BoxGeometry(5.4, 7.9, 0.2), std(0x2b3440)); fr.position.set(b[0], 6.4, -0.12); fr.rotation.y = m.rotation.y; sc.add(fr); });
  // consoles with blinking lamps, the red phone, blocky officers
  var lamps = [];
  [-6, -2, 2, 6].forEach(function (cx, ci) {
    var desk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 1.4), std(0x3a4552)); desk.position.set(cx, 0.55, 5.2 + Math.abs(cx) * 0.12); sc.add(desk);
    var top = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 0.2), std(0x2b333d)); top.position.set(cx, 1.35, desk.position.z - 0.55); top.rotation.x = -0.35; sc.add(top);
    for (var j = 0; j < 6; j++) { var l = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.05), new THREE.MeshBasicMaterial({ color: [0x46d36f, 0xffcb3d, 0xff5050, 0x56a8ff][(j + ci) % 4] })); l.position.set(cx - 1.2 + j * 0.48, 1.42, desk.position.z - 0.44); l.rotation.x = -0.35; sc.add(l); lamps.push(l); }
    if (ci === 1) { var ph = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.25, 0.45), std(0xc0201a)); ph.position.set(cx + 1, 1.22, desk.position.z + 0.2); sc.add(ph); var hs = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 8), std(0xc0201a)); hs.rotation.z = Math.PI / 2; hs.position.set(cx + 1, 1.42, desk.position.z + 0.2); sc.add(hs); }
  });
  var people = [];
  [[-4.2, 3.2, 0x4a5d3a], [3.6, 3.4, 0x2f4a6e], [-0.4, 2.8, 0x4a5d3a]].forEach(function (o) {
    var g = new THREE.Group(), skin = std(0xe0b48e), uni = std(o[2]);
    var legs = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 0.3), std(0x22262c)); legs.position.y = 0.45; g.add(legs);
    var body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.38), uni); body.position.y = 1.3; g.add(body);
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skin); head.position.y = 1.95; g.add(head);
    var cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.5), uni); cap.position.y = 2.2; g.add(cap);
    g.position.set(o[0], 0, o[1]); sc.add(g); people.push(g);
  });
  R3 = { rd: rd, sc: sc, cam: cam, tex: tex, lamps: lamps, people: people, red: red, t: 0 };
  paintSide(); paintStat();
  resize3D();
}
function resize3D() {
  if (!R3) return;
  var w = innerWidth, h = innerHeight; R3.rd.setSize(w, h, false); R3.cam.aspect = w / h; R3.cam.updateProjectionMatrix();
}
function frame3D(dt) {
  var c = R3.cam, w = innerWidth, h = innerHeight, playing = W && W.plan && !$("wrPlay").classList.contains("hide");
  var topPx = playing ? 64 : 0, botPx = playing ? Math.max(130, $("wrBottom").offsetHeight + 12) : 0;
  var tn = Math.tan(c.fov * D2R / 2), free = Math.max(0.3, (h - topPx - botPx) / h);
  var boardSize = playing ? 10.8 : 22;
  var dT = Math.max(boardSize / (free * 2 * tn), boardSize / (0.96 * 2 * tn * c.aspect)), dyT = ((botPx - topPx) / 2) / h * (2 * dT * tn);
  // ease the camera so it glides when the choice panel opens or closes
  var e = R3.d ? Math.min(1, dt * 4) : 1; R3.d = lerp(R3.d || dT, dT, e); R3.dy = lerp(R3.dy == null ? dyT : R3.dy, dyT, e);
  var d = R3.d, dy = R3.dy;
  R3.sc.fog.near = d + 6; R3.sc.fog.far = d + 34;
  R3.t += dt;
  var sway = Math.sin(R3.t * 0.15) * (playing ? 0.25 : 1.2);
  var ty = 6.6 - dy;
  c.position.set(sway, ty + 0.4, d - 0.08); c.lookAt(sway * 0.3, ty, 0);
  R3.lamps.forEach(function (l, i) { l.visible = Math.sin(R3.t * (1.3 + (i % 5) * 0.37) + i) > -0.3; });
  R3.people.forEach(function (p, i) { p.rotation.y = Math.sin(R3.t * 0.3 + i * 2) * 0.4; });
  R3.red.intensity = W && W.defcon <= 1 ? (Math.sin(R3.t * 6) > 0 ? 1.4 : 0.2) : 0;
  drawBoard(); R3.tex.needsUpdate = true;
  R3.rd.render(R3.sc, c);
}

/* ======================= screens and flow ======================= */
var open = false, rafId = 0, lastT = 0, statT = 0;
function loop(now) {
  if (!open) return;
  rafId = requestAnimationFrame(loop);
  var dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now;
  if (W && W.plan && !W.paused) {
    var sdt = dt * W.speed;
    W.t += sdt;
    W.flights.forEach(function (f) { if (W.t < f.t0 || f.back) return; if (f.u < 1) { f.u = Math.min(1, (W.t - f.t0) / f.dur); if (f.u >= 1) landing(f); } });
    W.rings.forEach(function (r) { r.t += sdt; });
    runOps(sdt);
    var l = W.lines[W.lines.length - 1]; if (l && l.shown < l.t.length) { l.shown += sdt * 45; if (Math.random() < 0.5) tick(); paintTty(); }
    $("wrClock").textContent = clockTxt();
    statT -= dt; if (statT <= 0) { statT = 0.25; paintStat(); }
  }
  if (noteT > 0) { noteT -= dt; if (noteT <= 0) hideNote(); }
  try { frame3D(dt); } catch (e) { if (!loop.err) { loop.err = 1; console.error(e); } }
}
function scr(id) { ["wrPick", "wrBrief", "wrEnd", "wrPlay"].forEach(function (s) { $(s).classList.toggle("hide", s !== id); }); }
function openRoom() {
  if (!R3) { try { build3D(); } catch (e) { console.error(e); } }
  open = true; AF.G.noRender = true; $("wr").classList.remove("hide");
  newWar(null); paintSide(); paintStat(); drawPick(); scr("wrPick");
  lastT = performance.now(); cancelAnimationFrame(rafId); rafId = requestAnimationFrame(loop);
}
function closeRoom() {
  open = false; cancelAnimationFrame(rafId); AF.G.noRender = false; $("wr").classList.add("hide"); hideNote(); W = null;
}
function drawPick() {
  var s = sv(), h = "";
  PLANS.forEach(function (p, i) {
    var st = s.stars[p.id] || 0, seen = s.best[p.id] != null;
    h += '<button class="plan" data-i="' + i + '"><span class="ic">' + p.ic + '</span><span class="tx"><b>' + esc(p.name) + "</b><span>" + esc(p.year) + " · " + esc(p.idea) + '</span></span><span class="s">' + (seen ? "★★★".slice(0, st) + "☆☆☆".slice(0, 3 - st) : "NEW") + "</span></button>";
  });
  $("wrPlans").innerHTML = h;
  $("wrPlans").querySelectorAll(".plan").forEach(function (b) { b.onclick = function () { brief(+b.dataset.i); }; });
  $("wrTot").textContent = starsAll() + " / 18 stars · peace score " + fmt(total()) + (s.grad ? " · 🎓 War Room graduate" : "");
}
var cur = 0;
function brief(i) {
  cur = i; var p = PLANS[i];
  $("wrBriefBox").innerHTML = '<span class="stamp">DECLASSIFIED</span><h4>' + p.ic + " " + esc(p.name) + "</h4><p><b>When:</b> " + esc(p.year) + "<br><b>Whose idea:</b> " + esc(p.who) + "</p><p><b>The idea:</b> " + esc(p.idea) + '</p><div class="how"><b>How it really worked</b><br>' + esc(p.how) + "</div>";
  scr("wrBrief"); tone(600, 0.08, 0.04, "triangle");
}
function startPlan() {
  newWar(PLANS[cur]); ac();
  $("wrPlan").textContent = W.plan.name; $("wrTty").innerHTML = ""; $("wrChoice").classList.add("hide"); hideNote();
  $("wrSpd").textContent = "1x"; setDefcon(5); paintStat();
  scr("wrPlay");
}
function finish(o) {
  var e = ENDS[o.end], p = W.plan, s = sv();
  W.over = o.end;
  if (o.end === "war") { setDefcon(1); W.dust = Math.max(W.dust, 0.6); }
  var c = counts(), pts = e.pts + W.wise * 100, first = s.best[p.id] == null;
  s.runs = (s.runs || 0) + 1;
  if (!s.ends[p.id]) s.ends[p.id] = {}; s.ends[p.id][o.end] = 1;
  var better = first || pts > s.best[p.id];
  if (better) s.best[p.id] = pts;
  s.stars[p.id] = Math.max(s.stars[p.id] || 0, e.stars);
  var grad = PLANS.every(function (q) { return s.best[q.id] != null; }), newGrad = grad && !s.grad; if (grad) s.grad = 1;
  save();
  var run = W;
  setTimeout(function () {
    if (W !== run || !open) return;
    $("wrEndH").textContent = e.h; $("wrEndH").className = "result-h " + e.cls;
    var si = $("wrEndStars").children; for (var k = 0; k < 3; k++) si[k].className = k < e.stars ? "on" : "";
    $("wrEndWhy").textContent = o.why;
    $("wrEndTally").innerHTML =
      "<span>Your choices</span><b>" + esc(W.path.join(" → ")) + "</b>" +
      "<span>US bases hit</span><b>" + c.usMil + " of " + c.usMilT + "</b>" +
      "<span>Soviet bases hit</span><b>" + c.suMil + " of " + c.suMilT + "</b>" +
      "<span>Cities spared</span><b>" + (c.cityT - c.city) + " of " + c.cityT + "</b>" +
      "<span>" + ENDS[o.end].h.toLowerCase().replace(/^./, function (m) { return m.toUpperCase(); }) + "</span><b>" + fmt(e.pts) + "</b>" +
      (W.wise ? "<span>Careful choices x" + W.wise + "</span><b>" + fmt(W.wise * 100) + "</b>" : "") +
      '<span class="tot">Peace score</span><b class="tot">' + fmt(pts) + (better && !first ? " NEW BEST" : "") + "</b>";
    $("wrLesson").innerHTML = lesson(o.end) + (newGrad ? '<p class="grad">🎓 You have tried all six strategies. You are a War Room graduate!</p>' : "");
    scr("wrEnd");
  }, o.end === "war" ? 2600 : 1400);
  try { if (window.Leaderboard && Leaderboard.submitTo && total() > 0) Leaderboard.submitTo(LBGAME, total(), "desc"); } catch (er) {}
  try { if (window.PhatCoin) PhatCoin.earn("win", o.end === "peace" ? 4 : o.end === "close" ? 3 : 2, o.end === "peace" ? "keeping the peace in the War Room" : "studying a war plan"); } catch (er) {}
}
function lesson(end) {
  var h = '<div class="lesson"><b>Why nobody wins</b><br>';
  if (end === "war") h += "Every side's plan worked as written, and every side was ruined. Smoke and dust would have darkened the sky over the whole world, even far from the war. ";
  else if (end === "limited") h += "Even a \"small\" nuclear war left both sides badly hurt, and it only stopped because both sides happened to agree. Nobody came out ahead. ";
  else h += "You kept the peace, but notice how close it came. Each plan only worked as a <b>threat</b>: the moment it was used, both sides would lose. ";
  h += "That is deterrence. In 1985 the American and Soviet leaders, Reagan and Gorbachev, put it simply: <i>\"a nuclear war cannot be won and must never be fought.\"</i></div>";
  h += '<div class="lesson real"><b>What really happened</b><br>On 28 October 1962 Khrushchev agreed to take the missiles out of Cuba. Kennedy promised not to invade Cuba and quietly took US missiles out of Turkey. In 1963 the two sides set up the hotline and signed a treaty banning nuclear tests in the air. No go code was ever sent.</div>';
  return h;
}

/* ======================= build the DOM ======================= */
function css() {
  var st = document.createElement("style");
  st.textContent = [
    "#wr{position:fixed;inset:0;z-index:30;background:#05080c}",
    "#wrC{position:absolute;inset:0;width:100%;height:100%;display:block}",
    "#wr .wrScr{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;background:radial-gradient(ellipse at center,rgba(5,8,12,.35),rgba(5,8,12,.8))}",
    "#wr .card{width:min(640px,100%)}",
    "#wrPlay{position:absolute;inset:0;pointer-events:none}",
    "#wrTop{position:absolute;left:0;right:0;top:0;padding:max(10px,env(safe-area-inset-top)) 12px 0;display:flex;gap:8px;align-items:flex-start;pointer-events:auto}",
    "#wrTop .sp{flex:1}",
    "#wrDef.d1{border-color:#ff3b2f;animation:blink .5s steps(2) infinite}#wrDef.d2{border-color:#ff7a2f}#wrDef.d3{border-color:#ffcb3d}#wrDef.d4{border-color:#46d36f}",
    "#wrBottom{position:absolute;left:50%;transform:translateX(-50%);bottom:max(10px,env(safe-area-inset-bottom));width:min(760px,calc(100% - 20px));pointer-events:auto}",
    "#wrTty{background:rgba(6,10,6,.9);border:2px solid #2d4a33;border-radius:12px;padding:8px 12px;font-family:'Courier New',monospace;font-size:13.5px;color:#9fe8a9;min-height:64px;line-height:1.35}",
    "#wrTty .l{opacity:.55}#wrTty .l.now{opacity:1;color:#d8ffd9;font-weight:700}#wrTty b{color:#ffcb3d;margin-right:4px}",
    "#wrChoice{background:rgba(12,18,28,.95);border:2px solid #ffcb3d;border-radius:14px;padding:10px 12px;margin-bottom:8px}",
    "#wrQ{font-weight:900;font-size:15px;margin:0 0 8px;color:#fff}",
    "#wrOpts{display:flex;gap:8px;flex-wrap:wrap}",
    "#wrOpts button{flex:1 1 180px;text-align:left;border:2px solid rgba(255,255,255,.2);background:rgba(255,255,255,.07);color:#fff;border-radius:12px;padding:9px 10px;font-family:var(--body)}",
    "#wrOpts button:hover{border-color:#ffcb3d}#wrOpts button em{float:right;font-style:normal;color:#ffcb3d;font-weight:900;font-size:12px}",
    "#wrOpts button b{display:block;font-size:15px}#wrOpts button span{display:block;font-size:12px;color:#c4d2df;font-weight:800}",
    "#wrNote{position:absolute;right:12px;top:calc(max(10px,env(safe-area-inset-top)) + 58px);width:min(330px,calc(100% - 24px));background:#fff6d6;color:#3a2f12;border-left:6px solid #c8961c;border-radius:8px;padding:9px 11px;font-size:13px;line-height:1.38;pointer-events:auto;box-shadow:0 8px 24px rgba(0,0,0,.4)}",
    "#wrNote b{color:#8a5a00}#wrNote small{display:block;text-align:right;color:#8a7a52;font-size:10px;margin-top:3px}",
    ".plan{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:2px solid var(--line);border-radius:14px;background:rgba(255,255,255,.05);color:#fff;padding:10px 12px;margin:0 0 8px;font-family:var(--body)}",
    ".plan:hover{border-color:#ffcb3d}.plan .ic{font-size:28px;width:40px;text-align:center}.plan .tx{flex:1}.plan .tx b{display:block;font-size:16px}.plan .tx span{font-size:12px;color:var(--muted);font-weight:800}.plan .s{color:var(--gold);font-size:15px;letter-spacing:2px;white-space:nowrap;font-weight:900}",
    "#wrBriefBox .how,.lesson{background:#fff6d6;border-left:5px solid #c8961c;padding:8px 10px;margin-top:8px;font-family:var(--body);font-size:13.5px;line-height:1.4;color:#3a2f12}",
    ".lesson{border-radius:8px;margin:10px 0 0}.lesson.real{background:#e6f3ff;border-left-color:#2b74d6;color:#13263d}.lesson b{color:#8a5a00}.lesson.real b{color:#1a4c91}",
    "#wr .tally{display:grid;grid-template-columns:auto auto;gap:4px 12px;font-weight:800;font-size:14px;margin:10px 0}#wr .tally b{text-align:right}#wr .tally .tot{font-size:17px;color:var(--gold)}",
    "#wr .why{text-align:center;font-weight:800;color:#e9eef3;margin:6px 0}",
    ".grad{text-align:center;font-weight:900;color:#ffcb3d;margin:10px 0 0}",
    "#wrLb{margin-top:10px}",
    "#btnWar{margin-top:2px}",
    "@media (max-width:900px){#wrBottom{bottom:calc(max(10px,env(safe-area-inset-bottom)) + 46px)}}",
    "@media (max-width:520px){#wrTty{font-size:11.5px;min-height:48px;padding:6px 10px}#wrTty .l:not(:nth-last-child(-n+2)){display:none}#wrNote{font-size:12px;padding:7px 9px}#wrChoice{padding:8px 10px}#wrQ{font-size:14px}#wrOpts button{flex-basis:100%;padding:7px 10px}#wrOpts button b{font-size:14px}#wrTop .pill b{font-size:13px}}"
  ].join("\n");
  document.head.appendChild(st);
}
function dom() {
  var d = document.createElement("div"); d.id = "wr"; d.className = "hide";
  d.innerHTML =
    '<canvas id="wrC" aria-label="War room plotting board"></canvas>' +
    '<div class="wrScr" id="wrPick"><div class="card">' +
      '<h3>☢ War Room: SIOP</h3>' +
      '<p class="muted">SIOP was America\'s secret nuclear war plan. Here are six real strategies from the Cold War. Pick one, read how it worked, then watch how it plays out on the plotting board. You make the big choices.</p>' +
      '<div id="wrPlans"></div><p class="tips" id="wrTot" style="text-align:center;font-weight:800;color:var(--muted)"></p>' +
      '<button class="big grey" id="wrPickBack">BACK TO ALERT FORCE</button><div id="wrLb"></div></div></div>' +
    '<div class="wrScr hide" id="wrBrief"><div class="card"><div class="brief" id="wrBriefBox"></div>' +
      '<button class="big red" id="wrGo">RUN THIS PLAN</button><button class="big grey" id="wrBriefBack">BACK</button></div></div>' +
    '<div class="wrScr hide" id="wrEnd"><div class="card"><h2 class="result-h" id="wrEndH"></h2><div class="stars" id="wrEndStars"><i>★</i><i>★</i><i>★</i></div>' +
      '<p class="why" id="wrEndWhy"></p><div class="tally" id="wrEndTally"></div><div id="wrLesson"></div>' +
      '<div class="row" style="margin-top:12px"><button class="big alt" id="wrAgain">SAME PLAN AGAIN</button><button class="big" id="wrOther">ANOTHER PLAN</button></div>' +
      '<button class="big grey" id="wrEndBack" style="margin-bottom:0">BACK TO ALERT FORCE</button></div></div>' +
    '<div id="wrPlay" class="hide">' +
      '<div id="wrTop"><div class="pill" style="max-width:44vw"><small>War Room</small><b id="wrPlan">Plan</b></div><div class="pill"><small>Clock</small><b id="wrClock">H+00:00</b></div><div class="pill" id="wrDef"><small>DEFCON</small><b id="wrDefN">5</b></div><span class="sp"></span>' +
        '<button class="icon-btn" id="wrSpd" aria-label="Speed">1x</button><button class="icon-btn" id="wrStop" aria-label="Stop">✕</button></div>' +
      '<div id="wrNote" class="hide"></div>' +
      '<div id="wrBottom"><div id="wrChoice" class="hide"><div id="wrQ"></div><div id="wrOpts"></div></div><div id="wrTty"></div></div>' +
    "</div>";
  document.body.appendChild(d);
  // entry button on the Alert Force title screen
  var card = document.querySelector("#scrTitle .card"), tips = $("titleStars");
  var b = document.createElement("button"); b.className = "big red"; b.id = "btnWar"; b.textContent = "☢ WAR ROOM: SIOP";
  if (card && tips) card.insertBefore(b, tips); else if (card) card.appendChild(b);
  b.onclick = openRoom;
  $("wrPickBack").onclick = $("wrEndBack").onclick = closeRoom;
  $("wrBriefBack").onclick = function () { drawPick(); scr("wrPick"); };
  $("wrGo").onclick = startPlan;
  $("wrAgain").onclick = startPlan;
  $("wrOther").onclick = function () { newWar(null); paintSide(); paintStat(); drawPick(); scr("wrPick"); };
  $("wrSpd").onclick = function () { if (!W) return; W.speed = W.speed === 1 ? 2 : W.speed === 2 ? 4 : 1; $("wrSpd").textContent = W.speed + "x"; };
  $("wrStop").onclick = function () { newWar(null); paintSide(); paintStat(); drawPick(); scr("wrPick"); hideNote(); };
  $("wrNote").onclick = hideNote;
  addEventListener("resize", resize3D);
  addEventListener("keydown", function (e) {
    if (!open) return;
    if (W && W.choice && /^[1-4]$/.test(e.key)) { pick(+e.key - 1); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === "Escape") { if (!$("wrPlay").classList.contains("hide")) $("wrStop").onclick(); else closeRoom(); }
    e.stopPropagation();
  }, true);
  document.addEventListener("visibilitychange", function () { if (W) W.paused = document.hidden; });
  try { if (window.Leaderboard && Leaderboard.mount) Leaderboard.mount({ el: "wrLb", game: LBGAME, dir: "desc", unit: "pts", showNick: false, title: "War Room · peace score" }); } catch (e) {}
}
function init() {
  AF = window.AF;
  if (!AF || !window.THREE) return setTimeout(init, 200);
  S = AF.S; sv();
  css(); drawBase(); dom();
  window.AFWarRoom = { open: openRoom, close: closeRoom, pick: pick, get W() { return W; }, PLANS: PLANS, board: board, start: function (i) { cur = i; startPlan(); } };
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
