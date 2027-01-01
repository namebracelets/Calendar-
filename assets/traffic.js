// Traffic & Weather: the page behind the calendar's third floating window (Adam, 2026-12-30, 12:59 and 2:17 AM: weather, radar and its
// forecast, real-time traffic and closures "citywide (but zoomable)" for "vendors' morning and afternoon commutes", parking, parades,
// street cleaning). Everything on it is free and needs no account, and only pictures and figures come from other sites, never code. The one
// exception is Waze's live map, which runs in a closed frame of its own and only once somebody opens it (openMap).
//  - Weather: the National Weather Service, as on the calendar (assets/weather.js), and the newest report from the airport's station.
//    The next 13 days are in a row that slides, and a tap on one opens that day's weather in a window of its own, which Claudia can read
//    too. From 6 PM the page is about tomorrow, and the row starts with tonight (Adam, 2026-12-30, 7:32 PM).
//  - Radar: the Weather Service's, every two minutes, and NOAA's forecast of it for the next 6 or 24 hours (assets/radar.js).
//  - Traffic: the city's live list of 911 calls (accidents, flooded and closed streets), and the state's roadwork list for the metro area.
//  - Parades: the calendar's own listings. On a parade's route, no parking from two hours before it starts (nola.gov/find-parking-rules).
//  - Street cleaning: Adam's list, 8 AM to noon (nola.gov/street-sweeping). Cars are towed.
//  - The streets under the maps: OpenStreetMap, with its credit on every map (its rules for that: operations.osmfoundation.org/policies/tiles).
// Claudia can read it all aloud, from the figures on the page (assets/guide.js; spoken below), so that costs nothing.
const Traffic = (() => {
  const $ = (id) => document.getElementById(id);
  const MARKET = { lat: 29.9606, lon: -90.0584 }, CITY = { lat: 29.955, lon: -90.085 };
  const STREETS = { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", max: 19, by: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' };
  const CLEAN = { // the day of the week → its streets (Adam, 2026-12-30)
    2: ["St. Ann", "Dumaine", "St. Philip", "Ursulines", "Gov. Nicholls", "Barracks", "the uptown side of Esplanade"],
    4: ["Decatur", "Chartres", "Royal", "Bourbon", "Dauphine", "Burgundy"],
  };

  // ---------------------------------------------------------------- the time in New Orleans, wherever the phone is
  const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  function clock(ms = Date.now()) {
    const p = Object.fromEntries(parts.formatToParts(new Date(ms)).map((x) => [x.type, x.value])), key = `${p.year}-${p.month}-${p.day}`;
    return { key, h: Number(p.hour) % 24, m: Number(p.minute), wd: weekday(key) };
  }
  const weekday = (key) => new Date(`${key}T12:00:00Z`).getUTCDay();
  const after = (key, n = 1) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const date = (key) => `${MONTH[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(8))}`;
  const short = (key) => `${DAY[weekday(key)].slice(0, 3)}, ${MONTH[Number(key.slice(5, 7)) - 1].slice(0, 3)} ${Number(key.slice(8))}`;
  const hour = (h) => (h % 24 === 0 ? "midnight" : h % 24 === 12 ? "noon" : `${((h + 11) % 12) + 1}\u00a0${h % 24 < 12 ? "AM" : "PM"}`); // never "2" at the end of a line and "PM" on the next
  const span = (a, b) => (a % 24 !== 0 && b % 24 !== 0 && a % 24 !== 12 && b % 24 !== 12 && a % 24 < 12 === b % 24 < 12 ? `${((a + 11) % 12) + 1} to ${hour(b)}` : `${hour(a)} to ${hour(b)}`);
  const join = (l) => (l.length < 3 ? l.join(" and ") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`);
  const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------------------------------------------------------------- weather
  const hours = (n) => (typeof Weather !== "undefined" ? Weather.ahead(n) : []);
  const STORM = (c) => c >= 95;
  // The wet stretches in a run of hours, at least that likely: [{ from, to, pop, storm }], to being the hour it ends
  function wet(list, least) {
    const out = [];
    for (const h of list) {
      if ((h.pop || 0) < least) continue;
      const l = out[out.length - 1];
      if (l && l.key === h.key && l.to === h.hour) { l.to++; l.pop = Math.max(l.pop, h.pop); l.storm ||= STORM(h.code); } else out.push({ key: h.key, from: h.hour, to: h.hour + 1, pop: h.pop, storm: STORM(h.code) });
    }
    return out;
  }
  // "Rain is likely from 2 to 5 PM", for some hours of one day; now: whether the first one is this hour
  function rainLine(list, now) {
    const likely = wet(list, 50), maybe = likely.length ? likely : wet(list, 30);
    if (!maybe.length) return "";
    const what = maybe.some((w) => w.storm) ? "Thunderstorms are" : "Rain is";
    const when = maybe.slice(0, 2).map((w, i) => (i === 0 && now && w.from === list[0].hour ? `now until ${hour(w.to)}` : `from ${span(w.from, w.to)}`)).join(" and ");
    return likely.length ? `${what} likely ${when}` : `There's a ${Math.max(...maybe.map((w) => w.pop))}% chance of ${maybe.some((w) => w.storm) ? "thunderstorms" : "rain"} ${when}`;
  }
  const inDay = (key, a, b) => hours(48).filter((h) => h.key === key && h.hour >= a && h.hour < b);
  const night = (c) => { const s = typeof Weather !== "undefined" ? Weather.sun(c.key) : { rise: 6.5, set: 18 }, t = c.h + c.m / 60; return t < s.rise || t >= s.set; };
  // What the floating window shows: the temperature, the next rain today, and the light the street is in
  let pretend = null; // the test copy can show the street in other weather
  function face() {
    const c = clock(), list = hours(24).filter((h) => h.key === c.key), now = typeof Weather !== "undefined" ? Weather.now() : null, cur = list[0] && list[0].hour === c.h ? list[0] : null;
    const rain = now ? now.wet : !!cur && cur.code >= 51 && (cur.pop || 0) >= 60, later = list.filter((h) => h.hour > c.h), next = later.find((h) => (h.pop || 0) >= 50), most = Math.max(0, ...later.map((h) => h.pop || 0));
    const temp = now ? now.temp : cur ? cur.temp : null, code = cur ? cur.code : null;
    const real = { temp: temp === null ? "" : `${Math.round(temp)}°`, line: rain ? "Rain now" : !list.length ? "" : next ? `${STORM(next.code) ? "Storm" : "Rain"} ${hour(next.hour)}` : most >= 30 ? `${most}% rain` : c.h >= 17 ? "Dry tonight" : "Dry today",
      night: night(c), rain, cloudy: code !== null && code >= 3 && code < 51 };
    return pretend ? { ...real, ...pretend } : real;
  }
  const tell = () => document.dispatchEvent(new CustomEvent("traffic-face"));

  // ---------------------------------------------------------------- street cleaning and parades
  const HALF = 12; // it's over at noon
  // The next ones, soonest first: [{ key, wd, streets, soon }], soon: today or tomorrow
  function cleaning(c = clock()) {
    const out = [];
    for (let i = 0; i < 8 && out.length < 2; i++) { const key = after(c.key, i), wd = weekday(key); if (CLEAN[wd] && !(i === 0 && c.h >= HALF)) out.push({ key, wd, streets: CLEAN[wd], soon: i <= 1 }); }
    return out;
  }
  const time = (t) => { const h = Math.floor(t + 1e-6), m = Math.round((t - h) * 60); return m ? `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}\u00a0${h % 24 < 12 ? "AM" : "PM"}` : hour(h); };
  // The parades on the calendar for the next three weeks, one for each route (assets/routes.js): [{ key, id, name, who, many, where, when, at, clear,
  // walk, near, routes, missing }]. clear: from when the route has to be empty; walk: a private second line, which only stops the traffic as it passes
  function parades(c = clock()) {
    const F = typeof Redesign !== "undefined" && Redesign.figures ? Redesign.figures() : null, out = [];
    if (!F) return out;
    for (let i = 0; i < 22; i++) {
      const key = after(c.key, i), d = F.day(key);
      if (d.known) for (const { ev } of d.items) out.push(...paradesOf(ev, key, c, i));
    }
    return out;
  }
  // Those of one listing that are still to come, or on their way
  function paradesOf(ev, key, c = clock(), i = away(key, c)) {
    if (ev.category !== "Parades" || i < 0) return [];
    return Routes.parts(ev, cityLines).map((p, n) => ({ ...p, key, i, id: `${key}|${n}|${ev.id || ""}`, where: p.who || String(ev.location || ""), when: p.at === null ? String(ev.impactWindow || "").toLowerCase() : `${p.many ? "from " : ""}${time(p.at)}`, near: /direct market|riverfront|french quarter/i.test(ev.proximity || "") }))
      .filter((p) => !(i === 0 && p.at !== null && c.h > p.at + 3) && !(p.walk && i > 1));
  }
  const atTime = (p) => (p.at === null ? "" : ` ${/^from /.test(p.when) ? p.when : `at ${p.when}`}`); // " at 7:30 PM", or " from 11:30 AM" for several
  // The way somebody would call it: "the Joan of Arc parade", "the Krewe of Barkus dog parade", "Krewe Mosaïque", "the Uptown parades"
  function called(p) {
    const n = p.name, m = /^(.*?)\s*\(([^()]*parade)\)$/i.exec(n);
    if (m) return /^(?:dog|walking|children's|night|evening)\b/i.test(m[2]) ? `the ${m[1]} ${m[2]}` : `the ${m[2]}`;
    return /^the /i.test(n) || !/ parades?$|krewe of\b/i.test(n) ? n : `the ${n}`;
  }
  const rolling = (p, c) => p.i === 0 && p.at !== null && c.h + c.m / 60 >= p.at; // on its way right now
  const dayWord = (key, c) => (key === c.key ? "today" : key === after(c.key) ? "tomorrow" : `${DAY[weekday(key)]}, ${date(key)}`);

  // ---------------------------------------------------------------- the heads-up at the top: what could get in the way today
  // [{ kind, text }], the most pressing first. After market hours, the weather is tomorrow's
  function headsUp() {
    const c = clock(), out = [], late = c.h >= 17, day = late ? after(c.key) : c.key, w = inDay(day, late ? 10 : Math.max(c.h, 6), 17), lead = late ? "Tomorrow: " : "";
    for (const a of alertsOf(late ? [c.key, after(c.key)] : [c.key])) out.push({ kind: "alert", text: `${alertText(a, c)}.` });
    for (const x of reports.filter((v) => v.live && close2(v)).slice(0, 2)) out.push({ kind: "near", text: `Near the market: ${x.text.charAt(0).toLowerCase()}${x.text.slice(1)}${x.small ? `, ${x.small.charAt(0).toLowerCase()}${x.small.slice(1)}` : ""}.` });
    const r = rainLine(w, !late);
    if (r) out.push({ kind: "rain", text: `${lead}${late ? r.charAt(0).toLowerCase() + r.slice(1) : r}.` });
    const gust = Math.max(0, ...w.map((h) => h.gust || 0)), hot = Math.max(-99, ...w.map((h) => h.feels ?? h.temp)), cold = Math.min(999, ...w.map((h) => h.feels ?? h.temp));
    if (gust >= 30) out.push({ kind: "wind", text: `${lead}${late ? "gusts" : "Gusts"} up to ${Math.round(gust)} mph in market hours.` });
    if (hot >= 98) out.push({ kind: "heat", text: `${lead}${late ? "it" : "It"} will feel like ${Math.round(hot)}° in market hours.` });
    else if (w.length && cold <= 42) out.push({ kind: "cold", text: `${lead}${late ? "it" : "It"} will feel as cold as ${Math.round(cold)}° in market hours.` });
    const s = cleaning(c)[0];
    if (s && s.soon) out.push({ kind: "clean", text: `${s.key === c.key ? (c.h >= 8 ? "Street cleaning until noon" : "Street cleaning today, 8\u00a0AM to noon") : "Street cleaning tomorrow, 8\u00a0AM to noon"}: no parking on ${join(s.streets)}.` });
    for (const p of parades(c)) if (p.i <= 1 && !p.walk) out.push({ kind: "parade", text: `${p.name} ${dayWord(p.key, c)}${atTime(p)}: no parking on ${p.many ? "their routes" : "its route"} ${p.clear === null ? "from two hours before" : `from ${time(p.clear)}`}.` });
    return out;
  }
  const close2 = (r) => !!r.lat && Math.hypot((r.lat - MARKET.lat) * 69, (r.lon - MARKET.lon) * 59.8) < 0.5; // within half a mile of the market
  // Whether the forecast for the hours that count, and the calendar for today and tomorrow, are in
  function known(c) {
    const late = c.h >= 17, F = typeof Redesign !== "undefined" && Redesign.figures ? Redesign.figures() : null;
    return { weather: inDay(late ? after(c.key) : c.key, late ? 10 : Math.max(c.h, 6), 17).length > 0, calendar: !!F && F.day(c.key).known && F.day(after(c.key)).known };
  }
  // The Weather Service's alerts for a day, or for today and tomorrow, each once; and one of them in a few words: "Flood Watch until 6 PM
  // tomorrow", "Wind Advisory from 6 AM until 6 PM tomorrow"
  function alertsOf(keys) { const had = new Set(); return typeof Weather === "undefined" ? [] : keys.flatMap((k) => Weather.alertsFor(k)).filter((a) => { const id = `${a.event} ${a.start} ${a.end}`; return !had.has(id) && had.add(id); }); }
  function alertText(a, c) {
    const s = a.start ? Date.parse(a.start) : 0, e = a.end ? Date.parse(a.end) : 0, later = s > Date.now(), b = clock(s), at = time(b.h + b.m / 60);
    return `${a.event}${later ? ` from ${e && clock(e).key === b.key ? at : b.key === c.key ? `${at} today` : until(s, c)}` : ""}${e ? ` until ${until(e, c)}` : ""}`;
  }
  const alertSaid = (a, c) => `There's ${/^[aeiou]/i.test(a.event) ? "an" : "a"} ${alertText(a, c)}.`;
  function until(at, c) { const e = clock(typeof at === "number" ? at : Date.parse(at)); return e.key === c.key ? time(e.h + e.m / 60) : `${time(e.h + e.m / 60)} ${dayWord(e.key, c)}`; }
  // ---------------------------------------------------------------- names of streets
  // The city's dispatchers write "CHEF MENTEUR HWY / CHANTILLY DR (7C02)", "ELYSIAN FIELDS AV", "ST CLAUDE AV", "I-10 E / AFTER FRANKLIN ONRAMP". place: the way
  // people write it. inFull: the way Claudia says it (Adam, 2026-12-31: ""Road" for "Rd", "Drive" for "Dr", "Street" for "St" ... New Orleans has a fair number of
  // streets named after saints"). ST is Street at the end of a name, or before an exit, a bridge or a direction; anywhere else it's a saint
  const SIGN = { av: "Ave", ave: "Ave", avenue: "Ave", bl: "Blvd", blv: "Blvd", blvd: "Blvd", boulevard: "Blvd", street: "St", road: "Rd", drive: "Dr", hw: "Hwy", hwy: "Hwy", highway: "Hwy", pkw: "Pkwy", pkwy: "Pkwy", parkway: "Pkwy", expy: "Expy", expwy: "Expy", aly: "Alley", cir: "Circle", ter: "Terrace", trl: "Trail", plz: "Plaza", cswy: "Causeway", exi: "exit", exit: "exit", onramp: "on-ramp", offramp: "off-ramp", ramp: "ramp", overpass: "overpass", underpass: "underpass", highrise: "High Rise", twinspan: "Twin Span", hov: "HOV lane", mlk: "MLK", gen: "General", rev: "Reverend", gov: "Gov.", saint: "St.", us: "US", la: "LA", tchoup: "Tchoupitoulas", degaulle: "De Gaulle", xiv: "XIV", eastbound: "eastbound", westbound: "westbound", northbound: "northbound", southbound: "southbound" };
  const FULL = { Ave: "Avenue", Blvd: "Boulevard", St: "Street", "St.": "Saint", Rd: "Road", Dr: "Drive", "Dr.": "Doctor", Hwy: "Highway", Pkwy: "Parkway", Expy: "Expressway", Ln: "Lane", Ct: "Court", Pl: "Place", Jr: "Junior", Sr: "Senior", "Gov.": "Governor", "N.": "North", "S.": "South", "E.": "East", "W.": "West", XIV: "the Fourteenth" };
  const TYPE = /^(?:Ave|Blvd|St|Rd|Dr|Hwy|Pkwy|Expy|Ln|Ct|Pl|Way|Circle|Alley|Terrace|Trail|Plaza)$/, WAY = { N: "North", S: "South", E: "East", W: "West" }, ON = /^(?:EXI?T?|ON-?RAMP|OFF-?RAMP|RAMP|OVERPASS|UNDERPASS|BRIDGE|[NSEW]|(?:NORTH|SOUTH|EAST|WEST)(?:BOUND)?)$/;
  const SMALL = /^(at|and|near|of|the|on|to|in|from|by|after|before|between|block)$/, ROUTE = /^(?:I-\d+|US \d+\w?|LA \d+|Twin Span|High Rise|Hwy \d+)$/;
  function road(s) {
    const t = s.replace(/\bUS[- ]?(\d+)\s?([AB])?([NSEW])?\b/gi, (m, n, b = "", d = "") => `US_${n}${b} ${d}`).replace(/\bLA[- ]?(\d+)\b/gi, "LA_$1").replace(/\bI[- ]?(\d{2,3})\b/gi, "I-$1").replace(/\bHIGH\s?RISE\b/gi, "HIGHRISE").replace(/\bTWIN\s?SPAN\b/gi, "TWINSPAN").replace(/\b(ON|OFF)[- ]RAMP\b/gi, "$1RAMP")
      .replace(/^0*(\d+)X+\s+/i, (m, n) => `${n.length > 2 ? n : `${n}00`} block of `).replace(/^(\d+) (?:BLK|BLOCK)(?: OF)?\s+/i, "$1 block of ").trim().split(/\s+/).filter(Boolean), out = [];
    t.forEach((w, i) => {
      const u = w.toUpperCase(), k = w.toLowerCase(), last = i === t.length - 1, next = (t[i + 1] || "").toUpperCase(), prev = out[out.length - 1] || "", first = !out.length || /^of$/.test(prev), over = /^(?:overpass|Bridge|High Rise|Twin Span)$/.test(prev);
      if (over && /^(?:[NSEW]|NORTH|SOUTH|EAST|WEST)$/.test(u)) return out.push(`${WAY[u[0]].toLowerCase()}bound`);
      if (/^(?:3rd|7th)$/.test(k) && /bound$/.test(prev)) return; // the police district
      if (/^(?:in|out)$/.test(k) && last && prev === "Expy") return out.push(`${k}bound`);
      if (k === "after") return first ? 0 : out.push("after the");
      if (/^(US|LA)_/.test(u)) out.push(u.replace("_", " "));
      else if (/^I-\d/.test(u)) out.push(u);
      else if (k === "st" || k === "st.") out.push(!first && !/^[NSEW]\.$/.test(prev) && (last || ON.test(next)) ? "St" : "St.");
      else if (k === "dr" || k === "dr.") out.push(!first && !/^[NSEW]\.$/.test(prev) && (last || ON.test(next) || TYPE.test(prev)) ? "Dr" : "Dr.");
      else if (/^[NSEW]\.?$/.test(u)) out.push(first && !last ? `${u[0]}.` : last && u === "S" && !ROUTE.test(prev) && !TYPE.test(prev) && !/^(?:overpass|bridge)$/.test(prev) ? "St" : WAY[u[0]]); // "CANAL S" is cut off
      else if (u === "A" && last && !first && prev !== "Avenue") out.push("Ave"); // cut off, too
      else if (/^avenue$/.test(k) && !last && t.length === i + 2 && /^[A-Z]$/.test(next)) out.push("Avenue"); // Avenue B
      else if (SIGN[k] && !(first && /^(?:la|us|gen|xiv|ter)$/.test(k) && k !== "gen")) out.push(SIGN[k]);
      else if (/^\d+(?:st|nd|rd|th)$/.test(k)) out.push(k);
      else if (/\d/.test(w)) out.push(u);
      else if (SMALL.test(k) && !first) out.push(k);
      else out.push(k.replace(/(^|[-'’(])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase()).replace(/^Mc([a-z])/, (m, a) => `Mc${a.toUpperCase()}`).replace(/'S$/, "'s"));
    });
    return out;
  }
  const roads = (s) => String(s || "").replace(/\([^()]*\)/g, " ").replace(/^\s*APPROX\.? LOC\s*:?\s*/i, "").replace(/\s*[/@&]\s*(?=(?:AFTER|BEFORE|NEAR|AT)\b)/gi, " ").split(/\s*[/@&]\s*/).map((x) => road(x.trim())).filter((x) => x.length);
  const place = (s) => roads(s).map((t) => t.join(" ")).join(" & ");
  const inFull = (s) => roads(s).map((t) => `${/(?:exit|-ramp|pass|Bridge|bound|High Rise|Twin Span|lane)$/.test(t[t.length - 1]) && !/ after the /.test(t.join(" ")) && !/^(?:The|Westbank|I-\d+|US \d+\w?)$/.test(t[0]) ? "the " : ""}${t.map((w) => FULL[w] || w.replace(/^US 90B$/, "US 90 Business")).join(" ")}`).join(" and ");

  // ---------------------------------------------------------------- what's reported on the streets
  // Live: the city's list of 911 calls, the same one its page Streetwise shows (accidents, flooded and closed streets, underpasses under water).
  // Its times are New Orleans' own, written as if they were UTC. Then the state's (511): its open copy is hours old, so only roadwork and closures
  // that go on for days are taken from it, unless it has just been brought up to date. And the routes of the parades the police follow, from the
  // city's Routewise, once it has this season's.
  const CITY911 = "https://eocgis.nola.gov:6443/arcgis/rest/services/", STATE = "https://maps.dotd.la.gov/gdw/rest/services/Road_Closures/511_Road_Closures/MapServer/1/query", ROUTES = "https://services.arcgis.com/VhMjCzR3cIjEkh7L/arcgis/rest/services/routewise_public/FeatureServer/0/query";
  const KIND = { crash: { color: "#dc2626", sign: "!", key: "crash" }, flood: { color: "#2563eb", sign: "≈", key: "high water" }, closed: { color: "#1c1917", sign: "×", key: "closed" }, work: { color: "#ea580c", sign: "–", key: "roadwork" } };
  const HR = 3600e3;
  const how = {}; // what each source answered, for the test copy
  let reports = [], routes = [], asked = 0, going = null, answered = false; // answered: the city's list came
  let cityLines = [], sought = 0; // the city's lines for the parades to come (routes: only those of the next day and a half, for the map of crashes), and when it was asked
  const ask = async (url, o) => {
    const r = await fetch(`${url}?${new URLSearchParams({ outSR: "4326", f: "json", ...o })}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    if (!Array.isArray(j.features)) throw new Error("no list");
    return j.features;
  };
  const inMetro = (lat, lon) => lat > 29.5 && lat < 30.6 && lon > -90.9 && lon < -89.4;
  async function fromCity() {
    const L = `${CITY911}Streetwise/Streetwise_Live/MapServer/`, fields = "Incident,TypeText,Address,CommonName,TimeCreate", c = clock(), here = Date.UTC(...c.key.split("-").map((v, i) => Number(v) - (i === 1 ? 1 : 0)), c.h, c.m);
    const [crash, flood, closed, under] = await Promise.allSettled([ask(`${L}0/query`, { where: "1=1", outFields: fields }), ask(`${L}1/query`, { where: "1=1", outFields: fields }), ask(`${L}3/query`, { where: "1=1", outFields: fields }),
      ask(`${CITY911}Rainwater/FWS_WaterLevel/MapServer/0/query`, { where: "rounded_float_value > 0.4", outFields: "Site,rounded_float_value,reading_time" })]);
    if (crash.status === "rejected") throw crash.reason;
    const out = [], when = (ms) => { const d = new Date(ms); return time(d.getUTCHours() + d.getUTCMinutes() / 60); };
    for (const [kind, got, say, old] of [["crash", crash, "Crash at", 6], ["flood", flood, "Street flooding at", 12], ["closed", closed, "Street closed at", 24]]) for (const { attributes: a, geometry: g } of got.value || []) {
      const at = Number(a.TimeCreate) || here, raw = place(a.Address) ? a.Address : a.CommonName, where = place(raw);
      if (!where || here - at > old * HR) continue;
      out.push({ id: `${kind}-${a.Incident || where}`, kind, live: true, at, lat: g && g.y, lon: g && g.x, text: `${say} ${where}`, said: inFull(raw), small: `Reported ${when(at)}` });
    }
    for (const { attributes: a, geometry: g } of under.value || []) {
      const at = Number(a.reading_time) || here;
      if (here - at > 3 * HR) continue;
      const site = String(a.Site || "").replace(/\s*master.*$/i, ""), where = place(site);
      out.push({ id: `under-${where}`, kind: "flood", live: true, at, lat: g && g.y, lon: g && g.x, text: `Underpass closed by water: ${where}`, said: `the ${inFull(site)} underpass`, small: `Measured ${when(at)}` });
    }
    return out.map((r) => (r.lat && inMetro(r.lat, r.lon) ? r : { ...r, lat: null })).sort((x, y) => y.at - x.at);
  }
  async function fromState() {
    const now = Date.now(), stamp = (ms) => `TIMESTAMP '${new Date(ms).toISOString().slice(0, 19).replace("T", " ")}'`;
    const got = await ask(STATE, { where: `ParishName IN ('Orleans','Jefferson','St. Bernard','Plaquemines','St. Charles','St. Tammany') AND (EventEndDateUTC > ${stamp(now)} OR EventLastUpdatedUTC > ${stamp(now - 8 * HR)})`,
      outFields: "EventID,EventType,EventSubType,EventStatus,Description,ClosureExists,EventStartDateUTC,EventEndDateUTC,EventLastUpdatedUTC,service_last_updated", orderByFields: "EventLastUpdatedUTC DESC", resultRecordCount: "400" });
    const newest = new Map(); // every report is there once for each time it was changed
    for (const f of got) if (!newest.has(f.attributes.EventID)) newest.set(f.attributes.EventID, f);
    const out = [];
    for (const { attributes: a, geometry: g } of newest.values()) {
      const end = Number(a.EventEndDateUTC) || 0, start = Number(a.EventStartDateUTC) || 0, fresh = now - Number(a.service_last_updated) < 2 * HR && now - Number(a.EventLastUpdatedUTC) < 4 * HR, work = a.EventType === "Roadwork";
      if (/ended|closed out/i.test(a.EventStatus || "") || !(work ? (end > now && start < now + 24 * HR) || (!end && fresh) : fresh && !(end && end < now))) continue;
      const [head, ...rest] = String(a.Description || "").replace(/\s*\(?MM \(?\d+\)?/g, "").replace(/ Starting \d.*$/, "").replace(/\bNear\b/g, "near").replace(/\bAt\b/g, "at").replace(/(East|West|North|South)bound/g, "$1").split(/\.\s+|\.$/).filter((x) => x.trim());
      if (!head) continue;
      out.push({ id: `state-${a.EventID}`, kind: a.ClosureExists ? "closed" : /crash|accident/i.test(a.EventSubType || "") ? "crash" : /water|flood/i.test(a.EventSubType || "") ? "flood" : "work", live: false, at: Number(a.EventLastUpdatedUTC) || 0, lat: g && g.y, lon: g && g.x, text: head.trim(), small: [rest.join(". ").trim(), end ? `until ${until(end, clock())}` : ""].filter(Boolean).join(" · ") });
    }
    return out.filter((r) => r.lat && inMetro(r.lat, r.lon));
  }
  async function fromRoutes() {
    const from = Date.now() - 6 * HR, got = await ask(ROUTES, { where: `StartTime > TIMESTAMP '${new Date(from).toISOString().slice(0, 19).replace("T", " ")}'`, outFields: "EventName,StartTime" });
    cityLines = got.map(({ attributes: a, geometry: g }) => ({ name: String(a.EventName || ""), at: Number(a.StartTime), d: ((g && g.paths) || []).map((p) => p.map(([x, y]) => [y, x])) })).filter((r) => r.d.length);
    sought = Date.now();
    return cityLines.filter((r) => r.at < Date.now() + 36 * HR);
  }
  // For a day's window opened before this page: whether the city has this season's lines yet, asked at most every half hour
  const seek = () => (Date.now() - sought < 30 * 60e3 ? Promise.resolve(false) : fromRoutes().then(() => cityLines.length > 0, () => { sought = Date.now(); return false; }));
  const loadReports = () => (Date.now() - asked < 2 * 60e3 ? Promise.resolve() : (going ??= (async () => {
    const [city, state, parade] = await Promise.allSettled([fromCity(), fromState(), fromRoutes()]);
    answered = city.status === "fulfilled";
    const say = (r) => (r.status === "fulfilled" ? r.value.length : String((r.reason && r.reason.message) || r.reason)); // for the test copy
    Object.assign(how, { city: say(city), state: say(state), routes: say(parade) });
    for (const [n, r] of [["city", city], ["state", state], ["routes", parade]]) if (r.status === "rejected") console.warn(`Traffic (${n}):`, r.reason && r.reason.message);
    if (answered || state.status === "fulfilled") { reports = [...(city.value || []), ...(state.value || [])]; asked = Date.now(); }
    routes = parade.value || [];
  })().finally(() => { going = null; })));
  const reportsAge = () => (asked ? `updated ${time(((c) => c.h + c.m / 60)(clock(asked)))}` : "");
  let all = false; // whether the whole list is out
  function reportsHtml() {
    if (!asked) return `<p class="tw-note">${going || !navigator.onLine ? (navigator.onLine === false ? "Traffic reports need a connection." : "Looking for reports…") : "The reports couldn't be loaded just now. The live map below still works."}</p>`;
    const live = reports.filter((r) => r.live).sort((a, b) => close2(b) - close2(a)), rest = reports.filter((r) => !r.live), shown = [...live.slice(0, all ? 99 : 4), ...rest.slice(0, all ? 99 : 3)], more = reports.length - shown.length;
    const none = answered ? "No crashes, street flooding or closed streets reported in the city right now." : "The city's reports couldn't be loaded just now.";
    return `${live.length ? "" : `<p class="tw-note">${none}</p>`}${list(shown.map((r) => ({ color: KIND[r.kind].color, text: r.text, small: r.small, mark: `r${reports.indexOf(r)}` })), "")}${more > 0 ? `<button type="button" class="tw-more" data-tw="all">Show all ${reports.length}</button>` : ""}`;
  }
  const keyHtml = () => { const has = new Set(reports.map((r) => r.kind)); return `<div class="tw-key">${Object.entries(KIND).filter(([k]) => has.has(k)).map(([, v]) => `<span><i style="--c:${v.color}"></i>${v.key}</span>`).join("")}${routes.length ? '<span><i class="bar" style="--c:#db2777"></i>parade route</span>' : ""}<span>⚜️ the market</span></div><p style="margin-top:5px;color:#57534e">${reports.length ? "Tap a dot to see what it is." : answered ? "Nothing reported in the city right now." : "The reports couldn't be loaded just now."} From the city's 911 calls and the state's roadwork list.</p>`; };
  // ---------------------------------------------------------------- the page
  const CSS = `
    #traffic-modal { font-family: inherit; }
    .tw-back { position: fixed; inset: 0; background: rgba(0,0,0,.5); }
    .tw-wrap { position: relative; min-height: 100%; display: flex; align-items: flex-start; justify-content: center; padding: 8px; }
    .tw-panel { position: relative; width: 100%; max-width: 512px; box-sizing: border-box; padding: 14px 16px 18px; border-radius: 16px; background: #fff; color: #1c1917; box-shadow: 0 20px 45px rgba(0,0,0,.35); }
    /* It stays in the corner however far the page scrolls (Adam, 2026-12-31, 8:31 AM), above everything else, and takes no room of its own */
    .tw-x { position: sticky; z-index: 12; top: 8px; display: block; margin: -6px -8px -48px auto; /* no float: the page's head would stand beside it */ box-shadow: 0 0 0 3px rgba(255,255,255,.92); width: 40px; height: 40px; padding: 0; border: 0; border-radius: 50%; background: #f5f5f4; color: #292524; font-family: inherit; font-size: 24px; font-weight: 700; line-height: 1; cursor: pointer; }
    .tw-x:hover { background: #e7e5e4; }
    .tw-head { position: relative; margin: -14px -16px 0; padding: 14px 16px 0; border-radius: 16px 16px 0 0; background: #fff; }
    /* With Claudia in it, it stays at the top of the screen, and she with it, as in a day's window (Adam, 2026-12-30, 10:56 PM). Held and
       swiped up, she goes up with the page again */
    .tw-head.cl-in:not(.cl-rest) { position: sticky; top: 0; z-index: 8; padding-bottom: 2px; border-bottom: 1px solid #e7e5e4; }
    .tw-head h2 { margin: 0; padding-right: 44px; font-size: 22px; line-height: 1.2; font-weight: 800; color: #581c87; }
    .tw-sub { margin: 2px 0 0; font-size: 13.5px; color: #57534e; }
    .tw-up { overflow: hidden; margin: 12px 0 0; padding: 9px 12px; border: 1px solid #fcd34d; border-radius: 13px; background: #fef3c7; color: #451a03; font-size: 14.5px; line-height: 1.4; font-weight: 600; }
    .tw-up.fine { border-color: #a7f3d0; background: #ecfdf5; color: #064e3b; }
    .tw-up p { margin: 0; } .tw-up p + p { margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(146,64,14,.18); }
    .tw-s { margin-top: 18px; min-width: 0; }
    .tw-s h3 { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin: 0 0 7px; font-size: 12.5px; line-height: 1.3; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: #065f46; }
    .tw-s h3 span { font-weight: 500; letter-spacing: 0; text-transform: none; color: #78716c; text-align: right; }
    .tw-now { display: flex; align-items: center; gap: 13px; }
    .tw-now b { flex: none; white-space: nowrap; font-size: 42px; line-height: 1; font-weight: 800; letter-spacing: -.03em; }
    .tw-now p { margin: 0; font-size: 14px; line-height: 1.4; }
    .tw-note { margin: 8px 0 0; font-size: 14px; line-height: 1.4; }
    .tw-hours { display: flex; margin-top: 10px; overflow-x: auto; border: 1px solid #e7e5e4; border-radius: 12px; text-align: center; font-size: 12px; line-height: 1.35; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
    .tw-hours::-webkit-scrollbar { display: none; }
    .tw-hours div { flex: 0 0 46px; padding: 6px 0 7px; } .tw-hours div + div { border-left: 1px solid #f5f5f4; }
    .tw-hours .r { background: #dbeafe; } .tw-hours .n { background: #f1f0f7; } .tw-hours .r.n { background: #cfdcf3; }
    .tw-hours u { display: block; font-size: 18px; line-height: 1.35; text-decoration: none; }
    .tw-hours i, .tw-strip i { display: block; min-height: 1.35em; font-style: normal; font-weight: 700; color: #1d4ed8; }
    .tw-now b u { margin-right: 7px; font-size: 34px; text-decoration: none; vertical-align: 2px; }
    /* Another day's weather: the line at the top, and the days, which slide */
    .tw-ask { display: flex; align-items: center; gap: 9px; margin: 11px 0 0; padding: 8px 13px 8px 11px; min-height: 44px; box-sizing: border-box; border: 0; border-radius: 13px; background: #ffc72c; color: #3b0764; font-family: inherit; font-size: 15px; font-weight: 700; line-height: 1.25; text-align: left; box-shadow: 0 1px 3px rgba(59,7,100,.28); cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .tw-ask:hover { background: #ffd34f; } .tw-ask u { font-size: 21px; line-height: 1; text-decoration: none; } .tw-ask[hidden] { display: none; }
    .tw-days { position: relative; margin-top: 13px; }
    .tw-days p { margin: 0 0 6px; font-size: 13.5px; font-weight: 700; color: #581c87; }
    .tw-strip { display: flex; gap: 6px; margin: 0 -16px; padding: 2px 16px 5px; overflow-x: auto; scroll-padding: 0 16px; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
    .tw-strip::-webkit-scrollbar { display: none; }
    .tw-strip button { flex: 0 0 57px; margin: 0; padding: 6px 2px 5px; border: 1px solid #d8cfe3; border-radius: 12px; background: #fff; color: #1c1917; font-family: inherit; font-size: 12px; line-height: 1.35; text-align: center; box-shadow: 0 1px 2px rgba(59,7,100,.14); cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .tw-strip button:hover, .tw-strip button:active { background: #f7f3fb; border-color: #a78bba; }
    .tw-strip .eve { flex-basis: 64px; }
    .tw-strip button.on { border-color: #581c87; box-shadow: 0 0 0 1px #581c87; background: #f7f3fb; }
    .tw-strip u { display: block; font-size: 20px; line-height: 1.35; text-decoration: none; } .tw-strip b { display: block; font-size: 13px; font-weight: 800; } .tw-strip em { font-style: normal; font-weight: 700; } .tw-strip small { font-size: 11px; color: #78716c; }
    .tw-strip.look button { animation: tw-look .9s ease-in-out; } @keyframes tw-look { 35% { background: #ffe9ad; border-color: #ffc72c; } }
    .tw-go { display: none; position: absolute; z-index: 2; bottom: 36px; width: 34px; height: 34px; padding: 0 0 3px; border: 0; border-radius: 50%; background: #581c87; color: #fff; font: 700 23px/1 system-ui, sans-serif; box-shadow: 0 2px 7px rgba(0,0,0,.32); cursor: pointer; }
    .tw-go:hover { background: #6b21a8; } .tw-go.back { left: -13px; } .tw-go.on { right: -13px; } .tw-go[hidden] { display: none !important; }
    @media (hover: hover) and (pointer: fine) { .tw-go { display: block; } }
    @media (max-width: 359px) { .tw-head.cl-in .tw-ask { padding: 7px 10px; font-size: 13.5px; } .tw-head.cl-in .tw-ask u { display: none; } } /* beside her on the smallest phones */
    /* What Claudia is at */
    .tw-panel .cl-now { background: #fde68a; box-shadow: 0 0 0 5px #fde68a; border-radius: 5px; }
    .tw-head h2.cl-now, .tw-sub.cl-now, .tw-note.cl-now, .tw-days p.cl-now { width: fit-content; } .tw-days p.cl-now { box-shadow: 0 0 0 3px #fde68a; }
    .tw-up p.cl-now { background: #fcd34d; box-shadow: 0 0 0 5px #fcd34d; } .tw-up p + p.cl-now { border-top-color: transparent; }
    .tw-ask.cl-now { background: #ffc72c; box-shadow: 0 0 0 2px #fff, 0 0 0 5px #7e22ce; border-radius: 13px; }
    .tw-hours div.cl-now { background: #fcd34d; box-shadow: none; border-radius: 0; } .tw-strip button.cl-now { background: #fde68a; border-color: #d97706; box-shadow: 0 0 0 1.5px #d97706; border-radius: 12px; }
    .tw-clean p.cl-now { box-shadow: none; border-radius: 0; background: #fcd34d; } .tw-list li.cl-now { border-radius: 8px; } .tw-btn.cl-now { background: #065f46; box-shadow: 0 0 0 2px #fff, 0 0 0 5px #f59e0b; border-radius: 12px; }
    .tw-rows div.cl-now { box-shadow: 0 0 0 3px #fde68a; }
    /* One day's window */
    .tw-panel.tw-one { max-width: 440px; } .tw-one .tw-up { margin-top: 13px; } .tw-one .tw-now { margin-top: 13px; }
    .tw-mid { align-items: center; }
    .tw-rows { margin: 12px 0 0; font-size: 14px; line-height: 1.4; } .tw-rows div { display: flex; justify-content: space-between; gap: 14px; padding: 7px 0; border-bottom: 1px solid #f5f5f4; } .tw-rows dt { color: #57534e; } .tw-rows dt small { font-size: 12px; color: #78716c; white-space: nowrap; } .tw-rows dd { margin: 0; font-weight: 600; text-align: right; } .tw-rows dd span { white-space: nowrap; }
    .tw-map { height: 236px; border: 1px solid #d6d3d1; border-radius: 13px; }
    .tw-open { position: absolute; z-index: 3; left: 9px; top: 9px; min-height: 36px; padding: 7px 12px; border: 0; border-radius: 10px; background: rgba(255,255,255,.95); color: #065f46; font-family: inherit; font-size: 13px; font-weight: 700; line-height: 1.2; box-shadow: 0 1px 6px rgba(0,0,0,.28); cursor: pointer; }
    .tw-play { display: flex; align-items: center; gap: 11px; margin-top: 9px; }
    .tw-play button { flex: none; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: #065f46; color: #fff; cursor: pointer; display: grid; place-items: center; }
    .tw-play button:hover { background: #047857; } .tw-play svg { width: 19px; height: 19px; fill: currentColor; }
    .tw-play div { flex: 1; min-width: 0; } .tw-play input { display: block; width: 100%; margin: 0; height: 26px; accent-color: #065f46; cursor: pointer; }
    .tw-miss { margin: 5px 0 0 55px; font-size: 12.5px; line-height: 1.3; color: #9a3412; } .tw-miss[hidden] { display: none; }
    .tw-span { display: flex; margin-top: 9px; border: 1.5px solid #065f46; border-radius: 12px; overflow: hidden; }
    .tw-span button { flex: 1 1 0; min-width: 0; min-height: 44px; padding: 4px 6px; border: 0; background: #fff; color: #065f46; font-family: inherit; font-size: 13.5px; font-weight: 700; line-height: 1.2; cursor: pointer; }
    .tw-span small { display: block; font-size: 11.5px; font-weight: 500; color: #57534e; }
    .tw-span button[aria-pressed="true"] { background: #065f46; color: #fff; cursor: default; } .tw-span button[aria-pressed="true"] small { color: #d1fae5; }
    .tw-play p { display: flex; justify-content: space-between; margin: 0; font-size: 12px; line-height: 1.3; color: #57534e; } .tw-play p b { color: #065f46; }
    .tw-list { display: grid; gap: 10px; margin: 10px 0 0; padding: 0; list-style: none; font-size: 14.5px; line-height: 1.36; }
    .tw-list li { display: grid; grid-template-columns: 13px minmax(0, 1fr); gap: 9px; } .tw-list li > i { width: 12px; height: 12px; margin-top: 4px; border-radius: 50%; background: var(--c, #a8a29e); }
    .tw-list small { display: block; font-size: 12.5px; color: #57534e; }
    .tw-list .hot { margin: -5px -8px; padding: 6px 8px; border-radius: 10px; background: #fef3c7; }
    .tw-btn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 46px; margin-top: 11px; padding: 8px 14px; border: 0; border-radius: 12px; background: #065f46; color: #fff; font-family: inherit; font-size: 15.5px; font-weight: 700; line-height: 1.25; cursor: pointer; text-decoration: none; box-sizing: border-box; }
    .tw-btn:hover { background: #047857; }
    .tw-more { min-height: 40px; margin-top: 4px; padding: 0; border: 0; background: none; color: #065f46; font-family: inherit; font-size: 14px; font-weight: 600; line-height: 1.3; text-decoration: underline; cursor: pointer; }
    .tw-list .tw-more { min-height: 38px; margin: -4px 0 -7px; } /* a parade's map */
    .tw-clean { border: 1px solid #e7e5e4; border-radius: 13px; overflow: hidden; font-size: 14.5px; line-height: 1.4; } .tw-clean p { margin: 0; padding: 9px 12px; } .tw-clean p + p { border-top: 1px solid #e7e5e4; } .tw-clean b { display: block; } .tw-clean .soon { background: #fef3c7; }
    .tw-foot { margin: 9px 0 0; font-size: 13px; line-height: 1.45; color: #57534e; } .tw-foot a, .tw-by a { color: #065f46; text-decoration: underline; }
    .tw-by { margin: 18px 0 0; padding-top: 10px; border-top: 1px solid #e7e5e4; font-size: 11.5px; line-height: 1.5; color: #78716c; }
    .tw-spot { left: -11px; top: -11px; width: 22px; height: 22px; border-radius: 50%; border: 2.5px solid #fff; background: var(--c); box-shadow: 0 1px 4px rgba(0,0,0,.5); color: #fff; font: 800 13px/17px system-ui, sans-serif; text-align: center; }
    .tw-spot::before { content: ""; position: absolute; inset: -12px; }
    .tw-here { left: -13px; top: -26px; font-size: 24px; line-height: 1; filter: drop-shadow(0 1px 1.5px rgba(0,0,0,.6)); }
    /* The whole-screen map */
    .tw-whole { position: fixed; inset: 0; z-index: 75; display: flex; flex-direction: column; background: #fff; }
    .tw-whole[hidden] { display: none; }
    .tw-top p { flex: 1; min-width: 0; margin: 0; padding: 0 4px; font-size: 16px; font-weight: 700; line-height: 1.25; }
    .tw-small { margin-top: 5px !important; font-size: 12.5px; color: #57534e; }
    .tw-end { left: 0; top: 0; transform: translate(-50%, -50%); padding: 3px 8px 4px; border-radius: 999px; background: #15803d; border: 2px solid #fff; box-shadow: 0 1px 5px rgba(0,0,0,.5); color: #fff; font: 700 12px/1.2 system-ui, sans-serif; white-space: nowrap; } .tw-end.last { background: #44403c; }
    .tw-top { flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: #581c87; color: #fff; }
    .tw-tabs { flex: 1; display: flex; gap: 5px; min-width: 0; }
    .tw-tabs button { flex: 1 1 0; min-width: 0; min-height: 44px; padding: 4px 3px; border: 0; border-radius: 11px; background: rgba(255,255,255,.14); color: #fff; font-family: inherit; font-size: clamp(11.5px, 3.3vw, 14px); font-weight: 700; line-height: 1.15; cursor: pointer; }
    .tw-tabs button[aria-selected="true"] { background: #ffc72c; color: #3b0764; }
    .tw-top .tw-x { position: static; float: none; margin: 0; box-shadow: none; flex: none; background: rgba(255,255,255,.16); color: #fff; }
    .tw-full { position: relative; flex: 1; min-height: 0; } .tw-full > * { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
    .tw-live { position: relative; overflow: hidden; background: #f5f5f4; } .tw-live > iframe, .tw-live > .tw-wait, .tw-live > .tw-cover { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
    .tw-cover { z-index: 2; padding: 0; background: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .tw-wait { display: grid; place-items: center; padding: 24px; box-sizing: border-box; text-align: center; color: #57534e; font-size: 15px; }
    .tw-under { flex: none; max-height: 34vh; overflow-y: auto; padding: 9px 12px calc(10px + env(safe-area-inset-bottom)); font-size: 13.5px; line-height: 1.4; box-shadow: 0 -2px 10px rgba(0,0,0,.14); z-index: 2; }
    .tw-again { padding: 6px 0; border: 0; background: none; color: #065f46; font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
    .tw-under p { margin: 0; } .tw-under .tw-play { margin-top: 0; }
    .tw-key { display: flex; flex-wrap: wrap; gap: 4px 13px; } .tw-key span { display: inline-flex; align-items: center; gap: 5px; } .tw-key i { width: 11px; height: 11px; border-radius: 50%; background: var(--c); } .tw-key .bar { width: 18px; height: 5px; border-radius: 3px; }
    @media (min-width: 640px) { .tw-wrap { padding: 24px; } .tw-panel { padding: 20px 24px 22px; } .tw-x { margin: -12px -16px -48px auto; } .tw-head { margin: -20px -24px 0; padding: 20px 24px 0; } .tw-map { height: 280px; } .tw-strip { margin: 0 -24px; padding: 2px 24px 5px; scroll-padding: 0 24px; } }
    @media (hover: hover) and (pointer: fine) { .tw-strip { margin: 0; padding: 2px 1px 5px; scroll-padding: 0; } } /* a mouse has its arrows, at the ends of the row */
    @media (prefers-reduced-motion: reduce) { .tw-strip.look button { animation: none; } }
    /* Computers: weather and radar on the left, the streets on the right */
    @media (min-width: 1000px) { .tw-panel { max-width: 1040px; } .tw-cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 30px; } .tw-map { height: 320px; } }`;
  const PLAY = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.500 3v14a.8.8 0 0 0 1.200.7l11-7a.8.8 0 0 0 0-1.400l-11-7A.8.8 0 0 0 5.500 3z"/></svg>', PAUSE = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="3" width="4.500" height="14" rx="1.200"/><rect x="11.500" y="3" width="4.500" height="14" rx="1.200"/></svg>';
  const list = (rows, none) => (rows.length ? `<ul class="tw-list">${rows.map((r) => `<li class="${r.hot ? "hot" : ""}" data-m="${escapeHtml(r.mark)}"><i style="--c:${r.color}"></i><div>${escapeHtml(r.text)}${r.small ? `<small>${escapeHtml(r.small)}</small>` : ""}${r.map ? `<button type="button" class="tw-more" data-route="${escapeHtml(r.map)}">Map of the route${r.maps ? "s" : ""}</button>` : ""}</div></li>`).join("")}</ul>` : `<p class="tw-note">${none}</p>`);

  let up = false, focus = null, timer = 0, maps = [], drawn = ""; // drawn: the weather part as it's on the page
  let came = {}; // which of them have answered since the page was opened, well or not
  const sources = () => ({ reports: loadReports(), calendar: typeof Redesign !== "undefined" && Redesign.figuresReady ? Redesign.figuresReady() : null, weather: typeof Weather !== "undefined" ? Weather.load().then(() => Weather.loadNow()) : null });
  const ready = () => Promise.allSettled(Object.values(sources()));
  function css() { if (!$("tw-css")) { const st = document.createElement("style"); st.id = "tw-css"; st.textContent = CSS; document.head.appendChild(st); } }
  function open() {
    const m = $("traffic-modal");
    if (!m || up) return;
    css();
    up = true;
    came = {};
    focus = document.activeElement;
    m.innerHTML = `<div class="tw-back" data-tw="close"></div><div class="tw-wrap" data-tw="close"><div class="tw-panel">
      <button type="button" class="tw-x" data-tw="close" aria-label="Close">×</button><header class="tw-head"><h2 id="traffic-title">Traffic &amp; Weather</h2><p class="tw-sub"></p><button type="button" class="tw-ask" data-tw="ask" hidden><u aria-hidden="true">⛅</u><span>Want another day's forecast? ${T} any day below.</span></button><div class="tw-hear"></div></header><div class="tw-up" role="status"></div>
      <div class="tw-cols"><div><section class="tw-s" data-part="weather"></section><section class="tw-s" data-part="radar"></section></div>
      <div><section class="tw-s" data-part="live"></section><section class="tw-s" data-part="roads"></section><section class="tw-s" data-part="parades"></section><section class="tw-s" data-part="clean"></section></div></div><p class="tw-by"></p></div></div>`;
    m.querySelector('[data-part="radar"]').innerHTML = `<h3>Radar <span></span></h3><div class="tw-map"></div>${playBar()}`;
    m.querySelector('[data-part="live"]').innerHTML = `<h3>Traffic right now <span>from drivers, by Waze</span></h3><div class="tw-map tw-live"></div><p class="tw-foot">Orange and red streets are moving slowly.</p>`;
    m.querySelector('[data-part="roads"]').innerHTML = `<h3>Crashes and closures <span></span></h3><div class="tw-map"></div><div class="tw-reports"></div>`;
    m.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    m.scrollTop = 0;
    draw();
    const at = (p) => m.querySelector(`[data-part="${p}"]`), mapOf = (p) => at(p).querySelector(".tw-map");
    maps = [radarMap(mapOf("radar"), false, at("radar")), roadMap(mapOf("roads"), false), liveMap(mapOf("live"))];
    m.querySelector(".tw-x").focus({ preventScroll: true });
    const look = () => { for (const [k, p] of Object.entries(sources())) Promise.resolve(p).catch(() => {}).then(() => { came[k] = true; if (up) { draw(); maps[1].fresh(); tell(); } }); }; // each part as soon as it comes
    look();
    timer = setInterval(() => { if (document.hidden) return; look(); maps[0].later(); }, 5 * MIN);
    document.dispatchEvent(new CustomEvent("day-window", { detail: { traffic: true } })); // Claudia may read it (assets/guide.js)
  }
  function close() {
    if (big) { closeMap(); return true; }
    if (!up) return false;
    up = false;
    shutDay();
    clearInterval(timer);
    maps.forEach((x) => x.end());
    maps = [];
    const m = $("traffic-modal");
    m.classList.add("hidden");
    m.innerHTML = "";
    document.body.style.overflow = "";
    if (focus && focus.isConnected) focus.focus({ preventScroll: true });
    return true;
  }
  // Everything but the maps, from what's known at the moment
  function draw() {
    const m = $("traffic-modal"), c = clock(), at = (p) => m.querySelector(`[data-part="${p}"]`);
    m.querySelector(".tw-sub").textContent = `${DAY[c.wd]}, ${date(c.key)} · ${time(c.h + c.m / 60)}`;
    const heads = headsUp(), box = m.querySelector(".tw-up");
    const has = known(c), wait = (!has.weather && !came.weather) || (!has.calendar && !came.calendar), both = has.weather && has.calendar;
    const not = [has.weather && "no rain in market hours", "no street cleaning", has.calendar && !parades(c).some((p) => p.i <= 1) && "no parades"].filter(Boolean), when = c.h >= 17 ? "tonight or tomorrow" : "today";
    box.classList.toggle("fine", !heads.length && both);
    box.innerHTML = heads.length ? heads.map((x) => `<p data-k="${x.kind}">${escapeHtml(x.text)}</p>`).join("") : `<p>${wait ? "Checking the weather, street cleaning and parades…" : both ? `Nothing in the way ${when}: ${join(not)}.` : `${upper(join(not))} ${when}. ${upper([!has.weather && "the forecast", !has.calendar && "the calendar's parades"].filter(Boolean).join(" and "))} couldn't be loaded.`}</p>`;
    const W = at("weather"), html = weatherHtml(c), kept = [".tw-hours", ".tw-strip"].map((q) => { const e = W.querySelector(q); return e ? e.scrollLeft : 0; }); // they may have moved the hours or the days along
    if (html !== drawn || !W.firstChild) {
      drawn = html;
      W.innerHTML = html;
      if (W.querySelector(".tw-hours")) W.querySelector(".tw-hours").scrollLeft = kept[0];
      days(kept[1]);
    }
    const R = m.querySelector('[data-part="roads"]');
    R.querySelector("h3 span").textContent = reportsAge();
    R.querySelector(".tw-reports").innerHTML = reportsHtml();
    const P = parades(c).slice(0, 6);
    at("parades").innerHTML = `<h3>Parades <span>the next three weeks</span></h3>${list(P.map((p, i) => ({ mark: `p${i}`, color: p.near ? "#dc2626" : "#f59e0b", hot: p.i <= 1, text: `${p.name}: ${p.i <= 1 ? dayWord(p.key, c) : short(p.key)}${p.when ? `, ${p.when}` : ""}`, small: `${p.where}${p.walk ? " · traffic stops as it passes" : ` · ${noParking(p)}`}`, map: p.routes.length ? p.id : "", maps: p.many })), has.calendar || P.length ? "None on the calendar." : came.calendar ? "The calendar couldn't be loaded." : "Looking at the calendar…")}`;
    const S = cleaning(c);
    at("clean").innerHTML = `<h3>Street cleaning <span>8 AM to noon, cars get towed</span></h3><div class="tw-clean">${S.map((s) => `<p class="${s.soon ? "soon" : ""}" data-wd="${s.wd}"><b>${DAY[s.wd]}s${s.key === c.key ? " (today)" : s.key === after(c.key) ? " (tomorrow)" : ""}</b>${escapeHtml(join(s.streets))}</p>`).join("")}</div>
      <p class="tw-foot">Meters run Monday to Saturday, 8 AM to 7 PM. Most other spots in the Quarter: two hours without a permit, 7 AM to 7 PM. <a href="https://nola.gov/find-parking-rules/" target="_blank" rel="noopener">Parking rules</a></p>`;
    at("clean").querySelector(".tw-clean").insertAdjacentHTML("afterend", '<button type="button" class="tw-more" data-tw="streets">See these streets on the map</button>');
    if (up) setTimeout(() => document.dispatchEvent(new CustomEvent("traffic-drawn")), 0); // Claudia may be marking something there (assets/guide.js)
    m.querySelector(".tw-by").innerHTML = `Weather: <a href="https://www.weather.gov/lix/" target="_blank" rel="noopener">National Weather Service</a>. Radar: <a href="https://radar.weather.gov/" target="_blank" rel="noopener">National Weather Service</a>, with NOAA's forecast of it. Traffic: <a href="https://511la.org/" target="_blank" rel="noopener">Louisiana 511</a>. Street flooding and accidents from 911 calls: the city's <a href="https://streetwise.nola.gov/" target="_blank" rel="noopener">Streetwise</a>. Closures for events: <a href="https://ready.nola.gov/" target="_blank" rel="noopener">NOLA Ready</a>.`;
  }
  const noParking = (p) => `no parking on the route${p.many ? "s" : ""} from ${p.clear === null ? "two hours before" : time(p.clear)}${p.missing && !p.routes.length ? "; the route isn't out yet" : ""}`;
  // The same for a listing's card in a day's window (assets/app.js): the way to the map, and from when there's no parking. Nothing for a day gone by
  function routeHtml(ev, key) {
    const L = typeof Routes === "undefined" ? [] : paradesOf(ev, key).filter((p) => !p.walk);
    if (L.some((p) => p.missing) && !L.some((p) => p.routes.length)) seek().then((some) => { if (some) document.querySelectorAll("[data-route-of]").forEach((e) => { if (e.dataset.routeOf === L[0].id) e.outerHTML = routeHtml(ev, key); }); }); // the city may have it by now
    return L.length ? `<span data-route-of="${escapeHtml(L[0].id)}">${L.map((p) => `<span class="mt-1 flex items-baseline justify-between gap-2 text-sm">${p.routes.length ? `<button type="button" data-route="${escapeHtml(p.id)}" class="text-left font-semibold text-emerald-800 underline">${L.length > 1 ? `${escapeHtml(p.name.replace(/ \(.*$/, ""))}: map` : `Map of the route${p.many ? "s" : ""}`}</button>` : `<span class="text-xs text-stone-500">${L.length > 1 ? escapeHtml(p.name.replace(/ \(.*$/, "")) : p.missing ? "The route isn't out yet" : ""}</span>`}<span class="shrink-0 text-xs text-stone-600">No parking there from ${p.clear === null ? "two hours before" : time(p.clear)}</span></span>`).join("")}</span>` : "";
  }
  // Hour by hour. cur: the hour it is now, if it's in there
  const hoursHtml = (list, cur) => `<div class="tw-hours" tabindex="0" aria-label="Hour by hour">${list.map((x) => `<div class="${(x.pop || 0) >= 40 ? "r" : ""}${night({ key: x.key, h: x.hour, m: 0 }) ? " n" : ""}" data-h="${x.key} ${x.hour}">${x === cur ? "Now" : `${((x.hour + 11) % 12) + 1}${x.hour < 12 ? "a" : "p"}`}<u>${icon(x)}</u>${Math.round(x.temp)}°<i>${(x.pop || 0) >= 10 ? `${Math.round(x.pop)}%` : ""}</i></div>`).join("")}</div>`;
  const windLine = (w, feels) => [`High ${Math.round(w.hi)}°, low ${Math.round(w.lo)}°`, w.wind === null || w.wind === undefined ? "" : `wind up to ${Math.round(w.wind)} mph`, feels].filter(Boolean).join(" · ");
  function weatherHtml(c) {
    const h = hours(24), now = typeof Weather !== "undefined" ? Weather.now() : null, cur = h[0], day = typeof Weather !== "undefined" ? Weather.get(c.key) : null, tom = after(c.key), next = typeof Weather !== "undefined" ? Weather.get(tom) : null;
    // From 6 PM it's tomorrow's forecast; tonight's is first in the row of days
    if (evening(c) && next && next.kind === "forecast") return `<h3>Weather <span>tomorrow, ${short(tom)}</span></h3>
      <div class="tw-now"><b><u>${next.icon}</u>${Math.round(next.hi)}°</b><p>${escapeHtml(next.text)}<br>${windLine(next)}</p></div>
      ${((r) => (headsUp().some((x) => x.kind === "rain") ? "" : `<p class="tw-note">${r}</p>`))(rainOf(tom, c))}${hoursHtml(dayHours(tom, c))}${daysHtml(c)}`;
    if (!cur && !now) return `<h3>Weather</h3><p class="tw-note">${came.weather ? "The forecast couldn't be loaded. Please check your connection." : "Looking up the forecast…"}</p>${daysHtml(c)}`;
    const temp = now ? now.temp : cur.temp, feels = now ? now.feels : cur.feels, wind = now ? now.wind : cur.wind, sky = now && now.text ? now.text : (Weather.describe(cur.code) || {}).text || "";
    const today = h.filter((x) => x.key === c.key), rest = rainLine(today, true), then = rainLine(inDay(tom, 7, 19), false);
    return `<h3>Weather <span>${now ? `measured at ${time(((t) => t.h + t.m / 60)(clock(now.at)))}` : "forecast"}</span></h3>
      <div class="tw-now"><b>${Math.round(temp)}°</b><p>${escapeHtml(sky)}${feels !== null && feels !== undefined && Math.abs(feels - temp) >= 3 ? `, feels like ${Math.round(feels)}°` : ""}<br>${day ? `High ${Math.round(day.hi)}°, low ${Math.round(day.lo)}°` : ""}${wind !== null && wind !== undefined ? `${day ? " · " : ""}${wind < 1.5 ? "no wind" : `wind ${Math.round(wind)} mph`}` : ""}${[now && now.rh ? `humidity ${Math.round(now.rh)}%` : "", sunLine(c).text].filter(Boolean).map((t, i) => (i ? ` · ${t}` : `<br>${upper(t)}`)).join("")}</p></div>
      <p class="tw-note">${rest ? (headsUp().some((x) => x.text === `${rest}.`) ? "" : `${rest}. `) : c.h >= 17 ? "No rain tonight. " : "No rain expected today. "}${then ? `Tomorrow: ${then.charAt(0).toLowerCase()}${then.slice(1)}.` : "Tomorrow looks dry."}</p>
      ${hoursHtml(h, cur)}${daysHtml(c)}`;
  }
  // Sunrise while it's still to come, sunset from noon on: { text, say }
  function sunLine(c) {
    if (typeof Weather === "undefined") return {};
    const s = Weather.sun(c.key), t = c.h + c.m / 60;
    return t < s.rise ? { text: `sunrise ${time(s.rise)}`, say: `The sun comes up at ${time(s.rise)}.` } : t >= 12 && t < s.set ? { text: `sunset ${time(s.set)}`, say: `The sun sets at ${time(s.set)}.` } : {};
  }
  const icon = (x) => { const d = Weather.describe(x.code); return !d ? "" : night({ key: x.key, h: x.hour, m: 0 }) && x.code <= 2 ? (x.code === 0 ? "🌙" : "☁️") : d.icon; };

  // ---------------------------------------------------------------- another day's weather
  // Adam, 2026-12-30, 7:32 PM: "Maybe the next 13 days could by displayed on a sliding ticker where the next 7 days are displayed now, and when
  // clicked/tapped, another window could pop up with just that day's weather details and Claudia in her normal position." And: "if a vendor
  // accesses this function after 6pm, it can default to tomorrow's forecast, with today appearing at the beginning of the sliding ticker, in case
  // they still wanted to look at the evening's weather."
  const NEXT = 13, evening = (c) => c.h >= 18, T = window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches ? "Click" : "Tap";
  const away = (key, c) => Math.round((Date.parse(`${key}T12:00:00Z`) - Date.parse(`${c.key}T12:00:00Z`)) / 864e5);
  // A day's hours: from now until the morning for tonight, 5 AM to midnight for any other day
  function dayHours(key, c) {
    if (key === c.key) return hours(24).filter((x) => x.key === c.key || x.hour < 6);
    const w = Weather.get(key);
    return w && w.hours ? w.hours.map((x, hour) => (x && x.temp !== null && x.temp !== undefined ? { key, hour, ...x } : null)).filter((x) => x && x.hour >= 5) : [];
  }
  // The rain on a day, in a line. A week ahead no forecast knows the hour, so from then on it's the part of the day
  function rainOf(key, c, spoken) {
    const list = dayHours(key, c), tonight = key === c.key, most = Math.max(0, ...list.map((x) => x.pop || 0)), n = spoken ? " percent" : "%";
    if (!list.length) return "";
    if (most < 30) return most < 15 ? `No rain is expected${tonight ? " tonight" : ""}.` : `Only a small chance of rain, about ${Math.round(most)}${n}.`;
    if (away(key, c) < 7) return `${rainLine(list, tonight)}.`;
    const parts = [["in the morning", 5, 12], ["in the afternoon", 12, 17], ["in the evening", 17, 24]].filter(([, a, b]) => list.some((x) => x.hour >= a && x.hour < b && (x.pop || 0) >= 30)).map(([t]) => t), storm = list.some((x) => STORM(x.code) && (x.pop || 0) >= 30);
    return `There's ${/^(8|11$|18$)/.test(Math.round(most)) ? "an" : "a"} ${Math.round(most)}${n} chance of ${storm ? "thunderstorms" : "rain"}${parts.length === 3 ? ", off and on all day" : ` ${join(parts).replace(/ and in the /, " and ")}`}.`;
  }
  const extra = (key, c) => { // what else could matter to somebody at a table outside: [{ k, text, say }]
    const w = Weather.get(key), at = key === c.key ? dayHours(key, c) : dayHours(key, c).filter((x) => x.hour >= 10 && x.hour < 17), out = [], when = key === c.key ? "tonight" : "in market hours"; // market hours, or tonight
    const gust = Math.max(0, ...at.map((x) => x.gust || 0), key === c.key || at.some((x) => x.gust) ? 0 : (w && w.gusts) || 0), f = at.map((x) => x.feels ?? x.temp).filter((x) => x !== null && x !== undefined), hot = Math.max(-99, ...f), cold = Math.min(999, ...f);
    if (gust >= 25) out.push({ k: "wind", text: `Gusts up to ${Math.round(gust)} mph ${when}.`, say: `Expect gusts up to ${Math.round(gust)} miles an hour ${when}.` });
    if (hot >= 98) out.push({ k: "heat", text: `It will feel like ${Math.round(hot)}° ${when}.`, say: `It will feel like ${Math.round(hot)} degrees ${when}.` });
    else if (f.length && cold <= 42) out.push({ k: "cold", text: `It will feel as cold as ${Math.round(cold)}° ${when}.`, say: `It will feel as cold as ${Math.round(cold)} degrees ${when}.` });
    return out;
  };
  // The row that slides: tonight (in the evening) and the next 13 days, as far as the forecasts go
  function daysHtml(c) {
    if (typeof Weather === "undefined") return "";
    const eve = evening(c), L = [];
    for (let i = eve ? 0 : 1; i <= NEXT; i++) {
      const key = after(c.key, i), w = Weather.get(key), h = i ? null : dayHours(key, c);
      if (i ? !w || w.kind !== "forecast" : !h.length) continue;
      const worst = i ? null : h.reduce((a, x) => ((x.pop || 0) > (a.pop || 0) ? x : a), h[0]), hi = i ? w.hi : Math.max(...h.map((x) => x.temp)), lo = i ? w.lo : Math.min(...h.map((x) => x.temp)), pop = i ? w.marketRainChance || 0 : worst.pop || 0, look = i ? w.icon : icon((worst.pop || 0) >= 30 ? worst : h[0]);
      const text = i ? w.text : (Weather.describe(((worst.pop || 0) >= 30 ? worst : h[0]).code) || {}).text || "";
      L.push(`<button type="button" data-tw="day" data-day="${key}"${i ? (eve && i === 1 ? ' class="on" aria-current="date"' : "") : ' class="eve"'} aria-label="${i ? `${DAY[weekday(key)]}, ${date(key)}` : "Tonight"}: ${escapeHtml(text.toLowerCase())}, high ${Math.round(hi)}, low ${Math.round(lo)}${pop >= 10 ? `, ${Math.round(pop)}% chance of rain` : ""}. Open its forecast"><b>${i ? DAY[weekday(key)].slice(0, 3) : "Tonight"}</b><small>${MONTH[Number(key.slice(5, 7)) - 1].slice(0, 3)} ${Number(key.slice(8))}</small><u>${look}</u><em>${Math.round(hi)}°</em> <small>${Math.round(lo)}°</small><i>${pop >= 10 ? `${Math.round(pop)}%` : ""}</i></button>`);
    }
    return L.length ? `<div class="tw-days"><p>${T} a day for its forecast</p><button type="button" class="tw-go back" data-tw="back" aria-label="Earlier days" hidden>‹</button><div class="tw-strip">${L.join("")}</div><button type="button" class="tw-go on" data-tw="on" aria-label="Later days">›</button></div>` : "";
  }
  // The arrows for a mouse: one at each end, as long as there's more that way
  function arrows(strip) {
    const [a, b] = strip.parentElement.querySelectorAll(".tw-go"), set = () => { a.hidden = strip.scrollLeft < 4; b.hidden = strip.scrollLeft > strip.scrollWidth - strip.clientWidth - 4; };
    strip.addEventListener("scroll", set, { passive: true });
    set();
  }
  const calm = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  let slid = 0; // when the row slid into place: once a visit, the first time it's there, so that it shows there are more days
  function days(kept) { // kept: how far they had moved it, before the page was brought up to date
    const strip = $("traffic-modal").querySelector(".tw-strip");
    $("traffic-modal").querySelector(".tw-ask").hidden = !strip;
    if (!strip) return;
    if (slid) strip.scrollLeft = Date.now() - slid < 900 ? 0 : kept;
    else {
      slid = Date.now();
      if (!calm()) { strip.scrollLeft = 150; requestAnimationFrame(() => strip.scrollTo({ left: 0, behavior: "smooth" })); }
    }
    arrows(strip);
  }
  // The line at the top of the page brings the row into view
  function toDays() {
    const strip = $("traffic-modal").querySelector(".tw-strip");
    if (!strip) return;
    strip.parentElement.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
    strip.classList.remove("look");
    void strip.offsetWidth;
    strip.classList.add("look");
  }

  // ---- the day's own window
  let dayKey = "";
  const dayName = (key, c) => { const i = away(key, c), hol = typeof Faq !== "undefined" ? Faq.holiday(key) : ""; return [i === 0 ? "This evening" : i === 1 ? "Tomorrow" : `${i} days from now`, hol].filter(Boolean).join(" · "); };
  function dayHtml(key, c) {
    const w = Weather.get(key), h = dayHours(key, c), tonight = key === c.key, row = (k, v, mark) => (v ? `<div${mark ? ` data-k="${mark}"` : ""}><dt>${k}</dt><dd>${v}</dd></div>` : "");
    if ((!w || w.kind !== "forecast") && !h.length) return '<p class="tw-note">The forecast for this day couldn\'t be loaded. Please check your connection.</p>';
    const part = (a, b) => { const p = Weather.partOfDay(w, [a, b]); return !p || p.tHi === null ? "" : `<span>${p.icon} ${escapeHtml(p.text)},</span> <span>${Math.round(p.tLo) === Math.round(p.tHi) ? "" : `${Math.round(p.tLo)}–`}${Math.round(p.tHi)}°${p.pop !== null && p.pop >= 10 ? `,</span> <span>${Math.round(p.pop)}% rain` : ""}</span>`; };
    const rain = rainOf(key, c), more = extra(key, c), al = alertsOf([key]), wet = !!rain && !/^No rain|^Only a small/.test(rain), sun = Weather.sun(key), first = h[0];
    const rh = (tonight ? h : h.filter((x) => x.hour >= 10 && x.hour < 17)).map((x) => x.rh).filter((v) => v !== null && v !== undefined), wind = tonight ? Math.max(...h.map((x) => x.wind || 0)) : w.wind, gust = Math.max(0, ...(tonight ? h : []).map((x) => x.gust || 0), tonight ? 0 : w.gusts || 0);
    const eff = tonight ? null : effect(key);
    return `<div class="tw-now">${tonight ? `<b><u>${icon(first)}</u>${Math.round(first.temp)}°</b><p>${escapeHtml((Weather.describe(first.code) || {}).text || "")}<br>Down to ${Math.round(Math.min(...h.map((x) => x.temp)))}° by morning</p>` : `<b><u>${w.icon}</u>${Math.round(w.hi)}°</b><p>${escapeHtml(w.text)}<br>High ${Math.round(w.hi)}°, low ${Math.round(w.lo)}°</p>`}</div>
      <div class="tw-up${wet || more.length || al.length ? "" : " fine"}">${[...al.map((a) => ({ k: "alert", text: `${alertText(a, c)}.` })), { k: "rain", text: rain }, ...more].filter((x) => x.text).map((x) => `<p data-k="${x.k}">${escapeHtml(x.text)}</p>`).join("")}</div>
      ${hoursHtml(h, tonight ? first : null)}
      <dl class="tw-rows">${tonight ? "" : row("Morning <small>8 AM–noon</small>", part(8, 12)) + row("Afternoon <small>noon–5 PM</small>", part(12, 17)) + row("Evening <small>5–10 PM</small>", part(17, 22)) + row("Chance of rain <small>10 AM–5 PM</small>", w.marketRainChance === null || w.marketRainChance === undefined ? "" : `${Math.round(w.marketRainChance)}%`)}
      ${row("Wind", wind === null || wind === undefined ? "" : `up to ${Math.round(wind)} mph${gust > wind + 3 ? `, gusts ${Math.round(gust)}` : ""}`)}${row(`Humidity${tonight ? "" : " <small>10 AM–5 PM</small>"}`, rh.length ? `${Math.round(rh.reduce((a, b) => a + b, 0) / rh.length)}%` : "")}${row(tonight ? "Sunset" : "Sunrise and sunset", tonight ? time(sun.set) : `<span>${time(sun.rise)},</span> <span>${time(sun.set)}</span>`)}
      ${row("Market visitors", eff === null ? "" : Math.abs(eff) < 1 ? `as in ${MONTH[Number(key.slice(5, 7)) - 1]}'s usual weather` : `about ${Math.abs(eff)}% ${eff > 0 ? "more" : "fewer"} than in ${MONTH[Number(key.slice(5, 7)) - 1]}'s usual weather`, "market")}</dl>
      ${w ? Weather.notesHtml(key, w) + Weather.creditHtml(w, Weather.alertsFor(key).length > 0) : ""}`;
  }
  // What the day's weather does to the crowd at the market, in percent, as on the calendar; null where that isn't known
  function effect(key) { const F = typeof Redesign !== "undefined" && Redesign.figures ? Redesign.figures() : null, d = F && F.day(key); return d && d.known && d.weather && d.dry ? Math.round((d.visitors / d.dry - 1) * 100) : null; }
  function openDay(key) {
    const m = $("twday-modal"), c = clock();
    if (!m || dayKey) return;
    dayKey = key;
    m.innerHTML = `<div class="tw-back" data-tw="shut"></div><div class="tw-wrap tw-mid" data-tw="shut"><div class="tw-panel tw-one">
      <button type="button" class="tw-x" data-tw="shut" aria-label="Close this day">×</button><header class="tw-head"><h2 id="twday-title">${DAY[weekday(key)]}, ${date(key)}</h2><p class="tw-sub">${escapeHtml(dayName(key, c))}</p><div class="tw-hear"></div></header><div class="tw-day">${dayHtml(key, c)}</div></div></div>`;
    m.classList.remove("hidden");
    m.scrollTop = 0;
    const strip = m.querySelector(".tw-hours"), at = strip && key !== c.key ? [...strip.children][3] : null; // it starts at 8 AM; a swipe brings the early hours
    if (at) strip.scrollLeft = at.offsetLeft - strip.offsetLeft;
    m.querySelector(".tw-x").focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent("day-window", { detail: { key, weather: true } })); // Claudia may read it (assets/guide.js)
  }
  function shutDay() {
    if (!dayKey) return false;
    const m = $("twday-modal"), key = dayKey;
    dayKey = "";
    m.classList.add("hidden");
    m.innerHTML = "";
    if (!up) return true;
    const b = $("traffic-modal").querySelector(`[data-day="${key}"]`);
    if (b) b.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent("day-window", { detail: { traffic: true, back: true } })); // and she's back on the page, quiet
    return true;
  }
  // What Claudia reads, a sentence or so at a time, each with what it's about on screen: [{ text, els }]. She marks that, and brings it into view
  // (assets/guide.js; Adam, 2026-12-30, 10:56 PM: "work like the day's event details, where the screen scrolls down on its own, while Claudia
  // stays up in the top-right corner of the screen, and the stats she is summarizing get highlighted")
  const row = (id, text, ...at) => ({ text, els: () => [...new Set(at.flat().filter(Boolean).flatMap((q) => (typeof q === "function" ? q($(id)) : [...$(id).querySelectorAll(q)])))].filter((e) => e && e.getClientRects().length) });
  // The hours it means: those that are likely wet, or else those that may be
  const wetCells = (list) => { const least = wet(list, 50).length ? 50 : 30; return list.filter((x) => (x.pop || 0) >= least).map((x) => `[data-h="${x.key} ${x.hour}"]`); };
  // One day's own window
  function dayRows(key) {
    const c = clock(), i = away(key, c), w = Weather.get(key), h = dayHours(key, c), L = [], add = (text, ...at) => { if (text) L.push(row("twday-modal", text, ...at)); }, note = (start) => (m) => [...m.querySelectorAll(".tw-day > div:not([class^=tw]) p")].filter((p) => p.textContent.startsWith(start));
    const hol = typeof Faq !== "undefined" ? Faq.holiday(key) : "", low = (t) => t.charAt(0).toLowerCase() + t.slice(1);
    if (i === 0) {
      if (!h.length) { add("I couldn't get this evening's weather just now.", ".tw-day > .tw-note"); return L; }
      add(`Here's this evening's weather. It's ${Math.round(h[0].temp)} degrees and ${low((Weather.describe(h[0].code) || {}).text || "calm")}, going down to ${Math.round(Math.min(...h.map((x) => x.temp)))} by morning.`, ".tw-now");
    } else {
      add(`${i === 1 ? "Tomorrow is " : ""}${DAY[weekday(key)]}, ${date(key)}${hol ? `, ${hol}` : ""}.`, "#twday-title");
      if (!w || w.kind !== "forecast") { add("I couldn't get its forecast just now.", ".tw-day > .tw-note"); return L; }
      add(`The forecast: ${low(w.text)}, with a high of ${Math.round(w.hi)} degrees and a low of ${Math.round(w.lo)}.`, ".tw-now");
    }
    alertsOf([key]).forEach((a, k) => add(alertSaid(a, c), (m) => [m.querySelectorAll('.tw-up [data-k="alert"]')[k]]));
    add(rainOf(key, c, true), '[data-k="rain"]', wetCells(h));
    for (const x of extra(key, c)) add(x.say, `[data-k="${x.k}"]`);
    const eff = i ? effect(key) : null, usual = `${MONTH[Number(key.slice(5, 7)) - 1]}'s usual weather`;
    if (eff !== null) add(Math.abs(eff) < 2 ? `For the market, that's about the same as ${usual}.` : `For the market, that should mean about ${Math.abs(eff)}% ${eff > 0 ? "more" : "fewer"} visitors than ${usual} brings.`, '[data-k="market"]');
    if (w && w.extended) add(`That's ${i} days from now, so it can still change.`, note("Extended forecast"));
    return L;
  }
  const dayText = (key) => dayRows(key).map((r) => r.text).join("\n");

  // ---------------------------------------------------------------- the radar (assets/radar.js: where it comes from)
  const MIN = 60 * 1000;
  // Its pictures, oldest first: what the radar saw in the past hour, at each ten minutes and now, and what it's expected to see, every hour for a whole
  // day (Adam, 2026-12-30: "Is it possible to also get a 24-hour radar forecast?"): [{ at, cast, run, h }]
  function past() {
    const now = Math.floor(Date.now() / (2 * MIN)) * 2 * MIN, mark = Math.floor((now - 4 * MIN) / (10 * MIN)) * 10 * MIN;
    return [...[5, 4, 3, 2, 1, 0].map((k) => mark - k * 10 * MIN), now].map((at) => ({ at, cast: false }));
  }
  // The next 6 hours in quarter hours, sharper, or the next 24 by the hour (Adam, 2026-12-30: "Could there be a toggle between the more hi-res 6-hour
  // forecast and the current 24-hour one"). The choice stays on the device, and holds for the small map and the whole-screen one
  let reach = 24;
  try { if (localStorage.getItem("fm:radar") === "6") reach = 6; } catch { /* storage blocked */ }
  const radars = new Set();
  function setSpan(n) {
    if (n === reach) return;
    reach = n;
    try { localStorage.setItem("fm:radar", String(n)); } catch { /* storage blocked */ }
    for (const r of radars) r.respan();
  }
  async function coming() {
    try {
      const h = await (reach === 6 ? Radar.quarters() : Radar.hours()), a = h[0], b = h[h.length - 1];
      if (!a) throw new Error("the radar's forecast isn't there just now");
      how.radar = `with its forecast from ${stampOf(a.run)}${b.run === a.run ? "" : ` and ${stampOf(b.run)}`}, up to ${stampOf(b.at)}`;
      return h.map((p) => ({ ...p, cast: true }));
    } catch (e) { how.radar = e.message; console.warn("Traffic:", e.message); return []; }
  }
  const stampOf = (ms) => { const c = clock(ms), t = time(c.h + c.m / 60); return c.key === clock().key ? t : `${t} ${DAY[c.wd].slice(0, 3)}`; }; // "3 AM Thu" once it's another day
  const playBar = () => `<div class="tw-play"><button type="button" aria-label="Play the radar">${PLAY}</button><div><input type="range" min="0" max="5" value="5" step="1" aria-label="The radar's time"><p><span></span><b>Now</b><span></span></p></div></div><p class="tw-miss" hidden></p><div class="tw-span" role="group" aria-label="How far ahead">${[[6, "Next 6 hours", "every 15 minutes"], [24, "Next 24 hours", "every hour"]].map(([n, t, u]) => `<button type="button" data-span="${n}" aria-pressed="${n === reach}">${t}<small>${u}</small></button>`).join("")}</div>`;
  function radarMap(el, live, box) {
    const map = TileMap.make(el, { base: STREETS, ...CITY, zoom: live ? 8 : 7.6, min: 6, max: 12, live, label: "Radar", tap: live ? null : () => openMap("radar") });
    const bar = box.querySelector(".tw-play"), go = bar.querySelector("button"), slide = bar.querySelector("input"), [from, now, to] = bar.querySelector("p").children, miss = box.querySelector(".tw-miss"), picks = [...box.querySelectorAll("[data-span]")];
    let pics = [], at = 0, playing = 0, turn = 0, gone = false, hour = null;
    map.pins([{ id: "market", ...MARKET, html: '<span class="tw-here" aria-hidden="true">⚜️</span>' }]);
    const seen = (p) => { p.set = map.layer({ url: Radar.seen(p.at), top: 8, show: false, opacity: 0.78 }); p.set.changed = () => { if (pics[at] && pics[at].set === p.set) say(); }; };
    const cast = map.layer({ paint: (ctx, z, x, y) => Radar.paint(ctx, hour, z, x, y, !!(pics[at] && pics[at].m)), top: 8, show: false, opacity: 0.78 }); // one layer for all of the forecast's hours
    // Under the map: which moment it is, and whether all of it came
    function say(wait = "") {
      const p = pics[at], none = p.cast ? !Radar.got(p) : !!p.set && p.set.bad() > 0, coming = p.cast ? none && !p.late : !!p.set && p.set.wait() > 0;
      now.textContent = wait || `${p.cast || (pics[at + 1] && !pics[at + 1].cast) ? stampOf(p.at) : "Now"}${coming ? ", loading…" : p.cast ? ", forecast" : ""}`;
      miss.hidden = !none || (p.cast && !p.late);
      miss.textContent = p.cast ? "This part didn't load. Trying again…" : "Some of the radar didn't load. Trying again…"; // so a missing piece doesn't pass for dry weather
    }
    function show(i) {
      const p = pics[i];
      if (!p) return;
      at = i;
      slide.value = String(i);
      if (!p.cast && !p.set) seen(p);
      for (const q of pics) if (q.set) q.set.set({ show: q === p });
      if (p.cast) {
        hour = Radar.got(p);
        cast.set({ show: true });
        cast.redraw();
        if (!hour) Radar.read(p).then(() => { if (!gone && pics[at] === p) show(at); }, () => { p.late = true; if (gone || pics[at] !== p) return; say(); setTimeout(() => { if (!gone && pics[at] === p) show(at); }, 15000); });
      } else cast.set({ show: false });
      say();
    }
    async function fresh() {
      if (!pics.length) use(past()); // the radar itself doesn't wait for its forecast
      const want = reach, h = await coming();
      if (!gone && want === reach) use([...past(), ...h]);
    }
    function respan() { stop(); picks.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.span) === reach))); say("Loading…"); fresh(); }
    function use(list) {
      const old = pics[at], before = pics, last = list.filter((p) => !p.cast).length - 1;
      pics = list;
      for (const p of before) if (p.set) { const same = pics.find((q) => !q.cast && q.at === p.at); if (same) same.set = p.set; else p.set.end(); }
      slide.max = String(pics.length - 1);
      from.textContent = stampOf(pics[0].at);
      to.textContent = pics.length > last + 1 ? stampOf(pics[pics.length - 1].at) : "";
      const far = pics.length - 1 > last ? Math.ceil((pics[pics.length - 1].at - Date.now()) / (60 * MIN)) : 0, head = box.querySelector("h3 span");
      if (head) head.textContent = far ? `the past hour and the next ${far} hours` : "the past hour";
      show(playing && old && !old.cast ? Math.min(at, last) : old && old.cast ? Math.max(last, pics.findIndex((p) => p.cast && p.at >= old.at)) : last);
      if (playing) load();
    }
    function stop() { clearTimeout(playing); playing = 0; turn++; go.innerHTML = PLAY; go.setAttribute("aria-label", "Play the radar"); }
    // All of it gets loaded once somebody moves through it, the hours nearest to where they are first
    let loading = null;
    const here = (p) => (p.cast ? !!Radar.got(p) : !!p.set && !p.set.wait());
    function load() {
      if (!playing && navigator.connection && navigator.connection.saveData) return; // somebody who saves data gets only what they look at
      for (const p of pics) if (!p.cast) { if (!p.set) seen(p); p.set.set({ ahead: true }); }
      const all = pics, order = all.filter((p) => p.cast), k = Math.max(0, order.indexOf(all[at]));
      if (loading !== all) { loading = all; Radar.readAll([...order.slice(k), ...order.slice(0, k)], undefined, () => !gone && pics === all); }
    }
    async function play() {
      if (playing) return stop();
      go.innerHTML = PAUSE;
      go.setAttribute("aria-label", "Pause the radar");
      const me = ++turn, t0 = performance.now();
      playing = -1;
      load();
      // The first of it before it starts, and each next picture before it's shown, so it runs smoothly; one that doesn't come is passed over
      const enough = Math.min(pics.length, 14);
      for (;;) {
        const n = pics.filter(here).length;
        if (n >= enough || performance.now() - t0 > 15000) break;
        say(`Loading… ${Math.round((100 * n) / enough)}%`);
        await new Promise((ok) => setTimeout(ok, 150));
        if (gone) return;
        if (turn !== me) { if (!playing) say(); return; }
      }
      let i = at === pics.length - 1 ? -1 : at, since = 0;
      const step = () => {
        if (gone || turn !== me) return;
        const next = (i + 1) % pics.length;
        if (!here(pics[next]) && (since ||= performance.now()) && performance.now() - since < 6000) { playing = setTimeout(step, 150); return; }
        since = 0;
        i = next;
        show(i);
        playing = setTimeout(step, i === pics.length - 1 ? 1600 : pics[i].m ? 280 : pics[i].cast ? 430 : 340);
      };
      step();
    }
    go.addEventListener("click", play);
    slide.addEventListener("input", () => { stop(); show(Number(slide.value)); load(); });
    picks.forEach((b) => b.addEventListener("click", () => setSpan(Number(b.dataset.span))));
    if (!live) opener(el, () => openMap("radar"), "Full screen");
    fresh();
    const later = () => { if (!playing) fresh(); }; // newer pictures; someone looking at a coming hour stays there
    const it = { map, fresh, later, respan, end() { gone = true; radars.delete(it); stop(); map.end(); } };
    radars.add(it);
    return it;
  }
  function opener(el, go, text) { const b = document.createElement("button"); b.type = "button"; b.className = "tw-open mp-over"; b.textContent = text; b.addEventListener("click", (e) => { e.stopPropagation(); go(); }); el.appendChild(b); }

  // The cleaned streets' lines, for the map: each a list of points, latitude first (© OpenStreetMap contributors)
  const WAYS = {"Decatur":[[[29.95277,-90.0664],[29.95361,-90.06567],[29.9548,-90.06458],[29.95564,-90.06376],[29.95754,-90.06204],[29.95897,-90.06081],[29.96212,-90.05797]]],
    "Chartres":[[[29.9535,-90.06737],[29.9574,-90.06387],[29.95745,-90.06376],[29.95815,-90.06313],[29.95827,-90.06308],[29.96215,-90.05959],[29.96282,-90.05895]]],
    "Royal":[[[29.96345,-90.05986],[29.95842,-90.06438],[29.95803,-90.06476],[29.95725,-90.06543],[29.95411,-90.06826]]],
    "Bourbon":[[[29.95467,-90.06918],[29.96405,-90.06078]]],
    "Dauphine":[[[29.96473,-90.06163],[29.95483,-90.07047]]],
    "Burgundy":[[[29.96534,-90.06253],[29.96525,-90.06258],[29.96512,-90.06257]],[[29.95589,-90.07099],[29.95752,-90.0695],[29.96519,-90.06267],[29.96534,-90.06265]]],
    "St. Ann":[[[29.96069,-90.06667],[29.95758,-90.06209]]],
    "Dumaine":[[[29.95818,-90.06112],[29.96148,-90.06597]]],
    "St. Philip":[[[29.95884,-90.06036],[29.959,-90.06049],[29.95983,-90.06166],[29.96229,-90.06526]]],
    "Ursulines":[[[29.95961,-90.05954],[29.96307,-90.06455]]],
    "Gov. Nicholls":[[[29.96385,-90.06387],[29.96042,-90.05889]]],
    "Barracks":[[[29.96071,-90.05772],[29.96086,-90.05773],[29.96463,-90.06317]]],
    "the uptown side of Esplanade":[[[29.96564,-90.0633],[29.96186,-90.05785],[29.96131,-90.05707],[29.96117,-90.05699]]]};

  // ---------------------------------------------------------------- the streets: what's reported, and which ones get cleaned
  function roadMap(el, live, pick = null) {
    const map = TileMap.make(el, { base: STREETS, ...CITY, zoom: live ? 11.6 : 10.8, min: 8, max: 18, live, label: "Crashes, closures and roadwork", tap: live ? null : () => openMap("roads") });
    function fresh() {
      map.pins([{ id: "market", ...MARKET, html: '<span class="tw-here" aria-hidden="true">⚜️</span>', z: 1 }, ...reports.filter((r) => r.lat).map((r) => ({ id: r.id, lat: r.lat, lon: r.lon, z: r.kind === "crash" ? 4 : 2, label: r.text, click: live ? () => pick(r) : null, html: `<span class="tw-spot" style="--c:${KIND[r.kind].color}">${KIND[r.kind].sign}</span>` }))]);
      map.lines(routes.map((r) => ({ d: r.d, color: "#db2777", width: 5, opacity: 0.8 })));
    }
    fresh();
    if (!live) opener(el, () => openMap("roads"), "Full screen");
    return { map, fresh, end: () => map.end() };
  }

  // Both days' streets, each day in its own color, the next one stronger. A tab of its own (Adam, 2026-12-30: "the street cleaning tab")
  const SWEEP = { 2: "#0369a1", 4: "#6d28d9" };
  function cleanMap(el) {
    const map = TileMap.make(el, { base: STREETS, lat: 29.9612, lon: -90.0632, zoom: 14.7, min: 12, max: 18, live: true, label: "Street cleaning in the Quarter" });
    map.pins([{ id: "market", ...MARKET, html: '<span class="tw-here" aria-hidden="true">⚜️</span>' }]);
    const next = cleaning();
    map.lines([...next].reverse().map((s) => ({ d: s.streets.flatMap((n) => WAYS[n] || []), color: SWEEP[s.wd], width: s === next[0] ? 6.5 : 4.5, opacity: s === next[0] ? 0.78 : 0.6 })));
    return { map, end: () => map.end() };
  }
  const sweepKey = () => `<ul class="tw-list" style="margin:0">${cleaning().map((s) => `<li><i style="--c:${SWEEP[s.wd]}"></i><div><b>${DAY[s.wd]}s${s.key === clock().key ? " (today)" : s.key === after(clock().key) ? " (tomorrow)" : ""}, 8 AM to noon</b><small>${escapeHtml(join(s.streets))}</small></div></li>`).join("")}</ul>`;

  // ---------------------------------------------------------------- the whole-screen map: Waze's live speeds, the reports, street cleaning, or the radar
  const WAZE = "https://embed.waze.com/iframe?zoom=12&lat=29.9606&lon=-90.0584&pin=1", NEAR = WAZE.replace("zoom=12", "zoom=14"), TABS = [["speeds", "Live speeds"], ["roads", "Crashes, closures"], ["clean", "Street cleaning"], ["radar", "Radar"]];
  let big = null;
  // Waze's own page, in a closed frame: it can't reach anything in this app, can't take the app elsewhere, and gets no permissions. near: closer up,
  // around the market
  function waze(full, near) {
    const el = document.createElement("div");
    el.className = "tw-wait";
    full.prepend(el);
    // One that hasn't come after 12 seconds is started over, once, by itself (Adam, 2026-12-30: "The waze app failed to load for me on the first attempt
    // on the laptop, but worked on the second"). A page can't see into the frame, so on the whole screen there's a button for a map that stays blank
    let f = null, slow = 0;
    const load = (tries) => {
      clearTimeout(slow);
      if (f) f.remove();
      f = null;
      const off = navigator.onLine === false;
      el.textContent = off ? "The live map needs a connection." : tries > 1 ? "Still loading the live map…" : "Loading the live map…";
      if (off) return;
      const it = f = document.createElement("iframe");
      it.title = "Live traffic, by Waze";
      it.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox");
      it.setAttribute("allow", "");
      it.setAttribute("credentialless", "");
      if (near) it.tabIndex = -1; // what's over it opens the big one
      it.addEventListener("load", () => { if (f === it) clearTimeout(slow); });
      it.src = near ? NEAR : WAZE;
      el.after(it);
      slow = setTimeout(() => { if (tries === 1) load(2); else el.textContent = "The live map is taking long. Your connection may be slow."; }, tries === 1 ? 12000 : 25000);
    };
    load(1);
    return { again: () => load(1), end: () => { clearTimeout(slow); if (f) f.remove(); f = null; el.remove(); } };
  }
  // The same on the page itself, between the weather and the map of crashes and closures (Adam, 2026-12-31, 10:26 AM: "please put the Waze map between
  // the weather details and the map of crashes and closures"). It's fetched as it comes near the screen (while a phone saves data, only the big one is),
  // and it lies under a button, so that a finger on it moves the page: a tap opens the big one, which can be moved and zoomed
  function liveMap(el) {
    let it = null, eye = null, soon = 0;
    const go = () => { if (eye) eye.disconnect(); if (!it) it = waze(el, true); }, thrifty = !!(navigator.connection && navigator.connection.saveData), b = document.createElement("button");
    b.type = "button";
    b.className = "tw-cover";
    b.setAttribute("aria-label", "Open the live traffic map");
    b.addEventListener("click", () => openMap("speeds"));
    el.appendChild(b);
    opener(el, () => openMap("speeds"), thrifty ? "Open the live map" : "Full screen");
    if (!thrifty) { if (window.IntersectionObserver) { eye = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) go(); }, { root: $("traffic-modal"), rootMargin: "300px 0px" }); soon = setTimeout(() => eye.observe(el), 1200); } else go(); } // once the parts above it have filled up
    return { end: () => { clearTimeout(soon); if (eye) eye.disconnect(); if (it) it.end(); it = null; } };
  }
  function openMap(tab) {
    let w = $("tw-big");
    if (!w) {
      w = document.createElement("div");
      w.id = "tw-big";
      w.className = "tw-whole";
      w.setAttribute("role", "dialog");
      w.setAttribute("aria-modal", "true");
      w.setAttribute("aria-label", "Live traffic map");
      w.innerHTML = `<div class="tw-top"><div class="tw-tabs" role="tablist">${TABS.map(([k, t]) => `<button type="button" role="tab" data-tab="${k}">${t}</button>`).join("")}</div><button type="button" class="tw-x" aria-label="Close the map">×</button></div><div class="tw-full"></div><div class="tw-under" role="status"></div>`;
      w.querySelector(".tw-x").addEventListener("click", closeMap);
      w.querySelector(".tw-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) turn(b.dataset.tab); });
      document.body.appendChild(w);
    }
    w.hidden = false;
    big = { w, tab: "", it: null, back: document.activeElement };
    turn(tab);
    w.querySelector(`[data-tab="${tab}"]`).focus({ preventScroll: true });
  }
  function turn(tab) {
    if (!big || big.tab === tab) return;
    if (big.it) big.it.end();
    big.it = null;
    big.tab = tab;
    const { w } = big, full = w.querySelector(".tw-full"), under = w.querySelector(".tw-under");
    w.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    full.innerHTML = under.innerHTML = "";
    const el = document.createElement("div");
    if (tab === "speeds") {
      big.it = waze(full);
      under.innerHTML = `<p>Live from drivers' phones, by Waze: slow roads in color, crashes, hazards and closures. ${matchMedia("(hover: hover) and (pointer: fine)").matches ? "" : "Pinch to zoom. "}<button type="button" class="tw-again">Map blank? Load it again</button></p>`;
      under.querySelector(".tw-again").addEventListener("click", big.it.again);
    } else if (tab === "radar") {
      full.appendChild(el);
      under.innerHTML = playBar();
      big.it = radarMap(el, true, under);
    } else if (tab === "clean") {
      full.appendChild(el);
      under.innerHTML = sweepKey();
      big.it = cleanMap(el);
    } else {
      full.appendChild(el);
      const key = () => { under.innerHTML = keyHtml(); };
      key();
      big.it = roadMap(el, true, (r) => { under.innerHTML = `<ul class="tw-list" style="margin:0"><li><i style="--c:${KIND[r.kind].color}"></i><div>${escapeHtml(r.text)}${r.small ? `<small>${escapeHtml(r.small)}</small>` : ""}</div></li></ul>`; });
      ready().then(() => { if (big && big.tab === "roads") { big.it.fresh(); key(); } });
    }
  }
  // A parade's route on a map of its own, from the page's list or a day's window: the line, where it starts and ends, the market, and under it from when
  // there's no parking and how sure the route is
  function openRoute(id) {
    const [key] = id.split("|"), F = Redesign.figures(), p = F.day(key).items.flatMap(({ ev }) => paradesOf(ev, key)).find((x) => x.id === id);
    if (!p || !p.routes.length || big) return;
    css();
    let w = $("tw-route");
    if (!w) {
      w = document.createElement("div");
      w.id = "tw-route";
      w.className = "tw-whole";
      w.setAttribute("role", "dialog");
      w.setAttribute("aria-modal", "true");
      w.innerHTML = '<div class="tw-top"><p></p><button type="button" class="tw-x" aria-label="Close the map">×</button></div><div class="tw-full"></div><div class="tw-under"></div>';
      w.querySelector(".tw-x").addEventListener("click", closeMap);
      document.body.appendChild(w);
    }
    const c = clock(), many = p.many, name = `${many ? "Routes" : "Route"} of ${called(p)}`;
    w.setAttribute("aria-label", name);
    w.querySelector(".tw-top p").textContent = name;
    w.querySelector(".tw-under").innerHTML = `<p><b>${escapeHtml(upper(dayWord(p.key, c)))}${escapeHtml(atTime(p) || (p.when ? `, ${p.when}` : ""))}.</b> Don't park along ${many ? "these routes" : "this route"} from ${p.clear === null ? "two hours before it starts" : time(p.clear)}. The signs on the street have the last word, and some start earlier.</p><p class="tw-small">${escapeHtml(Routes.note(p.routes))}</p>`;
    w.hidden = false;
    const full = w.querySelector(".tw-full"), el = document.createElement("div"), d = p.routes.flatMap((r) => r.d), all = d.flat();
    full.innerHTML = "";
    full.appendChild(el);
    const map = TileMap.make(el, { base: STREETS, lat: all[0][0], lon: all[0][1], zoom: 14, min: 9, max: 18, live: true, label: name });
    map.lines([{ d, color: "#fff", width: 9, opacity: 0.85 }, { d, color: "#a21caf", width: 5.5 }]);
    map.pins([{ id: "market", ...MARKET, html: '<span class="tw-here" aria-hidden="true">⚜️</span>', z: 1 }, ...ends(p.routes)]);
    map.show([...all, [MARKET.lat, MARKET.lon]], 44);
    big = { w, tab: "route", it: { end: () => map.end(), map }, back: document.activeElement };
    w.querySelector(".tw-x").focus({ preventScroll: true });
  }
  // Where they start and end, each corner once: the krewes that share a corner share its sign
  function ends(L) {
    const out = [];
    for (const r of L) for (const [word, [lat, lon]] of [["Start", r.d[0][0]], ["End", r.d[r.d.length - 1].at(-1)]]) if (!out.some((x) => x.word === word && Math.hypot((x.lat - lat) * 69, (x.lon - lon) * 59.8) < 0.12)) out.push({ id: `${word}${out.length}`, word, lat, lon, z: word === "Start" ? 3 : 2, html: `<span class="tw-end${word === "End" ? " last" : ""}">${word}</span>` });
    return out;
  }
  function closeMap() {
    if (!big) return;
    const { it, w, back } = big;
    if (it) it.end();
    big = null;
    w.hidden = true;
    w.querySelector(".tw-full").innerHTML = "";
    if (back && back.isConnected) back.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- what Claudia reads (assets/guide.js), like a radio report
  // Crashes, closures and slow streets are for the drive to the market and back (Adam, 2026-12-31, 10:26 AM: "She might only give details of details of
  // crashes, street closures, and nearby traffic slowdowns during the hours of 5am to 10am, and 3pm to 7pm, and skip them outside of those hours")
  const driving = (c) => (c.h >= 5 && c.h < 10) || (c.h >= 15 && c.h < 19);
  // "Claudia could actually give a few more details about the current weather and/or the day's forecast": how a stretch of hours looks, and how warm it gets
  const cells = (l) => l.filter(Boolean).map((x) => `[data-part="weather"] [data-h="${x.key} ${x.hour}"]`);
  function looks(list) { // its most usual sky; nothing where it may rain, which has a line of its own
    if (list.length < 2 || list.some((x) => (x.pop || 0) >= 30)) return "";
    const n = {}, dark = (x) => night({ key: x.key, h: x.hour, m: 0 });
    for (const x of list) { const w = x.code === 45 || x.code === 48 ? "foggy" : x.code >= 3 ? "cloudy" : x.code === 2 ? "partly cloudy" : dark(x) ? (x.code ? "mostly clear" : "clear") : x.code ? "mostly sunny" : "sunny"; n[w] = (n[w] || 0) + 1; }
    return Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  }
  function skies(list, c, now = "") { // "This afternoon looks partly cloudy, and this evening clear." now: how it looks at the moment
    const P = [["morning", 6, 12], ["afternoon", 12, 17], ["evening", 17, 22]].map(([w, a, b]) => { const l = list.filter((x) => x.hour >= a && x.hour < b); return { w: !c ? `the ${w}` : c.h >= a ? `the rest of the ${w}` : `this ${w}`, l, look: looks(l) }; }).filter((p) => p.look);
    if (!P.length) return null;
    const same = P.length > 1 && P.every((p) => p.look === P[0].look), last = P[P.length - 1].w.replace(/^(?:the rest of the|this) /, "the ");
    if (c && now === P[0].look && P.every((p) => p.look === now)) return { text: `It stays ${now} through ${last}.`, l: P.flatMap((p) => p.l) };
    return { text: same ? `${upper(P[0].w)} looks ${P[0].look}, and so ${P.length > 2 ? `do ${join(P.slice(1).map((p) => p.w))}` : `does ${P[1].w}`}.` : `${upper(P[0].w)} looks ${P[0].look}${P.slice(1).map((p, i) => `${P.length > 2 && !i ? "," : ", and"} ${p.w} ${p.look}`).join("")}.`, l: P.flatMap((p) => p.l) };
  }
  const warmest = (l) => { const top = Math.max(...l.map((x) => x.temp)); return l.find((x) => x.temp >= top - 0.5); };
  function rows() {
    const c = clock(), L = [], add = (text, ...at) => { if (text) L.push(row("traffic-modal", text, ...at)); }, W = '[data-part="weather"] ', R = '[data-part="roads"] ';
    const now = typeof Weather !== "undefined" ? Weather.now() : null, h = hours(24), cur = h[0], day = typeof Weather !== "undefined" ? Weather.get(c.key) : null, late = c.h >= 17;
    const tom = after(c.key), td = typeof Weather !== "undefined" ? Weather.get(tom) : null, eve = evening(c) && !!td && td.kind === "forecast"; // from 6 PM, tomorrow's
    add(`Here's your traffic and weather for ${eve ? `tomorrow, ${DAY[weekday(tom)]}, ${date(tom)}` : `${DAY[c.wd]}, ${date(c.key)}`}.`, ".tw-sub");
    if (typeof Weather !== "undefined" && Weather.get(after(c.key, 2))) add(`If you'd like another day's forecast, you can ${T.toLowerCase()} any day below.`, ".tw-ask", ".tw-days p"); // Adam's words
    alertsOf(late ? [c.key, tom] : [c.key]).forEach((a, i) => add(alertSaid(a, c), (m) => [m.querySelectorAll('.tw-up [data-k="alert"]')[i]]));
    // The rest of what's in that box about the weather, but the rain, which has its hours further down
    if (!late) for (const x of headsUp()) if (/^(?:wind|heat|cold)$/.test(x.kind)) add(x.text.replace(/^Gusts/, "Expect gusts").replace(" mph", " miles an hour").replace("°", " degrees"), `.tw-up [data-k="${x.kind}"]`);
    if (eve) for (const x of extra(tom, c)) add(x.say, `.tw-up [data-k="${x.k}"]`, (m) => (m.querySelector(`.tw-up [data-k="${x.k}"]`) ? [] : [m.querySelector(`${W}.tw-now`)]));
    if (eve) {
      const H = dayHours(tom, c);
      add(`The forecast: ${td.text.charAt(0).toLowerCase()}${td.text.slice(1)}, with a high of ${Math.round(td.hi)} degrees and a low of ${Math.round(td.lo)}.`, `${W}.tw-now`);
      const at = (hr) => H.find((x) => x.hour === hr), a = at(8), e = at(18), top = H.length > 12 && a && e ? warmest(H.filter((x) => x.hour >= 8 && x.hour <= 18)) : null;
      if (top) add(top.temp - a.temp >= 3 ? `It's around ${Math.round(a.temp)} at 8 AM${top.hour < 17 && top.temp - e.temp >= 2 ? `, gets up to ${Math.round(top.temp)} by ${hour(top.hour)}, and is back to ${Math.round(e.temp)} by 6 PM` : ` and gets up to ${Math.round(top.temp)} by ${hour(top.hour)}`}.` : `It stays around ${Math.round(a.temp)} from the morning on.`, cells([a, top, top.hour < 17 ? e : null]));
      add(rainOf(tom, c, true), `${W}.tw-note`, wetCells(H).map((q) => W + q), '.tw-up [data-k="rain"]');
      const sky = skies(H.filter((x) => x.hour < 17), null), blow = Math.max(0, ...H.filter((x) => x.hour >= 8 && x.hour <= 18).map((x) => x.wind || 0));
      if (sky && !td.text.toLowerCase().includes(looks(sky.l))) add(sky.text, cells(sky.l));
      if (blow >= 12 && !extra(tom, c).some((x) => x.k === "wind")) add(`The wind gets up to about ${Math.round(blow)} miles an hour.`, `${W}.tw-now`);
      const dusk = dayHours(c.key, c);
      if (dusk.length) add(`As for tonight, it goes down to ${Math.round(Math.min(...dusk.map((x) => x.temp)))}. ${rainOf(c.key, c, true)}`, `${W}.tw-strip .eve`);
    } else if (now || cur) {
      const t = Math.round(now ? now.temp : cur.temp), sky = now && now.text ? now.text.toLowerCase() : ((Weather.describe(cur.code) || {}).text || "").toLowerCase();
      const today = h.filter((x) => x.key === c.key), feels = now ? now.feels : cur.feels, wind = now ? now.wind : cur.wind, odd = feels !== null && feels !== undefined && Math.abs(feels - t) >= 3, ahead = today.filter((x) => x.hour > c.h);
      add(`Right now it's ${t} degrees${sky ? ` ${/rain|drizzle|shower|storm|snow|sleet|fog|mist|haze|smoke/.test(sky) ? "with" : "and"} ${sky}` : ""}${odd ? `, and it feels like ${Math.round(feels)}` : ""}.`, `${W}.tw-now`);
      const air = [wind === null || wind === undefined ? "" : wind < 1.5 ? "There's no wind" : `The wind is at about ${Math.round(wind)} mile${Math.round(wind) === 1 ? "" : "s"} an hour`, now && now.rh ? `the humidity is ${Math.round(now.rh)}%` : ""].filter(Boolean);
      if (air.length) add(`${upper(air.join(", and "))}.`, `${W}.tw-now`);
      // How warm it still gets, and where it goes from there
      if (ahead.length > 1) {
        const top = warmest(ahead), end = ahead.find((x) => x.hour === 19) || ahead.filter((x) => x.hour <= 22).pop(), back = end && top.temp - end.temp >= 3;
        if (top.temp - t >= 2) add(`It should warm up to ${Math.round(top.temp)} by ${hour(top.hour)}${back && end.hour > top.hour ? `, and ease back to ${Math.round(end.temp)} by ${hour(end.hour)}` : ""}.`, cells([top, back && end.hour > top.hour ? end : null]));
        else if (end && t - end.temp >= 3) add(`${late ? "It" : "That's about as warm as it gets today, and it"} goes down to ${Math.round(end.temp)} by ${hour(end.hour)}.`, cells([end]));
        else if (end) add(`It stays about that warm through ${hour(end.hour)}.`, cells([end]));
      }
      const rest = rainLine(today, true), next = rainLine(inDay(tom, 7, 19), false), said = headsUp().some((x) => x.text === `${rest}.`);
      add(rest ? `${rest}.` : late ? "It stays dry tonight." : "No rain is expected today.", rest ? wetCells(today).map((q) => W + q) : "", rest && said ? '.tw-up [data-k="rain"]' : `${W}.tw-note`);
      const sky2 = skies(ahead, c, sky), blow = ahead.filter((x) => x.hour < 19).reduce((a, x) => ((x.wind || 0) > (a ? a.wind : 0) ? x : a), null);
      if (sky2) add(sky2.text, cells(sky2.l));
      if (blow && blow.wind >= 12 && blow.wind - (wind || 0) >= 4 && !headsUp().some((x) => x.kind === "wind")) add(`The wind picks up to about ${Math.round(blow.wind)} miles an hour by ${hour(blow.hour)}.`, cells([blow]));
      if (sunLine(c).say) add(sunLine(c).say, `${W}.tw-now`);
      if (late || next) add(`Tomorrow${td ? `, the high is ${Math.round(td.hi)}, and` : ":"} ${next ? next.charAt(0).toLowerCase() + next.slice(1) : "it looks dry"}.`, `${W}[data-day="${tom}"]`);
    } else add("I couldn't get the weather just now.", `${W}.tw-note`);
    // Then down the page: the roads, the parades, the street cleaning
    const live = reports.filter((r) => r.live), of = (k) => live.filter((r) => r.kind === k), where = (r) => `${r.said || r.text.replace(/^(Crash|Street flooding|Street closed) at |^Underpass closed by water: /, "")}${close2(r) ? ", close to the market" : ""}`;
    // Each kind in words of its own, and "one …, another …, and a third …", so that a list doesn't sound like one (Adam, 2026-12-31, 8:04 AM: "please use
    // synonyms whenever the text might become repetitive")
    const spotsIn = (l, first, next) => l.map((r, i) => `${i && i === l.length - 1 ? "and " : ""}${i ? next[i - 1] || next[0] : first} ${where(r)}`).join(", ");
    const SAY = {
      crash: (l) => (l.length === 1 ? `There's one crash reported in the city, at ${where(l[0])}.` : l.length > 3 ? `There are ${l.length} crashes reported in the city, the latest at ${where(l[0])}.` : `There are ${l.length} crashes reported in the city: ${spotsIn(l, "one at", ["another at", "a third at"])}.`),
      flood: (l) => (l.length === 1 ? `High water is reported in one spot, at ${where(l[0])}.` : l.length > 3 ? `High water is reported in ${l.length} spots, most recently at ${where(l[0])}.` : `High water is reported in ${l.length} spots: ${spotsIn(l, "at", ["at", "at"])}.`),
      closed: (l) => (l.length === 1 ? `One street is closed, at ${where(l[0])}.` : l.length > 3 ? `${l.length} streets are closed, the last of them at ${where(l[0])}.` : `${l.length} streets are closed: ${spotsIn(l, "at", ["at", "at"])}.`),
    };
    const spots = (l) => (m) => { const e = l.slice(0, l.length > 3 ? 1 : 3).map((r) => m.querySelector(`${R}[data-m="r${reports.indexOf(r)}"]`)).filter(Boolean); return e.length ? e : [m.querySelector(`${R}h3`)]; };
    if (driving(c)) add(`${eve ? "As for the roads right now, the" : "The"} orange and red streets on the live map are the slow ones.`, '[data-part="live"] h3', '[data-part="live"] .tw-foot');
    if (!driving(c)) { /* nothing about the roads then */ } else if (!asked || !answered) add("I couldn't get the city's list of crashes and closures just now.", `${R}h3`);
    else if (!live.length) add("On the roads, no crashes, flooding or closed streets are reported in the city right now.", `${R}.tw-note`);
    else for (const k of Object.keys(SAY)) if (of(k).length) add(SAY[k](of(k)), spots(of(k)));
    // Whenever a parade comes up, from when not to park along its route (Adam, 2026-12-31, 7:46 AM); several in a row each in words of their own
    const all = parades(c), P = all.map((p, i) => ({ ...p, at2: `[data-part="parades"] [data-m="p${i}"]` })).filter((p) => !p.walk), soon = P.filter((p) => p.i <= 1);
    const from = (p) => (p.clear === null ? "two hours before" : time(p.clear)), its = (p) => (p.many ? "their routes" : "its route"), go = (p, one, many) => (p.many ? many : one);
    soon.forEach((p, i) => add(rolling(p, c) ? `${upper(called(p))} ${go(p, "is", "are")} rolling right now, so there's no parking on ${its(p)}.` : [
      () => `${upper(called(p))} ${go(p, "rolls", "roll")} ${dayWord(p.key, c)}${atTime(p)}, with no parking on ${its(p)} from ${from(p)}.`,
      () => `${upper(called(p))} ${go(p, "sets", "set")} off ${dayWord(p.key, c)}${atTime(p)}. Keep your car off ${its(p)} from ${from(p)} on.`,
      () => `Then ${go(p, "comes", "come")} ${called(p)}, ${dayWord(p.key, c)}${atTime(p)}, so don't park along ${its(p)} from ${from(p)} on.`,
    ][i % 3](), p.at2));
    if (!soon.length && P[0]) add(`The next ${go(P[0], "parade is", "parades are")} ${called(P[0])}, on ${DAY[weekday(P[0].key)]}, ${date(P[0].key)}${atTime(P[0])}. Don't park along ${its(P[0])} from ${from(P[0])} on that day.`, P[0].at2);
    const s = cleaning(c)[0];
    if (s) add(s.soon ? `Street cleaning is ${s.key === c.key ? (c.h >= 8 ? "going on until noon" : "today from 8 AM to noon") : "tomorrow from 8 AM to noon"}, so don't park on ${join(s.streets)}. Cars get towed.` : `The next street cleaning is ${DAY[s.wd]} morning.`, `.tw-clean [data-wd="${s.wd}"]`);
    return L;
  }
  const spoken = () => rows().map((r) => r.text).join("\n");

  // ---------------------------------------------------------------- set up
  const modal = $("traffic-modal");
  if (modal) modal.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tw]"), what = b && b.dataset.tw;
    if (what === "close") { if (e.target === b) close(); } else if (what === "day") openDay(b.dataset.day); else if (what === "ask") toDays(); else if (what === "back" || what === "on") modal.querySelector(".tw-strip").scrollBy({ left: (what === "on" ? 1 : -1) * 252, behavior: calm() ? "auto" : "smooth" }); else if (what === "map") openMap("speeds"); else if (what === "streets") openMap("clean"); else if (what === "all") { all = true; modal.querySelector(".tw-reports").innerHTML = reportsHtml(); }
  });
  if ($("twday-modal")) $("twday-modal").addEventListener("click", (e) => { const b = e.target.closest("[data-tw]"); if (b && b.dataset.tw === "shut" && e.target === b) shutDay(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (big || up)) { e.stopImmediatePropagation(); if (big || !shutDay()) close(); } }, true);
  // The way to a parade's map, wherever it stands: a day's card would fold or unfold with the tap otherwise
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-route]"); if (b) { e.preventDefault(); e.stopPropagation(); openRoute(b.dataset.route); } }, true);
  // The floating window's numbers: when the calendar's own weather has come, then every ten minutes while somebody looks
  const news = () => { if (typeof Weather !== "undefined" && !document.hidden) Weather.load().then(() => { tell(); return Weather.loadNow(); }).then(tell, () => {}); };
  if (modal) { news(); setInterval(news, 10 * 60 * 1000); document.addEventListener("visibilitychange", news); }
  return { open, close, face, ready, routeHtml, _openRoute: openRoute, _paradesOf: paradesOf, rows, dayRows, spoken, dayText, _openDay: openDay, _shutDay: shutDay, _headsUp: headsUp, _clock: clock, _cleaning: cleaning, _parades: parades, _place: place, _inFull: inFull, _reports: () => ({ reports, routes, answered, asked }), _set: (o) => { if (o.reports) { reports = o.reports; answered = true; asked = Date.now(); } }, _how: () => ({ ...how, weather: typeof Weather !== "undefined" && Weather.now() ? Weather.now().station : "no report from the airport" }), _pretend: (o) => { pretend = o; tell(); }, _big: () => big, _draw: () => up && draw() };
})();
