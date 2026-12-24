/* The shared world and picture engine for the two 1962 bomber games
   (alert-force.html and v-force.html). Ed, 24/12/2026: "massively improve
   the game play, graphics etc".
   Sky, weather, clouds, terrain, sea, smoke and fire, shadows and the camera
   effects (bloom, sun rays, film-style exposure) all live here, so both games
   get every improvement. Needs three.js r128. Usage: var W = BomberWorld({...}). */
(function () {
"use strict";
window.BomberWorld = function (opt) {
var THREE = window.THREE, renderer = opt.renderer, HI = opt.gfx > 0, TOUCH = !!opt.touch;
var TAU = Math.PI * 2;
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function rnd(a, b) { return a + Math.random() * (b - a); }
function canvasTex(w, h, draw) { var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return new THREE.CanvasTexture(c); }

/* ================= textures and geometry helpers ================= */
var WTX = {}, kitMat = null;
function wTex(key, w, h, draw, rep) { if (!WTX[key]) { var t = canvasTex(w, h, draw); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; WTX[key] = t; } return WTX[key]; }
function pNoise(seed) { // value noise that tiles every p cells (p up to 64)
  var tab = new Float32Array(4096), s = seed | 0; for (var i = 0; i < 4096; i++) { s = (Math.imul(s, 1103515245) + 12345) | 0; tab[i] = ((s >>> 8) & 0xffff) / 65535; }
  return function (x, y, p) { var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var x0 = ((xi % p) + p) % p, x1 = (x0 + 1) % p, y0 = ((yi % p) + p) % p, y1 = (y0 + 1) % p;
    var a = tab[x0 + y0 * 64], b = tab[x1 + y0 * 64], c = tab[x0 + y1 * 64], d = tab[x1 + y1 * 64];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };
}
function pFbm(nf, u, v, p, oct) { var s = 0, a = 0.5, t = 0; for (var o = 0; o < oct; o++) { s += a * nf(u * p, v * p, p); t += a; a *= 0.5; p *= 2; } return s / t; }
function geoJoin(list, cols, uv) { // join simple geometries into one (position, normal, optional colour per part, optional uv)
  var p = [], n = [], c = cols ? [] : null, u = uv ? [] : null, col = new THREE.Color(), i;
  for (var k = 0; k < list.length; k++) {
    var q = list[k].index ? list[k].toNonIndexed() : list[k], a = q.attributes.position.array, b = q.attributes.normal.array;
    for (i = 0; i < a.length; i++) { p.push(a[i]); n.push(b[i]); }
    if (c) { col.set(cols[k]); for (i = 0; i < a.length; i += 3) c.push(col.r, col.g, col.b); }
    if (u) { var t = q.attributes.uv.array; for (i = 0; i < t.length; i++) u.push(t[i]); }
  }
  var o = new THREE.BufferGeometry();
  o.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
  if (c) o.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  if (u) o.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2));
  return o;
}
function kit() { // collects coloured parts and bakes them into a single mesh (one draw call)
  var parts = [], cols = [];
  var k = {
    add: function (geo, col, x, y, z, ry, rx, rz) { if (rx) geo.rotateX(rx); if (rz) geo.rotateZ(rz); if (ry) geo.rotateY(ry); geo.translate(x || 0, y || 0, z || 0); parts.push(geo); cols.push(col); return k; },
    box: function (w, h, d, x, z, col, ry, y0) { return k.add(new THREE.BoxGeometry(w, h, d), col, x, (y0 || 0) + h / 2, z, ry); },
    cyl: function (rt, rb, h, x, z, col, seg, y0) { return k.add(new THREE.CylinderGeometry(rt, rb, h, seg || 10), col, x, (y0 || 0) + h / 2, z); },
    mesh: function () { if (!kitMat) kitMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); return new THREE.Mesh(geoJoin(parts, cols), kitMat); }
  };
  return k;
}
// one tiling noise picture used everywhere on the graphics card: R and G are two noises, B and A the slope of R
var noiseTex = (function () {
  var N = 256, a = pNoise(7), b = pNoise(51), h = new Float32Array(N * N), d = new Uint8Array(N * N * 4), i, j;
  for (j = 0; j < N; j++) for (i = 0; i < N; i++) h[j * N + i] = pFbm(a, i / N, j / N, 8, 4);
  for (j = 0; j < N; j++) for (i = 0; i < N; i++) { var k = (j * N + i) * 4;
    d[k] = 255 * smooth((h[j * N + i] - 0.2) / 0.6); d[k + 1] = 255 * smooth((pFbm(b, i / N, j / N, 4, 5) - 0.2) / 0.6);
    d[k + 2] = clamp(128 + 1400 * (h[j * N + (i + 1) % N] - h[j * N + (i + N - 1) % N]), 0, 255); d[k + 3] = clamp(128 + 1400 * (h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i]), 0, 255); }
  var t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = HI ? 8 : 2; t.needsUpdate = true;
  return t;
})();

/* ================= air: one haze for everything =================
   Distance haze, low valley mist and a warm glow towards the sun, shared by
   every material in the scene by replacing three.js's own fog code. */
var U = {
  fxOn: { value: 0 }, fxTM: { value: 0 }, fxT: { value: 0 }, fxCam: { value: new THREE.Vector3() }, fxRot: { value: new THREE.Matrix3() },
  fxSun: { value: new THREE.Vector3(0, 1, 0) }, fxGlow: { value: new THREE.Color(0, 0, 0) }, fxMist: { value: new THREE.Vector3(0, 0.02, 0) },
  fxFog: { value: new THREE.Color(0.7, 0.8, 0.9) }, fxNF: { value: new THREE.Vector2(1800, 11000) }, fxNoise: { value: noiseTex }, fxFlash: { value: 0 }, fxShade: { value: 0.4 }
};
var AIR = [
  "uniform float fxOn,fxTM,fxT,fxFlash,fxShade; uniform vec3 fxCam,fxSun,fxGlow,fxMist; uniform mat3 fxRot; uniform sampler2D fxNoise;",
  "vec3 fxTone(vec3 c){ vec3 x=max(c-.55,0.); return min(c,vec3(.55))+.45*(1.-exp(-x/.52)); }",
  "vec3 fxHaze(vec3 fc, vec3 d){ float mu=max(dot(d,fxSun),0.); return fc+fxGlow*(.45*pow(mu,4.)+.35*pow(mu,24.))+fxFlash*vec3(.35,.4,.55); }",
  "float fxAmt(vec3 v, float nr, float fr){ float L=length(v); float f=1.-exp(-pow(max(L-nr*.25,0.)/(fr*.62),1.7)*2.2);",
  "  float a=v.y*fxMist.y; float m=fxMist.x*exp(-max(fxCam.y-fxMist.z,-60.)*fxMist.y)*L*(abs(a)<.001?1.:(1.-exp(-a))/a);",
  "  return clamp(1.-(1.-f)*exp(-min(m,1.4)),0.,1.); }"
].join("\n");
var CH = THREE.ShaderChunk;
CH.fog_pars_vertex = "#ifdef USE_FOG\n varying float fogDepth; varying vec3 fxV;\n#endif";
CH.fog_vertex = "#ifdef USE_FOG\n fogDepth=-mvPosition.z; fxV=mvPosition.xyz;\n#endif";
CH.fog_pars_fragment = "#ifdef USE_FOG\n uniform vec3 fogColor; varying float fogDepth; varying vec3 fxV;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear; uniform float fogFar;\n #endif\n" + AIR + "\n#endif";
CH.fog_fragment = [
  "#ifdef USE_FOG",
  " #ifdef FOG_EXP2",
  "  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-fogDensity*fogDensity*fogDepth*fogDepth));",
  " #else",
  "  if(fxOn>.5){ vec3 fw=fxRot*fxV; float ff=fxAmt(fw,fogNear,fogFar);",
  "   #ifdef FX_ADD", "   gl_FragColor.rgb*=1.-ff;", "   #else", "   gl_FragColor.rgb=mix(gl_FragColor.rgb,fxHaze(fogColor,normalize(fw)),ff);", "   #endif",
  "   if(fxTM>.5) gl_FragColor.rgb=fxTone(gl_FragColor.rgb); }",
  "  else gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(fogNear,fogFar,fogDepth));",
  " #endif",
  "#endif"].join("\n");
function hook(sh) { for (var k in U) sh.uniforms[k] = U[k]; }
THREE.Material.prototype.onBeforeCompile = function (sh) {
  if (this.isShaderMaterial) return; hook(sh);
  if (this.blending === THREE.AdditiveBlending) sh.fragmentShader = "#define FX_ADD\n" + sh.fragmentShader;
};
THREE.Material.prototype.customProgramCacheKey = function () { return "fx" + (this.fxKey || "") + (this.blending === THREE.AdditiveBlending ? "+" : ""); };
// a hand-written material that shares the same air. The fragment code calls fxOut(colour, vector from the camera).
function airMat(o) {
  var un = o.uniforms || {}; for (var k in U) un[k] = U[k];
  return new THREE.ShaderMaterial({ uniforms: un, vertexShader: o.vs, fragmentShader: AIR + "\nuniform vec3 fxFog; uniform vec2 fxNF;\nvec3 fxOut(vec3 c, vec3 v){ if(fxOn>.5) c=mix(c,fxHaze(fxFog,normalize(v)),fxAmt(v,fxNF.x,fxNF.y)); return fxTM>.5?fxTone(c):c; }\n" + o.fs,
    transparent: !!o.transparent, depthWrite: o.depthWrite !== false && !o.transparent, depthTest: o.depthTest !== false, side: o.side || THREE.FrontSide, blending: o.blending || THREE.NormalBlending,
    blendSrc: o.blendSrc || THREE.SrcAlphaFactor, blendDst: o.blendDst || THREE.OneMinusSrcAlphaFactor });
}

/* ================= times of day and weather ================= */
var TOD = {
  day:   { top: 0x2e6cba, hor: 0xb4d3ea, fog: 0xb3cbdf, sun: 0xfff0d4, sunI: 1.18, hemiS: 0xbcd8f5, hemiG: 0x5e5644, hemiI: 0.62, near: 1800, far: 12500, glow: 0x3c3a36, dir: [-0.62, 0.6, -0.52], lit: 0xffffff, dark: 0x8fa3ba, mist: 0.00006, exp: 1 },
  dusk:  { top: 0x2b3a70, hor: 0xe89468, fog: 0xb98078, sun: 0xffa566, sunI: 1.15, hemiS: 0xc8a0b0, hemiG: 0x3c3440, hemiI: 0.62, near: 1500, far: 11000, glow: 0xc8682a, dir: [-0.72, 0.17, -0.66], lit: 0xffc79c, dark: 0x6d5876, mist: 0.00022, exp: 1 },
  night: { top: 0x050a1a, hor: 0x1c2c4a, fog: 0x15213a, sun: 0xa9c0ff, sunI: 0.74, hemiS: 0x6f8ac6, hemiG: 0x232a38, hemiI: 0.64, near: 1000, far: 8500, glow: 0x24345c, dir: [-0.6, 0.55, -0.58], lit: 0x6f82ac, dark: 0x1c2438, mist: 0.0002, exp: 1.12 }
};
var WX = {
  clear: { cover: 0.30, cirrus: 0.8, dim: 1, vis: 1 },
  fair:  { cover: 0.46, cirrus: 0.6, dim: 1, vis: 1 },
  mist:  { cover: 0.38, cirrus: 0.7, dim: 0.95, vis: 0.7, mist: 5 },
  rain:  { cover: 0.80, cirrus: 0, dim: 0.72, vis: 0.6, grey: 0.6, fall: "rain", mist: 2 },
  storm: { cover: 0.86, cirrus: 0, dim: 0.82, vis: 0.6, grey: 0.6, fall: "rain", mist: 2, bolts: 1 },
  snow:  { cover: 0.74, cirrus: 0, dim: 0.8, vis: 0.5, grey: 0.5, fall: "snow", mist: 2 }
};
var cur = { scene: null, sky: null, sun: null, hemi: null, light: null, wx: WX.clear, tod: "day", hemiI: 0.6, focus: null, shadowR: 300, bolt: null, boltT: 0, nextBolt: 6, flash: 0, fall: null };
var glowTex = opt.glowTex;

