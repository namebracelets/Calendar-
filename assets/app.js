// French Market foot-traffic calendar. Loads events-YYYY-MM.json for the selected month.

const MONTHS_LONG = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const WEEKDAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const MAX_MOBILE_BADGES = 3;

const today = new Date();
// The ‹ and › beside the month's name, and swipes on the calendar, step one month at a time: back to the calendar's
// first month (the oldest events-YYYY-MM.json) and forward to next month, or to the month after it once its file is
// up (the last-Monday update publishes it a few days early). Vendors can report any day from FIRST_MONTH on (checkin.js).
const FIRST_MONTH = "2026-09"; // August 2026 was removed (Adam, 2026-11-30): its calendar counted event attendance, not market visitors
const minOffset = () => { const [y, m] = FIRST_MONTH.split("-").map(Number); return Math.min(0, (y - today.getFullYear()) * 12 + (m - 1 - today.getMonth())); };
// market: true when the loaded month has estimated market visitors (the newer view).
// pick: { from, to } while a vendor is choosing a day to rate (check-in), else null.
const state = { offset: 0, data: null, days: {}, market: false, pick: null };
const cache = new Map();
// Months after next count only once their file has loaded; the next one is looked for whenever someone views a month
// from next month on. Basic forecasts can be published up to a year ahead (Adam, 2026-12-15).
const MAX_AHEAD = 12;
const maxOffset = () => { let k = 1; while (k < MAX_AHEAD) { const { y, m } = monthFor(k + 1); const r = cache.get(monthKey(y, m)); if (!(r && r.ok)) break; k++; } return k; };
// A tentative forecast month (published more than a month ahead): one note above the calendar, one in each day's details
const TENTATIVE_DAY_NOTE = `<div class="rounded-xl border-2 border-amber-300 bg-amber-50 text-amber-900 p-3 text-sm"><strong>Tentative and incomplete.</strong> This day was published more than a month in advance, so expect more events to be added and these estimates to change as the date gets closer.</div>`;
const isTentative = (key) => { const r = cache.get(String(key).slice(0, 7)); return !!(r && r.ok && r.json.tentative); };

// Bad hotel occupancy entries flagged by the admin import. date === null → shown above the month.
const occupancyIssues = () => (state.data && state.data.hotelOccupancyIssues) || [];
const issuesFor = (key) => occupancyIssues().filter((i) => i.date === key);

const issueIcon = (size) => `<span class="inline-flex shrink-0 items-center justify-center rounded-full bg-red-600 text-white font-black leading-none ${size}" aria-hidden="true">!</span>`;

// Red box explaining bad hotel occupancy entries: which entry, what's wrong, how to fix it.
function issuesBoxHtml(issues, heading) {
  return `<div class="rounded-xl border border-red-300 bg-red-50 text-red-900 p-3 text-sm">
    <p class="flex items-center gap-2 font-bold">${issueIcon("w-5 h-5 text-xs")} ${escapeHtml(heading)}</p>
    ${issues.map((i) => `<div class="mt-2">
      <p>Entry <code class="rounded bg-white/80 px-1 font-semibold">${escapeHtml(i.entry)}</code>: ${escapeHtml(i.problem)}</p>
      ${i.fix ? `<p class="text-xs text-red-800 mt-0.5"><strong>How to fix:</strong> ${escapeHtml(i.fix)}</p>` : ""}
    </div>`).join("")}
  </div>`;
}

// Estimated hotel occupancy (%) for a date in the loaded month, or null.
function occupancyFor(key) {
  const v = state.data && state.data.hotelOccupancy ? state.data.hotelOccupancy[key] : undefined;
  return v === undefined ? null : v;
}

const $ = (id) => document.getElementById(id);

// Weather is optional: if weather.js didn't load or a service fails, everything works without it.
const weatherFor = (key) => { try { return typeof Weather !== "undefined" ? Weather.get(key) : null; } catch { return null; } };
function weatherIconHtml(w, cls) {
  if (!w) return "";
  const what = w.kind === "typical" ? `Typical: ${w.text}` : w.kind === "observed" ? `Observed: ${w.text}` : `Forecast: ${w.text}`;
  return `<span class="${cls} leading-none ${w.kind === "typical" ? "opacity-40" : ""}" title="${escapeHtml(what)}" aria-hidden="true">${w.icon}</span>`;
}

function monthFor(offset) {
  const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  return { y: d.getFullYear(), m: d.getMonth() };
}

// ---------- Data loading ----------

async function loadMonth(y, m) {
  const key = monthKey(y, m);
  if (cache.has(key)) return cache.get(key);
  const url = `${DATA_PATH}events-${key}.json`;
  let result, unpublished = false;
  try {
    const res = await fetch(url, { cache: "no-cache" });
    unpublished = res.status === 404;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = normalizeMonthFile(await res.json());
    if (!json) throw new Error("No events list found in file");
    result = { ok: true, json };
  } catch (err) {
    console.warn(`Could not load ${url}:`, err);
    result = { ok: false, unreachable: !unpublished };
  }
  // A month that couldn't be reached (no signal) isn't remembered as missing, so the next tap tries again
  if (result.ok || unpublished) cache.set(key, result);
  return result;
}

// The files behind each month the calendar can show, which assets/appmode.js saves for opening with no signal (Adam,
// 2026-12-24, 11:30 PM). They're only saved there, not loaded: the estimates look at every month in `cache`.
const monthFiles = (offset) => {
  const { y, m } = monthFor(offset), key = monthKey(y, m);
  return [`${DATA_PATH}events-${key}.json`, ...(offset <= 0 ? [`${DATA_PATH}weather/station-${key}.json`] : [])];
};

// Market-visitor view: { "YYYY-MM-DD": { total: market visitors, downtown: attendees,
//   cats: { name: market visitors }, items: [{ ev, att, mv }] } }. mv is null when the event has no
// market figures; an event with 0 market visitors on a day isn't listed that day at all.
function indexByDayMarket(events, y, m) {
  const prefix = monthKey(y, m) + "-";
  const days = {};
  for (const ev of events) {
    const cat = findCategory(ev.category) || findCategory("Miscellaneous");
    ev._cat = cat;
    const att = dailyBreakdown(ev);
    const mvMap = dailyMarketBreakdown(ev);
    const keys = new Set([...Object.keys(att), ...Object.keys(mvMap || {})]);
    for (const day of keys) {
      if (!day.startsWith(prefix)) continue;
      const a = Number(att[day]) || 0;
      const mv = mvMap ? Number(mvMap[day]) || 0 : null;
      if (mv !== null ? mv <= 0 : a <= 0) continue;
      const d = (days[day] ||= { total: 0, downtown: 0, cats: {}, items: [] });
      d.downtown += a;
      if (mv > 0) { d.total += mv; d.cats[cat.name] = (d.cats[cat.name] || 0) + mv; }
      d.items.push({ ev, att: a, mv });
    }
  }
  return days;
}

