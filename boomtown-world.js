/* ===================================================================
   BOOMTOWN WORLD: everything you see on the table.
   The board, the little 3D Perth in the middle (river, city, trains,
   boats), tokens, cottages and towers, dice, day and night, camera.
   No rules in here: boomtown.html owns the game and calls this file.
     const W = BTWorld.create({ view, stage, getG, settings })
   The town in the middle and the players' buildings: boomtown-town.js.
   =================================================================== */
window.BTWorld = (function () {
"use strict";
const THREE = window.THREE;
const SQ = BT.SQ, GROUPS = BT.GROUPS;
const C = 2, WD = 1.2, H = 7.4, IN = H - C;       // corner size, square width, half board, half of the middle
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lin = c => new THREE.Color(c).convertSRGBToLinear();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = u => u * u * (3 - 2 * u);
// repeatable "random" numbers, so the town looks the same every time
function seeded(n) { let s = n; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

/* ---------------- where the squares are ---------------- */
function rectOf(i) {
  if (i === 0) return { x0: H - C, x1: H, z0: H - C, z1: H, side: "c", rot: -Math.PI / 4 };
  if (i < 10) { const x1 = H - C - (i - 1) * WD; return { x0: x1 - WD, x1, z0: H - C, z1: H, side: "b", rot: 0 }; }
  if (i === 10) return { x0: -H, x1: -H + C, z0: H - C, z1: H, side: "c", rot: Math.PI / 4 };
  if (i < 20) { const z1 = H - C - (i - 11) * WD; return { x0: -H, x1: -H + C, z0: z1 - WD, z1, side: "l", rot: Math.PI / 2 }; }
  if (i === 20) return { x0: -H, x1: -H + C, z0: -H, z1: -H + C, side: "c", rot: Math.PI * 3 / 4 };
  if (i < 30) { const x0 = -H + C + (i - 21) * WD; return { x0, x1: x0 + WD, z0: -H, z1: -H + C, side: "t", rot: Math.PI }; }
  if (i === 30) return { x0: H - C, x1: H, z0: -H, z1: -H + C, side: "c", rot: -Math.PI * 3 / 4 };
  const z0 = -H + C + (i - 31) * WD; return { x0: H - C, x1: H, z0, z1: z0 + WD, side: "r", rot: -Math.PI / 2 };
}
function centreOf(i) { const r = rectOf(i); return V((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2); }
// a point inside square i: u across (-0.5..0.5), v from the inner edge (0) to the outer edge (1)
function spotIn(i, u, v) {
  const r = rectOf(i), c = centreOf(i);
  if (r.side === "c") { const dx = Math.sign(c.x), dz = Math.sign(c.z); return V(c.x + u * 0.8 * dx + (v - 0.5) * 0.6 * dx, 0, c.z - u * 0.8 * dz + (v - 0.5) * 0.6 * dz); }
  const inward = { b: [0, -1], t: [0, 1], l: [1, 0], r: [-1, 0] }[r.side], across = [inward[1], -inward[0]];
  return V(c.x + across[0] * u * WD + inward[0] * (0.5 - v) * C, 0, c.z + across[1] * u * WD + inward[1] * (0.5 - v) * C);
}
const sideOf = i => Math.floor(i / 10) % 4;
// the way a token looks: half towards the way it travels, half out at the camera
const heading = (i, moving) => [0, -Math.PI / 2, Math.PI, Math.PI / 2][sideOf(i)] - (moving ? Math.PI / 2 : Math.PI / 5);

/* ---------------- a kit that glues many small shapes into one mesh ---------------- */
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f().toNonIndexed());
const G_ = {
  box: () => geo("box", () => new THREE.BoxGeometry(1, 1, 1)),
  cyl: (n, top) => geo("cyl" + n + "_" + top, () => new THREE.CylinderGeometry(top == null ? 1 : top, 1, 1, n || 12)),
  cone: n => geo("cone" + n, () => new THREE.ConeGeometry(1, 1, n || 8)),
  ball: (a, b) => geo("ball" + a, () => new THREE.SphereGeometry(1, a || 12, b || 8)),
  ico: n => geo("ico" + n, () => { const g = new THREE.IcosahedronGeometry(1, n || 0); return g.index ? g : Object.assign(g, { toNonIndexed() { return this; } }); }),
  tor: (r, a, b, arc) => geo("tor" + [r, a, b, arc], () => new THREE.TorusGeometry(1, r, a, b, arc || Math.PI * 2))
};
function Kit() {
  const pos = [], nor = [], col = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), n3 = new THREE.Matrix3(), v = V(0, 0, 0);
  const self = {
    base: new THREE.Matrix4(),
    at(x, y, z, ry, s) { self.base.compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), V(s || 1, s || 1, s || 1)); return self; },
    add(g, c, x, y, z, sx, sy, sz, rx, ry, rz) {
      e.set(rx || 0, ry || 0, rz || 0); q.setFromEuler(e);
      m.compose(V(x || 0, y || 0, z || 0), q, V(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz)); m.premultiply(self.base);
      n3.getNormalMatrix(m); const k = lin(c), P = g.attributes.position, N = g.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z);
        col.push(k.r, k.g, k.b);
      }
      return self;
    },
    box(c, x, y, z, w, h, d, ry, rx, rz) { return self.add(G_.box(), c, x, y + h / 2, z, w, h, d, rx, ry, rz); },
    cyl(c, x, y, z, r, h, n, top) { return self.add(G_.cyl(n || 12, top), c, x, y + h / 2, z, r, h, r); },
    cone(c, x, y, z, r, h, n) { return self.add(G_.cone(n || 8), c, x, y + h / 2, z, r, h, r); },
    ball(c, x, y, z, rx, ry, rz) { return self.add(G_.ball(14), c, x, y, z, rx, ry == null ? rx : ry, rz == null ? rx : rz); },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      return g;
    },
    mesh(mat, shadow) { const o = new THREE.Mesh(self.geometry(), mat || PAINT); o.castShadow = shadow !== false; o.receiveShadow = true; return o; }
  };
  return self;
}
const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 });
const SHINY = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.12 });