var SKY_VS = "varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }";
function setupSky(sc, todName, wxName) {
  var wx = WX[wxName] || WX.fair, B = TOD[todName], T = {}, k, night = todName === "night", dusk = todName === "dusk";
  for (k in B) T[k] = B[k];
  var C = function (h) { return new THREE.Color(h); }, top = C(T.top), hor = C(T.hor), fog = C(T.fog), lit = C(T.lit), dark = C(T.dark), glow = C(T.glow);
  if (wx.grey) { var g0 = C(night ? 0x111a2a : dusk ? 0x7c6a70 : 0x8b98a4); top.lerp(g0, wx.grey); hor.lerp(g0, wx.grey * 0.8); fog.lerp(g0, wx.grey * 0.8); lit.lerp(g0, wx.grey * 0.6); dark.multiplyScalar(0.75); glow.multiplyScalar(0.35); }
  sc.background = fog.clone(); sc.fog = new THREE.Fog(fog.getHex(), T.near, T.far * wx.vis);
  U.fxGlow.value.copy(glow); U.fxSun.value.set(T.dir[0], T.dir[1], T.dir[2]).normalize(); U.fxMist.value.set(T.mist * (wx.mist || 1), 0.011, 20); U.fxShade.value = wx.grey ? 0.08 : night ? 0.25 : 0.42; U.fxFlash.value = 0;
  var dome = new THREE.SphereGeometry(20000, 48, 32);
  var sky = new THREE.Mesh(dome, airMat({ side: THREE.BackSide, depthWrite: false, vs: SKY_VS, uniforms: { uTop: { value: top }, uHor: { value: hor }, uSunC: { value: C(night ? 0x000000 : dusk ? 0xffb070 : 0xfff3da).multiplyScalar(wx.grey ? 0.15 : 1) } },
    fs: ["uniform vec3 uTop,uHor,uSunC; varying vec3 vD; void main(){ vec3 d=normalize(vD); float y=max(d.y,0.), mu=max(dot(d,fxSun),0.);",
      " vec3 c=mix(uHor,uTop,smoothstep(0.,1.,sqrt(y)*1.12)); c=mix(c,uTop*.68,y*y);",
      " c+=fxGlow*(.7*pow(mu,7.)+.8*pow(mu,60.))+uSunC*(.35*pow(mu,350.)+7.*smoothstep(.99985,.99994,mu))+fxFlash*vec3(.3,.35,.5);",
      " c=mix(c,fxHaze(fxFog,d),exp(-y*9.));",
      " c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;",   // dither, so there are no bands
      " gl_FragColor=vec4(fxTM>.5?fxTone(c):c,1.); }"].join("\n") }));
  sky.renderOrder = -10; sky.frustumCulled = false; sc.add(sky);
  if (night) { var moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex(), color: 0xd8e2ff, fog: false, transparent: true, depthWrite: false, opacity: wx.grey ? 0.25 : 1 })); moon.scale.set(760, 760, 1); moon.position.copy(U.fxSun.value).multiplyScalar(17000); moon.renderOrder = -7; sky.add(moon);
    var mg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x5268a0, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: wx.grey ? 0.3 : 0.9 })); mg.scale.set(4200, 4200, 1); mg.position.copy(moon.position); mg.renderOrder = -8; sky.add(mg); }
  if ((night || dusk) && !(wx.grey && dusk)) sky.add(starField(night, U.fxSun.value));
  // two layers of cloud painted across the sky: thin high cirrus and broken cumulus lit from the sun's side
  var cl = new THREE.Mesh(new THREE.SphereGeometry(19000, 48, 16, 0, TAU, 0, Math.PI * 0.5), airMat({ transparent: true, side: THREE.BackSide, vs: SKY_VS,
    uniforms: { uLit: { value: lit }, uDark: { value: dark }, uCover: { value: wx.cover }, uCir: { value: wx.cirrus * (night ? 0.35 : 1) } },
    fs: ["uniform vec3 uLit,uDark; uniform float uCover,uCir; varying vec3 vD;",
      "float dens(vec2 p){ float a=texture2D(fxNoise,p).g, b=texture2D(fxNoise,p*3.7+.31).r, c=texture2D(fxNoise,p*11.+.7).r; return a*.62+b*.27+c*.11; }",
      "void main(){ vec3 d=normalize(vD); if(d.y<.012) discard; float mu=max(dot(d,fxSun),0.);",
      " vec2 q=d.xz/(d.y+.16); vec2 p=q*.055+fxCam.xz*.0000045+fxT*.00035;",
      " float n=dens(p), th=1.-uCover, k=smoothstep(th-.06,th+.17,n);",
      " vec2 sd=normalize(fxSun.xz+1e-4)*.013; float n2=dens(p+sd); float li=clamp(.58+(n-n2)*4.2-(k*.35),0.,1.);",
      " vec3 c=mix(uDark,uLit*1.12,li)+fxGlow*(.5*pow(mu,5.)+1.6*pow(mu,20.)*(1.-k))+fxFlash*vec3(.8,.9,1.2)*k;",
      " vec2 r=mat2(.8,.6,-.6,.8)*q; float ci=texture2D(fxNoise,vec2(r.x*.03,r.y*.12)+fxT*.0002).r*texture2D(fxNoise,q*.02+.4).g; ci=smoothstep(.22,.75,ci)*uCir*.55;",
      " float a=k+(1.-k)*ci; c=mix(uLit*1.05+fxGlow*pow(mu,6.),c,k/max(a,.001));",
      " float hz=exp(-d.y*8.); c=mix(c,fxHaze(fxFog,d),hz*.9); a*=smoothstep(.012,.075,d.y);",
      " gl_FragColor=vec4(fxTM>.5?fxTone(c):c,a*.96); }"].join("\n") }));
  cl.renderOrder = -5; cl.frustumCulled = false; sky.add(cl);
  // a sheet of cloud far below, shown only when the camera is well above it
  var deck = new THREE.Mesh(new THREE.PlaneGeometry(52000, 52000), airMat({ transparent: true, uniforms: { uLit: { value: lit }, uDark: { value: dark } },
    vs: "varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
    fs: ["uniform vec3 uLit,uDark; varying vec3 vP; float dens(vec2 p){ return texture2D(fxNoise,p).g*.6+texture2D(fxNoise,p*4.1+.3).r*.28+texture2D(fxNoise,p*13.).r*.12; }",
      "void main(){ vec2 p=vP.xz*.000052+fxT*.0002; float n=dens(p), k=smoothstep(.42,.62,n); float n2=dens(p+normalize(fxSun.xz)*.006);",
      " vec3 c=mix(uDark,uLit*1.1,clamp(.6+(n-n2)*5.,0.,1.)); gl_FragColor=vec4(fxOut(c,vP-fxCam),k*.93); }"].join("\n") }));
  deck.rotation.x = -Math.PI / 2; deck.position.y = 1050; deck.visible = false; deck.renderOrder = 1; sc.add(deck);
  sky.onBeforeRender = function (r, s, cam) { deck.visible = cam.position.y > 1500; deck.position.x = cam.position.x; deck.position.z = cam.position.z; };
  // lights
  var hemi = new THREE.HemisphereLight(T.hemiS, T.hemiG, T.hemiI * (wx.grey ? 1.12 : 1)); sc.add(hemi);
  var sun = new THREE.DirectionalLight(T.sun, T.sunI * wx.dim * (wx.grey ? 0.55 : 1)); var sy = Math.max(0.3, U.fxSun.value.y);
  cur.sdir = new THREE.Vector3(U.fxSun.value.x, sy, U.fxSun.value.z).normalize(); sun.position.copy(cur.sdir); sc.add(sun); sc.add(sun.target);
  if (HI) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0007; sun.shadow.normalBias = 0.5; sun.shadow.radius = 1.6; }
  var light = new THREE.PointLight(0xffa050, 0, 900, 1.6); sc.add(light);   // the flash of an explosion
  cur.scene = sc; cur.sky = sky; cur.sun = sun; cur.hemi = hemi; cur.light = light; cur.wx = wx; cur.tod = todName; cur.hemiI = hemi.intensity; cur.focus = null; cur.lightT = 0; cur.nextBolt = rnd(3, 8); cur.flash = 0; cur.bolt = null; cur.night = night;
  cur.fall = wx.fall ? makeFall(sc, wx.fall, night) : null; cur.exp = T.exp; cur.sunC = C(T.sun).multiplyScalar(wx.grey ? 0.1 : night ? 0.12 : 1);
  setShadow(160);
  return { sky: sky, hemi: hemi, sun: sun, hemiI: hemi.intensity };
}
function moonTex() { return wTex("moon", 128, 128, function (x) { x.beginPath(); x.arc(64, 64, 54, 0, TAU); x.fillStyle = "#eef1f8"; x.fill(); x.save(); x.clip(); x.fillStyle = "rgba(120,130,150,.38)";
  [[44, 46, 14], [70, 38, 10], [56, 76, 16], [84, 72, 9], [38, 82, 7], [80, 54, 6]].forEach(function (m) { x.beginPath(); x.arc(m[0], m[1], m[2], 0, TAU); x.fill(); }); x.restore(); }); }