// Market visitors with the weather (Adam, 2026-12-24): for today, the next 13 days and past days, each listing's market
// visitors move with the weather (Redesign.visitorWeather: by who they are, against the month's usual weather, a
// forecast counting less the further ahead it is). Later days, and days whose weather isn't in yet, stay as published.
// The published figures stay on the day (usual) and on each listing (it.usual); the month files never change.
function withWeather(key, day) {
  if (!day || !state.market || typeof Redesign === "undefined" || !Redesign.visitorWeather) return day;
  let vw = null;
  try { vw = Redesign.visitorWeather(key, day.items); } catch (e) { console.warn("Weather for market visitors:", e); }
  if (!vw) return day;
  const cats = {};
  let total = 0;
  const items = day.items.map((it, i) => {
    if (!(it.mv > 0)) return it;
    const f = Math.abs(vw.factors[i] - 1) < 0.005 ? 1 : vw.factors[i], mv = Math.max(1, Math.round(it.mv * f));
    total += mv;
    cats[it.ev._cat.name] = (cats[it.ev._cat.name] || 0) + mv;
    return { ...it, mv, usual: it.mv };
  });
  return { ...day, items, cats, total, usual: day.total, vw };
}

// Build { "YYYY-MM-DD": { total, cats: { name: sum }, items: [{ev, att}] } } for the given month.
function indexByDay(events, y, m) {
  const prefix = monthKey(y, m) + "-";
  const days = {};
  for (const ev of events) {
    const cat = findCategory(ev.category) || findCategory("Miscellaneous");
    ev._cat = cat;
    for (const [day, raw] of Object.entries(dailyBreakdown(ev))) {
      const att = Number(raw) || 0;
      if (!day.startsWith(prefix) || att <= 0) continue;
      const d = (days[day] ||= { total: 0, cats: {}, items: [] });
      d.total += att;
      d.cats[cat.name] = (d.cats[cat.name] || 0) + att;
      d.items.push({ ev, att });
    }
  }
  return days;
}

// ---------- Rendering ----------

function renderNav() {
  document.querySelectorAll(".month-btn").forEach((btn) => {
    const off = Number(btn.dataset.offset);
    const { m } = monthFor(off);
    const active = off === state.offset;
    btn.className = "month-btn rounded-lg py-1.5 px-1 text-xs sm:text-sm font-semibold leading-tight transition " +
      (active ? "bg-white text-emerald-900 shadow" : "bg-emerald-800 text-white hover:bg-emerald-700");
    btn.setAttribute("aria-pressed", String(active));
    const label = off < 0 ? "◄ Last Month" : off > 0 ? "Next Month ►" : "This Month";
    btn.innerHTML = `${label}<span class="block text-[10px] sm:text-xs font-normal ${active ? "text-emerald-700" : "text-emerald-200"}">${MONTHS_LONG[m]}</span>`;
  });
  // ‹ and › beside the month's name (months older than last month have no button of their own)
  const step = (el, off, ok, none) => {
    if (!el) return;
    const { y, m } = monthFor(off);
    el.disabled = !ok;
    el.setAttribute("aria-label", ok ? `${off < state.offset ? "Earlier" : "Later"} month: ${MONTHS_LONG[m]} ${y}` : none);
    el.title = el.getAttribute("aria-label");
  };
  step($("month-prev"), state.offset - 1, state.offset > minOffset(), "No earlier months");
  step($("month-next"), state.offset + 1, state.offset < maxOffset(), "No later months yet");
  if (state.offset >= 1 && state.offset < MAX_AHEAD) {
    const at = state.offset, { y, m } = monthFor(at + 1);
    if (!cache.has(monthKey(y, m))) loadMonth(y, m).then((r) => { if (r.ok && state.offset === at) renderNav(); });
  }
}

