// First-visit tutorial, plus the pointer animation the vendor check-in reuses.
// "First visit" = no tutorial note in this browser's local storage. No tracking of any kind.
// Claudia tells it (Adam, 2026-12-31, 10:26 AM: "I would like Claudia to appear by default for a new vendor on their first visit while viewing the
// introductory simulation of using the app, as well as for anyone who hasn't muted Claudia clicking the "HOW IT WORKS" button"): she says each
// caption, and the next one waits for her (assets/guide.js, intro). Her box and its speaker are the only things a tap on doesn't end it.

const Tour = (() => {
  const SEEN_KEY = "fm:tutorialSeen";
  const CAPTION_CLICK = "Click on any day to see events in the downtown area, and the estimated impact in the market.";
  const CAPTION_TAP = "Tap on any day to see events in the downtown area, and the estimated impact in the market.";

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode: the tutorial may replay */ } },
  };
  const isTouch = () => (window.matchMedia && matchMedia("(pointer: coarse)").matches) || "ontouchstart" in window;
  const reducedMotion = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const hasSeen = () => !!ls.get(SEEN_KEY);

  let current = null; // the running animation: { abort, cleanup }

  function layer() {
    let el = document.getElementById("tour-layer");
    if (!el) {
      el = document.createElement("div");
      el.id = "tour-layer";
      el.className = "fixed inset-0 z-[70] pointer-events-none";
      el.setAttribute("aria-hidden", "true");
      document.body.appendChild(el);
    }
    return el;
  }

  // Caption bar across the bottom of the screen. With { center: true } it first appears in the middle of the
  // screen, where it's read before anything moves; moveCaptionDown() then slides it to the bottom.
  // line: its recording, for Claudia; at: where the pointer goes next, which she keeps clear of
  function showCaption(text, { center = false, line = "", at = null } = {}) {
    let el = document.getElementById("tour-caption");
    if (!el) {
      el = document.createElement("div");
      el.id = "tour-caption";
      el.innerHTML = '<span role="status"></span>'; // Claudia stands on it, too
      el.className = "fixed inset-x-3 bottom-4 z-[80] mx-auto max-w-md rounded-2xl bg-emerald-900 text-white px-4 py-3 shadow-2xl text-base font-semibold leading-snug pointer-events-none";
      document.body.appendChild(el);
    }
    el.querySelector("span").textContent = text;
    el._placeToken = (el._placeToken || 0) + 1;
    el.style.transition = "none";
    el.style.transform = "";
    el.style.opacity = "";
    el.classList.remove("hidden");
    if (line && typeof Guide !== "undefined") Guide.intro.line(line, at);
    if (center) {
      // Measure only once the bar has its styles: the page's Tailwind stylesheet is built in the browser and
      // styles a newly added element a moment later, so on a first visit the bar starts out at the top of the
      // screen (or further down a long page) instead of pinned to the bottom. It stays invisible until it's there; we check each
      // frame (giving up after about a second).
      el.style.opacity = "0";
      const token = (el._placeToken = (el._placeToken || 0) + 1);
      let tries = 0;
      const place = () => {
        if (el._placeToken !== token || el.classList.contains("hidden")) return; // replaced or closed meanwhile
        const r = el.getBoundingClientRect(); // resting place: pinned just above the bottom edge of the screen
        if (Math.abs(r.bottom - window.innerHeight) > 48 && ++tries < 60) { requestAnimationFrame(place); return; }
        el.style.transform = `translateY(${Math.round(window.innerHeight / 2 - (r.top + r.height / 2))}px)`;
        if (reducedMotion()) { el.style.opacity = ""; return; }
        void el.offsetWidth; // start the fade from the hidden state
        el.style.transition = "opacity 400ms ease-out";
        el.style.opacity = "1";
      };
      place();
    }
  }
  function moveCaptionDown(ms = 900) {
    const el = document.getElementById("tour-caption");
    if (!el) return;
    el.style.transition = reducedMotion() ? "none" : `transform ${ms}ms ease-in-out`;
    el.style.transform = "translateY(0)";
  }
  function hideCaption() {
    const el = document.getElementById("tour-caption");
    if (el) { el.classList.add("hidden"); el.style.transition = "none"; el.style.transform = ""; el.style.opacity = ""; }
  }

  // A drawn pointing hand for touch screens (white, outlined in the app's dark green). In its 44 × 56 drawing
  // the fingertip is at (16, 3); the hand is placed so the fingertip lands on the target.
  const HAND_W = 52, HAND_H = Math.round(HAND_W * 56 / 44);
  const TIP_X = +(16 * HAND_W / 44).toFixed(1), TIP_Y = +(3 * HAND_W / 44).toFixed(1);
  const HAND_SVG = `<svg width="${HAND_W}" height="${HAND_H}" viewBox="0 0 44 56" style="display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))">`
    + `<path d="M12 7a4 4 0 0 1 8 0V23.5c.5-2.8 7-2.8 7.5.3v.7c.6-2.5 6.8-2.3 7.2.7v1.4c.8-2.2 6.3-1.8 6.4 1.5V40c0 7.6-5.4 13-13 13H20.5c-4.5 0-7.6-2.4-9.5-6L4.4 35.6c-1.4-2.6 1.7-5.1 4.1-3.3L12 35.3Z" fill="#fff" stroke="#064e3b" stroke-width="2.2" stroke-linejoin="round"/>`
    + `<path d="M20 23.8v7M27.5 24.6v6.6M34.7 26.5v6" fill="none" stroke="#064e3b" stroke-width="1.7" stroke-linecap="round"/></svg>`;

  // While the page is hidden (another app or tab, a locked phone) it waits, so that nobody comes back to an introduction that's over
  const sleep = (ms, signal) => new Promise((resolve, reject) => {
    let left = ms, from = 0, t = 0;
    const go = () => { if (document.hidden) return; from = performance.now(); t = setTimeout(() => end(resolve), Math.max(0, left)); };
    const turned = () => { if (!document.hidden) return go(); clearTimeout(t); if (from) left -= performance.now() - from; from = 0; };
    const stopped = () => end(() => reject(new DOMException("stopped", "AbortError")));
    const end = (how) => { clearTimeout(t); document.removeEventListener("visibilitychange", turned); signal.removeEventListener("abort", stopped); how(); };
    signal.addEventListener("abort", stopped, { once: true });
    document.addEventListener("visibilitychange", turned);
    go();
  });
  const told = (signal) => (typeof Guide !== "undefined" ? Guide.intro.told(sleep, signal) : null); // until Claudia has said the caption

  // An arrow (mouse) or a pointing hand (touch) that glides to an element and "clicks" it.
  // target is a CSS selector, looked up again before measuring: the calendar redraws itself
  // (e.g. when the weather arrives), which replaces the day squares.
  // Timing (ms): settle = wait after scrolling the target into view, glide = the move, tap = the press and ripple.
  async function pointTo(target, signal, { touch = isTouch(), settle = 500, glide = 1500, tap = 550 } = {}) {
    const find = () => (typeof target === "string" ? document.querySelector(target) : target);
    const first = find();
    if (!first) return;
    // On phones that fit everything on one screen (body.fit) the day is already showing: don't scroll the page
    if (!document.body.classList.contains("fit")) first.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
    await sleep(settle, signal);
    const el = find() || first;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 28);
    const L = layer();
    L.innerHTML = "";
    const ptr = document.createElement("div");
    ptr.className = "absolute left-0 top-0 transition-transform ease-in-out";
    ptr.style.transitionDuration = `${glide}ms`;
    ptr.innerHTML = touch
      ? `<div style="margin-left:-${TIP_X}px;margin-top:-${TIP_Y}px;transform-origin:${TIP_X}px ${TIP_Y}px">${HAND_SVG}</div>`
      : `<svg width="28" height="34" viewBox="0 0 28 34" class="drop-shadow-lg"><path d="M2 2 L2 26 L8.5 20 L13 31 L18 29 L13.5 18.5 L22 18.5 Z" fill="#fff" stroke="#064e3b" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
    // Start low on the screen, a little to the side of the target (the hand comes up from near the bottom edge)
    const startX = Math.min(window.innerWidth - 40, Math.max(40, x + (x < window.innerWidth / 2 ? 140 : -140)));
    const startY = touch ? Math.min(window.innerHeight - 30, y + 260) : Math.min(window.innerHeight - 60, y + 220);
    ptr.style.transform = `translate(${startX}px, ${startY}px)`;
    L.appendChild(ptr);
    await sleep(50, signal);
    ptr.style.transform = `translate(${x}px, ${y}px)`;
    await sleep(glide + 50, signal);
    const ring = document.createElement("div");
    ring.className = "tour-ripple absolute w-12 h-12 -ml-6 -mt-6 rounded-full border-4 border-emerald-500";
    ring.style.left = `${x}px`; ring.style.top = `${y}px`;
    ring.style.animationDuration = `${tap}ms`;
    L.insertBefore(ring, ptr); // the ripple spreads out from under the fingertip
    if (touch) ptr.firstElementChild.classList.add("tour-press");
    await sleep(tap, signal);
  }

  function clearLayer() {
    const L = document.getElementById("tour-layer");
    if (L) L.innerHTML = "";
  }

  // Stop whatever is running (any tap, click or key press does this)
  function stop() {
    if (current) { const c = current; current = null; c.abort(); c.cleanup(); }
  }
  const end = () => { hideBubble(); stop(); }; // the bubble at its end as well
  const step = () => { if (typeof Back !== "undefined") Back.soon(); }; // it's one step for the back button (assets/back.js)

  // Run an animation script; input from the person ends it immediately.
  async function run(script, { onEnd } = {}) {
    stop();
    const ctl = new AbortController();
    const events = ["pointerdown", "keydown", "wheel", "touchstart"];
    const interrupt = (e) => { if (!(e.target && e.target.closest && e.target.closest(".cl-tour, .cl-day"))) stop(); }; // Claudia's box has its own way with taps
    const cleanup = () => {
      events.forEach((t) => window.removeEventListener(t, interrupt, true));
      clearLayer();
      hideCaption();
      if (onEnd) onEnd();
      step();
    };
    const me = { abort: () => ctl.abort(), cleanup };
    current = me;
    step();
    if (typeof Guide !== "undefined") Guide.over(); // what Claudia was saying is over, and she starts over after it
    // Listen after a moment so the tap that started a replay doesn't end it
    setTimeout(() => { if (current === me) events.forEach((t) => window.addEventListener(t, interrupt, true)); }, 250);
    try {
      await script(ctl.signal);
    } catch (e) {
      if (e.name !== "AbortError") console.warn("Tutorial:", e);
      return;
    }
    if (current === me) { current = null; cleanup(); }
  }

  // Today, or the next day in the loaded month that has listings
  function targetDay() {
    const todayKey = toKey(new Date());
    const keys = Object.keys(state.days || {}).filter((k) => k >= todayKey && state.days[k].items.length).sort();
    return keys[0] || null;
  }

  // Tutorial timing (ms). Each message shows in the middle of the screen first, then slides to the bottom while
  // the pointer moves. The day's details show for 3 seconds, then one of its events unfolds for about 5 seconds.
  const T = { start: 400, read: 3000, slide: 900, settle: 700, glide: 2400, tap: 800, details: 3000, glide2: 1800, event: 6500, still: 7000 };

  // A window the tutorial opens focuses its first button (the ×), which then shows a ring, as no finger really tapped
  const unfocus = () => { const el = document.activeElement; if (el && el !== document.body && el.blur) el.blur(); };

  // The second step (Adam, 2026-12-01): in the day's details the pointer taps an event, and its card unfolds.
  const EVENT_TAP = "Tap on any event for further details: start times, expected attendance, demographics of the crowd, etc.";
  const EVENT_CLICK = "Click on any event for further details: start times, expected attendance, demographics of the crowd, etc.";
  // Conventions if the day has them (Adam's example), otherwise its biggest event (the everyday-visitor listings
  // are under Miscellaneous), otherwise the first card
  function eventCard() {
    const cards = [...document.querySelectorAll("#modal-events > details")];
    const cat = (c) => ((c.querySelector("summary .rounded-full") || {}).textContent || "").trim();
    return cards.find((c) => cat(c) === "Conventions") || cards.find((c) => cat(c) !== "Miscellaneous") || cards[0] || null;
  }
  // Unfold the card and scroll the window so it starts just under the window's heading
  const modalScroll = (top) => { const m = document.getElementById("modal"); if (m) m.scrollTo({ top: Math.max(0, top), behavior: reducedMotion() ? "auto" : "smooth" }); };
  function unfold(card) {
    card.open = true;
    const m = document.getElementById("modal"), head = m && m.querySelector(".sticky");
    if (m) modalScroll(m.scrollTop + card.getBoundingClientRect().top - (head ? head.getBoundingClientRect().bottom : 0) - 8);
  }
  // Then, if the crowd profile is long, scroll on until the attendance, the market impact (the times) and the
  // location show above the caption
  function showRows(card) {
    const m = document.getElementById("modal"), cap = document.getElementById("tour-caption");
    const rows = card.querySelector("dl"), tag = rows && rows.nextElementSibling && rows.nextElementSibling.tagName === "P" ? rows.nextElementSibling : rows;
    if (!m || !rows) return;
    const limit = cap && !cap.classList.contains("hidden") ? cap.getBoundingClientRect().top - 12 : window.innerHeight - 12;
    const by = tag.getBoundingClientRect().bottom - limit;
    if (by > 0) modalScroll(m.scrollTop + by);
  }
  async function showEvent(signal, still) {
    const card = eventCard();
    if (!card) return;
    const text = isTouch() ? EVENT_TAP : EVENT_CLICK;
    if (still) {
      unfold(card); showCaption(text, { line: "intro-event" });
      await sleep(T.still / 2, signal); showRows(card); await sleep(T.still / 2, signal);
      await told(signal);
      return;
    }
    showCaption(text, { center: true, line: "intro-event" });
    await sleep(T.read, signal);
    moveCaptionDown(T.slide);
    await pointTo(card.querySelector("summary .underline") || card.querySelector("summary"), signal, { settle: 500, glide: T.glide2, tap: T.tap });
    clearLayer();
    unfold(card);
    await sleep(T.event / 2, signal);
    showRows(card);
    await sleep(T.event / 2, signal);
    await told(signal);
  }

  // When the tutorial has played to its end (not when a tap stopped it early): a bubble in the middle of the
  // screen with ▶️ Replay and ❎ Close, which closes by itself after 8 seconds (Adam, 2026-12-01). A tap or key
  // anywhere else closes it too.
  const BUBBLE_MS = 8000;
  function hideBubble(fade = false) {
    const el = document.getElementById("tour-end");
    window.removeEventListener("pointerdown", outside, true);
    window.removeEventListener("keydown", onKey, true);
    if (!el) return;
    clearTimeout(el._t);
    el.removeAttribute("id");
    if (!fade || reducedMotion()) return el.remove();
    el.style.transition = "opacity 400ms ease-in";
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 450);
  }
  function outside(e) { const el = document.getElementById("tour-end"); if (el && !el.contains(e.target)) { hideBubble(); step(); } }
  function onKey(e) { if (e.key === "Escape") { hideBubble(); step(); } }
  function endBubble() {
    hideBubble();
    const el = document.createElement("div");
    el.id = "tour-end";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "Tutorial");
    el.className = "fixed z-[80] flex gap-3 rounded-2xl bg-emerald-900 px-4 py-3 shadow-2xl";
    el.style.cssText = "left:50%;top:50%;transform:translate(-50%,-50%);white-space:nowrap";
    const button = (act, label) => `<button type="button" data-tour="${act}" class="min-h-11 rounded-xl bg-white px-4 py-2 text-base font-semibold text-emerald-900">${label}</button>`;
    el.innerHTML = button("replay", "▶️ Replay") + button("close", "❎ Close");
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-tour]");
      if (!b) return;
      hideBubble();
      step();
      if (b.dataset.tour === "replay") playTutorial({ replay: true, again: true });
    });
    if (!reducedMotion()) {
      el.style.opacity = "0";
      requestAnimationFrame(() => { el.style.transition = "opacity 300ms ease-out"; el.style.opacity = "1"; });
    }
    document.body.appendChild(el);
    el._t = setTimeout(() => { hideBubble(true); step(); }, BUBBLE_MS);
    setTimeout(() => {
      if (document.getElementById("tour-end") !== el) return;
      window.addEventListener("pointerdown", outside, true);
      window.addEventListener("keydown", onKey, true);
    }, 0);
  }

  // More steps after the day's details, set by the new version (redesign.js: its Estimated Sales tab, then a day
  // there; 2026-12-01). before() runs as the tutorial starts, after(signal, { key }) once the day's details close,
  // onEnd() whenever it ends, finished or stopped by a tap. Without it the tutorial ends with the day's details.
  let ext = null;
  const extend = (x) => { ext = x; };

  // again: from Replay, so Claudia is on or muted as she was a moment ago
  function playTutorial({ replay = false, again = false } = {}) {
    hideBubble();
    if (!replay) ls.set(SEEN_KEY, new Date().toISOString()); // set when it starts, so a reload doesn't replay it
    const caption = isTouch() ? CAPTION_TAP : CAPTION_CLICK;
    let openedModal = false, finished = false;
    if (ext && ext.before) ext.before({ replay });
    return run(async (signal) => {
      if (typeof Guide !== "undefined") Guide.intro.begin(again); // before anything is waited for: sound has to start in the tap that got here
      if (state.offset !== 0) { await showMonth(0); }
      const key = targetDay();
      const sel = key && `[data-date="${key}"]`;
      const still = reducedMotion() || !sel || !document.querySelector(sel);
      if (still) {
        showCaption(caption, { center: true, line: "intro-day", at: sel });
        await sleep(T.still, signal);
      } else {
        await sleep(T.start, signal);
        showCaption(caption, { center: true, line: "intro-day", at: sel }); // read it in the middle of the screen first
        await sleep(T.read, signal);
        moveCaptionDown(T.slide);               // then it slides down out of the way
        await pointTo(sel, signal, { settle: T.settle, glide: T.glide, tap: T.tap });
        clearLayer();
        openModal(key);
        openedModal = true;
        unfocus();
        await sleep(T.details, signal);
      }
      await told(signal);
      if (key && state.days[key]) {
        if (!openedModal) { openModal(key); openedModal = true; unfocus(); } // reduced motion: the day opens without the pointer
        await showEvent(signal, still);
      }
      if (ext && ext.after) {
        if (openedModal) { closeModal(); openedModal = false; }
        clearLayer();
        await ext.after(signal, { key });
      }
      finished = true;
    }, { onEnd: () => {
      if (openedModal) closeModal();
      if (ext && ext.onEnd) ext.onEnd();
      if (typeof Guide !== "undefined") Guide.intro.end();
      if (finished) endBubble();
    } });
  }

  return { on: () => !!current || !!document.getElementById("tour-end"), hasSeen, playTutorial, extend, pointTo, showCaption, moveCaptionDown, hideCaption, clearLayer, run, stop, end, sleep, told, isTouch, reducedMotion };
})();
