// Vendor check-ins: a short "how was business?" question for returning visitors, at most once a day.
// Answers are anonymous: a random ID made once per browser, the date rated and the answer. No name,
// email, IP address or sales amounts. They're kept on the device and, once the Google Form below is
// set up, sent to it. The calendar shows each day's totals from the Sheet's published Summary tab.

// ======================= CHECK-IN SETTINGS: fill these in after setting up the Google Form ==========
// Leave them blank and answers stay on each vendor's device only (and day summaries stay hidden).
const CHECKIN_CONFIG = {
  // The form's response URL: https://docs.google.com/forms/d/e/<FORM_ID>/formResponse
  formUrl: "https://docs.google.com/forms/d/e/1FAIpQLScL_DHqeRLfR2VW1dEG6nW5odupKLWzQCLd_8yFlpKLCdMMJw/formResponse",
  // Entry IDs from the form's pre-filled link, e.g. "entry.1234567890"
  entries: {
    vendorId: "entry.84823523",   // Vendor ID
    date: "entry.434026411",      // Date rated
    answer: "entry.248032330",    // Answer
    weekday: "entry.185419435",   // Weekday
    month: "entry.737709073",     // Month
    timing: "entry.41088056",     // Same day or looking back
    version: "entry.1952108551",  // App version
  },
  // File → Share → Publish to web → the Summary tab as CSV
  summaryCsvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRAriH_3oHykAi0JH0mqG0zOO5DuO2Z8vaYmJHndSGsgjDRCGi50sF_OdKkdLX7bc4wHqUiUXC2vToO/pub?gid=860494762&single=true&output=csv",
};
const APP_VERSION = "2026.10";
// ===================================================================================================

