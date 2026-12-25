/* The shared world and picture engine for the two 1962 bomber games
   (alert-force.html and v-force.html). Ed, 24/12/2026: "massively improve
   the game play, graphics etc".
   Sky, weather, clouds, terrain, sea, smoke and fire, shadows and the camera
   effects (bloom, sun rays, film-style exposure) all live here, so both games
   get every improvement. Needs three.js r128. Usage: var W = BomberWorld({...}). */
(function () {
"use strict";
window.BomberWorld = function (opt) {
var THREE = window.THREE, renderer = opt.renderer, HI = opt.gfx > 0, TOUCH = !!opt.touch, ratioU = { value: opt.renderer.getPixelRatio() };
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
  fxFog: { value: new THREE.Color(0.7, 0.8, 0.9) }, fxNF: { value: new THREE.Vector2(1800, 11000) }, fxNoise: { value: noiseTex }, fxFlash: { value: 0 }, fxShade: { value: 0.4 },
  fxTop: { value: new THREE.Color(0.2, 0.4, 0.7) }, fxHor: { value: new THREE.Color(0.7, 0.8, 0.9) }, fxBolt: { value: new THREE.Vector3(0, 1, 0) }, fxWet: { value: 0 },
  fxSunC: { value: new THREE.Color(1, 1, 1) }, fxHemS: { value: new THREE.Color(0.5, 0.5, 0.5) }, fxHemG: { value: new THREE.Color(0.3, 0.3, 0.3) }
};
var AIR = [
  "uniform float fxOn,fxTM,fxT,fxFlash,fxShade; uniform vec3 fxCam,fxSun,fxGlow,fxMist; uniform mat3 fxRot; uniform sampler2D fxNoise;",
  "float fxCloudSh(vec2 w){ vec2 cw=(w+fxSun.xz/max(fxSun.y,.25)*-1200.)*.00013+fxT*.0016; float cs=texture2D(fxNoise,cw).g*.7+texture2D(fxNoise,cw*3.3).r*.3; return 1.-fxShade*smoothstep(.47,.60,cs); }",
  "vec3 fxTone(vec3 c){ vec3 x=max(c-.55,0.); return min(c,vec3(.55))+.45*(1.-exp(-x/.52)); }",
  "vec3 fxHaze(vec3 fc, vec3 d){ float mu=max(dot(d,fxSun),0.); return fc+fxGlow*(.45*pow(mu,4.)+.35*pow(mu,24.))+fxFlash*vec3(.35,.4,.55); }",
  "float fxAmt(vec3 v, float nr, float fr){ float L=length(v); float f=1.-exp(-pow(max(L-nr*.25,0.)/(fr*.62),1.7)*2.2);",
  "  float a=v.y*fxMist.y; float m=fxMist.x*exp(-max(fxCam.y-fxMist.z,-60.)*fxMist.y)*L*(abs(a)<.001?1.:(1.-exp(-a))/a);",
  "  return clamp(1.-(1.-f)*exp(-min(m,1.4)),0.,1.); }"
].join("\n");
// the clear sky in any direction, for the dome itself and for everything that reflects it
var SKYF = ["uniform vec3 fxTop,fxHor,fxBolt;",
  "vec3 fxSky(vec3 d,vec3 fg){ float y=max(d.y,0.),mu=max(dot(d,fxSun),0.); vec3 c=mix(fxHor,fxTop,smoothstep(0.,1.,sqrt(y)*1.12)); c=mix(c,fxTop*.68,y*y); c+=fxGlow*(.7*pow(mu,7.)+.8*pow(mu,60.)); return mix(c,fxHaze(fg,d),exp(-y*9.)); }"].join("\n");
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
  return new THREE.ShaderMaterial({ uniforms: un, vertexShader: o.vs, extensions: { derivatives: true }, fragmentShader: AIR + "\nuniform vec3 fxFog; uniform vec2 fxNF;\n" + SKYF + "\nvec3 fxOut(vec3 c, vec3 v){ if(fxOn>.5) c=mix(c,fxHaze(fxFog,normalize(v)),fxAmt(v,fxNF.x,fxNF.y)); return fxTM>.5?fxTone(c):c; }\n" + o.fs,
    transparent: !!o.transparent, depthWrite: o.depthWrite !== false && !o.transparent, depthTest: o.depthTest !== false, side: o.side || THREE.FrontSide, blending: o.blending || THREE.NormalBlending,
    blendSrc: o.blendSrc || THREE.SrcAlphaFactor, blendDst: o.blendDst || THREE.OneMinusSrcAlphaFactor });
}
var NAT = window.BomberNature({ renderer: renderer, HI: HI, U: U, AIR: AIR, airMat: airMat });   // trees, ground pictures and lit puffs (bomber-nature.js)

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
// what makes each place its own: changes to the time of day and the weather, by mission name (the same ten in both games)
var LOOKS = {
  "Coastal Radar Station":   { t: { top: 0x2a69bd, hor: 0xc3d9e6, fog: 0xb9cedb, sun: 0xffe6bd, sunI: 1.18, dir: [-0.66, 0.40, -0.60], glow: 0x5a4a30, mist: 0.00012 } },
  "Forward Fighter Airfield":{ t: { top: 0x38488c, hor: 0xf5a765, fog: 0xc98f72, sun: 0xffb062, sunI: 1.3, dir: [-0.5, 0.15, -0.84], glow: 0xd8742a, lit: 0xffd0a0, dark: 0x76606f }, w: { cover: 0.52 } },
  "Air Defence Headquarters":{ t: { top: 0x080a20, hor: 0x2a2c50, fog: 0x1b1e38, sun: 0xb0b4ff, hemiS: 0x8288d4, hemiG: 0x30344a, hemiI: 0.86, sunI: 0.95, glow: 0x2c2c60 } },
  "Submarine Pens":          { t: { top: 0x6f8aa4, hor: 0xccd8e2, fog: 0xbecbd7, sun: 0xfff2e0, hemiS: 0xc8d8ec, hemiG: 0x78828e, glow: 0x55565a, dir: [-0.45, 0.34, -0.83] }, w: { vis: 0.62, grey: 0.32 } },
  "Missile Field":           { t: { top: 0x040b1c, hor: 0x16384a, fog: 0x12283a, sun: 0xa8d0ff, sunI: 0.8, glow: 0x1c4450, dir: [0.62, 0.30, -0.72], hemiS: 0x6a96c0 }, aurora: 1 },
  "Long-Range Bomber Base":  { t: { top: 0x3a4c94, hor: 0xf0a4a0, fog: 0xc79aae, sun: 0xff9c78, sunI: 1.25, dir: [-0.78, 0.13, -0.6], hemiS: 0xc4aedc, hemiG: 0x5a5478, glow: 0xd06048, lit: 0xffc4b4, dark: 0x7a6890, mist: 0.0003 }, w: { cover: 0.34, cirrus: 1 } },
  "Mountain Command Bunker": { t: { top: 0x040c14, hor: 0x18323a, fog: 0x10242c, sun: 0x9cc8dc, hemiS: 0x68a0b4, hemiG: 0x2a3c40, hemiI: 0.86, sunI: 0.95, glow: 0x1c3c44 } },
  "The Radar Wall":          { t: { top: 0x5d7480, hor: 0xc4ccc0, fog: 0x9fada8, sun: 0xf4eed0, hemiS: 0xb4c4c4, glow: 0x4a4a34, dir: [0.4, 0.3, -0.86] }, w: { grey: 0.42 } },
  "Northern Fleet Base":     { t: { top: 0x0a1430, hor: 0x2c466e, fog: 0x203456, sun: 0xc0d4ff, sunI: 0.95, hemiS: 0x7c9ee0, glow: 0x34507c, dir: [-0.42, 0.36, -0.83] }, w: { cover: 0.52, grey: 0.12, vis: 0.62 } },
  "Northern Command Base":   { t: { top: 0x0c0a1a, hor: 0x8a3420, fog: 0x3a1c22, sun: 0xff8a66, sunI: 0.72, hemiS: 0x7a6890, hemiG: 0x2c2024, glow: 0xa83a14, dir: [-0.3, 0.09, -0.95], lit: 0x8c5a58, dark: 0x221822 }, w: { cover: 0.74, grey: 0.12 } },
  menu:   { t: { top: 0x2c3f86, hor: 0xffa868, fog: 0xc88a78, sun: 0xffb478, sunI: 1.3, dir: [-0.80, 0.13, -0.58], glow: 0xe07028, lit: 0xffd2a8, dark: 0x7c6484 }, w: { cover: 0.36, cirrus: 1 } },
  refuel: { t: { top: 0x1d57ab, hor: 0xc6d8e4, fog: 0xb6cad8, sun: 0xffe9c4, sunI: 1.2, dir: [-0.30, 0.27, -0.92], glow: 0x6a5434, lit: 0xfff4e2, dark: 0x8298b4 }, w: { cover: 0.26, cirrus: 1 } },
  refuelDusk: { t: { top: 0x2a3d84, hor: 0xffa264, fog: 0xc08878, sun: 0xffb070, sunI: 1.3, dir: [-0.26, 0.11, -0.96], glow: 0xd86a28, lit: 0xffcfa4, dark: 0x745f80 }, w: { cover: 0.34, cirrus: 1 } }
};
var cur = { scene: null, sky: null, sun: null, hemi: null, light: null, wx: WX.clear, tod: "day", hemiI: 0.6, focus: null, shadowR: 300, bolt: null, boltT: 0, nextBolt: 6, flash: 0, fall: null };
var glowTex = opt.glowTex;

var SKY_VS = "varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }";
function setupSky(sc, todName, wxName, place) {
  if (place === "refuel" && todName !== "day") place = "refuelDusk"; var LK = LOOKS[place] || {}, W0 = WX[wxName] || WX.fair, wx = {}, B = TOD[todName], T = {}, k, night = todName === "night", dusk = todName === "dusk";
  for (k in B) T[k] = B[k]; for (k in LK.t || {}) T[k] = LK.t[k]; for (k in W0) wx[k] = W0[k]; for (k in LK.w || {}) wx[k] = LK.w[k];
  var C = function (h) { return new THREE.Color(h); }, top = C(T.top), hor = C(T.hor), fog = C(T.fog), lit = C(T.lit), dark = C(T.dark), glow = C(T.glow);
  if (wx.grey) { var g0 = C(night ? 0x111a2a : dusk ? 0x7c6a70 : 0x8b98a4); top.lerp(g0, wx.grey); hor.lerp(g0, wx.grey * 0.8); fog.lerp(g0, wx.grey * 0.8); lit.lerp(g0, wx.grey * 0.6); dark.multiplyScalar(0.75); glow.multiplyScalar(0.35 + 0.5 * (0.6 - Math.min(0.6, wx.grey))); }
  sc.background = fog.clone(); sc.fog = new THREE.Fog(fog.getHex(), T.near, T.far * wx.vis);
  U.fxGlow.value.copy(glow); U.fxSun.value.set(T.dir[0], T.dir[1], T.dir[2]).normalize(); U.fxMist.value.set(T.mist * (wx.mist || 1), 0.011, 20); U.fxShade.value = wx.grey ? 0.08 : night ? 0.25 : 0.46; U.fxFlash.value = 0; U.fxTop.value.copy(top); U.fxHor.value.copy(hor); U.fxWet.value = wx.fall === "rain" ? 1 : 0;
  var dome = new THREE.SphereGeometry(20000, 48, 32);
  var sky = new THREE.Mesh(dome, airMat({ side: THREE.BackSide, depthWrite: false, vs: SKY_VS, uniforms: { uSunC: { value: C(night ? 0x000000 : dusk ? 0xffb070 : 0xfff3da).multiplyScalar(wx.grey ? 0.15 : 1) }, uDusk: { value: dusk ? 1 : 0 } },
    fs: [LK.aurora ? "#define AURORA" : "", "uniform vec3 uSunC; uniform float uDusk; varying vec3 vD; void main(){ vec3 d=normalize(vD); float mu=max(dot(d,fxSun),0.);",
      " vec3 c=fxSky(d,fxFog); float an=.5-.5*dot(normalize(d.xz+1e-4),normalize(fxSun.xz)); c+=uDusk*vec3(.10,.03,.07)*an*exp(-pow((d.y-.10)*11.,2.)); c+=uDusk*fxGlow*vec3(.55,.28,.15)*pow(1.-an,3.)*exp(-max(d.y,0.)*7.);",
      " c+=uSunC*(.35*pow(mu,350.)+.10*pow(mu,40.)+7.*smoothstep(.99985,.99994,mu))+fxFlash*vec3(.16,.19,.28);",
      "#ifdef AURORA", // curtains of green light over the northern sky
      " if(d.y>.02){ vec3 s=vec3(0.); for(int i=0;i<" + (HI ? 14 : 7) + ";i++){ float f=float(i)/" + (HI ? "14." : "7.") + "; vec2 p=d.xz/(d.y+.10)*(.5+f*.42); float w=texture2D(fxNoise,p*.045+vec2(fxT*.0016,.2)).g; float r=1.-abs(sin((p.x*.55+w*5.5+p.y*.25)*1.3)); r=pow(max(r,0.),7.)*texture2D(fxNoise,vec2(p.x*.35+fxT*.006,p.y*.05)).r; s+=r*mix(vec3(.10,.95,.42),vec3(.42,.20,.70),f*f)*(1.-f*.75); } c+=s*" + (HI ? ".125" : ".25") + "*smoothstep(.02,.22,d.y)*smoothstep(1.,.45,d.y)*(.55+.45*smoothstep(.3,-.5,d.z)); }",
      "#endif",
      " c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;",   // dither, so there are no bands
      " gl_FragColor=vec4(fxTM>.5?fxTone(c):c,1.); }"].join("\n") }));
  sky.renderOrder = -10; sky.frustumCulled = false; sc.add(sky);
  if (night && !(T.sun === 0xff8a66)) { var moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex(), color: 0xd8e2ff, fog: false, transparent: true, depthWrite: false, opacity: wx.grey ? 0.55 : 1 })); moon.scale.set(620, 620, 1); moon.position.copy(U.fxSun.value).multiplyScalar(17000); moon.renderOrder = -7; sky.add(moon);
    var mg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x5268a0, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: wx.grey ? 0.5 : 0.9 })); mg.scale.set(4200, 4200, 1); mg.position.copy(moon.position); mg.renderOrder = -8; sky.add(mg); }
  if ((night || dusk) && !(wx.grey && dusk)) sky.add(starField(night, U.fxSun.value));
  // cloud painted across the sky: thin high cirrus and broken cumulus, with the light worked out through the thickness of the cloud towards the sun
  var cl = new THREE.Mesh(new THREE.SphereGeometry(19000, 48, 16, 0, TAU, 0, Math.PI * 0.5), airMat({ transparent: true, side: THREE.BackSide, vs: SKY_VS,
    uniforms: { uLit: { value: lit }, uDark: { value: dark }, uCover: { value: wx.cover }, uCir: { value: wx.cirrus * (night ? 0.35 : 1) }, uGrey: { value: wx.grey || 0 } },
    fs: ["uniform vec3 uLit,uDark; uniform float uCover,uCir,uGrey; varying vec3 vD;",
      "float dn2(vec2 p){ return texture2D(fxNoise,p).g*.66+texture2D(fxNoise,p*3.7+.31).r*.34; } float dens(vec2 p){ return texture2D(fxNoise,p).g*.60+texture2D(fxNoise,p*3.7+.31).r*.25+texture2D(fxNoise,p*11.+.7).r*.10+texture2D(fxNoise,p*31.).r*.05; }",
      "void main(){ vec3 d=normalize(vD); if(d.y<.012) discard; float mu=max(dot(d,fxSun),0.);",
      " vec2 q=d.xz/(d.y+.16); vec2 p=q*.055+fxCam.xz*.0000045+fxT*.00035;",
      " float n=dens(p), th=1.-uCover, k=smoothstep(th-.045,th+.10,n), kk=smoothstep(th-.05,th+.30,n);",
      " vec2 sd=normalize(fxSun.xz+1e-4)*.0085; float sh=0.; for(int i=1;i<=" + (HI ? 4 : 2) + ";i++) sh+=max(dn2(p+sd*float(i)*" + (HI ? "1." : "1.8") + ")-th+.06,0.); sh*=" + (HI ? "1." : "2.") + ";",
      " float li=exp(-sh*3.4)*.8+.2*exp(-kk*2.2); li=mix(li,.30+.62*smoothstep(.75,.35,kk),uGrey);",
      " vec3 c=mix(uDark,uLit*1.16,clamp(li,0.,1.))+fxGlow*(.5*pow(mu,5.)*li+1.9*pow(mu,16.)*(1.-kk)*(.3+li))+(fxFlash*(.35+3.2*pow(max(dot(d,fxBolt),0.),26.)))*vec3(.75,.85,1.2)*(.35+k*.65)*(1.25-kk*.6);",
      " vec2 r=mat2(.8,.6,-.6,.8)*q+(texture2D(fxNoise,q*.05).rg-.5)*1.1; float ci=smoothstep(.12,.62,texture2D(fxNoise,vec2(r.x*.026,r.y*.07)+fxT*.0002).r*(.35+texture2D(fxNoise,q*.017+.4).g)); ci*=.18+.95*smoothstep(.22,.85,texture2D(fxNoise,vec2(r.x*.05,r.y*.62)).r*.55+texture2D(fxNoise,vec2(r.x*.13,r.y*1.7)).g*.45); ci*=uCir*.62;",
      " float a=k+(1.-k)*ci; c=mix(uLit*1.05+fxGlow*(.6*pow(mu,6.)+1.4*pow(mu,30.)),c,k/max(a,.001));",
      " float hz=exp(-d.y*8.); c=mix(c,fxHaze(fxFog,d),hz*.9); a*=smoothstep(.012,.075,d.y);",
      " gl_FragColor=vec4(fxTM>.5?fxTone(c):c,a*.96); }"].join("\n") }));
  cl.renderOrder = -5; cl.frustumCulled = false; sky.add(cl);
  // a sea of cloud far below, shown only when the camera is well above it. On fast machines the light is followed through its real thickness.
  var deck = new THREE.Mesh(new THREE.PlaneGeometry(64000, 64000), airMat({ transparent: true, uniforms: { uLit: { value: lit }, uDark: { value: dark }, uSunL: { value: C(T.sun).multiplyScalar(night ? 0.3 : 1) }, uN: { value: 22 }, uCv: { value: place === "menu" ? 0.51 : 0.53 } },
    vs: "varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
    fs: HI ? ["uniform vec3 uLit,uDark,uSunL; uniform float uN,uCv; varying vec3 vP; const float TOP=1330., THK=430.;",
      "float hgt(vec2 p){ return texture2D(fxNoise,p).g*.62+texture2D(fxNoise,p*3.9+.3).r*.38; }",
      "float den(vec3 p){ float h=(p.y-(TOP-THK))/THK; vec2 q=p.xz*.000088+fxT*.0002; float n=hgt(q)-(1.-uCv)-.03; float e=texture2D(fxNoise,q*8.+p.y*.0011).r*.6+texture2D(fxNoise,q*23.-p.y*.0021).r*.4; float s=n*3.1-h*h*.62+(e-.5)*(.30+.35*h); return clamp(s*3.6,0.,1.)*smoothstep(0.,.12,h); }",
      "void main(){ vec3 v=vP-fxCam; float L=length(v); vec3 d=v/L; float far=smoothstep(9000.,20000.,L); float len=min(THK/max(-d.y,.02),2600.),st=len/uN; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 p=vP+d*st*mix(j,.5,smoothstep(2500.,8000.,L)*.95); float T=1.; vec3 S=vec3(0.); float mu=max(dot(d,fxSun),0.); vec3 sl=normalize(vec3(fxSun.x,max(fxSun.y,.22),fxSun.z));",
      " for(int i=0;i<24;i++){ if(float(i)>=uN||T<.03) break; float dn=den(p); if(dn>.01){ float o=den(p+sl*60.)*60.+den(p+sl*170.)*130.; float h=clamp((p.y-(TOP-THK))/THK,0.,1.); float li=exp(-o*.0115)*.78+exp(-o*.003)*.22; vec3 c=mix(uDark*(.55+.55*h),uLit*1.18,li*(.35+.65*h))+fxGlow*(pow(mu,5.)*.5+pow(mu,22.)*1.1)*li; float a=1.-exp(-dn*st*.013); S+=c*a*T; T*=1.-a; } p+=d*st; }",
      " float A=1.-T; vec3 c=S/max(A,.01); gl_FragColor=vec4(fxOut(c,v),A*(1.-far*.35)); }"].join("\n")
      : ["uniform vec3 uLit,uDark; uniform float uCv; varying vec3 vP; float dens(vec2 p){ return texture2D(fxNoise,p).g*.6+texture2D(fxNoise,p*4.1+.3).r*.28+texture2D(fxNoise,p*13.).r*.12; }",
      "void main(){ vec2 p=vP.xz*.000052+fxT*.0002; float n=dens(p), k=smoothstep(.93-uCv,1.08-uCv,n); float n2=dens(p+normalize(fxSun.xz)*.006);",
      " vec3 c=mix(uDark,uLit*1.1,clamp(.6+(n-n2)*5.,0.,1.)); gl_FragColor=vec4(fxOut(c,vP-fxCam),k*.93); }"].join("\n") }));
  deck.rotation.x = -Math.PI / 2; deck.position.y = HI ? 1330 : 1050; deck.visible = false; deck.renderOrder = 1; sc.add(deck);
  sky.onBeforeRender = function (r, s, cam) { deck.visible = cam.position.y > 1500; deck.position.x = cam.position.x; deck.position.z = cam.position.z; if (deck.material.uniforms.uN) deck.material.uniforms.uN.value = tier > 0 ? 12 : 22; };
  // lights
  var hemi = new THREE.HemisphereLight(T.hemiS, T.hemiG, T.hemiI * (wx.grey ? 1.12 : 1)); sc.add(hemi);
  var sun = new THREE.DirectionalLight(T.sun, T.sunI * wx.dim * (wx.grey ? 1 - 0.75 * wx.grey : 1)); var sy = Math.max(0.3, U.fxSun.value.y);
  cur.sdir = new THREE.Vector3(U.fxSun.value.x, sy, U.fxSun.value.z).normalize(); sun.position.copy(cur.sdir); sc.add(sun); sc.add(sun.target);
  if (HI) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0007; sun.shadow.normalBias = 0.5; sun.shadow.radius = 1.6; }
  var light = new THREE.PointLight(0xffa050, 0, 900, 1.6); sc.add(light);   // the flash of an explosion
  cur.scene = sc; cur.sky = sky; cur.sun = sun; cur.hemi = hemi; cur.light = light; cur.wx = wx; cur.tod = todName; cur.hemiI = hemi.intensity; cur.focus = null; cur.lightT = 0; cur.nextBolt = rnd(3, 8); cur.flash = 0; cur.bolt = null; cur.night = night; cur.place = place; cur.lit = lit; cur.dark = dark;
  cur.fall = wx.fall ? makeFall(sc, wx.fall, night) : null; cur.exp = T.exp; cur.sunC = C(T.sun).multiplyScalar(wx.grey ? 0.1 : night ? 0.16 : 1);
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
  var m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { fxT: U.fxT, uP: ratioU },
    vertexShader: "attribute vec3 aC; attribute float aS; uniform float fxT,uP; varying vec3 vC; void main(){ vC=aC*(.8+.2*sin(fxT*(2.+fract(position.x)*5.)+position.z)); gl_PointSize=aS*uP; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vC*smoothstep(.5,.1,r),1.); }" });
  var p = new THREE.Points(g, m); p.renderOrder = -9; p.frustumCulled = false; return p;
}

