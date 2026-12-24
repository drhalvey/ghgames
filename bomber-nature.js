/* Nature for the two 1962 bomber games: pictures baked once on the graphics
   card at start-up (ground detail, waves, lit smoke and cloud puffs), trees,
   bushes, grass and boulders. bomber-world.js owns the scene and calls this.
   Own art only, everything is drawn or grown by code. Needs three.js r128. */
(function () {
"use strict";
window.BomberNature = function (C) {
var THREE = window.THREE, renderer = C.renderer, HI = C.HI, U = C.U, AIR = C.AIR, TAU = Math.PI * 2;
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

/* ================= baking on the graphics card ================= */
var bkCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), bkSc = new THREE.Scene(), bkQ = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); bkQ.frustumCulled = false; bkSc.add(bkQ);
var CC = new THREE.Color();
function target(w, h, o) { o = o || {}; var t = new THREE.WebGLRenderTarget(w, h, { type: o.half && HI ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, magFilter: THREE.LinearFilter, minFilter: o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter, generateMipmaps: o.mip !== false, depthBuffer: !!o.depth });
  t.texture.wrapS = t.texture.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.texture.anisotropy = o.aniso || (HI ? 8 : 2); return t; }
function withTarget(t, fn) { var a = renderer.getRenderTarget(), al = renderer.getClearAlpha(), ac = renderer.autoClear, sh = renderer.shadowMap.autoUpdate; renderer.getClearColor(CC); renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0); renderer.setRenderTarget(t); renderer.autoClear = false; renderer.clear(); fn(); renderer.setRenderTarget(a); renderer.autoClear = ac; renderer.setClearColor(CC, al); renderer.shadowMap.autoUpdate = sh; }
function bake(w, h, fs, un, o) {
  var t = target(w, h, o), m = new THREE.ShaderMaterial({ uniforms: un || {}, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: "varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }", fragmentShader: "varying vec2 v;\n" + GN + fs });
  withTarget(t, function () { bkQ.material = m; renderer.render(bkSc, bkCam); }); m.dispose(); return t.texture;
}
// noises that repeat every p cells
var GN = ["float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
  "vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }",
  "float vn(vec2 x,float p){ vec2 i=floor(x),f=fract(x); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(mod(i,p)),h1(mod(i+vec2(1,0),p)),f.x),mix(h1(mod(i+vec2(0,1),p)),h1(mod(i+1.,p)),f.x),f.y); }",
  "float fb(vec2 u,float p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(u*p,p); a*=.5; p*=2.; } return s/.97; }",
  "vec3 vor(vec2 u,float p){ vec2 x=u*p,i=floor(x),f=x-i; float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec2 g=vec2(z,y),c=mod(i+g,p); vec2 r=g+h2(c)*.9+.05-f; float d=dot(r,r); if(d<a){b=a;a=d;id=h1(c+7.);} else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b)-sqrt(a),id); }\n"].join("\n");

// ground: height of grass, rock, scree and snow in the four channels
var DETF = [
  "float blades(vec2 u,float p){ vec2 x=u*p,i=floor(x),f=x-i; float s=0.; for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec2 g=vec2(z,y),c=mod(i+g,p); vec2 r=h2(c); float a=(r.x-.5)*2.4+1.57; vec2 d=vec2(cos(a),sin(a)),q=f-g-r; float t=clamp(dot(q,d),-.75,.75); float w=length(q-d*t); s=max(s,smoothstep(.17,.02,w)*(.45+.55*h1(c+3.))*(.6+.4*t)); } return s; }",
  "uniform float uMid; void main(){ vec2 u=v;",
  " float cl=fb(u,8.), g; if(uMid>.5){ vec3 k1=vor(u+(vec2(cl,fb(u+.3,8.))-.5)*.04,26.),k2=vor(u+.3,58.); g=max(sqrt(max(0.,1.-k1.x*k1.x*2.))*(.35+.65*k1.z),sqrt(max(0.,1.-k2.x*k2.x*2.))*(.3+.5*k2.z))*.55+fb(u+.7,24.)*.40+.02; } else g=max(blades(u,38.),max(blades(u.yx+.37,54.)*.85,blades(u+.71,30.)*.9)); float gr=g*.55+cl*.62+(fb(u+.3,32.)-.5)*(uMid>.5?.7:.35)-.12;",
  " vec2 wp=u+(vec2(fb(u+.2,6.),fb(u+.6,6.))-.5)*.09; vec3 c1=vor(wp,5.),c2=vor(wp+.4,13.); float rf=0.,a=.5,p=6.; for(int i=0;i<5;i++){ rf+=a*(1.-abs(vn((wp+.13)*p,p)*2.-1.)); a*=.5; p*=2.; }",
  " float rk=(c1.z*.3+c2.z*.22+rf*.55)*smoothstep(0.,.10,c1.y)*(.72+.28*smoothstep(0.,.12,c2.y))+.04;",
  " vec3 s1=vor(u+(cl-.5)*.02,17.),s2=vor(u+.5,41.); float a1=sqrt(max(0.,1.-s1.x*s1.x*2.2))*(.45+.55*s1.z)*step(.35,s1.z), a2=sqrt(max(0.,1.-s2.x*s2.x*2.4))*(.35+.4*s2.z); float sc=max(a1,a2)*.95+.05;",
  " float rp=sin((u.x*9.+fb(u,4.)*2.4+u.y*2.)*6.2832); float sn=.5+.16*rp*smoothstep(.35,.7,fb(u+.8,3.))+.42*(fb(u+.45,5.)-.5)+.16*(fb(u.yx,40.)-.5);",
  " gl_FragColor=clamp(vec4(gr,rk,sc,sn),0.,1.); }"].join("\n");
