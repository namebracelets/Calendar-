// Shared config + helpers used by the dashboard (index.html) and the admin page (admin/).
// Tailwind scans these literal class strings at runtime, so keep every class written out in full.

// Folder the monthly files live in, relative to index.html. "" = repo root.
const DATA_PATH = "";

const CATEGORIES = [
  { name: "Conventions",    short: "Conv",    badge: "bg-blue-600 text-white",     dot: "bg-blue-600" },
  { name: "Cruise Ships",   short: "Ship",    badge: "bg-teal-600 text-white",     dot: "bg-teal-600" },
  { name: "Sports",         short: "Sport",   badge: "bg-yellow-400 text-black ring-1 ring-black", dot: "bg-yellow-400 ring-1 ring-black" },
  { name: "Concerts",       short: "Music",   badge: "bg-purple-600 text-white",   dot: "bg-purple-600" },
  { name: "Youth Events",   short: "Youth",   badge: "bg-orange-500 text-white",   dot: "bg-orange-500" },
  { name: "Festivals",      short: "Fest",    badge: "bg-green-600 text-white",    dot: "bg-green-600" },
  { name: "Parades",        short: "Parade",  badge: "bg-red-600 text-white",      dot: "bg-red-600" },
  { name: "Tours/Charters", short: "Tour",    badge: "bg-indigo-600 text-white",   dot: "bg-indigo-600" },
  { name: "Miscellaneous",  short: "Misc",    badge: "bg-gray-500 text-white",     dot: "bg-gray-500" },
];
const CATEGORY_BY_NAME = Object.fromEntries(CATEGORIES.map((c) => [c.name.toLowerCase(), c]));

function findCategory(name) {
  return CATEGORY_BY_NAME[String(name || "").trim().toLowerCase()] || null;
}

// Rounding rule: under 1,000 → nearest hundred; 1,000+ → nearest thousand ("K").
function formatAttendance(n) {
  n = Number(n) || 0;
  if (n <= 0) return "0";
  if (n < 1000) {
    const r = Math.round(n / 100) * 100;
    if (r === 0) return "<100";
    if (r >= 1000) return "1K";
    return String(r);
  }
  return Math.round(n / 1000) + "K";
}