/* ---- rain and snow around the camera, and lightning ---- */
function makeFall(sc, kind, night) { // each drop is a thin card between two points, each flake a small soft disc
  var snow = kind === "snow", n = HI ? (snow ? 5200 : 3800) : 1100, p = [], e = [], I = [];
  for (var i = 0; i < n; i++) { var a = Math.random(), b = Math.random(), c = Math.random(); for (var k = 0; k < 4; k++) { p.push(a, b, c); e.push(k === 1 || k === 2 ? 1 : -1, k > 1 ? 1 : 0); } I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("aE", new THREE.Float32BufferAttribute(e, 2)); g.setIndex(I);
  var u = { uOff: { value: new THREE.Vector3() }, uStr: { value: new THREE.Vector3(0, -1, 0) }, uCol: { value: new THREE.Color(night ? 0x8a9cc0 : snow ? 0xf2f6fa : 0xdfe9f2) }, uA: { value: snow ? 0.8 : 0.36 }, fxCam: U.fxCam, fxT: U.fxT };
  var m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: ["attribute vec2 aE; uniform vec3 uOff,uStr,fxCam; uniform float fxT; varying float vA; varying vec2 vE; const float BX=" + (snow ? "70." : "90.") + ";",
      "void main(){ vec3 B=vec3(BX); vec3 o=uOff;" + (snow ? " o.x+=sin(fxT*1.1+position.z*40.)*1.6; o.z+=cos(fxT*.9+position.x*40.)*1.6;" : ""),
      " vec3 q=mod(position*B+o,B)-B*.5; float d=length(q); vA=smoothstep(BX*.5,BX*.24,d)*smoothstep(1.5,6.,d); vE=aE;",
      snow ? " vec3 w=fxCam+q; vec4 mv=viewMatrix*vec4(w,1.); vec3 sv=(viewMatrix*vec4(uStr,0.)).xyz; float sz=.045+.05*fract(position.x*91.)+d*.0011; mv.xy+=vec2(aE.x,aE.y*2.-1.)*sz+sv.xy*(aE.y-.5); gl_Position=projectionMatrix*mv; }"
        : " vec3 w=fxCam+q+uStr*aE.y; vec3 s=normalize(cross(uStr,q)+1e-5); w+=s*aE.x*(.011+d*.00055); vA*=1.-aE.y*.6; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }"].join("\n"),
    fragmentShader: "uniform vec3 uCol; uniform float uA; varying float vA; varying vec2 vE; void main(){ float a=" + (snow ? "smoothstep(1.,.35,length(vec2(vE.x,vE.y*2.-1.)))" : "1.-vE.x*vE.x") + "; gl_FragColor=vec4(uCol,vA*uA*a); }" });
  var l = new THREE.Mesh(g, m); l.frustumCulled = false; l.renderOrder = 20; l.userData.noShadow = true; sc.add(l);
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
  cur.bolt = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4.6, 6), side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); cur.bolt.frustumCulled = false; cur.scene.add(cur.bolt); cur.boltT = 0.22; cur.flash = 1; U.fxBolt.value.set(x - cam.position.x, 1500, z - cam.position.z).normalize();
  if (opt.thunder) opt.thunder(d);
}