var DU = function (m) { return { uMid: { value: m } }; }, detail = bake(HI ? 1024 : 512, HI ? 1024 : 512, DETF, DU(1), { aniso: HI ? 16 : 4 }), detail2 = detail, slopeA = detail, slopeB = detail, slopeC = detail, slopeD = detail;   // detail: seen from the air. detail2: blades and grit seen from close by
if (HI) (function () { // and which way each of those four surfaces leans at every point, for the light to catch
  var k = function (c) { return "uniform sampler2D t; void main(){ vec2 e=vec2(1./1024.,0.); vec4 a=texture2D(t,v+e.xy)-texture2D(t,v-e.xy),b=texture2D(t,v+e.yx)-texture2D(t,v-e.yx); gl_FragColor=clamp(vec4(" + c + ")*2.+.5,0.,1.); }"; };
  detail2 = bake(1024, 1024, DETF, DU(0), { aniso: 16 });
  [1, 0].forEach(function (m) { var src = bake(1024, 1024, DETF, DU(m), { half: true, mip: false }), A = bake(1024, 1024, k("a.r,b.r,a.g,b.g"), { t: { value: src } }, { aniso: 8 }), B = bake(1024, 1024, k("a.b,b.b,a.a*1.6,b.a*1.6"), { t: { value: src } }, { aniso: 8 }); src.dispose(); if (m) { slopeA = A; slopeB = B; } else { slopeC = A; slopeD = B; } }); })();

// waves: slope x, slope z, height, whitecap
var wave = bake(HI ? 512 : 256, HI ? 512 : 256, "void main(){ vec2 s=vec2(0.); float h=0.,t=0.; for(int i=0;i<44;i++){ float k=float(i); vec2 r=h2(vec2(k,3.)); float m=2.+pow(r.x,1.7)*34.; float a=.62+(r.y-.5)*2.3+(h1(vec2(k,9.))-.5)*.5; vec2 q=floor(vec2(cos(a),sin(a))*m+.5); m=max(length(q),1.); float A=pow(m,-1.05); float ph=6.2832*(dot(q,v)+h1(vec2(k,1.))); h+=A*sin(ph); s+=q*A*cos(ph); t+=A*A*m*m; } s/=sqrt(t*.5); gl_FragColor=vec4(clamp(s*.16+.5,0.,1.),clamp(h*.28+.5,0.,1.),clamp(.5+.25*(s.x+s.y),0.,1.)); }", {}, { half: true });

