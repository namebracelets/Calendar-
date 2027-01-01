// WWOZ 90.7 FM, New Orleans' community radio station, in the calendar: the music note between the two tabs.
//  - Adam, 2026-12-28, 2:51 PM: "I think I might like a music-note icon in the little area of empty space between the two tabs
//    on the calendar ... Whenever Claudia is speaking, the WWOZ volume should either be muted or lowered to such a low level that
//    it would not distract from what she's saying."
//  - It's off until somebody taps the note (Adam, 2026-12-29, 1:12 AM: "Let's start with that and change if necessary"; for a
//    day it began by itself): on most phones it would cut off a vendor's own music. Their choice is kept on the device
//    (fm:radio), so once it's on, it comes back on the next visit. Browsers let a page make sound only after somebody has tapped
//    or typed on it, so then it starts with the first tap anywhere, fading in (with data saver on, only with a tap on the note).
//  - The icon (same message): "a small red circle around the music note, and a different color inside than the background between
//    the two tabs, and maybe a little shadow/shading to help it appear to pop off the page.  When the music is off, the line/slash
//    could be the same red color, completing the traditional [no] symbol."
//  - Until the note is tapped (Adam, Dec 28, 4:11 PM: "how ... in a limited space, we can make it clear that the user would click
//    that icon to toggle the music on and off"; Dec 29, 8:32 AM: "continue to briefly appear every time a user opens the
//    app/webpage until they tap/click it the first time"): a small bubble under it says so for a few seconds, over the names of the
//    days, each time the calendar is opened, or opened again after a while in the background. After their first tap it says how to
//    undo it, once, and never comes back.
//  - While it's off, nothing is downloaded; on, it takes about 1 MB a minute.
//  - Only while the calendar is on screen (Adam, 4:23 PM: "when a user closes the app or webpage, or even if they just navigate to
//    a different app or webpage, leaving our calendar open in the background, I would like WWOZ broadcast to pause, and only
//    continue when they bring our app/webpage back on-screen again"). The connection closes meanwhile, so nothing is downloaded.
//    If the phone stops it with the calendar on screen (a call), it stays off until the next tap on the note.
//  - The address is the one WWOZ gives out on its help page (wwoz.org/programs/streams), then its stream servers', the second
//    being the one its own web player uses. Only sound comes from there, never code: the page's security policy names them.
//  - On computers the sound is handed over piece by piece (pour), because Microsoft Edge takes in a whole megabyte, almost a minute
//    of radio, before it starts an ordinary player: 53 seconds on Adam's laptop, against 1.3 this way (2026-12-30, "the WWOZ feed
//    didn't work on the laptop"). Phones start the ordinary way at once, so they keep it, with the other way behind it.
const Radio = (() => {
  const SERVERS = ["https://wwoz-sc.streamguys1.com/wwoz-hi.mp3", "https://wwoz.streamguys1.com/wwoz-hi.mp3"];
  const plain = (url, wait = 15) => ({ url, wait }), poured = (url) => ({ url, wait: 15, pour: true });
  const POURS = (() => { try { return MediaSource.isTypeSupported("audio/mpeg") && typeof ReadableStream === "function"; } catch { return false; } })();
  const PLAIN = ["https://wwoz.org/listen/hi", ...SERVERS].map((u) => plain(u)), POUR = POURS ? SERVERS.map(poured) : [];
  const WAYS = BY_MOUSE && POURS ? [...POUR, plain("https://wwoz.org/listen/hi", 75)] : [...PLAIN, ...POUR]; // the last one waits for Edge's megabyte
  const ENOUGH = 100000; // after this long with no sound, it says so instead of going around again
  const KEY = "fm:radio", LOW = 0.04, NAME = "WWOZ 90.7 FM";
  const CSS = `
    #radio { position: absolute; z-index: 4; left: 43%; top: -5px; width: 14%; height: calc(100% + 5px); display: flex; align-items: flex-end; justify-content: center; padding: 0 0 7px; border: 0; background: none; color: #581c87; cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
    body.fit #radio { padding-bottom: 5px; }
    #radio svg { width: 32px; height: 32px; display: block; overflow: visible; filter: drop-shadow(0 2px 1.5px rgba(40,10,0,.42)); transition: transform .15s, filter .15s; }
    body.fit #radio svg { width: 28px; height: 28px; }
    #radio .air { display: block; --drift: 1.8px; animation: barely 6.5s ease-in-out infinite; }
    body.covered #radio .air { animation-play-state: paused; }
    #radio:active svg { transform: translateY(1.5px) scale(.94); filter: drop-shadow(0 .5px .5px rgba(40,10,0,.5)); }
    #radio:hover { color: #7e22ce; }
    #radio:focus-visible { outline: 2px solid #1e3a8a; outline-offset: -2px; border-radius: 8px; }
    #radio .line { opacity: 1; transition: opacity .15s; }
    #radio.on .line, #radio.wait .line { opacity: 0; }
    #radio-tip { position: absolute; z-index: 30; left: 50%; top: 100%; transform: translateX(-50%); width: max-content; max-width: min(250px, 78vw); padding: 7px 11px; border: 0; border-radius: 11px; background: #581c87; color: #fff; font-family: inherit; font-size: 13px; font-weight: 600; line-height: 1.3; text-align: center; box-shadow: 0 5px 16px rgba(0,0,0,.35), 0 0 0 1.5px #ffc72c; cursor: pointer; opacity: 0; transition: opacity .3s; }
    #radio-tip.in { opacity: 1; }
    #rd-tabs.tipped { z-index: 6; } /* above the drifting windows */
    #radio-tip::before { content: ""; position: absolute; left: 50%; top: -7px; width: 12px; height: 12px; margin-left: -6px; background: #581c87; border: solid #ffc72c; border-width: 1.5px 0 0 1.5px; transform: rotate(45deg); }
    #radio.tip svg { animation: radio-sway 1.1s ease-in-out infinite; transform-origin: 40% 90%; }
    @keyframes radio-sway { 0%, 100% { transform: rotate(-9deg); } 50% { transform: rotate(9deg); } }
    #radio.wait svg { animation: radio-wait 1s ease-in-out infinite alternate; }
    @keyframes radio-wait { to { opacity: .35; } }
    @media (prefers-reduced-motion: reduce) { #radio.wait svg { animation: none; opacity: .6; } #radio.tip svg, #radio .air { animation: none; } }`;
  // Lit from above: a lighter top on the red ring, a shine on the disc. The slash runs the way it does on a no-entry sign
  const NOTE = `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="wz-red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2463c"/><stop offset="1" stop-color="#c31818"/></linearGradient>
    <radialGradient id="wz-in" cx=".42" cy=".28" r=".8"><stop offset="0" stop-color="#fffdf5"/><stop offset=".55" stop-color="#ffefb8"/><stop offset="1" stop-color="#ffd566"/></radialGradient></defs>
    <circle cx="20" cy="20" r="17" fill="url(#wz-in)" stroke="url(#wz-red)" stroke-width="4.2"/>
    <path d="M5.6 13.6A15.8 15.8 0 0 1 34.4 13.6" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.1" stroke-linecap="round"/>
    <g fill="currentColor" transform="translate(5 3) scale(1.36)"><ellipse cx="8.4" cy="18.2" rx="4.4" ry="3.4" transform="rotate(-20 8.4 18.2)"/><path d="M10.6 18V2.6h2.2c.4 3.3 6 4.3 6 9.3 0 1.7-.7 3.1-1.5 4.1.4-3.7-2.1-5.1-4.5-5.7V18z"/></g>
    <path class="line" d="M8.6 8.6 31.4 31.4" fill="none" stroke="url(#wz-red)" stroke-width="4.2"/></svg>`;

  const here = {}; // the same for this visit, where the browser keeps nothing
  const saved = () => { try { return { ...here, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return here; } };
  const save = (o) => { Object.assign(here, o); try { localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...o })); } catch { /* storage blocked */ } };
  let button = null, sound = null, state = "off"; // off, wait (connecting) or on
  let asked = false; // tapped on, this visit
  let from = 0, turn = 0, tries = 0, began = 0, away = false, gaveUp = false, hushed = false, last = ""; // last: what went wrong, for the test copy
  let flow = null; // while it's poured: what stops it
  let grace = 0, stuck = 0, ramp = 0, unhush = 0;
  const chosen = () => saved().on; // 1 or 0 once somebody has tapped the note, else undefined
  const thrifty = () => !!(navigator.connection && navigator.connection.saveData);
  const wanted = () => asked || (chosen() === 1 && !thrifty());
  // iPhones and iPads don't let a page set the volume: there it's muted while Claudia speaks
  const dial = (() => { try { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; } catch { return false; } })();

  function draw() {
    if (!button) return;
    button.className = `${state === "on" ? "on" : state === "wait" ? "wait" : ""}${tip ? " tip" : ""}`;
    button.setAttribute("aria-pressed", String(state !== "off"));
    const text = state === "on" ? `${NAME} is playing. ${tapWords("Tap")} to mute it` : state === "wait" ? `${NAME} is starting` : `Listen to ${NAME}, New Orleans' community radio`;
    button.title = text;
    button.setAttribute("aria-label", text);
    if (navigator.mediaSession) navigator.mediaSession.playbackState = state === "on" ? "playing" : "none";
  }
  // ---------------------------------------------------------------- until it's tapped: what the note is for
  let tip = null, tipEnd = 0;
  const word = () => (window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches ? "Click" : "Tap");
  function hush() { clearTimeout(tipEnd); if (!tip) return; const t = tip; tip = null; t.classList.remove("in"); setTimeout(() => { t.remove(); if (!tip) button.parentElement.classList.remove("tipped"); }, 350); draw(); }
  function show(text, ms) {
    const fresh = !tip;
    if (fresh) {
      tip = document.createElement("button");
      tip.type = "button";
      tip.id = "radio-tip";
      tip.tabIndex = -1;
      tip.addEventListener("click", toggle); // a tap on the bubble is meant for the note
      button.parentElement.appendChild(tip);
      button.parentElement.classList.add("tipped");
    }
    tip.textContent = text;
    if (fresh) requestAnimationFrame(() => tip && tip.classList.add("in"));
    clearTimeout(tipEnd);
    tipEnd = setTimeout(hush, ms);
    draw();
  }
  const busy = () => document.body.style.overflow === "hidden" || (typeof Tour !== "undefined" && Tour.on()); // another window or the tour is open
  let asking = 0; // the wait for a moment to say it
  function invite(tries = 0) {
    clearTimeout(asking);
    if (chosen() !== undefined || !button || tip) return;
    if (busy() || document.hidden) { if (tries < 40) asking = setTimeout(() => invite(tries + 1), 3000); return; }
    show(`${word()} for live New Orleans music`, 9000);
  }
  // Phones keep an app in the background for hours: opened again after five minutes, that counts as opening it
  let left = 0;
  document.addEventListener("visibilitychange", () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > 3e5) asking = setTimeout(invite, 1500); });

  const say = (text) => { if (typeof Redesign !== "undefined" && Redesign.toast) Redesign.toast(text); };

  // ---------------------------------------------------------------- the sound
  function level(to, ms) {
    clearInterval(ramp);
    if (!sound) return;
    if (!dial) { sound.muted = to > 0 && to < 1; return; }
    const start = sound.volume, t0 = performance.now();
    if (!ms) { sound.volume = to; return; }
    ramp = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); sound.volume = start + (to - start) * k; if (k === 1) clearInterval(ramp); }, 30);
  }
  function cut() { // the connection closes, so nothing more is downloaded
    clearTimeout(grace); clearTimeout(stuck);
    if (flow) { flow.abort(); flow = null; }
    if (!sound) return;
    sound.pause();
    sound.removeAttribute("src");
    sound.load();
  }
  function make() {
    sound = new Audio();
    sound.preload = "none";
    const live = () => !!sound.getAttribute("src");
    const patience = () => { const { wait } = WAYS[from]; clearTimeout(stuck); stuck = setTimeout(() => { if (live() && state !== "off") lost(`no sound for ${wait} seconds`); }, wait * 1000); };
    sound.addEventListener("playing", () => {
      if (!live() || state === "off") return;
      clearTimeout(stuck); tries = 0; gaveUp = false; last = ""; state = "on"; draw(); session();
      if (hushed) level(LOW, 0); // she began while it was still loading
      else if (!sound.muted && dial && sound.volume < 1) level(1, 1500);
    });
    sound.addEventListener("waiting", patience);
    sound.addEventListener("loadstart", () => { if (live()) patience(); });
    sound.addEventListener("ended", () => { if (live() && state !== "off") lost("the stream ended"); });
    sound.addEventListener("error", () => { if (live() && state !== "off") lost(`error ${sound.error ? sound.error.code : "?"} ${sound.error && sound.error.message ? sound.error.message : ""}`.trim()); });
    sound.addEventListener("pause", () => { if (live() && state === "on") { state = "off"; last = "the phone paused it"; draw(); } });
    sound.addEventListener("play", () => { if (live() && state === "off") { state = "wait"; draw(); } });
  }
  // The sound piece by piece: a minute behind is dropped, and after a hiccup it catches up with the live program
  function pour(url, me) {
    const stop = (flow = new AbortController()), box = new MediaSource(), link = URL.createObjectURL(box), mine = () => me === turn && !stop.signal.aborted;
    const settled = (part) => new Promise((ok, no) => { part.addEventListener("updateend", ok, { once: true }); part.addEventListener("error", () => no(new Error("not sound")), { once: true }); });
    box.addEventListener("sourceopen", async () => {
      URL.revokeObjectURL(link);
      try {
        const part = box.addSourceBuffer("audio/mpeg"), r = await fetch(url, { signal: stop.signal, cache: "no-store", credentials: "omit" });
        if (!r.ok || !/^audio\//.test(r.headers.get("content-type") || "")) throw new Error(`answer ${r.status}`);
        for (const reader = r.body.getReader(); mine();) {
          const { done, value } = await reader.read();
          if (done) throw new Error("the stream ended");
          if (!mine()) return;
          part.appendBuffer(value);
          await settled(part);
          if (!mine() || !part.buffered.length) continue;
          const at = sound.currentTime, end = part.buffered.end(part.buffered.length - 1);
          if (end - at > 45) sound.currentTime = end - 4;
          if (at - part.buffered.start(0) > 120) { part.remove(0, at - 60); await settled(part); }
        }
      } catch (e) { if (mine() && state !== "off") lost(e.message || e.name); }
    }, { once: true });
    return link;
  }
  async function start(tapped) {
    const me = ++turn;
    clearTimeout(grace);
    if (!sound) make();
    state = "wait"; draw();
    if (!tries) began = performance.now();
    if (flow) { flow.abort(); flow = null; }
    sound.src = WAYS[from].pour ? pour(WAYS[from].url, me) : WAYS[from].url;
    sound.muted = false;
    level(hushed ? LOW : tapped ? 1 : 0, 0); // by itself it fades in, once it plays
    try { await sound.play(); } catch (e) {
      if (me !== turn || state === "off" || e.name === "AbortError") return;
      if (e.name === "NotAllowedError") { cut(); state = "off"; last = "waiting for a tap"; draw(); return void firstTap(); }
      lost(e.name);
    }
  }
  function lost(why) { // the next way, twice around, then it gives up
    turn++;
    last = `${why} (${WAYS[from].pour ? "poured, " : ""}${WAYS[from].url})`;
    cut();
    from = (from + 1) % WAYS.length;
    if (++tries < WAYS.length * 2 && performance.now() - began < ENOUGH) { state = "wait"; draw(); clearTimeout(stuck); stuck = setTimeout(() => { if (state === "wait") start(); }, tries < WAYS.length ? 0 : 4000); return; }
    tries = 0; state = "off"; draw();
    gaveUp = true;
    if (chosen() === 1) say(`${NAME} can't be reached right now. ${tapWords("Tap")} the music note to try again.`);
  }
  function stop() { // quiet at once; the connection stays a few seconds, in case of another tap
    state = "off"; draw();
    if (sound) { clearInterval(ramp); sound.muted = true; }
    clearTimeout(grace); clearTimeout(stuck);
    grace = setTimeout(cut, 12000);
  }
  function toggle() {
    unarm();
    gaveUp = false; tries = 0;
    const first = chosen() === undefined;
    if (first) setTimeout(() => show(state === "off" ? `Muted. ${word()} again for music` : `${NAME}. ${word()} again to mute`, 3800), 0); else hush();
    if (state !== "off") { asked = false; save({ on: 0 }); return stop(); }
    asked = true;
    save({ on: 1 });
    if (sound && sound.getAttribute("src") && !sound.paused) { clearTimeout(grace); state = sound.readyState > 2 ? "on" : "wait"; sound.muted = false; level(hushed ? LOW : 1, 0); draw(); return; }
    start(true);
  }
  function session() {
    if (!navigator.mediaSession || !window.MediaMetadata) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: NAME, artist: "New Orleans", artwork: [{ src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }] });
    for (const [k, f] of [["play", () => { if (state === "off") toggle(); }], ["pause", () => { if (state !== "off") toggle(); }], ["stop", () => { if (state !== "off") toggle(); }]]) try { navigator.mediaSession.setActionHandler(k, f); } catch { /* not offered */ }
  }

  // ---------------------------------------------------------------- when it starts, and when it's quiet
  const GESTURES = ["touchend", "click", "keydown"]; // the ones browsers take as a yes to sound
  let armed = false;
  const tap = (e) => { if (button && e.target instanceof Node && button.contains(e.target)) return; unarm(); if (wanted() && state === "off") start(); };
  function firstTap() { if (armed) return; armed = true; for (const k of GESTURES) addEventListener(k, tap, { capture: true, passive: true }); }
  function unarm() { armed = false; for (const k of GESTURES) removeEventListener(k, tap, true); }
  const leave = () => { if (state === "off") return; away = true; state = "off"; cut(); draw(); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) leave(); else if (away) { away = false; if (wanted()) start(); } });
  addEventListener("pagehide", leave);
  addEventListener("pageshow", (e) => { if (e.persisted && away && !document.hidden) { away = false; if (wanted()) start(); } }); // back from another page, with this one kept as it was
  addEventListener("online", () => { if (gaveUp && state === "off" && wanted() && !document.hidden) { gaveUp = false; start(); } });
  // assets/ask-claudia.js says what she's doing
  document.addEventListener("claudia", (e) => {
    const v = e.detail === "speaking";
    if (v === hushed) return;
    hushed = v;
    clearTimeout(unhush);
    if (state !== "on") return;
    // Most of the way down at once: her first word is also when a phone is busiest, and the rest of the fade can come late
    if (v) { if (dial) sound.volume = Math.max(LOW, sound.volume * 0.3); level(LOW, 250); } else unhush = setTimeout(() => { if (state === "on" && !hushed) level(1, 1200); }, 500);
  });

  function place() {
    const next = document.getElementById("rd-tab-sales");
    if (!next || button) return;
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    button = document.createElement("button");
    button.type = "button";
    button.id = "radio";
    button.innerHTML = `<span class="air">${NOTE}</span>`; // it floats a tiny bit in its place (Adam, 2026-12-30, 2:41 AM; "barely" is in index.html)
    button.addEventListener("click", toggle);
    next.before(button); // between the two, for the keyboard too
    draw();
    setTimeout(invite, 2600);
    if (!wanted()) return; // nothing plays until the note is tapped, or was on their last visit
    const go = () => setTimeout(() => { if (state === "off" && wanted() && !document.hidden) start(); }, 800); // the calendar first
    if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
    firstTap();
  }
  return { place, _status: () => ({ tip: tip ? tip.textContent : "", state, chosen: chosen(), wanted: wanted(), hushed, volume: sound ? (sound.muted ? 0 : sound.volume) : null, last, armed, way: WAYS[from].pour ? "poured" : "plain", from: WAYS[from].url }) };
})();
