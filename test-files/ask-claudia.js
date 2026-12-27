// Claudia reads Ask AI's answers aloud (Adam, 2026-12-26, 7:37 PM: "The first thing I would like to do, regardless of what
// else is possible, is to allow Claudia to speak Claude's answers to whatever questions they enter"). No microphone: "any
// user input within the app will be limited to taps/clicks or typing."
// She stands in the Ask AI window (assets/redesign.js, askWindow): small beside the title while a vendor types, large
// beside or above the answer. Her voice is made on the vendor's own phone or computer, so nothing is sent anywhere and
// nothing is charged to the Claude account behind Ask AI. Her files are in the repository namebracelets/claudia (its
// README has her rules), at /claudia/ on the same address.
//  - Her code (0.2 MB) loads when the window opens. Her face (6 MB) and, once on each device, her voice (69 MB) load only
//    after a tap on "Hear Claudia read it".
//  - After that she reads each new answer by herself, until the vendor turns that off (fm:claudia {auto: 1 or 0}).
//  - Closing the window, leaving the page or tapping Stop quiets her.
const AskClaudia = (() => {
  const FILES = "/claudia/claudia.js", KEY = "fm:claudia", SIZE = "75 MB";
  const CSS = `
    .ac-win { position: relative; overflow: hidden; border-radius: 14px; background: #0b0c11; box-shadow: 0 0 0 2px #ffc72c; }
    .ac-her, .ac-still { position: absolute; inset: 0; width: 100%; height: 100%; }
    .ac-still { display: block; object-fit: cover; object-position: 50% 55%; transition: opacity .4s; }
    .ac.live .ac-still { opacity: 0; }
    .ac-go { display: flex; align-items: center; justify-content: center; gap: 9px; width: 100%; min-height: 46px; margin-top: 10px; padding: 8px 14px; border: 0; border-radius: 12px; color: #fff; font-size: 16px; line-height: 1.25; font-weight: 700; cursor: pointer; background: linear-gradient(#7e22ce, #7e22ce) 0 0 / var(--done, 0%) 100% no-repeat #581c87; }
    .ac-go:hover { background-color: #6b21a8; }
    .ac-go[disabled] { cursor: default; background-color: #581c87; }
    .ac-go svg { flex: none; width: 18px; height: 18px; fill: currentColor; }
    .ac-note { margin-top: 6px; font-size: 13px; line-height: 1.35; color: #57534e; text-align: center; }
    .ac-auto { margin-top: 2px; font-size: 13px; line-height: 1.35; color: #57534e; text-align: center; }
    .ac-auto button { min-height: 36px; padding: 0 2px; border: 0; background: none; color: #065f46; font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; }
    .ac [hidden] { display: none !important; }
    /* While a vendor types: beside the title, small, so the keyboard leaves room for the question */
    .rd-ask-intro { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 14px; align-items: center; }
    .rd-ask-intro .ac { display: contents; }
    .rd-ask-intro .ac-win { grid-column: 1; grid-row: 1; width: 76px; height: 95px; }
    .rd-ask-intro .ac-side { grid-column: 1 / -1; grid-row: 2; }
    .rd-ask-intro .ac-go, .rd-ask-intro .ac-note { display: none; }
    .rd-ask-intro .ac-auto { text-align: left; margin-top: 6px; }
    /* With the answer: across the window on phones, beside it where there's room */
    .rd-ask-read .ac { margin-top: 10px; }
    .rd-ask-read .ac-win { height: clamp(170px, 34vh, 300px); }
    @media (max-height: 520px) and (max-width: 719.98px) { .rd-ask-intro .ac-win { width: 60px; height: 75px; } #rd-askq { height: 58px; } } /* the smallest phones: the question stays above the keyboard */
    @media (min-width: 720px) {
      #checkin-modal:has([data-rd-askwin="answer"]) > .relative > .relative { max-width: 760px; }
      .rd-ask-read { display: grid; grid-template-columns: 264px minmax(0, 1fr); column-gap: 20px; align-items: start; }
      .rd-ask-read .ac-win { height: min(330px, 46vh); }
      .rd-ask-intro .ac-win { width: 104px; height: 130px; }
    }`;
  const ICON = { play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.2v13.6a.8.8 0 0 0 1.2.7l10.9-6.8a.8.8 0 0 0 0-1.4L6.2 2.5A.8.8 0 0 0 5 3.200z"/></svg>', stop: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="4" width="12" height="12" rx="2"/></svg>', none: "" };
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...o })); } catch { /* storage blocked */ } };
  const auto = () => saved().auto;
  const can = () => "WebAssembly" in window && "Worker" in window && !!(window.AudioContext || window.webkitAudioContext);

  // The picture until she comes alive, framed as she'll be: across the window with the answer on phones, upright otherwise
  const wide = () => !!(window.matchMedia && matchMedia("(min-width: 720px)").matches);
  const picture = (answer) => (answer && !wide() ? "test-files/claudia-stage.webp" : "test-files/claudia.webp");

  let el = null, her = null, code = null, words = "", turn = 0, open = false;
  // kept: her voice is on this device. status: idle, loading, speaking, said; failed (her code didn't load), lost (her voice
  // didn't: only reopening the page tries again) or silent (no sound in this browser)
  let status = "idle", done = 0, kept = false;

  const load = () => (code ??= new Promise((ok, no) => {
    if (typeof Claudia !== "undefined") return ok();
    const s = document.createElement("script");
    s.src = FILES;
    s.onload = ok;
    s.onerror = () => { code = null; s.remove(); no(new Error("Claudia's files can't be reached")); };
    document.head.appendChild(s);
  }));
  // Her voice files stay in the browser's storage for this site; her own code names the shelf and fills it
  async function onDevice() {
    try {
      const shelf = (await caches.keys()).find((k) => k.startsWith("claudia-voice"));
      return !!shelf && (await (await caches.open(shelf)).keys()).filter((r) => /\.wasm$/.test(new URL(r.url).pathname)).length >= 6;
    } catch { return false; }
  }

  function build() {
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    el = document.createElement("div");
    el.className = "ac";
    el.innerHTML = `<div class="ac-win"><div class="ac-her"></div><img class="ac-still" alt="Claudia" draggable="false"></div>
      <div class="ac-side"><button type="button" class="ac-go"></button><p class="ac-note" aria-live="polite"></p><p class="ac-auto"><span></span> <button type="button"></button></p></div>`;
    el.querySelector(".ac-go").addEventListener("click", () => (status === "speaking" ? stop() : read(true)));
    el.querySelector(".ac-auto button").addEventListener("click", () => { save({ auto: auto() === 1 ? 0 : 1 }); draw(); });
    // The window closed, or another one took its place
    const m = document.getElementById("checkin-modal");
    if (m) new MutationObserver(() => { if (open && (m.classList.contains("hidden") || !el.isConnected)) leave(); }).observe(m, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") stop(); });
  }
  function draw() {
    if (!el) return;
    const go = el.querySelector(".ac-go"), note = el.querySelector(".ac-note"), line = el.querySelector(".ac-auto"), busy = status === "loading", first = !kept && !busy;
    const text = busy ? (kept || !done ? "One moment…" : `Getting Claudia's voice… ${done}%`) : status === "speaking" ? "Stop" : status === "said" ? "Hear it again" : "Hear Claudia read it";
    const icon = busy ? "none" : status === "speaking" ? "stop" : "play";
    if (go.dataset.shows !== text) { go.dataset.shows = text; go.innerHTML = `${ICON[icon]}<span>${text}</span>`; }
    go.disabled = busy;
    go.style.setProperty("--done", busy && !kept ? `${done}%` : "0%");
    go.hidden = !can() || status === "lost" || status === "silent";
    const says = status === "failed" ? "Claudia's voice couldn't load just now. Please check your connection and try again."
      : status === "lost" ? "Claudia's voice didn't finish loading. Please check your connection, then close the calendar and open it again."
      : status === "silent" ? "This browser can't play her voice."
      : busy && !kept ? "This is only for the first time."
      : first && can() ? `First time only: a ${SIZE} download.${wide() ? "" : " Wi-Fi is best."}` : "";
    if (note.textContent !== says) note.textContent = says;
    note.hidden = !says;
    const a = auto();
    line.hidden = a === undefined || !can() || busy;
    line.firstElementChild.textContent = a === 1 ? "Claudia reads each new answer aloud." : "";
    line.lastElementChild.textContent = a === 1 ? "Turn that off" : "Have her read each new answer";
  }

  // Put her in the window that was just drawn. answer: today's answer, or nothing while the vendor types; fresh: it has
  // only just arrived
  function stand(box, answer, fresh) {
    const spot = box.querySelector("[data-claudia]");
    if (!spot) return;
    if (!el) build();
    el.querySelector(".ac-still").src = picture(answer);
    spot.replaceWith(el);
    open = true;
    document.body.classList.add("ac-open");
    if (words !== (answer || "") || !answer) { turn++; if (her) her.stop(); status = "idle"; }
    words = answer || "";
    if (her) { her.think(false); her.unhide(); }
    load().catch(() => {});
    onDevice().then((v) => { kept = v; draw(); });
    draw();
    if (answer) { // the top of the window, where she is
      box.scrollTop = 0;
      const go = el.querySelector(".ac-go");
      if (!go.hidden) go.focus({ preventScroll: true });
      if (fresh && auto() === 1) read(false);
    }
  }
  // Her live face, in place of the picture. Called in a tap whenever possible: iPhones allow sound only from there
  function appear() {
    if (!her) {
      const F = Claudia.parts.Face, face = F.load; // her own code doesn't say when her face is up
      F.load = (...a) => { const p = face(...a); p.then(() => el.classList.add("live")); return p; };
      her = Claudia.show(el.querySelector(".ac-her"), { zoom: 1.01, sleep: 20, onstate: (s, p) => {
        if (s === "loading") { if (status === "loading") { done = Math.min(99, p || 0); draw(); } return; }
        if (s === "breathing" || s === "speaking") el.classList.add("live");
        if (s !== "speaking" || status !== "loading") return;
        const job = Claudia.parts.Voice.job; // without her voice, her own code goes on moving her lips: stop instead, and say so
        if (job && job.mode === "silent") { turn++; status = kept ? "silent" : "lost"; setTimeout(() => { her.stop(); draw(); }, 0); return; }
        status = "speaking"; kept = true; draw();
      } });
    }
    her.unhide();
    her.wake();
  }
  // The vendor has just tapped Ask: get her ready meanwhile, if she reads the answers here
  function thinking() {
    if (!el || !can() || auto() !== 1 || typeof Claudia === "undefined") return;
    try { appear(); her.think(true); her.load().catch(() => {}); } catch { /* she can still try when the answer comes */ }
  }
  async function read(tapped) {
    if (!words) return;
    const me = ++turn;
    status = "loading"; done = 0;
    draw();
    // A tap asks for sound, so iPhones play it even with the ring switch off; reading by herself, she respects the switch
    try { if (navigator.audioSession) navigator.audioSession.type = tapped ? "playback" : "auto"; } catch { /* not offered */ }
    let how = "failed";
    try {
      if (typeof Claudia === "undefined") await load();
      if (me !== turn) return;
      appear();
      her.think(false);
      if (tapped && auto() === undefined) save({ auto: 1 });
      how = await her.say(spoken(words));
    } catch (e) { console.warn("Claudia:", e && e.message); }
    if (me !== turn) return;
    status = how === "spoken" ? "said" : how === "captions" ? (kept ? "silent" : "lost") : how === "failed" ? "failed" : "idle";
    draw();
  }
  function stop() {
    if (status !== "loading" && status !== "speaking") return;
    turn++;
    status = "idle";
    if (her) her.stop();
    draw();
  }
  function leave() {
    open = false;
    document.body.classList.remove("ac-open");
    stop();
    if (her) her.hide();
  }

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
  function spoken(text) {
    const D = "(\\d[\\d,]*(?:\\.\\d+)?)", MON = `(${Object.values(MONTHS).join("|")})`;
    let t = String(text || "").replace(/\r/g, "").replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\u2212/g, "-").replace(/\u2019/g, "'").replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "");
    // Each line is a sentence of its own; a list's dots and numbers go
    t = t.split("\n").map((l) => l.trim().replace(/^(?:[•*·]|[-–—](?=\s))\s*/, "").replace(/^(\d{1,2})[.)]\s+/, (m, n) => `${num(+n)}. `)).filter(Boolean).map((l) => (/[.!?:;,…]["')\]]?$/.test(l) ? l : `${l}.`)).join("\n");
    // Short forms
    t = t.replace(/\bvs?\.?(?=\s+[A-Z])/g, "versus").replace(/\bvs\b\.?/g, "versus").replace(/\b([NSEW])\.\s*(?=[A-Z])/g, (m, c) => `${{ N: "North", S: "South", E: "East", W: "West" }[c]} `)
      .replace(/\bSt\.?\s+(?=(?:Charles|Claude|Ann|Peter|Philip|Louis|Roch|Bernard|Tammany|Joseph|Patrick|Augustine|Anthony|Mary|John|James|Nicholas)\b)/g, "Saint ").replace(/\bSt\.(?=\s+[a-z(]|[,;:)])/g, "Street").replace(/\bSt\.(?=\s|$)/g, "Street.").replace(/\bAve\b\.?/g, "Avenue").replace(/\bBlvd\b\.?/g, "Boulevard")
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
      .replace(/(\d)\+(?=\s|[.,;:)]|$)/g, "$1 or more").replace(/(?<![\d,.])((?:19|20)\d\d)(?![\d,]\d|\.\d|\s+(?:market|visitors|people|fans|shoppers|guests|passengers|attend))\b/g, (m, y) => year(+y)).replace(/(?<![\d,.])([1-9]\d)(\d\d)(?= (?:North|South|East|West|[A-Z][a-z]+ (?:Street|Avenue|Boulevard)))/g, (m, a, b) => (b === "00" ? num(+(a + b)) : `${num(+a)} ${pair(+b)}`))
      .replace(new RegExp(D.replace("[\\d,]*", "(?:[\\d,]*\\d)?"), "g"), (m, a) => amount(a));
    return t.replace(/\band\/or\b/g, "and or").replace(/([A-Za-z])\/(?=[A-Za-z])/g, "$1 and ").replace(/ {2,}/g, " ").trim();
  }

  return { stand, thinking, spoken, _status: () => ({ status, done, kept, words }) };
})();
