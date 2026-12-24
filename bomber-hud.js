/* Shared pieces of the display for the two 1962 bomber games: stencil-style icons
   in place of emoji, and the drawing of the radar tubes at the crew stations.
   The look of the panels, buttons and screens is in bomber-hud.css. */
(function () {
"use strict";
var TAU = Math.PI * 2, H = {};
function s(d, extra) { return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (d ? '<path d="' + d + '"/>' : "") + (extra || "") + "</svg>"; }
function f(d, extra) { return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path fill-rule="evenodd" d="' + d + '"/>' + (extra || "") + "</svg>"; }
var ROCKET = "M12 1.5c2.2 2.4 2.8 5 2.8 8v6l3.2 3v2.6l-4.4-1.5L12 22.5l-1.6-2.9L6 21.1v-2.6l3.2-3v-6c0-3 .6-5.6 2.8-8z";
var I = {
  "⏫": s("M5 12l7-7 7 7M5 19l7-7 7 7"), "⏬": s("M5 5l7 7 7-7M5 12l7 7 7-7"),
  "✨": s("M4 6l3 2M10 3l1 3.4M17 4l-2 3M20 11l-3.5.6M19 18l-3-2M12 21l-.4-3.6M5 18l2.6-2.4M3 12h3.6M11 11l3 2"),
  "🔥": f("M12.8 1.8c.6 3.4-.9 4.9-2.6 6.9C8.300 10.900 6.500 12.600 6.500 15.700A5.700 5.700 0 0 0 12.200 21.600a5.600 5.600 0 0 0 5.500-5.900c0-2.400-1-4-2-5.400-.2 1.500-.8 2.300-1.700 2.900.7-4-.1-8.500-1.200-11.400zM12 19.800c-1.500 0-2.500-1-2.500-2.500 0-1.700 1.300-2.500 2.100-4 .5 1.300 2.900 2 2.900 4 0 1.500-1 2.500-2.500 2.500z"),
  "📶": s("M12 13v8M8 21h8M8.500 9.500a5 5 0 0 1 7 0M5.500 6.500a9.200 9.200 0 0 1 13 0", '<circle cx="12" cy="12" r="1.300" fill="currentColor"/>'),
  "🛩️": f("M12 2l1.600 5.500L22 12v2l-8.200-1.600-.5 5.600 2.700 2v1.500L12 20.500l-4 1V20l2.700-2-.5-5.600L2 14v-2l8.400-4.500z"),
  "↪️": s("M4 19c0-7 4-10.500 13-10.500M13 4l5 4.500-5 4.500"), "🚀": f(ROCKET), "💣": f("M12 1.500c2.600 1.600 3.700 4.300 3.700 7.500S14.500 15 14 17l3 2.500V22H7v-2.500l3-2.500c-.5-2-1.700-4.800-1.700-8S9.400 3.100 12 1.500z"),
  "💥": f("M12 1l2.200 6.200L20 4l-2.600 5.800L23 12l-5.600 2.200L20 20l-5.800-3.200L12 23l-2.200-6.200L4 20l2.600-5.800L1 12l5.600-2.200L4 4l5.800 3.200z"),
  "📡": s("M4 12a8 8 0 0 1 16 0M12 12l5-6.500M12 12v9M8 21h8", '<circle cx="12" cy="12" r="1.600" fill="currentColor"/>'), "🎯": s("M12 1.500v5M12 17.500v5M1.500 12h5M17.500 12h5", '<circle cx="12" cy="12" r="7.500"/><circle cx="12" cy="12" r="1.200" fill="currentColor"/>'),
  "🧑‍✈️": f("M12 9.500c1.500 0 2.600 1 2.600 2.300 0 .5-.1.900-.3 1.300C17.500 12.700 21 11 23 8c0 5-3.600 8.500-8.500 8.700L12 21l-2.500-4.300C4.600 16.500 1 13 1 8c2 3 5.500 4.700 8.700 5.100-.2-.4-.3-.8-.3-1.300 0-1.300 1.100-2.300 2.600-2.300zM12 3l1.300 2.500 2.700.4-2 1.900.5 2.700L12 9.300 9.500 10.500l.5-2.700-2-1.900 2.700-.4z"),
  "🛡️": s("M12 2.500l8 3v6c0 5-3.400 8.300-8 10-4.600-1.700-8-5-8-10v-6z"), "🔫": s("M12 1.500v5M12 17.500v5M1.500 12h5M17.500 12h5", '<circle cx="12" cy="12" r="7.500"/>'), "📻": s("M3 9h18v11H3zM6 9l10-6M14 13h4M14 16h4", '<circle cx="8.500" cy="14.500" r="2.800"/>'),
  "🔊": f("M3 9v6h4l6 5V4L7 9z", '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16 8.500a5 5 0 0 1 0 7M18.500 5.500a9 9 0 0 1 0 13"/>'), "🔇": f("M3 9v6h4l6 5V4L7 9z", '<path fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" d="M16.500 9.500l5 5M21.500 9.500l-5 5"/>'),
  "⏸": f("M6 4h4v16H6zM14 4h4v16h-4z"), "VIEW": s("M2.500 15c2-6 5.500-9 9.500-9s7.500 3 9.500 9M2.500 15h19M12 6v9M6.700 8.700L5.500 15M17.300 8.700L18.500 15M5 19h14")
};
H.ic = function (e) { return I[e] || e; };
// swap the emoji in the fixed page markup for the drawn icons
H.dress = function () { document.querySelectorAll(".st>span,#btnSound,#btnPause").forEach(function (b) { var t = b.textContent.trim(); if (I[t]) b.innerHTML = I[t]; }); document.querySelectorAll("#btnCk,#btnCkp").forEach(function (b) { b.innerHTML = I.VIEW + "<em>COCKPIT</em>"; }); };

/* ---- plan-position tube: green phosphor, a sweep with an afterglow, and blips that bloom as the beam passes ----
   o: { t, P, route, sites, fighters, missiles, quail, rng, label }. Returns how many threats of each kind there are. */
var FONT = "'Courier New',monospace", bg = null;
function back(W) { // the still parts of the tube, drawn once
  if (bg && bg.width === W) return bg; bg = document.createElement("canvas"); bg.width = bg.height = W; var x = bg.getContext("2d"), R = W / 2, i, g = x.createRadialGradient(R, R, 8, R, R, R); g.addColorStop(0, "#0d3b21"); g.addColorStop(0.7, "#062613"); g.addColorStop(1, "#020d07"); x.fillStyle = g; x.beginPath(); x.arc(R, R, R, 0, TAU); x.fill(); x.save(); x.clip();
  for (i = 0; i < W * 7; i++) { x.fillStyle = "rgba(150,255,180," + (Math.random() * 0.07).toFixed(3) + ")"; x.fillRect(Math.random() * W, Math.random() * W, 1.6, 1.6); } x.restore(); x.translate(R, R);
  x.strokeStyle = "rgba(120,255,165,.28)"; x.lineWidth = 1.6; for (i = 1; i <= 3; i++) { x.beginPath(); x.arc(0, 0, R * i / 3 - 3, 0, TAU); x.stroke(); } x.strokeStyle = "rgba(120,255,165,.15)"; x.beginPath(); for (i = 0; i < 4; i++) { var a = i * TAU / 8; x.moveTo(-Math.cos(a) * R, -Math.sin(a) * R); x.lineTo(Math.cos(a) * R, Math.sin(a) * R); } x.stroke();
  x.strokeStyle = "rgba(160,255,190,.7)"; x.beginPath(); for (i = 0; i < 72; i++) { var t = i * TAU / 72, l = i % 18 === 0 ? 15 : i % 6 === 0 ? 11 : 5; x.moveTo(Math.cos(t) * (R - 4), Math.sin(t) * (R - 4)); x.lineTo(Math.cos(t) * (R - 4 - l), Math.sin(t) * (R - 4 - l)); } x.stroke();
  x.fillStyle = "rgba(170,255,200,.75)"; x.font = "bold 15px " + FONT; x.textAlign = "center"; x.textBaseline = "middle"; [["12", 0], ["3", 1], ["6", 2], ["9", 3]].forEach(function (q) { var t = q[1] * TAU / 4 - TAU / 4; x.fillText(q[0], Math.cos(t) * (R - 29), Math.sin(t) * (R - 29)); }); return bg; }
H.ppi = function (c, o) {
  var x = c.getContext("2d"), W = c.width, R0 = W / 2, rng = o.rng || 14000, k0 = R0 / rng, P = o.P, i, sw = (o.t * 2) % TAU, n = { see: 0, lock: 0, msl: 0, ban: 0 }, c2 = Math.cos(-P.yaw), s2 = Math.sin(-P.yaw), Q = [0, 0];
  x.clearRect(0, 0, W, W); x.drawImage(back(W), 0, 0); x.save(); x.translate(R0, R0);
  for (i = 0; i < 16; i++) { x.fillStyle = "rgba(95,255,150," + (0.22 * (1 - i / 16) * (1 - i / 16)).toFixed(3) + ")"; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R0 - 3, sw - (i + 1) * 0.085, sw - i * 0.085 + 0.004); x.closePath(); x.fill(); }
  x.strokeStyle = "rgba(200,255,215,.95)"; x.lineWidth = 2.6; x.shadowColor = "#6dffa0"; x.shadowBlur = 9; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(sw) * (R0 - 4), Math.sin(sw) * (R0 - 4)); x.stroke(); x.shadowBlur = 0;
  function pt(p) { var dx = p.x - P.pos.x, dz = p.z - P.pos.z; Q[0] = (dx * c2 - dz * s2) * k0; Q[1] = (dx * s2 + dz * c2) * k0; return Q[0] * Q[0] + Q[1] * Q[1] < R0 * R0 * 0.92; }
  function glow(col, min) { var age = (((sw - Math.atan2(Q[1], Q[0])) % TAU) + TAU) % TAU / TAU, k = (1 - age) * (1 - age); x.globalAlpha = (min || 0.5) + (1 - (min || 0.5)) * k; x.shadowColor = col; x.shadowBlur = 3 + 20 * k * k; x.strokeStyle = x.fillStyle = col; x.lineWidth = 3; }
  [[o.route[3], "#ffcb3d", "TGT"], [o.route[4], "#46d36f", "EXIT"]].forEach(function (t) { if (!pt(t[0])) return; glow(t[1], 0.65); x.strokeRect(Q[0] - 7, Q[1] - 7, 14, 14); x.fillRect(Q[0] - 2, Q[1] - 2, 4, 4); x.shadowBlur = 0; x.font = "bold 13px " + FONT; x.textAlign = "center"; x.fillText(t[2], Q[0], Q[1] + 22); });
  o.sites.forEach(function (st) { var sam = st.type === "sam"; if (st.sees) n.see++; if (sam && st.lock > 0.6) n.lock++; if (!pt(st.pos)) return; var a = Q[0], b = Q[1]; glow(st.sees ? (Math.floor(o.t * 6) % 2 ? "#ff5a4a" : "#ffb02e") : "#74ff9f");
    if (sam) { x.beginPath(); x.moveTo(a, b - 10); x.lineTo(a + 9, b + 7); x.lineTo(a - 9, b + 7); x.closePath(); x.stroke(); if (st.lock > 0.6) { x.beginPath(); x.arc(a, b, 16, 0, TAU); x.stroke(); } } else { x.beginPath(); x.arc(a, b, 6, 0, TAU); x.fill(); x.shadowBlur = 0; x.globalAlpha = 0.09; x.beginPath(); x.arc(a, b, st.range * k0, 0, TAU); x.fill(); } });
  o.fighters.forEach(function (q) { if (q.state === "down") return; n.ban++; if (!pt(q.pos)) return; glow("#ffe066", 0.6); x.beginPath(); x.moveTo(Q[0], Q[1] - 9); x.lineTo(Q[0] + 7, Q[1] + 7); x.lineTo(Q[0], Q[1] + 3); x.lineTo(Q[0] - 7, Q[1] + 7); x.closePath(); x.fill(); });
  o.missiles.forEach(function (m) { if (m.tgt === "plane") n.msl++; if (!pt(m.pos)) return; glow(m.tgt === "plane" ? "#ff4b3b" : "#9aa39c", 0.75); x.beginPath(); x.arc(Q[0], Q[1], 5, 0, TAU); x.fill(); });
  if (o.quail) { pt(o.quail.pos); glow("#7cc8ff", 0.7); x.fillRect(Q[0] - 4, Q[1] - 4, 8, 8); }
  x.globalAlpha = 1; x.shadowBlur = 0;
  if (P.jam && !P.hot) { x.strokeStyle = "rgba(150,255,190,.24)"; x.lineWidth = 2; x.beginPath(); for (i = 0; i < 9; i++) { var ja = Math.random() * TAU, j0 = R0 * (0.2 + Math.random() * 0.3); x.moveTo(Math.cos(ja) * j0, Math.sin(ja) * j0); x.lineTo(Math.cos(ja) * (R0 - 6), Math.sin(ja) * (R0 - 6)); } x.stroke(); }
  x.fillStyle = "#eafff0"; x.shadowColor = "#6dffa0"; x.shadowBlur = 7; x.beginPath(); x.moveTo(0, -9); x.lineTo(1.8, -2); x.lineTo(9, 2); x.lineTo(9, 4); x.lineTo(1.6, 3); x.lineTo(1.2, 7); x.lineTo(4, 9); x.lineTo(-4, 9); x.lineTo(-1.2, 7); x.lineTo(-1.6, 3); x.lineTo(-9, 4); x.lineTo(-9, 2); x.lineTo(-1.8, -2); x.closePath(); x.fill(); x.shadowBlur = 0; x.restore();
  x.fillStyle = "rgba(170,255,200,.85)"; x.font = "bold 14px " + FONT; x.textAlign = "center"; x.fillText(o.label || (Math.round(rng / 1000) + " KM"), R0, W - 48); x.textAlign = "start"; return n;
};
window.BomberHud = H;
})();