function starField(night, sunD) {
  var sp = [], sc2 = [], N = night ? 2600 : 260, v = new THREE.Vector3(), tint = [[1, 1, 1], [0.8, 0.88, 1], [1, 0.92, 0.78], [1, 1, 1]], sz = [];
  var mw = new THREE.Vector3(0.45, 0.5, 0.74).normalize(), e1 = new THREE.Vector3(1, 0, 0).cross(mw).normalize(), e2 = mw.clone().cross(e1);
  for (var k = 0; k < N; k++) {
    if (night && k % 2 === 0) { var a = Math.random() * TAU, w = (Math.random() + Math.random() - 1) * 0.17; v.copy(e1).multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)).addScaledVector(mw, w).normalize(); }   // the Milky Way
    else { var yy = Math.random(), th = Math.random() * TAU, rr = Math.sqrt(1 - yy * yy); v.set(Math.cos(th) * rr, yy, Math.sin(th) * rr); }
    if (v.y < 0.04 || (!night && (v.y < 0.3 || v.dot(sunD) > 0.2))) continue;
    var big = k % 23 === 1, b = (0.25 + 0.75 * Math.pow(Math.random(), 3)) * smooth(v.y * 5) * (night ? 1 : 0.6) * (big ? 1.7 : 1), tc = tint[k % 4];
    sp.push(v.x * 18000, v.y * 18000, v.z * 18000); sc2.push(tc[0] * b, tc[1] * b, tc[2] * b); sz.push(big ? 3.2 : 1.8);
  }
  var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute("aC", new THREE.Float32BufferAttribute(sc2, 3)); g.setAttribute("aS", new THREE.Float32BufferAttribute(sz, 1));
  var m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { fxT: U.fxT, uP: { value: renderer.getPixelRatio() } },
    vertexShader: "attribute vec3 aC; attribute float aS; uniform float fxT,uP; varying vec3 vC; void main(){ vC=aC*(.8+.2*sin(fxT*(2.+fract(position.x)*5.)+position.z)); gl_PointSize=aS*uP; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vC*smoothstep(.5,.1,r),1.); }" });
  var p = new THREE.Points(g, m); p.renderOrder = -9; p.frustumCulled = false; return p;
}

/* ---- rain and snow around the camera, and lightning ---- */
function makeFall(sc, kind, night) {
  var n = HI ? 2600 : 1000, p = [], e = [], snow = kind === "snow"; if (snow) n = Math.round(n * 1.3);
  for (var i = 0; i < n; i++) { var a = Math.random(), b = Math.random(), c = Math.random(); p.push(a, b, c, a, b, c); e.push(0, 1); }
  var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("aE", new THREE.Float32BufferAttribute(e, 1));
  var u = { uOff: { value: new THREE.Vector3() }, uStr: { value: new THREE.Vector3(0, -1, 0) }, uCol: { value: new THREE.Color(night ? 0x8496b8 : 0xe6eef6) }, uA: { value: snow ? 0.75 : 0.34 }, fxCam: U.fxCam };
  var m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: "attribute float aE; uniform vec3 uOff,uStr,fxCam; varying float vA; void main(){ vec3 B=vec3(90.); vec3 q=mod(position*B+uOff,B)-B*.5; vec3 w=fxCam+q+uStr*aE; float d=length(q); vA=smoothstep(45.,20.,d)*smoothstep(1.5,7.,d)*(1.-aE*.6); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }",
    fragmentShader: "uniform vec3 uCol; uniform float uA; varying float vA; void main(){ gl_FragColor=vec4(uCol,vA*uA); }" });
  var l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.renderOrder = 20; sc.add(l);
  return { l: l, u: u, snow: snow, acc: new THREE.Vector3(), last: null };
}
var TV = new THREE.Vector3(), TV2 = new THREE.Vector3();
function weatherStep(dt, cam) {
  var f = cur.fall;
  if (f) {
    if (!f.last) f.last = cam.position.clone();
    TV.copy(cam.position).sub(f.last); f.last.copy(cam.position); if (TV.length() > 60) TV.set(0, 0, 0);
    TV2.set(f.snow ? 3 : 4, f.snow ? -5 : -34, 1).multiplyScalar(dt); f.acc.add(TV2).sub(TV); f.u.uOff.value.copy(f.acc);
    TV2.sub(TV).multiplyScalar((f.snow ? 0.006 : 0.028) / Math.max(dt, 0.001)); if (TV2.length() < 0.12) TV2.setLength(0.12); if (TV2.length() > 5) TV2.setLength(5); f.u.uStr.value.lerp(TV2, 0.3);
  }
  if (cur.wx.bolts) { cur.nextBolt -= dt; if (cur.nextBolt <= 0) { cur.nextBolt = rnd(4, 13); strike(cam); } }
  if (cur.flash > 0) { cur.flash = Math.max(0, cur.flash - dt * 2.6); var fl = cur.flash * (Math.random() < 0.3 ? 0.4 : 1); U.fxFlash.value = fl; if (cur.hemi && !cur.hold) cur.hemi.intensity = cur.hemiI + fl * 1.3; }
  if (cur.bolt && (cur.boltT -= dt) <= 0) { if (cur.bolt.parent) cur.bolt.parent.remove(cur.bolt); cur.bolt.geometry.dispose(); cur.bolt = null; }
}
function strike(cam) {
  var d = rnd(2200, 6500), dir = cam.getWorldDirection(TV); var a = Math.atan2(dir.x, dir.z) + rnd(-0.9, 0.9), x = cam.position.x + Math.sin(a) * d, z = cam.position.z + Math.cos(a) * d, y = 1300, p = [], w = 9;
  function arm(x, y, z, w, n, s) { for (var i = 0; i < n && y > -20; i++) { var x2 = x + rnd(-s, s), z2 = z + rnd(-s, s), y2 = y - rnd(50, 110); var cx = Math.cos(a) * w, cz = -Math.sin(a) * w; p.push(x - cx, y, z - cz, x + cx, y, z + cz, x2 + cx, y2, z2 + cz, x - cx, y, z - cz, x2 + cx, y2, z2 + cz, x2 - cx, y2, z2 - cz); if (w > 5 && Math.random() < 0.22) arm(x2, y2, z2, w * 0.4, 5, s * 1.3); x = x2; y = y2; z = z2; } }
  arm(x, y, z, w, 30, 45);
  var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  if (cur.bolt && cur.bolt.parent) cur.bolt.parent.remove(cur.bolt);
  cur.bolt = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4.6, 6), side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); cur.bolt.frustumCulled = false; cur.scene.add(cur.bolt); cur.boltT = 0.22; cur.flash = 1;
  if (opt.thunder) opt.thunder(d);
}

/* ================= clouds you can fly through ================= */
function clouds(sc, n, y0, y1, spread, col) {
  var per = HI ? 16 : 7, N = n * per, list = [], i, j, wx = cur.wx, T = TOD[cur.tod];
  for (i = 0; i < n; i++) { var w = rnd(420, 1150), c = { x: rnd(-spread, spread), y: rnd(y0, y1), z: rnd(-spread, spread), p: [] };
    for (j = 0; j < per; j++) { var a = Math.random() * TAU, r = Math.sqrt(Math.random()), hgt = Math.pow(Math.random(), 1.5) * (1 - r * 0.75); c.p.push([Math.cos(a) * r * w * 0.62, hgt * w * 0.42, Math.sin(a) * r * w * 0.42, w * rnd(0.3, 0.55) * (1 - r * 0.35), Math.random(), 0.25 + 0.75 * hgt + rnd(-0.1, 0.1)]); }
    list.push(c); }
  var g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  var aP = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), aS = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); g.setAttribute("iP", aP); g.setAttribute("iS", aS); g.instanceCount = N;
  var lit = new THREE.Color(T.lit), dark = new THREE.Color(T.dark); if (wx.grey) { lit.multiplyScalar(0.62); dark.multiplyScalar(0.7); }
  var m = airMat({ transparent: true, uniforms: { uLit: { value: lit }, uDark: { value: dark } },
    vs: ["attribute vec3 iP,iS; varying vec2 vU; varying vec3 vR; varying vec2 vI; varying float vF; uniform vec3 fxCam;",
      "void main(){ vU=position.xy; vI=iS.yz; float a=iS.y*6.283, c=cos(a), s=sin(a); vec4 mv=viewMatrix*vec4(iP,1.); mv.xy+=vec2(position.x,position.y*.8)*iS.x; vR=iP-fxCam; vF=smoothstep(30.,260.,-mv.z); gl_Position=projectionMatrix*mv; }"].join("\n"),
    fs: ["uniform vec3 uLit,uDark; varying vec2 vU,vI; varying vec3 vR; varying float vF;",
      "void main(){ float r=length(vU); if(r>1.) discard; vec2 nu=vU*.17+vI.x*7.; float n=texture2D(fxNoise,nu).r*.65+texture2D(fxNoise,nu*2.7).g*.35;",
      " float a=smoothstep(1.,.25,r+(n-.5)*.9); if(a<.01) discard; vec3 nr=vec3(vU,sqrt(max(0.,1.-r*r))); vec3 sv=normalize(vec3(dot(fxRot[0],fxSun),dot(fxRot[1],fxSun),dot(fxRot[2],fxSun)));",
      " float l=clamp(.32+.38*dot(nr,sv)+.42*vI.y+(n-.5)*.5,0.,1.); float mu=max(dot(normalize(vR),fxSun),0.);",
      " vec3 c=mix(uDark,uLit*1.15,l)+fxGlow*1.5*pow(mu,8.)*(1.-a*.6)+fxFlash*vec3(.5,.6,.8); gl_FragColor=vec4(fxOut(c,vR),a*.62*vF); }"].join("\n") });
  var mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; sc.add(mesh);
  mesh.userData = { list: list, spread: spread, t: 0, aP: aP, aS: aS, per: per };
  cloudsFollow(mesh, new THREE.Vector3(), true); return mesh;
}
function cloudsFollow(cg, p, force) {
  if (!cg) return; var u = cg.userData, sp = u.spread, moved = !!force;
  u.list.forEach(function (c) { if (c.x - p.x > sp) { c.x -= sp * 2; moved = true; } else if (p.x - c.x > sp) { c.x += sp * 2; moved = true; } if (c.z - p.z > sp) { c.z -= sp * 2; moved = true; } else if (p.z - c.z > sp) { c.z += sp * 2; moved = true; } });
  if (!moved && --u.t > 0) return; u.t = 30;     // sort the clouds, far ones first, about twice a second
  u.list.forEach(function (c) { c.d = (c.x - p.x) * (c.x - p.x) + (c.z - p.z) * (c.z - p.z); }); u.list.sort(function (a, b) { return b.d - a.d; });
  var P = u.aP.array, S = u.aS.array, k = 0; u.list.forEach(function (c) { c.p.forEach(function (q) { P[k * 3] = c.x + q[0]; P[k * 3 + 1] = c.y + q[1]; P[k * 3 + 2] = c.z + q[2]; S[k * 3] = q[3]; S[k * 3 + 1] = q[4]; S[k * 3 + 2] = q[5]; k++; }); });
  u.aP.needsUpdate = true; u.aS.needsUpdate = true;
}

