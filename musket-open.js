/* Opens a full-screen battle over a campaign map and hands back what happened.
   MusketOpen(spec, done): spec as in musket-maps.js; done(result) gets the survivors of every regiment. */
(function (root) {
"use strict";
let box = null;
root.MusketOpen = function (spec, done) {
  if (box) return; const old = document.documentElement.style.overflow; box = document.createElement("div"); box.style.cssText = "position:fixed;inset:0;z-index:2147483200;background:#12100f;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  const f = document.createElement("iframe"); f.title = spec.title || "Battle"; f.allow = "autoplay; fullscreen"; f.style.cssText = "display:block;border:0;width:100%;height:100%";
  root.__musketSpec = spec; root.__musketDone = r => { if (!box) return; const b = box; box = null; root.__musketSpec = null; document.documentElement.style.overflow = old; f.src = "about:blank"; setTimeout(() => { b.remove(); done(r); }, 60); };
  f.src = "musket-field.html?v=20261225d"; box.appendChild(f); document.body.appendChild(box); document.documentElement.style.overflow = "hidden"; f.onload = () => { try { f.contentWindow.focus(); } catch (e) {} };
};
root.MusketOpen.busy = () => !!box;
})(window);
