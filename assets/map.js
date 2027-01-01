// A small map of our own, for Traffic & Weather (Adam, 2026-12-30: "that would be great if it were more of a citywide (but zoomable)
// map"). It lays out ordinary map pictures (square tiles, 256 points wide), so no other site's code runs in the app. Drag to move it,
// pinch, double-tap, or use the wheel or the + and - buttons to zoom; the arrow keys work too. Over the pictures it can draw:
//  - layers of see-through pictures, such as the radar (one per moment, shown one at a time), or squares the page draws itself (its forecast);
//  - lines (streets, routes, closures), whose width stays the same however far it's zoomed;
//  - pins, which are real buttons.
// A still one (live: false) sits in a page that scrolls: it doesn't take the finger, and a tap on it can open a bigger one.
const TileMap = (() => {
  const CSS = `
    .mp { position: relative; overflow: hidden; background: #dfe6ea; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    .mp.live { touch-action: none; cursor: grab; } .mp.live.held { cursor: grabbing; }
    .mp-set, .mp-level, .mp-pins { position: absolute; left: 0; top: 0; }
    .mp-set { width: 100%; height: 100%; z-index: 0; overflow: hidden; pointer-events: none; } /* as large as the map: Safari cuts off what a see-through or filtered box holds outside its own size (2026-12-30) */
    .mp-pins { width: 0; height: 0; }
    .mp-level { transform-origin: 0 0; }
    .mp-level img, .mp-level canvas { position: absolute; display: block; max-width: none; width: 256px; height: 256px; opacity: 0; transition: opacity .18s; pointer-events: none; }
    .mp-level .in { opacity: 1; }
    .mp-base { filter: saturate(.55) brightness(1.04) contrast(.94); }
    .mp-smooth img { image-rendering: auto; }
    .mp svg.mp-lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: hidden; }
    .mp-lines path { fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
    .mp-pin { position: absolute; left: 0; top: 0; padding: 0; border: 0; background: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .mp-pin > * { position: absolute; } div.mp-pin { pointer-events: none; }
    .mp-by { position: absolute; right: 0; bottom: 0; z-index: 3; max-width: 100%; padding: 1px 5px 2px; border-radius: 5px 0 0 0; background: rgba(255,255,255,.82); color: #44403c; font-size: 10px; line-height: 1.35; }
    .mp-by a { color: inherit; text-decoration: underline; }
    .mp-zoom { position: absolute; right: 10px; bottom: 28px; z-index: 3; display: grid; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 10px rgba(0,0,0,.3); }
    .mp-zoom button { width: 44px; height: 44px; border: 0; background: #fff; color: #1c1917; font: 700 24px/1 system-ui, sans-serif; cursor: pointer; }
    .mp-zoom button + button { border-top: 1px solid #e7e5e4; }`;
  const SIZE = 256, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Longitude and latitude on a square from 0 to 1, the way every web map does it
  const flat = (lat, lon) => { const s = Math.sin((lat * Math.PI) / 180); return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
  const round = (x, y) => [(Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI, x * 360 - 180];
  const REF = 2 ** 20; // lines are drawn once, on this scale, around where the map began

  // into: its box. base: the streets' pictures, { url, max, by (their credit) }. lat, lon, zoom: where it begins; min, max: how far it zooms.
  // tap: what a tap on the map itself does; moved: told whenever it has come to rest
  function make(into, { base, lat, lon, zoom, min = 7, max = 18, live = true, tap = null, moved = null, label = "Map" }) {
    if (!document.getElementById("map-css")) { const st = document.createElement("style"); st.id = "map-css"; st.textContent = CSS; document.head.appendChild(st); }
    into.classList.add("mp");
    into.classList.toggle("live", live);
    into.setAttribute("role", live ? "application" : "img");
    into.setAttribute("aria-label", label);
    if (live) into.tabIndex = 0;
    const [x0, y0] = flat(lat, lon);
    let x = x0, y = y0, z = zoom, W = 0, H = 0, gone = false; // the middle of the map, on the square; z may lie between two levels
    const sets = [], lines = document.createElementNS("http://www.w3.org/2000/svg", "svg"), g = document.createElementNS("http://www.w3.org/2000/svg", "g"), pins = document.createElement("div");
    lines.setAttribute("class", "mp-lines");
    lines.setAttribute("aria-hidden", "true");
    lines.appendChild(g);
    pins.className = "mp-pins";
    const marks = new Map(); // id → { x, y, el }

    // ---------------------------------------------------------------- pictures
    // url: where its pictures are, with {z}, {x} and {y} in it, or a function that gives a square's address. paint: instead of pictures, draws one square
    // itself (paint(ctx, z, x, y)); redraw() draws them all again. top: the closest pictures there are; past that they're enlarged
    function layer({ url = "", paint = null, top, cls = "", show = true, opacity = 1, low = 0 }) {
      const el = document.createElement("div"), levels = new Map(), here = () => { const l = levels.get(want(s)); return l ? [...l.tiles.values()] : []; };
      const s = { url, paint, el, levels, top, low, show, opacity, ahead: false,
        set(o) { Object.assign(s, o); el.style.opacity = s.show ? String(s.opacity) : "0"; if (s.show || s.ahead) fill(s); },
        redraw() { for (const l of levels.values()) for (const t of l.tiles.values()) if (t.draw) t.draw(); },
        wait: () => here().filter((t) => !t.done).length, // still on their way
        bad: () => here().filter((t) => t.bad).length, // didn't come (they're asked for again now and then). changed: told when all have come or not
        end() { for (const l of levels.values()) empty(l); el.remove(); sets.splice(sets.indexOf(s), 1); } };
      el.className = `mp-set ${cls}`;
      el.dataset.from = typeof url === "function" ? url(0, 0, 0) : url || "drawn here";
      el.style.opacity = show ? String(opacity) : "0";
      into.insertBefore(el, lines.parentNode ? lines : null);
      sets.push(s);
      return s;
    }
    const want = (s) => clamp(Math.round(z), s.low, Math.min(s.top, max));
    const empty = (l) => { for (const t of l.tiles.values()) drop(t); l.tiles.clear(); };
    function drop(t) { clearTimeout(t.hold); t.gone = true; if (t.img.tagName === "IMG") { t.img.onload = t.img.onerror = null; if (!t.done) t.img.removeAttribute("src"); } t.img.remove(); }
    // One picture of a layer. One that fails, or that hasn't come after nine seconds, is asked for again, twice; then every half minute while it's needed
    function fetchOne(s, l, t, from, left, top) {
      let tries = 0;
      const start = () => {
        if (t.gone) return;
        clearTimeout(t.hold);
        const img = new Image(), old = t.img;
        img.alt = "";
        img.draggable = false;
        img.decoding = "async";
        img.referrerPolicy = "strict-origin-when-cross-origin"; // OpenStreetMap turns away pages that don't say which site they are
        img.style.left = left;
        img.style.top = top;
        img.onload = () => { clearTimeout(t.hold); t.done = true; t.bad = false; img.classList.add("in"); tidy(s); };
        img.onerror = () => again(1200 * tries);
        if (old) old.replaceWith(img); else l.el.appendChild(img);
        t.img = img;
        tries++;
        t.hold = setTimeout(() => again(0), 9000);
        img.src = from;
      };
      const again = (ms) => {
        if (t.gone) return;
        clearTimeout(t.hold);
        t.img.onload = t.img.onerror = null;
        t.img.removeAttribute("src"); // given up first, and a moment later asked for anew: the browser would hang on to the one that's stuck
        if (tries % 3) { t.hold = setTimeout(start, Math.max(150, ms)); return; }
        t.done = t.bad = true;
        t.hold = setTimeout(start, 30000);
        tidy(s);
      };
      start();
    }
    function fill(s) {
      if (!W || gone) return;
      const lz = want(s), n = 2 ** lz, k = 2 ** (z - lz), size = SIZE * k;
      let l = s.levels.get(lz);
      if (!l) { l = { z: lz, el: document.createElement("div"), tiles: new Map() }; l.el.className = "mp-level"; l.el.style.zIndex = String(lz); s.levels.set(lz, l); s.el.appendChild(l.el); place(s, l); }
      const ax = Math.floor((x * n * SIZE * k - W / 2) / size), bx = Math.floor((x * n * SIZE * k + W / 2) / size), ay = Math.max(0, Math.floor((y * n * SIZE * k - H / 2) / size)), by = Math.min(n - 1, Math.floor((y * n * SIZE * k + H / 2) / size));
      for (let ty = ay; ty <= by; ty++) for (let tx = ax; tx <= bx; tx++) {
        const key = `${tx}/${ty}`, col = ((tx % n) + n) % n, left = `${(tx - l.ox) * SIZE}px`, top = `${(ty - l.oy) * SIZE}px`;
        if (l.tiles.has(key)) continue;
        const t = { img: null, done: false, bad: false };
        l.tiles.set(key, t);
        if (s.paint) {
          const c = (t.img = document.createElement("canvas")), ctx = c.getContext("2d");
          c.width = c.height = SIZE;
          c.className = "in";
          c.style.left = left;
          c.style.top = top;
          (t.draw = () => s.paint(ctx, lz, col, ty))();
          t.done = true;
          l.el.appendChild(c);
        } else fetchOne(s, l, t, typeof s.url === "function" ? s.url(lz, col, ty) : s.url.replace("{z}", lz).replace("{x}", col).replace("{y}", ty), left, top);
      }
      tidy(s);
    }
    // Pictures of another level stay under the new ones until these have come, so it never goes blank
    function tidy(s) {
      const lz = want(s), now = s.levels.get(lz);
      if (!now || [...now.tiles.values()].some((t) => !t.done)) return;
      if (s.changed) s.changed();
      for (const [k, l] of s.levels) if (k !== lz) { empty(l); l.el.remove(); s.levels.delete(k); }
      if (now.tiles.size > 90) for (const [key, t] of now.tiles) { const [tx, ty] = key.split("/").map(Number), px = (tx + 0.5) / 2 ** lz - x, py = (ty + 0.5) / 2 ** lz - y, far = (Math.max(W, H) * 1.6) / (SIZE * 2 ** z); if (Math.abs(px) > far || Math.abs(py) > far) { drop(t); now.tiles.delete(key); } }
    }
    function place(s, l) {
      const n = 2 ** l.z, k = 2 ** (z - l.z);
      if (l.ox === undefined) { l.ox = Math.floor(x * n); l.oy = Math.floor(y * n); } // near the middle, so the numbers stay small
      l.el.style.transform = `translate3d(${W / 2 + (l.ox / n - x) * n * SIZE * k}px, ${H / 2 + (l.oy / n - y) * n * SIZE * k}px, 0) scale(${k})`;
    }

    // ---------------------------------------------------------------- where everything stands now
    let raf = 0, rest = 0;
    function draw() {
      raf = 0;
      if (gone) return;
      const world = SIZE * 2 ** z;
      for (const s of sets) for (const l of s.levels.values()) place(s, l);
      g.setAttribute("transform", `translate(${W / 2 + (x0 - x) * world} ${H / 2 + (y0 - y) * world}) scale(${world / REF})`);
      for (const m of marks.values()) m.el.style.transform = `translate(${(W / 2 + (m.x - x) * world).toFixed(1)}px, ${(H / 2 + (m.y - y) * world).toFixed(1)}px)`;
    }
    const soon = () => { if (!raf) raf = requestAnimationFrame(draw); clearTimeout(rest); rest = setTimeout(settle, 140); };
    let filled = 0;
    function go() { const s = 0.5 / 2 ** z; y = clamp(y, s, 1 - s); soon(); const t = performance.now(); if (t - filled > 220) { filled = t; for (const s2 of sets) if (s2.show || s2.ahead) fill(s2); } }
    function settle() { for (const s of sets) if (s.show || s.ahead) fill(s); if (moved) moved(); }
    function size() { const w = into.clientWidth, h = into.clientHeight; if (!w || (w === W && h === H)) return; W = w; H = h; draw(); settle(); }
    const by = (dx, dy) => { const world = SIZE * 2 ** z; x -= dx / world; y -= dy / world; go(); };
    const at = (px, py) => { const world = SIZE * 2 ** z; return [x + (px - W / 2) / world, y + (py - H / 2) / world]; };
    function zoomTo(nz, px = W / 2, py = H / 2) { const [ax, ay] = at(px, py); z = clamp(nz, min, max); const world = SIZE * 2 ** z; x = ax - (px - W / 2) / world; y = ay - (py - H / 2) / world; go(); }
    let gliding = 0;
    function glide(to, ms = 260, px = W / 2, py = H / 2) { // smoothly to a zoom, around a point
      cancelAnimationFrame(gliding);
      const from = z, t0 = performance.now(), end = clamp(to, min, max);
      if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return zoomTo(end, px, py);
      const step = (t) => { const u = clamp((t - t0) / ms, 0, 1); zoomTo(from + (end - from) * (1 - (1 - u) ** 3), px, py); if (u < 1 && !gone) gliding = requestAnimationFrame(step); };
      gliding = requestAnimationFrame(step);
    }

    // ---------------------------------------------------------------- fingers, mouse, wheel and keys
    const held = new Map();
    let pinch = null, gone1 = null, speed = null, last = null, dragged = false;
    const spot = (e) => { const r = into.getBoundingClientRect(); return [e.clientX - r.left - into.clientLeft, e.clientY - r.top - into.clientTop]; };
    // Only once it's a drag does the map take the finger for itself, so that a tap on a pin stays the pin's
    const keep = () => { if (dragged) return; dragged = true; for (const id of held.keys()) try { into.setPointerCapture(id); } catch { /* fine without */ } };
    if (live) {
      into.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".mp-zoom, .mp-by, .mp-over")) return;
        cancelAnimationFrame(gliding);
        held.set(e.pointerId, spot(e));
        into.classList.add("held");
        dragged = false;
        speed = null;
        gone1 = held.size === 1 ? { at: spot(e), t: e.timeStamp } : null;
        const [a, b] = [...held.values()];
        pinch = b ? { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z } : null;
      });
      into.addEventListener("pointermove", (e) => {
        const was = held.get(e.pointerId);
        if (!was) return;
        const now = spot(e), others = [...held.entries()].filter(([k]) => k !== e.pointerId);
        held.set(e.pointerId, now);
        if (!others.length) {
          if (!dragged && gone1 && Math.hypot(now[0] - gone1.at[0], now[1] - gone1.at[1]) < 5) return void held.set(e.pointerId, was);
          keep();
          const dt = Math.max(1, e.timeStamp - (speed ? speed.t : e.timeStamp - 16)), vx = (now[0] - was[0]) / dt, vy = (now[1] - was[1]) / dt;
          speed = speed ? { t: e.timeStamp, vx: speed.vx * 0.6 + vx * 0.4, vy: speed.vy * 0.6 + vy * 0.4 } : { t: e.timeStamp, vx, vy };
          return by(now[0] - was[0], now[1] - was[1]);
        }
        keep();
        const o = others[0][1], m0 = [(was[0] + o[0]) / 2, (was[1] + o[1]) / 2], m1 = [(now[0] + o[0]) / 2, (now[1] + o[1]) / 2];
        by(m1[0] - m0[0], m1[1] - m0[1]);
        zoomTo(pinch.z + Math.log2(Math.hypot(now[0] - o[0], now[1] - o[1]) / pinch.d), m1[0], m1[1]);
      });
      const up = (e) => {
        if (!held.delete(e.pointerId)) return;
        if (held.size) { pinch = null; gone1 = null; speed = null; return; }
        into.classList.remove("held");
        if (e.type !== "pointerup") return;
        if (dragged) { // it runs on a little
          if (!speed || e.timeStamp - speed.t > 60 || Math.hypot(speed.vx, speed.vy) < 0.15) return;
          let { vx, vy } = speed, t = performance.now();
          const step = (now) => { const dt = Math.min(40, now - t); t = now; by(vx * dt, vy * dt); const f = 0.994 ** dt; vx *= f; vy *= f; if (Math.hypot(vx, vy) > 0.02 && !gone) gliding = requestAnimationFrame(step); };
          gliding = requestAnimationFrame(step);
          return;
        }
        if (!gone1 || e.timeStamp - gone1.t > 600 || e.target.closest(".mp-pin")) return;
        const p = spot(e);
        if (last && e.timeStamp - last.t < 320 && Math.hypot(p[0] - last.p[0], p[1] - last.p[1]) < 28) { last = null; clearTimeout(tapped); return glide(Math.round(z) + 1, 260, p[0], p[1]); }
        last = { p, t: e.timeStamp };
        if (tap) tapped = setTimeout(() => tap(round(...at(...p))), 330); // not the first half of a double tap
      };
      let tapped = 0;
      into.addEventListener("pointerup", up);
      into.addEventListener("pointercancel", up);
      into.addEventListener("wheel", (e) => { e.preventDefault(); cancelAnimationFrame(gliding); const p = spot(e); zoomTo(z - clamp(e.deltaY * (e.deltaMode ? 24 : 1), -240, 240) * (e.ctrlKey ? 0.012 : 0.0035), p[0], p[1]); }, { passive: false });
      into.addEventListener("keydown", (e) => {
        const move = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] }[e.key];
        if (e.target !== into) return;
        if (move) by(...move); else if (e.key === "+" || e.key === "=") glide(Math.round(z) + 1); else if (e.key === "-") glide(Math.round(z) - 1); else return;
        e.preventDefault();
      });
      const keys = document.createElement("div");
      keys.className = "mp-zoom";
      keys.innerHTML = '<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button>';
      keys.firstChild.addEventListener("click", () => glide(Math.round(z) + 1));
      keys.lastChild.addEventListener("click", () => glide(Math.round(z) - 1));
      into.appendChild(keys);
    } else if (tap) { into.style.cursor = "pointer"; into.addEventListener("click", (e) => { if (!e.target.closest(".mp-by, .mp-over")) tap(); }); }

    // ---------------------------------------------------------------- what's drawn over it
    // lines: [{ d: [[[lat, lon], …], …], color, width, dash, opacity }], under the pins
    function draws(list) {
      g.innerHTML = "";
      for (const { d, color, width = 4, dash = "", opacity = 1 } of list) {
        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p.setAttribute("d", d.map((l) => l.map(([a, b], i) => { const [px, py] = flat(a, b); return `${i ? "L" : "M"}${((px - x0) * REF).toFixed(2)} ${((py - y0) * REF).toFixed(2)}`; }).join("")).join(""));
        p.setAttribute("stroke", color);
        p.setAttribute("stroke-width", String(width));
        if (dash) p.setAttribute("stroke-dasharray", dash);
        if (opacity < 1) p.setAttribute("opacity", String(opacity));
        g.appendChild(p);
      }
    }
    // pins: [{ id, lat, lon, html, label, click, z }]: html is drawn around the exact spot
    function puts(list) {
      const left = new Set(marks.keys());
      for (const { id, lat: a, lon: b, html, label: l, click, z: over = 1 } of list) {
        left.delete(id);
        const [mx, my] = flat(a, b), old = marks.get(id);
        if (old) { old.x = mx; old.y = my; continue; }
        const e = document.createElement(click ? "button" : "div");
        if (click) { e.type = "button"; e.addEventListener("click", (ev) => { ev.stopPropagation(); click(); }); }
        e.className = "mp-pin";
        e.style.zIndex = String(over);
        if (l) e.setAttribute("aria-label", l);
        e.innerHTML = html;
        pins.appendChild(e);
        marks.set(id, { x: mx, y: my, el: e });
      }
      for (const k of left) { marks.get(k).el.remove(); marks.delete(k); }
      draw();
    }
    layer({ url: base.url, top: base.max, cls: "mp-base" });
    into.append(lines, pins);
    const credit = document.createElement("div");
    credit.className = "mp-by";
    credit.innerHTML = base.by;
    into.appendChild(credit);
    const seen = window.ResizeObserver ? new ResizeObserver(size) : null;
    if (seen) seen.observe(into); else addEventListener("resize", size);
    size();
    return { layer, lines: draws, pins: puts, zoomTo: glide, credit: (html) => { credit.innerHTML = html; }, view: () => { const [a, b] = round(x, y); return { lat: a, lon: b, zoom: z, w: W, h: H }; },
      look(a, b, nz, quick) { [x, y] = flat(a, b); if (nz !== undefined) z = clamp(nz, min, max); if (quick) { draw(); settle(); } else go(); },
      // The whole of some places, with a margin
      show(list, pad = 30) { if (!list.length || !W) return; const f = list.map(([a, b]) => flat(a, b)), xs = f.map((p) => p[0]), ys = f.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys); x = (Math.max(...xs) + Math.min(...xs)) / 2; y = (Math.max(...ys) + Math.min(...ys)) / 2; z = clamp(Math.min(Math.log2((W - 2 * pad) / (SIZE * (w || 1e-9))), Math.log2((H - 2 * pad) / (SIZE * (h || 1e-9)))), min, Math.min(max, 16)); draw(); settle(); },
      end() { gone = true; for (const s of [...sets]) s.end(); if (seen) seen.disconnect(); cancelAnimationFrame(gliding); cancelAnimationFrame(raf); clearTimeout(rest); }, _sets: sets };
  }
  return { make, _flat: flat, _round: round };
})();