// a random picture that the graphics card can read as solid (3D) noise
var rndT = (function () { var N = 256, d = new Uint8Array(N * N * 4), r = new Uint8Array(N * N), s = 12345, i, x, y; for (i = 0; i < N * N; i++) { s = (Math.imul(s, 1103515245) + 12345) | 0; r[i] = (s >>> 16) & 255; }
  for (y = 0; y < N; y++) for (x = 0; x < N; x++) { i = (y * N + x) * 4; d[i] = r[y * N + x]; d[(((y + 17) & 255) * N + ((x + 37) & 255)) * 4 + 1] = r[y * N + x]; d[i + 2] = d[i + 3] = 255; }
  var t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();

// four billowing puffs, each lit from six sides, so smoke and cloud can be lit from anywhere: A = right, top, front, thickness. B = left, below, behind, heat
function puffBake(second) {
  return bake(HI ? 512 : 192, HI ? 512 : 192, ["uniform sampler2D t; uniform float sB;",
    "float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); vec2 u=i.xy+vec2(37.,17.)*i.z+f.xy; vec2 r=texture2D(t,(u+.5)/256.).yx; return mix(r.x,r.y,f.z); }",
    "float sd; float den(vec3 p,bool fine){ float r=length(p*vec3(1.,1.08,1.)); if(r>1.) return 0.; vec3 q=p*2.1+sd*13.7; const mat3 R=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64); float b=abs(n3(q)*2.-1.)*.55; q=R*q*2.13+5.; b+=abs(n3(q)*2.-1.)*.29; if(fine){ q=R*q*2.07; b+=abs(n3(q)*2.-1.)*.16; q=R*q*2.1; b+=(n3(q)-.5)*.12; } else b+=.06; return clamp(((1.-r)*1.5+(b-.46)*1.25-.22)*3.4,0.,1.); }",
    "float lit(vec3 p,vec3 d){ float s=0.,k=.10; for(int i=0;i<4;i++){ p+=d*k; s+=den(p,false)*k; k*=1.5; } return exp(-s*4.2)*.8+exp(-s*1.1)*.2; }",
    "void main(){ vec2 c=floor(v*2.),u=fract(v*2.)*2.-1.; sd=c.x+c.y*2.+1.; float T=1.,ht=0.; vec3 L=vec3(0.); float z=1.; float zz=1.-dot(u,u); if(zz<=0.){ gl_FragColor=vec4(0.); return; } float hz=sqrt(zz),st=2.*hz/20.;",
    " for(int i=0;i<20;i++){ vec3 p=vec3(u,hz-st*(float(i)+.5)); float d=den(p,true); if(d>.004){ float a=1.-exp(-d*st*9.); vec3 l=sB>.5?vec3(lit(p,vec3(-1,0,0)),lit(p,vec3(0,-1,0)),lit(p,vec3(0,0,-1))):vec3(lit(p,vec3(1,0,0)),lit(p,vec3(0,1,0)),lit(p,vec3(0,0,1))); L+=l*a*T; ht+=a*T*n3(p*3.1+sd*4.); T*=1.-a; if(T<.02) break; } }",
    " float A=1.-T; A*=smoothstep(0.,.12,zz); gl_FragColor=vec4(L/max(1.-T,.02),sB>.5?ht/max(1.-T,.02):A); }"].join("\n"), { t: { value: rndT }, sB: { value: second ? 1 : 0 } }, { clamp: true, aniso: 1 });
}
var puffA = puffBake(false), puffB = puffBake(true);
U.fxDet = { value: detail }; U.fxSA = { value: slopeA }; U.fxSB = { value: slopeB }; U.fxD2 = { value: detail2 }; U.fxSC = { value: slopeC }; U.fxSD = { value: slopeD }; U.fxWave = { value: wave }; U.fxPA = { value: puffA }; U.fxPB = { value: puffB };
// how a puff at p (-1..1) turned by angle (c, s) is lit: x = light, y = thickness, z = heat pattern
var PUFF_GLSL = ["uniform sampler2D fxPA,fxPB;",
  "vec4 puffLit(vec2 u,float sd,float c,float s,vec3 sv,out vec3 amb){ vec2 q=vec2(c*u.x+s*u.y,-s*u.x+c*u.y); vec2 cell=vec2(mod(sd*4.,2.)<1.?0.:.5,sd<.5?0.:.5); vec2 uv=cell+clamp(q*.25+.25,.004,.496); vec4 A=texture2D(fxPA,uv),B=texture2D(fxPB,uv);",
  " vec3 l=vec3(c*sv.x+s*sv.y,-s*sv.x+c*sv.y,sv.z); vec3 w=l*l; float k=dot(w,vec3(l.x>0.?A.r:B.r,l.y>0.?A.g:B.g,l.z>0.?A.b:B.b)); vec2 up=vec2(s,c); float t=(up.x>0.?A.r:B.r)*up.x*up.x+(up.y>0.?A.g:B.g)*up.y*up.y, b=(up.x>0.?B.r:A.r)*up.x*up.x+(up.y>0.?B.g:A.g)*up.y*up.y; amb=vec3(t,b,A.b); return vec4(k,A.a,B.a,B.b); }\n"].join("\n");

/* ================= pictures for leaves, needles and grass ================= */
function leafAtlas() { // brightness and shape only, the colour comes from each plant
  var S = HI ? 1024 : 512, c = document.createElement("canvas"), x, q = S / 2, i, j, k; c.width = c.height = S; x = c.getContext("2d"); x.lineCap = "round"; x.scale(q / 512, q / 512);
  function R(a, b) { return a + (b - a) * Math.random(); } function g(v) { v = clamp(Math.round(v), 0, 255); return "rgb(" + v + "," + v + "," + v + ")"; }
  function clip(cx, cy, f) { x.save(); x.beginPath(); x.rect(cx + 3, cy + 3, 506, 506); x.clip(); x.translate(cx, cy); f(); x.restore(); }
  // a fir branch from above: base at the bottom, tip at the top
  clip(0, 0, function () { var tw = [[256, 508, 256, 22, 1]]; for (i = 0; i < 17; i++) { var y = 470 - i * 25, L = (1 - Math.pow(i / 18, 1.4)) * 215 + 24; for (j = -1; j <= 1; j += 2) tw.push([256, y, 256 + j * L * R(0.85, 1.05), y - L * R(0.5, 0.72), 0]); }
    tw.forEach(function (t) { var dx = t[2] - t[0], dy = t[3] - t[1], l = Math.hypot(dx, dy), n = Math.round(l / 2.6), a = Math.atan2(dy, dx); x.strokeStyle = g(60); x.lineWidth = t[4] ? 7 : 4; x.beginPath(); x.moveTo(t[0], t[1]); x.lineTo(t[2], t[3]); x.stroke();
      for (k = 0; k < n; k++) { var u = k / n, px = t[0] + dx * u, py = t[1] + dy * u; for (j = -1; j <= 1; j++) { var b = a + j * R(0.45, 1.0), m = R(20, 31) * (1 - u * 0.35); x.strokeStyle = g(105 + 105 * u + R(-34, 34)); x.lineWidth = R(3.6, 5.6); x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(b) * m, py + Math.sin(b) * m); x.stroke(); } } }); });
  // a spray of leaves
  clip(512, 0, function () { x.strokeStyle = g(70); for (i = 0; i < 16; i++) { var a = R(0, TAU), r = R(120, 215); x.lineWidth = R(2, 5); x.beginPath(); x.moveTo(256, 256); x.quadraticCurveTo(256 + Math.cos(a + 0.4) * r * 0.5, 256 + Math.sin(a + 0.4) * r * 0.5, 256 + Math.cos(a) * r, 256 + Math.sin(a) * r); x.stroke(); }
    for (i = 0; i < 620; i++) { var a2 = R(0, TAU), rr = Math.sqrt(Math.random()) * (190 + 45 * Math.sin(a2 * 5 + 1)), px = 256 + Math.cos(a2) * rr, py = 256 + Math.sin(a2) * rr; x.fillStyle = g(110 + i * 0.16 + R(-38, 38)); x.save(); x.translate(px, py); x.rotate(R(0, TAU)); x.beginPath(); x.ellipse(0, 0, R(10, 17), R(5, 9), 0, 0, TAU); x.fill(); x.restore(); } });
  // a tuft of grass: a few clumps of blades, tall and short
  clip(0, 512, function () { for (i = 0; i < 132; i++) { var cl = i % 7, cb = [90, 420, 170, 345, 215, 300, 256][cl], ch = [150, 190, 300, 250, 400, 330, 470][cl], bx = cb + R(-34, 34), d = R(-0.8, 0.8) + (cb - 256) / 230, h = ch * R(0.45, 1), w = R(6, 12), tx = clamp(bx + d * h * 0.5, 8, 500), ty = 508 - h, l = 100 + i * 0.45 + R(-40, 45); var gr = x.createLinearGradient(0, 510, 0, ty); gr.addColorStop(0, g(l * 0.5)); gr.addColorStop(1, g(l * 1.2)); x.fillStyle = gr; x.beginPath(); x.moveTo(bx - w / 2, 512); x.quadraticCurveTo(bx + d * h * 0.06 - w / 2, 508 - h * 0.6, tx, ty); x.quadraticCurveTo(bx + d * h * 0.08 + w / 2, 508 - h * 0.58, bx + w / 2, 512); x.fill(); } });
  // a low woody shrub, heather and juniper
  clip(512, 512, function () { for (i = 0; i < 46; i++) { var a = R(-1.25, 1.25), L = R(230, 440) * (1 - Math.abs(a) * 0.22), px = 256 + R(-34, 34), py = 510; x.strokeStyle = g(62); x.lineWidth = 4; x.beginPath(); x.moveTo(px, py); var ex = px + Math.sin(a) * L, ey = py - Math.cos(a) * L; x.lineTo(ex, ey); x.stroke();
      for (k = 0; k < 34; k++) { var u = R(0.25, 1), qx = px + (ex - px) * u + R(-26, 26), qy = py + (ey - py) * u + R(-22, 22); x.fillStyle = g(70 + 110 * (1 - qy / 512) + i * 0.8 + R(-30, 30)); x.beginPath(); x.ellipse(qx, qy, R(6, 13), R(4, 8), R(0, 3), 0, TAU); x.fill(); } } });
  var t = new THREE.CanvasTexture(c); t.premultiplyAlpha = true; t.anisotropy = HI ? 4 : 1; return t;
}
var leafT = leafAtlas();
var SEEDR = 77; function sr() { SEEDR = (Math.imul(SEEDR, 1103515245) + 12345) | 0; return ((SEEDR >>> 8) & 0xffff) / 65536; } function sR(a, b) { return a + (b - a) * sr(); }

/* ---- growing the plants: position, normal, uv and aA (shade, bark, sway) ---- */
function Grow() { var P = [], N = [], T = [], A = [];
  return { P: P, N: N, T: T, A: A,
    quad: function (p, n, uv, a) { [0, 1, 2, 0, 2, 3].forEach(function (i) { P.push(p[i][0], p[i][1], p[i][2]); N.push(n[i][0], n[i][1], n[i][2]); T.push(uv[i][0], uv[i][1]); A.push(a[i], 0, p[i][1]); }); },
    tube: function (x0, y0, z0, r0, x1, y1, z1, r1, seg) { for (var i = 0; i < seg; i++) { var a = i / seg * TAU, b = (i + 1) / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      var q = [[x0 + ca * r0, y0, z0 + sa * r0, ca, sa], [x1 + ca * r1, y1, z1 + sa * r1, ca, sa], [x1 + cb * r1, y1, z1 + sb * r1, cb, sb], [x0 + cb * r0, y0, z0 + sb * r0, cb, sb]]; [0, 1, 2, 0, 2, 3].forEach(function (k) { var o = q[k]; P.push(o[0], o[1], o[2]); N.push(o[3], 0, o[4]); T.push(0, 0); A.push(0.8, 1, o[1]); }); } },
    geo: function () { var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(T, 2)); g.setAttribute("aA", new THREE.Float32BufferAttribute(A, 3)); return g; } }; }
