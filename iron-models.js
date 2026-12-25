"use strict";
/* =====================================================================
   IRON COMMAND: every soldier, vehicle, aircraft, ship and building,
   built from shapes in code. One world unit = one map tile. Units face
   +X with their feet at y 0; buildings start at the top-left corner of
   their footprint. "T", "D" and "L" are the owner's colour, plain, dark
   and light. Moving parts are named nodes (tur, rot, spin, legL...) that
   drawKit() in iron-command.html turns.
   ===================================================================== */
const PC = {
  steel: 0x6b6f6a, steelD: 0x44484a, gun: 0x26282a, black: 0x121314, track: 0x211f1c, wheel: 0x4a4b45, tyre: 0x1a1a19,
  olive: 0x4d5138, oliveD: 0x363a28, canvas: 0x75694c, wood: 0x6a4d30, woodD: 0x463220, sand: 0x9c8a66,
  conc: 0x85867e, concD: 0x62645e, concL: 0xa3a49b, brick: 0x74463a, brickD: 0x583329, roof: 0x3f4448, rust: 0x6e4a30,
  white: 0xd8d8d0, yel: 0xc79a24, red: 0xa32a22, win: 0xffd98a, glass: 0x4f7288, glassD: 0x1f2f3a, skin: 0xc89670, leather: 0x4a3421, orange: 0xd06a1a
};

