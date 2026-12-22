// Weather recorded at real weather stations near the French Market, from NOAA's hourly airport observations
// (the National Weather Service's ASOS stations), downloaded through the Iowa Environmental Mesonet's free archive.
// Adam, 2026-12-21: Open-Meteo "isn't great"; use a more accurate source for the research and the estimates.
//
//   MODE=recent  weather/station-YYYY-MM.json for this month (and last month during a month's first days): what was
//                recorded each hour, for the calendar's past days and the estimates. Run every night by
//                .github/workflows/station-weather.yml.
//   MODE=usual   weather-usual.json: every day of 2016–2025, reduced to what the estimates need (rain in each market
//                hour, how hot or cold it felt), so each month's usual weather can be worked out on the phone.
//   MODE=all     both, with every month from FIRST_MONTH on.
//
// Stations: New Orleans Lakefront Airport (NEW, about 5 miles from the market), and Louis Armstrong International (MSY,
// the official New Orleans record) for any day Lakefront is missing. Hourly reports at :53 carry the rain of the hour
// before; each is filed under the hour it mostly covers (10:53 → 10 AM). Needs Node 18+. No keys.

import { writeFileSync, mkdirSync } from "node:fs";

const MODE = process.env.MODE || "recent";
const FIRST_MONTH = process.env.FIRST_MONTH || "2026-09";
const USUAL_FIRST = Number(process.env.USUAL_FIRST || 2016), USUAL_LAST = Number(process.env.USUAL_LAST || 2025);
const STATIONS = ["NEW", "MSY"];
const TZ = "America/Chicago";
const MARKET = [10, 17]; // 10 AM–5 PM
const ROOT = new URL("../", import.meta.url);
const UA = "namebracelets.github.io/Calendar- (French Market vendor calendar)";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getText(url, headers = {}) {
  for (let attempt = 1; ; attempt++) {
    let res, err;
    try { res = await fetch(url, { headers: { "User-Agent": UA, ...headers } }); } catch (e) { err = e; }
    if (res && res.ok) return res.text();
    const why = res ? `HTTP ${res.status}` : String(err);
    if (attempt >= 8) throw new Error(`${url.slice(0, 120)}…: ${why}`);
    console.log(`  ${why}; waiting ${15 * attempt}s (try ${attempt})`);
    await sleep(15000 * attempt);
  }
}

// ---------------------------------------------------------------- "feels like", as the National Weather Service gives it
// Heat index from 80°F up (Rothfusz, with the NWS adjustments), wind chill at 50°F and below with wind over 3 mph,
// otherwise the temperature. The same function is in assets/weather.js.
export function feelsLike(t, rh, wind) {
  if (t === null || t === undefined) return null;
  if (t >= 80 && rh !== null && rh !== undefined) {
    let hi = 0.5 * (t + 61 + (t - 68) * 1.2 + rh * 0.094);
    if ((hi + t) / 2 >= 80) {
      hi = -42.379 + 2.04901523 * t + 10.14333127 * rh - 0.22475541 * t * rh - 0.00683783 * t * t - 0.05481717 * rh * rh
        + 0.00122874 * t * t * rh + 0.00085282 * t * rh * rh - 0.00000199 * t * t * rh * rh;
      if (rh < 13 && t <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(t - 95)) / 17);
      if (rh > 85 && t <= 87) hi += ((rh - 85) / 10) * ((87 - t) / 5);
    }
    return hi;
  }
  if (t <= 50 && wind !== null && wind !== undefined && wind > 3) {
    const v = Math.pow(wind, 0.16);
    return 35.74 + 0.6215 * t - 35.75 * v + 0.4275 * t * v;
  }
  return t;
}

// ---------------------------------------------------------------- reading the archive
const num = (s) => (s === undefined || s === "M" || s === "" ? null : s === "T" ? 0.0001 : Number(s));
const COVER = { CLR: 0, SKC: 0, NSC: 0, FEW: 1, SCT: 2, BKN: 3, OVC: 3, VV: 3 };
// A weather code like Open-Meteo's (WMO), so the calendar's icons work the same
function codeOf(wx, skies, rain) {
  const w = ` ${String(wx || "").toUpperCase()} `;
  if (/\s[-+]?TS/.test(w)) return 95;
  if (/SN|PL|GS/.test(w)) return 71;
  if (/\+[A-Z]*RA/.test(w)) return 65;
  if (/-[A-Z]*RA/.test(w)) return 61;
  if (/RA/.test(w)) return 63;
  if (/DZ/.test(w)) return 53;
  if (rain !== null && rain >= 0.01) return 61;
  if (/FG/.test(w)) return 45;
  const covers = skies.map((s) => COVER[String(s || "").toUpperCase()]).filter((v) => v !== undefined);
  return covers.length ? Math.max(...covers) : null;
}