function nrm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function spruce(H, R0, lev, bare, droop) { // whorls of drooping branches, each one a little roof of needles
  var G = Grow(); G.tube(0, -1.5, 0, H * 0.010 + 0.06, 0, H * 0.96, 0, 0.05, HI ? 6 : 4);
  for (var l = 0; l < lev; l++) { var u = l / (lev - 1), y = lerp(bare, H * 0.95, Math.pow(u, 0.92)), L = (R0 * Math.pow(1 - u, 0.82) + 0.55) * sR(0.86, 1.1), n = Math.max(3, Math.round(lerp(HI ? 7 : 5, 3, u))), a0 = sr() * TAU;
    for (var b = 0; b < n; b++) { var a = a0 + (b + sR(-0.22, 0.22)) / n * TAU, ca = Math.cos(a), sa = Math.sin(a), LL = L * sR(0.82, 1.12), dr = (droop + 0.25 * (1 - u)) * LL * sR(0.8, 1.2) - (u > 0.86 ? LL * 0.9 : 0), w = LL * 0.46, side = [-sa, 0, ca];
      y += sR(-0.5, 0.5) * H / lev * 0.7; var p0 = [ca * 0.1, y + LL * 0.12, sa * 0.1], p1 = [ca * LL, y - dr, sa * LL]; if (u > 0.96) { p1 = [ca * 0.35, y + 1.6, sa * 0.35]; }
      for (var s = -1; s <= 1; s += 2) { var dn = w * sR(0.6, 0.95), q = [p0, p1, [p1[0] + side[0] * w * s, p1[1] - dn, p1[2] + side[2] * w * s], [p0[0] + side[0] * w * s, p0[1] - dn, p0[2] + side[2] * w * s]];
        var nm = nrm([ca * 0.55 + side[0] * s * 0.5, 0.72, sa * 0.55 + side[2] * s * 0.5]), n0 = nrm([ca * 0.3 + side[0] * s * 0.6, 0.6, sa * 0.3 + side[2] * s * 0.6]), nt = nrm([ca, 0.55, sa]);
        G.quad(q, [n0, nt, nm, n0], [[0.25, 0.503], [0.25, 0.995], [0.25 + s * 0.247, 0.995], [0.25 + s * 0.247, 0.503]], [0.42, 1, 0.92, 0.5]); } } }
  return G.geo();
}
function broad(H, W, n, y0, sz, lobes) { // a trunk, boughs, and at the end of each bough its own ragged head of leaves
  var G = Grow(), cy = (H + y0) / 2, ry = (H - y0) / 2, i, B = []; G.tube(0, -1.5, 0, H * 0.012 + 0.07, sR(-0.3, 0.3), H * 0.62, 0, H * 0.007, HI ? 6 : 4);
  for (i = 0; i < lobes; i++) { var u = (i + 0.5) / lobes, a = i * 2.4 + sr(), y = lerp(y0 + ry * 0.35, H - ry * 0.32, u), r = W * 0.62 * Math.sqrt(Math.max(0.05, 1 - Math.pow((y - cy) / ry * 0.95, 2))) * sR(0.75, 1.1), q = W * sR(0.34, 0.52) * (1 - u * 0.25); B.push([Math.cos(a) * r, y, Math.sin(a) * r, q]); G.tube(0, y * 0.72, 0, H * 0.008, Math.cos(a) * r * 0.9, y, Math.sin(a) * r * 0.9, 0.04, 3); }
  for (i = 0; i < n; i++) { var b = B[i % lobes], t = sr() * TAU, v = sR(-0.75, 1), k = Math.sqrt(Math.max(0, 1 - v * v)), rr = sR(0.5, 1.08), o = nrm([Math.cos(t) * k, v, Math.sin(t) * k]), c = [b[0] + o[0] * b[3] * rr, b[1] + o[1] * b[3] * rr * 0.8, b[2] + o[2] * b[3] * rr], e = nrm([sR(-1, 1), sR(-1, 1), sR(-1, 1)]), f = nrm([o[0] + e[0], o[1] + e[1], o[2] + e[2]]), s1 = nrm([f[2] + 0.01, sR(-0.5, 0.5), -f[0]]), s2 = [f[1] * s1[2] - f[2] * s1[1], f[2] * s1[0] - f[0] * s1[2], f[0] * s1[1] - f[1] * s1[0]], z = sz * sR(0.7, 1.25), P = [], N = [], A = [], qs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    qs.forEach(function (q) { var p = [0, 1, 2].map(function (m) { return c[m] + (s1[m] * q[0] + s2[m] * q[1]) * z; }); P.push(p); N.push(nrm([p[0] - b[0] + p[0] * 0.35, (p[1] - b[1]) * 1.2 + (p[1] - cy) * 0.35 + b[3] * 0.2, p[2] - b[2] + p[2] * 0.35])); A.push(clamp(0.34 + 0.34 * (p[1] - b[1] + b[3]) / b[3] * 0.8 + 0.22 * (p[1] - y0) / (H - y0), 0.22, 1)); });
    G.quad(P, N, qs.map(function (q) { return [0.75 + q[0] * 0.245, 0.75 + q[1] * 0.245]; }), A); }
  return G.geo();
}
function cross(W, H, n, u0) { var G = Grow(); for (var i = 0; i < n; i++) { var a = i / n * Math.PI + 0.3, c = Math.cos(a) * W, s = Math.sin(a) * W, u = [0, 0.8, 0.3]; G.quad([[-c, -0.05, -s], [c, -0.05, s], [c, H, s], [-c, H, -s]], [nrm([-c * 0.3, 1, -s * 0.3]), nrm([c * 0.3, 1, s * 0.3]), nrm([c * 0.4, 1, s * 0.4]), nrm([-c * 0.4, 1, -s * 0.4])], [[u0, 0.003], [u0 + 0.494, 0.003], [u0 + 0.494, 0.497], [u0, 0.497]], [0.55, 0.55, 1, 1]); } return G.geo(); }
function bush() { var g = broad(2.5, 2, HI ? 22 : 12, 0.05, 0.8, 4); return g; }
// 0 spruce, 1 slim spruce, 2 oak or beech, 3 birch, 4 bush, 5 grass tuft, 6 heather, 7 bare snag
var KIND = [
  { g: spruce(24, 4.9, HI ? 15 : 9, 1.6, 0.34), w: 5.8, h: 25.4, near: 1 }, { g: spruce(23, 3.1, HI ? 14 : 8, 3.2, 0.5), w: 4.2, h: 24.4, near: 1 },
  { g: broad(15.5, 6.8, HI ? 108 : 42, 3, 1.75, 9), w: 9, h: 17.6, near: 1 }, { g: broad(18, 3.3, HI ? 84 : 32, 4, 1.15, 9), w: 5.6, h: 19, near: 1 },
  { g: bush(), w: 3.2, h: 3.8 }, { g: cross(0.55, 0.9, 2, 0.003), w: 0.62, h: 0.92 }, { g: cross(0.9, 0.95, 3, 0.503), w: 0.95, h: 1 }, { g: spruce(17, 1.5, 7, 6, 0.15), w: 2.6, h: 18.4, near: 1 }];