const Checkin = (() => {
  const K = { id: "fm:vendorId", day: "fm:checkinDay", answers: "fm:answers", outbox: "fm:outbox", summary: "fm:summaryCache", caughtUp: "fm:caughtUp" };
  const ANSWERS = [
    { code: "1", label: "It was very busy", short: "very busy" },
    { code: "2", label: "It was somewhat busy", short: "somewhat busy" },
    { code: "3", label: null, short: "average" }, // "It was an average Tuesday in October"
    { code: "4", label: "It was somewhat slow", short: "somewhat slow" },
    { code: "5", label: "It was very slow", short: "very slow" },
    { code: "didn't work", label: null, short: "didn't work" }, // "I didn't work today/that day"
  ];
  const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  // The daily question offers today and the past RECENT_DAYS days. Any day from the calendar's first month on
  // (FIRST_MONTH in app.js) can be reported from the calendar itself: in pick-a-day mode or from the day's details.
  const MIN_FOR_SUMMARY = 3, NOTE_AFTER = 10, RECENT_DAYS = 14, EVENING_HOUR = 16;
  // Your days names a pattern only once it has this many days of each kind to compare (Adam, 2026-11-18; was 2)
  const MIN_DAYS = 4;
  const firstDay = () => `${FIRST_MONTH}-01`;
  const formReady = () => !!(CHECKIN_CONFIG.formUrl && Object.values(CHECKIN_CONFIG.entries).every(Boolean));
  // Set by assets/redesign.js on phones running the new version (2026-12); empty otherwise, so nothing changes.
  const hooks = {};

  const ls = {
    get(k, fallback = null) { try { const v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
  };
  const todayKey = () => toKey(new Date());
  const keyOffset = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return toKey(d); };
  const fmtLong = (key) => { const d = parseDate(key); return `${WEEKDAY[d.getDay()]}, ${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`; };

  function vendorId() {
    let id = ls.get(K.id);
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
      ls.set(K.id, id);
    }
    return id;
  }

  // ---------------------------------------------------------------- saving and sending

  function record(dateKey, code) {
    const d = parseDate(dateKey);
    const entry = {
      vendorId: vendorId(),
      date: dateKey,
      answer: code,
      weekday: WEEKDAY[d.getDay()],
      month: MONTHS_LONG[d.getMonth()],
      timing: dateKey === todayKey() ? "same day" : "looking back",
      version: hooks.version ? hooks.version() : APP_VERSION,
    };
    // Latest answer per date wins, on the device and (via the Summary formula) in the Sheet
    const answers = ls.get(K.answers, {});
    answers[dateKey] = { ...entry, at: new Date().toISOString() };
    ls.set(K.answers, answers);
    if (formReady()) {
      // A new answer goes to the front of the queue, ahead of any older ones still waiting
      const outbox = ls.get(K.outbox, []).filter((e) => e.date !== dateKey);
      outbox.unshift(entry);
      ls.set(K.outbox, outbox);
      flush();
    }
  }

  // Until the morning of 2026-11-30 the Google Form wasn't taking answers. The app can't see Google's reply, so each
  // answer left the queue as if it had been sent. Once per phone, every saved answer given before then is queued
  // again. (A day answered again since then holds the newer answer, which was sent, so it isn't queued.)
  const FORM_FIXED = Date.parse("2026-11-30T12:00:00Z"); // 6 AM Central
  function queueMissedAnswers() {
    if (!formReady() || ls.get(K.caughtUp)) return;
    const outbox = ls.get(K.outbox, []);
    const waiting = new Set(outbox.map((e) => e.date));
    for (const a of Object.values(ls.get(K.answers, {}))) {
      if (!a || !a.date || waiting.has(a.date) || Date.parse(a.at) >= FORM_FIXED) continue;
      const { at, ...entry } = a;
      outbox.push(entry);
    }
    ls.set(K.outbox, outbox);
    ls.set(K.caughtUp, new Date().toISOString());
  }

  // Send anything waiting, one at a time and a second apart (a phone catching up may have dozens). The queue is read
  // again before each send, so an answer given meanwhile goes next. Failures (e.g. offline) stay queued for the next visit.
  const SEND_GAP_MS = 1000;
  const sameEntry = (a, b) => a.date === b.date && a.answer === b.answer && a.vendorId === b.vendorId;
  let flushing = false;
  async function flush() {
    if (!formReady() || flushing) return;
    flushing = true;
    const tried = [];
    try {
      for (;;) {
        if (tried.length) await new Promise((r) => setTimeout(r, SEND_GAP_MS));
        const entry = ls.get(K.outbox, []).find((e) => !tried.some((t) => sameEntry(t, e)));
        if (!entry) break;
        tried.push(entry);
        const body = new URLSearchParams();
        for (const [field, id] of Object.entries(CHECKIN_CONFIG.entries)) body.append(id, entry[field] ?? "");
        try {
          await fetch(CHECKIN_CONFIG.formUrl, { method: "POST", mode: "no-cors", body });
          ls.set(K.outbox, ls.get(K.outbox, []).filter((e) => !sameEntry(e, entry)));
        } catch { break; } // network failure: try again next visit
      }
    } finally { flushing = false; }
  }

  // ---------------------------------------------------------------- daily summaries (published Summary tab)

  let summary = null; // "YYYY-MM-DD" → { "1": n, ..., "didn't work": n }

  function parseCsv(text) {
    const rows = []; let row = [], f = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  // Sheets may show dates as 2026-10-06 or 10/6/2026
  function sheetDate(s) {
    s = String(s || "").trim();
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
    if (m) return dateKey(+m[1], +m[2] - 1, +m[3]);
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
    return m ? dateKey(+m[3], +m[1] - 1, +m[2]) : null;
  }
  const normAnswer = (a) => { const s = String(a || "").trim().toLowerCase(); return /^[1-5]$/.test(s) ? s : s.startsWith("didn") ? "didn't work" : null; };

  async function loadSummary() {
    if (!CHECKIN_CONFIG.summaryCsvUrl) return;
    const cached = ls.get(K.summary);
    if (cached && Date.now() - cached.t < 60 * 60 * 1000) { summary = cached.data; return; }
    try {
      const res = await fetch(CHECKIN_CONFIG.summaryCsvUrl, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = {};
      for (const [d, a, n] of parseCsv(await res.text()).slice(1)) {
        const date = sheetDate(d), ans = normAnswer(a), count = Number(n);
        if (!date || !ans || !(count > 0)) continue;
        (data[date] ||= {})[ans] = (data[date][ans] || 0) + count;
      }
      summary = data;
      ls.set(K.summary, { t: Date.now(), data });
    } catch (e) { console.warn("Vendor summary unavailable:", e.message); if (cached) summary = cached.data; } // no signal: the last one
  }

  // "8 vendors answered: 3 very busy, 2 somewhat busy, 3 average." (only with at least 3 vendors who worked)
  function summaryHtml(key) {
    const s = summary && summary[key];
    if (!s) return "";
    const parts = ANSWERS.slice(0, 5).filter((a) => s[a.code]).map((a) => `${s[a.code]} ${a.short}`);
    const total = ANSWERS.slice(0, 5).reduce((n, a) => n + (s[a.code] || 0), 0);
    if (total < MIN_FOR_SUMMARY) return "";
    return `<div class="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 text-sm">
      <strong>${total} vendors answered:</strong> ${escapeHtml(parts.join(", "))}.</div>`;
  }

  // ---------------------------------------------------------------- the check-in window

  const box = () => document.getElementById("checkin-modal");
  // page: { key, again, from, fresh }: for the back button, which goes through these pages one by one (assets/back.js)
  function showWindow(html, page) {
    const m = box();
    if (typeof Back !== "undefined") Back.page(page);
    m.querySelector("[data-checkin-body]").innerHTML = html;
    m.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    // From the top: the first button may be far down, and on small phones the window would open scrolled to it (2026-12-28)
    const first = m.querySelector("[data-checkin-body] button");
    (first || m.querySelector("[data-checkin-close]")).focus({ preventScroll: true });
    m.scrollTop = 0;
  }
  function closeWindow() {
    box().classList.add("hidden");
    document.body.style.overflow = "";
  }

  const btn = (attrs, text, primary) => `<button type="button" ${attrs}
    class="w-full min-h-11 rounded-xl px-4 py-2.5 text-left text-base font-semibold ${primary ? "bg-emerald-800 text-white hover:bg-emerald-700" : "bg-stone-100 hover:bg-stone-200 text-stone-900"}">${text}</button>`;

  // Every answer compares the day with the vendor's usual day of that weekday in that month (Adam, 2026-12-21: one
  // vendor seemed to be rating how busy the day was in general)
  function answerButtons(key, current) {
    const d = parseDate(key);
    return `<p data-answer-lead class="mt-3 text-sm font-semibold text-stone-700">Compared with your usual ${WEEKDAY[d.getDay()]} in ${MONTHS_LONG[d.getMonth()]}:</p>
      <div class="mt-2 space-y-2">${ANSWERS.map((a) =>
      btn(`data-answer="${escapeHtml(a.code)}" data-date="${key}"${a.code === current ? ' aria-current="true"' : ""}`,
        escapeHtml(answerText(key, a.code)) + (a.code === current ? ' <span class="font-normal text-sm">(your answer)</span>' : ""), a.code === current)
    ).join("")}</div>`;
  }

  // Recent days not yet reported on this device: today and the past 14 days. The daily question offers these;
  // older days can still be reported from the calendar.
  function availableDays() {
    const done = ls.get(K.answers, {});
    const out = [];
    for (let n = 0; n <= RECENT_DAYS; n++) { const k = keyOffset(-n); if (k >= firstDay() && !done[k]) out.push(k); }
    return out; // most recent first
  }

  // After 4 PM: rate today. Before (or if today is already reported): offer to rate the last day they worked.
  // Returns false when there's nothing left to report.
  function showFirstQuestion() {
    const open = availableDays();
    if (!open.length) return false;
    if (new Date().getHours() >= EVENING_HOUR && open[0] === todayKey()) {
      showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">Did you work at the market today?</h2>${answerButtons(todayKey())}`, { key: "first", again: showFirstQuestion });
    } else {
      showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">How was your last day at the market?</h2>
        <p class="mt-2 text-sm text-stone-700">Would you like to share how your day was on the last day you worked? All submissions are anonymous, and no specific details are required. Sales patterns could help us to identify crowds that are more receptive to your merchandise, and we may be able to alert you to days with relevant events taking place downtown.</p>
        <div class="mt-4 grid grid-cols-2 gap-2">${btn('data-go="pick"', "Yes", true)}${btn('data-go="close"', "No")}</div>`, { key: "first", again: showFirstQuestion });
    }
    return true;
  }

  function showRateDay(key, from) { // from: what was open before it, for the back button
    const prev = ls.get(K.answers, {})[key];
    showWindow(`<h2 class="text-lg font-bold leading-snug pr-10">How was business on ${escapeHtml(fmtLong(key))}?</h2>
      ${prev ? `<p class="mt-2 text-sm text-stone-700">You answered: <strong>${escapeHtml(answerText(key, prev.answer))}</strong>. Pick a new answer to change it; it will replace your earlier one.</p>` : ""}
      ${answerButtons(key, prev && prev.answer)}`, { key: `rate:${key}`, again: () => showRateDay(key), from });
  }
  // Button wording for an answer code on a given day
  function answerText(key, code) {
    if (hooks.answerText) { const t = hooks.answerText(key, code); if (t) return t; }
    const d = parseDate(key), a = ANSWERS.find((x) => x.code === code);
    if (!a) return code;
    if (a.code === "3") return `It was an average ${WEEKDAY[d.getDay()]} in ${MONTHS_LONG[d.getMonth()]}`;
    if (a.code === "didn't work") return key === todayKey() ? "I didn't work today" : "I didn't work that day";
    return a.label;
  }

  // After every report: "Thanks!", then offer another day.
  function showThanks() {
    const rated = ratedDays().length;
    // The question that follows offers any day since the calendar's first month, even once every day of the past two
    // weeks is reported (Adam, 2026-11-30, 9:59 PM; it used to close by itself then, as there was no recent day left)
    showWindow(`<p class="text-2xl font-bold text-emerald-800">Thanks!</p>
      <div data-later class="opacity-0 transition-opacity duration-500">
        ${hooks.thanksNote ? `<div data-your-days class="mt-3 rounded-xl bg-stone-50 p-3 text-sm">${hooks.thanksNote()}</div>`
          : rated >= NOTE_AFTER ? `<div data-your-days class="mt-3 rounded-xl bg-stone-50 p-3 text-sm">${historyIn() ? yourDaysHtml(true) : LOOKING_BACK}</div>` : ""}
        <p class="mt-4 text-base font-semibold">Would you like to share your experience from any other day?</p>
        <div class="mt-3 grid grid-cols-2 gap-2">${btn('data-go="pick"', "Yes", true)}${btn('data-go="close" data-thanks-no', "No")}</div>
        ${hooks.thanksTip ? hooks.thanksTip() : ""}
      </div>`, { fresh: true });
    setTimeout(() => { const el = box().querySelector("[data-later]"); if (el) el.classList.remove("opacity-0"); }, 900);
    updateYourDaysLink();
    if (!hooks.thanksNote && rated >= NOTE_AFTER) refreshNote(true);
  }

  // ---------------------------------------------------------------- pick-a-day mode

  // Any day from the calendar's first month through today can be chosen. With a day of the past two weeks still to
  // report, the calendar goes to this month and points at the most recent one; once those are all reported, it stays
  // on the month being viewed (someone working through an older month carries on there) and just says to tap a day.
  const PICK_RECENT = `${tapWords("Tap")} the most recent day you worked. <span class="font-normal text-emerald-200">(Or any earlier day: ‹ goes back a month. ✓ = reported; ${tapWords("tap")} it to change your answer.)</span>`;
  const PICK_ANY = `${tapWords("Tap")} any day you'd like to report. <span class="font-normal text-emerald-200">(‹ goes back a month. ✓ = reported; ${tapWords("tap")} it to change your answer.)</span>`;
  async function startPicking() {
    closeWindow();
    const open = availableDays(); // the past two weeks' days not yet reported, most recent first
    state.pick = { from: firstDay(), to: todayKey(), done: new Set(Object.keys(ls.get(K.answers, {}))) };
    const banner = document.getElementById("pick-banner");
    banner.querySelector("p").innerHTML = open.length ? PICK_RECENT : PICK_ANY;
    banner.classList.remove("hidden");
    if (open.length && state.offset !== 0) await showMonth(0); else renderCalendar();
    const caption = tapWords(open.length ? "Tap the most recent day you worked." : "Tap any day you'd like to report.");
    Tour.run(async (signal) => {
      if (Tour.reducedMotion() || !open.length) { Tour.showCaption(caption); await Tour.sleep(3000, signal); return; }
      await Tour.sleep(300, signal);
      // Point at the most recent day not yet reported (it may be in last month)
      if (!document.querySelector(`[data-date="${open[0]}"]`)) await showMonth(-1);
      await Tour.pointTo(`[data-date="${open[0]}"]`, signal);
      Tour.showCaption(caption);
      await Tour.sleep(2500, signal);
    });
  }
  function stopPicking() {
    Tour.stop();
    state.pick = null;
    document.getElementById("pick-banner").classList.add("hidden");
    if (typeof Back !== "undefined") Back.soon();
    renderCalendar();
  }
  // Any day in the window can be picked; picking a reported day amends that answer.
  const canPick = (key) => !!state.pick && key >= state.pick.from && key <= state.pick.to;
  function pickDay(key) {
    if (!canPick(key)) return;
    stopPicking();
    showRateDay(key, startPicking);
  }

  // ---------------------------------------------------------------- "Your days" note (worked out on the device)

  const ratedDays = () => Object.values(ls.get(K.answers, {})).filter((a) => /^[1-5]$/.test(a.answer));

  // The note uses every day the vendor has rated, so it opens the calendar and weather of each month those days
  // fall in. Months already open come from memory; the others load once, and a month that failed to load is tried
  // again next time.
  const ratedMonths = () => [...new Set(ratedDays().map((a) => a.date.slice(0, 7)))];
  const historyIn = () => ratedMonths().every((month) => (cache.get(month) || {}).ok);
  async function loadHistory() {
    await Promise.allSettled(ratedMonths().map(async (month) => {
      if (cache.has(month) && !cache.get(month).ok) cache.delete(month);
      const [y, m] = month.split("-").map(Number);
      await loadMonth(y, m - 1);
      if (typeof Weather !== "undefined") { await Weather.load(); await Weather.ensureMonth(month); }
    }));
  }
  const LOOKING_BACK = `<p class="text-stone-500">Looking back over your days…</p>`;
  // Fill in the note once every rated day's month is in. Until then the window says it's looking back: worked out
  // from only the months already open (often just this one), the note used to swing from one view to the next
  // (fixed 2026-11-28). After 20 seconds it shows what it has, and says how many days that covers.
  async function refreshNote(short) {
    const render = () => { const el = box().querySelector("[data-your-days]"); if (el && !box().classList.contains("hidden")) el.innerHTML = yourDaysHtml(short); };
    const done = loadHistory();
    await Promise.race([done, new Promise((r) => setTimeout(r, 20000))]);
    render();
    done.then(render);
  }
  const busyScore = (a) => 6 - Number(a.answer); // 5 = very busy … 1 = very slow

  // Market visitors, kinds of events and rain for a date, from the month files and weather already loaded.
  function dayFacts(key) {
    const res = cache.get(key.slice(0, 7));
    let mv = null, top = null, cats = [];
    if (res && res.ok) {
      const [y, m] = key.split("-").map(Number);
      const market = res.json.events.some(hasMarketFigures);
      const day = (market ? indexByDayMarket : indexByDay)(res.json.events, y, m - 1)[key];
      if (day) {
        mv = market ? day.total : null;
        cats = Object.entries(day.cats).sort((a, b) => b[1] - a[1]).map(([c]) => c);
        top = cats.find((c) => c !== "Miscellaneous") || cats[0] || null;
      }
    }
    const w = weatherFor(key);
    const rain = w && w.kind !== "typical" ? (w.kind === "observed" ? (w.rain ?? 0) >= 0.05 : (w.marketRainChance ?? w.rainChance ?? 0) >= 60) : null;
    return { mv, top, cats, rain, loaded: !!(res && res.ok) };
  }

  function yourDaysHtml(short) {
    const rated = ratedDays();
    if (rated.length < NOTE_AFTER) return `<p>Rate about ${NOTE_AFTER} days and this note will show how your busy and slow days lined up with the calendar.</p>`;
    const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    const facts = rated.map((a) => ({ a, s: busyScore(a), ...dayFacts(a.date) }));
    const busy = facts.filter((f) => f.s >= 4), slow = facts.filter((f) => f.s <= 2);
    const lines = [];
    // Market visitors
    const mvB = busy.map((f) => f.mv).filter((v) => v !== null), mvS = slow.map((f) => f.mv).filter((v) => v !== null);
    const mvBusy = mvB.length >= MIN_DAYS && mvS.length >= MIN_DAYS ? avg(mvB) : null, mvSlow = mvBusy === null ? null : avg(mvS);
    const near100 = (x) => (Math.round(x / 100) * 100).toLocaleString();
    if (mvBusy !== null && mvSlow !== null) {
      lines.push(mvBusy > mvSlow * 1.15
        ? `Your busy days lined up with higher market-visitor estimates (about ${near100(mvBusy)} vs ${near100(mvSlow)} on slow days).`
        : `Your busy and slow days had similar market-visitor estimates (about ${near100(mvBusy)} vs ${near100(mvSlow)}), so other things may matter more for your sales.`);
    }
    // Weekdays
    const byWd = {};
    for (const f of facts) (byWd[f.a.weekday] ||= []).push(f.s);
    const wds = Object.entries(byWd).filter(([, v]) => v.length >= MIN_DAYS).map(([w, v]) => [w, avg(v)]).sort((a, b) => b[1] - a[1]);
    let bestWd = null;
    if (wds.length >= 2) { bestWd = wds[0][0]; lines.push(`Best weekday for you so far: ${wds[0][0]}. Slowest: ${wds[wds.length - 1][0]}.`); }
    // Kinds of events
    const byCat = {};
    for (const f of facts) if (f.top) (byCat[f.top] ||= []).push(f.s);
    const cats = Object.entries(byCat).filter(([, v]) => v.length >= MIN_DAYS).map(([c, v]) => [c, avg(v)]).sort((a, b) => b[1] - a[1]);
    let bestCat = null;
    if (cats.length >= 2) { bestCat = cats[0][0]; lines.push(`Days led by ${cats[0][0]} were your busiest; days led by ${cats[cats.length - 1][0]} were slower.`); }
    // Rain
    const wet = facts.filter((f) => f.rain === true).map((f) => f.s), dry = facts.filter((f) => f.rain === false).map((f) => f.s);
    if (wet.length >= MIN_DAYS && dry.length >= MIN_DAYS) {
      const dw = avg(wet), dd = avg(dry);
      lines.push(dw < dd - 0.4 ? "Rainy days were noticeably slower for you." : dw > dd + 0.4 ? "Rain didn't hurt your sales; rainy days were actually busier." : "Rain didn't make much difference to your days.");
    }
    if (!lines.length) lines.push("Your answers don't show a clear pattern yet. Keep rating days and check back.");
    // Upcoming days that look like your best ones
    const upcoming = [];
    const tk = todayKey();
    for (const [month, res] of cache) {
      if (!res.ok) continue;
      const [y, m] = month.split("-").map(Number);
      const market = res.json.events.some(hasMarketFigures);
      const days = (market ? indexByDayMarket : indexByDay)(res.json.events, y, m - 1);
      for (const [key, day] of Object.entries(days)) {
        if (key <= tk) continue;
        const d = parseDate(key);
        const cats = Object.keys(day.cats);
        let score = 0;
        if (bestWd && WEEKDAY[d.getDay()] === bestWd) score += 2;
        if (bestCat && cats.includes(bestCat)) score += 2;
        if (market && mvBusy !== null && day.total >= mvBusy) score += 2;
        const w = weatherFor(key);
        if (w && w.kind === "forecast" && (w.marketRainChance ?? w.rainChance ?? 0) >= 60) score -= 1;
        if (score >= 2) upcoming.push({ key, score, total: day.total, market, top: Object.entries(day.cats).sort((a, b) => b[1] - a[1]).map(([c]) => c).find((c) => c !== "Miscellaneous") });
      }
    }
    upcoming.sort((a, b) => b.score - a.score || b.total - a.total);
    const list = upcoming.slice(0, short ? 3 : 5).sort((a, b) => a.key.localeCompare(b.key));
    // What the note is based on: every rated day, unless some months couldn't load just now
    const counted = facts.filter((f) => f.loaded).length, since = rated.map((a) => a.date).sort()[0];
    const basis = counted === rated.length
      ? `Based on all ${rated.length} days you've rated since ${fmtLong(since)}.`
      : `Based on ${counted} of the ${rated.length} days you've rated; the others couldn't load just now and will count next time.`;
    return `<p class="font-semibold">Your days (${rated.length} rated)</p>
      <ul class="mt-1 list-disc pl-5 space-y-1">${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>
      ${list.length ? `<p class="mt-2 font-semibold">Upcoming days that look like your best ones:</p>
        <ul class="mt-1 list-disc pl-5 space-y-0.5">${list.map((u) => `<li>${escapeHtml(fmtLong(u.key))}${u.market ? ` (~${formatAttendance(u.total)} market visitors${u.top ? `, ${escapeHtml(u.top)}` : ""})` : u.top ? ` (${escapeHtml(u.top)})` : ""}</li>`).join("")}</ul>` : ""}
      <p class="mt-2 text-xs text-stone-500">${escapeHtml(basis)} Worked out on this device from your own answers; nothing here is sent anywhere.</p>`;
  }

  // In a day's details (any day from the calendar's first month through today): report that day, or change the
  // earlier answer.
  function dayActionHtml(key) {
    if (key < firstDay() || key > todayKey()) return "";
    const prev = ls.get(K.answers, {})[key];
    if (!prev && key === todayKey() && new Date().getHours() < EVENING_HOUR) return ""; // the day isn't over: the same hour as on Estimated Sales
    return `<button type="button" data-report="${key}" class="w-full min-h-11 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3 py-2 text-left text-sm text-emerald-900">
      ${prev ? `✓ You reported: <strong>${escapeHtml(answerText(key, prev.answer))}</strong> · <span class="underline">Change</span>`
        : `<strong>Did you work this day?</strong> <span class="underline">Report how business was</span>`}</button>`;
  }
  function reportFromDetails(key) {
    const day = !document.getElementById("modal").classList.contains("hidden");
    closeModal();
    showRateDay(key, day ? () => openModal(key) : null);
  }

  function showYourDays() {
    if (hooks.yourDays) return hooks.yourDays();
    const enough = ratedDays().length >= NOTE_AFTER;
    showWindow(`<h2 class="text-lg font-bold pr-10">Your days</h2><div class="mt-2 text-sm" data-your-days>${enough ? LOOKING_BACK : yourDaysHtml(false)}</div>`, { key: "your-days", again: showYourDays });
    if (enough) refreshNote(false);
  }
  function updateYourDaysLink() {
    const link = document.getElementById("your-days-link");
    if (link) link.classList.toggle("hidden", !hooks.yourDays && ratedDays().length < NOTE_AFTER);
  }
  // The ✕, the backdrop and Escape: the new version's setup can note the close first
  function requestClose() {
    if (hooks.onClose && hooks.onClose() === false) return;
    closeWindow();
  }

  // ---------------------------------------------------------------- wiring

  function wire() {
    const m = box();
    m.addEventListener("click", (e) => {
      if (e.target.closest("[data-checkin-close]") || e.target.hasAttribute("data-checkin-backdrop")) return requestClose();
      const ans = e.target.closest("[data-answer]");
      if (ans) {
        record(ans.dataset.date, ans.dataset.answer);
        if (hooks.afterReport && hooks.afterReport(ans.dataset.date, ans.dataset.answer)) return;
        return showThanks();
      }
      const go = e.target.closest("[data-go]");
      // No after a report: the app tip may take the window once more (assets/appmode.js, hooks.afterThanksNo)
      if (go && go.hasAttribute("data-thanks-no") && hooks.afterThanksNo && hooks.afterThanksNo()) return;
      if (go) return go.dataset.go === "pick" ? startPicking() : closeWindow();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!m.classList.contains("hidden")) requestClose();
      else if (state.pick) stopPicking();
    });
    document.getElementById("pick-cancel").addEventListener("click", stopPicking);
    const link = document.getElementById("your-days-link");
    if (link) link.addEventListener("click", showYourDays);
    updateYourDaysLink();
  }

  // Returning visitors: at most once a day per device, and not again that day once shown.
  function maybeShow() {
    if (ls.get(K.day) === todayKey()) return;
    if (showFirstQuestion()) ls.set(K.day, todayKey());
  }

  wire();
  queueMissedAnswers();
  flush();
  loadSummary();

  return { maybeShow, pickDay, canPick, stopPicking, summaryHtml, dayActionHtml, reportFromDetails, showYourDays, _yourDaysHtml: yourDaysHtml, _record: record, _loadHistory: loadHistory,
    // For assets/redesign.js
    _api: { hooks, ls, K, showWindow, closeWindow, btn, ratedDays, dayFacts, loadHistory, startPicking, vendorId, fmtLong, todayKey, keyOffset,
      ANSWERS, WEEKDAY, NOTE_AFTER, MIN_DAYS, showThanks, showFirstQuestion, updateYourDaysLink, box } };
})();