/* ================= smoke, fire and sparks: one instanced mesh ================= */
var PARTS = [], PM = null, PMAX = HI ? 1500 : 520, PC = new THREE.Color();
function partsReset(sc) {
  PARTS.length = 0;
  var g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  var a = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 4), 4), c = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 4), 4), e = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 2), 2);
  g.setAttribute("iP", a); g.setAttribute("iC", c); g.setAttribute("iE", e); g.instanceCount = 0;
  var m = airMat({ transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uSunI: { value: 0 } },
    vs: ["attribute vec4 iP,iC; attribute vec2 iE; varying vec4 vC; varying vec2 vU,vE; varying vec3 vR; uniform vec3 fxCam;",
      "void main(){ vU=position.xy; vC=iC; vE=iE; vR=iP.xyz-fxCam; vec4 mv=viewMatrix*vec4(iP.xyz,1.); mv.xy+=position.xy*iP.w; gl_Position=projectionMatrix*mv; }"].join("\n"),
    fs: ["uniform float uSunI; varying vec4 vC; varying vec2 vU,vE; varying vec3 vR;",
      "void main(){ float r=length(vU); if(r>1.) discard; float a; vec3 c=vC.rgb;",
      " if(vE.y>.5){ a=pow(1.-r,2.2)+smoothstep(.35,0.,r)*.6; c*=1.-(fxOn>.5?fxAmt(vR,fxNF.x,fxNF.y):0.); gl_FragColor=vec4(c*a*vC.a,0.); return; }",
      " vec2 nu=vU*.13+vE.x*9.; float n=texture2D(fxNoise,nu).r*.6+texture2D(fxNoise,nu*2.9).r*.4; a=smoothstep(1.,.15,r+(n-.5)*.85)*vC.a;",
      " vec3 nr=vec3(vU,sqrt(1.-r*r)), sv=vec3(dot(fxRot[0],fxSun),dot(fxRot[1],fxSun),dot(fxRot[2],fxSun)); c*=.72+.34*dot(nr,sv)+(n-.5)*.5; gl_FragColor=vec4(fxOut(c,vR)*a,a); }"].join("\n") });
  PM = new THREE.Mesh(g, m); PM.frustumCulled = false; PM.renderOrder = 10; PM.userData = { a: a, c: c, e: e, g: g }; sc.add(PM);
}
// opt: color, size, life, v, grow, op, drag, g (gravity), add (glows), hot (brightness for fire), rise
function puff(p, o) {
  if (!PM) return null; if (PARTS.length >= PMAX) PARTS.shift();
  PC.setHex(o.color == null ? 0xffffff : o.color); var h = o.hot || (o.add ? 1.6 : cur.night ? 0.42 : 1); // smoke is dark at night, fire is not
  var q = { x: p.x, y: p.y, z: p.z, vx: o.v ? o.v.x : 0, vy: o.v ? o.v.y : 0, vz: o.v ? o.v.z : 0, life: o.life || 1.5, t: 0, grow: o.grow == null ? 1.5 : o.grow, size: (o.size || 5) * 0.62, op: o.op == null ? 0.8 : o.op, drag: o.drag == null ? 0.6 : o.drag, g: o.g || 0, r: PC.r * h, gr: PC.g * h, b: PC.b * h, add: o.add ? 1 : 0, sd: Math.random(), trail: o.trail || 0, tt: 0 };
  PARTS.push(q); return q;
}
function partsStep(dt) {
  for (var i = PARTS.length - 1; i >= 0; i--) { var o = PARTS[i]; o.t += dt; if (o.t >= o.life) { PARTS.splice(i, 1); continue; }
    var k = Math.max(0, 1 - o.drag * dt); o.vx *= k; o.vy = o.vy * k - o.g * dt; o.vz *= k; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    if (o.trail && (o.tt -= dt) < 0) { o.tt = 0.05; puff(o, { color: 0x3a3836, size: o.trail, grow: 2.5, life: 1.3, op: 0.5 }); } }
}
function partsDraw(cam) {
  if (!PM) return; var u = PM.userData, A = u.a.array, C = u.c.array, E = u.e.array, n = PARTS.length, e = cam.matrixWorld.elements, i, o;
  for (i = 0; i < n; i++) { o = PARTS[i]; o.d = -((o.x - e[12]) * e[8] + (o.y - e[13]) * e[9] + (o.z - e[14]) * e[10]); }
  var L = PARTS.slice().sort(function (a, b) { return b.d - a.d; });
  for (i = 0; i < n; i++) { o = L[i]; var k = o.t / o.life, j = i * 4; A[j] = o.x; A[j + 1] = o.y; A[j + 2] = o.z; A[j + 3] = o.size * (1 + o.grow * k); C[j] = o.r; C[j + 1] = o.gr; C[j + 2] = o.b; C[j + 3] = o.op * (1 - k) * (k < 0.08 ? k * 12.5 : 1); E[i * 2] = o.sd; E[i * 2 + 1] = o.add; }
  u.g.instanceCount = n; u.a.needsUpdate = u.c.needsUpdate = u.e.needsUpdate = true;
}
var EV = new THREE.Vector3();
function boomLight(p, k, col) { if (!cur.light) return; cur.light.position.copy(p); cur.light.color.setHex(col || 0xffa050); cur.light.intensity = 5 * k; cur.lightT = 0.5; cur.lightK = 5 * k; }
function explode(p, big) {
  var s = big ? 1 : 0.55, q = HI ? 1 : 0.5, i; function dir(k, up) { return EV.set(rnd(-1, 1), rnd(up == null ? -1 : up, 1), rnd(-1, 1)).normalize().multiplyScalar(k * rnd(0.4, 1)); }
  puff(p, { color: 0xfff0c8, add: 1, hot: 5, size: 46 * s, grow: 1.4, life: 0.22, op: 1 });
  for (i = 0; i < 9 * q; i++) puff(p, { color: [0xffd070, 0xff8a30, 0xff5a18][i % 3], add: 1, hot: 2.4, size: 17 * s, grow: 1.9, life: rnd(0.35, 0.8), op: 0.9, v: dir(46 * s) });
  for (i = 0; i < 14 * q; i++) puff(p, { color: [0x2a2624, 0x4a4440, 0x6a625c][i % 3], size: 15 * s, grow: 3.4, life: rnd(1.6, 3.6), op: 0.75, v: dir(30 * s, -0.4), g: -3 });
  for (i = 0; i < (big ? 14 : 7) * q; i++) puff(p, { color: 0xffb860, add: 1, hot: 4, size: 1.7, grow: -0.4, life: rnd(0.8, 1.7), op: 1, v: dir(95 * s, -0.3), g: 26, drag: 0.3, trail: big && i < 5 && HI ? 3 : 0 });
  boomLight(p, s);
}
// flak shell bursting: a sharp flash and a black puff that hangs in the air
function flak(p) {
  puff(p, { color: 0xffd890, add: 1, hot: 5, size: 20, grow: 0.8, life: 0.14, op: 1 });
  for (var i = 0; i < (HI ? 7 : 4); i++) puff(p, { color: i % 2 ? 0x1b1b1d : 0x34332f, size: 9, grow: 1.5, life: rnd(3, 5.5), op: 0.85, drag: 2.4, v: EV.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(17) });
  boomLight(p, 0.45, 0xffd090);
}