var PL = [ // light on leaves, shared by near and far plants
  "uniform vec3 fxSunC,fxHemS,fxHemG; uniform sampler2D uLeaf;",
  "vec3 leafLight(vec3 alb,vec3 n,vec3 d,vec3 w,float ao){ float cs=fxCloudSh(w.xz); float nl=dot(n,fxSun)*.72+.28; vec3 L=fxSunC*cs*max(nl,0.)*(.3+.7*ao)+mix(fxHemG,fxHemS,n.y*.5+.5)*(.25+.75*ao); L+=fxSunC*cs*pow(max(dot(d,fxSun),0.),6.)*.40*ao; return alb*(L+fxFlash*vec3(.25,.3,.4)); }",
  "vec3 plantCol(vec3 tint,float lum,float bark,float snow,float up){ vec3 c=mix(tint*(.18+1.5*lum),vec3(.27,.23,.19)*(.6+.8*lum),bark); return mix(c,vec3(.80,.84,.90),snow*smoothstep(.35,.75,up)*(1.-bark*.6)); }"].join("\n");
function plUni(o) { var u = { uLeaf: { value: leafT }, uNear: { value: new THREE.Vector2(0, 0) } }; for (var k in o) u[k] = o[k]; return u; }
var NEAR_VS = ["attribute vec4 iP,iQ; attribute vec3 iT,aA; uniform vec3 fxCam; uniform vec2 uNear; uniform float fxT; varying vec2 vU; varying vec3 vN,vW,vT,vA; varying float vS,vK;",
  "void main(){ float a=iQ.y,c=cos(a),s=sin(a); vec3 p=position*vec3(iQ.z,1.,iQ.z)*iP.w; p.x+=sin(fxT*1.3+iP.x)*aA.z*aA.z*.0009*iP.w; p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z); vec3 n=vec3(c*normal.x+s*normal.z,normal.y,-s*normal.x+c*normal.z);",
  " vW=iP.xyz+p; vN=n; vU=uv; vT=iT; vA=aA; vS=iQ.w; vK=(distance(fxCam.xz,iP.xz)-uNear.x)/uNear.y; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); if(vK>1.) gl_Position=vec4(2.,2.,2.,1.); }"].join("\n");