/* ================= clouds you can fly through ================= */
// the shape of the land as a small picture, so smoke and fog fade out where they touch the ground instead of being cut by it
var GND = { uHm: { value: null }, uHr: { value: new THREE.Vector4(0, 0, 1, 0) } };
var GNDF = "uniform sampler2D uHm; uniform vec4 uHr; float gSoft(vec3 w,float r){ if(uHr.w<.5) return 1.; float g=0.; if(uHr.w>1.5) g=max(texture2D(uHm,(w.xz-uHr.xy)*uHr.z).r,0.); return smoothstep(-.12*r,r,w.y-g); }\n";
var HFa = new Float32Array(1), HFi = new Int32Array(HFa.buffer);
function toHalf(v) { HFa[0] = v; var x = HFi[0], e = ((x >> 23) & 255) - 112; if (e <= 0) return (x >> 16) & 0x8000; return ((x >> 16) & 0x8000) | (e << 10) | ((x >> 13) & 0x3ff); }
function gndTex(F) { // after the far country has been rebuilt
  if (!HI || !renderer.capabilities.isWebGL2) return; var n = F.S + 1, i; if (!F.tx) { F.half = new Uint16Array(n * n); F.tx = new THREE.DataTexture(F.half, n, n, THREE.RedFormat, THREE.HalfFloatType); F.tx.minFilter = F.tx.magFilter = THREE.LinearFilter; F.tx.generateMipmaps = false; F.tx.unpackAlignment = 1; }
  for (i = 0; i < n * n; i++) F.half[i] = toHalf(F.h[i]); F.tx.needsUpdate = true; GND.uHm.value = F.tx; var st = F.W / F.S; GND.uHr.value.set(F.cx - F.W / 2 - st / 2, F.cz - F.W / 2 - st / 2, 1 / (n * st), 2);
}
var UPV = "vec3 wup=vec3(fxRot[0].y,fxRot[1].y,fxRot[2].y);";   // which way is up, as the camera sees it
function puffField(sc, list, spread, bank) { // list: [{x,y,z,p:[[dx,dy,dz,size,turn,height 0..1]]}]
  var per = list[0].p.length, N = list.length * per, wx = cur.wx, lit = cur.lit.clone(), dark = cur.dark.clone(); if (wx.grey > 0.3) { lit.multiplyScalar(0.72); dark.multiplyScalar(0.8); } if (cur.night) dark.lerp(U.fxHor.value, 0.35);
  if (bank) { lit.lerp(U.fxFog.value, 0.4); dark.lerp(cur.scene.fog.color, 0.55); }
  var g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  var aP = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), aS = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); var aG = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); g.setAttribute("iP", aP); g.setAttribute("iS", aS); g.setAttribute("iG", aG); g.instanceCount = N;
  var m = airMat({ transparent: true, uniforms: { uLit: { value: lit }, uDark: { value: dark }, uHm: GND.uHm, uHr: GND.uHr },
    vs: ["attribute vec3 iP,iS; varying vec2 vU; varying vec3 vR; varying vec4 vI; varying vec3 vL; varying float vG,vB; attribute vec3 iG; uniform vec3 fxCam,fxSun; uniform mat3 fxRot;",
      "void main(){ " + UPV + " vU=position.xy; float a=(iS.y-.5)*" + (bank ? ".5" : "1.1") + "-atan(wup.x,max(wup.y,.05)),c=cos(a),s=sin(a); vec4 mv=viewMatrix*vec4(iP,1.); vec2 o=vec2(c*position.x+s*position.y,-s*position.x+c*position.y*" + (bank ? ".34" : ".86") + ")*iS.x; mv.xy+=o; vR=iP-fxCam+fxRot*vec3(o,0.); vB=iG.y+iS.x*.25+(fxRot*vec3(o,0.)).y; vG=clamp(.56+.66*dot(normalize(iG+vec3(0.,.001,0.)),fxSun),.10,1.2); vI=vec4(iS.y,iS.z,0.,0.); vI.w=smoothstep(20.," + (bank ? "420." : "230.") + ",-mv.z)" + (bank ? "*.55" : "") + ";",
      " vec3 l=vec3(dot(fxRot[0],fxSun),dot(fxRot[1],fxSun),dot(fxRot[2],fxSun)); vL=vec3(c*l.x-s*l.y,s*l.x+c*l.y,l.z); gl_Position=projectionMatrix*mv; }"].join("\n"),
    fs: [NAT.PUFF, bank ? GNDF : "", "uniform vec3 uLit,uDark; varying vec2 vU; varying vec4 vI; varying vec3 vR,vL; varying float vG,vB;",
      "void main(){ vec3 am; vec4 k=puffLit(vec2(fract(vI.x*37.)>.5?-vU.x:vU.x,vU.y),fract(vI.x*17.),1.,0.,vec3(fract(vI.x*37.)>.5?-vL.x:vL.x,vL.yz),am); float a=smoothstep(.04,1.,k.y)*vI.w*(1.-.92*smoothstep(.45,.97,fxAmt(vR,fxNF.x,fxNF.y))); a*=smoothstep(1.02,.45,length(vU)); if(a<.008) discard;",
      bank ? " a*=smoothstep(1.,.2,length(vU))*gSoft(vR+fxCam,46.);" : " a*=smoothstep(-130.,40.,vB+(k.w-.5)*60.);",
      " float mu=max(dot(normalize(vR),fxSun),0.); float h=vI.y; float lt=mix(.60,k.x,mix(.26,.58,smoothstep(-.4,.7,vL.z)))*vG; vec3 c=uDark*(.40+.26*am.x+.24*h)+uLit*lt*(.56+.56*h)+fxGlow*(.45*pow(mu,5.)*lt+1.1*pow(mu,14.)*(1.-k.y*.8))+fxFlash*vec3(.5,.6,.8)*(.4+.6*am.y); gl_FragColor=vec4(fxOut(c,vR),a); }"].join("\n") });
  var mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = bank ? 4 : 5; sc.add(mesh);
  mesh.userData = { list: list, spread: spread, t: 0, aP: aP, aS: aS, aG: aG, per: per, noShadow: true };
  cloudsFollow(mesh, new THREE.Vector3(), true); return mesh;
}
function clouds(sc, n, y0, y1, spread, col) { // flat bases, heaped tops: big low puffs with smaller ones piled above
  var per = HI ? 17 : 7, list = [], i, j;
  for (i = 0; i < n; i++) { var w = rnd(480, 1500), tall = rnd(0.55, 1.15), c = { x: rnd(-spread, spread), y: rnd(y0, y1), z: rnd(-spread, spread), p: [] }, tw = rnd(-0.3, 0.3);
    for (j = 0; j < per; j++) { var a = Math.random() * TAU, r = Math.sqrt(Math.random()), lv = j / per, hgt = lv * lv * tall, k = 1 - lv * 0.72; c.p.push([(Math.cos(a) * r * 0.62 * k + tw * lv) * w, hgt * w * 0.46, Math.sin(a) * r * w * 0.44 * k, w * rnd(0.32, 0.56) * (1 - lv * 0.35), Math.random(), clamp(0.12 + 0.95 * lv + rnd(-0.08, 0.08), 0, 1)]); }
    list.push(c); }
  return puffField(sc, list, spread);
}
function cloudsFollow(cg, p, force) {
  if (!cg) return; var u = cg.userData, sp = u.spread, moved = !!force;
  u.list.forEach(function (c) { if (c.x - p.x > sp) { c.x -= sp * 2; moved = true; } else if (p.x - c.x > sp) { c.x += sp * 2; moved = true; } if (c.z - p.z > sp) { c.z -= sp * 2; moved = true; } else if (p.z - c.z > sp) { c.z += sp * 2; moved = true; } });
  if (!moved && --u.t > 0) return; u.t = 30;     // sort the clouds, far ones first, about twice a second
  u.list.forEach(function (c) { c.d = (c.x - p.x) * (c.x - p.x) + (c.z - p.z) * (c.z - p.z); }); u.list.sort(function (a, b) { return b.d - a.d; });
  var P = u.aP.array, S = u.aS.array, Q = u.aG.array, k = 0; u.list.forEach(function (c) { c.p.forEach(function (q) { P[k * 3] = c.x + q[0]; P[k * 3 + 1] = c.y + q[1]; P[k * 3 + 2] = c.z + q[2]; S[k * 3] = q[3]; S[k * 3 + 1] = q[4]; S[k * 3 + 2] = q[5]; Q[k * 3] = q[0]; Q[k * 3 + 1] = q[1] - q[3] * 0.25; Q[k * 3 + 2] = q[2]; k++; }); });
  u.aP.needsUpdate = u.aS.needsUpdate = u.aG.needsUpdate = true;
}

/* ================= smoke, fire and sparks: one instanced mesh ================= */
var PARTS = [], PM = null, PMAX = HI ? 1800 : 520, PC = new THREE.Color(), PL = [];
function partsReset(sc) {
  PARTS.length = 0; GND.uHr.value.w = 0;
  var g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  var a = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 4), 4), c = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 4), 4), e = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 4), 4);
  g.setAttribute("iP", a); g.setAttribute("iC", c); g.setAttribute("iE", e); g.instanceCount = 0;
  // iE: seed, kind (0 smoke, 1 glow, 2 flame), heat inside the smoke, age 0..1
  var m = airMat({ transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uHm: GND.uHm, uHr: GND.uHr },
    vs: ["attribute vec4 iP,iC,iE; varying vec4 vC,vE; varying vec2 vU,vQ; varying vec3 vR,vL; varying float vSz; uniform vec3 fxCam,fxSun; uniform mat3 fxRot;",
      "void main(){ " + UPV + " vSz=clamp(iP.w*.55,.4,30.); vU=position.xy; vC=iC; if(iE.y<.5) vC.a*=smoothstep(.25,1.7,distance(iP.xyz,fxCam)/max(iP.w,.1)); vE=iE; vR=iP.xyz-fxCam+fxRot*vec3(position.xy*iP.w*(iE.y==1.?1.:1.28),0.); float a=iE.x*6.283+(iE.x-.5)*iE.w*1.6-atan(wup.x,wup.y); vQ=vec2(cos(a),sin(a)); vL=vec3(dot(fxRot[0],fxSun),dot(fxRot[1],fxSun),dot(fxRot[2],fxSun)); vec4 mv=viewMatrix*vec4(iP.xyz,1.); mv.xy+=position.xy*iP.w*(iE.y==1.?1.:1.28); gl_Position=projectionMatrix*mv; }"].join("\n"),
    fs: [NAT.PUFF, GNDF, "uniform vec3 fxSunC,fxHemS; varying float vSz; varying vec4 vC,vE; varying vec2 vU,vQ; varying vec3 vR,vL; vec3 fire(float h){ return vec3(1.,.36,.07)*smoothstep(.0,.45,h)*1.1+vec3(1.4,.9,.25)*smoothstep(.35,.8,h)*1.6+vec3(1.,1.1,1.1)*smoothstep(.75,1.,h)*2.4; }",
      "void main(){ float r=length(vU); if(r>1.) discard; vec3 c=vC.rgb; float hz=1.-(fxOn>.5?fxAmt(vR,fxNF.x,fxNF.y):0.);",
      " if(vE.y==1.){ float a=pow(1.-r,2.2)+smoothstep(.35,0.,r)*.6; gl_FragColor=vec4(c*a*vC.a*hz,0.); return; }",
      " vec3 am; vec4 k=puffLit(vU,fract(vE.x*17.),vQ.x,vQ.y,vL,am); float a=k.y*vC.a*gSoft(vR+fxCam,vSz);",
      " if(vE.y>1.5){ float h=clamp(k.y*(1.25-vE.w*.75)*(.55+k.w*.9),0.,1.); vec3 f=c*(.25+1.25*h)*mix(vec3(1.,.55,.3),vec3(1.),h); a=clamp(k.y*1.4*vC.a,0.,1.)*gSoft(vR+fxCam,vSz*.6); gl_FragColor=vec4(f*a*hz,a*(.25+.55*vE.w)); return; }",
      " if(a<.004) discard; c*=.34+.40*am.x+.62*k.x; c+=vE.z*fire(clamp(k.w*1.25*vE.z+(1.-am.z)*.25*vE.z+k.y*.15,0.,1.))*vE.z; gl_FragColor=vec4(fxOut(c,vR)*a,a); }"].join("\n") });
  PM = new THREE.Mesh(g, m); PM.frustumCulled = false; PM.renderOrder = 10; PM.userData = { a: a, c: c, e: e, g: g, noShadow: true }; sc.add(PM);
}
// opt: color, size, life, v, grow, op, drag, g (gravity), add (glows), hot (brightness for fire), rise
function puff(p, o) {
  if (!PM) return null; if (PARTS.length >= PMAX) PARTS.shift();
  PC.setHex(o.color == null ? 0xffffff : o.color); var h = o.hot || (o.add ? 1.6 : cur.night ? 0.42 : 1); // smoke is dark at night, fire is not
  var q = { x: p.x, y: p.y, z: p.z, vx: o.v ? o.v.x : 0, vy: o.v ? o.v.y : 0, vz: o.v ? o.v.z : 0, life: o.life || 1.5, t: 0, grow: o.grow == null ? 1.5 : o.grow, size: (o.size || 5) * 0.62, op: o.op == null ? 0.8 : o.op, drag: o.drag == null ? 0.6 : o.drag, g: o.g || 0, r: PC.r * h, gr: PC.g * h, b: PC.b * h, add: o.add ? (o.glow || (o.size || 5) < 8 ? 1 : 2) : 0, heat: o.heat || 0, sd: Math.random(), trail: o.trail || 0, tt: 0 };
  PARTS.push(q); return q;
}
function partsStep(dt) {
  for (var i = PARTS.length - 1; i >= 0; i--) { var o = PARTS[i]; o.t += dt; if (o.t >= o.life) { PARTS.splice(i, 1); continue; }
    var k = Math.max(0, 1 - o.drag * dt); o.vx *= k; o.vy = o.vy * k - o.g * dt; o.vz *= k; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    if (o.trail && (o.tt -= dt) < 0) { o.tt = 0.05; puff(o, { color: 0x3a3836, size: o.trail, grow: 2.5, life: 1.3, op: 0.5 }); } }
}
function byDepth(a, b) { return b.d - a.d; }
function partsDraw(cam) {
  if (!PM) return; var u = PM.userData, A = u.a.array, C = u.c.array, E = u.e.array, n = PARTS.length, e = cam.matrixWorld.elements, i, o, L = PL; L.length = n;
  for (i = 0; i < n; i++) { o = L[i] = PARTS[i]; o.d = -((o.x - e[12]) * e[8] + (o.y - e[13]) * e[9] + (o.z - e[14]) * e[10]); }
  L.sort(byDepth);
  for (i = 0; i < n; i++) { o = L[i]; var k = o.t / o.life, j = i * 4; A[j] = o.x; A[j + 1] = o.y; A[j + 2] = o.z; A[j + 3] = o.size * (1 + o.grow * (o.add ? k : k * (1.5 - 0.5 * k))); C[j] = o.r; C[j + 1] = o.gr; C[j + 2] = o.b; C[j + 3] = o.op * (o.add || !o.heat ? 1 - k : 1 - k * k) * (k < 0.08 ? k * 12.5 : 1); E[j] = o.sd; E[j + 1] = o.add; E[j + 2] = o.heat ? o.heat * Math.max(0, 1 - o.t / 1.1) : 0; E[j + 3] = k; }
  u.g.instanceCount = n; if (!n) return; u.a.updateRange.count = u.c.updateRange.count = u.e.updateRange.count = n * 4; u.a.needsUpdate = u.c.needsUpdate = u.e.needsUpdate = true;
}
var EV = new THREE.Vector3(), EW = new THREE.Vector3();
function boomLight(p, k, col) { if (!cur.light) return; cur.light.position.copy(p); cur.light.color.setHex(col || 0xffa050); cur.light.intensity = 5 * k; cur.lightT = 0.5; cur.lightK = 5 * k; }
function explode(p, big) { // a white flash, a rolling ball of fire that turns to smoke, sparks that trail smoke, and earth thrown up if it is near the ground
  var s = big ? 1 : 0.55, q = HI ? 1 : 0.5, i, gy = TER ? H(p.x, p.z) : 0, low = p.y - gy < 45 * s + 12; function dir(k, up) { return EV.set(rnd(-1, 1), rnd(up == null ? -1 : up, 1), rnd(-1, 1)).normalize().multiplyScalar(k * rnd(0.4, 1)); }
  puff(p, { color: 0xfff0c8, add: 1, hot: 6, size: 60 * s, grow: 1.6, life: 0.16, op: 1, glow: 1 }); puff(p, { color: 0xffa040, add: 1, hot: 1.6, size: 105 * s, grow: 0.5, life: 0.6, op: 0.7, glow: 1 });
  for (i = 0; i < 9 * q; i++) puff(p, { color: [0xffd070, 0xff9a3a, 0xff6a20][i % 3], add: 1, hot: 2.7, size: 20 * s, grow: 1.7, life: rnd(0.3, 0.7), op: 0.95, v: dir(60 * s, low ? -0.1 : -1) });
  for (i = 0; i < 17 * q; i++) puff(p, { color: [0x2a2624, 0x4a4440, 0x5c5550][i % 3], size: 17 * s, grow: 2.9, life: rnd(2.2, 5), op: 0.95, v: dir(38 * s, low ? 0 : -0.4), g: -4.5, drag: 1.1, heat: rnd(0.7, 1.15) });
  for (i = 0; i < (big ? 18 : 9) * q; i++) puff(p, { color: 0xffb860, add: 1, hot: 4, size: 1.6, grow: -0.4, life: rnd(0.8, 1.9), op: 1, v: dir(115 * s, -0.2), g: 30, drag: 0.35, trail: big && i < 7 && HI ? 3 : 0 });
  if (low) { var dust = TER && TER.frozen ? 0xdfe6ee : 0x7d6d55; for (i = 0; i < 12 * q; i++) { var a = i / (12 * q) * TAU + rnd(-0.2, 0.2); puff(EW.set(p.x, gy + 3, p.z), { color: dust, size: 13 * s, grow: 3.2, life: rnd(1.6, 3), op: 0.6, v: EV.set(Math.cos(a) * 55 * s, rnd(3, 12), Math.sin(a) * 55 * s), drag: 1.9 }); }
    for (i = 0; i < 10 * q; i++) puff(EW.set(p.x, gy + 2, p.z), { color: TER && TER.frozen ? 0x9aa0a6 : 0x4a4034, size: 6 * s, grow: 2.4, life: rnd(1, 2), op: 0.9, v: EV.set(rnd(-22, 22) * s, rnd(35, 85) * s, rnd(-22, 22) * s), g: 38, drag: 0.4 }); }
  boomLight(p, s * 1.3);
}
// flak shell bursting: a sharp flash, splinters, and a black puff that hangs in the air
function flak(p) {
  puff(p, { color: 0xffd890, add: 1, hot: 5, size: 24, grow: 0.8, life: 0.12, op: 1, glow: 1 }); puff(p, { color: 0xff8a30, add: 1, hot: 2.4, size: 12, grow: 1, life: 0.2, op: 1 });
  for (var i = 0; i < (HI ? 7 : 4); i++) puff(p, { color: i % 2 ? 0x161618 : 0x2c2b28, size: 9.5, grow: 1.4, life: rnd(3, 5.5), op: 0.95, drag: 2.4, heat: i < 3 ? 0.7 : 0, v: EV.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(19) });
  if (HI) for (i = 0; i < 6; i++) puff(p, { color: 0xffc070, add: 1, hot: 3, size: 0.9, grow: -0.5, life: rnd(0.25, 0.5), op: 1, drag: 0.5, v: EV.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(60, 130)) });
  boomLight(p, 0.45, 0xffd090);
}
// smoke for a sprite that something else moves about (the great cloud in both games): lit from the real sun like all the other smoke
function smokeMat(o) {
  var m = new THREE.SpriteMaterial(o), un = { uSd: { value: Math.random() } }; m.map = NAT.puffA; m.fxKey = "smk";
  m.onBeforeCompile = function (sh) { for (var k in U) sh.uniforms[k] = U[k]; sh.uniforms.uSd = un.uSd;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n#define USE_SMK\nuniform float uSd,fxTM; uniform vec3 fxSun,fxGlow,fxFog; uniform mat3 fxRot;\n" + NAT.PUFF + "vec3 smT(vec3 c){ vec3 x=max(c-.55,0.); return min(c,vec3(.55))+.45*(1.-exp(-x/.52)); }")
      .replace("#include <map_fragment>", "{ vec3 am; vec3 l=vec3(dot(fxRot[0],fxSun),dot(fxRot[1],fxSun),dot(fxRot[2],fxSun)); vec4 k=puffLit(vUv*2.-1.,uSd,1.,0.,l,am); diffuseColor.a*=k.y; float hot=smoothstep(.15,.6,diffuseColor.r-diffuseColor.b); diffuseColor.rgb*=mix(.30+.42*am.x+.62*k.x,.35+1.5*k.w,hot); diffuseColor.rgb+=fxGlow*.25*k.x*(1.-hot); }")
      .replace("#include <fog_fragment>", "#include <fog_fragment>\n if(fxTM>.5) gl_FragColor.rgb=smT(gl_FragColor.rgb);"); };
  return m;
}

