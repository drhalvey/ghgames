/* GH Games: phone menus. Put this on every game page:
     <link rel="stylesheet" href="phone.css">      (last thing in <head>)
     <script src="phone.js" defer></script>
   On a phone it turns whichever menu is open into one full-screen page that scrolls
   properly, with a bar on top that always has the way back. See phone.css.

   A menu is any .ov, .overlay, .screen, .modal or .layer. Its Back button is found by its
   words (Back, Done, Close, Cancel, Menu, Resume); mark one with data-gh-back if the words
   don't say it. A menu with no way back shows "Arcade", which goes to the home page.
     data-gh-plain  on a menu: leave it exactly as the game draws it
     data-gh-keep   on a scrolling list: let it scroll by itself
     data-gh-flow   on a title menu inside the game picture: keep it in the page
     data-gh-stage  on .stage: fill the screen below the header (arcade3d.css games do already) */
(function () {
  "use strict";
  var MENUS = ".ov,.overlay,.screen,.modal,.layer";
  var mq = window.matchMedia("(max-width:600px), (max-height:500px) and (pointer:coarse)");
  var root = document.documentElement, bar, back, home, name;
  var current = null, backBtn = null, watched = [], queued = false;

  function each(list, f) { Array.prototype.forEach.call(list, f); }
  function shown(e) { return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; }

  // ---------- the way back ----------
  var WORDS = [
    /^(back|go back|close|cancel|done|not now|no thanks|no)$/, /^x$/, /^(back|return) to /, /^keep /,
    /^(resume|continue|go|carry on|got it|ok|okay|to the map)$/, /^(menu|main menu|title|lobby|home|quit|exit|leave)$/, /^(quit|exit|leave) /
  ];
  function words(b) {
    var t = (b.textContent || "").trim();
    if (/^[✕✖×✗❌]$/.test(t)) return "x";
    return t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function findBack(menu) {
    var marked = Array.prototype.filter.call(menu.querySelectorAll("[data-gh-back]"), shown)[0];
    if (marked) return marked;
    if (/title|start/i.test(menu.id)) return null; // the first menu: nothing to go back to but the arcade
    var btns = Array.prototype.filter.call(menu.querySelectorAll("button,a"), function (b) { return !b.disabled && !b.closest(".gh-more") && shown(b); });
    for (var i = 0; i < WORDS.length; i++) {
      var hit = btns.filter(function (b) { return WORDS[i].test(words(b)); });
      // a row of little crosses removes things from a list, it doesn't close the menu
      if (hit.length && !(hit.length > 1 && words(hit[0]) === "x")) return hit[0];
    }
    return null;
  }

  // ---------- one menu, one scroll ----------
  function flatten(menu) {
    each(menu.querySelectorAll("*"), function (e) {
      if (e.classList.contains("gh-flat") || e.scrollHeight <= e.clientHeight + 2 || /^(TEXTAREA|SELECT|INPUT)$/.test(e.tagName) || e.closest("[data-gh-keep]")) return;
      if (/auto|scroll/.test(getComputedStyle(e).overflowY)) e.classList.add("gh-flat", e.scrollWidth > e.clientWidth + 1 ? "gh-wide" : "gh-open");
    });
  }
  function dress(menu) {
    if (menu.hasAttribute("data-gh-plain")) return;
    if (!menu.classList.contains("gh-sheet")) {
      var dir = getComputedStyle(menu).flexDirection;
      menu.classList.add("gh-sheet", dir.indexOf("column") === 0 ? "gh-col" : "gh-row");
    }
    flatten(menu);
  }
  // A title menu with data-gh-flow stays in the page and the page scrolls past it. For games
  // with more of their own below the picture (shops, runners, controls).
  function flows(menu) { return !!menu && menu.hasAttribute("data-gh-flow") && !!menu.closest(".stage"); }
  function undress() {
    each(document.querySelectorAll(".gh-sheet,.gh-flat"), function (e) { e.classList.remove("gh-sheet", "gh-col", "gh-row", "gh-flat", "gh-open", "gh-wide"); });
  }

  // How to play and the leaderboard live under the game, where a full-screen title menu
  // would cover them. They move into the title menu while it is open, then go home again.
  var more = null, marks = [];
  function takeMore(menu) {
    var stage = menu.closest(".stage"); if (!stage || (more && more.parentNode === menu)) return;
    giveBack();
    var kids = [], n = stage.nextElementSibling;
    while (n) { if (n.id === "lb" || (n.tagName === "P" && n.classList.contains("help"))) kids.push(n); n = n.nextElementSibling; }
    if (!kids.length) return;
    more = document.createElement("div"); more.className = "gh-more";
    kids.forEach(function (k) { var c = document.createComment("gh"); k.parentNode.insertBefore(c, k); marks.push([c, k]); more.appendChild(k); });
    menu.appendChild(more);
  }
  function giveBack() {
    marks.forEach(function (m) { if (m[0].parentNode) { m[0].parentNode.insertBefore(m[1], m[0]); m[0].remove(); } });
    marks = []; if (more) more.remove(); more = null;
  }

  // ---------- which menu is open ----------
  function topMenu() {
    var best = null, bz = -1;
    each(document.querySelectorAll(MENUS), function (m) {
      if (m.hasAttribute("data-gh-plain") || !shown(m)) return;
      var z = parseInt(getComputedStyle(m).zIndex, 10) || 0;
      if (z >= bz) { best = m; bz = z; }
    });
    return best;
  }
  function watch() {
    each(document.querySelectorAll(MENUS), function (m) {
      if (watched.indexOf(m) >= 0) return;
      watched.push(m);
      // tablets and computers: a centred menu taller than its box must still scroll up to its title
      var c = getComputedStyle(m), col = c.flexDirection.indexOf("column") === 0;
      if (c[col ? "justifyContent" : "alignItems"] === "center") m.style[col ? "justifyContent" : "alignItems"] = "safe center";
      // some games cancel every finger drag on their picture, menus included: that stops a menu scrolling
      ["touchstart", "touchmove"].forEach(function (ev) { m.addEventListener(ev, function (e) { if (m.classList.contains("gh-sheet")) e.stopPropagation(); }, { passive: true }); });
      new MutationObserver(soon).observe(m, { attributes: true, attributeFilter: ["hidden", "class", "style"] });
      new MutationObserver(soon).observe(m, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "disabled"] });
    });
  }
  function soon() { if (!queued) { queued = true; Promise.resolve().then(function () { queued = false; update(); }); } }

  function update() {
    watch();
    var on = mq.matches;
    root.classList.toggle("gh-phone", on);
    if (on) root.classList.remove("gh-chip");
    if (!on) { root.classList.remove("gh-menu", "gh-instage"); each(document.querySelectorAll(".gh-grow"), function (s) { s.classList.remove("gh-grow"); }); undress(); giveBack(); current = null; chip(); return; }
    var m = topMenu();
    each(document.querySelectorAll(".gh-grow"), function (s) { if (!flows(m) || s !== m.closest(".stage")) s.classList.remove("gh-grow"); });
    if (flows(m)) { m.closest(".stage").classList.add("gh-grow"); m = null; }
    root.classList.toggle("gh-menu", !!m);
    root.classList.toggle("gh-instage", !!m && !!m.closest(".stage"));
    if (!m) { giveBack(); current = null; back.hidden = true; home.hidden = !home.href; size(); return; }
    dress(m);
    backBtn = findBack(m);
    if (!backBtn && /title|menu|start/i.test(m.id)) takeMore(m); else if (!m.contains(more)) giveBack();
    back.hidden = !backBtn; back.lastChild.textContent = backBtn && WORDS[4].test(words(backBtn)) ? "Continue" : "Back"; // a message leads on, not back
     home.hidden = !!backBtn || !home.href;
    if (m !== current) { current = m; m.scrollTop = 0; }
    pills();
  }
  // tablets and computers keep the game's own look. A menu that covers the page's links gets a
  // small Arcade button in the corner, unless it has its own way back.
  function chip() {
    var m = topMenu(), r = m && m.getBoundingClientRect();
    var on = !!m && !!home.href && r.top <= 0 && r.left <= 0 && r.width >= window.innerWidth - 20 && r.height >= window.innerHeight - 20
      && (getComputedStyle(m).position === "fixed" || root.classList.contains("gh-full"))
      && !Array.prototype.some.call(m.querySelectorAll('a[href="index.html"]'), shown) && !findBack(m);
    root.classList.toggle("gh-chip", on);
    back.hidden = true; home.hidden = !on;
  }
  function pills() {
    var p = document.querySelector(".gha-pill");
    root.classList.toggle("gh-onecoin", !!(p && p.querySelector(".gha-coins"))); // the badge already counts the coins
    var c = document.querySelector(".pc-pill"), pw = p ? p.offsetWidth : 0, cw = c ? c.offsetWidth + 6 : 0;
    if (pw) root.style.setProperty("--gh-pill", pw + 6 + "px");
    if (pw + cw) root.style.setProperty("--gh-badges", pw + cw + 10 + "px");
  }

  // the game fills what is left under the header
  function size() {
    if (!mq.matches) return;
    // pages that put the game above their own header get the bar as a strip on top instead
    var top = document.querySelector(".wrap>.top"), st = document.querySelector(".stage");
    root.classList.toggle("gh-strip", !!top && !!st && top.getBoundingClientRect().top > st.getBoundingClientRect().top + 40);
    pills();
    var s = document.querySelector("html.gh-arcade .stage,.stage[data-gh-stage]");
    if (!s) return;
    var y = s.getBoundingClientRect().top + window.pageYOffset;
    root.style.setProperty("--gh-stage", Math.max(240, Math.round(window.innerHeight - y - 8)) + "px");
  }

  function start() {
    root.classList.toggle("gh-arcade", !!document.querySelector('link[href*="arcade3d.css"]'));
    root.classList.toggle("gh-full", !document.querySelector(".wrap"));
    bar = document.createElement("div"); bar.className = "gh-bar";
    var arrow = '<svg viewBox="0 0 11 16" aria-hidden="true"><path d="M9 2 3 8l6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    back = document.createElement("button"); back.type = "button"; back.className = "gh-back"; back.innerHTML = arrow + "<span>Back</span>";
    home = document.createElement("a"); home.className = "gh-back"; home.innerHTML = arrow + "Arcade";
    if (!document.querySelector('script[src="portal-stubs.js"]')) home.href = "index.html"; // portal copies may not link out
    name = document.createElement("span"); name.className = "gh-name";
    name.textContent = document.title.split(/ [·|:] | \| /)[0];
    bar.appendChild(back); bar.appendChild(home); bar.appendChild(name);
    document.body.appendChild(bar);
    // the games listen for touches on the whole page: a tap up here is only for the bar
    ["pointerdown", "mousedown", "touchstart"].forEach(function (ev) { bar.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
    back.addEventListener("click", function (e) { e.stopPropagation(); if (backBtn) backBtn.click(); });

    // older pages have the links loose above the title: keep them on one line
    var first = document.querySelector(".wrap>a.home");
    if (first) {
      var row = document.createElement("div"); row.className = "links";
      first.parentNode.insertBefore(row, first);
      while (row.nextElementSibling && row.nextElementSibling.matches("a.home")) { row.nextElementSibling.style.margin = "0"; row.appendChild(row.nextElementSibling); }
    }
    each(document.querySelectorAll("a.home"), function (a) {
      if (/^Play (the )?Classic|Play the new (3D version|Cube Merge)/.test(a.textContent)) a.setAttribute("data-long", a.textContent);
    });
    labels();
    // menus that a game builds after it loads
    new MutationObserver(soon).observe(document.body, { childList: true });
    each(document.querySelectorAll(".stage"), function (s) { new MutationObserver(soon).observe(s, { childList: true }); });
    window.addEventListener("resize", function () { soon(); size(); });
    window.addEventListener("load", soon);
    if (mq.addEventListener) mq.addEventListener("change", function () { labels(); soon(); });
    update(); size();
  }
  // room for the badge beside the links
  function labels() {
    each(document.querySelectorAll("a[data-long]"), function (a) {
      var l = a.getAttribute("data-long");
      a.textContent = !mq.matches ? l : /Classic/.test(l) ? "Classic version" : "New version";
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