var DITHER = "float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }";
var CUT = HI ? "a=clamp((a-.42)/max(fwidth(a),.0001)+.5,0.,1.); if(a<.06) discard;" : "if(a<.42) discard; a=1.;";
function nearMat() { var m = C.airMat({ side: THREE.DoubleSide, uniforms: plUni(), vs: NEAR_VS, fs: PL + DITHER + ["varying vec2 vU; varying vec3 vN,vW,vT,vA; varying float vS,vK;",
    "void main(){ if(vK>ign(gl_FragCoord.xy)) discard; vec4 t=texture2D(uLeaf,vU); float a=t.a*(1.+.16*clamp(log2(max(length(dFdx(vU)),length(dFdy(vU)))*1024.),0.,4.)),lum=t.r/max(t.a,.08); if(vA.y>.5){ a=1.; lum=.5+.3*sin(vW.y*9.+sin(vW.y*3.)*2.); } " + CUT,
    " vec3 v=vW-fxCam; vec3 n=normalize(vN); vec3 c=plantCol(vT,lum,vA.y,vS,n.y+(lum-.5)*.5); c=leafLight(c,n,normalize(v),vW,vA.x); gl_FragColor=vec4(fxOut(c,v),a); }"].join("\n") });
  m.alphaToCoverage = HI; return m; }
function nearDepth() { return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uLeaf: { value: leafT }, fxCam: U.fxCam, fxT: U.fxT, uNear: null }, vertexShader: NEAR_VS, fragmentShader: "#include <packing>\nuniform sampler2D uLeaf; varying vec2 vU; varying vec3 vA; varying float vK; void main(){ if(vK>.6||(vA.y<.5&&texture2D(uLeaf,vU).a<.3)) discard; gl_FragColor=packDepthToRGBA(gl_FragCoord.z); }" }); }