/* ================= terrain ================= */
// low: two ground colours, pat: patches of a third, litter: floor of the woods, snowA: how much snow lies on the low ground, mix: how the trees are shared between spruce, slim spruce, broadleaf, birch and bare snags
var THEMES = {
  tundra:   { amp: 260, ridge: 150, sc: 0.00034, valley: 0.6, vw: 900, low: [0x7d7244, 0x5e6338], pat: 0x84502c, litter: 0x4a3c26, mid: 0x80785c, rock: 0x7a746a, snow: 0xe4e9ec, snowH: 420, snowA: 0.20, water: 0x18384a, sand: 0x9d9474, trees: 26, tree: 0x33452a, mix: [0.28, 0.34, 0, 0.30, 0.08], tuft: 0x8c7c44 },
  forest:   { amp: 330, ridge: 200, sc: 0.00036, valley: 0.65, vw: 900, low: [0x4c5e2e, 0x66693a], pat: 0x8a7234, litter: 0x4a3a22, mid: 0x5d6a3e, rock: 0x747066, snow: 0xdfe4e6, snowH: 800, snowA: 0, water: 0x15303a, sand: 0x8b8466, trees: 110, tree: 0x243f20, mix: [0.52, 0.22, 0.08, 0.17, 0.01], tuft: 0x7d7c3e },
  snow:     { amp: 460, ridge: 300, sc: 0.00033, valley: 0.7, vw: 1000, low: [0x6d6a5a, 0x5c5f4c], pat: 0x4c4a40, litter: 0x3c342a, mid: 0x6e6c66, rock: 0x5c636b, snow: 0xe6ecf2, snowH: 120, snowA: 0.86, water: 0x142c3e, sand: 0xcfd6da, trees: 55, tree: 0x2a3d30, mix: [0.62, 0.28, 0, 0, 0.10], tuft: 0x8c8464 },
  mountain: { amp: 860, ridge: 640, sc: 0.00030, valley: 0.82, vw: 1100, low: [0x4a5a30, 0x646a3a], pat: 0x7c6232, litter: 0x40361f, mid: 0x6f6a58, rock: 0x66635f, snow: 0xf0f4f7, snowH: 560, snowA: 0, water: 0x122c38, sand: 0x857e66, trees: 80, tree: 0x223720, mix: [0.50, 0.40, 0, 0.06, 0.04], tuft: 0x76743c }
};
var SEED = 1, TER = null;
function hash(i, j) { var h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(SEED, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, z) { var i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j; var u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); var a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, z) { var s = 0, a = 0.5, t; for (var o = 0; o < 4; o++) { s += a * vnoise(x, z); t = 1.624 * x - 1.218 * z + 7.3; z = 1.218 * x + 1.624 * z; x = t; a *= 0.5; } return s / 0.9375; }   // each octave is turned as well as shrunk, so no grid shows
function ridgeN(x, z) { var s = 0, a = 0.56, w = 1, t; for (var o = 0; o < 4; o++) { var n = 1 - Math.abs(vnoise(x, z) * 2 - 1); n = n * (0.45 + 0.55 * n) * w; s += a * n; w = clamp(n * 1.7, 0.15, 1); t = 1.68 * x - 1.26 * z + 3.1; z = 1.26 * x + 1.68 * z; x = t; a *= 0.5; } return s / 0.92; }   // sharp crests, with side ridges growing only out of the big ones
function segDist(px, pz, a, b) { var dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? clamp(((px - a.x) * dx + (pz - a.z) * dz) / l, 0, 1) : 0; var x = a.x + dx * t - px, z = a.z + dz * t - pz; return Math.sqrt(x * x + z * z); }
function routeX(z) { var R = TER.route; for (var i = 0; i < R.length - 2; i++) if (z >= R[i + 1].z) break; var a = R[i], b = R[i + 1]; return a.x + (b.x - a.x) * clamp((z - a.z) / ((b.z - a.z) || -1), 0, 1); }
function riverX(z) { return routeX(z) + Math.sin(z * 0.0013) * 210 + Math.sin(z * 0.0043 + 1) * 55; }
function H(x, z) {
  if (!TER) return 0;
  var inland = smooth((-z - 150) / 2200);
  if (inland <= 0) return -40;
  var th = TER.th, sc = th.sc;
  var wx = x + 520 * (vnoise(x * 0.0009 + 3.7, z * 0.0009 + 8.1) - 0.5), wz = z + 520 * (vnoise(x * 0.0009 + 61.2, z * 0.0009 + 23.4) - 0.5);
  var n = fbm(wx * sc + 11.3, wz * sc + 7.7), r = ridgeN(wx * sc * 1.7 + 40, wz * sc * 1.7 + 40);
  var h = Math.pow(n, 1.7) * th.amp * 1.75 + r * th.ridge * (0.55 + 0.9 * n);
  var g = 1 - Math.abs(vnoise(wx * 0.0052 + 9, wz * 0.0052 + 2) * 2 - 1); h += (g * g - 0.42) * Math.min(h * 0.26, th.ridge * 0.3) + (vnoise(x * 0.017, z * 0.017) - 0.5) * Math.min(14, h * 0.09);   // spurs and gullies down the sides
  var dv = 1e9, R = TER.route; for (var i = 0; i < R.length - 1; i++) { var d = segDist(x, z, R[i], R[i + 1]); if (d < dv) dv = d; }
  h *= 1 - th.valley * Math.exp(-dv * dv / (th.vw * th.vw));
  var rd = Math.abs(x - riverX(z)); if (rd < 620) h *= lerp(0.17, 1, smooth((rd - 70) / 550));   // the river has cut a flat valley floor you can hide in
  if (rd < 84) h -= 3.5 * smooth((84 - rd) / 34);                                               // and lies a little below its banks
  var tx = x - TER.tgt.x, tz = z - TER.tgt.z, td = tx * tx + tz * tz; h = lerp(h, 25, Math.exp(-td / (650 * 650)));
  return lerp(-40, 14 + h, inland);
}
function meshH(x, z) { // height of the drawn terrain mesh (same triangles as the chunks), for things laid on the ground
  var T = TER, st = T.CH / T.SEG, gx = (x + T.CH / 2) / st, gz = (z + T.CH / 2) / st, ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz;
  var x0 = ix * st - T.CH / 2, z0 = iz * st - T.CH / 2, hb = H(x0, z0 + st), hd = H(x0 + st, z0);
  if (u + v <= 1) { var ha = H(x0, z0); return ha + (hd - ha) * u + (hb - ha) * v; }
  var hc = H(x0 + st, z0 + st); return hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
}
function chunkH(x, z) { // the same, read from the chunk already built there (much cheaper); null where there is none
  var T = TER, ci = Math.round(x / T.CH), cj = Math.round(z / T.CH), ch = T.at[(ci & 7) + (cj & 7) * 8]; if (!ch || ch.ci !== ci || ch.cj !== cj) return null;
  var S = T.SEG, st = T.CH / S, P = ch.mesh.geometry.attributes.position.array, u = clamp((x - ci * T.CH + T.CH / 2) / st, 0, S - 0.001), v = clamp((z - cj * T.CH + T.CH / 2) / st, 0, S - 0.001), a = Math.floor(u), b = Math.floor(v), q = b * (S + 1) + a; u -= a; v -= b;
  var hb = P[(q + S + 1) * 3 + 1], hd = P[(q + 1) * 3 + 1]; if (u + v <= 1) { var ha = P[q * 3 + 1]; return ha + (hd - ha) * u + (hb - ha) * v; } var hc = P[(q + S + 2) * 3 + 1]; return hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
}

/* ---- the ground: grass, scree, rock faces, snow drifts, woods floor, shore and river, all worked out per pixel ---- */
var FIELD_GLSL = ["uniform vec3 uFC[8]; uniform vec3 uHedge; float fh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
  "vec4 fieldAt(vec2 w,out vec2 dir){",   // x: metres to the edge, y: which crop, z: another chance number, w: 1 at a section road
  "#ifdef F_GRID", " vec2 S=vec2(804.),p=w/S,i=floor(p),f=p-i; float rd=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*804.;", "#else",
  " w+=vec2(46.*sin(w.y*.0052+1.3)+18.*sin(w.y*.017),46.*sin(w.x*.0047)+18.*sin(w.x*.015+2.)); vec2 S=vec2(420.,310.),p=w/S; p.x+=fh(vec2(floor(p.y),17.))*.8; vec2 i=floor(p),f=p-i; float rd=1e4;", "#endif",
  " vec2 lo=vec2(0.),hi=vec2(1.),id=i*4.; float r1=fh(i+3.),r2=fh(i+11.);", "#ifdef F_GRID", " float sx=.5,sy=r2>.5?.5:.25;", "#else", " float sx=.3+.4*r1,sy=.3+.4*r2;", "#endif",
  " if(r1>.22){ if(f.x<sx) hi.x=sx; else { lo.x=sx; id.x+=1.; } } if(fh(id+5.)>.35){ if(f.y<sy) hi.y=sy; else { lo.y=sy; id.y+=1.; } }",
  " vec2 e=min(f-lo,hi-f)*S; float h=fh(id+1.); dir=(fh(id+2.)>.5)?vec2(1.,0.):vec2(0.,1.); return vec4(min(e.x,e.y),h,fh(id+9.),rd); }"].join("\n");