// One month back or forward (‹ ›, swipes). Past either end, the calendar gives a small bump instead.
function stepMonth(dir) {
  const to = state.offset + dir;
  if (to < minOffset() || to > maxOffset()) return moveCalendar([0, -dir * 14, 0], 260);
  showMonth(to);
}
// A short slide of the calendar: in from the side the new month comes from, or the bump at either end.
function moveCalendar(xs, ms) {
  const cal = $("calendar");
  if (!cal.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  cal.animate(xs.map((x, i) => ({ transform: `translateX(${x}px)`, opacity: i === 0 && xs[0] ? 0.35 : 1 })), { duration: ms, easing: "ease-out" });
}

function renderLegend() {
  $("legend").innerHTML = CATEGORIES.map((c) =>
    `<span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.badge}">${escapeHtml(c.name)}</span>`
  ).join("");
}

// Market-visitor view shading: 3K, 6K, 9K, 12K+ market visitors, lightest to darkest.
function marketHeatClass(total) {
  if (total >= 12000) return "bg-amber-300";
  if (total >= 9000) return "bg-amber-200";
  if (total >= 6000) return "bg-amber-100";
  if (total >= 3000) return "bg-amber-50";
  return "bg-white";
}

const LEGEND_NOTE_ATTENDANCE = "Badges show estimated attendance for that day, rounded (under 1,000 → nearest 100; 1,000+ → nearest 1K). Darker day shading = bigger total crowd. Tap any day for details, or swipe sideways for other months.";
const LEGEND_NOTE_MARKET = "Badges show estimated market visitors: people likely to walk through the Farmers and Flea Market sheds during market hours because of each kind of event, rounded (under 1,000 → nearest 100; 1,000+ → nearest 1K). Darker shading = more market visitors (3K, 6K, 9K, 12K+). Tap any day for details, or swipe sideways for other months.";

function heatClass(total) {
  if (total >= 50000) return "bg-amber-200";
  if (total >= 15000) return "bg-amber-100";
  if (total >= 3000) return "bg-amber-50";
  return "bg-white";
}

function badgeHtml(catName, att, idx) {
  const c = findCategory(catName);
  const n = formatAttendance(att);
  const hideOnMobile = idx >= MAX_MOBILE_BADGES ? "hidden sm:flex" : "flex";
  return `<span data-cat="${escapeHtml(c.name)}" title="${escapeHtml(n + " " + c.name)}"
      class="badge ${hideOnMobile} w-full min-w-0 flex-col sm:flex-row items-center sm:items-stretch rounded-md sm:rounded-full px-0.5 sm:px-1.5 py-px font-semibold leading-none sm:leading-tight ${c.badge}">
      <span class="b-num sm:hidden text-[10px]" style="--chars:${n.length}">${n}</span>
      <span class="b-lbl sm:hidden text-[8px] font-medium tracking-tight overflow-hidden whitespace-nowrap max-w-full" style="--chars:${c.short.length}">${escapeHtml(c.short)}</span>
      <span class="b-one sm:hidden" style="--chars:${n.length + 1 + c.short.length}">${n} <span class="font-medium">${escapeHtml(c.short)}</span></span>
      <span class="hidden sm:block truncate text-[11px]">${n} ${escapeHtml(c.name)}</span>
    </span>`;
}

// In place of a month: not published yet, or out of reach right now (no signal, and not saved on this device)
function noMonthHtml(y, m) {
  const [what, then] = state.unreachable
    ? [`${MONTHS_LONG[m]} ${y} couldn't be loaded, and it isn't saved on this device yet.`, "Once you have a signal, tap the month again."]
    : [`Data for ${MONTHS_LONG[m]} ${y} is currently being audited and will be available shortly.`, "Check back soon, or view another month using the buttons above."];
  return `<div class="px-6 py-16 text-center"><div class="text-4xl mb-3">🗓️</div>
      <p class="text-base sm:text-lg font-semibold text-stone-800">${what}</p>
      <p class="text-sm text-stone-500 mt-2">${then}</p></div>`;
}

// The empty squares after a month's last day. A February that fills four weeks exactly (the 1st on a Sunday, not a leap
// year: 2026, 2037, 2043) gets one week of them, so the drifting windows have somewhere to be (Adam, 2026-12-26)
const blanksAfter = (first, count) => (7 - ((first + count) % 7)) % 7 || (first === 0 ? 7 : 0);

function renderCalendar() {
  const { y, m } = monthFor(state.offset);
  const cal = $("calendar");
  $("month-title").textContent = `${MONTHS_LONG[m]} ${y}`;
  $("month-total").textContent = "";
  $("updated").textContent = "";
  $("sample-banner").classList.add("hidden");
  $("tentative-banner").classList.add("hidden");
  $("issue-banner").classList.add("hidden");
  $("legend-note").textContent = tapWords((state.market ? LEGEND_NOTE_MARKET : LEGEND_NOTE_ATTENDANCE).replace(", or swipe sideways for other months", BY_MOUSE ? "" : "$&"));

  if (!state.data && !state.pick) {
    cal.innerHTML = noMonthHtml(y, m);
    fitToScreen();
    return;
  }

  const json = state.data || { events: [] }; // while picking a day, a month without a file still shows its days
  if (json.sample) $("sample-banner").classList.remove("hidden");
  if (json.tentative) $("tentative-banner").classList.remove("hidden");
  const undated = occupancyIssues().filter((i) => !i.date);
  if (undated.length) {
    $("issue-banner").innerHTML = issuesBoxHtml(undated, `Hotel occupancy data problem${undated.length === 1 ? "" : "s"} (not shown on a day)`);
    $("issue-banner").classList.remove("hidden");
  }
  const upd = parseDate(json.lastUpdated);
  if (upd) $("updated").textContent = `Updated ${MONTHS_SHORT[upd.getMonth()]} ${upd.getDate()}`;

  const days = Object.fromEntries(Object.entries(state.days).map(([k, d]) => [k, withWeather(k, d)]));
  const entries = Object.entries(days);
  if (entries.length) {
    const [bKey, bDay] = entries.reduce((a, b) => (b[1].total > a[1].total ? b : a));
    if (bDay.total > 0) {
    const bd = parseDate(bKey);
    $("month-total").innerHTML = `Busiest: <strong>${MONTHS_SHORT[bd.getMonth()]} ${bd.getDate()}</strong> (~${formatAttendance(bDay.total)})`;
    }
  }

  const first = new Date(y, m, 1).getDay();
  const count = new Date(y, m + 1, 0).getDate();
  const todayKey = toKey(today);

  const trailing = blanksAfter(first, count), weeks = (first + count + trailing) / 7;
  let html = `<div class="cal-weekdays grid grid-cols-7 bg-stone-50 border-b border-stone-200 text-center text-[10px] sm:text-xs font-semibold text-stone-500 uppercase">
    ${WEEKDAYS.map((w) => `<div class="py-1.5">${w}</div>`).join("")}</div>
    <div class="cal-days grid grid-cols-7" style="--weeks:${weeks}">`;

  for (let i = 0; i < first; i++) html += `<div class="cal-pad border-b border-r border-stone-100 bg-stone-50/60 min-h-20 sm:min-h-28"></div>`;

  for (let d = 1; d <= count; d++) {
    const key = dateKey(y, m, d);
    const day = days[key];
    const occ = occupancyFor(key);
    const issues = issuesFor(key);
    const wx = weatherFor(key);
    const inWindow = !!state.pick && key >= state.pick.from && key <= state.pick.to;
    const reported = inWindow && state.pick.done && state.pick.done.has(key); // already reported: shown with ✓, not pickable
    const pickable = state.pick ? inWindow : null; // reported days can be picked again to change the answer
    const opens = pickable ?? (!!day || occ !== null || issues.length > 0 || !!wx); // occupancy, flags or weather still open a day
    const pickCls = pickable === null ? "" : pickable ? " ring-2 ring-inset ring-emerald-600" : " opacity-30";
    const isToday = key === todayKey;
    const cats = day ? Object.entries(day.cats).sort((a, b) => b[1] - a[1]) : [];
    const extra = cats.length - MAX_MOBILE_BADGES;

    html += `<button type="button" data-date="${key}"
        class="day-cell relative flex flex-col items-stretch gap-0.5 p-0.5 sm:p-1.5 min-h-20 sm:min-h-28 min-w-0 text-left border-b border-r border-stone-100 ${day ? (state.market ? marketHeatClass : heatClass)(day.total) + (opens ? " hover:brightness-95 cursor-pointer" : " cursor-default") : opens ? "bg-white cursor-pointer" : "bg-white cursor-default"}${pickCls}"
        ${opens ? "" : 'tabindex="-1"'}${pickable === false ? ' aria-disabled="true"' : ""} aria-label="${MONTHS_LONG[m]} ${d}${day ? state.market ? `, about ${formatAttendance(day.total)} market visitors` : `, about ${formatAttendance(day.total)} expected` : ", no tracked events"}${occ !== null ? `, estimated hotel occupancy ${occ}%` : ""}${issues.length ? ", hotel occupancy data problem" : ""}">
      <div class="flex items-center justify-between gap-0.5 px-0.5">
        ${issues.length || wx || reported ? `<span class="flex items-center gap-0.5 min-w-0">` : ""}<span class="text-[11px] sm:text-sm font-semibold ${isToday ? "bg-emerald-800 text-white rounded-full w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center" : "text-stone-700"}">${d}</span>${issues.length ? issueIcon("w-4 h-4 sm:w-5 sm:h-5 text-[10px] sm:text-xs") : ""}${weatherIconHtml(wx, "text-[10px] sm:text-sm")}${reported ? `<span class="text-[11px] sm:text-sm font-black text-emerald-700" title="Already reported">✓</span>` : ""}${issues.length || wx || reported ? `</span>` : ""}
        ${day && day.total > 0 ? `<span class="hidden sm:inline text-[10px] font-semibold text-stone-500">~${formatAttendance(day.total)}</span>` : ""}
        ${cats.length ? `<span class="more-top sm:hidden font-semibold text-stone-500" data-extra="${Math.max(0, extra)}">+${extra}</span>` : ""}
      </div>
      ${cats.map(([name, att], i) => badgeHtml(name, att, i)).join("")}
      ${cats.length ? `<span class="more-bottom ${extra > 0 ? "" : "hidden "}sm:hidden mt-auto text-[9px] text-stone-500 font-medium px-0.5" data-extra="${Math.max(0, extra)}">+${extra} more</span>` : ""}
    </button>`;
  }

  for (let i = 0; i < trailing; i++) html += `<div class="cal-pad border-b border-r border-stone-100 bg-stone-50/60 min-h-20 sm:min-h-28"></div>`;
  html += `</div>`;
  cal.innerHTML = html;
  fitToScreen();
  // The page's styles are built in the browser and can reach new badges a moment late: measure again then
  requestAnimationFrame(() => requestAnimationFrame(fitToScreen));
  setTimeout(fitToScreen, 300);
}

// ---------- Phones: fit the whole page on one screen ----------
// On phone-width screens the page is sized to the screen's height (body.fit, styles in index.html): the header,
// month buttons, calendar and Categories key all show without scrolling, and the day squares share the space left.
// The space is shared out in this order:
//  1. Badges: each day shows as many as fit in its square, and "+N more" only for the ones that don't. One badge
//     style is used for the whole month (two-line badges, one-line badges, or smaller one-line text with "+N"
//     beside the date): of the styles that show the most badges, the one with the largest text once it's grown.
//  2. The badges and dates grow (up to BADGE_GROW_MAX) until the busiest day's square is full.
//  3. Room still left over makes the header, month title and Categories key bigger (up to PAGE_GROW_MAX).
// Anything added to the page later just leaves less room: the same steps shrink things back to fit.
// If a day can't show at least two badges (a very short screen, or banners taking room), the page goes back to
// normal scrolling, with three badges a day.
const FIT_MIN_ROW = 34; // px: the shortest week row that holds a date and two of the smallest badges
const BADGE_SIZES = [[], ["tier-one"], ["tier-one", "tier-tiny"]]; // classes on #calendar: largest first
const BADGE_GROW_MAX = 1.5, DATE_GROW_MAX = 1.3, PAGE_GROW_MAX = 1.4;
// Height the page should fill: the screen with the browser's address bar SHOWING ("small viewport", 100svh).
// Sizing to the current height instead (which grows when the bar hides) made the page exactly fill a bar-less
// screen, so it couldn't scroll and the address bar could get stuck hidden after turning the phone. If the bar is
// hidden, this just leaves a little room at the bottom. Browsers without 100svh use the current height.
function visibleHeight() {
  let probe = document.getElementById("svh-probe");
  if (!probe) {
    probe = document.createElement("div");
    probe.id = "svh-probe";
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
  }
  const svh = probe.offsetHeight; // 0 where 100svh isn't understood
  return svh > 0 ? Math.min(window.innerHeight, svh) : window.innerHeight;
}
function setFit(on) {
  document.body.classList.toggle("fit", on);
  document.documentElement.classList.toggle("fit-root", on);
}
function fitToScreen() {
  // Older browsers (without container queries, e.g. iOS 15) keep the normal scrolling page
  const canFit = !!(window.CSS && CSS.supports && CSS.supports("container-type", "size"));
  const phone = canFit && !!(window.matchMedia && matchMedia("(max-width: 639.98px)").matches);
  // Size the page to the visible screen (see visibleHeight). Phone browsers' own "screen height" (100vh, and on
  // some browsers 100dvh) can assume the address bar is hidden, which made the page about one address bar too
  // tall: the Categories note was cut off, or the page shifted and hid the weekday row.
  document.documentElement.style.setProperty("--app-h", `${visibleHeight()}px`);
  setFit(phone);
  if (!phone) return;
  if (window.scrollY) window.scrollTo(0, 0); // nothing to scroll in this layout; undo any shift
  const ones = document.querySelectorAll("#calendar .b-one");
  ones.forEach((s) => { s.style.fontSize = ""; });
  setGrow("--page-grow", 1);
  const cell = document.querySelector("#calendar .day-cell");
  const h = cell ? cell.getBoundingClientRect().height : 0;
  if (cell) { // the squares' inner width, which caps how big badge text can get (all squares are the same width)
    const cs = getComputedStyle(cell);
    document.getElementById("calendar").style.setProperty("--cell-w", `${(cell.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)).toFixed(2)}px`);
  }
  if (cell && (h < FIT_MIN_ROW || !fillScreen())) { setFit(false); resetNotes(); return; }
  // A one-line badge still too wide for its square (some phone fonts run wide) gets just enough smaller to fit
  ones.forEach((s) => {
    if (s.offsetParent === null || s.scrollWidth <= s.clientWidth + 0.5) return;
    const px = parseFloat(getComputedStyle(s).fontSize);
    s.style.fontSize = `${Math.max(5.5, (px * s.clientWidth) / s.scrollWidth * 0.97).toFixed(2)}px`;
  });
}
// The "+N" notes: count = how many of the day's badges aren't showing
function setNotes(day, count) {
  day.querySelectorAll(".more-top, .more-bottom").forEach((n) => {
    n.classList.toggle("fit-show", count > 0);
    const text = n.classList.contains("more-top") ? `+${count}` : `+${count} more`;
    if (count > 0 && n.textContent !== text) n.textContent = text;
  });
}
// Back to the scrolling page's notes (three badges a day, then "+N more")
function resetNotes() {
  document.querySelectorAll("#calendar .more-top, #calendar .more-bottom").forEach((n) => {
    const count = Number(n.dataset.extra);
    n.textContent = n.classList.contains("more-top") ? `+${count}` : `+${count} more`;
  });
}
// --page-grow is set on the page; the badge sizes only on the calendar, which is quicker to restyle
function setGrow(name, v, el = document.documentElement) { el.style.setProperty(name, v.toFixed(3)); }
let packed = ""; // the badge style, badge size and page size last laid out, so the same isn't laid out twice in a row
const packKey = (size, grow) => `${size}/${grow}/${document.documentElement.style.getPropertyValue("--page-grow")}`;
function ensurePacked(size, grow) { if (packed !== packKey(size, grow)) packBadges(size, grow); }
// Show as many badges in each day square as fit, in one badge style (an index into BADGE_SIZES) at one size
// (--badge-grow). Returns how many badges are left out, and ok = false if some day can't show two (or its only one).
function packBadges(size, grow) {
  const cal = document.getElementById("calendar");
  cal.classList.remove("tier-one", "tier-tiny");
  cal.classList.add(...BADGE_SIZES[size]);
  setGrow("--badge-grow", grow, cal);
  setGrow("--date-grow", Math.min(grow, DATE_GROW_MAX), cal);
  const days = [...cal.querySelectorAll(".day-cell")].filter((d) => d.querySelector(".badge"));
  // Every badge and note on, measure once, then keep the badges whose bottom edge leaves room inside the square
  // (and for the note below them, unless "+N" sits beside the date). Measuring each day separately was too slow.
  days.forEach((d) => { d.querySelectorAll(".badge").forEach((b) => b.classList.remove("fit-hide")); d.querySelectorAll(".more-top, .more-bottom").forEach((n) => n.classList.add("fit-show")); });
  const plans = days.map((d) => {
    const r = d.getBoundingClientRect(), cs = getComputedStyle(d);
    const bottom = r.top + d.clientTop + d.clientHeight - parseFloat(cs.paddingBottom) + 0.5;
    const note = d.querySelector(".more-bottom");
    const noteH = note && note.offsetParent ? note.getBoundingClientRect().height + parseFloat(cs.rowGap || 0) : 0;
    const ends = [...d.querySelectorAll(".badge")].map((b) => b.getBoundingClientRect().bottom);
    let shown = ends.length;
    if (ends[ends.length - 1] > bottom) {
      shown = 0;
      while (shown < ends.length && ends[shown] <= bottom - noteH) shown++;
    }
    return { d, total: ends.length, shown };
  });
  let hidden = 0, ok = true;
  for (const { d, total, shown } of plans) {
    d.querySelectorAll(".badge").forEach((b, i) => b.classList.toggle("fit-hide", i >= shown));
    setNotes(d, total - shown);
    hidden += total - shown;
    if (shown < Math.min(2, total)) ok = false;
  }
  packed = packKey(size, grow);
  return { size, grow, hidden, ok };
}
// The badges' average text size as shown (two-line badges: number and label), for comparing styles
function badgeTextSize() {
  const px = (el) => parseFloat(getComputedStyle(el).fontSize);
  const sizes = [...document.querySelectorAll("#calendar .badge")].filter((b) => b.offsetParent).map((b) => {
    const one = b.querySelector(".b-one");
    return one.offsetParent ? px(one) : (px(b.querySelector(".b-num")) + px(b.querySelector(".b-lbl"))) / 2;
  });
  return sizes.length ? sizes.reduce((a, b) => a + b, 0) / sizes.length : 0;
}
// The largest value in [lo, hi] for which works(value) is true (works(lo) is known to be true), to within ~5%
function largestThatWorks(lo, hi, works) {
  if (works(hi)) return hi;
  for (let i = 0; i < 4; i++) { const mid = (lo + hi) / 2; if (works(mid)) lo = mid; else hi = mid; }
  return lo;
}
// How much shorter the week rows could get with nothing in any square running out of room (px, all rows together)
function calendarSlack() {
  const cells = [...document.querySelectorAll("#calendar .day-cell")];
  if (!cells.length) return 0;
  let slack = Infinity;
  for (const d of cells) {
    const r = d.getBoundingClientRect();
    const kids = [...d.children].filter((k) => k.offsetParent && !k.classList.contains("more-bottom"));
    const note = d.querySelector(".more-bottom.fit-show");
    const used = Math.max(0, ...kids.map((k) => k.getBoundingClientRect().bottom)) + (note && note.offsetParent ? note.getBoundingClientRect().height + 1 : 0);
    slack = Math.min(slack, r.bottom - parseFloat(getComputedStyle(d).paddingBottom) - used, r.height - FIT_MIN_ROW);
  }
  const weeks = Number(document.querySelector("#calendar .cal-days").style.getPropertyValue("--weeks")) || 5;
  return Math.max(0, slack) * weeks;
}
// Steps 1–3 above. Returns false if the page should scroll instead.
function fillScreen() {
  if (!document.querySelector("#calendar .badge")) { // no badges this month: just let the page grow
    setGrow("--page-grow", largestThatWorks(1, PAGE_GROW_MAX, (g) => { setGrow("--page-grow", g); return calendarFits(); }));
    return true;
  }
  // 1. How many badges each style shows (the smallest style only matters if one-line badges leave some out)
  const counts = [];
  for (let size = 0; size < BADGE_SIZES.length; size++) {
    if (size === 2 && counts[1].hidden === 0) break;
    counts.push(packBadges(size, 1));
  }
  const usable = counts.filter((r) => r.ok);
  if (!usable.length) return false;
  const fewest = Math.min(...usable.map((r) => r.hidden));
  // 2. Grow each of those styles as far as it goes without leaving out more badges; keep the most readable
  let best = null;
  for (const r of usable.filter((r) => r.hidden === fewest)) {
    const grow = largestThatWorks(1, BADGE_GROW_MAX, (g) => packBadges(r.size, g).hidden <= fewest);
    ensurePacked(r.size, grow);
    const text = badgeTextSize();
    if (!best || text > best.text + 0.05) best = { size: r.size, grow, text, slack: calendarSlack() };
  }
  ensurePacked(best.size, best.grow);
  // 3. Grow the rest of the page into whatever room is left: estimate from the room left in the squares, then check
  // (text that wraps onto more lines makes it grow faster than the zoom, so a missed guess is corrected once)
  const grownHeight = () => [...document.querySelectorAll("body > header > div, body > main > div:first-child, #calendar .cal-weekdays, body > main > section")]
    .reduce((h, el) => h + el.getBoundingClientRect().height, 0);
  const before = grownHeight();
  if (best.slack > 2 && before > 0) {
    const works = (g) => { setGrow("--page-grow", g); return packBadges(best.size, best.grow).hidden <= fewest && calendarFits(); };
    let guess = Math.min(PAGE_GROW_MAX, 1 + (best.slack - 2) / before), page = guess;
    if (!works(guess)) {
      const used = grownHeight() - before; // what that guess added
      guess = used > 0 ? 1 + (guess - 1) * Math.min(1, (best.slack - 2) / used) * 0.95 : 1;
      page = guess > 1 && works(guess) ? guess : largestThatWorks(1, Math.max(1, guess), works);
    }
    setGrow("--page-grow", page);
    ensurePacked(best.size, best.grow);
  }
  // Last check, square by square (rarely needed): one that still runs over drops another badge
  document.querySelectorAll("#calendar .day-cell").forEach((d) => {
    const badges = [...d.querySelectorAll(".badge")];
    let shown = badges.filter((b) => !b.classList.contains("fit-hide")).length;
    while (shown > 0 && d.scrollHeight > d.clientHeight + 0.5) {
      shown--;
      badges.forEach((b, i) => b.classList.toggle("fit-hide", i >= shown));
      setNotes(d, badges.length - shown);
    }
  });
  return true;
}
// Nothing pushed below the screen, and no day square squeezed shorter than the smallest it may be
function calendarFits() {
  const cell = document.querySelector("#calendar .day-cell");
  return document.documentElement.scrollHeight <= window.innerHeight + 1 && (!cell || cell.getBoundingClientRect().height >= FIT_MIN_ROW);
}
// Re-measure whenever the visible area changes: the address bar showing or hiding, or the phone being turned.
// After turning, browsers report the new size a little late, so check a few times.
let fitTimer = null;
const refit = () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitToScreen, 120); };
window.addEventListener("resize", refit);
if (window.visualViewport) visualViewport.addEventListener("resize", refit);
window.addEventListener("orientationchange", () => [150, 400, 900].forEach((ms) => setTimeout(fitToScreen, ms)));
window.addEventListener("pageshow", refit); // coming back to the tab or with the Back button
// In this layout the page itself never scrolls; if a browser shifts it anyway, put it back.
window.addEventListener("scroll", () => { if (document.body.classList.contains("fit") && window.scrollY) window.scrollTo(0, 0); }, { passive: true });