/* ---- pictures of the plants for far away, taken from the same models ---- */
var CELL = HI ? 256 : 128, impA, impN;
(function () {
  var m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { uLeaf: { value: leafT }, uM: { value: 0 } },
    vertexShader: "attribute vec3 aA; varying vec2 vU; varying vec3 vN,vA; void main(){ vU=uv; vN=normal; vA=aA; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform sampler2D uLeaf; uniform float uM; varying vec2 vU; varying vec3 vN,vA; void main(){ vec4 t=texture2D(uLeaf,vU); float l=t.r/max(t.a,.08); if(vA.y>.5) l=.5; else if(t.a<.4) discard; gl_FragColor=uM>.5?vec4(normalize(vN)*.5+.5,1.):vec4(l,vA.x,vA.y,1.); }" });
  var sc = new THREE.Scene(), me = new THREE.Mesh(KIND[0].g, m), cam; me.frustumCulled = false; sc.add(me);
  [0, 1].forEach(function (k) { var t = target(CELL * 8, CELL, { clamp: true, depth: true, aniso: 1 }); m.uniforms.uM.value = k; t.scissorTest = true;
    withTarget(t, function () { KIND.forEach(function (q, i) { var x = i * CELL, y = 0; t.viewport.set(x + 1, y + 1, CELL - 2, CELL - 2); t.scissor.set(x, y, CELL, CELL); renderer.setRenderTarget(t); me.geometry = q.g; cam = new THREE.OrthographicCamera(-q.w, q.w, q.h, 0, -40, 40); cam.position.set(0, 0, 0); renderer.render(sc, cam); }); });
    if (k) impN = t.texture; else impA = t.texture; });
})();
var boxes = KIND.map(function (k) { return new THREE.Vector2(k.w, k.h); });
var QUAD = new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]);
function farMat(ring, mask) { // cards that always face the camera
  var un = plUni({ uA: { value: impA }, uN: { value: impN }, uBox: { value: boxes }, uRing: { value: ring || 0 } }); if (mask) { un.uMask = mask.tex; un.uMR = mask.rect; }
  var m = C.airMat({ uniforms: un, vs: (mask ? "#define MASK\n" : "") + ["attribute vec4 iP,iQ; attribute vec3 iT; uniform vec3 fxCam; uniform vec2 uNear,uBox[8]; uniform float uRing,fxT; varying vec2 vU; varying vec3 vW,vT,vX,vZ; varying float vS,vK,vG;", "#ifdef MASK", "uniform sampler2D uMask; uniform vec4 uMR;", "#endif",
      "void main(){ vec3 b=(modelMatrix*vec4(iP.xyz,1.)).xyz; vec3 f=fxCam-b; float d=length(f.xz); f=normalize(vec3(f.x,0.,f.z)); int k=int(iQ.x+.5); vec2 bx=k==0?uBox[0]:k==1?uBox[1]:k==2?uBox[2]:k==3?uBox[3]:k==4?uBox[4]:k==5?uBox[5]:k==6?uBox[6]:uBox[7];",
      " float sz=iP.w; if(uRing>0.) sz*=smoothstep(uRing,uRing*.72,d);", "#ifdef MASK", " vec2 mu=(b.xz-uMR.xy)/uMR.zw; if(mu.x>0.&&mu.y>0.&&mu.x<1.&&mu.y<1.&&texture2D(uMask,mu).r>.02) sz=0.;", "#endif",
      " vec3 r=vec3(f.z,0.,-f.x); float fl=iQ.y>3.14?-1.:1.; vX=r*fl; vZ=f; float tl=clamp((fxCam.y-b.y)/max(d,1.),0.,1.2)*(uRing>0.?1.:.55); vec3 up=normalize(vec3(0.,1.,0.)-f*tl);",
      " vW=b+r*position.x*bx.x*iQ.z*sz+up*(position.y*bx.y*sz-.04*sz*step(4.5,iQ.x)); if(uRing>0.) vW.x+=sin(fxT*2.1+b.x*.4+b.z*.3)*position.y*.09*sz;",
      " vU=vec2((floor(iQ.x+.5)+fl*position.x*.492+.5)/8.,position.y*.988+.006); vT=iT; vS=iQ.w; vG=position.y; vK=uNear.y>0.?(d-uNear.x)/uNear.y:2.; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); if(vK<0.||sz<.01) gl_Position=vec4(2.,2.,2.,1.); }"].join("\n"),
    fs: PL + DITHER + ["uniform sampler2D uA,uN; uniform float uRing; varying vec2 vU; varying vec3 vW,vT,vX,vZ; varying float vS,vK,vG;",
      "void main(){ if(vK<ign(gl_FragCoord.xy)) discard; vec4 t=texture2D(uA,vU); float a=t.a*(1.+(uRing>0.?.20:.10)*clamp(log2(max(length(dFdx(vU*vec2(8.,1.))),length(dFdy(vU*vec2(8.,1.))))*" + CELL + ".),0.,4.)); if(uRing>0.) a*=smoothstep(-.02,.30,vG+t.r*.12); " + CUT,
      " float q=max(t.a,.05); vec4 N=texture2D(uN,vU); vec3 n=N.rgb/max(N.a,.05)*2.-1.; n=normalize(vX*n.x+vec3(0.,1.,0.)*n.y+vZ*n.z); float ao=t.g/q; if(uRing>0.){ n=normalize(n*.35+vec3(0.,1.,0.)); ao=.80+.25*vG; }",
      " vec3 v=vW-fxCam; vec3 c=plantCol(vT,t.r/q,t.b/q,vS,n.y+(t.r/q-.5)*.5); c=leafLight(c,n,normalize(v),vW,ao); gl_FragColor=vec4(fxOut(c,v),a); }"].join("\n") });
  m.alphaToCoverage = HI; return m;
}
function flora(N, mat) { // up to N plants as cards. data: x,y,z,scale | kind,turn,width,snow | tint
  var g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(QUAD, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  var p = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), q = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), t = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  g.setAttribute("iP", p); g.setAttribute("iQ", q); g.setAttribute("iT", t); g.instanceCount = 0; var m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.userData = { n: 0, N: N, p: p, q: q, t: t, noShadow: true }; return m;
}
function put(m, i, x, y, z, s, kind, turn, wide, snow, r, g, b) { var u = m.userData, P = u.p.array, Q = u.q.array, T = u.t.array, k = i * 4; P[k] = x; P[k + 1] = y; P[k + 2] = z; P[k + 3] = s; Q[k] = kind; Q[k + 1] = turn; Q[k + 2] = wide; Q[k + 3] = snow; k = i * 3; T[k] = r; T[k + 1] = g; T[k + 2] = b; }
function done(m, n) { var u = m.userData; u.n = n; m.geometry.instanceCount = n; u.p.needsUpdate = u.q.needsUpdate = u.t.needsUpdate = true; }