function fr1(v) { return v - Math.floor(v); }
function fh(x, y) { var a = fr1(x * 0.1031), b = fr1(y * 0.1031), c = a, d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr1((a + b) * c); }
function fieldEdge(x, z, grid) { // the same sum here, to plant hedgerow trees where the hedges are drawn. Returns [metres to the edge, crop number]
  var S0 = grid ? 804 : 420, S1 = grid ? 804 : 310; if (!grid) { var x1 = x + 46 * Math.sin(z * 0.0052 + 1.3) + 18 * Math.sin(z * 0.017), z1 = z + 46 * Math.sin(x * 0.0047) + 18 * Math.sin(x * 0.015 + 2); x = x1; z = z1; }
  var p = x / S0, q = z / S1; if (!grid) p += fh(Math.floor(q), 17) * 0.8; var i = Math.floor(p), j = Math.floor(q), f = p - i, g = q - j, r1 = fh(i + 3, j + 3), r2 = fh(i + 11, j + 11), sx = grid ? 0.5 : 0.3 + 0.4 * r1, sy = grid ? (r2 > 0.5 ? 0.5 : 0.25) : 0.3 + 0.4 * r2, a = 0, b = 1, c = 0, d = 1, u = i * 4, v = j * 4;
  if (r1 > 0.22) { if (f < sx) b = sx; else { a = sx; u++; } } if (fh(u + 5, v + 5) > 0.35) { if (g < sy) d = sy; else { c = sy; v++; } }
  return [Math.min(Math.min(f - a, b - f) * S0, Math.min(g - c, d - g) * S1), fh(u + 1, v + 1)];
}
var WOOD = 0.90;   // fields with a crop number above this are woods
function groundMat(o) {
  var m = new THREE.MeshPhongMaterial({ vertexColors: !!o.vc, color: o.color == null ? 0xffffff : o.color, specular: 0x000000, shininess: 1 });
  m.fxKey = "gnd" + (o.river ? "R" : "") + (o.vc ? "v" : "") + (o.fields ? "F" + (o.grid ? "g" : "") : "") + (o.mask ? "M" : "") + (HI ? "h" : "l"); m.extensions = { derivatives: true };
  var un = { uRock: { value: new THREE.Color(o.rock == null ? 0x77736a : o.rock) }, uIce: { value: new THREE.Color(o.ice == null ? 0x2b4658 : o.ice) }, uBank: { value: new THREE.Color(o.bank == null ? 0x6f6a50 : o.bank) }, uPat: { value: new THREE.Color(o.pat == null ? 0x7d7444 : o.pat) }, uLit2: { value: new THREE.Color(o.litter == null ? 0x40351f : o.litter) }, uSea: { value: new THREE.Color(o.sea == null ? 0x14303c : o.sea) }, uFro: { value: o.frozen ? 1 : 0 }, uR: { value: o.river || [] }, uTgt: { value: o.tgt || new THREE.Vector2(1e6, 1e6) }, fxDet: U.fxDet, fxSA: U.fxSA, fxSB: U.fxSB, fxD2: U.fxD2, fxSC: U.fxSC, fxSD: U.fxSD, fxWave: U.fxWave };
  if (o.fields) { un.uFC = { value: o.fields }; un.uHedge = { value: new THREE.Color(o.hedge) }; } if (o.mask) { un.uMask = o.mask.tex; un.uMR = o.mask.rect; }
  m.onBeforeCompile = function (sh) {
    hook(sh); for (var k in un) sh.uniforms[k] = un[k];
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; varying vec3 vN0;" + (o.vc ? " attribute vec3 aM; varying vec3 vM;" : "")).replace("#include <begin_vertex>", "#include <begin_vertex>\n vW=(modelMatrix*vec4(position,1.)).xyz; vN0=normalize(mat3(modelMatrix)*normal);" + (o.vc ? " vM=aM;" : ""));
    var fr = sh.fragmentShader;
    fr = fr.replace("#include <common>", ["#include <common>", "varying vec3 vW; varying vec3 vN0; uniform vec3 uRock,uIce,uBank,uPat,uLit2,uSea,fxFog,fxSunC,fxTop,fxHor; uniform float uFro,fxWet; uniform vec2 uTgt; uniform sampler2D fxDet,fxWave,fxSA,fxSB,fxD2,fxSC,fxSD; vec3 gB=vec3(0.); float gRiv=0.,gH=0.,gSh=0.,gFoam=0.; vec2 gG=vec2(0.);",
      o.vc ? "varying vec3 vM;" : "", o.mask ? "uniform sampler2D uMask; uniform vec4 uMR;" : "", o.fields ? (o.grid ? "#define F_GRID\n" : "") + FIELD_GLSL : "",
      o.river ? "uniform vec2 uR[4]; float rivX(float z){ vec2 a=uR[0],b=uR[1]; if(z<uR[1].y){a=uR[1];b=uR[2];} if(z<uR[2].y){a=uR[2];b=uR[3];} float t=clamp((z-a.y)/min(b.y-a.y,-1.),0.,1.); return mix(a.x,b.x,t)+sin(z*.0013)*210.+sin(z*.0043+1.)*55.; }" : ""].join("\n"));
    fr = fr.replace("#include <fog_pars_fragment>", "#include <fog_pars_fragment>\nvec3 gSky(vec3 d){ float y=max(d.y,0.),mu=max(dot(d,fxSun),0.); vec3 c=mix(fxHor,fxTop,smoothstep(0.,1.,sqrt(y)*1.12)); return mix(c+fxGlow*.7*pow(mu,7.),fxHaze(fxFog,d),exp(-y*9.)); }");
    fr = fr.replace("#include <color_fragment>", ["#include <color_fragment>",
      "{ vec2 w=vW.xz; float dst=length(vW-fxCam), nr=smoothstep(520.,40.,dst), md=smoothstep(5000.,700.,dst); vec3 NN=normalize(vN0);",
      " vec4 a=texture2D(fxNoise,w*.0019+.13), b=texture2D(fxNoise,w*.0117); vec4 m=texture2D(fxDet,mat2(.8,.6,-.6,.8)*w*.0163); float zf=texture2D(fxNoise,w*.00043+.7).g;",
      HI ? " vec4 n1=texture2D(fxD2,w*.29); const mat2 M2=mat2(.8,.6,-.6,.8); vec4 qa=texture2D(fxSA,M2*w*.0163)-.5,qb=texture2D(fxSB,M2*w*.0163)-.5,pa=texture2D(fxSC,w*.29)-.5,pb=texture2D(fxSD,w*.29)-.5;" : " vec4 n1=m;",
      " vec3 col=diffuseColor.rgb; float hG=mix(m.r,n1.r,.45);",
      " col=mix(col,uPat,smoothstep(.46,.64,a.g+(b.r-.5)*.4+(m.r-.5)*.25)*" + (o.fields ? "0." : o.mask ? ".22" : ".45") + "); col*=(.80+.40*b.g)*(.86+.28*zf);",
      o.fields ? [" vec2 fd; vec4 F=fieldAt(w,fd); float ci=F.y/" + WOOD.toFixed(2) + "*8.; vec3 fc=uFC[0]; for(int i=1;i<8;i++) if(ci>=float(i)) fc=uFC[i]; float wd=step(" + WOOD.toFixed(2) + ",F.y); float u2=dot(w,fd); float br=fc.r-fc.g*.8; float row=sin(u2*(br>.08?4.2:2.6))*smoothstep(330.,60.,dst); float pas=sin(u2*.42+F.z*6.); float tl=smoothstep(.93,.985,abs(sin(u2*.1309)))*smoothstep(1500.,300.,dst);",
        " fc*=.93+.13*F.z; fc=mix(fc,fc*vec3(1.10,1.0,.84),smoothstep(.4,.7,b.g+(a.r-.5)*.6)); fc*=1.+row*(br>.08?.20:.09)+pas*.045-tl*.13; float he=F.x+(m.r-.5)*3.5; fc*=.72+.28*smoothstep(2.,14.,F.x);",
        " col*=fc; col=mix(col,uHedge*(.35+1.0*m.b),wd); " + (o.grid ? "col=mix(col,uHedge*(.9+.8*m.r),smoothstep(3.,1.,F.x)*(1.-wd)); float rr=smoothstep(4.6,3.6,F.w+(m.r-.5)); col=mix(col,vec3(.50,.45,.37)*(.7+.6*m.b),rr); col=mix(col,uPat*.9,smoothstep(9.,5.,F.w)*(1.-rr));" : "col=mix(col,uHedge*(.45+1.1*m.b),smoothstep(3.4,2.2,he));")].join("\n") : "",
      o.mask ? [" vec2 mu=(w-uMR.xy)/uMR.zw; float k1=texture2D(uMask,mu,2.5).r, k2=texture2D(uMask,mu,4.6).r; col*=1.+.055*sin(w.x*.62)*smoothstep(1400.,200.,dst); float wn=smoothstep(.02,.5,k1+(b.r-.5)*.3+(n1.r-.5)*.25); col=mix(col,vec3(.36,.31,.21)*(.6+.8*n1.b),wn*.75); col*=1.-.30*smoothstep(.1,.9,k2);"].join("\n") : "",
      " col*=" + (o.mask ? ".58+.84*hG" : ".36+1.28*hG") + ";",
      o.vc ? [" col=mix(col,uLit2*(.35+1.3*mix(m.b,n1.b,.5)),vM.y*.72); float sl=1.-NN.y; float rk=smoothstep(.17,.30,sl+(m.g-.5)*.16+(b.r-.5)*.14); float rh=m.g;",
        " if(rk>.01){ vec3 bw=abs(NN); rh=(bw.x>bw.z?texture2D(fxDet,vec2(w.y,vW.y*.8)*.021).g:texture2D(fxDet,vec2(w.x,vW.y*.8)*.021).g)*.6" + (HI ? "+(bw.x>bw.z?texture2D(fxDet,vec2(w.y,vW.y)*.11).g:texture2D(fxDet,vec2(w.x,vW.y)*.11).g)*.4" : "+m.g*.4") + "; rh=mix(rh,.5*(bw.x>bw.z?texture2D(fxDet,vec2(w.y,vW.y*.8)*.0063+.3).g:texture2D(fxDet,vec2(w.x,vW.y*.8)*.0063+.3).g)+.26,smoothstep(350.,1900.,dst)*.85); }",
        " float st=.80+.46*(texture2D(fxNoise,vec2(vW.y*.0075+a.r*.12+b.r*.03,a.g*.4+.2)).r-.42)*smoothstep(.2,.45,sl)+.2*(b.g-.5); vec3 rc=uRock*(.30+1.35*rh)*st; float sc=smoothstep(.085,.17,sl+(b.g-.5)*.16)*(1.-rk); col=mix(col,uRock*(.32+1.25*mix(m.b,n1.b,.45)),sc*.7); col=mix(col,rc,rk);",
        " float sand=smoothstep(7.,2.5,vW.y+(b.r-.5)*4.); col=mix(col,uBank*(.55+.8*mix(m.b,n1.b,.5)),sand);",
        " float sa=vM.x*1.15-.08+((a.r-.5)*.42+(b.r-.5)*.62+(m.a-.5)*.26)*min(1.,vM.x*4.)-rk*(.30+.5*smoothstep(.3,.5,sl))+(rh-.5)*rk*.7-(hG-.45)*.22; float sn=smoothstep(.36,.48,sa); vec3 sc3=vec3(.79,.82,.87)*(.80+.34*mix(m.a,n1.a,.4)); col=mix(col,sc3,sn); gSh=sn;",
        " gH=md;" + (HI ? " vec2 g2=mix(mix((pa.xy*.5+qa.xy*M2*1.),(pb.xy*1.1+qb.xy*M2*1.2),sc),(qb.zw*M2*1.1+pb.zw*.35)*(.15+1.1*smoothstep(.35,.7,b.g)),sn)*(1.-rk*(1.-sn)); gB=vec3(g2.x,0.,g2.y); if(rk>.01){ vec3 bw=abs(NN); vec2 r2=bw.x>bw.z?(texture2D(fxSA,vec2(w.y,vW.y)*.11).ba-.5)*1.2+(texture2D(fxSA,vec2(w.y,vW.y*.8)*.021).ba-.5)*2.2:(texture2D(fxSA,vec2(w.x,vW.y)*.11).ba-.5)*1.2+(texture2D(fxSA,vec2(w.x,vW.y*.8)*.021).ba-.5)*2.2; gB+=rk*(1.-sn)*(1.-.75*smoothstep(400.,2000.,dst))*(bw.x>bw.z?vec3(0.,r2.y,r2.x):vec3(r2.x,r2.y,0.)); }" : "")].join("\n") : " gH=md;" + (HI ? " { vec2 g2=pa.xy*.42+qa.xy*M2*" + (o.fields ? ".9" : ".35") + "; gB=vec3(g2.x,0.,g2.y); }" : ""),
      " col*=1.-.24*fxWet*(1.-gSh);",
      o.river ? [" float z=w.y, x0=rivX(z), sR=(rivX(z-20.)-rivX(z+20.))/40.; float d0=abs(w.x-x0)/sqrt(1.+sR*sR), d=d0+(b.r-.5)*20.+(a.r-.5)*14.; vec2 q=w-uTgt; float on=step(z,-420.)*step(.5,vW.y), wdt=mix(8.,60.,smoothstep(520.,760.,length(q)))-smoothstep(560.,500.,length(q))*60.;",
        " float e=wdt-d-(m.b-.5)*3.; gRiv=smoothstep(-.6,.6,e)*on; float bk=smoothstep(-13.,-2.,e+(m.r-.5)*12.)*on; vec3 bc=uBank*(.30+.85*mix(m.b,n1.b,.5)); col=mix(col,mix(bc,col,gSh*.8),bk); col*=1.-.35*smoothstep(-5.,-.5,e)*on*(1.-gSh);",
        " if(gRiv>0.){ if(uFro>.5){ vec4 ic=texture2D(fxDet,w*.0061+.2); float cr=smoothstep(.16,.02,ic.g)*.5+smoothstep(.5,.47,abs(m.g-.5)+.47)*0.; float dr=smoothstep(.44,.60,a.r*.6+b.r*.5+(m.a-.5)*.3-.03+smoothstep(12.,2.,e)*.35); vec3 ice=uIce*(.55+.45*b.g)+cr*vec3(.25,.30,.33); col=mix(col,mix(ice,vec3(.76,.81,.88)*(.82+.3*m.a),dr),gRiv); gSh=mix(gSh,dr,gRiv); gH*=1.-gRiv*.8; }",
        "  else { vec2 f1=vec2(sR,-1.)*fxT; vec2 s=(texture2D(fxWave,w*.019-f1*.045).xy-.5)*1.3+(texture2D(fxWave,w.yx*.061-f1.yx*.10).xy-.5)*1.1*nr; float rap=smoothstep(.60,.78,texture2D(fxNoise,vec2(w.x*.03,z*.006)+f1*.012).r+(b.g-.5)*.4); gG=s*(.13+.22*rap); gFoam=(smoothstep(2.6,.2,e+(n1.b-.5)*2.4)*.65+rap*smoothstep(.62,.9,texture2D(fxDet,w*.055-f1*.05).b)*1.1)*gRiv; float dp=1.-exp(-e*.16); col=mix(col,mix(uBank*.55,uIce*.62,dp),gRiv); col=mix(col,vec3(.70,.75,.78),clamp(gFoam,0.,1.)*.85); gH*=1.-gRiv; } }"].join("\n") : "",
      o.vc ? " float y0=vW.y+sin(fxT*.55+w.x*.012+b.r*7.)*.45; if(y0<3.){ col*=mix(.62,1.,smoothstep(.6,3.,y0)); float ft=texture2D(fxDet,w*.05+vec2(fxT*.02,0.)).b; float fm=smoothstep(.95,.1,abs(y0-.15))*smoothstep(.30,.62,ft)+smoothstep(.35,.05,abs(y0+1.6+b.g))*smoothstep(.42,.7,ft)*.6; if(y0<0.) col=mix(uSea,mix(col,uSea*vec3(.8,2.0,1.9)+vec3(0.,.03,.03),.55),exp(y0*.42)); col=mix(col,vec3(.74,.78,.80),clamp(fm,0.,1.)); gH*=smoothstep(-1.,1.,y0); }" : "",
      " diffuseColor.rgb=col; }"].join("\n"));
    fr = fr.replace("#include <normal_fragment_maps>", ["#include <normal_fragment_maps>",
      HI ? " normal=normalize(normal-(viewMatrix*vec4(gB,0.)).xyz*2.6*gH);" : "",
      " if(gRiv>0.) normal=normalize(mix(normal,normalize((viewMatrix*vec4(-gG.x,1.,-gG.y,0.)).xyz),gRiv));"].join("\n"));
    fr = fr.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directDiffuse*=fxCloudSh(vW.xz);");
    fr = fr.replace("#include <envmap_fragment>", ["#include <envmap_fragment>",
      " { vec3 V=normalize(fxCam-vW); if(gRiv>0.){ vec3 N=normalize(vec3(-gG.x,1.,-gG.y)); vec3 R=reflect(-V,N); R.y=abs(R.y); float fr=.025+.975*pow(1.-max(dot(V,N),0.),5.); vec3 sk=gSky(R); sk=mix(diffuseColor.rgb*.25+fxFog*.18,sk,smoothstep(.03,.20,R.y+(texture2D(fxNoise,vW.xz*.004).r-.5)*.16)); float g=pow(max(dot(R,fxSun),0.),uFro>.5?160.:420.); float k=clamp(fr*(uFro>.5?.55*(1.-gSh):1.),0.,.9)*gRiv*(1.-clamp(gFoam,0.,1.)*.8); outgoingLight=mix(outgoingLight,sk,k)+fxSunC*g*gRiv*(1.-gSh)*(uFro>.5?.6:3.2); }",
      "  else { float gz=1.-max(dot(V,normalize(vN0)),0.); gz*=gz*gz; outgoingLight+=gz*fxWet*.16*fxFog*(1.-gSh); " + (HI ? "float sp=gSh*smoothstep(75.,15.,length(fxCam-vW)); if(sp>0.) outgoingLight+=fxSunC*sp*step(1.06,texture2D(fxDet,vW.xz*.9).a+.45*fract(sin(dot(floor(vW.xz*14.),vec2(12.9,78.2)))*43758.5))*.8;" : "") + " } }"].join("\n"));
    sh.fragmentShader = fr;
  };
  return m;
}
/* ---- the sea: real wave shapes, sky reflected with the right strength, and a glitter path under the sun ---- */
function seaMat(col, shore) {
  return airMat({ transparent: !!shore, depthWrite: true, uniforms: { uCol: { value: new THREE.Color(col) }, uSunC: { value: cur.sunC || new THREE.Color(1, 1, 1) }, uLit: { value: cur.lit || new THREE.Color(1, 1, 1) }, uCover: { value: cur.wx.cover || 0 }, fxWave: U.fxWave },
    vs: "varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
    fs: ["uniform sampler2D fxWave; uniform vec3 uCol,uSunC,uLit; uniform float uCover; varying vec3 vP; void main(){ vec3 v=vP-fxCam; float L=length(v); vec3 V=-v/L; vec2 w=vP.xz;",
      " float gu=texture2D(fxNoise,w*.00021+fxT*.0004).r, big=.60+.40*gu+.45*texture2D(fxNoise,w*.00057-fxT*.0005).g; float s1=smoothstep(26000.,5000.,L), s2=smoothstep(4200.,500.,L), s3=smoothstep(1400.,120.,L);",
      " vec4 A=(texture2D(fxWave,w*.00087+vec2(.0016,.0007)*fxT)+texture2D(fxWave,mat2(.28,.96,-.96,.28)*w*.00053-vec2(.0009,.0013)*fxT))*.5, B=texture2D(fxWave,mat2(.8,.6,-.6,.8)*w*.0036+vec2(-.003,.0052)*fxT);",
      " vec2 g=((A.xy-.5)*.55*s1+(B.xy-.5)*.75*s2)*big; float hh=A.z*.6+B.z*.4;",
      HI ? " vec4 D=texture2D(fxWave,mat2(.6,-.8,.8,.6)*w*.0151+vec2(.012,.008)*fxT),E=texture2D(fxWave,w*.071+vec2(-.03,.037)*fxT); g+=((D.xy-.5)*.85*s3+(E.xy-.5)*.7*smoothstep(420.,40.,L))*big;" : "",
      " g*=.42; float var=(.0035+.016*(1.-s3)+.010*(1.-s2)+.006*(1.-s1))*big;",
      " vec3 N=normalize(vec3(-g.x,1.,-g.y)); float cv=max(dot(V,N),0.); float fr=.02+.98*pow(1.-cv,5.)/(1.+22.*var); vec3 R=reflect(-V,N); R.y=abs(R.y)+.02+var*3.; R=normalize(R);",
      " vec3 sk=fxSky(R,fxFog); vec2 q=R.xz/(R.y+.16)*.055+fxCam.xz*.0000045+fxT*.00035; float cn=texture2D(fxNoise,q).g*.66+texture2D(fxNoise,q*3.7+.31).r*.34; sk=mix(sk,uLit*.85,smoothstep(1.-uCover-.05,1.-uCover+.2,cn)*.6);",
      " vec3 dn=fxSunC*max(fxSun.y,.12)+fxHemS*.7; vec3 body=uCol*dn*(.55+.5*big)+uCol*vec3(.35,1.15,1.05)*dn*pow(clamp(hh*1.5-.45,0.,1.),2.)*1.1; vec3 c=mix(body,sk,clamp(fr,0.,.96));",
      " vec3 Hv=normalize(V+fxSun); vec2 dh=-Hv.xz/max(Hv.y,.05)-g; float hy=Hv.y*Hv.y; float sp=exp(-dot(dh,dh)/(2.*var+.0004))/(6.283*(var+.0002)*hy*hy); sp*=.02+.98*pow(1.-max(dot(V,Hv),0.),5.); c+=uSunC*min(sp*.16/max(V.y,.10),6.)*fxCloudSh(w);",
      " float cap=smoothstep(.66,.80,hh*.62+big*.24+(texture2D(fxWave,w*.0085+fxT*.004).z-.5)*.35)*smoothstep(2400.,200.,L)*smoothstep(.9,1.05,big); cap*=smoothstep(.35,.75,texture2D(fxDet2,w*.021+fxT*.006).b); c=mix(c,(fxSunC*.45+fxHemS*.5)*.9,cap*.8);",
      shore ? " gl_FragColor=vec4(fxOut(c,v),clamp(.52+fr*1.2+cap+smoothstep(1500.,9000.,L),0.,1.)); }" : " gl_FragColor=vec4(fxOut(c,v),1.); }"].join("\n").replace("fxDet2", "fxDet").replace("uniform sampler2D fxWave;", "uniform sampler2D fxWave,fxDet; uniform vec3 fxSunC,fxHemS;") });
}
function sea(sc, size, col, shore) { var w = new THREE.Mesh(new THREE.PlaneGeometry(size, size), seaMat(col, shore)); w.rotation.x = -Math.PI / 2; if (shore) w.renderOrder = -3; sc.add(w); return w; }

