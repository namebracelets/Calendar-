// The redesigned calendar and vendor check-in (Adam's spec of 2026-11-28/29, and his changes through 2026-12-01;
// feature list items 18–27):
//  - one thing a visit (Adam, 2026-12-01): the tutorial on a vendor's next visit (a new visitor's first), the daily
//    question on the visit after, then, once, a recovery code in its place, followed by the one-time offer of three
//    short steps (busy and slow days, the week compared with a Saturday, who buys) and thanks; then the daily
//    question again;
//  - the daily answers with each vendor's own percentages;
//  - two calendars on tabs: the Event Calendar and Estimated Sales (each day's estimate, and what was reported), with
//    Ask AI (one question a day) under Estimated Sales;
//  - a YOUR DAYS button and window: "What your reports show" and links to report a day, the other calendar, the
//    sales details and the recovery code;
//  - on a browser with no history, "Have you used this calendar before?": a recovery code brings a vendor's days back;
//  - a longer tutorial (2026-12-01): after the Event Calendar's day details and one of its events (tour.js), the
//    pointer taps Estimated Sales, a day there and its "Report sales for this day" (the answers show), then
//    ▶️ Replay / ❎ Close. Everyone sees it once.
// Live for everyone since 2026-11-30 (Adam: publish "everything we've changed and making it all live for every user"
// after the last audit). With forEveryone false it would run only on phones that opened the calendar with ?try=new
// (?try=off turns it off again), and every other phone would keep the earlier version: none of the hooks below set.

const REDESIGN = {
  forEveryone: true, // Adam, 2026-11-30, after the audit and Ask AI's first answer
  // The Google script's web app link (…/exec), from apps-script/calendar-codes.gs in the answers Sheet. Blank: no codes yet.
  codesUrl: "https://script.google.com/macros/s/AKfycbyanhA41umt_b2apGWCSTIn31BYNHC0ilB4fqoYns5KEM6b2qUq7OJ150dlKDbAE0Dcow/exec", // Adam, 2026-11-30
  version: "v2026.12", // sent with answers given in this version; text, so the Sheet keeps it as written
  // Ask AI (Adam, 2026-11-30): questions go to the same Google script, which asks Claude with Adam's API key (kept in
  // the script's settings, never here). false shows "Coming soon" instead.
  ask: true,
};

