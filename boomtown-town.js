/* ===================================================================
   BOOMTOWN TOWN: the model village in the middle of the board, the
   players' cottages and towers, and the pictures on the squares.
   Loaded before boomtown-world.js, which calls:
     BTTown.drawStrip(side, px)   one side of the board, as a canvas texture
     BTTown.pic(g, id, x, y, r)   one round picture on any canvas
     BTTown.seaSkin(material)     patches of light on the sea
     BTTown.build(env)            the town itself
   =================================================================== */
window.BTTown = (function () {
"use strict";
const THREE = window.THREE;
const SQ = BT.SQ, GROUPS = BT.GROUPS;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const COL = {}, lin = c => COL[c] || (COL[c] = new THREE.Color(c).convertSRGBToLinear());
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = u => u * u * (3 - 2 * u), sstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));
const TAU = Math.PI * 2;
function seeded(n) { let s = n; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
function canvasTex(w, h, draw, o) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; draw(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv); if (!o || o.srgb !== false) t.encoding = THREE.sRGBEncoding;
  if (o && o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
  t.anisotropy = 8; return t;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

/* ===================================================================
   PICTURES: small drawings for the squares, cards and flags.
   Each is drawn in a 100 x 100 box, on a round badge.
   =================================================================== */
const INK = "#26304f";
const PICS = {
  //  sky colour, ground colour, drawing
  tree: ["#bfe6f7", "#8fcb66", p => { p("M0 74Q26 54 52 70T100 66V100H0Z", "#6fb350"); p("M46 80L48 52L54 52L57 80Z", "#8b5e3c", INK, 2.5); p("M52 60L62 50", 0, "#8b5e3c", 4); p("M50 12C64 12 70 22 69 28C80 30 82 46 70 51C60 57 40 57 31 51C19 47 21 31 32 28C31 20 37 12 50 12Z", "#3f9a4e", INK, 3); p("M40 24C45 18 54 18 58 22M32 38C34 34 38 33 42 35M56 38C60 34 66 36 67 41", 0, "#86cf78", 3.4); }],
  loco: ["#ffe2b8", "#c9a877", p => { p("M0 82H100", 0, "#6d5a48", 5); p("M20 34H44V70H20Z", "#c2453b", INK, 3); p("M25 40H39V51H25Z", "#cfeeff", INK, 2.2); p("M44 46H78Q83 46 83 52V70H44Z", "#2f7d57", INK, 3); p("M66 46L64 30H76L74 46Z", "#2a2f3d", INK, 2.5); p("M16 32H48", 0, INK, 5); p("M83 70L92 78H80Z", "#ffc93c", INK, 2.5); for (const x of [30, 51, 70]) { p.c(x, 74, 8.5, "#ffc93c", INK, 3); p.c(x, 74, 2.6, INK); } p.c(68, 21, 6, "#fff"); p.c(58, 14, 8, "#fff"); p.c(46, 11, 6, "#ffffffcc"); }],
  factory: ["#ffd9a8", "#a9b4c8", p => { p("M12 78V44L30 32V44L48 32V44L66 32V78Z", "#8d9ab8", INK, 3); p("M70 78L73 20H83L86 78Z", "#e2674f", INK, 3); p("M72 34H84.5M71.4 47H85.3", 0, "#fff", 5); p("M18 56H28V64H18ZM34 56H44V64H34ZM50 56H60V64H50Z", "#ffe08a", INK, 2); p("M4 78H96", 0, INK, 3.5); p.c(76, 13, 6, "#fff"); p.c(65, 9, 8, "#fff"); p.c(52, 11, 5, "#ffffffcc"); }],
  penguin: ["#c8ecff", "#f3e2b0", p => { p("M0 78Q30 70 55 78T100 76V100H0Z", "#f3e2b0"); p("M50 14C67 14 71 30 71 46C74 62 70 84 50 84C30 84 26 62 29 46C29 30 33 14 50 14Z", "#3d5a96", INK, 3); p("M50 32C61 26 63 38 62 48C63 66 60 79 50 79C40 79 37 66 38 48C37 38 39 26 50 32Z", "#fff"); p("M29 46C20 54 20 66 24 70C29 66 31 60 31 54ZM71 46C80 54 80 66 76 70C71 66 69 60 69 54Z", "#30497c", INK, 2.6); p.c(43, 34, 3, INK); p.c(57, 34, 3, INK); p("M45 40L55 40L50 47Z", "#ff9a2e", INK, 2); p("M35 86Q41 78 48 85ZM52 85Q59 78 65 86Z", "#ff9a2e", INK, 2.2); }],
  crab: ["#a9e3f5", "#f1dda6", p => { p("M0 66Q25 60 50 66T100 64V100H0Z", "#f1dda6"); p("M26 62L12 70M28 69L16 80M74 62L88 70M72 69L84 80", 0, "#c9552f", 5); p("M28 48L18 36M72 48L82 36", 0, "#e2673a", 6); p("M18 40C4 34 6 16 18 16L18 27L27 20C32 30 28 40 18 40ZM82 40C96 34 94 16 82 16L82 27L73 20C68 30 72 40 82 40Z", "#ef7a46", INK, 3); p("M50 42C70 42 80 52 77 62C73 74 27 74 23 62C20 52 30 42 50 42Z", "#ef7a46", INK, 3); p("M41 43V33M59 43V33", 0, INK, 3); p.c(41, 31, 5, "#fff", INK, 2.2); p.c(59, 31, 5, "#fff", INK, 2.2); p.c(42, 31, 2, INK); p.c(58, 31, 2, INK); p("M42 60Q50 67 58 60", 0, INK, 3); }],
  cap: ["#e6d8ff", "#cbb6f0", p => { p("M28 50V68C28 78 72 78 72 68V50Z", "#3b4a86", INK, 3); p("M50 24L94 44L50 64L6 44Z", "#4c60ad", INK, 3); p("M50 44L82 50V68", 0, "#ffc93c", 3.6); p("M78 66H86L88 82H76Z", "#ffc93c", INK, 2.4); }],
  grapes: ["#d8f1c4", "#a9cf7f", p => { p("M50 14Q54 22 50 32", 0, "#7a5230", 5); p("M52 24C66 8 84 16 86 30C74 36 60 36 52 24Z", "#4fa652", INK, 2.8); for (const [x, y] of [[32, 40], [48, 38], [64, 40], [40, 53], [56, 53], [32, 55], [66, 56], [48, 66], [40, 68], [58, 68], [49, 80]]) { p.c(x, y, 9.4, "#8b46b8", INK, 2.4); p.c(x - 3, y - 3, 2.4, "#d3a4ee"); } }],
  horse: ["#ffe9bd", "#a9cf7f", p => { p("M30 92C26 66 34 52 44 44L28 52C20 54 14 46 19 40L42 20L44 9L53 18C72 22 82 46 80 92Z", "#b06b3a", INK, 3); p("M53 17C75 20 88 44 82 78C76 60 70 44 57 32Z", "#5d3520", INK, 2.6); p.c(42, 30, 3, INK); p.c(23, 44, 1.9, INK); p("M22 48L34 30M36 47L46 23M29 39L42 46", 0, "#e2333a", 3.4); }],
  stadium: ["#bfe3ff", "#6fb350", p => { p("M8 52C8 34 92 34 92 52V68C92 86 8 86 8 68Z", "#7b56d8", INK, 3); p("M8 52C8 34 92 34 92 52C92 70 8 70 8 52Z", "#efeaff", INK, 3); p("M22 52C22 42 78 42 78 52C78 62 22 62 22 52Z", "#5fb84a", INK, 2.4); p("M50 45V59", 0, "#fff", 2.4); p.c(50, 52, 4, 0, "#fff", 2); p("M22 74V66M36 78V70M50 79V71M64 78V70M78 74V66", 0, "#d9caff", 4); p("M14 40V12M86 40V12", 0, INK, 3); p("M6 8H22V17H6ZM78 8H94V17H78Z", "#fff4b8", INK, 2.4); }],
  film: ["#ffd9e2", "#f0a9bd", p => { p("M16 42H84V82H16Z", "#33395c", INK, 3); p("M16 42L13 28L79 13L83 27Z", "#fff", INK, 3); p("M20 40L27 25L39 22L32 37ZM45 34L52 19L64 16L57 31ZM70 29L74 14L79 13L83 26Z", INK); p("M42 52L64 62L42 73Z", "#ffc93c", INK, 2.6); }],
  masks: ["#e3d1ff", "#b99be8", p => { p("M46 26C66 20 82 22 92 28C92 58 82 74 68 76C54 72 46 54 46 26Z", "#4aa8ff", INK, 3); p("M56 44Q62 39 66 44M74 44Q79 39 84 43M60 63Q69 53 78 62", 0, INK, 3.4); p("M8 22C22 14 40 14 54 22C54 54 44 72 31 74C18 72 8 54 8 22Z", "#ffc93c", INK, 3); p("M16 39Q22 32 27 39M35 39Q41 32 46 39", 0, INK, 3.4); p("M19 50Q31 56 43 50Q39 65 31 65Q23 65 19 50Z", "#e2453f", INK, 2.6); }],
  anchor: ["#bfe6f7", "#2f86b8", p => { p("M0 74Q12 66 25 74T50 74T75 74T100 74V100H0Z", "#2f86b8"); p.c(50, 20, 8, 0, INK, 7.6); p.c(50, 20, 8, 0, "#e2a13a", 3.6); p("M50 29V82M32 40H68M16 56C18 74 32 83 50 83C68 83 82 74 84 56", 0, INK, 11); p("M50 29V82M32 40H68M16 56C18 74 32 83 50 83C68 83 82 74 84 56", 0, "#e2a13a", 6); p("M8 63L17 47L27 61ZM92 63L83 47L73 61Z", "#e2a13a", INK, 2.8); }],
  surf: ["#bfefff", "#29a3d6", p => { p("M0 92C10 40 40 20 66 26C84 30 88 46 78 54C74 40 56 40 50 54C46 66 60 78 100 78V100H0Z", "#1f8fc7", INK, 3); p("M66 26C84 30 88 46 78 54C74 40 56 40 50 54C44 42 48 30 66 26Z", "#fff", INK, 2.4); p("M8 86C16 62 26 50 38 44M18 92C24 74 32 64 42 60", 0, "#8fdcf7", 3.4); p("M63 12C74 20 78 62 70 88C60 80 52 36 63 12Z", "#ff6f61", INK, 3); p("M65 20C70 38 72 64 69 82", 0, "#fff", 4); }],
  coffee: ["#ffe4c7", "#d9a878", p => { p("M70 46H80C92 46 92 68 78 68H70", 0, INK, 10); p("M70 46H80C92 46 92 68 78 68H70", 0, "#fff", 4.6); p("M20 40H74V62C74 78 64 82 47 82C30 82 20 78 20 62Z", "#fff", INK, 3); p("M20 40C20 33 74 33 74 40C74 48 20 48 20 40Z", "#7a4a2a", INK, 2.8); p("M47 37C52 40 47 45 42 42", 0, "#f0d2ac", 3); p("M36 28C31 21 41 18 36 10M50 28C45 21 55 18 50 10M62 28C57 21 67 18 62 12", 0, "#b98d68", 3.4); p("M14 86H82", 0, INK, 4.5); }],
  blossom: ["#ffeef5", "#cfe8b0", p => { p("M8 90C26 78 30 60 52 50C64 44 74 34 90 30M38 66C46 74 58 74 66 82", 0, "#7a5230", 5.5); for (const [x, y, s] of [[34, 38, 1.15], [68, 58, 1], [72, 24, 0.85]]) { for (let k = 0; k < 5; k++) p.c(x + Math.cos(k * 1.257 - 1.57) * 9.4 * s, y + Math.sin(k * 1.257 - 1.57) * 9.4 * s, 7.8 * s, "#ff9cc4", INK, 2); for (let k = 0; k < 5; k++) p.c(x + Math.cos(k * 1.257 - 1.57) * 7.4 * s, y + Math.sin(k * 1.257 - 1.57) * 7.4 * s, 6 * s, "#ffb9d6"); p.c(x, y, 4.4 * s, "#ffd23f", INK, 1.6); } }],
  bags: ["#fff0c9", "#ecc98a", p => { p("M52 40C52 22 76 22 76 40", 0, INK, 4); p("M44 38H86L90 84H42Z", "#35b0c9", INK, 3); p("M20 48C20 30 42 30 42 48", 0, INK, 4); p("M10 46H52L56 86H8Z", "#ff6b8b", INK, 3); p("M31 74C16 64 24 55 31 62C38 55 46 64 31 74Z", "#fff"); }],
  rowing: ["#c6ecf7", "#3f9ccc", p => { p("M0 62Q12 57 25 62T50 62T75 62T100 62V100H0Z", "#3f9ccc"); p("M30 18H70L78 36H22Z", "#2b4fd8", INK, 2.8); p("M27 36H73V56H27Z", "#5a86e8", INK, 2.8); p("M42 40H58V56H42Z", "#fff", INK, 2.2); p("M2 68C20 74 80 74 98 68C88 82 12 82 2 68Z", "#e2674f", INK, 3); p("M20 90L46 66M80 90L54 66", 0, "#c98d4a", 4); p("M14 96L22 85L27 90L18 98ZM86 96L78 85L73 90L82 98Z", "#ffc93c", INK, 2); }],
  yacht: ["#bfe6ff", "#2f93c9", p => { p("M0 72Q12 67 25 72T50 72T75 72T100 72V100H0Z", "#2f93c9"); p("M50 8V68", 0, INK, 3.6); p("M54 12C76 30 82 48 82 60H54Z", "#fff", INK, 3); p("M46 18V60H20C32 48 42 34 46 18Z", "#ff8a3d", INK, 3); p("M14 66H88C84 80 74 82 66 82H34C24 82 18 76 14 66Z", "#26407c", INK, 3); p("M20 71H82", 0, "#fff", 3); }],
  bridge: ["#ffd7b0", "#3f9ccc", p => { p("M0 70Q12 65 25 70T50 70T75 70T100 70V100H0Z", "#3f9ccc"); p("M8 56C20 22 44 22 50 56C56 22 80 22 92 56", 0, INK, 7); p("M8 56C20 22 44 22 50 56C56 22 80 22 92 56", 0, "#e25a4a", 3.4); p("M20 38V56M30 31V56M40 38V56M60 38V56M70 31V56M80 38V56", 0, INK, 2.6); p("M0 56H100V63H0Z", "#c9d2de", INK, 2.8); p("M8 63H17V82H8ZM45 63H55V84H45ZM83 63H92V82H83Z", "#9aa6ba", INK, 2.6); }],
  swan: ["#c6ecf7", "#4aa3d0", p => { p("M0 72Q12 67 25 72T50 72T75 72T100 72V100H0Z", "#4aa3d0"); p("M28 26C14 24 14 6 32 8C48 10 46 30 42 44C40 52 44 54 52 50C66 42 84 46 92 54C88 74 70 78 50 78C28 78 22 62 28 46C32 36 38 26 31 22Z", "#262a3a", INK, 2.6); p("M52 58C62 50 78 52 86 58C80 66 64 68 52 58Z", "#454b66"); p("M80 50L95 44L91 60Z", "#fff", INK, 2); p("M18 16L4 24L20 25Z", "#e2333a", INK, 2.2); p.c(27, 15, 2.4, "#fff"); }],
  sunset: ["#ffb36b", "#2f7fae", p => { p("M0 0H100V34H0Z", "#ff8f6b"); p("M0 30H100V60H0Z", "#ffc07a"); for (let k = 0; k < 9; k++) { const a = Math.PI + k * Math.PI / 8; p("M" + (50 + Math.cos(a) * 30) + " " + (58 + Math.sin(a) * 30) + "L" + (50 + Math.cos(a) * 41) + " " + (58 + Math.sin(a) * 41), 0, "#fff0b8", 4); } p.c(50, 58, 24, "#ffe05a", INK, 2.6); p("M0 58H100V100H0Z", "#2f7fae"); p("M0 58H100", 0, INK, 2.6); p("M32 68H68M38 77H62M43 86H57", 0, "#ffe05a", 4); p("M4 74H18M82 72H96M10 86H26M76 88H92", 0, "#7fc0e0", 3); }],
  cruiser: ["#c9f0ff", "#2388bd", p => { p("M0 72Q12 67 25 72T50 72T75 72T100 72V100H0Z", "#2388bd"); p("M28 44H66L78 58H22Z", "#fff", INK, 2.8); p("M34 47H62L68 55H31Z", "#54749c"); p("M38 32H58L64 44H34Z", "#fff", INK, 2.6); p("M46 32V20M46 20L58 24L46 28", "#ff6f61", INK, 2.4); p("M8 57H96C90 74 82 80 72 80H24C14 78 10 70 8 57Z", "#fff", INK, 3); p("M11 65H92", 0, "#2b4fd8", 4); for (const x of [30, 42, 54]) p.c(x, 72, 2.7, "#54749c"); }],
  train: ["#d3ecff", "#a9b4c8", p => { p("M34 82L22 98M66 82L78 98M28 92H72", 0, "#6d5a48", 4); p("M26 24C26 12 74 12 74 24L78 68C78 80 70 84 62 84H38C30 84 22 80 22 68Z", "#f4f7fb", INK, 3); p("M23 56H77L78 68C78 80 70 84 62 84H38C30 84 22 80 22 68Z", "#2f9e57", INK, 2.6); p("M31 26C36 23 64 23 69 26L72 48H28Z", "#33507c", INK, 2.6); p("M36 28L46 27L38 46H31Z", "#8fc4ea"); p.c(33, 67, 5, "#fff4b8", INK, 2.4); p.c(67, 67, 5, "#fff4b8", INK, 2.4); p("M43 66H57V74H43Z", "#ffc93c", INK, 2.2); p("M44 14L40 5H60L56 14", 0, INK, 2.8); }],
  power: ["#fff1b8", "#d3d9e6", p => { p("M12 84C20 64 18 52 14 40H42C38 52 36 64 44 84Z", "#e9edf5", INK, 3); p("M15 48H41", 0, "#ee6b5b", 5); p.c(24, 28, 7, "#fff"); p.c(34, 22, 9, "#fff"); p.c(44, 16, 6, "#ffffffcc"); p("M72 8L46 52H62L54 92L88 42H70L80 8Z", "#ffc01f", INK, 3.2); }],
  water: ["#d3f3ff", "#8fd0ec", p => { p("M50 10C64 32 78 46 78 62C78 80 66 90 50 90C34 90 22 80 22 62C22 46 36 32 50 10Z", "#2f9ee0", INK, 3.2); p("M34 60C34 72 42 79 50 80", 0, "#c9efff", 5); p("M50 24C58 36 66 46 69 56", 0, "#6cc4f2", 4); }],
  council: ["#d9e4f5", "#a9cf7f", p => { p("M50 14L90 36H10Z", "#f4ead2", INK, 3); p.c(50, 28, 4.4, "#ffc93c", INK, 2); p("M14 36H86V44H14Z", "#e3d6b8", INK, 2.6); for (const x of [18, 36, 54, 72]) p("M" + x + " 44H" + (x + 10) + "V74H" + x + "Z", "#fffaf0", INK, 2.4); p("M8 74H92V84H8Z", "#d3c4a2", INK, 2.8); }],
  suitcase: ["#ffe4c7", "#f0c890", p => { p("M36 32V18H64V32", 0, INK, 8); p("M36 32V18H64V32", 0, "#ffc93c", 3.6); p("M14 32H86V82H14Z", "#2fa8c9", INK, 3); p("M28 32V82M72 32V82", 0, INK, 7); p("M28 32V82M72 32V82", 0, "#ffc93c", 3.4); p.c(50, 57, 11, "#ff6f61", INK, 2.4); p("M43 60Q50 44 57 60Z", "#fff"); }],
  news: ["#ffdedb", "#f0a7a0", p => { p("M74 30H88V78C88 86 74 86 74 78Z", "#e8dcc4", INK, 2.8); p("M12 18H74V80C74 84 77 85 80 85H20C14 85 12 82 12 78Z", "#fffaf0", INK, 3); p("M20 26H66V37H20Z", "#d8343c"); p("M20 45H40V64H20Z", "#7fb9e0", INK, 2); p("M47 47H66M47 55H66M47 63H66M20 72H66", 0, "#9a92a8", 3.4); }],
  gift: ["#d5f5dc", "#8fd0a0", p => { p("M50 34C36 8 14 18 26 34ZM50 34C64 8 86 18 74 34Z", "#ffc93c", INK, 3); p("M16 48H84V88H16Z", "#e2453f", INK, 3); p("M10 34H90V50H10Z", "#f2645d", INK, 3); p("M42 34H58V88H42Z", "#ffc93c", INK, 2.6); }],
  payday: ["#fff3c9", "#ffd76b", p => { p("M14 40L52 24L90 40V84H14Z", "#fffaf0", INK, 3); p("M30 14H74V56H30Z", "#7fce8a", INK, 2.8); p.c(52, 34, 9, "#eaf8ea", INK, 2.2); p("M14 42L52 64L90 42V86H14Z", "#fff1d0", INK, 3); p.c(74, 74, 15, "#ffc01f", INK, 3); p.c(74, 74, 9.6, 0, "#a86a00", 2.4); p("M74 67V81M70 74H78", 0, "#a86a00", 3); }],
  beach: ["#bfefff", "#f6e2ae", p => { p("M0 62Q12 57 25 62T50 62T75 62T100 62V80H0Z", "#39a9d6"); p("M0 76Q50 68 100 76V100H0Z", "#f6e2ae"); p("M54 34L42 90", 0, INK, 4.4); p("M18 34C28 8 74 2 90 40C78 34 70 36 64 42C56 34 46 34 40 36C32 30 24 30 18 34Z", "#ff6f61", INK, 3); p("M40 36C40 24 46 14 54 13C64 18 66 30 64 42C56 34 46 34 40 36Z", "#fff", INK, 2.4); p.c(76, 86, 8, "#ffd23f", INK, 2.6); }],
  busted: ["#ffd9d2", "#c9cfdf", p => { p("M8 60L20 42H62L74 58L92 62V76H8Z", "#f4f7fb", INK, 3); p("M8 62H92V69H8Z", "#2b4fd8"); p("M25 46H39V57H18ZM43 46H60L67 57H43Z", "#7fb9e0", INK, 2.2); p.c(26, 77, 8.6, "#2a2f3d", INK, 2); p.c(74, 77, 8.6, "#2a2f3d", INK, 2); p.c(26, 77, 3.4, "#dfe5ee"); p.c(74, 77, 3.4, "#dfe5ee"); p("M32 34H42V42H32Z", "#ff3b3b", INK, 2.2); p("M42 34H52V42H42Z", "#3a7bff", INK, 2.2); p("M22 26L14 18M42 26V14M62 26L70 18", 0, "#ff8a3d", 4); }],
  lock: ["#ffe0b8", "#e8a45a", p => { p("M32 46V32C32 8 68 8 68 32V46", 0, INK, 13); p("M32 46V32C32 8 68 8 68 32V46", 0, "#c9d2de", 7); p("M20 44H80V88H20Z", "#ffc93c", INK, 3.4); p.c(50, 62, 6.4, INK); p("M47 64H53L55 78H45Z", INK); }],
  festival: ["#efd9ff", "#c9a4f0", p => { p("M4 20Q50 44 96 20", 0, INK, 3); [["#ff5d8f", 14], ["#ffc93c", 31], ["#4aa8ff", 48], ["#5fd36a", 65], ["#ff8a3d", 82]].forEach(([c, x], k) => { const y = 25 + [1, 6, 8, 6, 1][k]; p("M" + (x - 7) + " " + y + "H" + (x + 9) + "L" + (x + 1) + " " + (y + 18) + "Z", c, INK, 2.2); }); p("M36 92L50 58L64 92Z", "#ff6f61", INK, 2.8); p("M50 58L46 48M50 58L60 50M50 58V46", 0, "#ffc93c", 3.4); }],
  roadworks: ["#ffe6b0", "#8b90a0", p => { p("M42 14H58L74 78H26Z", "#ff7f2e", INK, 3.2); p("M37.5 34H62.5L66 47H34ZM30.6 60H69.4L72 70H28Z", "#fff"); p("M14 78H86V88H14Z", "#ff7f2e", INK, 3); }],
  grant: ["#d3ecff", "#a9cf7f", p => { p("M14 88V12H22V88", "#f0a92b", INK, 2.6); p("M6 14H92V22H6Z", "#f0a92b", INK, 2.6); p("M74 22V42", 0, INK, 3); p("M50 62L74 42L98 62Z", "#e2453f", INK, 3); p("M56 62H92V88H56Z", "#fffaf0", INK, 3); p("M69 70H79V88H69Z", "#8b5e3c", INK, 2.2); }],
  star: ["#fff3c9", "#ffd76b", p => { p("M50 12L61 38L90 41L68 60L75 88L50 73L25 88L32 60L10 41L39 38Z", "#ffc01f", INK, 3); }]
};
// what is on each square
const SQ_PIC = { 0: "payday", 1: "tree", 3: "loco", 6: "factory", 8: "penguin", 9: "crab", 11: "cap", 13: "grapes", 14: "horse", 16: "stadium", 18: "film", 19: "masks", 21: "anchor", 23: "surf", 24: "coffee", 26: "blossom", 27: "bags", 29: "rowing", 31: "yacht", 32: "bridge", 34: "swan", 37: "sunset", 39: "cruiser", 5: "train", 15: "train", 25: "train", 35: "train", 12: "power", 28: "water", 4: "council", 38: "suitcase", 2: "news", 17: "news", 33: "news", 7: "gift", 22: "gift", 36: "gift", 20: "beach", 30: "busted", 10: "lock" };
function pic(g, id, x, y, r, o) {
  const P = PICS[id] || PICS.star; o = o || {};
  g.save(); g.translate(x, y); g.scale(r / 50, r / 50); g.lineJoin = g.lineCap = "round";
  const c = (cx, cy, cr, fill, line, lw) => { g.beginPath(); g.arc(cx, cy, cr, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
  const p = (d, fill, line, lw) => { const q = new Path2D(d); if (fill) { g.fillStyle = fill; g.fill(q); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(q); } }; p.c = c;
  if (o.shadow !== false) c(0, 2.5, 51, "rgba(40,30,20,.22)");
  c(0, 0, 50, "#fff"); g.beginPath(); g.arc(0, 0, 45.5, 0, 7); g.clip();
  const q = g.createLinearGradient(0, -46, 0, 46); q.addColorStop(0, P[0]); q.addColorStop(0.62, "#ffffff"); q.addColorStop(0.63, P[1]); q.addColorStop(1, P[1]); g.fillStyle = q; g.fillRect(-50, -50, 100, 100);
  g.translate(-43, -43); g.scale(0.86, 0.86); P[2](p); g.restore();
  g.save(); g.translate(x, y); g.scale(r / 50, r / 50); c(0, 0, 45.5, 0, "rgba(38,48,79,.55)", 1.6); g.restore();
}

/* ---------------- the squares (four strips, sharp enough to read up close) ---------------- */
const WD = 1.2;
const DISP = "'Lilita One','Arial Rounded MT Bold',Arial,sans-serif";
function drawStrip(side, px) {
  const K = px / 12.8, h = Math.round(2 * K);
  return canvasTex(px, h, g => {
    g.textAlign = "center"; g.textBaseline = "middle";
    const F = (sz, fam) => { g.font = (fam ? "400 " : "900 ") + Math.round(sz * K) + "px " + (fam || "Nunito, 'Arial Rounded MT Bold', Arial, sans-serif"); };
    const fit = (txt, maxW, sz, fam) => { F(sz, fam); while (g.measureText(txt).width > maxW * K && sz > 0.08) { sz -= 0.006; F(sz, fam); } return sz; };
    // light on two edges, shade on the other two: each square looks like a thick tile
    const bevel = (x0, w) => {
      const b = 0.034 * K, e = 0.012 * K, x1 = x0 + w - e, xa = x0 + e, y0 = e, y1 = h - e;
      const side = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(p => g.lineTo(p[0], p[1])); g.fill(); };
      side("rgba(255,255,255,.75)", [[xa, y0], [x1, y0], [x1 - b, y0 + b], [xa + b, y0 + b]]); side("rgba(255,255,255,.5)", [[xa, y0], [xa + b, y0 + b], [xa + b, y1 - b], [xa, y1]]);
      side("rgba(60,40,10,.2)", [[x1, y0], [x1, y1], [x1 - b, y1 - b], [x1 - b, y0 + b]]); side("rgba(60,40,10,.28)", [[xa, y1], [x1, y1], [x1 - b, y1 - b], [xa + b, y1 - b]]);
      g.strokeStyle = "#2a2f45"; g.lineWidth = Math.max(2, 0.018 * K); g.strokeRect(x0, 0, w, h);
    };
    for (let n = 1; n < 10; n++) {
      const i = side * 10 + n, s = SQ[i], x0 = (10.8 - n * WD) * K, w = WD * K, cx = x0 + w / 2;
      const col = s.g && GROUPS[s.g] ? GROUPS[s.g].col : { station: "#4b5670", utility: "#5e7f9c", tax: "#8b6fae", news: "#d8434a", lucky: "#2f9e57" }[s.t];
      const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#fffaf0"); bg.addColorStop(1, "#efe4cb"); g.fillStyle = bg; g.fillRect(x0, 0, w, h);
      g.save(); g.globalAlpha = 0.24; const tint = g.createLinearGradient(0, h, 0, h * 0.2); tint.addColorStop(0, col); tint.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = tint; g.fillRect(x0, 0, w, h); g.restore();
      if (s.t === "street") {
        g.fillStyle = col; g.fillRect(x0, 0, w, 0.46 * K);
        g.fillStyle = "rgba(255,255,255,.14)"; for (let k = 0; k < 6; k++) g.fillRect(x0 + (k * 0.2 + 0.05) * K, 0, 0.1 * K, 0.46 * K); // paving
        g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(x0, 0.435 * K, w, 0.025 * K); g.fillStyle = "rgba(255,255,255,.8)"; g.fillRect(x0, 0.46 * K, w, 0.012 * K);
      }
      const top = s.t === "street" ? 0.65 : s.t === "station" || s.t === "utility" ? 0.46 : 0.34;
      const name = s.t === "news" ? "Headline" : s.t === "lucky" ? "Lucky Dip" : s.name, words = name.split(" ");
      const lines = words.length > 1 && name.length > 9 ? words : [name], paid = s.price || s.amt;
      let sz = 0.23; for (const l of lines) sz = Math.min(sz, fit(l, 1.06, lines.length > 1 && s.t === "street" ? 0.205 : 0.23, DISP));
      const gap = lines.length > 1 && s.t === "street" ? 0.185 : 0.21;
      F(sz, DISP); g.fillStyle = s.t === "news" ? "#b3202a" : s.t === "lucky" ? "#17713a" : "#1a2138"; lines.forEach((l, k) => g.fillText(l, cx, (top + k * gap) * K));
      const y0 = top + (lines.length - 1) * gap + 0.13, y1 = paid ? 1.55 : 1.84, r = Math.min(paid ? 0.33 : 0.44, (y1 - y0) / 2);
      pic(g, SQ_PIC[i], cx, (y0 + y1) / 2 * K, r * K);
      if (paid) {
        const txt = (s.amt ? "Pay $" : "$") + paid; const fs = fit(txt, 0.9, 0.21), pw = Math.max(0.72 * K, g.measureText(txt).width + 0.2 * K);
        rr(g, cx - pw / 2, 1.585 * K + 0.015 * K, pw, 0.27 * K, 0.135 * K); g.fillStyle = "rgba(0,0,0,.25)"; g.fill();
        rr(g, cx - pw / 2, 1.585 * K, pw, 0.27 * K, 0.135 * K); g.fillStyle = s.amt ? "#a62c45" : "#1a2138"; g.fill();
        g.fillStyle = s.amt ? "#fff" : "#ffd35c"; F(fs); g.fillText(txt, cx, 1.73 * K);
      }
      bevel(x0, w);
    }
    // the corner on the right-hand end
    const x0 = 10.8 * K, w = 2 * K, grads = [["#fff3c9", "#ffc93c"], ["#dfe3ee", "#9aa6c4"], ["#cdf1ff", "#ffe3a3"], ["#ffd9d2", "#ff8a7a"]][side];
    const bg = g.createLinearGradient(x0, 0, x0 + w, h); bg.addColorStop(0, grads[0]); bg.addColorStop(1, grads[1]); g.fillStyle = bg; g.fillRect(x0, 0, w, h);
    g.save(); g.translate(x0 + w / 2, h / 2);
    if (side === 1) {
      g.fillStyle = "#e8833a"; g.fillRect(-w / 2, -h / 2, w * 0.68, h * 0.68); g.fillStyle = "rgba(0,0,0,.09)"; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) if ((a + b) % 2) g.fillRect(-w / 2 + a * w * 0.1133, -h / 2 + b * h * 0.1133, w * 0.1133, h * 0.1133);
      g.strokeStyle = "#2a2f45"; g.lineWidth = 0.03 * K; g.strokeRect(-w / 2, -h / 2, w * 0.68, h * 0.68);
      g.fillStyle = "#1a2138"; F(0.24, DISP); g.fillText("LOCK-UP", -0.32 * K, 0.22 * K);
      F(0.2, DISP); g.fillText("JUST VISITING", 0, 0.7 * K); g.save(); g.translate(0.7 * K, -0.22 * K); g.rotate(-Math.PI / 2); g.fillText("JUST VISITING", 0, 0); g.restore();
    } else {
      g.rotate(-Math.PI / 4);
      const T = [["PAYDAY", "#b3202a", "Collect $200"], 0, ["BEACH DAY", "#13629c", "Have a rest"], ["BUSTED!", "#a3141e", "Go to the Lock-up"]][side];
      g.fillStyle = "rgba(255,255,255,.22)"; for (let k = 0; k < 12; k++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1.38 * K, k * TAU / 12, (k + 0.5) * TAU / 12); g.fill(); }
      pic(g, SQ_PIC[side * 10], 0, -0.24 * K, 0.4 * K);
      g.fillStyle = T[1]; fit(T[0], 1.5, 0.4, DISP); g.lineWidth = 0.07 * K; g.strokeStyle = "#fff"; g.lineJoin = "round"; g.strokeText(T[0], 0, 0.4 * K); g.fillText(T[0], 0, 0.4 * K);
      g.fillStyle = "#1a2138"; F(0.17); g.fillText(T[2], 0, 0.67 * K);
    }
    g.restore(); bevel(x0, w);
  });
}

/* ===================================================================
   THE KIT: glues hundreds of small shapes into one mesh.
   Every corner carries a colour and "fx" (surface, u, v, glow), so one
   material can draw glass, tiles, boards, leaves and lamps in one go.
   =================================================================== */
const M = { plain: 0, punched: 1, glass: 2, ribbon: 3, flats: 4, leaf: 5, shiny: 6, earth: 7, wing: 8, tint: 9, tintIron: 10, tintTile: 11, boards: 12, blocks: 13, brick: 14, iron: 15, tile: 16, seats: 17, stripes: 18 };
const PR = {};
function prim(key, make) {
  if (PR[key]) return PR[key];
  let g = make(); if (g.index) g = g.toNonIndexed();
  const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv ? g.attributes.uv.array : new Float32Array(p.length / 3 * 2), c = p.length / 3, a = new Float32Array(c); let lo = 1e9, hi = -1e9;
  for (let i = 0; i < c; i++) { lo = Math.min(lo, p[i * 3 + 1]); hi = Math.max(hi, p[i * 3 + 1]); }
  for (let i = 0; i < c; i++) a[i] = (p[i * 3 + 1] - lo) / (hi - lo || 1);
  return PR[key] = { p, n, u, a, c };
}
// throw away the faces nobody can see (the undersides)
const topless = (g, keep) => { g = g.index ? g.toNonIndexed() : g; const o = new THREE.BufferGeometry(); for (const k of ["position", "normal", "uv"]) { const s = g.attributes[k], z = s.itemSize, out = []; for (let t = 0; t < s.count; t += 3) if (keep(g.attributes.normal, t)) for (let j = 0; j < 3 * z; j++) out.push(s.array[t * z + j]); o.setAttribute(k, new THREE.Float32BufferAttribute(out, z)); } return o; };
const flatTris = pts => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts.flatMap(p => p.slice(0, 3)), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(pts.flatMap(p => [p[3] || 0, p[4] || 0]), 2)); g.computeVertexNormals(); return g; };
const G = {
  box: () => prim("box", () => topless(new THREE.BoxGeometry(1, 1, 1), (n, t) => n.getY(t) > -0.5)),
  cube: () => prim("cube", () => new THREE.BoxGeometry(1, 1, 1)),
  cyl: (n, top) => prim("cyl" + n + "_" + top, () => topless(new THREE.CylinderGeometry(top == null ? 1 : top, 1, 1, n || 12), (N, t) => N.getY(t) > -0.9)),
  tube: (n, top) => prim("tube" + n + "_" + top, () => new THREE.CylinderGeometry(top == null ? 1 : top, 1, 1, n || 6, 1, true)),
  cone: n => prim("cone" + n, () => new THREE.ConeGeometry(1, 1, n || 8, 1, true)),
  ball: (a, b) => prim("ball" + a + "_" + b, () => new THREE.SphereGeometry(1, a || 10, b || 7)),
  dome: (a, b) => prim("dome" + a + "_" + b, () => new THREE.SphereGeometry(1, a || 16, b || 6, 0, TAU, 0, Math.PI / 2)),
  tor: (r, a, b, arc) => prim("tor" + [r, a, b, arc], () => new THREE.TorusGeometry(1, r, a, b, arc || TAU)),
  // a lumpy ball, for leaves and rocks
  blob: (d, seed) => prim("blob" + d + "_" + seed, () => {
    const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position, v = V(0, 0, 0), n = [];
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); n.push(v.x, v.y, v.z); const k = 1 + 0.2 * Math.sin(v.x * 5.1 + seed) * Math.cos(v.z * 4.7 + seed * 2) + 0.12 * Math.sin(v.y * 7 + seed * 3 + v.x * 3); p.setXYZ(i, v.x * k, v.y * k * (v.y < 0 ? 0.72 : 1), v.z * k); }
    g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); return g;
  }),
  // roofs, 1 x 1 x 1 with the ridge along x: straight ends, or sloping ends (r = how long the ridge is)
  gable: () => prim("gable", () => flatTris([[-.5, 0, .5, 0, 0], [.5, 0, .5, 1, 0], [.5, 1, 0, 1, 1], [-.5, 0, .5, 0, 0], [.5, 1, 0, 1, 1], [-.5, 1, 0, 0, 1], [.5, 0, -.5, 0, 0], [-.5, 0, -.5, 1, 0], [-.5, 1, 0, 1, 1], [.5, 0, -.5, 0, 0], [-.5, 1, 0, 1, 1], [.5, 1, 0, 0, 1], [.5, 0, .5], [.5, 0, -.5], [.5, 1, 0], [-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, 0]])),
  hip: r => prim("hip" + r, () => { const e = r / 2; return flatTris([[-.5, 0, .5, 0, 0], [.5, 0, .5, 1, 0], [e, 1, 0, .5 + e, 1], [-.5, 0, .5, 0, 0], [e, 1, 0, .5 + e, 1], [-e, 1, 0, .5 - e, 1], [.5, 0, -.5, 0, 0], [-.5, 0, -.5, 1, 0], [-e, 1, 0, .5 + e, 1], [.5, 0, -.5, 0, 0], [-e, 1, 0, .5 + e, 1], [e, 1, 0, .5 - e, 1], [.5, 0, .5, 0, 0], [.5, 0, -.5, 1, 0], [e, 1, 0, .5, 1], [-.5, 0, -.5, 0, 0], [-.5, 0, .5, 1, 0], [-e, 1, 0, .5, 1]]); }),
  // a sloping sheet: high at the back (-z), low at the front (+z)
  lean: () => prim("lean", () => flatTris([[-.5, 0, .5, 0, 0], [.5, 0, .5, 1, 0], [.5, 1, -.5, 1, 1], [-.5, 0, .5, 0, 0], [.5, 1, -.5, 1, 1], [-.5, 1, -.5, 0, 1], [.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, -.5]])),
  face: () => prim("face", () => new THREE.PlaneGeometry(1, 1))
};
// footprints for buildings: [x, z, nx, nz], going round
function roundRect(w, d, r, seg) { const o = [], a = w / 2 - r, b = d / 2 - r; [[a, b, 0], [-a, b, 1], [-a, -b, 2], [a, -b, 3]].forEach(([x, z, q]) => { for (let k = 0; k <= seg; k++) { const t = (q + k / seg) * Math.PI / 2, c = Math.cos(t), s = Math.sin(t); o.push([x + c * r, z + s * r, c, s]); } }); return o; }
function ellipse(a, b, n) { const o = []; for (let k = 0; k < n; k++) { const t = k / n * TAU, c = Math.cos(t), s = Math.sin(t), l = Math.hypot(c / a, s / b); o.push([c * a, s * b, c / a / l, s / b / l]); } return o; }
const rect = (w, d) => [[w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2]];
const scalePts = (p, k, k2) => p.map(q => [q[0] * k, q[1] * (k2 == null ? k : k2), q[2], q[3]]);