async function fetchIem(start, end) { // [start, end): "YYYY-MM-DD"
  const [y1, m1, d1] = start.split("-").map(Number), [y2, m2, d2] = end.split("-").map(Number);
  const vars = ["tmpf", "relh", "sknt", "gust", "p01i", "skyc1", "skyc2", "skyc3", "wxcodes"];
  const url = "https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?" + STATIONS.map((s) => `station=${s}`).join("&") + "&" +
    vars.map((v) => `data=${v}`).join("&") + `&year1=${y1}&month1=${m1}&day1=${d1}&year2=${y2}&month2=${m2}&day2=${d2}` +
    `&tz=${encodeURIComponent(TZ)}&format=onlycomma&latlon=no&elev=no&missing=M&trace=T&direct=no&report_type=3`;
  const text = await getText(url);
  const lines = text.trim().split("\n");
  const head = lines.shift().split(",");
  const col = Object.fromEntries(head.map((h, i) => [h.trim(), i]));
  if (col.valid === undefined) throw new Error(`Unexpected reply: ${text.slice(0, 200)}`);
  const byStation = {}; // station → date → hour → [t, rh, wind, rain, code]
  for (const line of lines) {
    const c = line.split(",");
    const st = c[col.station], valid = c[col.valid];
    if (!st || !valid) continue;
    const date = valid.slice(0, 10), hh = Number(valid.slice(11, 13)), mm = Number(valid.slice(14, 16));
    let hour = mm >= 30 ? hh : hh - 1, day = date;
    if (hour < 0) continue; // the 12:xx AM report belongs to the day before; not needed
    const t = num(c[col.tmpf]), rh = num(c[col.relh]), kt = num(c[col.sknt]), rain = num(c[col.p01i]);
    const wind = kt === null ? null : kt * 1.15078;
    const gust = num(c[col.gust]);
    const code = codeOf(c[col.wxcodes], [c[col.skyc1], c[col.skyc2], c[col.skyc3]], rain);
    const rec = (((byStation[st] ||= {})[day]) ||= { h: Array(24).fill(null), gusts: null });
    rec.h[hour] = [t, rh, wind, rain, code];
    if (gust !== null) rec.gusts = Math.max(rec.gusts ?? 0, gust * 1.15078);
  }
  return byStation;
}

// One day: Lakefront when it has most of the day's reports, otherwise the airport
function pickDay(byStation, date) {
  for (const st of STATIONS) {
    const rec = byStation[st] && byStation[st][date];
    if (rec && rec.h.filter(Boolean).length >= 18 && rec.h.slice(...MARKET).filter((x) => x && x[0] !== null).length >= 6) return { st, ...rec };
  }
  return null;
}

const r0 = (v) => (v === null || v === undefined ? null : Math.round(v));
const r2 = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100);
function dayRecord(p) {
  const temps = p.h.filter(Boolean).map((x) => x[0]).filter((v) => v !== null);
  const rains = p.h.filter(Boolean).map((x) => x[3]).filter((v) => v !== null);
  const winds = p.h.filter(Boolean).map((x) => x[2]).filter((v) => v !== null);
  return {
    s: p.st, hi: r0(Math.max(...temps)), lo: r0(Math.min(...temps)),
    rain: rains.length ? r2(rains.reduce((a, b) => a + b, 0)) : null,
    wind: winds.length ? r0(Math.max(...winds)) : null, gusts: r0(p.gusts),
    h: p.h.map((x) => (x ? [r0(x[0]), r0(x[1]), r0(x[2]), x[3] === null ? null : Math.round(x[3] * 1000) / 1000, x[4]] : null)),
  };
}

// The estimates' rain classes (assets/redesign.js, intensity): heavy 0.3 in. an hour or more, moderate 0.1, light 0.04, drizzle 0.01
const rainClass = (r) => (r === null || r < 0.01 ? 0 : r >= 0.3 ? 4 : r >= 0.1 ? 3 : r >= 0.04 ? 2 : 1);
const HOUR_SHARE = [0.1, 0.14, 0.17, 0.17, 0.16, 0.14, 0.12];
const INTENSITY = [0, 0.4, 0.6, 0.8, 1];

const pad = (n) => String(n).padStart(2, "0");
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function todayInNewOrleans() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
const monthAfter = (month) => { const [y, m] = month.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; };
const daysOfMonth = (month) => { const [y, m] = month.split("-").map(Number); const out = []; for (let d = new Date(y, m - 1, 1); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) out.push(toKey(d)); return out; };