/* ---- plants shared by the airfield and the wild country ---- */
var FLO = null, TC = new THREE.Color(), GOLD = new THREE.Color(0.40, 0.36, 0.12);   // { near, lists, ring }
function tint(kind, base, r1, r2) { // October: dark evergreens, gold birches and larches, oaks on the turn
  if (kind === 3 || (kind === 1 && r2 > 0.86)) TC.setRGB(lerp(0.40, 0.62, r1), lerp(0.36, 0.39, r1), lerp(0.13, 0.07, r1)).multiplyScalar(0.62 + 0.36 * r2);
  else if (kind === 2) TC.setRGB(lerp(0.26, 0.60, r1 * r1), lerp(0.33, 0.36, r1), 0.11).multiplyScalar(0.62 + 0.42 * r2);
  else if (kind === 7) TC.setRGB(0.30, 0.27, 0.23); else TC.copy(base).multiplyScalar(0.62 + 0.62 * r1).lerp(GOLD, 0.10 * r2);
  return TC;
}
// farmland round an air base: fields out to the horizon with hedges, woods and lanes, and mown grass on the airfield itself
function countryside(sc, o) {
  var pal = o.cols.map(function (c) { return new THREE.Color(c); }), dim = new THREE.Color(o.tint || 0xffffff); while (pal.length < 8) pal.push(pal[pal.length - 3].clone().multiplyScalar(0.88));
  var mask = { tex: { value: null }, rect: { value: new THREE.Vector4(o.x - o.w / 2, o.z - o.d / 2, o.w, o.d) } };
  var g = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000, 80, 80), groundMat({ color: o.tint || 0xffffff, fields: pal, hedge: o.hedge, grid: o.grid, pat: 0x6f6a3c })); g.rotation.x = -Math.PI / 2; g.position.y = -0.8; g.receiveShadow = HI; g.userData.flat = true; sc.add(g);
  var gm = groundMat({ color: new THREE.Color(o.grass).lerp(new THREE.Color(cur.night ? 0x3c4030 : 0x6f6a3c), 0.35).multiplyScalar(0.86), mask: mask, pat: cur.night ? 0x555a40 : 0x8a8446 }); gm.polygonOffset = true; gm.polygonOffsetFactor = -1; gm.polygonOffsetUnits = -1;
  var a = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.d, 6, 18), gm); a.rotation.x = -Math.PI / 2; a.position.set(o.x, 0, o.z); a.receiveShadow = HI; a.userData.flat = true; sc.add(a);
  // woods fill whole fields, single trees and thorn bushes stand along the hedges
  var N = HI ? 9000 : 1600, im = NAT.flora(N, NAT.farMat()), n = 0, i, tr = new THREE.Color(o.tree), cx = o.x, cz = o.z + o.d * 0.2;
  for (i = 0; i < N * 12 && n < N; i++) { var an = rnd(0, TAU), r = 560 + 5200 * Math.pow(Math.random(), 1.35), x = cx + Math.cos(an) * r, z = cz + Math.sin(an) * r * 1.5; if (Math.abs(x - o.x) < o.w / 2 + 14 && Math.abs(z - o.z) < o.d / 2 + 14) continue; if (Math.abs(x) < 75 && r < 4200) continue;
    var e = fieldEdge(x, z, o.grid), wood = e[1] > WOOD, k, s, p = Math.random(), hedge = e[0] < (o.grid ? 7 : 3); if (!wood && !hedge) continue; if (!wood && o.grid && p > 0.35) continue; if (wood && e[0] < 3) continue;
    if (wood) k = o.fir ? (p < 0.55 ? 0 : p < 0.72 ? 1 : p < 0.9 ? 3 : 2) : (p < 0.72 ? 2 : p < 0.88 ? 3 : 0); else k = o.fir ? (p < 0.1 ? 0 : p < 0.2 ? 3 : 4) : (p < 0.24 ? 2 : 4);
    s = rnd(0.62, 1.12) * (k === 4 ? 1.1 : 1); tint(k === 4 ? 9 : k, tr, Math.random(), Math.random()); TC.multiply(dim); NAT.put(im, n++, x, -0.9, z, s, k, rnd(0, TAU), rnd(0.85, 1.2), 0, TC.r, TC.g, TC.b); }
  NAT.done(im, n); sc.add(im);
  var near = NAT.nearTrees(sc, HI ? 420 : 170, HI ? [90, 60, 130, 60, 0, 0, 0, 0] : [20, 10, 24, 16, 0, 0, 0, 0]); im.material.uniforms.uNear.value = near.near;
  var gc = gm.color, R = HI ? 74 : 34, rg = NAT.ring(sc, R, HI ? 6.5 : 8.5, HI ? 30 : 7, function (rr, x, z, set) { if (Math.abs(x - o.x) > o.w / 2 - 1 || Math.abs(z - o.z) > o.d / 2 - 1) return; var p = rr(), v = 0.80 + 0.55 * rr(), dry = rr() * rr() * rr(); set(0, 0.20 + 0.26 * rr() * rr() + (p > 0.994 ? 0.3 : 0), p > 0.994 ? 6 : 5, 1 + 0.8 * rr(), 0, gc.r * v * (1 + dry * 0.55), gc.g * v * (1 + dry * 0.18), gc.b * v); }, mask);
  GND.uHr.value.set(0, 0, 1, 1); FLO = { near: near, lists: [{ m: im, x: 0, z: 0 }], ring: rg, mask: mask, o: o, sc: sc, grass: a, stale: true };
  return g;
}
// a plan view of everything built on the airfield, taken once from above: grass does not grow through concrete, and is worn beside it
function maskBake() {
  var F = FLO, o = F.o, sc = F.sc, hid = [], bg = sc.background, fg = sc.fog, t = NAT.target(HI ? 1024 : 256, HI ? 2048 : 512, { clamp: true, depth: true, aniso: 1 }), cam = new THREE.OrthographicCamera(-o.w / 2, o.w / 2, o.d / 2, -o.d / 2, 1, 200); F.stale = false;
  sc.traverse(function (c) { if (!c.visible) return; if (c.isSprite || c.isPoints || c.isLine || c === cur.sky || c.userData.flat || c.isSkinnedMesh || (c.isMesh && c.material && (c.material.isShaderMaterial || (c.material.transparent && !c.material.polygonOffset)))) { hid.push(c); c.visible = false; } });
  sc.background = null; sc.fog = null; sc.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); cam.position.set(o.x, 60, o.z); cam.up.set(0, 0, 1); cam.lookAt(o.x, 0, o.z); cam.scale.x = 1; cam.updateMatrixWorld();
  NAT.withTarget(t, function () { renderer.render(sc, cam); }); sc.overrideMaterial = null; sc.background = bg; sc.fog = fg; hid.forEach(function (c) { c.visible = true; });
  F.mask.tex.value = t.texture;
  F.mask.rect.value.set(o.x + o.w / 2, o.z - o.d / 2, -o.w, o.d);   // looking down with south at the top, east is on the left
}
function floraStep(cam, force) {
  var F = FLO; if (!F) return; if (F.stale && F.mask) maskBake();
  if (TER) F.lists = TER.lists; F.near.update(cam, F.lists, force || F.dirty); F.dirty = false; F.ring.update(cam);
}
function treeGeo() { return NAT.spruceGeo(); }
function treeMat() { return new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }); }

