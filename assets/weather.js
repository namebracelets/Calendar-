// Weather for the French Market sheds (1100–1200 blocks of N. Peters St.).
// Free sources, no keys (Adam, 2026-12-21: Open-Meteo "isn't great", so the more accurate official sources come first):
//   • Past days: what NOAA's weather stations recorded each hour (New Orleans Lakefront Airport, or Louis Armstrong
//     International on days Lakefront is missing), saved nightly in weather/station-YYYY-MM.json by
//     scripts/build-station-weather.mjs (.github/workflows/station-weather.yml)
//   • Today and the next 6 days: the National Weather Service's forecast for the market (api.weather.gov), with its alerts
//   • Days 7–13 (Adam, 2026-12-30: "please switch days 7 to 13 on the vendors' calendar to those two better sources"): NOAA's
//     National Blend of Models, as far as it reaches (about 10 days), then the European center's 9 km model. Of the free
//     forecasts they came closest to what the Lakefront station recorded a week ahead, September to December 2026. Both come
//     through Open-Meteo
//   • Open-Meteo forecast API (its own pick of models): any day the sources above don't have
//   • Open-Meteo archive API: older past days, only if nothing else covers them
//   • weather-normals.json in this repo: 30-year typical conditions for later days,
//     built once by scripts/build-weather-normals.mjs (the site makes no lookups for them)
//   • weather-usual.json: each month's usual weather in market hours, 2016–2025, from the same stations, so the
//     estimates can compare a day's weather with its month's usual weather
// Results are kept on the device for about an hour. With no signal (or a service down), the last forecast saved is used
// for up to a week, and its window says when it was saved (Adam, 2026-12-24). Without even that, the calendar works
// without weather.