async function showMonth(offset) {
  const dir = Math.sign(offset - state.offset);
  state.offset = offset;
  renderNav();
  const { y, m } = monthFor(offset);
  $("calendar").innerHTML = `<div class="py-16 text-center text-stone-400 text-sm">Loading ${MONTHS_LONG[m]}…</div>`;
  const res = await loadMonth(y, m);
  if (state.offset !== offset) return; // user clicked another month meanwhile
  state.data = res.ok ? res.json : null;
  state.unreachable = !res.ok && !!res.unreachable;
  state.market = res.ok && res.json.events.some(hasMarketFigures);
  state.days = !res.ok ? {} : state.market ? indexByDayMarket(res.json.events, y, m) : indexByDay(res.json.events, y, m);
  renderCalendar();
  if (dir) moveCalendar([dir * 36, 0], 220);
  refreshWeather(monthKey(y, m), offset);
}

// ---------- Weather ----------

// Draw weather icons once the weather has loaded (and again if older days need the archive).
async function refreshWeather(month, offset) {
  if (typeof Weather === "undefined") return;
  try {
    // Past days' market visitors also count the forecast as it stood the day before (2026-12-24)
    const past = state.market && `${month}-01` < toKey(today) && typeof Redesign !== "undefined" && Redesign.visitorWeather && Weather.loadPast ? Weather.loadPast() : null;
    await Weather.load();
    if (state.offset === offset && state.data) renderCalendar();
    const more = Weather.ensureMonth(month);
    if (more || past) { await Promise.allSettled([more, past]); if (state.offset === offset && state.data) renderCalendar(); }
  } catch (e) { console.warn("Weather unavailable:", e); }
}