/* ---- road, railway and power line following the valley towards the target ---- */
function wayTex() { return wTex("ways", 512, 256, function (x, w, h) { var i, k;
  x.clearRect(0, 0, w, h); // left half: a worn road with soft verges
  for (i = 0; i < 128; i++) { var u = Math.abs(i - 64) / 64, al = clamp((1 - u) * 6, 0, 1); x.fillStyle = "rgba(" + (u > 0.72 ? "112,100,78" : "86,84,80") + "," + al + ")"; x.fillRect(i * 2, 0, 2, h); }
  for (k = 0; k < 2600; k++) { var a = Math.random() * 240 + 8, v = 60 + Math.random() * 70 | 0; x.fillStyle = "rgba(" + v + "," + v + "," + (v - 6) + ",.35)"; x.fillRect(a, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 4); }
  [84, 172].forEach(function (c) { var g = x.createLinearGradient(c - 16, 0, c + 16, 0); g.addColorStop(0, "rgba(40,38,36,0)"); g.addColorStop(0.5, "rgba(40,38,36,.42)"); g.addColorStop(1, "rgba(40,38,36,0)"); x.fillStyle = g; x.fillRect(c - 16, 0, 32, h); });
  // right half: ballast, sleepers and two bright rails
  for (i = 0; i < 128; i++) { var u2 = Math.abs(i - 64) / 64; x.fillStyle = "rgba(112,106,98," + clamp((1 - u2) * 5, 0, 1) + ")"; x.fillRect(256 + i * 2, 0, 2, h); }
  for (k = 0; k < 5200; k++) { var b = 262 + Math.random() * 244, v2 = 70 + Math.random() * 100 | 0; x.fillStyle = "rgba(" + v2 + "," + (v2 - 4) + "," + (v2 - 10) + ",.6)"; x.fillRect(b, Math.random() * h, 2.4, 2.4); }
  for (k = 0; k < 16; k++) { x.fillStyle = k % 3 ? "#3a2f26" : "#44382c"; x.fillRect(312, k * 16 + 3, 144, 8); x.fillStyle = "rgba(255,240,220,.08)"; x.fillRect(312, k * 16 + 3, 144, 2); }
  [338, 424].forEach(function (c) { x.fillStyle = "#4a3830"; x.fillRect(c - 2, 0, 9, h); x.fillStyle = "#c2c6ca"; x.fillRect(c, 0, 4, h); });
}, true); }
function terrainLines(sc) {
  var T = TER, zEnd = T.tgt.z + 300, P = [], UV = [], I = [];
  function px(z, off) { return riverX(z) + off + Math.sin(z * 0.0021 + off) * 60; }
  function ribbon(off, hw, u0, u1, rep, lift) { var prev = -1, len = 0;
    for (var z = -420; z > zEnd; z -= 14) { var x = px(z, off), sl = (px(z - 20, off) - px(z + 20, off)) / 40, nl = Math.sqrt(1 + sl * sl), nx = hw / nl, nz = hw * sl / nl; len += 14 * nl;
      var y1 = meshH(x - nx, z - nz), y2 = meshH(x + nx, z + nz), y0 = meshH(x, z); y1 = Math.max(y1, y0 * 2 - y2); y2 = Math.max(y2, y0 * 2 - y1);
      if (y1 < 5 || y2 < 5) { prev = -1; continue; }
      var k = P.length / 3; P.push(x - nx, y1 + lift, z - nz, x + nx, y2 + lift, z + nz); UV.push(u0, len / rep, u1, len / rep);
      if (prev >= 0) I.push(prev, prev + 1, k, prev + 1, k + 1, k); prev = k; }
  }
  ribbon(170, 5.4, 0.004, 0.496, 22, 0.8); ribbon(-200, 4.4, 0.504, 0.996, 10.4, 1);
  var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  var t = wayTex(); t.anisotropy = HI ? 16 : 4; var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, color: T.frozen ? 0xd4dbe2 : 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.frustumCulled = false; m.receiveShadow = HI; m.renderOrder = -2; sc.add(m);
  // lattice pylons: four legs, cross-bracing and three arms
  var pg = [], a = new THREE.Vector3(), b = new THREE.Vector3(), yv = new THREE.Vector3(0, 1, 0), qd = new THREE.Quaternion(), QM = new THREE.Matrix4();
  function bar(x0, y0, z0, x1, y1, z1, r) { a.set(x0, y0, z0); b.set(x1, y1, z1).sub(a); var L = b.length(), c = new THREE.CylinderGeometry(r, r, L, 3, 1, true); c.translate(0, L / 2, 0); qd.setFromUnitVectors(yv, b.normalize()); c.applyMatrix4(QM.makeRotationFromQuaternion(qd)); c.translate(x0, y0, z0); pg.push(c); }
  function wAt(y) { return y < 19 ? lerp(3.1, 1, y / 19) : lerp(1, 0.25, (y - 19) / 12); }
  var lv = HI ? [0, 5.5, 10.5, 15, 19, 23, 27, 31] : [0, 10, 19, 31], i, c4 = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (i = 0; i < lv.length - 1; i++) for (var s = 0; s < 4; s++) { var c0 = c4[s], c1 = c4[(s + 1) % 4], w0 = wAt(lv[i]), w1 = wAt(lv[i + 1]); bar(c0[0] * w0, lv[i], c0[1] * w0, c0[0] * w1, lv[i + 1], c0[1] * w1, 0.17); bar(c0[0] * w0, lv[i], c0[1] * w0, c1[0] * w1, lv[i + 1], c1[1] * w1, 0.09); if (HI) bar(c1[0] * w0, lv[i], c1[1] * w0, c0[0] * w1, lv[i + 1], c0[1] * w1, 0.09); }
  [[9, 21.5], [6.8, 25], [5, 28.5]].forEach(function (q) { [-1, 1].forEach(function (k) { bar(0, q[1] + 1.4, 0, q[0] * k, q[1], 0, 0.12); [0.8, -0.8].forEach(function (zz) { bar(0, q[1], zz, q[0] * k, q[1], 0, 0.12); }); bar(q[0] * k, q[1], 0, q[0] * k, q[1] - 1.7, 0, 0.16); }); });
  var pts = [], z2;
  for (z2 = -500; z2 > zEnd - 200; z2 -= 300) { var x2 = px(z2, -330), y = meshH(x2, z2); if (y < 5) continue; pts.push([x2, y, z2, Math.atan2(px(z2 - 40, -330) - px(z2 + 40, -330), -80)]); }
  var im = new THREE.InstancedMesh(geoJoin(pg), new THREE.MeshLambertMaterial({ color: 0x6d757b, side: THREE.DoubleSide }), Math.max(1, pts.length)), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sv = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), Wr = [];
  pts.forEach(function (p, i) { q4.setFromAxisAngle(up, p[3]); pv.set(p[0], p[1] - 0.6, p[2]); m4.compose(pv, q4, sv); im.setMatrixAt(i, m4);
    var n = pts[i + 1]; if (!n || Math.abs(n[2] - p[2]) > 320) return;
    [[9, 21.5], [6.8, 25], [5, 28.5]].forEach(function (q) { [-1, 1].forEach(function (k) { var o = q[0] * k, K = HI ? 6 : 2, x0 = p[0] + Math.cos(p[3]) * o, z0 = p[2] - Math.sin(p[3]) * o, x1 = n[0] + Math.cos(n[3]) * o, z1 = n[2] - Math.sin(n[3]) * o;
      for (var j = 0; j < K; j++) for (var e = 0; e < 2; e++) { var u = (j + e) / K; Wr.push(lerp(x0, x1, u), lerp(p[1], n[1], u) + q[1] - 2.2 - 20 * u * (1 - u), lerp(z0, z1, u)); } }); }); });
  im.count = pts.length; im.frustumCulled = false; im.castShadow = HI; sc.add(im);
  var wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(Wr, 3));
  var wl = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x23262a, transparent: true, opacity: 0.6 })); wl.frustumCulled = false; sc.add(wl);
}
var ROCK = null;
function rockMat(col) { // boulders take their grain from the same rock picture as the cliffs
  var m = new THREE.MeshPhongMaterial({ color: col, specular: 0x000000, shininess: 1 }); m.fxKey = "stone";
  m.onBeforeCompile = function (sh) { hook(sh); sh.uniforms.uSn = m.userData.sn;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRP,vRN;").replace("#include <begin_vertex>", "#include <begin_vertex>\n { vec4 rp=vec4(position,1.); vec3 rn=normal;\n#ifdef USE_INSTANCING\n rp=instanceMatrix*rp; rn=mat3(instanceMatrix)*rn;\n#endif\n vRP=rp.xyz; vRN=normalize(rn); }");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRP,vRN; uniform sampler2D fxDet; uniform float uSn;").replace("#include <color_fragment>", "{ vec3 w=vRN*vRN; float h=texture2D(fxDet,vRP.zy*.16).g*w.x+texture2D(fxDet,vRP.xz*.16).g*w.y+texture2D(fxDet,vRP.xy*.16).g*w.z; diffuseColor.rgb*=.35+1.25*h; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.36,.20)*(.5+h),smoothstep(.55,.9,vRN.y+(h-.5)*.8)*.5*(1.-uSn)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.81,.88),smoothstep(.35,.7,vRN.y+(h-.5)*.5)*uSn); }"); };
  m.userData.sn = { value: 0 }; return m;
}
function lodIndex(S) { // half-detail triangles for chunks further away, with the full edge kept so neighbours always meet
  var I = [], W = S + 1, x, z, j; for (z = 0; z < S; z += 2) for (x = 0; x < S; x += 2) { var a = z * W + x, b = (z + 2) * W + x, c = b + 2, d = a + 2, m = a + W + 1;
    if (x > 0 && z > 0 && x < S - 2 && z < S - 2) { I.push(a, b, d, b, c, d); continue; }
    var r = [a]; if (x === 0) r.push(a + W); r.push(b); if (z === S - 2) r.push(b + 1); r.push(c); if (x === S - 2) r.push(d + W); r.push(d); if (z === 0) r.push(a + 1);
    for (j = 0; j < r.length; j++) I.push(m, r[j], r[(j + 1) % r.length]); }
  return new THREE.BufferAttribute(new Uint16Array(I), 1);
}
function buildTerrain(sc, mis, route) {
  var th = THEMES[mis.theme], CHK = 1600, SEG = HI ? 80 : 32, RAD = HI ? 3 : 2, frozen = mis.theme === "snow";
  TER = { th: th, CH: CHK, SEG: SEG, RAD: RAD, chunks: {}, pool: [], at: [], lists: [], route: route.slice(0, 4), tgt: route[3], ci: null, cj: null, sc: sc, frozen: frozen, buf: new Float32Array((SEG + 3) * (SEG + 3)) };
  TER.mat = groundMat({ vc: true, rock: th.rock, frozen: frozen, ice: frozen ? 0x9db8ca : th.water, bank: frozen ? 0xa9b2b8 : th.sand, pat: th.pat, litter: th.litter, sea: th.water, river: TER.route.map(function (r) { return new THREE.Vector2(r.x, r.z); }), tgt: new THREE.Vector2(TER.tgt.x, TER.tgt.z) });
  TER.treeN = Math.max(1, Math.round(th.trees * (HI ? 38 : 7))); TER.rockN = HI ? 90 : 14;
  if (!ROCK) ROCK = NAT.boulder(); TER.farMat = NAT.farMat(); TER.rockMat = rockMat(th.rock); TER.rockMat.userData.sn.value = th.snowA > 0.5 ? 1 : 0;
  var C = function (h) { return new THREE.Color(h); };
  TER.cols = { gA: C(th.low[0]), gB: C(th.low[1]), lowA: C(frozen ? 0xd3dbe3 : th.low[0]), lowB: C(frozen ? 0xc0cbd6 : th.low[1]), mid: C(th.mid), rock: C(th.rock), snow: C(th.snow), sand: C(th.sand), tree: C(th.tree), ice: C(frozen ? 0xb8ccd9 : th.water) };
  var mx = 0; TER.mix = th.mix.map(function (v) { return mx += v; });
  // one set of corners for every chunk, and two sets of triangles: full for close by, half for further away
  var pg = new THREE.PlaneGeometry(CHK, CHK, SEG, SEG); TER.ix = pg.index; TER.ix2 = lodIndex(SEG);
  TER.water = sea(sc, 44000, th.water, true);
  // a plain dark sea bed under the clear water, so no edge of the ground shows through it
  var bed = new THREE.Mesh(new THREE.PlaneGeometry(44000, 44000), new THREE.MeshLambertMaterial({ color: th.water })); bed.position.z = -11; TER.water.add(bed);
  // the far country: one big coarse mesh out to the horizon, rebuilt a few rows at a time
  var FS = HI ? 170 : 56, FW = HI ? 29000 : 20000, fg = new THREE.PlaneGeometry(FW, FW, FS, FS); fg.rotateX(-Math.PI / 2); ["color", "aM"].forEach(function (k) { fg.setAttribute(k, new THREE.BufferAttribute(new Float32Array(fg.attributes.position.count * 3), 3)); });
  var fm = new THREE.Mesh(fg, TER.mat); fm.frustumCulled = false; sc.add(fm);
  TER.far = { mesh: fm, S: FS, W: FW, row: -1, h: new Float32Array((FS + 1) * (FS + 1)), cx: 0, cz: 0 };
  terrainLines(sc);
  var near = NAT.nearTrees(sc, HI ? 270 : 120, HI ? [420, 260, 80, 160, 0, 0, 0, 50] : [36, 24, 10, 20, 0, 0, 0, 8]); TER.farMat.uniforms.uNear.value = near.near;
  var G2 = new THREE.Color(), tu = C(th.tuft), M = [0, 0], R = HI ? 250 : 110;
  var rg = NAT.ring(sc, R, HI ? 25 : 28, HI ? 17 : 4, function (rr, x, z, set) { // tufts, heather and low bushes on the ground you skim over
    var y = chunkH(x, z), p = rr(), q = rr(), v = rr(); if (y == null || y < 3.5) return; var rx = riverX(z), off = x - rx; if (Math.abs(off) < 72 || Math.abs(off - 170 - Math.sin(z * 0.0021 + 170) * 60) < 7 || Math.abs(off + 200 - Math.sin(z * 0.0021 - 200) * 60) < 6) return;
    var tx = x - TER.tgt.x, tz = z - TER.tgt.z; if (tx * tx + tz * tz < 330 * 330) return; groundCol(G2, y, 1, x, z, M); if (M[0] > 0.4 && (p > 0.42 || q > 0.45)) return; if (vnoise(x * 0.021, z * 0.021) + q * 0.5 < 0.52) return;
    var k = p < 0.10 ? 4 : p < 0.42 ? 6 : 5, s = k === 4 ? 0.35 + 0.5 * q : k === 6 ? 0.7 + 0.9 * q : 0.8 + 1.1 * q; G2.lerp(tu, 0.35).multiplyScalar(0.5 + 0.45 * v); if (k === 6 && !TER.frozen && v > 0.55) G2.lerp(TER.pat, 0.3); if (k === 4) G2.lerp(TER.cols.tree, 0.6);
    set(y - 0.05, s, k, 1 + 0.7 * v, TER.frozen ? 0.75 : 0, G2.r, G2.g, G2.b); });
  TER.pat = C(th.pat); FLO = { near: near, lists: [], ring: rg, sc: sc };
  if ((cur.wx.mist || 0) > 1 || cur.tod === "dusk") fogBanks(sc);
}
function fogBanks(sc) { // fog lying in the valley along the river
  var T = TER, z, list = [], n = HI ? 5 : 3, L = Math.abs(T.tgt.z); for (z = -2600; z > T.tgt.z + 900; z -= HI ? 900 : 1700) { if (Math.random() < 0.25) continue; var x = riverX(z) + rnd(-260, 260), y = meshH(x, z), c = { x: x, y: y + 26, z: z + rnd(-200, 200), p: [] }; for (var j = 0; j < n; j++) c.p.push([rnd(-330, 330), rnd(-4, 16), rnd(-330, 330), rnd(190, 330), Math.random(), rnd(0.35, 0.8)]); list.push(c); }
  if (list.length) T.fogB = puffField(sc, list, 1e9, true);
}
var GC = new THREE.Color(), GM = [0, 0];
function groundCol(c, y, ny, wx, wz, M) { // the grass colour, and how much snow (M[0]) and woodland floor (M[1]) lies there
  var T = TER, th = T.th, K = T.cols, v = vnoise(wx * 0.004, wz * 0.004), wood = vnoise(wx * 0.0021 + 5, wz * 0.0021 + 9), s = th.snowA;
  c.copy(K.gA).lerp(K.gB, v); if (y > th.amp * 0.45) c.lerp(K.mid, clamp((y - th.amp * 0.45) / (th.amp * 0.5), 0, 1));
  M[1] = th.trees > 20 && y < th.snowH + 160 ? clamp((wood - 0.44) * 5, 0, 1) : 0;
  if (s > 0) s = clamp(s + (vnoise(wx * 0.0017 + 31, wz * 0.0017 + 3) - 0.5) * (s < 0.5 ? 0.9 : 0.35), 0, 1);
  if (y > th.snowH + v * 80) s = Math.max(s, clamp((y - th.snowH - v * 80) / 170, 0, 1));
  M[0] = y < 4 ? 0 : s * (1 - M[1] * 0.35); return c;
}
function fillChunk(ch, ci, cj) {
  var T = TER, th = T.th, g = ch.mesh.geometry, pos = g.attributes.position.array, nor = g.attributes.normal.array, col = g.attributes.color.array, am = g.attributes.aM.array, K = T.cols, S = T.SEG, st = T.CH / S, W = S + 3, B = T.buf;
  var x0 = ci * T.CH, z0 = cj * T.CH, i, j, k, c = GC, top = -1e9, bot = 1e9;
  ch.mesh.position.set(x0, 0, z0);
  for (j = 0; j < W; j++) for (i = 0; i < W; i++) B[j * W + i] = H(x0 - T.CH / 2 + (i - 1) * st, z0 - T.CH / 2 + (j - 1) * st);
  for (j = 0, k = 0; j <= S; j++) for (i = 0; i <= S; i++, k++) {
    var q = (j + 1) * W + i + 1, y = B[q], nx = B[q - 1] - B[q + 1], nz = B[q - W] - B[q + W], l = 1 / Math.sqrt(nx * nx + nz * nz + 4 * st * st), ny = 2 * st * l;
    pos[k * 3 + 1] = y; nor[k * 3] = nx * l; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz * l; if (y > top) top = y; if (y < bot) bot = y;
    if (y < -14) { col[k * 3] = K.gA.r; col[k * 3 + 1] = K.gA.g; col[k * 3 + 2] = K.gA.b; am[k * 3] = am[k * 3 + 1] = 0; continue; }   // sea bed
    groundCol(c, y, ny, x0 + pos[k * 3], z0 + pos[k * 3 + 2], GM); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; am[k * 3] = GM[0]; am[k * 3 + 1] = GM[1];
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = g.attributes.aM.needsUpdate = true;
  if (!g.boundingSphere) g.boundingSphere = new THREE.Sphere(); g.boundingSphere.center.set(0, (top + bot) / 2, 0); g.boundingSphere.radius = Math.hypot(T.CH * 0.71, (top - bot) / 2 + 20);
  // trees, in woods and clumps, and loose boulders under the crags
  var cnt = T.treeN, m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sv = new THREE.Vector3(), pv = new THREE.Vector3(), placed = 0;
  var rs = (ci * 7349 + cj * 1931 + SEED * 13) | 0;
  function rr() { rs = (Math.imul(rs, 1103515245) + 12345) | 0; return ((rs >>> 8) & 0xffff) / 65536; }
  function hAt(lx, lz) { var u = (lx + T.CH / 2) / st, v = (lz + T.CH / 2) / st, a = Math.floor(u), b = Math.floor(v), q = (b + 1) * W + a + 1; u -= a; v -= b; hAt.s = Math.abs(B[q + 1] - B[q]) + Math.abs(B[q + W] - B[q]); return (B[q] * (1 - u) + B[q + 1] * u) * (1 - v) + (B[q + W] * (1 - u) + B[q + W + 1] * u) * v; }
  function far(ax, az) { var tx = ax - T.tgt.x, tz = az - T.tgt.z; return tx * tx + tz * tz > 330 * 330; }
  ch.sea = top < -14; if (ch.sea) cnt = 0; for (var t = 0; t < cnt * 3 && placed < cnt; t++) {
    var lx = rr() * T.CH - T.CH / 2, lz = rr() * T.CH - T.CH / 2, wd = vnoise((x0 + lx) * 0.0021 + 5, (z0 + lz) * 0.0021 + 9), pick = rr(), sm = vnoise((x0 + lx) * 0.013, (z0 + lz) * 0.013);
    if (wd < 0.36 + pick * 0.13 + sm * 0.14) continue;
    var ax = x0 + lx, az = z0 + lz, off = ax - riverX(az); if ((off > -275 && off < 245 && (off < -120 || off > 96 || Math.abs(off) < 84 || pick > 0.5)) || !far(ax, az)) continue;                // keep the river, road, railway and target clear
    var hy = hAt(lx, lz); if (hy < 6 || hy > th.snowH + 200 || hAt.s > st * 0.95) continue;
    var km = rr(), kind = 0; while (kind < 4 && km > T.mix[kind]) kind++; if (kind === 4) kind = 7; var s = (0.45 + rr() * 0.62) * (hy > th.snowH ? 0.6 : 1) * (0.75 + 0.5 * wd), sn = T.frozen ? 0.35 + 0.6 * rr() : hy > th.snowH - 120 ? 0.6 * rr() : 0;
    tint(kind, K.tree, rr(), rr()); NAT.put(ch.trees, placed++, lx, hy - 0.4, lz, s, kind, rr() * TAU, 0.85 + 0.4 * rr(), sn, TC.r, TC.g, TC.b);
  }
  NAT.done(ch.trees, placed); ch.nT = placed; var tg = ch.trees.geometry; if (!tg.boundingSphere) tg.boundingSphere = new THREE.Sphere(); tg.boundingSphere.copy(g.boundingSphere);
  for (t = 0, placed = 0; t < T.rockN * 2 && placed < T.rockN && !ch.sea; t++) { lx = rr() * T.CH - T.CH / 2; lz = rr() * T.CH - T.CH / 2; off = x0 + lx - riverX(z0 + lz); if ((off > -275 && off < -120) || (off > 90 && off < 245) || !far(x0 + lx, z0 + lz)) continue; hy = hAt(lx, lz); if (hy < 1 || (hAt.s < st * 0.22 && rr() > 0.35)) continue; s = 0.7 + rr() * rr() * rr() * 7; qq.setFromAxisAngle(up, rr() * TAU); sv.set(s * (0.8 + rr() * 0.5), s * (0.6 + rr() * 0.6), s); pv.set(lx, hy, lz); m4.compose(pv, qq, sv); ch.rocks.setMatrixAt(placed++, m4); }
  ch.rocks.count = ch.nR = placed; ch.rocks.instanceMatrix.needsUpdate = true;
  ch.ci = ci; ch.cj = cj; T.at[(ci & 7) + (cj & 7) * 8] = ch; if (FLO) FLO.dirty = true;
}
function newChunk() {
  var g = new THREE.PlaneGeometry(TER.CH, TER.CH, TER.SEG, TER.SEG); g.rotateX(-Math.PI / 2); g.setIndex(TER.ix); g.deleteAttribute("uv");
  ["color", "aM"].forEach(function (k) { g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)); });
  var m = new THREE.Mesh(g, TER.mat); m.receiveShadow = HI; TER.sc.add(m);
  var tr = NAT.flora(TER.treeN, TER.farMat); tr.frustumCulled = true; m.add(tr);
  var rk = new THREE.InstancedMesh(ROCK, TER.rockMat, TER.rockN); rk.count = 0; rk.frustumCulled = false; rk.receiveShadow = HI; m.add(rk);
  return { mesh: m, trees: tr, rocks: rk, nT: 0, nR: 0, L: { m: tr, x: 0, z: 0, r: TER.CH / 2 } };
}
function farStep(rows) { // rebuild the far country round the player, a few rows a frame
  var T = TER, F = T.far, S = F.S, st = F.W / S, i, j; if (F.row < 0) return;
  for (; rows > 0 && F.row <= S; rows--, F.row++) for (j = F.row, i = 0; i <= S; i++) F.h[j * (S + 1) + i] = H(F.nx + (i - S / 2) * st, F.nz + (j - S / 2) * st);
  if (F.row <= S) return; F.row = -1;
  var g = F.mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, A = g.attributes.aM.array, B = F.h, inner = (T.RAD + 0.5) * T.CH - st * 1.02, k = 0; F.cx = F.nx; F.cz = F.nz; F.mesh.position.set(F.cx, 0, F.cz); gndTex(F);
  for (j = 0; j <= S; j++) for (i = 0; i <= S; i++, k++) { var y = B[k], nx = B[k - (i > 0 ? 1 : 0)] - B[k + (i < S ? 1 : 0)], nz = B[k - (j > 0 ? S + 1 : 0)] - B[k + (j < S ? S + 1 : 0)], l = 1 / Math.sqrt(nx * nx + nz * nz + 4 * st * st), ny = 2 * st * l, lx = (i - S / 2) * st, lz = (j - S / 2) * st;
    groundCol(GC, y, ny, F.cx + lx, F.cz + lz, GM); if (GM[1] > 0) GC.lerp(T.cols.tree, GM[1] * 0.75); C[k * 3] = GC.r; C[k * 3 + 1] = GC.g; C[k * 3 + 2] = GC.b; A[k * 3] = GM[0]; A[k * 3 + 1] = GM[1] * 0.2; N[k * 3] = nx * l; N[k * 3 + 1] = ny; N[k * 3 + 2] = nz * l;
    P[k * 3 + 1] = Math.max(Math.abs(lx), Math.abs(lz)) < inner ? y - 260 : y - 8; }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = g.attributes.aM.needsUpdate = true;
}
function terrainUpdate(p, force) {
  var T = TER; if (!T) return;
  var ci = Math.round(p.x / T.CH), cj = Math.round(p.z / T.CH);
  T.water.position.set(Math.round(p.x / 500) * 500, 0, Math.round(p.z / 500) * 500);
  farStep(force ? 999 : 4); if (T.fogB) cloudsFollow(T.fogB, p);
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
  for (k in T.pool) T.pool[k].mesh.visible = false; T.lists.length = 0;
  for (k in T.chunks) { var c = T.chunks[k], r = Math.max(Math.abs(c.ci - ci), Math.abs(c.cj - cj)), q = r < 2 ? 1 : r === 2 ? 0.72 : 0.5;   // fewer trees far away, and simpler ground
    c.mesh.visible = !c.sea; c.mesh.geometry.index = r < 2 ? T.ix : T.ix2; c.trees.geometry.instanceCount = Math.ceil(c.nT * q); c.rocks.visible = r < 2; c.rocks.castShadow = HI && r < 2; if (r < 2) { c.L.x = c.ci * T.CH; c.L.z = c.cj * T.CH; T.lists.push(c.L); } }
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
    "void main(){ vec2 q=v-.5; vec3 c=texture2D(t,v).rgb; float e2=smoothstep(.11,.42,dot(q,q)); if(spd*e2>.01){ float k=e2*spd*.010; vec3 bl=(texture2D(t,v-q*k).rgb+texture2D(t,v-q*k*2.).rgb+texture2D(t,v-q*k*3.).rgb+texture2D(t,v-q*k*4.).rgb)*.25; c=mix(c,bl,.7*e2); }",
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
var AMB = new THREE.Color();
function sync(sc, cam) {
  cam.updateMatrixWorld(); U.fxCam.value.setFromMatrixPosition(cam.matrixWorld); U.fxRot.value.setFromMatrix4(cam.matrixWorld);
  if (cur.sun && sc === cur.scene) { if (cur.amb === undefined || cur.ambS !== sc) { cur.ambS = sc; cur.amb = null; for (var i = 0; i < sc.children.length; i++) if (sc.children[i].isAmbientLight) cur.amb = sc.children[i]; }
    U.fxSunC.value.copy(cur.sun.color).multiplyScalar(cur.sun.intensity); U.fxHemS.value.copy(cur.hemi.color).multiplyScalar(cur.hemi.intensity); U.fxHemG.value.copy(cur.hemi.groundColor).multiplyScalar(cur.hemi.intensity); if (cur.amb) { AMB.copy(cur.amb.color).multiplyScalar(cur.amb.intensity); U.fxHemS.value.add(AMB); U.fxHemG.value.add(AMB); } }
  U.fxOn.value = sc.fog && sc === cur.scene ? 1 : 0; if (sc.fog) { U.fxFog.value.copy(sc.fog.color); U.fxNF.value.set(sc.fog.near, sc.fog.far); }
}
var look = { speed: 0, hurt: 0 }, api = {};
function overlay() { // the cockpit (bomber-cockpit.js) is drawn over the outside world, before the picture is finished
  if (!api.over) return; var on = U.fxOn.value; U.fxOn.value = 0; renderer.autoClear = false; renderer.clearDepth(); api.over(renderer); renderer.autoClear = true; U.fxOn.value = on;
}
function render(sc, cam) {
  sync(sc, cam); partsDraw(cam); if (sc === cur.scene) { shadowFollow(); floraStep(U.fxCam.value); }
  var rot = Math.floor(performance.now() / 8) % 97;
  if (!post) { U.fxTM.value = 1; renderer.render(sc, cam); overlay(); U.fxOn.value = 0; return; }
  sizeRT(); U.fxTM.value = 0; renderer.setRenderTarget(post.rt); renderer.render(sc, cam); overlay();
  var i, M = post.mix.uniforms, tx = post.rt.texture, blm = tier < 2;
  if (blm) for (i = 0; i < 3; i++) { var B = post.b[i], w = B[0].width, h = B[0].height;
    if (!i) { post.bright.uniforms.t.value = tx; post.bright.uniforms.px.value.set(1 / PW, 1 / PH); pass(post.bright, B[0]); } else { post.blur.uniforms.t.value = post.b[i - 1][0].texture; post.blur.uniforms.px.value.set(0.5 / w, 0.5 / h); pass(post.blur, B[0]); }
    for (var n = 0; n < 2; n++) { post.blur.uniforms.t.value = B[n].texture; post.blur.uniforms.px.value.set(n ? 0 : 1 / w, n ? 1 / h : 0); pass(post.blur, B[1 - n]); } }
  // sun rays, only when the sun is in front of the camera
  var ray = 0; if (tier < 1 && U.fxOn.value && cur.sunC && cur.sunC.r > 0.3) { SF.copy(U.fxSun.value).multiplyScalar(10000).add(U.fxCam.value).project(cam); if (SF.z < 1 && Math.abs(SF.x) < 1.5 && Math.abs(SF.y) < 1.5) { ray = (cur.tod === "day" ? 0.7 : 1.0) * smooth((1.5 - Math.max(Math.abs(SF.x), Math.abs(SF.y))) / 0.5); post.rays.uniforms.t.value = tx; post.rays.uniforms.s.value.set(SF.x * 0.5 + 0.5, SF.y * 0.5 + 0.5); post.rays.uniforms.asp.value = PW / PH; pass(post.rays, post.ray); } }
  M.t.value = tx; M.b0.value = post.b[0][0].texture; M.b1.value = post.b[1][0].texture; M.b2.value = post.b[2][0].texture; M.r.value = post.ray.texture; M.ray.value = ray; M.exp_.value = U.fxOn.value ? cur.exp || 1 : 1; M.tm.value = rot; M.spd.value = look.speed; M.hurt.value = look.hurt; M.nite.value = cur.night ? 1 : 0;
  pass(post.mix, null); U.fxOn.value = 0;
}
// a second small view (the bomb bay camera) straight to the screen
function renderInset(sc, cam) { sync(sc, cam); partsDraw(cam); U.fxTM.value = 1; var a = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.render(sc, cam); renderer.shadowMap.autoUpdate = a; U.fxOn.value = 0; }
// once a frame, with the real time since the last one: keeps the game smooth by easing the picture quality down when it has to
var avg = 0.016, hold = 3, bad = 0, PR0 = renderer.getPixelRatio();
// the simple picture draws at the full sharpness of the screen, and gives some of it up only on a phone that cannot keep pace
function perfLite(real) {
  if (real > 0.25 || document.hidden) return; avg += (real - avg) * 0.04; hold -= real; if (hold > 0 || avg < 1 / 38) return;
  var r = renderer.getPixelRatio(), n = Math.max(Math.min(1, PR0), r - 0.35); hold = 2.5; if (n < r) { renderer.setPixelRatio(n); ratioU.value = n; }
}
function perf(real) {
  if (!post) return perfLite(real);
  if (real > 0.25 || document.hidden) return; avg += (real - avg) * 0.04; hold -= real; if (hold > 0) return;
  if (avg > 1 / 38) { bad++; hold = 2.5; if (rs > 0.62) rs = Math.max(0.6, rs - 0.14); else if (tier < 2) tier++; else if (cur.shadowOff !== 1) { cur.shadowOff = 1; renderer.shadowMap.autoUpdate = true; if (cur.sun) cur.sun.castShadow = false; } }
  else if (avg < 1 / 57 && rs < 1 && bad < 3) { rs = Math.min(1, rs + 0.07); hold = 5; }
}
function step(dt, cam) {
  U.fxT.value += dt; weatherStep(dt, cam); if (cur.lightT > 0 && cur.light) { cur.lightT -= dt; cur.light.intensity = Math.max(0, cur.lightK * cur.lightT / 0.5); }
  look.hurt = Math.max(0, look.hurt - dt * 0.9); if (cur.shadowOff && cur.sun) cur.sun.castShadow = false;
}

// a soft dark patch under people and aircraft on the ground, for the simple picture, which has no real shadows
var BLOB = null;
function blob(o, w, l, y) {
  if (HI) return; if (!BLOB) { var c = document.createElement("canvas"); c.width = c.height = 64; var x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(8,10,14,.62)"); g.addColorStop(0.45, "rgba(8,10,14,.42)"); g.addColorStop(1, "rgba(8,10,14,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    BLOB = { m: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), g: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2) }; }
  var m = new THREE.Mesh(BLOB.g, BLOB.m); m.scale.set(w, 1, l); m.position.y = y; m.renderOrder = 2; o.add(m);
}