const pad2 = (n) => String(n).padStart(2, "0");
const monthKey = (y, m) => `${y}-${pad2(m + 1)}`; // m is 0-based
const dateKey = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`;

// Parse "YYYY-MM-DD" as a local date (no UTC shift).
function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").trim());
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 ? d : null;
}
const toKey = (d) => dateKey(d.getFullYear(), d.getMonth(), d.getDate());

function eachDay(start, end) {
  const out = [];
  const d = new Date(start);
  while (d <= end) { out.push(toKey(d)); d.setDate(d.getDate() + 1); }
  return out;
}

// Accepts either file layout and returns { month, lastUpdated, sample, events: [...] }:
//   • { "month": ..., "events": [ { "startDate": ..., "totalAttendance": ... } ] }  (admin page output)
//   • [ { "start_date": ..., "total_attendance": ..., "daily_attendance": "2026-10-16:12000; ..." } ]  (spreadsheet-style)
function normalizeMonthFile(json) {
  const root = Array.isArray(json) ? { events: json } : json;
  if (!root || !Array.isArray(root.events)) return null;
  const pick = (o, ...keys) => {
    for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
    return undefined;
  };
  const toNumber = (v) => (typeof v === "number" ? v : Number(String(v ?? "").replace(/[,\s]/g, "")) || 0);
  // "2026-10-16:1200; 2026-10-17:1300" or { "2026-10-16": 1200 } → { date: number }, or undefined when empty
  const dailyMap = (value) => {
    if (typeof value === "string") {
      const obj = {};
      for (const part of value.split(/[;|,]/)) {
        const [d, n] = part.split(":").map((x) => x.trim());
        if (parseDate(d) && n !== undefined && n !== "") obj[d] = toNumber(n);
      }
      value = obj;
    }
    if (!value || typeof value !== "object") return undefined;
    const out = {};
    for (const [d, n] of Object.entries(value)) if (parseDate(d) && n !== null && n !== "" && Number.isFinite(Number(n))) out[d] = Number(n);
    return Object.keys(out).length ? out : undefined;
  };
  const events = root.events.filter((e) => e && typeof e === "object").map((e) => {
    let daily = pick(e, "dailyAttendance", "daily_attendance");
    if (typeof daily === "string") {
      const obj = {};
      for (const part of daily.split(/[;|,]/)) {
        const [d, n] = part.split(":").map((x) => x.trim());
        if (parseDate(d)) obj[d] = toNumber(n);
      }
      daily = obj;
    }
    // Market visitors: 0 is a real value; a missing or blank field means "not given".
    const mv = pick(e, "marketVisitors", "market_visitors");
    let sources = pick(e, "sources", "source");
    if (typeof sources === "string") sources = sources.split(/\s*[;|]\s*/).filter(Boolean);
    return {
      title: pick(e, "title", "name") || "Untitled event",
      category: pick(e, "category"),
      startDate: String(pick(e, "startDate", "start_date", "date") || "").trim(),
      endDate: String(pick(e, "endDate", "end_date") || "").trim() || undefined,
      totalAttendance: toNumber(pick(e, "totalAttendance", "total_attendance", "attendance")),
      dailyAttendance: daily && typeof daily === "object" && Object.keys(daily).length ? daily : undefined,
      marketVisitors: mv === undefined || !Number.isFinite(toNumber(mv)) ? undefined : toNumber(mv),
      dailyMarketVisitors: dailyMap(pick(e, "dailyMarketVisitors", "daily_market_visitors")),
      impactWindow: pick(e, "impactWindow", "impact_window"),
      location: pick(e, "location"),
      proximity: pick(e, "proximity"),
      whosComing: pick(e, "whosComing", "whos_coming"),
      crowdMix: readCrowdMix(pick(e, "crowdMix", "crowd_mix")),
      labels: readLabels(pick(e, "labels")),
      listingType: /^visitors?$/i.test(String(pick(e, "listingType", "listing_type") || "").trim()) ? "visitors" : undefined,
      notes: pick(e, "notes"),
      sources,
    };
  });
  let occSources = pick(root, "hotelOccupancySources", "hotel_occupancy_sources");
  if (typeof occSources === "string") occSources = occSources.split(/\s*[;|]\s*/).filter(Boolean);
  return {
    month: root.month,
    lastUpdated: pick(root, "lastUpdated", "last_updated"),
    sample: !!root.sample,
    // A basic forecast published more than a month ahead (Adam, 2026-12-15): the calendar flags it as tentative and incomplete
    tentative: !!root.tentative,
    hotelOccupancy: readOccupancyMap(pick(root, "hotelOccupancy", "hotel_occupancy")),
    hotelOccupancyNotes: pick(root, "hotelOccupancyNotes", "hotel_occupancy_notes"),
    hotelOccupancySources: Array.isArray(occSources) && occSources.length ? occSources : undefined,
    hotelOccupancyIssues: readOccupancyIssues(pick(root, "hotelOccupancyIssues", "hotel_occupancy_issues")),
    events,
  };
}

// A listing's own crowd mix (Adam, 2026-12-21): the share of women, where people come from and their age groups, among the
// people expected through the market, so a crowd outside its category's norm (Sugar Bowl fans in town, mostly from out of
// town; a Road Scholar group of retirees) is weighed as it is. Only the Estimated Sales calendar uses it (redesign.js,
// profileFor). Missing or unreadable → undefined, and the category's usual mix is used.
const MIX_REACH = ["out", "regional", "local"], MIX_AGE = ["families", "teens", "young", "adults", "retirees"];
function readCrowdMix(value) {
  let v = value;
  if (typeof v === "string") { const t = v.trim(); if (!t) return undefined; try { v = JSON.parse(t); } catch { return undefined; } }
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const women = Number(v.women);
  if (v.women === undefined || v.women === null || v.women === "" || !Number.isFinite(women) || women < 0 || women > 1) return undefined;
  const part = (obj, keys) => {
    if (!obj || typeof obj !== "object") return null;
    const out = {};
    let sum = 0;
    for (const k of keys) {
      const n = obj[k] === undefined || obj[k] === null || obj[k] === "" ? 0 : Number(obj[k]);
      if (!Number.isFinite(n) || n < 0) return null;
      out[k] = n; sum += n;
    }
    return Math.abs(sum - 1) <= 0.05 ? out : null; // the shares add up to 1, give or take rounding
  };
  const reach = part(v.reach, MIX_REACH), age = part(v.age, MIX_AGE);
  return reach && age ? { women, reach, age } : undefined;
}

// A listing's labels (Adam, 2026-12-21): short tags such as "school-break" or "party-weekend" that let each vendor's reports
// show how such days go for them (redesign.js, LABELS). A JSON list or text separated by commas, semicolons or " • ".
// Unreadable or empty → undefined.
function readLabels(value) {
  let v = value;
  if (typeof v === "string") { const t = v.trim(); if (!t) return undefined; if (t.startsWith("[")) { try { v = JSON.parse(t); } catch { return undefined; } } else v = t.split(/\s*(?:[;,]|•)\s*/); }
  if (!Array.isArray(v)) return undefined;
  const out = [...new Set(v.map((x) => String(x || "").trim().toLowerCase().replace(/\s+/g, "-")).filter((x) => /^[a-z][a-z0-9-]{1,39}$/.test(x)))];
  return out.length ? out : undefined;
}

// Bad hotel occupancy entries kept from an import so they can be flagged on the calendar:
// [{ date: "YYYY-MM-DD" | null, entry, problem, fix }]. date is null when the entry's own date wasn't real.
function readOccupancyIssues(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((i) => i && typeof i === "object").map((i) => ({
    date: parseDate(i.date) ? String(i.date).trim() : null,
    entry: String(i.entry ?? ""),
    problem: String(i.problem ?? "This entry couldn't be read."),
    fix: String(i.fix ?? ""),
  }));
}

// Daily hotel occupancy percentages: { "YYYY-MM-DD": 0–100 }. Accepts an object or
// "2026-10-01:51; 2026-10-02:74" text. Entries that aren't a real date with a
// whole number 0–100 are dropped. Returns {} when there are none.
function readOccupancyMap(value) {
  const entries = value && typeof value === "object" ? Object.entries(value)
    : String(value ?? "").split(/[;|\n]/).map((p) => p.split(":").map((x) => x.trim()));
  const out = {};
  for (const [d, v] of entries) {
    const n = Number(String(v ?? "").trim().replace(/%$/, ""));
    if (parseDate(d) && String(v ?? "").trim() !== "" && Number.isInteger(n) && n >= 0 && n <= 100) out[d.trim()] = n;
  }
  return out;
}

// Returns { "YYYY-MM-DD": attendance } for an event. Uses dailyAttendance when given,
// otherwise splits totalAttendance evenly across the event span.
function dailyBreakdown(ev) {
  if (ev.dailyAttendance && Object.keys(ev.dailyAttendance).length) return ev.dailyAttendance;
  const start = parseDate(ev.startDate);
  const end = parseDate(ev.endDate || ev.startDate) || start;
  if (!start) return {};
  const days = eachDay(start, end);
  const each = Math.round((Number(ev.totalAttendance) || 0) / days.length);
  return Object.fromEntries(days.map((k) => [k, each]));
}

// Does this event carry estimated market visitors (people likely to walk through the sheds)?
const hasMarketFigures = (ev) => ev.marketVisitors !== undefined || !!(ev.dailyMarketVisitors && Object.keys(ev.dailyMarketVisitors).length);

// { "YYYY-MM-DD": market visitors } for an event, or null when it has no market figures.
// dailyMarketVisitors wins; otherwise marketVisitors is split evenly across the event's days.
function dailyMarketBreakdown(ev) {
  if (ev.dailyMarketVisitors && Object.keys(ev.dailyMarketVisitors).length) return ev.dailyMarketVisitors;
  if (ev.marketVisitors === undefined) return null;
  const start = parseDate(ev.startDate);
  const end = parseDate(ev.endDate || ev.startDate) || start;
  if (!start) return {};
  const days = eachDay(start, end);
  const each = Math.round((Number(ev.marketVisitors) || 0) / days.length);
  return Object.fromEntries(days.map((k) => [k, each]));
}

function eventTotal(ev) {
  if (ev.totalAttendance) return Number(ev.totalAttendance);
  return Object.values(dailyBreakdown(ev)).reduce((a, b) => a + (Number(b) || 0), 0);
}

const MONTHS_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// "Oct 16–18", "Sep 30–Oct 2", "Oct 16"
function formatSpan(startStr, endStr) {
  const s = parseDate(startStr), e = parseDate(endStr || startStr) || s;
  if (!s) return "";
  const sTxt = `${MONTHS_SHORT[s.getMonth()]} ${s.getDate()}`;
  if (toKey(s) === toKey(e)) return sTxt;
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) return `${sTxt}–${e.getDate()}`;
  return `${sTxt}–${MONTHS_SHORT[e.getMonth()]} ${e.getDate()}`;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// "Tap" on phones and tablets, "Click" on computers (Adam, 2026-12-30: "work out as many bugs, esthetics, awkward wording, etc")
const BY_MOUSE = typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;
const tapWords = (t) => (BY_MOUSE ? t.replace(/\bTap\b/g, "Click").replace(/\btap\b/g, "click") : t);