function weatherLineHtml(key) {
  const w = weatherFor(key);
  if (!w) return "";
  const label = Weather.LINK_LABEL[w.kind];
  return `<button type="button" data-weather="${key}" class="inline-flex items-center gap-1.5 min-h-10 -my-1 text-left text-emerald-800 font-semibold underline underline-offset-2">
      <span class="text-lg leading-none no-underline ${w.kind === "typical" ? "opacity-50" : ""}" aria-hidden="true">${w.icon}</span>${label}</button>${w.kind === "forecast" && w.extended ? ` <span class="text-xs text-stone-500">(extended forecast, less certain)</span>` : ""}`;
}

function openWeather(key) {
  const w = weatherFor(key);
  if (!w) return;
  const d = parseDate(key);
  $("weather-title").textContent = `${Weather.LINK_LABEL[w.kind]}: ${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}`;
  $("weather-body").innerHTML = Weather.detailsHtml(key);
  $("weather-modal").classList.remove("hidden");
  $("weather-close").focus();
}
function closeWeather() {
  if ($("weather-modal").classList.contains("hidden")) return false;
  $("weather-modal").classList.add("hidden");
  const back = document.querySelector("#modal-weather [data-weather]");
  if (back) back.focus();
  return true;
}

// ---------- Modal ----------