/* ================= terrain ================= */
var THEMES = {
  tundra:   { amp: 260, ridge: 130, sc: 0.00034, valley: 0.6, vw: 900, low: [0x77754e, 0x5f6b40], mid: 0x8b8468, rock: 0x6e6a62, snow: 0xe4e9ec, snowH: 520, water: 0x1d3c50, sand: 0x9d9474, trees: 22, tree: 0x3d4a2e },
  forest:   { amp: 330, ridge: 180, sc: 0.00036, valley: 0.65, vw: 900, low: [0x3f5a2c, 0x566e38], mid: 0x5d6a3e, rock: 0x6c685e, snow: 0xdfe4e6, snowH: 800, water: 0x1b3a4a, sand: 0x8b8466, trees: 95, tree: 0x26401f },
  snow:     { amp: 460, ridge: 280, sc: 0.00033, valley: 0.7, vw: 1000, low: [0xd3dbe3, 0xc0cbd6], mid: 0xb4bec8, rock: 0x565d65, snow: 0xe6ecf2, snowH: 160, water: 0x142c3e, sand: 0xcfd6da, trees: 45, tree: 0x2f4236 },
  mountain: { amp: 860, ridge: 600, sc: 0.00030, valley: 0.82, vw: 1100, low: [0x45572f, 0x5a6638], mid: 0x6f6a58, rock: 0x5e5b57, snow: 0xf0f4f7, snowH: 620, water: 0x173242, sand: 0x857e66, trees: 60, tree: 0x263a22 }
};
var SEED = 1, TER = null;
function hash(i, j) { var h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(SEED, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, z) { var i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j; var u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); var a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, z) { var s = 0, a = 0.5, f = 1; for (var o = 0; o < 5; o++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s / 0.97; }
function ridgeN(x, z) { var s = 0, a = 0.5, f = 1; for (var o = 0; o < 3; o++) { var n = 1 - Math.abs(vnoise(x * f, z * f) * 2 - 1); s += a * n * n; f *= 2.1; a *= 0.5; } return s / 0.875; }
function segDist(px, pz, a, b) { var dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? clamp(((px - a.x) * dx + (pz - a.z) * dz) / l, 0, 1) : 0; var x = a.x + dx * t - px, z = a.z + dz * t - pz; return Math.sqrt(x * x + z * z); }
function routeX(z) { var R = TER.route; for (var i = 0; i < R.length - 2; i++) if (z >= R[i + 1].z) break; var a = R[i], b = R[i + 1]; return a.x + (b.x - a.x) * clamp((z - a.z) / ((b.z - a.z) || -1), 0, 1); }
function riverX(z) { return routeX(z) + Math.sin(z * 0.0013) * 210 + Math.sin(z * 0.0043 + 1) * 55; }
function H(x, z) {
  if (!TER) return 0;
  var inland = smooth((-z - 150) / 2200);
  if (inland <= 0) return -40;
  var th = TER.th, sc = th.sc;
  var n = fbm(x * sc + 11.3, z * sc + 7.7), r = ridgeN(x * sc * 1.7 + 40, z * sc * 1.7 + 40);
  var h = Math.pow(n, 1.7) * th.amp * 1.9 + r * th.ridge;
  var dv = 1e9, R = TER.route; for (var i = 0; i < R.length - 1; i++) { var d = segDist(x, z, R[i], R[i + 1]); if (d < dv) dv = d; }
  h *= 1 - th.valley * Math.exp(-dv * dv / (th.vw * th.vw));
  var rd = Math.abs(x - riverX(z)); if (rd < 620) h *= lerp(0.24, 1, smooth((rd - 60) / 560));   // the river has cut a flat valley floor you can hide in
  var tx = x - TER.tgt.x, tz = z - TER.tgt.z, td = tx * tx + tz * tz; h = lerp(h, 25, Math.exp(-td / (650 * 650)));
  return lerp(-40, 14 + h, inland);
}
function meshH(x, z) { // height of the drawn terrain mesh (same triangles as the chunks), for things laid on the ground
  var T = TER, st = T.CH / T.SEG, gx = (x + T.CH / 2) / st, gz = (z + T.CH / 2) / st, ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz;
  var x0 = ix * st - T.CH / 2, z0 = iz * st - T.CH / 2, hb = H(x0, z0 + st), hd = H(x0 + st, z0);
  if (u + v <= 1) { var ha = H(x0, z0); return ha + (hd - ha) * u + (hb - ha) * v; }
  var hc = H(x0 + st, z0 + st); return hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
}
// ground with grain, rock faces, cloud shadows and (on missions) a river, all worked out per pixel
function groundMat(o) {
  var m = new THREE.MeshPhongMaterial({ vertexColors: !!o.vc, color: o.color == null ? 0xffffff : o.color, specular: 0x000000, shininess: 1 });
  m.fxKey = "gnd" + (o.river ? "R" : "") + (HI ? "h" : "l");
  var un = { uRock: { value: new THREE.Color(o.rock == null ? 0x77736a : o.rock) }, uIce: { value: new THREE.Color(o.ice == null ? 0x2b4658 : o.ice) }, uBank: { value: new THREE.Color(o.bank == null ? 0x6f6a50 : o.bank) }, uFro: { value: o.frozen ? 1 : 0 }, uR: { value: o.river || [] }, uTgt: { value: o.tgt || new THREE.Vector2(1e6, 1e6) }, uSkyC: { value: U.fxFog.value } };
  m.onBeforeCompile = function (sh) {
    hook(sh); for (var k in un) sh.uniforms[k] = un[k];
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; varying vec3 vN0;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vW=(modelMatrix*vec4(position,1.)).xyz; vN0=normalize(mat3(modelMatrix)*normal);");
    var fr = sh.fragmentShader;
    fr = fr.replace("#include <common>", ["#include <common>", "varying vec3 vW; varying vec3 vN0; uniform vec3 uRock,uIce,uBank,uSkyC; uniform float uFro; uniform vec2 uTgt; float gRiv=0.; vec2 gG;",
      o.river ? "uniform vec2 uR[4]; float rivX(float z){ vec2 a=uR[0],b=uR[1]; if(z<uR[1].y){a=uR[1];b=uR[2];} if(z<uR[2].y){a=uR[2];b=uR[3];} float t=clamp((z-a.y)/min(b.y-a.y,-1.),0.,1.); return mix(a.x,b.x,t)+sin(z*.0013)*210.+sin(z*.0043+1.)*55.; }" : ""].join("\n"));
    fr = fr.replace("#include <color_fragment>", ["#include <color_fragment>",
      "{ vec2 w=vW.xz; float dst=length(vW-fxCam), nr=smoothstep(900.,60.,dst), md=smoothstep(4500.,500.,dst);",
      " vec4 a=texture2D(fxNoise,w*.0019+.13), b=texture2D(fxNoise,w*.0117), c=texture2D(fxNoise,w*.083); vec4 e=texture2D(fxNoise,w*.31);",
      " vec3 col=diffuseColor.rgb; float br=.80+.22*a.r+.24*(b.r-.5)*md+.34*(c.r-.5)*nr+.3*(e.g-.5)*smoothstep(260.,20.,dst)+.12;",
      " col*=br; col=mix(col,col*vec3(1.09,1.02,.86),clamp((a.g-.45)*1.6,0.,1.)*(1.-uFro));",
      " float rk=smoothstep(.86,.72,vN0.y+(b.r-.5)*.22+(c.r-.5)*.12*nr); float st=.82+.2*sin(vW.y*.33+a.r*9.+b.r*5.)+.35*(b.g-.5)+.3*(c.r-.5)*nr; col=mix(col,uRock*st*1.05,rk);",
      " gG=((b.ba-.5)*1.1*md+(c.ba-.5)*1.*nr+(e.ba-.5)*.5*smoothstep(260.,20.,dst))*(1.+rk);",
      o.river ? " { float z=w.y, x0=rivX(z), sl=(rivX(z-20.)-rivX(z+20.))/40.; float d=abs(w.x-x0)/sqrt(1.+sl*sl)+(b.r-.5)*46.+(c.r-.5)*9.; vec2 q=w-uTgt; float on=step(z,-420.)*smoothstep(560.,640.,length(q)); gRiv=smoothstep(62.,58.,d)*on; col=mix(col,uBank*(.75+.5*c.r),smoothstep(88.,60.,d)*on); if(gRiv>0.){ vec3 ic=uIce*(.86+.3*b.r); if(uFro>.5){ float cr=smoothstep(.03,.0,abs(b.g-.5))*nr; ic=mix(ic,vec3(.93,.97,1.),.55*smoothstep(.45,.7,a.r+b.r*.3))-cr*.18; } col=mix(col,ic,gRiv); gG=mix(gG,uFro>.5?gG*.12:((texture2D(fxNoise,w*.03+vec2(0.,fxT*.05)).ba-.5)+(texture2D(fxNoise,w*.09-vec2(fxT*.02,0.)).ba-.5))*.16*md,gRiv); } }" : "",
      " diffuseColor.rgb=col; }"].join("\n"));
    fr = fr.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal=normalize(normal+(viewMatrix*vec4(-gG.x,0.,-gG.y,0.)).xyz*.75);");
    fr = fr.replace("#include <lights_fragment_end>", ["#include <lights_fragment_end>",
      "{ vec2 cw=(vW.xz+fxSun.xz/max(fxSun.y,.25)*-1200.)*.00013+fxT*.0016; float cs=texture2D(fxNoise,cw).g*.7+texture2D(fxNoise,cw*3.3).r*.3; reflectedLight.directDiffuse*=1.-fxShade*smoothstep(.45,.62,cs); }"].join("\n"));
    fr = fr.replace("#include <envmap_fragment>", ["#include <envmap_fragment>",
      "if(gRiv>0.){ vec3 V=normalize(fxCam-vW); vec3 N=normalize(vec3(-gG.x,1.,-gG.y)); float fr=.04+.96*pow(1.-max(dot(V,N),0.),5.); vec3 R=reflect(-V,N); float g=pow(max(dot(R,fxSun),0.),uFro>.5?90.:260.); outgoingLight=mix(outgoingLight,uSkyC*.95,clamp(fr*(uFro>.5?.45:1.1),0.,.85)*gRiv)+fxGlow*0.+vec3(1.,.86,.66)*g*gRiv*(uFro>.5?.5:2.2)*step(.09,uSkyC.g); }"].join("\n"));
    sh.fragmentShader = fr;
  };
  return m;
}
function seaMat(col) {
  return airMat({ uniforms: { uCol: { value: new THREE.Color(col) }, uSunC: { value: cur.sunC || new THREE.Color(1, 1, 1) } },
    vs: "varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
    fs: ["uniform vec3 uCol,uSunC; varying vec3 vP; void main(){ vec3 v=vP-fxCam; float L=length(v); vec3 V=-v/L; vec2 w=vP.xz;",
      " vec2 g=(texture2D(fxNoise,w*.0009+fxT*.0011).ba-.5)*.22+(texture2D(fxNoise,w*.0052-fxT*.004).ba-.5)*.34*smoothstep(9000.,600.,L)+(texture2D(fxNoise,w*.027+vec2(fxT*.02,-fxT*.013)).ba-.5)*.42*smoothstep(1600.,60.,L);",
      " vec3 N=normalize(vec3(-g.x,1.,-g.y)); float fr=.03+.97*pow(1.-clamp(dot(V,N),0.,1.),5.); vec3 R=reflect(-V,N); R.y=abs(R.y);",
      " vec3 sk=mix(fxHaze(fxFog,R),fxFog*vec3(.45,.62,.9),smoothstep(0.,.6,R.y)); float big=texture2D(fxNoise,w*.00021).r;",
      " vec3 c=mix(uCol*(.55+.5*big),sk,clamp(fr,0.,.9)); float s=max(dot(R,fxSun),0.); c+=uSunC*(pow(s,420.)*5.+pow(s,40.)*.22);",
      " float cap=smoothstep(.80,.9,texture2D(fxNoise,w*.012+fxT*.006).r)*smoothstep(.55,.75,texture2D(fxNoise,w*.0016).g)*smoothstep(2600.,200.,L); c+=cap*.35*(fxFog+.1);",
      " gl_FragColor=vec4(fxOut(c,v),1.); }"].join("\n") });
}
function sea(sc, size, col) { var w = new THREE.Mesh(new THREE.PlaneGeometry(size, size), seaMat(col)); w.rotation.x = -Math.PI / 2; sc.add(w); return w; }

// farmland round an air base: a patchwork of fields out to the horizon, with plain mown grass on the airfield itself
function countryside(sc, o) {
  var t = wTex("fields" + o.key, 1024, 1024, function (x, w, h) {
    function split(a, b, c, d, n) { var W0 = c - a, H0 = d - b; if (n > 0 && (W0 > 70 || H0 > 70) && Math.random() < 0.96) { var k = o.grid ? 0.5 : rnd(0.34, 0.66); if (W0 > H0) { split(a, b, a + W0 * k, d, n - 1); split(a + W0 * k, b, c, d, n - 1); } else { split(a, b, c, b + H0 * k, n - 1); split(a, b + H0 * k, c, d, n - 1); } return; }
      x.fillStyle = o.cols[Math.floor(Math.random() * o.cols.length)]; x.fillRect(a, b, W0, H0); x.save(); x.beginPath(); x.rect(a, b, W0, H0); x.clip(); x.globalAlpha = 0.1; x.strokeStyle = "#1d1a0c"; x.lineWidth = 1; var v = Math.random() < 0.5; for (var i = 0; i < 60; i++) { x.beginPath(); if (v) { x.moveTo(a + i * 4, b); x.lineTo(a + i * 4, d); } else { x.moveTo(a, b + i * 4); x.lineTo(c, b + i * 4); } x.stroke(); } x.restore();
      x.strokeStyle = o.hedge; x.lineWidth = o.grid ? 1.5 : 3; x.strokeRect(a, b, W0, H0); }
    split(0, 0, w, h, 8);
    for (var k = 0; k < (o.woods || 0); k++) { x.fillStyle = o.hedge; var cx = Math.random() * w, cy = Math.random() * h; for (var j = 0; j < 14; j++) { x.beginPath(); x.arc(cx + rnd(-26, 26), cy + rnd(-20, 20), rnd(5, 13), 0, TAU); x.fill(); } }
  }, true); t.repeat.set(10, 10); t.anisotropy = 8;
  var m = groundMat({ color: o.tint || 0xffffff }); m.map = t;
  var g = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000, 80, 80), m); g.rotation.x = -Math.PI / 2; g.position.y = -0.8; g.receiveShadow = HI; g.userData.flat = true; sc.add(g);
  var gm = groundMat({ color: o.grass }); gm.polygonOffset = true; gm.polygonOffsetFactor = -1; gm.polygonOffsetUnits = -1;
  var a = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.d, 6, 18), gm); a.rotation.x = -Math.PI / 2; a.position.set(o.x, 0, o.z); a.receiveShadow = HI; sc.add(a);
  // trees in belts and clumps, clear of the airfield
  var n = 0, N = HI ? 1500 : 500, im = new THREE.InstancedMesh(o.fir ? treeGeo() : bushGeo(), treeMat(), N), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (var i = 0; i < N * 6 && n < N; i++) { var an = rnd(0, TAU), r = rnd(700, 3600); pv.set(o.x + Math.cos(an) * r, -1, o.z + Math.sin(an) * r * 1.4); if (Math.abs(pv.x - o.x) < o.w / 2 - 20 && Math.abs(pv.z - o.z) < o.d / 2 - 60) continue; if (Math.sin(pv.x * 0.004 + 1) * Math.sin(pv.z * 0.003) + Math.sin(pv.x * 0.011) * 0.4 < rnd(-0.5, 0.3)) continue;
    var s = rnd(0.6, 1.15); q.setFromAxisAngle(up, rnd(0, TAU)); sv.set(s, s * rnd(0.9, 1.3), s); m4.compose(pv, q, sv); im.setMatrixAt(n, m4); im.setColorAt(n++, c.setHex(o.tree).multiplyScalar(rnd(0.85, 1.5))); }
  im.count = n; im.frustumCulled = false; sc.add(im); return g;
}
var BUSH = null;
function bushGeo() { // a round broadleaf tree
  if (BUSH) return BUSH; var P = [], N = [], C = []; [[0, 11, 0, 7], [4, 8, 2, 5], [-4, 9, -2, 5.4], [1, 15, -1, 5]].forEach(function (b) { var g = new THREE.IcosahedronGeometry(b[3], 0), p = g.attributes.position.array, i; for (i = 0; i < p.length; i += 3) { var l = Math.hypot(p[i], p[i + 1], p[i + 2]); P.push(p[i] + b[0], p[i + 1] * 0.9 + b[1], p[i + 2] + b[2]); N.push(p[i] / l, p[i + 1] / l, p[i + 2] / l); var k = clamp(0.35 + (p[i + 1] + b[1]) / 22, 0.4, 1.3); C.push(k, k, k * 0.9); } });
  BUSH = new THREE.BufferGeometry(); BUSH.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); BUSH.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); BUSH.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return BUSH;
}
var TREE = null, ROCK = null;
function treeGeo() { // a three-tier fir, darker inside and lighter at the tips
  if (TREE) return TREE; var P = [], N = [], C = [];
  [[0, 8.2, 11, 0.62], [6, 6.2, 10, 0.85], [12, 4, 12, 1.12]].forEach(function (t, k) { var s = 6, y0 = 2 + t[0], y1 = y0 + t[2];
    for (var i = 0; i < s; i++) { var a = (i + k * 0.5) / s * TAU, b = (i + 1 + k * 0.5) / s * TAU, r = t[1], j = 1 - (i % 2) * 0.16; var m = (a + b) / 2;
      P.push(0, y1, 0, Math.cos(b) * r * j, y0, Math.sin(b) * r * j, Math.cos(a) * r, y0 - 0.8, Math.sin(a) * r); for (var q = 0; q < 3; q++) N.push(Math.cos(m) * 0.75, 0.66, Math.sin(m) * 0.75); C.push(t[3] * 1.25, t[3] * 1.25, t[3] * 1.2, t[3] * 0.72, t[3] * 0.72, t[3] * 0.72, t[3] * 0.72, t[3] * 0.72, t[3] * 0.72); } });
  TREE = new THREE.BufferGeometry(); TREE.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); TREE.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); TREE.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return TREE;
}
function treeMat() { return new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); }
function rockGeo() { if (ROCK) return ROCK; var g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position; for (var i = 0; i < p.count; i++) { var k = 0.75 + 0.5 * Math.abs(Math.sin(p.getX(i) * 7 + p.getY(i) * 13 + p.getZ(i) * 5)); p.setXYZ(i, p.getX(i) * k * 1.3, p.getY(i) * k * 0.75, p.getZ(i) * k); } g.computeVertexNormals(); ROCK = g; return g; }