return { nat: NAT, blob: blob, wTex: wTex, geoJoin: geoJoin, kit: kit, TOD: TOD, THEMES: THEMES, cur: cur, look: look, setupSky: setupSky, clouds: clouds, cloudsFollow: cloudsFollow, partsReset: partsReset, puff: puff, partsStep: partsStep, parts: PARTS, explode: explode, flak: flak, smokeMat: smokeMat, boomLight: boomLight,
  H: H, meshH: meshH, groundCol: function (c, y, ny, x, z) { if (!TER) return c; var m = [0, 0, 0, 0]; groundCol(c, y, ny, x, z, m); if (m[0] > 0) { var k = Math.min(1, m[0]) * 0.9; c.setRGB(c.r + (0.78 - c.r) * k, c.g + (0.82 - c.g) * k, c.b + (0.88 - c.b) * k); } return c; }, vnoise: vnoise, riverX: riverX, wireX: function (z) { return riverX(z) - 330 + Math.sin(z * 0.0021 - 330) * 60; }, buildTerrain: buildTerrain, terrainUpdate: terrainUpdate, clear: function () { TER = null; PM = null; FLO = null; cur.focus = null; cur.hold = false; }, seed: function (s) { SEED = s; }, get ter() { return TER; },
  countryside: countryside, sea: sea, groundMat: groundMat, treeGeo: treeGeo, treeMat: treeMat, setShadow: setShadow, adopt: adopt, focus: function (p, r) { cur.focus = p; if (r && r !== cur.shadowR) setShadow(r); }, render: render, renderInset: renderInset, set over(f) { api.over = f; }, step: step, perf: perf, info: function () { return { post: !!post, rs: rs, tier: tier, avg: avg }; } };
};
})();