function Kit() {
  const pos = [], nor = [], col = [], fx = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), n3 = new THREE.Matrix3(), v = V(0, 0, 0);
  let mode = 0, su = 1, sv = 1, gl = 0, ao = 0.2, seed = 0;
  const self = {
    base: new THREE.Matrix4(), get count() { return pos.length / 9; },
    at(x, y, z, ry, s, sy) { self.base.compose(V(x || 0, y || 0, z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), V(s || 1, sy || s || 1, s || 1)); return self; },
    fx(md, a, b, sd) { mode = md || 0; su = a == null ? 1 : a; sv = b == null ? 1 : b; seed = sd || 0; return self; },
    glow(g) { gl = g || 0; return self; }, ao(a) { ao = a; return self; },
    add(P, c, x, y, z, sx, sy, sz, rx, ry, rz) {
      e.set(rx || 0, ry || 0, rz || 0); q.setFromEuler(e); sx = sx == null ? 1 : sx; sy = sy == null ? sx : sy; sz = sz == null ? sx : sz;
      m.compose(V(x || 0, y || 0, z || 0), q, V(sx, sy, sz)); m.premultiply(self.base); n3.getNormalMatrix(m); const k = lin(c), p = P.p, n = P.n;
      for (let i = 0; i < P.c; i++) {
        v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.set(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z);
        const d = 1 - ao * (1 - P.a[i]); col.push(k.r * d, k.g * d, k.b * d); fx.push(mode, P.u[i * 2] * su + seed * 64, P.u[i * 2 + 1] * sv, gl);
      }
      return self;
    },
    box(c, x, y, z, w, h, d, ry, rx, rz) { return self.add(rx || rz ? G.cube() : G.box(), c, x, y + h / 2, z, w, h, d, rx, ry, rz); },
    cyl(c, x, y, z, r, h, n, top) { return self.add(G.cyl(n || 12, top), c, x, y + h / 2, z, r, h, r); },
    post(c, x, y, z, r, h, n, top) { return self.add(G.tube(n || 5, top), c, x, y + h / 2, z, r, h, r); },
    cone(c, x, y, z, r, h, n) { return self.add(G.cone(n || 8), c, x, y + h / 2, z, r, h, r); },
    ball(c, x, y, z, rx, ry, rz) { return self.add(rx < 0.02 ? G.ball(5, 4) : rx < 0.04 ? G.ball(7, 5) : G.ball(9, 6), c, x, y, z, rx, ry == null ? rx : ry, rz == null ? rx : rz); },
    // a flat picture frame on a wall that faces +z (turn it with ry)
    face(c, x, y, z, w, h, ry, rx) { return self.add(G.face(), c, x, y + h / 2, z, w, h, 1, rx, ry); },
    // a thin beam between two points
    bar(c, a, b, t, t2) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz); return self.add(G.cube(), c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, L, t, t2 || t, 0, -Math.atan2(dz, dx), Math.asin(dy / L)); },
    vert(p, n, c, u, w, d) { v.set(p[0], p[1], p[2]).applyMatrix4(self.base); pos.push(v.x, v.y, v.z); v.set(n[0], n[1], n[2]).transformDirection(self.base); nor.push(v.x, v.y, v.z); const k = lin(c); d = d == null ? 1 : d; col.push(k.r * d, k.g * d, k.b * d); fx.push(mode, u + seed * 64, w, gl); },
    // walls round a footprint, with bays and floors for the window patterns, and a flat top
    prism(c, pts, y, h, o) {
      o = o || {}; const n = pts.length, tp = o.taper == null ? 1 : o.taper; let per = 0; const L = pts.map((p, i) => { const r = pts[(i + 1) % n], d = Math.hypot(r[0] - p[0], r[1] - p[1]); per += d; return d; });
      const bays = o.bay ? Math.max(3, Math.round(per / o.bay)) : 1, fl = o.floor ? Math.max(1, Math.round(h / o.floor)) : 1; let d = 0;
      for (let i = 0; i < n; i++) {
        const A = pts[i], B = pts[(i + 1) % n], u0 = d / per * bays, u1 = (d + L[i]) / per * bays; d += L[i]; if (L[i] < 1e-5) continue;
        const ex = B[0] - A[0], ez = B[1] - A[1], fn = [ez / L[i], 0, -ex / L[i]], na = A[2] == null ? fn : [A[2], 0, A[3]], nb = B[2] == null ? fn : [B[2], 0, B[3]], s = 1 - ao;
        const a0 = [A[0], y, A[1]], b0 = [B[0], y, B[1]], a1 = [A[0] * tp, y + h, A[1] * tp], b1 = [B[0] * tp, y + h, B[1] * tp];
        self.vert(a0, na, c, u0, 0, s); self.vert(a1, na, c, u0, fl); self.vert(b0, nb, c, u1, 0, s); self.vert(b0, nb, c, u1, 0, s); self.vert(a1, na, c, u0, fl); self.vert(b1, nb, c, u1, fl);
      }
      if (o.top) { const mo = mode, g0 = gl; mode = 0; gl = 0; for (let i = 0; i < n; i++) { const A = pts[i], B = pts[(i + 1) % n], N = [0, 1, 0]; self.vert([0, y + h, 0], N, o.top, 0, 0); self.vert([B[0] * tp, y + h, B[1] * tp], N, o.top, 0, 0); self.vert([A[0] * tp, y + h, A[1] * tp], N, o.top, 0, 0); } mode = mo; gl = g0; }
      return self;
    },
    // a skin between two rings of points (stadium stands, roofs, hulls)
    skin(c, A, B, o) {
      o = o || {}; const n = A.length, end = o.open ? n - 1 : n, N = A.map((p, i) => { const a = A[o.open ? Math.max(0, i - 1) : (i + n - 1) % n], b = A[o.open ? Math.min(n - 1, i + 1) : (i + 1) % n], t = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), w = V(B[i][0] - p[0], B[i][1] - p[1], B[i][2] - p[2]); t.crossVectors(w, t).normalize(); if (o.flip) t.negate(); return [t.x, t.y, t.z]; });
      const put = (i, j) => { const a = i % n; self.vert(j ? B[a] : A[a], N[a], typeof c === "function" ? c(a, j) : c, i * (o.u || 1), j * (o.v || 1), o.shade ? (j ? 1 : o.shade) : 1); };
      for (let i = 0; i < end; i++) { const T = [[i, 0], [i, 1], [i + 1, 0], [i + 1, 0], [i, 1], [i + 1, 1]]; if (o.flip) T.reverse(); T.forEach(t => put(t[0], t[1])); }
      return self;
    },
    geometry() {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("fx", new THREE.Float32BufferAttribute(fx, 4)); return g;
    },
    mesh(shadow) { const o = new THREE.Mesh(self.geometry(), TOWN); o.castShadow = shadow !== false; o.receiveShadow = true; return o; }
  };
  return self;
}

/* ===================================================================
   SURFACES: one material for everything built, one for the ground, one
   for the river. "U" is shared, so night and weather change them all.
   =================================================================== */