/* ---- the trees close to the camera, as real models ---- */
var NMAT = null, NDEP = null;
function nearTrees(sc, R, caps) {
  if (!NMAT) { NMAT = nearMat(); NDEP = nearDepth(); } NMAT.uniforms.uNear.value.set(R, R * 0.16); NDEP.uniforms.uNear = NMAT.uniforms.uNear;
  var ms = KIND.map(function (k, i) { if (!k.near) return null; var g = new THREE.InstancedBufferGeometry(), N = caps[i] || 40; ["position", "normal", "uv", "aA"].forEach(function (a) { g.setAttribute(a, k.g.attributes[a]); });
    var p = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), q = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), t = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); g.setAttribute("iP", p); g.setAttribute("iQ", q); g.setAttribute("iT", t); g.instanceCount = 0;
    var m = new THREE.Mesh(g, NMAT); m.customDepthMaterial = NDEP; m.castShadow = HI; m.frustumCulled = false; m.userData = { n: 0, N: N, p: p, q: q, t: t }; sc.add(m); return m; });
  var last = new THREE.Vector3(1e9, 0, 0), Rm = R * 1.16 + 45;
  // lists: [{m: flora mesh, x, z: its position}]
  return { near: NMAT.uniforms.uNear.value, update: function (cam, lists, force) { if (!force && Math.abs(cam.x - last.x) + Math.abs(cam.z - last.z) < 40) return; last.copy(cam); var i, k, n = KIND.map(function () { return 0; });
    for (k = 0; k < lists.length; k++) { var L = lists[k], u = L.m.userData, P = u.p.array, Q = u.q.array, T = u.t.array; if (L.r && (Math.abs(L.x - cam.x) > L.r + Rm || Math.abs(L.z - cam.z) > L.r + Rm)) continue;
      for (i = 0; i < u.n; i++) { var dx = P[i * 4] + L.x - cam.x, dz = P[i * 4 + 2] + L.z - cam.z; if (dx * dx + dz * dz > Rm * Rm) continue; var kd = Q[i * 4], m = ms[kd]; if (!m || n[kd] >= m.userData.N) continue;
        put(m, n[kd]++, P[i * 4] + L.x, P[i * 4 + 1], P[i * 4 + 2] + L.z, P[i * 4 + 3], kd, Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3], T[i * 3], T[i * 3 + 1], T[i * 3 + 2]); } }
    for (k = 0; k < ms.length; k++) if (ms[k]) { ms[k].visible = n[k] > 0; if (n[k]) done(ms[k], n[k]); } } };
}

/* ---- grass, heather and stones round the camera, in a ring that is refilled as it moves ---- */
function ring(sc, R, cell, per, fill, mask) { // fill(rand, x, z, set) places one plant: set(y, scale, kind, wide, snow, r, g, b)
  var n = Math.ceil(R * 2 / cell) + 1, N = n * n * per, m = flora(N, farMat(R, mask)), at = [], ci = null, cj = null, rs = 1; sc.add(m); m.renderOrder = 0; m.userData.n = N; m.geometry.instanceCount = N;
  function rr() { rs = (Math.imul(rs, 1103515245) + 12345) | 0; return ((rs >>> 8) & 0xffff) / 65536; }
  var K = 0, X = 0, Z = 0; function set(y, s, kind, wide, snow, r, g, b) { put(m, K, X, y, Z, s, kind, rr() * TAU, wide, snow, r, g, b); }
  return { mesh: m, update: function (cam) { var i = Math.round(cam.x / cell), j = Math.round(cam.z / cell); if (i === ci && j === cj) return; ci = i; cj = j; var h = (n - 1) >> 1, any = false;
    for (var a = i - h; a < i - h + n; a++) for (var b = j - h; b < j - h + n; b++) { var s = (((a % n) + n) % n) * n + (((b % n) + n) % n), id = a * 65537 + b; if (at[s] === id) continue; at[s] = id; any = true; rs = (Math.imul(a, 7349) + Math.imul(b, 19311) + 77) | 0; rr();
      for (var k = 0; k < per; k++) { K = s * per + k; X = (a + rr() - 0.5) * cell; Z = (b + rr() - 0.5) * cell; m.userData.p.array[K * 4 + 3] = 0; fill(rr, X, Z, set); } }
    if (any) done(m, N); } };
}

/* ---- boulders ---- */
function boulder() { var g = new THREE.IcosahedronGeometry(1, HI ? 3 : 1), p = g.attributes.position, v = new THREE.Vector3(), cuts = [], i, k; for (i = 0; i < 11; i++) { cuts.push([new THREE.Vector3(sR(-1, 1), sR(-0.6, 1), sR(-1, 1)).normalize(), sR(0.55, 0.86)]); }
  for (i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (k = 0; k < cuts.length; k++) { var d = v.dot(cuts[k][0]) - cuts[k][1]; if (d > 0) v.addScaledVector(cuts[k][0], -d); } var w = 1 + 0.035 * Math.sin(v.x * 9 + v.y * 5) * Math.sin(v.z * 8 + 1); p.setXYZ(i, v.x * 1.35 * w, v.y * 0.85 * w, v.z * w); }
  g.computeVertexNormals(); return g; }

return { R: renderer, bake: bake, target: target, withTarget: withTarget, PUFF: PUFF_GLSL, KIND: KIND, farMat: farMat, flora: flora, put: put, done: done, nearTrees: nearTrees, ring: ring, boulder: boulder, spruceGeo: function () { return KIND[0].g; }, impA: impA, leafT: leafT, puffA: puffA, detail: detail };
};
})();