let lastFocus = null;
let modalViews = { separate: "", combined: "" }; // the open day's event cards: one per event / one per category

// "Who's coming": the crowd profile (age, gender, income, stage of life, where from, been here before).
// Shown first in the unfolded card, right under the estimate, in regular print. Groups are separated by " • ".
// Each group's own number moves with the day's weather like the card's (it: with mv, and usual before the weather).
// data-who-of and data-who: Claudia finds the group she's describing (assets/guide.js)
const listingNo = ((seen, n) => (ev) => { if (!seen.has(ev)) seen.set(ev, String(++n)); return seen.get(ev); })(new WeakMap(), 0); // the files give listings no names of their own
function whosComingHtml(ev, it) {
  const f = it && it.usual ? it.mv / it.usual : 1;
  const parts = String(ev.whosComing || "").split(/\s+•\s+/).map((s) => s.trim()).filter(Boolean)
    .map((s) => (f === 1 ? s : s.replace(/About ([\d,]+)(?= (?:of (?:its people|them) )?expected through the market today)/, (m, n) => `About ${Math.max(1, Math.round(Number(n.replace(/,/g, "")) * f)).toLocaleString("en-US")}`)));
  if (!parts.length) return "";
  return `<div data-who-of="${listingNo(ev)}" class="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2">
      <p class="text-[11px] font-bold uppercase tracking-wide text-amber-800">Who's coming</p>
      ${parts.length > 1
        ? `<ul class="mt-1 space-y-1.5 text-sm leading-snug text-stone-800">${parts.map((p, i) => `<li data-who="${i}">${escapeHtml(p)}</li>`).join("")}</ul>`
        : `<p data-who="0" class="mt-1 text-sm leading-snug text-stone-800">${escapeHtml(parts[0])}</p>`}
    </div>`;
}

// The rest of one event's information (inside "Details")
function eventDetailsHtml(ev, att, it = null) {
  const sources = Array.isArray(ev.sources) ? ev.sources.filter(Boolean) : [];
  // Everyday-visitor listings (free-range tourists, holiday visitors, locals) count visitors, not attendees, and have no event totals.
  const visitors = ev.listingType === "visitors";
  const oneDay = !ev.endDate || ev.endDate === ev.startDate;
  const oneDayLabel = /concert|show|theat/i.test(ev.category || "") ? "One-day show" : "One-day event";
  // Who's being counted: passengers on cruise ships, visitors on tours and everyday-visitor listings, attendees at everything else.
  const who = visitors || /tour/i.test(ev.category || "") ? "visitors" : /cruise/i.test(ev.category || "") ? "passengers" : "attendees";
  const total = eventTotal(ev);
  const row = (label, value) => `<dt class="text-stone-500">${label}</dt><dd>${value}</dd>`;
  const pct = it && it.usual ? Math.round((it.mv / it.usual - 1) * 100) : 0;
  const weatherRow = pct ? row("Weather", `${pct > 0 ? "+" : "−"}${Math.abs(pct)}% (~${it.usual.toLocaleString()} market visitors in usual weather)`) : "";
  const rows = (state.market
    ? (visitors ? row("This day", `Total daily ${who}: ~${att.toLocaleString()}`)
      : oneDay ? row(oneDayLabel, `Total ${who}: ~${att.toLocaleString()}`)
      : row("This day", `Total daily ${who}: ~${att.toLocaleString()}`)
        + row("Event totals", `${escapeHtml(formatSpan(ev.startDate, ev.endDate))} | Total ${who}: ${total.toLocaleString()}`))
    : (visitors ? row("This day", `Total ${who}: ${total.toLocaleString()}`)
      : oneDay ? row(oneDayLabel, `Total: ${total.toLocaleString()}`)
      : row("Event totals", `${escapeHtml(formatSpan(ev.startDate, ev.endDate))} | Total: ${total.toLocaleString()}`))) + weatherRow;
  // The notes (how the estimate was made) and the sources stay folded under a "Methodology" link.
  const method = ev.notes || sources.length ? `<details class="group/method mt-1">
        <summary class="list-none [&::-webkit-details-marker]:hidden cursor-pointer select-none inline-flex items-center min-h-10 text-xs font-semibold text-emerald-800 underline">${state.market ? "Methodology" : "Notes and sources"}&nbsp;<span class="group-open/method:hidden">▾</span><span class="hidden group-open/method:inline">▴</span></summary>
        ${ev.notes ? `<p class="text-xs text-stone-600">${escapeHtml(ev.notes)}</p>` : ""}
        ${sources.length ? `<p class="mt-1 text-[11px] text-stone-400">Source: ${sources.map((s) => sourceHost(s)
          ? `<a class="underline" href="${escapeHtml(s)}" target="_blank" rel="noopener noreferrer">${escapeHtml(sourceHost(s))}</a>`
          : escapeHtml(s)).join(", ")}</p>` : ""}
      </details>` : "";
  return `${whosComingHtml(ev, it)}<dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        ${rows}
        ${ev.impactWindow ? `<dt class="text-stone-500">Market impact</dt><dd class="font-semibold text-emerald-800">${escapeHtml(ev.impactWindow)}</dd>` : ""}
        ${ev.location ? `<dt class="text-stone-500">Location</dt><dd>${escapeHtml(ev.location)}</dd>` : ""}
      </dl>
      ${ev.proximity ? `<p class="mt-2"><span class="inline-block rounded-md bg-stone-100 text-stone-700 text-xs font-medium px-2 py-1">📍 ${escapeHtml(ev.proximity)}</span></p>` : ""}
      ${method}`;
}
// The day's estimate for one or more events ("not given" if none of them has one)
function estimateHtml(list) {
  if (!state.market) return `<span class="font-semibold">This day: ~${list.reduce((n, it) => n + it.att, 0).toLocaleString()} attendees</span>`;
  const given = list.filter((it) => it.mv !== null);
  return `<span class="font-semibold text-emerald-800">Estimated market visitors: ${given.length ? `~${given.reduce((n, it) => n + it.mv, 0).toLocaleString()}` : "not given"}</span>`;
}
// A folded event card. With several events (same category) the details list each one under its own heading. A parade still to come also has the
// way to its route's map, and from when there's no parking on it (assets/traffic.js; Adam, 2026-12-31).
function eventCardHtml(title, c, list, key) {
  const details = list.length === 1 ? eventDetailsHtml(list[0].ev, list[0].att, list[0])
    : list.map((it) => `<section class="border-t border-stone-200 pt-2 mt-2 first:mt-0 first:border-t-0 first:pt-0">
        <h4 class="font-bold leading-snug">${escapeHtml(it.ev.title)}</h4>
        <p class="mb-1 text-sm">${estimateHtml([it])}</p>
        ${eventDetailsHtml(it.ev, it.att, it)}
      </section>`).join("");
  return `<details class="group rounded-xl border border-stone-200">
      <summary class="list-none [&::-webkit-details-marker]:hidden cursor-pointer select-none px-3 py-2.5 min-h-11">
        <div class="flex items-start justify-between gap-2">
          <h3 class="font-bold leading-snug">${escapeHtml(title)}</h3>
          <span class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.badge}">${escapeHtml(c.name)}</span>
        </div>
        <div class="mt-1 flex items-baseline justify-between gap-2 text-sm">
          ${estimateHtml(list)}
          <span class="shrink-0 text-xs font-semibold text-emerald-800 underline"><span class="group-open:hidden">Details ▾</span><span class="hidden group-open:inline">Less ▴</span></span>
        </div>${typeof Traffic !== "undefined" && Traffic.routeHtml ? list.map((it) => Traffic.routeHtml(it.ev, key)).join("") : ""}
      </summary>
      <div class="px-3 pb-3">${details}</div>
    </details>`;
}

