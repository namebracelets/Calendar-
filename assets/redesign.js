// The redesigned vendor check-in (Adam's spec of 2026-11-28/29; feature list items 18 and 19):
//  - a one-time setup, offered on a vendor's second visit right after they report a day, or in place of the daily
//    question on their third visit: a recovery code, then three short steps (busy and slow days, the week compared
//    with a Saturday, who buys), then thanks;
//  - the daily answers with each vendor's own percentages;
//  - a YOUR DAYS button and window: "Days that look best for you" (from the vendor's details or typical ones, the
//    calendar's crowds and, more and more, their own reports) and "What your reports show";
//  - on a browser with no history, "Have you used this calendar before?": a recovery code brings a vendor's days back.
// Until REDESIGN.forEveryone is true it runs only on phones that opened the calendar with ?try=new (?try=off turns it
// off again). Every other phone keeps the earlier version: none of the hooks below are set there.

const REDESIGN = {
  forEveryone: false,
  // The Google script's web app link (…/exec), from apps-script/calendar-codes.gs in the answers Sheet. Blank: no codes yet.
  codesUrl: "https://script.google.com/macros/s/AKfycbyanhA41umt_b2apGWCSTIn31BYNHC0ilB4fqoYns5KEM6b2qUq7OJ150dlKDbAE0Dcow/exec", // Adam, 2026-11-30
  version: "v2026.12", // sent with answers given in this version; text, so the Sheet keeps it as written
};