const noiseTex = (() => { // smooth repeating noise
  const n = 128, d = new Uint8Array(n * n * 4), r = seeded(99), L = [8, 16, 32, 64].map(c => ({ c, v: Array.from({ length: c * c }, () => r()) }));
  const at = (l, x, y) => { const f = x / n * l.c, g = y / n * l.c, i = Math.floor(f), j = Math.floor(g), a = smooth(f - i), b = smooth(g - j), q = (p, s) => l.v[(s % l.c) * l.c + p % l.c]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; d[o] = 255 * (at(L[0], x, y) * 0.6 + at(L[1], x, y) * 0.4); d[o + 1] = 255 * (at(L[2], x, y) * 0.55 + at(L[3], x, y) * 0.45); d[o + 2] = 255 * at(L[3], x, y); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
})();
const U = { uT: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uCloud: { value: 0.3 }, uN: { value: noiseTex }, uSky: { value: new THREE.Color(0.6, 0.8, 1) }, uBoat: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector4(0, -99, 1, 0)) } };
const HEAD = "uniform float uT,uNight,uWet,uCloud;uniform sampler2D uN;uniform vec3 uSky;varying vec3 vW;\n";
const WORLD = "#include <project_vertex>\n{vec4 wp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp=instanceMatrix*wp;\n#endif\nvW=(modelMatrix*wp).xyz;}";
const CLOUD = "#include <lights_fragment_begin>\n{float cs=texture2D(uN,vW.xz*.045+vec2(uT*.006,uT*.0025)).r;cs=1.-uCloud*smoothstep(.5,.72,cs);reflectedLight.directDiffuse*=cs;reflectedLight.directSpecular*=cs;}";
function patch(mat, key, fn) { mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = "varying vec3 vW;\n" + s.vertexShader.replace("#include <project_vertex>", WORLD); s.fragmentShader = HEAD + s.fragmentShader.replace("#include <lights_fragment_begin>", CLOUD); fn && fn(s); }; mat.customProgramCacheKey = () => "bt-" + key; return mat; }
const TOWN = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0 }), "town", s => {
  s.vertexShader = "attribute vec4 fx;varying vec4 vFx;uniform float uT;\n" + s.vertexShader.replace("#include <color_vertex>", `vFx=fx;vColor=color;
    #ifdef USE_INSTANCING_COLOR
      if(fx.x>8.5&&fx.x<11.5)vColor*=instanceColor;
    #endif`).replace("#include <begin_vertex>", `#include <begin_vertex>
    #ifdef USE_INSTANCING
      if(fx.x>4.5&&fx.x<5.5){float sw=sin(uT*1.3+instanceMatrix[3].x*3.+instanceMatrix[3].z*2.);transformed.x+=sw*.035*position.y*position.y*3.;}
      #ifdef USE_INSTANCING_COLOR
      if(fx.x>7.5&&fx.x<8.5)transformed.y+=abs(position.z)*sin(uT*8.+instanceColor.r*6.3)*.75;
      #endif
    #endif`);
  s.fragmentShader = `varying vec4 vFx;
    float h2(vec2 p){p=mod(p,vec2(289.));return fract(sin(dot(p,vec2(12.9898,78.233)))*4375.85);}
    float bx(float f,float a,float b,float w){return smoothstep(a-w,a+w,f)-smoothstep(b-w,b+w,f);}
  ` + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
    diffuseColor.rgb*=.86-.42*uNight*uNight;int md=int(vFx.x+.5);vec2 c=vFx.yz,id=floor(c),f=fract(c),fw=max(fwidth(c),vec2(.0005));float win=0.,on=0.;vec3 em=vec3(0.);
    float far=clamp(max(fw.x,fw.y)*1.7-.45,0.,1.);
    if(md>=1&&md<=4){
      vec4 R=md==1?vec4(.2,.8,.2,.8):md==2?vec4(.05,.95,.07,.93):md==3?vec4(-1.,2.,.28,.86):vec4(.12,.88,.06,.74);
      vec2 w=fw*.7;win=bx(f.x,R.x,R.y,w.x)*bx(f.y,R.z,R.w,w.y);if(md==3)win*=1.-.65*bx(f.x,-.01,.05,w.x);
      win=mix(win,md==1?.36:md==2?.77:md==3?.55:.5,far);
      float q1=h2(id+.5),q2=h2(id+37.5),q3=h2(vec2(md==3?floor(id.x/3.):id.x,id.y)+91.5);q1=mix(q1,.5,far);q2=mix(q2,.4,far);
      vec3 g=md==2?mix(diffuseColor.rgb*.5,vec3(.05,.13,.2),.35):vec3(.045,.12,.18);
      g*=.65+.7*q1;g=mix(g,uSky*.42,.22+.3*smoothstep(0.,1.,f.y)*(1.-far));
      if(q2>.72)g=mix(g,vec3(.5,.47,.4),.55*smoothstep(.45,.5,f.y+q1*.3)*(1.-far));
      on=mix(smoothstep(q3-.02,q3+.02,uNight*.5),uNight*.46,far);
      vec3 lc=q1<.5?vec3(1.,.5,.13):q1<.82?vec3(1.,.68,.3):q1<.94?vec3(.4,.68,1.):vec3(1.,.3,.2);
      em=lc*win*on*(.45+.75*(1.-f.y));
      diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.16*bx(f.y,-.1,.05,w.y)*(1.-far)),g,win);
    }else if(md==5){float n=texture2D(uN,vec2(vW.x+vW.y*.6,vW.z-vW.y*.7)*3.4).b,n2=texture2D(uN,vec2(vW.x-vW.y*.5,vW.z+vW.y*.8)*1.5).g;diffuseColor.rgb*=.42+.75*n+.4*n2;
    }else if(md==7){float n=texture2D(uN,vW.xz*1.4).g,n2=texture2D(uN,vec2(vW.y*5.,vW.x*.3)).b;diffuseColor.rgb*=.62+.5*n+.28*n2;
    }else if(md==10||md==15){diffuseColor.rgb*=mix(.84+.16*sin(c.x*6.283),.84,clamp(fw.x*1.4,0.,1.));
    }else if(md==11||md==16){float o=mod(id.y,2.)*.5,k=fract(c.x+o);float d=1.-.34*bx(f.y,-.2,.16,fw.y)-.16*bx(k,-.2,.1,fw.x);d*=.9+.2*h2(vec2(floor(c.x+o),id.y));diffuseColor.rgb*=mix(d,.9,far);
    }else if(md==12){diffuseColor.rgb*=mix(1.-.3*bx(f.y,-.2,.14,fw.y),.93,far);
    }else if(md==13||md==14){float o=mod(id.y,2.)*.5,k=fract(c.x+o);float d=max(bx(f.y,-.2,.1,fw.y),bx(k,-.2,.07,fw.x));float r=h2(vec2(floor(c.x+o),id.y));diffuseColor.rgb*=mix((.84+.28*r),.97,far);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*(md==14?vec3(1.7,1.9,2.):vec3(.72)),d*.6*(1.-far));
    }else if(md==17){float r=h2(id);vec3 p=r<.25?vec3(.8,.12,.1):r<.5?vec3(.8,.75,.6):r<.7?vec3(.06,.14,.5):r<.85?vec3(.8,.5,.05):vec3(.1);float hd=bx(f.x,.25,.75,fw.x)*bx(f.y,.2,.8,fw.y)*step(.3,h2(id+7.));diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.3*bx(f.y,-.2,.15,fw.y)),p,hd*(1.-far)*.85);
    }else if(md==18){diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.9,.86),mix(step(.5,f.x),.5,clamp(fw.x*2.,0.,1.)));}`)
    .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(roughness,.09,win);if(md==6||md==9)roughnessFactor=.26;roughnessFactor*=1.-.45*uWet;")
    .replace("#include <metalnessmap_fragment>", "float metalnessFactor=mix(metalness,.55,win);")
    .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance=em*1.25+vColor*abs(vFx.w)*(vFx.w<0.?1.:uNight*1.6);");
});

/* ---------------- the river: a middle line and a width ---------------- */
// it opens out at the western end, where the beach is
const mouth = x => 0.55 * smooth(clamp((-2.6 - x) / 1.8, 0, 1));
const RIV = { c: x => 2.42 - 0.13 * x + 0.32 * Math.sin(x * 0.75) - mouth(x), w: x => 0.5 + 0.5 * Math.exp(-(x - 0.6) * (x - 0.6) / 5) + mouth(x) };
const inRiver = (x, z, pad) => Math.abs(z - RIV.c(x)) < RIV.w(x) + (pad || 0);
const north = x => RIV.c(x) - RIV.w(x), south = x => RIV.c(x) + RIV.w(x);
const beach = x => sstep(-3.0, -3.7, x);                          // how much of a beach the north bank is
const skirt = (x, sgn) => 0.07 + (sgn < 0 ? 0.36 * beach(x) : 0); // how wide the sloping shore is

/* ===================================================================
   MODELS used more than once
   =================================================================== */
// trees: one mesh each, stamped many times
const TREES = {
  gum: k => { // white trunk that forks, airy clumps of leaves
    k.ao(0.3); const t = "#e9dfd0"; k.bar(t, [0, 0, 0], [0.012, 0.13, 0], 0.022).bar(t, [0.012, 0.12, 0], [0.075, 0.22, 0.02], 0.014).bar(t, [0.012, 0.12, 0], [-0.055, 0.25, -0.02], 0.015).bar(t, [-0.01, 0.17, 0], [0.0, 0.25, 0.06], 0.01);
    k.ao(0.55).fx(M.leaf); k.add(G.blob(1, 1), "#6c9a4e", -0.05, 0.285, -0.025, 0.095, 0.062, 0.09).add(G.blob(0, 2), "#7aa758", 0.085, 0.25, 0.02, 0.08, 0.055, 0.075).add(G.blob(0, 3), "#86b161", 0.0, 0.275, 0.075, 0.066, 0.045, 0.06).add(G.blob(0, 4), "#5f8d48", 0.03, 0.33, -0.05, 0.058, 0.04, 0.055).fx();
  },
  round: k => { k.post("#8a6a4a", 0, 0, 0, 0.015, 0.13, 5, 0.7); k.ao(0.55).fx(M.leaf).add(G.blob(1, 5), "#4f9a45", 0, 0.2, 0, 0.1, 0.105, 0.1).add(G.blob(0, 6), "#69b155", 0.045, 0.25, 0.03, 0.06, 0.05, 0.06).fx(); },
  jacaranda: k => { k.bar("#7b6354", [0, 0, 0], [0.01, 0.13, 0], 0.018).bar("#7b6354", [0.01, 0.12, 0], [0.06, 0.2, 0], 0.011).bar("#7b6354", [0.01, 0.12, 0], [-0.05, 0.2, 0.02], 0.011); k.ao(0.45).fx(M.leaf).add(G.blob(1, 7), "#a884dd", 0, 0.225, 0, 0.115, 0.062, 0.105).add(G.blob(0, 8), "#c0a0ee", 0.05, 0.255, 0.03, 0.06, 0.036, 0.06).fx(); },
  pine: k => { // Norfolk pine, like the ones along the beaches
    k.post("#7a5a3e", 0, 0, 0, 0.014, 0.4, 5, 0.3); k.ao(0.5).fx(M.leaf); for (let j = 0; j < 6; j++) k.add(G.cone(7), j % 2 ? "#3f8f58" : "#347d4d", 0, 0.095 + j * 0.062, 0, 0.1 - j * 0.0145, 0.075, 0.1 - j * 0.0145, 0, j * 0.6, 0); k.fx();
  },
  palm: k => {
    const t = "#a58a66"; k.ao(0.15).bar(t, [0, 0, 0], [0.012, 0.13, 0], 0.024).bar(t, [0.012, 0.12, 0], [0.018, 0.25, 0.004], 0.018).bar(t, [0.018, 0.24, 0.004], [0.012, 0.36, 0.008], 0.015); k.ball("#8a6f3a", 0.012, 0.355, 0.008, 0.022, 0.018, 0.022);
    k.fx(M.leaf); for (let j = 0; j < 9; j++) { // every leaf is folded along the middle and droops
      const a = j * TAU / 9 + 0.2, up = j % 2 ? 0.035 : 0.012, c = Math.cos(a), s = Math.sin(a), P = (r, y, w) => [0.012 + c * r - s * w, 0.36 + y, 0.008 + s * r + c * w], col = j % 2 ? "#5cae54" : "#3f9449";
      const mid = [P(0, 0, 0), P(0.075, up, 0), P(0.135, up - 0.03, 0), P(0.165, up - 0.085, 0)], R = [P(0, -0.004, 0.006), P(0.07, up - 0.018, 0.026), P(0.125, up - 0.05, 0.02), P(0.165, up - 0.086, 0.001)], L = [P(0, -0.004, -0.006), P(0.07, up - 0.018, -0.026), P(0.125, up - 0.05, -0.02), P(0.165, up - 0.086, -0.001)];
      k.skin(col, R, mid, { open: 1, flip: 1, shade: 0.8 }).skin(col, mid, L, { open: 1, flip: 1 });
    } k.fx();
  },
  bush: k => { k.ao(0.55).fx(M.leaf).add(G.blob(0, 9), "#5a9a48", 0, 0.025, 0, 0.045, 0.036, 0.042).add(G.blob(0, 10), "#73b058", 0.034, 0.02, 0.016, 0.03, 0.026, 0.03).fx(); },
  flowers: k => { k.ao(0.4).fx(M.leaf).add(G.blob(0, 11), "#5f9c4d", 0, 0.01, 0, 0.034, 0.015, 0.03).fx(M.tint); for (let j = 0; j < 6; j++) k.add(G.cube(), "#ffffff", Math.cos(j * 2.4) * 0.024 * (j % 3 ? 1 : 0.4), 0.025 + (j % 2) * 0.006, Math.sin(j * 2.4) * 0.02 * (j % 3 ? 1 : 0.4), 0.011, 0.008, 0.011, 0.3, j, 0.3); k.fx(); },
  grass: k => { k.ao(0.6).fx(M.leaf); for (let j = 0; j < 7; j++) { const a = j * 2.4, x = Math.cos(a) * 0.016, z = Math.sin(a) * 0.016; k.add(G.cone(3), j % 2 ? "#86c25a" : "#68a948", x, 0.018, z, 0.006, 0.036, 0.006, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); } k.fx(); }
};
const SHOP = ["#e2674f", "#2fa88f", "#f0b63a", "#4a86d8", "#b45ac0"];

/* ---- the players' own buildings. Things in the "tint" surfaces take the owner's colour ---- */
const fence = (k, c, x0, z0, x1, z1, n) => { const L = Math.hypot(x1 - x0, z1 - z0), a = -Math.atan2(z1 - z0, x1 - x0); k.box(c, (x0 + x1) / 2, 0.022, (z0 + z1) / 2, L, 0.005, 0.004, a); for (let j = 0; j < n; j++) { const u = n > 1 ? j / (n - 1) : 0.5; k.box(c, x0 + (x1 - x0) * u, 0.008, z0 + (z1 - z0) * u, 0.009, 0.029, 0.006, a); } };
const window_ = (k, x, y, z, w, h, ry, frame) => { const c = Math.cos(ry || 0), s = Math.sin(ry || 0); k.box(frame || "#ffffff", x, y - 0.006, z, w + 0.014, h + 0.012, 0.008, ry); k.fx(M.shiny).glow(1.1).face("#e8b765", x + s * 0.0045, y, z + c * 0.0045, w, h, ry).glow(0).fx(); k.box(frame || "#ffffff", x + s * 0.004, y, z + c * 0.004, 0.004, h, 0.004, ry); };
const letterbox = (k, x, z) => { k.box("#8b6a4a", x, 0.008, z, 0.007, 0.032, 0.007).fx(M.tint).box("#ffffff", x, 0.038, z, 0.02, 0.017, 0.026).fx(); };
function plot(k, path) { k.ao(0).box("#86bd5c", 0, 0, 0, 0.272, 0.01, 0.37).box(path || "#e2d6bd", 0.0, 0.0102, 0.125, 0.036, 0.0015, 0.12).ao(0.2); }
const HOUSES = [
  k => { // weatherboard cottage with a verandah and a picket fence
    plot(k); k.fx(M.boards, 1, 1 / 0.013); k.prism("#fff4df", rect(0.2, 0.17), 0.01, 0.105, { floor: 0.013 }); k.fx();
    k.fx(M.boards); k.add(G.gable(), "#fff4df", 0, 0.113, -0.02, 0.2, 0.085, 0.17).fx();
    k.at(0, 0, 0); k.fx(M.tintIron, 11).add(G.gable(), "#ffffff", 0, 0.112, -0.005, 0.24, 0.1, 0.225).fx();
    k.fx(M.tintIron, 11).add(G.lean(), "#d8d8d8", 0, 0.085, 0.125, 0.225, 0.03, 0.075).fx(); k.box("#d9b98c", 0, 0.01, 0.115, 0.215, 0.014, 0.075);
    for (const x of [-0.1, -0.035, 0.035, 0.1]) k.box("#ffffff", x, 0.02, 0.153, 0.009, 0.068, 0.009); for (const s of [-1, 1]) k.box("#ffffff", s * 0.068, 0.052, 0.153, 0.06, 0.005, 0.004).box("#ffffff", s * 0.068, 0.036, 0.153, 0.06, 0.004, 0.004);
    k.fx(M.tint).box("#c8c8c8", 0, 0.024, 0.087, 0.036, 0.066, 0.006).fx(); window_(k, -0.065, 0.045, 0.087, 0.038, 0.036); window_(k, 0.065, 0.045, 0.087, 0.038, 0.036); window_(k, 0.102, 0.045, -0.02, 0.045, 0.036, Math.PI / 2); window_(k, -0.102, 0.045, -0.02, 0.045, 0.036, -Math.PI / 2);
    k.fx(M.brick, 3, 6).box("#a4553c", 0.062, 0.14, -0.06, 0.026, 0.085, 0.026).fx().box("#7a3f2d", 0.062, 0.222, -0.06, 0.032, 0.008, 0.032);
    fence(k, "#ffffff", -0.13, 0.18, -0.026, 0.18, 5); fence(k, "#ffffff", 0.026, 0.18, 0.13, 0.18, 5); letterbox(k, 0.04, 0.17);
    k.ao(0.5).fx(M.leaf).add(G.blob(0, 1), "#4f9a45", -0.1, 0.022, 0.168, 0.026, 0.02, 0.016).add(G.blob(0, 2), "#e8709a", 0.095, 0.024, 0.168, 0.024, 0.02, 0.014).add(G.blob(0, 3), "#4f9a45", -0.12, 0.03, 0.06, 0.018, 0.03, 0.03).fx();
  },
  k => { // red brick Federation house with a front gable and tall chimneys
    plot(k, "#c98d6b"); k.fx(M.brick); k.prism("#b0573c", rect(0.2, 0.17), 0.01, 0.1, { bay: 0.022, floor: 0.0095 }); k.fx(); k.box("#efe3cc", 0, 0.068, -0.0, 0.204, 0.007, 0.174);
    k.at(-0.048, 0, 0.09).fx(M.brick).prism("#b0573c", rect(0.088, 0.06), 0.01, 0.1, { bay: 0.022, floor: 0.0095 }).fx(); k.at(0, 0, 0);
    k.fx(M.tintTile, 13, 6).add(G.hip(0.42), "#ffffff", 0, 0.106, 0, 0.238, 0.09, 0.212); k.add(G.gable(), "#efefef", -0.048, 0.106, 0.065, 0.135, 0.066, 0.108, 0, Math.PI / 2, 0).fx();
    k.add(G.gable(), "#fff6e2", -0.048, 0.104, 0.064, 0.135, 0.056, 0.09, 0, Math.PI / 2, 0); k.box("#8c5b38", -0.048, 0.12, 0.133, 0.005, 0.042, 0.004).box("#ffffff", -0.048, 0.16, 0.13, 0.005, 0.028, 0.005);
    k.fx(M.tintTile, 7, 3).add(G.lean(), "#e4e4e4", 0.055, 0.082, 0.107, 0.105, 0.03, 0.056).fx(); k.box("#d9b98c", 0.055, 0.01, 0.105, 0.1, 0.012, 0.06); for (const x of [0.014, 0.1]) k.box("#ffffff", x, 0.02, 0.13, 0.009, 0.066, 0.009); k.bar("#ffffff", [0.014, 0.078, 0.13], [0.034, 0.086, 0.13], 0.005).bar("#ffffff", [0.1, 0.078, 0.13], [0.08, 0.086, 0.13], 0.005);
    k.fx(M.tint).box("#c8c8c8", 0.034, 0.02, 0.087, 0.034, 0.066, 0.006).fx(); window_(k, -0.048, 0.036, 0.121, 0.052, 0.042); window_(k, 0.078, 0.042, 0.087, 0.028, 0.036); window_(k, 0.102, 0.042, -0.03, 0.045, 0.036, Math.PI / 2); window_(k, -0.102, 0.042, -0.02, 0.045, 0.036, -Math.PI / 2);
    for (const [x, z] of [[0.07, -0.03], [-0.07, -0.05]]) k.fx(M.brick, 3, 8).box("#9d4a33", x, 0.13, z, 0.022, 0.1, 0.026).fx().box("#efe3cc", x, 0.226, z, 0.03, 0.008, 0.034);
    k.ao(0.5).fx(M.leaf).box("#4d9148", -0.075, 0.01, 0.176, 0.1, 0.03, 0.018).box("#4d9148", 0.08, 0.01, 0.176, 0.092, 0.03, 0.018).add(G.blob(0, 4), "#d8483f", 0.11, 0.024, 0.08, 0.016, 0.02, 0.022).fx(); letterbox(k, 0.032, 0.172);
  },
  k => { // limestone cottage, iron roof, water tank and lemon tree
    plot(k, "#cfa77c"); k.fx(M.blocks); k.prism("#f1dfb4", rect(0.2, 0.18), 0.01, 0.1, { bay: 0.032, floor: 0.0165 }); k.fx();
    k.fx(M.tintIron, 11).add(G.hip(0.3), "#ffffff", 0, 0.108, 0, 0.225, 0.088, 0.205); for (const [z, r] of [[0.13, 0], [-0.0, 1]]) if (!r) k.add(G.lean(), "#dcdcdc", 0, 0.08, z, 0.235, 0.028, 0.075); k.fx();
    k.box("#cdb48a", 0, 0.01, 0.125, 0.225, 0.012, 0.07); for (const x of [-0.106, -0.04, 0.04, 0.106]) k.box("#7d5a3a", x, 0.02, 0.158, 0.011, 0.064, 0.011);
    k.fx(M.tint).box("#c8c8c8", 0, 0.022, 0.092, 0.036, 0.066, 0.006).fx(); window_(k, -0.063, 0.044, 0.092, 0.034, 0.036, 0, "#e9f1f4"); window_(k, 0.063, 0.044, 0.092, 0.034, 0.036, 0, "#e9f1f4"); window_(k, 0.102, 0.042, 0.0, 0.05, 0.036, Math.PI / 2, "#e9f1f4"); window_(k, -0.102, 0.042, 0.0, 0.05, 0.036, -Math.PI / 2, "#e9f1f4");
    k.fx(M.blocks, 3, 5).box("#e2cd9c", -0.055, 0.14, -0.03, 0.028, 0.075, 0.028).fx(); k.fx(M.iron, 14).cyl("#b9c4cf", 0.112, 0.01, -0.125, 0.026, 0.06, 10).fx();
    k.fx(M.blocks, 6, 1.6).box("#ead8ac", -0.078, 0.01, 0.179, 0.108, 0.02, 0.012).box("#ead8ac", 0.078, 0.01, 0.179, 0.108, 0.02, 0.012).fx();
    k.post("#8b6a4a", 0.108, 0.01, 0.06, 0.006, 0.04, 4).ao(0.5).fx(M.leaf).add(G.blob(0, 6), "#4c9444", 0.108, 0.068, 0.06, 0.03, 0.028, 0.03).fx(); for (let j = 0; j < 5; j++) k.box("#ffd93b", 0.108 + Math.cos(j * 2.4) * 0.025, 0.055 + j * 0.006, 0.06 + Math.sin(j * 2.4) * 0.025, 0.008, 0.008, 0.008);
    k.fx(M.leaf).add(G.blob(0, 7), "#9a7fd0", -0.1, 0.022, 0.165, 0.024, 0.016, 0.012).fx(); letterbox(k, 0.034, 0.168);
  },
  k => { // beach house: big windows, timber deck, a small pool
    plot(k, "#e7dcc6"); k.at(-0.02, 0, -0.03).prism("#f6f4ee", rect(0.19, 0.15), 0.01, 0.062, {}); k.at(0.0, 0, -0.045).fx(M.boards).prism("#c98f56", rect(0.2, 0.13), 0.074, 0.062, { floor: 0.009 }).fx(); k.at(0, 0, 0);
    k.box("#ffffff", 0, 0.07, -0.03, 0.225, 0.007, 0.185); k.fx(M.tintIron, 11).add(G.lean(), "#ffffff", 0, 0.136, -0.035, 0.235, 0.034, 0.18, 0, Math.PI, 0).fx(); k.box("#f2f2f2", 0, 0.129, -0.035, 0.232, 0.008, 0.177);
    window_(k, 0.0, 0.086, 0.022, 0.15, 0.036); window_(k, -0.05, 0.018, 0.047, 0.09, 0.042); window_(k, 0.102, 0.09, -0.045, 0.05, 0.03, Math.PI / 2); window_(k, -0.102, 0.09, -0.045, 0.05, 0.03, -Math.PI / 2); k.fx(M.tint).box("#dddddd", 0.035, 0.012, 0.047, 0.034, 0.055, 0.006).fx();
    k.fx(M.shiny); k.box("#bfe6f2", 0, 0.077, 0.061, 0.215, 0.02, 0.003).fx(); for (const x of [-0.104, 0.104]) k.box("#dfe5ea", x, 0.01, 0.055, 0.008, 0.062, 0.008);
    k.fx(M.boards, 1, 1).box("#d8ab74", -0.055, 0.01, 0.11, 0.12, 0.007, 0.11).fx(); k.fx(M.shiny).box("#39c0e0", -0.055, 0.0125, 0.115, 0.09, 0.006, 0.07).fx(); k.box("#ff7f6b", -0.095, 0.017, 0.155, 0.02, 0.004, 0.02);
    k.post("#a58a66", 0.105, 0.01, 0.1, 0.006, 0.1, 5); k.ao(0.2).fx(M.leaf); for (let j = 0; j < 7; j++) { const a = j * TAU / 7, c = Math.cos(a), s = Math.sin(a); k.bar("#4ea654", [0.105, 0.11, 0.1], [0.105 + c * 0.03, 0.116, 0.1 + s * 0.03], 0.004, 0.013).bar("#4ea654", [0.105 + c * 0.03, 0.116, 0.1 + s * 0.03], [0.105 + c * 0.05, 0.094, 0.1 + s * 0.05], 0.003, 0.01); }
    k.fx(M.leaf).add(G.blob(0, 8), "#5da050", 0.09, 0.022, 0.168, 0.024, 0.018, 0.014).fx(); letterbox(k, 0.034, 0.17);
  }
];
const HIGHRISE = [
  k => { // rounded flats: balconies all the way up, pool on the roof
    const gr = "#e9e4d6"; k.ao(0.1).prism("#d9d0bd", roundRect(0.92, 0.4, 0.09, 4), 0, 0.012, { top: "#cdbfa6" });
    k.at(0, 0, -0.01).fx(M.flats).prism("#efe8d8", roundRect(0.84, 0.32, 0.08, 4), 0.012, 0.11, { bay: 0.075, floor: 0.11, top: "#9ed07a" }).fx().fx(M.tint).prism("#ffffff", roundRect(0.88, 0.36, 0.1, 4), 0.112, 0.018, { top: "#9ed07a" }).fx();
    const P = roundRect(0.52, 0.27, 0.1, 5), B = roundRect(0.58, 0.325, 0.12, 5); k.fx(M.flats).prism("#f4efe4", P, 0.13, 1.0, { bay: 0.062, floor: 0.0835 }).fx();
    for (let j = 1; j <= 11; j++) { const y = 0.13 + j * 0.0835; if (j % 4 === 0) k.fx(M.tint); k.prism("#ffffff", B, y - 0.012, 0.012, { top: gr }); k.fx(); if (j < 12) k.fx(M.shiny).skin(j % 4 === 0 ? "#cfe8f2" : "#bcdfe9", B.map(p => [p[0], y, p[1]]), B.map(p => [p[0], y + 0.022, p[1]])).fx(); }
    k.fx(M.tint).prism("#ffffff", scalePts(B, 1.03), 1.13, 0.035, { top: "#d8b98a" }).fx(); // roof terrace
    k.fx(M.shiny).glow(0.5).at(-0.1, 0, 0).prism("#34bfe0", roundRect(0.24, 0.13, 0.05, 3), 1.166, 0.004, { top: "#34c6e8" }).glow(0).fx(); k.at(0, 0, 0);
    k.box("#f4efe4", 0.15, 1.165, -0.02, 0.15, 0.09, 0.15).fx(M.tint).box("#ffffff", 0.15, 1.255, -0.02, 0.19, 0.016, 0.19).fx(); k.fx(M.flats, 2, 1).box("#f4efe4", 0.15, 1.166, 0.056, 0.12, 0.08, 0.004).fx();
    for (const [x, z, c] of [[-0.24, 0.09, "#ff6f61"], [-0.05, 0.1, "#ffc93c"], [-0.24, -0.09, "#ffc93c"]]) k.post("#8b6a4a", x, 1.165, z, 0.004, 0.05, 4).cone(c, x, 1.2, z, 0.035, 0.02, 7);
    k.ao(0.5).fx(M.leaf); for (const x of [-0.39, -0.3, 0.3, 0.39]) k.add(G.blob(0, 3), "#4f9a45", x, 0.155, 0.08, 0.036, 0.034, 0.036); for (const x of [-0.44, 0.44]) k.add(G.blob(0, 5), "#5ea94f", x, 0.05, 0.12, 0.03, 0.045, 0.03); k.fx().ao(0.2);
    k.fx(M.tint).glow(1).box("#ffffff", 0, 0.076, 0.16, 0.26, 0.034, 0.01).glow(0).box("#ffffff", 0, 0.068, 0.185, 0.2, 0.008, 0.06).fx();
    k.fx(M.tint).glow(1.2).add(G.tor(0.16, 5, 18), "#ffffff", 0.15, 1.36, -0.02, 0.072, 0.072, 0.072).add(G.ball(8, 6), "#ffffff", 0.15, 1.36, -0.02, 0.036).glow(0).fx().post("#c3cad6", 0.15, 1.26, -0.02, 0.006, 0.04, 5); // the owner's sign, turned to the players
  },
  k => { // stepped tower: glass, stone fins, gardens on the steps, lit crown
    k.ao(0.1).prism("#d9d0bd", roundRect(0.92, 0.4, 0.05, 2), 0, 0.012, { top: "#cdbfa6" });
    k.fx(M.glass).prism("#7fa9bd", roundRect(0.84, 0.32, 0.03, 2), 0.012, 0.11, { bay: 0.06, floor: 0.11 }).fx().fx(M.tint).prism("#ffffff", roundRect(0.88, 0.36, 0.05, 3), 0.112, 0.018, { top: "#9ed07a" }).fx();
    const T = [[0.54, 0.28, 0.13, 0.46], [0.42, 0.23, 0.59, 0.36], [0.3, 0.18, 0.95, 0.26]]; T.forEach(([w, d, y, h], n) => {
      k.fx(M.glass).prism("#6fa9c9", roundRect(w, d, 0.035, 3), y, h, { bay: 0.045, floor: 0.045, top: "#8cc66a" }).fx(); k.fx(M.tint).prism("#ffffff", roundRect(w + 0.03, d + 0.03, 0.045, 3), y + h - 0.012, 0.022, { top: "#8cc66a" }).fx();
      const nf = 6 - n; for (let j = 0; j < nf; j++) for (const s of [-1, 1]) k.box("#f3ead6", (j / (nf - 1) - 0.5) * (w - 0.08), y, s * (d / 2 + 0.006), 0.014, h - 0.01, 0.022); for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) k.box("#f3ead6", s * (w / 2 + 0.006), y, z * d, 0.022, h - 0.01, 0.014);
      k.ao(0.5).fx(M.leaf); if (n < 2) for (const s of [-1, 1]) k.add(G.blob(0, 4 + n), "#4f9a45", s * (w / 2 - 0.035), y + h + 0.03, 0.03, 0.028, 0.032, 0.05); k.fx().ao(0.1);
    });
    k.fx(M.tint).glow(1.2).prism("#ffffff", roundRect(0.2, 0.12, 0.03, 3), 1.222, 0.09, { taper: 0.55, top: "#ffffff" }).glow(0).fx(); k.post("#eef2f8", 0, 1.31, 0, 0.008, 0.2, 5, 0.3); k.glow(-1).ball("#ff4a3a", 0, 1.515, 0, 0.013).glow(0);
    k.ao(0.5).fx(M.leaf); for (const x of [-0.37, 0.37]) k.add(G.blob(0, 3), "#4f9a45", x, 0.155, 0.08, 0.036, 0.034, 0.036); for (const x of [-0.44, 0.44]) k.add(G.blob(0, 5), "#5ea94f", x, 0.05, 0.12, 0.03, 0.045, 0.03); k.fx().ao(0.2);
    k.fx(M.tint).glow(1).box("#ffffff", 0, 0.076, 0.16, 0.26, 0.034, 0.01).glow(0).box("#ffffff", 0, 0.068, 0.185, 0.2, 0.008, 0.06).fx();
  }
];
function scaffold(k) { const c = "#c9a23c", x = 0.13, z = 0.1; k.ao(0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(c, sx * x, 0, sz * z - 0.01, 0.007, 0.25, 0.007); for (const y of [0.07, 0.15, 0.23]) { for (const s of [-1, 1]) k.box("#b98a55", 0, y, s * z - 0.01, 2 * x, 0.006, 0.026).box("#b98a55", s * x, y, -0.01, 0.026, 0.006, 2 * z); } k.bar(c, [-x, 0, z - 0.01], [x, 0.24, z - 0.01], 0.005).bar(c, [-x, 0.24, -z - 0.01], [x, 0, -z - 0.01], 0.005); }
// what a full colour set gets in every street: lamps, planters and bunting
function streetParty(k) {
  for (const s of [-1, 1]) { k.at(s * 0.565, 0, -0.565); k.ao(0.2).cyl("#3b4664", 0, 0, 0, 0.017, 0.02, 6).post("#3b4664", 0, 0.02, 0, 0.007, 0.36, 5); k.glow(1.6).fx(M.shiny).add(G.blob(0, 1), "#ffe6ac", 0, 0.395, 0, 0.022).fx().glow(0).cone("#3b4664", 0, 0.41, 0, 0.026, 0.018, 6); }
  k.at(0, 0, 0); const y = u => 0.36 - 0.1 * (1 - u * u), P = u => [u * 0.565, y(u), -0.565];
  for (let j = 0; j < 8; j++) k.bar("#ffffff", P(j / 4 - 1), P((j + 1) / 4 - 1), 0.004);
  for (let j = 0; j < 13; j++) { const u = (j + 0.5) / 6.5 - 1, p = P(u), c = j % 2 ? "#fff6df" : "#ffffff"; if (!(j % 2)) k.fx(M.tint); for (const s of [0, 1]) { const w = 0.024, A = [p[0] - w, p[1], p[2]], B = [p[0] + w, p[1], p[2]], C = [p[0], p[1] - 0.06, p[2] + 0.006], N = [0, 0, s ? -1 : 1]; (s ? [A, B, C] : [A, C, B]).forEach(q => k.vert(q, N, c, 0, 0)); } k.fx(); }
}

/* ===================================================================
   BUILD THE TOWN
   =================================================================== */
function build(env) {
  const { city, renderer, IN, rectOf, spotIn, centreOf, small, GLOW } = env, C = 2;
  const rand = seeded(1829), Q = { low: false };
  const town = Kit(), glowPts = [], pools = [];               // pools: where lamps light the ground [x, z, size, colour]
  const lampAt = (x, z, h, r) => { town.post("#3f4a63", x, 0, z, 0.006, h, 5).glow(1.4).ball("#ffe9b8", x, h + 0.012, z, 0.017).glow(0).cone("#3f4a63", x, h + 0.02, z, 0.02, 0.014, 6); glowPts.push([x, h + 0.01, z]); pools.push([x, z, r || 0.34]); };
  /* ---- the lie of the land: Kings Park is a real hill ---- */
  const KX = -3.45, KZ = -0.32;
  const hill = (x, z) => { const a = (x - KX) / 1.2, b = (z - KZ) / 0.78, d = a * a + b * b; let h = 0.3 * Math.exp(-d * 1.15) - 0.05; const e = (x + 2.75) / 0.6, f = (z - 0.12) / 0.5; h += 0.1 * Math.exp(-(e * e + f * f)); return Math.max(0, h) * (1 - sstep(3.55, 4.75, -x) * 0.75); };
  const MX = -3.52, MZ = 3.99, MR = 0.56;                      // the mine
  const SX = 0.1, SZ = 4.03, BKX = -0.08, BKZ = -2.72;         // the stadium and the bank
  const DZ = -0.32;                                            // the dice lawn
  const TW = [[2.0, -0.45, .42, 1.15, .4, "flats"], [2.55, -0.55, .4, 1.75, .4, "crown"], [2.05, -1.15, .44, 1.45, .42, "stone"], [2.75, -1.2, .5, 2.15, .42, "sail"], [3.62, -0.5, .4, 1.3, .4, "round"], [4.2, -0.4, .44, .95, .4, "flats2"], [3.66, -1.15, .42, 1.8, .42, "fins"], [4.27, -1.15, .44, 1.2, .44, "glass"],
    [2.02, -2.25, .42, .95, .46, "round2"], [2.64, -2.22, .5, 1.3, .42, "stone2"], [3.67, -2.22, .42, 1.05, .46, "glass2"], [4.3, -2.22, .5, .7, .46, "flats"], [2.05, -3.0, .46, .6, .46, "low"], [2.72, -3.0, .46, .8, .46, "fins2"], [3.72, -3.0, .5, .65, .46, "low2"], [4.33, -3.0, .46, .5, .46, "flats2"], [2.1, -3.85, .5, .42, .56, "low3"], [2.74, -3.88, .4, .5, .5, "stone"], [3.75, -3.88, .5, .4, .5, "low"], [4.35, -3.88, .42, .34, .5, "low2"]];
  const HOMES = []; // [x, z, turn, style]
  { const r = seeded(31); for (let x = -4.42; x < 1.4; x += 0.44) for (let z = -4.42; z < -1.95; z += 0.55) { if (Math.abs(x + 1.75) < 0.24 || (x < -2.55 && z < -2.95) || (Math.abs(x + 0.08) < 1.0 && z > -3.6)) continue; HOMES.push([x + (r() - 0.5) * 0.04, z + (r() - 0.5) * 0.04, r() < 0.82 ? 0 : 1, Math.floor(r() * 6), r() < 0.86 ? 1 : 0]); } }
  const ROADS = [[-4.86, -1.72, 4.86, -1.72, 0.2], [1.62, -4.86, 1.62, 1.35, 0.2], [-1.75, -4.86, -1.75, 1.05, 0.18], [-4.86, 4.72, 4.86, 4.72, 0.2], [3.2, -4.86, 3.2, 0.72, 0.18], [1.62, 3.3, 1.62, 4.72, 0.2], [1.62, 0.72, 3.2, 0.72, 0.16], [1.62, -2.62, 4.86, -2.62, 0.13], [1.62, -3.42, 4.86, -3.42, 0.13]];
  const line = (f, a, b, n) => { const o = []; for (let k = 0; k <= n; k++) o.push(f(a + (b - a) * k / n)); return o; };
  const PATHS = { // where people walk (and what is paved)
    north: line(x => [x, north(x) - 0.17], -1.55, 1.45, 24), north2: line(x => [x, north(x) - 0.17], 1.8, 4.85, 22), south1: line(x => [x, south(x) + 0.16], -0.55, 1.45, 14), south2: line(x => [x, south(x) + 0.16], 1.8, 4.85, 20),
    lawn: line(a => [Math.cos(a) * 1.36, DZ + Math.sin(a) * 1.36], 0, TAU, 40),
    hill: [[-1.9, 0.3], [-2.2, 0.42], [-2.6, 0.38], [-2.85, 0.12], [-3.0, -0.25], [-3.2, -0.42], [-3.5, -0.62], [-3.85, -0.6], [-4.15, -0.35], [-4.15, 0.05], [-3.8, 0.3], [-3.45, 0.42], [-3.35, 0.75], [-3.5, 1.05]],
    hill2: [[-3.5, -0.3], [-3.5, -0.62], [-3.42, -1.0], [-3.5, -1.3], [-3.5, -1.6]], mall: [[1.82, -1.9], [1.82, -4.6]], mall2: [[3.36, -1.55], [3.36, 0.55]], bank: [[-1.5, -1.9], [1.4, -1.9]]
  };

  /* ---- paint the ground: grass, roads, paths, sand, all on one big picture ---- */
  const GS = small ? 1536 : 2048;
  const paintGround = g => {
    const r = seeded(5), S = GS / (2 * IN); g.scale(S, S); g.translate(IN, IN); g.lineJoin = g.lineCap = "round";
    const B = (c, x, z, w, d) => { g.fillStyle = c; g.fillRect(x - w / 2, z - d / 2, w, d); }, O = (c, x, z, a, b) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, z, a, b || a, 0, 0, TAU); g.fill(); };
    const L = (c, pts, w, dash) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); pts.forEach(p => g.lineTo(p[0], p[1])); g.stroke(); g.setLineDash([]); };
    const soft = (c, x, z, a, b) => { g.save(); g.translate(x, z); g.scale(a, b || a); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, c); q.addColorStop(1, c.replace(/[\d.]+\)$/, "0)")); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
    const stripes = (x, z, w, d, n, c) => { g.save(); g.beginPath(); g.rect(x - w / 2, z - d / 2, w, d); g.clip(); for (let k = 0; k < n; k += 2) B(c, x - w / 2 + (k + 0.5) * w / n, z, w / n, d); g.restore(); };
    g.fillStyle = "#74ae4b"; g.fillRect(-IN, -IN, 2 * IN, 2 * IN);
    for (let k = 0; k < 240; k++) soft(["rgba(196,208,96,.22)", "rgba(50,120,50,.24)", "rgba(150,205,95,.22)"][k % 3], (r() * 2 - 1) * IN, (r() * 2 - 1) * IN, 0.2 + r() * 0.7, 0.2 + r() * 0.5);
    for (let k = 0; k < 5200; k++) { g.fillStyle = ["rgba(255,240,150,.10)", "rgba(20,80,20,.12)", "rgba(180,225,110,.13)"][k % 3]; g.beginPath(); g.arc((r() * 2 - 1) * IN, (r() * 2 - 1) * IN, 0.008 + r() * 0.03, 0, 7); g.fill(); }
    // bushland under the gums, the wildflower beds and the smooth lawns of Kings Park
    soft("rgba(118,124,62,.75)", KX - 0.35, KZ - 0.25, 1.15, 0.85); soft("rgba(142,120,72,.5)", -4.3, 0.15, 0.6, 0.6); soft("rgba(150,214,100,.9)", -2.55, -0.45, 0.6, 0.62); soft("rgba(150,214,100,.8)", -3.25, 0.45, 0.45, 0.28);
    // suburb blocks: every house has its own patch
    for (const [x, z, t, s, house] of HOMES) { B(["rgba(150,206,98,.75)", "rgba(116,180,82,.75)", "rgba(172,200,104,.75)"][s % 3], x, z, 0.4, 0.5); if (!house) continue; B("rgba(224,214,192,.95)", x + 0.13, z + 0.17, 0.055, 0.2); if (s === 2 || s === 5) { g.fillStyle = "#f3ead8"; rr(g, x - 0.155, z - 0.235, 0.15, 0.1, 0.03); g.fill(); g.fillStyle = "#3fbfe0"; rr(g, x - 0.143, z - 0.223, 0.126, 0.076, 0.025); g.fill(); } }
    // paving in the city, round the bank, at the port and by the stadium
    B("#cfc7b6", 3.28, -3.3, 3.2, 2.95); B("#d8d0bf", 3.28, -0.62, 3.2, 1.95); B("#8dc563", 3.95, 0.72, 1.35, 0.62); for (let x = 1.7; x < 4.85; x += 0.085) B("rgba(90,80,60,.13)", x, -2.4, 0.008, 4.85); for (let z = -4.8; z < 0.4; z += 0.085) B("rgba(90,80,60,.13)", 3.28, z, 3.2, 0.008);
    B("#e3d9c2", BKX, BKZ + 0.08, 1.9, 1.25); for (let k = -11; k < 12; k++) B("rgba(120,95,55,.16)", BKX + k * 0.085, BKZ + 0.08, 0.008, 1.25); for (let k = -7; k < 8; k++) B("rgba(120,95,55,.16)", BKX, BKZ + 0.08 + k * 0.085, 1.9, 0.008); for (const s of [-1, 1]) B("#6cb04a", BKX + s * 0.5, BKZ + 0.59, 0.42, 0.13);
    B("#9a9fa8", -1.45, 3.78, 1.36, 1.5); B("#a8adb5", -1.45, 3.78, 1.3, 1.44); for (let k = 0; k < 6; k++) B("rgba(255,220,90,.8)", -1.95 + k * 0.2, 4.1, 0.01, 0.5); L("rgba(255,220,90,.9)", [[-2.05, 3.32], [-0.85, 3.45]], 0.014, [0.05, 0.04]);
    O("#d9cfba", SX, SZ, 0.78, 0.655); B("#8b909b", 1.16, 4.12, 0.62, 0.86); for (const s of [-1, 1]) for (let k = 0; k < 9; k++) B("rgba(255,255,255,.75)", 1.16 + s * 0.19, 3.74 + k * 0.095, 0.17, 0.007); for (let k = 0; k < 26; k++) { if (r() < 0.35) continue; }
    // the beach and the sandy edge of the river
    g.fillStyle = "#f0dda6"; g.beginPath(); for (let x = -IN; x <= -2.8; x += 0.1) g.lineTo(x, north(x) + 0.02); for (let x = -2.8; x >= -IN; x -= 0.1) g.lineTo(x, north(x) - 0.05 - 0.55 * beach(x) + 0.03 * Math.sin(x * 9)); g.fill();
    for (let k = 0; k < 900; k++) { const x = -5.4 + r() * 2.4; g.fillStyle = k % 2 ? "rgba(190,150,80,.25)" : "rgba(255,250,225,.4)"; g.fillRect(x, north(x) - r() * 0.5 * beach(x), 0.012, 0.008); }
    for (const s of [-1, 1]) L("#ecd9a4", line(x => [x, (s < 0 ? north(x) : south(x)) + s * 0.03], -IN, IN, 60), 0.13);
    // red dirt at the mine
    soft("rgba(190,92,48,.95)", MX, MZ, 1.25, 0.95); soft("rgba(190,92,48,.9)", -2.5, 4.2, 0.75, 0.55); g.fillStyle = "#bd5f35"; g.beginPath(); for (let k = 0; k < 60; k++) { const a = k / 60 * TAU, q = 1 + 0.06 * Math.sin(a * 5) + 0.05 * Math.sin(a * 9 + 1); g.lineTo(MX + 0.33 + Math.cos(a) * 1.32 * q, MZ + 0.02 + Math.sin(a) * 0.66 * q); } g.fill(); for (let k = 0; k < 500; k++) { const a = r() * TAU, q = Math.sqrt(r()); g.fillStyle = k % 2 ? "rgba(120,45,20,.2)" : "rgba(235,150,95,.2)"; g.beginPath(); g.arc(MX + 0.33 + Math.cos(a) * 1.3 * q, MZ + Math.sin(a) * 0.64 * q, 0.01 + r() * 0.03, 0, 7); g.fill(); } L("rgba(226,146,98,.7)", [[-2.95, 3.98], [-2.62, 4.0], [-2.3, 3.7], [-2.05, 3.7]], 0.11);
    // paths, then roads (edges first, so that the crossings join up)
    for (const k in PATHS) { const n = k === "mall" || k === "mall2" || k === "bank"; if (n) continue; L("rgba(110,90,50,.35)", PATHS[k], 0.115); L(k === "lawn" ? "#e8dcbd" : k === "hill" || k === "hill2" ? "#d9b98a" : "#dccfb2", PATHS[k], 0.095); }
    O("rgba(80,70,40,.4)", 0, DZ, 1.445); O("#e8dcbd", 0, DZ, 1.43); for (let k = 0; k < 72; k++) { const a = k / 72 * TAU; L("rgba(140,115,70,.35)", [[Math.cos(a) * 1.3, DZ + Math.sin(a) * 1.3], [Math.cos(a) * 1.43, DZ + Math.sin(a) * 1.43]], 0.007); } O("#c9a86a", 0, DZ, 1.3); O("#7cc152", 0, DZ, 1.285);
    g.save(); g.beginPath(); g.arc(0, DZ, 1.285, 0, 7); g.clip(); for (let k = -8; k < 9; k += 2) B("rgba(190,235,120,.3)", k * 0.165, DZ, 0.165, 2.7); g.restore(); L("rgba(255,255,255,.5)", line(a => [Math.cos(a) * 1.12, DZ + Math.sin(a) * 1.12], 0, TAU, 60), 0.014);
    // flower beds round the dice lawn
    for (let k = 0; k < 12; k++) { const a = (k + 0.5) / 12 * TAU, c = ["#ff6f91", "#ffd23f", "#b57bf0", "#ffffff", "#ff8a3d"]; for (let j = 0; j < 40; j++) { const q = a + (r() - 0.5) * 0.26, d = 1.2 + r() * 0.065; O(j < 14 ? "#4f9440" : c[(k + (j % 2) * 2) % 5], Math.cos(q) * d, DZ + Math.sin(q) * d, 0.009 + r() * 0.006); } }
    // wildflowers in Kings Park
    for (let k = 0; k < 900; k++) { const b = [[-2.62, -0.2, 0.3, 0.16, "#ff8fc0"], [-2.9, 0.62, 0.32, 0.1, "#ffe05a"], [-3.75, 0.52, 0.28, 0.12, "#ffffff"], [-3.12, -0.85, 0.24, 0.14, "#b99bf5"], [-2.35, 0.1, 0.16, 0.12, "#ff7a5c"], [-4.35, -0.6, 0.16, 0.22, "#ffd0e4"]][k % 6], a = r() * TAU, q = Math.sqrt(r()); O(k % 5 === 0 ? "#4f8f3f" : b[4], b[0] + Math.cos(a) * q * b[2], b[1] + Math.sin(a) * q * b[3], 0.008 + r() * 0.007); }
    for (const [a, b, c, d, w] of ROADS) L("#d5cdbb", [[a, b], [c, d]], w + 0.1); for (const [a, b, c, d, w] of ROADS) L("#8d8b8c", [[a, b], [c, d]], w + 0.018); for (const [a, b, c, d, w] of ROADS) L("#565b68", [[a, b], [c, d]], w);
    for (const [a, b, c, d, w] of ROADS) { g.lineCap = "butt"; L("#f3e9c0", [[a, b], [c, d]], 0.013, [0.085, 0.085]); g.lineCap = "round"; }
    const X = (x, z, w, d) => { B("#565b68", x, z, w, d); }; for (const [x, z] of [[1.62, -1.72], [-1.75, -1.72], [3.2, -1.72], [1.62, 4.72], [1.62, 0.72], [3.2, -2.62], [3.2, -3.42], [1.62, -2.62], [1.62, -3.42], [3.2, 0.72]]) X(x, z, 0.19, 0.19);
    for (const [x, z, t] of [[1.62, -1.92, 0], [1.62, -1.52, 0], [1.42, -1.72, 1], [1.82, -1.72, 1], [-1.75, -1.92, 0], [-1.55, -1.72, 1], [3.2, -1.92, 0], [3.0, -1.72, 1], [1.62, 4.5, 0], [0.55, 4.72, 1], [-0.35, 4.72, 1]]) for (let k = -3; k < 4; k++) B("#f4f1e6", x + (t ? 0 : k * 0.028), z + (t ? k * 0.028 : 0), t ? 0.07 : 0.015, t ? 0.015 : 0.07);
    for (const [x, z] of [[2.0, 1.02], [2.75, 0.98]]) { O("#e8dcbd", x, z - 0.32, 0.36, 0.26); }
    // stones under the railway
    const RT = 5.08, RC = 0.9; const track = () => { g.beginPath(); g.moveTo(RT - RC, RT); g.arcTo(-RT, RT, -RT, 0, RC); g.arcTo(-RT, -RT, 0, -RT, RC); g.arcTo(RT, -RT, RT, 0, RC); g.arcTo(RT, RT, 0, RT, RC); g.closePath(); }; track(); g.strokeStyle = "rgba(90,80,70,.5)"; g.lineWidth = 0.42; g.stroke(); track(); g.strokeStyle = "#a39a8d"; g.lineWidth = 0.37; g.stroke();
    for (let k = 0; k < 5200; k++) { const e = Math.floor(r() * 4), u = (r() * 2 - 1) * 4.2, v = 5.08 + (r() - 0.5) * 0.35, p = [[u, v], [u, -v], [v, u], [-v, u]][e]; g.fillStyle = k % 2 ? "rgba(70,62,54,.45)" : "rgba(226,218,204,.5)"; g.fillRect(p[0], p[1], 0.014, 0.012); }
    // soft shade where things stand, so nothing seems to float
    for (const [x, z, , , h] of HOMES) if (h) soft("rgba(30,45,20,.5)", x, z - 0.02, 0.2, 0.17); for (const [x, z, w, , d] of TW) soft("rgba(40,36,40,.55)", x, z, w * 0.95, d * 0.95); soft("rgba(60,50,30,.5)", BKX, BKZ, 1.0, 0.7);
  };
  const groundTex = canvasTex(GS, GS, paintGround, { repeat: [1 / (2 * IN), 1 / (2 * IN)] }); groundTex.offset.set(0.5, 0.5); groundTex.wrapS = groundTex.wrapT = THREE.ClampToEdgeWrapping;
  const poolTex = canvasTex(512, 512, g => {}, { srgb: false }), uPool = { value: poolTex };
  const groundMat = patch(new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95 }), "ground", s => {
    s.uniforms.uPool = uPool; s.fragmentShader = "uniform sampler2D uPool;\n" + s.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      float gr=clamp((diffuseColor.g-max(diffuseColor.r,diffuseColor.b)*1.04)*7.,0.,1.),n1=texture2D(uN,vW.xz*1.7).g,n2=texture2D(uN,vW.xz*vec2(6.5,5.)).b;
      vec3 alb=diffuseColor.rgb;diffuseColor.rgb*=mix(.8+.12*n1,.48+.42*n1+.36*n2,gr)*(1.-.52*uNight*uNight);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(roughness,.2+.5*n1,uWet*.8);")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance=texture2D(uPool,vec2(vW.x,-vW.z)/" + (2 * IN).toFixed(2) + "+.5).rgb*(alb+.03)*uNight*1.35;");
  });
  const sideMat = new THREE.MeshStandardMaterial({ color: lin("#d9c08a"), roughness: 0.9 });
  const land = (pts, holes) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1]))); (holes || []).forEach(h => s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], -p[1]))))); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }), [groundMat, sideMat]); m.rotation.x = -Math.PI / 2; m.position.y = -0.16; m.receiveShadow = true; city.add(m); };
  const NS = 72, xs = Array.from({ length: NS + 1 }, (_, k) => -IN + k / NS * 2 * IN);
  land([[-IN, -IN], [IN, -IN]].concat(xs.map(x => [x, north(x)]).reverse()));
  const circle = (x, z, r, n) => Array.from({ length: n }, (_, k) => [x + Math.cos(-k / n * TAU) * r, z + Math.sin(-k / n * TAU) * r]);
  land(xs.map(x => [x, south(x)]).concat([[IN, IN], [-IN, IN]]), [circle(MX, MZ, MR, 48)]);
  // the hill is a fine grid laid over the flat land, wearing the same picture
  { const x0 = -4.88, x1 = -1.95, z0 = -1.56, z1 = 1.0, a = 44, b = 38, g = new THREE.PlaneGeometry(1, 1, a, b), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = x0 + (p.getX(i) + 0.5) * (x1 - x0), z = z0 + (0.5 - p.getY(i)) * (z1 - z0); p.setXYZ(i, x, hill(x, z) - 0.002, z); u.setXY(i, x, -z); } g.computeVertexNormals(); const m = new THREE.Mesh(g, groundMat); m.receiveShadow = true; city.add(m); }
  // sloping shores
  { const k = Kit(); k.ao(0); for (const s of [-1, 1]) { const E = xs.map(x => [x, 0.0, s < 0 ? north(x) : south(x)]), W = xs.map((x, i) => [x, -0.125, E[i][2] - s * skirt(x, s)]); k.skin((i, j) => j ? "#b59d62" : "#ecd9a4", E, W, { open: 1, flip: s > 0 }); } city.add(k.mesh(false)); }

  /* ---- the river ---- */
  const waterMat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0, normalMap: env.ripple, normalScale: new THREE.Vector2(0.4, 0.4) }), "water", s => {
    s.fragmentShader = `uniform vec4 uBoat[5];
      float mth(float x){float u=clamp((-2.6-x)/1.8,0.,1.);return .55*u*u*(3.-2.*u);}
    ` + s.fragmentShader.replace("#include <map_fragment>", `
      float mx=mth(vW.x),rc=2.42-.13*vW.x+.32*sin(vW.x*.75)-mx,rw=.5+.5*exp(-(vW.x-.6)*(vW.x-.6)/5.)+mx,bf=smoothstep(-3.,-3.7,vW.x)*smoothstep(0.,.6,rc-vW.z);
      float d=rw-abs(vW.z-rc)-(.07+.36*bf)*.6;
      float n1=texture2D(uN,vW.xz*.9+vec2(uT*.02,-uT*.013)).g,n2=texture2D(uN,vW.xz*2.3-vec2(uT*.03,uT*.021)).g;
      float dp=smoothstep(0.,.62,d+(n1-.5)*.12);
      vec3 w=mix(vec3(.2,.6,.58),mix(vec3(.02,.27,.43),vec3(.012,.13,.27),smoothstep(.45,1.1,d)),dp);
      w*=.82-.4*uNight*uNight;w+=vec3(.04,.1,.1)*pow(1.-abs(n1-n2)*2.2,6.)*(1.-dp*.75);
      float wv=bf*.07*sin(uT*.8+vW.x*3.),fm=smoothstep(.035+wv*.5+(n2-.5)*.06,.0,d-wv*.4-.012);
      for(int k=0;k<3;k++){float ph=fract(uT*.09+float(k)/3.),l=.42*(1.-ph)+.02+.03*sin(vW.x*5.+float(k)*2.);fm+=bf*smoothstep(.03,.0,abs(d-l))*smoothstep(0.,.3,ph)*(.4+1.1*n2)*.8;}
      for(int k=0;k<5;k++){vec4 b=uBoat[k];vec2 r=vW.xz-b.xy,h=b.zw;float sp=length(h);if(sp>.001){h/=sp;float a=-dot(r,h),q=abs(r.x*h.y-r.y*h.x);if(a>-.12&&a<1.6){float e=exp(-max(a,0.)*(2.6-sp*2.))*min(1.,sp*2.6);fm+=e*(smoothstep(.028,.0,abs(q-.03-max(a,0.)*.2))*(.5+n2)+.55*smoothstep(.05,.0,q)*step(0.,a)*n2);}}}
      fm=clamp(fm,0.,1.);
      diffuseColor.rgb=mix(w,vec3(.86,.95,.97),fm*.85);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.09,.7,fm)+uWet*.12;");
  });
  env.ripple.repeat.set(4, 4);
  const wg = new THREE.PlaneGeometry(2 * IN, 1, NS, 1); { const p = wg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, -(p.getY(i) > 0 ? north(x) - 0.02 : south(x) + 0.02)); } }
  const water = new THREE.Mesh(wg, waterMat); water.rotation.x = -Math.PI / 2; water.position.set(0, -0.075, 0); water.receiveShadow = true; city.add(water);

  /* ---- the railway ---- */
  const RT = 5.08, RC = 0.9, ST = 2 * (RT - RC), ARC = Math.PI / 2 * RC, PER = 4 * (ST + ARC);
  const railPt = d => { // distance round the loop -> x, z, angle
    d = ((d % PER) + PER) % PER; const k = Math.floor(d / (ST + ARC)), r = d - k * (ST + ARC); let x, z, a;
    if (r < ST) { x = RT - RC - r; z = RT; a = Math.PI; } else { const t = (r - ST) / RC; x = -(RT - RC) - Math.sin(t) * RC; z = RT - RC + Math.cos(t) * RC; a = Math.PI + t; }
    for (let j = 0; j < k; j++) { const o = x; x = -z; z = o; a += Math.PI / 2; } return { x, z, a };
  };
  { const N = Math.round(PER / 0.125), sleeper = Kit(); for (let i = 0; i < N; i++) { const p = railPt(i * PER / N); town.box("#74604d", p.x, 0.0, p.z, 0.05, 0.02, 0.28, -p.a); }
    const pts = []; for (let k = 0; k < 4; k++) { const s = k * (ST + ARC); pts.push(s); for (let j = 0; j <= 9; j++) pts.push(s + ST + j / 9 * ARC); }
    for (const o of [-0.08, 0.08]) { const at = (d, w, y) => { const p = railPt(d); return [p.x - Math.sin(p.a) * (o + w), y, p.z + Math.cos(p.a) * (o + w)]; }; const ring = (w, y) => pts.map(d => at(d, w, y)); town.ao(0).fx(M.shiny); const f = 0; town.skin("#d5dbe4", ring(0.008, 0.036), ring(-0.008, 0.036), { flip: 1 }).skin("#8b8f99", ring(-0.008, 0.036), ring(-0.008, 0.015), { flip: 1 }).skin("#8b8f99", ring(0.008, 0.015), ring(0.008, 0.036), { flip: 1 }); town.fx().ao(0.2); }
    for (let i = 0; i < N; i++) { const p = railPt(i * PER / N); if (inRiver(p.x, p.z, 0.02) && i % 2 === 0) town.box("#b7bdc9", p.x, -0.035, p.z, 0.27, 0.034, 0.36, -p.a); if (inRiver(p.x, p.z, -0.05) && i % 5 === 0) town.box("#9097a6", p.x, -0.2, p.z, 0.07, 0.17, 0.26, -p.a); if (inRiver(p.x, p.z, 0.05) && i % 2 === 0) for (const s of [-1, 1]) { const q = railPt((i + 2) * PER / N), P = (o, y) => [o.x - Math.sin(o.a) * s * 0.18, y, o.z + Math.cos(o.a) * s * 0.18], up = i % 4 === 0; town.bar("#d9694a", P(p, up ? 0.09 : 0), P(q, up ? 0 : 0.09), 0.009).bar("#d9694a", P(p, 0.09), P(q, 0.09), 0.012); } }
    // poles that hold up the wire
    for (let i = 0; i < 32; i++) { const p = railPt((i + 0.5) * PER / 32), ox = -Math.sin(p.a), oz = Math.cos(p.a), s = 0.2; if (inRiver(p.x, p.z, 0.05)) continue; town.post("#7c8597", p.x + ox * s, 0, p.z + oz * s, 0.007, 0.4, 4).bar("#7c8597", [p.x + ox * s, 0.385, p.z + oz * s], [p.x, 0.385, p.z], 0.007); }
  }

  /* ---- the bridge road, lamps along the roads and paths ---- */
  { const z0 = north(1.62) - 0.12, z1 = south(1.62) + 0.12, n = 9, L = z1 - z0, up = u => 0.085 * Math.sin(u * Math.PI);
    const row = (x, dy) => Array.from({ length: n * 2 + 1 }, (_, k) => [1.62 + x, up(k / n / 2) + 0.012 + dy, z0 + k / n / 2 * L]); town.ao(0);
    const deck = (c, xa, xb, dy) => town.skin(c, row(xa, dy), row(xb, dy), { open: 1, flip: 1 }); deck("#565b68", -0.1, 0.1, 0); for (const s of [-1, 1]) { deck("#d8d2c4", s * 0.13 - 0.03, s * 0.13 + 0.03, 0.01); town.skin("#c3c8d2", row(s * 0.16, 0.012), row(s * 0.16, -0.05), { open: 1, flip: s > 0 }); town.skin("#eef1f6", row(s * 0.155, 0.055), row(s * 0.155, 0.045), { open: 1, flip: s > 0 }).skin("#eef1f6", row(s * 0.155, 0.045), row(s * 0.155, 0.055), { open: 1, flip: s > 0 }); }
    for (let k = 1; k < 18; k += 2) deckDash(k); function deckDash(k) { const u = k / 18; town.box("#f3e9c0", 1.62, up(u) + 0.011, z0 + u * L, 0.013, 0.003, 0.07); }
    for (let k = 0; k <= 18; k++) { const u = k / 18, z = z0 + u * L; for (const s of [-1, 1]) town.box("#eef1f6", 1.62 + s * 0.155, up(u) + 0.02, z, 0.007, 0.045, 0.007); }
    for (let k = 1; k < 6; k++) { const u = k / 6, z = z0 + u * L; town.box("#b7bdc9", 1.62, -0.2, z, 0.26, 0.18 + up(u), 0.05); for (const s of [-1, 1]) { town.post("#59627a", 1.62 + s * 0.15, up(u), z, 0.006, 0.2, 5).glow(1.4).box("#ffe9b0", 1.62 + s * 0.135, up(u) + 0.19, z, 0.04, 0.01, 0.014).glow(0); glowPts.push([1.62 + s * 0.13, up(u) + 0.185, z]); } }
    // arches under the edge
    town.ao(0.2); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const a = k / 6, b = (k + 1) / 6; for (let j = 0; j < 4; j++) { const f = t => { const u = a + (b - a) * t; return [1.62 + s * 0.15, -0.075 + (up(u) + 0.03) * Math.sin(t * Math.PI), z0 + u * L]; }; town.bar("#e9edf4", f(j / 4), f((j + 1) / 4), 0.014); } }
  }
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; lampAt(Math.cos(a) * 1.4, DZ + Math.sin(a) * 1.4, 0.17, 0.42); }
  for (const x of [-4.4, -3.7, -2.95, -2.25, -1.45, 1.45, 2.05, 2.65, 3.6, 4.15, 4.6]) lampAt(x, -1.56, 0.19); for (const x of [-4.2, -3.2, -2.2, -1.0, 0.1, 1.0, 2.2, 3.1, 4.0]) lampAt(x, 4.57, 0.19);
  for (const z of [-4.5, -3.75, -3.05, -2.3]) lampAt(-1.6, z, 0.19); for (const x of [2.2, 2.9, 3.5, 4.1, 4.7]) lampAt(x, north(x) - 0.25, 0.15, 0.3); for (const x of [-1.3, -0.6, 0.6, 1.25]) lampAt(x, north(x) - 0.08, 0.15, 0.28);
  for (const z of [-4.3, -3.75, -3.1, -2.4]) lampAt(3.33, z, 0.19); for (const z of [-1.3, -0.6, 0.1]) lampAt(3.33, z, 0.19);

  /* ---- northern suburbs ---- */
  const home = (x, z, turn, st, r) => {
    const roof = pick(r, ["#b8492f", "#8a4a3a", "#5d6b7d", "#c96a3b", "#7e8f6a", "#a83c36"]), wall = pick(r, ["#fff3de", "#f2d9b8", "#e6e9ee", "#f7e7c0", "#dfe8ea", "#c97b5c"]), k = town;
    k.at(x, 0, z, turn ? Math.PI / 2 : 0, 1.12); const tile = r() < 0.5, rf = (g, a, b, c, d, e, f, ry) => { k.fx(tile ? M.tile : M.iron, tile ? 10 : 9, 5).add(g, roof, a, b, c, d, e, f, 0, ry || 0, 0).fx(); };
    const win = (a, b, c, w, h, ry) => { k.box("#ffffff", a, b - 0.004, c, w + 0.01, h + 0.008, 0.005, ry); k.fx(M.shiny).glow(r() < 0.75 ? 1.1 : 0.15).face("#d9b77c", a + Math.sin(ry || 0) * 0.003, b, c + Math.cos(ry || 0) * 0.003, w, h, ry).glow(0).fx(); };
    if (st % 3 === 0) { k.box(wall, 0, 0, 0, 0.19, 0.085, 0.13); rf(G.gable(), 0, 0.083, 0, 0.215, 0.07, 0.165); k.box(wall, -0.05, 0, 0.07, 0.075, 0.08, 0.05); rf(G.gable(), -0.05, 0.078, 0.05, 0.11, 0.05, 0.095, Math.PI / 2); win(-0.05, 0.03, 0.0955, 0.04, 0.03); win(0.055, 0.03, 0.0655, 0.035, 0.03); }
    else if (st % 3 === 1) { k.box(wall, 0, 0, 0, 0.18, 0.08, 0.14); rf(G.hip(0.35), 0, 0.078, 0, 0.215, 0.075, 0.175); rf(G.lean(), 0, 0.062, 0.095, 0.18, 0.02, 0.05); for (const s of [-1, 1]) k.box("#ffffff", s * 0.08, 0, 0.113, 0.007, 0.062, 0.007); win(-0.05, 0.028, 0.0705, 0.036, 0.03); win(0.05, 0.028, 0.0705, 0.036, 0.03); }
    else { k.box(wall, 0, 0, 0, 0.17, 0.12, 0.12); rf(G.hip(0.2), 0, 0.118, 0, 0.2, 0.06, 0.15); k.box("#e9e4d8", 0.06, 0, 0.055, 0.09, 0.055, 0.08); k.box(roof, 0.06, 0.055, 0.055, 0.1, 0.008, 0.09); win(0.06, 0.004, 0.0955, 0.06, 0.036); win(-0.04, 0.025, 0.0605, 0.04, 0.03); win(-0.04, 0.078, 0.0605, 0.04, 0.026); win(0.04, 0.078, 0.0605, 0.04, 0.026); }
    k.box("#8a4a3a", 0, 0.0, 0.0715, 0.02, 0.05, 0.004); if (r() < 0.6) k.box("#a5684e", 0.05, 0.1, -0.03, 0.02, 0.06, 0.02); k.at();
  };
  const trees = []; // [kind, x, z, size, tint?, y?]
  const tree = (kind, x, z, s, y) => trees.push([kind, x, z, s, y || 0]);
  { const r = seeded(8); for (const [x, z, t, s, house] of HOMES) { if (house) { home(x, z, t, s, r); if (r() < 0.62) tree(r() < 0.22 ? "jacaranda" : r() < 0.6 ? "round" : "gum", x - 0.17, z + 0.19, 0.62 + r() * 0.3); if (r() < 0.8) tree("bush", x + 0.05, z + 0.17, 0.7 + r() * 0.4); if (r() < 0.6) tree("bush", x - 0.07, z + 0.16, 0.7); } else { tree("gum", x - 0.06, z - 0.05, 1.1); tree("round", x + 0.1, z + 0.12, 0.8); tree("bush", x, z + 0.2, 1); } } }

  /* ---- the bank (it holds the gold in Economics mode) ---- */
  { const k = town, st = "#efe6d2", wh = "#fbf6ea"; k.at(BKX, 0, BKZ); [["#d6ccb6", 1.36, 0.92], ["#ddd4bf", 1.28, 0.86], ["#e6decb", 1.2, 0.8]].forEach(([c, w, d], n) => k.box(c, 0, n * 0.026, 0, w, 0.026, d));
    k.fx(M.blocks); k.prism(st, rect(1.02, 0.52).map(p => [p[0], p[1] - 0.08]), 0.078, 0.42, { bay: 0.09, floor: 0.045 }); k.fx();
    for (let j = 0; j < 6; j++) { const x = -0.47 + j * 0.188; for (const z of [0.31]) { k.box(wh, x, 0.078, z, 0.085, 0.018, 0.085); k.cyl(wh, x, 0.096, z, 0.036, 0.345, 12, 0.84); k.add(G.tor(0.3, 4, 10), wh, x, 0.436, z, 0.03, 0.03, 0.03, Math.PI / 2).box(wh, x, 0.443, z, 0.082, 0.018, 0.082); } }
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) k.box(wh, s * 0.515, 0.078, -0.25 + j * 0.17, 0.02, 0.4, 0.04);
    k.box(st, 0, 0.46, 0.02, 1.14, 0.045, 0.78).box(wh, 0, 0.505, 0.02, 1.18, 0.018, 0.82).box("#e3d9c0", 0, 0.482, 0.411, 1.1, 0.012, 0.004); for (let j = 0; j < 23; j++) k.box(wh, -0.55 + j * 0.05, 0.49, 0.418, 0.02, 0.014, 0.012);
    // the pediment: a real triangle, set back, with a raised frame
    k.add(G.gable(), "#e9dfc8", 0, 0.523, 0.02, 0.8, 0.19, 1.1, 0, Math.PI / 2, 0); for (const s of [-1, 1]) { k.bar(wh, [s * 0.6, 0.528, 0.415], [0, 0.735, 0.415], 0.026, 0.05); k.fx(M.iron, 1).bar("#a7b0b4", [s * 0.6, 0.532, 0.0], [0, 0.74, 0.0], 0.012, 0.8).fx(); } k.add(G.cyl(16), "#ffc83a", 0, 0.6, 0.418, 0.05, 0.016, 0.05, Math.PI / 2).add(G.tor(0.2, 5, 16), "#fff3cf", 0, 0.6, 0.426, 0.042, 0.042, 0.03).box("#fff3cf", 0, 0.576, 0.43, 0.012, 0.048, 0.006); for (const s of [-1, 1]) k.add(G.ball(8, 6), wh, s * 0.16, 0.565, 0.414, 0.075, 0.022, 0.014).add(G.ball(8, 6), wh, s * 0.3, 0.553, 0.414, 0.05, 0.014, 0.012);
    // drum and golden dome
    k.cyl(st, 0, 0.6, -0.1, 0.235, 0.15, 20).cyl(wh, 0, 0.74, -0.1, 0.25, 0.02, 20); for (let j = 0; j < 10; j++) { const a = j / 10 * TAU + 0.31; k.glow(0.9).fx(M.shiny).face("#c9a25a", Math.cos(a) * 0.2365, 0.655, -0.1 + Math.sin(a) * 0.2365, 0.05, 0.065, Math.PI / 2 - a).glow(0).fx(); }
    k.fx(M.shiny).add(G.dome(20, 7), "#f0b53a", 0, 0.76, -0.1, 0.225, 0.2, 0.225).fx(); for (let j = 0; j < 10; j++) { const a = j / 10 * TAU; for (let i = 0; i < 4; i++) { const q = i / 4 * 1.45, q2 = (i + 1) / 4 * 1.45, P = t => [Math.cos(a) * Math.cos(t) * 0.228, 0.76 + Math.sin(t) * 0.203, -0.1 + Math.sin(a) * Math.cos(t) * 0.228]; k.bar("#ffd97a", P(q), P(q2), 0.008); } } k.cyl(wh, 0, 0.95, -0.1, 0.034, 0.05, 8).add(G.dome(8, 3), "#ffc83a", 0, 1.0, -0.1, 0.036, 0.034, 0.036).post("#ffc83a", 0, 1.03, -0.1, 0.004, 0.09, 4);
    // doors, windows, flower tubs, flags
    k.box("#6b4326", 0, 0.078, 0.181, 0.15, 0.27, 0.01).glow(1.2).face("#ffc873", -0.037, 0.09, 0.188, 0.055, 0.24).face("#ffc873", 0.037, 0.09, 0.188, 0.055, 0.24).glow(0).box(wh, 0, 0.35, 0.187, 0.2, 0.024, 0.03); for (const s of [-1, 1]) for (const x of [0.19, 0.38]) { k.box(wh, s * x, 0.14, 0.181, 0.1, 0.22, 0.008).glow(1).fx(M.shiny).face("#cfa869", s * x, 0.152, 0.187, 0.076, 0.196).glow(0).fx().box(wh, s * x, 0.152, 0.188, 0.006, 0.196, 0.004).box(wh, s * x, 0.25, 0.188, 0.076, 0.006, 0.004); }
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) k.glow(0.9).fx(M.shiny).face("#cfa869", s * 0.5115, 0.17, -0.165 + j * 0.17, 0.07, 0.18, s * Math.PI / 2).glow(0).fx();
    for (const s of [-1, 1]) { k.cyl("#c98b5e", s * 0.6, 0.078, 0.33, 0.034, 0.045, 8, 1.25); k.ao(0.5).fx(M.leaf).add(G.blob(0, 2), "#4f9a45", s * 0.6, 0.155, 0.33, 0.045).fx().ao(0.2); k.post("#dfe5ee", s * 0.62, 0, 0.52, 0.006, 0.52, 5).ball("#ffc83a", s * 0.62, 0.525, 0.52, 0.012); lampAt.call(0, BKX + s * 0.42, BKZ + 0.5, 0.17, 0.4); }
    k.at(); glowPts.push([BKX, 0.3, BKZ + 0.4, 2.4]); pools.push([BKX, BKZ + 0.35, 0.8]); }

  /* ---- the stadium ---- */
  { const k = town, E = (a, b, y, w) => { const o = []; for (let j = 0; j < 44; j++) { const t = j / 44 * TAU, wob = w ? w * Math.cos(t * 2) : 0; o.push([SX + Math.cos(t) * a, y + wob, SZ + Math.sin(t) * b]); } return o; };
    k.ao(0); const pit = [["#69b84c", 0.385, 0.285]]; k.fx().skin("#3f7f3a", E(0.41, 0.31, 0.004), E(0.4, 0.3, 0.006), {}); // grass
    for (let j = 0; j < 12; j++) { const x0 = -0.4 + j / 12 * 0.8, x1 = x0 + 0.8 / 12, z = x => 0.3 * Math.sqrt(Math.max(0, 1 - x * x / 0.16)), a = z(x0), b = z(x1), N = [0, 1, 0], c = j % 2 ? "#7ccb58" : "#63b448", y = 0.007, v = (x, q) => k.vert([SX + x, y, SZ + q], N, c, 0, 0); v(x0, -a); v(x0, a); v(x1, b); v(x0, -a); v(x1, b); v(x1, -b); }
    const ringLine = (a, b) => k.skin("#ffffff", E(a, b, 0.009), E(a - 0.006, b - 0.006, 0.009), {}); ringLine(0.37, 0.272); ringLine(0.05, 0.05); k.box("#ffffff", SX - 0.065, 0.007, SZ, 0.004, 0.002, 0.13).box("#ffffff", SX + 0.065, 0.007, SZ, 0.004, 0.002, 0.13).box("#ffffff", SX, 0.007, SZ - 0.065, 0.13, 0.002, 0.004).box("#ffffff", SX, 0.007, SZ + 0.065, 0.13, 0.002, 0.004);
    for (const s of [-1, 1]) for (const [z, h] of [[-0.045, 0.06], [-0.015, 0.1], [0.015, 0.1], [0.045, 0.06]]) k.post("#ffffff", SX + s * 0.372, 0.005, SZ + z, 0.0028, h, 4);
    k.skin("#8b5cf0", E(0.41, 0.31, 0.03), E(0.41, 0.31, 0.004), {}); // the fence round the field
    k.fx(M.seats).skin("#7b56d8", E(0.505, 0.4, 0.085), E(0.412, 0.312, 0.03), { u: 3, v: 6 }); k.fx().skin("#e9e4f7", E(0.505, 0.4, 0.105), E(0.505, 0.4, 0.085), {}).skin("#d9d5e6", E(0.53, 0.425, 0.105), E(0.505, 0.4, 0.105), {}); k.fx(M.seats).skin("#8b6af0", E(0.6, 0.49, 0.185), E(0.525, 0.42, 0.105), { u: 3, v: 6 }).fx();
    k.fx(M.ribbon).skin("#c9a37a", E(0.615, 0.505, 0), E(0.625, 0.515, 0.19), { u: 1.5, v: 3 }).fx(); for (let j = 0; j < 44; j++) { const t = (j + 0.5) / 44 * TAU, c = Math.cos(t), s = Math.sin(t); k.bar(j % 2 ? "#e0c093" : "#b9895c", [SX + c * 0.64, 0, SZ + s * 0.53], [SX + c * 0.665, 0.215, SZ + s * 0.555], 0.008, 0.02); }
    // a light roof, higher on the long sides, held on thin ribs
    const R0 = E(0.68, 0.57, 0.225, -0.012), R1 = E(0.6, 0.485, 0.262, -0.02), R2 = E(0.47, 0.365, 0.25, -0.02), cf = i => i % 2 ? "#ffffff" : "#e8edf8"; k.skin(cf, R0, R1, {}).skin(cf, R1, R2, {}).skin("#b9bfd2", R1, R0, {}).skin("#b9bfd2", R2, R1, {}); k.glow(0.8).skin("#d8c8ff", R0.map(p => [p[0], p[1] - 0.012, p[2]]), R0, {}).glow(0);
    for (let j = 0; j < 4; j++) { const a = Math.PI / 4 + j * Math.PI / 2, x = SX + Math.cos(a) * 0.7, z = SZ + Math.sin(a) * 0.6; k.post("#dfe5ee", x, 0, z, 0.011, 0.44, 5, 0.6); k.box("#4a5470", x, 0.43, z, 0.12, 0.07, 0.014, -a + Math.PI / 2).glow(2.2); for (let i = 0; i < 6; i++) { const u = (i % 3 - 1) * 0.036, y = 0.44 + (i > 2 ? 0.028 : 0); k.box("#fffbe6", x - Math.cos(a) * 0.009 - Math.sin(a) * u, y, z - Math.sin(a) * 0.009 + Math.cos(a) * u, 0.026, 0.02, 0.006, -a + Math.PI / 2); } k.glow(0); glowPts.push([x, 0.47, z, 2]); }
    pools.push([SX, SZ, 0.5, "#dfeaff"], [SX, SZ, 0.5, "#dfeaff"]); k.ao(0.2);
  }

  /* ---- the mine: a spiral road down through the benches, crusher and ore heaps ---- */
  const BW = 0.125, DH = 0.062, pitY = (r, t) => { const L = (MR - r) / BW - t / TAU, k = Math.floor(L), f = L - k; return Math.max(-0.245, k < 0 ? 0 : -DH * (k + t / TAU) - (f > 0.68 ? (f - 0.68) / 0.32 * DH : 0)); };
  { const k = town, NA = 48, rs = []; for (let j = 0; j <= 26; j++) rs.push(MR * (1 - j / 26)); k.ao(0).fx(M.earth); const cols = ["#d0713f", "#bd5a30", "#a84b28", "#8d3b20", "#7a3019"];
    const P = (i, j) => { const t = (i % NA) / NA * TAU, r = Math.max(0.001, rs[j]); return [MX + Math.cos(t) * r, j === 0 ? 0.002 : pitY(r, t), MZ + Math.sin(t) * r]; }, a = V(0, 0, 0), b = V(0, 0, 0);
    for (let j = 0; j < 26; j++) for (let i = 0; i < NA; i++) { const A = P(i, j), B = P(i + 1, j), C2 = P(i, j + 1), D = P(i + 1, j + 1); for (const [p, q, s] of [[A, B, C2], [B, D, C2]]) { a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); b.set(s[0] - p[0], s[1] - p[1], s[2] - p[2]); a.cross(b).normalize(); if (a.y < 0) a.negate(); const steep = a.y < 0.8, y = (p[1] + q[1] + s[1]) / 3, c = steep ? cols[clamp(Math.floor(-y / 0.055), 0, 4)] : "#d9875a", n = [a.x, a.y, a.z]; const tri = [p, s, q]; const w = V(s[0] - p[0], s[1] - p[1], s[2] - p[2]).cross(V(q[0] - p[0], q[1] - p[1], q[2] - p[2])); (w.y > 0 ? tri : [p, q, s]).forEach(v => k.vert(v, n, c, 0, 0)); } }
    k.fx(M.earth).ao(0.3); for (const [x, z, r, h, c] of [[-2.38, 4.3, 0.2, 0.19, "#c2572c"], [-2.62, 4.42, 0.12, 0.1, "#a94a25"], [-2.12, 4.42, 0.14, 0.13, "#8a3f28"]]) { const cn = G.blob(1, Math.round(r * 50)); k.add(G.cone(14), c, x, h / 2 + 0.0, z, r, h, r).add(cn, c, x, 0.012, z, r * 0.95, 0.03, r * 0.95); } k.ao(0.2);
    // rim bunds
    for (let i = 0; i < 26; i++) { const t = i / 26 * TAU + 0.35; if (i > 23) continue; k.add(G.blob(0, 3 + i % 4), i % 2 ? "#c8683b" : "#b5562f", MX + Math.cos(t) * (MR + 0.03), 0.004, MZ + Math.sin(t) * (MR + 0.03), 0.045, 0.024, 0.035, 0, -t, 0); }
    k.fx(); // crusher, conveyor up to the big heap, loader
    k.box("#5b6477", -2.72, 0, 4.12, 0.14, 0.03, 0.14); for (const [a1, b1] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box("#e8b02f", -2.72 + a1 * 0.055, 0.03, 4.12 + b1 * 0.05, 0.014, 0.08, 0.014); k.box("#e8b02f", -2.72, 0.105, 4.12, 0.14, 0.075, 0.12).add(G.cyl(4, 1.6), "#cfd5df", -2.72, 0.2, 4.12, 0.06, 0.05, 0.06, 0, Math.PI / 4, 0).box("#cfd5df", -2.665, 0.12, 4.185, 0.03, 0.03, 0.01);
    k.bar("#4b5468", [-2.68, 0.06, 4.14], [-2.4, 0.245, 4.28], 0.012, 0.04).bar("#c2572c", [-2.67, 0.069, 4.14], [-2.4, 0.254, 4.28], 0.006, 0.026); for (const u of [0.35, 0.72]) { const x = -2.68 + 0.28 * u, z = 4.14 + 0.14 * u; k.bar("#e8b02f", [x, 0, z - 0.03], [x, 0.06 + 0.185 * u, z], 0.008).bar("#e8b02f", [x, 0, z + 0.03], [x, 0.06 + 0.185 * u, z], 0.008); }
    // the old winding tower, with its wheel
    const wx = -4.55, wz = 4.0; for (const [a1, b1] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.bar("#a9693d", [wx + a1 * 0.08, 0, wz + b1 * 0.07], [wx + a1 * 0.03, 0.46, wz + b1 * 0.035], 0.016); for (let j = 0; j < 3; j++) { const y = 0.09 + j * 0.13, w = 0.075 - j * 0.014; for (const s of [-1, 1]) k.bar("#8a5230", [wx - w, y, wz + s * w * 0.85], [wx + w, y + 0.12, wz + s * w * 0.72], 0.008).bar("#8a5230", [wx + s * w, y, wz - w * 0.85], [wx + s * w * 0.8, y + 0.12, wz + w * 0.72], 0.008); } k.box("#a9693d", wx, 0.45, wz, 0.11, 0.016, 0.1); k.add(G.tor(0.09, 5, 18), "#39425c", wx, 0.54, wz, 0.07, 0.07, 0.07); for (let j = 0; j < 3; j++) k.add(G.cube(), "#39425c", wx, 0.54, wz, 0.14, 0.006, 0.006, 0, 0, j * Math.PI / 3); k.bar("#8a5230", [wx - 0.09, 0, wz], [wx - 0.02, 0.46, wz], 0.014); k.fx(M.iron, 8).box("#b8c0c8", wx + 0.06, 0, wz - 0.24, 0.16, 0.08, 0.12).add(G.gable(), "#c5653c", wx + 0.06, 0.08, wz - 0.24, 0.18, 0.05, 0.15).fx();
    glowPts.push([wx, 0.6, wz], [-2.72, 0.24, 4.12]); pools.push([-2.7, 4.12, 0.5], [wx, wz, 0.4], [MX, MZ, 0.6]);
  }

  /* ---- the port ---- */
  const boxes = ["#d8473c", "#2f7fc4", "#f0a92b", "#3f9a5b", "#e9edf2", "#8b5cf0", "#e2743a"];
  { const k = town, r = seeded(12), a = -0.145; k.at(-1.45, 0, 3.12, a); k.box("#b9bdc6", 0, -0.13, 0.05, 1.34, 0.145, 0.22).box("#e6c14a", 0, 0.013, -0.052, 1.32, 0.006, 0.014); for (let j = 0; j < 12; j++) k.box("#2a2f3d", -0.6 + j * 0.11, -0.07, -0.065, 0.03, 0.06, 0.016);
    for (const z of [-0.02, 0.13]) k.box("#565b68", 0, 0.0155, z, 1.3, 0.003, 0.012);
    for (const [x, sw] of [[-0.3, 0], [0.24, 1]]) { // ship-to-shore cranes
      const c = sw ? "#e2453f" : "#2f6fd0"; for (const u of [-0.07, 0.07]) for (const z of [-0.02, 0.13]) k.box(c, x + u, 0.015, z, 0.016, 0.33, 0.016); for (const z of [-0.02, 0.13]) k.box(c, x, 0.1, z, 0.14, 0.014, 0.012); for (const u of [-0.07, 0.07]) k.box(c, x + u, 0.33, 0.055, 0.014, 0.014, 0.17).bar(c, [x + u, 0.12, 0.13], [x + u, 0.33, -0.02], 0.009); k.box(c, x, 0.345, -0.02, 0.05, 0.022, 0.62).box("#eef1f6", x, 0.367, 0.09, 0.08, 0.05, 0.1); k.box(c, x, 0.367, 0.0, 0.014, 0.13, 0.014).bar("#dfe5ee", [x, 0.495, 0], [x, 0.367, -0.3], 0.005).bar("#dfe5ee", [x, 0.495, 0], [x, 0.367, 0.27], 0.005); k.box("#ffe08a", x + 0.02, 0.32, -0.16, 0.03, 0.026, 0.04).box("#2a2f3d", x, 0.2, -0.2, 0.003, 0.14, 0.003).box(sw ? "#f0a92b" : "#3f9a5b", x, 0.165, -0.2, 0.115, 0.036, 0.042); k.glow(-1).ball("#ff4a3a", x, 0.505, 0, 0.009).glow(0); glowPts.push([-1.45 + x, 0.36, 3.12]); }
    k.at(); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const n = 1 + Math.floor(r() * 3); for (let y = 0; y < n; y++) if (r() < 0.94) k.fx(M.iron, 1).box(pick(r, boxes), -1.86 + i * 0.13 + (i > 1 ? 0.06 : 0), 0.002 + y * 0.04, 3.55 + j * 0.055 + (j > 1 ? 0.12 : 0), 0.12, 0.038, 0.046).fx(); }
    k.fx(M.iron, 12).prism("#dfe5ea", rect(0.42, 0.3).map(p => [p[0] - 1.05, p[1] + 3.95]), 0, 0.12, { bay: 0.02 }).add(G.gable(), "#4a86c4", -1.05, 0.12, 3.95, 0.45, 0.08, 0.34).fx(); for (const x of [-1.17, -1.05, -0.93]) k.box("#5f6d84", x, 0, 3.795, 0.08, 0.085, 0.006); k.box("#ffffff", -1.05, 0.092, 3.796, 0.38, 0.016, 0.005); pools.push([-1.5, 3.5, 0.7], [-1.05, 3.7, 0.4]);
  }
  { // the container ship
    const k = town, r = seeded(44), L = 0.62, W = 0.115, N = 13; k.at(-1.5, -0.075, 2.885, -0.145); k.ao(0); const hullRow = (y, w, over) => { const o = []; for (let j = 0; j < N; j++) { const t = j / (N - 1), x = L - t * 2 * L, b = t < 0.2 ? Math.sin(t / 0.2 * Math.PI / 2) : 1; o.push([x + (t < 0.1 ? over : 0), y, b * w * W]); } for (let j = N - 1; j >= 0; j--) { const p = o[j]; o.push([p[0], y, -p[2]]); } return o; };
    const a = hullRow(-0.02, 0.8, 0), b = hullRow(0.03, 0.96, 0.01), c = hullRow(0.12, 1, 0.045); k.skin("#a83a34", a, b, {}).skin("#25406e", b, c, {}); const N1 = [0, 1, 0]; for (let j = 0; j < N - 1; j++) { const p = c[j], q = c[j + 1], m1 = c[2 * N - 1 - j], m2 = c[2 * N - 2 - j]; for (const v of [p, m1, q, m1, m2, q]) k.vert([v[0], 0.115, v[2]], N1, "#a9644a", 0, 0); }
    k.ao(0.2).fx(M.shiny); k.box("#ffffff", 0, 0.095, W + 0.0005, 1.0, 0.008, 0.002).box("#ffffff", 0, 0.095, -W - 0.0005, 1.0, 0.008, 0.002).fx(); for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { const n = 1 + Math.floor(r() * 3); for (let y = 0; y < n; y++) k.fx(M.iron, 1).box(pick(r, boxes), 0.4 - i * 0.125 + (i > 3 ? -0.02 : 0), 0.116 + y * 0.04, -0.075 + j * 0.05, 0.12, 0.038, 0.046).fx(); }
    k.fx(M.ribbon).prism("#ffffff", rect(0.1, 0.2).map(p => [p[0] - 0.53, p[1]]), 0.115, 0.17, { bay: 0.03, floor: 0.043 }).fx().box("#ffffff", -0.53, 0.285, 0, 0.12, 0.008, 0.23).box("#e2743a", -0.575, 0.29, 0, 0.04, 0.055, 0.05).post("#dfe5ee", -0.52, 0.29, 0, 0.005, 0.09, 4); k.at();
  }

  /* ---- foreshore: the bell spire, wheel, bandstand, cafes ---- */
  { const k = town, x = 2.75, z = 0.98 - 0.26; k.at(x, 0, z); k.ao(0.1).cyl("#d9cdb4", 0, 0, 0, 0.27, 0.014, 20).cyl("#7ec8e0", 0, 0.014, 0, 0.235, 0.004, 20); k.fx(M.glass).prism("#79c6c0", ellipse(0.075, 0.075, 8), 0.015, 0.36, { bay: 0.04, floor: 0.05 }).prism("#8fdcd2", ellipse(0.075, 0.075, 8), 0.375, 0.62, { bay: 0.04, floor: 0.05, taper: 0.12 }).fx(); for (let j = 0; j < 8; j++) { const a = j / 8 * TAU; k.bar("#e9f3f4", [Math.cos(a) * 0.077, 0.02, Math.sin(a) * 0.077], [Math.cos(a) * 0.077, 0.375, Math.sin(a) * 0.077], 0.007).bar("#e9f3f4", [Math.cos(a) * 0.077, 0.375, Math.sin(a) * 0.077], [Math.cos(a) * 0.01, 0.99, Math.sin(a) * 0.01], 0.006); } k.post("#eef4f8", 0, 0.96, 0, 0.009, 0.36, 5, 0.3); k.glow(-1).ball("#ff5a4a", 0, 1.325, 0, 0.012).glow(0);
    // two copper sails that hug the tower
    for (const s of [0, Math.PI]) for (const [R, h, f] of [[0.165, 0.4, 1], [0.135, 0.52, 0.8]]) { const lo = [], hi = [], n = 9; for (let j = 0; j < n; j++) { const u = j / (n - 1) * 2 - 1, a = s + u * 1.05 * f; lo.push([Math.cos(a) * R, 0.014, Math.sin(a) * R]); hi.push([Math.cos(a) * (R - 0.025), 0.02 + h * (1 - u * u * 0.85), Math.sin(a) * (R - 0.025)]); } const c = f === 1 ? "#cf7d43" : "#b9683a"; k.fx(M.shiny).skin(c, lo, hi, { open: 1 }).skin("#e39a5c", lo, hi, { open: 1, flip: 1 }).fx(); }
    k.at(); glowPts.push([x, 0.3, z, 2]); pools.push([x, z, 0.6, "#bfe9ff"]);
    // bandstand and two cafes under the trees
    k.at(4.1, 0, 0.62); k.cyl("#e9e2d0", 0, 0, 0, 0.17, 0.035, 8).cyl("#d9b98c", 0, 0.035, 0, 0.155, 0.004, 8); for (let j = 0; j < 8; j++) { const a = (j + 0.5) / 8 * TAU; k.box("#ffffff", Math.cos(a) * 0.14, 0.036, Math.sin(a) * 0.14, 0.01, 0.13, 0.01, -a); if (j !== 1) k.box("#ffffff", Math.cos(a + 0.39) * 0.13, 0.066, Math.sin(a + 0.39) * 0.13, 0.006, 0.006, 0.1, -a - 0.39); } k.fx(M.iron, 16).add(G.cone(8), "#3f9a8c", 0, 0.205, 0, 0.185, 0.085, 0.185).fx().cyl("#ffffff", 0, 0.235, 0, 0.022, 0.03, 8).cone("#3f9a8c", 0, 0.264, 0, 0.03, 0.04, 8); k.glow(1).add(G.cyl(8), "#ffe2a0", 0, 0.158, 0, 0.1, 0.004, 0.1).glow(0); k.at(); pools.push([4.1, 0.62, 0.45]); glowPts.push([4.1, 0.17, 0.62, 1.4]);
    for (const [cx, cz, c] of [[3.6, 0.45, "#e2674f"], [4.6, 0.5, "#2f9fb0"]]) { k.at(cx, 0, cz); k.box("#fff6e6", 0, 0, 0, 0.2, 0.09, 0.13).box("#ffffff", 0, 0.09, 0, 0.22, 0.012, 0.15).glow(1.2).fx(M.shiny).face("#ffd48a", 0, 0.02, 0.067, 0.16, 0.05).glow(0); k.fx(M.stripes, 9).add(G.lean(), c, 0, 0.068, 0.095, 0.2, 0.026, 0.06).fx(); for (const s of [-1, 1]) { k.post("#7a6650", s * 0.06, 0, 0.18, 0.004, 0.075, 4).cone(c, s * 0.06, 0.055, 0.18, 0.045, 0.026, 8).cyl("#ffffff", s * 0.06, 0.025, 0.18, 0.02, 0.004, 8); } k.at(); pools.push([cx, cz + 0.1, 0.32]); }
  }
  const WX = 2.2, WZ = 0.62, WY = 0.52, WR = 0.42, WA = 0.15; // the big wheel
  { const k = town; k.at(WX, 0, WZ, WA); k.box("#c9cfda", 0, 0, 0.02, 0.5, 0.03, 0.2).box("#ffffff", 0, 0.03, 0.02, 0.44, 0.008, 0.16); for (const z of [-0.055, 0.095]) for (const s of [-1, 1]) k.bar("#f4f7fb", [s * 0.2, 0.03, z], [0, WY, z], 0.018); k.add(G.cyl(12), "#e2453f", 0, WY, 0.02, 0.035, 0.18, 0.035, Math.PI / 2); k.box("#ffffff", 0.2, 0.03, 0.12, 0.06, 0.06, 0.05).add(G.hip(0.3), "#e2453f", 0.2, 0.09, 0.12, 0.08, 0.03, 0.07); k.at(); pools.push([WX, WZ + 0.1, 0.5]); }

  /* ---- Kings Park: gums, a memorial, a lookout and a spiral tower ---- */
  { const k = town, y = hill(-3.5, -0.3); k.at(-3.5, y - 0.02, -0.3); k.cyl("#dcd2ba", 0, 0, 0, 0.22, 0.026, 24).cyl("#e9e1cd", 0, 0.026, 0, 0.16, 0.014, 24).box("#f0e9d8", 0, 0.04, 0, 0.12, 0.03, 0.12).add(G.cyl(4, 0.62), "#f6f1e4", 0, 0.27, 0, 0.05, 0.4, 0.05, 0, Math.PI / 4).add(G.cone(4), "#f6f1e4", 0, 0.495, 0, 0.031, 0.05, 0.031, 0, Math.PI / 4); for (let j = 0; j < 5; j++) k.box("#d8483f", -0.04 + j * 0.02, 0.04, 0.075, 0.012, 0.01, 0.012); k.at();
    // lookout over the river
    const lx = -2.72, lz = 0.3, ly = hill(lx, lz) + 0.01, rim = []; k.at(lx, 0, lz); k.cyl("#e9e1cd", 0, ly - 0.09, 0, 0.17, 0.1, 18); for (let j = 0; j < 9; j++) { const a = -0.5 + j / 8 * 2.4, q = [Math.cos(a) * 0.158, ly + 0.05, Math.sin(a) * 0.158]; rim.push(q); k.box("#8a5f3a", q[0], ly + 0.01, q[2], 0.008, 0.042, 0.008); } for (let j = 0; j < 8; j++) k.bar("#8a5f3a", rim[j], rim[j + 1], 0.008); k.post("#3f4a63", 0.09, ly + 0.01, 0.06, 0.005, 0.03, 4).add(G.cyl(6), "#3f4a63", 0.09, ly + 0.048, 0.06, 0.009, 0.035, 0.009, 0.4, 0, -1.2); k.box("#b98a55", -0.04, ly + 0.01, -0.02, 0.07, 0.014, 0.024); k.at();
    // the spiral stair tower
    const tx = -4.2, tz = -0.95, ty = hill(tx, tz); k.at(tx, ty, tz); k.post("#eef1f4", 0, 0, 0, 0.013, 0.46, 6); for (let j = 0; j < 30; j++) { const a = j * 0.42; for (const s of [0, Math.PI]) k.add(G.cube(), s ? "#ffffff" : "#e6ecf0", Math.cos(a + s) * 0.05, 0.012 + j * 0.0145, Math.sin(a + s) * 0.05, 0.075, 0.006, 0.026, 0, -a - s, 0); } k.cyl("#f4f7f9", 0, 0.45, 0, 0.09, 0.014, 14); for (let j = 0; j < 10; j++) { const a = j / 10 * TAU, b = (j + 1) / 10 * TAU; k.bar("#c3cad6", [Math.cos(a) * 0.085, 0.5, Math.sin(a) * 0.085], [Math.cos(b) * 0.085, 0.5, Math.sin(b) * 0.085], 0.005); if (j % 2) k.box("#c3cad6", Math.cos(a) * 0.085, 0.46, Math.sin(a) * 0.085, 0.005, 0.04, 0.005); } k.at();
  }
  /* ---- the beach and the boatshed ---- */
  { const k = town, r = seeded(66); const brolly = (x, z, c1, c2, y) => { k.post("#efe9da", x, y, z, 0.004, 0.09, 4); for (let j = 0; j < 8; j++) { const a = j / 8 * TAU, b = (j + 1) / 8 * TAU, m2 = (a + b) / 2, N = [Math.cos(m2) * 0.5, 0.86, Math.sin(m2) * 0.5]; k.vert([x, y + 0.105, z], N, j % 2 ? c1 : c2, 0, 0); k.vert([x + Math.cos(b) * 0.056, y + 0.078, z + Math.sin(b) * 0.056], N, j % 2 ? c1 : c2, 0, 0); k.vert([x + Math.cos(a) * 0.056, y + 0.078, z + Math.sin(a) * 0.056], N, j % 2 ? c1 : c2, 0, 0); } };
    const T = [["#ff5d5d", "#ffffff"], ["#2f9fe0", "#ffffff"], ["#ffc93c", "#ff7f4a"], ["#8b5cf0", "#ffe9ff"], ["#2fb08c", "#ffffff"]]; for (let j = 0; j < 11; j++) { const x = -4.78 + j * 0.135 + r() * 0.05, z = north(x) - 0.12 - r() * 0.26; if (j !== 5) brolly(x, z, ...T[j % 5], 0); k.box(T[(j + 2) % 5][0], x + 0.05, 0.001, z + 0.03, 0.034, 0.004, 0.075, r()); }
    for (const [x, c, d] of [[-4.62, "#ff6f61", 0.1], [-3.52, "#2fb0d8", -0.1]]) k.add(G.ball(8, 6), c, x, 0.05, north(x) - 0.06, 0.016, 0.062, 0.005, 0, 0, d); // boards stuck in the sand
    const tx = -4.12, tz = north(-4.12) - 0.14; k.at(tx, 0, tz); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.bar("#f4efe2", [a * 0.045, 0, b * 0.045], [a * 0.032, 0.1, b * 0.032], 0.009); k.box("#ffd23f", 0, 0.1, 0, 0.09, 0.012, 0.09).box("#ffffff", 0, 0.112, -0.012, 0.068, 0.05, 0.055).add(G.hip(0.2), "#e2453f", 0, 0.162, -0.012, 0.1, 0.03, 0.09).bar("#f4efe2", [0, 0.1, 0.04], [0, 0, 0.12], 0.02, 0.005); k.at(); // lifesavers' lookout
    for (const x of [-4.35, -3.88]) { const z = north(x) - 0.02; k.post("#ffffff", x, 0, z, 0.0035, 0.13, 4).box("#e2333a", x + 0.022, 0.108, z, 0.042, 0.018, 0.003).box("#ffd23f", x + 0.022, 0.09, z, 0.042, 0.018, 0.003); }
    k.box("#fff6e6", -3.35, 0, 1.08, 0.24, 0.075, 0.12); k.fx(M.tile, 10, 4).add(G.hip(0.4), "#e0704a", -3.35, 0.075, 1.08, 0.29, 0.06, 0.17).fx(); for (let j = 0; j < 5; j++) k.box("#ffffff", -3.45 + j * 0.05, 0, 1.155, 0.01, 0.075, 0.01); // tea rooms
    // the little blue boatshed on its jetty
    const bx = -2.2, bz = north(bx); k.box("#a9825a", bx, -0.012, bz + 0.08, 0.05, 0.014, 0.3); for (const z of [0.02, 0.12, 0.22]) for (const s of [-1, 1]) k.box("#7d5c3c", bx + s * 0.022, -0.13, bz + z, 0.008, 0.13, 0.008); k.box("#a9825a", bx, -0.012, bz + 0.27, 0.22, 0.014, 0.17); for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) k.box("#7d5c3c", bx + a * 0.095, -0.13, bz + 0.2 + b * 0.14, 0.01, 0.13, 0.01); k.fx(M.boards, 1, 7).box("#2f6fd0", bx, 0.002, bz + 0.28, 0.15, 0.085, 0.12).fx().fx(M.iron, 9).add(G.gable(), "#5f8fe0", bx, 0.087, bz + 0.28, 0.15, 0.06, 0.18, 0, Math.PI / 2, 0).fx().box("#ffffff", bx, 0.002, bz + 0.218, 0.04, 0.06, 0.004);
  }
  // plants
  { const r = rand; for (let n = 0, t = 0; n < 60 && t < 600; t++) { const a = r() * TAU, d = Math.sqrt(r()), x = KX - 0.15 + Math.cos(a) * d * 1.4, z = KZ - 0.06 + Math.sin(a) * d * 1.12; if (x < -4.78 || z > 0.92 || z < -1.5 || Math.hypot(x + 3.5, z + 0.3) < 0.33 || Math.hypot(x + 2.72, z - 0.3) < 0.24 || Math.hypot(x + 4.2, z + 0.95) < 0.17 || (x > -3.05 && z < -0.05 && x < -2.2 && r() < 0.8)) continue; let ok = 1; for (const p of PATHS.hill.concat(PATHS.hill2)) if (Math.hypot(p[0] - x, p[1] - z) < 0.13) ok = 0; for (const q of trees) if (q[0] === "gum" && Math.hypot(q[1] - x, q[2] - z) < 0.15) ok = 0; if (!ok) continue; n++; tree("gum", x, z, 0.85 + r() * 0.65, hill(x, z) - 0.01); }
    for (let n = 0; n < 46; n++) { const x = -4.7 + r() * 2.6, z = -1.4 + r() * 2.2; if (Math.hypot(x + 3.5, z + 0.3) > 0.3) tree(n % 3 ? "bush" : "grass", x, z, 0.8 + r() * 0.6, hill(x, z)); }
    for (const [x, z, w, d, c] of [[-2.62, -0.2, 0.3, 0.16, "#ff7fb6"], [-2.9, 0.62, 0.32, 0.1, "#ffdc3f"], [-3.75, 0.52, 0.28, 0.12, "#ffffff"], [-3.12, -0.85, 0.24, 0.14, "#a585f0"], [-2.35, 0.1, 0.16, 0.12, "#ff6a4c"], [-4.35, -0.6, 0.16, 0.22, "#ffc0dc"]]) for (let n = 0; n < 11; n++) { const a = r() * TAU, q = Math.sqrt(r()), px = x + Math.cos(a) * q * w, pz = z + Math.sin(a) * q * d; trees.push(["flowers", px, pz, 0.8 + r() * 0.5, hill(px, pz), c]); }
    for (let k = 0; k < 24; k++) { const a = (k + 0.5) / 24 * TAU; if (k % 2 === 0) trees.push(["flowers", Math.cos(a) * 1.23, DZ + Math.sin(a) * 1.23, 1, 0, ["#ff6f91", "#ffd23f", "#b57bf0", "#ffffff", "#ff8a3d"][k % 5]]); }
    for (let k = 0; k < 90; k++) { const x = (r() * 2 - 1) * 4.7, z = (r() * 2 - 1) * 4.7; if (inRiver(x, z, 0.1) || Math.hypot(x, z - DZ) < 1.5 || x > 1.5 && z < 0.3 || z < -1.5 || Math.hypot(x - MX, z - MZ) < 1.3 || x < -0.7 && z > 3 || Math.hypot(x - SX, z - SZ) < 0.85) continue; tree("grass", x, z, 0.9 + r() * 0.6, hill(x, z)); }
    // river walks: palms on the city side, gums and jacarandas over the water
    for (let x = -1.35; x < 4.8; x += 0.37) { const z = north(x) - 0.06; if (Math.abs(x - 1.62) > 0.2) tree("palm", x, z, 0.85 + r() * 0.35); }
    for (let x = -0.5; x < 4.8; x += 0.34) { const z = south(x) + 0.32; if (Math.abs(x - 1.62) > 0.22 && Math.hypot(x - SX, z - SZ) > 0.75) tree(pick(r, ["round", "gum", "jacaranda", "palm", "gum"]), x, z, 0.8 + r() * 0.35); }
    for (const x of [-4.75, -4.4, -3.95, -3.6, -3.2, -2.9]) tree("pine", x, north(x) - 0.52 - (x < -4.6 ? 0.03 : 0), 0.75 + r() * 0.3); for (const [x, z] of [[-2.05, 1.15], [-2.5, 1.35], [-2.8, 1.25], [-2.0, 0.75], [-1.95, -0.6], [-1.95, -1.0], [-1.98, -1.4]]) tree(pick(r, ["gum", "round"]), x, z, 0.85 + r() * 0.3);
    for (const [x, z] of [[1.05, 3.55], [1.42, 3.6], [0.78, 4.45], [1.45, 4.5], [-0.62, 4.42], [2.0, 4.35], [2.3, 4.45], [4.6, 3.0], [4.65, 2.6], [4.2, 2.75], [3.7, 2.85], [2.3, 3.3], [2.0, 3.7], [4.7, 4.4]]) tree(pick(r, ["round", "gum", "jacaranda"]), x, z, 0.8 + r() * 0.35);
    for (let z = -4.5; z < -1.9; z += 0.62) { tree("round", 1.44, z, 0.62); } for (const x of [2.32, 2.98, 3.98, 4.62]) for (const z of [-1.88, -3.24]) tree("round", x, z - 0.02, 0.55); for (const x of [-0.85, 0.72]) for (const z of [-2.3, -2.75, -3.15]) tree("round", x, z, 0.62); for (const [x, z] of [[-1.35, 0.95], [1.32, 0.98], [-1.3, -1.45], [1.3, -1.4], [-1.5, 0.35], [1.42, 0.3]]) tree("jacaranda", x, z, 0.8);
  }

  /* ---- the city towers: they grow in a boom and shrink in a bust ---- */
  const cbd = new THREE.Group(); city.add(cbd); const cr = seeded(404);
  TW.forEach(([x, z, w, h, d, kind], n) => {
    const k = Kit(), roof = "#b9bec8", s = n + 1, F = 0.056, plant = (px, pz, y) => { k.box("#cdd3dc", px, y, pz, w * 0.3, 0.045, d * 0.24).box("#9aa3b2", px + w * 0.24, y, pz - 0.02, 0.05, 0.03, 0.06); for (const o of [-1, 1]) k.cyl("#7e8797", px + o * w * 0.07, y + 0.045, pz, 0.018, 0.01, 8); };
    const shops = (pw, pd, ph) => { k.at(0, 0, 0); k.ao(0.1).prism("#cfc7b8", rect(pw + 0.04, pd + 0.04), 0, 0.008, { top: "#ded6c6" }); k.fx(M.flats, 1, 1, s).prism("#e9e2d3", rect(pw, pd), 0.008, ph, { bay: 0.062, floor: ph, top: "#c9cdd4" }).fx(); for (let j = -1; j < 2; j++) if ((j + n) % 2) k.fx(M.stripes, 5).add(G.lean(), SHOP[(n + j + 5) % 5], j * pw * 0.32, ph * 0.72, pd / 2 + 0.018, pw * 0.26, 0.02, 0.04).fx(); };
    const lit = (pts, y, hh, c) => k.glow(1.3).prism(c || "#ffd9a0", pts, y, hh, { top: "#ffd9a0" }).glow(0);
    if (kind === "flats" || kind === "flats2") { // homes with balconies
      const c = kind === "flats" ? "#f1e8d8" : "#d9dfe6", P = kind === "flats" ? rect(w * 0.86, d * 0.78) : roundRect(w * 0.86, d * 0.8, 0.09, 3); shops(w, d, 0.075); k.fx(M.flats, 1, 1, s).prism(c, P, 0.083, h - 0.083, { bay: 0.066, floor: 0.066, top: roof }).fx(); const nf = Math.round((h - 0.083) / 0.132), sd = (h - 0.083) / nf;
      for (let j = 1; j < nf; j++) k.prism(j % 3 ? "#ffffff" : kind === "flats" ? "#e2a06f" : "#7fb0c4", kind === "flats" ? rect(w * 0.97, d * 0.9) : roundRect(w * 0.97, d * 0.93, 0.11, 3), 0.083 + j * sd - 0.01, 0.018, { top: "#e4dfd2" }); k.prism("#ffffff", rect(w * 0.9, d * 0.82), h, 0.025, { top: "#8fc76a" }); k.fx(M.shiny).box("#39bfe0", -w * 0.16, h + 0.012, 0, w * 0.3, 0.016, d * 0.3).fx(); k.box("#f4efe4", w * 0.2, h + 0.02, 0, w * 0.26, 0.06, d * 0.4);
    } else if (kind === "crown") { // glass tower with cut-back steps and a lit crown
      shops(w * 1.05, d * 1.05, 0.09); let y = 0.098; [[1, 0.52], [0.84, 0.27], [0.66, 0.15]].forEach(([q, f], j) => { const hh = (h - 0.098) * f; k.fx(M.glass, 1, 1, s).prism("#4f86b4", roundRect(w * q * 0.92, d * q * 0.92, 0.05 * q, 3), y, hh, { bay: 0.05, floor: F, top: roof }).fx(); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box("#e9eef4", a * w * q * 0.44, y, b * d * q * 0.44, 0.022, hh + 0.02, 0.022); y += hh; }); lit(roundRect(w * 0.5, d * 0.5, 0.03, 2), h, 0.05, "#aee3ff"); k.fx(M.shiny).prism("#cfd9e4", roundRect(w * 0.4, d * 0.4, 0.03, 2), h + 0.05, 0.13, { taper: 0.35, top: "#ffffff" }).fx().post("#eef2f8", 0, h + 0.17, 0, 0.009, 0.36, 5, 0.3).glow(-1).ball("#ff4a3a", 0, h + 0.54, 0, 0.013).glow(0);
    } else if (kind === "stone" || kind === "stone2") { // old stone building, punched windows, cornices
      const c = kind === "stone" ? "#d9bd92" : "#c98f6c", q = h > 1.2 ? [[1, 0.55], [0.8, 0.28], [0.58, 0.17]] : [[1, 0.78], [0.76, 0.22]]; let y = 0; q.forEach(([a, f], j) => { const hh = h * f; k.fx(M.punched, 1, 1, s + j).prism(c, rect(w * a * 0.94, d * a * 0.94), y, hh, { bay: 0.052, floor: 0.062 }).fx(); y += hh; k.prism("#f1e4c8", rect(w * a, d * a), y - 0.02, 0.03, { top: "#cbbfa8" }); }); if (h > 1.2) { k.fx(M.iron, 9).add(G.cone(4), "#5c9a8b", 0, h + 0.08, 0, w * 0.36, 0.15, d * 0.36, 0, Math.PI / 4).fx().post("#e8c25a", 0, h + 0.14, 0, 0.007, 0.13, 4); lit(rect(w * 0.44, d * 0.44), h - 0.002, 0.012); } else { k.cyl("#8a6a4a", w * 0.14, h + 0.05, 0, 0.055, 0.075, 10).cone("#6d5138", w * 0.14, h + 0.125, 0, 0.062, 0.04, 10); for (const [a, b] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) k.box("#4c5670", w * 0.14 + a * 0.035, h, b * 0.035, 0.008, 0.055, 0.008); }
    } else if (kind === "sail") { // the tall one: curved front that leans in
      shops(w * 1.05, d * 1.1, 0.1); const f = [], b = [], R = 15, prof = (y, zz) => { const u = y / h; return zz > 0 ? d * (0.47 - 0.26 * u * u) : -d * 0.44; }, lev = 8; for (let j = 0; j < lev; j++) { const y0 = 0.108 + (h - 0.108) * j / lev, y1 = 0.108 + (h - 0.108) * (j + 1) / lev, ring = y => { const o = []; for (let i = 0; i <= R; i++) { const t = i / R * 2 - 1; o.push([-t * w * 0.46 * -1, y, prof(y, 1) - t * t * 0.07]); } return o; }; const A = ring(y0).reverse(), B = ring(y1).reverse(), bay = w * 0.92 / 0.05 / R; k.fx(M.glass, 1, 1, s); const nfl = (h - 0.108) / F; for (let i = 0; i < R; i++) { const p = A[i], q = A[i + 1], p2 = B[i], q2 = B[i + 1], N = [(p[2] - q[2]) * -1, 0.1, 0.06], ln = Math.hypot(...N); N[0] = (q[2] - p[2]) / -(q[0] - p[0]) * -0.9; N[1] = 0.15; N[2] = 1; const l2 = Math.hypot(...N), M2 = N.map(v => v / l2); [[p, i, j], [q, i + 1, j], [p2, i, j + 1], [q, i + 1, j], [q2, i + 1, j + 1], [p2, i, j + 1]].reverse().forEach(([v, a, e]) => k.vert(v, M2, "#3f93a8", a * bay, e * nfl / lev)); }
        const e0 = prof(y0, 1) - 0.07, e1 = prof(y1, 1) - 0.07, bz = -d * 0.44; k.fx(M.ribbon, 1, 1, s); for (const sd of [-1, 1]) { const X = sd * w * 0.46, n0 = [sd, 0, 0], q = [[X, y0, e0], [X, y0, bz], [X, y1, e1], [X, y1, bz]], u = v => (v[2] - bz) / 0.05, wv = v => (v[1] - 0.108) / F; (sd > 0 ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]).forEach(i => k.vert(q[i], n0, "#dfe6ec", u(q[i]), wv(q[i]))); } }
      const X = w * 0.46, bz = -d * 0.44; k.fx(M.ribbon, 1, 1, s); [[X, 0.108], [-X, 0.108], [X, h], [-X, 0.108], [-X, h], [X, h]].forEach(v => k.vert([v[0], v[1], bz], [0, 0, -1], "#dfe6ec", v[0] / 0.05, (v[1] - 0.108) / F)); k.fx(); k.box("#c9d0da", 0, h - 0.004, (prof(h, 1) + bz) / 2 - 0.03, w * 0.92, 0.012, prof(h, 1) - bz - 0.05).box("#eef2f8", 0, h, bz + 0.03, w * 0.92, 0.12, 0.03); k.glow(1.4).box("#9fe6ff", 0, h + 0.112, bz + 0.03, w * 0.92, 0.012, 0.034).glow(0); k.post("#eef2f8", w * 0.3, h + 0.1, bz + 0.03, 0.008, 0.34, 5, 0.3).glow(-1).ball("#ff4a3a", w * 0.3, h + 0.45, bz + 0.03, 0.013).glow(0);
    } else if (kind === "round" || kind === "round2") { // round tower with a helipad
      shops(w, d, 0.08); const P = ellipse(w * 0.46, d * 0.46, 20); k.fx(M.ribbon, 1, 1, s).prism(kind === "round" ? "#eef0f2" : "#d8b48a", P, 0.088, h - 0.088, { bay: 0.05, floor: F, top: roof }).fx(); k.prism("#ffffff", scalePts(P, 1.05), h - 0.01, 0.03, { top: "#8b93a1" }); if (kind === "round") { k.post("#aab3c1", 0, h + 0.02, 0, 0.06, 0.05, 8).cyl("#57607a", 0, h + 0.07, 0, 0.17, 0.012, 20).cyl("#ffd23f", 0, h + 0.082, 0, 0.13, 0.001, 20).cyl("#57607a", 0, h + 0.083, 0, 0.118, 0.001, 20); for (const o of [-1, 1]) k.box("#ffffff", o * 0.036, h + 0.084, 0, 0.014, 0.002, 0.1); k.box("#ffffff", 0, h + 0.084, 0, 0.06, 0.002, 0.014); for (let j = 0; j < 6; j++) { const a = j / 6 * TAU; k.glow(-0.8).box("#8dff9a", Math.cos(a) * 0.165, h + 0.082, Math.sin(a) * 0.165, 0.009, 0.006, 0.009).glow(0); } } else { k.fx(M.shiny).add(G.dome(18, 5), "#7fc4b4", 0, h + 0.02, 0, w * 0.4, 0.12, d * 0.4).fx(); lit(scalePts(P, 0.98), h + 0.018, 0.012); }
    } else if (kind === "fins" || kind === "fins2") { // glass with upright fins
      const c = kind === "fins" ? "#2c4a74" : "#5a8f86", W = w * 0.9, D = d * 0.9; shops(w, d, 0.085); k.fx(M.glass, 1, 1, s).prism(c, rect(W, D), 0.093, h - 0.093, { bay: 0.045, floor: F, top: roof }).fx(); const nx = 7; for (let j = 0; j < nx; j++) { const u = (j / (nx - 1) - 0.5); for (const o of [-1, 1]) { k.box("#f0e6d2", u * W, 0.093, o * (D / 2 + 0.008), 0.01, h - 0.05, 0.022).box("#f0e6d2", o * (W / 2 + 0.008), 0.093, u * D, 0.022, h - 0.05, 0.01); } } k.prism("#f0e6d2", rect(W + 0.04, D + 0.04), h * 0.62, 0.02, {}); plant(0, 0, h); if (h > 1.4) { k.post("#eef2f8", -w * 0.2, h, d * 0.15, 0.008, 0.3, 5, 0.4).glow(-1).ball("#ff4a3a", -w * 0.2, h + 0.31, d * 0.15, 0.012).glow(0); lit(rect(W * 0.98, D * 0.98), h - 0.03, 0.02, "#ffcf87"); }
    } else if (kind === "glass" || kind === "glass2") { // two slabs sliding past each other
      const c = kind === "glass" ? "#7db3cc" : "#c08a5c"; shops(w, d, 0.08); k.at(-w * 0.12, 0, -d * 0.12).fx(M.glass, 1, 1, s).prism(c, roundRect(w * 0.6, d * 0.62, 0.05, 3), 0.088, h - 0.088, { bay: 0.05, floor: F, top: roof }); k.at(w * 0.14, 0, d * 0.1).fx(M.ribbon, 1, 1, s + 3).prism("#f2eee4", rect(w * 0.54, d * 0.6), 0.088, h * 0.76, { bay: 0.05, floor: F, top: "#8fc76a" }).fx(); k.ao(0.5).fx(M.leaf).add(G.blob(0, 3), "#4f9a45", 0.04, 0.115 + h * 0.76, 0.05, 0.05).add(G.blob(0, 4), "#69b155", -0.03, 0.11 + h * 0.76, 0.07, 0.04).fx().ao(0.1); k.at(-w * 0.12, 0, -d * 0.12); plant(0, 0, h); k.at();
    } else { // low blocks: shops, flats over them, gardens on top
      const c = kind === "low" ? "#c96f52" : kind === "low2" ? "#e8dcc2" : "#8fa6b8"; k.ao(0.1).prism("#cfc7b8", rect(w + 0.04, d + 0.02), 0, 0.008, { top: "#ded6c6" }); k.fx(M.flats, 1, 1, s).prism("#f2ebdc", rect(w, d), 0.008, 0.085, { bay: 0.075, floor: 0.085 }).fx(); k.fx(M.stripes, 7).add(G.lean(), SHOP[n % 5], 0, 0.07, d / 2 + 0.022, w * 0.94, 0.022, 0.046).fx(); k.fx(kind === "low" ? M.punched : M.ribbon, 1, 1, s).prism(c, rect(w * 0.97, d * 0.97), 0.093, h - 0.093, { bay: 0.062, floor: 0.066, top: "#8fc76a" }).fx(); k.prism("#ffffff", rect(w, d), h - 0.012, 0.02, {}); k.box("#cdd3dc", -w * 0.2, h, 0, 0.1, 0.05, 0.12); k.fx(M.shiny); for (let j = 0; j < 3; j++) k.box("#2f4a78", w * 0.2, h + 0.012, -0.1 + j * 0.09, 0.16, 0.006, 0.06, 0, 0.35); k.fx();
    }
    const grp = k.mesh(); grp.position.set(x, 0, z); grp.userData = { h, lag: 0.6 + cr() * 0.8 }; cbd.add(grp); if (n < 12) pools.push([x, z + d / 2 + 0.08, 0.36]);
  });
  // cranes come out when prices are rising
  const cranes = [[3.18, -1.95, 1.5], [1.8, -2.62, 1.15], [4.72, -1.5, 1.1]].map(([x, z, h]) => {
    const g = new THREE.Group(), k = Kit(), y = "#f0a92b"; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(y, a * 0.022, 0, b * 0.022, 0.009, h, 0.009); for (let j = 0; j < h / 0.09; j++) { const u = j * 0.09, s = j % 2 ? 1 : -1; k.bar(y, [-0.022 * s, u, 0.022], [0.022 * s, u + 0.09, 0.022], 0.005).bar(y, [0.022, u, -0.022 * s], [0.022, u + 0.09, 0.022 * s], 0.005); } k.box("#8b909b", 0, 0, 0, 0.12, 0.03, 0.12); g.add(k.mesh());
    const j = Kit(); j.box("#eef1f6", 0.035, -0.05, 0.03, 0.05, 0.05, 0.045).bar(y, [-0.24, 0.0, 0], [0.78, 0.0, 0], 0.014, 0.03).bar(y, [-0.02, 0.05, 0], [0.76, 0.03, 0], 0.007); for (let i = 0; i < 10; i++) j.bar(y, [i * 0.076, 0.0, 0], [i * 0.076 + 0.038, 0.045, 0], 0.005).bar(y, [i * 0.076 + 0.038, 0.045, 0], [i * 0.076 + 0.076, 0.0, 0], 0.005); j.box(y, 0, 0, 0, 0.03, 0.16, 0.03).bar("#59627a", [0, 0.155, 0], [0.55, 0.035, 0], 0.004).bar("#59627a", [0, 0.155, 0], [-0.22, 0.01, 0], 0.004).box("#59627a", -0.2, -0.07, 0, 0.09, 0.08, 0.07).box("#333333", 0.6, -0.42, 0, 0.005, 0.42, 0.005).box("#c96a3b", 0.6, -0.48, 0, 0.14, 0.05, 0.07).glow(-1).ball("#ff4a3a", 0, 0.17, 0, 0.012).glow(0);
    const jib = j.mesh(); jib.position.y = h; g.add(jib); g.position.set(x, 0, z); g.scale.setScalar(0.001); city.add(g); return { g, jib, k: 0 };
  });

  /* ---- things that stand on the special squares ---- */
  const stand = (i, u, v, f) => { const p = spotIn(i, u, v); town.at(p.x, 0, p.z, -rectOf(i).rot); f(town, p); town.at(); };
  for (const i of BT.GROUP_SQ.station) stand(i, 0, 0.03, k => { // platform, curved roof, seats, clock
    k.box("#c9ced9", 0, 0, 0, 1.04, 0.045, 0.2).box("#ffd23f", 0, 0.045, -0.085, 1.04, 0.002, 0.014).box("#a9635a", 0, 0.045, 0.03, 0.5, 0.003, 0.1); for (const x of [-0.4, -0.13, 0.13, 0.4]) { k.box("#e8ecf4", x, 0.045, 0.02, 0.018, 0.19, 0.018).bar("#e8ecf4", [x, 0.17, 0.02], [x, 0.232, -0.07], 0.009).bar("#e8ecf4", [x, 0.17, 0.02], [x, 0.232, 0.1], 0.009); }
    const A = [], B = [], E = []; for (let j = 0; j <= 6; j++) { const t = j / 6, z = -0.125 + t * 0.26, y = 0.235 + Math.sin(t * Math.PI) * 0.035; A.push([-0.5, y, z]); B.push([0.5, y, z]); } k.fx(M.iron, 1).skin("#d6503f", A, B, { open: 1, flip: 1, u: 2 }).fx().skin("#f2e4dc", A, B, { open: 1 }); k.box("#ffffff", 0, 0.228, -0.125, 1.0, 0.014, 0.006).box("#ffffff", 0, 0.228, 0.135, 1.0, 0.014, 0.006);
    k.glow(1.5).box("#fff0bf", 0, 0.222, 0.02, 0.7, 0.008, 0.03).glow(0); for (const x of [-0.27, 0.27]) k.box("#8a5f3a", x, 0.066, 0.02, 0.14, 0.008, 0.035).box("#8a5f3a", x, 0.075, 0.037, 0.14, 0.03, 0.006).box("#4b5468", x, 0.045, 0.02, 0.12, 0.022, 0.01); k.box("#2f5fb0", 0, 0.135, 0.02, 0.16, 0.036, 0.008).box("#ffffff", 0, 0.149, 0.0245, 0.12, 0.008, 0.002); k.add(G.cyl(12), "#ffffff", 0.45, 0.2, 0.055, 0.022, 0.012, 0.022, Math.PI / 2);
  });
  stand(12, 0, 0.06, k => { const ring = (x, r, y) => ellipse(r, r, 16).map(p => [x + p[0], y, p[1]]); for (const x of [-0.29, 0.02]) { const R = [[0.14, 0], [0.118, 0.1], [0.096, 0.2], [0.09, 0.28], [0.098, 0.35]]; for (let j = 0; j < 4; j++) k.skin(j === 3 ? "#ee6b5b" : "#e4e7ee", ring(x, R[j][0], R[j][1]), ring(x, R[j + 1][0], R[j + 1][1]), {}); k.skin("#59627a", ring(x, 0.09, 0.3), ring(x, 0.098, 0.35), { flip: 1 }); } k.fx(M.ribbon).prism("#aab4c8", rect(0.3, 0.17).map(p => [p[0] + 0.36, p[1] + 0.02]), 0, 0.15, { bay: 0.05, floor: 0.075, top: "#c9cfda" }).fx(); k.cyl("#dfe3ec", 0.45, 0.15, 0, 0.022, 0.25, 8).cyl("#ee6b5b", 0.45, 0.36, 0, 0.0225, 0.03, 8); for (const x of [-0.4, 0.2]) { k.bar("#7a8398", [x, 0, 0.17], [x + 0.03, 0.24, 0.17], 0.006).bar("#7a8398", [x + 0.06, 0, 0.17], [x + 0.03, 0.24, 0.17], 0.006).box("#7a8398", x + 0.03, 0.2, 0.17, 0.11, 0.006, 0.006); } k.bar("#3a4052", [-0.42, 0.205, 0.17], [0.28, 0.205, 0.17], 0.003).glow(-1).box("#ff4a3a", 0.45, 0.4, 0, 0.012, 0.012, 0.012).glow(0); });
  stand(28, 0, 0.07, k => { for (let j = 0; j < 6; j++) { const a = j / 6 * TAU, b = (j + 2) / 6 * TAU, c = Math.cos(a), s = Math.sin(a); k.bar("#7a8398", [c * 0.19, 0, s * 0.19], [c * 0.15, 0.27, s * 0.15], 0.016).bar("#9aa3b5", [c * 0.185, 0.03, s * 0.185], [Math.cos(b - 1.05) * 0.158, 0.22, Math.sin(b - 1.05) * 0.158], 0.006); } k.cyl("#59627a", 0, 0.262, 0, 0.215, 0.012, 18); k.fx(M.shiny).cyl("#4aa8dc", 0, 0.274, 0, 0.195, 0.18, 18).fx().skin("#e8f3fa", ellipse(0.1965, 0.1965, 18).map(p => [p[0], 0.34, p[1]]), ellipse(0.1965, 0.1965, 18).map(p => [p[0], 0.39, p[1]]), {}); k.fx(M.iron, 18).add(G.cone(18), "#2f6f9e", 0, 0.504, 0, 0.225, 0.1, 0.225).fx().ball("#ffffff", 0, 0.56, 0, 0.016).post("#7a8398", 0, 0, 0, 0.025, 0.27, 6); k.fx(M.shiny).box("#39bfe0", 0.42, 0.004, 0.02, 0.2, 0.012, 0.18).fx().box("#cfd6e2", 0.42, 0, 0.02, 0.23, 0.01, 0.21); });
  stand(20, -0.75, 0.1, k => { k.cyl("#f3e2ae", 0.04, 0, 0.08, 0.47, 0.006, 24); k.post("#efe6d6", 0, 0, 0, 0.018, 0.56, 6); for (let j = 0; j < 10; j++) { const a = j / 10 * TAU, b = (j + 1) / 10 * TAU, m2 = (a + b) / 2, N = [Math.cos(m2) * 0.42, 0.9, Math.sin(m2) * 0.42], c = j % 2 ? "#ffffff" : "#ff6f61", y = 0.52; const p = [0, y + 0.13, 0], q = [Math.cos(b) * 0.36, y, Math.sin(b) * 0.36], q2 = [Math.cos(a) * 0.36, y, Math.sin(a) * 0.36], f = (t, h) => [t[0], t[1] - h, t[2]]; [p, q, q2].forEach(t => k.vert(t, N, c, 0, 0)); [q2, q, f(q2, 0.035), q, f(q, 0.035), f(q2, 0.035)].reverse().forEach(t => k.vert(t, [Math.cos(m2), 0, Math.sin(m2)], c, 0, 0)); } k.ball("#ffffff", 0, 0.66, 0, 0.018);
    k.fx(M.stripes, 6).box("#4ac0d8", 0.35, 0.006, 0.12, 0.2, 0.008, 0.42).fx(); k.ball("#ffd23f", -0.3, 0.07, 0.2, 0.066, 0.066, 0.066).add(G.tor(0.12, 5, 14), "#ff6f61", -0.3, 0.07, 0.2, 0.062, 0.062, 0.062, 0.5, 0.6); k.add(G.cyl(10, 1.25), "#ff5d8f", 0.1, 0.045, 0.36, 0.045, 0.075, 0.045).add(G.tor(0.08, 4, 10, Math.PI), "#ffffff", 0.1, 0.085, 0.36, 0.05); k.cone("#e6cd8a", -0.14, 0.004, 0.4, 0.07, 0.09, 8).cone("#e6cd8a", -0.24, 0.004, 0.36, 0.05, 0.065, 8).box("#e2333a", -0.13, 0.1, 0.4, 0.024, 0.016, 0.002); });
  stand(30, -0.7, 0.12, k => { const P = (z, o) => [[-0.31, 0.06], [-0.31, 0.15], [-0.2, 0.165], [-0.14, 0.255], [0.1, 0.255], [0.18, 0.165], [0.31, 0.145], [0.31, 0.06]].map(p => [p[0], p[1], z]); k.fx(M.shiny); const a = P(0.13), b = P(-0.13); for (let j = 0; j < 7; j++) k.skin(j === 2 || j === 4 ? "#33507c" : "#f7f9fc", [a[j], a[j + 1]], [b[j], b[j + 1]], { open: 1, flip: 1 }); const c = [0, 0.15, 0]; for (const s of [-1, 1]) { const e = P(s * 0.13); for (let j = 0; j < 8; j++) { const q = [e[j], e[(j + 1) % 8], [0, 0.13, s * 0.13]]; (s > 0 ? [q[0], q[2], q[1]] : q).forEach(v => k.vert(v, [0, 0, s], "#f7f9fc", 0, 0)); } k.face("#33507c", -0.06, 0.175, s * 0.1315, 0.12, 0.062, s > 0 ? 0 : Math.PI).face("#33507c", 0.07, 0.175, s * 0.1315, 0.09, 0.062, s > 0 ? 0 : Math.PI).face("#2f55c9", 0, 0.095, s * 0.1315, 0.6, 0.042, s > 0 ? 0 : Math.PI).face("#ffc93c", 0, 0.086, s * 0.132, 0.6, 0.009, s > 0 ? 0 : Math.PI); }
    for (const x of [-0.19, 0.19]) for (const z of [-0.125, 0.125]) k.add(G.cyl(14), "#20242f", x, 0.055, z, 0.056, 0.036, 0.056, Math.PI / 2, 0, 0).add(G.cyl(10), "#dfe5ee", x, 0.055, z * 1.12, 0.028, 0.02, 0.028, Math.PI / 2 * Math.sign(z), 0, 0); k.glow(1.4); for (const z of [-0.09, 0.09]) k.ball("#fff4c8", 0.31, 0.115, z, 0.012, 0.018, 0.022).box("#ff4a3a", -0.314, 0.11, z, 0.008, 0.024, 0.04); k.glow(0).fx().box("#2a2f3d", 0, 0.05, 0, 0.63, 0.03, 0.25).box("#cfd5df", -0.02, 0.255, 0, 0.06, 0.012, 0.2); });
  // the Lock-up: an open cage
  { const r = rectOf(10), cx = r.x0 + C * 0.66, cz = r.z0 + C * 0.34, a = 0.64, k = town; for (let j = 0; j <= 8; j++) for (const [x, z] of [[cx - a + j * a / 4, cz - a], [cx + a, cz - a + j * a / 4]]) k.post(j % 8 ? "#5a6684" : "#39425c", x, 0, z, j % 8 ? 0.014 : 0.03, 0.62, 7); for (const y of [0.02, 0.3, 0.6]) k.box("#39425c", cx, y, cz - a, 2 * a + 0.05, 0.035, 0.045).box("#39425c", cx + a, y, cz, 0.045, 0.035, 2 * a + 0.05); k.box("#8a5f3a", cx + 0.38, 0.09, cz - a + 0.13, 0.42, 0.025, 0.15); for (const o of [-0.17, 0.17]) k.box("#5d3f27", cx + 0.38 + o, 0, cz - a + 0.13, 0.025, 0.09, 0.13); k.fx(M.shiny).box("#ffc93c", cx + a, 0.27, cz + 0.3, 0.06, 0.09, 0.08).fx(); }

  const townMesh = town.mesh(); city.add(townMesh);
  // lamps glow at night, and light up the ground around them
  const gp = new THREE.BufferGeometry(); gp.setAttribute("position", new THREE.Float32BufferAttribute(glowPts.flatMap(p => p.slice(0, 3)), 3));
  const glowMat = new THREE.PointsMaterial({ map: GLOW, size: 0.34, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: lin("#ffc46b"), opacity: 0 }); city.add(new THREE.Points(gp, glowMat));
  { const g = poolTex.image.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, 512, 512); g.scale(512 / (2 * IN), 512 / (2 * IN)); g.translate(IN, IN); g.globalCompositeOperation = "lighter"; for (const [x, z, r, c] of pools) { const k = new THREE.Color(c || "#ffb45c"), rgb = Math.round(k.r * 255) + "," + Math.round(k.g * 255) + "," + Math.round(k.b * 255), q = g.createRadialGradient(x, z, 0, x, z, r); q.addColorStop(0, "rgba(" + rgb + ",.8)"); q.addColorStop(0.35, "rgba(" + rgb + ",.36)"); q.addColorStop(1, "rgba(" + rgb + ",0)"); g.fillStyle = q; g.fillRect(x - r, z - r, 2 * r, 2 * r); } poolTex.needsUpdate = true; }

  /* ---- stamping one model many times ---- */
  const mm = new THREE.Matrix4(), mq = new THREE.Quaternion(), me = new THREE.Euler(), mp = V(0, 0, 0), ms = V(1, 1, 1);
  function stamp(geom, max, o) {
    o = o || {}; const m = new THREE.InstancedMesh(geom, o.mat || TOWN, max); m.frustumCulled = false; m.castShadow = o.shadow !== false; m.receiveShadow = true;
    for (let i = 0; i < max; i++) m.setColorAt(i, lin("#ffffff")); if (o.count != null) m.count = o.count; // always with colours: this three.js picks the shader once per material
    m.put = (i, x, y, z, ry, sx, sy, sz, rx, rz) => { me.set(rx || 0, ry || 0, rz || 0, "YXZ"); mq.setFromEuler(me); sx = sx == null ? 1 : sx; mm.compose(mp.set(x, y, z), mq, ms.set(sx, sy == null ? sx : sy, sz == null ? sx : sz)); m.setMatrixAt(i, mm); m.instanceMatrix.needsUpdate = true; };
    m.tint = (i, c) => { m.setColorAt(i, c.isColor ? c : lin(c)); m.instanceColor.needsUpdate = true; };
    (o.parent || city).add(m); return m;
  }
  const plants = {}; { const by = {}; trees.forEach(t => (by[t[0]] = by[t[0]] || []).push(t)); const r = seeded(17); for (const kind in by) { const k = Kit(); TREES[kind](k); const m = plants[kind] = stamp(k.geometry(), by[kind].length, { shadow: kind !== "grass" && kind !== "flowers" }); by[kind].forEach(([, x, z, s, y, c], i) => { m.put(i, x, y, z, r() * TAU, s, s * (0.9 + r() * 0.25), s); if (c) m.tint(i, c); }); } }

  /* ---- things that move ---- */
  // the train: rounded cabs at both ends
  const car = end => {
    const k = Kit(), Nn = 14, prof = t => { const a = t / Nn * TAU + Math.PI / Nn, c = Math.cos(a), s = Math.sin(a), p = 0.55; return [Math.sign(c) * Math.pow(Math.abs(c), p) * 0.1, Math.sign(s) * Math.pow(Math.abs(s), p) * 0.098]; };
    const cut = end ? [[-0.315, 0.35, -0.045], [-0.305, 0.62, -0.03], [-0.275, 0.84, -0.014], [-0.225, 0.96, -0.004], [-0.16, 1, 0], [0.3, 1, 0]] : [[-0.3, 1, 0], [0.3, 1, 0]], rings = cut.map(([x, q, dy]) => Array.from({ length: Nn }, (_, i) => { const p = prof(i); return [x, 0.15 + dy + p[1] * q, p[0] * (0.4 + 0.6 * q)]; }));
    k.ao(0).fx(M.shiny); for (let j = 0; j < rings.length - 1; j++) k.skin(i => { const y = rings[rings.length - 1][i][1]; return end && j < 2 && y > 0.13 ? "#22304e" : y < 0.085 ? "#5a6274" : y < 0.125 ? "#2f9e57" : y > 0.235 ? "#dfe5ec" : "#f6f8fb"; }, rings[j], rings[j + 1], {}); if (end) k.fx().ball("#22304e", -0.306, 0.116, 0, 0.014, 0.035, 0.036);
    for (const x of end ? [0.3] : [-0.3, 0.3]) k.box("#2a2f3d", x, 0.07, 0, 0.012, 0.15, 0.13); k.fx(M.shiny); for (const s of [-1, 1]) { const ry = s > 0 ? 0 : Math.PI, z = s * 0.1015; for (let j = end ? -1 : -2; j <= 2; j++) k.glow(1.2).face(j % 2 ? "#4d6684" : "#6f8fae", j * 0.115, 0.15, z, 0.09, 0.052, ry).glow(0); for (const x of [-0.0575, 0.1725]) k.face("#ffc93c", x * (end ? 1 : -1) + (end ? 0 : 0.115), 0.082, z + s * 0.0006, 0.05, 0.13, ry).glow(1.1).face("#4d6684", x * (end ? 1 : -1) + (end ? 0 : 0.115), 0.15, z + s * 0.0012, 0.036, 0.046, ry).glow(0); if (end) k.glow(1.2).face("#4d6684", -0.17, 0.15, z, 0.07, 0.052, ry).glow(1.8).ball("#fff6d8", -0.298, 0.095, s * 0.036, 0.01, 0.012, 0.014).glow(0); }
    k.fx().ao(0.2).box("#aeb7c4", 0.05, 0.245, 0, 0.3, 0.018, 0.11); for (const x of [-0.17, 0.17]) { k.box("#2a2f3d", x, 0.02, 0, 0.14, 0.03, 0.15); for (const w of [-0.04, 0.04]) for (const s of [-1, 1]) k.add(G.cyl(8), "#454c5e", x + w, 0.026, s * 0.08, 0.022, 0.014, 0.022, Math.PI / 2); }
    if (!end) { k.bar("#39425c", [0.0, 0.26, 0], [0.07, 0.32, 0], 0.006).bar("#39425c", [0.07, 0.32, 0], [0.01, 0.378, 0], 0.006).box("#39425c", 0.01, 0.376, 0, 0.012, 0.006, 0.13); } return k;
  };
  const train = [car(1), car(0), car(0), car(1)].map((k, i) => { const o = new THREE.Group(), m = k.mesh(); if (i === 3) m.rotation.y = Math.PI; o.add(m); city.add(o); return o; });
  let trainD = 1, trainV = 0, trainStop = 0; const HOP = ST + ARC, STOPAT = ST / 2 + 0.96;
  // boats
  const hullOf = (k, c, L, W, H2, deck) => { const N = 9, row = (y, w, o) => { const a = []; for (let j = 0; j < N; j++) { const t = j / (N - 1), b = t < 0.55 ? Math.pow(Math.sin(t / 0.55 * Math.PI / 2), 0.8) : 1 - (t - 0.55) * 0.35; a.push([L - t * 2 * L + (t < 0.2 ? o : 0), y, b * w * W + 0.001]); } for (let j = N - 1; j >= 0; j--) a.push([a[j][0], y, -a[j][2]]); return a; }; const a = row(-0.02, 0.7, 0), b = row(H2, 1, L * 0.1); k.ao(0).fx(M.shiny).skin(c, a, b, {}).fx(); const n = [0, 1, 0]; for (let j = 0; j < N - 1; j++) for (const v of [b[j], b[2 * N - 1 - j], b[j + 1], b[2 * N - 1 - j], b[2 * N - 2 - j], b[j + 1]]) k.vert([v[0], H2 - 0.004, v[2]], n, deck || "#e9d3a6", 0, 0); k.ao(0.2); };
  const sail = (k, c, pts) => { const N = [0, 0, 1], n2 = [0, 0, -1], [a, b, d] = pts, mid = [(a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, 0.022]; k.fx(M.leaf * 0); for (const [p, q] of [[a, b], [b, d], [d, a]]) { const u = V(q[0] - p[0], q[1] - p[1], (q[2] || 0) - (p[2] || 0)), w = V(mid[0] - p[0], mid[1] - p[1], mid[2] - (p[2] || 0)).cross(u).multiplyScalar(-1).normalize(), s = w.z < 0 ? -1 : 1, T = s > 0 ? [p, q, mid] : [q, p, mid], nn = [w.x * s, w.y * s, w.z * s]; T.forEach(v => k.vert([v[0], v[1], v[2] || 0], nn, c, 0, 0)); T.slice().reverse().forEach(v => k.vert([v[0], v[1], v[2] || 0], nn.map(x => -x), c, 0, 0)); } };
  const mkBoat = (f, x, v, o) => { const k = Kit(); f(k); const m = k.mesh(); city.add(m); return { m, x, v, o }; };
  const yacht = (k, c, s1, s2) => { hullOf(k, c, 0.17, 0.05, 0.04); k.box("#ffffff", 0.02, 0.036, 0, 0.09, 0.022, 0.05).fx(M.shiny).box("#33507c", 0.03, 0.043, 0, 0.074, 0.009, 0.052).fx(); k.post("#d9dee6", 0.03, 0.04, 0, 0.0045, 0.42, 5, 0.6).bar("#d9dee6", [0.03, 0.085, 0], [-0.13, 0.085, 0.012], 0.006); sail(k, s1, [[0.024, 0.095, 0], [-0.125, 0.095, 0.012], [0.026, 0.44, 0]]); sail(k, s2, [[0.17, 0.05, 0], [0.04, 0.07, 0.03], [0.036, 0.36, 0]]); k.ball("#e2674f", -0.09, 0.062, 0.015, 0.012, 0.018, 0.012).ball("#f0c39a", -0.09, 0.086, 0.015, 0.009); };
  const boats = [
    mkBoat(k => { hullOf(k, "#2f8f5b", 0.27, 0.085, 0.05, "#d9b98c"); k.box("#fff8e6", -0.02, 0.046, 0, 0.36, 0.075, 0.12); k.fx(M.shiny); for (const s of [-1, 1]) for (let j = 0; j < 6; j++) k.glow(1.2).face("#5f7f9c", -0.17 + j * 0.06, 0.068, s * 0.0615, 0.042, 0.034, s > 0 ? 0 : Math.PI).glow(0); k.fx().box("#2f8f5b", -0.02, 0.121, 0, 0.4, 0.01, 0.15).box("#fff8e6", 0.09, 0.131, 0, 0.08, 0.05, 0.08).fx(M.shiny).box("#33507c", 0.092, 0.148, 0, 0.081, 0.02, 0.082).fx().box("#2f8f5b", 0.09, 0.181, 0, 0.1, 0.007, 0.1).cyl("#ffc93c", -0.06, 0.13, 0, 0.022, 0.055, 9); for (let j = 0; j < 7; j++) for (const s of [-1, 1]) k.box("#ffffff", -0.2 + j * 0.04, 0.131, s * 0.07, 0.004, 0.022, 0.004); for (const s of [-1, 1]) k.box("#ffffff", -0.08, 0.151, s * 0.07, 0.25, 0.004, 0.004); k.glow(1.5).ball("#ff5a4a", 0.09, 0.195, 0, 0.007).glow(0); }, -0.6, 0.3, 0.1),
    mkBoat(k => yacht(k, "#ffffff", "#ff8a3d", "#ffd9b0"), 0.9, 0.12, -0.24), mkBoat(k => yacht(k, "#2f5fc4", "#ffffff", "#ff6f6f"), 3.1, -0.1, 0.26),
    mkBoat(k => { hullOf(k, "#ffffff", 0.14, 0.05, 0.035); k.fx(M.shiny).box("#2b4fd8", 0, 0.012, 0.0, 0.2, 0.008, 0.099).box("#8fc4ea", 0.03, 0.033, 0, 0.03, 0.026, 0.07, 0, 0, 0.4).fx().box("#e2453f", -0.05, 0.032, 0.018, 0.03, 0.014, 0.024).box("#e2453f", -0.05, 0.032, -0.018, 0.03, 0.014, 0.024).ball("#f0c39a", -0.01, 0.075, 0, 0.012).ball("#ffc93c", -0.01, 0.054, 0, 0.014, 0.018, 0.014).box("#2a2f3d", -0.142, 0.015, 0, 0.02, 0.04, 0.02); }, 4.4, -0.55, -0.02)];
  const swanK = Kit(); swanK.ao(0.3).ball("#1d1f28", 0, 0.026, 0, 0.055, 0.03, 0.034).add(G.blob(0, 2), "#2f3240", -0.018, 0.044, 0, 0.04, 0.02, 0.032).cone("#f2f2f2", -0.058, 0.03, 0, 0.012, 0.022, 5).bar("#1d1f28", [0.044, 0.03, 0], [0.066, 0.072, 0], 0.014).bar("#1d1f28", [0.066, 0.068, 0], [0.056, 0.112, 0], 0.011).ball("#1d1f28", 0.063, 0.118, 0, 0.014, 0.011, 0.01).add(G.cone(5), "#e2333a", 0.084, 0.114, 0, 0.007, 0.022, 0.006, 0, 0, -Math.PI / 2);
  const swans = stamp(swanK.geometry(), 5, {}), dolphinK = Kit(); { const k = dolphinK; k.fx(M.shiny); for (let j = 0; j < 6; j++) { const u = j / 5 * 2 - 1, r = [0.012, 0.03, 0.038, 0.034, 0.02, 0.008][j]; k.ball("#6f8aa6", u * 0.09, -u * u * 0.03, 0, 0.026, r, r * 0.9); } k.add(G.cone(3), "#5d7892", 0.0, 0.05, 0, 0.022, 0.045, 0.006, 0, 0, 0.5).box("#5d7892", -0.115, -0.045, 0, 0.03, 0.007, 0.07).ball("#7f9ab4", 0.11, -0.035, 0, 0.022, 0.009, 0.01); }
  const dolphins = stamp(dolphinK.geometry(), 3, {}); let dolT = 6, dolX = 0;
  // cars: hatchback, ute and van shapes, painted different colours
  const carK = kind => {
    const k = Kit(), S2 = [[[-.075, .014], [-.075, .036], [-.062, .04], [-.044, .062], [.012, .062], [.034, .04], [.072, .034], [.075, .014]], [[-.085, .014], [-.085, .038], [-.02, .038], [-.02, .064], [.024, .064], [.04, .042], [.08, .036], [.083, .014]], [[-.085, .014], [-.085, .076], [-.07, .08], [.04, .08], [.062, .046], [.08, .04], [.083, .014]]][kind], W = 0.032; k.ao(0.1);
    for (let j = 0; j < S2.length - 1; j++) { const p = S2[j], q = S2[j + 1], steep = Math.abs(q[1] - p[1]) > 0.012 && j > 0 && j < S2.length - 2 && p[1] > 0.03 && q[1] > 0.03; const w = p[1] > 0.05 || q[1] > 0.05 ? W * 0.9 : W; k.fx(steep ? M.shiny : M.tint).skin(steep ? "#22304a" : "#ffffff", [[p[0], p[1], w], [q[0], q[1], w]], [[p[0], p[1], -w], [q[0], q[1], -w]], { open: 1, flip: 1 }); }
    k.fx(M.tint); for (const s of [-1, 1]) { const mid = [0, 0.03, s * W]; for (let j = 0; j < S2.length; j++) { const a = S2[j], b = S2[(j + 1) % S2.length], za = s * (a[1] > 0.05 ? W * 0.9 : W), zb = s * (b[1] > 0.05 ? W * 0.9 : W), T = [[a[0], a[1], za], [b[0], b[1], zb], mid]; (s > 0 ? [T[0], T[2], T[1]] : T).forEach(v => k.vert(v, [0, 0.1, s], "#f2f2f2", 0, 0)); } }
    k.fx(M.shiny); const gx = kind === 1 ? [[0.004, 0.036]] : kind === 0 ? [[-0.032, 0.032], [0.002, 0.03]] : [[0.036, 0.03]]; for (const s of [-1, 1]) for (const [x, w] of gx) k.face("#22304a", x, 0.043 + (kind === 2 ? 0.008 : 0), s * 0.0315, w, 0.015 + (kind === 2 ? 0.006 : 0), s > 0 ? 0 : Math.PI);
    if (kind === 1) k.box("#2a2f3d", -0.053, 0.0385, 0, 0.056, 0.002, 0.05).box("#c98d4a", -0.058, 0.04, 0.008, 0.03, 0.012, 0.02);
    k.fx(); for (const x of [-0.047, 0.05]) for (const s of [-1, 1]) k.add(G.cyl(8), "#1f222b", x, 0.015, s * 0.029, 0.0155, 0.012, 0.0155, Math.PI / 2 * s, 0, 0).add(G.cyl(6), "#c9d2de", x, 0.015, s * 0.0335, 0.007, 0.005, 0.007, Math.PI / 2 * s, 0, 0); k.glow(2); for (const s of [-1, 1]) k.box("#fff3cf", 0.077 + (kind ? 0.006 : 0), 0.026, s * 0.021, 0.004, 0.008, 0.012).box("#ff3a2a", -0.077 - (kind ? 0.01 : 0), 0.028, s * 0.024, 0.004, 0.008, 0.01); k.glow(0); return k.geometry();
  };
  const lanes = [[-4.86, -1.765, 4.86, -1.765], [4.86, -1.675, -4.86, -1.675], [1.575, 4.72, 1.575, -4.86], [1.665, -4.86, 1.665, 4.72], [-1.79, 1.0, -1.79, -4.86], [-4.86, 4.765, 4.86, 4.765], [4.86, 4.675, -4.86, 4.675], [3.16, 0.7, 3.16, -4.86], [3.24, -4.86, 3.24, 0.7], [-1.71, -4.86, -1.71, 1.0]];
  const bridgeY = z => { const z0 = north(1.62) - 0.12, z1 = south(1.62) + 0.12, u = (z - z0) / (z1 - z0); return u > 0 && u < 1 ? 0.085 * Math.sin(u * Math.PI) + 0.012 : 0; };
  const PAINTS = ["#e2453f", "#2f86d8", "#ffc02e", "#f4f6f8", "#48b062", "#7c5ce0", "#2b3350", "#f08a4b"];
  const cars = [0, 1, 2].map(q => ({ m: stamp(carK(q), 7), list: [] })); for (let n = 0; n < 19; n++) { const g = cars[n % 5 === 1 ? 1 : n % 5 === 3 ? 2 : 0]; if (g.list.length >= 7) continue; const L = lanes[n % lanes.length]; g.m.tint(g.list.length, PAINTS[n % 8]); g.list.push({ L, d: rand(), v: 0.34 + rand() * 0.2, len: Math.hypot(L[2] - L[0], L[3] - L[1]) }); } cars.forEach(g => g.m.count = g.list.length);
  // mine trucks on the spiral road, and a digger at the bottom
  const truckK = Kit(); { const k = truckK; k.box("#4b5468", 0, 0.018, 0, 0.1, 0.012, 0.04).box("#ffc02e", 0.036, 0.028, 0, 0.034, 0.034, 0.05).fx(M.shiny).box("#22304a", 0.044, 0.044, 0, 0.02, 0.013, 0.051).fx().box("#ffc02e", 0.036, 0.062, 0, 0.05, 0.005, 0.056); k.bar("#ffc02e", [-0.055, 0.045, 0], [0.012, 0.034, 0], 0.012, 0.05).box("#e0a51e", -0.02, 0.036, 0.026, 0.075, 0.024, 0.004).box("#e0a51e", -0.02, 0.036, -0.026, 0.075, 0.024, 0.004); k.fx(M.earth).add(G.blob(0, 3), "#b5522b", -0.02, 0.052, 0, 0.034, 0.018, 0.022).fx(); for (const x of [-0.034, 0.034]) for (const s of [-1, 1]) k.add(G.cyl(8), "#23262f", x, 0.018, s * 0.024, 0.018, 0.014, 0.018, Math.PI / 2 * s); }
  const trucks = stamp(truckK.geometry(), 5, {}), TURNS = 3.3;
  const diggerG = new THREE.Group(); { const k = Kit(); k.box("#3a4052", 0, 0, 0.026, 0.09, 0.018, 0.02).box("#3a4052", 0, 0, -0.026, 0.09, 0.018, 0.02); city.add(diggerG); const b = k.mesh(); b.position.set(0, 0, 0); diggerG.add(b); const t = Kit(); t.box("#ffc02e", -0.01, 0.02, 0, 0.07, 0.034, 0.05).fx(M.shiny).box("#33507c", 0.022, 0.03, 0.014, 0.026, 0.034, 0.022).fx().bar("#ffc02e", [0.02, 0.035, -0.01], [0.075, 0.095, -0.01], 0.013).bar("#ffc02e", [0.075, 0.095, -0.01], [0.115, 0.045, -0.01], 0.01).box("#59627a", 0.112, 0.022, -0.01, 0.026, 0.026, 0.028); const top = t.mesh(); diggerG.add(top); diggerG.position.set(MX + 0.02, -0.243, MZ); diggerG.userData.top = top; }
  // the big wheel: rim turns, cabins hang straight
  const wheel = new THREE.Group(); { const k = Kit(); k.ao(0); for (const z of [-0.045, 0.045]) { k.add(G.tor(0.022, 5, 36), "#ffffff", 0, 0, z, WR).add(G.tor(0.016, 4, 24), "#dbe4f2", 0, 0, z, WR * 0.55); for (let j = 0; j < 12; j++) { const a = j / 12 * TAU; k.bar("#e6ecf6", [0, 0, z * 1.5], [Math.cos(a) * WR, Math.sin(a) * WR, z], 0.006); } } for (let j = 0; j < 24; j++) { const a = j / 24 * TAU; k.glow(1.6).box(["#ff8fb0", "#ffd76a", "#8fd6ff", "#a6f0a0"][j % 4], Math.cos(a) * WR, Math.sin(a) * WR - 0.006, 0.054, 0.014, 0.012, 0.004).box("#ffffff", Math.cos(a) * WR, Math.sin(a) * WR, 0, 0.007, 0.007, 0.09).glow(0); } const m = k.mesh(); wheel.add(m); wheel.position.set(WX + Math.sin(WA) * 0.02, WY, WZ + Math.cos(WA) * 0.02); wheel.rotation.y = WA; city.add(wheel); }
  const cabK = Kit(); { const k = cabK; k.fx(M.tint).cyl("#ffffff", 0, -0.052, 0, 0.026, 0.02, 8).cone("#f2f2f2", 0, -0.008, 0, 0.03, 0.014, 8).fx(M.shiny).glow(0.7).cyl("#9fc6dd", 0, -0.032, 0, 0.024, 0.024, 8).glow(0).fx().box("#c3cad6", 0, 0.004, 0, 0.004, 0.012, 0.05); }
  const cabins = stamp(cabK.geometry(), 12, { parent: wheel }); for (let j = 0; j < 12; j++) cabins.tint(j, ["#ff5d5d", "#ffc93c", "#4aa8ff", "#5fd36a"][j % 4]);
  // gulls, and black cockatoos over Kings Park
  const birdK = Kit(); { const k = birdK, N = [0, 1, 0]; k.fx(M.wing).ball("#ffffff", 0, 0, 0, 0.034, 0.011, 0.011).box("#ffb03a", 0.036, -0.003, 0, 0.012, 0.004, 0.005); for (const s of [-1, 1]) { const q = [[0.016, 0.004, s * 0.006], [-0.02, 0.004, s * 0.006], [-0.004, 0.004, s * 0.055], [-0.026, 0.004, s * 0.05], [-0.034, 0.002, s * 0.105]], T = [[0, 1, 2], [1, 3, 2], [2, 3, 4]]; for (const t of T) { const o = s > 0 ? [t[0], t[2], t[1]] : t; o.forEach((v, i) => k.vert(q[v], N, v > 2 ? "#59627a" : "#f4f6f8", 0, 0)); o.slice().reverse().forEach(v => k.vert(q[v], [0, -1, 0], v > 2 ? "#59627a" : "#dfe5ec", 0, 0)); } } }
  const birds = stamp(birdK.geometry(), 9, { shadow: false }); for (let j = 0; j < 9; j++) birds.tint(j, new THREE.Color((j * 0.37) % 1, 0, 0));
  // people out for a walk
  const manK = Kit(); { const k = manK; k.ao(0.25).fx(M.plain); k.box("#39425c", 0, 0, 0.0045, 0.009, 0.022, 0.0075).box("#39425c", 0, 0, -0.0045, 0.009, 0.022, 0.0075).fx(M.tint).add(G.cyl(6, 0.75), "#ffffff", 0, 0.033, 0, 0.0115, 0.026, 0.0115).fx().ball("#e8b890", 0, 0.0545, 0, 0.0088).add(G.dome(7, 3), "#6b4326", -0.0012, 0.0555, 0, 0.0095, 0.009, 0.0095); }
  const walks = ["north", "north2", "south1", "south2", "lawn", "hill", "mall", "mall2", "bank", "north", "north2", "lawn", "mall", "hill"].map(n => { const p = PATHS[n]; let L = 0; const d = p.map((q, i) => i ? (L += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1])) : 0); return { p, d, L, loop: n === "lawn" }; });
  const NP = small ? 34 : 48, people = stamp(manK.geometry(), NP + 14, { shadow: false }), folk = []; { const r = seeded(73), SH = ["#ff6f61", "#ffd23f", "#4aa8ff", "#ffffff", "#8b5cf0", "#48b062", "#ff9ac0", "#2fb0b8"]; for (let i = 0; i < NP; i++) { const w = walks[i % walks.length]; folk.push({ w, d: r() * w.L, v: (0.035 + r() * 0.03) * (r() < 0.5 ? -1 : 1), o: (r() - 0.5) * 0.055, s: 0.95 + r() * 0.35 }); people.tint(i, SH[i % 8]); } for (let i = 0; i < 14; i++) { const x = i < 9 ? -4.75 + r() * 1.3 : SX - 1.0 + r() * 0.3, z = i < 9 ? north(x) - 0.04 - r() * 0.22 : 4.0 + r() * 0.4; people.put(NP + i, x, 0, z, r() * TAU, 1 + r() * 0.3); people.tint(NP + i, SH[(i * 3) % 8]); } }

  // gold bars outside the bank: one for every bit of gold it holds
  const bars = stamp(prim2("bar", () => { const k = Kit(); k.ao(0.25).fx(M.shiny).add(prim("bar4", () => { const g = new THREE.CylinderGeometry(0.045, 0.06, 0.05, 4); g.rotateY(Math.PI / 4); g.scale(1.9, 1, 1); return g; }), "#ffbe2e", 0, 0, 0, 1); return k.geometry(); }), 20, {}); bars.visible = false;
  { let n = 0; for (let l = 0, k = 0; l < 4; l++) for (let j = 0; j < 4 - l; j++, k++) for (const s of [-1, 1]) bars.put(n++, BKX + s * 0.8, 0.03 + l * 0.05, BKZ + 0.2 - (j - (3 - l) / 2) * 0.1, 0); }
  function prim2(k, f) { return f(k); }
  // the bank's sign board
  const signCv = document.createElement("canvas"); signCv.width = 512; signCv.height = 160; const signTex = new THREE.CanvasTexture(signCv); signTex.encoding = THREE.sRGBEncoding;
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex, transparent: true })); sign.scale.set(2, 0.625, 1); sign.position.set(BKX, 1.52, BKZ); city.add(sign); sign.visible = false;
  let signKey = "";
  function paintSign(G) {
    const E = G && G.E; sign.visible = !!E; bars.visible = !!(E && G.lvl >= 3); if (!E) return;
    const up = E.hist.length > 1 ? E.mkt - E.hist[Math.max(0, E.hist.length - 3)].mkt : 0, key = [E.rate, Math.round(E.mkt * 100), up > 0, E.goldPx, G.lvl].join();
    if (E && G.lvl >= 3) bars.count = 2 * clamp(Math.round((E.goldStd ? E.bankGold / 600 : 0.6) * 10), 0, 10);
    if (key === signKey) return; signKey = key;
    const g = signCv.getContext("2d"); g.clearRect(0, 0, 512, 160); rr(g, 6, 6, 500, 148, 28); g.fillStyle = "rgba(10,18,44,.94)"; g.fill(); g.lineWidth = 6; g.strokeStyle = "#ffc93c"; g.stroke();
    g.textAlign = "center"; g.textBaseline = "middle"; const cell = (x, a, b, c) => { g.font = "900 26px Nunito,Arial"; g.fillStyle = "#a9b8dd"; g.fillText(a, x, 44); g.font = "900 54px Nunito,Arial"; g.fillStyle = c; g.fillText(b, x, 100); };
    if (G.lvl >= 2) { cell(140, "INTEREST", E.rate + "%", "#ffd35c"); cell(372, "HOUSE PRICES", (up > 0.004 ? "▲" : up < -0.004 ? "▼" : "") + Math.round(E.mkt * 100) + "%", up >= -0.004 ? "#7dff8a" : "#ff8a8a"); } else cell(256, "INTEREST RATE", E.rate + "%", "#ffd35c");
    signTex.needsUpdate = true;
  }

  /* ===================================================================
     WHO OWNS WHAT: frames, cottages, towers, and streets dressed up when
     somebody owns the whole colour. Every model is stamped, so a full
     board costs about ten draws.
     =================================================================== */
  const { scene, getG, puff, burst } = env, propObjs = {}, NB = BT.BUYABLE.length;
  const build1 = f => { const k = Kit(); f(k); return k.geometry(); }, inScene = (g, n, o) => stamp(g, n, Object.assign({ parent: scene, count: 0 }, o));
  const houseM = HOUSES.map(f => inScene(build1(f), 90)), highM = HIGHRISE.map(f => inScene(build1(f), 30)), streetM = inScene(build1(streetParty), 24, { shadow: false }), scaffM = inScene(build1(scaffold), 8, {});
  const frameM = inScene(build1(k => { k.ao(0.15).fx(M.tint).glow(-0.2); k.box("#ffffff", 0, 0, 0.958, WD * 0.94, 0.036, 0.075).box("#e2e2e2", 0, 0.036, 0.958, WD * 0.94 - 0.03, 0.012, 0.055); for (const s of [-1, 1]) k.box("#ffffff", s * (WD / 2 - 0.028), 0, 0.235, 0.034, 0.028, 1.46); }), NB);
  const tintM = inScene(new THREE.PlaneGeometry(WD - 0.04, 1.52).rotateX(-Math.PI / 2).translate(0, 0.006, 0.24), NB, { mat: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.17, depthWrite: false }), shadow: false }); tintM.receiveShadow = false;
  const mortTex = canvasTex(256, 426, g => { g.fillStyle = "rgba(60,64,80,.55)"; g.fillRect(0, 0, 256, 426); g.translate(128, 250); g.rotate(-0.5); g.strokeStyle = "#ffd9d9"; g.lineWidth = 6; g.strokeRect(-120, -30, 240, 60); g.fillStyle = "#ffd9d9"; g.font = "900 40px Nunito,Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("MORTGAGED", 0, 2, 220); });
  const mortM = inScene(new THREE.PlaneGeometry(WD - 0.04, 2).rotateX(-Math.PI / 2).translate(0, 0.008, 0), NB, { mat: new THREE.MeshBasicMaterial({ map: mortTex, transparent: true, depthWrite: false }), shadow: false }); mortM.receiveShadow = false;
  const siteCrane = new THREE.Group(); { const c = cranes[0]; siteCrane.add(c.g.children[0].clone(), c.jib.clone()); siteCrane.visible = false; scene.add(siteCrane); }
  const works = []; // buildings going up: { i, k, big, t }
  const spot = (i, x, z) => { const o = propObjs[i], c = Math.cos(o.ry), s = Math.sin(o.ry); return [o.x + c * x + s * z, o.z - s * x + c * z, o.ry]; };
  const lots = k => [-0.435 + k * 0.29, -0.775];
  function layOut() { // put every stamped model where it belongs
    const G2 = getG(), n = { h: HOUSES.map(() => 0), t: [0, 0], s: 0, sc: 0, f: 0, m: 0 }; let crane = null;
    if (G2) BT.BUYABLE.forEach(i => {
      const pr = G2.props[i], o = propObjs[i]; if (!o || pr.o < 0) return; const owner = lin(G2.players[pr.o].col), at = spot(i, 0, 0);
      frameM.put(n.f, at[0], 0, at[1], at[2], 1); frameM.tint(n.f, pr.m ? "#7c8296" : owner); tintM.put(n.f, at[0], 0, at[1], at[2], pr.m ? 0.0001 : 1); tintM.tint(n.f, owner); n.f++; if (pr.m) mortM.put(n.m++, at[0], 0, at[1], at[2], 1);
      const big = pr.h === 5; for (let k = 0; k < (big ? 1 : pr.h); k++) {
        const w = works.find(q => q.i === i && q.k === k && q.big === big), [lx, lz] = big ? [0, -0.79] : lots(k), p = spot(i, lx, lz); let sy = 1, sx = 1;
        if (w) { const T = w.dur, u = clamp(w.t / T, 0, 1), g = clamp(u / 0.72, 0, 1), st = big ? 11 : 5; sy = Math.max(0.02, (Math.floor(g * st) + smooth(clamp((g * st % 1) * 2, 0, 1))) / st); if (g >= 1) { const v = (u - 0.72) / 0.28, b = Math.sin(v * Math.PI * 2) * (1 - v) * 0.16; sy = 1 + b; sx = 1 - b * 0.6; } if (big) crane = { p: spot(i, 0.5, -1.02), t: w.t, k: clamp(Math.min(u * 8, (1 - u) * 5), 0, 1) }; else if (u < 0.8 && n.sc < 8) scaffM.put(n.sc++, p[0], 0, p[1], p[2], 1, clamp(Math.min(u * 7, (0.8 - u) * 9), 0.01, 1), 1); }
        if (big) { const q = Math.floor(i / 2) % 2; highM[q].put(n.t[q], p[0], 0, p[1], p[2], sx, sy, sx); highM[q].tint(n.t[q]++, owner); } else { const q = (i * 3 + k + Math.floor(i / 7)) % 4; houseM[q].put(n.h[q], p[0], 0, p[1], p[2], sx * 1.03, sy * 1.15, sx * 1.03); houseM[q].tint(n.h[q]++, owner); }
      }
      const g = SQ[i].g; if (SQ[i].t === "street" && BT.GROUP_SQ[g].every(j => G2.props[j].o === pr.o) && !pr.m) { streetM.put(n.s, at[0], 0, at[1], at[2], 1); streetM.tint(n.s++, owner); }
    });
    houseM.forEach((m, q) => m.count = n.h[q]); highM.forEach((m, q) => m.count = n.t[q]); streetM.count = n.s; scaffM.count = n.sc; frameM.count = tintM.count = n.f; mortM.count = n.m;
    siteCrane.visible = !!crane; if (crane) { siteCrane.position.set(crane.p[0], 0, crane.p[1]); siteCrane.scale.setScalar(Math.max(0.001, crane.k)); siteCrane.children[1].rotation.y = crane.p[2] + Math.PI + Math.sin(crane.t * 2.6) * 0.8; }
  }
  function syncProps() {
    const G2 = getG(); if (!G2) { for (const i in propObjs) propObjs[i].owner = propObjs[i].h = -2; works.length = 0; layOut(); return; }
    let changed = false;
    BT.BUYABLE.forEach(i => {
      const pr = G2.props[i]; let o = propObjs[i]; if (!o) { const p = centreOf(i); o = propObjs[i] = { x: p.x, z: p.z, ry: -rectOf(i).rot, h: -2, owner: -2, m: null }; }
      const col = pr.o >= 0 ? G2.players[pr.o].col : ""; if (o.owner === pr.o && o.m === pr.m && o.h === pr.h && o.col === col) return; changed = true;
      if (o.h >= 0 && pr.h !== o.h) { for (let k = works.length - 1; k >= 0; k--) if (works[k].i === i) works.splice(k, 1); if (pr.h > o.h) works.push({ i, k: pr.h === 5 ? 0 : pr.h - 1, big: pr.h === 5, t: 0, dur: pr.h === 5 ? 2.3 : 1.25 }); const [lx, lz] = pr.h === 5 || o.h === 5 ? [0, -0.79] : lots(Math.max(pr.h, o.h) - 1), p = spot(i, lx, lz); puff(V(p[0], 0.1, p[1]), "#e9dcc0", pr.h === 5 ? 18 : 9); }
      o.owner = pr.o; o.m = pr.m; o.h = pr.h; o.col = col;
    });
    if (changed) layOut();
  }
  function updateProps(dt) {
    if (!works.length) return;
    for (let k = works.length - 1; k >= 0; k--) { const w = works[k], u0 = w.t / w.dur; w.t += dt; const u = w.t / w.dur, [lx, lz] = w.big ? [0, -0.79] : lots(w.k), p = spot(w.i, lx, lz), G2 = getG(), c = G2 && G2.props[w.i].o >= 0 ? G2.players[G2.props[w.i].o].col : "#ffd23f"; const step = w.big ? 0.12 : 0.24; if (Math.floor(u / step) !== Math.floor(u0 / step) && u < 0.7) puff(V(p[0], w.big ? 0.15 : 0.05, p[1]), "#e9dcc0", 3); if (u0 < 0.72 && u >= 0.72) { puff(V(p[0], 0.06, p[1]), "#fff4dc", w.big ? 16 : 8); burst(V(p[0], w.big ? 1.3 : 0.35, p[1]), c, w.big ? 22 : 7); } if (u >= 1) works.splice(k, 1); }
    layOut();
  }

  /* ===================================================================
     WEATHER: now and then a light sun shower crosses the town and leaves
     a rainbow. It runs on this device's own clock and changes no rules.
     =================================================================== */
  let rain = 0, rainWant = 0, wxT = 95 + Math.random() * 90, bow = 0, wet = 0;
  const RN = small ? 380 : 700, rainMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.uT, a: { value: 0 }, c: { value: new THREE.Color(0.75, 0.87, 1) } }, vertexShader: "attribute float e;uniform float uT;varying float k;void main(){vec3 p=position;float h=mod(p.y-uT*(5.+fract(p.x*7.)*2.),6.);p.y=h+e*.17;p.x+=(h+e*.17)*.1;k=(1.-e)*smoothstep(0.,.5,h)*smoothstep(6.,4.5,h);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}", fragmentShader: "uniform float a;uniform vec3 c;varying float k;void main(){gl_FragColor=vec4(c,a*(.25+k*.75));}" });
  const rainL = (() => { const g = new THREE.BufferGeometry(), p = [], e = []; for (let i = 0; i < RN; i++) { const x = (Math.random() * 2 - 1) * 7.4, y = Math.random() * 6, z = (Math.random() * 2 - 1) * 7.4; p.push(x, y, z, x, y, z); e.push(0, 1); } g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("e", new THREE.Float32BufferAttribute(e, 1)); const l = new THREE.LineSegments(g, rainMat); l.frustumCulled = false; l.visible = false; scene.add(l); return l; })();
  const bowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { a: { value: 0 } }, vertexShader: "varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 q;uniform float a;void main(){float r=length(q),t=clamp((r-2.7)/.5,0.,1.);vec3 c=clamp(abs(mod((1.-t)*4.6+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);c=mix(c,vec3(1.),.25);float e=smoothstep(0.,.2,t)*smoothstep(1.,.8,t);gl_FragColor=vec4(c,a*e*smoothstep(-.02,.5,q.y));}" });
  const bowMesh = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.2, 56, 1, 0, Math.PI), bowMat); bowMesh.visible = false; scene.add(bowMesh);
  const shower = on => { rainWant = on === false ? 0 : 1; wxT = on === false ? 140 + Math.random() * 160 : 24; };

  /* ===================================================================
     EVERY FRAME
     =================================================================== */
  let grow = 1, growWant = 1, boom = 0, night = 0, tick = 0;
  function setNight(n, hor) { night = n; U.uNight.value = n; glowMat.opacity = n * 0.75; if (hor) U.uSky.value.copy(hor); }
  function lowQuality() { if (Q.low) return; Q.low = true; for (const k of ["grass", "flowers", "bush"]) if (plants[k]) plants[k].visible = false; people.visible = birds.visible = false; for (const k of ["gum", "round"]) plants[k].castShadow = false; townMesh.receiveShadow = true; U.uCloud.value = 0; }
  function update(dt, T) {
    U.uT.value = T; tick++;
    grow += (growWant - grow) * Math.min(1, dt * 0.8); cbd.children.forEach(g => g.scale.y = Math.max(0.3, 1 + (grow - 1) * g.userData.lag * 1.2));
    cranes.forEach((c, n) => { c.k += (boom - c.k) * Math.min(1, dt * 1.5); c.g.visible = c.k > 0.02; c.g.scale.setScalar(Math.max(0.001, c.k)); c.jib.rotation.y = Math.sin(T * 0.25 + n * 2) * 1.6 + n; });
    // the train slows down for each station, waits, and pulls away again
    if (trainStop > 0) { trainStop -= dt; trainV = 0; } else { const to = ((STOPAT - trainD) % HOP + HOP) % HOP; const lim = Math.sqrt(2 * 0.5 * to) + 0.03; trainV = Math.min(trainV + dt * 0.45, 1.05, lim); const st = trainV * dt; if (st >= to && to > 0.0001) { trainD += to + 0.0002; trainStop = 2.6; } else trainD += Math.max(st, 0.0003); }
    train.forEach((c, k) => { const a = railPt(trainD - k * 0.64 + 0.19), b = railPt(trainD - k * 0.64 - 0.19); c.position.set((a.x + b.x) / 2, 0.034, (a.z + b.z) / 2); c.rotation.y = -Math.atan2(a.z - b.z, a.x - b.x) + Math.PI; });
    boats.forEach((b, n) => { b.x += b.v * dt * (1 - rain * 0.2); if (b.x > 5.05) b.v = -Math.abs(b.v); if (b.x < (n ? -0.6 : -2.6) - (n === 3 ? 3.4 : 0)) b.v = Math.abs(b.v); const f = q => RIV.c(q) + mouth(q) * 0.5 + b.o * Math.min(1, RIV.w(q)) * 1.4, z = f(b.x), sl = (f(b.x + 0.1) - z) / 0.1, h = -Math.atan(sl) + (b.v < 0 ? Math.PI : 0), L = [0.27, 0.17, 0.17, 0.14][n]; b.h = b.h == null ? h : b.h + ((((h - b.h) % TAU) + TAU * 1.5) % TAU - Math.PI) * Math.min(1, dt * 1.6); b.m.position.set(b.x, -0.075 + Math.sin(T * 1.6 + n * 2) * 0.006, z); b.m.rotation.set(Math.sin(T * 1.3 + n * 2) * 0.05 + (n === 1 || n === 2 ? 0.13 : 0), b.h, n === 3 ? 0.09 : Math.sin(T * 1.1 + n) * 0.02); const c = Math.cos(b.h), s = -Math.sin(b.h); U.uBoat.value[n].set(b.x + c * L * 0.6, z + s * L * 0.6, c * (0.35 + Math.abs(b.v)), s * (0.35 + Math.abs(b.v))); });
    if (tick % (Q.low ? 3 : 1) === 0) {
      for (let i = 0; i < 5; i++) { const x = -3.2 - i * 0.2 + Math.sin(T * 0.06) * 0.5, z = RIV.c(x) + 0.28 + (i % 2) * 0.13 + Math.sin(T * 0.3 + i) * 0.03; swans.put(i, x, -0.077 + Math.sin(T * 1.4 + i) * 0.004, z, Math.cos(T * 0.06) > 0 ? 0.1 : Math.PI, i > 2 ? 0.7 : 1.15); }
      cars.forEach(g => g.list.forEach((c, i) => { c.d = (c.d + dt * c.v / c.len) % 1; const L = c.L, x = L[0] + (L[2] - L[0]) * c.d, z = L[1] + (L[3] - L[1]) * c.d, a = -Math.atan2(L[3] - L[1], L[2] - L[0]), e = clamp(Math.min(c.d, 1 - c.d) * 24, 0.01, 1), y = L[0] === L[2] && L[0] > 1 && L[0] < 2 ? bridgeY(z) : 0, dir = Math.sign(L[3] - L[1]), y2 = y ? bridgeY(z + dir * 0.05) : 0; g.m.put(i, x, y, z, a, e * 1.12, null, null, 0, y && y2 ? Math.atan((y2 - y) / 0.05) : 0); }));
      for (let i = 0; i < 5; i++) { const ph = (T * 0.018 + i / 5) % 1, up = ph < 0.5, u = up ? ph * 2 : 2 - ph * 2, t = u * TURNS, k = Math.floor(t), a = (t - k) * TAU, r = MR - BW * (t + 0.33) + (up ? 0.014 : -0.014), y = pitY(r, a), a2 = a + (up ? 0.06 : -0.06), x = MX + Math.cos(a) * r, z = MZ + Math.sin(a) * r, dx = Math.cos(a2) * r - Math.cos(a) * r, dz = Math.sin(a2) * r - Math.sin(a) * r; trucks.put(i, x, y, z, -Math.atan2(dz, dx), 0.86, null, null, 0, up ? -0.05 : 0.05); }
      if (!Q.low) {
        folk.forEach((f, i) => { const w = f.w; f.d += f.v * dt * (rain > 0.3 ? 1.7 : 1); if (w.loop) f.d = ((f.d % w.L) + w.L) % w.L; else if (f.d < 0) { f.d = 0; f.v = Math.abs(f.v); } else if (f.d > w.L) { f.d = w.L; f.v = -Math.abs(f.v); } let j = 1; while (j < w.d.length - 1 && w.d[j] < f.d) j++; const u = (f.d - w.d[j - 1]) / (w.d[j] - w.d[j - 1]), a = w.p[j - 1], b = w.p[j], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), x = a[0] + dx * u - dz / l * f.o, z = a[1] + dz * u + dx / l * f.o; people.put(i, x, hill(x, z) + Math.abs(Math.sin(T * 7 + i)) * 0.0035, z, -Math.atan2(dz, dx) + (f.v < 0 ? Math.PI : 0), f.s, null, null, Math.sin(T * 7 + i) * 0.06); });
        for (let i = 0; i < 9; i++) { const g = i < 6, a = T * (0.3 + i * 0.017) + i * 1.3, r = g ? 1.2 + i * 0.36 : 0.7 + (i - 6) * 0.22, cx = g ? 0.4 : KX, cz = g ? 2.1 : KZ, h = (g ? 1.05 : 0.85) + i * 0.05 + Math.sin(T * 0.7 + i) * 0.14; birds.put(i, cx + Math.cos(a) * r, h, cz + Math.sin(a) * r * 0.62, -a - Math.PI / 2, 1.15, null, null, 0, 0); } birds.visible = night < 0.7;
      }
    }
    // a pair of dolphins jump now and then
    dolT -= dt; if (dolT < -3.2) { dolT = 9 + Math.random() * 14; dolX = -0.4 + Math.random() * 3.6; } dolphins.visible = dolT < 0; if (dolT < 0) for (let i = 0; i < 3; i++) { const t = -dolT - i * 0.32, u = t / 0.95, k = Math.floor(u), f = u - k, on = u > 0 && k < 2, x = dolX + (k + f) * 0.34 - i * 0.09, z = RIV.c(x) + 0.04 + i * 0.09; dolphins.put(i, x, -0.16 + Math.sin(f * Math.PI) * 0.2, z, 0.05, on ? 0.9 : 0.0001, null, null, 0, Math.cos(f * Math.PI) * 0.95); if (on && f < 0.12 && i.k !== k && Math.random() < 0.3) puff(V(x, 0, z), "#dff4fb", 1); }
    diggerG.userData.top.rotation.y = Math.sin(T * 0.5) * 1.7; wheel.children[0].rotation.z = T * 0.16; for (let j = 0; j < 12; j++) { const a = T * 0.16 + j / 12 * TAU; cabins.put(j, Math.cos(a) * WR, Math.sin(a) * WR, 0, 0, 1, null, null, 0, Math.sin(T * 1.2 + j) * 0.04); }
    updateProps(dt);
    // weather
    wxT -= dt; if (wxT <= 0) { if (rainWant) { rainWant = 0; bow = night < 0.4 ? 1 : 0; wxT = 160 + Math.random() * 170; } else if (Q.low) wxT = 999; else shower(); }
    rain += (rainWant - rain) * Math.min(1, dt * 0.55); wet += ((rain > 0.3 ? 1 : 0) - wet) * Math.min(1, dt * (rain > 0.3 ? 0.35 : 0.07)); U.uWet.value = wet; if (!Q.low) U.uCloud.value = 0.3 + rain * 0.25; rainL.visible = rain > 0.03; rainMat.uniforms.a.value = rain * 0.6 * (1 - night * 0.45);
    if (rainWant && rain > 0.75 && night < 0.4) bow = Math.max(bow, 0.6); const bw = clamp(bow * 1.4, 0, 1); bow = Math.max(0, bow - dt * 0.035); const a0 = bowMat.uniforms.a; a0.value += (bw * 0.42 - a0.value) * Math.min(1, dt * 0.7); bowMesh.visible = a0.value > 0.01; if (bowMesh.visible) { const y = env.yaw(); bowMesh.position.set(-Math.sin(y) * 1.4, -0.05, -Math.cos(y) * 1.4); bowMesh.rotation.y = y; }
  }
  return { update, syncProps, propObjs, paintSign, setNight, lowQuality, shower, setGrowth: (g, b) => { growWant = g; boom = b; }, BKX, BKZ, townMesh, get rain() { return rain; }, get low() { return Q.low; } };
}
// the open sea far below the table: slow patches of light and dark
const seaSkin = mat => patch(mat, "sea", s => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "float sn=texture2D(uN,vW.xz*.012+uT*.0015).g*.6+texture2D(uN,vW.xz*.05-uT*.004).r*.4;diffuseColor.rgb*=.55+.95*sn;diffuseColor.rgb+=vec3(.5,.6,.6)*smoothstep(.72,.8,texture2D(uN,vW.xz*.11+uT*.006).b*.6+sn*.4)*.5*(1.-uNight*.7);").replace("#include <normal_fragment_maps>", "vec3 n0=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(n0,normal,.35+.6*sn));"); });
return { build, drawStrip, pic, PICS, seaSkin };
})();