const Redesign = (() => {
  if (typeof Checkin === "undefined" || !Checkin._api) return { on: () => false, start() {} };
  const C = Checkin._api;
  const { ls, hooks } = C;
  const KEY = { on: "fm:tryNew", visits: "fm:visits", setup: "fm:setup", details: "fm:details", code: "fm:code", sent: "fm:detailsSent", asks: "fm:asks",
    tour: "fm:tourCalendarsSeen", codeAsked: "fm:codeAsked", setupDay: "fm:setupDay" };
  const del = (k) => { try { localStorage.removeItem(k); } catch { /* storage blocked */ } };

  // ?try=new turns the new version on for this phone; &step=2 or &step=3 shows the visit after the tutorial or the one
  // after that (answers and details stay). ?try=off turns it off. The address is tidied so a reload doesn't repeat it.
  (function readLink() {
    let p;
    try { p = new URLSearchParams(location.search); } catch { return; }
    const t = p.get("try");
    if (!t) return;
    if (t === "off") del(KEY.on);
    if (t === "new") {
      ls.set(KEY.on, true);
      // &step=2: as on the visit after the tutorial (the daily question); &step=3: the visit after that (the recovery
      // code, then the offer of the setup). This visit becomes visit v + 1; the tutorial is marked as seen before it.
      const step = p.get("step");
      if (step === "2" || step === "3") {
        const v = (ls.get(KEY.visits) || {}).n || 1;
        ls.set(KEY.visits, { n: v, last: null });
        ls.set(KEY.tour, { at: new Date().toISOString(), visit: v + 2 - Number(step) });
        try { if (!localStorage.getItem("fm:tutorialSeen")) localStorage.setItem("fm:tutorialSeen", new Date().toISOString()); } catch { /* storage blocked */ }
        del(KEY.setup); del(KEY.codeAsked); del(KEY.setupDay); del("fm:checkinDay");
      }
    }
    try { history.replaceState(null, "", location.pathname + location.hash); } catch { /* old browser */ }
  })();

  const on = () => REDESIGN.forEveryone || !!ls.get(KEY.on);
  const codesOn = () => !!REDESIGN.codesUrl;

  // ---------------------------------------------------------------- the vendor's details (or the defaults)

  const DEFAULTS = {
    bands: { normal: 10, busy: 30, slow: 25 }, // Adam, 2026-11-28
    week: [80, 60, 50, 50, 55, 70, 100], // Sunday … Saturday, a Saturday = 100 (Adam, 2026-11-28)
    buyers: { gender: ["women", "men"], reach: ["out", "regional", "local"], age: ["adults", "retirees", "young", "families", "teens"] },
  };
  const GROUPS = {
    gender: { q: "Who buys from you, or is bought for, the most?", items: { women: "Women", men: "Men" } },
    reach: { q: "Where are your customers from?", items: { out: "Out-of-town visitors (from farther than about 250 miles)", regional: "Regional customers (within about 250 miles)", local: "Locals (the New Orleans area)" } },
    age: { q: "Which ages buy from you, or are bought for, the most?", items: { adults: "Adults 26–65", retirees: "Retirees over 65", young: "Young adults 18–25", families: "Families with children 0–12", teens: "Teens 13–17" } },
  };
  // A vendor's details also come back with a recovery code, and a code can be short, so someone else could have saved
  // anything under it. Only what the app itself could have saved is kept: numbers within the setup's own limits, the
  // groups it knows, yes/no boxes (security check, Adam, 2026-12-24, 8:55 PM).
  const numIn = (v, lo, hi) => { const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,3}(\.\d+)?$/.test(v) ? Number(v) : NaN; return n >= lo && n <= hi ? n : null; };
  function cleanBands(b) {
    const normal = numIn(b && b.normal, 1, 50), busy = numIn(b && b.busy, 2, 300), slow = numIn(b && b.slow, 2, 99);
    return normal !== null && busy !== null && slow !== null && busy > normal && slow > normal ? { normal, busy, slow } : null;
  }
  function cleanDetails(d) {
    if (!d || typeof d !== "object" || Array.isArray(d)) return null;
    const out = {}, given = {}, bands = cleanBands(d.bands);
    if (bands) out.bands = bands;
    if (Array.isArray(d.week) && d.week.length === 7 && d.week.every((v) => numIn(v, 0, 500) !== null)) out.week = d.week.map(Number);
    if (Array.isArray(d.off) && d.off.length === 7) out.off = d.off.map((v) => v === true);
    for (const g of Object.keys(GROUPS)) {
      const v = d.buyers && d.buyers[g], known = Object.keys(GROUPS[g].items);
      if (v === "equal" || (Array.isArray(v) && v.length === known.length && known.every((k) => v.includes(k)))) (out.buyers ||= {})[g] = v === "equal" ? v : v.slice();
    }
    for (const k of ["bands", "week", "buyers"]) if (d.given && d.given[k] === true) given[k] = true;
    out.given = given;
    if (typeof d.saved === "string" && !Number.isNaN(Date.parse(d.saved))) out.saved = new Date(d.saved).toISOString();
    return out;
  }
  function details() {
    const d = cleanDetails(ls.get(KEY.details)) || {};
    const buyers = { ...DEFAULTS.buyers };
    for (const g of Object.keys(GROUPS)) {
      const v = d.buyers && d.buyers[g];
      if (v === "equal" || (Array.isArray(v) && v.length === DEFAULTS.buyers[g].length)) buyers[g] = v;
    }
    return {
      bands: d.bands || { ...DEFAULTS.bands },
      week: Array.isArray(d.week) && d.week.length === 7 ? d.week.map(Number) : DEFAULTS.week.slice(),
      off: Array.isArray(d.off) && d.off.length === 7 ? d.off.map(Boolean) : [false, false, false, false, false, false, false], // Sunday … Saturday
      buyers,
      given: d.given || {},
    };
  }
  function saveDetails(part, value, extra = {}) {
    const d = cleanDetails(ls.get(KEY.details)) || {};
    d[part] = value;
    Object.assign(d, extra);
    d.given = { ...(d.given || {}), [part]: true };
    d.saved = new Date().toISOString();
    ls.set(KEY.details, d);
    ls.set(KEY.sent, false);
    if (!flow) sendDetails(); // during the setup or an edit, they go once, when it ends
  }
  // Each answer as sales compared with the vendor's normal for that weekday and month (1 = normal). The two
  // open-ended answers take a typical value 5 points past their edge (Claude, 2026-11-28).
  function bandValue(code, b = details().bands) {
    if (code === "1") return 1 + (b.busy + 5) / 100;
    if (code === "2") return 1 + (b.normal + b.busy) / 200;
    if (code === "3") return 1;
    if (code === "4") return 1 - (b.normal + b.slow) / 200;
    if (code === "5") return Math.max(0.05, 1 - (b.slow + 5) / 100);
    return null;
  }
  function answerText(key, code) {
    const b = details().bands, d = parseDate(key);
    if (code === "1") return `It was very busy (more than ${b.busy}% above average)`;
    if (code === "2") return `It was somewhat busy (${b.normal}%–${b.busy}% above average)`;
    if (code === "3") return `It was a normal ${C.WEEKDAY[d.getDay()]} in ${MONTHS_LONG[d.getMonth()]} (within ${b.normal}% of average)`;
    if (code === "4") return `It was somewhat slow (${b.normal}%–${b.slow}% below average)`;
    if (code === "5") return `It was very slow (more than ${b.slow}% below average)`;
    return null; // "I didn't work …" as before
  }

  // ---------------------------------------------------------------- visits and the one-time setup

  // A visit = the first time the calendar is opened on a new day. Vendors from before this version: this visit
  // counts as their second (Adam, 2026-11-29).
  function countVisit() {
    const day = C.todayKey();
    const v = ls.get(KEY.visits) || { n: Tour.hasSeen() ? 1 : 0, last: null };
    if (v.last !== day) { v.n += 1; v.last = day; ls.set(KEY.visits, v); }
    return v.n;
  }
  const visitNumber = () => (ls.get(KEY.visits) || { n: 1 }).n;
  const hasHistory = () => Object.keys(ls.get(C.K.answers, {})).length > 0 || !!ls.get(C.K.id);
  const setupState = () => ls.get(KEY.setup);
  const setSetup = (patch) => ls.set(KEY.setup, { ...(setupState() || {}), ...patch });

  // One thing a visit (Adam, 2026-12-01): "only play the tutorial upon the next visit for returning users or upon the
  // first visit for new users, the daily prompt only upon the next visit after that, and the prompt to create a
  // recovery code (just once) upon the next visit after that. After those visits, we should return to a daily prompt
  // to report sales performance." The tutorial's visit is kept with it (fm:tourCalendarsSeen).
  function start() {
    const n = countVisit();
    sendDetails();
    if (!Tour.hasSeen()) return codesOn() && !hasHistory() ? askReturning() : Tour.playTutorial();
    if (!tourSeen()) return Tour.playTutorial();
    const tv = tourVisit();
    if (n <= tv) return; // the tutorial's own visit, opened again the same day
    if (n >= tv + 2 && setupDue()) return setupVisit();
    checkIn();
  }
  function checkIn() {
    // A weekday the vendor marked "rarely/never work": no daily question, unless it hasn't been asked in over a week
    // (Adam, 2026-11-30, 11:57 AM)
    const last = ls.get(C.K.day);
    if (details().off[new Date().getDay()] && last && (parseDate(C.todayKey()) - parseDate(last)) / 864e5 <= 7) return;
    Checkin.maybeShow();
  }
  // After a report, Estimated Sales shows it in the day's square right away. (Until 2026-12-01 a sales report on the
  // second visit also brought the offer of the setup; it has its own visit now.)
  function afterReport() {
    if (sales) setTimeout(() => renderCalendar(), 0);
    return false;
  }

  // The recovery code is asked once (fm:codeAsked; vendors who went through the setup before 2026-12-01 were asked in
  // it), and the setup is offered once (fm:setup)
  function codeAsked() {
    const s = setupState() || {};
    return !!ls.get(KEY.codeAsked) || s.outcome === "finished" || s.outcome === "restored" || (s.outcome === "closed" && !!s.closedAt && s.closedAt !== "offer");
  }
  const codeDue = () => codesOn() && !ls.get(KEY.code) && !codeAsked();
  // One such visit only (fm:setupDay): opened again that day it picks up where it was left; after that day, the daily
  // question, whatever was left undone (YOUR DAYS has the code and the details any time)
  const setupDue = () => { const d = ls.get(KEY.setupDay); return (!d || d === C.todayKey()) && (!setupState() || codeDue()); };
  // The visit after the daily question's, in its place: the recovery code first, then the offer of the setup if it
  // hasn't been made (with a code already, the offer alone)
  function setupVisit() {
    ls.set(KEY.setupDay, C.todayKey());
    ls.set(C.K.day, C.todayKey());
    if (!codeDue()) return offerSetup("in-place");
    ls.set(KEY.codeAsked, C.todayKey());
    startFlow({ kind: "code" });
    codeWindow({ inSetup: true });
  }
  // After that code, saved or skipped
  function afterCode(saved) {
    endFlow();
    if (!setupState()) return offerSetup("in-place");
    C.closeWindow();
    if (saved) toast("Your code is saved. You'll find it under YOUR DAYS.");
  }

  let flow = null; // the setup or restore in progress
  function endFlow() { flow = null; hooks.onClose = null; sendDetails(); }
  function startFlow(f) {
    flow = f;
    hooks.onClose = () => {
      if (!flow) return true;
      const f2 = flow;
      endFlow();
      if (f2.kind === "setup" && !f2.edit) {
        setSetup({ outcome: "closed", closedAt: f2.steps ? f2.steps[f2.i] : "offer" });
        setTimeout(() => toast("If you change your mind, the YOUR DAYS button has it any time."), 50);
      }
      // The ✕ on the recovery code that opens the setup's visit ends it there: the setup counts as offered
      if (f2.kind === "code") {
        if (!setupState()) setSetup({ offered: C.todayKey(), via: "in-place", outcome: "closed", closedAt: "code" });
        setTimeout(() => toast("If you change your mind, the YOUR DAYS button has it any time."), 50);
      }
      if (f2.kind === "returning") setTimeout(() => Tour.playTutorial(), 50);
      return true;
    };
  }

  function offerSetup(via) {
    if (!setupState()) ls.set(KEY.setup, { offered: C.todayKey(), via, outcome: "offered" });
    if (via === "in-place") ls.set(C.K.day, C.todayKey()); // it takes the daily question's place for the day
    startFlow({ kind: "setup", via });
    C.showWindow(`${via === "after-report" ? `<p class="text-2xl font-bold text-emerald-800">Thanks!</p>` : ""}
      <h2 class="${via === "after-report" ? "mt-2 " : ""}text-lg font-bold leading-snug pr-10">Would you like to help us find the days that may be busiest for you?</h2>
      <p class="mt-2 text-sm text-stone-700">A few general questions about your sales take about a minute. They're anonymous: no dollar amounts, no names. You can change your answers any time under YOUR DAYS.</p>
      <div class="mt-4 grid grid-cols-2 gap-2">${C.btn('data-rd="setup-go"', "Continue", true)}${C.btn('data-rd="setup-no"', "Not now")}</div>`, { key: "offer" });
  }

  function runSetup(edit) {
    const steps = [];
    if (!edit && codeDue()) steps.push("code"); // only if the setup's visit didn't start with it
    steps.push("bands", "week", "gender", "reach", "age", "thanks");
    startFlow({ kind: "setup", edit, steps, i: 0, note: "", picks: {}, via: (setupState() || {}).via });
    showStep();
  }
  function next(note = "") { flow.note = note; flow.i += 1; showStep(); }
  // A step of the setup, for the back button: the same step again, as long as this setup is still going on
  const stepPage = () => { const f = flow, i = f ? f.i : 0; return f && f.steps ? { key: `step:${i}`, again: () => { if (flow !== f) return; f.i = i; f.note = ""; showStep(); } } : {}; };
  function showStep() {
    const s = flow.steps[flow.i];
    if (s === "code") { ls.set(KEY.codeAsked, C.todayKey()); return codeWindow({ inSetup: true }); }
    if (s === "bands") return bandsWindow();
    if (s === "week") return weekWindow();
    if (s === "thanks") return finishSetup();
    return buyersWindow(s);
  }
  const stepHead = (n) => `<p class="text-xs font-semibold uppercase tracking-wide text-stone-500">Step ${n} of 3</p>`;
  const noteBox = () => (flow && flow.note ? `<p class="mb-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 p-2 text-sm">${escapeHtml(flow.note)}</p>` : "");
  const link = (attrs, text) => `<button type="button" ${attrs} class="block min-h-10 text-left text-sm font-semibold text-emerald-800 underline underline-offset-2">${text}</button>`;
  const laterLinks = (part) => (flow && flow.edit ? "" : `<div class="mt-2">${link(`data-rd="later" data-part="${part}"`, "I'll fill this in later, after checking my sales records")}${link(`data-rd="never" data-part="${part}"`, "Please don't ask me about this again")}</div>`);
  const LATER_NOTE = "OK. Typical numbers will be used until then. You can change them any time under YOUR DAYS.";
  const NEVER_NOTE = "OK, we won't ask again. Typical numbers will be used; you can still change them under YOUR DAYS.";
  const numInput = (name, value, given, extra = "") => `<input data-rd-num="${name}" type="number" inputmode="numeric" value="${escapeHtml(value)}" ${extra}
    class="rounded-lg border border-stone-300 px-2 py-1 text-center" style="width:4.5em;flex:none;font-size:16px;color:${given ? "#1c1917" : "#a8a29e"}" aria-label="${name}">`;

  // Step 1: three numbers (how wide normal is, where very busy and very slow start); the other two lines follow
  function bandsWindow() {
    const d = details(), b = d.bands, g = !!d.given.bands;
    C.showWindow(`${noteBox()}${stepHead(1)}
      <h2 class="mt-1 text-lg font-bold leading-snug pr-10">Busy and slow days</h2>
      <p class="mt-2 text-sm text-stone-700">Say a normal day's sales are $100 (or 100 items). Where do busy and slow days start for you? ${tapWords("Tap")} a number to change it, or keep the suggested ones.</p>
      <div data-rd-bands class="mt-3 space-y-2 text-sm">
        <p><strong>Very busy:</strong> more than ${numInput("busy", b.busy, g, 'min="2" max="300"')}% above average <span class="text-stone-500" data-out="vb"></span></p>
        <p><strong>Somewhat busy:</strong> <span data-out="sb"></span></p>
        <p><strong>Normal:</strong> within ${numInput("normal", b.normal, g, 'min="1" max="50"')}% either way <span class="text-stone-500" data-out="n"></span></p>
        <p><strong>Somewhat slow:</strong> <span data-out="ss"></span></p>
        <p><strong>Very slow:</strong> more than ${numInput("slow", b.slow, g, 'min="2" max="95"')}% below average <span class="text-stone-500" data-out="vs"></span></p>
      </div>
      <p data-rd-msg class="mt-2 text-sm text-red-700" aria-live="polite"></p>
      <div class="mt-3">${C.btn('data-rd="bands-ok"', flow.edit ? "Save these numbers" : "Use these numbers", true)}</div>
      ${laterLinks("bands")}`, stepPage());
    updateBands();
  }
  function readBands() {
    const v = (n) => Math.round(Number((C.box().querySelector(`[data-rd-num="${n}"]`) || {}).value));
    return { busy: v("busy"), normal: v("normal"), slow: v("slow") };
  }
  function bandsProblem(b) {
    if (!(b.normal >= 1 && b.normal <= 50)) return "Normal should be between 1% and 50%.";
    if (!(b.busy > b.normal && b.busy <= 300)) return `Very busy should start above the normal range (more than ${b.normal}%).`;
    if (!(b.slow > b.normal && b.slow < 100)) return `Very slow should start below the normal range (more than ${b.normal}%, under 100%).`;
    return "";
  }
  function updateBands() {
    const m = C.box(), b = readBands(), set = (k, t) => { const el = m.querySelector(`[data-out="${k}"]`); if (el) el.textContent = t; };
    const bad = bandsProblem(b);
    const msg = m.querySelector("[data-rd-msg]");
    if (msg) msg.textContent = bad;
    if (bad) return;
    set("vb", `(more than ${100 + b.busy})`);
    set("sb", `${b.normal}%–${b.busy}% above average (${100 + b.normal}–${100 + b.busy})`);
    set("n", `(${100 - b.normal}–${100 + b.normal})`);
    set("ss", `${b.normal}%–${b.slow}% below average (${100 - b.slow}–${100 - b.normal})`);
    set("vs", `(less than ${100 - b.slow})`);
  }

  // Step 2: the week, from Saturday (fixed at 100) at the top down to Sunday (Adam, 2026-11-30), each number beside its
  // day, and a box for days the vendor rarely or never works: those days get no estimates
  const WEEK_ORDER = [6, 5, 4, 3, 2, 1, 0];
  function weekWindow() {
    const d = details(), g = !!d.given.week;
    const rows = WEEK_ORDER.map((i) => {
      const name = C.WEEKDAY[i];
      return `<div class="flex items-center gap-2">
        <span class="${i === 6 ? "font-bold" : ""}" style="width:5.8em;flex:none">${name}</span>
        ${i === 6 ? `<strong class="text-center" style="width:4.5em;flex:none">100</strong>` : numInput(`wd${i}`, d.week[i], g, 'min="0" max="500"')}
        <label class="flex items-center gap-1 flex-1 min-w-0 text-xs text-stone-600" style="cursor:pointer">
          <input type="checkbox" data-rd-off="${i}" ${d.off[i] ? "checked" : ""} style="width:20px;height:20px;flex:none;accent-color:#065f46">
          <span>I rarely/never work on ${name}s</span></label></div>`;
    }).join("");
    C.showWindow(`${noteBox()}${stepHead(2)}
      <h2 class="mt-1 text-lg font-bold leading-snug pr-10">Your week</h2>
      <p class="mt-2 text-sm text-stone-700">Say your sales on a Saturday are $100 (or 100 items). What would you expect on the other days of that week? ${tapWords("Tap")} a number to change it, and check any day you rarely or never work.</p>
      <div class="mt-3 space-y-1.5 text-sm">${rows}</div>
      <p data-rd-msg class="mt-2 text-sm text-red-700" aria-live="polite"></p>
      <div class="mt-3">${C.btn('data-rd="week-ok"', flow.edit ? "Save these numbers" : "Use these numbers", true)}</div>
      ${laterLinks("week")}`, stepPage());
  }
  function readWeek() {
    return C.WEEKDAY.map((_, i) => (i === 6 ? 100 : Math.round(Number((C.box().querySelector(`[data-rd-num="wd${i}"]`) || {}).value))));
  }
  const readOff = () => C.WEEKDAY.map((_, i) => !!(C.box().querySelector(`[data-rd-off="${i}"]`) || {}).checked);

  // Step 3: who buys, three questions, each with arrows and an "about equal" choice
  function buyersWindow(group) {
    const d = details();
    const cur = flow.picks[group] !== undefined ? flow.picks[group] : d.buyers[group];
    const equal = cur === "equal";
    const order = equal ? (flow.lastOrder && flow.lastOrder[group]) || DEFAULTS.buyers[group] : cur;
    const idx = ["gender", "reach", "age"].indexOf(group) + 1, given = !!d.given.buyers || flow.picks[group] !== undefined;
    const arrow = (dir, g, disabled) => `<button type="button" data-rd="${dir}" data-g="${g}" ${disabled ? "disabled" : ""} aria-label="Move ${dir}"
      class="h-10 w-10 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-900 text-lg font-bold flex items-center justify-center" style="${disabled ? "opacity:.3" : ""}">${dir === "up" ? "↑" : "↓"}</button>`;
    const rows = order.map((g, i) => `<li class="flex items-center gap-2 rounded-xl border border-stone-200 p-2">
        <span class="font-bold text-center" style="width:1.6em;color:${equal ? "#a8a29e" : given ? "#065f46" : "#a8a29e"}">${equal ? "=" : i + 1}</span>
        <span class="flex-1 min-w-0 text-sm">${escapeHtml(GROUPS[group].items[g])}</span>
        ${arrow("up", g, equal || i === 0)}${arrow("down", g, equal || i === order.length - 1)}</li>`).join("");
    C.showWindow(`${noteBox()}${stepHead(3)}<p class="text-xs text-stone-500">Question ${idx} of 3</p>
      <h2 class="mt-1 text-lg font-bold leading-snug pr-10">${escapeHtml(GROUPS[group].q)}</h2>
      <p class="mt-1 text-sm text-stone-700">Put the group that buys the most first. Use the arrows to move a group.</p>
      <ol class="mt-3 space-y-2">${rows}</ol>
      <button type="button" data-rd="equal" aria-pressed="${equal}" class="mt-3 w-full min-h-11 rounded-xl border px-3 py-2 text-left text-sm font-semibold ${equal ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-stone-300 bg-white text-stone-900"}">${equal ? "✓ " : ""}These groups buy about equally</button>
      <div class="mt-3">${C.btn('data-rd="rank-next"', idx === 3 ? (flow.edit ? "Save" : "Finish") : "Next", true)}</div>`, stepPage());
    flow.group = group;
    flow.order = order;
  }

  function finishSetup() {
    const f = flow;
    endFlow();
    C.updateYourDaysLink();
    if (f.edit) { showYourDaysWindow(); toast("Saved. Your days now use these details."); return; }
    setSetup({ outcome: "finished", finished: C.todayKey() });
    const inPlace = f.via === "in-place";
    C.showWindow(`${f.note ? `<p class="mb-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 p-2 text-sm">${escapeHtml(f.note)}</p>` : ""}
      <p class="text-2xl font-bold text-emerald-800">Thanks!</p>
      <p class="mt-2 text-base">These details help us point out the days that may bring the customers most likely to buy from you.</p>
      <p class="mt-2 text-sm text-stone-700">Each time you report how a day went, the picture gets sharper. See your days any time with the YOUR DAYS button.</p>
      <div class="mt-4 grid grid-cols-2 gap-2">${inPlace ? C.btn('data-rd="report-recent"', "Report a recent day", true) + C.btn('data-rd="see-days"', "See my days")
        : C.btn('data-rd="see-days"', "See my days", true) + C.btn('data-rd="done"', "Back to the calendar")}</div>`, { fresh: true });
  }

  // ---------------------------------------------------------------- recovery codes

  async function codes(body, ms = 15000) {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), ms);
    try {
      const res = await fetch(REDESIGN.codesUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), redirect: "follow", cache: "no-store", signal: ctl ? ctl.signal : undefined });
      return JSON.parse(await res.text()); // a Google sign-in page instead of JSON means the script isn't open to everyone
    } finally { clearTimeout(timer); }
  }
  function say(text, good) {
    const el = C.box().querySelector("[data-rd-msg]");
    if (el) { el.textContent = text; el.style.color = good ? "#065f46" : "#b91c1c"; }
  }
  const UNREACHABLE = "We couldn't reach the code service just now. Please try again in a little while.";

  function codeWindow({ inSetup = false, change = false } = {}) {
    C.showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">${change ? "Change your recovery code" : "Choose a recovery code"}</h2>
      <p class="mt-2 text-sm text-stone-700">If you ever clear your browser, replace your phone or add a second device, your code brings back your days and details. Everything you share is anonymous: no tracking, no cookies, no ads, no app-store downloads or updates, and no notifications.</p>
      <p class="mt-2 text-sm text-stone-700">Pick anything easy for you to remember. We suggest at least six letters or numbers, and not your name, phone number or business name.</p>
      <form data-rd-form="code" class="mt-3" autocomplete="off">
        <label class="block text-sm font-semibold" for="rd-code">Your code</label>
        <input id="rd-code" maxlength="60" autocapitalize="none" autocorrect="off" spellcheck="false" class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2" style="font-size:16px">
        <p data-rd-msg class="mt-2 text-sm" aria-live="polite"></p>
        <div class="mt-2">${C.btn('data-rd="code-save"', "Save my code", true)}</div>
      </form>
      ${inSetup ? `<div class="mt-3">${link('data-rd="code-skip"', "Use the app without a recovery code")}<p class="text-xs text-stone-500">(you can choose one later under YOUR DAYS)</p></div>`
        : `<div class="mt-3">${link('data-rd="your-days"', "Back to YOUR DAYS")}</div>`}`, inSetup && flow && flow.steps ? stepPage() : { key: "code", again: inSetup ? null : () => codeWindow({ change }) });
  }
  async function saveCode() {
    const code = String((C.box().querySelector("#rd-code") || {}).value || "").trim();
    if (!code) return say("Please type a code first.");
    say("Checking…", true);
    let r;
    try { r = await codes({ action: "claim", code, vendorId: C.vendorId() }); } catch { return say(UNREACHABLE); }
    if (r && r.taken) return say("Someone already uses that code. Please choose another.");
    if (!r || !r.ok) return say("Something went wrong saving your code. Please try again.");
    ls.set(KEY.code, code);
    say("Saved.", true);
    setTimeout(() => (flow && flow.kind === "setup" ? next() : flow && flow.kind === "code" ? afterCode(true) : showYourDaysWindow()), 700);
  }
  function myCodeWindow() {
    const code = ls.get(KEY.code);
    if (!code) return codeWindow();
    C.showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">My recovery code</h2>
      <p class="mt-2 text-base">Your code: <strong>${escapeHtml(code)}</strong></p>
      <p class="mt-2 text-sm text-stone-700">Keep it somewhere safe, like your phone's notes. On a new device, or after clearing your browser, open the calendar and enter it to bring your days back.</p>
      <div class="mt-4 space-y-2">${C.btn('data-rd="code-change"', "Change my code")}${C.btn('data-rd="your-days"', "Back to YOUR DAYS")}</div>`, { key: "my-code", again: myCodeWindow });
  }

  // A browser with no history: "Have you used this calendar before?"
  function askReturning() {
    startFlow({ kind: "returning" });
    if (typeof Guide !== "undefined") Guide.intro.ready(); // "No, I'm new here" starts the introduction
    C.showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">Have you used this calendar before?</h2>
      <p class="mt-2 text-sm text-stone-700">If you have a recovery code, it brings your days back to this device.</p>
      <div class="mt-4 space-y-2">${C.btn('data-rd="ret-yes"', "Yes, I have a recovery code", true)}${C.btn('data-rd="ret-no"', "No, I'm new here")}</div>`, { key: "returning", again: askReturning });
  }
  function restoreWindow() {
    C.showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">Enter your recovery code</h2>
      <form data-rd-form="restore" class="mt-3" autocomplete="off">
        <label class="block text-sm font-semibold" for="rd-code">Your code</label>
        <input id="rd-code" maxlength="60" autocapitalize="none" autocorrect="off" spellcheck="false" class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2" style="font-size:16px">
        <p data-rd-msg class="mt-2 text-sm" aria-live="polite"></p>
        <div class="mt-2">${C.btn('data-rd="restore-find"', "Find my days", true)}</div>
      </form>
      <div class="mt-3">${link('data-rd="ret-no"', "I don't have a code")}</div>`, { key: "restore", again: restoreWindow });
  }
  // What a code brings back: only days with an answer the app knows, each field short plain text
  const VENDOR_ID = /^[\w-]{6,80}$/;
  function cleanAnswers(list) {
    const short = (v) => String(v ?? "").replace(/[<>"'`&]/g, "").slice(0, 40);
    return (Array.isArray(list) ? list : []).filter((a) => a && /^\d{4}-\d\d-\d\d$/.test(a.date) && parseDate(a.date) && (/^[1-5]$/.test(a.answer) || a.answer === "didn't work"))
      .map((a) => ({ vendorId: short(a.vendorId), date: a.date, answer: a.answer, weekday: short(a.weekday), month: short(a.month), timing: short(a.timing), version: short(a.version),
        at: Number.isNaN(Date.parse(a.at)) ? "" : new Date(a.at).toISOString() }));
  }
  async function findDays() {
    const code = String((C.box().querySelector("#rd-code") || {}).value || "").trim();
    if (!code) return say("Please type your code.");
    say("Looking…", true);
    let r;
    try { r = await codes({ action: "restore", code }); } catch { return say(UNREACHABLE); }
    if (r && r.busy) return say("Too many tries just now. Please wait a few minutes and try again.");
    if (!r || !r.ok) return say("Something went wrong. Please try again.");
    if (!r.found) return say("We couldn't find that code. Check it and try again.");
    if (!flow) startFlow({ kind: "returning" });
    flow.found = { r, code };
    if (!VENDOR_ID.test(String(r.vendorId || ""))) return say("Something went wrong. Please try again.");
    r.answers = cleanAnswers(r.answers); r.details = cleanDetails(r.details);
    const answers = r.answers, rated = answers.filter((a) => /^[1-5]$/.test(a.answer)).length;
    const last = answers.map((a) => a.date).sort().pop();
    C.showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">Is this you?</h2>
      <p class="mt-2 text-base">${answers.length ? `This code holds <strong>${rated} rated day${rated === 1 ? "" : "s"}</strong>${answers.length > rated ? ` (${answers.length} answers in all)` : ""}, the last on ${escapeHtml(C.fmtLong(last))}.` : "This code doesn't hold any days yet."}${r.details ? " It also has your sales details." : ""}</p>
      <div class="mt-4 space-y-2">${C.btn('data-rd="restore-yes"', "Yes, bring them back", true)}${C.btn('data-rd="ret-yes"', "No, try another code")}</div>`, { key: "found" });
  }
  function applyRestore() {
    const { r, code } = flow.found;
    endFlow();
    ls.set(C.K.caughtUp, new Date().toISOString()); // these answers are already in the Sheet: never send them again
    ls.set(C.K.id, r.vendorId);
    const local = ls.get(C.K.answers, {});
    for (const a of r.answers || []) { const mine = local[a.date]; if (!mine || String(mine.at || "") < String(a.at || "")) local[a.date] = a; }
    ls.set(C.K.answers, local);
    if (r.details) { ls.set(KEY.details, r.details); ls.set(KEY.sent, true); }
    ls.set(KEY.code, code);
    ls.set(KEY.setup, { offered: C.todayKey(), via: "restore", outcome: r.details ? "finished" : "restored" });
    ls.set(KEY.visits, { n: 2, last: C.todayKey() });
    try { localStorage.setItem("fm:tutorialSeen", new Date().toISOString()); } catch { /* storage blocked */ }
    const n = Object.keys(local).length;
    C.showWindow(`<p class="text-2xl font-bold text-emerald-800">Welcome back!</p>
      <p class="mt-2 text-base">${n ? `Your ${n} day${n === 1 ? " is" : "s are"} on this device again.` : "This device now uses your code."}</p>
      <div class="mt-4">${C.btn('data-rd="done"', "Go to the calendar", true)}</div>`, { fresh: true });
    if (typeof renderCalendar === "function") renderCalendar();
    C.updateYourDaysLink();
  }

  // Sales details go to the Sheet's Details tab (anonymous ID only) once the code service is set up
  async function sendDetails() {
    if (!codesOn() || ls.get(KEY.sent) !== false) return; // false = saved here but not yet sent
    const d = cleanDetails(ls.get(KEY.details));
    if (!d) return;
    try { const r = await codes({ action: "details", vendorId: C.vendorId(), details: d }); if (r && r.ok) ls.set(KEY.sent, true); } catch { /* next visit */ }
  }

  // ---------------------------------------------------------------- the next two weeks

  // Who each kind of listing brings: typical mixes by kind (Claude's estimates, 2026-11-30), for listings whose month file
  // doesn't give their own mix (crowdMix, from January 2027). women = share of women; reach and age shares add up to 1.
  const PROFILES = {
    freeRange: { women: 0.53, reach: { out: 0.8, regional: 0.2, local: 0 }, age: { families: 0.1, teens: 0.04, young: 0.16, adults: 0.52, retirees: 0.18 } },
    locals: { women: 0.52, reach: { out: 0, regional: 0.45, local: 0.55 }, age: { families: 0.14, teens: 0.06, young: 0.18, adults: 0.47, retirees: 0.15 } },
    holiday: { women: 0.52, reach: { out: 0.6, regional: 0.4, local: 0 }, age: { families: 0.22, teens: 0.08, young: 0.15, adults: 0.4, retirees: 0.15 } },
    "Cruise Ships": { women: 0.55, reach: { out: 0.8, regional: 0.18, local: 0.02 }, age: { families: 0.1, teens: 0.05, young: 0.08, adults: 0.45, retirees: 0.32 } },
    Concerts: { women: 0.52, reach: { out: 0.25, regional: 0.35, local: 0.4 }, age: { families: 0.04, teens: 0.08, young: 0.33, adults: 0.48, retirees: 0.07 } },
    Conventions: { women: 0.45, reach: { out: 0.88, regional: 0.1, local: 0.02 }, age: { families: 0.03, teens: 0.01, young: 0.08, adults: 0.82, retirees: 0.06 } },
    "Youth Events": { women: 0.55, reach: { out: 0.4, regional: 0.45, local: 0.15 }, age: { families: 0.3, teens: 0.35, young: 0.05, adults: 0.28, retirees: 0.02 } },
    Sports: { women: 0.4, reach: { out: 0.25, regional: 0.3, local: 0.45 }, age: { families: 0.08, teens: 0.07, young: 0.25, adults: 0.5, retirees: 0.1 } },
    Festivals: { women: 0.54, reach: { out: 0.3, regional: 0.25, local: 0.45 }, age: { families: 0.12, teens: 0.05, young: 0.2, adults: 0.48, retirees: 0.15 } },
    Parades: { women: 0.52, reach: { out: 0.15, regional: 0.25, local: 0.6 }, age: { families: 0.25, teens: 0.08, young: 0.15, adults: 0.4, retirees: 0.12 } },
    other: { women: 0.5, reach: { out: 0.45, regional: 0.3, local: 0.25 }, age: { families: 0.1, teens: 0.06, young: 0.24, adults: 0.48, retirees: 0.12 } },
  };
  // A listing's own crowd mix, when its month file gives one (Adam, 2026-12-21: "I would like for the weighting to reflect the
  // demographics of the crowd ... when considering any event that draws a crowd that falls outside the norm")
  function profileFor(ev) {
    if (ev.crowdMix) return ev.crowdMix;
    if (ev.listingType === "visitors") {
      const t = String(ev.title || "").toLowerCase();
      return t.startsWith("locals") ? PROFILES.locals : t.includes("holiday") ? PROFILES.holiday : PROFILES.freeRange;
    }
    return PROFILES[ev.category] || PROFILES.other;
  }
  // Rankings become gentle weights: first 1.15, last 0.85, evenly between; "about equal" is 1 for every group
  function weights(order, group) {
    const keys = Object.keys(GROUPS[group].items);
    if (!Array.isArray(order)) return Object.fromEntries(keys.map((k) => [k, 1]));
    const k = order.length, w = {};
    order.forEach((g, i) => { w[g] = k > 1 ? 1 + (0.15 * (k - 1 - 2 * i)) / (k - 1) : 1; });
    return w;
  }
  function fitOf(p, W) {
    const g = p.women * (W.gender.women ?? 1) + (1 - p.women) * (W.gender.men ?? 1);
    const r = Object.entries(p.reach).reduce((s, [k, v]) => s + v * (W.reach[k] ?? 1), 0);
    const a = Object.entries(p.age).reduce((s, [k, v]) => s + v * (W.age[k] ?? 1), 0);
    return g * r * a;
  }
  // The share of the reports in the estimates (Adam, 2026-11-30): 10% after 5 reports, 25% after 20, 50% after 60,
  // straight lines between, held at 50% until it's reassessed
  function reportWeight(n) {
    if (n <= 0) return 0;
    if (n <= 5) return (0.1 * n) / 5;
    if (n <= 20) return 0.1 + (0.15 * (n - 5)) / 15;
    if (n <= 60) return 0.25 + (0.25 * (n - 20)) / 40;
    return 0.5;
  }
  const ALPHA = 0.5; // sales grow more slowly than the crowd: twice the market visitors ≈ 1.4 × the sales
  const K_PRIOR = 5; // a kind of day's own reports count fully only once it has plenty of them
  const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  const eff = (f) => { const p = Math.round((f - 1) * 100); return p === 0 ? "no change" : `${p > 0 ? "+" : "−"}${Math.abs(p)}%`; };
  const pctText = (p) => (p > 0 ? `+${p}%` : p < 0 ? `−${-p}%` : "0%");
  const NO_MARKET = "No estimate for this month: its calendar counts people attending events downtown, not visitors to the market, so its days can't be compared the same way.";
  const daysAhead = (key) => Math.round((parseDate(key) - parseDate(C.todayKey())) / 864e5); // 0 = today, −1 = yesterday
  const near = (v) => (v < 100 ? "under 100" : `about ${(Math.round(v / 100) * 100).toLocaleString("en-US")}`);

  // Weather (research of 2026-11-30, "Starting factors to test", with rain graded by how long and how hard it falls,
  // 2026-11-30 afternoon: judgment calls anchored on the studies, to be tested against vendors' reports).
  // Rain: each market hour (10 AM–5 PM) counts by its share of the day's shoppers × the chance of rain × how hard it
  // falls. A day of steady rain through most of market hours scores about 0.45 and gets the "steady" factors; rain hard
  // all day scores 1 and gets the "heavy" ones. Shorter or lighter rain counts less than in proportion, since a brief
  // shower mostly sends shoppers under cover or to a dry hour rather than home (an hour of rain cut that hour's
  // pedestrians 35–56% in Alameda County, Attaset and others, 2010; persistent rain cut an outdoor market's crowd about
  // 30%, Oak Park, 2017). Heat and cold: where two conditions apply, the larger effect counts, not both.
  const RAIN = {
    steady: { out: 0.9, regional: 0.8, local: 0.7, ticketed: 1 }, // steady rain through most of market hours
    heavy: { out: 0.75, regional: 0.65, local: 0.5, ticketed: 0.9 }, // heavy rain most of the day
  };
  const WEATHER = {
    hot: { out: 0.9, regional: 0.85, local: 0.75, ticketed: 1 }, // feels like 105°F or more
    cold: { out: 0.95, regional: 0.85, local: 0.8, ticketed: 1 }, // high under 50°F
    veryCold: { out: 0.85, regional: 0.7, local: 0.6, ticketed: 0.95 }, // high under 40°F, or cold with steady rain or strong wind
  };
  // Pleasant days (Adam, 2026-12-24: "if a day in January is expected to be clear and in the 70's, such unseasonably
  // pleasant conditions could lure more locals out with the family"). Dry market hours bring more people out the closer
  // the most it feels like comes to 68–80°F: fully in that range, partly from 50°F up and up to 95°F. Locals and
  // day-trippers respond most, regional visitors staying a night less, visitors already in town least, people with
  // tickets not at all. Judgment calls, to be tested against vendors' reports and foot-traffic data, anchored on:
  // Chester Zoo's daily visits rise with temperature up to about 21°C (70°F) and fall on hot days (Aylen, Albertson and
  // Cavan, Climatic Change, 2014); at the Toronto Zoo, unusually warm winter days were the one kind of unusual weather
  // that raised attendance (Hewer, Atmosphere, 2020); days warmer than usual bring more recreation in cold months and
  // less in warm ones (Hewer and Gough, Atmosphere, 2016). Like the rest, it counts against the month's usual weather, so
  // a pleasant day means most where it's unusual (January) and little where most days are like it (April, November).
  const LIFT = { out: 0.03, regional: 0.08, local: 0.15, ticketed: 0 };
  const comfort = (f) => (f == null ? 0 : f <= 50 ? 0 : f < 68 ? (f - 50) / 18 : f <= 80 ? 1 : f < 95 ? (95 - f) / 15 : 0);
  const pleasantOf = (score, feels) => comfort(feels) * Math.max(0, 1 - score / 0.15); // a brief shower takes some of it away
  const HOUR_SHARE = [0.1, 0.14, 0.17, 0.17, 0.16, 0.14, 0.12]; // shoppers by market hour, 10 AM … 4 PM: busiest around lunch
  const STEADY_SCORE = 0.45;
  // How hard it rains in an hour: heavy (0.3 in. or more), moderate (0.1), light (0.04), drizzle (0.01)
  const intensity = (inch) => (inch >= 0.3 ? 1 : inch >= 0.1 ? 0.8 : inch >= 0.04 ? 0.6 : inch >= 0.01 ? 0.4 : 0);
  const HARD = ["", "drizzle", "light rain", "moderate rain", "heavy rain"];
  const hardness = (i) => (i >= 1 ? 4 : i >= 0.8 ? 3 : i >= 0.6 ? 2 : i > 0 ? 1 : 0);
  function rainLoss(score, g) {
    const st = 1 - RAIN.steady[g], hv = 1 - RAIN.heavy[g];
    if (score <= 0) return 0;
    if (score <= STEADY_SCORE) return st * Math.pow(score / STEADY_SCORE, 1.3);
    return st + (hv - st) * Math.min(1, (score - STEADY_SCORE) / (1 - STEADY_SCORE));
  }
  const TICKETED = new Set(["Concerts", "Sports", "Youth Events"]);
  const factorFor = (group, conds) => conds.reduce((f, c) => Math.min(f, WEATHER[c][group]), 1);
  const groupFactor = (g, wx) => Math.min(1 - rainLoss(wx.score, g), factorFor(g, wx.conds)) * (1 + (LIFT[g] || 0) * (wx.pleasant || 0));
  // A day's weather in market hours: the forecast for coming days, what happened for past ones
  const weatherOf = (key) => (typeof Weather === "undefined" ? null : scoreWeather(Weather.get(key)));
  // …and for a past day, the forecast as it stood the day before (null if it isn't known)
  const dayBeforeOf = (key) => (typeof Weather === "undefined" || !Weather.pastForecast ? null : scoreWeather(Weather.pastForecast(key)));
  // Both, for an estimate: the day-before forecast only alongside what happened
  function weatherPair(key) {
    const wx = weatherOf(key);
    return { wx, fc: wx && wx.w.kind === "observed" ? dayBeforeOf(key) : null };
  }
  const pastForecasts = () => (typeof Weather !== "undefined" && Weather.loadPast ? Weather.loadPast() : null);
  function scoreWeather(w) {
    if (!w || (w.kind !== "forecast" && w.kind !== "observed") || !Array.isArray(w.hours)) return null;
    const hs = w.hours.slice(10, 17);
    if (!hs.some(Boolean)) return null;
    let score = 0, total = 0, chance = 0, worst = 0;
    const wetHours = [];
    hs.forEach((h, i) => {
      if (!h) return;
      const inch = h.rain || 0;
      total += inch;
      const p = w.kind === "observed" ? (inch >= 0.01 ? 1 : 0) : h.pop != null ? h.pop / 100 : inch >= 0.01 ? 1 : 0;
      const hard = intensity(inch) || (p >= 0.2 ? 0.4 : 0); // a chance of rain with no amount given: showers at most
      if (w.kind === "forecast" && h.pop != null) chance = Math.max(chance, h.pop);
      score += HOUR_SHARE[i] * p * hard;
      if (p * hard >= 0.12) { wetHours.push(10 + i); worst = Math.max(worst, hard); }
    });
    return { w, score, total, chance, wetHours, worst, conds: condsOf(score, feelsOf(w)), feels: feelsOf(w), pleasant: pleasantOf(score, feelsOf(w)) };
  }
  // How hot or cold it felt in market hours: the National Weather Service's heat index or wind chill (Adam, 2026-12-21:
  // "feels like" for the cold too, so wind off the river counts). Older records without it fall back to the day's high.
  const feelsOf = (w) => w.feels ?? w.feelsMax ?? w.hi ?? null;
  function condsOf(score, feels) {
    const conds = [];
    if (feels == null) return conds;
    if (feels >= 105) conds.push("hot");
    if (feels < 40 || (feels < 50 && score >= STEADY_SCORE)) conds.push("veryCold");
    else if (feels < 50) conds.push("cold");
    return conds;
  }
  // Each month's usual weather (weather-usual.json: every day of 2016–2025 at the NOAA station, as rain classes for the
  // seven market hours and the most it felt like), so a day's weather counts against what's usual for its month rather
  // than against perfect weather: a vendor's "average Saturday in August" already includes August's heat and storms
  // (Adam, 2026-12-21). A day as good as the month's usual = no change; better = a plus; worse = a minus.
  const CLASS_HARD = [0, 0.4, 0.6, 0.8, 1];
  const usualMemo = new Map();
  function usualFactor(g, mm) {
    const months = typeof Weather !== "undefined" && Weather.usual ? Weather.usual() : null;
    const list = months && months[mm];
    if (!list || !list.length) return 1;
    const memoKey = `${g}|${mm}|${list.length}`;
    if (usualMemo.has(memoKey)) return usualMemo.get(memoKey);
    let sum = 0;
    for (const s of list) {
      const [c, f] = s.split(":"), score = [...c].reduce((t, k, i) => t + HOUR_SHARE[i] * CLASS_HARD[Number(k)], 0);
      sum += groupFactor(g, { score, conds: condsOf(score, Number(f)), pleasant: pleasantOf(score, Number(f)) });
    }
    const u = sum / list.length;
    usualMemo.set(memoKey, u);
    return u;
  }
  // Past days: how much of each group's response to the weather follows the forecast they saw the day before, rather
  // than the weather on the day (Adam, 2026-11-30, 8:06 PM: people who stayed home over a threat of rain that never
  // came, and people caught out by rain nobody forecast). Judgment calls, to be tested against vendors' reports,
  // anchored on a survey of 1,000 UK adults (The Harris Poll, "The Forecast Effect"): 96% check the forecast before
  // deciding to visit an outdoor attraction, 61% decide the day before or on the day, and 60% have cancelled plans over a
  // poor forecast that turned out better than expected. Regional day-trippers plan furthest ahead; locals decide about
  // half the day before and half on the day; visitors already in town mostly go by what they see; people with
  // tickets come anyway.
  const DAY_BEFORE = { regional: 0.6, local: 0.5, out: 0.3, ticketed: 0.1 };
  // k: how much a forecast counts (fadeFor); past days and today count fully
  const groupBlend = (g, wx, fc, mm, k = 1) => {
    const u = usualFactor(g, mm), w = DAY_BEFORE[g] ?? 0.5;
    const f = (fc ? w * groupFactor(g, fc) + (1 - w) * groupFactor(g, wx) : groupFactor(g, wx)) / u;
    return 1 + k * (f - 1);
  };
  // How much a forecast counts, by days ahead (Adam, 2026-12-24): people decide on the forecast the day before or on the
  // day (61% in The Harris Poll's survey), and forecasts a week or more out are rough, so the forecast counts fully
  // through 3 days ahead, half at 7 days and a quarter at 13.
  function fadeFor(key) {
    const d = daysAhead(key);
    return d <= 3 ? 1 : d <= 7 ? 1 - (0.5 * (d - 3)) / 4 : Math.max(0.25, 0.5 - (0.25 * (d - 7)) / 6);
  }
  const fadeOf = (key, wx) => (wx && wx.w.kind === "forecast" ? fadeFor(key) : 1);
  // The locals listing is people who don't stay a night: locals and regional day-trippers. For the weather they count as
  // one group (the research's "locals and day-trippers"), since a day trip can be called off entirely (Adam,
  // 2026-12-24); its regional share still counts for who they are (the vendor's rankings).
  const dayTrip = (ev) => ev.listingType === "visitors" && /^locals/i.test(String(ev.title || ""));
  const weatherGroup = (ev, g) => (g === "regional" && dayTrip(ev) ? "local" : g);
  // How the weather changes this vendor's crowd, against the month's usual weather: each listing's visitors by group,
  // weighed by the vendor's customers. fc: for a past day, the forecast as it stood the day before (blended with wx,
  // what happened). No weather known = the month's usual weather (no change).
  function weatherFactor(day, W, wx, fc = null, k = 1) {
    if (!wx) return 1;
    const mm = day.key.slice(5, 7);
    let num = 0, den = 0;
    for (const it of day.items) {
      const p = profileFor(it.ev), f = fitOf(p, W);
      let wf = groupBlend("ticketed", wx, fc, mm, k);
      if (!TICKETED.has(it.ev.category)) {
        let n = 0, d = 0;
        for (const [g, s] of Object.entries(p.reach)) { const wt = s * (W.reach[g] ?? 1); n += wt * groupBlend(weatherGroup(it.ev, g), wx, fc, mm, k); d += wt; }
        wf = d ? n / d : 1;
      }
      num += it.v * f * wf; den += it.v * f;
    }
    return den ? num / den : 1;
  }
  // The Event Calendar's market visitors with the weather (Adam, 2026-12-24: "update the estimated numbers of visitors
  // through the market on a daily basis based on the forecasted weather and the customer behavior we have identified").
  // Each listing's visitors move by who they are (its crowd mix, or its kind's usual one), with the same factors as
  // Estimated Sales but without any vendor's rankings: today and the next 13 days by the forecast (counting less the
  // further ahead), past days by what happened blended with the forecast the day before. Later days, and days whose
  // weather isn't in, stay as published (the month's usual weather). items: [{ ev }]. Returns each one's factor, or null.
  function visitorWeather(key, items) {
    const { wx, fc } = weatherPair(key);
    if (!wx) return null;
    const mm = key.slice(5, 7), k = fadeOf(key, wx);
    const factors = items.map(({ ev }) => {
      if (TICKETED.has(ev.category)) return groupBlend("ticketed", wx, fc, mm, k);
      let n = 0, d = 0;
      for (const [g, s] of Object.entries(profileFor(ev).reach)) { n += s * groupBlend(weatherGroup(ev, g), wx, fc, mm, k); d += s; }
      return d ? n / d : 1;
    });
    return { factors, wx, fc, k, mm };
  }
  // The day's market visitors with the weather, from the model's day (items with v), or null
  function weatherTotal(x) {
    const vw = visitorWeather(x.key, x.items);
    return vw ? Math.round(x.items.reduce((t, it, i) => t + it.v * vw.factors[i], 0)) : null;
  }
  // One line for the Event Calendar's day window, under its market visitors
  function visitorWeatherNote(key, usual, total, vw) {
    const mon = MONTHS_LONG[Number(vw.mm) - 1], pct = usual ? Math.round((total / usual - 1) * 100) : 0, wx = vw.wx;
    const why = wx.wetHours.length >= 4 ? "rain" : wx.wetHours.length ? "some rain" : wx.conds.includes("hot") ? "heat"
      : wx.conds.length ? "cold" : wx.pleasant >= 0.5 ? "pleasant and dry" : wx.score < 0.05 ? "dry" : "";
    const when = wx.w.kind === "observed" ? (vw.fc ? "With the weather that day and the forecast the day before" : "With the weather that day")
      : `With the weather forecast${vw.k < 1 ? " (less certain this far ahead, so it counts for less)" : ""}`;
    const what = pct === 0 ? "about the same as" : `about ${Math.abs(pct)}% ${pct > 0 ? "more" : "fewer"} than`;
    return `${when}${why ? `, ${why}` : ""}: ${what} in usual ${mon} weather (~${usual.toLocaleString("en-US")}).`;
  }
  const hourText = (h) => (h === 12 ? "noon" : h > 12 ? `${h - 12} PM` : `${h} AM`);
  function weatherText(wx) {
    const parts = [], w = wx.w;
    if (wx.wetHours.length) {
      const n = wx.wetHours.length, from = wx.wetHours[0], to = wx.wetHours[n - 1] + 1;
      const span = n >= 6 ? "most of market hours" : `${n === to - from ? `about ${hourText(from)} to ${hourText(to)}` : `on and off between ${hourText(from)} and ${hourText(to)}`}`;
      parts.push(`${HARD[hardness(wx.worst)]} ${n >= 6 ? "through" : ""} ${span} (${n} of 7 market hours${wx.total >= 0.01 ? `, about ${wx.total.toFixed(2)} in.` : ""}${wx.chance ? `, chance up to ${Math.round(wx.chance)}%` : ""})`.replace(/\s+/g, " "));
    } else if (wx.chance >= 30) parts.push(`a slight chance of showers (up to ${Math.round(wx.chance)}%)`);
    if (wx.conds.includes("hot")) parts.push(`very hot (feels like ${Math.round(wx.feels)}°F)`);
    if (wx.conds.includes("veryCold")) parts.push(`very cold (feels like ${Math.round(wx.feels)}°F at most)`);
    else if (wx.conds.includes("cold")) parts.push(`cold (feels like ${Math.round(wx.feels)}°F at most)`);
    return parts.length ? parts.join("; ") : `${wx.pleasant >= 0.5 ? "pleasant, dry weather" : "no weather problems"}${w.kind === "observed" ? "" : " expected"} (${String(w.text || "").toLowerCase()}, high ${Math.round(w.hi)}°F)`;
  }
  const sourceOf = (wx) => (wx && wx.w.source === "station" ? " (NOAA weather station)" : wx && wx.w.source === "nws" ? " (National Weather Service)" : wx && wx.w.source === "nbm" ? " (NOAA's National Blend of Models)" : wx && wx.w.source === "ecmwf" ? " (the European weather center)" : "");

  // ---------------------------------------------------------------- day labels (Adam, 2026-12-21)
  // Labels a day can carry besides its biggest kind of crowd, so each vendor's reports can show how such days go for
  // them, with no new questions. From the month files (a listing's `labels`, counted when the listings carrying a label
  // make up at least `share` of the day's market visitors) or worked out here (gift-buying weeks; rain in the forecast).
  const LABELS = {
    "school-break": { name: "a school break", days: "school-break days", share: 0.1 },
    "holiday-weekend": { name: "a holiday weekend", days: "holiday weekends", share: 0.1 },
    "party-weekend": { name: "a party weekend", days: "party weekends (Halloween, New Year's Eve, St. Patrick's Day, Carnival)", short: "party weekends", share: 0.1 },
    "game-time": { name: "a Saints or LSU game in market hours", days: "days with a Saints or LSU game in market hours", short: "game days", share: 0 },
    "cruise-turnaround": { name: "a big cruise turnaround", days: "big cruise turnaround days", share: 0.1 },
    "first-timers": { name: "many first-time visitors", days: "days with many first-time visitors", share: 0.25 },
    "gift-season": { name: "gift-buying weeks", days: "gift-buying weeks (before Christmas, Valentine's Day and Mother's Day)", short: "gift-buying weeks" },
    "rain-forecast": { name: "rain in the forecast", days: "days with rain in the forecast" },
  };
  const labelDays = (l, short = false) => (LABELS[l] ? (short && LABELS[l].short) || LABELS[l].days : `${l.replace(/-/g, " ")} days`);
  const labelName = (l) => (LABELS[l] ? LABELS[l].name : l.replace(/-/g, " "));
  // Gift-buying weeks: December 1–24, February 1–14, and the 10 days up to Mother's Day (the second Sunday in May)
  function giftSeason(key) {
    const d = parseDate(key), m = d.getMonth(), day = d.getDate();
    if (m === 11) return day <= 24;
    if (m === 1) return day <= 14;
    const y = d.getFullYear(), first = new Date(y, 4, 1), mothers = new Date(y, 4, 1 + ((7 - first.getDay()) % 7) + 7);
    const before = Math.round((mothers - d) / 864e5);
    return before >= 0 && before < 10;
  }
  // A day's labels from its listings and its date (rain in the forecast is added with the weather)
  function dayLabels(day) {
    if (day.labels) return day.labels;
    const out = new Set(), total = day.items.reduce((s, it) => s + it.v, 0) || 1, by = {};
    for (const it of day.items) for (const l of it.ev.labels || []) by[l] = (by[l] || 0) + it.v;
    for (const [l, v] of Object.entries(by)) if (v / total >= (LABELS[l] ? LABELS[l].share ?? 0.1 : 0.1)) out.add(l);
    if (giftSeason(day.key)) out.add("gift-season");
    day.labels = out;
    return out;
  }
  // …plus rain in the forecast: what the day before's forecast said for a past day, the forecast for a coming one
  function labelsWith(day, wx, fc) {
    const base = dayLabels(day), seen = fc || (wx && wx.w.kind === "forecast" ? wx : null);
    if (!seen || seen.score < 0.2) return base;
    return new Set([...base, "rain-forecast"]);
  }

  const indexMemo = new Map();
  function monthDays(month) {
    const res = cache.get(month);
    if (!res || !res.ok) return null;
    const memo = indexMemo.get(month);
    if (memo && memo.res === res) return memo.days;
    const [y, m] = month.split("-").map(Number);
    const market = res.json.events.some(hasMarketFigures);
    const idx = (market ? indexByDayMarket : indexByDay)(res.json.events, y, m - 1);
    const days = {};
    for (const [key, day] of Object.entries(idx)) {
      const items = day.items.map((it) => ({ ev: it.ev, v: market ? it.mv || 0 : it.att || 0 })).filter((it) => it.v > 0);
      const cats = Object.entries(day.cats).sort((a, b) => b[1] - a[1]); // [kind, visitors], biggest first
      days[key] = { key, total: day.total, downtown: day.downtown || 0, items, cats, top: (cats.find(([c]) => c !== "Miscellaneous") || cats[0] || [null])[0], market }; // market: false = a calendar of event attendance only (August 2026's was, before it was removed)
    }
    indexMemo.set(month, { res, days });
    return days;
  }

  const GROUP_WORDS = { women: "women", men: "men", out: "out-of-town visitors", regional: "regional visitors", local: "locals",
    families: "families with children", teens: "teens", young: "young adults", adults: "adults 26–65", retirees: "retirees" };
  const GROUP_KEYS = Object.keys(GROUP_WORDS);
  // Rankings the reports correct (Adam, 2026-12-24): a group counts once this many reported days differed from a usual day
  // by this many share points in it; GROUP_LAMBDA = (the reports' spread ≈ 0.18)² ÷ (how far a weight could be off ≈ 0.3)²
  const GROUP_DAYS = 8, GROUP_DEV = 0.03, GROUP_LAMBDA = 0.36;
  // A day's kinds of crowd and their shares of its market visitors (Miscellaneous = the everyday visitors and the like)
  function kindShares(day) {
    const t = (day.cats || []).reduce((s, [, v]) => s + v, 0);
    return t ? Object.fromEntries(day.cats.filter(([, v]) => v > 0).map(([kd, v]) => [kd, v / t])) : { other: 1 };
  }
  // Ax = b for a small system (Gaussian elimination with partial pivoting)
  function solve(A, b) {
    const n = b.length, M = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      if (Math.abs(M[c][c]) < 1e-12) continue;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j]; }
    }
    return M.map((row, i) => (Math.abs(row[i]) < 1e-12 ? 0 : row[n] / row[i]));
  }
  function mixOf(day) { // the day's crowd by group, weighted by market visitors
    const s = { women: 0, men: 0, out: 0, regional: 0, local: 0, families: 0, teens: 0, young: 0, adults: 0, retirees: 0 };
    let n = 0;
    for (const it of day.items) {
      const p = profileFor(it.ev);
      s.women += it.v * p.women; s.men += it.v * (1 - p.women);
      for (const [k, v] of Object.entries(p.reach)) s[k] += it.v * v;
      for (const [k, v] of Object.entries(p.age)) s[k] += it.v * v;
      n += it.v;
    }
    if (n) for (const k of Object.keys(s)) s[k] /= n;
    return s;
  }

  function model() {
    const d = details();
    const W = { gender: weights(d.buyers.gender, "gender"), reach: weights(d.buyers.reach, "reach"), age: weights(d.buyers.age, "age") };
    const all = [];
    for (const [month, res] of cache) if (res && res.ok) all.push(...Object.values(monthDays(month) || {}));
    for (const day of all) {
      const n = day.items.reduce((s, it) => s + it.v, 0);
      day.fit = n ? day.items.reduce((s, it) => s + it.v * fitOf(profileFor(it.ev), W), 0) / n : 1;
      day.wd = parseDate(day.key).getDay();
    }
    // What a usual day of each weekday looks like in each month. The daily answers compare a day with a normal day of
    // that weekday and month ("a normal Monday in November"), so the estimates do too; this also keeps months the
    // calendar counted differently (September and October list fewer everyday visitors than November on) from
    // reading as slow months (2026-11-30).
    const byMonth = {};
    for (const x of all) (byMonth[x.key.slice(0, 7)] ||= []).push(x);
    const typs = {};
    const typFor = (day) => (typs[day.key.slice(0, 7)] ||= C.WEEKDAY.map((_, wd) => {
      const ds = (byMonth[day.key.slice(0, 7)] || []).filter((x) => x.wd === wd);
      const mix = {};
      for (const x of ds) for (const [k, v] of Object.entries(mixOf(x))) mix[k] = (mix[k] || 0) + v / ds.length;
      return { total: median(ds.map((x) => x.total)), fit: median(ds.map((x) => x.fit)), mix };
    }))[day.wd];
    const byKey = Object.fromEntries(all.map((x) => [x.key, x]));
    const crowd = (day) => { const t = typFor(day).total; return t ? Math.pow(Math.max(day.total, 1) / t, ALPHA) : 1; };
    const fitRel = (day) => { const t = typFor(day).fit; return t ? day.fit / t : 1; };
    // The vendor's reports: how each day went, compared with what its crowd and its weather suggested
    const reports = C.ratedDays().map((a) => ({ a, b: bandValue(a.answer, d.bands), day: byKey[a.date] }));
    const usable = reports.filter((r) => r.day && r.day.market && r.b);
    const devOf = (day) => { const mx = mixOf(day), typ = typFor(day).mix; return Object.fromEntries(GROUP_KEYS.map((g) => [g, (mx[g] || 0) - (typ[g] || 0)])); };
    for (const r of usable) {
      r.k = r.day.top || "other";
      const { wx, fc } = weatherPair(r.a.date);
      r.lr = Math.log(r.b / (crowd(r.day) * fitRel(r.day) * weatherFactor(r.day, W, wx, fc)));
      r.labels = labelsWith(r.day, wx, fc);
      r.shares = kindShares(r.day);
      r.dev = devOf(r.day);
    }
    const reportOf = Object.fromEntries(reports.map((r) => [r.a.date, r]));
    // 1. Rankings the reports correct (Adam, 2026-12-24: "have vendor reports gently adjust rankings once they have
    // enough days that clearly differ in one group"). A group counts once GROUP_DAYS or more reported days had a crowd
    // that differed from a usual one by GROUP_DEV or more in it. A ridge fit of the reports on those groups' differences
    // (GROUP_LAMBDA: the reports' spread, about ±18%, against weights that could be off by about ±0.3) gives each one a
    // nudge to its weight; a day's effect = the nudges × how much more or less of each group it has than usual.
    const active = GROUP_KEYS.filter((g) => usable.filter((r) => Math.abs(r.dev[g]) >= GROUP_DEV).length >= GROUP_DAYS);
    const k = active.length, A0 = active.map(() => active.map(() => 0)), b0 = active.map(() => 0);
    for (const r of usable) active.forEach((g, i) => { b0[i] += r.dev[g] * r.lr; active.forEach((h, j) => { A0[i][j] += r.dev[g] * r.dev[h]; }); });
    const fitGroups = (skip) => {
      if (!k) return {};
      const A = A0.map((row, i) => row.map((v, j) => v + (i === j ? GROUP_LAMBDA : 0) - (skip && skip.dev ? skip.dev[active[i]] * skip.dev[active[j]] : 0)));
      const b = b0.map((v, i) => v - (skip && skip.dev ? skip.dev[active[i]] * skip.lr : 0));
      const x = solve(A, b);
      return Object.fromEntries(active.map((g, i) => [g, Math.max(-0.5, Math.min(0.5, x[i]))]));
    };
    const nudges = fitGroups(null), nudgeMemo = new Map();
    // How sure each nudge is (one standard deviation, with the reports' spread ≈ 0.18): a nudge is "clear", and shown to
    // the vendor, only when it's at least 0.05 and at least that big. It counts in the estimates either way, shrunk.
    const nudgeSd = Object.fromEntries(active.map((g, i) => {
      const A = A0.map((row, r) => row.map((v, c) => v + (r === c ? GROUP_LAMBDA : 0)));
      const e = active.map((_, j) => (j === i ? 1 : 0));
      return [g, 0.18 * Math.sqrt(Math.max(0, solve(A, e)[i]))];
    }));
    const clearNudges = active.filter((g) => Math.abs(nudges[g]) >= 0.05 && Math.abs(nudges[g]) >= nudgeSd[g]);
    const nudgesFor = (skip) => { if (!skip || !k) return nudges; if (!nudgeMemo.has(skip)) nudgeMemo.set(skip, fitGroups(skip)); return nudgeMemo.get(skip); };
    const groupLog = (day, skip) => { const nd = nudgesFor(skip); if (!k) return 0; const dv = devOf(day); return Math.max(-0.2, Math.min(0.2, active.reduce((t, g) => t + (nd[g] || 0) * dv[g], 0))); };
    const adjGroups = (day, skip) => Math.exp(groupLog(day, skip));
    const groupDays = Object.fromEntries(active.map((g) => [g, usable.filter((r) => Math.abs(r.dev[g]) >= GROUP_DEV).length]));
    // 2. How each kind of crowd has gone (1 = as its crowds suggested), beyond the rankings' nudges: each report is split
    // across all of its day's crowds by their share of the day's market visitors (Adam, 2026-12-24), and each kind is
    // shrunk toward no change by K_PRIOR days' worth. skip = a report to leave out (the day's own).
    for (const r of usable) r.lrg = r.lr - groupLog(r.day, null);
    const sums = {};
    for (const r of usable) for (const [kd, sh] of Object.entries(r.shares)) { (sums[kd] ||= { s: 0, n: 0 }); sums[kd].s += sh * r.lrg; sums[kd].n += sh; }
    const kindLog = (kd, skip) => {
      const s = sums[kd];
      if (!s) return 0;
      const sh = skip && skip.shares ? skip.shares[kd] || 0 : 0, n = s.n - sh;
      return n > 0.05 ? (s.s - sh * (sh ? skip.lrg : 0)) / (n + K_PRIOR) : 0;
    };
    const kindDays = (kd, skip) => { const s = sums[kd]; return s ? s.n - (skip && skip.shares ? skip.shares[kd] || 0 : 0) : 0; };
    const adj = (day, skip) => Math.exp(Object.entries(kindShares(day)).reduce((t, [kd, sh]) => t + sh * kindLog(kd, skip), 0));
    // 3. How each label's days have gone beyond what their kinds of crowd already explain, shrunk toward no change the
    // same way, so a label counts only once it has several reports (Adam, 2026-12-21)
    const lsums = {};
    for (const r of usable) {
      r.lr2 = r.lrg - Math.log(adj(r.day));
      for (const l of r.labels) { (lsums[l] ||= { s: 0, n: 0 }); lsums[l].s += r.lr2; lsums[l].n += 1; }
    }
    const adjLabel = (l, skip) => {
      const s = lsums[l];
      if (!s) return 1;
      const out = skip && skip.lr2 !== undefined && skip.labels && skip.labels.has(l);
      const n = s.n - (out ? 1 : 0);
      return n > 0 ? Math.exp((s.s - (out ? skip.lr2 : 0)) / (n + K_PRIOR)) : 1;
    };
    const adjLabels = (labels, skip) => [...labels].reduce((p, l) => p * adjLabel(l, skip), 1);
    return { d, W, all, byKey, typFor, crowd, fitRel, adj, sums, kindLog, kindDays, lsums, adjLabel, adjLabels, active, nudges, nudgeSd, clearNudges, nudgesFor, adjGroups, groupDays, devOf,
      w: reportWeight(reports.length), reports, usable, reportOf };
  }
  // A day's estimate, as sales compared with a normal day of the same weekday for this vendor (1 = normal). Weather:
  // the forecast for today and the next 13 days; for past days, what was recorded blended with the forecast the day
  // before (8:06 PM). A day the vendor has reported is estimated without its own report, so "Estimated" and "Actual"
  // can be compared fairly (2026-11-30).
  function estimate(m, x) {
    const { wx, fc } = weatherPair(x.key), own = m.reportOf[x.key] || null;
    const w = own ? reportWeight(m.reports.length - 1) : m.w;
    const labels = labelsWith(x, wx, fc);
    const crowd = m.crowd(x), fit = m.fitRel(x), wf = weatherFactor(x, m.W, wx, fc, fadeOf(x.key, wx)), rep = w ? 1 - w + w * m.adjGroups(x, own) * m.adj(x, own) * m.adjLabels(labels, own) : 1;
    const rel = crowd * fit * wf * rep;
    return { key: x.key, x, wd: x.wd, wx, fc, crowd, fit, wf, rep, rel, own, w, labels, pct: Math.round((rel - 1) * 100) };
  }
  // Soft colors for an estimate: green above a usual day, red below
  const toneOf = (p) => (p >= 10 ? { bg: "#d1fae5", ink: "#065f46" } : p >= 3 ? { bg: "#ecfdf5", ink: "#047857" }
    : p <= -10 ? { bg: "#fee2e2", ink: "#991b1b" } : p <= -3 ? { bg: "#fef2f2", ink: "#b91c1c" } : { bg: "#ffffff", ink: "#57534e" });
  function twoWeeks(m) {
    return Array.from({ length: 14 }, (_, i) => {
      const key = C.keyOffset(i), x = m.byKey[key], wd = parseDate(key).getDay();
      return x && x.market ? estimate(m, x) : { key, wd, missing: true };
    });
  }
  // (The little two-week calendar left the app on 2026-11-30, Adam, 8:06 PM: the Estimated Sales calendar shows every
  // day's estimate. The next 14 days still go with Ask AI's questions.)

  // Methodology: everything that went into one day's estimate
  function fitLine(m, x, e) {
    const name = C.WEEKDAY[x.wd];
    if (Math.abs(e.fit - 1) < 0.005) return `About the usual mix of people for a ${name}: no change.`;
    const day = mixOf(x), typ = m.typFor(x).mix;
    let best = null;
    for (const W of Object.values(m.W)) for (const [g, wt] of Object.entries(W)) {
      const impact = ((day[g] || 0) - (typ[g] || 0)) * (wt - 1);
      if (!best || Math.abs(impact) > Math.abs(best.impact)) best = { g, impact, more: (day[g] || 0) > (typ[g] || 0) };
    }
    const why = best && Math.abs(best.impact) > 0.001 ? ` (${best.more ? "more" : "fewer"} ${GROUP_WORDS[best.g]} than usual)` : "";
    return `A crowd that suits your business ${e.fit > 1 ? "better" : "less well"} than a usual ${name}${why}: ${eff(e.fit)}.`;
  }
  // How many of a label's reports count for this day (its own report is left out)
  const labelN = (m, l, own) => { const s = m.lsums[l]; return s ? s.n - (own && own.lr2 !== undefined && own.labels && own.labels.has(l) ? 1 : 0) : 0; };
  function labelsLine(m, e) {
    if (!e.labels || !e.labels.size) return null;
    const ls = [...e.labels], names = ls.map(labelName);
    const and = (l, w = "and") => (l.length > 1 ? `${l.slice(0, -1).join(", ")} ${w} ${l[l.length - 1]}` : l[0]), none = ls.filter((l) => !labelN(m, l, e.own)).map((l) => labelDays(l, true));
    const bits = ls.filter((l) => labelN(m, l, e.own)).map((l) => {
      const n = labelN(m, l, e.own), p = Math.round((m.adjLabel(l, e.own) - 1) * 100);
      return `${labelDays(l, true)} went ${p === 0 ? "about as expected" : `about ${Math.abs(p)}% ${p > 0 ? "better" : "worse"} than expected`} (${n} day${n === 1 ? "" : "s"})`;
    });
    return `Also on this day: ${and(names)}.${bits.length ? ` By your reports, ${bits.join("; ")}.` : ""}${none.length ? ` You haven't reported any ${and(none, "or")} yet.` : ""}`;
  }
  // The rankings the reports have adjusted (Adam, 2026-12-24), in words
  const nudgeWords = (g, v) => `${GROUP_WORDS[g]} suit your business ${Math.abs(v) >= 0.15 ? "noticeably" : "a little"} ${v > 0 ? "better" : "less well"} than you ranked them`;
  function rankingsLine(m, x, e) {
    if (!m.clearNudges.length) return null;
    const nd = m.nudgesFor(e.own), parts = m.clearNudges.filter((g) => Math.abs(nd[g] || 0) >= 0.05).map((g) => nudgeWords(g, nd[g]));
    if (!parts.length) return null;
    const p = Math.round((m.adjGroups(x, e.own) - 1) * 100);
    return `Your reports also adjust your rankings: they suggest ${parts.join("; ")}. With this day's mix of people: ${p === 0 ? "no change" : `${p > 0 ? "+" : "−"}${Math.abs(p)}%`} (part of the reports' share below).`;
  }
  const kindWord = (kd) => (kd === "Miscellaneous" ? "everyday visitors" : kd === "other" ? "other listings" : kd);
  function reportsLine(m, x, e) {
    const own = e.own, n = m.reports.length - (own ? 1 : 0); // a reported day's own report is left out of its estimate
    if (!n) return own ? "Your reports: none besides this day's own, which is left out of its estimate so you can compare the two."
      : "Your reports: none yet. Once you report how days went, they'll count here too.";
    // Each report is split across its day's crowds by size (Adam, 2026-12-24), so each kind of crowd has some days' worth
    const bits = Object.entries(kindShares(x)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([kd, sh]) => {
      const days = Math.round(m.kindDays(kd, own)), p = Math.round((Math.exp(m.kindLog(kd, own)) - 1) * 100);
      const what = days < 1 ? "no reports yet" : `${p === 0 ? "about as their crowds suggested" : `about ${Math.abs(p)}% ${p > 0 ? "better" : "worse"} than their crowds suggested`} (${days} ${days === 1 ? "day's" : "days'"} worth)`;
      return `${kindWord(kd)} (${Math.round(sh * 100)}% of this day's crowd): ${what}`;
    });
    const labelled = [...(e.labels || [])].some((l) => labelN(m, l, own) > 0);
    // Rankings the reports adjust but can't yet name clearly still count, and the line says so
    const nudged = !m.active.length ? "" : rankingsLine(m, x, e) ? "your rankings' adjustments" : "small adjustments to your rankings";
    const extra = [labelled ? "the days above" : "", nudged].filter(Boolean).join(" and ");
    return `Your reports, split by this day's crowds: ${bits.join("; ")}. Your ${n} report${n === 1 ? "" : "s"}${own ? " (not counting this day's)" : ""}${extra ? `, with ${extra},` : ""} count for about ${Math.round(e.w * 100)}%: ${eff(e.rep)}.`;
  }
  // Everything that went into one day's estimate: the number, then each part, then the note. null = not loaded yet.
  function methodParts(m, key) {
    const x = m.byKey[key], wd = parseDate(key).getDay(), name = C.WEEKDAY[wd];
    if (!x) return null;
    if (!x.market) return { none: NO_MARKET };
    const e = estimate(m, x), t = m.typFor(x).total, ahead = daysAhead(key), mon = MONTHS_LONG[parseDate(key).getMonth()];
    const items = [], put = (k, text) => items.push({ k, text }); // k: what the line is about, for Claudia, who marks what she's at (assets/guide.js)
    const lead = x.cats.filter(([c]) => c !== "Miscellaneous").slice(0, 3);
    put("crowds", lead.length ? `Biggest crowds: ${lead.map(([c, v]) => `${c} (${near(v)} market visitors)`).join(", ")}.` : "No big events: everyday visitors only.");
    if (t) {
      const r = x.total / t, diff = Math.round(Math.abs(r - 1) * 100);
      put("size", `${diff < 3 ? "About the usual crowd" : r > 1 ? "A bigger crowd than usual" : "A smaller crowd than usual"}: ${near(x.total)} market visitors, against ${near(t)} on a usual ${name} in ${mon}${diff >= 3 ? ` (${r > 1 ? "+" : "−"}${diff}%)` : ""}${e.wx ? ", before the weather" : ""}. Sales grow more slowly than the crowd: ${eff(e.crowd)}.`);
    }
    put("fit", fitLine(m, x, e));
    const seen = e.wx && e.wx.w.kind === "observed";
    // (Adam, 8:06 PM: "business", not "customers"; 2026-12-21: against the month's usual weather)
    const forBusiness = Math.abs(e.wf - 1) >= 0.005 ? `. Compared with usual ${mon} weather, for your business${e.fc ? ", counting both" : ""}: ${eff(e.wf)}` : `. About usual for ${mon}: no change`;
    put("weather", !e.wx ? `Weather: ${ahead > 13 ? "too far ahead for a forecast" : ahead < 0 ? "no record for this day" : "no forecast available right now"}, so ${mon}'s usual weather is assumed.`
      : e.fc ? `Weather that day${sourceOf(e.wx)}: ${weatherText(e.wx)}. The forecast the day before: ${weatherText(e.fc)}${forBusiness}.`
      : `${seen ? "Weather that day" : "Weather forecast"}${sourceOf(e.wx)}: ${weatherText(e.wx)}${forBusiness}.`);
    const ll = labelsLine(m, e);
    if (ll) put("labels", ll);
    const rl = rankingsLine(m, x, e);
    if (rl) put("rankings", rl);
    put("reports", reportsLine(m, x, e));
    // (Adam, 2026-11-30, 6:06 PM: no line restating the estimate against a Saturday, and no "Each part multiplies…")
    const head = `<p class="mt-2 text-base"><span data-est="pct"><strong>${pctText(e.pct)}</strong>: estimated sales compared with your average ${name} in ${mon}.</span></p>`;
    const list = `<ul class="mt-3 list-disc pl-5 space-y-1.5 text-sm">${items.map(({ k, text }) => `<li><span data-est="${k}">${escapeHtml(text)}</span></li>`).join("")}</ul>
      <p class="mt-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 p-2 text-xs"><strong>Please note:</strong> ${seen
        ? e.fc ? "This estimate takes into account both the actual observed weather and the predicted forecast for that day." // (Adam's wording, 8:06 PM)
          : "This estimate takes into account the actual observed weather rather than the predicted forecast for that day."
        : e.wx ? "This estimate takes the current weather forecast into account, and the forecast can change or turn out to be wrong."
        : ahead < 0 ? "No weather record was available for this day, so weather isn't included."
        : "No weather forecast was available for this day, so weather isn't included, and it could change the picture."}
        An event expected to bring heavy foot traffic to the market may not bring the sales expected. This app can't guarantee accurate predictions of your revenue.</p>`;
    return { e, head, list };
  }

  // ---------------------------------------------------------------- What your reports show

  function reportLines(m) {
    if (m.reports.length < C.NOTE_AFTER) return { wait: true };
    const rs = m.usable;
    const pct = (x) => Math.round((x - 1) * 100);
    const say = (x) => (pct(x) === 0 ? "about your average" : `about ${Math.abs(pct(x))}% ${pct(x) > 0 ? "above" : "below"} your average`);
    const shrunk = (xs) => 1 + xs.reduce((s, v) => s + (v - 1), 0) / (xs.length + K_PRIOR);
    const groups = (keyOf) => { const g = {}; for (const r of rs) { const k = keyOf(r); if (k != null) (g[k] ||= []).push(r.b); } return Object.entries(g).filter(([, v]) => v.length >= C.MIN_DAYS).map(([k, v]) => ({ k, v, m: shrunk(v) })).sort((a, b) => b.m - a.m); };
    const kindName = (k) => (k === "Miscellaneous" ? "No big event" : k);
    const kinds = groups((r) => r.day.top);
    const kindList = kinds.map((g) => `${kindName(g.k)}: ${say(g.m)} (${g.v.length} days)`);
    // The same for Claudia, in sentences that don't all sound alike (Adam, 2026-12-31, 8:04 AM: "please use synonyms whenever the text might become repetitive")
    const said = [], VERBS = ["went", "came in at", "ran", "ended up"], tell = (what, x, n) => {
      const p = pct(x), i = said.length, v = VERBS[i % 4].replace(p ? "" : " at", ""), t = what.charAt(0).toUpperCase() + what.slice(1);
      said.push(`${t} ${p ? `${v} about ${Math.abs(p)}% ${p > 0 ? "above" : "below"} ${i ? "average" : "your average"}` : `were about average${i ? "" : " for you"}`}, over ${n} days.`);
    };
    for (const g of kinds) tell(KIND_DAYS[g.k] || `${g.k.toLowerCase()} days`, g.m, g.v.length);
    // Labelled days (a day can carry several), once a label has enough reports
    const byLabel = {};
    for (const r of rs) for (const l of r.labels || []) (byLabel[l] ||= []).push(r.b);
    for (const [l, v] of Object.entries(byLabel)) if (v.length >= C.MIN_DAYS) { const t = labelDays(l, true); kindList.push(`${t[0].toUpperCase()}${t.slice(1)}: ${say(shrunk(v))} (${v.length} days)`); tell(t, shrunk(v), v.length); }
    const dayKind = (g) => KIND_DAYS[g.k] || `${g.k.toLowerCase()} days`, best = kinds.length ? dayKind(kinds[0]) : "";
    const kindNote = kinds.length < 2 ? "" : kinds[0].m - kinds[kinds.length - 1].m >= 0.08 ? `${best.charAt(0).toUpperCase()}${best.slice(1)} have gone best so far, and ${dayKind(kinds[kinds.length - 1])} least well.` : "No kind of day stands out yet.";
    const lines = [];
    const big = rs.filter((r) => m.crowd(r.day) >= 1.07).map((r) => r.b), small = rs.filter((r) => m.crowd(r.day) <= 0.93).map((r) => r.b);
    if (big.length >= C.MIN_DAYS && small.length >= C.MIN_DAYS) {
      const gb = shrunk(big), gs = shrunk(small);
      lines.push(gb - gs >= 0.05
        ? `Days with bigger crowds than usual went better: ${say(gb)} (${big.length} days), against ${say(gs)} on smaller-crowd days (${small.length} days).`
        : `Crowd size didn't make much difference to your days (${big.length + small.length} days compared).`);
    }
    // (The rainy and dry days line left on 2026-11-30, Adam, 6:06 PM: the estimates count each day's weather themselves.)
    // The rankings the reports have adjusted (Adam, 2026-12-24)
    const ranked = m.clearNudges;
    if (ranked.length) lines.push(`Your rankings, checked against your reports: ${ranked.map((g) => `${nudgeWords(g, m.nudges[g])} (${m.groupDays[g]} days that clearly differed)`).join("; ")}. The estimates already allow for this; you can also change your rankings under Edit my sales details.`);
    return { wait: false, kindList, kindNote, lines, said };
  }
  const KIND_DAYS = { Festivals: "festival days", Conventions: "convention days", "Tours/Charters": "tour group days", Concerts: "concert days", Sports: "sports days", "Youth Events": "youth event days", Parades: "parade days", "Cruise Ships": "cruise ship days", Miscellaneous: "days without a big event" };

  // ---------------------------------------------------------------- the note and the YOUR DAYS window

  // This month and next: the next two weeks always fall in them
  const months = () => { const t = parseDate(C.todayKey()); return [0, 1].map((i) => monthKey(t.getFullYear() + Math.floor((t.getMonth() + i) / 12), (t.getMonth() + i) % 12)); };
  async function loadAhead() {
    await Promise.allSettled(months().map((mk) => { const [y, m] = mk.split("-").map(Number); return loadMonth(y, m - 1); }));
  }
  function noteHtml() {
    const m = model();
    const n = m.reports.length;
    const rep = reportLines(m);
    const rated = C.ratedDays(), since = rated.map((a) => a.date).sort()[0], counted = m.usable.length;
    const repBasis = n ? (counted === n ? `Based on all ${n} days you've rated since ${C.fmtLong(since)}.` : `Based on ${counted} of the ${n} days you've rated; the others couldn't load just now and will count next time.`) : "";
    const s = setupState() || {}, later = Object.values(s.pages || {}).includes("later");
    const repHtml = rep.wait
      ? `<p class="mt-1"><span data-note="wait">Report about ${C.NOTE_AFTER} days, and this part will show how your days went compared with your average${n ? ` (you have ${n})` : ""}.</span></p>`
      : `<p class="mt-1"><span data-note="intro">How your days went, by the kind of crowd that led each day (compared with your average for that weekday):</span></p>
        ${rep.kindList.length ? `<ul class="mt-1 list-disc pl-5 space-y-0.5">${rep.kindList.map((l, i) => `<li><span data-note="k${i}">${escapeHtml(l)}</span></li>`).join("")}</ul>` : `<p class="mt-1 text-stone-500" data-note="few">Not enough days of any one kind yet (${C.MIN_DAYS} needed).</p>`}
        ${rep.kindNote ? `<p class="mt-1"><span data-note="best">${escapeHtml(rep.kindNote)}</span></p>` : ""}
        ${rep.lines.length ? `<ul class="mt-2 list-disc pl-5 space-y-1">${rep.lines.map((l, i) => `<li><span data-note="l${i}">${escapeHtml(l)}</span></li>`).join("")}</ul>` : ""}`;
    // The two weeks left this window (Adam, 2026-11-30, 6:06 PM): the Estimated Sales calendar shows every day now
    return `${later ? `<p class="mb-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 p-2 text-sm" data-note="later" style="overflow:hidden">Your sales details aren't finished yet. ${link('data-rd="edit"', "Finish them now")}</p>` : ""}
      <h3 class="font-bold text-base">What your reports show</h3>
      ${repHtml}
      ${repBasis ? `<p class="mt-1 text-xs text-stone-500"><span data-note="basis">${escapeHtml(repBasis)}</span></p>` : ""}
      <p class="mt-2 text-xs text-stone-500">Worked out on this device from your own answers and details.</p>`;
  }
  // The same in Claudia's words, line by line, each with its place on the page (Adam, 2026-12-31, 10:26 AM: "I would also like Claudia to be
  // available in her box on the "Your days" page as well"; read by assets/guide.js)
  function yourDays() {
    const m = model(), n = m.reports.length, counted = m.usable.length, rep = reportLines(m), L = [];
    const add = (text, q) => L.push({ text, els: () => [...C.box().querySelectorAll(q)].filter((e) => e.getBoundingClientRect().height) }), note = (k) => `[data-note="${k}"]`;
    const days = (t) => t.replace(/ \((\d+) days\)/g, " over $1 days").replace(/ \((\d+) days compared\)/g, ", with $1 days compared").replace(/ \((\d+) days that clearly differed\)/g, ", over $1 days that clearly differed");
    if (Object.values((setupState() || {}).pages || {}).includes("later")) add("Your sales details aren't finished yet. There's a link right here to finish them.", note("later"));
    if (rep.wait) {
      add(n ? `You've reported ${n} day${n === 1 ? "" : "s"} so far. At about ${C.NOTE_AFTER}, this page starts to show how your days went, compared with your average.` : `Once you've reported about ${C.NOTE_AFTER} days, this page will show how they went, compared with your average.`, note("wait"));
      add("To add one, use the link that says Report a day.", '[data-rd-links] [data-rd="report"]');
      return L;
    }
    const since = C.ratedDays().map((a) => a.date).sort()[0];
    add(`This is what your reports show, based on ${counted === n ? `all ${n}` : `${counted} of the ${n}`} days you've rated since ${C.fmtLong(since)}.`, note("basis"));
    if (rep.said.length) { add("Here's how they went, by the kind of crowd that led each day.", note("intro")); rep.said.forEach((t, i) => add(t, note(`k${i}`))); } else add(`There aren't enough days of any one kind yet. It takes ${C.MIN_DAYS}.`, note("few"));
    if (rep.kindNote) add(rep.kindNote, note("best"));
    rep.lines.forEach((t, i) => add(days(t), note(`l${i}`)));
    return L;
  }
  let noted = Promise.resolve(); // the note is in
  // Fill the note once every rated month, the coming weeks and the forecast are in (or after 20 seconds with what's there)
  async function renderNote() {
    const render = () => { const el = C.box().querySelector("[data-your-days]"); if (el && !C.box().classList.contains("hidden") && C.box().querySelector("[data-rd-links]")) el.innerHTML = noteHtml(); };
    const done = Promise.allSettled([pastForecasts(), C.loadHistory(), loadAhead(), typeof Weather !== "undefined" ? Weather.load() : null]);
    await Promise.race([done, new Promise((r) => setTimeout(r, 20000))]);
    render();
    done.then(render);
  }
  // A link to the other calendar: Estimated Sales from the Event Calendar, and back
  const otherCalendar = () => (sales ? link('data-rd="view-events"', "View the event calendar") : link('data-rd="view-sales"', "View estimated &amp; actual sales"));
  function showYourDaysWindow() {
    endFlow();
    // Two rows of two links, so the window fits a phone's screen (Adam, 2026-11-30, 6:06 PM). Top right, beside
    // "Report a day" so it fits on one line: the other calendar (Adam, 8:06 PM).
    C.showWindow(`<h2 class="text-lg font-bold pr-10">Your days</h2>
      <div class="mt-2 text-sm" data-your-days><p class="text-stone-500">Looking over your days…</p></div>
      <div class="mt-4 rounded-xl bg-stone-50 p-2 rd-links" data-rd-links>
        <div>${link('data-rd="report"', "Report a day")}${otherCalendar()}</div>
        <div>${link('data-rd="edit"', "Edit my sales details")}${codesOn() ? link('data-rd="mycode"', "My recovery code") : ""}</div>
      </div>`, { key: "your-days", again: showYourDaysWindow });
    noted = renderNote();
    document.dispatchEvent(new CustomEvent("day-window", { detail: { days: true } })); // Claudia may read it (assets/guide.js)
  }
  // After a report, where to see it (Adam, 2026-11-30, 8:06 PM: in place of the two weeks that showed here)
  const thanksNote = () => `<p>${sales ? "Your report now shows in the day's square on the Estimated Sales calendar." : "Your report now shows on the Estimated Sales calendar, beside that day's estimate."}</p>${otherCalendar()}`;

  // ---------------------------------------------------------------- two calendars: Event Calendar and Estimated Sales
  // (Adam, 2026-11-30, 3:37 PM.) The month's name and ‹ › move to the header's top-right corner, in place of
  // "Updated …". Two tabs sit on the calendar: "Event Calendar" (the calendar as before) and "Estimated Sales": the same
  // calendar in green, with the vendor's estimate in each day and, on past days, what they reported. The month
  // buttons, ‹ › and swipes work the same on both. Under Estimated Sales, the Categories key gives way to "Ask AI"
  // (its look only, marked "coming soon", until it's connected).

  let sales = false; // the open tab: false = Event Calendar, true = Estimated Sales
  let salesReady = false; // the months and weather the estimates need have loaded (or the wait ran out)
  let ui = null; // the elements added to the page (set up only on phones trying the new version)
  const REPORT_HOUR = 16; // today can be reported from 4 PM, as in the daily question (EVENING_HOUR in checkin.js)
  const answersHere = () => ls.get(C.K.answers, {}) || {};
  const canReport = (key) => key >= `${FIRST_MONTH}-01` && (daysAhead(key) < 0 || (daysAhead(key) === 0 && new Date().getHours() >= REPORT_HOUR));

  // What a report said, in the vendor's own ranges (Adam's examples: "+/- 10%", "-10% to -25%", ">30% above").
  // l = the words for wider squares, s = the short form for phones.
  function bandWords(code, b = details().bands) {
    if (code === "1") return { l: `>${b.busy}% above`, s: `>+${b.busy}%`, ink: "#065f46" };
    if (code === "2") return { l: `+${b.normal}% to +${b.busy}%`, s: `+${b.normal}–${b.busy}%`, ink: "#047857" };
    if (code === "3") return { l: `±${b.normal}%`, s: `±${b.normal}%`, ink: "#44403c" };
    if (code === "4") return { l: `−${b.normal}% to −${b.slow}%`, s: `−${b.normal}–${b.slow}%`, ink: "#b91c1c" };
    return { l: `>${b.slow}% below`, s: `<−${b.slow}%`, ink: "#991b1b" };
  }
  const twoWays = (cls, l, s, extra = "") => `<span class="${cls}"${extra}><span class="rs-l">${escapeHtml(l)}</span><span class="rs-s">${escapeHtml(s)}</span></span>`;
  // More than two weeks ahead there's no forecast: a weather icon crossed out, the same on every such day
  const NO_FORECAST = `<span class="rs-nowx text-[10px] sm:text-sm leading-none" title="No forecast yet: more than two weeks ahead" aria-hidden="true"><span class="rs-nowx-i">⛅</span><span class="rs-nowx-x">🚫</span></span>`;

  // One day's square: "Estimated" over the estimate; then "Not Worked" for a day the vendor didn't work (Adam,
  // 2026-11-30, 8:06 PM: the estimate shows above it), "Actual" over the range reported, or for a day that can be
  // reported (past days, and today after 4 PM), "Report Sales" as a blue link. The weather icon sits beside the date:
  // recorded for past days, the forecast for the next two weeks.
  function salesCell(m, key, d) {
    const ans = answersHere()[key], x = m.byKey[key], e = x && x.market && salesReady ? estimate(m, x) : null, ahead = daysAhead(key);
    const inWindow = !!state.pick && key >= state.pick.from && key <= state.pick.to; // choosing a day to report
    const ticked = inWindow && state.pick.done && state.pick.done.has(key);
    const pickCls = !state.pick ? "" : inWindow ? " ring-2 ring-inset ring-emerald-600" : " opacity-30";
    const wx = ahead <= 13 ? weatherFor(key) : null;
    const icon = ahead > 13 ? NO_FORECAST : weatherIconHtml(wx && wx.kind !== "typical" ? wx : null, "text-[10px] sm:text-sm");
    const name = C.WEEKDAY[parseDate(key).getDay()];
    const tone = e ? toneOf(e.pct) : { bg: "#ffffff", ink: "#a8a29e" };
    let body = `${twoWays("rs-lbl", "Estimated", "Est.")}<span class="rs-pct" style="color:${tone.ink}">${e ? pctText(e.pct) : salesReady ? "–" : "…"}</span>`, bg = tone.bg;
    let say = e ? `estimated ${pctText(e.pct)} compared with your average ${name}` : x && !x.market ? "no estimate for this month" : "no estimate yet";
    if (ans && ans.answer === "didn't work") { body += `<span class="rs-nw">Not Worked</span>`; bg = "#f5f5f4"; say += "; you didn't work"; }
    else if (ans) {
      const w = bandWords(ans.answer);
      body += `<span class="rs-act">Actual</span>${twoWays("rs-band", w.l, w.s, ` style="color:${w.ink}"`)}`;
      say += `; you reported ${w.l}`;
    } else if (canReport(key) && !state.pick) {
      body += twoWays("rs-link", "Report Sales", "Report", " data-rs-report");
      say += "; not reported yet";
    }
    return `<button type="button" data-date="${key}" class="day-cell rs-cell relative flex flex-col items-stretch gap-0.5 p-0.5 sm:p-1.5 min-h-20 sm:min-h-28 min-w-0 text-left border-b border-r cursor-pointer hover:brightness-95${pickCls}" style="background:${bg}" aria-label="${escapeHtml(`${C.fmtLong(key)}: ${say}`)}">
      <div class="flex items-center justify-between gap-0.5 px-0.5"><span class="flex items-center gap-0.5 min-w-0"><span class="text-[11px] sm:text-sm font-semibold ${ahead === 0 ? "bg-emerald-800 text-white rounded-full w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center" : "text-stone-700"}">${d}</span>${icon}${ticked ? `<span class="text-[11px] sm:text-sm font-black text-emerald-700" title="Already reported">✓</span>` : ""}</span></div>
      <span class="rs-body">${body}</span></button>`;
  }

  // The Estimated Sales calendar: the same grid as the Event Calendar (app.js, renderCalendar)
  function renderSales() {
    const { y, m } = monthFor(state.offset), cal = $("calendar");
    $("sample-banner").classList.add("hidden");
    $("tentative-banner").classList.toggle("hidden", !(state.data && state.data.tentative));
    $("issue-banner").classList.add("hidden");
    cal.classList.remove("tier-one", "tier-tiny");
    monthLabel(y, m);
    if (!state.data && !state.pick) {
      cal.innerHTML = noMonthHtml(y, m); // app.js
      fitToScreen();
      return;
    }
    const md = model(), first = new Date(y, m, 1).getDay(), count = new Date(y, m + 1, 0).getDate(), after = blanksAfter(first, count), weeks = (first + count + after) / 7;
    const pad = `<div class="cal-pad rs-pad border-b border-r min-h-20 sm:min-h-28"></div>`;
    let html = `<div class="cal-weekdays grid grid-cols-7 border-b text-center text-[10px] sm:text-xs font-semibold uppercase">${WEEKDAYS.map((w) => `<div class="py-1.5">${w}</div>`).join("")}</div>
      <div class="cal-days grid grid-cols-7" style="--weeks:${weeks}">${pad.repeat(first)}`;
    for (let d = 1; d <= count; d++) html += salesCell(md, dateKey(y, m, d), d);
    html += `${pad.repeat(after)}</div>
      <p class="rs-note">Estimated: anticipated sales compared to your average for the same day of the week that month. Actual: what you reported. ${tapWords("Tap")} any day for details.</p>`;
    cal.innerHTML = html;
    fitToScreen();
    requestAnimationFrame(() => requestAnimationFrame(fitToScreen));
  }

  // The estimates need every rated month (for the reports), this month and next, and the weather
  let loading = null;
  function loadForSales() {
    if (loading) return loading;
    const done = Promise.allSettled([pastForecasts(), C.loadHistory(), loadAhead(), typeof Weather !== "undefined" ? Weather.load() : null]).then(() => "all");
    loading = Promise.race([done, new Promise((r) => setTimeout(() => r("some"), 8000))]).then((how) => {
      salesReady = true;
      if (sales) renderCalendar();
      if (how === "some") done.then(() => { if (sales) renderCalendar(); });
    });
    return loading;
  }

  // Tapping a day: one window with its estimate, how it was worked out, and its report
  function salesDayWindow(key) {
    const parts = salesReady ? methodParts(model(), key) : null, ans = answersHere()[key];
    const act = (label, primary) => `<div class="mt-3">${C.btn(`data-rd="day-report" data-key="${key}"`, label, primary)}</div>`;
    let report = "";
    if (ans) report = `<div data-est="report" class="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-900"><strong>Actual:</strong> ${ans.answer === "didn't work" ? "you reported that you didn't work this day." : escapeHtml(answerText(key, ans.answer))}
      <div><button type="button" class="rd-blue-link" data-rd="day-report" data-key="${key}">Change my report</button></div></div>`;
    else if (canReport(key)) report = act("Report sales for this day", true);
    else if (daysAhead(key) === 0) report = `<p class="mt-3 text-sm text-stone-600">You can report today's sales after 4 PM.</p>`;
    const title = `<p class="text-xs font-semibold uppercase tracking-wide text-emerald-800">Estimated Sales</p><h2 class="mt-1 text-lg font-bold leading-snug pr-10">${escapeHtml(C.fmtLong(key))}</h2>${isTentative(key) ? `<div class="mt-2">${TENTATIVE_DAY_NOTE}</div>` : ""}`;
    const back = `<div class="mt-4">${C.btn('data-rd="done"', "Back to the calendar")}</div>`;
    if (!parts || parts.none) return C.showWindow(`${title}${report}<p class="mt-3 text-sm">${parts ? parts.none : salesReady ? "This day's calendar hasn't loaded yet, so there's no estimate." : "Working out the estimate…"}</p>${back}`, { key: `day:${key}`, again: () => salesDayWindow(key) });
    C.showWindow(`${title}${parts.head}${report}<h3 class="mt-4 font-bold text-base">How this estimate was worked out</h3>${parts.list}${back}`, { key: `day:${key}`, again: () => salesDayWindow(key) });
    document.dispatchEvent(new CustomEvent("day-window", { detail: { key, sales: true } })); // Claudia may read it (assets/guide.js)
  }

  // The month's name in the header. On narrow screens the year goes, then the title's text gets a little smaller.
  function monthLabel(y, m) {
    const t = $("month-title");
    if (t) t.innerHTML = `${MONTHS_LONG[m]}<span class="rd-year"> ${y}</span>`;
    fitHeader();
  }
  function fitHeader() {
    if (!ui) return;
    const { row, sub, month } = ui;
    row.classList.remove("rd-noyear", "rd-small");
    sub.textContent = ui.subFull;
    if (document.body.classList.contains("desk")) { if (window.Desk) Desk._fitMonth(); return; } // computers' side columns (assets/desk.js)
    const over = () => month.getBoundingClientRect().right > row.getBoundingClientRect().right + 0.5; // pushed past the edge
    if (over()) row.classList.add("rd-noyear");
    if (over()) row.classList.add("rd-small");
    // "& 1200 Block N. Peters St." goes when it would push the line onto two (Adam, 2026-11-30)
    const cs = getComputedStyle(sub), line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
    if (sub.getBoundingClientRect().height > line * 1.5) sub.textContent = ui.subShort;
  }

  // Phones (body.fit): Estimated Sales keeps the Event Calendar's sizes for the month when it can (the header, tabs
  // and day squares stay put, so switching tabs looks like the same calendar changing), and its text grows to fill
  // each square. If the text can't fit even small, the page scrolls instead, as the Event Calendar does.
  const fitSeen = new Map(); // the Event Calendar's last phone layout per month and screen size: { grow, bottom }
  const lastGrow = new Map(); // …and its last page size per screen size, for months it hasn't shown yet
  const screenKey = () => `${innerWidth}x${Math.round(visibleHeight())}`;
  const fitKey = () => `${state.offset}|${screenKey()}`;
  const RS_MIN = 0.72, RS_MAX = 1.6;
  const SHORT = ["lbl", "band", "link"];
  // Phones get the short words (Est., +10–30%), except "Report Sales", kept wherever it fits (Adam, 2026-11-30)
  function pickWords(narrow) {
    const cal = $("calendar");
    for (const k of SHORT) {
      cal.classList.remove(`rs-short-${k}`);
      if (narrow && k !== "link") { cal.classList.add(`rs-short-${k}`); continue; }
      if ([...cal.querySelectorAll(`.rs-${k}`)].some((el) => el.scrollWidth > el.clientWidth + 0.5)) cal.classList.add(`rs-short-${k}`);
    }
  }
  function fitSales() {
    const cal = $("calendar"), ask = ui.ask;
    const canFit = !!(window.CSS && CSS.supports && CSS.supports("container-type", "size"));
    const narrow = !!(window.matchMedia && matchMedia("(max-width: 639.98px)").matches), phone = canFit && narrow;
    document.documentElement.style.setProperty("--app-h", `${visibleHeight()}px`);
    setFit(phone);
    ask.style.minHeight = "";
    cal.style.removeProperty("--rs");
    cal.style.setProperty("--date-grow", "1");
    fitHeader();
    if (!phone) return pickWords(narrow);
    if (window.scrollY) window.scrollTo(0, 0);
    const cells = [...cal.querySelectorAll(".rs-cell")];
    const size = (s) => { cal.style.setProperty("--rs", s.toFixed(3)); cal.style.setProperty("--date-grow", Math.min(1.3, Math.max(1, s)).toFixed(3)); };
    const roomy = (s) => { size(s); return calendarFits() && cells.every((c) => c.scrollHeight <= c.clientHeight + 0.5 && [...c.querySelectorAll(".rs-body > :not(.rs-nw)")].every((k) => k.scrollWidth <= k.clientWidth + 0.5)); };
    SHORT.forEach((k) => cal.classList.add(`rs-short-${k}`)); // measured with the short words
    setGrow("--page-grow", 1);
    if (!cells.length) return;
    const seen = fitSeen.get(fitKey()), grow = seen ? seen.grow : lastGrow.get(screenKey()) || 1;
    setGrow("--page-grow", grow);
    if (seen) {
      // Ask AI as tall as the Categories key, less the note under this calendar, so the squares keep their size
      const note = cal.querySelector(".rs-note"), want = seen.bottom - (note ? note.getBoundingClientRect().height : 0);
      if (want > ask.getBoundingClientRect().height + 0.5) ask.style.minHeight = `${(want / grow).toFixed(1)}px`;
    }
    if (!roomy(RS_MIN)) { setGrow("--page-grow", 1); ask.style.minHeight = ""; }
    if (!roomy(RS_MIN)) { setFit(false); cal.style.removeProperty("--rs"); cal.style.setProperty("--date-grow", "1"); return pickWords(narrow); }
    size(largestThatWorks(RS_MIN, RS_MAX, roomy));
    pickWords(narrow);
  }

  function showTab(toSales) {
    if (!ui || toSales === sales) return;
    if (typeof Guide !== "undefined") Guide.over();
    sales = toSales;
    document.body.classList.toggle("rd-sales", sales);
    ui.tabEvents.setAttribute("aria-selected", String(!sales));
    ui.tabSales.setAttribute("aria-selected", String(sales));
    ui.legend.classList.toggle("hidden", sales);
    ui.ask.classList.toggle("hidden", !sales);
    // YOUR DAYS: on the Categories heading's line under Event Calendar, on Ask AI's under Estimated Sales. (GET THE APP
    // stays with the Categories key, on the Event Calendar: the page everyone lands on; Ask AI's line has no room.)
    const yd = $("your-days-link");
    // (On computers' side columns, assets/desk.js, it stays with the other green buttons.)
    const toAsk = sales && !document.body.classList.contains("desk");
    if (yd) (toAsk ? ui.askTop : ui.linksHome).insertBefore(yd, toAsk ? null : $("get-app"));
    if (sales) loadForSales();
    renderCalendar();
    const cal = $("calendar");
    if (cal.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) cal.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
  }

  const CALENDARS_CSS = `
    /* The header: the month's name and ‹ › in the top-right corner. That line keeps its size when the page grows. */
    body.rd-on #updated, body.rd-on .rd-gone { display: none !important; }
    .rd-hrow { align-items: center !important; overflow: hidden; column-gap: 6px !important; }
    .rd-hrow h1 { white-space: nowrap; }
    body.fit .rd-hrow { zoom: calc(1 / var(--page-grow, 1)); }
    #rd-month { flex: none; display: flex; align-items: center; gap: 3px; margin-left: auto; }
    #rd-month #month-title { margin: 0; font-size: 17px; line-height: 1.2; font-weight: 700; color: #fff; white-space: nowrap; }
    #rd-month .month-step { color: #fff; width: 36px; height: 40px; margin: -8px -2px; }
    #rd-month .month-step > span { width: 26px; height: 26px; border-color: rgba(255,255,255,.45); background: rgba(255,255,255,.12); font-size: 18px; }
    #rd-month .month-step:hover > span { background: rgba(255,255,255,.25); }
    #rd-month .month-step:disabled { color: rgba(255,255,255,.35); cursor: default; }
    #rd-month .month-step:disabled > span { border-color: rgba(255,255,255,.18); background: transparent; }
    body.fit #rd-month { gap: 1px; }
    body.fit #rd-month #month-title { font-size: 12px; }
    body.fit #rd-month .month-step { width: 30px; height: 40px; margin: -12px -5px; }
    body.fit #rd-month .month-step > span { width: 19px; height: 19px; font-size: 14px; padding-bottom: 1px; }
    .rd-noyear .rd-year { display: none; }
    body.fit .rd-small h1 { font-size: 13px; }
    body.fit .rd-small #rd-month #month-title { font-size: 11.5px; }

    /* The two tabs, each in its own calendar's colors: Event Calendar golden yellow with purple text (Adam, 2026-12-24,
       Mardi Gras colors; orange from 2026-11-30), Estimated Sales green (Adam, 2026-11-30, 6:06 PM). The open tab runs into its calendar. The other calendar sits behind it, a little raised: its tab, and its
       top edge showing in the space between the two tabs. Each tab is 43% of the calendar's width. */
    body.rd-on { --ev-frame: #ffc72c; --ev-back: #ffe08a; --ev-line: #e5a800; --ev-ink: #581c87; --ev-accent: #e5a800; --ev-wk-ink: #581c87; --ev-wk-line: #e5a800;
      --sa-frame: #ecfdf5; --sa-back: #d1fae5; --sa-line: #6ee7b7; --sa-ink: #065f46; --sa-accent: #059669; --sa-wk-ink: #047857; --sa-wk-line: #a7f3d0;
      --rd-frame: var(--ev-frame); --rd-line: var(--ev-line); --rd-ink: var(--ev-ink); --rd-accent: var(--ev-accent); --rd-wk-ink: var(--ev-wk-ink); --rd-wk-line: var(--ev-wk-line);
      --rd-back: var(--sa-back); --rd-back-line: var(--sa-line); --rd-back-ink: var(--sa-ink); }
    body.rd-on.rd-sales { --rd-frame: var(--sa-frame); --rd-line: var(--sa-line); --rd-ink: var(--sa-ink); --rd-accent: var(--sa-accent); --rd-wk-ink: var(--sa-wk-ink); --rd-wk-line: var(--sa-wk-line);
      --rd-back: var(--ev-back); --rd-back-line: var(--ev-line); --rd-back-ink: var(--ev-ink); }
    #rd-tabs { display: flex; align-items: flex-end; position: relative; z-index: 2; margin-bottom: -1px; }
    #rd-tabs > [role="tab"] { flex: 0 0 43%; min-width: 0; position: relative; padding: 9px 8px 8px; border: 1px solid; border-bottom: 0; border-radius: 12px 12px 0 0;
      font-size: 16px; font-weight: 700; line-height: 1.2; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      cursor: pointer; transition: background-color .2s, color .2s, border-color .2s, box-shadow .2s; }
    #rd-tabs > [aria-selected="true"] { z-index: 3; background: var(--rd-frame); color: var(--rd-ink); border-color: var(--rd-line); box-shadow: inset 0 3px 0 var(--rd-accent); cursor: default; }
    #rd-tabs > [aria-selected="false"] { z-index: 1; margin-bottom: 1px; padding-top: 7px; padding-bottom: 6px; background: var(--rd-back); color: var(--rd-back-ink); border-color: var(--rd-back-line); }
    #rd-tabs > [aria-selected="false"]:hover { filter: brightness(.96); }
    #rd-tabs > [role="tab"]:focus-visible { outline: 2px solid #1e3a8a; outline-offset: -2px; }
    /* the calendar behind: its top edge between the tabs, joined to its tab (it covers the tab's side line there) */
    #rd-tabs > .rd-peek { flex: 1 1 auto; position: relative; z-index: 2; height: 9px; margin-bottom: 1px; background: var(--rd-back); border-top: 1px solid var(--rd-back-line); transition: background-color .2s, border-color .2s; }
    body.rd-on:not(.rd-sales) #rd-tabs > .rd-peek { margin-right: -1px; }
    body.rd-on.rd-sales #rd-tabs > .rd-peek { margin-left: -1px; }
    body.fit #rd-tabs { zoom: var(--page-grow, 1); }
    body.fit #rd-tabs > [role="tab"] { padding: 7px 6px 6px; font-size: 13px; border-radius: 10px 10px 0 0; }
    body.fit #rd-tabs > [aria-selected="false"] { padding-top: 5px; padding-bottom: 4px; }
    body.fit #rd-tabs > .rd-peek { height: 7px; }
    body.rd-on #calendar { border: 1px solid var(--rd-line); border-top-left-radius: 0; border-top-right-radius: 0; box-shadow: 0 1px 2px rgba(0,0,0,.05); transition: border-color .2s; }
    body.rd-on #calendar .cal-weekdays { background: var(--rd-frame); color: var(--rd-wk-ink); border-bottom-color: var(--rd-wk-line); transition: background-color .2s; }

    /* The month buttons under Estimated Sales (Adam, 2026-12-24): golden yellow with purple text, the month on view white
       with purple text. Under the Event Calendar they stay green and white (app.js, renderNav). */
    body.rd-on.rd-sales .month-btn[aria-pressed="false"] { background-color: #ffc72c; color: #581c87; }
    body.rd-on.rd-sales .month-btn[aria-pressed="false"]:hover { background-color: #ffbb00; }
    body.rd-on.rd-sales .month-btn[aria-pressed="false"] > span { color: #6b21a8; }
    body.rd-on.rd-sales .month-btn[aria-pressed="true"] { background-color: #fff; color: #581c87; }
    body.rd-on.rd-sales .month-btn[aria-pressed="true"] > span { color: #7e22ce; }

    /* Estimated Sales squares */
    body.rd-on #calendar .rs-cell, body.rd-on #calendar .rs-pad { border-color: #d1fae5; }
    body.rd-on #calendar .rs-pad { background: #f6fdf9; }
    .rs-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; align-items: center; text-align: center; }
    .rs-body > :first-child { margin-top: auto; }
    .rs-body > :last-child { margin-bottom: auto; }
    .rs-body > * { display: block; max-width: 100%; overflow: hidden; }
    .rs-body > :not(.rs-nw) { white-space: nowrap; }
    .rs-lbl, .rs-act { font-size: 9px; line-height: 1.2; font-weight: 600; color: #78716c; }
    .rs-act, .rs-nw { margin-top: 2px; }
    .rs-pct { font-size: 13px; line-height: 1.15; font-weight: 800; letter-spacing: -.01em; }
    .rs-band { font-size: 10px; line-height: 1.2; font-weight: 700; }
    .rs-link { margin-top: 2px; font-size: 10px; line-height: 1.25; font-weight: 700; color: #1d4ed8; text-decoration: underline; text-underline-offset: 2px; }
    .rs-nw { font-size: 10px; line-height: 1.2; font-weight: 700; color: #78716c; }
    @media (min-width: 640px) {
      .rs-lbl, .rs-act { font-size: 11.5px; } .rs-pct { font-size: 19px; } .rs-band, .rs-link, .rs-nw { font-size: 13px; } .rs-link, .rs-act, .rs-nw { margin-top: 4px; }
    }
    body.fit .rs-lbl, body.fit .rs-act { font-size: calc(8.5px * var(--rs, 1)); }
    body.fit .rs-pct { font-size: calc(12px * var(--rs, 1)); }
    body.fit .rs-band, body.fit .rs-link, body.fit .rs-nw { font-size: calc(9px * var(--rs, 1)); }
    body.fit .rs-act, body.fit .rs-link, body.fit .rs-nw { margin-top: calc(1px * var(--rs, 1)); }
    .rs-s { display: none; }
    #calendar.rs-short-lbl .rs-lbl > .rs-l, #calendar.rs-short-band .rs-band > .rs-l, #calendar.rs-short-link .rs-link > .rs-l { display: none; }
    #calendar.rs-short-lbl .rs-lbl > .rs-s, #calendar.rs-short-band .rs-band > .rs-s, #calendar.rs-short-link .rs-link > .rs-s { display: inline; }
    .rs-nowx { position: relative; display: inline-block; }
    .rs-nowx-i { opacity: .6; }
    .rs-nowx-x { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font-size: 1.05em; line-height: 1; }
    .rs-note { flex: none; padding: 5px 10px 6px; font-size: 12px; line-height: 1.3; color: #047857; background: var(--rd-frame); border-top: 1px solid var(--rd-wk-line); }
    body.fit .rs-note { padding: 2px 6px 3px; font-size: 8.5px; line-height: 1.25; }

    /* Ask AI: a serif face, so "AI" can't be read as "AL" */
    .rd-serif { font-family: Georgia, Cambria, "Times New Roman", Times, "Noto Serif", "DejaVu Serif", serif; }
    #rd-ask .rd-ask-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    #rd-ask h3 { display: flex; align-items: center; gap: 8px; margin: 0; }
    #rd-ask h3 .rd-serif { font-size: 22px; line-height: 1.15; font-weight: 700; color: #064e3b; letter-spacing: .02em; }
    #rd-ask .rd-soon { font-size: 10px; line-height: 1.5; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #92400e; background: #fef3c7; border: 1px solid #fcd34d; border-radius: 9999px; padding: 0 8px; }
    #rd-ask .rd-ask-what { margin-top: 4px; font-size: 13px; line-height: 1.35; color: #57534e; }
    .rd-two { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
    .rd-two > span { flex: none; font-size: 14px; color: #57534e; }
    .rd-two > button { flex: 1 1 0; min-width: 0; min-height: 48px; padding: 5px 8px; border-radius: 12px; background: #065f46; color: #fff; font-weight: 700; font-size: 16px; line-height: 1.2; text-align: center; cursor: pointer; }
    .rd-two > button:hover { background: #047857; }
    .rd-two > button:last-child { flex-grow: 1.45; }
    .rd-two small { font-weight: 500; font-size: .8em; white-space: nowrap; }
    #rd-ask .rd-two { margin-top: 8px; }
    #rd-ask .rd-two > button { min-height: 42px; font-size: 15px; border-radius: 10px; }
    #rd-ask #your-days-link { min-height: 40px; margin: -10px 0; }
    body.fit #rd-ask h3 { line-height: 16px; margin-bottom: 0; gap: 6px; }
    body.fit #rd-ask h3 .rd-serif { font-size: 15px; }
    body.fit #rd-ask .rd-soon { font-size: 7.5px; padding: 0 5px; }
    body.fit #rd-ask .rd-ask-what { margin-top: 1px; font-size: 9.5px; line-height: 1.25; }
    body.fit #rd-ask:not(.hidden) { display: flex; flex-direction: column; }
    body.fit #rd-ask .rd-two { flex: 1 1 auto; max-height: 50px; margin: auto 0; padding-top: 5px; gap: 8px; align-items: center; } /* the box is as tall as the Categories key, so there's room */
    body.fit #rd-ask .rd-two > button { align-self: stretch; min-height: 31px; padding: 2px 6px; font-size: 13px; border-radius: 9px; }
    body.fit #rd-ask .rd-two > span { font-size: 12px; }
    body.fit #rd-ask #your-days-link { margin: -12px 0; }
    /* YOUR DAYS: two rows of two links, the second of each on the right ("View estimated & actual sales" fits on one
       line beside "Report a day" on screens 360 px wide and up) */
    .rd-links { padding-left: 6px; padding-right: 6px; }
    .rd-links > div { display: flex; justify-content: space-between; align-items: flex-start; column-gap: 8px; }
    .rd-links > div > :last-child:not(:first-child) { text-align: right; }
    .rd-blue-link { display: inline-flex; align-items: center; min-height: 40px; margin: -6px 0 -10px; padding: 0; font-size: 14px; font-weight: 700; color: #1d4ed8; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
    #rd-ask.rd-live .rd-soon { display: none; }
    /* The Ask window sits at the top of the screen, so a phone's keyboard can't cover the question box */
    #checkin-modal:has([data-rd-askwin]) > .relative { align-items: flex-start; }
    .rd-ask-title { font-size: 24px; font-weight: 700; color: #064e3b; letter-spacing: .02em; }
    .rd-ask-answer { white-space: pre-line; line-height: 1.5; }
    .rd-faqs { margin-top: 8px; border-top: 1px solid #e7e5e4; }
    .rd-faqs button { display: block; width: 100%; min-height: 46px; padding: 9px 2px; border-bottom: 1px solid #e7e5e4; text-align: left; font-size: 15px; line-height: 1.35; font-weight: 600; color: #065f46; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; cursor: pointer; }
    .rd-faqs button:hover { color: #047857; background: #ecfdf5; }
    .rd-faqs button[data-rd="faq-more"] { text-decoration: none; color: #57534e; font-size: 14px; }`;

  // Set up the header, the tabs and Ask AI (phones trying the new version only), and route the calendar's drawing,
  // sizing and taps through Estimated Sales while its tab is open. app.js's renderCalendar and fitToScreen are page-wide
  // functions, so every caller (month buttons, ‹ ›, swipes, weather, the check-in) gets the versions below.
  function setUpCalendars() {
    const css = document.createElement("style");
    css.textContent = CALENDARS_CSS;
    document.head.appendChild(css);
    document.body.classList.add("rd-on");
    const cal = $("calendar"), upd = $("updated"), row = upd.parentElement, sub = $("subtitle") || row.nextElementSibling;
    const titleRow = $("month-total").parentElement, legend = $("legend").closest("section");
    // The header: the month's name and ‹ › take the place of "Updated …"; the old line above the calendar goes
    const month = document.createElement("div");
    month.id = "rd-month";
    month.append($("month-prev"), $("month-title"), $("month-next"));
    row.classList.add("rd-hrow");
    row.appendChild(month);
    titleRow.classList.add("rd-gone");
    // The tabs
    const tabs = document.createElement("div");
    tabs.id = "rd-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Calendars");
    tabs.innerHTML = `<button type="button" role="tab" id="rd-tab-events" aria-selected="true" aria-controls="calendar">Event Calendar</button><span class="rd-peek" aria-hidden="true"></span><button type="button" role="tab" id="rd-tab-sales" aria-selected="false" aria-controls="calendar">Estimated Sales</button>`;
    cal.before(tabs);
    tabs.addEventListener("click", (e) => { const t = e.target.closest("[role=tab]"); if (t) showTab(t.id === "rd-tab-sales"); });
    if (typeof Radio !== "undefined") Radio.place(); // WWOZ, between the tabs
    // Ask AI, in place of the Categories key under Estimated Sales
    const ask = document.createElement("section");
    ask.id = "rd-ask";
    ask.className = "hidden mt-4 bg-white rounded-xl shadow-sm p-3";
    ask.setAttribute("aria-label", "Ask AI");
    ask.innerHTML = `<div class="rd-ask-top"><h3><span class="rd-serif">Ask AI</span><span class="rd-soon">Coming soon</span></h3></div>
      <p class="rd-ask-what">Ask anything about the market, tourism, sales, or how this app works.</p>${askTwo()}`;
    legend.after(ask);
    const open = (win) => (askOn() ? win() : toast("Ask AI is coming soon. Until then, tap any day for how its estimate was worked out."));
    ask.addEventListener("click", (e) => { const b = e.target.closest("[data-rd]"); if (b) { e.preventDefault(); open(b.dataset.rd === "faqs" ? faqsWindow : () => askWindow()); } });
    document.addEventListener("click", (e) => { if (e.target.closest("[data-ask-claudia]")) { e.preventDefault(); if (typeof Guide !== "undefined" && askOn()) Guide.tap(askHome); else open(askHome); } }); // Claudia: assets/float.js, desk.js; what she says first: guide.js
    const yd = $("your-days-link");
    ui = { row, sub, month, subFull: sub.textContent.replace(/\s+/g, " ").trim(), subShort: "Event-driven crowds near the French Market",
      tabs, tabEvents: $("rd-tab-events"), tabSales: $("rd-tab-sales"), legend, ask, askTop: ask.firstElementChild, linksHome: yd ? yd.parentElement : null };

    const drawEvents = renderCalendar, fitEvents = fitToScreen;
    window.renderCalendar = function () {
      if (sales) return renderSales();
      drawEvents();
      const { y, m } = monthFor(state.offset);
      monthLabel(y, m);
    };
    window.fitToScreen = function () {
      if (sales) return fitSales();
      fitHeader();
      fitEvents();
      if (document.body.classList.contains("fit")) {
        const grow = Number(document.documentElement.style.getPropertyValue("--page-grow")) || 1;
        fitSeen.set(fitKey(), { grow, bottom: legend.getBoundingClientRect().height });
        lastGrow.set(screenKey(), grow);
      }
    };
    // Taps on Estimated Sales open its own window (before app.js's day details see them); choosing a day to report
    // works as on the Event Calendar
    cal.addEventListener("click", (e) => {
      if (!sales || state.pick) return;
      const cell = e.target.closest("[data-date]");
      if (!cell) return;
      e.stopPropagation();
      if (e.target.closest("[data-rs-report]")) return Checkin.reportFromDetails(cell.dataset.date);
      salesDayWindow(cell.dataset.date);
    }, true);
    askSection();
    // If the month was drawn before this file ran, label it and size the page again with the tabs in place
    const { y, m } = monthFor(state.offset);
    monthLabel(y, m);
    if (cal.querySelector(".day-cell")) fitToScreen();
  }

  // ---------------------------------------------------------------- the tutorial's new steps (Adam, 2026-12-01)
  // After the Event Calendar's day details and one of its events (tour.js): the pointer taps the Estimated Sales tab,
  // with a line on what that calendar shows, then taps a day there and its window opens, then its "Report sales for
  // this day" and the answers show. It ends back on this month's Event Calendar. Everyone sees it once: new visitors on their first visit, everyone else at the start of their next one.
  // fm:tourCalendarsSeen keeps when, and on which visit (start() counts the visits after it).
  const TOUR_KEY = KEY.tour;
  const tourSeen = () => !!ls.get(TOUR_KEY);
  const tourVisit = () => { const v = ls.get(TOUR_KEY); return v && typeof v === "object" && Number.isFinite(v.visit) ? v.visit : 0; };
  const TT = { read: 3200, slide: 900, settle: 500, glide: 1800, tap: 800, look: 2400, details: 5500, window: 3000, answers: 5000, still: 5500 };
  let tourWindow = false;
  // The day the tutorial opens on Estimated Sales: one whose window has "Report sales for this day", for the pointer
  // to tap (Adam, 2026-12-01, 7:21 AM): today once it can be reported (from 4 PM), otherwise the latest earlier day
  // not yet reported (or, if every one is, the latest), two weeks back at most. Days of this month come first, so
  // only on the 1st of a month before 4 PM does it reach back into last month.
  function tourDay() {
    const answers = ls.get(C.K.answers, {}) || {}, month = C.todayKey().slice(0, 7), here = [], before = [];
    for (let i = 0; i <= 14; i++) {
      const d = parseDate(C.todayKey());
      d.setDate(d.getDate() - i);
      const k = toKey(d);
      if (canReport(k)) (k.slice(0, 7) === month ? here : before).push(k);
    }
    const pick = (ks) => ks.find((k) => !answers[k]) || ks[0];
    return pick(here) || pick(before) || null;
  }
  // The pointer moves up to "Report sales for this day" (or "Change my report") and the answers show for a few
  // seconds, so vendors see how general a report is (Adam, 2026-12-01, 7:21 AM). Nothing is sent: the window closes
  // when the tutorial ends. The caption steps aside so every answer shows.
  async function reportStep(signal, day, still) {
    const btn = C.box().querySelector('[data-rd="day-report"]');
    if (!btn) { await Tour.sleep(still ? TT.still / 2 : TT.details - TT.window, signal); return Tour.told(signal); }
    if (!still) {
      await Tour.pointTo(btn, signal, { settle: 400, glide: TT.glide, tap: TT.tap });
      Tour.clearLayer();
    }
    await Tour.told(signal);
    Tour.hideCaption();
    Checkin.reportFromDetails(day);
    unfocus();
    // The tutorial's line on that screen, under its question, in the captions' green (Adam, 2026-12-01, 8:27 AM)
    const h = C.box().querySelector("h2");
    if (h) h.insertAdjacentHTML("afterend", `<p data-tour-note class="mt-2 rounded-xl bg-emerald-900 px-3 py-2 text-base font-semibold leading-snug text-white" style="overflow:hidden">${TOUR_NOTE}</p>`); // hidden: beside Claudia, not under her
    if (typeof Guide !== "undefined") { Guide.intro.report(); Guide.intro.line("intro-report"); }
    await Tour.sleep(still ? TT.still : TT.answers, signal);
    await Tour.told(signal);
  }
  const TOUR_NOTE = "No dollar amounts or names, just how the day went.";
  // A window opened by the tutorial focuses its first button, which then shows a ring (no finger really tapped), so
  // the first answer could look already chosen: the tutorial takes the focus off
  const unfocus = () => { const el = document.activeElement; if (el && el !== document.body && el.blur) el.blur(); };
  function tourSteps() {
    Tour.extend({
      before: ({ replay }) => { if (!replay) ls.set(TOUR_KEY, { at: new Date().toISOString(), visit: visitNumber() }); loadForSales(); },
      after: async (signal, { key }) => {
        const word = Tour.isTouch() ? "Tap" : "Click";
        const about = `${word} Estimated Sales to see your own estimate for every day: how your sales may compare with your average for that day of the week.`;
        const days = `${word} any day there to see how its estimate was worked out, and to report how your day went.`;
        const day = tourDay() || key;
        const daySel = day && `#calendar [data-date="${day}"]`;
        // On the 1st of a month before 4 PM the day is yesterday, in last month: the calendar goes back a month for it
        const toMonth = async () => {
          if (!day || day.slice(0, 7) === C.todayKey().slice(0, 7) || state.offset === -1) return;
          await showMonth(-1);
          for (let i = 0; i < 20 && !document.querySelector(daySel); i++) await Tour.sleep(150, signal);
        };
        if (Tour.reducedMotion()) {
          Tour.showCaption(about, { center: true, line: "intro-sales", at: "#rd-tab-sales" }); showTab(true);
          await Tour.sleep(TT.still, signal);
          await Tour.told(signal);
          await toMonth();
          if (!daySel || !document.querySelector(daySel)) return;
          salesDayWindow(day); tourWindow = true; unfocus();
          Tour.showCaption(days, { line: "intro-sales-day" });
          await Tour.sleep(TT.still / 2, signal);
          await reportStep(signal, day, true);
          return;
        }
        Tour.showCaption(about, { center: true, line: "intro-sales", at: "#rd-tab-sales" });
        await Tour.sleep(TT.read, signal);
        Tour.moveCaptionDown(TT.slide);
        await Tour.pointTo("#rd-tab-sales", signal, { settle: TT.settle, glide: TT.glide, tap: TT.tap });
        Tour.clearLayer();
        showTab(true);
        for (let i = 0; i < 20 && !salesReady; i++) await Tour.sleep(200, signal); // the estimates, about 4 seconds at most
        await Tour.sleep(TT.look, signal);
        await Tour.told(signal);
        await toMonth();
        if (!daySel || !document.querySelector(daySel)) return;
        Tour.showCaption(days, { center: true, line: "intro-sales-day", at: daySel });
        await Tour.sleep(TT.read, signal);
        Tour.moveCaptionDown(TT.slide);
        await Tour.pointTo(daySel, signal, { settle: TT.settle, glide: TT.glide, tap: TT.tap });
        Tour.clearLayer();
        salesDayWindow(day);
        tourWindow = true;
        unfocus();
        await Tour.sleep(TT.window, signal);
        await reportStep(signal, day, false);
      },
      onEnd: () => {
        if (tourWindow) { tourWindow = false; C.closeWindow(); }
        showTab(false);
        if (state.offset !== 0) showMonth(0);
      },
    });
  }

  // ---------------------------------------------------------------- Ask AI (Adam, 2026-11-30, 5:01 and 5:29 PM)
  // One question a day per vendor, counted by the Google script, which asks Claude through Anthropic's API with Adam's
  // key (in the script's settings). The question goes with the vendor's next two weeks as this phone sees them, their
  // estimates to the end of next month, the events to then (with venues and sizes), and their sales details and report
  // patterns, all anonymous, so the answer can be about their own days. Claude has no internet access. What it's told
  // about the app and the market is ask/briefing.md. Answers are kept on the phone (fm:asks, the last 30).

  const ASK_MAX = 300;
  const askOn = () => !!REDESIGN.ask && codesOn();
  const asksHere = () => { const a = ls.get(KEY.asks, []); return Array.isArray(a) ? a : []; };
  const askedToday = () => asksHere().find((x) => x.day === C.todayKey()) || null;
  function saveAsk(day, q, a) {
    const list = asksHere().filter((x) => x.day !== day);
    list.push({ day, q, a, at: new Date().toISOString() });
    ls.set(KEY.asks, list.slice(-30));
    askSection();
  }
  // The two ways to ask, in the box under Estimated Sales and in the window (Adam, 2026-12-28, 3:31 PM: "a "See FAQ's" button,
  // then the word "or", then a button that says something like "Ask My Own (one per day)""; the box to type in comes after that)
  const askTwo = () => `<p class="rd-two"><button type="button" data-rd="faqs">See FAQ's</button><span>or</span><button type="button" data-rd="ask-own">${askedToday() ? "See My Answer <small>(next one tomorrow)</small>" : "Ask My Own <small>(one per day)</small>"}</button></p>`; // a <p>: phones move a box's last <div> up beside its heading
  function askSection() {
    if (!ui || !askOn()) return;
    ui.ask.classList.add("rd-live");
    ui.ask.querySelector(".rd-two").outerHTML = askTwo();
  }

  // What goes with the question: plain lines, worked out here from the calendar, the weather and the vendor's details
  const DAY3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const groupList = (order, group) => (Array.isArray(order) ? order : Object.keys(GROUPS[group].items)).map((g) => GROUP_WORDS[g] || g).join(", ") + (Array.isArray(order) ? "" : " (about equally)");
  const count = (v) => near(v).replace(/^about /, "");
  async function askContext(q = "") {
    await Promise.race([Promise.allSettled([loadForSales(), loadEveryMonth()]), new Promise((r) => setTimeout(r, 9000))]);
    const m = model(), d = m.d, b = d.bands, now = new Date();
    // Weeks as on the calendar, Sunday to Saturday, so "next week" can't be misread (2026-11-30: Ask AI's first answer
    // took this week's Thursday for next week's)
    const wkStart = (k) => { const x = parseDate(k); x.setDate(x.getDate() - x.getDay()); return x; };
    const span = (x) => { const y = new Date(x); y.setDate(y.getDate() + 6); return `${DAY3[0]} ${MONTHS_SHORT[x.getMonth()]} ${x.getDate()} – ${DAY3[6]} ${MONTHS_SHORT[y.getMonth()]} ${y.getDate()}`; };
    const thisWeek = wkStart(C.todayKey()), nextWeek = new Date(thisWeek); nextWeek.setDate(nextWeek.getDate() + 7);
    const weekOf = (k) => { const n = Math.round((wkStart(k) - thisWeek) / 6048e5); return n === 0 ? "this week" : n === 1 ? "next week" : n === 2 ? "the week after next" : ""; };
    const L = [`Now: ${C.fmtLong(C.todayKey())}, ${now.getFullYear()}, ${now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} in New Orleans.`,
      `Weeks run Sunday to Saturday, as on the calendar: this week is ${span(thisWeek)}; next week is ${span(nextWeek)}.`];
    L.push(`Sales details (${Object.keys(d.given).length ? "the vendor's own" : "typical ones; the vendor hasn't given theirs"}):`);
    L.push(`- Very busy: more than ${b.busy}% above their average; normal: within ${b.normal}%; very slow: more than ${b.slow}% below.`);
    L.push(`- Their week, with Saturday = 100: ${d.week.map((v, i) => `${DAY3[i]} ${v}`).join(", ")}.`);
    const off = C.WEEKDAY.filter((_, i) => d.off[i]);
    if (off.length) L.push(`- Rarely or never works on: ${off.map((w) => `${w}s`).join(", ")}.`);
    L.push(`- Who buys from them, most first: ${groupList(d.buyers.gender, "gender")}; ${groupList(d.buyers.reach, "reach")}; ${groupList(d.buyers.age, "age")}.`);
    const n = m.reports.length;
    L.push(n ? `Reports: ${n} rated day${n === 1 ? "" : "s"} since ${C.fmtLong(C.ratedDays().map((a) => a.date).sort()[0])}; they count for about ${Math.round(m.w * 100)}% of the estimates.` : "Reports: none yet.");
    const rep = reportLines(m);
    if (!rep.wait && (rep.kindList.length || rep.lines.length)) {
      L.push("What their reports show (compared with their average for that weekday):");
      [...rep.kindList, ...(rep.kindNote ? [rep.kindNote] : []), ...rep.lines].forEach((x) => L.push(`- ${x}`));
    }
    const topic = askTopic(q);
    L.push(...monthTotals(m));
    // A sales index puts every weekday on one scale (their average Saturday = 100), so days of different weekdays can be
    // compared for gross sales: the weekday's share of their week × the day's estimate (2026-11-30, 8:06 PM)
    const index = (e) => Math.round((d.week[e.wd] || 0) * e.rel);
    L.push("Sales index: estimated sales for a day on one scale for every weekday, where their average Saturday = 100 (their week's figure for that weekday × the day's estimate). Use it to compare days of different weekdays.");
    L.push("Their next 14 days (est. = estimated sales compared with their average for that weekday in that month; market visitors against a usual day of that weekday in that month, and with the weather where the forecast moves them, as the Event Calendar shows them; the biggest kinds of crowds; hotels = about how full downtown hotels are; downtown = about how many visitors are downtown that day, events included; weather in market hours):");
    const ans = answersHere(), next14 = twoWeeks(m);
    for (const e of next14) {
      const dd = parseDate(e.key), head = `${DAY3[e.wd]} ${MONTHS_SHORT[dd.getMonth()]} ${dd.getDate()} (${e.key === C.todayKey() ? "today, " : ""}${weekOf(e.key)})`;
      if (e.missing) { L.push(`- ${head}: no calendar for this day yet.`); continue; }
      const x = e.x, t = m.typFor(x).total;
      const wt = weatherTotal(x), moved = wt !== null && Math.abs(wt / x.total - 1) >= 0.02;
      const parts = [`est. ${pctText(e.pct)}`, `sales index ${index(e)}`, `${near(x.total)} market visitors in usual weather${t ? ` (a usual ${C.WEEKDAY[x.wd]} in ${MONTHS_LONG[dd.getMonth()]}: ${near(t)})` : ""}${moved ? `, ${near(wt)} with the weather forecast` : ""}`];
      const crowds = x.cats.filter(([, v]) => v >= 100).slice(0, 3); // the three biggest kinds, 100 market visitors or more
      if (crowds.length) parts.push(`crowds: ${crowds.map(([c, v]) => `${c} ${count(v)}`).join(", ")}`);
      parts.push(townText(x));
      parts.push(e.wx ? `weather: ${weatherText(e.wx)}` : "weather: no forecast");
      if (e.labels && e.labels.size) parts.push(`also: ${[...e.labels].map(labelName).join(", ")}`);
      const a = ans[e.key];
      if (a) parts.push(a.answer === "didn't work" ? "they reported not working" : `they reported ${bandWords(a.answer).l}`);
      L.push(`- ${head}: ${parts.join("; ")}.`);
    }
    // Further ahead, to the end of next month: the estimates on the Estimated Sales calendar (no forecast yet)
    const [thisMonth, nextMonth] = months(), monthName = (mk) => MONTHS_LONG[Number(mk.slice(5)) - 1];
    const lastKey = nextMonth + "-" + String(new Date(Number(nextMonth.slice(0, 4)), Number(nextMonth.slice(5)), 0).getDate()).padStart(2, "0");
    const later = [];
    for (let i = 14; ; i++) {
      const key = C.keyOffset(i);
      if (key > lastKey) break;
      const x = m.byKey[key];
      if (!x || !x.market) continue;
      const e = estimate(m, x), dd = parseDate(key);
      later.push(`- ${DAY3[e.wd]} ${MONTHS_SHORT[dd.getMonth()]} ${dd.getDate()}: est. ${pctText(e.pct)}, sales index ${index(e)}, ${near(x.total)} market visitors, ${townText(x)}.`);
    }
    if (later.length) { L.push(`Further ahead, to the end of ${monthName(nextMonth)} (no forecast yet, so weather isn't counted):`); L.push(...later); }
    L.push(...pastDays(m, topic, index));
    // The events from today to the end of next month, with each act's venue and size, from the listings' own notes
    L.push(`Events from today to the end of ${monthName(nextMonth)} (${EVENTS_NOTE}):`);
    for (const mk of [thisMonth, nextMonth]) {
      if (!monthDays(mk)) { L.push(`- ${monthName(mk)}: its calendar isn't published yet, so its events aren't known to the app.`); continue; }
      L.push(...eventLines(mk, C.todayKey(), lastKey));
    }
    // What was on in the past: on each month's two busiest days, and on the days the question is about
    if (topic.tops) {
      const covered = (k) => topic.events.some(([from, to]) => k >= from && k <= to), today = C.todayKey();
      const best = calendarMonths().flatMap((mk) => Object.keys(monthDays(mk) || {}).filter((k) => k < today).map((k) => shownDay(monthDays(mk)[k])).sort((a, b) => b.total - a.total).slice(0, 2)).map((d) => d.x.key).filter((k) => !covered(k)).sort();
      const lines = best.flatMap((k) => eventLines(k.slice(0, 7), k, k));
      if (lines.length) L.push(`Past events, on each month's two busiest days (${EVENTS_NOTE}):`, ...lines);
    }
    for (const [from, to, what] of topic.events) {
      const lines = calendarMonths().filter((mk) => mk >= from.slice(0, 7) && mk <= to.slice(0, 7)).flatMap((mk) => eventLines(mk, from, to));
      if (lines.length) L.push(`Past events, ${what} (${EVENTS_NOTE}):`, ...lines);
    }
    const out = L.join("\n"); // the script takes up to 60,000 characters; cut at a line if it's ever longer
    return out.length <= ASK_CONTEXT ? out : out.slice(0, out.lastIndexOf("\n", ASK_CONTEXT));
  }
  const ASK_CONTEXT = 59000;

  // ---- the calendar's past, for Ask AI (Adam, 2026-12-26, 9:19 PM: "can we fix it so that the AI has access to past
  // metrics?"). Every month's totals, added up here: left to add days itself, the AI gave 170,000 for a month of 191,000.
  // Then a line for each past day: the last two weeks always, five when the question looks back, and every past month it's
  // about. And what was on, for up to two of those months, or for the last two weeks when it's about "yesterday" or "last
  // weekend". (The question decides, so most questions cost about what they did.)
  const EVENTS_NOTE = "each kind of crowd with its market visitors that day, then its largest parts: what, @ where, about how many attending; everyday visitors left out";
  const calendarMonths = () => { const out = []; for (let k = minOffset(); k <= maxOffset(); k++) { const { y, m } = monthFor(k); out.push(monthKey(y, m)); } return out; };
  const monthLong = (mk) => `${MONTHS_LONG[Number(mk.slice(5)) - 1]} ${mk.slice(0, 4)}`;
  let everyMonth = null;
  function loadEveryMonth() { // also started when the question window opens, so the answer doesn't wait for it
    everyMonth ||= (async () => {
      const list = calendarMonths();
      const got = await Promise.allSettled(list.map((mk) => { const [y, m] = mk.split("-").map(Number); return loadMonth(y, m - 1); }));
      if (typeof Weather !== "undefined" && Weather.keepMonths) await Weather.keepMonths(list.filter((mk) => mk <= C.todayKey().slice(0, 7)));
      if (got.some((r) => r.status !== "fulfilled" || !r.value.ok)) everyMonth = null; // no signal: try again with the next question
    })().catch(() => { everyMonth = null; });
    return everyMonth;
  }
  // A day as the Event Calendar shows it: market visitors with the weather, in all and by kind (app.js, withWeather)
  function shownDay(x) {
    const vw = visitorWeather(x.key, x.items), cats = {}, each = []; // each: every listing's, in the order of x.items
    let total = 0;
    x.items.forEach((it, i) => {
      const f = vw && Math.abs(vw.factors[i] - 1) >= 0.005 ? vw.factors[i] : 1, v = f === 1 ? it.v : Math.max(1, Math.round(it.v * f)), k = it.ev._cat ? it.ev._cat.name : it.ev.category;
      total += v;
      each.push(v);
      cats[k] = (cats[k] || 0) + v;
    });
    return { x, total, each, cats: Object.entries(cats).sort((a, b) => b[1] - a[1]) };
  }
  const hotelsOn = (key) => { const r = cache.get(key.slice(0, 7)), v = r && r.ok && r.json.hotelOccupancy ? r.json.hotelOccupancy[key] : null; return typeof v === "number" ? v : null; };
  const round1 = (v) => (Math.round(v / 100) * 100).toLocaleString("en-US");
  const townText = (x) => { const h = hotelsOn(x.key); return `${h === null ? "" : `hotels ${h}%, `}${round1(x.downtown)} downtown`; };
  // Which past months and days a question is about
  const HOLIDAY_MONTHS = { 1: /new year'?s day|sugar bowl|king'?s day|twelfth night|\bmlk\b/, 2: /valentine|mardi gras|carnival|super bowl/, 3: /st\.? ?patrick|st\.? ?joseph/, 4: /easter|french quarter fest/, 5: /jazz ?fest|mother'?s day|memorial day/, 6: /father'?s day|juneteenth/, 7: /essence|fourth of july|july 4|independence day/, 9: /labor day|decadence/, 10: /halloween/, 11: /thanksgiving|black friday|bayou classic|veterans day/, 12: /christmas|hanukkah|new year'?s eve/ };
  function askTopic(q) {
    const t = String(q || "").toLowerCase(), now = C.todayKey().slice(0, 7), past = calendarMonths().filter((mk) => mk <= now), named = new Set();
    MONTHS_LONG.forEach((name, i) => {
      const short = MONTHS_SHORT[i].toLowerCase(), mk = past.filter((k) => Number(k.slice(5)) === i + 1).pop();
      if (mk && (new RegExp(`\\b(${name.toLowerCase()}|${short}t?)\\b`).test(t) || (HOLIDAY_MONTHS[i + 1] && HOLIDAY_MONTHS[i + 1].test(t)))) named.add(mk);
    });
    if (/\b(last|previous|past|prior) month\b/.test(t) && past.length > 1) named.add(past[past.length - 2]);
    const every = /\b(each|every|all|per)\b[^.?!]{0,24}\bmonths?\b|\bmonthly\b|\bmonths\b|\bmonth (by|over|to) month\b|\bhistor|\bso far\b|\bsince\b|\btrends?\b|\bever\b|\ball[- ]time\b|\bseasons?\b|\bthis year\b|\bthe year\b|\b(fall|autumn)\b/.test(t);
    const justNow = /\byesterday\b|\blast (week|weekend|night|(sun|mon|tues?|wed|wednes|thu|thurs|fri|sat|satur)(day)?)\b|\bago\b|\brecent|\bearlier this (week|month)\b/.test(t);
    const lately = justNow || /\bearlier\b|\bpast\b|\bprevious\b|\b(was|were|did|went|happened)\b/.test(t);
    const months = every ? past : [...named].sort(), events = [...named].sort().slice(-2).map((mk) => [`${mk}-01`, mk === now ? C.keyOffset(-1) : `${mk}-31`, `${monthLong(mk)}${mk === now ? " so far" : ""}`]);
    if ((justNow || (lately && !every && !named.size)) && !events.some(([, to]) => to >= C.keyOffset(-1))) events.push([C.keyOffset(-14), C.keyOffset(-1), "the last two weeks"]);
    const tops = every || /\b(busiest|biggest|best|top|record|peak|highest|most|slowest|quietest)\b/.test(t); // what was on, on each month's busiest days
    return { months, tops: tops && (every || lately || named.size > 0), back: lately ? 35 : 14, events: events.filter(([from, to]) => from <= to) };
  }
  // Each month in one line. September and October 2026 were put together before locals and day-trippers had a listing of
  // their own, so their totals can't be compared with later months' (the estimates allow for that: model, typFor)
  function monthTotals(m) {
    const today = C.todayKey(), now = today.slice(0, 7), ans = answersHere(), L = [];
    L.push("Every month on the calendar, already added up by the app from each day's market visitors as the Event Calendar shows them (past days and the next two weeks with the weather counted). For a month's total, average or busiest days, use these figures as they are; never add days up yourself:");
    for (const mk of calendarMonths()) {
      const days = monthDays(mk);
      if (!days) { L.push(`- ${monthLong(mk)}: ${mk > now ? "its calendar isn't published yet" : "its days couldn't be loaded just now"}.`); continue; }
      const list = Object.keys(days).sort().map((k) => shownDay(days[k])), sum = (a) => a.reduce((t, d) => t + d.total, 0), total = sum(list), kinds = {};
      for (const d of list) for (const [k, v] of d.cats) kinds[k] = (kinds[k] || 0) + v;
      const say = (d) => { const dd = parseDate(d.x.key); return `${DAY3[dd.getDay()]} ${MONTHS_SHORT[dd.getMonth()]} ${dd.getDate()} (${round1(d.total)})`; };
      const top = [...list].sort((a, b) => b.total - a.total), byDay = DAY3.map((n, i) => { const ds = list.filter((d) => parseDate(d.x.key).getDay() === i); return ds.length ? `${n} ${round1(sum(ds) / ds.length)} (${ds.length} days, ${round1(sum(ds))} in all)` : null; }).filter(Boolean);
      const ends = list.filter((d) => parseDate(d.x.key).getDay() % 6 === 0);
      const gone = list.filter((d) => d.x.key < today), hotels = list.map((d) => hotelsOn(d.x.key)).filter((v) => v !== null);
      const rep = Object.entries(ans).filter(([k]) => k.startsWith(mk)).map(([, a]) => REPORTED[a.answer] || a.answer), counts = [...new Set(rep)].map((w) => `${w} ${rep.filter((r) => r === w).length}`);
      L.push(`- ${monthLong(mk)}${mk > now ? " (a coming month)" : ""}: about ${round1(total)} market visitors in all, about ${round1(total / list.length)} a day${mk === now && gone.length && gone.length < list.length ? ` (before today: about ${round1(sum(gone))}; today and the days still to come: about ${round1(total - sum(gone))})` : ""}. Busiest: ${top.slice(0, 3).map(say).join(", ")}. Quietest: ${say(top[top.length - 1])}. By kind of crowd: ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${round1(v)}`).join(", ")}. An average day of each weekday: ${byDay.join(", ")}. Weekends (Saturdays and Sundays): about ${round1(sum(ends))} over ${ends.length} days, ${Math.round((sum(ends) / total) * 100)}% of the month; the other days: about ${round1(total - sum(ends))} over ${list.length - ends.length}.${hotels.length ? ` Downtown hotels about ${Math.round(hotels.reduce((a, b) => a + b, 0) / hotels.length)}% full on average.` : ""}${rep.length ? ` The vendor's reports: ${counts.join(", ")}.` : ""}`);
    }
    if (calendarMonths().some((mk) => mk <= "2026-10")) L.push("Compare with care: the calendar began counting locals and day-trippers in November 2026. September's and October's totals leave most of them out, so they read lower than they would now. September can be compared with October, and November with the months after it; part of the rise from October to November is only this change in counting, so say so if a question touches it.");
    // Recent weeks and weekends, added up too
    const dayTotal = (k) => { const d = monthDays(k.slice(0, 7)), x = d && d[k]; return x ? shownDay(x).total : null; }, add = (keys) => { const v = keys.map(dayTotal); return v.includes(null) ? null : v.reduce((a, b) => a + b, 0); };
    const wd = parseDate(today).getDay(), dates = (a, b) => { const x = parseDate(a), y = parseDate(b); return `${MONTHS_SHORT[x.getMonth()]} ${x.getDate()}–${x.getMonth() === y.getMonth() ? "" : `${MONTHS_SHORT[y.getMonth()]} `}${y.getDate()}`; }, weeks = [], weekends = [];
    for (let w = 1; w <= 5; w++) {
      const sun = -wd - 7 * w, week = Array.from({ length: 7 }, (_, i) => C.keyOffset(sun + i)), t = add(week);
      if (t !== null) weeks.push(`${dates(week[0], week[6])}: ${round1(t)}`);
      const sat = (wd === 0 ? 0 : -wd) - 1 - 7 * (w - 1) - (wd === 0 ? 7 : 0), end = [C.keyOffset(sat), C.keyOffset(sat + 1)], e = add(end);
      if (e !== null) weekends.push(`${dates(end[0], end[1])}: ${round1(e)}`);
    }
    const week0 = Array.from({ length: 7 }, (_, i) => C.keyOffset(i - wd)), end0 = wd === 0 ? [C.keyOffset(-1), C.keyOffset(0)] : [C.keyOffset(6 - wd), C.keyOffset(7 - wd)], end1 = wd === 0 ? [C.keyOffset(6), C.keyOffset(7)] : [C.keyOffset(13 - wd), C.keyOffset(14 - wd)];
    const coming = [["this weekend", end0], ["next weekend", end1]].map(([n, k]) => { const t = add(k); return t === null ? null : `${n}, ${dates(k[0], k[1])}: ${round1(t)}`; }).filter(Boolean), now7 = add(week0);
    if (weekends.length || coming.length) L.push(`Weekends, Saturday and Sunday together: ${coming.join("; ")}${coming.length && weekends.length ? ". " : ""}${weekends.length ? `Past ones, latest first ("last weekend" is the first): ${weekends.join("; ")}` : ""}.`);
    if (weeks.length || now7 !== null) L.push(`Whole weeks, Sunday to Saturday: ${now7 === null ? "" : `this week, ${dates(week0[0], week0[6])}, the days still to come included: ${round1(now7)}. `}${weeks.length ? `Past ones, latest first ("last week" is the first): ${weeks.join("; ")}.` : ""}`);
    return L;
  }
  const REPORTED = { 1: "very busy", 2: "somewhat busy", 3: "normal", 4: "somewhat slow", 5: "very slow", "didn't work": "not worked" };
  const wxShort = (wx) => (wx ? `${wx.wetHours.length ? `${HARD[hardness(wx.worst)]} ${wx.wetHours.length} of 7 hours` : "dry"}, high ${Math.round(wx.w.hi)}°F${wx.conds.includes("hot") ? ", very hot" : wx.conds.some((c) => /cold/i.test(c)) ? ", cold" : ""}` : "not known");
  function pastDays(m, topic, index) {
    const today = C.todayKey(), from = C.keyOffset(-topic.back), ans = answersHere(), L = [], left = [];
    const keys = calendarMonths().filter((mk) => mk <= today.slice(0, 7)).flatMap((mk) => { const d = monthDays(mk), use = topic.months.includes(mk) || `${mk}-31` >= from; if (!use) left.push(monthLong(mk)); return d && use ? Object.keys(d).sort() : []; }).filter((k) => k < today && (k >= from || topic.months.includes(k.slice(0, 7))));
    if (!keys.length) return L;
    L.push(`Past days, one a line: the day | market visitors, as the Event Calendar shows them | its biggest kinds of crowds | downtown hotels, how full | visitors downtown | weather in market hours | est. sales, compared with their average for that weekday that month | sales index | what the vendor reported, if they did.${left.length ? ` (The days of ${left.join(", ")} come along when a question names the month.)` : ""}`);
    let mk = "";
    for (const k of keys) {
      const x = monthDays(k.slice(0, 7))[k], d = shownDay(x), e = x.market ? estimate(m, m.byKey[k] || x) : null, dd = parseDate(k), a = ans[k], h = hotelsOn(k);
      if (mk !== k.slice(0, 7)) { mk = k.slice(0, 7); L.push(`${monthLong(mk)}:`); }
      L.push(`${DAY3[dd.getDay()]} ${MONTHS_SHORT[dd.getMonth()]} ${dd.getDate()} | ${round1(d.total)} | ${d.cats.filter(([, v]) => v >= 100).slice(0, 3).map(([c, v]) => `${c} ${round1(v)}`).join(", ")} | ${h === null ? "?" : `${h}%`} | ${round1(x.downtown)} | ${wxShort(e && e.wx)} | ${e ? pctText(e.pct) : "?"} | ${e ? index(e) : "?"}${a ? ` | ${REPORTED[a.answer] || a.answer}` : ""}`);
    }
    return L;
  }
  // What's on, day by day: each kind of crowd with its largest parts, from the listings' own notes
  function eventLines(mk, from, to) {
    const days = monthDays(mk) || {}, L = [];
    for (const key of Object.keys(days).sort()) {
      if (key < from || key > to) continue;
      const kinds = {};
      for (const it of days[key].items) {
        const ev = it.ev;
        if (ev.listingType === "visitors" || ev.category === "Miscellaneous") continue;
        const k = (kinds[ev.category || "Other"] ||= { v: 0, acts: [], titles: [] });
        k.v += it.v;
        const acts = actsOf(ev).filter((a) => a.n >= 1000);
        if (acts.length) k.acts.push(...acts);
        else if (it.v >= 100 || (ev.totalAttendance || 0) >= 1000) k.titles.push(String(ev.title || "").replace(/^[^:]{0,30}:\s*/, "").slice(0, 70));
      }
      const list = Object.entries(kinds).filter(([, k]) => k.acts.length || k.titles.length).sort((a, b) => b[1].v - a[1].v).map(([c, k]) => {
        const what = [...k.acts.sort((a, b) => b.n - a.n).slice(0, 4).map((a) => `${a.name.slice(0, 60)}${a.venue ? ` @ ${a.venue.slice(0, 40)}` : ""} ~${(a.n >= 1000 ? Math.round(a.n / 100) * 100 : a.n).toLocaleString("en-US")}`), ...k.titles.slice(0, 2)];
        return `${c} (${count(k.v)} market visitors): ${what.join("; ")}`;
      });
      if (list.length) { const dd = parseDate(key); L.push(`- ${DAY3[dd.getDay()]} ${MONTHS_SHORT[dd.getMonth()]} ${dd.getDate()}: ${list.join(" | ")}`); }
    }
    return L;
  }
  // The parts of a listing, from its notes ("• Billy Strings (arena) (Smoothie King Center): about 17,221 …")
  function actsOf(ev) {
    const out = [];
    for (const seg of String(ev.notes || "").split("•").slice(1)) {
      const m = seg.trim().match(/^(.*?):\s*about ([\d,]+)/);
      if (!m) continue;
      const v = m[1].match(/^(.*\S)\s*\(([^()]*)\)\s*$/);
      out.push({ name: (v ? v[1] : m[1]).trim(), venue: v ? v[2].trim() : "", n: Number(m[2].replace(/,/g, "")) });
    }
    return out;
  }

  // ---- figures for the FAQ's (assets/faq.js puts them into words; Adam, 2026-12-28, 3:31 PM): each day as the two calendars
  // show it. visitors: with the weather; dry: in the month's usual weather; usual: an ordinary day of that weekday that month;
  // index: its sales on one scale for every weekday
  const figuresReady = () => Promise.race([Promise.allSettled([loadForSales(), loadEveryMonth()]), new Promise((r) => setTimeout(r, 9000))]);
  function figures() {
    const m = model(), d = m.d, held = new Map(), ans = answersHere();
    const day = (key) => {
      if (held.has(key)) return held.get(key);
      const days = monthDays(key.slice(0, 7)), x = days && days[key], wd = parseDate(key).getDay();
      let out = { key, wd, known: false };
      if (x && x.market) {
        const s = shownDay(x), e = estimate(m, m.byKey[key] || x), a = ans[key];
        out = { key, wd, known: true, visitors: s.total, dry: x.total, usual: m.typFor(x).total, kinds: s.cats, items: x.items.map((it, i) => ({ ...it, n: s.each[i] })), pct: e.pct, index: (d.week[wd] || 0) * e.rel, off: !!d.off[wd],
          labels: [...e.labels], weather: e.wx ? { text: weatherText(e.wx), wet: e.wx.wetHours.length, before: !!e.fc && !e.wx.wetHours.length && e.fc.wetHours.length > 0 } : null, // before: it stayed dry, after a forecast of rain
          why: { crowd: e.crowd, fit: e.fit, weather: e.wf, reports: e.rep, group: (fitLine(m, x, e).match(/\(((?:more|fewer) .+?) than usual\)/) || [])[1] || "" }, reported: a && (a.answer === "didn't work" ? a.answer : REPORTED[a.answer] || "") };
      }
      held.set(key, out);
      return out;
    };
    // Who buys from this vendor: their own rankings (or the usual ones), and what their reports say about each kind of crowd
    // (days: how many days' worth of it they've reported; pct: how much better or worse than the crowds suggested) and about
    // the groups that buy more than they were ranked. For the crowds Claudia points out (assets/crowds.js)
    const top = (o) => (Array.isArray(o) ? o[0] : ""), vendor = { own: !!d.given.buyers, first: { gender: top(d.buyers.gender), reach: top(d.buyers.reach), age: top(d.buyers.age) },
      kinds: Object.fromEntries(Object.keys(m.sums).map((k) => [k, { days: m.kindDays(k), pct: Math.round((Math.exp(m.kindLog(k)) - 1) * 100) }])), more: m.clearNudges.filter((g) => m.nudges[g] > 0) };
    return { day, vendor, mix: profileFor, acts: actsOf, own: Object.keys(d.given).length > 0, reports: m.reports.length, months: calendarMonths().map((mk) => ({ mk, days: monthDays(mk) ? Object.keys(monthDays(mk)).sort() : null })) };
  }

  // The window: at the top of the screen (so the keyboard doesn't cover the box), today's answer once it's asked. Claudia
  // stands in it: beside the title while the vendor types, then with the answer, which she can read aloud
  // (assets/ask-claudia.js; Adam, 2026-12-26, 7:37 PM)
  const askHead = `<h2 class="pr-10"><span class="rd-serif rd-ask-title">Ask AI</span></h2>`;
  const her = () => (typeof AskClaudia !== "undefined" ? AskClaudia : { stand() {}, tapped() {}, thinking() {} }); // its file loads after this one
  const askNote = `<p class="mt-3 text-xs text-stone-500">Answers are written by Claude, an AI made by Anthropic, using what this calendar knows about your days and the events, past and coming (sent anonymously with your question). It can't search the internet, and answers can be wrong. Please don't include names or contact details.</p>`;
  // Her credits stay with her: the README of namebracelets/claudia
  const askCredits = `<details class="mt-1"><summary class="min-h-10 inline-flex items-center text-sm font-semibold text-emerald-800 underline cursor-pointer">About Claudia</summary><p class="text-xs text-stone-500">Claudia is an open character by anabology (claudia.gallery). This is fan work, not affiliated with Anthropic. She reads Claude's answers with a voice made on your own device, so nothing you hear is sent anywhere. Her voice is the original Claudia's, used with anabology's permission and made with Kyutai Pocket TTS (CC BY 4.0). A backup voice uses a sample from an open Piper voice trained on LibriTTS-R (CC BY 4.0). Face: LivePortrait (MIT) and EdTalk (Apache 2.0); mouth measurements from CREMA-D (ODbL). Pronunciation: eSpeak NG (GPL 3.0) and the CMU Pronouncing Dictionary.</p></details>`;
  const plain = (s) => escapeHtml(String(s || "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, ""));
  function qaHtml(x) {
    return `<div class="mt-3 rounded-xl bg-stone-50 border border-stone-200 p-3">
      <p class="text-xs font-semibold uppercase tracking-wide text-stone-500">Your question${x.day === C.todayKey() ? " today" : ` on ${escapeHtml(C.fmtLong(x.day))}`}</p>
      <p class="mt-1 text-sm">${escapeHtml(x.q)}</p>
      <p class="mt-3 text-xs font-semibold uppercase tracking-wide text-emerald-800">Answer</p>
      <p class="mt-1 text-sm rd-ask-answer">${plain(x.a)}</p></div>`;
  }
  const askMore = () => {
    const earlier = asksHere().filter((x) => x.day !== C.todayKey()).slice(-5).reverse();
    return (earlier.length ? `<details class="mt-3"><summary class="min-h-10 inline-flex items-center text-sm font-semibold text-emerald-800 underline cursor-pointer">Your earlier questions (${earlier.length})</summary>${earlier.map(qaHtml).join("")}</details>` : "") + askCredits;
  };
  // Where a tap on Claudia leads: the FAQ's, or a question of their own
  function askHome() {
    endFlow();
    C.showWindow(`<div data-rd-askwin="home"><div class="rd-ask-intro"><div data-claudia></div><div>${askHead}
      <p class="mt-1 text-sm text-stone-700">Questions about the market, tourism, sales, or how this app works.</p></div></div>${askTwo()}
      <p class="mt-3 text-xs text-stone-500">The FAQ's are answered by the app itself, from this calendar's own figures, as many as you like. Your own question is answered by AI.</p>${askMore()}</div>`, { key: "ask-home", again: askHome });
    her().stand(C.box());
    greet();
    Faq.refresh();
    setTimeout(loadEveryMonth, 600);
  }
  const greet = () => { if (typeof Guide !== "undefined") Guide.hello(); }; // "Hi, I'm Claudia", the first time she's called up anywhere
  // The FAQ's: links, most asked first (assets/faq.js)
  const FAQ_FIRST = 9;
  function faqsWindow(all = false) {
    endFlow();
    const list = Faq.list(), some = all ? list : list.slice(0, FAQ_FIRST);
    C.showWindow(`<div data-rd-askwin="faqs"><div class="rd-ask-intro"><div data-claudia></div><div><h2 class="pr-10"><span class="rd-serif rd-ask-title">FAQ's</span></h2>
      <p class="mt-1 text-sm text-stone-700">${tapWords("Tap")} a question for its answer. There's no limit.</p></div></div>
      <div class="rd-faqs">${some.map((k) => `<button type="button" data-rd="faq" data-code="${k}">${escapeHtml(Faq.question(k))}</button>`).join("")}${all || list.length <= FAQ_FIRST ? "" : `<button type="button" data-rd="faq-more">Show ${list.length - FAQ_FIRST} more</button>`}</div>
      <div class="mt-3 flex justify-center text-sm text-stone-600">or</div><div class="rd-two" style="margin-top:6px"><button type="button" data-rd="ask-own">${askedToday() ? "See My Answer <small>(next one tomorrow)</small>" : "Ask My Own <small>(one per day)</small>"}</button></div></div>`, { key: "faqs", again: () => faqsWindow(all) });
    her().stand(C.box());
    greet();
    if (all) { const next = C.box().querySelectorAll('[data-rd="faq"]')[FAQ_FIRST]; if (next) next.focus({ preventScroll: true }); }
    Faq.refresh();
    setTimeout(loadEveryMonth, 600);
  }
  // One of them, answered. typed: what the vendor wrote, when it turned out to be one of these; it isn't counted as their question of the day
  let faqTurn = 0, typedQ = "";
  async function faqWindow(code, typed = "") {
    const me = ++faqTurn, q = Faq.question(code);
    typedQ = typed;
    const page = (a) => `<div data-rd-askwin="faq"><h2 class="pr-10"><span class="rd-serif rd-ask-title">FAQ's</span></h2><div class="rd-ask-read"><div data-claudia></div><div>
      <div class="mt-3 rounded-xl bg-stone-50 border border-stone-200 p-3">${typed ? `<p class="text-xs font-semibold uppercase tracking-wide text-stone-500">Your question</p><p class="mt-1 mb-3 text-sm">${escapeHtml(typed)}</p>` : ""}
        <p class="text-xs font-semibold uppercase tracking-wide text-stone-500">${typed ? "In the FAQ's" : "Question"}</p><p class="mt-1 text-sm font-semibold">${escapeHtml(q)}</p>
        <p class="mt-3 text-xs font-semibold uppercase tracking-wide text-emerald-800">Answer</p><p class="mt-1 text-sm rd-ask-answer" aria-live="polite">${a ? plain(a) : "One moment…"}</p></div>
      ${typed && a ? `<div class="mt-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 text-sm">This question is in the FAQ's, so it didn't count as your one for today. You can still ask another, and there's no limit on questions in the FAQ's.
        <button type="button" data-rd="ask-anyway" class="block min-h-10 text-left font-semibold underline underline-offset-2">Not what you meant? Send it to the AI instead</button></div>` : ""}</div></div>${askTwo()}
      <p class="mt-3 text-xs text-stone-500">Worked out by the app from this calendar's own figures, without AI. They're estimates, not promises.</p></div>`;
    endFlow();
    C.showWindow(page(""), { key: `faq:${code}`, again: () => faqWindow(code, typed) });
    her().stand(C.box());
    her().tapped(); // she'll read it out, and this is the tap that lets iPhones hear her
    let a = "";
    try { a = await Faq.answer(code); } catch (e) { console.warn("FAQ:", e && e.message); }
    if (me !== faqTurn || C.box().classList.contains("hidden") || !C.box().querySelector('[data-rd-askwin="faq"]')) return;
    a ||= "This one couldn't be worked out just now. Please check your connection and try again.";
    C.showWindow(page(a), { key: `faq:${code}`, again: () => faqWindow(code, typed) });
    her().stand(C.box(), a);
    Faq.count(code);
  }
  function askWindow(keep = "") { // a question of their own, or its answer
    endFlow();
    const today = askedToday(), more = askMore();
    if (today) {
      C.showWindow(`<div data-rd-askwin="answer">${askHead}<div class="rd-ask-read"><div data-claudia></div><div>${qaHtml(today)}
        <p class="mt-3 text-sm font-semibold text-stone-700">Your next question unlocks tomorrow. Until then, there's no limit on the FAQ's.</p></div></div>
        <div class="rd-two"><button type="button" data-rd="faqs">See FAQ's</button></div>${askNote}${more}
        <div class="mt-4">${C.btn('data-rd="done"', "Back to the calendar")}</div></div>`, { key: "ask-own", again: () => askWindow() });
      return her().stand(C.box(), today.a);
    }
    C.showWindow(`<div data-rd-askwin="ask"><div class="rd-ask-intro"><div data-claudia></div><div>${askHead}
      <p class="mt-1 text-sm text-stone-700">One question a day about the market, tourism, sales, or how this app works.</p></div></div>
      <form data-rd-form="ask" class="mt-3" autocomplete="off">
        <textarea id="rd-askq" data-rd-askq maxlength="${ASK_MAX}" rows="3" placeholder="Type your question…" aria-label="Your question"
          class="w-full rounded-xl border border-stone-300 px-3 py-2" style="font-size:16px;resize:none">${escapeHtml(keep)}</textarea>
        <div class="mt-1 flex items-start justify-between gap-2"><p data-rd-msg class="text-sm" aria-live="polite"></p><span data-rd-count class="shrink-0 text-xs text-stone-500">${keep.length}/${ASK_MAX}</span></div>
        <div class="mt-2">${C.btn('data-rd="ask-send"', "Ask", true)}</div>
      </form><button type="button" data-rd="faqs" class="mt-1 block min-h-10 text-left text-sm font-semibold text-emerald-800 underline underline-offset-2">or see the FAQ's, which have no limit</button>${askNote}${more}</div>`, { key: "ask-own", again: () => askWindow() });
    her().stand(C.box());
    greet();
    setTimeout(loadEveryMonth, 600); // once the window is drawn, so the past is ready by the time they've typed
    const box = C.box().querySelector("#rd-askq");
    if (box) { try { box.focus({ preventScroll: true }); } catch { box.focus(); } }
  }
  let asking = false;
  async function sendAsk(anyway = "") { // anyway: a question the vendor wants from the AI, though the FAQ's seemed to have it
    if (anyway) askWindow(anyway);
    const box = C.box().querySelector("#rd-askq");
    if (asking || !box) return;
    const q = box.value.replace(/\s+/g, " ").trim();
    if (q.length < 3) return say("Please type your question first.");
    const known = anyway ? null : Faq.match(q); // one of the FAQ's in other words: answered here, with no AI
    if (known) return faqWindow(known, q);
    asking = true;
    const btn = C.box().querySelector('[data-rd="ask-send"]');
    if (btn) { btn.disabled = true; btn.textContent = "Thinking…"; }
    say("Asking… this usually takes a few seconds.", true);
    her().thinking();
    let r = null;
    try { r = await codes({ action: "ask", vendorId: C.vendorId(), question: q, context: await askContext(q), ...(anyway ? {} : { faq: 1 }) }, 60000); } catch { /* below */ }
    asking = false;
    if (r && r.ok && r.faq && !anyway) { // the script found it among the FAQ's
      if (C.box().classList.contains("hidden") || !C.box().querySelector("[data-rd-askwin]")) return;
      return Faq.knows(r.faq) ? faqWindow(r.faq, q) : sendAsk(q);
    }
    const day = r && /^\d{4}-\d\d-\d\d$/.test(r.day) ? r.day : C.todayKey();
    if (r && r.ok) saveAsk(day, q, r.answer);
    if (r && r.limit && r.answer) saveAsk(day, r.question || q, r.answer);
    if (C.box().classList.contains("hidden") || !C.box().querySelector("[data-rd-askwin]")) return; // closed meanwhile: kept for next time
    if (r && (r.ok || (r.limit && r.answer))) return askWindow();
    askWindow(q);
    say(!r ? "We couldn't reach Ask AI just now. Please check your connection and try again."
      : r.limit ? "You've already asked today's question. Your next question unlocks tomorrow."
      : r.busy ? "Ask AI has answered all it can for today. Please try again tomorrow."
      : r.off || r.error === "unknown action" ? "Ask AI isn't switched on yet. Please try again soon."
      : r.error === "long" ? `That's a little long: please keep it under ${ASK_MAX} characters.`
      : r.error === "short" ? "Please type your question first."
      : "Ask AI couldn't answer just now. Please try again in a little while.");
  }

  // A short note at the top of the screen for a few seconds (the windows sit at the bottom on phones)
  function toast(text) {
    let el = document.getElementById("rd-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "rd-toast";
      el.setAttribute("role", "status");
      el.style.cssText = "position:fixed;left:50%;top:max(12px, env(safe-area-inset-top));transform:translateX(-50%);z-index:80;width:max-content;max-width:min(92vw,28rem);background:#064e3b;color:#fff;padding:10px 14px;border-radius:12px;font-size:14px;line-height:1.35;box-shadow:0 8px 24px rgba(0,0,0,.25);transition:opacity .4s";
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.hidden = false;
    el.style.opacity = "1";
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { el.style.opacity = "0"; setTimeout(() => { el.hidden = true; }, 450); }, 6000);
  }

  // ---------------------------------------------------------------- clicks

  function onClick(e) {
    const t = e.target.closest("[data-rd]");
    if (!t || t.disabled) return;
    const a = t.dataset.rd;
    if (a === "setup-go") return runSetup(false);
    if (a === "setup-no") { setSetup({ outcome: "declined" }); endFlow(); C.closeWindow(); return toast("No problem. If you change your mind, the YOUR DAYS button has it any time."); }
    if (a === "code-save") return saveCode();
    if (a === "code-skip") return flow && flow.kind === "code" ? afterCode(false) : next();
    if (a === "code-change") return codeWindow({ change: true });
    if (a === "later" || a === "never") {
      const s = setupState() || {};
      setSetup({ pages: { ...(s.pages || {}), [t.dataset.part]: a } });
      return next(a === "later" ? LATER_NOTE : NEVER_NOTE);
    }
    if (a === "bands-ok") {
      const b = readBands(), bad = bandsProblem(b);
      if (bad) return say(bad);
      saveDetails("bands", b);
      return next();
    }
    if (a === "week-ok") {
      const wk = readWeek();
      if (wk.some((v) => !(v >= 0 && v <= 500))) return say("Please use numbers from 0 to 500.");
      saveDetails("week", wk, { off: readOff() });
      return next();
    }
    if (a === "up" || a === "down") {
      const order = [...flow.order], i = order.indexOf(t.dataset.g), j = a === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]];
      flow.picks[flow.group] = order;
      return buyersWindow(flow.group);
    }
    if (a === "equal") {
      const cur = flow.picks[flow.group] !== undefined ? flow.picks[flow.group] : details().buyers[flow.group];
      (flow.lastOrder ||= {})[flow.group] = flow.order;
      flow.picks[flow.group] = cur === "equal" ? flow.order : "equal";
      return buyersWindow(flow.group);
    }
    if (a === "rank-next") {
      const d = details(), pick = flow.picks[flow.group] !== undefined ? flow.picks[flow.group] : d.buyers[flow.group];
      saveDetails("buyers", { ...d.buyers, [flow.group]: pick });
      return next();
    }
    if (a === "see-days" || a === "your-days") return showYourDaysWindow();
    if (a === "day-report") return Checkin.reportFromDetails(t.dataset.key);
    if (a === "ask-send") return sendAsk();
    if (a === "ask-own") return askWindow();
    if (a === "ask-anyway") return sendAsk(typedQ);
    if (a === "faqs") return faqsWindow();
    if (a === "faq-more") return faqsWindow(true);
    if (a === "faq") return Faq.knows(t.dataset.code) ? faqWindow(t.dataset.code) : undefined;
    if (a === "view-sales" || a === "view-events") { endFlow(); C.closeWindow(); return showTab(a === "view-sales"); }
    if (a === "done") { endFlow(); return C.closeWindow(); }
    if (a === "report-recent") { endFlow(); C.closeWindow(); if (!C.showFirstQuestion()) toast(tapWords("You've reported every recent day. Tap any day on the calendar to report it.")); else ls.set(C.K.day, C.todayKey()); return; }
    if (a === "report") { endFlow(); C.closeWindow(); return C.startPicking(); }
    if (a === "edit") return runSetup(true);
    if (a === "mycode") return myCodeWindow();
    if (a === "ret-yes") return restoreWindow();
    if (a === "ret-no") { endFlow(); C.closeWindow(); return Tour.playTutorial(); }
    if (a === "restore-find") return findDays();
    if (a === "restore-yes") return applyRestore();
  }
  function onSubmit(e) {
    const f = e.target.closest("[data-rd-form]");
    if (!f) return;
    e.preventDefault();
    if (f.dataset.rdForm === "code") saveCode();
    if (f.dataset.rdForm === "restore") findDays();
    if (f.dataset.rdForm === "ask") sendAsk();
  }
  function onInput(e) {
    if (e.target.matches && e.target.matches("[data-rd-askq]")) {
      const n = C.box().querySelector("[data-rd-count]");
      if (n) n.textContent = `${e.target.value.length}/${ASK_MAX}`;
      return;
    }
    const el = e.target.closest("[data-rd-num]");
    if (!el) return;
    el.style.color = "#1c1917";
    if (C.box().querySelector("[data-rd-bands]")) updateBands();
  }

  if (on()) {
    hooks.version = () => REDESIGN.version;
    hooks.answerText = answerText;
    hooks.afterReport = afterReport;
    hooks.yourDays = showYourDaysWindow;
    // After a report: where it shows, with a link to the other calendar (Adam, 2026-11-30, 8:06 PM)
    hooks.thanksNote = thanksNote;
    const m = C.box();
    m.addEventListener("click", onClick);
    m.addEventListener("submit", onSubmit);
    m.addEventListener("input", onInput);
    // The button: green only around its words, so on phones (where it sits on the Categories heading's line with a
    // 40 px tap area) it covers nothing
    const btn = document.getElementById("your-days-link");
    if (btn) {
      const css = document.createElement("style");
      css.textContent = `#your-days-link.rd-btn { text-decoration: none; }
        #your-days-link.rd-btn > span { display: inline-block; background: #065f46; color: #fff; border-radius: 9999px; padding: 7px 16px; font-weight: 700; letter-spacing: .06em; font-size: 13px; line-height: 1.2; }
        #your-days-link.rd-btn:hover > span { background: #047857; }
        body.fit #your-days-link.rd-btn > span { padding: 2px 9px; font-size: 10px; }`;
      document.head.appendChild(css);
      btn.classList.remove("underline", "underline-offset-2");
      btn.classList.add("rd-btn");
      btn.innerHTML = "<span>YOUR DAYS</span>";
    }
    C.updateYourDaysLink();
    setUpCalendars();
    tourSteps();
  }

  return { on, start, toast, codes, askHome, figures, figuresReady, yourDays, yourDaysReady: () => noted, visitorWeather, visitorWeatherNote, _fadeFor: fadeFor, _comfort: comfort, _model: model, _usualFactor: usualFactor, _giftSeason: giftSeason, _askContext: (q) => askContext(q), _askTopic: (q) => askTopic(q), _details: details, _bandValue: bandValue, _reportWeight: reportWeight, _twoWeeks: () => twoWeeks(model()), _config: REDESIGN,
    _showTab: showTab, _sales: () => sales, _estimate: (key) => { const m = model(); return m.byKey[key] ? estimate(m, m.byKey[key]) : null; } };
})();
