// Drifting windows in the calendar's empty squares: Claudia ("Tap for AI"), Get the app, and Traffic & Weather. They float around
// slowly, "like an old-school screen saver" (Adam, 2026-12-26, 6:45 PM), in the empty squares before the 1st (the top) or after the
// last day (the bottom), and bounce gently off the sides and each other.
//  - Where each one goes (Adam, 2026-12-30, 2:41 AM): Claudia "up and/or to the left", Traffic & Weather "down and/or to the right".
//    Get the app (in the browser, until it's installed) goes "with whatever floating box is in the area with the most empty space",
//    "to the right of "Ask AI"" where both areas are as large, and between the two where they share one area.
//  - Where only two fit, Get the app leaves the calendar: instead of the GET THE APP button at the bottom of the page there's its icon,
//    "the largest version of the icon that fit there without looking cramped", which floats "just barely there, with a little shadow".
//  - An area needs two empty squares; every month has one (a February that fills four weeks exactly gets an empty week).
//  - On computers Claudia stands in the right column (assets/desk.js), so only the other two float.
//  - Claudia: a tap opens the Ask AI window or has her say what the days hold (assets/guide.js). Her face is live, over a still
//    picture: assets/ask-claudia.js. Traffic & Weather: a street under the real weather, with the temperature and the next rain
//    (assets/street.js); a tap opens its page (assets/traffic.js). Both are as big as the squares allow, with a sliver above and below.
// The movement runs as plain linear animations from one bounce to the next, so the page does almost nothing in between. It stops while
// the page is hidden or a finger is on a window, and never starts for people who ask for less motion.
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
    .fl-band { flex: none; padding: 1px 0 3px; background: #581c87; color: #fff; font-weight: 700; line-height: 1.12; text-align: center; white-space: nowrap; }
    .fl-tw { display: flex; flex-direction: column; border-radius: 10px; overflow: hidden; background: #581c87; }
    .fl-tw::after { content: ""; position: absolute; inset: 0; border-radius: 10px; box-shadow: inset 0 0 0 2px #ffc72c; pointer-events: none; }
    .fl-tw .fl-band { letter-spacing: -.01em; }
    /* Get the app at the bottom of the page, where the calendar has room for two windows only */
    #app-low { display: none; }
    body.app-low #get-app { display: none; }
    body.app-low #app-low { display: flex; float: right; flex-direction: column; align-items: center; gap: 3px; margin: 0 2px 4px 14px; text-decoration: none; -webkit-tap-highlight-color: transparent; }
    #app-low .fl-dot { display: block; width: 72px; height: 72px; border-radius: 50%; overflow: hidden; box-shadow: 0 0 0 2px #fff, 0 7px 10px -2px rgba(6,60,45,.5), 0 2px 4px rgba(6,60,45,.35); }
    #app-low img { display: block; width: 100%; height: 100%; }
    #app-low .fl-cap { font-weight: 700; font-size: 13px; line-height: 1.15; color: #065f46; white-space: nowrap; }
    #app-low > span { display: flex; flex-direction: column; align-items: center; gap: 5px; animation: barely 7s ease-in-out infinite; } /* index.html */
    body.covered #app-low > span { animation-play-state: paused; }
    @media (prefers-reduced-motion: reduce) { #app-low > span { animation: none; } }
    @media (max-width: 639.98px) {
      body.fit.app-low main > section[aria-label="Legend"]:not(.hidden) { display: block; }
      body.fit #app-low { margin: 1px 0 3px 9px; gap: 2px; }
      body.fit #app-low .fl-dot { width: 52px; height: 52px; }
      body.fit #app-low .fl-cap { font-size: 10px; }
      body.fit #app-low > span { gap: 4px; }
      body.fit.app-low #legend { display: block; margin-bottom: -3px; font-size: 0; line-height: 0; } /* the chips flow around the icon */
      body.fit.app-low #legend > span { display: inline-flex; margin: 0 3px 3px 0; vertical-align: top; line-height: 1.5; }
      body.fit.app-low main > section > div:last-child { right: 76px; }
    }
    @media (max-width: 399.98px) { /* narrower phones: the buttons have their own line, above the heading */
      body.fit.app-low main > section[aria-label="Legend"] > div:last-child { position: absolute; top: 5px; left: 8px; right: 78px; margin: 0; justify-content: flex-start; column-gap: 9px; }
      body.fit.app-low main > section[aria-label="Legend"] h3 { margin-top: 23px; }
    }`;
  const MIN = 2, SPARE = 18; // empty squares an area needs; the room to drift that has to be left for a third window
  const still = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  let rooms = []; // what's running now

  // How big each window is in an area of W by H with n windows in it. Claudia and Traffic & Weather are the same size: upright, or square where
  // the calendar's squares are low (Adam, 2026-12-30: "use the square version on every calendar layout")
  const SHARE = [0, 0.72, 0.42, 0.34];
  const inside = (H) => H - 2 * Math.max(2, Math.round(H * 0.025));
  const upright = (W, H, n) => { const h = inside(H); return Math.round(Math.min(h * (h < (document.body.classList.contains("desk") ? 100 : 80) ? 1 : 0.8), W * SHARE[n])); }; // on computers there's width to spare, so the name fits on one line
  const widthOf = {
    claudia: upright,
    tw: upright,
    app: (W, H) => { const { cap, dot } = appSize(H); return Math.ceil(Math.max(dot + 4, cap * 5.9 + 8)); },
  };
  const appSize = (H) => { const cap = Math.max(8, Math.min(12, H * 0.13)); return { cap, dot: Math.round(Math.max(24, Math.min(64, H - 8 - cap * 1.15 - 8))) }; };
  const room = (W, H, who) => W - who.reduce((s, k) => s + widthOf[k](W, H, who.length), 0) >= SPARE;

  // Where each window goes. top and bottom: how many empty squares there are; q and H: a square's width and height; app and claudia:
  // whether each floats here. app comes back as "low" when there's no room for it: then it stands at the bottom of the page
  function plan({ top, bottom, app, claudia, q, H }) {
    const up = top >= MIN ? "top" : bottom >= MIN ? "bottom" : null, down = bottom >= MIN ? "bottom" : up, n = { top, bottom };
    const at = { claudia: claudia ? up : null, app: null, tw: down };
    if (app && up) {
      const areas = up === down ? [up] : bottom > top ? ["bottom", "top"] : ["top", "bottom"];
      at.app = areas.find((p) => room(n[p] * q, H, [...(at.claudia === p ? ["claudia"] : []), "app", ...(down === p ? ["tw"] : [])])) || "low";
    } else if (app) at.app = "low";
    return at;
  }
  // The month on screen: its empty squares, and where everything goes. The same answer for as long as the month, tab and window stay the same, because
  // the icon at the bottom of the page changes the squares' height a little
  let last = { key: "", at: null };
  function look() {
    const grid = document.querySelector("#calendar .cal-days");
    if (!grid) return null;
    const kids = [...grid.children].filter((e) => !e.classList.contains("fl-room")), blank = (e) => e && e.classList.contains("cal-pad");
    let top = 0, bottom = 0;
    while (blank(kids[top])) top++;
    while (bottom < kids.length - top && blank(kids[kids.length - 1 - bottom])) bottom++;
    const app = !(typeof AppMode !== "undefined" && AppMode.hasApp()), claudia = !document.body.classList.contains("desk"), key = [top, bottom, kids.length, app, claudia, innerWidth, innerHeight, document.body.classList.contains("rd-sales")].join();
    if (key !== last.key) {
      const r = grid.getBoundingClientRect(), H = r.height > 100 ? r.height / Math.round(kids.length / 7) - 1 : innerHeight * 0.12;
      last = { key, at: r.width ? plan({ top, bottom, app, claudia, q: r.width / 7, H }) : null };
      if (!last.at) last.key = "";
    }
    return last.at && { grid, kids, top, bottom, at: last.at };
  }
  // Before the page is fitted to the screen: the button at the bottom, or the icon in its place
  function low() {
    const now = look(), v = !!now && now.at.app === "low";
    if (v && !document.getElementById("app-low")) {
      const legend = document.querySelector('section[aria-label="Legend"]'), a = document.createElement("a");
      if (!legend) return;
      style();
      a.id = "app-low";
      a.href = "app/";
      a.setAttribute("aria-label", "Get the app");
      a.innerHTML = '<span><span class="fl-dot"><img src="icons/icon-192.png" alt="" draggable="false"></span><span class="fl-cap">Get the app</span></span>';
      legend.prepend(a);
    }
    const was = document.body.classList.contains("app-low");
    document.body.classList.toggle("app-low", v);
    return was !== v;
  }
  const base = window.fitToScreen;
  if (typeof base === "function") window.fitToScreen = function () { low(); const r = base.apply(this, arguments); if (low()) base.apply(this, arguments); return r; }; // twice where a computer's columns have only just been set up

  // A window comes with its picture, never as an empty square first (on a slow connection, or while an iPhone gets the picture ready)
  function withPicture(el) {
    const img = el.querySelector("img"), on = () => { el.style.visibility = ""; };
    if (img.complete) return el;
    el.style.visibility = "hidden";
    img.addEventListener("load", on);
    img.addEventListener("error", on);
    setTimeout(on, 4000);
    return el;
  }
  function makeApp(H) {
    const a = document.createElement("a"), { cap, dot } = appSize(H);
    a.className = "fl fl-app";
    a.href = "app/";
    a.setAttribute("aria-label", "Get the app");
    a.innerHTML = `<span class="fl-dot" style="width:${dot}px;height:${dot}px"><img src="icons/icon-192.png" alt="" draggable="false" decoding="sync"></span><span class="fl-cap" style="font-size:${cap.toFixed(1)}px">Get the app</span>`;
    return withPicture(a);
  }
  function makeClaudia(W, H, n) {
    const b = document.createElement("button"), h = inside(H), w = widthOf.claudia(W, H, n); // room is left to drift sideways
    b.type = "button";
    b.className = "fl fl-claudia";
    b.style.cssText = `width:${w}px;height:${h}px`;
    b.dataset.askClaudia = "";
    b.setAttribute("aria-label", "Claudia: tap for AI");
    const px = Math.max(8, Math.min(15, (w - 6) / 5.3)), pic = w / (h - px * 1.12 - 4) > 1.02 ? "wide" : "tall"; // her whole face shows above the banner
    b.innerHTML = `<span class="fl-pic" data-cut="${pic}"><img src="test-files/claudia-${pic}.webp" alt="" draggable="false" decoding="sync"></span><span class="fl-band" style="font-size:${px.toFixed(1)}px">Tap for AI</span>`;
    return withPicture(b);
  }
  // The street under the real weather. Its numbers and its light are kept up to date (assets/traffic.js, face)
  let scene = null;
  function makeTraffic(W, H, n) {
    const b = document.createElement("button"), h = inside(H), w = widthOf.tw(W, H, n), name = w >= 72 ? "Traffic &amp; Weather" : w >= 56 ? "Traffic &amp;<br>Weather" : "Traffic"; // the smallest iPhones have room for one word
    const px = w >= 72 ? Math.max(7.8, Math.min(13, (w - 6) / 8.9)) : w >= 56 ? Math.max(8, Math.min(12, (w - 5) / 5.3, h * 0.135)) : Math.max(8, Math.min(10, w * 0.18)), band = Math.round(px * 1.12 * (/br/.test(name) ? 2 : 1) + 4);
    b.type = "button";
    b.className = "fl fl-tw";
    b.style.cssText = `width:${w}px;height:${h}px`;
    b.innerHTML = `<span class="fl-pic"></span><span class="fl-band" style="font-size:${px.toFixed(1)}px;height:${band}px">${name}</span>`;
    b.addEventListener("click", () => { if (typeof Traffic !== "undefined") Traffic.open(); });
    scene = { b, w, h: h - band, street: null, kind: "" };
    face();
    return b;
  }
  function face() {
    if (!scene || typeof Street === "undefined" || typeof Traffic === "undefined") return;
    const f = Traffic.face(), kind = [f.night, f.rain, f.cloudy].join();
    if (!scene.street || kind !== scene.kind) {
      if (scene.street) scene.street.end();
      scene.street = Street.make({ w: scene.w, h: scene.h, ...f });
      scene.kind = kind;
      scene.b.firstChild.replaceChildren(scene.street.el);
    } else scene.street.say(f.temp, f.line);
    scene.b.setAttribute("aria-label", `Traffic and weather. ${f.temp ? `${f.temp}. ${f.line}` : ""}`);
    roll();
  }
  // Everything rests while nobody can see it: the page is hidden, or a window lies over the calendar. (Easier on the battery, and
  // smoother for whoever is reading or listening there)
  const COVERS = ["modal", "weather-modal", "checkin-modal", "traffic-modal", "twday-modal"];
  const covered = () => COVERS.some((id) => { const m = document.getElementById(id); return m && !m.classList.contains("hidden"); });
  const unseen = () => document.visibilityState === "hidden" || covered();
  let held = false; // still while Claudia talks (assets/guide.js)
  function roll() {
    const away = unseen();
    for (const r of rooms) if (away || held) r.run.stop(); else r.run.go();
    document.body.classList.toggle("covered", away); // the music note and the app's icon at the bottom
    if (scene && scene.street) { if (away) scene.street.pause(); else scene.street.play(); }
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
      for (let k = 0; k < items.length; k++) for (const b of items.slice(k + 1)) { const a = items[k], m = meet(a, b); if (m && m.t < dt) { dt = m.t; turn = () => { [a[m.v], b[m.v]] = [b[m.v], a[m.v]]; }; } }
      if (!turn || !isFinite(dt)) return;
      since = performance.now();
      runs = items.map((i) => i.el.animate([{ transform: `translate3d(${i.x}px,${i.y}px,0)` }, { transform: `translate3d(${i.x + i.vx * dt}px,${i.y + i.vy * dt}px,0)` }], { duration: Math.max(1, dt * 1000), easing: "linear", fill: "forwards" }));
      timer = setTimeout(() => { move(dt); items.forEach(put); runs.forEach((r) => r.cancel()); turn(); next(); }, dt * 1000);
    }
    const stop = () => { if (!going) return; going = false; clearTimeout(timer); move((performance.now() - since) / 1000); items.forEach(put); runs.forEach((r) => r.cancel()); runs = []; };
    const go = () => { if (going || still() || held || unseen()) return; going = true; next(); };
    items.forEach(put);
    for (const i of items) { // a window holds still under a finger, so a tap can't miss it
      i.el.addEventListener("pointerdown", stop);
      for (const e of ["pointerup", "pointercancel", "pointerleave"]) i.el.addEventListener(e, () => setTimeout(go, 400));
    }
    go();
    return { stop, go, items };
  }

  function clear() { for (const r of rooms) { r.run.stop(); r.el.remove(); } rooms = []; if (scene && scene.street) scene.street.end(); scene = null; }
  function place() { put(); if (typeof AskClaudia !== "undefined") AskClaudia.settle(); } // her live face moves to her new window, or the computer's column
  function style() { if (!document.getElementById("fl-css")) { const st = document.createElement("style"); st.id = "fl-css"; st.textContent = CSS; document.head.appendChild(st); } }
  function put() {
    clear();
    const pick = document.getElementById("pick-banner"), now = look();
    if (!now || (pick && !pick.classList.contains("hidden"))) return;
    style();
    const { grid, kids, top, bottom, at } = now, g = grid.getBoundingClientRect();
    for (const [where, squares] of [["top", kids.slice(0, top)], ["bottom", kids.slice(kids.length - bottom)]]) {
      const who = ["claudia", "app", "tw"].filter((k) => at[k] === where), n = who.length; // from the left
      if (!n) continue;
      const a = squares[0].getBoundingClientRect(), z = squares[squares.length - 1].getBoundingClientRect(), W = z.right - a.left - 1, H = a.height - 1;
      if (W < 40 || H < 30) continue;
      const el = document.createElement("div");
      el.className = "fl-room";
      el.style.cssText = `left:${a.left - g.left}px;top:${a.top - g.top}px;width:${W}px;height:${H}px`;
      grid.appendChild(el);
      const pace = Math.max(9, Math.min(22, W / 16)), MAKE = { app: () => makeApp(H), claudia: () => makeClaudia(W, H, n), tw: () => makeTraffic(W, H, n) };
      const SPEED = { claudia: [0.85, Math.min(3, H * 0.03)], app: [-1, pace * 0.55], tw: [-0.75, Math.min(3, H * 0.03)] };
      const items = who.map((k) => { const e = MAKE[k](); el.appendChild(e); return { k, el: e, w: e.offsetWidth, h: e.offsetHeight, vx: pace * SPEED[k][0], vy: SPEED[k][1] }; });
      // Apart to begin with: Claudia at the left, Traffic & Weather at the right, Get the app between them or on the side that's free
      const free = W - items.reduce((s, i) => s + i.w, 0), edge = Math.min(4, free / 4);
      items.forEach((i, j) => {
        const before = items.slice(0, j).reduce((s, x) => s + x.w, 0);
        i.x = n === 1 ? (i.k === "claudia" ? free * 0.25 : i.k === "tw" ? free * 0.75 : free / 2) : edge + before + ((free - 2 * edge) * j) / (n - 1);
        i.y = (H - i.h) / 2;
      });
      rooms.push({ el, where, run: drift(W, H, items) });
    }
    roll();
  }

  const cal = document.getElementById("calendar");
  if (cal) {
    let raf = 0;
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { raf = requestAnimationFrame(place); }); }; // after the month has been fitted to the screen
    new MutationObserver((list) => { if (list.some((m) => m.target === cal)) soon(); }).observe(cal, { childList: true }); // each new month or tab
    if (window.ResizeObserver) { let last = ""; new ResizeObserver(() => { const g = cal.querySelector(".cal-days"), k = g ? `${g.offsetWidth}x${g.offsetHeight}` : ""; if (k !== last) { last = k; soon(); } }).observe(cal); }
    document.addEventListener("visibilitychange", roll);
    if (window.MutationObserver) { const m = new MutationObserver(roll); for (const id of COVERS) { const e = document.getElementById(id); if (e) m.observe(e, { attributes: true, attributeFilter: ["class"] }); } }
    document.addEventListener("traffic-face", face); // newer numbers (assets/traffic.js)
    addEventListener("appinstalled", () => { last.key = ""; window.fitToScreen(); soon(); });
    const pick = document.getElementById("pick-banner");
    if (pick) new MutationObserver(soon).observe(pick, { attributes: true, attributeFilter: ["class"] });
  }
  return { plan, place, low, _scene: () => scene, hold: (v) => { held = !!v; roll(); }, rooms: () => rooms };
})();
