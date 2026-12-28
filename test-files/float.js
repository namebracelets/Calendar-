// Drifting windows in the calendar's empty squares: "Get the app" and Claudia (Adam, 2026-12-26, 6:45 PM). They float
// around slowly, "like an old-school screen saver", in the empty squares before the 1st (the top) or after the last day
// (the bottom), and bounce gently off the sides and each other.
//  - Get the app (in the browser, until it's installed): at the top for a vendor's first five visits, then at the
//    bottom. A visit is a day the calendar was opened, as everywhere in the app (fm:visits). On computers, where nothing
//    else floats, it stays at the top (Adam, 7:37 PM: "if we have not introduced another floating item, the "Get The App"
//    icon can keep floating around in the top-left section if there is room, even after five days").
//  - Claudia (phones, tablets and small windows; computers have her in the right column, assets/desk.js): at the bottom
//    while Get the app is at the top, otherwise at the top. As big as the squares allow, with a sliver above and below.
//    A tap opens the Ask AI window, where she reads the answer. Her face is live, over a still picture: assets/ask-claudia.js.
//  - Either place needs two empty squares; when only one has them, both windows share it.
// The movement runs as plain linear animations from one bounce to the next, so the page does almost nothing in between.
// It stops while the page is hidden or a finger is on a window, and never starts for people who ask for less motion.
const Floaters = (() => {
  const CSS = `
    #calendar .cal-days { position: relative; }
    .fl-room { position: absolute; z-index: 3; overflow: hidden; pointer-events: none; }
    .fl { position: absolute; left: 0; top: 0; display: block; margin: 0; padding: 0; border: 0; pointer-events: auto; text-decoration: none; cursor: pointer; will-change: transform; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    .fl img { display: block; width: 100%; height: 100%; object-fit: cover; -webkit-user-drag: none; }
    .fl-app { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
    .fl-app .fl-dot { flex: none; border-radius: 50%; overflow: hidden; box-shadow: 0 0 0 2px #fff, 0 2px 6px rgba(6,78,59,.4); }
    .fl-app .fl-cap { font-weight: 700; line-height: 1.15; color: #065f46; background: rgba(255,255,255,.92); padding: 1px 4px; border-radius: 5px; white-space: nowrap; }
    .fl-claudia { display: flex; flex-direction: column; border-radius: 10px; overflow: hidden; background: #581c87; }
    .fl-claudia .fl-pic { position: relative; flex: 1 1 0; min-height: 0; overflow: hidden; }
    .fl-claudia img { position: absolute; inset: 0; object-position: 50% 30%; }
    .fl-claudia::after { content: ""; position: absolute; inset: 0; border-radius: 10px; box-shadow: inset 0 0 0 2px #ffc72c; pointer-events: none; }
    body.ac-open .fl-claudia { visibility: hidden; } /* she's in the Ask AI window */
    .fl-claudia .fl-band { flex: none; padding: 1px 0 3px; background: #581c87; color: #fff; font-weight: 700; line-height: 1.12; text-align: center; white-space: nowrap; }`;
  const MIN = 2, FIRST_VISITS = 5;
  const still = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const visits = () => { try { return (JSON.parse(localStorage.getItem("fm:visits")) || {}).n || 1; } catch { return 1; } };
  let rooms = []; // what's running now

  // Where each window goes. top and bottom: how many empty squares there are; app and claudia: whether each floats here
  function plan({ top, bottom, app, claudia, visit }) {
    const fits = { top: top >= MIN, bottom: bottom >= MIN }, first = (a, b) => (fits[a] ? a : fits[b] ? b : null);
    const appAt = !app ? null : !claudia || visit <= FIRST_VISITS ? first("top", "bottom") : first("bottom", "top");
    const claudiaAt = !claudia ? null : appAt === "top" ? first("bottom", "top") : first("top", "bottom");
    return { app: appAt, claudia: claudiaAt };
  }

  function makeApp(H) {
    const a = document.createElement("a"), cap = Math.max(8, Math.min(12, H * 0.13)), dot = Math.round(Math.max(24, Math.min(64, H - 8 - cap * 1.15 - 8)));
    a.className = "fl fl-app";
    a.href = "app/";
    a.setAttribute("aria-label", "Get the app");
    a.innerHTML = `<span class="fl-dot" style="width:${dot}px;height:${dot}px"><img src="icons/icon-192.png" alt="" draggable="false"></span><span class="fl-cap" style="font-size:${cap.toFixed(1)}px">Get the app</span>`;
    return a;
  }
  function makeClaudia(W, H, shared) {
    const b = document.createElement("button"), sliver = Math.max(2, Math.round(H * 0.025)), h = H - 2 * sliver;
    const w = Math.round(Math.min(h * (h < 80 ? 1 : 0.8), W * (shared ? 0.42 : 0.72))); // room is left to drift sideways
    b.type = "button";
    b.className = "fl fl-claudia";
    b.style.cssText = `width:${w}px;height:${h}px`;
    b.dataset.askClaudia = "";
    b.setAttribute("aria-label", "Claudia: tap for AI");
    const px = Math.max(8, Math.min(15, (w - 6) / 5.3)), pic = w / (h - px * 1.12 - 4) > 1.02 ? "wide" : "tall"; // her whole face shows above the banner
    b.innerHTML = `<span class="fl-pic" data-cut="${pic}"><img src="test-files/claudia-${pic}.webp" alt="" draggable="false"></span><span class="fl-band" style="font-size:${px.toFixed(1)}px">Tap for AI</span>`;
    return b;
  }

  // The time until two windows touch, and along which axis (nothing if they won't)
  function meet(a, b) {
    const axis = (p, v, s) => {
      const d = b[p] - a[p], r = a[v] - b[v];
      if (Math.abs(r) < 1e-9) return d < a[s] && -d < b[s] ? [-Infinity, Infinity] : null;
      const t = [(d - a[s]) / r, (d + b[s]) / r].sort((m, n) => m - n);
      return t;
    };
    const X = axis("x", "vx", "w"), Y = axis("y", "vy", "h");
    if (!X || !Y) return null;
    const from = Math.max(X[0], Y[0]), to = Math.min(X[1], Y[1]);
    return from < to && from > 1e-6 ? { t: from, v: X[0] >= Y[0] ? "vx" : "vy" } : null;
  }
  function drift(W, H, items) {
    let timer = 0, runs = [], since = 0, going = false;
    const put = (i) => { i.el.style.transform = `translate3d(${i.x}px,${i.y}px,0)`; };
    const move = (dt) => { for (const i of items) { i.x = Math.max(0, Math.min(W - i.w, i.x + i.vx * dt)); i.y = Math.max(0, Math.min(H - i.h, i.y + i.vy * dt)); } };
    function next() {
      let dt = Infinity, turn = null;
      for (const i of items) for (const [p, v, s, room] of [["x", "vx", "w", W], ["y", "vy", "h", H]]) {
        if (room - i[s] < 1) { i[v] = 0; continue; }
        const t = i[v] > 0 ? (room - i[s] - i[p]) / i[v] : i[v] < 0 ? -i[p] / i[v] : Infinity;
        if (t < dt) { dt = Math.max(0, t); turn = () => { i[v] = -i[v]; }; }
      }
      if (items.length > 1) { const [a, b] = items, m = meet(a, b); if (m && m.t < dt) { dt = m.t; turn = () => { [a[m.v], b[m.v]] = [b[m.v], a[m.v]]; }; } }
      if (!turn || !isFinite(dt)) return;
      since = performance.now();
      runs = items.map((i) => i.el.animate([{ transform: `translate3d(${i.x}px,${i.y}px,0)` }, { transform: `translate3d(${i.x + i.vx * dt}px,${i.y + i.vy * dt}px,0)` }], { duration: Math.max(1, dt * 1000), easing: "linear", fill: "forwards" }));
      timer = setTimeout(() => { move(dt); items.forEach(put); runs.forEach((r) => r.cancel()); turn(); next(); }, dt * 1000);
    }
    const stop = () => { if (!going) return; going = false; clearTimeout(timer); move((performance.now() - since) / 1000); items.forEach(put); runs.forEach((r) => r.cancel()); runs = []; };
    const go = () => { if (going || still() || document.visibilityState === "hidden") return; going = true; next(); };
    items.forEach(put);
    for (const i of items) { // a window holds still under a finger, so a tap can't miss it
      i.el.addEventListener("pointerdown", stop);
      for (const e of ["pointerup", "pointercancel", "pointerleave"]) i.el.addEventListener(e, () => setTimeout(go, 400));
    }
    go();
    return { stop, go, items };
  }

  function clear() { for (const r of rooms) { r.run.stop(); r.el.remove(); } rooms = []; }
  function place() { put(); if (typeof AskClaudia !== "undefined") AskClaudia.settle(); } // her live face moves to her new window, or the computer's column
  function put() {
    const grid = document.querySelector("#calendar .cal-days");
    clear();
    const pick = document.getElementById("pick-banner");
    if (!grid || (pick && !pick.classList.contains("hidden"))) return;
    if (!document.getElementById("fl-css")) { const st = document.createElement("style"); st.id = "fl-css"; st.textContent = CSS; document.head.appendChild(st); }
    const kids = [...grid.children], blank = (e) => e && e.classList.contains("cal-pad");
    let top = 0, bottom = 0;
    while (blank(kids[top])) top++;
    while (bottom < kids.length - top && blank(kids[kids.length - 1 - bottom])) bottom++;
    const spots = plan({ top, bottom, app: !(typeof AppMode !== "undefined" && AppMode.hasApp()), claudia: !document.body.classList.contains("desk"), visit: visits() });
    const g = grid.getBoundingClientRect();
    for (const [where, squares] of [["top", kids.slice(0, top)], ["bottom", kids.slice(kids.length - bottom)]]) {
      const who = ["app", "claudia"].filter((k) => spots[k] === where);
      if (!who.length) continue;
      const a = squares[0].getBoundingClientRect(), z = squares[squares.length - 1].getBoundingClientRect(), W = z.right - a.left - 1, H = a.height - 1;
      if (W < 40 || H < 30) continue;
      const el = document.createElement("div");
      el.className = "fl-room";
      el.style.cssText = `left:${a.left - g.left}px;top:${a.top - g.top}px;width:${W}px;height:${H}px`;
      grid.appendChild(el);
      const pace = Math.max(9, Math.min(22, W / 16));
      const items = who.map((k) => { const n = k === "app" ? makeApp(H) : makeClaudia(W, H, who.length > 1); el.appendChild(n); return { k, el: n, w: n.offsetWidth, h: n.offsetHeight, vx: k === "app" ? -pace : pace * 0.85, vy: k === "app" ? pace * 0.55 : Math.min(3, H * 0.03) }; });
      // Apart to begin with: Get the app toward the right, Claudia toward the left
      items.forEach((i) => { i.x = items.length > 1 ? (i.k === "app" ? W - i.w - 4 : 4) : (W - i.w) / 2; i.y = (H - i.h) / 2; });
      rooms.push({ el, where, run: drift(W, H, items) });
    }
  }

  const cal = document.getElementById("calendar");
  if (cal) {
    let raf = 0;
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { raf = requestAnimationFrame(place); }); }; // after the month has been fitted to the screen
    new MutationObserver((list) => { if (list.some((m) => m.target === cal)) soon(); }).observe(cal, { childList: true }); // each new month or tab
    if (window.ResizeObserver) { let last = ""; new ResizeObserver(() => { const g = cal.querySelector(".cal-days"), k = g ? `${g.offsetWidth}x${g.offsetHeight}` : ""; if (k !== last) { last = k; soon(); } }).observe(cal); }
    document.addEventListener("visibilitychange", () => rooms.forEach((r) => (document.visibilityState === "hidden" ? r.run.stop() : r.run.go())));
    addEventListener("appinstalled", soon);
    const pick = document.getElementById("pick-banner");
    if (pick) new MutationObserver(soon).observe(pick, { attributes: true, attributeFilter: ["class"] });
  }
  return { plan, place, hold: (v) => rooms.forEach((r) => (v ? r.run.stop() : r.run.go())), rooms: () => rooms }; // hold: still while Claudia talks (assets/guide.js)
})();
