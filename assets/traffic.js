// Traffic & Weather: the page behind the calendar's third floating window (Adam, 2026-12-30, 12:59 and 2:17 AM: weather, radar and its
// forecast, real-time traffic and closures "citywide (but zoomable)" for "vendors' morning and afternoon commutes", parking, parades,
// street cleaning). Everything on it is free and needs no account, and only pictures and figures come from other sites, never code. The one
// exception is Waze's live map, which runs in a closed frame of its own and only once somebody opens it (openMap).
//  - Weather: the National Weather Service, as on the calendar (assets/weather.js), and the newest report from the airport's station.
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
  const STARTS = /^(\d{1,2})(?::(\d\d))? ?([AP])M/i;
  function clockTime(s) { const m = STARTS.exec(String(s || "").trim()); return m ? (Number(m[1]) % 12) + (/p/i.test(m[3]) ? 12 : 0) + Number(m[2] || 0) / 60 : null; }
  const time = (t) => { const h = Math.floor(t + 1e-6), m = Math.round((t - h) * 60); return m ? `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}\u00a0${h % 24 < 12 ? "AM" : "PM"}` : hour(h); };
  // The parades on the calendar for the next three weeks: [{ key, name, where, at, clear, walk, near }]. clear: from when their route has to be empty;
  // walk: a private second line, which only stops the traffic as it passes
  function parades(c = clock()) {
    const F = typeof Redesign !== "undefined" && Redesign.figures ? Redesign.figures() : null, out = [];
    if (!F) return out;
    for (let i = 0; i < 22; i++) {
      const key = after(c.key, i), d = F.day(key);
      if (!d.known) continue;
      for (const { ev } of d.items) {
        if (ev.category !== "Parades") continue;
        const at = clockTime(ev.impactWindow), walk = /second[- ]?line/i.test(ev.title);
        if ((i === 0 && at !== null && c.h > at + 3) || (walk && i > 1)) continue;
        out.push({ key, name: String(ev.title).replace(/^Parades?:\s*/i, ""), where: String(ev.location || ""), when: at === null ? String(ev.impactWindow || "").toLowerCase() : time(at), at, clear: at === null || walk ? null : at - 2, walk, near: /direct market|riverfront|french quarter/i.test(ev.proximity || ""), i });
      }
    }
    return out;
  }
  const dayWord = (key, c) => (key === c.key ? "today" : key === after(c.key) ? "tomorrow" : `${DAY[weekday(key)]}, ${date(key)}`);

  // ---------------------------------------------------------------- the heads-up at the top: what could get in the way today
  // [{ kind, text }], the most pressing first. After market hours, the weather is tomorrow's
  function headsUp() {
    const c = clock(), out = [], late = c.h >= 17, day = late ? after(c.key) : c.key, w = inDay(day, late ? 10 : Math.max(c.h, 6), 17), lead = late ? "Tomorrow: " : "";
    for (const a of typeof Weather !== "undefined" ? Weather.alertsFor(c.key) : []) out.push({ kind: "alert", text: `${a.event}${a.end ? ` until ${until(a.end, c)}` : ""}.` });
    for (const x of reports.filter((v) => v.live && close2(v)).slice(0, 2)) out.push({ kind: "near", text: `Near the market: ${x.text.charAt(0).toLowerCase()}${x.text.slice(1)}${x.small ? `, ${x.small.charAt(0).toLowerCase()}${x.small.slice(1)}` : ""}.` });
    const r = rainLine(w, !late);
    if (r) out.push({ kind: "rain", text: `${lead}${late ? r.charAt(0).toLowerCase() + r.slice(1) : r}.` });
    const gust = Math.max(0, ...w.map((h) => h.gust || 0)), hot = Math.max(-99, ...w.map((h) => h.feels ?? h.temp)), cold = Math.min(999, ...w.map((h) => h.feels ?? h.temp));
    if (gust >= 30) out.push({ kind: "wind", text: `${lead}${late ? "gusts" : "Gusts"} up to ${Math.round(gust)} mph in market hours.` });
    if (hot >= 98) out.push({ kind: "heat", text: `${lead}${late ? "it" : "It"} will feel like ${Math.round(hot)}° in market hours.` });
    else if (w.length && cold <= 42) out.push({ kind: "cold", text: `${lead}${late ? "it" : "It"} will feel as cold as ${Math.round(cold)}° in market hours.` });
    const s = cleaning(c)[0];
    if (s && s.soon) out.push({ kind: "clean", text: `${s.key === c.key ? (c.h >= 8 ? "Street cleaning until noon" : "Street cleaning today, 8\u00a0AM to noon") : "Street cleaning tomorrow, 8\u00a0AM to noon"}: no parking on ${join(s.streets)}.` });
    for (const p of parades(c)) if (p.i <= 1 && !p.walk) out.push({ kind: "parade", text: `${p.name} ${dayWord(p.key, c)}${p.at === null ? "" : ` at ${p.when}`}: no parking on its route ${p.clear === null ? "from two hours before" : `from ${time(p.clear)}`}.` });
    return out;
  }
  const close2 = (r) => !!r.lat && Math.hypot((r.lat - MARKET.lat) * 69, (r.lon - MARKET.lon) * 59.8) < 0.5; // within half a mile of the market
  // Whether the forecast for the hours that count, and the calendar for today and tomorrow, are in
  function known(c) {
    const late = c.h >= 17, F = typeof Redesign !== "undefined" && Redesign.figures ? Redesign.figures() : null;
    return { weather: inDay(late ? after(c.key) : c.key, late ? 10 : Math.max(c.h, 6), 17).length > 0, calendar: !!F && F.day(c.key).known && F.day(after(c.key)).known };
  }
  function until(at, c) { const e = clock(typeof at === "number" ? at : Date.parse(at)); return e.key === c.key ? time(e.h + e.m / 60) : `${time(e.h + e.m / 60)} ${dayWord(e.key, c)}`; }
  // ---------------------------------------------------------------- what's reported on the streets
  // Live: the city's list of 911 calls, the same one its page Streetwise shows (accidents, flooded and closed streets, underpasses under water).
  // Its times are New Orleans' own, written as if they were UTC. Then the state's (511): its open copy is hours old, so only roadwork and closures
  // that go on for days are taken from it, unless it has just been brought up to date. And the routes of the parades the police follow, from the
  // city's Routewise, once it has this season's.
  const CITY911 = "https://eocgis.nola.gov:6443/arcgis/rest/services/", STATE = "https://maps.dotd.la.gov/gdw/rest/services/Road_Closures/511_Road_Closures/MapServer/1/query", ROUTES = "https://services.arcgis.com/VhMjCzR3cIjEkh7L/arcgis/rest/services/routewise_public/FeatureServer/0/query";
  const KIND = { crash: { color: "#dc2626", sign: "!", key: "crash" }, flood: { color: "#2563eb", sign: "≈", key: "high water" }, closed: { color: "#1c1917", sign: "×", key: "closed" }, work: { color: "#ea580c", sign: "–", key: "roadwork" } };
  const HR = 3600e3, SMALL = /^(at|and|near|of|the|on|to|in|from|by)$/;
  const how = {}; // what each source answered, for the test copy
  let reports = [], routes = [], asked = 0, going = null, answered = false; // answered: the city's list came
  // "ELYSIAN FIELDS AVE (7Y01)/ N CLAIBORNE AVE (5A04)" the way people write it
  const place = (s) => String(s || "").replace(/\([^()]*\)/g, " ").replace(/\s*[/@&]\s*/g, " & ").replace(/\bI-?\s?(10|510|610|310|12)\b/gi, "I-$1").replace(/\s+/g, " ").trim().split(" ")
    .map((w) => (/\d/.test(w) || /^(US|LA)$/i.test(w) ? (/^\d+(st|nd|rd|th)$/i.test(w) ? w.toLowerCase() : w.toUpperCase()) : /^[NSEW]$/i.test(w) ? `${w.toUpperCase()}.` : SMALL.test(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(" ").replace(/^& |( &)+$/g, "").replace(/\b(I-\d+|US \d+) ([NSEW])\./g, (m, a, b) => `${a} ${{ N: "North", S: "South", E: "East", W: "West" }[b]}`);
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
      const at = Number(a.TimeCreate) || here, where = place(a.Address) || String(a.CommonName || "");
      if (!where || here - at > old * HR) continue;
      out.push({ id: `${kind}-${a.Incident || where}`, kind, live: true, at, lat: g && g.y, lon: g && g.x, text: `${say} ${where}`, small: `Reported ${when(at)}` });
    }
    for (const { attributes: a, geometry: g } of under.value || []) {
      const at = Number(a.reading_time) || here;
      if (here - at > 3 * HR) continue;
      const where = place(String(a.Site || "").replace(/\s*master.*$/i, ""));
      out.push({ id: `under-${where}`, kind: "flood", live: true, at, lat: g && g.y, lon: g && g.x, text: `Underpass closed by water: ${where}`, small: `Measured ${when(at)}` });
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
    return got.map(({ attributes: a, geometry: g }) => ({ name: String(a.EventName || ""), at: Number(a.StartTime), d: ((g && g.paths) || []).map((p) => p.map(([x, y]) => [y, x])) })).filter((r) => r.d.length && r.at < Date.now() + 36 * HR);
  }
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
    return `${live.length ? "" : `<p class="tw-note">${none}</p>`}${list(shown.map((r) => ({ color: KIND[r.kind].color, text: r.text, small: r.small })), "")}${more > 0 ? `<button type="button" class="tw-more" data-tw="all">Show all ${reports.length}</button>` : ""}`;
  }
  const keyHtml = () => { const has = new Set(reports.map((r) => r.kind)); return `<div class="tw-key">${Object.entries(KIND).filter(([k]) => has.has(k)).map(([, v]) => `<span><i style="--c:${v.color}"></i>${v.key}</span>`).join("")}${routes.length ? '<span><i class="bar" style="--c:#db2777"></i>parade route</span>' : ""}<span>⚜️ the market</span></div><p style="margin-top:5px;color:#57534e">${reports.length ? "Tap a dot to see what it is." : answered ? "Nothing reported in the city right now." : "The reports couldn't be loaded just now."} From the city's 911 calls and the state's roadwork list.</p>`; };
  // ---------------------------------------------------------------- the page
  const CSS = `
    #traffic-modal { font-family: inherit; }
    .tw-back { position: fixed; inset: 0; background: rgba(0,0,0,.5); }
    .tw-wrap { position: relative; min-height: 100%; display: flex; align-items: flex-start; justify-content: center; padding: 8px; }
    .tw-panel { position: relative; width: 100%; max-width: 512px; box-sizing: border-box; padding: 14px 16px 18px; border-radius: 16px; background: #fff; color: #1c1917; box-shadow: 0 20px 45px rgba(0,0,0,.35); }
    .tw-x { position: absolute; z-index: 5; top: 8px; right: 8px; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 50%; background: #f5f5f4; color: #292524; font-family: inherit; font-size: 24px; font-weight: 700; line-height: 1; cursor: pointer; }
    .tw-x:hover { background: #e7e5e4; }
    .tw-head { padding-right: 0; }
    .tw-head h2 { margin: 0; padding-right: 44px; font-size: 22px; line-height: 1.2; font-weight: 800; color: #581c87; }
    .tw-sub { margin: 2px 0 0; font-size: 13.5px; color: #57534e; }
    .tw-up { overflow: hidden; margin: 12px 0 0; padding: 9px 12px; border: 1px solid #fcd34d; border-radius: 13px; background: #fef3c7; color: #451a03; font-size: 14.5px; line-height: 1.4; font-weight: 600; }
    .tw-up.fine { border-color: #a7f3d0; background: #ecfdf5; color: #064e3b; }
    .tw-up p { margin: 0; } .tw-up p + p { margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(146,64,14,.18); }
    .tw-s { margin-top: 18px; min-width: 0; }
    .tw-s h3 { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin: 0 0 7px; font-size: 12.5px; line-height: 1.3; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: #065f46; }
    .tw-s h3 span { font-weight: 500; letter-spacing: 0; text-transform: none; color: #78716c; text-align: right; }
    .tw-now { display: flex; align-items: center; gap: 13px; }
    .tw-now b { font-size: 42px; line-height: 1; font-weight: 800; letter-spacing: -.03em; }
    .tw-now p { margin: 0; font-size: 14px; line-height: 1.4; }
    .tw-note { margin: 8px 0 0; font-size: 14px; line-height: 1.4; }
    .tw-hours { display: flex; margin-top: 10px; overflow-x: auto; border: 1px solid #e7e5e4; border-radius: 12px; text-align: center; font-size: 12px; line-height: 1.35; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
    .tw-hours::-webkit-scrollbar { display: none; }
    .tw-hours div { flex: 0 0 46px; padding: 6px 0 7px; } .tw-hours div + div { border-left: 1px solid #f5f5f4; }
    .tw-hours .r { background: #dbeafe; } .tw-hours .n { background: #f1f0f7; } .tw-hours .r.n { background: #cfdcf3; }
    .tw-hours u, .tw-week u { display: block; font-size: 18px; line-height: 1.35; text-decoration: none; }
    .tw-hours i, .tw-week i { display: block; min-height: 1.35em; font-style: normal; font-weight: 700; color: #1d4ed8; }
    .tw-week { display: grid; grid-template-columns: repeat(auto-fit, minmax(40px, 1fr)); margin-top: 8px; text-align: center; font-size: 12px; line-height: 1.35; }
    .tw-week b { font-weight: 700; } .tw-week small { font-size: 11px; color: #78716c; }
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
    .tw-clean { border: 1px solid #e7e5e4; border-radius: 13px; overflow: hidden; font-size: 14.5px; line-height: 1.4; } .tw-clean p { margin: 0; padding: 9px 12px; } .tw-clean p + p { border-top: 1px solid #e7e5e4; } .tw-clean b { display: block; } .tw-clean .soon { background: #fef3c7; }
    .tw-foot { margin: 9px 0 0; font-size: 13px; line-height: 1.45; color: #57534e; } .tw-foot a, .tw-by a { color: #065f46; text-decoration: underline; }
    .tw-by { margin: 18px 0 0; padding-top: 10px; border-top: 1px solid #e7e5e4; font-size: 11.5px; line-height: 1.5; color: #78716c; }
    .tw-spot { left: -11px; top: -11px; width: 22px; height: 22px; border-radius: 50%; border: 2.5px solid #fff; background: var(--c); box-shadow: 0 1px 4px rgba(0,0,0,.5); color: #fff; font: 800 13px/17px system-ui, sans-serif; text-align: center; }
    .tw-spot::before { content: ""; position: absolute; inset: -12px; }
    .tw-here { left: -13px; top: -26px; font-size: 24px; line-height: 1; filter: drop-shadow(0 1px 1.5px rgba(0,0,0,.6)); }
    /* The whole-screen map */
    #tw-big { position: fixed; inset: 0; z-index: 75; display: flex; flex-direction: column; background: #fff; }
    #tw-big[hidden] { display: none; }
    .tw-top { flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: #581c87; color: #fff; }
    .tw-tabs { flex: 1; display: flex; gap: 5px; min-width: 0; }
    .tw-tabs button { flex: 1 1 0; min-width: 0; min-height: 44px; padding: 4px 3px; border: 0; border-radius: 11px; background: rgba(255,255,255,.14); color: #fff; font-family: inherit; font-size: clamp(11.5px, 3.3vw, 14px); font-weight: 700; line-height: 1.15; cursor: pointer; }
    .tw-tabs button[aria-selected="true"] { background: #ffc72c; color: #3b0764; }
    .tw-top .tw-x { position: static; flex: none; background: rgba(255,255,255,.16); color: #fff; }
    .tw-full { position: relative; flex: 1; min-height: 0; } .tw-full > * { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
    .tw-wait { display: grid; place-items: center; padding: 24px; box-sizing: border-box; text-align: center; color: #57534e; font-size: 15px; }
    .tw-under { flex: none; max-height: 34vh; overflow-y: auto; padding: 9px 12px calc(10px + env(safe-area-inset-bottom)); font-size: 13.5px; line-height: 1.4; box-shadow: 0 -2px 10px rgba(0,0,0,.14); z-index: 2; }
    .tw-again { padding: 6px 0; border: 0; background: none; color: #065f46; font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
    .tw-under p { margin: 0; } .tw-under .tw-play { margin-top: 0; }
    .tw-key { display: flex; flex-wrap: wrap; gap: 4px 13px; } .tw-key span { display: inline-flex; align-items: center; gap: 5px; } .tw-key i { width: 11px; height: 11px; border-radius: 50%; background: var(--c); } .tw-key .bar { width: 18px; height: 5px; border-radius: 3px; }
    @media (min-width: 640px) { .tw-wrap { padding: 24px; } .tw-panel { padding: 20px 24px 22px; } .tw-map { height: 280px; } }
    /* Computers: weather and radar on the left, the streets on the right */
    @media (min-width: 1000px) { .tw-panel { max-width: 1040px; } .tw-cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 30px; } .tw-map { height: 320px; } }`;
  const PLAY = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.500 3v14a.8.8 0 0 0 1.200.7l11-7a.8.8 0 0 0 0-1.400l-11-7A.8.8 0 0 0 5.500 3z"/></svg>', PAUSE = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="3" width="4.500" height="14" rx="1.200"/><rect x="11.500" y="3" width="4.500" height="14" rx="1.200"/></svg>';
  const list = (rows, none) => (rows.length ? `<ul class="tw-list">${rows.map((r) => `<li class="${r.hot ? "hot" : ""}"><i style="--c:${r.color}"></i><div>${escapeHtml(r.text)}${r.small ? `<small>${escapeHtml(r.small)}</small>` : ""}</div></li>`).join("")}</ul>` : `<p class="tw-note">${none}</p>`);

  let up = false, focus = null, timer = 0, maps = [];
  let came = {}; // which of them have answered since the page was opened, well or not
  const sources = () => ({ reports: loadReports(), calendar: typeof Redesign !== "undefined" && Redesign.figuresReady ? Redesign.figuresReady() : null, weather: typeof Weather !== "undefined" ? Weather.load().then(() => Weather.loadNow()) : null });
  const ready = () => Promise.allSettled(Object.values(sources()));
  function open() {
    const m = $("traffic-modal");
    if (!m || up) return;
    if (!$("tw-css")) { const st = document.createElement("style"); st.id = "tw-css"; st.textContent = CSS; document.head.appendChild(st); }
    up = true;
    came = {};
    focus = document.activeElement;
    m.innerHTML = `<div class="tw-back" data-tw="close"></div><div class="tw-wrap" data-tw="close"><div class="tw-panel"><button type="button" class="tw-x" data-tw="close" aria-label="Close">×</button>
      <header class="tw-head"><h2 id="traffic-title">Traffic &amp; Weather</h2><p class="tw-sub"></p><div class="tw-hear"></div><div class="tw-up" role="status"></div></header>
      <div class="tw-cols"><div><section class="tw-s" data-part="weather"></section><section class="tw-s" data-part="radar"></section></div>
      <div><section class="tw-s" data-part="roads"></section><section class="tw-s" data-part="parades"></section><section class="tw-s" data-part="clean"></section></div></div><p class="tw-by"></p></div></div>`;
    m.querySelector('[data-part="radar"]').innerHTML = `<h3>Radar <span></span></h3><div class="tw-map"></div>${playBar()}`;
    m.querySelector('[data-part="roads"]').innerHTML = `<h3>Traffic <span></span></h3><div class="tw-map"></div><div class="tw-reports"></div><button type="button" class="tw-btn" data-tw="map">Open the live traffic map</button>`;
    m.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    m.scrollTop = 0;
    draw();
    const [r, t] = m.querySelectorAll(".tw-map");
    maps = [radarMap(r, false, m.querySelector('[data-part="radar"]')), roadMap(t, false)];
    m.querySelector(".tw-x").focus({ preventScroll: true });
    const look = () => { for (const [k, p] of Object.entries(sources())) Promise.resolve(p).catch(() => {}).then(() => { came[k] = true; if (up) { draw(); maps[1].fresh(); tell(); } }); }; // each part as soon as it comes
    look();
    timer = setInterval(() => { if (document.hidden) return; look(); maps[0].later(); }, 5 * MIN);
    document.dispatchEvent(new CustomEvent("day-window", { detail: { traffic: true } })); // Claudia may read it (assets/guide.js)
  }
  function close() {
    if (!up) return false;
    if (big) { closeMap(); return true; }
    up = false;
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
    box.innerHTML = heads.length ? heads.map((x) => `<p>${escapeHtml(x.text)}</p>`).join("") : `<p>${wait ? "Checking the weather, street cleaning and parades…" : both ? `Nothing in the way ${when}: ${join(not)}.` : `${upper(join(not))} ${when}. ${upper([!has.weather && "the forecast", !has.calendar && "the calendar's parades"].filter(Boolean).join(" and "))} couldn't be loaded.`}</p>`;
    const strip = () => at("weather").querySelector(".tw-hours"), along = strip() ? strip().scrollLeft : 0; // they may have moved the hours along
    at("weather").innerHTML = weatherHtml(c);
    if (along && strip()) strip().scrollLeft = along;
    const R = m.querySelector('[data-part="roads"]');
    R.querySelector("h3 span").textContent = reportsAge();
    R.querySelector(".tw-reports").innerHTML = reportsHtml();
    const P = parades(c).slice(0, 5);
    at("parades").innerHTML = `<h3>Parades <span>the next three weeks</span></h3>${list(P.map((p) => ({ color: p.near ? "#dc2626" : "#f59e0b", hot: p.i <= 1, text: `${p.name}: ${p.i <= 1 ? dayWord(p.key, c) : short(p.key)}${p.when ? `, ${p.when}` : ""}`, small: `${p.where}${p.walk ? " · traffic stops as it passes" : ` · no parking on the route from ${p.clear === null ? "two hours before" : time(p.clear)}`}` })), has.calendar || P.length ? "None on the calendar." : came.calendar ? "The calendar couldn't be loaded." : "Looking at the calendar…")}`;
    const S = cleaning(c);
    at("clean").innerHTML = `<h3>Street cleaning <span>8 AM to noon, cars get towed</span></h3><div class="tw-clean">${S.map((s) => `<p class="${s.soon ? "soon" : ""}"><b>${DAY[s.wd]}s${s.key === c.key ? " (today)" : s.key === after(c.key) ? " (tomorrow)" : ""}</b>${escapeHtml(join(s.streets))}</p>`).join("")}</div>
      <p class="tw-foot">Meters run Monday to Saturday, 8 AM to 7 PM. Most other spots in the Quarter: two hours without a permit, 7 AM to 7 PM. <a href="https://nola.gov/find-parking-rules/" target="_blank" rel="noopener">Parking rules</a></p>`;
    at("clean").querySelector(".tw-clean").insertAdjacentHTML("afterend", '<button type="button" class="tw-more" data-tw="streets">See these streets on the map</button>');
    m.querySelector(".tw-by").innerHTML = `Weather: <a href="https://www.weather.gov/lix/" target="_blank" rel="noopener">National Weather Service</a>. Radar: <a href="https://radar.weather.gov/" target="_blank" rel="noopener">National Weather Service</a>, with NOAA's forecast of it. Traffic: <a href="https://511la.org/" target="_blank" rel="noopener">Louisiana 511</a>. Street flooding and accidents from 911 calls: the city's <a href="https://streetwise.nola.gov/" target="_blank" rel="noopener">Streetwise</a>. Closures for events: <a href="https://ready.nola.gov/" target="_blank" rel="noopener">NOLA Ready</a>.`;
  }
  function weatherHtml(c) {
    const h = hours(24), now = typeof Weather !== "undefined" ? Weather.now() : null, cur = h[0], day = typeof Weather !== "undefined" ? Weather.get(c.key) : null;
    if (!cur && !now) return `<h3>Weather</h3><p class="tw-note">${came.weather ? "The forecast couldn't be loaded. Please check your connection." : "Looking up the forecast…"}</p>`;
    const temp = now ? now.temp : cur.temp, feels = now ? now.feels : cur.feels, wind = now ? now.wind : cur.wind, sky = now && now.text ? now.text : (Weather.describe(cur.code) || {}).text || "";
    const today = h.filter((x) => x.key === c.key), rest = rainLine(today, true), tom = after(c.key), next = rainLine(inDay(tom, 7, 19), false);
    const week = Array.from({ length: 7 }, (_, i) => after(c.key, i + 1)).map((k) => [k, Weather.get(k)]).filter(([, w]) => w && w.kind === "forecast");
    return `<h3>Weather <span>${now ? `measured at ${time(((t) => t.h + t.m / 60)(clock(now.at)))}` : "forecast"}</span></h3>
      <div class="tw-now"><b>${Math.round(temp)}°</b><p>${escapeHtml(sky)}${feels !== null && feels !== undefined && Math.abs(feels - temp) >= 3 ? `, feels like ${Math.round(feels)}°` : ""}<br>${day ? `High ${Math.round(day.hi)}°, low ${Math.round(day.lo)}°` : ""}${wind !== null && wind !== undefined ? `${day ? " · " : ""}${wind < 1.500 ? "no wind" : `wind ${Math.round(wind)} mph`}` : ""}</p></div>
      <p class="tw-note">${rest ? (headsUp().some((x) => x.text === `${rest}.`) ? "" : `${rest}. `) : c.h >= 17 ? "No rain tonight. " : "No rain expected today. "}${next ? `Tomorrow: ${next.charAt(0).toLowerCase()}${next.slice(1)}.` : "Tomorrow looks dry."}</p>
      <div class="tw-hours" tabindex="0" aria-label="Hour by hour">${h.map((x) => `<div class="${(x.pop || 0) >= 40 ? "r" : ""}${night({ key: x.key, h: x.hour, m: 0 }) ? " n" : ""}">${x === cur ? "Now" : `${((x.hour + 11) % 12) + 1}${x.hour < 12 ? "a" : "p"}`}<u>${icon(x)}</u>${Math.round(x.temp)}°<i>${(x.pop || 0) >= 10 ? `${Math.round(x.pop)}%` : ""}</i></div>`).join("")}</div>
      ${week.length ? `<div class="tw-week">${week.map(([k, w]) => `<div>${DAY[weekday(k)].slice(0, 3)}<u>${w.icon}</u><b>${Math.round(w.hi)}°</b> <small>${Math.round(w.lo)}°</small><i>${(w.marketRainChance || 0) >= 10 ? `${Math.round(w.marketRainChance)}%` : ""}</i></div>`).join("")}</div>` : ""}`;
  }
  const icon = (x) => { const d = Weather.describe(x.code); return !d ? "" : night({ key: x.key, h: x.hour, m: 0 }) && x.code <= 2 ? (x.code === 0 ? "🌙" : "☁️") : d.icon; };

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
  const WAZE = "https://embed.waze.com/iframe?zoom=12&lat=29.9606&lon=-90.0584&pin=1", TABS = [["speeds", "Live speeds"], ["roads", "Crashes, closures"], ["clean", "Street cleaning"], ["radar", "Radar"]];
  let big = null;
  function openMap(tab) {
    let w = $("tw-big");
    if (!w) {
      w = document.createElement("div");
      w.id = "tw-big";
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
      // Waze's own page, in a closed frame: it can't reach anything in this app, can't take the app elsewhere, and gets no permissions
      el.className = "tw-wait";
      full.appendChild(el);
      // One that hasn't come after 12 seconds is started over, once, by itself (Adam, 2026-12-30: "The waze app failed to load for me on the first attempt
      // on the laptop, but worked on the second"). A page can't see into the frame, so there's always a button for a map that stays blank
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
        it.addEventListener("load", () => { if (f === it) clearTimeout(slow); });
        it.src = WAZE;
        full.appendChild(it);
        slow = setTimeout(() => { if (tries === 1) load(2); else el.textContent = "The live map is taking long. Your connection may be slow."; }, tries === 1 ? 12000 : 25000);
      };
      load(1);
      under.innerHTML = `<p>Live from drivers' phones, by Waze: slow roads in color, crashes, hazards and closures. ${matchMedia("(hover: hover) and (pointer: fine)").matches ? "" : "Pinch to zoom. "}<button type="button" class="tw-again">Map blank? Load it again</button></p>`;
      under.querySelector(".tw-again").addEventListener("click", () => load(1));
      big.it = { end: () => { clearTimeout(slow); if (f) f.remove(); f = null; } };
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
  function spoken() {
    const c = clock(), L = [], now = typeof Weather !== "undefined" ? Weather.now() : null, h = hours(24), cur = h[0], day = typeof Weather !== "undefined" ? Weather.get(c.key) : null, late = c.h >= 17;
    L.push(`Here's your traffic and weather for ${DAY[c.wd]}, ${date(c.key)}.`);
    for (const a of typeof Weather !== "undefined" ? Weather.alertsFor(c.key) : []) L.push(`There's a ${a.event}${a.end ? ` until ${until(a.end, c)}` : ""}.`);
    if (now || cur) {
      const t = Math.round(now ? now.temp : cur.temp), sky = now && now.text ? now.text.toLowerCase() : ((Weather.describe(cur.code) || {}).text || "").toLowerCase();
      L.push(`Right now it's ${t} degrees${sky ? ` ${/rain|drizzle|shower|storm|snow|sleet|fog|mist|haze|smoke/.test(sky) ? "with" : "and"} ${sky}` : ""}.${day && !late ? ` The high today is ${Math.round(day.hi)}.` : ""}`);
      const today = h.filter((x) => x.key === c.key), rest = rainLine(today, true), tom = after(c.key), next = rainLine(inDay(tom, 7, 19), false), td = Weather.get(tom);
      L.push(rest ? `${rest}.` : late ? "It stays dry tonight." : "No rain is expected today.");
      if (late || next) L.push(`Tomorrow${td ? `, the high is ${Math.round(td.hi)}, and` : ":"} ${next ? next.charAt(0).toLowerCase() + next.slice(1) : "it looks dry"}.`);
    } else L.push("I couldn't get the weather just now.");
    const live = reports.filter((r) => r.live), of = (k) => live.filter((r) => r.kind === k), where = (r) => `${r.text.replace(/^(Crash|Street flooding|Street closed) at |^Underpass closed by water: /, "")}${close2(r) ? ", close to the market" : ""}`;
    const some = (l, one, many) => (l.length === 1 ? `There's one ${one} in the city, at ${where(l[0])}.` : l.length > 3 ? `There are ${l.length} ${many} in the city, the latest at ${where(l[0])}.` : `There are ${l.length} ${many} in the city: ${l.map((r, i) => `${i === l.length - 1 ? "and " : ""}one at ${where(r)}`).join(", ")}.`);
    if (!asked || !answered) L.push("I couldn't get the city's traffic reports just now, but the live map on this page shows how the roads are moving.");
    else if (!live.length) L.push("On the roads, no crashes, flooding or closed streets are reported in the city right now.");
    else for (const [k, one, many] of [["crash", "crash reported", "crashes reported"], ["flood", "report of high water", "reports of high water"], ["closed", "closed street", "closed streets"]]) if (of(k).length) L.push(some(of(k), one, many));
    const s = cleaning(c)[0];
    if (s) L.push(s.soon ? `Street cleaning is ${s.key === c.key ? (c.h >= 8 ? "going on until noon" : "today from 8 AM to noon") : "tomorrow from 8 AM to noon"}, so don't park on ${join(s.streets)}. Cars get towed.` : `The next street cleaning is ${DAY[s.wd]} morning.`);
    const P = parades(c).filter((p) => !p.walk), soon = P.filter((p) => p.i <= 1), called = (n) => { const m = /\(([^()]*parade)\)/i.exec(n); return m ? `the ${m[1]}` : / parades?$/i.test(n) && !/^the /i.test(n) ? `the ${n}` : n; };
    for (const p of soon) L.push(`${upper(called(p.name))} rolls ${dayWord(p.key, c)}${p.at === null ? "" : ` at ${p.when}`}, with no parking on its route from ${p.clear === null ? "two hours before" : time(p.clear)}.`);
    if (!soon.length && P[0]) L.push(`The next parade is ${called(P[0].name)}, on ${DAY[weekday(P[0].key)]}, ${date(P[0].key)}${P[0].at === null ? "" : ` at ${P[0].when}`}.`);
    return L.join("\n");
  }

  // ---------------------------------------------------------------- set up
  const modal = $("traffic-modal");
  if (modal) modal.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tw]"), what = b && b.dataset.tw;
    if (what === "close") { if (e.target === b) close(); } else if (what === "map") openMap("speeds"); else if (what === "streets") openMap("clean"); else if (what === "all") { all = true; modal.querySelector(".tw-reports").innerHTML = reportsHtml(); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (big || up)) { e.stopImmediatePropagation(); close(); } }, true);
  // The floating window's numbers: when the calendar's own weather has come, then every ten minutes while somebody looks
  const news = () => { if (typeof Weather !== "undefined" && !document.hidden) Weather.load().then(() => { tell(); return Weather.loadNow(); }).then(tell, () => {}); };
  if (modal) { news(); setInterval(news, 10 * 60 * 1000); document.addEventListener("visibilitychange", news); }
  return { open, close, face, ready, spoken, _headsUp: headsUp, _clock: clock, _cleaning: cleaning, _parades: parades, _place: place, _reports: () => ({ reports, routes, answered, asked }), _set: (o) => { if (o.reports) { reports = o.reports; answered = true; asked = Date.now(); } }, _how: () => ({ ...how, weather: typeof Weather !== "undefined" && Weather.now() ? Weather.now().station : "no report from the airport" }), _pretend: (o) => { pretend = o; tell(); }, _big: () => big, _draw: () => up && draw() };
})();
