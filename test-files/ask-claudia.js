// Claudia in the calendar: her live face, wherever her box is, and her voice, which reads Ask AI's answers.
//  - Her voice (Adam, 2026-12-26, 7:37 PM): "The first thing I would like to do, regardless of what else is possible, is to
//    allow Claudia to speak Claude's answers to whatever questions they enter". No microphone: "any user input within the
//    app will be limited to taps/clicks or typing." It's the original Claudia's voice (2026-12-27; anabology: "Go ahead!
//    All free"); the made-up one she had before steps in if the original's file can't be fetched.
//  - Her face, always (Adam, 10:36 PM, and 2026-12-27, 1:06 AM: "set up the idle movements"): "Claudia's movements and
//    facial expressions active in whatever box she is in at any point (and on whatever device) within the app, even when
//    she is not actively speaking and/or answering questions".
// Both are made on the vendor's own phone or computer, so nothing is sent anywhere and nothing is charged to the Claude
// account behind Ask AI. Her files are in the repository namebracelets/claudia (its README has her rules), at /claudia/ on
// the same address.
//  - There is one of her: the same live face moves between her drifting window (assets/float.js), the computer's right
//    column (assets/desk.js) and the Ask AI window (assets/redesign.js, askWindow), over the still picture in each.
//  - A moment after the calendar is up, her code and her resting face load (1.2 MB of files, about 1 MB to download), once
//    on each device. She breathes, blinks, glances and smiles, 30 pictures a second, and rests whenever nobody can see her.
//  - The still picture stays where a device is set to reduce motion, or its browser doesn't use the graphics chip. With data
//    saver on she comes with the first tap on her, and stays from then on.
//  - A device that's too slow for her gets half the pictures, and only then the still picture, for that visit. (Until
//    2026-12-28 one slow moment, hers or not, kept her still for 30 days: Adam's phone, "Claudia is frozen".)
//  - She answers aloud (Adam, 2026-12-29, 6:19 AM: "I would like Claudia, by default, to answer any FAQ or a user's own question
//    aloud"): every answer that's opened, until the vendor turns that off.
//  - On or muted is one setting for every page, and it stays from visit to visit (Adam, 2026-12-31, 7:54 AM: "if she has spoken before, and the
//    user hasn't muted her, she should be on by default.  Once she is muted, until the user clicks to unmute her, or clicks to hear a summary, she
//    should stay muted.  If it's possible to remember from one visit to the next for each user, that would be great too"): fm:claudia {on}. 1: she
//    has spoken and wasn't muted, so she reads whatever is opened; 0: muted; not there: she hasn't spoken yet. Stop only ends what she's reading.
//  - Her voice comes by itself (Adam, 2026-12-30, 2:17 AM: "please eliminate the download prompt for her voice from the
//    app/website, and just download it automatically"): 67 MB, once on each device, some seconds after the calendar is up, a file at
//    a time, so a visit that's cut short is picked up at the next one. Asked before it's all there, she says so and begins as soon
//    as it is. With data saver on, or almost no signal, it waits until she's asked.
//  - She stays in her place at the top of an answer, speaking, turned off or done (Adam, 2026-12-30, 2:48 AM: "I changed my mind
//    about having Claudia disappear if she gets muted.  She looks good where she is on those pages").
//  - Closing the window, leaving the page or tapping Stop quiets her.
//  - What she says outside that window (her hello, her instructions, a day's details: Adam, 2026-12-28, 4:11 PM) is assets/guide.js,
//    through tell() here. Her fixed lines are recordings (assets/lines/), so they need no voice on the device. The mouths she
//    talks with (5 MB, about 4 to download) load a few seconds after her face, so that she answers the first tap at once;
//    not with data saver or a weak signal, where they wait for it.
const AskClaudia = (() => {
  // Her code, her resting face and the samples of her voice are copies of this calendar's own (assets/claudia/), so work on her in her repository
  // can't change them here by surprise; only the large files of her face and voice come from there (/claudia/, their names never reused)
  const V = document.currentScript ? new URL(document.currentScript.src).search : "", CODE = "test-files/claudia/claudia.js" + V, FILES = "/claudia/", REST = "test-files/claudia/", VOICE = "/claudia/voice/", OWN = "test-files/claudia/", KEY = "fm:claudia";
  const CSS = `
    .cl-win, .fl-pic { position: relative; }
    .ac-win { position: relative; overflow: hidden; border-radius: 14px; background: #0b0c11; box-shadow: 0 0 0 2px #ffc72c; }
    .ac-her { position: absolute; inset: 0; overflow: hidden; pointer-events: none; opacity: 0; transition: opacity .5s; }
    .ac-her.up { opacity: 1; }
    .ac-still { position: absolute; inset: 0; width: 100%; height: 100%; display: block; object-fit: cover; object-position: 50% 55%; }
    .ac-go { display: flex; align-items: center; justify-content: center; gap: 9px; width: 100%; min-height: 46px; margin-top: 10px; padding: 8px 14px; border: 0; border-radius: 12px; color: #fff; font-size: 16px; line-height: 1.25; font-weight: 700; cursor: pointer; background: linear-gradient(#7e22ce, #7e22ce) 0 0 / var(--done, 0%) 100% no-repeat #581c87; }
    .ac-go:hover { background-color: #6b21a8; }
    .ac-go[disabled] { cursor: default; background-color: #581c87; }
    .ac-go svg { flex: none; width: 18px; height: 18px; fill: currentColor; }
    .ac-note { margin-top: 6px; font-size: 13px; line-height: 1.35; color: #57534e; text-align: center; }
    .ac-auto { margin-top: 2px; font-size: min(13px, 3.65vw); line-height: 1.35; color: #57534e; text-align: center; }
    .ac-auto button { min-height: 36px; padding: 0 2px; border: 0; background: none; color: #065f46; font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; }
    .ac [hidden] { display: none !important; }
    /* While a vendor types: beside the title, small, so the keyboard leaves room for the question */
    .rd-ask-intro { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 14px; align-items: center; }
    .rd-ask-intro .ac { display: contents; }
    .rd-ask-intro .ac-win { grid-column: 1; grid-row: 1; width: 76px; height: 95px; }
    .rd-ask-intro .ac-side { grid-column: 1 / -1; grid-row: 2; }
    .rd-ask-intro .ac-go, .rd-ask-intro .ac-note { display: none; }
    .rd-ask-intro .ac-auto { text-align: left; margin-top: 6px; }
    /* With the answer: across the window on phones, beside it where there's room. The same on the FAQ's (Adam, 2026-12-29, 1:24
       AM: "please give Claudia her same full box on the FAQ answer page") */
    .rd-ask-read .ac { padding: 10px 0 8px; }
    .rd-ask-read .ac-win { height: clamp(170px, 34vh, 300px); }
    /* She stays in her place at the top as the answer scrolls under her, so they can follow along, and also when she's off or done */
    .rd-ask-read .ac { position: sticky; top: 0; z-index: 3; background: #fff; }
    .rd-ask-read .ac::after { content: ""; position: absolute; left: 0; right: 0; top: 100%; height: 12px; background: linear-gradient(#fff, rgba(255,255,255,0)); pointer-events: none; }
    @media (max-width: 719.98px) { .rd-ask-read { display: contents; } } /* for as long as the window is, not just the answer */
    .ac-now { background: #fde68a; box-shadow: 0 0 0 3px #fde68a; border-radius: 3px; -webkit-box-decoration-break: clone; box-decoration-break: clone; } /* what she's reading just now */
    @media (max-height: 520px) and (max-width: 719.98px) { .rd-ask-intro .ac-win { width: 60px; height: 75px; } #rd-askq { height: 58px; } } /* the smallest phones: the question stays above the keyboard */
    @media (min-width: 720px) {
      #checkin-modal:has([data-rd-askwin="answer"], [data-rd-askwin="faq"]) > .relative > .relative { max-width: 760px; }
      .rd-ask-read { display: grid; grid-template-columns: 264px minmax(0, 1fr); column-gap: 20px; align-items: start; }
      .rd-ask-read .ac-win { height: min(330px, 46vh); }
      .rd-ask-intro .ac-win { width: 104px; height: 130px; }
    }`;
  const ICON = { play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.2v13.6a.8.8 0 0 0 1.2.7l10.9-6.8a.8.8 0 0 0 0-1.4L6.2 2.5A.8.8 0 0 0 5 3.200z"/></svg>', stop: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="4" width="12" height="12" rx="2"/></svg>', none: "" };
  const $ = (id) => document.getElementById(id);
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...o })); } catch { /* storage blocked */ } };
  const aloud = () => saved().on !== 0;
  const switchTo = (on) => { if (saved().on !== on) save({ on }); };
  const can = () => "WebAssembly" in window && "Worker" in window && !!(window.AudioContext || window.webkitAudioContext);

  // The picture until she comes alive, framed as she'll be: across the window with the answer on phones, upright otherwise
  const wide = () => !!(window.matchMedia && matchMedia("(min-width: 720px)").matches);
  const picture = (answer) => (answer && !wide() ? "test-files/claudia-stage.webp" : "test-files/claudia.webp");

  let el = null, her = null, code = null, words = "", turn = 0, open = false;
  // kept: her voice is on this device. status: idle, loading, speaking, said; failed (her code didn't load), lost (her voice
  // didn't: only reopening the page tries again) or silent (no sound in this browser)
  let status = "idle", done = 0, kept = false;
  // iPhones let a page make sound only once it has started some in a tap, so nothing is read by itself there before that
  const APPLE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let woken = false;
  const wake = () => { her.wake(); if (!navigator.userActivation || navigator.userActivation.isActive) woken = true; };

  const load = () => (code ??= new Promise((ok, no) => {
    if (typeof Claudia !== "undefined") return ok();
    window.CLAUDIA_FILES = new URL(FILES, location.href).href;
    window.CLAUDIA_VOICE = new URL("test-files/claudia/speak15.js" + V, location.href).href;
    const s = document.createElement("script");
    s.src = CODE;
    s.onload = () => { eager(); ok(); };
    s.onerror = () => { code = null; s.remove(); no(new Error("Claudia's files can't be reached")); };
    document.head.appendChild(s);
  }));
  // So that nobody's left waiting in silence (Adam, 2026-12-29, 6:33 AM: "Claudia's box appeared, but she didn't say anything"; on a
  // slow phone that was 24 seconds). Left to herself she holds her first word back for up to 12 seconds, to read on without a pause,
  // and waits for every mouth she talks with (4 MB) however weak the signal: now 2.5 and 3 seconds at most, and the rest joins in
  function eager() {
    const { Voice: V, Face: F } = Claudia.parts, read = V.read, mouths = F.lips;
    V.read = (...a) => { const job = read(...a), P = Object.getPrototypeOf(job), lead = P.lead; if (!P.eager) { P.eager = true; P.lead = function (i) { return Math.min(2.5, lead.call(this, i)); }; } return job; };
    F.lips = () => Promise.race([mouths(), new Promise((ok) => setTimeout(ok, 3000))]);
  }
  // Her voice files stay in the browser's storage for this site; her own code names the shelf and reads them from there
  const NEEDS = ["mind1", "mind2", "throat1", "book", "moods", "pocket", "lips", "timing", "pieces"];
  async function onDevice() {
    try {
      const shelf = (await caches.keys()).find((k) => k.startsWith("claudia-voice")), have = shelf ? (await (await caches.open(shelf)).keys()).map((r) => new URL(r.url).pathname.split("/").pop()) : [];
      return NEEDS.every((k) => have.some((f) => f.startsWith(k)));
    } catch { return false; }
  }
  // Onto the shelf, one file at a time. here: how much of it there is so far, 0 to 100
  // If the browser won't keep a file (no room), it isn't fetched again by itself for a week, so nobody's data goes to waste
  let filling = null, here = 0, refused = false;
  const stock = () => (filling ??= (async () => {
    if (refused) throw new Error("no room on this device");
    const info = await (await fetch(`${OWN}voice15.json`)).json(), shelf = await caches.open(info.keep), total = info.files.reduce((n, f) => n + f[1], 0);
    let got = 0;
    for (const [name, size] of info.files) {
      const from = new URL((name === info.moods.file ? OWN : VOICE) + name, location.href).href;
      if (!(await shelf.match(from))) {
        const r = await fetch(from, { priority: "low" });
        if (!r.ok) throw new Error(`${name}: ${r.status}`);
        let all = new Uint8Array(size), at = 0; // plain bytes: Safari can't put a Blob on the shelf ("Blob loading failed", 2026-12-30)
        for (const reader = r.body.getReader(); ;) {
          const { done: end, value } = await reader.read();
          if (end) break;
          if (at + value.length > all.length) { const more = new Uint8Array(at + value.length); more.set(all.subarray(0, at)); all = more; }
          all.set(value, at);
          at += value.length;
          here = Math.min(99, (100 * (got + at)) / total);
        }
        try { await shelf.put(from, new Response(at === all.length ? all : all.slice(0, at))); } catch (e) { refused = true; save({ full: Date.now() }); throw e; }
      }
      got += size;
      here = Math.min(99, (100 * got) / total);
    }
    here = 100;
  })().catch((e) => { filling = null; throw e; })); // no signal, or no room, just then: again the next time
  // By itself, after everything the calendar needs
  function fill() {
    const n = navigator.connection;
    if (here === 100 || filling || refused || Date.now() - (saved().full || 0) < WAIT_DAYS * 864e5 || !can() || document.hidden || navigator.onLine === false || (n && (n.saveData || /2g/.test(n.effectiveType || "")))) return;
    onDevice().then((v) => { if (v) { here = 100; kept = true; } else stock().then(() => { kept = true; draw(); }, () => setTimeout(fill, 60000)); });
  }
  const later = () => setTimeout(fill, 9000);
  if (document.readyState === "complete") later(); else addEventListener("load", later, { once: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(fill, 3000); });
  addEventListener("online", later);

  // Her voice takes a phone several seconds to get going, so that starts as soon as she may be wanted: when a window with her, or
  // her button, opens. Only where her voice is on the device already
  let going = null;
  const warm = () => (going ??= onDevice().then(async (v) => { if (!v || !can()) throw 0; await load(); voiceFiles(true); await Claudia.parts.Voice.Own.load(); }).then(() => true, () => { going = null; return false; }));
  const warmed = () => typeof Claudia !== "undefined" && Claudia.parts.Voice.Own.pct === 100;
  // Her first words, made ahead while she says something recorded
  async function prepare(text, mood = "warm", n = 2) {
    if (!(await warm())) return;
    const V = Claudia.parts.Voice, all = `[${mood}] ${text}`, shelf = await V.Own.keep();
    for (const raw of V.chunk(all, true).slice(0, n)) {
      const L = V.line(raw, all), t = V.spell(L.say || L.text).trim(), r = shelf.has(t) ? null : await V.Own.say(t, L.cues);
      if (r && r.fail) return;
      if (r) { shelf.set(t, r); setTimeout(() => shelf.delete(t), 60000); }
    }
  }

  // ---------------------------------------------------------------- her live face: one of her, in whichever box she's in
  // How each still picture was cut from her 1024-point picture: its width and height, how many points fill the width, and
  // from how far down. Her live face takes the same place, so she comes alive without a jump.
  const CUTS = { large: [320, 400, 800, 12], tall: [160, 186, 900, 0], wide: [165, 120, 1240, 0] };
  const WAIT_DAYS = 7;
  let roam = null; // her element: it moves from box to box with her face in it
  let up = false, off = null, spot = null, seen = true, timer = 0, beat = 1000 / 30, tired = false, times = [];
  const calm = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  let gl = null; // whether this device's graphics chip can draw her (software alone would wear out the battery)
  const draws = () => (gl ??= (() => { try { const x = document.createElement("canvas").getContext("webgl", { failIfMajorPerformanceCaveat: true }); if (!x) return false; const end = x.getExtension("WEBGL_lose_context"); if (end) end.loseContext(); return true; } catch { return false; } })());
  // Why she's a still picture, if she is ("" when she may move). The test copy shows it
  function why() {
    if (calm.matches) return "this device is set to reduce motion";
    if (!draws()) return "this browser isn't using the graphics chip";
    if (tired) return "this device couldn't keep up with her just now";
    const o = saved();
    if (o.wait > Date.now()) return "this device couldn't keep up with her on three visits in a row";
    if (navigator.connection && navigator.connection.saveData && !o.had && !open) return "this device is saving data, so she starts moving after the first tap on her";
    return "";
  }
  const may = () => !why();
  let called = false; // in the Ask AI window that's open she was asked to read, which brings her to life anywhere
  const live = () => may() || (open && called);

  // The Ask AI window while it's open; otherwise the computer's column, or her drifting window if this month has one
  function box() {
    if (open && el && el.isConnected) return { at: el.querySelector(".ac-win") };
    const w = document.querySelector(".cl-day-win"); // in a day's window (assets/guide.js)
    if (w) return { at: w, cut: CUTS.large, down: 0.42, over: true };
    const d = document.querySelector("#desk-right .cl-win"), f = document.querySelector(".fl-claudia .fl-pic");
    return d ? { at: d, cut: CUTS.large, down: 0.4 } : f ? { at: f, cut: CUTS[f.dataset.cut], down: 0.3 } : null;
  }
  function frame(w, h) {
    if (!spot || !spot.cut) { const q = Math.min(Math.max(h, w * 0.9), w * 1.3) * 1.01; return { s: q / 1024, x: w / 2 - 0.505 * q, y: Math.min(0, Math.max(h - q, h * 0.5 - 0.55 * q)) }; }
    const [iw, ih, pts, top] = spot.cut, c = Math.max(w / iw, h / ih), s = (iw / pts) * c;
    return { s, x: w / 2 - 0.505 * 1024 * s, y: (h - ih * c) * spot.down - top * s };
  }
  const watch = window.IntersectionObserver ? new IntersectionObserver((list) => { const e = list[list.length - 1]; if (spot && e.target === spot.at) { seen = e.isIntersecting; rest(); } }) : null;
  // On phones a window over the calendar covers her; on computers she's beside it
  const COVERS = ["modal", "weather-modal", "checkin-modal", "traffic-modal", "twday-modal"];
  const covered = () => !open && !(spot && spot.over) && !document.body.classList.contains("desk") && COVERS.some((id) => { const m = $(id); return m && !m.classList.contains("hidden"); });
  function rest() { // she stops moving while nobody can see her
    if (!up) return;
    const v = !spot || !seen || covered() || !live();
    if (v !== off) { off = v; Claudia.parts.Face.size({ off: v }); }
  }
  const pace = (s) => { if (up) Claudia.parts.Face.size({ beat: s === "speaking" || s === "breathing" || s === "loading" ? 0 : beat }); };
  // Called whenever her box may have changed: a new month, tab or window size, the Ask AI window opening or closing
  function settle() {
    const b = box();
    if (!b || !spot || b.at !== spot.at) {
      if (watch) { watch.disconnect(); if (b) watch.observe(b.at); }
      seen = true;
    }
    spot = b;
    if (roam) {
      if (!b || !live()) roam.remove(); // the still picture alone
      else if (roam.parentNode !== b.at) { b.at.append(roam); if (up) her.fit(); }
    }
    rest();
    if (b && !her && may()) soon();
  }
  function soon() {
    const again = () => setTimeout(settle, 15000); // no signal just then
    if (open) { clearTimeout(timer); timer = 0; return void begin().catch(again); }
    if (timer) return;
    const quiet = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 3000 }) : (f) => setTimeout(f, 1);
    const go = () => { timer = setTimeout(() => quiet(() => { timer = 0; if (box() && may()) begin().catch(again); }), 1200); }; // the calendar first
    if (document.readyState === "complete") go(); else { timer = -1; addEventListener("load", go, { once: true }); }
  }
  const begin = () => load().then(appear);
  function appear() {
    if (her) return her;
    style();
    roam = document.createElement("div");
    roam.className = "ac-her";
    roam.setAttribute("aria-hidden", "true"); // the still picture under her has her name
    const b = box();
    if (b) { spot = b; b.at.append(roam); }
    const F = Claudia.parts.Face, face = F.load; // her own code doesn't say when her face is up
    F.load = (...a) => { const p = face(...a); p.then(() => setTimeout(() => { up = true; off = null; pace(status); settle(); if (roam.isConnected) her.fit(); roam.classList.add("up"); if (!saved().had) save({ had: 1 }); feel(); setTimeout(ahead, 4000); }, 0), () => {}); return p; };
    her = Claudia.show(roam, { idle: REST, frame, onstate: heard });
    return her;
  }
  // Does she slow this device down? The page's own pace while she moves, against its pace while she holds still for a second.
  // A phone that's slow by itself (busy, hot, saving its battery) doesn't count against her
  async function feel() {
    const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), F = Claudia.parts.Face;
    const away = () => !spot || !seen || open || document.hidden || covered() || !may();
    const page = (n, at) => new Promise((ok) => { // the usual time between two pictures of the page (at: how far up the sorted list); 0 if something came in between
      const a = [];
      let last = 0;
      const look = (t) => {
        if (away()) return ok(0);
        if (last) a.push(t - last);
        last = t;
        if (a.length < n) requestAnimationFrame(look); else ok(Math.round(a.sort((x, y) => x - y)[(n * at) | 0]));
      };
      requestAnimationFrame(look);
    });
    await sleep(5000); // the calendar has settled by then
    for (let turns = 0, half = false; turns < 100; turns++) {
      const moving = away() ? 0 : await page(60, half ? 0.4 : 0.5); // at half speed every other picture may be a slow one
      if (!moving) { await sleep(4000); continue; }
      times.push(moving);
      if (moving < 45) { if (saved().hard) save({ hard: 0 }); return; }
      F.size({ off: true });
      const still = await page(30, 0.5);
      F.size({ off: !!off });
      if (!still) { await sleep(4000); continue; }
      times.push(-still);
      if (still > moving * 0.7) return; // it isn't her
      if (!half) { half = true; beat = 1000 / 15; pace(status); await sleep(1000); continue; }
      tired = true;
      const hard = (saved().hard || 0) + 1;
      save(hard < 3 ? { hard } : { hard: 0, wait: Date.now() + WAIT_DAYS * 864e5 });
      return settle();
    }
  }
  // What her own code says she's doing
  function heard(s, p) {
    if ((s === "speaking" || s === "breathing") && saved().on == null && !aside) switchTo(1); // muted, only their own tap brings her back
    if (outside) { const f = outside; pace(s); radio(s === "speaking" || s === "breathing" ? "speaking" : "idle"); return f(s, p); }
    if (s === "loading") { pace(s); return; }
    pace(s);
    if (s !== "speaking" || status !== "loading") return;
    const job = Claudia.parts.Voice.job; // without her voice, her own code goes on moving her lips: stop instead, and say so
    if (job && job.mode === "silent") { turn++; status = kept ? "silent" : "lost"; setTimeout(() => { her.stop(); draw(); }, 0); return; }
    status = "speaking"; kept = true; draw();
  }

  // ---------------------------------------------------------------- outside the Ask AI window: assets/guide.js
  let outside = null; // told how it goes while she says something there
  let aside = false; // what she's saying doesn't turn her on for the other pages: the introduction (Adam, 2026-12-31, 10:26 AM)
  // A tap asks for sound, so iPhones play it even with the ring switch off; done, the vendor's own music may go on
  const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* not offered */ } };
  let whole = null; // her own code's way of fetching her voice, set aside while she says a recorded line
  const voiceFiles = (yes) => { const O = Claudia.parts.Voice.Own; if (!yes && !whole) { whole = O.load; O.load = () => Promise.resolve(); } else if (yes && whole) { O.load = whole; whole = null; } };
  // A recorded line: an MP3 and its lips. Browsers start an MP3 a few hundredths of a second apart, so her lips are set by where the sound begins
  const LINES = "test-files/lines/", tapes = new Map();
  const starts = (x) => { const top = [], n = Math.min(200, Math.floor(x.length / 120)); for (let b = 0; b < n; b++) { let m = 0; for (let i = b * 120; i < b * 120 + 120; i++) m = Math.max(m, Math.abs(x[i])); top.push(m); } const most = Math.max(...top); return top.findIndex((v) => v > most * 0.2) * 120; };
  const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), floats = (b64) => Float32Array.from(new Int16Array(bytes(b64).buffer), (v) => v / 1000);
  function recorded(name) {
    if (!tapes.has(name)) {
      tapes.set(name, (async () => {
        const got = async (kind) => { const r = await fetch(`${LINES}${name}.${kind}`); if (!r.ok) throw new Error(`${name}.${kind}: ${r.status}`); return kind === "json" ? r.json() : r.arrayBuffer(); };
        const [j, mp3] = await Promise.all([got("json"), got("mp3")]), Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const sound = await new Promise((ok, no) => { const p = new Offline(1, j.sr, j.sr).decodeAudioData(mp3, ok, no); if (p && p.then) p.then(ok, no); }), x = sound.getChannelData(0);
        const late = starts(x) - (j.lines[0].from + j.lines[0].on), kept = await Claudia.parts.Voice.Own.keep();
        for (const l of j.lines) { const s = new Float32Array(l.n), at = l.from + late; s.set(x.subarray(Math.max(0, at), Math.max(0, at + l.n)), Math.max(0, -at)); kept.set(l.text, { sr: j.sr, gap: l.gap, k: { ...l.k, lips: floats(l.lips), aim: l.aim ? floats(l.aim) : undefined }, sound: s }); }
      })());
      tapes.get(name).catch(() => tapes.delete(name)); // no signal just then: again the next time
    }
    return tapes.get(name);
  }
  // Her voice, ready to speak: on hears how far it is, while it's still on its way to this device. It goes on by itself, whatever is on
  // screen. Gives whether she has it now
  async function bring(on = () => {}) {
    try { await load(); } catch { return false; }
    const O = Claudia.parts.Voice.Own, t = setInterval(() => on(here), 250);
    on(here);
    try { await stock().catch(() => {}); voiceFiles(true); await O.load(); kept = !O.simple; return kept; } catch { return false; } finally { clearInterval(t); } // without a store in this browser, her own code fetches it
  }
  // How many words into what she's saying she is (0: the first), while she says it
  function wordsIn() {
    const j = Claudia.parts.Voice.job;
    if (!j || j.dead || j.at < 0) return -1;
    const L = j.lines[j.at], W = L.k && L.k.words, before = j.lines.slice(0, j.at).reduce((n, l) => n + l.dots.length, 0);
    return before + (W && W.length && j.word > 0 ? Math.min(L.dots.length - 1, Math.floor((j.word * L.dots.length) / W.length)) : 0);
  }
  // She says something: files are its recordings, if it has any; on hears how it goes, word how far she is. Gives "spoken",
  // "captions" (no sound here), "failed" or "stopped"
  async function tell(text, { files = null, on = () => {}, mood = "warm", word = null, aside: apart = false } = {}) { // "blocked": an iPhone wants another tap first
    const me = ++turn;
    if (her) her.stop();
    outside = on;
    aside = apart;
    session("playback");
    on("loading", 0);
    let how = "failed";
    try {
      if (typeof Claudia === "undefined") await load();
      if (me !== turn) return "stopped";
      appear();
      wake(); // in the tap whenever possible: iPhones allow sound only from there
      if (APPLE && !woken) how = "blocked";
      else {
        voiceFiles(!files);
        if (files) await Promise.all(files.map(recorded));
        if (me !== turn) return "stopped";
        const follow = word && setInterval(() => { const n = me === turn ? wordsIn() : -1; if (n >= 0) word(n); }, 120);
        try { how = await her.say(text, mood); } finally { clearInterval(follow); }
      }
    } catch (e) { console.warn("Claudia:", e && e.message); }
    if (me !== turn) return "stopped";
    outside = null;
    aside = false;
    session("auto");
    radio("idle");
    pace("idle");
    return how;
  }
  function hush() {
    turn++;
    if (her) her.stop();
    if (!outside) return;
    outside = null;
    aside = false;
    session("auto");
    radio("idle");
    pace("idle");
  }
  // Ahead of time: the mouths she talks with (about 4 MB, once on each device) and what she'd say to a first tap
  function ahead() {
    const n = navigator.connection;
    if (!can() || !may() || document.hidden || (n && (n.saveData || /2g|3g/.test(n.effectiveType || "")))) return;
    Claudia.parts.Face.lips().catch(() => {});
    if (typeof Guide !== "undefined") Guide.next().forEach((f) => recorded(f).catch(() => {}));
  }

  // ---------------------------------------------------------------- the Ask AI window
  function style() {
    if ($("ac-css")) return;
    const st = document.createElement("style");
    st.id = "ac-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  function build() {
    style();
    el = document.createElement("div");
    el.className = "ac";
    el.innerHTML = `<div class="ac-win"><img class="ac-still" alt="Claudia" draggable="false"></div>
      <div class="ac-side"><button type="button" class="ac-go"></button><p class="ac-note" aria-live="polite"></p><p class="ac-auto"><span></span> <button type="button"></button></p></div>`;
    el.querySelector(".ac-go").addEventListener("click", () => { if (status === "speaking") stop(); else { switchTo(1); read(true); } });
    el.querySelector(".ac-auto button").addEventListener("click", () => { switchTo(aloud() ? 0 : 1); if (!aloud() && busy()) stop(); else draw(); }); // turned off, she's quiet at once
    // The window closed, or another one took its place
    const m = $("checkin-modal");
    if (m) new MutationObserver(() => { if (open && (m.classList.contains("hidden") || !el.isConnected)) leave(); }).observe(m, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
  }
  // The calendar is closed, or left for another app or page: she's quiet at once, like the radio, and says nothing more when
  // they're back until she's asked (Adam, 2026-12-29, 8:32 AM: "her voice should cut off, like we do with the music")
  const cutOff = () => { stop(); if (typeof Guide !== "undefined") Guide.gone(); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") cutOff(); });
  addEventListener("pagehide", cutOff);
  const busy = () => status === "loading" || status === "speaking";
  const radio = (v) => document.dispatchEvent(new CustomEvent("claudia", { detail: v })); // it gets quiet while she speaks (assets/radio.js)
  function draw() {
    if (!outside) radio(status);
    if (!el) return;
    const go = el.querySelector(".ac-go"), note = el.querySelector(".ac-note"), line = el.querySelector(".ac-auto"), starts = status === "loading", coming = starts && !kept;
    const text = starts ? (coming ? `Getting Claudia's voice… ${Math.round(done)}%` : "One moment…") : status === "speaking" ? "Stop" : status === "said" ? "Hear it again" : "Hear Claudia read it";
    const icon = starts ? "none" : status === "speaking" ? "stop" : "play";
    if (go.dataset.shows !== text) { go.dataset.shows = text; go.innerHTML = `${ICON[icon]}<span>${text}</span>`; }
    go.disabled = starts;
    go.style.setProperty("--done", coming ? `${done}%` : "0%");
    go.hidden = !can() || status === "lost" || status === "silent";
    const says = status === "failed" ? "Claudia's voice couldn't load just now. Please check your connection and try again."
      : status === "lost" ? "Claudia's voice didn't finish loading. Please check your connection, then close the calendar and open it again."
      : status === "silent" ? "This browser can't play her voice."
      : coming ? "This is only for the first time." : "";
    if (note.textContent !== says) note.textContent = says;
    note.hidden = !says;
    const on = aloud(); // on: there from the first word she reads, so it can be turned off right then
    line.hidden = !can() || status === "lost" || status === "silent";
    line.style.visibility = !on && busy() ? "hidden" : ""; // its place is kept, so that nothing moves under their eyes when she stops
    line.firstElementChild.textContent = on ? "Claudia reads each answer aloud." : "";
    line.lastElementChild.textContent = on ? "Turn that off" : "Have her read each new answer";
  }

  // Put her in the window that was just drawn. answer: what it says, which she reads aloud; or nothing while the vendor
  // types or picks a question
  function stand(win, answer) {
    const place = win.querySelector("[data-claudia]");
    if (!place) return;
    if (!el) build();
    el.querySelector(".ac-still").src = picture(answer);
    place.replaceWith(el);
    open = true;
    document.body.classList.add("ac-open");
    if (words !== (answer || "") || !answer) { turn++; if (her) her.stop(); status = "idle"; }
    words = answer || "";
    if (her) her.think(false);
    load().catch(() => {});
    settle();
    if (answer) tapped(); // while this may still be their tap
    const sure = onDevice().then((v) => { kept = v; draw(); return v; }), me = turn;
    draw();
    if (answer) { // the top of the window, where she is
      win.scrollTop = 0;
      const go = el.querySelector(".ac-go");
      if (!go.hidden) go.focus({ preventScroll: true });
      if (typeof Back !== "undefined" && Back.returning()) return; // an answer they've come back to isn't read again by itself
      sure.then(() => { if (me === turn && open && words === answer && aloud() && can() && !busy()) load().then(() => { if (me === turn && open && (woken || !APPLE)) read(false); }, () => {}); });
    } else sure.then((v) => { if (v && open && !words && aloud()) warm(); });
  }
  // They've tapped for something she'll read out: the sound is let go in that tap
  function tapped() {
    if (!aloud() || !can() || typeof Claudia === "undefined") return;
    try { appear(); wake(); if (kept) { voiceFiles(true); her.load().catch(() => {}); } } catch { /* she can still try when the answer comes */ }
  }
  // The vendor has just tapped Ask: she thinks too
  function thinking() {
    if (!el || !open) return;
    tapped();
    if (her) her.think(true);
  }
  // The answer goes along as she reads it: the sentence she's at is marked, and the window moves when it's further down (Adam, 2026-12-31, 8:29 AM:
  // "if Claudia is speaking, have the page scroll down automatically, with the relevant information highlighted as the details are read aloud")
  // Its sentences, as they stand there and as she says them: [{ show, say, line }], or null where the two can't be matched
  const SHORT = /(?:\b(?:St|Ave|Blvd|Dr|Rd|vs|Mr|Mrs|Ms|Jr|Sr|Gov|Gen|Rev|Ft|Mt|No|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec|[A-Z]|[ap]\.m)|^\s*\d{1,2})\.$/;
  function sentences(l) {
    const out = [];
    let from = 0;
    for (const m of l.matchAll(/[.!?]["')\]]?\s+(?=["'(]?[A-Z0-9])/g)) { const end = m.index + m[0].trimEnd().length; if (SHORT.test(l.slice(from, end))) continue; out.push(l.slice(from, end)); from = m.index + m[0].length; }
    return [...out, l.slice(from)].filter((x) => x.trim());
  }
  function pieces(text) {
    const A = text.split("\n"), B = listed(text).split("\n"), out = [];
    A.forEach((l, line) => {
      if (!l.trim()) return;
      const a = sentences(l), b = sentences(B[line]);
      if (a.length === b.length) a.forEach((show, k) => out.push({ show, say: b[k], line })); else out.push({ show: l, say: B[line], line });
    });
    const say = inWords(out.map((x) => x.say.trim()).join("\n")).split("\n");
    return say.length === out.length ? out.map((x, k) => ({ ...x, say: say[k] })) : null;
  }
  let trail = null; // { free, done() } while an answer is followed
  function follow() { // gives the words she's to say, or "" where the answer isn't there to follow
    if (trail) trail.done();
    const win = el && el.closest("[data-rd-askwin]"), box = win && win.querySelector(".rd-ask-answer"), all = box ? box.textContent : "", P = all && pieces(all), modal = $("checkin-modal");
    if (!P || !P.length) return "";
    const parts = document.createDocumentFragment();
    let at = 0, n = 0;
    for (const p of P) {
      const i = all.indexOf(p.show, at);
      if (i < 0) return "";
      p.el = document.createElement("span");
      p.el.textContent = p.show;
      p.from = n;
      n += p.say.split(/\s+/).filter(Boolean).length;
      parts.append(all.slice(at, i), p.el);
      at = i + p.show.length;
    }
    parts.append(all.slice(at));
    box.removeAttribute("aria-live"); // the same words again: nothing new to announce
    box.replaceChildren(parts);
    const me = turn, hands = () => { mine.free = true; }, EVENTS = ["wheel", "touchmove"]; // free: they've moved the window themselves, so it stays where they want it
    let now = null;
    const look = setInterval(() => {
      if (me !== turn) return mine.done(); // she's on to something else
      const k = status === "speaking" ? wordsIn() : -1;
      if (k < 0) return;
      const p = P.filter((x) => x.from <= k).pop();
      if (!p || p === now) return;
      if (now) now.el.classList.remove("ac-now");
      now = p;
      p.el.classList.add("ac-now");
      if (mine.free) return;
      const r = p.el.getBoundingClientRect(), s = el.getBoundingClientRect(), roof = s.right > r.left && s.left < r.right ? s.bottom + 14 : 60, floor = innerHeight - 16; // she stands above it on a phone, beside it on a computer
      if (r.top < roof - 4 || r.bottom > floor) modal.scrollBy({ top: r.top - roof, behavior: calm.matches ? "auto" : "smooth" });
    }, 120);
    for (const e of EVENTS) modal.addEventListener(e, hands, { passive: true });
    const mine = trail = { free: false, done() { clearInterval(look); for (const e of EVENTS) modal.removeEventListener(e, hands); if (now) now.el.classList.remove("ac-now"); if (trail === mine) trail = null; } };
    return P.map((p, k) => `${!k ? "" : p.line === P[k - 1].line ? " " : "\n"}${p.say}`).join("");
  }
  async function read(asked) { // asked to, by a tap on her button; or by herself
    if (!words) return;
    const me = ++turn;
    outside = null;
    if (asked) called = true; // by herself, she stays the still picture where that's the rule
    status = "loading"; done = here;
    draw();
    session("playback");
    let how = "failed";
    try {
      if (typeof Claudia === "undefined") await load();
      if (me !== turn) return;
      appear();
      wake(); // in the tap whenever possible: iPhones allow sound only from there
      if (!kept) { await bring((p) => { if (me === turn && p !== done) { done = p; draw(); } }); if (me !== turn) return; draw(); } // still on its way
      voiceFiles(true);
      if (live()) { // a tap asks for her live, even where her still picture is the rule
        if (!roam.isConnected && spot) { spot.at.append(roam); if (up) her.fit(); }
        if (up) { off = false; Claudia.parts.Face.size({ off: false }); }
      }
      her.think(false);
      const say = follow() || spoken(words);
      how = await her.say(say);
    } catch (e) { console.warn("Claudia:", e && e.message); }
    if (me !== turn) return;
    if (trail) trail.done();
    session("auto");
    status = how === "spoken" ? "said" : how === "captions" ? (kept ? "silent" : "lost") : how === "failed" ? "failed" : "idle";
    draw();
  }
  function stop() {
    if (!busy()) return;
    turn++;
    status = "idle";
    if (trail) trail.done();
    if (her) her.stop();
    session("auto");
    draw();
  }
  function leave() {
    open = called = false;
    document.body.classList.remove("ac-open");
    stop();
    if (her) her.think(false);
    settle(); // back to her box on the calendar
  }

  for (const id of COVERS) { const m = $(id); if (m) new MutationObserver(rest).observe(m, { attributes: true, attributeFilter: ["class"] }); }
  if (calm.addEventListener) calm.addEventListener("change", settle);

  // ---------------------------------------------------------------- the answer's words, the way people say them
  // "+18%" is "plus eighteen percent", "Sat Jan 2" is "Saturday, January second", "10 AM–5 PM" is "ten A M to five P M".
  // Left to herself she'd read 1,200 as "twelve oh zero", and signs, dates and short forms not at all.
  const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
  const TENS = "- - twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
  const DAYS = { sun: "Sunday", mon: "Monday", tue: "Tuesday", tues: "Tuesday", wed: "Wednesday", thu: "Thursday", thur: "Thursday", thurs: "Thursday", fri: "Friday", sat: "Saturday" };
  const MONTHS = { jan: "January", feb: "February", mar: "March", apr: "April", may: "May", jun: "June", jul: "July", aug: "August", sep: "September", sept: "September", oct: "October", nov: "November", dec: "December" };
  function num(n) {
    n = Math.floor(n);
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
    if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${num(n % 100)}` : ""}`;
    if (n > 1000 && n < 2000 && n % 100 === 0) return `${ONES[n / 100]} hundred`;
    if (n < 1e6) return `${num(n / 1000)} thousand${n % 1000 ? ` ${num(n % 1000)}` : ""}`;
    return `${num(n / 1e6)} million${n % 1e6 ? ` ${num(n % 1e6)}` : ""}`;
  }
  const LAST = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
  const nth = (n) => num(n).replace(/[a-z]+$/, (w) => LAST[w] || (w.endsWith("y") ? `${w.slice(0, -1)}ieth` : `${w}th`));
  const pair = (n) => (n < 10 ? `oh ${ONES[n]}` : num(n)); // the second half of a year, a time or a house number
  const year = (y) => (y % 100 === 0 ? (y % 1000 === 0 ? num(y) : `${num(y / 100)} hundred`) : y > 2000 && y < 2010 ? `two thousand ${ONES[y % 10]}` : `${num(y / 100)} ${pair(y % 100)}`);
  const amount = (s) => { const [a, b] = String(s).replace(/,/g, "").split("."); return num(Number(a)) + (b ? ` point ${[...b].map((d) => ONES[d]).join(" ")}` : ""); };
  // Adam, 2026-12-29: "the Saenger Theater is pronounced with a hard "G", so it sounds like "sanger", not "sanjer"." Her voice makes
  // that G soft however it's spelled with an e, or drops it; "Sanggur" came out like "anger" in nine takes of nine. The other names around
  // here that aren't said the way they're spelled go the same way
  const SAID = { ASH: "Ash", BBQ: "barbecue", BOO: "Boo", DEMA: "Deema", EXPO: "Expo", FAN: "Fan", LUNA: "Luna", NAR: "N A R", NOLA: "Nola", NXT: "Next", SET: "Set", OK: "okay", FAQ: "F A Q", GET: "Get", THE: "the", APP: "App", YOUR: "Your", DAYS: "Days" };
  // Streets (Adam, 2026-12-31: ""Road" for "Rd", "Drive" for "Dr", "Street" for "St" ... the correct reading of ... (1200 St. Peters St.) would be "1200 Saint
  // Peters Street""). "St." is Saint in front of a name and Street after one; "Dr." is Doctor in front of a name and Drive after one
  const SAINTS = /^(?:Aloysius|Alphonsus|Andrews?|Anne?|Anthony|Augustine|Bernard|Catherine|Cecilia|Charles|Claude|Croix|Denis|Dominic|Elizabeth|Ferdinand|Francis|Gabriel|George|Helena|James|John|Joseph|Jude|Katharine|Lawrence|Louis|Lucia|Luke|Margaret|Marie|Mark|Martin|Mary|Matthew|Maurice|Michael|Nicholas|Nick|Patrick|Paul|Pete|Peters?|Petersburg|Philip|Rita|Roch|Rose|Stephen|Tammany|Theresa|Thomas|Vincent)(?:'s)?$/;
  const WAYS = { ave: "Avenue", av: "Avenue", blvd: "Boulevard", rd: "Road", ln: "Lane", hwy: "Highway", pkwy: "Parkway", expy: "Expressway", ct: "Court", pl: "Place", cir: "Circle", sq: "Square" };
  // Not the name of a street, though it starts with a capital
  const PLAIN = /^(?:A|After|All|Along|An|And|At|Bayou|Before|Between|Both|By|Cross|Down|Each|East|Every|Fort|From|Grand|In|Is|Lake|Lower|Meet|Mount|Near|North|Of|On|Onto|Or|Outside|Past|Port|Route|See|South|Take|The|To|Up|Upper|Visit|West|When|Where|With|Crash)$/;
  function streets(t) {
    // the word in front, if it's a name; and whether a full stop also ends the sentence
    const named = (all, at) => { const w = /(\S+) +$/.exec(all.slice(0, at)); return !!w && /^(?:[A-Z][\w'-]*|\d+(?:st|nd|rd|th))$/.test(w[1]) && !PLAIN.test(w[1]); };
    const ends = (rest) => /^\s*$|^\s+(?:(?:A|About|After|All|An|And|At|Before|Both|But|Each|Expect|For|From|He|If|In|It|It's|Its|Many|Most|No|On|Right|She|So|Some|That|The|Then|There|There's|These|They|This|Those|We|You|Your)\s|[A-Z][\w'-]* (?:is|are|was|were|has|have|will|should|starts?|begins?|runs?|rolls?|goes)\b|[A-Z][\w'-]*(?: [a-z]+){0,3}:)/.test(rest);
    return t.replace(/\bSt\b(\.?)/g, (m, dot, at, all) => {
      const rest = all.slice(at + m.length), next = /^\s+([A-Z][\w'-]*)/.exec(rest), name = named(all, at);
      if (next && (SAINTS.test(next[1]) || (!name && !ends(rest)))) return "Saint";
      return name || dot ? `Street${dot && ends(rest) ? "." : ""}` : m;
    }).replace(/\bDr\b(\.?)/g, (m, dot, at, all) => {
      const rest = all.slice(at + m.length), next = /^\s+[A-Z]/.test(rest), name = named(all, at);
      if (next && !(name && (!dot || ends(rest)))) return "Doctor";
      return name ? `Drive${dot && ends(rest) ? "." : ""}` : m;
    }).replace(/\b(Ave|Av|Blvd|Rd|Ln|Hwy|Pkwy|Expy|Ct|Pl|Cir|Sq)\b(\.?)/g, (m, w, dot, at, all) => (/^(?:Av|Ct|Pl|Cir|Sq)$/.test(w) && !named(all, at) ? m : `${WAYS[w.toLowerCase()]}${dot && ends(all.slice(at + m.length)) ? "." : ""}`))
      .replace(/\b(Jr|Sr)\b(\.?)/g, (m, w, dot, at, all) => `${w === "Jr" ? "Junior" : "Senior"}${dot && ends(all.slice(at + m.length)) ? "." : ""}`)
      .replace(/\b(Ft|Mt)\.?(?=\s+[A-Z])/g, (m, w) => (w === "Ft" ? "Fort" : "Mount")).replace(/\bGen\.(?=\s+[A-Z])/g, "General").replace(/\bRev\.(?=\s+[A-Z])/g, "Reverend")
      .replace(/\b([NSEW]) (?=(?:[A-Z][\w'-]+ ){1,3}(?:Street|Avenue|Boulevard|Road|Drive|Highway|Parkway)\b)/g, (m, c) => `${{ N: "North", S: "South", E: "East", W: "West" }[c]} `);
  }
  // The comma before a "too" that means "also": the end of a sentence, a sign or a small word comes after it, and not what there's too much of
  const ALSO = /,(?=\s+too(?:\s*(?:[.,;:!?…()–—"'”’]|$)|\s+(?:and|but|or|nor|so|as|if|when|while|because|since|though|although|until|before|after|for|from|in|on|at|by|with|to|of|the|a|an|this|that|these|those|they|we|you|he|she|it|is|are|was|were|will|would|should|could|can|did|do|does|has|have|had)\b))/gim;
  // A list on screen has every line alike, which is how a list reads best. Heard, it would drone: so from the second line on she says it a little
  // differently each time, and leaves out what the line before has just said (Adam, 2026-12-31, 8:04 AM: "please use synonyms whenever the text might
  // become repetitive"). "2. Sunday, Jan 3: about 5,800 visitors" becomes "Sunday, Jan 3: around 5,800"
  const ROUGH = ["about", "around", "roughly", "close to"], DAYDATE = /\b(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day, [A-Z][a-z]{2,8}\.? \d{1,2}\b/;
  const OF_WHAT = /(\d[\d,]*) (visitors at the market|market visitors|visitors a day|visitors|people|passengers|guests)\b/;
  const SALES = [ // "Your sales: about 8% below your usual Tuesday."
    null, (n, up, d) => `You'd likely sell ${n} ${up ? "more" : "less"} than on a usual ${d}`, (n, up, d) => `Sales look ${n} ${up ? "above" : "below"} your ${d} average`, (n, up, d) => `For you that's ${n} ${up ? "better" : "slower"} than a usual ${d}`];
  function listed(text) {
    let j = 0, day = "", what = "";
    return text.split("\n").map((l) => {
      if (!/^\s*(?:[•*·]|[-–—](?=\s)|\d{1,2}[.)]\s)/.test(l)) { j = 0; day = what = ""; return l; }
      const d = (l.match(DAYDATE) || [""])[0], w = (l.match(OF_WHAT) || [])[2] || "";
      let k = j;
      if (j) {
        if (d && d === day) l = l.replace(new RegExp(`(?:[:,]\\s*)?${d.replace(".", "\\.")}(,?)`), (m, c) => (c || !/^[:,]/.test(m) ? "," : "")).replace(/^(\s*(?:[•*·]|[-–—]|\d{1,2}[.)])\s*),\s*/, "$1");
        if (w && w === what) l = l.replace(OF_WHAT, "$1");
        l = l.replace(/Your sales: about (\d+%) (above|below) your usual (\w+day)\b/, (m, n, up, on) => (SALES[j % 4] ? SALES[j % 4](`about ${n}`, up === "above", on) : m)).replace(/^(.*?: about \d+% (?:above|below)) your usual (\w+day)\b/, (m, a, on) => `${a} ${["your usual", "a usual", "your average", "a typical"][j % 4]} ${on}`);
        l = l.replace(/\babout (?=\$?\d)/g, () => `${ROUGH[k++ % 4]} `);
      }
      j++; day = d || day; what = w || what;
      return l;
    }).join("\n");
  }
  const spoken = (text) => inWords(listed(String(text || "")));
  function inWords(text) {
    const D = "(\\d[\\d,]*(?:\\.\\d+)?)", MON = `(${Object.values(MONTHS).join("|")})`;
    let t = String(text || "").replace(/\r/g, "").replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\u2212/g, "-").replace(/\u2019/g, "'").replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "");
    // Each line is a sentence of its own; a list's dots and numbers go
    t = t.split("\n").map((l) => l.trim().replace(/^(?:[•*·]|[-–—](?=\s))\s*/, "").replace(/^(\d{1,2})[.)]\s+/, (m, n) => `${num(+n)}. `)).filter(Boolean).map((l) => (/[.!?:;,…]["')\]]?$/.test(l) ? l : `${l}.`)).join("\n");
    // Short forms
    t = t.replace(/\bvs?\.?(?=\s+[A-Z])/g, "versus").replace(/\bvs\b\.?/g, "versus").replace(/\b([NSEW])\.\s*(?=[A-Z])/g, (m, c) => `${{ N: "North", S: "South", E: "East", W: "West" }[c]} `)
      .replace(/\bGov\.?(?=\s+[A-Z])/g, "Governor");
    t = streets(t)
      .replace(/\be\.g\.,?/gi, "for example,").replace(/\bi\.e\.,?/gi, "that is,").replace(/\betc\.?(?=\s|$|[),])/g, "and so on").replace(/\bapprox\./gi, "about").replace(/\bavg\b\.?/gi, "average").replace(/\best\.(?=[\s"')])/g, "estimated").replace(/\bEst\.(?=[\s"')])/g, "Estimated").replace(/\bincl\./g, "including")
      .replace(/\bhrs?\b\.?/g, "hours").replace(/\bmins?\b\.?(?=\s|$|[,)])/g, "minutes").replace(/\bmph\b/gi, "miles an hour").replace(/\bw\/o\b/g, "without").replace(/\bw\/\s?/g, "with ").replace(/\bNYE\b/g, "New Year's Eve").replace(/\bAI\b/g, "A I").replace(/\bID\b/g, "I D")
      .replace(/\s*&\s*/g, " and ").replace(/\s*@\s*/g, " at ").replace(/#(?=\d)/g, "number ").replace(/\s*°\s*F\b|\s*°/g, " degrees").replace(/\s*[×]\s*/g, " times ").replace(/\s*→\s*/g, " to ").replace(/\s*=\s*/g, " equals ").replace(/[~≈]\s*(?=[$\d])/g, "about ").replace(/<\s*(?=[$\d])/g, "under ").replace(/>\s*(?=[$\d])/g, "over ").replace(/≥\s*/g, "at least ").replace(/≤\s*/g, "at most ").replace(/(\d)\s?["”](?=\s|[.,;)]|$)/g, "$1 inches").replace(/\b24\/7\b/g, "around the clock").replace(/\b50\/50\b/g, "fifty-fifty").replace(/\b1\/2\b(?=\s[a-z])/g, "half").replace(/\b(1[0-2]|[1-9])\/([12]?\d|3[01])\b(?!\/|\d)/g, (m, a, b) => `${Object.values(MONTHS).filter((x, i, all) => all.indexOf(x) === i)[a - 1]} ${+b}`).replace(/(\d)x\b/g, "$1 times").replace(/(\$\d[\d,.]*)\/(?=[a-z])/g, "$1 a ");
    // Days of the week and months: "Sun" only where it can't be the sun
    t = t.replace(/\b(Mon|Tues?|Wed|Thurs?|Thu|Fri|Sat)(s?)\b\.?(?!')/g, (m, d, s) => DAYS[d.toLowerCase()] + s).replace(/\bSun\b\.?(?=\s*(?:\(?\s*(?:[A-Z][a-z]{2,8}\.? \d|\d)|[,:–/)-]|$))|(?<=(?:day|to|and|or)\s?[–/-]?\s?)\bSun\b\.?/gm, "Sunday")
      .replace(/\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b\.?(?=\s+\d|\s*[–-]\s*[A-Z\d]|\s+(?:and|to|through)\b)/g, (m, x) => MONTHS[x.toLowerCase()]);
    t = t.replace(/(day)\s?[–—-]\s?(?=(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day)/g, "$1 to ").replace(/(day)\/(?=(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day)/g, "$1 and ").replace(new RegExp(`(day),? (?=${MON} \\d)`, "g"), "$1, ");
    // Ranges, then signs
    t = t.replace(/(\d|%|\b[AaPp]\.?[Mm]\.?|degrees)\s?[–—-]\s?(?=[$+-]?\d)/g, "$1 to ").replace(new RegExp(`(\\d)\\s?[–—-]\\s?(?=${MON} \\d)`, "g"), "$1 to ").replace(/(\b\d{1,3}) to -(?=\d)/g, "$1 to minus ");
    // Times: a period after "p.m." ends the sentence only before a new one
    t = t.replace(/\b(\d{1,2})(?::(\d\d))?\s*([AaPp])(\.?)\s?[Mm]\b(\.?)/g, (m, h, mm, ap, inner, dot, at, all) => {
      const rest = all.slice(at + m.length), end = dot && (!inner || /^\s*$|^\s+(?!(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day)[A-Z]/.test(rest));
      return `${num(+h)}${mm && +mm ? ` ${pair(+mm)}` : ""} ${ap.toUpperCase()} M${end ? "." : ""}`;
    }).replace(/\b(\d{1,2}):(\d\d)\b/g, (m, h, mm) => `${num(+h)}${+mm ? ` ${pair(+mm)}` : " o'clock"}`);
    t = t.replace(/\b([AP] M)\s?[–—-]\s?(?=[a-z])/g, "$1 to ");
    // Dates: "January 2", "January 2 to 4", "January 2, 9 and 16", with or without a year
    const after = "(?!,\\d{3})(?=[,.;:)!?]|\\s+(?:and|or|to|are|is|look|looks|have|has|at|with|for|when|in|on|should|will|could|may|were|was|—|–)\\b|\\s+[—–-]|\\s*$)";
    t = t.replace(new RegExp(`\\b${MON} (\\d{1,2})(?:st|nd|rd|th)?(?![\\d%]|,\\d{3}|\\.\\d)((?:, \\d{1,2}(?=, \\d|,? (?:and|or) \\d))*,? (?:and|or|to) \\d{1,2}(?:st|nd|rd|th)?${after})?(,? (?:19|20)\\d\\d\\b)?`, "gm"),
      (m, mon, d, more = "", y = "") => `${mon} ${nth(+d)}${more.replace(/\d+(?:st|nd|rd|th)?/g, (x) => nth(parseInt(x, 10)))}${y ? `, ${year(+y.replace(/\D/g, ""))}` : ""}`);
    // Money
    const thing = "(?=[\\s-](?:off|items?|bracelets?|pieces?|gifts?|deals?|bills?|sales?|purchases?|tables?|bins?|prices?|range|minimum|options?|table)\\b)";
    t = t.replace(new RegExp(`\\$${D} to \\$?${D}(?!\\s?%)`, "g"), (m, a, b) => `${amount(a)} to ${amount(b)} dollars`).replace(new RegExp(`\\$${D}\\s?[Kk]\\b`, "g"), (m, a) => `${num(Math.round(Number(a.replace(/,/g, "")) * 1000))} dollars`)
      .replace(new RegExp(`\\$${D}${thing}`, "g"), (m, a) => `${amount(a)} dollar`).replace(/\$(\d[\d,]*)\.(\d\d)\b/g, (m, a, c) => `${amount(a)} dollar${a === "1" ? "" : "s"}${+c ? ` and ${num(+c)} cents` : ""}`).replace(new RegExp(`\\$${D}`, "g"), (m, a) => `${amount(a)} dollar${a === "1" ? "" : "s"}`);
    // Percentages and signed numbers
    t = t.replace(/(^|[\s(,:])\+\s?(?=\d)/gm, "$1plus ").replace(/(^|[\s(,:])[-–]\s?(?=\d)/gm, "$1minus ").replace(new RegExp(`${D}\\s?%`, "g"), (m, a) => `${amount(a)} percent`).replace(/%/g, " percent");
    // Everything else: thousands, places, decades, years, house numbers, plain numbers
    t = t.replace(/(\d+(?:\.\d+)?)\s?K\b/g, (m, a) => num(Math.round(Number(a) * 1000))).replace(/\b(\d+)(?:st|nd|rd|th)\b/g, (m, a) => nth(+a)).replace(/\b(19|20)([2-9])0s\b/g, (m, c, a) => `${num(+c)} ${TENS[a].slice(0, -1)}ies`).replace(/'?\b([2-9])0s\b/g, (m, a) => `${TENS[a].slice(0, -1)}ies`)
      .replace(/(\d)\+(?=\s|[.,;:)]|$)/g, "$1 or more").replace(/(?<![\d,.])((?:19|20)\d\d)(?![\d,]\d|\.\d|\s+(?:market|visitors|people|fans|shoppers|guests|passengers|attend))\b/g, (m, y) => year(+y)).replace(/(?<![\d,.$])([1-9]\d?)(\d\d)(?= (?:(?:North|South|East|West) [A-Z]|(?:[A-Z][\w'-]+ ){1,4}(?:Street|Avenue|Boulevard|Road|Drive|Highway|Parkway|Place|Court|Lane|Circle)\b))/g, (m, a, b) => (b === "00" ? num(+(a + b)) : `${num(+a)} ${pair(+b)}`))
      .replace(new RegExp(D.replace("[\\d,]*", "(?:[\\d,]*\\d)?"), "g"), (m, a) => amount(a));
    // Names said another way than they're written, and initials letter by letter
    t = t.replace(/\b([Cc])af[eé] ([Dd])u Monde\b/g, "$1afe $2u Mond").replace(/\b([Cc])igar(s?)\b/g, (m, c, s) => `${c === "C" ? "S" : "s"}uh Gar${s}`).replace(/\b([Gg])uitar(s?)\b/g, "$1atarre$2")
      .replace(/\bSaenger\b/g, "Sanggur").replace(/\bTchou?pitoulas\b/g, "Choppa-toolus").replace(/\bMarigny\b/g, "Marrany").replace(/\bChartres\b/g, "Charters").replace(/\bBurgundy\b/g, "Ber Gundy").replace(/\b([Bb])ourbon(?=s?\b)/g, "$1urben").replace(/\bTrem(?:e\b|é)/g, "Tremay").replace(/\bkrewedelusion\b/gi, "crew delusion").replace(/\b([Kk])rewe(s?)\b/g, (m, k, x) => `${k === "K" ? "C" : "c"}rew${x}`).replace(/\bVieux\b/g, "Voo").replace(/\bLUNA F[êe]te\b/g, "Luna Fet").replace(/\bLundi Gras\b/g, "Lundy Grah").replace(/\bNOLAxNOLA\b/g, "Nola by Nola").replace(/\$uicideboy\$/g, "Suicideboys").replace(/\bLGBTQ\+/g, "L G B T Q plus").replace(/\b(\w+)- and (\w+)-night\b/g, "$1 and $2 night")
      .replace(/\b[A-Z]{2,}\b/g, (w, at, all) => SAID[w] || (w.length > 5 || /^ [A-Z]{2,}\b/.test(all.slice(at + w.length)) || /\b[A-Z]{2,} $/.test(all.slice(0, at)) ? w : [...w].join(" ")));
    // "should, too": in one breath (Adam, 2026-12-31, 8:13 AM: "whenever she speaks a phrase that includes ", too", that comma should not denote a
    // pause"; 8:22 AM: "Only eliminate the pause where the "too" is meant to convey the same meaning as "also"", and keep it in ", too late to park")
    t = t.replace(ALSO, "");
    return t.replace(/\band\/or\b/g, "and or").replace(/([A-Za-z])\/(?=[A-Za-z])/g, "$1 and ").replace(/ {2,}/g, " ").trim();
  }

  onDevice().then((v) => { kept = kept || v; }); // known by the first tap
  return { stand, tapped, thinking, settle, spoken, can, tell, hush, bring, onDevice, warm, warmed, prepare, fetch: (names) => load().then(() => names.forEach((n) => recorded(n).catch(() => {})), () => {}), wake: () => { if (typeof Claudia !== "undefined") { appear(); wake(); } }, talks: () => saved().on === 1, muted: () => saved().on === 0, turn: switchTo, _here: () => here, _status: () => ({ status, done, kept, words, up, off, in: spot && (spot.at.closest("button, .ac-win") || spot.at).className, alive: up && !off && !!roam && roam.isConnected, why: why(), times, outside: !!outside, voice: typeof Claudia === "undefined" ? null : { pct: Claudia.parts.Voice.Own.pct, speed: Claudia.parts.Voice.Own.speed, simple: Claudia.parts.Voice.Own.simple, ok: Claudia.parts.Voice.ownOk } }) };
})();