function terrainLines(sc) { // a road, a railway and a power line following the valley towards the target
  var T = TER, zEnd = T.tgt.z + 300, P = [], C = [], I = [], col = new THREE.Color();
  function px(z, off) { return riverX(z) + off + Math.sin(z * 0.0021 + off) * 60; }
  function ribbon(off, hw, hex, lift) { var prev = -1; col.set(hex);
    for (var z = -420; z > zEnd; z -= 20) { var x = px(z, off), sl = (px(z - 20, off) - px(z + 20, off)) / 40, nl = Math.sqrt(1 + sl * sl), nx = hw / nl, nz = hw * sl / nl;
      var y1 = meshH(x - nx, z - nz), y2 = meshH(x + nx, z + nz);
      if (y1 < 5 || y2 < 5) { prev = -1; continue; }
      var k = P.length / 3; P.push(x - nx, y1 + lift, z - nz, x + nx, y2 + lift, z + nz); C.push(col.r, col.g, col.b, col.r, col.g, col.b);
      if (prev >= 0) I.push(prev, prev + 1, k, prev + 1, k + 1, k); prev = k; }
  }
  ribbon(170, 4.5, T.frozen ? 0x8d9296 : 0x56524a, 0.9);                    // road
  ribbon(-200, 4.6, 0x716c62, 0.9); ribbon(-200, 1.4, 0x2e2b29, 1.15);      // railway: ballast and track
  var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.frustumCulled = false; m.receiveShadow = true; sc.add(m);
  // pylons
  var pg = [new THREE.CylinderGeometry(0.5, 3.2, 30, 4, 1, true)]; pg[0].translate(0, 15, 0);
  [[18, 22], [13, 27]].forEach(function (q) { var b = new THREE.BoxGeometry(q[0], 0.7, 0.9); b.translate(0, q[1], 0); pg.push(b); });
  var pts = [], z2;
  for (z2 = -500; z2 > zEnd - 200; z2 -= 300) { var x2 = px(z2, -330), y = meshH(x2, z2); if (y < 5) continue; pts.push([x2, y, z2, Math.atan2(px(z2 - 40, -330) - px(z2 + 40, -330), -80)]); }
  var im = new THREE.InstancedMesh(geoJoin(pg), new THREE.MeshLambertMaterial({ color: 0x6f777c, side: THREE.DoubleSide }), Math.max(1, pts.length)), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sv = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), W = [];
  pts.forEach(function (p, i) { q4.setFromAxisAngle(up, p[3]); pv.set(p[0], p[1] - 1, p[2]); m4.compose(pv, q4, sv); im.setMatrixAt(i, m4);
    var n = pts[i + 1]; if (!n || Math.abs(n[2] - p[2]) > 320) return;
    [-9, 9].forEach(function (o) { var c1 = Math.cos(p[3]) * o, s1 = -Math.sin(p[3]) * o, c2 = Math.cos(n[3]) * o, s2 = -Math.sin(n[3]) * o, mx = (p[0] + c1 + n[0] + c2) / 2, mz = (p[2] + s1 + n[2] + s2) / 2, my = (p[1] + n[1]) / 2 + 16;
      W.push(p[0] + c1, p[1] + 21, p[2] + s1, mx, my, mz, mx, my, mz, n[0] + c2, n[1] + 21, n[2] + s2); }); });
  im.count = pts.length; im.frustumCulled = false; im.castShadow = HI; sc.add(im);
  var wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(W, 3));
  var wl = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x2a2d30, transparent: true, opacity: 0.55 })); wl.frustumCulled = false; sc.add(wl);
}
function buildTerrain(sc, mis, route) {
  var th = THEMES[mis.theme], CHK = 1600, SEG = HI ? 56 : 30, RAD = HI ? 3 : 2, frozen = mis.theme === "snow" || mis.theme === "tundra";
  TER = { th: th, CH: CHK, SEG: SEG, RAD: RAD, chunks: {}, pool: [], route: route.slice(0, 4), tgt: route[3], ci: null, cj: null, sc: sc, frozen: frozen, buf: new Float32Array((SEG + 3) * (SEG + 3)) };
  TER.mat = groundMat({ vc: true, rock: th.rock, frozen: frozen, ice: frozen ? 0xa9c3d4 : th.water, bank: frozen ? 0xdfe6ec : 0x6f6a50, river: TER.route.map(function (r) { return new THREE.Vector2(r.x, r.z); }), tgt: new THREE.Vector2(TER.tgt.x, TER.tgt.z) });
  TER.treeN = Math.max(1, Math.round(th.trees * (HI ? 9 : 3.5))); TER.rockN = HI ? 50 : 14;
  TER.treeMat = treeMat(); TER.rockMat = new THREE.MeshLambertMaterial({ color: th.rock });
  TER.cols = { lowA: new THREE.Color(th.low[0]), lowB: new THREE.Color(th.low[1]), mid: new THREE.Color(th.mid), rock: new THREE.Color(th.rock), snow: new THREE.Color(th.snow), sand: new THREE.Color(th.sand), tree: new THREE.Color(th.tree), ice: new THREE.Color(frozen ? 0xb8ccd9 : th.water) };
  TER.water = sea(sc, 44000, th.water);
  // the far country: one big coarse mesh out to the horizon, rebuilt a few rows at a time
  var FS = HI ? 88 : 48, FW = HI ? 28000 : 20000, fg = new THREE.PlaneGeometry(FW, FW, FS, FS); fg.rotateX(-Math.PI / 2); fg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(fg.attributes.position.count * 3), 3));
  var fm = new THREE.Mesh(fg, TER.mat); fm.frustumCulled = false; sc.add(fm);
  TER.far = { mesh: fm, S: FS, W: FW, row: -1, h: new Float32Array((FS + 1) * (FS + 1)), cx: 0, cz: 0 };
  terrainLines(sc);
}
var GC = new THREE.Color();
function groundCol(c, y, ny, wx, wz) {
  var T = TER, th = T.th, K = T.cols, v = vnoise(wx * 0.004, wz * 0.004), snowy = th.snowH < 300;
  if (y < 3) c.copy(K.sand);
  else {
    c.copy(K.lowA).lerp(K.lowB, v); if (y > th.amp * 0.45) c.lerp(K.mid, clamp((y - th.amp * 0.45) / (th.amp * 0.5), 0, 1));
    var wood = vnoise(wx * 0.0021 + 5, wz * 0.0021 + 9); if (wood > 0.46 && th.trees > 20 && !snowy) c.lerp(K.tree, clamp((wood - 0.46) * 4, 0, 0.7));                       // darker floor under the woods
    if (!snowy) { var sp = vnoise(wx * 0.0017 + 31, wz * 0.0017 + 3) + v * 0.25; if (sp > 0.7) c.lerp(K.snow, clamp((sp - 0.7) * 6, 0, 1) * (T.frozen ? 0.8 : 0.35) * (ny > 0.8 ? 1 : 0.4)); }   // drifts of old snow
  }
  if (y > th.snowH + v * 80) c.lerp(K.snow, clamp((y - th.snowH - v * 80) / 120, 0, 1) * (ny > 0.6 ? 1 : 0.5));
  if (y > 3 && y < 14 + th.amp * 0.07 && ny > 0.985) c.lerp(K.ice, clamp((ny - 0.985) * 160, 0, 1) * clamp((14 + th.amp * 0.07 - y) / 6, 0, 1) * 0.5);                          // boggy hollows
  return c;
}
function fillChunk(ch, ci, cj) {
  var T = TER, th = T.th, g = ch.mesh.geometry, pos = g.attributes.position.array, nor = g.attributes.normal.array, col = g.attributes.color.array, K = T.cols, S = T.SEG, st = T.CH / S, W = S + 3, B = T.buf;
  var x0 = ci * T.CH, z0 = cj * T.CH, i, j, k, c = GC, top = -1e9, bot = 1e9;
  ch.mesh.position.set(x0, 0, z0);
  for (j = 0; j < W; j++) for (i = 0; i < W; i++) B[j * W + i] = H(x0 - T.CH / 2 + (i - 1) * st, z0 - T.CH / 2 + (j - 1) * st);
  for (j = 0, k = 0; j <= S; j++) for (i = 0; i <= S; i++, k++) {
    var q = (j + 1) * W + i + 1, y = B[q], nx = B[q - 1] - B[q + 1], nz = B[q - W] - B[q + W], l = 1 / Math.sqrt(nx * nx + nz * nz + 4 * st * st), ny = 2 * st * l;
    pos[k * 3 + 1] = y; nor[k * 3] = nx * l; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz * l; if (y > top) top = y; if (y < bot) bot = y;
    groundCol(c, y, ny, x0 + pos[k * 3], z0 + pos[k * 3 + 2]); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = true;
  if (!g.boundingSphere) g.boundingSphere = new THREE.Sphere(); g.boundingSphere.center.set(0, (top + bot) / 2, 0); g.boundingSphere.radius = Math.hypot(T.CH * 0.71, (top - bot) / 2);
  // trees, in clumps, and loose rocks
  var cnt = T.treeN, m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sv = new THREE.Vector3(), pv = new THREE.Vector3(), placed = 0;
  var rs = (ci * 7349 + cj * 1931 + SEED * 13) | 0;
  function rr() { rs = (Math.imul(rs, 1103515245) + 12345) | 0; return ((rs >>> 8) & 0xffff) / 65536; }
  function hAt(lx, lz) { var u = (lx + T.CH / 2) / st, v = (lz + T.CH / 2) / st, a = Math.floor(u), b = Math.floor(v), q = (b + 1) * W + a + 1; u -= a; v -= b; return (B[q] * (1 - u) + B[q + 1] * u) * (1 - v) + (B[q + W] * (1 - u) + B[q + W + 1] * u) * v; }
  function far(ax, az) { var tx = ax - T.tgt.x, tz = az - T.tgt.z; return tx * tx + tz * tz > 330 * 330; }
  for (var t = 0; t < cnt * 3 && placed < cnt; t++) {
    var lx = rr() * T.CH - T.CH / 2, lz = rr() * T.CH - T.CH / 2, wd = vnoise((x0 + lx) * 0.0021 + 5, (z0 + lz) * 0.0021 + 9), pick = rr();
    if (wd < 0.40 + pick * 0.14) continue;
    var ax = x0 + lx, az = z0 + lz, off = ax - riverX(az); if ((off > -275 && off < 245) || !far(ax, az)) continue;                // keep the river, road, railway and target clear
    var hy = hAt(lx, lz);
    if (hy < 6 || hy > th.snowH + 200) continue;
    var s = 0.5 + rr() * 0.75; qq.setFromAxisAngle(up, rr() * TAU); sv.set(s, s * (0.85 + rr() * 0.5), s); pv.set(lx, hy - 2, lz); m4.compose(pv, qq, sv); ch.trees.setMatrixAt(placed, m4);
    c.copy(K.tree).multiplyScalar(1.05 + rr() * 0.75); if (T.frozen && rr() > 0.4) c.lerp(K.snow, 0.42); ch.trees.setColorAt(placed++, c);
  }
  ch.trees.count = ch.nT = placed; ch.trees.instanceMatrix.needsUpdate = true; if (ch.trees.instanceColor) ch.trees.instanceColor.needsUpdate = true;
  for (t = 0, placed = 0; t < T.rockN; t++) { lx = rr() * T.CH - T.CH / 2; lz = rr() * T.CH - T.CH / 2; off = x0 + lx - riverX(z0 + lz); if ((off > -215 && off < -185) || (off > 90 && off < 245) || !far(x0 + lx, z0 + lz)) continue; hy = hAt(lx, lz); if (hy < 4) continue; s = 1 + rr() * rr() * 6; qq.setFromAxisAngle(up, rr() * TAU); sv.set(s, s, s); pv.set(lx, hy, lz); m4.compose(pv, qq, sv); ch.rocks.setMatrixAt(placed++, m4); }
  ch.rocks.count = ch.nR = placed; ch.rocks.instanceMatrix.needsUpdate = true;
  ch.ci = ci; ch.cj = cj;
}
function newChunk() {
  var g = new THREE.PlaneGeometry(TER.CH, TER.CH, TER.SEG, TER.SEG); g.rotateX(-Math.PI / 2);
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
  var m = new THREE.Mesh(g, TER.mat); m.receiveShadow = HI; TER.sc.add(m);
  var tr = new THREE.InstancedMesh(treeGeo(), TER.treeMat, TER.treeN); tr.setColorAt(0, new THREE.Color(1, 1, 1)); tr.count = 0; tr.frustumCulled = false; m.add(tr);
  var rk = new THREE.InstancedMesh(rockGeo(), TER.rockMat, TER.rockN); rk.count = 0; rk.frustumCulled = false; rk.receiveShadow = HI; m.add(rk);
  return { mesh: m, trees: tr, rocks: rk, nT: 0, nR: 0 };
}
function farStep(rows) { // rebuild the far country round the player, a few rows a frame
  var T = TER, F = T.far, S = F.S, st = F.W / S, i, j; if (F.row < 0) return;
  for (; rows > 0 && F.row <= S; rows--, F.row++) for (j = F.row, i = 0; i <= S; i++) F.h[j * (S + 1) + i] = H(F.nx + (i - S / 2) * st, F.nz + (j - S / 2) * st);
  if (F.row <= S) return; F.row = -1;
  var g = F.mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, B = F.h, inner = (T.RAD + 0.5) * T.CH - st * 1.02, k = 0; F.cx = F.nx; F.cz = F.nz; F.mesh.position.set(F.cx, 0, F.cz);
  for (j = 0; j <= S; j++) for (i = 0; i <= S; i++, k++) { var y = B[k], nx = B[k - (i > 0 ? 1 : 0)] - B[k + (i < S ? 1 : 0)], nz = B[k - (j > 0 ? S + 1 : 0)] - B[k + (j < S ? S + 1 : 0)], l = 1 / Math.sqrt(nx * nx + nz * nz + 4 * st * st), ny = 2 * st * l, lx = (i - S / 2) * st, lz = (j - S / 2) * st;
    groundCol(GC, y, ny, F.cx + lx, F.cz + lz); C[k * 3] = GC.r; C[k * 3 + 1] = GC.g; C[k * 3 + 2] = GC.b; N[k * 3] = nx * l; N[k * 3 + 1] = ny; N[k * 3 + 2] = nz * l;
    P[k * 3 + 1] = Math.max(Math.abs(lx), Math.abs(lz)) < inner ? y - 260 : y - 8; }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = true;
}
function terrainUpdate(p, force) {
  var T = TER; if (!T) return;
  var ci = Math.round(p.x / T.CH), cj = Math.round(p.z / T.CH);
  T.water.position.set(Math.round(p.x / 500) * 500, 0, Math.round(p.z / 500) * 500);
  farStep(force ? 999 : 4);
  if (!force && ci === T.ci && cj === T.cj) return 0;
  if (T.fi !== ci || T.fj !== cj) { T.fi = ci; T.fj = cj; T.far.nx = ci * T.CH; T.far.nz = cj * T.CH; T.far.row = 0; if (force) farStep(999); }
  T.ci = ci; T.cj = cj;
  var need = {}, k;
  for (var a = -T.RAD; a <= T.RAD; a++) for (var b = -T.RAD; b <= T.RAD; b++) need[(ci + a) + "," + (cj + b)] = [ci + a, cj + b];
  for (k in T.chunks) if (!need[k]) { T.pool.push(T.chunks[k]); delete T.chunks[k]; }
  var built = 0;
  for (k in need) if (!T.chunks[k]) {
    if (!force && built >= 1) { T.ci = null; continue; } // spread the work over frames
    var ch = T.pool.pop() || newChunk(); fillChunk(ch, need[k][0], need[k][1]); T.chunks[k] = ch; built++;
  }
  for (k in T.pool) T.pool[k].mesh.visible = false;
  for (k in T.chunks) { var c = T.chunks[k], r = Math.max(Math.abs(c.ci - ci), Math.abs(c.cj - cj)), q = r < 2 ? 1 : r === 2 ? 0.5 : 0.25;   // fewer trees far away
    c.mesh.visible = true; c.trees.count = Math.ceil(c.nT * q); c.trees.castShadow = HI && r < 2; c.rocks.visible = r < 2; c.rocks.castShadow = HI && r < 2; }
  return built;
}

/* ================= shadows ================= */
if (HI) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
function setShadow(r) { cur.shadowR = r; if (!HI || !cur.sun) return; var c = cur.sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 50; c.far = 2400; c.updateProjectionMatrix(); cur.sun.shadow.normalBias = r * 0.0022; cur.sun.shadow.bias = -(0.12 + r * 0.0014) / 2350; }
var SX = new THREE.Vector3(), SY = new THREE.Vector3(), SF = new THREE.Vector3();
function shadowFollow() {
  if (!cur.sun) return; if (!HI || !cur.focus) return;
  // move in whole shadow-map pixels, so shadow edges do not crawl
  var tex = cur.shadowR * 2 / 2048, d = cur.sdir; SX.set(d.z, 0, -d.x).normalize(); SY.crossVectors(d, SX);
  var a = Math.round(cur.focus.dot(SX) / tex) * tex, b = Math.round(cur.focus.dot(SY) / tex) * tex, c = cur.focus.dot(d); SF.set(0, 0, 0).addScaledVector(SX, a).addScaledVector(SY, b).addScaledVector(d, c);
  cur.sun.target.position.copy(SF); cur.sun.position.copy(SF).addScaledVector(d, 1200); cur.sun.target.updateMatrixWorld();
}
// let everything solid in a scene (or in one new model) cast and receive shadows
var BB = new THREE.Box3();
function adopt(root) {
  if (!HI) return;
  root.traverse(function (o) { if (!o.isMesh || !o.geometry || o.userData.noShadow) return; var m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.isShaderMaterial || m.isMeshBasicMaterial || m.transparent) return;
    o.receiveShadow = true; if (o.isInstancedMesh) return; var g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); BB.copy(g.boundingBox); if (BB.max.y - BB.min.y > 0.03 && BB.max.x - BB.min.x < 1500) o.castShadow = true; });
}