const Redesign = (() => {
  if (typeof Checkin === "undefined" || !Checkin._api) return { on: () => false, start() {} };
  const C = Checkin._api;
  const { ls, hooks } = C;
  const KEY = { on: "fm:tryNew", visits: "fm:visits", setup: "fm:setup", details: "fm:details", code: "fm:code", sent: "fm:detailsSent" };
  const del = (k) => { try { localStorage.removeItem(k); } catch { /* storage blocked */ } };

  // ?try=new turns the new version on for this phone; &step=2 or &step=3 walks through it as on a second or third
  // visit (answers and details stay). ?try=off turns it off. The address is tidied so a reload doesn't repeat it.
  (function readLink() {
    let p;
    try { p = new URLSearchParams(location.search); } catch { return; }
    const t = p.get("try");
    if (!t) return;
    if (t === "off") del(KEY.on);
    if (t === "new") {
      ls.set(KEY.on, true);
      const step = p.get("step");
      if (step === "2" || step === "3") { ls.set(KEY.visits, { n: Number(step) - 1, last: null }); del(KEY.setup); del("fm:checkinDay"); }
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
  function details() {
    const d = ls.get(KEY.details) || {};
    const buyers = { ...DEFAULTS.buyers };
    for (const g of Object.keys(GROUPS)) {
      const v = d.buyers && d.buyers[g];
      if (v === "equal" || (Array.isArray(v) && v.length === DEFAULTS.buyers[g].length)) buyers[g] = v;
    }
    return {
      bands: { ...DEFAULTS.bands, ...(d.bands || {}) },
      week: Array.isArray(d.week) && d.week.length === 7 ? d.week.map(Number) : DEFAULTS.week.slice(),
      off: Array.isArray(d.off) && d.off.length === 7 ? d.off.map(Boolean) : [false, false, false, false, false, false, false], // Sunday … Saturday
      buyers,
      given: d.given || {},
    };
  }
  function saveDetails(part, value, extra = {}) {
    const d = ls.get(KEY.details) || {};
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

  function start() {
    const n = countVisit();
    sendDetails();
    if (!Tour.hasSeen()) return codesOn() && !hasHistory() ? askReturning() : Tour.playTutorial();
    if (!setupState() && n >= 3) return offerSetup("in-place"); // once, in place of the daily question
    // A weekday the vendor marked "rarely/never work": no daily question, unless it hasn't been asked in over a week
    // (Adam, 2026-11-30, 11:57 AM)
    const last = ls.get(C.K.day);
    if (details().off[new Date().getDay()] && last && (parseDate(C.todayKey()) - parseDate(last)) / 864e5 <= 7) return;
    Checkin.maybeShow();
  }
  // Second visit or later: a sales report (not "I didn't work") brings the offer, once
  function afterReport(key, code) {
    if (!/^[1-5]$/.test(code) || setupState() || visitNumber() < 2) return false;
    offerSetup("after-report");
    return true;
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
        setTimeout(() => toast("If you change your mind, tap YOUR DAYS at the bottom of the calendar."), 50);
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
      <div class="mt-4 grid grid-cols-2 gap-2">${C.btn('data-rd="setup-go"', "Continue", true)}${C.btn('data-rd="setup-no"', "Not now")}</div>`);
  }

  function runSetup(edit) {
    const steps = [];
    if (!edit && codesOn() && !ls.get(KEY.code)) steps.push("code");
    steps.push("bands", "week", "gender", "reach", "age", "thanks");
    startFlow({ kind: "setup", edit, steps, i: 0, note: "", picks: {}, via: (setupState() || {}).via });
    showStep();
  }
  function next(note = "") { flow.note = note; flow.i += 1; showStep(); }
  function showStep() {
    const s = flow.steps[flow.i];
    if (s === "code") return codeWindow({ inSetup: true });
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
  const numInput = (name, value, given, extra = "") => `<input data-rd-num="${name}" type="number" inputmode="numeric" value="${value}" ${extra}
    class="rounded-lg border border-stone-300 px-2 py-1 text-center" style="width:4.5em;flex:none;font-size:16px;color:${given ? "#1c1917" : "#a8a29e"}" aria-label="${name}">`;

  // Step 1: three numbers (how wide normal is, where very busy and very slow start); the other two lines follow
  function bandsWindow() {
    const d = details(), b = d.bands, g = !!d.given.bands;
    C.showWindow(`${noteBox()}${stepHead(1)}
      <h2 class="mt-1 text-lg font-bold leading-snug pr-10">Busy and slow days</h2>
      <p class="mt-2 text-sm text-stone-700">Say a normal day's sales are $100 (or 100 items). Where do busy and slow days start for you? Tap a number to change it, or keep the suggested ones.</p>
      <div data-rd-bands class="mt-3 space-y-2 text-sm">
        <p><strong>Very busy:</strong> more than ${numInput("busy", b.busy, g, 'min="2" max="300"')}% above average <span class="text-stone-500" data-out="vb"></span></p>
        <p><strong>Somewhat busy:</strong> <span data-out="sb"></span></p>
        <p><strong>Normal:</strong> within ${numInput("normal", b.normal, g, 'min="1" max="50"')}% either way <span class="text-stone-500" data-out="n"></span></p>
        <p><strong>Somewhat slow:</strong> <span data-out="ss"></span></p>
        <p><strong>Very slow:</strong> more than ${numInput("slow", b.slow, g, 'min="2" max="95"')}% below average <span class="text-stone-500" data-out="vs"></span></p>
      </div>
      <p data-rd-msg class="mt-2 text-sm text-red-700" aria-live="polite"></p>
      <div class="mt-3">${C.btn('data-rd="bands-ok"', flow.edit ? "Save these numbers" : "Use these numbers", true)}</div>
      ${laterLinks("bands")}`);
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
      <p class="mt-2 text-sm text-stone-700">Say your sales on a Saturday are $100 (or 100 items). What would you expect on the other days of that week? Tap a number to change it, and tick any day you rarely or never work.</p>
      <div class="mt-3 space-y-1.5 text-sm">${rows}</div>
      <p data-rd-msg class="mt-2 text-sm text-red-700" aria-live="polite"></p>
      <div class="mt-3">${C.btn('data-rd="week-ok"', flow.edit ? "Save these numbers" : "Use these numbers", true)}</div>
      ${laterLinks("week")}`);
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
      <div class="mt-3">${C.btn('data-rd="rank-next"', idx === 3 ? (flow.edit ? "Save" : "Finish") : "Next", true)}</div>`);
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
      <p class="mt-2 text-sm text-stone-700">Each time you report how a day went, the picture gets sharper. See your days any time with the YOUR DAYS button at the bottom of the calendar.</p>
      <div class="mt-4 grid grid-cols-2 gap-2">${inPlace ? C.btn('data-rd="report-recent"', "Report a recent day", true) + C.btn('data-rd="see-days"', "See my days")
        : C.btn('data-rd="see-days"', "See my days", true) + C.btn('data-rd="done"', "Back to the calendar")}</div>`);
  }

  // ---------------------------------------------------------------- recovery codes

  async function codes(body) {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), 15000);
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
      <p class="mt-2 text-sm text-stone-700">If you ever clear your browser, replace your phone or add a second device, your code brings back your days and details. Everything you share is anonymous: no tracking, no cookies, no ads, no downloads, no software updates and no notifications.</p>
      <p class="mt-2 text-sm text-stone-700">Pick anything easy for you to remember. We suggest at least six letters or numbers, and not your name, phone number or business name.</p>
      <form data-rd-form="code" class="mt-3" autocomplete="off">
        <label class="block text-sm font-semibold" for="rd-code">Your code</label>
        <input id="rd-code" maxlength="60" autocapitalize="none" autocorrect="off" spellcheck="false" class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2" style="font-size:16px">
        <p data-rd-msg class="mt-2 text-sm" aria-live="polite"></p>
        <div class="mt-2">${C.btn('data-rd="code-save"', "Save my code", true)}</div>
      </form>
      ${inSetup ? `<div class="mt-3">${link('data-rd="code-skip"', "Use the app without a recovery code")}<p class="text-xs text-stone-500">(you can choose one later under YOUR DAYS, linked at the bottom of the calendar)</p></div>`
        : `<div class="mt-3">${link('data-rd="your-days"', "Back to YOUR DAYS")}</div>`}`);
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
    setTimeout(() => (flow && flow.kind === "setup" ? next() : showYourDaysWindow()), 700);
  }
  function myCodeWindow() {
    const code = ls.get(KEY.code);
    if (!code) return codeWindow();
    C.showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">My recovery code</h2>
      <p class="mt-2 text-base">Your code: <strong>${escapeHtml(code)}</strong></p>
      <p class="mt-2 text-sm text-stone-700">Keep it somewhere safe, like your phone's notes. On a new phone, or after clearing your browser, open the calendar and enter it to bring your days back.</p>
      <div class="mt-4 space-y-2">${C.btn('data-rd="code-change"', "Change my code")}${C.btn('data-rd="your-days"', "Back to YOUR DAYS")}</div>`);
  }

  // A browser with no history: "Have you used this calendar before?"
  function askReturning() {
    startFlow({ kind: "returning" });
    C.showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">Have you used this calendar before?</h2>
      <p class="mt-2 text-sm text-stone-700">If you have a recovery code, it brings your days back to this phone.</p>
      <div class="mt-4 space-y-2">${C.btn('data-rd="ret-yes"', "Yes, I have a recovery code", true)}${C.btn('data-rd="ret-no"', "No, I'm new here")}</div>`);
  }
  function restoreWindow() {
    C.showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">Enter your recovery code</h2>
      <form data-rd-form="restore" class="mt-3" autocomplete="off">
        <label class="block text-sm font-semibold" for="rd-code">Your code</label>
        <input id="rd-code" maxlength="60" autocapitalize="none" autocorrect="off" spellcheck="false" class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2" style="font-size:16px">
        <p data-rd-msg class="mt-2 text-sm" aria-live="polite"></p>
        <div class="mt-2">${C.btn('data-rd="restore-find"', "Find my days", true)}</div>
      </form>
      <div class="mt-3">${link('data-rd="ret-no"', "I don't have a code")}</div>`);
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
    const answers = r.answers || [], rated = answers.filter((a) => /^[1-5]$/.test(a.answer)).length;
    const last = answers.map((a) => a.date).sort().pop();
    C.showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">Is this you?</h2>
      <p class="mt-2 text-base">${answers.length ? `This code holds <strong>${rated} rated day${rated === 1 ? "" : "s"}</strong>${answers.length > rated ? ` (${answers.length} answers in all)` : ""}, the last on ${escapeHtml(C.fmtLong(last))}.` : "This code doesn't hold any days yet."}${r.details ? " It also has your sales details." : ""}</p>
      <div class="mt-4 space-y-2">${C.btn('data-rd="restore-yes"', "Yes, bring them back", true)}${C.btn('data-rd="ret-yes"', "No, try another code")}</div>`);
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
      <p class="mt-2 text-base">${n ? `Your ${n} day${n === 1 ? " is" : "s are"} on this phone again.` : "This phone now uses your code."}</p>
      <div class="mt-4">${C.btn('data-rd="done"', "Go to the calendar", true)}</div>`);
    if (typeof renderCalendar === "function") renderCalendar();
    C.updateYourDaysLink();
  }

  // Sales details go to the Sheet's Details tab (anonymous ID only) once the code service is set up
  async function sendDetails() {
    if (!codesOn() || ls.get(KEY.sent) !== false) return; // false = saved here but not yet sent
    const d = ls.get(KEY.details);
    if (!d) return;
    try { const r = await codes({ action: "details", vendorId: C.vendorId(), details: d }); if (r && r.ok) ls.set(KEY.sent, true); } catch { /* next visit */ }
  }

  // ---------------------------------------------------------------- the next two weeks

  // Who each kind of listing brings: typical mixes by kind (Claude's estimates, 2026-11-30), until the month files
  // carry each listing's own numbers. women = share of women; reach and age shares add up to 1.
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
  function profileFor(ev) {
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
  const groupFactor = (g, wx) => Math.min(1 - rainLoss(wx.score, g), factorFor(g, wx.conds));
  // A day's weather in market hours: the forecast for coming days, what happened for past ones
  function weatherOf(key) {
    if (typeof Weather === "undefined") return null;
    const w = Weather.get(key);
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
    const conds = [];
    if ((w.feelsMax ?? -99) >= 105) conds.push("hot");
    const windy = (w.wind ?? 0) >= 20 || (w.gusts ?? 0) >= 30;
    if (w.hi != null && (w.hi < 40 || (w.hi < 50 && (score >= STEADY_SCORE || windy)))) conds.push("veryCold");
    else if (w.hi != null && w.hi < 50) conds.push("cold");
    return { w, score, total, chance, wetHours, worst, conds };
  }
  // How the weather changes this vendor's crowd: each listing's visitors by group, weighed by the vendor's customers
  function weatherFactor(day, W, wx) {
    if (!wx || (wx.score <= 0 && !wx.conds.length)) return 1;
    let num = 0, den = 0;
    for (const it of day.items) {
      const p = profileFor(it.ev), f = fitOf(p, W);
      let wf = groupFactor("ticketed", wx);
      if (!TICKETED.has(it.ev.category)) {
        let n = 0, d = 0;
        for (const [g, s] of Object.entries(p.reach)) { const wt = s * (W.reach[g] ?? 1); n += wt * groupFactor(g, wx); d += wt; }
        wf = d ? n / d : 1;
      }
      num += it.v * f * wf; den += it.v * f;
    }
    return den ? num / den : 1;
  }
  const hourText = (h) => (h === 12 ? "noon" : h > 12 ? `${h - 12} PM` : `${h} AM`);
  function weatherText(wx) {
    const parts = [], w = wx.w;
    if (wx.wetHours.length) {
      const n = wx.wetHours.length, from = wx.wetHours[0], to = wx.wetHours[n - 1] + 1;
      const span = n >= 6 ? "most of market hours" : `${n === to - from ? `about ${hourText(from)} to ${hourText(to)}` : `on and off between ${hourText(from)} and ${hourText(to)}`}`;
      parts.push(`${HARD[hardness(wx.worst)]} ${n >= 6 ? "through" : ""} ${span} (${n} of 7 market hours${wx.total >= 0.01 ? `, about ${wx.total.toFixed(2)} in.` : ""}${wx.chance ? `, chance up to ${Math.round(wx.chance)}%` : ""})`.replace(/\s+/g, " "));
    } else if (wx.chance >= 30) parts.push(`a slight chance of showers (up to ${Math.round(wx.chance)}%)`);
    if (wx.conds.includes("hot")) parts.push(`very hot (feels like ${Math.round(w.feelsMax)}°F)`);
    if (wx.conds.includes("veryCold")) parts.push(`very cold (high ${Math.round(w.hi)}°F)`);
    else if (wx.conds.includes("cold")) parts.push(`cold (high ${Math.round(w.hi)}°F)`);
    return parts.length ? parts.join("; ") : `no weather problems expected (${String(w.text || "").toLowerCase()}, high ${Math.round(w.hi)}°F)`;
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
      days[key] = { key, total: day.total, items, cats, top: (cats.find(([c]) => c !== "Miscellaneous") || cats[0] || [null])[0] };
    }
    indexMemo.set(month, { res, days });
    return days;
  }

  const GROUP_WORDS = { women: "women", men: "men", out: "out-of-town visitors", regional: "regional visitors", local: "locals",
    families: "families with children", teens: "teens", young: "young adults", adults: "adults 26–65", retirees: "retirees" };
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
    // What a usual day of each weekday looks like, from every day loaded
    const typ = C.WEEKDAY.map((_, wd) => {
      const ds = all.filter((x) => x.wd === wd);
      const mix = {};
      for (const x of ds) for (const [k, v] of Object.entries(mixOf(x))) mix[k] = (mix[k] || 0) + v / ds.length;
      return { total: median(ds.map((x) => x.total)), fit: median(ds.map((x) => x.fit)), mix };
    });
    const byKey = Object.fromEntries(all.map((x) => [x.key, x]));
    const crowd = (day) => (typ[day.wd].total ? Math.pow(Math.max(day.total, 1) / typ[day.wd].total, ALPHA) : 1);
    const fitRel = (day) => (typ[day.wd].fit ? day.fit / typ[day.wd].fit : 1);
    // The vendor's reports: how each kind of day went, compared with what its crowd and its weather suggested
    const reports = C.ratedDays().map((a) => ({ a, b: bandValue(a.answer, d.bands), day: byKey[a.date] }));
    const usable = reports.filter((r) => r.day && r.b);
    const sums = {};
    for (const r of usable) {
      const k = r.day.top || "other", expect = crowd(r.day) * fitRel(r.day) * weatherFactor(r.day, W, weatherOf(r.a.date));
      (sums[k] ||= { s: 0, n: 0 });
      sums[k].s += Math.log(r.b / expect);
      sums[k].n += 1;
    }
    const adj = (day) => { const s = sums[day.top || "other"]; return s ? Math.exp(s.s / (s.n + K_PRIOR)) : 1; };
    return { d, W, all, byKey, typ, crowd, fitRel, adj, sums, w: reportWeight(reports.length), reports, usable };
  }
  // A day's estimate, as sales compared with a normal day of the same weekday for this vendor (1 = normal)
  function estimate(m, x) {
    const wx = x.key >= C.todayKey() ? weatherOf(x.key) : null;
    const crowd = m.crowd(x), fit = m.fitRel(x), wf = weatherFactor(x, m.W, wx), rep = m.w ? 1 - m.w + m.w * m.adj(x) : 1;
    const rel = crowd * fit * wf * rep;
    return { key: x.key, x, wd: x.wd, wx, crowd, fit, wf, rep, rel, pct: Math.round((rel - 1) * 100) };
  }
  function twoWeeks(m) {
    return Array.from({ length: 14 }, (_, i) => {
      const key = C.keyOffset(i), x = m.byKey[key], wd = parseDate(key).getDay();
      return x ? estimate(m, x) : { key, wd, missing: true };
    });
  }
  // The two weeks as a little calendar: each day's estimate, and an ⓘ tab for how it was worked out
  function gridHtml(m, compact) {
    const days = twoWeeks(m);
    const head = days.slice(0, 7).map((e) => `<div style="text-align:center;font-size:10px;font-weight:600;color:#78716c">${C.WEEKDAY[e.wd].slice(0, 3)}</div>`).join("");
    const cell = (e, i) => {
      const d = parseDate(e.key), label = i === 0 || d.getDate() === 1 ? `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}` : String(d.getDate());
      let num = "–", bg = "#f5f5f4", color = "#a8a29e";
      if (!e.missing) {
        num = pctText(e.pct);
        color = "#57534e";
        if (e.pct >= 10) { bg = "#d1fae5"; color = "#065f46"; } else if (e.pct >= 3) { bg = "#ecfdf5"; color = "#047857"; }
        else if (e.pct <= -10) { bg = "#fee2e2"; color = "#991b1b"; } else if (e.pct <= -3) { bg = "#fef2f2"; color = "#b91c1c"; }
      }
      const say = e.missing ? "no estimate yet" : `${num} compared with your average ${C.WEEKDAY[e.wd]}`;
      return `<button type="button" data-rd="method" data-key="${e.key}" aria-label="${escapeHtml(`${C.fmtLong(e.key)}: ${say}. Methodology`)}"
        style="position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;min-height:${compact ? 44 : 54}px;padding:3px 1px 9px;border-radius:10px;background:${bg};${i === 0 ? "box-shadow:inset 0 0 0 2px #065f46;" : ""}">
        <span style="font-size:10px;line-height:1.15;color:#57534e;white-space:nowrap">${label}</span>
        <span style="font-size:${compact ? 12 : 13}px;font-weight:700;line-height:1.2;color:${color};white-space:nowrap">${num}</span>
        <span aria-hidden="true" style="position:absolute;right:3px;bottom:2px;font-size:9px;line-height:1;color:#78716c">ⓘ</span></button>`;
    };
    return `<div class="mt-2" style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px">${head}${days.map(cell).join("")}</div>`;
  }

  // Methodology: everything that went into one day's estimate
  function fitLine(m, x, e) {
    const name = C.WEEKDAY[x.wd];
    if (Math.abs(e.fit - 1) < 0.005) return `About the usual mix of people for a ${name}: no change.`;
    const day = mixOf(x), typ = m.typ[x.wd].mix;
    let best = null;
    for (const W of Object.values(m.W)) for (const [g, wt] of Object.entries(W)) {
      const impact = ((day[g] || 0) - (typ[g] || 0)) * (wt - 1);
      if (!best || Math.abs(impact) > Math.abs(best.impact)) best = { g, impact, more: (day[g] || 0) > (typ[g] || 0) };
    }
    const why = best && Math.abs(best.impact) > 0.001 ? ` (${best.more ? "more" : "fewer"} ${GROUP_WORDS[best.g]} than usual)` : "";
    return `A crowd that suits your customers ${e.fit > 1 ? "better" : "less well"} than a usual ${name}${why}: ${eff(e.fit)}.`;
  }
  function reportsLine(m, x, e) {
    const n = m.reports.length;
    if (!n) return "Your reports: none yet. Once you report how days went, they'll count here too.";
    const label = !x.top || x.top === "Miscellaneous" ? "days with no big event" : `days led by ${x.top}`, s = m.sums[x.top || "other"];
    const share = `your ${n} report${n === 1 ? "" : "s"} count for about ${Math.round(m.w * 100)}%`;
    if (!s) return `Your reports: none yet from ${label}, so they don't change this day (${share}).`;
    const p = Math.round((m.adj(x) - 1) * 100);
    return `Your reports from ${label} (${s.n} day${s.n === 1 ? "" : "s"}): ${p === 0 ? "about as their crowds suggested" : `about ${Math.abs(p)}% ${p > 0 ? "better" : "worse"} than their crowds suggested`}; ${share}: ${eff(e.rep)}.`;
  }
  function methodWindow(key) {
    const m = model(), x = m.byKey[key], wd = parseDate(key).getDay(), name = C.WEEKDAY[wd];
    const back = `<div class="mt-4">${C.btn('data-rd="your-days"', "Back to YOUR DAYS", true)}</div>`;
    const title = `<p class="text-xs font-semibold uppercase tracking-wide text-stone-500">Methodology</p><h2 class="mt-1 text-lg font-bold leading-snug pr-10">${escapeHtml(C.fmtLong(key))}</h2>`;
    if (!x) return C.showWindow(`${title}<p class="mt-2 text-sm">This day's calendar hasn't loaded yet, so there's no estimate.</p>${back}`);
    const e = estimate(m, x), share = m.d.week[wd], abs = Math.round(e.rel * share), t = m.typ[wd].total;
    const items = [];
    const lead = x.cats.filter(([c]) => c !== "Miscellaneous").slice(0, 3);
    items.push(lead.length ? `Biggest crowds: ${lead.map(([c, v]) => `${c} (${near(v)} market visitors)`).join(", ")}.` : "No big events: everyday visitors only.");
    if (t) {
      const r = x.total / t, diff = Math.round(Math.abs(r - 1) * 100);
      items.push(`${diff < 3 ? "About the usual crowd" : r > 1 ? "A bigger crowd than usual" : "A smaller crowd than usual"}: ${near(x.total)} market visitors, against ${near(t)} on a usual ${name}${diff >= 3 ? ` (${r > 1 ? "+" : "−"}${diff}%)` : ""}. Sales grow more slowly than the crowd: ${eff(e.crowd)}.`);
    }
    items.push(fitLine(m, x, e));
    const ahead = Math.round((parseDate(key) - parseDate(C.todayKey())) / 864e5);
    items.push(e.wx ? `Weather forecast: ${weatherText(e.wx)}${e.wf < 0.995 ? `. For your customers: ${eff(e.wf)}` : ""}.`
      : `Weather: ${ahead > 13 ? "too far ahead for a forecast" : "no forecast available right now"}, so it isn't counted.`);
    items.push(reportsLine(m, x, e));
    C.showWindow(`${title}
      <p class="mt-2 text-base"><strong>${pctText(e.pct)}</strong>: estimated sales compared with your average ${name}.</p>
      <p class="mt-1 text-sm text-stone-600">That's about ${abs}, where your average Saturday = 100${wd === 6 ? "" : ` and your average ${name} is ${share}`}.</p>
      <ul class="mt-3 list-disc pl-5 space-y-1.5 text-sm">${items.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>
      <p class="mt-2 text-xs text-stone-500">Each part multiplies the others. They're estimates, to be checked against vendors' reports as they come in.</p>
      <p class="mt-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 p-2 text-xs"><strong>Please note:</strong> ${e.wx
        ? "this estimate takes the current weather forecast into account, and the forecast can change or turn out to be wrong."
        : "no weather forecast was available for this day, so weather isn't included, and it could change the picture."}
        An event expected to bring heavy foot traffic to the market may not bring the sales expected. This app can't guarantee accurate predictions of your revenue.</p>${back}`);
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
    const kindNote = kinds.length < 2 ? "" : kinds[0].m - kinds[kinds.length - 1].m >= 0.08 ? `${kindName(kinds[0].k)} days have gone best so far; ${kindName(kinds[kinds.length - 1].k)} days least well.` : "No kind of day stands out yet.";
    const lines = [];
    const big = rs.filter((r) => m.crowd(r.day) >= 1.07).map((r) => r.b), small = rs.filter((r) => m.crowd(r.day) <= 0.93).map((r) => r.b);
    if (big.length >= C.MIN_DAYS && small.length >= C.MIN_DAYS) {
      const gb = shrunk(big), gs = shrunk(small);
      lines.push(gb - gs >= 0.05
        ? `Days with bigger crowds than usual went better: ${say(gb)} (${big.length} days), against ${say(gs)} on smaller-crowd days (${small.length} days).`
        : `Crowd size didn't make much difference to your days (${big.length + small.length} days compared).`);
    }
    const facts = rs.map((r) => ({ b: r.b, rain: C.dayFacts(r.a.date).rain }));
    const wet = facts.filter((f) => f.rain === true).map((f) => f.b), dry = facts.filter((f) => f.rain === false).map((f) => f.b);
    if (wet.length >= C.MIN_DAYS && dry.length >= C.MIN_DAYS) {
      const gw = shrunk(wet), gd = shrunk(dry);
      lines.push(gd - gw >= 0.05 ? `Rainy days ran ${say(gw)} (${wet.length} days); dry days ${say(gd)}.` : `Rain didn't make much difference to your days (${wet.length} rainy days).`);
    }
    return { wait: false, kindList, kindNote, lines };
  }

  // ---------------------------------------------------------------- the note and the YOUR DAYS window

  // This month and next: the next two weeks always fall in them
  const months = () => { const t = parseDate(C.todayKey()); return [0, 1].map((i) => monthKey(t.getFullYear() + Math.floor((t.getMonth() + i) / 12), (t.getMonth() + i) % 12)); };
  async function loadAhead() {
    await Promise.allSettled(months().map((mk) => { const [y, m] = mk.split("-").map(Number); return loadMonth(y, m - 1); }));
  }
  function noteHtml(short) {
    const m = model();
    const legend = `<p class="mt-1 text-xs text-stone-600">Each number is estimated sales as a percentage of your average for that day of the week: +20% on a Sunday means 20% above your average Sunday. Tap the ⓘ icon in a day to see how its estimate was worked out.</p>`;
    if (short) return `<p class="font-semibold">Your next two weeks</p>${legend}${gridHtml(m, true)}`;
    const n = m.reports.length, w = Math.round(m.w * 100), given = Object.keys(m.d.given).length;
    const basis = `From ${given ? "your sales details" : "typical sales details (add yours under Edit my sales details)"}, the calendar's crowd estimates and the weather forecast${n ? `, plus your ${n} reported day${n === 1 ? "" : "s"}, which count for about ${w}% (more as you report more days)` : ""}.`;
    const rep = reportLines(m);
    const rated = C.ratedDays(), since = rated.map((a) => a.date).sort()[0], counted = m.usable.length;
    const repBasis = n ? (counted === n ? `Based on all ${n} days you've rated since ${C.fmtLong(since)}.` : `Based on ${counted} of the ${n} days you've rated; the others couldn't load just now and will count next time.`) : "";
    const s = setupState() || {}, later = Object.values(s.pages || {}).includes("later");
    const repHtml = rep.wait
      ? `<p class="mt-1">Report about ${C.NOTE_AFTER} days, and this part will show how your days went compared with your average${n ? ` (you have ${n})` : ""}.</p>`
      : `<p class="mt-1">How your days went, by the kind of crowd that led each day (compared with your average for that weekday):</p>
        ${rep.kindList.length ? `<ul class="mt-1 list-disc pl-5 space-y-0.5">${rep.kindList.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>` : `<p class="mt-1 text-stone-500">Not enough days of any one kind yet (${C.MIN_DAYS} needed).</p>`}
        ${rep.kindNote ? `<p class="mt-1">${escapeHtml(rep.kindNote)}</p>` : ""}
        ${rep.lines.length ? `<ul class="mt-2 list-disc pl-5 space-y-1">${rep.lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>` : ""}`;
    return `${later ? `<p class="mb-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 p-2 text-sm">Your sales details aren't finished yet. ${link('data-rd="edit"', "Finish them now")}</p>` : ""}
      <h3 class="font-bold text-base">Your next two weeks</h3>
      ${legend}${gridHtml(m, false)}
      <p class="mt-1 text-xs text-stone-500">${escapeHtml(basis)}</p>
      <h3 class="mt-4 font-bold text-base">What your reports show</h3>
      ${repHtml}
      ${repBasis ? `<p class="mt-1 text-xs text-stone-500">${escapeHtml(repBasis)}</p>` : ""}
      <p class="mt-2 text-xs text-stone-500">Worked out on this phone from your own answers and details.</p>`;
  }
  // Fill the note once every rated month, the coming weeks and the forecast are in (or after 20 seconds with what's there)
  async function renderNote(short) {
    const render = () => { const el = C.box().querySelector("[data-your-days]"); if (el && !C.box().classList.contains("hidden")) el.innerHTML = noteHtml(short); };
    const done = Promise.allSettled([C.loadHistory(), loadAhead(), typeof Weather !== "undefined" ? Weather.load() : null]);
    await Promise.race([done, new Promise((r) => setTimeout(r, 20000))]);
    render();
    done.then(render);
  }
  function showYourDaysWindow() {
    endFlow();
    C.showWindow(`<h2 class="text-lg font-bold pr-10">Your days</h2>
      <div class="mt-2 text-sm" data-your-days><p class="text-stone-500">Looking over your days…</p></div>
      <div class="mt-4 rounded-xl bg-stone-50 p-2">
        ${link('data-rd="report"', "Report a day")}
        ${link('data-rd="edit"', "Edit my sales details")}
        ${codesOn() ? link('data-rd="mycode"', "My recovery code") : ""}
      </div>`);
    renderNote(false);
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
    if (a === "setup-no") { setSetup({ outcome: "declined" }); endFlow(); C.closeWindow(); return toast("No problem. If you change your mind, tap YOUR DAYS at the bottom of the calendar."); }
    if (a === "code-save") return saveCode();
    if (a === "code-skip") return next();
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
    if (a === "method") return methodWindow(t.dataset.key);
    if (a === "done") { endFlow(); return C.closeWindow(); }
    if (a === "report-recent") { endFlow(); C.closeWindow(); if (!C.showFirstQuestion()) toast("You've reported every recent day. Tap any day on the calendar to report it."); else ls.set(C.K.day, C.todayKey()); return; }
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
  }
  function onInput(e) {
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
    hooks.noteHtml = noteHtml;
    hooks.afterThanks = () => renderNote(true);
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
  }

  return { on, start, _model: model, _details: details, _bandValue: bandValue, _reportWeight: reportWeight, _twoWeeks: () => twoWeeks(model()), _config: REDESIGN };
})();
