// Claudia as a guide: her hello, what she says when she's tapped on the calendar, and her reading of a day's details.
// (Adam, 2026-12-28, 4:11 PM: "when someone taps/clicks anything that summons Claudia for the first time, I would like her to
// say "Hi, I'm Claudia". When someone taps/clicks the floating "Tap/Click for AI" box for the first time on the "Event
// Calendar", I would like Claudia to say something like "Tap/Click a day on the calendar to hear about the estimated foot traffic
// and the events driving those crowds, or tap/click me again to ask something more specific", at which point, the user could be
// taken to the "Ask AI" page. If they click on a specific day, Claudia could stay in a little box placed in whatever empty space
// exists on the window we currently use for the day's details, but always on screen - if the user scrolls down, she could drift
// down to wherever the most empty space is. The exception to this would be if the user mutes her by clicking a little speaker icon
// with a line/slash protruding from the top-right corner of her box, or by holding & swiping her up on the screen, at which point
// she can go back up towards the empty space she landed originally.")
//  - A tap on her on a calendar gets what that calendar's days hold (the long version once, then a short one), with the words in
//    a bubble too, for a phone without sound. Then the next day that's tapped is read aloud, or the next tap on her opens the Ask
//    AI window. Back on the calendar it all starts over (Adam, 2026-12-29, 8:32 AM: "if they tap/click another day, we should not
//    assume that they want the summary spoken aloud ... and if they tap/click the "Tap/Click for AI" box, we should not assume
//    they want to go to "Ask AI" - the message should play again").
//  - Nobody who hasn't called her hears a word: in their days' windows there's a button instead (Adam, 2026-12-29, 1:12 AM: "if
//    someone just navigates straight to a day's details without tapping Claudia first, we should still have a button to allow the
//    user to have Claudia read or summarize the details").
//  - After the summary she asks whether they'd like to hear more about who's coming, with a Yes and a No. On a yes the details
//    unfold and she describes every crowd, with the one she's at marked and in view (8:32 and 8:55 AM). The sentences are in
//    assets/crowds.js.
//  - She's quiet as soon as the calendar is closed or left. Back again, a tap has her start that part from its beginning.
//  - What she says when tapped is recorded (assets/lines/), so it comes at once. A day is read in her own voice, made on the
//    device: the first time, a button asks before it downloads that (75 MB).
//  - What she reads is worked out here from the calendar's figures, so it costs nothing (a first try: Adam will say how he wants it).
const Guide = (() => {
  const KEY = "fm:claudia"; // hi, events, sales: what she has said on this device before (with assets/ask-claudia.js's own notes)
  const $ = (id) => document.getElementById(id);
  const her = () => (typeof AskClaudia !== "undefined" ? AskClaudia : null);
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...o })); } catch { /* storage blocked */ } };
  const calm = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const mouse = !!(window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches);
  const T = mouse ? "Click" : "Tap", t = T.toLowerCase();
  // Her recorded lines, word for word as recorded: a changed word needs a new recording (claude/tools/claudia_voice/make_lines.py)
  const LINES = {
    hello: "Hi, I'm Claudia.",
    "events-first": `${T} a day on the calendar to hear about the estimated foot traffic and the events driving those crowds, or ${t} me again to ask something more specific.`,
    "sales-first": `${T} a day on the calendar to hear about sales estimates based on the day's crowds, and your prior experience with similar crowds, or ${t} me again to ask something more specific.`,
    events: `${T} a day to hear the stats, or ${t} me again to ask a question.`,
    sales: `${T} a day to hear its estimated sales, or ${t} me again to ask a question.`,
    voice: mouse ? "I can read this day to you. Click the button to get my voice. You only need to do that once."
      : "I can read this day to you. Tap the button to get my voice. You only need to do that once, and Wi-Fi is best.",
    moment: "Sure, let me look at that day. One moment.",
    more: "Would you like to hear more details about who's coming to the market?",
    "more-past": "Would you like to hear more details about who came to the market?",
    // Adam's own words
    method: `If you'd like to see the methodology of how we arrived at these predictions, you can ${t} the link at the bottom of the details. Those metrics are data-heavy, and they are easier to digest by reading them, rather than having a robot recite them.`,
  };
  const file = (name) => (/^(?:hello|moment|more|more-past)$/.test(name) ? name : `${name}-${t}`);

  const CSS = `
    .cl-says { position: fixed; z-index: 45; width: max-content; max-width: min(280px, calc(100vw - 20px)); padding: 9px 13px; border-radius: 14px; background: #fff; color: #1c1917; font-size: 14px; line-height: 1.4; box-shadow: 0 8px 26px rgba(0,0,0,.32), 0 0 0 2px #ffc72c; pointer-events: none; opacity: 0; transition: opacity .25s; }
    .cl-says.in { opacity: 1; }
    .cl-slot { float: right; position: relative; width: calc(var(--cw) / var(--dd, 1)); height: calc(var(--ch) / var(--dd, 1)); margin: 0 2px 8px 14px; }
    .cl-in { display: flow-root; }
    .cl-day { position: absolute; left: 0; top: 0; z-index: 6; width: var(--cw); height: var(--ch); zoom: calc(1 / var(--dd, 1)); touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    .cl-day.out { position: fixed; z-index: 70; zoom: 1; }
    .cl-day.glide { transition: transform .75s cubic-bezier(.3,.7,.3,1); }
    .cl-day-win { position: relative; display: block; width: 100%; height: calc(var(--cw) * 1.22); padding: 0; border: 0; border-radius: 12px; overflow: hidden; background: #0b0c11; box-shadow: 0 0 0 2px #ffc72c, 0 4px 14px rgba(0,0,0,.35); cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .cl-day-win > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 42%; -webkit-user-drag: none; }
    .cl-mute { position: absolute; z-index: 3; top: -13px; right: -11px; width: 36px; height: 36px; padding: 0; border: 0; border-radius: 50%; background: none; color: #581c87; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .cl-mute::before { content: ""; position: absolute; inset: -6px; }
    .cl-mute svg { position: relative; width: 36px; height: 36px; display: block; overflow: visible; filter: drop-shadow(0 2px 1.5px rgba(40,10,0,.42)); transition: transform .15s; }
    .cl-mute:active svg { transform: translateY(1px) scale(.95); }
    .cl-mute .line { opacity: 0; transition: opacity .15s; }
    .cl-mute.on .line { opacity: 1; }
    /* What's going on, along the bottom of her picture */
    .cl-note { position: absolute; z-index: 2; left: 0; right: 0; bottom: 0; padding: 14px 1px 5px; background: linear-gradient(transparent, rgba(0,0,0,.82) 45%); color: #fff; font-size: calc(var(--cw) * .15); font-weight: 700; line-height: 1.15; text-align: center; opacity: 0; transition: opacity .25s; pointer-events: none; }
    .cl-note.in { opacity: 1; }
    .cl-get { position: absolute; left: -9px; right: -9px; top: calc(var(--cw) * 1.22 + 6px); min-height: 34px; padding: 3px 2px; border: 0; border-radius: 9px; background: #581c87; color: #fff; font-size: 11px; line-height: 1.2; font-weight: 700; text-align: center; white-space: nowrap; cursor: pointer; }
    .cl-get small { display: block; font-size: 10px; font-weight: 500; }
    .cl-get[disabled] { cursor: default; opacity: .85; }
    .cl-ask { display: flex; align-items: center; gap: 10px; max-width: 100%; min-height: 44px; margin: 10px 0 2px; padding: 4px 15px 4px 5px; border: 0; border-radius: 999px; background: #581c87; color: #fff; font-family: inherit; font-size: min(15px, 4.3vw); font-weight: 700; line-height: 1.2; text-align: left; white-space: nowrap; cursor: pointer; zoom: calc(1 / var(--dd, 1)); -webkit-tap-highlight-color: transparent; }
    .cl-ask:hover { background: #6b21a8; }
    .cl-ask img { flex: none; width: 35px; height: 35px; border-radius: 50%; object-fit: cover; object-position: 50% 24%; box-shadow: 0 0 0 2px #ffc72c; }
    .cl-ask svg { flex: none; width: 21px; height: 21px; }
    /* In the Event Calendar's window it shares the weather's line, so the day's events keep their room on small screens */
    #modal-row:has(.cl-ask) { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 3px 8px; margin-right: -44px; }
    #modal-row > .cl-ask { position: relative; min-height: 30px; margin: -5px 0 -8px auto; padding: 3px 10px 3px 3px; gap: 7px; font-size: 13px; }
    #modal-row > .cl-ask img { width: 24px; height: 24px; box-shadow: 0 0 0 1.5px #ffc72c; }
    #modal-row > .cl-ask svg { width: 17px; height: 17px; }
    @media (max-width: 359.98px) { #modal-row > .cl-ask { font-size: 12.5px; } #modal-row > .cl-ask svg { display: none; } }
    #modal-row > .cl-ask::before { content: ""; position: absolute; inset: -7px 0; } /* easier to hit */
    /* Would they like the details? A yes or a no, beside her */
    .cl-yn { position: absolute; z-index: 5; top: 0; width: max-content; max-width: min(216px, calc(100vw - var(--cw) - 58px)); padding: 11px 12px 12px; border-radius: 15px; background: #fff; color: #1c1917; font-size: 15px; font-weight: 700; line-height: 1.3; text-align: center; box-shadow: 0 9px 28px rgba(0,0,0,.36), 0 0 0 2px #ffc72c; opacity: 0; transform: scale(.92); transition: opacity .2s, transform .2s; }
    .cl-yn.in { opacity: 1; transform: none; }
    .cl-yn.at-left { right: calc(100% + 15px); transform-origin: 100% 30%; }
    .cl-yn.at-right { left: calc(100% + 15px); transform-origin: 0 30%; }
    .cl-yn::before { content: ""; position: absolute; top: 30px; width: 13px; height: 13px; background: #fff; transform: rotate(45deg); }
    .cl-yn.at-left::before { right: -8px; box-shadow: 1.5px -1.5px 0 .5px #ffc72c; }
    .cl-yn.at-right::before { left: -8px; box-shadow: -1.5px 1.5px 0 .5px #ffc72c; }
    .cl-yn div { display: flex; gap: 8px; margin-top: 9px; }
    .cl-yn button { flex: 1; min-width: 64px; min-height: 44px; padding: 0 12px; border: 0; border-radius: 11px; background: #581c87; color: #fff; font-family: inherit; font-size: 16px; font-weight: 700; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .cl-yn button:hover { background: #6b21a8; }
    .cl-yn button + button { background: #ede9f3; color: #3b0764; }
    .cl-yn button + button:hover { background: #ddd3ea; }
    /* The crowd she's describing */
    [data-who-of] [data-who], [data-who-of] { transition: background-color .3s, box-shadow .3s; }
    .cl-now { background: #fde68a; box-shadow: 0 0 0 5px #fde68a; border-radius: 5px; }
    .cl-link { outline: 2.5px solid #7e22ce; outline-offset: 3px; border-radius: 6px; }
    @media (prefers-reduced-motion: reduce) { .cl-day.glide { transition: none; } .cl-yn { transition: none; } }`;
  const SPEAKER = '<path d="M3.5 9.5h3.7L12 5.3v13.4l-4.8-4.2H3.5z" fill="currentColor"/>';
  const ICON = {
    // The music note's sign, with a speaker (Adam, 2026-12-29, 6:33 AM: "make the speaker icon larger, almost filling the circle; and
    // please make the circle red, along with the diagonal line, like we did before")
    sign: `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="cl-red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2463c"/><stop offset="1" stop-color="#c31818"/></linearGradient>
      <radialGradient id="cl-in" cx=".42" cy=".28" r=".8"><stop offset="0" stop-color="#fffdf5"/><stop offset=".55" stop-color="#ffefb8"/><stop offset="1" stop-color="#ffd566"/></radialGradient></defs>
      <circle cx="20" cy="20" r="17" fill="url(#cl-in)" stroke="url(#cl-red)" stroke-width="4.2"/><path d="M5.6 13.6A15.8 15.8 0 0 1 34.4 13.6" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.1" stroke-linecap="round"/>
      <g transform="translate(-2.2 -2) scale(1.1)"><path d="M8.2 15.7h5.2L20.6 9.6v20.8l-7.2-6.1H8.2z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M24.3 15.4a6.6 6.6 0 0 1 0 9.2M27.7 11.7a11.8 11.8 0 0 1 0 16.6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></g>
      <path class="line" d="M8.6 8.6 31.4 31.4" fill="none" stroke="url(#cl-red)" stroke-width="4.2"/></svg>`,
    hear: `<svg viewBox="0 0 24 24" aria-hidden="true">${SPEAKER}<path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  };
  function style() {
    if ($("guide-css")) return;
    const st = document.createElement("style");
    st.id = "guide-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- tapped on the calendar
  // called: the calendar she was tapped on, until a day or another window is opened from it, or it's left; talking: "guide" or
  // "day" while she says one of these
  let called = null, talking = null;
  const which = () => (Redesign._sales() ? "sales" : "events");
  // Another window opened from the calendar, such as YOUR DAYS: back from it, she starts over too. (A day's window has used the
  // tap up by then: it says it's open in the same breath, and this hears of it right after.)
  function watch() {
    if (watch.on || !window.MutationObserver) return;
    watch.on = new MutationObserver((l) => { if (called && l.some((m) => !m.target.classList.contains("hidden"))) over(); });
    for (const id of ["modal", "checkin-modal", "weather-modal"]) if ($(id)) watch.on.observe($(id), { attributes: true, attributeFilter: ["class"] });
  }
  // Called for every tap on her: ask opens the Ask AI window
  function tap(ask) {
    const w = which(), h = her();
    if (!h || called === w || !h.can()) { over(); return ask(); }
    const s = saved(), names = [...(s.hi ? [] : ["hello"]), s[w] ? w : `${w}-first`], text = names.map((n) => LINES[n]).join(" ");
    called = w;
    watch();
    save({ hi: 1, [w]: 1 });
    talking = "guide";
    const mine = says(text);
    if (typeof Floaters !== "undefined") Floaters.hold(true); // she stays where she was tapped while she talks
    h.warm(); // the next tap is probably a day
    h.tell(text, { files: names.map(file) }).then(async (how) => {
      if (how === "stopped") return;
      if (how !== "spoken") await new Promise((ok) => setTimeout(ok, 1500 + text.length * 45)); // no sound here: time to read it
      if (talking === "guide" && bubble === mine) quiet();
    });
  }
  // The first hello, when the Ask AI window is what they open first
  function hello() {
    const h = her();
    if (!h || saved().hi || !h.can()) return;
    save({ hi: 1 });
    talking = "guide";
    h.tell(LINES.hello, { files: ["hello"] }).then(() => { if (talking === "guide") talking = null; });
  }
  function quiet() {
    if (talking) { talking = null; const h = her(); if (h) h.hush(); }
    unsay();
    if (typeof Floaters !== "undefined") Floaters.hold(false);
  }
  // What she said on the calendar no longer holds: they've gone somewhere else from it
  function over() { called = null; if (talking !== "day") quiet(); }
  // The calendar is closed, or left for another app or page (assets/ask-claudia.js says so)
  function gone() {
    over();
    if (!day || !busy()) return;
    day.cut = true; // back again, she says how to go on
    if (talking === "day") { talking = null; her().hush(); }
    day.state = "idle";
    draw();
  }
  document.addEventListener("visibilitychange", () => { const d = day; if (document.hidden || !d || !d.cut) return; d.cut = false; if (!d.box.querySelector(".cl-get")) note(`${T} the speaker`, 9000); });

  // Her words beside her
  let bubble = null;
  function unsay() { if (!bubble) return; const b = bubble; bubble = null; b.classList.remove("in"); setTimeout(() => b.remove(), 300); }
  function says(text) {
    unsay();
    style();
    const at = [...document.querySelectorAll("#desk-right .cl-win, .fl-claudia")].map((e) => e.getBoundingClientRect()).find((r) => r.width), b = document.createElement("div");
    if (!at) return null;
    b.className = "cl-says";
    b.setAttribute("role", "status");
    b.textContent = text;
    document.body.appendChild(b);
    const w = b.offsetWidth, h = b.offsetHeight, side = at.left > innerWidth * 0.6 && at.left - w - 14 > 8;
    const x = side ? at.left - w - 14 : Math.max(10, Math.min(innerWidth - w - 10, at.left + at.width / 2 - w / 2));
    const y = side ? Math.max(8, Math.min(innerHeight - h - 8, at.top + at.height * 0.3)) : at.bottom + h + 14 < innerHeight ? at.bottom + 8 : Math.max(8, at.top - h - 8);
    b.style.left = `${Math.round(x)}px`;
    b.style.top = `${Math.round(y)}px`;
    requestAnimationFrame(() => b.classList.add("in"));
    return (bubble = b);
  }

  // ---------------------------------------------------------------- in a day's window
  let day = null, muted = false; // muted: until the speaker is tapped again
  // part: what she's reading there, the "summary" or the "details"; a tap on her speaker starts it from the beginning
  const box = () => day && day.box;
  // key: the day; sales: the Estimated Sales calendar's window. Called when either window has just been drawn
  // asked: with the button in this window; hello: and that for the first time ever
  function open(key, sales, asked, hello) {
    leave();
    document.querySelectorAll(".cl-ask").forEach((b) => b.remove());
    const mine = asked || called === (sales ? "sales" : "events");
    if (!asked) over();
    if (!her() || !her().can()) return;
    style();
    if (!mine) return button(key, sales);
    muted = false;
    const modal = $(sales ? "checkin-modal" : "modal"), head = sales ? modal.querySelector("[data-checkin-body]") : $("modal-title").parentElement, title = sales ? head.querySelector("h2") : $("modal-title");
    if (!title) return;
    const phone = innerWidth < 640, cw = phone ? Math.round(Math.max(60, Math.min(78, innerWidth * 0.18))) : 104;
    modal.style.setProperty("--cw", `${cw}px`);
    const slot = document.createElement("div"), b = document.createElement("div");
    slot.className = "cl-slot";
    b.className = "cl-day";
    b.innerHTML = `<button type="button" class="cl-day-win" aria-label="Claudia: ask a question"><img src="test-files/claudia.webp" alt="" draggable="false"><span class="cl-note" role="status"></span></button><button type="button" class="cl-mute">${ICON.sign}</button>`;
    slot.appendChild(b);
    title.after(slot);
    head.classList.add("cl-in");
    day = { key, sales, modal, head, slot, box: b, cw, state: "idle", part: "summary", out: false, at: null, see: null, watch: null };
    size(false);
    b.querySelector(".cl-mute").addEventListener("click", (e) => { e.stopPropagation(); if (busy()) mute(); else { muted = false; read(true); } });
    hold(b.querySelector(".cl-day-win"));
    for (const e of ["click", "pointerdown"]) b.addEventListener(e, (x) => x.stopPropagation()); // the window behind closes on a click beside it
    // Always on screen: when the place she stands in scrolls away, she floats
    if (window.IntersectionObserver) { day.see = new IntersectionObserver((l) => { const r = l[l.length - 1].intersectionRatio; if (r < 0.45) floatOut(); else if (r > 0.9) goHome(); }, { threshold: [0, 0.45, 0.9, 1] }); day.see.observe(slot); }
    modal.addEventListener("scroll", scrolled, { passive: true });
    day.watch = new MutationObserver(() => { if (day && (!day.slot.isConnected || day.modal.classList.contains("hidden"))) leave(); }); // closed, or another window in its place
    day.watch.observe(modal, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
    if (!sales) for (const ms of [120, 420]) setTimeout(() => { if (day && day.box === b && !day.out) size(!!b.querySelector(".cl-get")); }, ms); // after the window's own last fitting
    draw();
    her().settle();
    read(asked, hello, asked);
  }
  // For somebody who hasn't called her yet: a button near the top of the day's details
  function button(key, sales) {
    const at = sales ? $("checkin-modal").querySelector("[data-checkin-body] h2") : $("modal-row");
    if (!at || Tour.on()) return; // the tutorial shows this window its own way
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cl-ask";
    b.innerHTML = `<img src="test-files/claudia.webp" alt="" draggable="false"><span>Hear a summary</span>${ICON.hear}`;
    b.setAttribute("aria-label", "Hear a summary from Claudia");
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const first = !saved().hi;
      if (first) save({ hi: 1 });
      open(key, sales, true, first);
    });
    // They may tap it, so she gets ready: her voice, or how she'll ask for it
    const net = navigator.connection, around = $(sales ? "checkin-modal" : "modal");
    if (!(net && net.saveData)) setTimeout(async () => {
      if (!b.isConnected || around.classList.contains("hidden")) return;
      const have = await her().onDevice();
      her().fetch([...(saved().hi ? [] : ["hello"]), have ? "moment" : file("voice")]);
      if (have) her().warm();
    }, 350);
    if (sales) at.after(b); else { at.append(b); if (typeof fitModal === "function") fitModal(); }
  }
  const busy = () => day && (day.state === "loading" || day.state === "speaking");
  // Room for her, and under her for the button that gets her voice
  function size(button) {
    if (!day) return;
    const { modal, slot, cw, sales, head } = day, ch = Math.round(cw * 1.22) + (button ? 42 : 0);
    modal.style.setProperty("--ch", `${ch}px`);
    slot.style.marginRight = sales ? "0px" : `${16 - parseFloat(getComputedStyle(head).paddingRight)}px`;
    // Under the X, with the speaker clear of it. A day's window may shrink to fit the screen, which moves both: a few turns settle it
    const under = () => {
      const x = modal.querySelector(sales ? "[data-checkin-close]" : "#modal-close").getBoundingClientRect(), z = parseFloat(getComputedStyle(modal).getPropertyValue("--dd")) || 1, was = parseFloat(slot.style.marginTop) || 0;
      slot.style.marginTop = `${Math.max(4, was + (x.bottom + 16 - slot.getBoundingClientRect().top) / z).toFixed(1)}px`;
    };
    slot.style.marginTop = "0px";
    under();
    if (!sales && typeof fitModal === "function") for (let i = 0; i < 3; i++) { fitModal(); under(); }
  }
  function leave() {
    if (!day) return;
    const d = day;
    day = null;
    if (d.see) d.see.disconnect();
    if (d.watch) d.watch.disconnect();
    clearTimeout(d.wait);
    clearTimeout(d.back);
    unpoint(d);
    d.modal.removeEventListener("scroll", scrolled);
    d.head.classList.remove("cl-in");
    if (talking === "day") { talking = null; her().hush(); }
    d.slot.remove();
    d.box.remove();
    her().settle(); // back to her place on the calendar
  }
  function draw() {
    if (!day) return;
    const d = day, m = d.box.querySelector(".cl-mute"), quietNow = !busy(), label = quietNow ? "Hear Claudia read this day" : "Mute Claudia";
    m.classList.toggle("on", !quietNow); // the line across it
    m.setAttribute("aria-label", label);
    m.title = label;
    // Nobody's left to wonder: while she gets ready it says so
    clearTimeout(d.soon);
    if (d.state === "loading" && !d.box.querySelector(".cl-get")) d.soon = setTimeout(() => { if (d === day && d.state === "loading") note("One moment…"); }, 350);
    else if (d.noted === "One moment…") note("");
  }
  function note(text, ms) { // along the bottom of her picture
    const d = day, n = d && d.box.querySelector(".cl-note");
    if (!n) return;
    clearTimeout(d.unsay);
    d.noted = text;
    if (text) n.textContent = text;
    n.classList.toggle("in", !!text);
    if (ms) d.unsay = setTimeout(() => { if (d === day && d.noted === text) note(""); }, ms);
  }
  // asked: with a tap on her button (fresh) or her speaker, just now; otherwise because this day was tapped
  async function read(asked, hello, fresh) {
    const d = day, h = her();
    if (!d) return;
    unask(d);
    if (d.part === "details") return describe();
    const from = performance.now(), mine = () => d === day && talking === "day", hears = hearing(d);
    let text = "";
    const words = () => (text ||= h.spoken(d.sales ? readSales(d.key) : readEvents(d.key)));
    talking = "day";
    d.state = "loading";
    draw();
    h.wake(); // while this still is their tap
    const have = await h.onDevice();
    if (!mine()) return;
    if (have) h.warm();
    // Her first words can take a phone several seconds. So a tap on her button gets an answer at once, a recorded one, and they're
    // made meanwhile; and so does the first day of a visit, while her voice gets going
    if (hello) { await h.tell(LINES.hello, { files: ["hello"], ...hears }); if (!mine()) return; } // closed or muted meanwhile
    if (!have) return offer(asked);
    const figures = Promise.race([Redesign.figuresReady ? Redesign.figuresReady() : null, new Promise((ok) => setTimeout(ok, 2500))]);
    if ((asked && fresh) || !h.warmed()) {
      const made = figures.then(() => h.prepare(words(), "warm", 1));
      await h.tell(LINES.moment, { files: ["moment"], ...hears });
      if (!mine()) return;
      d.state = "loading";
      draw();
      await made;
    } else await figures;
    if (!mine()) return;
    took = 0;
    h.fetch([more(d), file("method")]);
    const how = await h.tell(words(), { on: (s) => { if (s === "speaking" && !took) took = Math.round(performance.now() - from); hears.on(s); } });
    if (how === "spoken" && mine()) { d.rows = details(d.key); if (d.rows.some((r) => r.gs.some((g) => g.text || g.parts))) return question(d); }
    done(d, how);
  }
  const hearing = (d) => ({ on: (s) => { if (d === day && talking === "day") { d.state = s === "speaking" ? "speaking" : "loading"; draw(); } } });
  let took = 0, ended = ""; // from the tap to the first word of the day's details, and how the reading ended: for the test copy
  function done(d, how) {
    ended = how;
    if (d !== day || how === "stopped") return;
    if (talking === "day") talking = null;
    d.state = "idle";
    draw();
    if (how !== "spoken") note(how === "blocked" ? `${T} the speaker` : how === "captions" ? "No sound on this device" : "Couldn't load. Try again", 7000);
  }

  // ---- "when she is done with that summary, she should ask if the user would like to hear more details of who's coming to the
  // market; a little box should then pop up with a button for both "Yes" and "No"" (Adam, 2026-12-29, 8:32 AM)
  const more = (d) => (d.key < now() ? "more-past" : "more");
  async function question(d) {
    const h = her(), hears = hearing(d);
    choose(d);
    h.prepare(h.spoken(d.rows[0].text), "warm", 2); // so that a yes is answered at once
    done(d, await h.tell(LINES[more(d)], { files: [more(d)], ...hears }));
  }
  function choose(d) {
    const b = document.createElement("div");
    b.className = "cl-yn";
    b.setAttribute("role", "group");
    b.innerHTML = `<span>More about who${d.key < now() ? " came" : "'s coming"}?</span><div><button type="button">Yes</button><button type="button">No</button></div>`;
    b.setAttribute("aria-label", b.querySelector("span").textContent);
    const [yes, no] = b.querySelectorAll("button");
    yes.addEventListener("click", () => { muted = false; unask(d); d.part = "details"; read(true); });
    no.addEventListener("click", () => { unask(d); if (talking === "day") { talking = null; her().hush(); } d.state = "idle"; draw(); });
    d.box.appendChild(b);
    d.asks = b;
    side(d);
    requestAnimationFrame(() => b.classList.add("in"));
  }
  function unask(d) { if (d.asks) { d.asks.remove(); d.asks = null; } }
  // Beside her where there's room
  function side(d) { if (!d.asks) return; const r = d.box.getBoundingClientRect(), left = r.left > innerWidth - r.right; d.asks.classList.toggle("at-left", left); d.asks.classList.toggle("at-right", !left); }

  // Every crowd of the day, one after another: on screen, with the one she's at marked and in view, and in her words
  async function describe() {
    const d = day, h = her(), hears = hearing(d);
    talking = "day";
    d.state = "loading";
    draw();
    h.wake();
    if (!d.rows) d.rows = details(d.key);
    unfold(d);
    const say = d.rows.map((r) => h.spoken(r.text)), from = [];
    say.reduce((n, x) => { from.push(n); return n + x.split(/\s+/).filter(Boolean).length; }, 0); // the word each one starts with
    let at = -1;
    const how = await h.tell(say.join("\n"), { ...hears, word: (n) => { if (d !== day) return; let k = 0; while (k + 1 < from.length && from[k + 1] <= n) k++; if (k !== at) { at = k; point(d, d.rows[k]); } } });
    if (d !== day || how === "stopped") return; // the marks stay where she stopped
    if (how === "spoken" && talking === "day") {
      link(d);
      const end = await h.tell(LINES.method, { files: [file("method")], ...hears });
      if (d !== day || end === "stopped") return;
      d.part = "summary"; // all said: her speaker starts over
    }
    unpoint(d);
    done(d, how);
  }
  // The crowds' own words on screen: the day's cards unfold. The Estimated Sales window has none, so there they're added
  function unfold(d) {
    if (d.sales && !d.modal.querySelector(".cl-who")) {
      const w = document.createElement("section"), last = d.modal.querySelector('[data-checkin-body] [data-rd="done"]');
      w.className = "cl-who mt-4";
      w.innerHTML = `<h3 class="font-bold text-base">Who${d.key < now() ? " came" : "'s coming"}</h3><div class="mt-2 space-y-3">${dayCardsHtml(d.key)}</div>`;
      if (last) last.parentElement.before(w); else d.head.appendChild(w);
    }
    for (const r of d.rows) for (const e of (r.els = r.gs.map((g) => spotOf(d, g)).filter(Boolean))) for (let x = e.closest("details"); x; x = x.parentElement.closest("details")) x.open = true;
    d.rows.sort((a, b) => (a.els[0] && b.els[0] && a.els[0] !== b.els[0] ? (a.els[0].compareDocumentPosition(b.els[0]) & 4 ? -1 : 1) : 0)); // from the top down, also where one kind's listings share a card
    d.free = false; // whether they've scrolled by themselves: then she leaves the page where they want it
    if (!d.hands) { d.hands = () => { d.free = true; }; for (const e of ["wheel", "touchmove"]) d.modal.addEventListener(e, d.hands, { passive: true }); }
  }
  const spotOf = (d, g) => { const w = d.modal.querySelector(`[data-who-of="${listingNo(g.ev)}"]`); return w && (g.i < 0 ? w : w.querySelector(`[data-who="${g.i}"]`) || w); };
  function point(d, row) {
    d.modal.querySelectorAll(".cl-now").forEach((e) => e.classList.remove("cl-now"));
    for (const e of row.els || []) e.classList.add("cl-now");
    if (row.els && row.els[0]) see(d, row.els[0]);
    if (d.out) { clearTimeout(d.wait); d.wait = setTimeout(drift, 180); } // out of its way, also where the page stays put
  }
  // In view, with its card's name and number above it where there's room
  function see(d, e) {
    if (d.free) return;
    const roof = d.sales ? 14 : d.head.getBoundingClientRect().bottom + 10, floor = innerHeight - 14, r = e.getBoundingClientRect(), card = e.closest("section, details");
    if (!r.height) return; // its card has been folded again
    const top = card ? card.getBoundingClientRect().top : r.top;
    const from = r.bottom - top <= floor - roof ? top : r.top;
    if (from < roof - 4 || r.bottom > floor) d.modal.scrollBy({ top: from - roof, behavior: calm() ? "auto" : "smooth" });
  }
  function link(d) { // "the link at the bottom of the details"
    d.modal.querySelectorAll(".cl-now").forEach((e) => e.classList.remove("cl-now"));
    const e = d.rows.flatMap((r) => r.els || []).pop(), box = e && (e.closest("section, details")), l = box && [...box.querySelectorAll("details > summary")].find((x) => /Methodology/.test(x.textContent));
    if (!l) return;
    l.classList.add("cl-link");
    if (!d.free) { const r = l.getBoundingClientRect(); if (!r.height) return; if (r.bottom > innerHeight - 30 || r.top < 60) d.modal.scrollBy({ top: r.top - innerHeight * 0.55, behavior: calm() ? "auto" : "smooth" }); }
  }
  function unpoint(d) {
    d.modal.querySelectorAll(".cl-now, .cl-link").forEach((e) => e.classList.remove("cl-now", "cl-link"));
    if (d.hands) { for (const e of ["wheel", "touchmove"]) d.modal.removeEventListener(e, d.hands); d.hands = null; }
  }

  // Her voice isn't on this device yet: she says so (recorded; once, and whenever she's asked), and a button gets it. It goes on
  // coming if they leave the calendar meanwhile; she starts to read only if they're there
  function offer(asked) {
    const d = day, h = her();
    let get = d.box.querySelector(".cl-get");
    if (!get) {
      get = document.createElement("button");
      get.type = "button";
      get.className = "cl-get";
      get.innerHTML = "Get my voice<small>75 MB, once</small>";
      get.addEventListener("click", async (e) => {
        e.stopPropagation();
        get.disabled = true;
        muted = false;
        h.hush();
        talking = null;
        h.wake();
        d.state = "idle";
        draw();
        const show = (p) => { if (get.isConnected) get.innerHTML = `Getting it…<small>${Math.min(99, Math.round(p || 0))}%</small>`; };
        show(0);
        const ok = await h.bring(show);
        if (d !== day) return;
        if (!ok) { get.disabled = false; get.innerHTML = "Try again<small>it didn't load</small>"; return; } // no signal just then
        get.remove();
        size(false);
        if (document.hidden) { d.cut = true; return; }
        if (!busy()) read(true);
      });
      d.box.appendChild(get);
      size(true);
    }
    if (get.disabled || (saved().voice && !asked)) { talking = null; d.state = "idle"; return draw(); }
    save({ voice: 1 });
    h.tell(LINES.voice, { files: [file("voice")], on: (s) => { if (d === day && s === "speaking") { d.state = "speaking"; draw(); } } }).then((how) => { if (d !== day || how === "stopped") return; if (talking === "day") talking = null; d.state = "idle"; draw(); });
  }
  function mute() {
    muted = true;
    if (talking === "day") { talking = null; her().hush(); }
    if (day) { unask(day); day.state = "idle"; draw(); goHome(); }
  }

  // Held and swiped up: quiet. A tap: a question
  function hold(win) {
    let from = null, moved = false;
    win.addEventListener("pointerdown", (e) => { from = { x: e.clientX, y: e.clientY }; moved = false; try { win.setPointerCapture(e.pointerId); } catch { /* fine without */ } });
    win.addEventListener("pointermove", (e) => {
      if (!from) return;
      const dy = e.clientY - from.y;
      if (!moved && Math.hypot(e.clientX - from.x, dy) < 8) return;
      moved = true;
      win.style.transform = `translateY(${Math.max(-70, Math.min(8, dy))}px)`;
      win.style.opacity = String(Math.max(0.45, 1 + Math.min(0, dy) / 130));
    });
    const end = (e) => {
      if (!from) return;
      const up = from.y - e.clientY;
      from = null;
      win.style.transition = "transform .25s, opacity .25s";
      win.style.transform = win.style.opacity = "";
      setTimeout(() => { win.style.transition = ""; }, 260);
      if (moved && e.type === "pointerup" && up > 34) mute();
    };
    win.addEventListener("pointerup", end);
    win.addEventListener("pointercancel", end);
    win.addEventListener("click", () => { if (moved) { moved = false; return; } over(); if (day) unask(day); if (talking === "day") { talking = null; her().hush(); if (day) { day.state = "idle"; draw(); } } Redesign.askHome(); });
  }

  // ---- where she stands once her own place has scrolled away: the spot on screen that covers the least
  const put = (d, x, y, glide) => { d.at = { x, y }; setTimeout(() => { if (d === day) side(d); }, glide ? 780 : 0); d.box.classList.toggle("glide", !!glide && !calm()); d.box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };
  function floatOut() {
    if (!day || day.out || muted) return;
    const r = day.box.getBoundingClientRect();
    clearTimeout(day.back);
    day.out = true;
    day.box.classList.add("out");
    day.modal.appendChild(day.box);
    put(day, Math.max(8, r.left), Math.max(14, Math.min(innerHeight - r.height - 8, r.top)), false);
    her().settle();
    drift();
  }
  function goHome() {
    if (!day || !day.out) return;
    const d = day, r = d.slot.getBoundingClientRect();
    clearTimeout(d.wait);
    clearTimeout(d.back);
    put(d, r.left, r.top, true);
    d.back = setTimeout(() => { if (d !== day) return; d.out = false; d.box.classList.remove("out", "glide"); d.box.style.transform = ""; d.slot.appendChild(d.box); her().settle(); }, calm() ? 0 : 760);
  }
  function scrolled() { if (day && day.out) { clearTimeout(day.wait); day.wait = setTimeout(drift, 160); } }
  function drift() {
    if (!day || !day.out || muted) return;
    const p = emptiest(day);
    if (p) put(day, p.x, p.y, true);
  }
  // Everything there is to read or tap in the window, and how much of it she'd cover at each spot
  function emptiest({ modal, box, at, cw }) {
    const panel = modal.querySelector(".max-w-lg, .max-w-md"), q = panel.getBoundingClientRect(), w = cw, h = box.offsetHeight, things = [];
    const L = Math.max(8, q.left + 6), R = Math.min(innerWidth - 8, q.right - 6) - w - 12, top = Math.max(16, q.top + 16), B = Math.min(innerHeight, q.bottom) - h - 10;
    if (R < L || B < top) return null;
    const add = (r, much) => { if (r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight) things.push([r.left, r.top, r.right, r.bottom, much]); };
    const walk = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(), i = 0; n && i < 600; n = walk.nextNode()) {
      if (!n.data.trim()) continue;
      const near = n.parentElement.getBoundingClientRect(); // with the details unfolded there's a lot of text off screen
      if (near.bottom < 0 || near.top > innerHeight || !near.width) continue;
      i++;
      const g = document.createRange();
      g.selectNodeContents(n);
      const much = n.parentElement.closest(".cl-now") ? 5 : 1; // the crowd she's describing stays in sight
      for (const r of g.getClientRects()) add(r, much);
    }
    for (const e of panel.querySelectorAll("button, a, summary, input, select")) add(e.getBoundingClientRect(), e.matches("[data-checkin-close], #modal-close") ? 40 : 2.5);
    let best = null;
    for (let y = top; y <= B; y += 9) for (let x = L; x <= R; x += 9) {
      let c = (R - x) * 0.6 + (at ? Math.hypot(x - at.x, y - at.y) * 0.9 : 0); // near where she is, and rather on the right
      for (const [a, b, e, f, much] of things) { const o = (Math.min(x + w + 12, e) - Math.max(x, a)) * (Math.min(y + h, f) - Math.max(y - 12, b)); if (o > 0 && x + w + 12 > a && x < e && y + h > b && y - 12 < f) c += o * much; }
      if (!best || c < best.c) best = { x, y, c };
    }
    return best;
  }

  // ---------------------------------------------------------------- the summary (Adam, 2026-12-29, 8:32 AM: "I like your instincts in general, and her brief mention of the "everyday visitors" ... is perfect")
  const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const now = () => Checkin._api.todayKey();
  const join = (l) => (l.length < 3 ? l.join(" and ") : `${l.slice(0, -1).join(", ")}, and ${l[l.length - 1]}`);
  function dateLine(key, d) {
    const x = parseDate(key), hol = Faq.holiday(key), rel = key === now() ? "Today is " : key === Checkin._api.keyOffset(1) ? "Tomorrow is " : "";
    return `${rel}${DAY[d.wd]}, ${MONTHS_LONG[x.getMonth()]} ${x.getDate()}${hol ? `, ${hol}` : ""}.`;
  }
  // "pleasant, dry weather expected (mostly sunny, high 67°F)" the way somebody would say it
  function sky(text) {
    return text.split(";").map((s) => {
      const m = s.trim().match(/^([^(]*)(?:\(([^)]*)\))?/), base = m[1].trim(), inner = m[2] || "", first = inner.split(",")[0].trim();
      const hi = inner.match(/high (\d+)/), p = inner.match(/chance up to (\d+)%/) || inner.match(/up to (\d+)%/), feels = inner.match(/feels like (\d+)/);
      return [base.replace(/ expected$/, ""), /^[a-z ]+$/i.test(first) && !/^(high|chance|feels|up to)/.test(first) ? first : "", hi ? `with a high of ${hi[1]} degrees` : "", p ? `with a chance of up to ${p[1]}%` : "", feels ? `feeling like ${feels[1]} degrees` : ""].filter(Boolean).join(", ");
    }).join(". Also ");
  }
  const usualLine = (d, key) => { if (!d.usual) return ""; const p = Math.round((d.visitors / d.usual - 1) * 100), u = `a usual ${DAY[d.wd]} in ${MONTHS_LONG[parseDate(key).getMonth()]}`; return Math.abs(p) < 3 ? `about the same as ${u}` : `${Math.abs(p)}% ${p > 0 ? "more" : "fewer"} than ${u}`; };
  // Every crowd over 100, ships and tour groups over 50, and the ones that suit this vendor (assets/crowds.js)
  function crowds(F, key) { const past = key < now(), all = Crowds.list(F.day(key)), good = Crowds.good(all, F, past), picks = Crowds.picked(all, good.groups); return { all, picks, past, lines: [...Crowds.summary(picks, past), ...Crowds.closeBy(all, picks, past), ...good.lines] }; }
  const details = (key) => { const F = Redesign.figures(), c = crowds(F, key); return Crowds.details(c.all, c.picks, F, c.past); };
  function readEvents(key) {
    const F = Redesign.figures(), d = F.day(key);
    if (!d.known) return "";
    const past = key < now(), L = [dateLine(key, d)], usual = usualLine(d, key);
    L.push(past ? `An estimated ${Faq.count1(d.visitors)} visitors came to the market${usual ? `, ${usual}` : ""}.` : `About ${Faq.count1(d.visitors)} visitors are expected at the market${usual ? `, ${usual}` : ""}.`);
    L.push(...crowds(F, key).lines);
    if (d.weather) {
      const p = d.dry ? Math.round((d.visitors / d.dry - 1) * 100) : 0;
      L.push(`${past ? "The weather" : "The forecast"}: ${sky(d.weather.text)}.${Math.abs(p) >= 3 ? ` That ${past ? "brought" : "should bring"} about ${Math.abs(p)}% ${p > 0 ? "more" : "fewer"} people.` : ""}`);
    }
    const also = d.labels.map((l) => Faq.ALSO[l]).filter((x, i) => x && !/holiday weekend/.test(x) || (x && i === 0)).slice(0, 2);
    if (also.length) { const s = join(also); L.push(`${s.charAt(0).toUpperCase()}${s.slice(1)}.`); }
    return L.join("\n");
  }
  function readSales(key) {
    const F = Redesign.figures(), d = F.day(key);
    if (!d.known) return "";
    const past = key < now(), L = [dateLine(key, d)], mon = MONTHS_LONG[parseDate(key).getMonth()], name = DAY[d.wd];
    L.push(Math.abs(d.pct) < 1 ? `Your estimated sales ${past ? "were" : "are"} about the same as your usual ${name} in ${mon}.` : `Your estimated sales ${past ? "were" : "are"} about ${Math.abs(d.pct)}% ${d.pct > 0 ? "above" : "below"} your usual ${name} in ${mon}.`);
    if (d.reported) L.push(d.reported === "didn't work" ? "You reported that you didn't work." : `You reported it as ${d.reported}.`);
    const c = Math.round((d.dry / d.usual - 1) * 100);
    L.push(Math.abs(c) < 3 ? `The crowd ${past ? "was" : "is"} about the usual size, around ${Faq.count1(d.dry)} visitors.` : `The crowd ${past ? "was" : "is"} ${c > 0 ? "bigger" : "smaller"} than usual, about ${Faq.count1(d.dry)} visitors against ${Faq.count1(d.usual)}.`);
    L.push(...crowds(F, key).lines);
    const f = Math.round((d.why.fit - 1) * 100), g = (d.why.group || "").replace("adults 26–65", "adults from 26 to 65");
    if (Math.abs(f) >= 1) L.push(`All in all, it suits your business a little ${f > 0 ? "better" : "less well"} than usual${g ? `, with ${g}` : ""}.`);
    if (d.weather) { const p = Math.round((d.why.weather - 1) * 100); L.push(`${Math.abs(p) < 2 ? "The weather makes little difference" : p > 0 ? `The weather ${past ? "helped" : "should help"}` : `The weather ${past ? "cost you some" : "may cost you some"}`}: ${sky(d.weather.text)}.`); }
    const r = Math.round((d.why.reports - 1) * 100);
    if (!F.reports) L.push(F.own ? "You haven't reported any days yet. Once you do, these estimates get closer to how your days really go." : "For now, this is based on a typical vendor. Add your own sales details under YOUR DAYS, and report how your days go, and it gets closer to yours.");
    else if (Math.abs(r) >= 2) L.push(`Your own reports say days like this go ${r > 0 ? "better" : "worse"} for you than the crowds suggest, so they move this ${r > 0 ? "up" : "down"} by about ${Math.abs(r)}%.`);
    else L.push(`Your ${F.reports} report${F.reports === 1 ? "" : "s"} ${F.reports === 1 ? "agrees" : "agree"} with this, more or less.`);
    return L.join("\n");
  }

  document.addEventListener("day-window", (e) => { if (e.detail) open(e.detail.key, !!e.detail.sales); else leave(); });
  const next = () => { const s = saved(); return [...(s.hi ? [] : ["hello"]), ...["events", "sales"].map((w) => file(s[w] ? w : `${w}-first`)), "moment"]; }; // what a tap would bring
  return { tap, hello, quiet, over, gone, leave, next, LINES, _status: () => ({ called, muted, talking, took, ended, bubble: bubble ? bubble.textContent : "", day: day && { key: day.key, sales: day.sales, state: day.state, part: day.part, asks: !!day.asks, out: day.out, at: day.at } }), _read: (key, sales) => (sales ? readSales(key) : readEvents(key)), _details: (key) => details(key).map((r) => r.text), _forget: () => { called = null; muted = false; } };
})();