const Weather = (() => {
  const LAT = 29.961, LON = -90.057, TZ = "America/Chicago";
  const CACHE_KEY = "fm:weather:v2";
  const TTL = 60 * 60 * 1000, KEEP_FORECAST = 7 * 24 * 60 * 60 * 1000;
  const FORECAST_DAYS = 16, PAST_DAYS = 92;
  const MORNING = [8, 12], AFTERNOON = [12, 17]; // hours: 8 AM–noon, noon–5 PM
  const MARKET = [10, 17];                        // market hours: 10 AM–5 PM

  const DAILY = "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max";
  const HOURLY = "weather_code,temperature_2m,precipitation_probability,precipitation,relative_humidity_2m,wind_speed_10m";
  const UNITS = "&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch";
  const FAR = [["nbm", "ncep_nbm_conus"], ["ecmwf", "ecmwf_ifs"]]; // days 7–13: the first one that has the whole day
  const FAR_HOURLY = "temperature_2m,precipitation_probability,precipitation,relative_humidity_2m,wind_speed_10m,cloud_cover";

  let days = {};      // "YYYY-MM-DD" → day record (observed or forecast), from Open-Meteo
  let station = {};   // "YYYY-MM-DD" → what the weather station recorded (past days)
  let nws = {};       // "YYYY-MM-DD" → the National Weather Service's forecast (today and the next 6 days)
  let far = {};       // "YYYY-MM-DD" → NOAA's blend or the European model (days 7–13)
  let normals = null; // "MM-DD" → typical conditions
  let usual = null;   // "MM" → each day of 2016–2025 in that month, for the estimates' usual weather
  let alerts = [];    // NWS alerts
  let loaded = null;
  let savedDays = null, savedNws = null, savedFar = null; // when the forecasts in use were saved, if newer ones couldn't be reached

  // "Feels like", as the National Weather Service gives it: the heat index from 80°F up (Rothfusz, with its adjustments),
  // the wind chill at 50°F and below with wind over 3 mph, otherwise the temperature (same as scripts/build-station-weather.mjs)
  function feelsLike(t, rh, wind) {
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
  // Each hour's "feels like", and the most it felt like in market hours (feels) and all day (feelsMax, if not given)
  function withFeels(rec) {
    let mkt = null, all = null;
    rec.hours.forEach((h, i) => {
      if (!h) return;
      const f = h.rh === null || h.rh === undefined ? (h.at ?? feelsLike(h.temp, null, h.wind)) : feelsLike(h.temp, h.rh, h.wind);
      h.feels = f;
      if (f === null || f === undefined) return;
      all = all === null ? f : Math.max(all, f);
      if (i >= MARKET[0] && i < MARKET[1]) mkt = mkt === null ? f : Math.max(mkt, f);
    });
    rec.feels = mkt;
    if (rec.feelsMax === null || rec.feelsMax === undefined) rec.feelsMax = all;
    return rec;
  }

  // WMO weather codes → icon + words
  function describe(code) {
    if (code === null || code === undefined) return null;
    if (code === 0) return { icon: "☀️", text: "Clear" };
    if (code === 1) return { icon: "🌤️", text: "Mostly sunny" };
    if (code === 2) return { icon: "⛅", text: "Partly cloudy" };
    if (code === 3) return { icon: "☁️", text: "Cloudy" };
    if (code === 45 || code === 48) return { icon: "🌫️", text: "Fog" };
    if (code >= 51 && code <= 57) return { icon: "🌦️", text: "Drizzle" };
    if (code === 61 || code === 80) return { icon: "🌦️", text: "Light rain" };
    if ((code >= 62 && code <= 67) || code === 81 || code === 82) return { icon: "🌧️", text: code === 82 ? "Heavy showers" : "Rain" };
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { icon: "❄️", text: "Snow" };
    if (code >= 95) return { icon: "⛈️", text: "Thunderstorms" };
    return { icon: "☁️", text: "Cloudy" };
  }
  // Worst-weather code in a set of hours (rain and storms outrank clouds)
  const SEVERITY = (c) => (c >= 95 ? 9 : c >= 80 ? 7 : c >= 61 ? 8 : c >= 51 ? 6 : c >= 71 ? 5 : c === 45 || c === 48 ? 4 : c);
  const worst = (codes) => codes.filter((c) => c !== null && c !== undefined).reduce((a, c) => (a === null || SEVERITY(c) > SEVERITY(a) ? c : a), null);

  const store = {
    read(age) { try { const v = JSON.parse(localStorage.getItem(CACHE_KEY)); return v && Date.now() - v.t < age ? v : null; } catch { return null; } },
    get() { return this.read(TTL); },
    last() { const v = this.read(KEEP_FORECAST); return v && v.forecast ? v : null; },
    set(v) { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ...v, t: Date.now() })); } catch { /* storage full or blocked */ } },
  };

  async function getJson(url, opts) {
    const res = await fetch(url, opts);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  // Turn an Open-Meteo response (daily + hourly) into day records.
  function toDays(json, kind) {
    const out = {};
    const d = json.daily || {}, h = json.hourly || {};
    (d.time || []).forEach((date, i) => {
      out[date] = {
        kind, date,
        code: d.weather_code?.[i] ?? null,
        hi: d.temperature_2m_max?.[i] ?? null,
        lo: d.temperature_2m_min?.[i] ?? null,
        feelsMax: d.apparent_temperature_max?.[i] ?? null,
        rain: d.precipitation_sum?.[i] ?? null,
        rainChance: d.precipitation_probability_max?.[i] ?? null,
        wind: d.wind_speed_10m_max?.[i] ?? null,
        gusts: d.wind_gusts_10m_max?.[i] ?? null,
        hours: [],
      };
    });
    (h.time || []).forEach((t, i) => {
      const date = t.slice(0, 10), hour = Number(t.slice(11, 13));
      if (!out[date]) return;
      out[date].hours[hour] = {
        code: h.weather_code?.[i] ?? null,
        temp: h.temperature_2m?.[i] ?? null,
        pop: h.precipitation_probability?.[i] ?? null,
        rain: h.precipitation?.[i] ?? null,
        rh: h.relative_humidity_2m?.[i] ?? null,
        wind: h.wind_speed_10m?.[i] ?? null,
      };
    });
    for (const rec of Object.values(out)) withFeels(rec);
    return out;
  }

  // ---------------------------------------------------------------- NOAA station records (past days)
  function fromStation(date, d) {
    const hours = (d.h || []).map((x) => (x ? { temp: x[0], rh: x[1], wind: x[2], rain: x[3], code: x[4], pop: null } : undefined));
    const rec = { kind: "observed", source: "station", station: d.s, date, hi: d.hi, lo: d.lo, feelsMax: null, rain: d.rain,
      rainChance: null, wind: d.wind, gusts: d.gusts, hours };
    rec.code = worst(hours.filter(Boolean).map((x) => x.code));
    return withFeels(rec);
  }
  const stationMonths = new Map();
  function loadStationMonth(month) {
    if (stationMonths.has(month)) return stationMonths.get(month);
    const p = fetch(`${typeof DATA_PATH === "string" ? DATA_PATH : ""}weather/station-${month}.json`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => { if (json && json.days) for (const [date, d] of Object.entries(json.days)) station[date] = fromStation(date, d); })
      .catch(() => {});
    stationMonths.set(month, p);
    return p;
  }

  // ---------------------------------------------------------------- the National Weather Service's forecast
  // The forecast grid for the market (LIX office), hour by hour: temperature, humidity, wind, chance of rain, amount
  // (spread evenly over each period it's given for), sky cover and weather type. Only days with every market hour.
  const POINT_KEY = "fm:nws:point:v1";
  async function nwsGridUrl() {
    try { const kept = JSON.parse(localStorage.getItem(POINT_KEY)); if (kept && kept.url && Date.now() - kept.t < 30 * 864e5) return kept.url; } catch { /* none kept */ }
    const json = await getJson(`https://api.weather.gov/points/${LAT},${LON}`, { headers: { Accept: "application/geo+json" } });
    const url = json.properties && json.properties.forecastGridData;
    if (!url) throw new Error("no forecast grid");
    try { localStorage.setItem(POINT_KEY, JSON.stringify({ url, t: Date.now() })); } catch { /* storage full or blocked */ }
    return url;
  }
  const localParts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  function localHour(ms) {
    const p = Object.fromEntries(localParts.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
  }
  function hoursOf(iso) { // "PT1H", "P1DT6H" → hours
    const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(iso || "");
    return m ? Number(m[1] || 0) * 24 + Number(m[2] || 0) + (m[3] ? 1 : 0) : 1;
  }
  function parseNws(grid) {
    const p = (grid && grid.properties) || {}, hourly = new Map();
    const layer = (name, fn, spread = false) => {
      for (const v of (p[name] && p[name].values) || []) {
        const [start, dur] = String(v.validTime).split("/"), n = Math.max(1, hoursOf(dur)), t0 = Date.parse(start);
        if (Number.isNaN(t0)) continue;
        for (let i = 0; i < n; i++) {
          const at = t0 + i * 3600e3, k = at;
          const rec = hourly.get(k) || {};
          rec[name] = fn(spread && typeof v.value === "number" ? v.value / n : v.value);
          hourly.set(k, rec);
        }
      }
    };
    const unit = (name) => String((p[name] && p[name].uom) || "");
    const toF = (c) => (c === null || c === undefined ? null : unit("temperature").includes("degF") ? c : c * 9 / 5 + 32);
    const toMph = (name) => (v) => (v === null || v === undefined ? null : unit(name).includes("km_h") ? v * 0.621371 : unit(name).includes("m_s") ? v * 2.23694 : v);
    layer("temperature", toF);
    layer("relativeHumidity", (v) => v);
    layer("windSpeed", toMph("windSpeed"));
    layer("windGust", toMph("windGust"));
    layer("probabilityOfPrecipitation", (v) => v);
    layer("quantitativePrecipitation", (v) => (v === null || v === undefined ? null : unit("quantitativePrecipitation").includes("mm") ? v / 25.4 : v), true);
    layer("skyCover", (v) => v);
    layer("weather", (v) => (Array.isArray(v) ? v.map((w) => w && w.weather).filter(Boolean) : []));
    const out = {}, part = {}; // part: today, once its first market hours have gone by and are no longer given
    for (const [ms, h] of hourly) {
      const { date, hour } = localHour(ms);
      if (h.temperature === undefined) continue;
      const rec = (out[date] ||= { kind: "forecast", source: "nws", date, hours: [] });
      const pop = h.probabilityOfPrecipitation ?? null, rain = h.quantitativePrecipitation ?? null, types = h.weather || [];
      const code = pop !== null && pop >= 30 && types.includes("thunderstorms") ? 95 : skyCode(pop, rain, h.skyCover, types.includes("fog"));
      rec.hours[hour] = { temp: h.temperature, rh: h.relativeHumidity ?? null, wind: h.windSpeed ?? null, gust: h.windGust ?? null, pop, rain: rain ?? 0, code };
    }
    for (const [date, rec] of Object.entries(out)) {
      const hs = rec.hours.filter(Boolean), mh = rec.hours.slice(...MARKET);
      if (mh.length < MARKET[1] - MARKET[0] || mh.some((x) => !x)) { part[date] = rec; delete out[date]; continue; } // keep only days with every market hour
      const temps = hs.map((x) => x.temp).filter((v) => v !== null), pops = hs.map((x) => x.pop).filter((v) => v !== null);
      const winds = hs.map((x) => x.wind).filter((v) => v !== null), gusts = hs.map((x) => x.gust).filter((v) => v !== null);
      Object.assign(rec, { hi: Math.max(...temps), lo: Math.min(...temps), feelsMax: null, rain: hs.reduce((s, x) => s + (x.rain || 0), 0),
        rainChance: pops.length ? Math.max(...pops) : null, wind: winds.length ? Math.max(...winds) : null, gusts: gusts.length ? Math.max(...gusts) : null,
        code: worst(hs.map((x) => x.code)) });
      withFeels(rec);
    }
    for (const rec of Object.values(part)) withFeels(rec);
    if (Object.keys(part).length) out.part = part;
    return out;
  }
  // What an hour looks like, from its chance of rain, how much, and how much of the sky is covered
  function skyCode(pop, rain, cover, fog = false) {
    return pop !== null && pop >= 50 ? (rain !== null && rain >= 0.1 ? 63 : 61)
      : pop !== null && pop >= 30 ? 80
      : fog ? 45
      : cover === undefined || cover === null ? null : cover < 20 ? 0 : cover < 45 ? 1 : cover < 75 ? 2 : 3;
  }

  // Days 7–13: whole days only, each from the first source that has it. pick: Open-Meteo's own pick, for the chance of rain
  // where the European model gives none
  async function loadFar() {
    const got = await Promise.allSettled(FAR.map(([, model]) => getJson(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}` +
      `&timezone=${encodeURIComponent(TZ)}&forecast_days=${FORECAST_DAYS}&hourly=${FAR_HOURLY}${UNITS}&models=${model}`)));
    got.forEach((r, i) => { if (r.status === "rejected") console.warn(`Forecast for days 7 to 13 (${FAR[i][0]}) unavailable:`, r.reason && r.reason.message); });
    return got.map((r) => (r.status === "fulfilled" ? r.value : null));
  }
  function parseFar(answers, pick = {}) {
    const out = {}, num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    (answers || []).forEach((json, n) => {
      const h = (json && json.hourly) || {}, found = {};
      (Array.isArray(h.time) ? h.time : []).forEach((t, i) => {
        const date = String(t).slice(0, 10), hour = Number(String(t).slice(11, 13)), at = (name) => num((h[name] || [])[i]), temp = at("temperature_2m");
        if (temp === null || !(hour >= 0 && hour < 24)) return;
        const other = pick[date] && pick[date].hours && pick[date].hours[hour], pop = at("precipitation_probability") ?? (other ? other.pop : null), rain = at("precipitation");
        (found[date] ||= [])[hour] = { temp, rh: at("relative_humidity_2m"), wind: at("wind_speed_10m"), pop, rain: rain ?? 0, code: skyCode(pop, rain, at("cloud_cover")) };
      });
      for (const [date, hours] of Object.entries(found)) {
        const hs = hours.filter(Boolean), mh = hours.slice(...MARKET);
        if (out[date] || hs.length < 23 || mh.length < MARKET[1] - MARKET[0] || mh.some((x) => !x)) continue; // not the day its forecast runs out on (23: when the clocks go forward)
        const all = (k) => hs.map((x) => x[k]).filter((v) => v !== null), pops = all("pop"), winds = all("wind"), temps = all("temp");
        if (!pops.length) continue;
        out[date] = withFeels({ kind: "forecast", source: FAR[n][0], date, hours, hi: Math.max(...temps), lo: Math.min(...temps), feelsMax: null, rain: all("rain").reduce((a, b) => a + b, 0),
          rainChance: Math.max(...pops), wind: winds.length ? Math.max(...winds) : null, gusts: null, code: worst(all("code")) });
      }
    });
    return out;
  }

  async function loadNws() { return parseNws(await getJson(await nwsGridUrl(), { headers: { Accept: "application/geo+json" } })); }

  async function loadUsual() {
    try {
      const res = await fetch(`${typeof DATA_PATH === "string" ? DATA_PATH : ""}weather-usual.json`);
      if (res.ok) usual = (await res.json()).months || null;
    } catch { usual = null; }
  }

  async function loadForecast() {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&timezone=${encodeURIComponent(TZ)}` +
      `&past_days=${PAST_DAYS}&forecast_days=${FORECAST_DAYS}&daily=${DAILY}&hourly=${HOURLY}${UNITS}`;
    return getJson(url);
  }

  async function loadAlerts() {
    const json = await getJson(`https://api.weather.gov/alerts/active?point=${LAT},${LON}`, { headers: { Accept: "application/geo+json" } });
    return (json.features || []).map((f) => f.properties || {}).map((p) => ({
      event: p.event || "Weather alert",
      headline: p.headline || "",
      severity: p.severity || "",
      start: p.onset || p.effective || null,
      end: p.ends || p.expires || null,
    }));
  }

  async function loadNormals() {
    try {
      const res = await fetch(`${typeof DATA_PATH === "string" ? DATA_PATH : ""}weather-normals.json`, { cache: "no-cache" });
      if (res.ok) normals = (await res.json()).days || null;
    } catch { normals = null; }
  }

  // Start loading everything once; resolves when whatever could be loaded is in.
  function load() {
    if (loaded) return loaded;
    loaded = (async () => {
      const cached = store.get();
      const now = new Date(), month = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const jobs = [loadNormals(), loadUsual(), loadStationMonth(month(now)), loadStationMonth(month(new Date(now.getFullYear(), now.getMonth() - 1, 1)))];
      if (cached) {
        days = toDays(cached.forecast, "forecast");
        alerts = cached.alerts || [];
        nws = cached.nws || {};
        far = cached.far || {};
      } else {
        let forecast = null, al = null, fc = null, ahead = null;
        const live = [
          loadForecast().then((f) => { forecast = f; }).catch((e) => console.warn("Weather forecast unavailable:", e.message)),
          loadAlerts().then((a) => { al = a; }).catch((e) => console.warn("Weather alerts unavailable:", e.message)),
          loadNws().then((n) => { fc = n; }).catch((e) => console.warn("National Weather Service forecast unavailable:", e.message)),
          loadFar().then((f) => { ahead = f; }).catch((e) => console.warn("Forecast for days 7 to 13 unavailable:", e.message)),
        ];
        await Promise.all(live);
        const last = forecast ? null : store.last();
        nws = fc || (last && last.nws) || {};
        alerts = al || (last && last.alerts) || [];
        if (last && !fc) savedNws = last.t;
        if (forecast) days = toDays(forecast, "forecast");
        else if (last) { days = toDays(last.forecast, "forecast"); savedDays = last.t; }
        far = parseFar(ahead, days);
        if (last && !Object.keys(far).length) { far = last.far || {}; savedFar = last.t; }
        if (forecast) store.set({ forecast, alerts, nws, far });
      }
      await Promise.all(jobs);
    })();
    return loaded;
  }

  // An older month's records don't change, so once they've arrived whole they stay on the device with the offline copy
  // (sw.js's store): the month reads the same with no signal, and it isn't looked up again.
  const monthOver = (y, m) => Date.now() - new Date(y, m, 0).getTime() > 10 * 864e5; // m: 1–12
  async function monthJson(url, whole) {
    if (whole) try { const kept = await caches.match(url); if (kept) return await kept.json(); } catch { /* no store in this browser */ }
    const json = await getJson(url);
    if (whole && whole(json)) try { await (await caches.open("fm-offline-v1")).put(url, new Response(JSON.stringify(json), { headers: { "Content-Type": "application/json" } })); } catch { /* no room, or no store */ }
    return json;
  }

  // Older past days the forecast API doesn't cover come from the archive, one month at a time.
  const archiveMonths = new Map();
  function loadArchiveMonth(month) {
    if (archiveMonths.has(month)) return archiveMonths.get(month);
    const [y, m] = month.split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${LAT}&longitude=${LON}&timezone=${encodeURIComponent(TZ)}` +
      `&start_date=${month}-01&end_date=${month}-${String(last).padStart(2, "0")}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max` +
      `&hourly=weather_code,temperature_2m,precipitation,relative_humidity_2m,wind_speed_10m${UNITS}`;
    const whole = monthOver(y, m) && ((json) => Object.values(toDays(json, "observed")).filter((rec) => rec.hi !== null).length === last);
    const p = monthJson(url, whole).then((json) => {
      for (const [date, rec] of Object.entries(toDays(json, "observed"))) if (!days[date] && rec.hi !== null) days[date] = rec;
    }).catch((e) => console.warn("Weather archive unavailable:", e.message));
    archiveMonths.set(month, p);
    return p;
  }

  // ---------------------------------------------------------------- the forecast as it stood the day before
  // For past days: what the forecast said 24 hours ahead, hour by hour (Open-Meteo's Previous Runs API, archived since
  // 2024; checked 2026-11-30: chance of rain, amounts, codes, temperatures and wind all come back for New Orleans). The
  // new version's estimates blend it with what happened, since a forecast of rain keeps some people home even when the
  // rain never comes. Nothing is fetched until the new version asks (loadPast); kept on the device for 6 hours.
  const PAST_KEY = "fm:weather:pastfc:v1", PAST_TTL = 6 * 60 * 60 * 1000;
  const PREVIOUS = ["precipitation_probability", "precipitation", "weather_code", "temperature_2m", "apparent_temperature", "wind_speed_10m", "wind_gusts_10m"];
  // (No humidity here, so these hours' "feels like" is Open-Meteo's own apparent temperature.)
  let pastFc = {};     // "YYYY-MM-DD" → the day-before forecast, as a day record
  let pastWanted = false, pastLoaded = null;
  const pastMonths = new Map();
  const pastUrl = (range) => `https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&timezone=${encodeURIComponent(TZ)}` +
    `&hourly=${PREVIOUS.map((v) => `${v}_previous_day1`).join(",")}${UNITS}${range}`;
  function toPastDays(json) {
    const h = json.hourly || {}, out = {};
    const val = (name, i) => { const col = h[`${name}_previous_day1`]; const v = col ? col[i] : null; return v === undefined ? null : v; };
    (h.time || []).forEach((t, i) => {
      const date = t.slice(0, 10), hour = Number(t.slice(11, 13));
      const rec = (out[date] ||= { kind: "forecast", date, code: null, hi: null, lo: null, feelsMax: null, rain: 0, rainChance: null, wind: null, gusts: null, hours: [] });
      const hr = { code: val("weather_code", i), temp: val("temperature_2m", i), pop: val("precipitation_probability", i), rain: val("precipitation", i), rh: null, wind: val("wind_speed_10m", i), at: val("apparent_temperature", i) };
      if (hr.code === null && hr.temp === null && hr.rain === null) return;
      rec.hours[hour] = hr;
      const top = (k, v) => { if (v !== null) rec[k] = rec[k] === null ? v : Math.max(rec[k], v); };
      top("hi", hr.temp); top("feelsMax", val("apparent_temperature", i)); top("wind", hr.wind); top("gusts", val("wind_gusts_10m", i)); top("rainChance", hr.pop);
      if (hr.temp !== null) rec.lo = rec.lo === null ? hr.temp : Math.min(rec.lo, hr.temp);
      rec.rain += hr.rain || 0;
    });
    for (const [date, rec] of Object.entries(out)) {
      if (rec.hours.filter(Boolean).length < 20 || rec.hi === null) { delete out[date]; continue; } // a day with hours missing
      rec.code = worst(rec.hours.filter(Boolean).map((x) => x.code));
      rec.feelsMax = null; withFeels(rec);
    }
    return out;
  }
  function loadPast() {
    pastWanted = true;
    if (pastLoaded) return pastLoaded;
    pastLoaded = (async () => {
      let kept = null;
      try { kept = JSON.parse(localStorage.getItem(PAST_KEY)); } catch { kept = null; }
      if (kept && kept.json && Date.now() - kept.t < PAST_TTL) { Object.assign(pastFc, toPastDays(kept.json)); return; }
      try {
        const json = await getJson(pastUrl(`&past_days=${PAST_DAYS}&forecast_days=1`));
        Object.assign(pastFc, toPastDays(json));
        try { localStorage.setItem(PAST_KEY, JSON.stringify({ json, t: Date.now() })); } catch { /* storage full or blocked */ }
      } catch (e) {
        console.warn("Past forecasts unavailable:", e.message);
        if (kept && kept.json) Object.assign(pastFc, toPastDays(kept.json)); // no signal: the last ones (past days don't change)
      }
    })();
    return pastLoaded;
  }
  // Older months, once each, after the last 92 days are in
  function loadPastMonth(month) {
    if (pastMonths.has(month)) return pastMonths.get(month);
    const [y, m] = month.split("-").map(Number);
    const last = String(new Date(y, m, 0).getDate()).padStart(2, "0");
    const whole = monthOver(y, m) && ((json) => Object.keys(toPastDays(json)).length >= Number(last) - 2);
    const p = monthJson(pastUrl(`&start_date=${month}-01&end_date=${month}-${last}`), whole).then((json) => {
      for (const [date, rec] of Object.entries(toPastDays(json))) if (!pastFc[date]) pastFc[date] = rec;
    }).catch((e) => console.warn("Past forecasts unavailable:", e.message));
    pastMonths.set(month, p);
    return p;
  }
  // The forecast for a past day as it stood the day before, shaped like get()'s forecast records, or null
  function pastForecast(key) {
    const rec = pastFc[key], ahead = daysFromToday(key);
    if (!rec || ahead >= 0) return null;
    const mh = rec.hours.slice(MARKET[0], MARKET[1]).filter(Boolean);
    const pops = mh.map((h) => h.pop).filter((v) => v !== null && v !== undefined);
    const d = describe(worst(mh.map((h) => h.code)) ?? rec.code);
    return d && { ...rec, kind: "forecast", dayBefore: true, ahead, extended: false, icon: d.icon, text: d.text, marketRainChance: pops.length ? Math.max(...pops) : rec.rainChance };
  }

  // Days before today in this month that the forecast doesn't cover → fetch the archive (and, once the new version
  // has asked for them, the day-before forecasts). Returns a promise or null.
  function ensureMonth(month) {
    const todayKey = toKey(new Date());
    const [y, m] = month.split("-").map(Number);
    const first = `${month}-01`;
    if (first >= todayKey) return null;
    const last = toKey(new Date(y, m, 0));
    const before = eachDay(parseDate(first), parseDate(last < todayKey ? last : todayKey)).filter((d) => d < todayKey);
    const jobs = [];
    // The station's records first; Open-Meteo's archive only for days they don't have
    jobs.push(loadStationMonth(month).then(() => (Object.keys(days).length && before.some((d) => !days[d] && !station[d]) ? loadArchiveMonth(month) : null)));
    if (pastWanted) jobs.push(pastLoaded.then(() => (before.some((d) => !pastFc[d]) ? loadPastMonth(month) : null)));
    return jobs.length > 1 ? Promise.all(jobs) : jobs[0] || null;
  }

  // Every past month's records, so they're on the device for a day with no signal (assets/appmode.js)
  async function keepMonths(months) { await load(); await loadPast(); for (const month of months) await ensureMonth(month); }

  const daysFromToday = (key) => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((parseDate(key) - t) / 86400000);
  };

  // What the calendar knows about a date's weather, or null.
  // kind: "observed" (past), "forecast" (today … 13 days ahead), "typical" (later days)
  function get(key) {
    const ahead = daysFromToday(key);
    if (ahead <= 13) {
      const rec = (ahead < 0 && station[key]) || (ahead >= 0 && ahead <= 6 && nws[key]) || (ahead > 6 && far[key]) || days[key];
      if (!rec || rec.hi === null) return null;
      const kind = ahead < 0 ? "observed" : "forecast";
      const saved = rec.source === "station" ? null : rec.source === "nws" ? savedNws : FAR.some(([f]) => f === rec.source) ? savedFar : savedDays;
      if (saved && kind === "observed" && key >= toKey(new Date(saved))) return null; // a day since then: only a forecast is known
      const age = saved ? Math.floor((Date.now() - saved) / 864e5) : 0;
      // Icon and rain chance describe market hours (10 AM–5 PM), not the night
      const mh = rec.hours.slice(MARKET[0], MARKET[1]).filter(Boolean);
      const marketCode = worst(mh.map((h) => h.code));
      const pops = mh.map((h) => h.pop).filter((v) => v !== null && v !== undefined);
      const d = describe(marketCode ?? rec.code);
      return d && { ...rec, kind, ahead, extended: ahead + age >= 7, saved, icon: d.icon, text: d.text,
        marketRainChance: pops.length ? Math.max(...pops) : rec.rainChance };
    }
    const n = normals && normals[key.slice(5)];
    if (!n) return null;
    const d = describe(n.code);
    return d && { ...n, kind: "typical", ahead, icon: d.icon, text: d.text, date: key };
  }

  // ---------------------------------------------------------------- right now, for the Traffic & Weather page (assets/traffic.js)
  // Hour by hour from now, in New Orleans' time: [{ key, hour, temp, pop, rain, code, wind, gust, feels }]
  function ahead(n = 24) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const { date, hour } = localHour(Date.now() + i * 3600e3), at = (rec) => rec && rec.hours && rec.hours[hour];
      const h = at(nws[date]) || at(nws.part && nws.part[date]) || at(days[date]);
      if (h && h.temp !== null && h.temp !== undefined) out.push({ key: date, hour, ...h });
    }
    return out;
  }
  // The newest report of the Lakefront airport's weather station, or Louis Armstrong International's when that one is silent. Asked
  // for at most every ten minutes
  const NOW_KEY = "fm:weather:now", NOW_TTL = 10 * 60 * 1000, STATIONS = { KNEW: "New Orleans Lakefront Airport", KMSY: "Louis Armstrong International Airport" };
  let nowRec = null, asking = null;
  const fresh = (r, age) => !!r && Date.now() - r.t < age && Date.now() - r.at < 2.5 * 3600e3;
  function now() { // what's known already
    if (!nowRec) try { nowRec = JSON.parse(localStorage.getItem(NOW_KEY)); } catch { nowRec = null; }
    return fresh(nowRec, 90 * 60 * 1000) ? nowRec : null;
  }
  const loadNow = () => (asking ??= (async () => {
    now();
    if (fresh(nowRec, NOW_TTL)) return nowRec;
    for (const id of Object.keys(STATIONS)) {
      try {
        const p = (await getJson(`https://api.weather.gov/stations/${id}/observations/latest`, { headers: { Accept: "application/geo+json" } })).properties || {};
        const val = (f) => (p[f] && typeof p[f].value === "number" ? p[f].value : null), unit = (f) => String((p[f] && p[f].unitCode) || ""), at = Date.parse(p.timestamp), c = val("temperature");
        if (c === null || !(Date.now() - at < 2 * 3600e3)) continue;
        const mph = (f) => (val(f) === null ? null : unit(f).includes("m_s") ? val(f) * 2.23694 : val(f) * 0.621371), temp = unit("temperature").includes("degF") ? c : (c * 9) / 5 + 32, rh = val("relativeHumidity"), wind = mph("windSpeed"), text = String(p.textDescription || "");
        nowRec = { t: Date.now(), at, station: STATIONS[id], temp, rh, wind, gust: mph("windGust"), feels: feelsLike(temp, rh, wind), text, wet: /rain|drizzle|shower|thunder/i.test(text) && !/vicinity/i.test(text) };
        try { localStorage.setItem(NOW_KEY, JSON.stringify(nowRec)); } catch { /* storage full or blocked */ }
        return nowRec;
      } catch { /* the other one */ }
    }
    return now();
  })().finally(() => { asking = null; }));
  // Sunrise and sunset at the market that day, in hours on its own clock (within a few minutes)
  function sun(key) {
    const [y, m, d] = key.split("-").map(Number), noon = Date.UTC(y, m - 1, d, 18), day = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5), g = ((2 * Math.PI) / 365) * (day - 1 + 0.5), rad = Math.PI / 180;
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)), dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const half = Math.acos(Math.cos(90.833 * rad) / (Math.cos(LAT * rad) * Math.cos(dec)) - Math.tan(LAT * rad) * Math.tan(dec)) / rad, off = localHour(noon).hour - 18; // off: hours from UTC that day
    return { rise: (720 - 4 * (LON + half) - eq) / 60 + off, set: (720 - 4 * (LON - half) - eq) / 60 + off };
  }

  // Alerts that overlap a given date
  function alertsFor(key) {
    const start = parseDate(key), end = new Date(start); end.setDate(end.getDate() + 1);
    return alerts.filter((a) => {
      const s = a.start ? new Date(a.start) : null, e = a.end ? new Date(a.end) : null;
      return (!s || s < end) && (!e || e > start);
    });
  }

  const LINK_LABEL = { forecast: "Weather Forecast", typical: "Historical Weather Averages", observed: "Observed Weather" };
  const deg = (v) => (v === null || v === undefined ? "–" : `${Math.round(v)}°F`);

  // Summary of a stretch of hours (morning / afternoon)
  function partOfDay(rec, [from, to]) {
    const hs = rec.hours.slice(from, to).filter(Boolean);
    if (!hs.length) return null;
    const temps = hs.map((h) => h.temp).filter((v) => v !== null);
    const pops = hs.map((h) => h.pop).filter((v) => v !== null);
    const rain = hs.map((h) => h.rain).filter((v) => v !== null).reduce((a, b) => a + b, 0);
    const d = describe(worst(hs.map((h) => h.code)));
    return {
      icon: d ? d.icon : "", text: d ? d.text : "",
      tLo: temps.length ? Math.min(...temps) : null, tHi: temps.length ? Math.max(...temps) : null,
      pop: pops.length ? Math.max(...pops) : null, rain,
    };
  }

  // HTML for the small weather window
  function detailsHtml(key) {
    const w = get(key);
    if (!w) return "";
    const row = (label, value) => `<div class="flex justify-between gap-3 py-1.5 border-b border-stone-100"><dt class="text-stone-500">${label}</dt><dd class="text-right font-medium">${value}</dd></div>`;
    const parts = [];
    if (w.kind === "typical") {
      parts.push(`<p class="text-xs text-stone-500 mb-2">Typical for ${MONTHS_SHORT[parseDate(key).getMonth()]} ${parseDate(key).getDate()}, from ${escapeHtml(String(w.years || 30))} years of records${w.span ? ` (${escapeHtml(w.span)})` : ""}. Not a forecast.</p>`);
      parts.push(`<dl class="text-sm">
        ${row("Morning (8 AM–noon)", `${deg(w.morningTemp)}${w.morningRain !== undefined ? `, rain on ${w.morningRain}% of days` : ""}`)}
        ${row("Afternoon (noon–5 PM)", `${deg(w.afternoonTemp)}${w.afternoonRain !== undefined ? `, rain on ${w.afternoonRain}% of days` : ""}`)}
        ${row("Rain, 10 AM–5 PM", w.marketRain !== undefined ? `on ${w.marketRain}% of days` : `${w.rainChance}% of days have rain`)}
        ${row("High / low", `${deg(w.hi)} / ${deg(w.lo)}`)}
        ${row("Wind", w.wind !== undefined ? `about ${Math.round(w.wind)} mph` : "–")}
        ${row("Humidity", w.humidity !== undefined ? `about ${Math.round(w.humidity)}%` : "–")}
      </dl>`);
    } else {
      const am = partOfDay(w, MORNING), pm = partOfDay(w, AFTERNOON);
      const part = (p) => !p ? "–" : `${p.icon} ${escapeHtml(p.text)}, ${p.tLo === p.tHi ? deg(p.tHi) : `${deg(p.tLo)}–${deg(p.tHi)}`}` +
        (w.kind === "observed" ? (p.rain >= 0.01 ? `, ${p.rain.toFixed(2)} in rain` : "") : (p.pop !== null ? `, ${p.pop}% rain` : ""));
      const daytime = w.hours.slice(MARKET[0], MARKET[1]).filter(Boolean).map((h) => h.rh).filter((v) => v !== null);
      parts.push(`<dl class="text-sm">
        ${row("Morning (8 AM–noon)", part(am))}
        ${row("Afternoon (noon–5 PM)", part(pm))}
        ${w.kind === "observed"
          ? row("Rain that fell (whole day)", w.rain === null ? "–" : w.rain >= 0.01 ? `${w.rain.toFixed(2)} in` : "None")
          : row("Chance of rain, 10 AM–5 PM", w.marketRainChance === null || w.marketRainChance === undefined ? "–" : `${w.marketRainChance}%`)}
        ${row("High / low", `${deg(w.hi)} / ${deg(w.lo)}`)}
        ${row("Wind", w.wind === null ? "–" : `up to ${Math.round(w.wind)} mph${w.gusts ? `, gusts ${Math.round(w.gusts)}` : ""}`)}
        ${row("Humidity", daytime.length ? `${Math.round(daytime.reduce((a, b) => a + b, 0) / daytime.length)}% (10 AM–5 PM average)` : "–")}
      </dl>`);
    }
    parts.push(notesHtml(key, w), creditHtml(w, alertsFor(key).length > 0 && w.kind !== "observed"));
    return parts.join("");
  }
  // What else there is to know about a day: when the forecast was saved, how far ahead it is, the heat, the alerts
  function notesHtml(key, w) {
    const notes = [];
    if (w.kind === "forecast" && w.saved) notes.push(`This forecast was saved ${new Date(w.saved).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}. A newer one couldn't be loaded.`);
    if (w.kind === "forecast" && w.extended) notes.push("Extended forecast, less certain.");
    const feels = w.kind === "typical" ? null : w.feelsMax;
    if (feels !== null && feels !== undefined && feels >= 95 && feels - (w.hi || 0) >= 3) notes.push(`Heat index: feels like up to ${Math.round(feels)}°F.`);
    const al = w.kind === "observed" ? [] : alertsFor(key);
    for (const a of al) notes.push(`<strong>${escapeHtml(a.event)}</strong>${a.headline ? `: ${escapeHtml(a.headline)}` : ""}`);
    return notes.length ? `<div class="mt-3 rounded-lg ${al.length ? "bg-amber-50 border border-amber-300 text-amber-900" : "bg-stone-50 text-stone-700"} p-2.5 text-sm space-y-1">${notes.map((n) => `<p>${n}</p>`).join("")}</div>` : "";
  }
  function creditHtml(w, alerted) {
    const nwsLink = '<a class="underline" href="https://www.weather.gov/lix/" target="_blank" rel="noopener">National Weather Service</a>';
    const credit = w.source === "station" ? `Recorded at ${w.station === "MSY" ? "Louis Armstrong International Airport" : "New Orleans Lakefront Airport"} (NOAA weather station), via the <a class="underline" href="https://mesonet.agron.iastate.edu/" target="_blank" rel="noopener">Iowa Environmental Mesonet</a>.`
      : w.source === "nws" ? `Forecast by the ${nwsLink}.`
      : `${w.source === "nbm" ? "NOAA's National Blend of Models, through " : w.source === "ecmwf" ? "The European weather center's forecast (ECMWF), through " : "Weather data by "}<a class="underline" href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>${alerted ? `. Alerts from the ${nwsLink}` : ""}.`;
    return `<p class="mt-3 text-[11px] text-stone-400">${credit}</p>`;
  }

  return { load, get, ahead, now, loadNow, sun, alertsFor, ensureMonth, keepMonths, detailsHtml, notesHtml, creditHtml, partOfDay, LINK_LABEL, describe, loadPast, pastForecast, feelsLike, usual: () => usual,
    _parseNws: parseNws, _parseFar: parseFar,
    _set: (o) => { if (o.days) days = o.days; if (o.normals) normals = o.normals; if (o.alerts) alerts = o.alerts; if (o.pastFc) pastFc = o.pastFc;
      if (o.station) station = o.station; if (o.nws) nws = o.nws; if (o.far) far = o.far; if (o.usual !== undefined) usual = o.usual; } };
})();