/* ================= the picture: exposure, bloom, sun rays, lens ================= */
var post = null, QS = null, tier = 0, slow = 0, rs = 1;
function quad(fs, un, ms) { return new THREE.ShaderMaterial({ uniforms: un, depthTest: false, depthWrite: false, vertexShader: "varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }", fragmentShader: "varying vec2 v;\n" + fs }); }
function postInit() {
  if (!HI || !renderer.capabilities.isWebGL2) return; var gl = renderer.getContext(); if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return;
  var o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  post = { rt: new THREE.WebGLMultisampleRenderTarget(4, 4, { type: o.type, format: o.format, minFilter: o.minFilter, magFilter: o.magFilter, stencilBuffer: true }), b: [] }; post.rt.samples = TOUCH ? 2 : 4;
  for (var i = 0; i < 3; i++) post.b.push([new THREE.WebGLRenderTarget(4, 4, o), new THREE.WebGLRenderTarget(4, 4, o)]);
  post.ray = new THREE.WebGLRenderTarget(4, 4, o);
  post.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); QS = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); QS.frustumCulled = false; post.sc = new THREE.Scene(); post.sc.add(QS);
  post.bright = quad("uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=min(texture2D(t,v+px).rgb,vec3(8.))+min(texture2D(t,v-px).rgb,vec3(8.))+min(texture2D(t,v+vec2(px.x,-px.y)).rgb,vec3(8.))+min(texture2D(t,v+vec2(-px.x,px.y)).rgb,vec3(8.)); c*=.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(1.7,2.7,l),1.); }", { t: { value: null }, px: { value: new THREE.Vector2() } });
  post.blur = quad("uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,v).rgb*.227; c+=(texture2D(t,v+px*1.385).rgb+texture2D(t,v-px*1.385).rgb)*.316; c+=(texture2D(t,v+px*3.231).rgb+texture2D(t,v-px*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }", { t: { value: null }, px: { value: new THREE.Vector2() } });
  post.rays = quad("uniform sampler2D t; uniform vec2 s; uniform float asp; void main(){ vec2 d=(s-v)/22.; vec2 p=v; vec3 c=vec3(0.); float w=1.; for(int i=0;i<22;i++){ vec3 q=min(texture2D(t,p).rgb,vec3(3.)); vec2 e=(p-s)*vec2(asp,1.); float l=max(q.r,max(q.g,q.b)); c+=q*smoothstep(.62,1.25,l)*exp(-dot(e,e)*9.)*w; w*=.93; p+=d; } gl_FragColor=vec4(c/22.,1.); }", { t: { value: null }, s: { value: new THREE.Vector2() }, asp: { value: 1.7 } });
  post.mix = quad(["uniform sampler2D t,b0,b1,b2,r; uniform float exp_,ray,vig,tm,spd,hurt,nite; uniform vec2 s;",
    "vec3 tone(vec3 c){ vec3 x=max(c-.55,0.); return min(c,vec3(.55))+.45*(1.-exp(-x/.52)); }",
    "void main(){ vec2 q=v-.5; vec3 c=texture2D(t,v).rgb; if(spd>.01){ float k=dot(q,q)*spd*.075; c=c*.34+(texture2D(t,v-q*k).rgb+texture2D(t,v-q*k*2.).rgb+texture2D(t,v-q*k*3.).rgb)*.22; }",
    " c+=texture2D(b0,v).rgb*.30+texture2D(b1,v).rgb*.26+texture2D(b2,v).rgb*.24; c+=texture2D(r,v).rgb*ray; c*=exp_; c=tone(c);",
    " float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.12); c=mix(c,c*c*(3.-2.*c),.28); c+=mix(vec3(-.008,.002,.014),vec3(.012,.004,-.012),l)*(1.-nite*.5);",
    " c*=1.-vig*smoothstep(.12,.75,dot(q,q)*1.5); c=mix(c,vec3(.55,.03,.02),hurt*smoothstep(.1,.5,dot(q,q)));",
    " c+=(fract(sin(dot(gl_FragCoord.xy+tm,vec2(12.9898,78.233)))*43758.5453)-.5)*.018; gl_FragColor=vec4(c,1.); }"].join("\n"),
    { t: { value: null }, b0: { value: null }, b1: { value: null }, b2: { value: null }, r: { value: null }, exp_: { value: 1 }, ray: { value: 0 }, vig: { value: 0.3 }, tm: { value: 0 }, spd: { value: 0 }, hurt: { value: 0 }, nite: { value: 0 }, s: { value: new THREE.Vector2() } });
}
postInit();
var DS = new THREE.Vector2(), PW = 0, PH = 0;
function sizeRT() {
  renderer.getDrawingBufferSize(DS); var w = Math.max(8, Math.round(DS.x * rs)), h = Math.max(8, Math.round(DS.y * rs)); if (w === PW && h === PH) return; PW = w; PH = h;
  post.rt.setSize(w, h); [4, 8, 16].forEach(function (d, i) { post.b[i].forEach(function (r) { r.setSize(Math.max(2, w / d | 0), Math.max(2, h / d | 0)); }); }); post.ray.setSize(Math.max(2, w / 4 | 0), Math.max(2, h / 4 | 0));
}
function pass(mat, target) { QS.material = mat; renderer.setRenderTarget(target); renderer.render(post.sc, post.cam); }
function sync(sc, cam) {
  cam.updateMatrixWorld(); U.fxCam.value.setFromMatrixPosition(cam.matrixWorld); U.fxRot.value.setFromMatrix4(cam.matrixWorld);
  U.fxOn.value = sc.fog && sc === cur.scene ? 1 : 0; if (sc.fog) { U.fxFog.value.copy(sc.fog.color); U.fxNF.value.set(sc.fog.near, sc.fog.far); }
}
var look = { speed: 0, hurt: 0 }, api = {};
function overlay() { // the cockpit (bomber-cockpit.js) is drawn over the outside world, before the picture is finished
  if (!api.over) return; var on = U.fxOn.value; U.fxOn.value = 0; renderer.autoClear = false; renderer.clearDepth(); api.over(renderer); renderer.autoClear = true; U.fxOn.value = on;
}
function render(sc, cam) {
  sync(sc, cam); partsDraw(cam); if (sc === cur.scene) shadowFollow();
  var rot = Math.floor(performance.now() / 8) % 97;
  if (!post) { U.fxTM.value = 1; renderer.render(sc, cam); overlay(); U.fxOn.value = 0; return; }
  sizeRT(); U.fxTM.value = 0; renderer.setRenderTarget(post.rt); renderer.render(sc, cam); overlay();
  var i, M = post.mix.uniforms, tx = post.rt.texture, blm = tier < 2;
  if (blm) for (i = 0; i < 3; i++) { var B = post.b[i], w = B[0].width, h = B[0].height;
    if (!i) { post.bright.uniforms.t.value = tx; post.bright.uniforms.px.value.set(1 / PW, 1 / PH); pass(post.bright, B[0]); } else { post.blur.uniforms.t.value = post.b[i - 1][0].texture; post.blur.uniforms.px.value.set(0.5 / w, 0.5 / h); pass(post.blur, B[0]); }
    for (var n = 0; n < 2; n++) { post.blur.uniforms.t.value = B[n].texture; post.blur.uniforms.px.value.set(n ? 0 : 1 / w, n ? 1 / h : 0); pass(post.blur, B[1 - n]); } }
  // sun rays, only when the sun is in front of the camera
  var ray = 0; if (tier < 1 && U.fxOn.value && cur.sunC && cur.sunC.r > 0.3) { SF.copy(U.fxSun.value).multiplyScalar(10000).add(U.fxCam.value).project(cam); if (SF.z < 1 && Math.abs(SF.x) < 1.5 && Math.abs(SF.y) < 1.5) { ray = 1.5 * smooth((1.5 - Math.max(Math.abs(SF.x), Math.abs(SF.y))) / 0.5); post.rays.uniforms.t.value = tx; post.rays.uniforms.s.value.set(SF.x * 0.5 + 0.5, SF.y * 0.5 + 0.5); post.rays.uniforms.asp.value = PW / PH; pass(post.rays, post.ray); } }
  M.t.value = tx; M.b0.value = post.b[0][0].texture; M.b1.value = post.b[1][0].texture; M.b2.value = post.b[2][0].texture; M.r.value = post.ray.texture; M.ray.value = ray; M.exp_.value = U.fxOn.value ? cur.exp || 1 : 1; M.tm.value = rot; M.spd.value = look.speed; M.hurt.value = look.hurt; M.nite.value = cur.night ? 1 : 0;
  pass(post.mix, null); U.fxOn.value = 0;
}
// a second small view (the bomb bay camera) straight to the screen
function renderInset(sc, cam) { sync(sc, cam); partsDraw(cam); U.fxTM.value = 1; var a = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.render(sc, cam); renderer.shadowMap.autoUpdate = a; U.fxOn.value = 0; }
// once a frame, with the real time since the last one: keeps the game smooth by easing the picture quality down when it has to
var avg = 0.016, hold = 3, bad = 0;
function perf(real) {
  if (!post || real > 0.25 || document.hidden) return; avg += (real - avg) * 0.04; hold -= real; if (hold > 0) return;
  if (avg > 1 / 38) { bad++; hold = 2.5; if (rs > 0.62) rs = Math.max(0.6, rs - 0.14); else if (tier < 2) tier++; else if (cur.shadowOff !== 1) { cur.shadowOff = 1; renderer.shadowMap.autoUpdate = true; if (cur.sun) cur.sun.castShadow = false; } }
  else if (avg < 1 / 57 && rs < 1 && bad < 3) { rs = Math.min(1, rs + 0.07); hold = 5; }
}
function step(dt, cam) {
  U.fxT.value += dt; weatherStep(dt, cam); if (cur.lightT > 0 && cur.light) { cur.lightT -= dt; cur.light.intensity = Math.max(0, cur.lightK * cur.lightT / 0.5); }
  look.hurt = Math.max(0, look.hurt - dt * 0.9); if (cur.shadowOff && cur.sun) cur.sun.castShadow = false;
}

return { wTex: wTex, geoJoin: geoJoin, kit: kit, TOD: TOD, THEMES: THEMES, cur: cur, look: look, setupSky: setupSky, clouds: clouds, cloudsFollow: cloudsFollow, partsReset: partsReset, puff: puff, partsStep: partsStep, parts: PARTS, explode: explode, flak: flak, boomLight: boomLight,
  H: H, meshH: meshH, vnoise: vnoise, riverX: riverX, wireX: function (z) { return riverX(z) - 330 + Math.sin(z * 0.0021 - 330) * 60; }, buildTerrain: buildTerrain, terrainUpdate: terrainUpdate, clear: function () { TER = null; PM = null; cur.focus = null; cur.hold = false; }, seed: function (s) { SEED = s; }, get ter() { return TER; },
  countryside: countryside, sea: sea, groundMat: groundMat, treeGeo: treeGeo, treeMat: treeMat, setShadow: setShadow, adopt: adopt, focus: function (p, r) { cur.focus = p; if (r && r !== cur.shadowR) setShadow(r); }, render: render, renderInset: renderInset, set over(f) { api.over = f; }, step: step, perf: perf, info: function () { return { post: !!post, rs: rs, tier: tier, avg: avg }; } };
};
})();