// A day's events, largest first: by estimated market visitors (by attendance in months without them). Any tap on a day opens it
// this way, on phones and computers alike (Adam, 2026-12-10); before, a tapped badge's category came first, outlined.
const largestFirst = (items) => [...items].sort((a, b) => state.market ? (b.mv ?? -1) - (a.mv ?? -1) || b.att - a.att : b.att - a.att);
// The same cards for another window: Estimated Sales, when Claudia is asked for the details there (assets/guide.js)
function dayCardsHtml(key) {
  const day = withWeather(key, state.days[key]);
  return day ? largestFirst(day.items).map((it) => eventCardHtml(it.ev.title, it.ev._cat, [it], key)).join("") : "";
}

// A source's site name, for a web address that can be read; anything else shows as plain text, never as a link
function sourceHost(s) {
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.hostname : ""; } catch { return ""; }
}

function openModal(key) {
  const occ = occupancyFor(key);
  const issues = issuesFor(key);
  const day = withWeather(key, state.days[key]) || (occ !== null || issues.length || weatherFor(key) ? { total: 0, downtown: 0, items: [] } : null);
  if (!day) return;
  const d = parseDate(key);
  $("modal-title").textContent = d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  $("modal-total").innerHTML = !day.items.length ? ""
    : state.market
      ? `Estimated Market Visitors: <strong class="text-stone-900">~${day.total.toLocaleString()}</strong> <span class="text-stone-400">(${formatAttendance(day.total)})</span>`
        + (day.vw && day.usual ? `<span data-weather-note class="block text-xs text-stone-500 leading-snug">${escapeHtml(Redesign.visitorWeatherNote(key, day.usual, day.total, day.vw))}</span>` : "")
      : `Estimated foot-traffic drivers: <strong class="text-stone-900">~${day.total.toLocaleString()}</strong> <span class="text-stone-400">(${formatAttendance(day.total)})</span>`;
  $("modal-total").classList.toggle("hidden", !day.items.length);
  const showDowntown = state.market && day.items.length > 0;
  $("modal-downtown").innerHTML = showDowntown ? `Estimated Downtown Visitors: <strong class="text-stone-900">~${day.downtown.toLocaleString()}</strong>` : "";
  $("modal-downtown").classList.toggle("hidden", !showDowntown);
  $("modal-occupancy").innerHTML = occ !== null ? `Estimated Hotel Occupancy: <strong class="text-stone-900">${occ}%</strong>` : "";
  $("modal-occupancy").classList.toggle("hidden", occ === null);
  $("modal-weather").innerHTML = weatherLineHtml(key);
  $("modal-weather").classList.toggle("hidden", !$("modal-weather").innerHTML);

  const items = largestFirst(day.items);

  // Each event shows its title, category and the day's estimate; "Details" opens the rest. Two versions: one card
  // per event, and one where events in the same category share a card (used only if it helps the day fit on one
  // screen; see fitModal).
  const separate = items.map((it) => eventCardHtml(it.ev.title, it.ev._cat, [it], key)).join("");
  const groups = new Map(); // category → its events, in the order above
  items.forEach((it) => { const k = it.ev._cat.name; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); });
  const combined = [...groups.values()].some((g) => g.length > 1)
    ? [...groups.values()].map((g) => {
        const c = g[0].ev._cat;
        if (g.length === 1) return eventCardHtml(g[0].ev.title, c, g, key);
        // "Festivals: A, B": each title without its own "Category:" opening
        const names = g.map(({ ev }) => ev.title.replace(/^[^:]{1,30}:\s+/, ""));
        return eventCardHtml(`${c.name}: ${names.join(", ")}`, c, g, key);
      }).join("")
    : "";
  modalViews = { separate, combined };
  $("modal-body").innerHTML = items.length ? `<div id="modal-events" class="space-y-3">${separate}</div>`
    : `<p class="py-6 text-center text-sm text-stone-500">No tracked events</p>`;
  const vendors = typeof Checkin !== "undefined" ? Checkin.summaryHtml(key) : "";
  if (vendors) $("modal-body").insertAdjacentHTML("afterbegin", vendors);
  const report = typeof Checkin !== "undefined" ? Checkin.dayActionHtml(key) : "";
  if (report) $("modal-body").insertAdjacentHTML("afterbegin", report);
  if (issues.length) {
    $("modal-body").insertAdjacentHTML("afterbegin",
      issuesBoxHtml(issues, `Hotel occupancy entry problem${issues.length === 1 ? "" : "s"} for this day`));
  }
  if (state.data && state.data.tentative) $("modal-body").insertAdjacentHTML("afterbegin", TENTATIVE_DAY_NOTE);

  lastFocus = document.activeElement;
  $("modal").classList.remove("hidden");
  document.body.style.overflow = "hidden";
  $("modal-close").focus();
  fitModal();
  // The page's styles are built in the browser and can reach the new cards a moment late: measure again then
  requestAnimationFrame(() => requestAnimationFrame(fitModal));
  setTimeout(fitModal, 300);
  document.dispatchEvent(new CustomEvent("day-window", { detail: { key } })); // Claudia may read it (assets/guide.js)
}
// A day's details fit on one screen when the events are folded: if they don't at full size, the whole window
// shrinks evenly, down to DD_MIN (the header shrinks only as much as needed). If even that isn't enough and
// some category has several events, they share one card (if that's shorter). Past that, the window scrolls.
const DD_MIN = 0.72;
function fitModal() {
  const m = $("modal");
  if (m.classList.contains("hidden") || m.querySelector("#modal-body details[open]")) return; // keep the size while reading
  const panel = m.querySelector(".max-w-lg");
  const wrap = getComputedStyle(panel.parentElement); // the window's margin above and below
  const room = visibleHeight() - parseFloat(wrap.paddingTop) - parseFloat(wrap.paddingBottom);
  const set = (z) => m.style.setProperty("--dd", z.toFixed(3));
  const heightAt = (z) => { set(z); return panel.getBoundingClientRect().height; };
  const shrink = () => {
    let h = heightAt(1), z = 1, tooBig = 1;
    // Text re-wraps as it shrinks, so the first guess is checked and corrected a few times...
    for (let i = 0; i < 5 && h > room && z > DD_MIN; i++) {
      tooBig = z;
      z = Math.max(DD_MIN, z * (room / h) * 0.995);
      h = heightAt(z);
    }
    if (h > room) return h;
    // ...and, as re-wrapping can save more than expected, grown back to the largest size that still fits
    for (let i = 0; i < 4 && tooBig - z > 0.01; i++) {
      const mid = (z + tooBig) / 2, hm = heightAt(mid);
      if (hm <= room) { z = mid; h = hm; } else tooBig = mid;
    }
    return heightAt(z);
  };
  const events = $("modal-events");
  if (events && modalViews.combined && events.dataset.view !== "separate") { events.innerHTML = modalViews.separate; events.dataset.view = "separate"; }
  const separateH = shrink();
  if (separateH <= room + 0.5 || !events || !modalViews.combined) return;
  events.innerHTML = modalViews.combined;
  events.dataset.view = "combined";
  if (shrink() >= separateH - 0.5) { events.innerHTML = modalViews.separate; events.dataset.view = "separate"; shrink(); }
}