async function buildRecent() {
  const today = todayInNewOrleans(), thisMonth = today.slice(0, 7);
  let months = [];
  if (MODE === "all") { for (let m = FIRST_MONTH; m <= thisMonth; m = monthAfter(m)) months.push(m); }
  else { months = [thisMonth]; if (Number(today.slice(8, 10)) <= 3) { const [y, m] = thisMonth.split("-").map(Number); months.unshift(m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`); } }
  mkdirSync(new URL("weather/", ROOT), { recursive: true });
  for (const month of months) {
    const dates = daysOfMonth(month).filter((d) => d < today);
    if (!dates.length) continue;
    const end = toKey(new Date(Number(dates.at(-1).slice(0, 4)), Number(dates.at(-1).slice(5, 7)) - 1, Number(dates.at(-1).slice(8, 10)) + 1));
    const byStation = await fetchIem(dates[0], end);
    const days = {};
    for (const date of dates) { const p = pickDay(byStation, date); if (p) days[date] = dayRecord(p); }
    const file = new URL(`weather/station-${month}.json`, ROOT);
    writeFileSync(file, JSON.stringify({
      about: "Weather recorded each hour at New Orleans Lakefront Airport (NEW; Louis Armstrong International, MSY, on days Lakefront is missing), from NOAA's ASOS observations via the Iowa Environmental Mesonet. h = hour 0–23: [°F, humidity %, wind mph, rain in., weather code]. Rain in an hour is from the report at :53.",
      month, generated: new Date().toISOString(), days,
    }));
    console.log(`${month}: ${Object.keys(days).length} of ${dates.length} days (${Object.values(days).filter((d) => d.s !== "NEW").length} from MSY)`);
    await sleep(3000);
  }
}

async function buildUsual() {
  const months = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [pad(i + 1), []]));
  const check = {};
  for (let y = USUAL_FIRST; y <= USUAL_LAST; y++) {
    const byStation = await fetchIem(`${y}-01-01`, `${y + 1}-01-01`);
    let n = 0, msy = 0;
    for (let d = new Date(y, 0, 1); d.getFullYear() === y; d.setDate(d.getDate() + 1)) {
      const date = toKey(d), p = pickDay(byStation, date);
      if (!p) continue;
      const mh = p.h.slice(...MARKET);
      const classes = mh.map((x) => rainClass(x ? x[3] : null)).join("");
      const feels = mh.filter((x) => x && x[0] !== null).map((x) => feelsLike(x[0], x[1], x[2]));
      months[date.slice(5, 7)].push(`${classes}:${Math.round(Math.max(...feels))}`);
      n++; if (p.st !== "NEW") msy++;
    }
    console.log(`${y}: ${n} days (${msy} from MSY)`);
    await sleep(3000);
  }
  for (const [m, list] of Object.entries(months)) {
    const parsed = list.map((s) => { const [c, f] = s.split(":"); return { c: [...c].map(Number), f: Number(f) }; });
    const score = (x) => x.c.reduce((s, k, i) => s + HOUR_SHARE[i] * INTENSITY[k], 0);
    const share = (fn) => Math.round((1000 * parsed.filter(fn).length) / parsed.length) / 10;
    check[m] = { days: parsed.length, anyRainPct: share((x) => x.c.some((k) => k > 0)), steadyPct: share((x) => score(x) >= 0.45),
      meanScore: Math.round((1000 * parsed.reduce((s, x) => s + score(x), 0)) / parsed.length) / 1000,
      hotPct: share((x) => x.f >= 105), coldPct: share((x) => x.f < 50), veryColdPct: share((x) => x.f < 40) };
  }
  writeFileSync(new URL("weather-usual.json", ROOT), JSON.stringify({
    about: `Usual weather in market hours (10 AM–5 PM) for each month, ${USUAL_FIRST}–${USUAL_LAST}, from NOAA's hourly observations at New Orleans Lakefront Airport (Louis Armstrong International on days Lakefront is missing), via the Iowa Environmental Mesonet. One entry per day: the rain in each market hour (0 none, 1 drizzle 0.01 in., 2 light 0.04, 3 moderate 0.1, 4 heavy 0.3 or more), then the most it felt like in °F (National Weather Service heat index or wind chill). The estimates compare each day's weather with its month's usual weather.`,
    generated: new Date().toISOString(), years: [USUAL_FIRST, USUAL_LAST], check, months,
  }));
  console.log(JSON.stringify(check, null, 1));
}

// Test samples of the National Weather Service's forecast for the market (only on the build branch)
async function fixtures() {
  mkdirSync(new URL("test-fixtures/", ROOT), { recursive: true });
  const points = await getText("https://api.weather.gov/points/29.961,-90.057", { Accept: "application/geo+json" });
  writeFileSync(new URL("test-fixtures/nws-points.json", ROOT), points);
  const grid = JSON.parse(points).properties.forecastGridData;
  writeFileSync(new URL("test-fixtures/nws-grid.json", ROOT), await getText(grid, { Accept: "application/geo+json" }));
  console.log("NWS samples saved from", grid);
}

if (MODE === "recent" || MODE === "all") await buildRecent();
if (MODE === "usual" || MODE === "all") await buildUsual();
if (process.env.FIXTURES) await fixtures().catch((e) => console.log("NWS samples failed:", e.message));