function makeKit(type) {
  const k = new Kit(), TAU2 = Math.PI * 2;
  const bx = (n, m, c, w, h, d, x, y, z, rx, ry, rz, ss) => k.box(n, m, c, w, h, d, x, y, z, rx, ry, rz, ss);
  const cy = (n, m, c, rt, rb, h, x, y, z, rx, ry, rz, seg) => k.cyl(n, m, c, rt, rb, h, x, y, z, rx, ry, rz, seg || 14);
  const sp = (n, m, c, r, x, y, z, sx, sy, sz) => k.add(n, m, c, new THREE.SphereGeometry(r, 14, 10), x, y, z, 0, 0, 0, sx || 1, sy || 1, sz || 1);
  const dome = (n, m, c, r, x, y, z, sy) => k.add(n, m, c, new THREE.SphereGeometry(r, 20, 9, 0, TAU2, 0, Math.PI / 2), x, y, z, 0, 0, 0, 1, sy || 1, 1);
  // a rod along +X, tipped up by `up`
  const rod = (n, m, c, r, len, x, y, z, up, r2) => cy(n, m, c, r2 || r, r, len, x + Math.cos(up || 0) * len / 2, y + Math.sin(up || 0) * len / 2, z, 0, 0, (up || 0) - Math.PI / 2, 10);
  // a side view (list of x,y) pushed out to a width, for sloped armour and wedge shapes
  const prof = (n, m, c, pts, w, z, ry, x, y) => {
    const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2);
    if (m === "s" || m === "m") { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 2); }
    return k.add(n, m, c, g, x || 0, y || 0, z || 0, 0, ry || 0, 0);
  };
  const wheel = (x, z, r, w) => { cy("body", "p", PC.tyre, r, r, w, x, r, z, Math.PI / 2, 0, 0, 14); cy("body", "p", PC.wheel, r * .55, r * .55, w + .015, x, r, z, Math.PI / 2, 0, 0, 10); };
  const tracks = (L, h, w, z, n) => {
    for (const s of [-1, 1]) {
      const a = L / 2, r = h * .5;
      prof("body", "p", PC.track, [[-a + r * .9, 0], [a - r * 1.5, 0], [a - r * .35, h * .42], [a, h * .78], [a - r * .3, h], [-a + r * .3, h], [-a, h * .72], [-a + r * .25, h * .35]], w, s * z);
      for (let i = 0; i < n; i++) cy("body", "p", PC.wheel, h * .3, h * .3, .02, -a + r * 1.25 + i * (L - r * 2.9) / (n - 1), h * .33, s * (z + w / 2 + .004), Math.PI / 2, 0, 0, 10);
      cy("body", "p", PC.steelD, h * .24, h * .24, .024, a - r * .55, h * .7, s * (z + w / 2 + .004), Math.PI / 2, 0, 0, 9); cy("body", "p", PC.steelD, h * .24, h * .24, .024, -a + r * .55, h * .68, s * (z + w / 2 + .004), Math.PI / 2, 0, 0, 9);
    }
  };
  const fender = (L, w, y, z) => { for (const s of [-1, 1]) bx("body", "p", "D", L, .018, w, 0, y, s * z); };
  // a cast turret: an egg-shaped drum with a cupola
  const castTur = (rx, rz, h, x) => { k.add("tur", "p", "T", new THREE.CylinderGeometry(.74, 1, 1, 18), x || 0, h / 2, 0, 0, 0, 0, rx, h, rz); cy("tur", "p", "D", rz * .32, rz * .36, .045, (x || 0) - rx * .22, h + .02, rz * .28, 0, 0, 0, 12); };
  const gun = (r, len, x, y, z, brake) => { rod("tur", "p", PC.gun, r, len, x, y, z); if (brake) rod("tur", "p", PC.gun, r * 1.6, r * 3.4, x + len - r * 2, y, z); cy("tur", "p", "D", r * 2.4, r * 2.6, .07, x + .02, y, z, 0, 0, Math.PI / 2, 10); };
  const slab = (w, h, c) => { bx("body", "s", c || PC.conc, w - .08, .4, h - .08, w / 2, -.12, h / 2, 0, 0, 0, .8); };
  const win = (n, x, y, z, dx, w, h) => { for (let i = 0; i < n; i++) bx("body", "g", PC.win, w || .1, h || .07, .012, x + i * dx, y, z); };        // lit windows facing +Z
  const winX = (n, x, y, z, dz, w, h) => { for (let i = 0; i < n; i++) bx("body", "g", PC.win, .012, h || .07, w || .1, x, y, z + i * dz); };       // facing +X
  const vent = (x, y, z, r) => { cy("body", "p", PC.steelD, r, r, .06, x, y + .03, z, 0, 0, 0, 12); cy("body", "p", PC.black, r * .75, r * .75, .01, x, y + .065, z, 0, 0, 0, 12); };
  const flag = (x, z, h, y0) => { cy("body", "p", PC.steelD, .012, .016, h, x, (y0 || .08) + h / 2, z, 0, 0, 0, 6); k.pivot("flag", x, (y0 || .08) + h - .11, z); bx("flag", "p", "L", .3, .17, .012, .155, 0, 0); };
  const lamp = (x, y, z, c) => bx("body", "g", c || 0xff5a3a, .045, .045, .045, x, y, z);
  const d = U[type];

  /* ---------------- people ---------------- */
  if (type === "dog") {
    const f1 = 0x5a4028, f2 = 0x2e2118;
    sp("body", "p", f1, .1, .06, .3, 0, 1.5, .95, .72); sp("body", "p", f1, .085, -.12, .29, 0, 1.4, .9, .68);
    rod("body", "p", f1, .045, .14, .15, .33, 0, .75); sp("body", "p", f1, .062, .27, .45, 0, 1.1, 1, .85); rod("body", "p", f2, .03, .1, .3, .435, 0, -.12, .022);
    for (const z of [-.03, .03]) k.add("body", "p", f2, new THREE.ConeGeometry(.02, .06, 5), .245, .52, z); rod("body", "p", f2, .018, .18, -.24, .32, 0, 2.5, .01); cy("body", "p", "L", .055, .055, .025, .175, .375, 0, 0, 0, .75, 10);
    for (const [n, x, z] of [["legL", .15, -.045], ["legR", .15, .045], ["armL", -.17, -.045], ["armR", -.17, .045]]) { k.pivot(n, x, .25, z); cy(n, "p", f1, .025, .015, .24, 0, -.12, 0, 0, 0, 0, 6); }
    k.mz = .4; k.fs = .3; return k.done();
  }
  if (type.startsWith("lie_")) {                       // a soldier flat on the ground, firing or crawling
    const t = type.slice(4), coat = { engineer: 0x8a6d2c, medic: 0xb9b9ae, commando: 0x23261f, spy: 0x2a2d33, thief: 0x1c1d1f, prof: 0xd5d5cd }[t] || "T", legs = 0x45432f;
    k.add("body", "p", coat, new THREE.CylinderGeometry(.1, .085, .28, 10), .02, .09, 0, 0, 0, -Math.PI / 2 + .12, .7, 1, 1.05);
    for (const [n, z] of [["legL", -.055], ["legR", .055]]) { k.pivot(n, -.13, .06, z); cy(n, "p", legs, .036, .046, .3, -.15, 0, 0, 0, 0, Math.PI / 2 + .05, 8); bx(n, "p", 0x1b1713, .06, .07, .09, -.32, 0, 0); }
    sp("body", "p", PC.skin, .058, .22, .16, 0); if (t === "commando") k.add("body", "p", PC.red, new THREE.SphereGeometry(.068, 10, 6), .21, .2, 0, 0, 0, 0, 1.1, .5, 1.1); else dome("body", "p", t === "engineer" ? PC.yel : t === "medic" ? 0xe4e4da : "D", .078, .21, .17, 0, .9);
    for (const z of [-.12, .1]) { cy("body", "p", coat, .03, .026, .2, .17, .07, z, 0, 0, Math.PI / 2, 7); sp("body", "p", PC.skin, .024, .3, .09, z * .7); }
    if (t === "rocket") rod("body", "p", 0x3d4030, .034, .56, -.06, .2, .1); else if (t === "flamer") { rod("body", "p", PC.gun, .018, .34, .2, .1, .08); for (const z of [-.045, .045]) cy("body", "p", 0x7d3b1c, .04, .04, .22, 0, .19, z, 0, 0, Math.PI / 2, 9); }
    else if (t !== "engineer" && t !== "medic" && t !== "spy" && t !== "thief" && t !== "prof") { rod("body", "p", PC.woodD, .016, .15, .16, .11, .07); rod("body", "p", PC.gun, .011, .26, .28, .115, .07); }
    if (t !== "commando" && t !== "flamer" && t !== "spy" && t !== "thief" && t !== "prof") bx("body", "p", PC.canvas, .16, .06, .15, -.01, .19, 0);
    return k.done();
  }
  if (d && d.cat === "inf") {
    const civ = type === "prof", com = type === "commando", sneak = type === "spy" || type === "thief";
    const coat = { engineer: 0x8a6d2c, medic: 0xb9b9ae, commando: 0x23261f, spy: 0x2a2d33, thief: 0x1c1d1f, prof: 0xd5d5cd }[type] || "T";
    const legs = { medic: 0x77776d, spy: 0x24262b, thief: 0x1c1d1f, prof: 0x4a4440, engineer: 0x57492a, commando: 0x3a3d2c }[type] || 0x45432f;
    for (const [n, z] of [["legL", -.052], ["legR", .052]]) { k.pivot(n, 0, .36, z); cy(n, "p", legs, .05, .036, .3, 0, -.15, 0, 0, 0, 0, 8); bx(n, "p", 0x1b1713, .13, .06, .07, .022, -.33, 0); }
    k.add("body", "p", coat, new THREE.CylinderGeometry(.115, .09, .27, 10), 0, .485, 0, 0, 0, 0, .72, 1, 1); cy("body", "p", PC.leather, .094, .094, .035, 0, .37, 0, 0, 0, 0, 10);
    if (type === "spy" || civ) k.add("body", "p", coat, new THREE.CylinderGeometry(.09, .13, .22, 10), 0, .29, 0, 0, 0, 0, .8, 1, 1);
    cy("body", "p", PC.skin, .028, .03, .05, 0, .635, 0, 0, 0, 0, 8); sp("body", "p", type === "thief" ? 0x1c1d1f : PC.skin, .062, .005, .695, 0, 1, 1.15, .95);
    if (type === "thief") bx("body", "p", PC.skin, .02, .025, .08, .058, .705, 0);
    if (type === "spy") { cy("body", "p", 0x1b1d21, .1, .1, .012, 0, .735, 0); cy("body", "p", 0x1b1d21, .055, .062, .06, 0, .77, 0); }
    else if (com) { k.add("body", "p", PC.red, new THREE.SphereGeometry(.072, 10, 6), -.008, .75, .012, 0, 0, .15, 1.1, .5, 1.1); }
    else if (civ) sp("body", "p", 0xc9c9c4, .066, -.014, .72, 0, 1, .9, 1);
    else if (type !== "thief") { const hc = { engineer: PC.yel, medic: 0xe4e4da }[type] || "D"; dome("body", "p", hc, .082, 0, .715, 0, .95); cy("body", "p", hc, .088, .094, .014, .004, .712, 0); }
    for (const [n, z] of [["armL", -.13], ["armR", .13]]) { k.pivot(n, 0, .59, z); cy(n, "p", coat, .034, .028, .16, .02, -.07, 0, 0, 0, .3, 7); cy(n, "p", coat, .028, .024, .14, .1, -.14, -z * .25, 0, 0, 1.15, 7); sp(n, "p", PC.skin, .026, .17, -.12, -z * .4); }
    const pack = (c, w) => bx("body", "p", c, .075, .17, w || .16, -.11, .52, 0);
    if (type === "medic") { bx("body", "p", PC.red, .008, .08, .026, .086, .52, 0); bx("body", "p", PC.red, .008, .026, .08, .086, .52, 0); pack(0xe4e4da); bx("body", "p", PC.red, .01, .09, .03, -.15, .53, 0); bx("body", "p", PC.red, .01, .03, .09, -.15, .53, 0); }
    else if (type === "engineer") { pack(0x3f3a30); bx("body", "p", 0x8e2f24, .15, .09, .07, .1, .3, .19); rod("body", "p", PC.steelD, .008, .1, .06, .37, .19); }
    else if (type === "flamer") { for (const z of [-.045, .045]) { cy("body", "p", 0x7d3b1c, .042, .042, .23, -.125, .53, z, 0, 0, 0, 10); sp("body", "p", 0x7d3b1c, .042, -.125, .645, z); } rod("body", "p", PC.gun, .018, .34, .02, .46, .1); rod("body", "p", PC.orange, .012, .03, .36, .46, .1); }
    else if (!civ && !sneak) pack(PC.canvas);
    if (type === "rifle") { rod("body", "p", PC.woodD, .018, .17, -.03, .475, .09); rod("body", "p", PC.gun, .011, .26, .1, .482, .09); bx("body", "p", PC.gun, .035, .07, .018, .1, .44, .09); }
    else if (com) { rod("body", "p", PC.gun, .015, .36, .0, .475, .09); rod("body", "p", PC.black, .016, .1, .06, .505, .09); }
    else if (type === "rocket") { rod("body", "p", 0x3d4030, .034, .58, -.22, .67, .1); rod("body", "p", 0x5c5f48, .042, .07, .34, .67, .1, 0, .015); }
    else if (type === "grenadier") { for (let i = 0; i < 4; i++) sp("body", "p", 0x33382a, .022, .07, .42 + (i % 2) * .03, -.06 + i * .04); }
    else if (type === "thief") { k.add("body", "p", PC.canvas, new THREE.SphereGeometry(.09, 8, 7), -.13, .5, .05); }
    else if (type === "spy") bx("body", "p", PC.leather, .15, .1, .04, .04, .28, .18);
    k.mz = type === "rocket" ? .67 : .48; k.fs = type === "rocket" ? .42 : .38;
    return k.done();
  }

  /* ---------------- vehicles, aircraft, ships ---------------- */
  if (d) {
    switch (type) {
      case "ltank":
        tracks(.82, .19, .11, .2, 5); fender(.74, .12, .2, .2);
        prof("body", "p", "T", [[-.36, .1], [.3, .1], [.42, .19], [.2, .29], [-.3, .3], [-.38, .22]], .29);
        bx("body", "p", PC.black, .12, .012, .2, -.24, .3, 0);
        k.pivot("tur", -.02, .295, 0); castTur(.17, .13, .12, 0); gun(.02, .36, .12, .065, 0, 0);
        k.mz = .36; k.fs = .5; break;
      case "mtank":
        tracks(.96, .22, .13, .235, 6); fender(.88, .14, .235, .235);
        prof("body", "p", "T", [[-.43, .12], [.35, .12], [.49, .22], [.24, .33], [-.36, .34], [-.45, .26]], .35);
        for (let i = 0; i < 4; i++) bx("body", "p", PC.black, .02, .012, .24, -.38 + i * .045, .345, 0);
        bx("body", "p", PC.canvas, .13, .06, .1, -.32, .27, .24); bx("body", "p", PC.woodD, .3, .025, .025, .05, .26, -.25);
        k.pivot("tur", -.03, .335, 0); castTur(.23, .17, .15, 0); bx("tur", "p", "D", .12, .1, .2, -.24, .08, 0); gun(.027, .44, .17, .08, 0, 1);
        k.mz = .42; k.fs = .64; break;
      case "htank":
        tracks(1.04, .23, .15, .26, 5); fender(.96, .16, .245, .26);
        prof("body", "p", "T", [[-.46, .12], [.36, .11], [.54, .22], [.2, .35], [-.38, .35], [-.5, .25]], .38);
        for (const z of [-.12, .12]) cy("body", "p", PC.oliveD, .05, .05, .26, -.46, .33, z, 0, 0, Math.PI / 2, 10);
        bx("body", "p", PC.black, .16, .012, .26, -.28, .355, 0);
        k.pivot("tur", .0, .345, 0); castTur(.27, .21, .16, 0); gun(.027, .5, .19, .085, -.06, 0); gun(.027, .5, .19, .085, .06, 0); rod("tur", "p", PC.gun, .01, .16, -.1, .22, .1, .15);
        k.mz = .43; k.fs = .7; break;
      case "titan":
        tracks(1.26, .29, .19, .33, 6); fender(1.16, .2, .305, .33);
        for (const s of [-1, 1]) bx("body", "p", "D", 1.0, .12, .015, 0, .22, s * .43);
        prof("body", "p", "T", [[-.56, .16], [.44, .16], [.62, .29], [.32, .43], [-.48, .44], [-.6, .33]], .5);
        for (const z of [-.16, .16]) { vent(-.4, .43, z, .08); cy("body", "p", PC.gun, .03, .03, .14, -.58, .46, z, 0, 0, .4, 8); }
        k.pivot("tur", -.03, .435, 0); castTur(.34, .27, .2, 0); bx("tur", "p", "D", .2, .14, .32, -.34, .11, 0); gun(.034, .56, .25, .1, -.09, 1); gun(.034, .56, .25, .1, .09, 1);
        for (const s of [-1, 1]) { bx("tur", "p", PC.oliveD, .26, .12, .11, -.04, .19, s * .29); for (let i = 0; i < 4; i++) cy("tur", "p", PC.black, .02, .02, .01, .095, .165 + (i >> 1) * .05, s * (.265 + (i & 1) * .05), 0, 0, Math.PI / 2, 8); }
        k.mz = .54; k.fs = .84; break;
      case "buggy":
        for (const x of [.21, -.2]) for (const z of [-.15, .15]) wheel(x, z, .085, .06);
        prof("body", "p", "T", [[-.33, .11], [.32, .11], [.34, .22], [.1, .26], [.08, .2], [-.31, .2]], .27);
        bx("body", "p", "D", .16, .015, .3, .22, .205, 0); prof("body", "p", PC.glassD, [[.09, .25], [.1, .25], [.06, .36], [.05, .36]], .24);
        for (const z of [-.065, .065]) bx("body", "p", PC.canvas, .09, .08, .09, -.05, .24, z); cy("body", "p", PC.tyre, .075, .075, .05, -.36, .22, 0, 0, 0, Math.PI / 2, 12); cy("body", "p", PC.steelD, .012, .012, .22, -.2, .3, 0);
        for (const z of [-.09, .09]) cy("body", "g", 0xfff2c4, .02, .02, .01, .345, .19, z, 0, 0, Math.PI / 2, 8);
        k.pivot("tur", -.2, .41, 0); bx("tur", "p", PC.gun, .11, .05, .04, 0, .02, 0); rod("tur", "p", PC.gun, .011, .22, .04, .03, 0); bx("tur", "p", PC.steelD, .012, .11, .14, .05, .03, 0); sp("tur", "p", "D", .05, -.1, .05, 0); cy("tur", "p", "T", .055, .05, .13, -.1, -.05, 0);
        k.mz = .44; k.fs = .32; break;
      case "apc":
        tracks(.92, .2, .12, .21, 5);
        prof("body", "p", "T", [[-.44, .1], [.34, .1], [.48, .22], [.26, .38], [-.44, .38]], .42); bx("body", "p", "D", .84, .02, .44, -.02, .2, 0); bx("body", "p", PC.steelD, .015, .2, .28, -.447, .25, 0);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) bx("body", "p", PC.glassD, .06, .03, .01, -.3 + i * .18, .3, s * .214);
        k.pivot("tur", .06, .385, 0); cy("tur", "p", "D", .075, .09, .06, 0, .03, 0); rod("tur", "p", PC.gun, .012, .24, .05, .06, 0); bx("tur", "p", PC.steelD, .015, .08, .12, .07, .06, 0);
        k.mz = .45; k.fs = .32; break;
      case "arty":
        tracks(.86, .19, .12, .21, 6);
        prof("body", "p", "T", [[-.42, .11], [.32, .11], [.43, .2], [.3, .28], [-.4, .28]], .32); prof("body", "p", "D", [[-.36, .28], [.02, .28], [-.04, .42], [-.34, .42]], .36);
        rod("body", "p", PC.gun, .032, .74, -.08, .36, 0, .38); rod("body", "p", PC.gun, .048, .1, .53, .6, 0, .38); bx("body", "p", PC.steelD, .05, .1, .3, -.44, .16, 0);
        k.mz = .66; k.fs = .66; break;
      case "scud":
        for (const x of [-.4, -.2, .2, .4]) for (const z of [-.19, .19]) wheel(x, z, .1, .08);
        bx("body", "p", PC.oliveD, 1.06, .08, .3, 0, .2, 0); prof("body", "p", "T", [[.3, .22], [.56, .22], [.56, .34], [.48, .47], [.3, .47]], .42); prof("body", "p", PC.glassD, [[.555, .345], [.565, .345], [.49, .455], [.48, .455]], .36);
        for (const s of [-1, 1]) bx("body", "p", "T", .74, .12, .05, -.14, .28, s * .17);
        rod("body", "p", 0x8c9079, .09, .84, -.6, .4, 0, .06); rod("body", "p", "D", .09, .2, .235, .45, 0, .06, .01); for (let i = 0; i < 4; i++) bx("body", "p", PC.oliveD, .14, .012, .26, -.55, .4, 0, i * Math.PI / 4, 0, 0);
        k.mz = .5; k.fs = .3; break;
      case "minelayer":
        tracks(.88, .19, .12, .22, 5); prof("body", "p", "T", [[-.4, .11], [.34, .11], [.45, .22], [.36, .38], [.1, .4], [.08, .28], [-.42, .28]], .36); prof("body", "p", PC.glassD, [[.42, .27], [.43, .27], [.37, .37], [.36, .37]], .28);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) cy("body", "p", 0x3c3f30, .06, .06, .045, -.33 + i * .14, .3 + j * .05, 0, 0, 0, 0, 12); bx("body", "p", PC.yel, .06, .03, .3, -.46, .2, 0); bx("body", "p", PC.steelD, .14, .05, .2, -.5, .1, 0, 0, 0, .5);
        break;
      case "jammer":
        for (const x of [-.3, -.08, .3]) for (const z of [-.17, .17]) wheel(x, z, .09, .07);
        bx("body", "p", PC.oliveD, .82, .06, .26, 0, .17, 0); prof("body", "p", "T", [[.18, .18], [.42, .18], [.43, .3], [.36, .42], [.18, .42]], .36); bx("body", "p", PC.glassD, .01, .09, .3, .4, .35, 0, 0, 0, .5); bx("body", "p", "T", .52, .24, .36, -.13, .32, 0); bx("body", "p", "D", .53, .03, .37, -.13, .45, 0);
        k.pivot("spin", -.14, .48, 0); cy("spin", "p", PC.steelD, .02, .03, .14, 0, .07, 0); for (let i = -2; i <= 2; i++) bx("spin", "p", PC.white, .015, .2, .015, .03, .22, i * .07); bx("spin", "p", PC.white, .02, .02, .34, .02, .14, 0); bx("spin", "p", PC.white, .02, .02, .34, .02, .3, 0);
        break;
      case "shroud":
        for (const x of [-.3, -.08, .3]) for (const z of [-.17, .17]) wheel(x, z, .09, .07);
        bx("body", "p", PC.oliveD, .82, .06, .26, 0, .17, 0); prof("body", "p", "T", [[.18, .18], [.42, .18], [.43, .3], [.36, .42], [.18, .42]], .36); bx("body", "p", PC.glassD, .01, .09, .3, .4, .35, 0, 0, 0, .5); bx("body", "p", "T", .5, .1, .34, -.13, .25, 0);
        k.pivot("spin", -.13, .3, 0); cy("spin", "p", PC.steelD, .05, .1, .12, 0, .06, 0); cy("spin", "p", PC.black, .16, .16, .05, 0, .16, 0); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU2; cy("spin", "g", 0x8a6ad8, .03, .03, .12, Math.cos(a) * .12, .22, Math.sin(a) * .12); }
        break;
      case "harvester":
        tracks(1.04, .23, .15, .29, 6);
        prof("body", "p", "T", [[-.5, .2], [.22, .2], [.26, .52], [-.42, .52], [-.52, .4]], .5); prof("body", "p", "D", [[.2, .18], [.5, .18], [.52, .32], [.42, .5], [.2, .52]], .4); prof("body", "p", PC.glassD, [[.51, .34], [.52, .34], [.43, .49], [.42, .49]], .34);
        for (let i = 0; i < 4; i++) bx("body", "p", "D", .025, .3, .52, -.4 + i * .17, .37, 0); bx("body", "p", PC.black, .56, .02, .42, -.13, .515, 0);
        cy("body", "p", PC.steelD, .08, .08, .56, .6, .1, 0, Math.PI / 2, 0, 0, 10); for (let i = 0; i < 6; i++) bx("body", "p", PC.steel, .2, .025, .025, .6, .1, -.23 + i * .09, 0, 0, i); for (const s of [-1, 1]) bx("body", "p", PC.steelD, .3, .05, .03, .48, .16, s * .26, 0, 0, -.25);
        cy("body", "p", PC.gun, .025, .025, .2, .12, .6, -.18);
        k.pivot("cargo", -.13, .53, 0); k.add("cargo", "p", 0xb58a2a, new THREE.DodecahedronGeometry(.2, 0), -.06, 0, 0, .3, .4, 0, 1.2, .5, .95); k.add("cargo", "p", 0xd8b04a, new THREE.DodecahedronGeometry(.1, 0), .12, .06, -.06, 0, .5, 0);
        break;
      case "mcv":
        for (const x of [-.44, -.2, .16, .42]) for (const z of [-.25, .25]) wheel(x, z, .12, .1);
        bx("body", "p", PC.oliveD, 1.12, .1, .42, 0, .22, 0); prof("body", "p", "T", [[.24, .24], [.62, .24], [.64, .42], [.52, .62], [.24, .62]], .52); prof("body", "p", PC.glassD, [[.635, .44], [.645, .44], [.535, .605], [.525, .605]], .44);
        bx("body", "m", PC.steel, .76, .34, .5, -.18, .44, 0); bx("body", "p", "T", .78, .04, .52, -.18, .62, 0); bx("body", "p", "D", .05, .3, .52, -.55, .44, 0);
        bx("body", "p", PC.yel, .8, .05, .06, -.1, .69, .12); bx("body", "p", PC.yel, .06, .14, .1, -.46, .69, .12); cy("body", "p", PC.steelD, .1, .12, .06, -.34, .67, -.1); vent(.02, .635, -.12, .07);
        break;
      case "truck":
        for (const x of [-.27, .27]) for (const z of [-.15, .15]) wheel(x, z, .09, .07);
        bx("body", "p", PC.oliveD, .76, .06, .24, 0, .16, 0); prof("body", "p", "T", [[.12, .18], [.42, .18], [.42, .27], [.3, .29], [.26, .4], [.12, .4]], .3); prof("body", "p", PC.glassD, [[.3, .3], [.31, .3], [.27, .39], [.26, .39]], .24);
        k.add("body", "p", PC.canvas, new THREE.CylinderGeometry(.17, .17, .46, 14, 1, false, 0, Math.PI), -.14, .28, 0, 0, 0, Math.PI / 2, 1.15, 1, 1); bx("body", "p", "T", .48, .1, .35, -.14, .24, 0);
        break;
      case "hawk": case "bear": {
        const big = type === "bear", s = big ? 1.15 : 1;
        prof("body", "p", "T", [[-.3 * s, .02], [-.16, -.1 * s], [.24 * s, -.1 * s], [.4 * s, -.05], [.36 * s, .0], [.16 * s, .13 * s], [-.18, .14 * s]], .17 * s); prof("body", "p", PC.glassD, [[.34 * s, .0], [.37 * s, .01], [.18 * s, .145 * s], [.15 * s, .13 * s]], .13 * s);
        rod("body", "p", "T", .055, .56, -.24, .05, 0, Math.PI + 0, .025); prof("body", "p", "D", [[-.72, .04], [-.8, .24], [-.72, .24], [-.6, .06]], .02); bx("body", "p", "D", .09, .012, .24, -.62, .06, 0);
        prof("body", "p", "D", [[-.06, -.03], [.1, -.03], [.08, -.01], [-.06, -.01]], .56 * s); for (const z of [-.24, .24]) { rod("body", "p", PC.gun, .045, .22, -.08, -.07, z * s); if (big) rod("body", "p", 0x6a6d5c, .018, .2, -.02, -.1, z * .75); }
        cy("body", "p", "D", .06, .07, .2, -.04, .15 * s, .07, 0, 0, Math.PI / 2, 10); cy("body", "p", "D", .06, .07, .2, -.04, .15 * s, -.07, 0, 0, Math.PI / 2, 10); rod("body", "p", PC.black, .016, .2, .28 * s, -.11 * s, 0);
        for (const z of [-.1, .1]) wheel3(k, .14, -.19, z); wheel3(k, -.56, -.06, 0);
        k.pivot("rot", 0, .21 * s, 0); cy("rot", "p", PC.gun, .03, .04, .07, 0, -.01, 0);
        const nb = big ? 5 : 4; for (let i = 0; i < nb; i++) { const a = i / nb * TAU2; bx("rot", "p", 0x1c1d1e, .62, .008, .05, Math.cos(a) * .32, .03, Math.sin(a) * .32, 0, -a, 0); }
        k.pivot("trot", -.76, .17, .03); bx("trot", "p", 0x1c1d1e, .22, .02, .01, 0, 0, 0); bx("trot", "p", 0x1c1d1e, .02, .22, .01, 0, 0, 0);
        k.mz = -.06; k.fs = .35; break;
      }
      case "copter":
        prof("body", "p", "T", [[-.56, .0], [-.42, -.15], [.44, -.15], [.6, -.06], [.5, .08], [.36, .14], [-.4, .14]], .27); prof("body", "p", PC.glassD, [[.56, -.03], [.59, -.03], [.49, .09], [.44, .1]], .22);
        for (let i = 0; i < 4; i++) for (const s of [-1, 1]) cy("body", "p", PC.glassD, .03, .03, .01, -.28 + i * .17, .02, s * .137, Math.PI / 2, 0, 0, 8);
        prof("body", "p", "D", [[-.6, .1], [-.36, .1], [-.38, .34], [-.56, .34]], .12); prof("body", "p", "D", [[.3, .12], [.5, .1], [.46, .24], [.34, .24]], .12); for (const s of [-1, 1]) cy("body", "p", PC.steelD, .05, .05, .2, -.46, .2, s * .11, 0, 0, Math.PI / 2, 10);
        for (const [x, z] of [[.32, -.13], [.32, .13], [-.34, -.13], [-.34, .13]]) wheel3(k, x, -.2, z);
        k.pivot("rot", .4, .27, 0); k.pivot("rot2", -.47, .37, 0); for (const n of ["rot", "rot2"]) { cy(n, "p", PC.gun, .03, .03, .06, 0, 0, 0); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU2; bx(n, "p", 0x1c1d1e, .5, .008, .05, Math.cos(a) * .27, .03, Math.sin(a) * .27, 0, -a, 0); } }
        break;
      case "yak":
        rod("body", "p", "T", .075, .4, -.02, 0, 0, 0, .062); rod("body", "p", "T", .075, .46, -.02, 0, 0, Math.PI, .022); cy("body", "p", "D", .064, .04, .06, .41, 0, 0, 0, 0, -Math.PI / 2); sp("body", "p", PC.glassD, .055, -.02, .07, 0, 1.6, .9, .8);
        bx("body", "p", "T", .19, .018, .98, .07, -.03, 0); bx("body", "p", "D", .06, .02, .98, -.01, -.03, 0); bx("body", "p", "T", .1, .014, .34, -.43, .02, 0); prof("body", "p", "D", [[-.5, .02], [-.52, .19], [-.44, .19], [-.36, .03]], .014);
        for (const z of [-.3, .3]) { cy("body", "p", "L", .06, .06, .02, .07, -.028, z, 0, 0, 0, 12); rod("body", "p", PC.gun, .01, .1, .14, -.03, z * .6); }
        k.pivot("trot", .45, 0, 0); cy("body", "p", 0x3a3d40, .17, .17, .004, .45, 0, 0, 0, 0, Math.PI / 2, 18); for (const z of [-.13, .13]) wheel3(k, .1, -.13, z);
        k.mz = 0; k.fs = .3; break;
      case "mig":
        rod("body", "p", "T", .085, .42, -.05, 0, 0, 0, .06); rod("body", "p", "T", .085, .4, -.05, 0, 0, Math.PI, .06); cy("body", "p", PC.black, .062, .062, .01, .375, 0, 0, 0, 0, Math.PI / 2); rod("body", "p", "D", .035, .14, .34, 0, 0, 0, .003); sp("body", "p", PC.glassD, .055, .1, .07, 0, 1.9, .9, .8);
        for (const s of [-1, 1]) { k.add("body", "p", "T", flat([[.12, 0], [-.28, .46], [-.38, .46], [-.3, 0]], .018, s), 0, -.01, s * .05); k.add("body", "p", "D", flat([[-.34, 0], [-.5, .2], [-.56, .2], [-.48, 0]], .014, s), 0, .02, s * .04); rod("body", "p", PC.white, .016, .24, -.16, -.05, s * .28); cy("body", "p", "L", .05, .05, .02, -.2, .001, s * .26, 0, 0, 0, 12); }
        prof("body", "p", "D", [[-.28, .06], [-.5, .3], [-.58, .3], [-.44, .05]], .018); cy("body", "g", 0xff9a3a, .045, .045, .01, -.455, 0, 0, 0, 0, Math.PI / 2); wheel3(k, .22, -.13, 0); for (const z of [-.1, .1]) wheel3(k, -.12, -.13, z);
        k.mz = -.05; k.fs = .3; break;
      case "gunboat":
        k.add("body", "p", 0x5f666a, hullGeo(.92, .3, .2, .34), 0, -.08, 0); bx("body", "p", PC.woodD, .7, .012, .24, -.1, .12, 0); bx("body", "p", "T", .3, .12, .18, -.1, .18, 0); bx("body", "p", "T", .16, .08, .16, -.04, .28, 0); bx("body", "p", PC.glassD, .01, .04, .13, .045, .285, 0);
        cy("body", "p", PC.steelD, .008, .012, .26, -.12, .44, 0); bx("body", "p", PC.steelD, .01, .01, .12, -.12, .5, 0); cy("body", "p", PC.steelD, .035, .04, .1, -.24, .27, 0); for (const z of [-.06, .06]) cy("body", "p", 0x33362c, .025, .025, .06, -.38, .15, z, Math.PI / 2, 0, 0, 8);
        k.pivot("tur", .22, .12, 0); cy("tur", "p", "D", .06, .075, .07, 0, .035, 0); rod("tur", "p", PC.gun, .014, .24, .04, .05, 0);
        k.mz = .2; k.fs = .35; break;
      case "transport":
        k.add("body", "p", 0x565c5e, hullGeo(1.1, .5, .22, .12), 0, -.08, 0); bx("body", "p", PC.black, .78, .01, .38, .02, .142, 0);
        for (const s of [-1, 1]) bx("body", "p", "T", .94, .13, .035, -.03, .2, s * .23); prof("body", "p", "D", [[.44, .12], [.5, .12], [.56, .3], [.52, .3]], .42); bx("body", "p", "T", .16, .22, .38, -.44, .26, 0); bx("body", "p", PC.glassD, .01, .05, .3, -.355, .33, 0); cy("body", "p", PC.steelD, .01, .012, .2, -.46, .47, .1);
        break;
      case "destroyer":
        k.add("body", "p", 0x5a6167, hullGeo(1.34, .36, .24, .5), 0, -.08, 0); bx("body", "p", 0x4a4d4c, 1.0, .012, .3, -.14, .162, 0); bx("body", "p", "T", .4, .1, .24, -.06, .21, 0); prof("body", "p", "T", [[-.12, .26], [.14, .26], [.1, .37], [-.1, .37]], .18); bx("body", "p", PC.glassD, .012, .035, .15, .115, .345, 0);
        for (const x of [-.2, -.34]) prof("body", "p", "D", [[x - .05, .24], [x + .05, .24], [x + .02, .37], [x - .06, .37]], .1); cy("body", "p", PC.steelD, .008, .014, .32, -.02, .52, 0); bx("body", "p", PC.steelD, .01, .01, .18, -.02, .6, 0); bx("body", "p", "D", .13, .08, .13, -.5, .2, 0); rod("body", "p", PC.gun, .016, .2, -.56, .21, 0, Math.PI);
        k.pivot("tur", .33, .165, 0); prof("tur", "p", "D", [[-.1, 0], [.1, 0], [.06, .1], [-.1, .1]], .16); for (const z of [-.03, .03]) rod("tur", "p", PC.gun, .015, .28, .06, .06, z);
        k.mz = .23; k.fs = .5; break;
      case "cruiser":
        k.add("body", "p", 0x545b61, hullGeo(1.66, .46, .28, .62), 0, -.08, 0); bx("body", "p", PC.woodD, 1.3, .012, .36, -.12, .2, 0); bx("body", "p", "T", .5, .12, .3, -.1, .26, 0); prof("body", "p", "T", [[-.12, .32], [.16, .32], [.11, .56], [-.08, .56]], .18); bx("body", "p", PC.glassD, .012, .035, .15, .13, .5, 0);
        for (const x of [-.2, -.34]) prof("body", "p", "D", [[x - .06, .3], [x + .06, .3], [x + .03, .52], [x - .06, .52]], .13); cy("body", "p", PC.steelD, .01, .018, .36, .0, .72, 0); bx("body", "p", PC.steelD, .012, .012, .24, 0, .8, 0);
        prof("body", "p", "D", [[-.7, .2], [-.46, .2], [-.46, .31], [-.66, .31]], .24); for (const z of [-.07, 0, .07]) rod("body", "p", PC.gun, .018, .3, -.62, .27, z, Math.PI);
        k.pivot("tur", .4, .2, 0); prof("tur", "p", "D", [[-.14, 0], [.15, 0], [.09, .12], [-.14, .12]], .26); for (const z of [-.07, 0, .07]) rod("tur", "p", PC.gun, .021, .4, .1, .07, z);
        k.mz = .29; k.fs = .8; break;
      case "sub": {
        const c = 0x2a2e30; k.add("body", "p", c, new THREE.SphereGeometry(.13, 16, 10), 0, .0, 0, 0, 0, 0, 5, 1, 1); bx("body", "p", 0x35393a, .86, .02, .09, 0, .115, 0);
        prof("body", "p", c, [[-.14, .1], [.16, .1], [.12, .28], [-.1, .28]], .085); bx("body", "p", "T", .2, .02, .09, .01, .285, 0); bx("body", "p", "T", .1, .06, .09, .02, .2, 0); cy("body", "p", PC.black, .008, .008, .16, 0, .36, 0); bx("body", "p", c, .09, .014, .34, -.54, .02, 0); prof("body", "p", c, [[-.62, .0], [-.6, .16], [-.52, .16], [-.46, .06]], .014);
        k.mz = 0; k.fs = .5; break;
      }
    }
    return k.done();
  }

  /* ---------------- buildings ---------------- */
  switch (B[type] && B[type].fake || type) {
    case "yard":
      slab(3, 3);
      bx("body", "m", PC.steel, 1.7, .78, 1.25, 1.05, .47, 1.75); prof("body", "m", "T", [[-.9, 0], [.9, 0], [.9, .06], [0, .34], [-.9, .06]], 1.3, 1.75, 0, 1.05, .86);
      bx("body", "p", PC.black, .92, .52, .03, 1.05, .34, 2.385); for (const x of [.56, 1.54]) bx("body", "p", PC.yel, .05, .56, .05, x, .36, 2.4); bx("body", "p", PC.yel, 1.03, .05, .05, 1.05, .64, 2.4);
      bx("body", "s", PC.conc, .82, 1.0, .9, 2.4, .56, 1.0, 0, 0, 0, .8); bx("body", "p", "T", .86, .07, .94, 2.4, 1.09, 1.0); win(3, 2.15, .8, 1.456, .25); win(3, 2.15, .45, 1.456, .25); vent(2.55, 1.12, .8, .12); cy("body", "p", PC.steelD, .01, .014, .5, 2.15, 1.36, .7); lamp(2.15, 1.62, .7);
      for (const [x, z] of [[.3, .3], [.6, .3], [.3, .6], [.6, .6]]) bx("body", "p", PC.yel, .035, 1.5, .035, x, .82, z); for (let i = 0; i < 4; i++) { bx("body", "p", PC.yel, .3, .02, .02, .45, .3 + i * .38, .6, 0, 0, i % 2 ? .6 : -.6); bx("body", "p", PC.yel, .02, .02, .3, .6, .3 + i * .38, .45, i % 2 ? .6 : -.6, 0, 0); }
      k.pivot("spin", .45, 1.62, .45); bx("spin", "p", PC.steelD, .3, .16, .26, 0, 0, 0); for (const z of [-.05, .05]) { bx("spin", "p", PC.yel, 1.6, .03, .03, .55, .1, z); bx("spin", "p", PC.yel, 1.3, .025, .025, .7, .2, 0); } bx("spin", "p", PC.concD, .2, .16, .2, -.3, .08, 0); bx("spin", "p", PC.black, .012, .6, .012, 1.2, -.2, 0); bx("spin", "p", PC.steelD, .07, .07, .07, 1.2, -.5, 0);
      for (let i = 0; i < 3; i++) bx("body", "p", PC.woodD, .5, .05, .08, 2.4, .11 + i * .05, 2.2 + i * .06); break;
    case "power":
      slab(2, 2); bx("body", "s", PC.brick, 1.0, .62, 1.5, .68, .38, 1.05, 0, 0, 0, .5); prof("body", "p", "T", [[-.54, 0], [.54, 0], [.54, .05], [0, .24], [-.54, .05]], 1.54, 1.05, 0, .68, .69); winX(4, 1.187, .45, .5, .35, .16, .16);
      cy("body", "s", PC.concL, .22, .3, 1.35, 1.52, .73, .55); cy("body", "p", "T", .232, .236, .09, 1.52, 1.25, .55); cy("body", "p", PC.black, .18, .18, .012, 1.52, 1.41, .55);
      cy("body", "p", PC.steelD, .2, .2, .62, 1.5, .3, 1.4, Math.PI / 2, 0, 0, 14); for (const z of [1.2, 1.6]) cy("body", "p", PC.steel, .215, .215, .04, 1.5, .3, z, Math.PI / 2, 0, 0, 14); bx("body", "p", PC.steelD, .3, .08, .08, 1.25, .3, 1.4); lamp(1.5, .54, 1.4, 0x6fe0ff); break;
    case "apower":
      slab(3, 2); bx("body", "s", PC.brick, 1.5, .72, 1.4, 1.0, .43, 1.1, 0, 0, 0, .5); for (let i = 0; i < 2; i++) prof("body", "p", "T", [[-.38, 0], [.38, 0], [.38, .05], [0, .22], [-.38, .05]], 1.44, 1.1, 0, .63 + i * .75, .79); win(5, .45, .5, 1.806, .27, .14, .16);
      for (const z of [.55, 1.42]) { cy("body", "s", PC.concL, .27, .38, 1.5, 2.4, .8, z); cy("body", "p", "T", .282, .29, .1, 2.4, 1.36, z); cy("body", "p", PC.black, .22, .22, .012, 2.4, 1.556, z); } for (const x of [.3, .62]) { cy("body", "p", PC.steelD, .09, .09, .42, x, .27, .24); lamp(x, .52, .24, 0x6fe0ff); } bx("body", "p", PC.steelD, .5, .1, .1, 1.92, .4, 1.0); break;
    case "refinery":
      slab(3, 3); bx("body", "s", PC.conc, 1.25, .95, 1.15, .82, .54, .8, 0, 0, 0, .8); bx("body", "p", "T", 1.29, .08, 1.19, .82, 1.03, .8); win(4, .42, .75, 1.386, .27); win(4, .42, .42, 1.386, .27); vent(.55, 1.07, .55, .13); cy("body", "s", PC.concL, .1, .13, 1.2, 1.15, 1.5, .5); cy("body", "p", "T", .11, .112, .08, 1.15, 1.95, .5);
      for (const z of [.55, 1.4]) { cy("body", "m", PC.steel, .37, .37, .85, 2.35, .5, z, 0, 0, 0, 20); cy("body", "p", "T", .375, .375, .07, 2.35, .7, z, 0, 0, 0, 20); k.add("body", "p", PC.steelD, new THREE.ConeGeometry(.38, .2, 20), 2.35, 1.02, z); } bx("body", "p", PC.steelD, .95, .1, .16, 1.75, 1.02, .75, 0, 0, .12); bx("body", "p", PC.steelD, .08, .7, .08, 1.62, .5, .75);
      prof("body", "p", PC.steelD, [[-.45, 0], [.45, 0], [.3, .34], [-.3, .34]], .3, 1.78, 0, 1.5, .08); bx("body", "p", PC.black, .56, .03, .2, 1.5, .42, 1.78);
      bx("body", "s", PC.concD, 1.7, .03, .9, 1.5, .09, 2.46); for (const z of [2.04, 2.88]) bx("body", "p", PC.yel, 1.7, .012, .05, 1.5, .11, z); for (const x of [.6, 2.4]) { cy("body", "p", PC.steelD, .02, .02, .5, x, .32, 2.86); lamp(x, .58, 2.86, 0xffc24a); } break;
    case "oresilo":
      bx("body", "s", PC.conc, .92, .2, .92, .5, 0, .5, 0, 0, 0, .8); cy("body", "m", PC.steel, .36, .36, .5, .5, .34, .5, 0, 0, 0, 18); cy("body", "p", "T", .37, .37, .07, .5, .5, .5, 0, 0, 0, 18); cy("body", "p", PC.black, .31, .31, .012, .5, .595, .5, 0, 0, 0, 18); bx("body", "p", PC.steelD, .03, .5, .1, .88, .34, .5);
      k.pivot("cargo", .5, .5, .5); k.add("cargo", "p", 0xb58a2a, new THREE.DodecahedronGeometry(.27, 0), 0, 0, 0, .2, .4, 0, 1, .55, 1); k.add("cargo", "p", 0xd8b04a, new THREE.DodecahedronGeometry(.12, 0), .08, .12, -.06); break;
    case "barracks":
      slab(2, 2); bx("body", "s", PC.brick, 1.5, .5, .8, .95, .32, .62, 0, 0, 0, .5); prof("body", "m", "T", [[-.46, 0], [.46, 0], [0, .36]], 1.6, .62, Math.PI / 2, .95, .56); win(4, .42, .36, 1.026, .34, .12, .12); bx("body", "p", PC.black, .18, .3, .012, .95, .24, 1.03);
      k.add("body", "p", PC.canvas, new THREE.CylinderGeometry(.24, .24, .62, 3, 1), .5, .2, 1.5, 0, 0, Math.PI / 2); k.add("body", "p", PC.oliveD, new THREE.CylinderGeometry(.24, .24, .62, 3, 1), 1.28, .2, 1.5, 0, 0, Math.PI / 2); for (let i = 0; i < 5; i++) sp("body", "p", PC.sand, .07, 1.78, .12, .95 + i * .13, .8, .6, 1.1); flag(1.8, .22, 1.0); break;
    case "kennel":
      bx("body", "s", PC.conc, .92, .2, .92, .5, 0, .5, 0, 0, 0, .8); bx("body", "p", PC.wood, .6, .3, .4, .5, .25, .3); prof("body", "p", "T", [[-.27, 0], [.27, 0], [0, .18]], .66, .3, Math.PI / 2, .5, .4); for (const x of [.35, .65]) cy("body", "p", PC.black, .07, .07, .012, x, .24, .505, Math.PI / 2, 0, 0, 12);
      for (const [x, z, w, dd] of [[.5, .9, .8, .012], [.1, .72, .012, .36], [.9, .72, .012, .36]]) { for (let i = 0; i < 3; i++) bx("body", "p", PC.steel, w, .01, dd, x, .16 + i * .07, z); } for (const x of [.1, .5, .9]) cy("body", "p", PC.steelD, .012, .012, .28, x, .22, .9, 0, 0, 0, 6); break;
    case "factory":
      slab(3, 3); bx("body", "m", PC.steel, 2.6, .9, 1.9, 1.5, .53, 1.12); for (let i = 0; i < 3; i++) { prof("body", "p", "T", [[-.44, 0], [.44, 0], [.44, .04], [-.4, .36], [-.44, .36]], 1.94, 1.12, 0, .63 + i * .87, .97); bx("body", "g", 0xbfd6dd, .012, .24, 1.7, .185 + i * .87, 1.16, 1.12); }
      k.pivot("door", 1.5, .4, 2.085); bx("door", "m", PC.steelD, 1.3, .64, .03, 0, 0, 0, 0, 0, Math.PI / 2 * 0); bx("body", "p", PC.black, 1.3, .64, .01, 1.5, .4, 2.07); for (const x of [.8, 2.2]) bx("body", "p", PC.yel, .07, .74, .06, x, .44, 2.1); bx("body", "p", PC.yel, 1.47, .07, .06, 1.5, .8, 2.1); lamp(.8, .87, 2.12, 0xffa53a); lamp(2.2, .87, 2.12, 0xffa53a);
      bx("body", "s", PC.concD, 1.5, .03, .8, 1.5, .09, 2.52); cy("body", "s", PC.brickD, .1, .13, .7, .42, 1.6, .4); cy("body", "p", PC.black, .08, .08, .01, .42, 1.955, .4); bx("body", "p", PC.steelD, .4, .3, .5, 2.65, .22, 2.4); bx("body", "p", PC.rust, .5, .12, .3, .4, .14, 2.5); break;
    case "shipyard":
      bx("body", "s", PC.conc, 3, .4, .7, 1.5, 0, .35, 0, 0, 0, .8); for (const x of [.25, 2.75]) { bx("body", "s", PC.conc, .5, .4, 2.3, x, 0, 1.85, 0, 0, 0, .8); bx("body", "p", PC.yel, .5, .012, .05, x, .206, 2.95); for (let i = 0; i < 4; i++) cy("body", "p", PC.tyre, .06, .06, .05, x + (x < 1 ? .27 : -.27), .05, .95 + i * .55, 0, 0, Math.PI / 2, 10); lamp(x, .24, 2.85, 0xffc24a); }
      bx("body", "m", PC.steel, 1.4, .55, .5, 1.5, .46, .3); prof("body", "p", "T", [[-.3, 0], [.3, 0], [0, .2]], 1.46, .3, Math.PI / 2, 1.5, .73); win(5, 1.0, .5, .556, .25);
      for (const x of [.25, 2.75]) { bx("body", "p", PC.yel, .06, 1.1, .06, x - .12, .75, 1.3); bx("body", "p", PC.yel, .06, 1.1, .06, x + .12, .75, 1.3); } bx("body", "p", PC.yel, 2.8, .1, .08, 1.5, 1.32, 1.3); bx("body", "p", "D", .24, .14, .2, 1.9, 1.24, 1.3); bx("body", "p", PC.black, .012, .5, .012, 1.9, .95, 1.3); break;
    case "subpen":
      for (const x of [.22, 1.5, 2.78]) bx("body", "s", PC.conc, .44, .95, 2.6, x, .28, 1.4, 0, 0, 0, .8); bx("body", "s", PC.concD, 3, .22, 2.6, 1.5, .84, 1.4, 0, 0, 0, .8); bx("body", "s", PC.conc, 3, .95, .3, 1.5, .28, .2, 0, 0, 0, .8); bx("body", "p", "T", 3.02, .1, .06, 1.5, .84, 2.71); bx("body", "p", "T", 1.4, .04, 1.2, 1.5, .96, 1.2); vent(.6, .95, .7, .16); vent(2.4, .95, .7, .16);
      for (const x of [.86, 2.14]) bx("body", "g", 0xffb95a, .5, .03, .03, x, .66, 2.6); cy("body", "p", PC.steelD, .012, .016, .5, 2.6, 1.2, 2.2); lamp(2.6, 1.46, 2.2); break;
    case "radar":
      slab(2, 2); bx("body", "s", PC.conc, 1.5, .5, 1.3, .92, .32, .85, 0, 0, 0, .8); bx("body", "p", "T", 1.54, .06, 1.34, .92, .59, .85); win(4, .45, .38, 1.506, .3); cy("body", "p", PC.steelD, .5, .56, .16, .82, .69, .82, 0, 0, 0, 20); k.add("body", "p", 0xcfd0c8, new THREE.IcosahedronGeometry(.56, 1), .82, 1.1, .82);
      k.pivot("spin", 1.6, 1.0, 1.55); cy("body", "p", PC.steelD, .03, .05, .9, 1.6, .5, 1.55); k.add("spin", "p", PC.white, new THREE.SphereGeometry(.3, 14, 6, 0, TAU2, 0, .95), -.13, .1, 0, 0, 0, -Math.PI / 2 - .3); rod("spin", "p", PC.steelD, .01, .22, .0, .05, 0, .3); lamp(.82, 1.68, .82); break;
    case "depot":
      bx("body", "s", PC.concD, 2.9, .3, 2.9, 1.5, -.1, 1.5, 0, 0, 0, .8); bx("body", "p", 0x35373a, 1.9, .02, 1.9, 1.5, .06, 1.5); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; bx("body", "p", PC.yel, .06, .012, 1.9, 1.5 + Math.cos(a) * .95, .075, 1.5 + Math.sin(a) * .95, 0, i % 2 ? Math.PI / 2 : 0, 0); }
      for (const [x, z] of [[.2, .2], [2.8, .2], [.2, 2.8], [2.8, 2.8]]) { bx("body", "p", "T", .22, .34, .22, x, .2, z); lamp(x, .4, z, 0x66e07a); } bx("body", "m", PC.steel, .3, .3, .9, .2, .2, 1.4); bx("body", "p", "T", .32, .03, .92, .2, .37, 1.4); bx("body", "p", PC.yel, .06, .7, .06, 2.75, .4, 1.3); bx("body", "p", PC.yel, .7, .05, .05, 2.45, .74, 1.3); bx("body", "p", PC.black, .01, .3, .01, 2.14, .58, 1.3);
      bx("body", "p", PC.steelD, .1, .025, 1.2, 1.2, .08, 1.5); bx("body", "p", PC.steelD, .1, .025, 1.2, 1.8, .08, 1.5); break;
    case "helipad":
      bx("body", "s", PC.conc, 1.94, .5, 1.94, 1, -.12, 1, 0, 0, 0, .8); cy("body", "p", 0x34373a, .84, .84, .03, 1, .14, 1, 0, 0, 0, 28); cy("body", "p", PC.yel, .8, .8, .012, 1, .153, 1, 0, 0, 0, 28); cy("body", "p", 0x34373a, .74, .74, .012, 1, .157, 1, 0, 0, 0, 28);
      bx("body", "p", PC.white, .09, .012, .6, .82, .168, 1); bx("body", "p", PC.white, .09, .012, .6, 1.18, .168, 1); bx("body", "p", PC.white, .3, .012, .09, 1, .168, 1); for (const [x, z] of [[.12, .12], [1.88, .12], [.12, 1.88], [1.88, 1.88]]) { bx("body", "p", "T", .16, .08, .16, x, .16, z); lamp(x, .22, z, 0x66e07a); } cy("body", "p", PC.steelD, .1, .1, .3, 1.78, .28, .42); cy("body", "p", "T", .102, .102, .06, 1.78, .36, .42); break;
    case "airfield":
      bx("body", "s", 0x4a4c4d, 2.94, .3, 1.94, 1.5, -.1, 1, 0, 0, 0, 1); for (let i = 0; i < 6; i++) bx("body", "p", PC.white, .24, .01, .05, .35 + i * .42, .055, 1.12); for (const z of [.72, 1.52]) bx("body", "p", PC.yel, 2.7, .01, .025, 1.5, .055, z); for (let i = 0; i < 5; i++) { lamp(.3 + i * .6, .07, 1.62, 0x6fb0ff); lamp(.3 + i * .6, .07, .64, 0x6fb0ff); }
      bx("body", "s", PC.brick, .5, .34, .4, .42, .2, .3, 0, 0, 0, .5); bx("body", "s", PC.conc, .22, .8, .22, .42, .5, .28); k.add("body", "p", PC.glassD, new THREE.CylinderGeometry(.24, .18, .18, 8), .42, .98, .28); k.add("body", "p", "T", new THREE.CylinderGeometry(.27, .27, .05, 8), .42, 1.09, .28); cy("body", "p", PC.steelD, .008, .008, .3, .42, 1.26, .28); lamp(.42, 1.42, .28);
      k.add("body", "m", PC.steel, new THREE.CylinderGeometry(.34, .34, .95, 16, 1, false, 0, Math.PI), 2.3, .06, .34, 0, 0, Math.PI / 2, .9, 1, .85); bx("body", "p", "T", .97, .05, .1, 2.3, .38, .34); flag(.9, .2, .7); break;
    case "tech":
      slab(2, 2); bx("body", "s", PC.concL, 1.6, .75, 1.2, 1, .44, .8, 0, 0, 0, .8); bx("body", "p", "T", 1.64, .06, 1.24, 1, .84, .8); win(5, .4, .6, 1.406, .3, .18, .1); win(5, .4, .3, 1.406, .3, .18, .1); dome("body", "p", PC.steel, .4, 1.3, .86, .72, .9); bx("body", "p", PC.black, .06, .36, .3, 1.55, 1.02, .72, 0, 0, .5); cy("body", "m", PC.steel, .2, .2, .6, .5, 1.15, .6); cy("body", "g", 0x7fd4ff, .205, .205, .05, .5, 1.3, .6); cy("body", "p", PC.steelD, .01, .014, .5, .5, 1.68, .6); lamp(.5, 1.94, .6);
      bx("body", "s", PC.conc, .7, .3, .4, 1, .2, 1.62); bx("body", "p", "T", .74, .04, .44, 1, .36, 1.62); break;
    case "warp":
      slab(2, 2); bx("body", "s", PC.conc, 1.5, .3, 1.5, 1, .2, 1, 0, 0, 0, .8); bx("body", "p", "T", 1.54, .05, 1.54, 1, .36, 1); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU2 + .785; prof("body", "p", PC.steelD, [[.36, 0], [.72, 0], [.66, .5], [.5, .62], [.52, .4]], .1, 1, -a, 1, .36); }
      sp("body", "p", 0x3c4d63, .42, 1, .98, 1); k.pivot("spin", 1, .98, 1); k.add("spin", "g", 0x7fd4ff, new THREE.TorusGeometry(.5, .022, 6, 30), 0, 0, 0, Math.PI / 2 + .3, 0, 0); k.add("spin", "g", 0x7fd4ff, new THREE.TorusGeometry(.5, .022, 6, 30), 0, 0, 0, .5, 0, 0); break;
    case "shield":
      slab(2, 2); cy("body", "s", PC.conc, .74, .84, .34, 1, .22, 1, 0, 0, 0, 8); cy("body", "p", "T", .77, .77, .05, 1, .4, 1, 0, 0, 0, 8); dome("body", "p", PC.steelD, .56, 1, .42, 1, .85); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU2; bx("body", "p", PC.rust, .06, .5, .08, 1 + Math.cos(a) * .52, .62, 1 + Math.sin(a) * .52, 0, -a, .35); }
      k.add("body", "p", PC.steel, new THREE.CylinderGeometry(.02, .12, .7, 8), 1, 1.2, 1); k.pivot("spin", 1, 1.3, 1); k.add("spin", "g", 0xff4a3a, new THREE.TorusGeometry(.24, .025, 6, 24), 0, 0, 0, Math.PI / 2 + .15, 0, 0); k.add("body", "g", 0xff6a4a, new THREE.SphereGeometry(.07, 10, 8), 1, 1.58, 1); break;
    case "silo":
      bx("body", "s", PC.conc, 1.92, .42, .92, 1, .06, .5, 0, 0, 0, .8); bx("body", "p", "T", 1.94, .04, .94, 1, .16, .5); cy("body", "p", PC.steelD, .34, .36, .1, .62, .3, .5, 0, 0, 0, 20); cy("body", "p", PC.black, .27, .27, .012, .62, .356, .5, 0, 0, 0, 20);
      k.pivot("mis", .62, 0, .5); cy("mis", "p", PC.white, .13, .13, .8, 0, .4, 0); cy("mis", "p", PC.red, .012, .13, .28, 0, .94, 0); cy("mis", "p", "D", .132, .132, .06, 0, .7, 0);
      k.pivot("doorL", .62, .37, .5); bx("doorL", "p", PC.steelD, .56, .035, .28, 0, 0, -.14); bx("doorL", "p", PC.yel, .56, .04, .03, 0, 0, -.015); k.pivot("doorR", .62, .37, .5); bx("doorR", "p", PC.steelD, .56, .035, .28, 0, 0, .14); bx("doorR", "p", PC.yel, .56, .04, .03, 0, 0, .015);
      bx("body", "s", PC.concL, .5, .36, .6, 1.55, .44, .46); win(3, 1.42, .46, .766, .13, .07, .06); cy("body", "p", PC.steelD, .01, .012, .5, 1.72, .86, .3); lamp(1.72, 1.12, .3); break;
    case "gapgen":
      bx("body", "s", PC.conc, .92, .3, .92, .5, .02, .5, 0, 0, 0, .8); bx("body", "p", "T", .7, .1, .7, .5, .2, .5); for (const [x, z] of [[.28, .28], [.72, .28], [.28, .72], [.72, .72]]) rod("body", "p", PC.steelD, .02, 1.1, x, .2, z, Math.PI / 2 - .0); bx("body", "p", PC.steelD, .5, .03, .5, .5, .75, .5); k.pivot("spin", .5, 1.3, .5); cy("spin", "p", PC.black, .26, .26, .08, 0, 0, 0, 0, 0, 0, 16); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU2; cy("spin", "g", 0x8a6ad8, .035, .035, .2, Math.cos(a) * .19, .1, Math.sin(a) * .19); } break;
    case "sandbag": case "fence": case "wall": {
      if (type === "sandbag") { for (const [x, y, z] of [[.4, .07, .5], [.6, .07, .5], [.5, .19, .5], [.5, .07, .62], [.5, .07, .38]]) sp("body", "p", (x + y) % .2 > .1 ? PC.sand : 0x8b7a58, .13, x, y, z, 1, .55, .75);
        for (const [n, ax, dx, dz] of [["aE", 1, 1, 0], ["aW", 1, -1, 0], ["aS", 0, 0, 1], ["aN", 0, 0, -1]]) for (let i = 0; i < 4; i++) { const o = .2 + (i % 2) * .2 + (i > 1 ? .06 : 0), yy = i > 1 ? .19 : .07; sp(n, "p", i % 2 ? PC.sand : 0x8b7a58, .13, .5 + dx * o, yy, .5 + dz * o, ax ? 1 : .75, .55, ax ? .75 : 1); } }
      else if (type === "fence") { cy("body", "p", PC.woodD, .025, .03, .5, .5, .25, .5, 0, 0, 0, 6); for (const [n, dx, dz] of [["aE", 1, 0], ["aW", -1, 0], ["aS", 0, 1], ["aN", 0, -1]]) { for (let i = 0; i < 3; i++) bx(n, "p", PC.steel, dx ? .5 : .008, .008, dx ? .008 : .5, .5 + dx * .25, .13 + i * .14, .5 + dz * .25); k.add(n, "p", PC.steelD, new THREE.TorusGeometry(.09, .006, 4, 10), .5 + dx * .25, .44, .5 + dz * .25, 0, dx ? Math.PI / 2 : 0, 0); } }
      else { bx("body", "s", PC.concL, .36, .6, .36, .5, .28, .5, 0, 0, 0, .8); bx("body", "p", "D", .4, .05, .4, .5, .6, .5); bx("aE", "s", PC.conc, .5, .48, .24, .75, .22, .5, 0, 0, 0, .8); bx("aW", "s", PC.conc, .5, .48, .24, .25, .22, .5, 0, 0, 0, .8); bx("aS", "s", PC.conc, .24, .48, .5, .5, .22, .75, 0, 0, 0, .8); bx("aN", "s", PC.conc, .24, .48, .5, .5, .22, .25, 0, 0, 0, .8); }
      break;
    }
    case "pillbox":
      cy("body", "s", PC.conc, .4, .47, .34, .5, .15, .5, 0, 0, 0, 8); cy("body", "p", PC.black, .405, .405, .06, .5, .29, .5, 0, 0, 0, 8); cy("body", "s", PC.concL, .34, .45, .1, .5, .37, .5, 0, 0, 0, 8); cy("body", "p", "T", .2, .24, .05, .5, .44, .5, 0, 0, 0, 8); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU2; sp("body", "p", PC.sand, .08, .5 + Math.cos(a) * .46, .04, .5 + Math.sin(a) * .46, 1, .6, 1); }
      k.mz = .29; k.fs = .42; break;
    case "hbox":
      k.add("body", "p", 0x55583a, new THREE.SphereGeometry(.47, 12, 7, 0, TAU2, 0, Math.PI / 2), .5, -.02, .5, 0, 0, 0, 1, .55, 1); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU2; k.add("body", "p", i % 2 ? 0x3e4a28 : 0x4c5630, new THREE.DodecahedronGeometry(.12, 0), .5 + Math.cos(a) * .4, .08, .5 + Math.sin(a) * .4, a, a, 0); } bx("body", "p", PC.black, .3, .03, .02, .5, .13, .96); k.mz = .16; k.fs = .45; break;
    case "turret":
      cy("body", "s", PC.conc, .42, .48, .26, .5, .1, .5, 0, 0, 0, 12); cy("body", "p", PC.steelD, .32, .34, .05, .5, .25, .5, 0, 0, 0, 16);
      k.pivot("tur", .5, .27, .5); prof("tur", "p", "T", [[-.24, 0], [.2, 0], [.26, .1], [.06, .22], [-.22, .22]], .36); bx("tur", "p", "D", .14, .03, .16, -.1, .235, 0); rod("tur", "p", PC.gun, .035, .5, .18, .12, 0); rod("tur", "p", PC.gun, .052, .1, .58, .12, 0); k.mz = .39; k.fs = .66; break;
    case "flakgun":
      bx("body", "s", PC.conc, .92, .3, 1.92, .5, .04, 1, 0, 0, 0, .8); cy("body", "p", PC.steelD, .32, .36, .08, .5, .22, .75, 0, 0, 0, 16); bx("body", "s", PC.concL, .5, .24, .4, .5, .3, 1.62); bx("body", "p", "T", .54, .04, .44, .5, .44, 1.62); for (let i = 0; i < 3; i++) bx("body", "p", PC.oliveD, .1, .07, .2, .3 + i * .2, .22, 1.28);
      k.pivot("tur", .5, .27, .75); prof("tur", "p", "T", [[-.22, 0], [.16, 0], [.16, .2], [-.12, .28]], .34); for (const z of [-.09, .09]) { rod("tur", "p", PC.gun, .024, .56, .0, .2, z, .85); rod("tur", "p", PC.gun, .035, .08, .33, .575, z, .85); } k.mz = .7; k.fs = .4; break;
    case "ftower":
      cy("body", "s", PC.conc, .42, .47, .3, .5, .12, .5, 0, 0, 0, 8); cy("body", "p", PC.steelD, .26, .32, .5, .5, .5, .5, 0, 0, 0, 12); cy("body", "p", "T", .3, .3, .07, .5, .62, .5, 0, 0, 0, 12); dome("body", "p", PC.rust, .27, .5, .75, .5, .7); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU2; rod("body", "p", PC.gun, .035, .16, .5 + Math.cos(a) * .26 - (Math.abs(Math.cos(a)) > .5 ? (Math.cos(a) < 0 ? .16 : 0) : .08), .72, .5 + Math.sin(a) * .34); } cy("body", "p", 0x7d3b1c, .09, .09, .34, .84, .24, .2); cy("body", "p", 0x7d3b1c, .09, .09, .34, .18, .24, .84); lamp(.5, .97, .5, 0xffa02a);
      k.mz = .72; k.fs = .36; break;
    case "zap":
      bx("body", "s", PC.conc, .92, .3, 1.92, .5, .04, 1, 0, 0, 0, .8); bx("body", "p", "T", .5, .3, .5, .5, .32, 1.55); bx("body", "p", PC.steelD, .54, .04, .54, .5, .48, 1.55); lamp(.5, .54, 1.55, 0x7fd4ff); for (const x of [.36, .64]) rod("body", "p", PC.rust, .02, .3, x, .42, 1.2, Math.PI / 2);
      cy("body", "s", PC.concD, .28, .34, .16, .5, .24, .6, 0, 0, 0, 12); cy("body", "p", PC.steelD, .09, .2, 1.2, .5, .9, .6, 0, 0, 0, 12); for (let i = 0; i < 6; i++) k.add("body", "p", PC.rust, new THREE.TorusGeometry(.24 - i * .022, .028, 6, 18), .5, .42 + i * .15, .6, Math.PI / 2, 0, 0); k.add("body", "p", PC.steel, new THREE.TorusGeometry(.2, .05, 8, 20), .5, 1.44, .6, Math.PI / 2, 0, 0); k.add("body", "g", 0x9fdcff, new THREE.SphereGeometry(.15, 14, 10), .5, 1.56, .6); k.mz = 1.56; k.fs = 0; break;
    case "sam":
      bx("body", "s", PC.conc, 1.92, .3, .92, 1, .04, .5, 0, 0, 0, .8); bx("body", "s", PC.concL, .5, .22, .5, .4, .28, .5); bx("body", "p", "T", .54, .04, .54, .4, .41, .5); cy("body", "p", PC.steelD, .32, .34, .06, 1.35, .21, .5, 0, 0, 0, 16);
      k.pivot("tur", 1.35, .25, .5); bx("tur", "p", "D", .2, .16, .36, 0, .08, 0); for (const z of [-.18, .18]) for (const y of [0, .11]) { rod("tur", "p", PC.white, .035, .5, -.18, .16 + y, z, .6); rod("tur", "p", PC.red, .035, .09, .23, .442 + y, z, .6, .004); } bx("tur", "p", "T", .3, .03, .5, 0, .2, 0, 0, 0, .6); k.mz = .6; k.fs = .3; break;
    case "prison":
      slab(2, 2); bx("body", "s", PC.brickD, 1.5, .7, 1.1, 1, .42, .8, 0, 0, 0, .5); bx("body", "s", PC.conc, 1.6, .08, 1.2, 1, .8, .8); for (let i = 0; i < 4; i++) { bx("body", "p", PC.black, .16, .16, .012, .46 + i * .36, .52, 1.36); for (const o of [-.04, .04]) bx("body", "p", PC.steel, .012, .16, .02, .46 + i * .36 + o, .52, 1.365); } bx("body", "p", PC.steelD, .24, .38, .03, 1, .28, 1.36);
      for (const [x, z] of [[.1, .1], [1.9, .1], [.1, 1.9], [1.9, 1.9]]) cy("body", "p", PC.woodD, .025, .025, .6, x, .3, z, 0, 0, 0, 6); for (let i = 0; i < 3; i++) for (const [x, z, w, dd] of [[1, 1.9, 1.8, .008], [.1, 1, .008, 1.8], [1.9, 1, .008, 1.8]]) bx("body", "p", PC.steel, w, .008, dd, x, .2 + i * .16, z); lamp(1.6, .9, 1.2, 0xffe08a); break;
    case "barrel":
      for (const [x, z, c] of [[.32, .36, 0x8e2f24], [.62, .3, 0x7d6b20], [.44, .66, 0x8e2f24], [.72, .62, 0x5e4a2a]]) { cy("body", "p", c, .12, .12, .32, x, .16, z); for (const y of [.09, .23]) cy("body", "p", PC.steelD, .124, .124, .016, x, y, z); cy("body", "p", PC.steelD, .1, .1, .01, x, .322, z); } break;
    case "hut": case "farm": case "church": {
      const W2 = B[type].w, H2 = B[type].h, wall = type === "hut" ? 0xa89878 : type === "farm" ? PC.wood : 0xb3aea0, zc = H2 / 2;
      if (type === "church") { bx("body", "s", wall, 1.2, .7, .8, 1.15, .33, 1, 0, 0, 0, .5); prof("body", "p", PC.roof, [[-.5, 0], [.5, 0], [0, .5]], 1.26, 1, Math.PI / 2, 1.15, .68); bx("body", "s", wall, .46, 1.3, .46, .4, .63, 1, 0, 0, 0, .5); k.add("body", "p", PC.roof, new THREE.ConeGeometry(.38, .7, 4), .4, 1.62, 1, 0, Math.PI / 4, 0); bx("body", "p", PC.steelD, .02, .22, .02, .4, 2.05, 1); for (let i = 0; i < 3; i++) bx("body", "g", PC.win, .1, .26, .012, .8 + i * .34, .42, 1.406); bx("body", "p", PC.woodD, .2, .34, .012, .4, .18, 1.236); }
      else { const L = W2 - .4, D2 = H2 * .62 + .02; bx("body", "s", wall, L, .5, D2, W2 / 2, .23, zc, 0, 0, 0, .5); prof("body", "p", type === "hut" ? 0x6b3a2c : PC.roof, [[-D2 / 2 - .08, 0], [D2 / 2 + .08, 0], [0, .42]], L + .14, zc, Math.PI / 2, W2 / 2, .46); bx("body", "s", PC.brickD, .14, .4, .14, W2 / 2 + L * .25, .85, zc - .08); for (let i = 0; i < 3; i++) if (i !== 1) bx("body", "g", PC.win, .13, .13, .012, W2 / 2 - .45 + i * .45, .27, zc + D2 / 2 + .006); bx("body", "p", PC.woodD, .15, .3, .012, W2 / 2, .15, zc + D2 / 2 + .006); }
      break;
    }
    /* ---------------- loose things ---------------- */
    case "crate":
      bx("body", "p", PC.wood, .46, .36, .46, 0, .18, 0); for (const y of [.04, .32]) bx("body", "p", PC.woodD, .49, .05, .49, 0, y, 0); for (const [x, z] of [[-.21, -.21], [.21, -.21], [-.21, .21], [.21, .21]]) bx("body", "p", PC.woodD, .07, .36, .07, x, .18, z); bx("body", "p", PC.woodD, .5, .05, .02, 0, .18, .235, 0, 0, .6); break;
    case "mine_blue": cy("body", "p", 0x3c4030, .14, .16, .05, 0, .03, 0); cy("body", "p", PC.steelD, .06, .06, .03, 0, .065, 0); break;
    case "mine_red": sp("body", "p", 0x3a2c26, .08, 0, .03, 0, 1, .8, 1); for (let i = 0; i < 3; i++) bx("body", "p", PC.steelD, .008, .07, .008, Math.cos(i * 2.1) * .03, .1, Math.sin(i * 2.1) * .03, 0, 0, .3); break;
    case "chute": k.add("body", "p", 0xb9b59f, new THREE.SphereGeometry(.42, 12, 6, 0, TAU2, 0, 1.25), 0, .95, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU2; rod("body", "p", PC.steelD, .004, .72, Math.cos(a) * .0, .55, Math.sin(a) * .0, Math.PI / 2); } break;
    case "plane_spy":
      rod("body", "p", 0x20242a, .09, .6, 0, 0, 0, 0, .02); rod("body", "p", 0x20242a, .09, .7, 0, 0, 0, Math.PI, .05); for (const s of [-1, 1]) { k.add("body", "p", 0x262b32, flat([[.12, 0], [.02, 1.5], [-.08, 1.5], [-.16, 0]], .02, s), 0, .02, s * .05); k.add("body", "p", 0x262b32, flat([[-.55, 0], [-.62, .36], [-.7, .36], [-.72, 0]], .016, s), 0, .1, 0); } prof("body", "p", "D", [[-.5, .04], [-.7, .36], [-.8, .36], [-.74, .04]], .02); break;
    case "plane_cargo":
      rod("body", "p", "T", .17, .7, 0, 0, 0, 0, .1); rod("body", "p", "T", .17, .95, 0, 0, 0, Math.PI, .05); sp("body", "p", "T", .1, .7, 0, 0); sp("body", "p", PC.glassD, .09, .6, .08, 0, 1, .7, 1); bx("body", "p", "T", .34, .03, 2.5, .15, .16, 0); bx("body", "p", "D", .2, .025, .9, -.85, .08, 0); prof("body", "p", "D", [[-.7, .08], [-.86, .5], [-1.0, .5], [-.96, .05]], .03);
      for (const z of [-.8, -.42, .42, .8]) { rod("body", "p", "D", .06, .34, .1, .12, z); cy("body", "p", 0x3a3d40, .17, .17, .005, .46, .12, z, 0, 0, Math.PI / 2, 16); } for (const z of [-1.0, 1.0]) cy("body", "p", "L", .12, .12, .034, .12, .161, z, 0, 0, 0, 14); break;
    case "bomb": rod("body", "p", 0x33362c, .05, .22, -.1, 0, 0, 0, .02); for (let i = 0; i < 2; i++) bx("body", "p", 0x33362c, .06, .008, .14, -.12, 0, 0, i * Math.PI / 2, 0, 0); break;
  }
  return k.done();

  // a small undercarriage wheel hanging below an aircraft
  function wheel3(kk, x, y, z) { kk.cyl("body", "p", PC.steelD, .01, .01, .1, x, y + .06, z, 0, 0, 0, 6); kk.cyl("body", "p", PC.tyre, .035, .035, .025, x, y, z, Math.PI / 2, 0, 0, 10); }
  // a flat wing: outline in x / outwards, thickness t, mirrored by s
  function flat(pts, t, s) {
    const sh = new THREE.Shape(); pts.forEach((p, i) => i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }); g.rotateX(s > 0 ? Math.PI / 2 : -Math.PI / 2); g.translate(0, s > 0 ? t / 2 : -t / 2, 0); return g;
  }
}