function closeModal() {
  if ($("modal").classList.contains("hidden")) return;
  $("modal").classList.add("hidden");
  document.body.style.overflow = "";
  if (lastFocus) lastFocus.focus();
}

// ---------- Wire up ----------

document.querySelectorAll(".month-btn").forEach((btn) =>
  btn.addEventListener("click", () => showMonth(Number(btn.dataset.offset)))
);
$("month-prev").addEventListener("click", () => stepMonth(-1));
$("month-next").addEventListener("click", () => stepMonth(1));
// Swipe left or right on the calendar for the next or earlier month (Adam, 2026-11-18). The listeners are passive,
// so scrolling, the swipe down for the address bar and taps on days work as before. A swipe that starts at the
// screen's edge is left to the browser (Back and Forward on iPhones).
(() => {
  const cal = $("calendar");
  let start = null;
  cal.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    start = e.touches.length === 1 && t.clientX > 24 && t.clientX < innerWidth - 24 ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
  }, { passive: true });
  cal.addEventListener("touchend", (e) => {
    if (!start) return;
    const t = e.changedTouches[0], dx = t.clientX - start.x, dy = t.clientY - start.y, quick = Date.now() - start.at < 800;
    start = null;
    if (quick && Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) stepMonth(dx < 0 ? 1 : -1);
  }, { passive: true });
  cal.addEventListener("touchcancel", () => { start = null; }, { passive: true });
})();
$("calendar").addEventListener("click", (e) => {
  const cell = e.target.closest("[data-date]");
  if (!cell) return;
  if (state.pick) { if (typeof Checkin !== "undefined") Checkin.pickDay(cell.dataset.date); return; }
  openModal(cell.dataset.date); // anywhere on the day, a badge included: events largest first (Adam, 2026-12-10)
});
$("modal-close").addEventListener("click", closeModal);
$("modal-backdrop").addEventListener("click", closeModal);
$("modal").addEventListener("click", (e) => { if (e.target === e.currentTarget || e.target.parentElement === e.currentTarget) closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !closeWeather()) closeModal(); });
$("modal-body").addEventListener("click", (e) => {
  const b = e.target.closest("[data-report]");
  if (b && typeof Checkin !== "undefined") Checkin.reportFromDetails(b.dataset.report);
});
$("modal-weather").addEventListener("click", (e) => { const b = e.target.closest("[data-weather]"); if (b) openWeather(b.dataset.weather); });
$("weather-close").addEventListener("click", closeWeather);
$("weather-modal").addEventListener("click", (e) => { if (e.target.hasAttribute("data-weather-close")) closeWeather(); });

renderLegend();
// First visit → tutorial. Later visits → the vendor check-in (at most once a day). tour.js and checkin.js load after
// this file, so wait for them as well as for the month (DOMContentLoaded comes once every script has run). Before
// 2026-11-20 only the month was awaited, and when it arrived first both were silently skipped.
const scriptsReady = new Promise((r) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", r, { once: true }) : r()));
Promise.all([showMonth(0), scriptsReady]).then(() => {
  if (typeof Tour === "undefined") return;
  if (typeof Redesign !== "undefined" && Redesign.on()) return Redesign.start(); // phones trying the new version
  if (!Tour.hasSeen()) Tour.playTutorial();
  else if (typeof Checkin !== "undefined") Checkin.maybeShow();
});
// Phones keep pages open for days. A page shown again on a new day reloads, so "today", the month files and the
// daily check-in are current.
const openedOn = today.toDateString();
// So does one opened with no signal, the next time it's shown with one (never under an open window, where something may
// be half typed).
const openedOffline = navigator.onLine === false;
const windowOpen = () => ["modal", "weather-modal", "checkin-modal", "traffic-modal", "twday-modal"].some((id) => !$(id).classList.contains("hidden"));
const reloadIfNewDay = () => {
  if (document.visibilityState !== "visible") return;
  if (new Date().toDateString() !== openedOn || (openedOffline && navigator.onLine !== false && !windowOpen())) location.reload();
};
document.addEventListener("visibilitychange", reloadIfNewDay);
window.addEventListener("pageshow", (e) => { if (e.persisted) reloadIfNewDay(); });
$("how-it-works").addEventListener("click", () => { if (typeof Tour !== "undefined") Tour.playTutorial({ replay: true }); });