function canvasTex(w, h, draw, o) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; draw(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv); if (!o || o.srgb !== false) t.encoding = THREE.sRGBEncoding;
  if (o && o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
  t.anisotropy = 8; return t;
}
function glowTex() {
  return canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

/* ===================================================================
   BUILD EVERYTHING
   =================================================================== */
function create(ctx) {
  const { view, stage, getG } = ctx, set = ctx.settings;
  const { scene, camera, renderer, lights } = view;
  const small = Math.min(screen.width, screen.height) < 700;
  const maxPR = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);
  renderer.setPixelRatio(maxPR); view.resize();
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
  camera.near = 0.3; camera.far = 400; camera.updateProjectionMatrix();
  const sun = lights.sun, hemi = lights.hemi;
  sun.shadow.mapSize.set(small ? 1536 : 2048, small ? 1536 : 2048); sun.shadow.normalBias = 0.02; sun.shadow.bias = -0.0004; sun.shadow.radius = 2.5;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 }); sun.shadow.camera.updateProjectionMatrix();
  const rand = seeded(1829);
  const GLOW = glowTex();

  /* ---- sky and sea ---- */
  const skyU = { top: { value: lin("#2f7fd6") }, hor: { value: lin("#cfeaff") }, sunC: { value: lin("#fff1c4") }, sunD: { value: V(0.4, 0.5, -0.7).normalize() }, star: { value: 0 }, t: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 d;uniform vec3 top,hor,sunC,sunD;uniform float star,t;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(y,.55));
        float s=max(dot(v,sunD),0.);c+=sunC*(pow(s,900.)*4.+pow(s,24.)*.35);
        vec2 p=v.xz/(y+.12)*1.6+t*.01;float f=n(p)*.5+n(p*2.1)*.3+n(p*4.3)*.2;c=mix(c,mix(hor,vec3(1.),.4)*(1.-star*.8),smoothstep(.52,.85,f)*smoothstep(.02,.25,y)*.75);
        float st=step(.9965,h(floor(v.xz/(y+.3)*90.)))*star*smoothstep(.05,.3,y);c+=st;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`
  }));
  sky.frustumCulled = false; scene.add(sky); scene.background = null;
  // ripples for the river and the sea
  const ripple = canvasTex(256, 256, (g, w, h) => {
    const im = g.createImageData(w, h), hgt = (x, y) => { let v = 0; for (const [a, b, p, k] of [[3, 2, 0, 1], [-2, 5, 1.3, 0.7], [6, -4, 2.1, 0.45], [9, 7, 0.6, 0.3], [-11, 8, 4, 0.22]]) v += Math.sin((x * a + y * b) / w * 2 * Math.PI + p) * k; return v; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1), o = (y * w + x) * 4; im.data[o] = 128 - dx * 420; im.data[o + 1] = 128 - dy * 420; im.data[o + 2] = 235; im.data[o + 3] = 255; }
    g.putImageData(im, 0, 0);
  }, { srgb: false, repeat: [4, 4] });
  const seaN = ripple.clone(); seaN.needsUpdate = true; seaN.repeat.set(34, 34);
  const seaMat = BTTown.seaSkin(new THREE.MeshStandardMaterial({ color: lin("#0f6f9e"), roughness: 0.25, metalness: 0.1, normalMap: seaN, normalScale: new THREE.Vector2(0.16, 0.16) }));
  const sea = new THREE.Mesh(new THREE.CircleGeometry(290, 48), seaMat); sea.rotation.x = -Math.PI / 2; sea.position.y = -9; scene.add(sea); scene.fog = new THREE.Fog(0xcfeaff, 45, 230); sky.material.fog = false;

  /* ---- soft reflections ---- */
  (function () {
    const s = new THREE.Scene(), box = (c, i, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
    box("#a9cdf0", 0.75, 0, 0, 0, 40, 40, 40); box("#6b5a48", 0.6, 0, -9, 0, 38, 1, 38); box("#fff4dc", 7, 10, 14, 6, 8, 1, 8); box("#ffffff", 3, -14, 8, -6, 1, 8, 10); box("#ffe2b8", 2.4, 4, 6, 16, 14, 4, 1);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0.03).texture; pm.dispose();
  })();

  /* ---- the timber table ---- */
  const wood = canvasTex(1024, 1024, (g, w, h) => {
    const r = seeded(77);
    for (let k = 0; k < 8; k++) {
      const l = 24 + r() * 9; g.fillStyle = "hsl(" + (22 + r() * 6) + ",46%," + l + "%)"; g.fillRect(0, k * h / 8, w, h / 8);
      for (let j = 0; j < 46; j++) { const y = k * h / 8 + r() * h / 8, a = r() * 7; g.strokeStyle = "rgba(" + (r() < 0.6 ? "30,12,4," : "255,190,120,") + (0.05 + r() * 0.1) + ")"; g.lineWidth = 0.6 + r() * 1.8; g.beginPath(); for (let x = 0; x <= w; x += 64) g.lineTo(x, clamp(y + Math.sin(x / w * Math.PI * 2 + a) * 5, k * h / 8, (k + 1) * h / 8)); g.stroke(); }
      g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(0, k * h / 8, w, 3);
    }
  }, { repeat: [2, 2] });
  const table = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.2, 0.7, 72), [new THREE.MeshStandardMaterial({ color: lin("#4a2a16"), roughness: 0.5 }), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.42 }), PAINT]);
  table.geometry.attributes.uv && 0; table.position.y = -0.8; table.receiveShadow = true; scene.add(table);

  /* ---- the board frame and squares ---- */
  const frame = Kit(); const gold = "#d9a441";
  frame.box("#16203f", 0, -0.45, 0, 2 * H + 0.5, 0.2, 2 * H + 0.5);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, s = Math.sin(a), c = Math.cos(a); frame.add(G_.box(), "#16203f", s * (H + 0.15), -0.2, c * (H + 0.15), 2 * H + 0.5, 0.36, 0.2, 0, a, 0).add(G_.box(), "#16203f", s * (IN + 0.04), -0.12, c * (IN + 0.04), 2 * IN + 0.1, 0.22, 0.06, 0, a, 0).add(G_.box(), gold, s * (H + 0.13), -0.02, c * (H + 0.13), 2 * H + 0.42, 0.1, 0.16, 0, a, 0); }
  scene.add(frame.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.45 })));
  const stripMats = [];
  const px = Math.min(renderer.capabilities.maxTextureSize, small ? 3584 : 5120);
  for (let k = 0; k < 4; k++) {
    const m = new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0 });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 2), m); p.rotation.x = -Math.PI / 2; p.position.set(1, 0, H - 1); p.receiveShadow = true;
    const g = new THREE.Group(); g.rotation.y = -k * Math.PI / 2; g.add(p); scene.add(g); stripMats.push(m);
  }
  function paintBoard() { stripMats.forEach((m, k) => { if (m.map) m.map.dispose(); m.map = m.emissiveMap = BTTown.drawStrip(k, px); m.needsUpdate = true; }); }
  paintBoard();
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load("400 40px 'Lilita One'"), document.fonts.load("900 40px Nunito")]).then(paintBoard).catch(() => {});

  /* ===================================================================
     LITTLE PERTH
     =================================================================== */
  const city = new THREE.Group(); scene.add(city);
  // the model village itself is in boomtown-town.js
  const town = BTTown.build({ city, scene, renderer, getG, IN, rectOf, spotIn, centreOf, small, GLOW, ripple, puff: (p, c, n) => puff(p, c, n), burst: (p, c, n) => burst(p, c, n), yaw: () => cam.yaw });
  const { BKX, BKZ, propObjs, syncProps } = town;
  // flashing police lights, spinning Payday coin
  const cop = [["#ff2a2a", -0.05], ["#3a7bff", 0.05]].map(([c, u]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.09), new THREE.MeshStandardMaterial({ color: lin(c), emissive: lin(c), emissiveIntensity: 1 })); const p = spotIn(30, -0.7, 0.12), a = -rectOf(30).rot; m.position.set(p.x + Math.cos(a) * u, 0.28, p.z - Math.sin(a) * u); m.rotation.y = a; city.add(m); return m; });
  const goldMat = new THREE.MeshStandardMaterial({ color: lin("#ffc02e"), roughness: 0.22, metalness: 0.85, emissive: lin("#8a5200"), emissiveIntensity: 0.35 });
  const coinFace = canvasTex(128, 128, g => { g.fillStyle = "#ffc93c"; g.fillRect(0, 0, 128, 128); g.strokeStyle = "#a86a00"; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke(); g.fillStyle = "#8a5200"; g.font = "900 84px Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("$", 64, 69); });
  const coinMats = [goldMat, new THREE.MeshStandardMaterial({ map: coinFace, roughness: 0.3, metalness: 0.5 }), new THREE.MeshStandardMaterial({ map: coinFace, roughness: 0.3, metalness: 0.5 })];
  const payCoin = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 32), coinMats); payCoin.castShadow = true; const pc = spotIn(0, 0, 0.05); payCoin.position.set(pc.x - 0.2, 0.55, pc.z - 0.2); city.add(payCoin);

  /* ---- card piles ---- */
  const cardBack = (c1, c2, label, em) => canvasTex(512, 340, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 10; rr(g, 18, 18, w - 36, h - 36, 26); g.stroke(); g.globalAlpha = 0.13; g.fillStyle = "#fff"; for (let k = -4; k < 12; k++) { g.save(); g.translate(k * 60, 0); g.rotate(0.5); g.fillRect(0, -200, 22, 900); g.restore(); } g.globalAlpha = 1;
    g.textAlign = "center"; g.textBaseline = "middle"; BTTown.pic(g, em, w / 2, 126, 88); g.fillStyle = "#fff"; g.font = "400 66px 'Lilita One','Arial Rounded MT Bold',Arial"; g.fillText(label, w / 2, 258);
  });
  const piles = {};
  function pile(id, x, z, ry, c1, c2, label, em) {
    const g = new THREE.Group(), edge = new THREE.MeshStandardMaterial({ color: lin("#f2ead6"), roughness: 0.8 }), top = new THREE.MeshStandardMaterial({ roughness: 0.4 });
    const paint = () => { top.map = cardBack(c1, c2, label, em); top.needsUpdate = true; }; paint(); if (document.fonts) document.fonts.ready.then(paint);
    for (let k = 0; k < 7; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 1.0), k === 6 ? [edge, edge, top, edge, edge, edge] : edge); m.position.y = 0.035 + k * 0.034; m.rotation.y = (rand() - 0.5) * 0.07; m.castShadow = m.receiveShadow = true; g.add(m); }
    g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); piles[id] = { g, top: g.children[6], t: 0 };
  }
  pile("news", -3.65, -3.72, Math.PI / 10, "#e0434c", "#a3141e", "HEADLINE", "news"); pile("lucky", 3.45, 3.72, -Math.PI / 14, "#35b063", "#146b36", "LUCKY DIP", "gift");

  /* ===================================================================
     TOKENS
     =================================================================== */
  function buildToken(id, col) {
    const g = new THREE.Group(), body = new THREE.Group(), k = Kit();
    const dark = "#1c1e26";
    if (id === "roo") {
      const f = "#c07a45", b = "#efc99a";
      k.add(G_.ball(14), f, 0, 0.27, -0.01, 0.125, 0.18, 0.12, -0.2).add(G_.ball(14), b, 0, 0.25, 0.05, 0.085, 0.13, 0.085, -0.15).ball(f, 0, 0.5, 0.06, 0.075, 0.07, 0.08).ball(b, 0, 0.475, 0.135, 0.04, 0.034, 0.05).ball(dark, 0, 0.485, 0.18, 0.015);
      for (const s of [-1, 1]) k.add(G_.ball(10), f, s * 0.045, 0.615, 0.03, 0.022, 0.075, 0.016, 0, 0, -s * 0.2).ball(dark, s * 0.045, 0.525, 0.115, 0.014).add(G_.ball(10), f, s * 0.1, 0.15, 0.0, 0.06, 0.1, 0.09).add(G_.ball(10), f, s * 0.1, 0.045, 0.09, 0.035, 0.028, 0.12).add(G_.cyl(8), f, s * 0.085, 0.33, 0.11, 0.018, 0.13, 0.018, 1.0);
      k.add(G_.cyl(8, 0.35), f, 0, 0.12, -0.21, 0.04, 0.34, 0.04, 2.0);
    } else if (id === "quokka") {
      const f = "#a9713f", b = "#d9ac78";
      k.ball(f, 0, 0.2, 0, 0.155, 0.17, 0.15).ball(b, 0, 0.18, 0.055, 0.11, 0.12, 0.11).ball(f, 0, 0.41, 0.03, 0.115, 0.1, 0.105).ball(b, 0, 0.375, 0.1, 0.06, 0.045, 0.05).ball(dark, 0, 0.405, 0.148, 0.018);
      for (const s of [-1, 1]) k.ball(f, s * 0.085, 0.505, 0.0, 0.042).ball("#e9a48f", s * 0.085, 0.505, 0.025, 0.026).ball(dark, s * 0.05, 0.435, 0.12, 0.017).ball("#fff", s * 0.045, 0.442, 0.134, 0.006).ball(f, s * 0.12, 0.25, 0.09, 0.03, 0.055, 0.03).ball(f, s * 0.08, 0.04, 0.08, 0.05, 0.03, 0.09);
      k.add(G_.tor(0.16, 6, 12, Math.PI), "#5a2f1c", 0, 0.365, 0.143, 0.032, 0.026, 0.03, 0, 0, Math.PI).add(G_.cyl(6, 0.4), f, 0, 0.08, -0.2, 0.024, 0.22, 0.024, 1.8);
    } else if (id === "swan") {
      const f = "#23252f";
      k.ball(f, 0, 0.17, -0.03, 0.135, 0.105, 0.21).add(G_.ball(10), "#343745", 0.085, 0.2, -0.05, 0.05, 0.09, 0.17, 0, 0.1, 0.2).add(G_.ball(10), "#343745", -0.085, 0.2, -0.05, 0.05, 0.09, 0.17, 0, -0.1, -0.2).add(G_.cone(6), "#f4f4f4", 0, 0.23, -0.25, 0.05, 0.14, 0.04, -1.1);
      const c = new THREE.CatmullRomCurve3([V(0, 0.19, 0.12), V(0, 0.32, 0.2), V(0, 0.46, 0.14), V(0, 0.57, 0.11), V(0, 0.58, 0.18)]); k.add(new THREE.TubeGeometry(c, 18, 0.034, 8).toNonIndexed(), f).ball(f, 0, 0.575, 0.18, 0.05, 0.045, 0.058).add(G_.cone(8), "#e2333a", 0, 0.56, 0.265, 0.024, 0.1, 0.02, Math.PI / 2).box("#fff", 0, 0.553, 0.29, 0.03, 0.012, 0.02);
      for (const s of [-1, 1]) k.ball("#e2333a", s * 0.04, 0.59, 0.205, 0.012);
    } else if (id === "ute") {
      k.box(col, 0, 0.1, 0, 0.27, 0.11, 0.56).box(col, 0, 0.2, 0.05, 0.25, 0.13, 0.2).box("#bfe6ff", 0, 0.22, 0.152, 0.22, 0.09, 0.006, 0, -0.1).box("#bfe6ff", 0, 0.225, 0.05, 0.254, 0.075, 0.14).box("#3a4052", 0, 0.205, -0.17, 0.21, 0.012, 0.2).box("#dfe5ee", 0, 0.12, 0.29, 0.29, 0.05, 0.03).box("#c9d2de", 0, 0.33, -0.06, 0.24, 0.02, 0.02).box("#ffc93c", 0.05, 0.215, -0.18, 0.09, 0.07, 0.12).box("#b5813f", -0.06, 0.215, -0.17, 0.08, 0.05, 0.14);
      for (const s of [-1, 1]) { k.ball("#fff6cf", s * 0.09, 0.165, 0.285, 0.026); k.box("#ff4a4a", s * 0.11, 0.14, -0.282, 0.04, 0.035, 0.008); for (const z of [-0.17, 0.18]) k.add(G_.cyl(16), dark, s * 0.135, 0.085, z, 0.085, 0.06, 0.085, 0, 0, Math.PI / 2).add(G_.cyl(10), "#dfe5ee", s * 0.148, 0.085, z, 0.04, 0.045, 0.04, 0, 0, Math.PI / 2); }
    } else if (id === "surf") {
      k.add(G_.ball(20), "#fffaf0", 0, 0.42, 0, 0.115, 0.38, 0.028).add(G_.ball(20), col, 0, 0.42, 0.004, 0.075, 0.375, 0.0285).add(G_.ball(20), "#fffaf0", 0, 0.42, 0.008, 0.03, 0.37, 0.0285).add(G_.ball(10), "#ffc93c", 0, 0.56, 0.02, 0.055, 0.055, 0.02).box(dark, 0, 0.1, -0.05, 0.014, 0.09, 0.07);
      k.ball("#ecd9a4", 0, 0.03, 0, 0.17, 0.06, 0.15).ball("#ff8f6b", 0.13, 0.07, 0.07, 0.035);
    } else {
      k.add(G_.ball(20), "#d8342c", 0, 0.37, 0, 0.14, 0.235, 0.14); for (let j = -2; j <= 2; j++) k.box("#fff", 0, 0.4 + j * 0.034, 0.135 - Math.abs(j) * 0.006, 0.055, 0.01, 0.012); k.box("#fff", 0, 0.32, 0.133, 0.011, 0.17, 0.012);
      k.add(G_.tor(0.03, 6, 24), "#fff", 0, 0.53, 0, 0.1, 0.1, 0.1, Math.PI / 2).add(G_.tor(0.03, 6, 24), "#fff", 0, 0.21, 0, 0.1, 0.1, 0.1, Math.PI / 2).add(G_.cyl(14, 0.7), "#ffc93c", 0, 0.08, 0, 0.1, 0.13, 0.1);
    }
    body.add(k.mesh(SHINY)); body.position.y = 0.055; g.add(body);
    const base = Kit(); base.cyl(col, 0, 0, 0, 0.27, 0.055, 32, 0.92); g.add(base.mesh(SHINY));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.024, 8, 36), new THREE.MeshStandardMaterial({ color: lin(col), emissive: lin(col), emissiveIntensity: 0.5, roughness: 0.3 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: GLOW, color: lin(col), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.012; g.add(halo);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 4), new THREE.MeshStandardMaterial({ color: lin(col), emissive: lin(col), emissiveIntensity: 0.7 })); arrow.rotation.x = Math.PI; arrow.visible = false; g.add(arrow);
    g.userData = { body, ring, halo, arrow, seed: Math.random() * 6 }; g.scale.setScalar(1.45); return g;
  }
  const tokens = []; // per seat: { obj, pos (square shown), anim }
  function slotFor(G, s, sq) {
    const here = G.players.map((p, k) => k).filter(k => !G.players[k].out && G.players[k].pos === sq);
    const n = Math.max(1, here.length), k = Math.max(0, here.indexOf(s)), p = G.players[s];
    if (sq === BT.JAIL && p.jail > 0) { const r = rectOf(10); return V(r.x0 + C * 0.66 + ((k % 2) - 0.5) * 0.45, 0, r.z0 + C * 0.34 + (Math.floor(k / 2) - 0.5) * 0.4); }
    if (sq === BT.JAIL) { const r = rectOf(10); return V(r.x0 + 0.34 + k * 0.32, 0, r.z1 - 0.32); }
    const cols = n <= 2 ? n : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols);
    const u = cols === 1 ? 0 : ((k % cols) / (cols - 1) - 0.5) * 0.6, v = rows === 1 ? 0.6 : 0.42 + Math.floor(k / cols) / Math.max(1, rows - 1) * 0.38;
    return spotIn(sq, u, v);
  }
  function syncTokens(hard) {
    const G = getG(); if (!G) { tokens.forEach(t => scene.remove(t.obj)); tokens.length = 0; return; }
    while (tokens.length > G.players.length) scene.remove(tokens.pop().obj);
    G.players.forEach((p, s) => {
      let t = tokens[s];
      if (!t || t.tok !== p.tok || t.col !== p.col) { if (t) scene.remove(t.obj); t = tokens[s] = { obj: buildToken(p.tok, p.col), tok: p.tok, col: p.col, pos: p.pos, anim: null, glide: null }; scene.add(t.obj); t.obj.position.copy(slotFor(G, s, p.pos)); t.obj.rotation.y = heading(p.pos); }
      t.obj.visible = !p.out;
      if (hard) { t.pos = p.pos; t.anim = t.glide = null; t.obj.position.copy(slotFor(G, s, p.pos)); t.obj.rotation.y = heading(p.pos); }
      else if (!t.anim) { t.pos = p.pos; t.glide = slotFor(G, s, p.pos); }
    });
  }
  function moveToken(e, fast) { // returns how many seconds it takes
    const t = tokens[e.s]; if (!t) return 0; const steps = e.jump || e.steps < 0 ? 0 : (e.steps || 0);
    t.glide = null; t.anim = { from: e.from, to: e.to, steps, k: 0, t: 0, per: (steps > 12 ? 0.09 : 0.2) * fast, jump: !!e.jump || e.steps < 0, ride: !!e.ride };
    if (e.ride) { t.anim.dur = 1.5 * fast; return t.anim.dur + 0.1; }
    return t.anim.jump ? 0.85 : steps * t.anim.per + 0.18;
  }
  function updateTokens(dt, T) {
    const G = getG(); if (!G) return;
    tokens.forEach((t, s) => {
      const a = t.anim, o = t.obj, u = o.userData, on = s === G.turn && !G.over;
      u.ring.material.emissiveIntensity = on ? 1 + Math.sin(T * 5) * 0.5 : 0.35 + night * 0.4; u.halo.material.opacity += ((on ? 0.75 : 0) - u.halo.material.opacity) * Math.min(1, dt * 5);
      u.arrow.visible = on && !a; u.arrow.position.y = 0.95 + Math.sin(T * 4) * 0.06; u.arrow.rotation.y = T * 2;
      if (!a) {
        const b = Math.sin(T * 2.2 + u.seed); u.body.scale.set(1 - b * 0.012, 1 + b * 0.025, 1 - b * 0.012); u.body.position.y = 0.055; u.body.rotation.z = on ? Math.sin(T * 4) * 0.05 : 0;
        if (t.happy > 0) { t.happy -= dt; u.body.position.y = 0.055 + Math.abs(Math.sin(t.happy * 9)) * 0.22; u.body.rotation.y = t.happy * 9; if (t.happy <= 0) u.body.rotation.y = 0; }
        if (t.sad > 0) { t.sad -= dt; u.body.rotation.z = Math.sin(t.sad * 26) * 0.13; }
        if (t.glide) { o.position.lerp(t.glide, 1 - Math.exp(-dt * 8)); if (o.position.distanceTo(t.glide) < 0.01) t.glide = null; }
        return;
      }
      a.t += dt; u.body.rotation.z = 0;
      const end = () => { t.anim = null; t.pos = a.to; t.glide = slotFor(G, s, a.to); o.position.y = 0; o.rotation.y = heading(a.to); u.body.scale.set(1.12, 0.84, 1.12); puff(o.position, "#e9dcc0", 5); };
      if (a.ride) { // on the train: round the inside track
        const v = Math.min(1, a.t / a.dur), from = spotIn(a.from, 0, 0.6), to = spotIn(a.to, 0, 0.6), k = smooth(v), n = ((a.to - a.from + 40) % 40) * k + a.from, q = spotIn(Math.floor(n) % 40, 0, 0), q2 = spotIn((Math.floor(n) + 1) % 40, 0, 0), p = q.lerp(q2, n % 1);
        const w = Math.min(1, Math.min(v, 1 - v) * 6); o.position.copy(v < 0.5 ? from : to).lerp(p, w); o.position.y = 0.12 * w; o.rotation.y = heading(Math.floor(n) % 40, true); if (v >= 1) end(); return;
      }
      if (a.jump) { const v = Math.min(1, a.t / 0.75), from = a.p0 || (a.p0 = o.position.clone()), to = slotFor(G, s, a.to); o.position.lerpVectors(from, to, smooth(v)); o.position.y = Math.sin(v * Math.PI) * 2.6; o.rotation.y += dt * 12; if (v >= 1) end(); return; }
      if (a.t >= a.per) { a.t -= a.per; a.k++; if (a.k < a.steps) { ctx.onStep && ctx.onStep(a.k); puff(o.position, "#e9dcc0", 2); } }
      if (a.k >= a.steps) { end(); return; }
      const A = (a.from + a.k) % 40, B = (a.from + a.k + 1) % 40, v = a.t / a.per, pa = a.k === 0 ? (a.p0 || (a.p0 = o.position.clone().setY(0))) : spotIn(A, 0, 0.6), pb = spotIn(B, 0, 0.6);
      o.position.lerpVectors(pa, pb, v); const up = Math.sin(v * Math.PI); o.position.y = up * 0.5; const st = 1 + up * 0.12; u.body.scale.set(2 - st, st, 2 - st);
      let d = heading(B, true) - o.rotation.y; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; o.rotation.y += d * Math.min(1, dt * 14);
    });
  }

  /* ===================================================================
     DICE
     =================================================================== */
  const DS = 0.5;
  const dieGeo = (() => { const g = new THREE.BoxGeometry(DS, DS, DS, 8, 8, 8), p = g.attributes.position, n = g.attributes.normal, r = 0.09, inn = DS / 2 - r, v = V(0, 0, 0), c = V(0, 0, 0); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.set(clamp(v.x, -inn, inn), clamp(v.y, -inn, inn), clamp(v.z, -inn, inn)); v.sub(c).normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r).add(c); p.setXYZ(i, v.x, v.y, v.z); } return g; })();
  const dieFace = n => new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0, map: canvasTex(128, 128, g => {
    g.fillStyle = "#fffdf6"; g.fillRect(0, 0, 128, 128);
    const P = { 1: [[64, 64]], 2: [[36, 36], [92, 92]], 3: [[34, 34], [64, 64], [94, 94]], 4: [[38, 38], [90, 38], [38, 90], [90, 90]], 5: [[36, 36], [92, 36], [64, 64], [36, 92], [92, 92]], 6: [[38, 32], [90, 32], [38, 64], [90, 64], [38, 96], [90, 96]] }[n];
    for (const [x, y] of P) { const r = n === 1 ? 18 : 12, q = g.createRadialGradient(x, y - 3, 1, x, y, r); q.addColorStop(0, n === 1 ? "#8f1018" : "#0b1022"); q.addColorStop(1, n === 1 ? "#d8343c" : "#2a355c"); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  }) });
  const dieMats = [3, 4, 1, 6, 2, 5].map(dieFace); // +x -x +y -y +z -z
  const FACE_Q = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0], 3: [0, 0, Math.PI / 2], 4: [0, 0, -Math.PI / 2] };
  const DC = V(0, 0, -0.32);
  const dice = [0, 1, 2].map(k => { const m = new THREE.Mesh(dieGeo, dieMats); m.castShadow = true; m.position.set(-0.6 + k * 0.6, DS / 2 + 0.02, DC.z); m.visible = k < 2; scene.add(m); return { m, v: 1, anim: null, base: V(0, 0, 0), lift: 0, k: 1 }; });
  function throwDice(vals, s) {
    const t = tokens[s], from = t ? t.obj.position.clone().multiplyScalar(0.72) : V(0, 0, 4);
    const inward = DC.clone().sub(from).setY(0).normalize(), axis = V(inward.z, 0, -inward.x);
    dice.forEach((d, k) => {
      d.m.visible = k < vals.length; d.lift = 0; d.k = 1; if (!d.m.visible) return; d.v = vals[k];
      const off = (k - (vals.length - 1) / 2) * 0.82, end = DC.clone().addScaledVector(axis, off).addScaledVector(inward, (Math.random() - 0.5) * 0.45); end.y = DS / 2 + 0.02;
      const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(...FACE_Q[vals[k]])), yaw = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), camYaw() + (Math.random() - 0.5) * 0.7);
      d.anim = { t: -k * 0.05, dur: 0.95 + Math.random() * 0.12, from: from.clone().addScaledVector(axis, off * 0.4).setY(1.5), to: end, q: yaw.multiply(face), axis: axis.clone().addScaledVector(inward, (Math.random() - 0.5) * 0.7).normalize(), turns: 9 + Math.random() * 5, b: 0 };
    });
  }
  // after picking two of three: the chosen pair hop, the other one shrinks away
  function keepDice(vals) { const left = vals.slice(); let used = false; dice.forEach(d => { const k = left.indexOf(d.v); if (d.m.visible && k >= 0) { left.splice(k, 1); d.lift = 1; } else if (!used) { d.k = 0; used = true; } }); }
  function updateDice(dt) {
    for (const d of dice) {
      const a = d.anim;
      if (!a) { if (d.lift > 0) { d.lift = Math.max(0, d.lift - dt * 2); d.m.position.y = DS / 2 + 0.02 + Math.sin(d.lift * Math.PI) * 0.35; } const s = d.m.scale.x + (d.k - d.m.scale.x) * Math.min(1, dt * 9); d.m.scale.setScalar(Math.max(0.001, s)); if (s < 0.03) d.m.visible = false; continue; }
      d.m.scale.setScalar(1); a.t += dt; const u = clamp(a.t / a.dur, 0, 1), e = 1 - Math.pow(1 - u, 2.4);
      d.m.position.lerpVectors(a.from, a.to, e);
      // three bounces, each smaller
      let y; if (u < 0.36) y = a.from.y * (1 - Math.pow(u / 0.36, 2)); else if (u < 0.68) { const w = (u - 0.36) / 0.32; y = 0.62 * 4 * w * (1 - w); } else if (u < 0.88) { const w = (u - 0.68) / 0.2; y = 0.2 * 4 * w * (1 - w); } else y = 0;
      const b = u < 0.36 ? 0 : u < 0.68 ? 1 : u < 0.88 ? 2 : 3; if (b !== a.b) { a.b = b; ctx.onDie && ctx.onDie(1 / b); if (b === 1) puff(d.m.position, "#8fce66", 3); }
      const left = a.turns * Math.pow(1 - Math.min(1, u / 0.92), 1.7); d.m.quaternion.setFromAxisAngle(a.axis, -left).multiply(a.q);
      d.m.position.y = a.to.y + y + Math.min(0.13, left * 0.1) * (b > 0 ? 1 : 0);
      if (u >= 1) { d.m.quaternion.copy(a.q); d.m.position.copy(a.to); d.anim = null; }
    }
  }

  /* ===================================================================
     SPARKLES, COINS, FIREWORKS
     =================================================================== */
  const bits = [], bitGeo = new THREE.IcosahedronGeometry(0.07, 0), bitMats = {};
  const bitMat = c => bitMats[c] || (bitMats[c] = new THREE.MeshStandardMaterial({ color: lin(c), emissive: lin(c), emissiveIntensity: 0.25, roughness: 0.7 }));
  function spray(p, c, n, sp, up, life, grav, size) { for (let k = 0; k < n && bits.length < 260; k++) { const m = new THREE.Mesh(bitGeo, bitMat(c)); m.position.copy(p); const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * sp; m.userData = { v: V(Math.cos(a) * r, up * (0.4 + Math.random() * 0.6), Math.sin(a) * r), life: life * (0.6 + Math.random() * 0.5), g: grav, s: size * (0.6 + Math.random() * 0.8) }; m.userData.max = m.userData.life; scene.add(m); bits.push(m); } }
  const puff = (p, c, n) => spray(p, c, n, 0.9, 0.7, 0.5, 1.5, 0.8);
  const burst = (p, c, n) => spray(p, c, n || 18, 1.7, 3.4, 0.9, 7, 1);
  function boomAt(p) { const c = ["#ffd23f", "#ff5d8f", "#5fe0ff", "#8dff7a", "#c58cff"][Math.floor(Math.random() * 5)]; for (let k = 0; k < 30 && bits.length < 260; k++) { const m = new THREE.Mesh(bitGeo, new THREE.MeshBasicMaterial({ color: lin(c) })); m.position.copy(p); const v = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(2.2 + Math.random() * 0.5); m.userData = { v, life: 1.1, max: 1.1, g: 1.6, s: 0.9 }; scene.add(m); bits.push(m); } }
  let fw = 0, fwT = 0;
  const fireworks = n => { fw = Math.max(fw, n); };
  const coins = [], coinGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.035, 18);
  // money flying from one player (or the bank, -1) to another
  function flyCash(a, b, amt) {
    const at = s => s >= 0 && tokens[s] && tokens[s].obj.visible ? tokens[s].obj.position.clone().setY(0.5) : V(BKX, 0.5, BKZ + 0.4), p = at(a), q = at(b), n = clamp(Math.round(Math.sqrt(amt) / 2.4), 2, 12);
    for (let k = 0; k < n && coins.length < 40; k++) { const m = new THREE.Mesh(coinGeo, coinMats); m.visible = false; m.castShadow = true; scene.add(m); coins.push({ m, p, q: q.clone().add(V((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3)), t: -k * 0.06, h: 1.4 + Math.random() * 0.6 }); }
  }
  function updateFx(dt) {
    for (let i = bits.length - 1; i >= 0; i--) { const m = bits[i], u = m.userData; u.life -= dt; u.v.y -= u.g * dt; m.position.addScaledVector(u.v, dt); if (m.position.y < 0.02) { m.position.y = 0.02; u.v.set(u.v.x * 0.5, 0, u.v.z * 0.5); } m.rotation.x += dt * 5; m.scale.setScalar(Math.max(0.01, u.s * Math.min(1, u.life / u.max * 1.6))); if (u.life <= 0) { scene.remove(m); if (m.material.isMeshBasicMaterial) m.material.dispose(); bits.splice(i, 1); } }
    for (let i = coins.length - 1; i >= 0; i--) { const c = coins[i]; c.t += dt / 0.75; if (c.t < 0) continue; const u = Math.min(1, c.t); c.m.visible = true; c.m.position.lerpVectors(c.p, c.q, smooth(u)); c.m.position.y += Math.sin(u * Math.PI) * c.h; c.m.rotation.set(u * 9 + i, 0, 1.2); if (u >= 1) { scene.remove(c.m); coins.splice(i, 1); } }
    if (fw > 0) { fwT -= dt; if (fwT <= 0) { fwT = 0.28; fw--; boomAt(V((Math.random() - 0.5) * 7, 2.6 + Math.random() * 1.6, (Math.random() - 0.5) * 7)); ctx.onFirework && ctx.onFirework(); } }
  }

  /* ---- where can I move? glowing squares to tap ---- */
  const marks = new THREE.Group(); scene.add(marks); let markList = [], markKey = "";
  function setMarks(list) {
    const key = list.map(m => m.i + m.label + m.col).join("|"); if (key === markKey) return; markKey = key; markList = list; marks.traverse(o => { if (o.isSprite && o.userData.own) o.material.map.dispose(); }); marks.clear();
    list.forEach((m, n) => {
      const r = rectOf(m.i), c = centreOf(m.i), w = r.x1 - r.x0, d = r.z1 - r.z0, g = new THREE.Group(); g.position.copy(c);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, d - 0.04), new THREE.MeshBasicMaterial({ color: lin(m.col), transparent: true, opacity: 0.45, depthWrite: false })); f.rotation.x = -Math.PI / 2; f.position.y = 0.022; g.add(f);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 2.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: lin(m.col), transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, alphaMap: beamTex })); beam.position.y = 1.1; g.add(beam);
      const s = A3.label(m.label, { px: 64, bg: "rgba(12,18,44,.95)", color: m.txt || "#fff", size: 0.4, depthTest: false }); s.position.y = 1.0 + (n % 3) * 0.48; s.renderOrder = 9; s.userData.own = 1; g.add(s); g.userData = { f, beam, s }; marks.add(g);
    });
  }
  const beamTex = canvasTex(4, 64, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, "#000"); r.addColorStop(1, "#fff"); g.fillStyle = r; g.fillRect(0, 0, w, h); }, { srgb: false });

  /* ---- town events: flags over a colour set ---- */
  const evGrp = new THREE.Group(); scene.add(evGrp); let evKey = "";
  function setEvent(E) {
    const key = E ? E.k + E.g : ""; if (key === evKey) return; evKey = key; evGrp.clear(); if (!E || !E.g) return;
    const tag = { festival: "RENT ×2", roadworks: "RENT ½", grant: "BUILD ½ PRICE" }[E.k];
    const tex = canvasTex(256, 200, g => { g.textAlign = "center"; g.textBaseline = "middle"; BTTown.pic(g, E.k, 128, 68, 62); rr(g, 10, 138, 236, 54, 27); g.fillStyle = E.k === "roadworks" ? "#e07b1f" : "#8b2fd0"; g.fill(); g.fillStyle = "#fff"; g.font = "900 32px Nunito,Arial"; g.fillText(tag, 128, 167, 220); });
    BT.GROUP_SQ[E.g].forEach((i, n) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true })); s.scale.set(0.95, 0.74, 1); const p = spotIn(i, 0, 0.25); s.position.set(p.x, 1.5, p.z); s.userData.p = n; evGrp.add(s); });
  }

  /* ===================================================================
     DAY AND NIGHT
     =================================================================== */
  //            top        horizon    sun        sunPow hemi  night  sea        exposure
  const SKY = [["#2f7fd6", "#d3ecff", "#fff3dc", 1.7, 0.4, 0.0, "#0f7aa8", 0.72],   // morning
               ["#2a78d8", "#c4e6ff", "#fffaf0", 1.75, 0.4, 0.0, "#0f7fb0", 0.71],   // midday
               ["#3d6fc0", "#ffd9a0", "#ffd49a", 1.9, 0.38, 0.1, "#1a7196", 0.77],   // afternoon
               ["#3c3f86", "#ff9a5c", "#ff9c5e", 2.0, 0.46, 0.55, "#2a4f78", 0.95],  // sunset
               ["#0b1436", "#2c3f78", "#9fb6ff", 0.55, 0.34, 1.0, "#0a1f42", 1.08],   // night
               ["#3a4c96", "#ffb9a0", "#ffc9a8", 1.7, 0.5, 0.45, "#255a85", 0.96]];  // dawn
  let night = 0, tod = 0, todWant = 0, envT = 0; const cA = new THREE.Color(), cB = new THREE.Color();
  const mixC = (out, a, b, u) => out.copy(cA.copy(lin(a)).lerp(cB.copy(lin(b)), u));
  function applyTime() {
    const n = SKY.length, f = ((tod % n) + n) % n, a = SKY[Math.floor(f)], b = SKY[(Math.floor(f) + 1) % n], u = smooth(f % 1), L = k => a[k] + (b[k] - a[k]) * u;
    mixC(skyU.top.value, a[0], b[0], u); mixC(skyU.hor.value, a[1], b[1], u); mixC(skyU.sunC.value, a[2], b[2], u); mixC(sun.color, a[2], b[2], u); mixC(seaMat.color, a[6], b[6], u);
    night = L(5); sun.intensity = L(3); hemi.intensity = L(4); renderer.toneMappingExposure = L(7); skyU.star.value = clamp(night * 1.6 - 0.6, 0, 1);
    scene.fog.color.copy(skyU.hor.value); hemi.color.set(night > 0.7 ? 0xaebfff : 0xffffff); hemi.groundColor.set(0x8a7a66);
    const ang = -0.9 + f / n * 1.8, el = night > 0.9 ? 0.9 : 0.95 - night * 0.55; sun.position.set(Math.sin(ang) * 16, 8 + el * 14, Math.cos(ang) * 8 + 4); skyU.sunD.value.set(Math.sin(ang * 2), 0.1 + (1 - night) * 0.45, -0.75).normalize();
    town.setNight(night, skyU.hor.value); sun.intensity *= 1 - town.rain * 0.22; stripMats.forEach(m => m.emissiveIntensity = night * 0.32);
    const e = 0.45 - night * 0.2; scene.traverse(o => { const m = o.material; if (!m) return; (Array.isArray(m) ? m : [m]).forEach(x => { if (x.isMeshStandardMaterial) x.envMapIntensity = e; }); });
  }

  /* ===================================================================
     CAMERA
     =================================================================== */
  const cam = { yaw: 0.6, pitch: 0.5, dist: 20, tgt: V(0, 0, 0), userT: 0, focus: -1, mode: "title", zoom: 1, shake: 0 };
  const camYaw = () => cam.yaw;
  function updateCamera(dt, T) {
    const flat = set.view === "flat", w = stage.clientWidth || 800, h = stage.clientHeight || 500, asp = w / h, tall = asp < 1 ? 1.22 : 1;
    const want = V(0, 0, 0); let yaw = cam.yaw, pitch = cam.pitch, dist = cam.dist, sp = 2.6;
    const f = cam.focus >= 0 && tokens[cam.focus] ? tokens[cam.focus].obj.position : null;
    if (flat) { yaw = 0; pitch = 1.5699; const fit = 8.3 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); dist = Math.max(fit, fit / asp) * cam.zoom; sp = 5; }
    else if (cam.userT > 0) { cam.userT -= dt; want.copy(cam.tgt); dist = cam.want || cam.dist; }
    else if (!f || cam.mode === "title") { cam.yaw += dt * 0.07; yaw = cam.yaw; pitch = 0.4 + Math.sin(T * 0.12) * 0.09; dist = (asp < 1 ? 21 : 14.5); want.set(0, asp < 1 ? 0 : 0.4, 0); }
    else {
      yaw = Math.atan2(f.x, f.z);
      if (cam.mode === "dice") { want.copy(DC).lerp(f, 0.24); pitch = 0.82; dist = 9.2 * tall; }
      else if (cam.mode === "choose" && markList.length) { want.copy(f); markList.forEach(m => want.add(centreOf(m.i))); want.divideScalar(markList.length + 1).multiplyScalar(0.72); yaw = Math.atan2(want.x, want.z); pitch = 0.86; dist = 15 * (asp < 1 ? 1.45 : 1); }
      else if (cam.mode === "wide") { want.copy(f).multiplyScalar(0.46); pitch = 0.8; dist = 15.5 * (asp < 1 ? 1.4 : 1); }
      else { want.copy(f).multiplyScalar(0.78); pitch = 0.62; dist = 8.6 * tall; sp = 3.4; }
      want.y = 0; dist *= cam.zoom;
    }
    const k = 1 - Math.exp(-dt * sp); let dy = yaw - cam.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    if (cam.userT <= 0 || flat) { cam.yaw += dy * k; cam.pitch += (pitch - cam.pitch) * k; cam.tgt.lerp(want, k); }
    cam.dist += (dist - cam.dist) * k; cam.shake = Math.max(0, cam.shake - dt);
    const cp = Math.cos(cam.pitch), q = cam.shake > 0 ? Math.sin(T * 70) * cam.shake * 0.25 : 0;
    camera.position.set(cam.tgt.x + Math.sin(cam.yaw) * cp * cam.dist + q, cam.tgt.y + Math.sin(cam.pitch) * cam.dist, cam.tgt.z + Math.cos(cam.yaw) * cp * cam.dist); camera.lookAt(cam.tgt);
    // leave room at the bottom for the buttons
    const lift = cam.mode === "title" ? 0 : flat ? 0.055 : cam.mode === "wide" || cam.mode === "choose" ? 0.14 : 0.07; cam.lift = cam.lift == null ? lift : cam.lift + (lift - cam.lift) * Math.min(1, dt * 3); const vk = w + "," + h + cam.lift.toFixed(4); if (camera.userData.k !== vk) { camera.userData.k = vk; camera.setViewOffset(w, h, 0, h * cam.lift, w, h); }
  }
  // drag to look around, wheel or pinch to zoom, tap a square
  (function () {
    const el = renderer.domElement; let down = null, moved = 0, pinch = 0;
    el.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch }; moved = 0; });
    window.addEventListener("pointermove", e => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; moved = Math.max(moved, Math.abs(dx) + Math.abs(dy)); if (moved > 8 && set.view !== "flat") { if (cam.userT <= 0) cam.want = cam.dist; cam.userT = 6; cam.yaw = down.yaw - dx * 0.008; cam.pitch = clamp(down.pitch + dy * 0.006, 0.22, 1.45); } });
    window.addEventListener("pointerup", e => { if (down && moved < 8 && e.target === el) { const p = A3.floorPoint(e, camera, el, 0); if (p) for (let i = 0; i < 40; i++) { const r = rectOf(i); if (p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1) { const m = markList.find(x => x.i === i); ctx.onTap && ctx.onTap(i, m); break; } } } down = null; });
    const zoom = f => { cam.zoom = clamp(cam.zoom * f, 0.55, 1.8); if (cam.userT > 0) cam.want = clamp((cam.want || cam.dist) * f, 5, 30); };
    el.addEventListener("wheel", e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.08 : 0.93); }, { passive: false });
    el.addEventListener("touchmove", e => { if (e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) zoom(pinch / d); pinch = d; down = null; } }, { passive: true });
    el.addEventListener("touchend", () => { pinch = 0; });
  })();

  /* ===================================================================
     EVERY FRAME
     =================================================================== */
  function setMood(G) { // how the town looks depends on the game
    if (!G) { town.setGrowth(1, 1); todWant = null; town.paintSign(null); setEvent(null); return; }
    let n = 0; BT.BUYABLE.forEach(i => n += G.props[i].h); const h = G.E && G.E.hist.length > 2 ? G.E.hist : null;
    const growWant = G.E && G.lvl >= 2 ? clamp(0.62 + (G.E.mkt - 0.7) * 0.75, 0.45, 1.5) : clamp(0.72 + n * 0.022, 0.72, 1.35);
    const boom = h ? (h[h.length - 1].mkt > h[h.length - 3].mkt * 1.015 ? 1 : 0) : n > 3 ? 1 : 0; town.setGrowth(growWant, boom);
    todWant = set.night === false ? 1 : 0.4 + (G.round - 1) * 0.5; town.paintSign(G); setEvent(G.event);
  }
  let shadowN = 0, slow = 0, pr = maxPR, checkT = 0, frames = 0;
  function update(dt, T, real) {
    skyU.t.value = T; ripple.offset.set(T * 0.02, T * 0.013); seaN.offset.set(T * 0.05, T * 0.03);
    // time of day
    if (todWant == null) tod += dt * 0.05; else { let d = todWant - tod; if (Math.abs(d) > 3) tod = todWant; else tod += clamp(d, -dt * 0.35, dt * 0.35); }
    envT -= dt; if (envT <= 0) { envT = 0.12; applyTime(); }
    town.update(dt, T);
    payCoin.rotation.set(Math.PI / 2, 0, T * 1.8); payCoin.position.y = 0.55 + Math.sin(T * 2) * 0.06;
    cop[0].material.emissiveIntensity = T % 0.6 < 0.3 ? 3 : 0.1; cop[1].material.emissiveIntensity = T % 0.6 < 0.3 ? 0.1 : 3;
    marks.children.forEach((g, n) => { const u = g.userData; u.f.material.opacity = 0.38 + Math.sin(T * 5 + n) * 0.16; u.beam.material.opacity = 0.2 + Math.sin(T * 4 + n) * 0.12; });
    evGrp.children.forEach(s => { s.position.y = 1.42 + Math.sin(T * 2 + s.userData.p) * 0.08; });
    for (const k in piles) { const p = piles[k]; if (p.t > 0) { p.t = Math.max(0, p.t - dt); const u = 1 - p.t / 0.6; p.top.position.y = 0.24 + Math.sin(u * Math.PI) * 1.1; p.top.rotation.x = u * Math.PI * 2; } }
    updateDice(dt); updateTokens(dt, T); updateFx(dt); updateCamera(dt, T);
    // phones redraw the shadows every second frame, slow devices every third
    shadowN++; renderer.shadowMap.autoUpdate = false; if (shadowN % (town.low ? 3 : small ? 2 : 1) === 0) renderer.shadowMap.needsUpdate = true;
    // slow device? draw fewer dots
    frames++; checkT += real || dt; if (checkT > 2.5) { const fps = frames / checkT; frames = 0; checkT = 0; if (fps < 30 && document.visibilityState === "visible") { if (++slow >= 2 && pr > 1) { pr = Math.max(1, pr - 0.35); renderer.setPixelRatio(pr); view.resize(); camera.userData.k = ""; slow = 0; } else if (slow >= 3 && pr <= 1) { town.lowQuality(); sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } slow = -1e9; } } else if (slow > 0) slow = 0; }
  }
  // screen position of a token, for speech bubbles
  function screenOf(s) { const t = tokens[s]; if (!t || !t.obj.visible) return null; const v = t.obj.position.clone(); v.y += 1.25; v.project(camera); return v.z < 1 ? { x: (v.x + 1) / 2 * stage.clientWidth, y: (1 - v.y) / 2 * stage.clientHeight } : null; }
  applyTime();
  return { rectOf, centreOf, spotIn, tokens, propObjs, dice, cam, syncTokens, syncProps, moveToken, throwDice, keepDice, burst, puff, fireworks, flyCash, setMarks, setMood, update, screenOf,
    drawCard: d => { if (piles[d]) piles[d].t = 0.6; }, setTime: v => { tod = v; todWant = v; applyTime(); }, get night() { return night; }, town };
}
return { create };
})();
