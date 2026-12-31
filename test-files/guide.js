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
//    a bubble too, for a phone without sound. The next tap on her opens the Ask AI window. Back on the calendar that starts over
//    (Adam, 2026-12-29, 8:32 AM: "if they tap/click the "Tap/Click for AI" box, we should not assume they want to go to "Ask AI" - the
//    message should play again").
//  - Every page with her on it goes by one setting, kept from visit to visit (Adam, 2026-12-31, 7:54 AM: "if she has spoken before, and the
//    user hasn't muted her, she should be on by default.  Once she is muted, until the user clicks to unmute her, or clicks to hear a summary,
//    she should stay muted"). On, she reads every window that's opened: a day on either calendar, Traffic & Weather, one day's weather, an
//    answer. Muted, or for somebody who has never heard her, there's a button instead ("Hear a summary"; 2026-12-29, 1:12 AM), and a tap on
//    her on the calendar gets her words in the bubble without a sound, with a button that unmutes her. (Until then a day was read only right
//    after a tap on her.) The setting itself is in assets/ask-claudia.js.
//  - After the summary she asks whether they'd like to hear more about who's coming, with a Yes and a No. On a yes the details
//    unfold and she describes every crowd, with the one she's at marked and in view (8:32 and 8:55 AM). The sentences are in
//    assets/crowds.js.
//  - She's quiet as soon as the calendar is closed or left. Back again, a tap has her start that part from its beginning.
//  - The Traffic & Weather page (assets/traffic.js) works the same way (Adam, 2026-12-30, 2:17 AM), and so does one day's weather, opened from
//    that page; closed again, she's back on the page, quiet (7:32 PM).
//  - What she's at is marked on screen there, the page moves along, and she stays at the top right with the page's head, as in a day's window
//    (Adam, 2026-12-30, 10:56 PM). Each sentence comes with its place on the page: Traffic.rows and Traffic.dayRows.
//  - Turned off with her speaker, she stays where she is and keeps following down the page, quiet (Adam, 2026-12-30, 2:48 AM: "I changed my
//    mind about having Claudia disappear if she gets muted"). Held and swiped up, she goes back to her first place and stays there.
//  - She tells the introduction (assets/tour.js), too, for a new vendor and with HOW IT WORKS, unless she's muted; and she reads YOUR DAYS
//    (Adam, 2026-12-31, 10:26 AM; both further down).
//  - What she says when tapped is recorded (assets/lines/), so it comes at once. A day is read in her own voice, made on the
//    device. That comes by itself (assets/ask-claudia.js); asked before it's all there, she says so, and begins as soon as it is.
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
    soon: "I'm still getting my voice ready. I'll start as soon as it's here.",
    moment: "Sure, let me look at that day. One moment.",
    "moment-traffic": "Sure, let me check the traffic and weather. One moment.",
    "moment-days": "Sure, let me look over your days. One moment.",
    more: "Would you like to hear more details about who's coming to the market?",
    "more-past": "Would you like to hear more details about who came to the market?",
    // Adam's own words (2026-12-29, 8:32 AM; he dropped the second sentence on 2026-12-30, 2:53 AM)
    method: `If you'd like to see the methodology of how we arrived at these predictions, you can ${t} the link at the bottom of the details.`,
    // The introduction's captions, as she says them (assets/tour.js and redesign.js have them as they're written)
    "intro-day": `${T} on any day to see events in the downtown area, and the estimated impact in the market.`,
    "intro-event": `${T} on any event for further details: start times, expected attendance, demographics of the crowd, et cetera.`,
    "intro-sales": `${T} Estimated Sales to see your own estimate for every day: how your sales may compare with your average for that day of the week.`,
    "intro-sales-day": `${T} any day there to see how its estimate was worked out, and to report how your day went.`,
    "intro-report": "No dollar amounts or names, just how the day went.",
  };
  const file = (name, word = t) => (/^(?:hello|soon|moment|moment-traffic|moment-days|more|more-past|intro-report)$/.test(name) ? name : `${name}-${word}`);

  const CSS = `
    .cl-says { position: fixed; z-index: 45; width: max-content; max-width: min(280px, calc(100vw - 20px)); padding: 9px 13px; border-radius: 14px; background: #fff; color: #1c1917; font-size: 14px; line-height: 1.4; box-shadow: 0 8px 26px rgba(0,0,0,.32), 0 0 0 2px #ffc72c; pointer-events: none; opacity: 0; transition: opacity .25s; }
    .cl-says.in { opacity: 1; }
    .cl-says button { display: flex; align-items: center; gap: 7px; min-height: 44px; margin: 8px 0 1px; padding: 6px 13px 6px 9px; border: 0; border-radius: 11px; background: #581c87; color: #fff; font: inherit; font-weight: 700; cursor: pointer; pointer-events: auto; }
    .cl-says button svg { width: 22px; height: 22px; }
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
    span.cl-now { box-shadow: 0 0 0 3px #fde68a; -webkit-box-decoration-break: clone; box-decoration-break: clone; } /* along the words, not under her picture */
    .cl-link { outline: 2.5px solid #7e22ce; outline-offset: 3px; border-radius: 6px; }
    /* In the introduction: on its caption (phones), or the speaker alone on her window (computers). Her drifting window is empty meanwhile */
    .cl-tour { --cw: clamp(78px, 23vw, 108px); position: absolute; right: 14px; bottom: calc(100% + 8px); width: var(--cw); pointer-events: auto; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    .cl-tour.at-left { right: auto; left: 14px; }
    .cl-tour.at-desk { width: 0; height: 0; right: auto; bottom: auto; z-index: 3; }
    .fl-claudia { transition: opacity .35s; }
    body.cl-touring .fl-claudia { opacity: 0; pointer-events: none; }
    @media (prefers-reduced-motion: reduce) { .cl-day.glide, .cl-yn, .fl-claudia { transition: none; } }`;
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
    for (const id of ["modal", "checkin-modal", "weather-modal", "traffic-modal", "twday-modal"]) if ($(id)) watch.on.observe($(id), { attributes: true, attributeFilter: ["class"] });
  }
  // Called for every tap on her: ask opens the Ask AI window. Muted, her words come in the bubble alone, with a button that unmutes her
  function tap(ask) {
    const w = which(), h = her();
    if (!h || called === w || !h.can()) { over(); return ask(); }
    const s = saved(), names = [...(s.hi ? [] : ["hello"]), s[w] ? w : `${w}-first`], text = names.map((n) => LINES[n]).join(" ");
    called = w;
    watch();
    save({ hi: 1, [w]: 1 });
    talking = "guide";
    if (typeof Floaters !== "undefined") Floaters.hold(true); // she stays where she was tapped while she talks
    h.warm(); // the next tap is probably a day
    const say = () => h.tell(text, { files: names.map((n) => file(n)) });
    if (!h.muted()) return heard(says(text), text, say());
    const mine = says(text, () => { h.turn(1); talking = "guide"; heard(says(text), text, say()); });
    setTimeout(() => { if (talking === "guide" && bubble === mine) quiet(); }, 6000 + text.length * 45);
  }
  // Her bubble goes when she's said it
  function heard(mine, text, told) {
    told.then(async (how) => {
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
  function over() { called = null; if (talking !== "day" && talking !== "intro") quiet(); }
  // The calendar is closed, or left for another app or page (assets/ask-claudia.js says so)
  function gone() {
    over();
    if (tour) hushed(); // the introduction waits (assets/tour.js), and goes on without her voice until they tap her speaker
    if (!day || !busy()) return;
    day.cut = true; // back again, she says how to go on
    if (talking === "day") { talking = null; her().hush(); }
    day.state = "idle";
    draw();
  }
  document.addEventListener("visibilitychange", () => { const d = day; if (document.hidden || !d || !d.cut) return; d.cut = false; note(`${T} the speaker`, 9000); });

  // Her words beside her
  let bubble = null;
  function unsay() { if (!bubble) return; const b = bubble; bubble = null; b.classList.remove("in"); setTimeout(() => b.remove(), 300); }
  function says(text, unmute) {
    unsay();
    style();
    const at = [...document.querySelectorAll("#desk-right .cl-win, .fl-claudia")].map((e) => e.getBoundingClientRect()).find((r) => r.width), b = document.createElement("div");
    if (!at) return null;
    b.className = "cl-says";
    b.setAttribute("role", "status");
    b.textContent = text;
    if (unmute) {
      const u = document.createElement("button");
      u.type = "button";
      u.innerHTML = `${ICON.hear}<span>Unmute Claudia</span>`;
      u.addEventListener("click", (e) => { e.stopPropagation(); unmute(); });
      b.appendChild(u);
    }
    document.body.appendChild(b);
    const w = b.offsetWidth, h = b.offsetHeight, side = at.left > innerWidth * 0.6 && at.left - w - 14 > 8;
    const x = side ? at.left - w - 14 : Math.max(10, Math.min(innerWidth - w - 10, at.left + at.width / 2 - w / 2));
    const y = side ? Math.max(8, Math.min(innerHeight - h - 8, at.top + at.height * 0.3)) : at.bottom + h + 14 < innerHeight ? at.bottom + 8 : Math.max(8, at.top - h - 8);
    b.style.left = `${Math.round(x)}px`;
    b.style.top = `${Math.round(y)}px`;
    requestAnimationFrame(() => b.classList.add("in"));
    return (bubble = b);
  }

  // ---------------------------------------------------------------- in a day's window, and on the Traffic & Weather page
  // Where she stands and what she reads there. head: the part her place is in, under title; x: the window's close button
  const PLACE = {
    events: { modal: "modal", head: () => $("modal-title").parentElement, title: () => $("modal-title"), x: "#modal-close", button: () => $("modal-row"), rows: (key) => eventRows(key), moment: "moment", name: "this day" },
    sales: { modal: "checkin-modal", head: () => shared(), title: () => shared().querySelector("h2"), x: "[data-checkin-close]", button: () => shared().querySelector("h2"), rows: (key) => salesRows(key), moment: "moment", name: "this day" },
    traffic: { modal: "traffic-modal", head: () => $("traffic-modal").querySelector(".tw-head"), title: () => $("traffic-title"), x: ".tw-x", button: () => $("traffic-modal").querySelector(".tw-hear"), rows: () => Traffic.rows(), moment: "moment-traffic", name: "traffic and weather" },
    weather: { modal: "twday-modal", head: () => $("twday-modal").querySelector(".tw-head"), title: () => $("twday-title"), x: ".tw-x", button: () => $("twday-modal").querySelector(".tw-hear"), rows: (key) => Traffic.dayRows(key), moment: "moment", name: "this day's forecast" },
  };
  const shared = () => $("checkin-modal").querySelector("[data-checkin-body]");
  PLACE.days = { ...PLACE.sales, rows: () => Redesign.yourDays(), moment: "moment-days", name: "your days" }; // YOUR DAYS (Adam, 2026-12-31, 10:26 AM)
  PLACE.report = { ...PLACE.sales, rows: () => [], name: "this" }; // the introduction's last step
  const ROADS = ["traffic", "weather"]; // the Traffic & Weather page, and one day's weather opened from it
  let day = null, stood = false; // stood: she was on the Traffic & Weather page when a day was opened from it
  // part: what she's reading there, the "summary" or the "details"; a tap on her speaker starts it from the beginning
  const box = () => day && day.box;
  // key: the day; kind: "events", "sales", "traffic" or "weather". Called when that window has just been drawn
  // asked: with the button in this window; hello: and that for the first time ever; back: the page was there all along, under a day's
  // weather that has just been closed, so she's back in her place there and reads nothing by herself
  function open(key, kind, asked, hello, back) {
    if (tour) return void build(key, kind); // in the introduction she's telling something else, and stands in her place here
    if (kind === "weather" && !asked) stood = !!day && day.kind === "traffic";
    leave();
    document.querySelectorAll(".cl-ask").forEach((b) => b.remove());
    const at = PLACE[kind], mine = asked || (!!her() && her().talks()) || (!!back && kind === "traffic" && stood); // she's on, or this is the button's tap
    if (!asked) over();
    if (!her() || !her().can()) return;
    style();
    if (!mine || (!asked && Tour.on())) return button(key, kind);
    if (asked) her().turn(1);
    if (!build(key, kind)) return;
    if (!back) read(asked, hello, asked);
  }
  // Her box, in her place in that window
  function build(key, kind) {
    leave();
    const at = PLACE[kind], modal = $(at.modal), head = at.head(), title = at.title();
    if (!title) return false;
    const phone = innerWidth < 640, cw = phone ? Math.round(Math.max(60, Math.min(78, innerWidth * 0.18))) : 104;
    modal.style.setProperty("--cw", `${cw}px`);
    const slot = document.createElement("div"), b = document.createElement("div");
    slot.className = "cl-slot";
    b.className = "cl-day";
    b.innerHTML = `<button type="button" class="cl-day-win" aria-label="Claudia: ask a question"><img src="test-files/claudia.webp" alt="" draggable="false"><span class="cl-note" role="status"></span></button><button type="button" class="cl-mute">${ICON.sign}</button>`;
    slot.appendChild(b);
    title.after(slot);
    head.classList.add("cl-in");
    if (tour) document.querySelectorAll(".cl-tour:not(.at-desk)").forEach((e) => e.remove()); // she's in one place at a time
    day = { key, kind, sales: kind === "sales", shared: at.modal === "checkin-modal", at, modal, head, slot, box: b, cw, state: "idle", part: "summary", out: false, tucked: false, spot: null, see: null, watch: null };
    size();
    b.querySelector(".cl-mute").addEventListener("click", (e) => { e.stopPropagation(); if (tour) toggle(); else if (busy()) mute(false); else { her().turn(1); if (day) { day.tucked = false; day.head.classList.remove("cl-rest"); } read(true); } });
    hold(b.querySelector(".cl-day-win"));
    for (const e of ["click", "pointerdown"]) b.addEventListener(e, (x) => x.stopPropagation()); // the window behind closes on a click beside it
    // Always on screen: when the place she stands in scrolls away, she floats
    if (window.IntersectionObserver) { day.see = new IntersectionObserver((l) => { const r = l[l.length - 1].intersectionRatio; if (r < 0.45) floatOut(); else if (r > 0.9) goHome(); }, { threshold: [0, 0.45, 0.9, 1] }); day.see.observe(slot); }
    modal.addEventListener("scroll", scrolled, { passive: true });
    day.watch = new MutationObserver(() => { if (day && (!day.slot.isConnected || day.modal.classList.contains("hidden"))) leave(); }); // closed, or another window in its place
    day.watch.observe(modal, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
    if (kind === "events") for (const ms of [120, 420]) setTimeout(() => { if (day && day.box === b && !day.out) size(); }, ms); // after the window's own last fitting
    draw();
    her().settle();
    return true;
  }
  // For somebody who has never heard her, or has muted her: a button near the top of the window
  function button(key, kind) {
    const where = PLACE[kind], at = where.button();
    if (!at || Tour.on()) return; // the tutorial shows a day's window its own way
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cl-ask";
    b.innerHTML = `<img src="test-files/claudia.webp" alt="" draggable="false"><span>Hear a summary</span>${ICON.hear}`;
    b.setAttribute("aria-label", "Hear a summary from Claudia");
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const first = !saved().hi;
      if (first) save({ hi: 1 });
      open(key, kind, true, first);
    });
    // They may tap it, so she gets ready: her voice, or what she says while that's on its way
    const net = navigator.connection, around = $(where.modal);
    if (!(net && net.saveData)) setTimeout(async () => {
      if (!b.isConnected || around.classList.contains("hidden")) return;
      const have = await her().onDevice();
      her().fetch([...(saved().hi ? [] : ["hello"]), have ? where.moment : "soon"]);
      if (have) her().warm();
    }, 350);
    if (where.modal === "checkin-modal") at.after(b); else { at.append(b); if (kind === "events" && typeof fitModal === "function") fitModal(); }
  }
  const busy = () => day && (day.state === "loading" || day.state === "speaking");
  // Room for her
  function size() {
    if (!day) return;
    const { modal, slot, cw, kind, head, at, shared: one } = day, events = kind === "events";
    modal.style.setProperty("--ch", `${Math.round(cw * 1.22)}px`);
    slot.style.marginRight = one ? "0px" : `${16 - parseFloat(getComputedStyle(head).paddingRight)}px`;
    // Under the X, with the speaker clear of it. A day's window may shrink to fit the screen, which moves both: a few turns settle it
    const under = () => {
      const x = modal.querySelector(at.x).getBoundingClientRect(), z = parseFloat(getComputedStyle(modal).getPropertyValue("--dd")) || 1, was = parseFloat(slot.style.marginTop) || 0;
      slot.style.marginTop = `${Math.max(4, was + (x.bottom + 16 - slot.getBoundingClientRect().top) / z).toFixed(1)}px`;
    };
    slot.style.marginTop = "0px";
    if (ROADS.includes(kind) && innerWidth >= 1000) { // on a computer she stands beside the X, which leaves more of the screen to the page
      const x = modal.querySelector(at.x).getBoundingClientRect(), s = slot.getBoundingClientRect();
      slot.style.marginTop = `${(head.getBoundingClientRect().top + 17 - s.top).toFixed(1)}px`;
      slot.style.marginRight = `${(parseFloat(slot.style.marginRight) + s.right - (x.left - 24)).toFixed(1)}px`;
      return;
    }
    under();
    if (events && typeof fitModal === "function") for (let i = 0; i < 3; i++) { fitModal(); under(); }
  }
  function leave() {
    if (!day) return;
    const d = day;
    day = null;
    if (d.see) d.see.disconnect();
    if (d.watch) d.watch.disconnect();
    clearTimeout(d.wait);
    clearTimeout(d.back);
    clearTimeout(d.linger);
    unpoint(d);
    d.modal.removeEventListener("scroll", scrolled);
    d.head.classList.remove("cl-in", "cl-rest");
    if (talking === "day") { talking = null; her().hush(); }
    d.slot.remove();
    d.box.remove();
    her().settle(); // back to her place on the calendar
  }
  function draw() {
    if (!day) return;
    if (tour) return sign();
    const d = day, m = d.box.querySelector(".cl-mute"), quietNow = !busy(), label = quietNow ? `Hear Claudia read ${d.at.name}` : "Mute Claudia";
    m.classList.toggle("on", !quietNow); // the line across it
    m.setAttribute("aria-label", label);
    m.title = label;
    // Nobody's left to wonder: while she gets ready it says so
    clearTimeout(d.soon);
    if (d.state === "loading") d.soon = setTimeout(() => { if (d === day && d.state === "loading" && !d.coming) note("One moment…"); }, 350);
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
    if (d.linger) { clearTimeout(d.linger); d.linger = 0; unpoint(d); }
    if (d.part === "details") return describe();
    const from = performance.now(), mine = () => d === day && talking === "day", hears = hearing(d);
    const road = ROADS.includes(d.kind) || d.kind === "days"; // nothing more to tell after it
    let text = "", say = [];
    const words = () => (text ||= (say = (d.rows = d.at.rows(d.key)).map((r) => h.spoken(r.text))).join("\n")); // each row with what it's about on screen
    talking = "day";
    d.state = "loading";
    draw();
    h.wake(); // while this still is their tap
    const have = await h.onDevice();
    if (!mine()) return;
    // The browser threw her voice away meanwhile, and they save data: 75 MB aren't fetched again without a tap
    if (!have && !asked && navigator.connection && navigator.connection.saveData) { leave(); return button(d.key, d.kind); }
    if (have) h.warm();
    // Her first words can take a phone several seconds. So a tap on her button gets an answer at once, a recorded one, and they're
    // made meanwhile; and so does the first day of a visit, while her voice gets going
    if (hello) { await h.tell(LINES.hello, { files: ["hello"], ...hears }); if (!mine()) return; } // closed or muted meanwhile
    if (!have) { // it's still on its way to this device: she says so, and how far it is shows on her picture
      d.coming = true;
      const come = h.bring((p) => { if (d === day && d.coming) note(`Getting my voice: ${Math.round(p)}%`); });
      await h.tell(LINES.soon, { files: ["soon"], ...hears });
      const ok = mine() && ((d.state = "loading"), draw(), await come);
      d.coming = false;
      if (d === day) note("");
      if (!mine()) return;
      if (!ok) return done(d, "failed");
      h.wake();
    }
    const ready = d.kind === "days" ? Redesign.yourDaysReady() : road ? Traffic.ready() : Redesign.figuresReady ? Redesign.figuresReady() : null, figures = Promise.race([ready, new Promise((ok) => setTimeout(ok, d.kind === "days" ? 21000 : 2500))]); // YOUR DAYS shows its own text then, too
    if (have && ((asked && fresh) || !h.warmed())) {
      const made = figures.then(() => h.prepare(words(), "warm", 1));
      await h.tell(LINES[d.at.moment], { files: [d.at.moment], ...hears });
      if (!mine()) return;
      d.state = "loading";
      draw();
      await made;
    } else await figures;
    if (!mine()) return;
    took = 0;
    if (!road) h.fetch([more(d), file("method")]);
    const all = words();
    hands(d);
    const how = await h.tell(all, { on: (s) => { if (s === "speaking" && !took) took = Math.round(performance.now() - from); hears.on(s); }, word: along(d, say) });
    if (d === day && how !== "stopped") unpoint(d); // the marks stay where she was stopped
    if (how === "spoken" && mine() && !road) { d.rows = details(d.key); if (d.rows.some((r) => r.gs.some((g) => g.text || g.parts))) return question(d); }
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
    yes.addEventListener("click", () => { her().turn(1); unask(d); d.part = "details"; read(true); });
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
    const say = d.rows.map((r) => h.spoken(r.text));
    const how = await h.tell(say.join("\n"), { ...hears, word: along(d, say) });
    if (d !== day || how === "stopped") return; // the marks stay where she stopped
    if (how === "spoken" && talking === "day") {
      link(d);
      const end = await h.tell(LINES.method, { files: [file("method")], ...hears });
      if (d !== day || end === "stopped") return;
      d.part = "summary"; // all said: her speaker starts over
      d.linger = setTimeout(() => unpoint(d), 6000); // the link stays outlined a little longer, so that they find it
      return done(d, how);
    }
    unpoint(d);
    done(d, how);
  }
  // As she speaks, what she's at is marked on screen, and in view. say: the words of each row, as she gets them
  function along(d, say) {
    const from = [];
    let at = -1;
    say.reduce((n, x) => { from.push(n); return n + x.split(/\s+/).filter(Boolean).length; }, 0); // the word each one starts with
    return (n) => { if (d !== day) return; let k = 0; while (k + 1 < from.length && from[k + 1] <= n) k++; if (k !== at) { at = k; point(d, d.rows[k]); } };
  }
  function hands(d) { // whether they've scrolled by themselves: then she leaves the page where they want it
    d.free = false;
    if (!d.hands) { d.hands = () => { d.free = true; }; for (const e of ["wheel", "touchmove"]) d.modal.addEventListener(e, d.hands, { passive: true }); }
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
    hands(d);
  }
  const spotOf = (d, g) => { const w = d.modal.querySelector(`[data-who-of="${listingNo(g.ev)}"]`); return w && (g.i < 0 ? w : w.querySelector(`[data-who="${g.i}"]`) || w); };
  function point(d, row, again) { // again: the page has been drawn anew, so only the mark is missing
    d.modal.querySelectorAll(".cl-now").forEach((e) => e.classList.remove("cl-now"));
    d.row = row;
    const els = (typeof row.els === "function" ? row.els() : row.els) || [];
    for (const e of els) e.classList.add("cl-now");
    if (again) return;
    if (els[0]) see(d, els[0], els);
    if (d.out) { clearTimeout(d.wait); d.wait = setTimeout(drift, 180); } // out of its way, also where the page stays put
  }
  document.addEventListener("traffic-drawn", () => { if (day && day.kind === "traffic" && talking === "day" && day.row) point(day, day.row, true); });
  // In view, with its card's name and number above it where there's room. all: what else belongs to it, in view too if it fits
  function see(d, e, all = [e]) {
    if (d.free) return;
    const strip = e.closest(".tw-hours, .tw-strip"); // the hours and the days slide sideways
    if (strip) { const s = strip.getBoundingClientRect(), x = e.getBoundingClientRect(); if (x.left < s.left + 4 || x.right > s.right - 4) strip.scrollBy({ left: x.left - s.left - Math.min(60, s.width / 4), behavior: calm() ? "auto" : "smooth" }); }
    const roof = d.shared ? 58 : d.head.getBoundingClientRect().bottom + 10, floor = innerHeight - 14, card = e.closest("section, details"), one = e.getBoundingClientRect(), low = Math.max(...all.filter((x) => x.closest("section, details") === card).map((x) => x.getBoundingClientRect().bottom)), r = { top: one.top, height: one.height, bottom: low - one.top <= floor - roof ? low : one.bottom };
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
    d.row = null;
    if (d.hands) { for (const e of ["wheel", "touchmove"]) d.modal.removeEventListener(e, d.hands); d.hands = null; }
  }

  // Muted on every page from here on, until they want her back. tuck: back to her first place, where she stays; otherwise she's quiet right where she is
  function mute(tuck) {
    her().turn(0);
    if (talking === "day") { talking = null; her().hush(); }
    if (!day) return;
    unask(day);
    day.coming = false;
    day.state = "idle";
    note("");
    draw();
    if (tuck) { day.tucked = true; day.head.classList.add("cl-rest"); goHome(); }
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
      if (moved && e.type === "pointerup" && up > 34) { if (!tour) mute(true); else if (!tour.silent) toggle(); }
    };
    win.addEventListener("pointerup", end);
    win.addEventListener("pointercancel", end);
    win.addEventListener("click", () => { if (moved) { moved = false; return; } if (tour) return Tour.end(); over(); if (day) unask(day); if (talking === "day") { talking = null; her().hush(); if (day) { day.state = "idle"; draw(); } } Redesign.askHome(); });
  }

  // ---- where she stands once her own place has scrolled away: the spot on screen that covers the least
  const put = (d, x, y, glide) => { d.spot = { x, y }; setTimeout(() => { if (d === day) side(d); }, glide ? 780 : 0); d.box.classList.toggle("glide", !!glide && !calm()); d.box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };
  function floatOut() {
    if (!day || day.tucked) return;
    if (day.out) { if (day.back) { clearTimeout(day.back); day.back = 0; drift(); } return; } // she was on her way home, and the page has moved on again
    const r = day.box.getBoundingClientRect();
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
    d.back = setTimeout(() => { d.back = 0; if (d !== day) return; const q = d.slot.getBoundingClientRect(); if (!d.tucked && (q.bottom < 20 || q.top > innerHeight - 20)) return drift(); d.out = false; d.box.classList.remove("out", "glide"); d.box.style.transform = ""; d.slot.appendChild(d.box); her().settle(); }, calm() ? 0 : 760);
  }
  function scrolled() { if (day && day.out) { clearTimeout(day.wait); day.wait = setTimeout(drift, 160); } }
  function drift() {
    if (!day || !day.out || day.tucked) return;
    const p = emptiest(day);
    if (p) put(day, p.x, p.y, true);
  }
  // Everything there is to read or tap in the window, and how much of it she'd cover at each spot
  function emptiest({ modal, box, spot: at, cw }) {
    const panel = modal.querySelector(".max-w-lg, .max-w-md, .tw-panel"), q = panel.getBoundingClientRect(), w = cw, h = box.offsetHeight, things = [];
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
    const says = tour && $("tour-caption");
    if (says && !says.classList.contains("hidden")) { const r = says.getBoundingClientRect(); add({ left: r.left, right: r.right, width: r.width, top: innerHeight - r.height - 30, bottom: innerHeight, height: r.height + 30 }, 40); } // where it comes to rest
    for (const e of panel.querySelectorAll("button, a, summary, input, select")) add(e.getBoundingClientRect(), e.matches("[data-checkin-close], #modal-close, .tw-x") ? 40 : 2.5);
    let best = null;
    for (let y = top; y <= B; y += 9) for (let x = L; x <= R; x += 9) {
      let c = (R - x) * 0.6 + (at ? Math.hypot(x - at.x, y - at.y) * 0.9 : 0); // near where she is, and rather on the right
      for (const [a, b, e, f, much] of things) { const o = (Math.min(x + w + 12, e) - Math.max(x, a)) * (Math.min(y + h, f) - Math.max(y - 12, b)); if (o > 0 && x + w + 12 > a && x < e && y + h > b && y - 12 < f) c += o * much; }
      if (!best || c < best.c) best = { x, y, c };
    }
    return best;
  }

  // ---------------------------------------------------------------- the introduction
  // (Adam, 2026-12-31, 10:26 AM: "I would like Claudia to appear by default for a new vendor on their first visit while viewing the introductory
  // simulation of using the app, as well as for anyone who hasn't muted Claudia clicking the "HOW IT WORKS" button.  The mute button can still be
  // in the same place on her box, if anyone wants to watch without her.  Whether or not a new user muted her, when the introduction is finished, I
  // would like the default on their next page to be the "Hear a summary" button, unless they click "Ask AI" first; then Claudia can continue to
  // function as we have her set up.")
  //  - She says its captions, which are recorded: standing on the caption, in her own window beside the calendar on a computer, and in her usual
  //    place in the windows it opens. The next caption waits until she's done (told).
  //  - It doesn't count for the other pages: whether she's on there (fm:claudia {on}) stays unset for somebody new. Muted in here by them, she's
  //    muted for introductions only ({tour: 0}); by somebody who had her on, everywhere, as on every page.
  //  - No sound without a tap: phones and most browsers want one first. Then she's there with her speaker off, and a tap on it starts her.
  let tour = null, lately = null; // { silent, name, state, by, hello }: while it's on with her in it; and how the last one ended, for its Replay
  const tapWord = () => (Tour.isTouch() ? "tap" : "click"), INTRO = ["intro-day", "intro-event", "intro-sales", "intro-sales-day", "intro-report"];
  const intro = {
    ready() { const h = her(); if (h && h.can()) h.fetch([...(saved().hi ? [] : ["hello"]), ...INTRO.map((n) => file(n, tapWord()))]); },
    // again: with Replay. Gives whether she's in it
    begin(again) {
      intro.end();
      const h = her(), s = saved(), was = again && lately;
      lately = null;
      if (!h || !h.can() || !(was || s.on === 1 || (s.on == null && s.tour !== 0))) return false;
      style();
      const touched = !navigator.userActivation || navigator.userActivation.hasBeenActive;
      tour = { silent: was ? was.silent : !touched, name: "", state: "idle", by: 0, hello: !s.hi };
      document.body.classList.add("cl-touring");
      h.wake(); // while this still is their tap
      intro.ready();
      stand();
      return true;
    },
    // A caption has just come up. at: what the pointer goes to next, which she keeps clear of
    line(name, at) {
      if (!tour) return;
      tour.name = name;
      stand(at);
      if (tour.silent) sign(); else speak();
    },
    // Until she's said it. Not for long if she hasn't begun, on a slow connection
    async told(sleep, signal) {
      for (let t = 0, idle = 0; tour && !tour.silent && tour.state !== "idle" && t < 16000; t += 100) {
        if (tour.state === "loading" && (idle += 100) > 2500) return;
        await sleep(100, signal);
      }
    },
    report() { if (tour) build("", "report"); },
    end() {
      if (!tour) return;
      lately = { silent: tour.silent };
      tour = null;
      document.body.classList.remove("cl-touring");
      document.querySelectorAll(".cl-tour").forEach((e) => e.remove());
      if (talking === "intro") { talking = null; her().hush(); }
      leave();
      her().settle();
    },
  };
  function speak() {
    const me = tour, n = ++me.by, word = tapWord(), files = [...(me.hello ? ["hello"] : []), file(me.name, word)], text = [me.hello ? LINES.hello : "", LINES[me.name].replace(/^(?:Tap|Click)\b/, word === "tap" ? "Tap" : "Click")].filter(Boolean).join(" ");
    const mine = () => tour === me && me.by === n;
    talking = "intro";
    me.state = "loading";
    sign();
    her().tell(text, { files, aside: true, on: (s) => { if (!mine() || s !== "speaking") return; me.state = "speaking"; if (me.hello) { me.hello = false; save({ hi: 1 }); } } }).then((how) => {
      if (!mine() || how === "stopped") return;
      me.state = "idle";
      talking = null;
      if (how === "captions" || how === "blocked") me.silent = true;
      sign();
    });
  }
  function hushed() { tour.silent = true; tour.by += 1; tour.state = "idle"; if (talking === "intro") { talking = null; her().hush(); } sign(); }
  function toggle() { // her speaker, or a swipe up
    const on = saved().on;
    if (!tour.silent) { hushed(); if (on === 1) her().turn(0); else if (on == null) save({ tour: 0 }); return; }
    tour.silent = false;
    if (on === 0) her().turn(1); else if (on == null) save({ tour: 1 });
    her().wake();
    speak(); // from the beginning of what she had been saying
  }
  function sign() {
    if (!tour) return;
    for (const m of document.querySelectorAll(".cl-tour .cl-mute, .cl-day .cl-mute")) {
      const label = tour.silent ? "Hear Claudia" : "Mute Claudia";
      m.classList.toggle("on", !tour.silent); // the line across it
      m.setAttribute("aria-label", label);
      m.title = label;
    }
  }
  // Her place while no window is open
  function stand(at) {
    if (day && day.slot.isConnected && !day.modal.classList.contains("hidden")) return;
    leave(); // that window has just been closed
    const col = document.querySelector("#desk-right .cl-win"), wide = !!col && col.getBoundingClientRect().width > 0, home = wide ? col.parentElement : $("tour-caption");
    if (!home) return;
    let b = home.querySelector(".cl-tour");
    if (!b) {
      b = document.createElement("div");
      b.className = `cl-tour${wide ? " at-desk" : ""}`;
      b.innerHTML = `${wide ? "" : '<button type="button" class="cl-day-win" aria-label="Claudia" tabindex="-1"><img src="test-files/claudia.webp" alt="" draggable="false"></button>'}<button type="button" class="cl-mute">${ICON.sign}</button>`;
      b.querySelector(".cl-mute").addEventListener("click", (e) => { e.stopPropagation(); if (tour) toggle(); });
      if (!wide) hold(b.querySelector(".cl-day-win"));
      home.appendChild(b);
    }
    if (wide) { home.style.position = "relative"; b.style.left = `${col.offsetLeft + col.offsetWidth}px`; b.style.top = `${col.offsetTop}px`; } // the speaker, on her window's corner
    else { const e = typeof at === "string" ? document.querySelector(at) : at, r = e && e.getBoundingClientRect(); b.classList.toggle("at-left", !!r && r.left + r.width / 2 > innerWidth / 2); }
    sign();
    her().settle();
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
  // Where the weather brings fewer people, "no weather problems" isn't said: a cool, gray day has none, and still does. And on a day gone by that
  // stayed dry after a forecast of rain, that forecast is part of it
  function skyOf(w, worse) {
    const t = sky(w.text);
    return worse ? `${t.replace(/^no weather problems, (?=.)/, "")}${w.before ? ", and the day before, rain was in the forecast" : ""}` : t;
  }
  const usualLine = (d, key) => { if (!d.usual) return ""; const p = Math.round((d.visitors / d.usual - 1) * 100), u = `a usual ${DAY[d.wd]} in ${MONTHS_LONG[parseDate(key).getMonth()]}`; return Math.abs(p) < 3 ? `about the same as ${u}` : `${Math.abs(p)}% ${p > 0 ? "more" : "fewer"} than ${u}`; };
  // Every crowd over 100, ships and tour groups over 50, and the ones that suit this vendor (assets/crowds.js)
  function crowds(F, key) { const past = key < now(), all = Crowds.list(F.day(key)), good = Crowds.good(all, F, past), picks = Crowds.picked(all, good.groups); return { all, picks, past, lines: [...Crowds.summary(picks, past), ...Crowds.closeBy(all, picks, past), ...Crowds.parking(all, picks, past, hourOf(key)), ...good.lines].map((text) => ({ text, gs: Crowds.named(text, all) })) }; }
  const hourOf = (key) => (key === now() ? Number(new Date().toLocaleTimeString("en-US", { timeZone: "America/Chicago", hour: "2-digit", hourCycle: "h23" }).slice(0, 2)) : 0); // on the day itself: what time it is at the market
  const details = (key) => { const F = Redesign.figures(), c = crowds(F, key); return Crowds.details(c.all, c.picks, F, c.past, hourOf(key)); };
  // [{ text, els }]: what she says of a day, line by line, and what each is about on screen, which is marked while she's at it (Adam, 2026-12-31, 8:29 AM:
  // "if Claudia is speaking, have the page scroll down automatically, with the relevant information highlighted as the details are read aloud")
  const rowOf = (modal, text, ...at) => ({ text, els: () => [...new Set(at.flat().flatMap((x) => (typeof x === "function" ? x($(modal)) : [$(modal).querySelector(x)])))].filter((e) => e && e.getBoundingClientRect().height) });
  // The cards of these groups: their titles and numbers while they're folded, their own words once they're open
  const cards = (gs) => (m) => gs.flatMap((g) => { const w = m.querySelector(`[data-who-of="${listingNo(g.ev)}"]`), c = w && w.closest("details"); return !c ? [] : c.open ? [(g.i >= 0 && w.querySelector(`[data-who="${g.i}"]`)) || w] : [...c.querySelectorAll(":scope > summary h3, :scope > summary h3 ~ span, :scope > summary .text-emerald-800:first-child")].filter((e) => !e.matches(".rounded-full")); });
  function eventRows(key) {
    const F = Redesign.figures(), d = F.day(key);
    if (!d.known) return [];
    const past = key < now(), L = [], add = (text, ...at) => L.push(rowOf("modal", text, ...at)), usual = usualLine(d, key);
    add(dateLine(key, d), "#modal-title");
    add(past ? `An estimated ${Faq.count1(d.visitors)} visitors came to the market${usual ? `, ${usual}` : ""}.` : `About ${Faq.count1(d.visitors)} visitors are expected at the market${usual ? `, ${usual}` : ""}.`, "#modal-total");
    for (const x of crowds(F, key).lines) add(x.text, cards(x.gs));
    if (d.weather) {
      const p = d.dry ? Math.round((d.visitors / d.dry - 1) * 100) : 0;
      add(`${past ? "The weather" : "The forecast"}: ${skyOf(d.weather, p <= -3)}.${Math.abs(p) >= 3 ? ` That ${past ? "brought" : "should bring"} about ${Math.abs(p)}% ${p > 0 ? "more" : "fewer"} people.` : ""}`, "#modal-weather", Math.abs(p) >= 3 ? "[data-weather-note]" : []);
    }
    const also = d.labels.map((l) => Faq.ALSO[l]).filter((x, i) => x && !/holiday weekend/.test(x) || (x && i === 0)).slice(0, 2);
    if (also.length) { const s = Faq.clauses(past ? also.map((x) => x.replace("it's", "it was").replace(" are ", " were ").replace(" is ", " was ")) : also); add(`${s.charAt(0).toUpperCase()}${s.slice(1)}.`, "#modal-title"); }
    return L;
  }
  function salesRows(key) { // data-est: the parts of that window (assets/redesign.js)
    const F = Redesign.figures(), d = F.day(key);
    if (!d.known) return [];
    const past = key < now(), L = [], at = (...k) => k.map((x) => `[data-est="${x}"]`), add = (text, ...where) => L.push(rowOf("checkin-modal", text, ...where)), mon = MONTHS_LONG[parseDate(key).getMonth()], name = DAY[d.wd];
    add(dateLine(key, d), "[data-checkin-body] h2");
    add(Math.abs(d.pct) < 1 ? `Your estimated sales ${past ? "were" : "are"} about the same as your usual ${name} in ${mon}.` : `Your estimated sales ${past ? "were" : "are"} about ${Math.abs(d.pct)}% ${d.pct > 0 ? "above" : "below"} your usual ${name} in ${mon}.`, at("pct"));
    if (d.reported) add(d.reported === "didn't work" ? "You reported that you didn't work." : `You reported it as ${d.reported}.`, at("report"));
    const c = Math.round((d.dry / d.usual - 1) * 100);
    add(Math.abs(c) < 3 ? `The crowd at the market ${past ? "was" : "should be"} about the usual size, around ${Faq.count1(d.dry)} visitors.` : `The crowd at the market ${past ? "was" : "should be"} ${c > 0 ? "bigger" : "smaller"} than usual, about ${Faq.count1(d.dry)} visitors against ${Faq.count1(d.usual)}.`, at("size"));
    for (const x of crowds(F, key).lines) add(x.text, at("crowds"));
    const f = Math.round((d.why.fit - 1) * 100), g = (d.why.group || "").replace("adults 26–65", "adults from 26 to 65");
    if (Math.abs(f) >= 1) add(`All in all, it ${past ? "suited" : "suits"} your business a little ${f > 0 ? "better" : "less well"} than usual${g ? `, with ${g}` : ""}.`, at("fit"));
    if (d.weather) { const p = Math.round((d.why.weather - 1) * 100); add(`${Math.abs(p) < 2 ? `The weather ${past ? "made" : "makes"} little difference` : p > 0 ? `The weather ${past ? "helped" : "should help"}` : `The weather ${past ? "cost you some" : "may cost you some"}`}: ${skyOf(d.weather, p <= -2)}.`, at("weather")); }
    const r = Math.round((d.why.reports - 1) * 100);
    if (!F.reports) add(F.own ? "You haven't reported any days yet. Once you do, these estimates get closer to how your days really go." : "For now, this is based on a typical vendor. Add your own sales details under YOUR DAYS, and report how your days go, and it gets closer to yours.", at("reports"));
    else if (Math.abs(r) >= 2) add(`Your own reports say days like this go ${r > 0 ? "better" : "worse"} for you than the crowds suggest, so they move this ${r > 0 ? "up" : "down"} by about ${Math.abs(r)}%.`, at("reports"));
    else add(`Your ${F.reports} report${F.reports === 1 ? "" : "s"} ${F.reports === 1 ? "agrees" : "agree"} with this, more or less.`, at("reports"));
    return L;
  }

  document.addEventListener("day-window", (e) => { const o = e.detail; if (o) open(o.key || "", o.days ? "days" : o.traffic ? "traffic" : o.weather ? "weather" : o.sales ? "sales" : "events", false, false, o.back || (typeof Back !== "undefined" && Back.returning())); else leave(); });
  const next = () => { const s = saved(); return [...(s.hi ? [] : ["hello"]), ...["events", "sales"].map((w) => file(s[w] ? w : `${w}-first`)), "moment"]; }; // what a tap would bring
  return { tap, hello, quiet, over, gone, leave, next, intro, LINES, _status: () => ({ called, intro: tour && { ...tour }, muted: !!her() && her().muted(), talking, took, ended, bubble: bubble ? bubble.textContent : "", day: day && { key: day.key, kind: day.kind, sales: day.sales, state: day.state, part: day.part, asks: !!day.asks, out: day.out, tucked: day.tucked, coming: !!day.coming, at: day.spot } }), _read: (key, sales) => (sales ? salesRows(key) : eventRows(key)).map((r) => r.text).join("\n"), _details: (key) => details(key).map((r) => r.text), _forget: () => { called = null; } };
})();
