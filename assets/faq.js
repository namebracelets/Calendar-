// The FAQ's: questions the app answers by itself from the calendar's own figures, with no AI, so they cost nothing and have
// no limit. (Adam, 2026-12-28, 3:31 PM: "a "See FAQ's" button, then the word "or", then a button that says something like "Ask
// My Own (one per day)" ... Each question in the FAQ's should appear as an underlined, clickable link, and should be listed in
// order of most-asked ... questions left out of the list if they are deliberately silly, unanswerable, a different phrasing of a
// question that already has an entry, or any other situation that might be awkward, problematic, or redundant.")
//  - Every question has a code: its kind, its time, and sometimes one thing more ("busiest:next-month:1"). The words of the
//    question and of its answer are made here from the code. So one question can't come up twice in different words, and
//    nothing a vendor typed is ever shown to anybody else.
//  - A question somebody types is recognized here when every word of it is accounted for (match); otherwise the Google script
//    has Claude pick a code, or none (ask/faq.md). A code nobody has asked for before joins the list by itself.
//  - The order: how often each has been asked. A phone counts once a day per question, and only the code is sent.
const Faq = (() => {
  const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const KEEP = "fm:faq"; // on this phone: how often each was asked, by everyone (asked) and here (mine), and what's hidden
  const C = () => Checkin._api;

  // ---------------------------------------------------------------- times
  const today = () => C().todayKey(), away = (n) => C().keyOffset(n), wdNow = () => parseDate(today()).getDay();
  const span = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => away(a + i));
  const two = (n) => String(n).padStart(2, "0");
  function monthOf(step) {
    const t = parseDate(today()), a = new Date(t.getFullYear(), t.getMonth() + step, 1), n = new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate();
    return Array.from({ length: n }, (_, i) => `${a.getFullYear()}-${two(a.getMonth() + 1)}-${two(i + 1)}`);
  }
  // Weeks run Sunday to Saturday, as on the calendar; this week and this month are what's left of them
  const TIMES = {
    today: { say: "today", days: () => [today()] },
    tomorrow: { say: "tomorrow", days: () => [away(1)] },
    weekend: { say: "this weekend", days: () => { const w = wdNow(); return w === 0 ? span(-1, 0) : span(6 - w, 7 - w); } },
    "next-weekend": { say: "next weekend", days: () => { const w = wdNow(); return w === 0 ? span(6, 7) : span(13 - w, 14 - w); } },
    week: { say: "this week", days: () => span(0, 6 - wdNow()) },
    "next-week": { say: "next week", days: () => span(7 - wdNow(), 13 - wdNow()) },
    month: { say: "this month", days: () => monthOf(0).filter((k) => k >= today()) },
    "next-month": { say: "next month", days: () => monthOf(1) },
    "last-weekend": { say: "last weekend", past: true, days: () => { const w = wdNow(); return w === 0 ? span(-8, -7) : span(-w - 1, -w); } },
    "last-week": { say: "last week", past: true, days: () => { const w = wdNow(); return span(-w - 7, -w - 1); } },
    "last-month": { say: "last month", past: true, days: () => monthOf(-1) },
  };
  const monthName = (key) => MONTHS_LONG[parseDate(key).getMonth()];
  const date = (key) => C().fmtLong(key); // Saturday, Jan 9
  const short = (key) => { const d = parseDate(key); return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`; };
  const dates = (keys) => { const a = keys[0], b = keys[keys.length - 1]; return a === b ? short(a) : `${short(a)} to ${a.slice(0, 7) === b.slice(0, 7) ? parseDate(b).getDate() : short(b)}`; };
  const isMonth = (t) => /month$/.test(t);

  // ---------------------------------------------------------------- words
  const near = (n) => (n < 100 ? "under 100" : `about ${(Math.round(n / 100) * 100).toLocaleString("en-US")}`);
  const big = (n) => (n < 1000 ? near(n) : n >= 1e5 ? `about ${(Math.round(n / 1000) * 1000).toLocaleString("en-US")}` : near(n));
  const people = (n) => `${big(n)} visitors`;
  const join = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);
  const clauses = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")}, and ${list[list.length - 1]}`); // whole sentences: "schools are on break, and it's a holiday weekend"
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const pctOf = (a, b) => Math.round((a / b - 1) * 100);
  const KIND = { Conventions: "conventions", "Cruise Ships": "cruise ships", Sports: "sports", Concerts: "concerts", "Youth Events": "youth events", Festivals: "festivals", Parades: "parades", "Tours/Charters": "tour groups" };
  const ALSO = { "school-break": "schools are on break", "holiday-weekend": "it's a holiday weekend", "party-weekend": "it's a party weekend", "game-time": "a Saints or LSU game is on during market hours", "cruise-turnaround": "it's a big day for cruise ships", "first-timers": "many of the visitors are here for the first time", "gift-season": "it's gift-buying season" };
  function holiday(key) {
    const d = parseDate(key), y = d.getFullYear(), m = d.getMonth() + 1, n = d.getDate(), w = d.getDay(), nth = Math.ceil(n / 7);
    const fixed = { "1-1": "New Year's Day", "1-6": "Twelfth Night, the start of Carnival", "2-14": "Valentine's Day", "3-17": "St. Patrick's Day", "6-19": "Juneteenth", "7-4": "the Fourth of July", "10-31": "Halloween", "12-24": "Christmas Eve", "12-25": "Christmas Day", "12-31": "New Year's Eve" }[`${m}-${n}`];
    if (fixed) return fixed;
    if (w === 1) { if (m === 1 && nth === 3) return "Martin Luther King Jr. Day"; if (m === 2 && nth === 3) return "Presidents' Day"; if (m === 5 && n > 24) return "Memorial Day"; if (m === 9 && nth === 1) return "Labor Day"; }
    if (w === 0) { if (m === 5 && nth === 2) return "Mother's Day"; if (m === 6 && nth === 3) return "Father's Day"; }
    if (m === 11 && w === 4 && nth === 4) return "Thanksgiving Day";
    if (m === 11 && w === 5 && n >= 23 && n <= 29) return "the Friday after Thanksgiving";
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, e = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
    const toEaster = Math.round((new Date(y, Math.floor(e / 31) - 1, (e % 31) + 1) - d) / 864e5);
    return { 48: "Lundi Gras", 47: "Mardi Gras", 2: "Good Friday", 0: "Easter Sunday" }[toEaster] || "";
  }
  function against(d) { // the day's visitors against a usual one
    if (!d.usual) return "";
    const p = pctOf(d.visitors, d.usual), usual = `a usual ${DAY[d.wd]} in ${monthName(d.key)}`;
    return Math.abs(p) < 3 ? `about the same as ${usual}` : `${Math.abs(p)}% ${p > 0 ? "more" : "fewer"} than ${usual}`;
  }
  const sales = (d) => (Math.abs(d.pct) < 1 ? `about the same as your usual ${DAY[d.wd]}` : `about ${Math.abs(d.pct)}% ${d.pct > 0 ? "above" : "below"} your usual ${DAY[d.wd]}`);
  const crowds = (d, n = 3) => d.kinds.filter(([k, v]) => KIND[k] && v >= 100).slice(0, n).map(([k, v]) => `${KIND[k]} (${near(v)})`);
  const SOON = "The weather forecast is counted, so these can still change."; // days the forecast reaches
  const LATER = "It's too early for a weather forecast, so weather isn't counted yet.";
  const MISSING = "The forecast couldn't be loaded just now, so weather isn't counted.";
  const soon = (d) => d.key <= away(12); // the forecast reaches these days
  const wxNote = (list) => (list.every((d) => d.weather) ? SOON : list.some((d) => d.weather) ? "The weather is counted as far ahead as the forecast goes." : list.some(soon) ? MISSING : LATER);
  const unknown = (t, keys) => (isMonth(t) ? `${monthName(keys[0])}'s calendar isn't out yet. A new month comes out on the last Monday of the month.` : "That part of the calendar hasn't loaded yet. Please check your connection and try again.");

  // ---------------------------------------------------------------- what's on
  // From the listings' own notes: each event with its place, its days and about how many people attend. Guests before or
  // after a cruise, fans in town the day before and the like aren't events of their own.
  const NOT = /\b(guests?|fans|visitors?) (still )?(in town|staying|on the hotel|before|after)|attendees|family members|smaller (conventions|meetings)|smaller-meeting|\bgrouped\b|arriving|staying on|in town for|before and after/i;
  const PLACE = /center|superdome|theat|arena|hall|stadium|park|club|museum|house|ballroom|marriott|hilton|sheraton|hyatt|square|street|route|orpheum|fillmore/i;
  function eventsOn(F, keys, kind = "") {
    const by = new Map();
    for (const key of keys) {
      const d = F.day(key);
      if (!d.known) continue;
      for (const { ev, v } of d.items) {
        const k = ev.category || "Other";
        if (ev.listingType === "visitors" || (kind && k !== kind) || k === "Cruise Ships" || k === "Tours/Charters") continue;
        for (const a of F.acts(ev)) {
          const bits = `${a.name}${a.venue ? ` (${a.venue})` : ""}`, name = bits.split(" (")[0].split(" — ")[0].trim(), rest = [...bits.matchAll(/\(([^()]*)\)?/g)].map((m) => m[1].trim()).filter(Boolean);
          if (NOT.test(a.name) || a.n < (kind ? 500 : 1000) || !name) continue;
          const place = rest.filter((r) => /^[A-Z1-9]/.test(r) && PLACE.test(r) && !/;/.test(r)).pop() || "", unsure = rest.find((r) => /not yet|to be announced|tba/i.test(r));
          const about = rest.find((r) => r !== place && r !== unsure && r.length <= 90) || "", id = k === "Parades" ? `${name} ${about}` : name; // each day's Uptown parades are their own
          const e = by.get(id) || { name, place: place.replace(/^New Orleans (?=(Jazz Museum|Marriott))/i, ""), about, unsure: !!unsure, kind: k, days: [], n: 0, v: 0 };
          e.days.push(key); e.n = Math.max(e.n, a.n); e.v += v;
          by.set(id, e);
        }
      }
    }
    // The Pelicans' many home games are one line
    const list = [...by.values()], out = [];
    for (const e of list) {
      const m = e.name.match(/^(.+?) vs\.? (.+)$/), same = m ? list.filter((x) => x.name.startsWith(`${m[1]} vs`) && x.place === e.place) : [];
      if (same.length < 3) { out.push(e); continue; }
      if (same[0] === e) out.push({ ...e, name: `${m[1]} home games`, days: same.flatMap((x) => x.days), games: same.length });
    }
    return out.map((e) => ({ ...e, days: [...new Set(e.days)].sort() }));
  }
  function when(e) {
    const k = e.days, run = k.every((x, i) => !i || Math.round((parseDate(x) - parseDate(k[i - 1])) / 864e5) === 1);
    if (k.length === 1) return date(k[0]);
    if (run) return `${date(k[0])} to ${date(k[k.length - 1])}`;
    const parts = k.map((x, i) => (i && x.slice(0, 7) === k[i - 1].slice(0, 7) ? String(parseDate(x).getDate()) : short(x)));
    return k.length === 2 ? `${date(k[0])} and ${date(k[1])}` : join(parts);
  }
  const eventLine = (e) => `${e.name}${e.place ? ` (${e.place})` : e.about ? ` (${e.about})` : ""}: ${when(e)}, about ${(e.n >= 1000 ? Math.round(e.n / 100) * 100 : e.n).toLocaleString("en-US")} people${e.games ? " each" : ""}${e.unsure ? "; the day and time aren't set yet" : ""}`;
  // The ships that start or end a cruise that day, from the listing's title ("Cruise ships: Carnival Valor turnaround, …")
  function shipsOn(F, key) {
    const d = F.day(key);
    if (!d.known) return [];
    return d.items.filter(({ ev }) => ev.category === "Cruise Ships").flatMap(({ ev }) => String(ev.title || "").replace(/^cruise ships?:\s*/i, "").split(/\s\+\s/)[0].split(/,\s*/)).map((s) => s.replace(/\s*\([^)]*\)/g, "").replace(/\s*(turnaround|in port.*|calling|stop)$/i, "").trim()).filter((s) => s && !/guests/i.test(s));
  }
  const onNow = (F, key, n = 3) => eventsOn(F, [key]).sort((a, b) => b.n - a.n).slice(0, n).map((e) => `${e.name}${e.place ? ` (${e.place})` : ""}`);

  // The people at the market, not everybody at an event (Adam, 2026-12-30, 10:56 PM; assets/crowds.js says how)
  const fromWhere = (l, was) => `The biggest crowd${l.length > 1 ? "s" : ""} at the market ${was ? "likely came" : "should come"} from ${join(l)}.`;

  // ---------------------------------------------------------------- the answers
  // Each gets the figures (F: assets/redesign.js, figures) and its time, and gives plain sentences, which Claudia can read out
  const known = (F, t) => TIMES[t].days().map((k) => F.day(k)).filter((d) => d.known);
  const numbered = (list) => list.map((s, i) => `${i + 1}. ${s}`).join("\n");
  function ranked(F, t, form, slow) {
    const keys = TIMES[t].days(), was = TIMES[t].past, list = known(F, t).sort((a, b) => (slow ? a.visitors - b.visitors : b.visitors - a.visitors));
    if (!list.length) return unknown(t, keys);
    const L = [], most = slow ? "slowest" : "busiest", rest = t === "month" && keys[0].slice(8) !== "01" ? `The days left in ${monthName(keys[0])}` : "";
    if (form === "1" || list.length === 1) {
      const [a, b, c] = list, crowd = crowds(a), on = onNow(F, a.key);
      L.push(`${rest && list.length > 1 ? `Of the days left in ${monthName(keys[0])}: ` : ""}${date(a.key)}, with ${people(a.visitors)} at the market. That${was ? " was" : "'s"} ${against(a)}.`);
      if (!slow && crowd.length) L.push(`${fromWhere(crowd, was)}${on.length ? ` ${was ? "What was on" : "What's on"}: ${on.join("; ")}.` : ""}`);
      if (slow && !crowd.length) L.push(`There ${was ? "were" : "are"} no big events that day, so ${was ? "it was" : "it's"} mostly everyday visitors.`);
      if (b) L.push(`Next ${was ? "came" : c ? "come" : "comes"} ${date(b.key)} (${big(b.visitors)})${c ? ` and ${date(c.key)} (${big(c.visitors)})` : ""}.`);
    } else {
      const some = isMonth(t) ? list.slice(0, 5) : list;
      L.push(isMonth(t) ? `${some.length < 5 ? rest || `The ${most} days in ${monthName(keys[0])}` : `The five ${most} ${rest ? `of the days left in ${monthName(keys[0])}` : `days in ${monthName(keys[0])}`}`}:` : `From ${slow ? "slowest to busiest" : "busiest to slowest"}, ${dates(list.map((d) => d.key).sort())}:`);
      L.push(numbered(some.map((d) => `${date(d.key)}: ${people(d.visitors)}`)));
    }
    if (!was) L.push(wxNote(form === "1" ? list.slice(0, 1) : isMonth(t) ? list.slice(0, 5) : list));
    return L.join("\n");
  }
  function bestSales(F, t) {
    const keys = TIMES[t].days(), all = known(F, t);
    if (!all.length) return unknown(t, keys);
    const list = all.filter((d) => !d.off).sort((a, b) => b.index - a.index), rare = [...new Set(all.filter((d) => d.off).map((d) => `${DAY[d.wd]}s`))];
    if (!list.length) return "Every one of those days is one you rarely work, by your sales details.";
    const some = isMonth(t) ? list.slice(0, 5) : list, top = [...list].sort((a, b) => b.pct - a.pct)[0];
    const L = [isMonth(t) ? `Your best days in ${monthName(keys[0])}, most expected sales first:` : `From most expected sales to least, ${dates(list.map((d) => d.key).sort())}:`,
      numbered(some.map((d) => `${date(d.key)}: ${sales(d)}`)),
      "A slow Saturday can still beat a good Tuesday, so the order can differ from the percentages."];
    if (isMonth(t) && top && !some.includes(top) && top.pct >= 5) L.push(`The day furthest above its own average: ${date(top.key)}, ${sales(top)}.`);
    if (rare.length) L.push(`${join(rare)} ${rare.length === 1 ? "are" : "are both"} left out, because you rarely work them.`.replace("are both", rare.length === 2 ? "are both" : "are all"));
    L.push(F.own ? "It's worked out from your own sales details" + (F.reports ? ` and your ${F.reports} report${F.reports === 1 ? "" : "s"}.` : ".") : tapWords("This uses typical sales details. To use your own, tap YOUR DAYS, then Edit my sales details."));
    return L.join("\n");
  }
  function dayLook(F, key, lead) {
    const d = F.day(key);
    if (!d.known) return unknown("today", [key]);
    const c = crowds(d), on = onNow(F, key), L = [`${lead}: ${people(d.visitors)} at the market, ${against(d)}.`];
    L.push(c.length ? `${fromWhere(c)}${on.length ? ` What's on: ${on.join("; ")}.` : ""}` : "There are no big events, so it's mostly everyday visitors.");
    L.push(d.weather ? `Weather: ${d.weather.text}.` : soon(d) ? MISSING : LATER);
    L.push(`Your sales: ${sales(d)}.`);
    const day = holiday(key), also = [day ? `it's ${day}` : "", ...d.labels.map((l) => ALSO[l])].filter(Boolean);
    if (also.length) L.push(`Good to know: ${clauses(also)}.`);
    return L.join("\n");
  }
  const wet = (d) => (!d.weather ? "" : d.weather.wet >= 4 ? ", rainy" : d.weather.wet ? ", some rain" : ", dry");
  function look(F, t) {
    const keys = TIMES[t].days();
    if (keys.length === 1) return dayLook(F, keys[0], `${cap(TIMES[t].say)}, ${date(keys[0])}`);
    const list = known(F, t);
    if (!list.length) return unknown(t, keys);
    if (isMonth(t)) {
      const total = list.reduce((s, d) => s + d.visitors, 0), by = [...list].sort((a, b) => b.visitors - a.visitors), on = eventsOn(F, keys).sort((a, b) => b.n - a.n).slice(0, 4);
      return [`${monthName(keys[0])}: ${people(total)} in all, ${big(total / list.length)} a day.`, `The busiest days: ${join(by.slice(0, 3).map((d) => `${date(d.key)} (${big(d.visitors)})`))}. The slowest: ${date(by[by.length - 1].key)} (${big(by[by.length - 1].visitors)}).`,
        on.length ? `The biggest events:\n${on.map((e) => `• ${eventLine(e)}`).join("\n")}` : "", LATER].filter(Boolean).join("\n");
    }
    const best = [...list].sort((a, b) => b.index - a.index), work = best.filter((d) => !d.off), b = work[0] || best[0];
    const L = list.map((d) => `• ${date(d.key)}: ${people(d.visitors)}${wet(d)}. Your sales: ${sales(d)}.`);
    L.unshift(list.length === 2 ? `${DAY[b.wd]} looks better for sales.` : `Your best day for sales looks like ${date(b.key)}${work.length > 1 ? `, and the slowest ${date(work[work.length - 1].key)}` : ""}.`);
    L.push(wxNote(list));
    return L.join("\n");
  }
  const total = (list) => list.reduce((s, d) => s + d.visitors, 0);
  function versus(F, a, b, nameA, nameB, daily) { // two stretches of days, by visitors; daily: a day on average (months)
    const x = daily ? total(a) / a.length : total(a), y = daily ? total(b) / b.length : total(b), p = pctOf(Math.max(x, y), Math.min(x, y)), unit = daily ? " visitors a day" : " visitors";
    const [hi, lo, hv, lv] = x >= y ? [nameA, nameB, x, y] : [nameB, nameA, y, x];
    return p < 3 ? `About the same: ${big(x)}${unit} ${nameA}, and ${big(y)} ${nameB}.` : `${cap(hi)}: ${big(hv)}${unit}, against ${big(lv)} ${lo}. That's ${p}% more.`;
  }
  function compare(F, what) {
    if (what === "weekend") {
      const [a, b] = TIMES.weekend.days().map((k) => F.day(k));
      if (!a.known || !b.known) return unknown("weekend", []);
      const more = a.visitors >= b.visitors ? a : b, less = more === a ? b : a, better = a.index >= b.index ? a : b, p = pctOf(more.visitors, less.visitors);
      const L = [p < 3 ? `They look about the same: ${people(a.visitors)} each day.` : `${DAY[more.wd]}, by about ${p}%: ${people(more.visitors)}, against ${big(less.visitors)} on ${DAY[less.wd]}.`];
      L.push(`For your sales, ${better === more ? `${DAY[better.wd]} looks better too` : `it's the other way around: ${DAY[better.wd]} looks better`}. Saturday looks ${sales(a)}, and Sunday ${sales(b)}.`);
      const wa = a.weather, wb = b.weather;
      if (wa && wb && (wa.wet || wb.wet)) L.push(`Rain: Saturday, ${wa.wet ? wa.text : "none expected"}. Sunday, ${wb.wet ? wb.text : "none expected"}.`);
      L.push(wxNote([a, b]));
      return L.join("\n");
    }
    const [t1, t2] = { weekends: ["weekend", "next-weekend"], weeks: ["week", "next-week"], months: ["month", "next-month"] }[what];
    const all1 = what === "months" ? monthOf(0) : what === "weeks" ? span(-wdNow(), 6 - wdNow()) : TIMES[t1].days(), a = all1.map((k) => F.day(k)).filter((d) => d.known), b = known(F, t2);
    if (!a.length || !b.length) return unknown(t2, TIMES[t2].days());
    const top = [...b].sort((x, y) => y.visitors - x.visitors)[0], topA = [...a].sort((x, y) => y.visitors - x.visitors)[0];
    const L = [versus(F, a, b, TIMES[t1].say, TIMES[t2].say, what === "months")];
    L.push(`The busiest day ${TIMES[t1].say} is ${date(topA.key)} (${big(topA.visitors)}), and ${TIMES[t2].say} it's ${date(top.key)} (${big(top.visitors)}).`);
    L.push(wxNote(b));
    return L.join("\n");
  }
  function visitors(F, t) {
    if (t === "months") {
      const L = F.months.map(({ mk, days }) => { if (!days) return `• ${MONTHS_LONG[Number(mk.slice(5)) - 1]} ${mk.slice(0, 4)}: not out yet`; const v = total(days.map((k) => F.day(k)).filter((d) => d.known)); return `• ${MONTHS_LONG[Number(mk.slice(5)) - 1]} ${mk.slice(0, 4)}: ${big(v)} (${big(v / days.length)} a day)`; });
      const old = F.months.some(({ mk }) => mk <= "2026-10");
      return ["Estimated visitors to the market, month by month:", L.join("\n"), old ? "Locals and day-trippers have been counted since November 2026, so September and October read lower than they would now." : ""].filter(Boolean).join("\n");
    }
    const keys = TIMES[t].days(), list = known(F, t), was = TIMES[t].past;
    if (!list.length) return unknown(t, keys);
    if (keys.length === 1) { const d = list[0]; return `${cap(people(d.visitors))} ${was ? "" : TIMES[t].say}, ${date(d.key)}. That's ${against(d)}.${d.weather ? " The weather forecast is counted." : ""}`.replace(/ {2,}/g, " "); }
    const v = total(list), part = t === "month" && keys[0].slice(8) !== "01" || t === "week" && list.length < 7, L = [`${cap(people(v))} ${part ? `from today to ${date(keys[keys.length - 1])}` : `${was ? "" : "expected "}${TIMES[t].say}`}, or ${big(v / list.length)} a day.`];
    const by = [...list].sort((a, b) => b.visitors - a.visitors), prev = { "next-month": monthOf(0), "last-month": monthOf(-2), "next-week": span(-wdNow(), 6 - wdNow()), "next-weekend": TIMES.weekend.days() }[t], old = (prev || []).map((k) => F.day(k)).filter((d) => d.known);
    if (list.length > 2) L.push(`The busiest day ${was ? "was" : "looks like"} ${date(by[0].key)} (${big(by[0].visitors)}), and the slowest ${date(by[by.length - 1].key)} (${big(by[by.length - 1].visitors)}).`);
    else L.push(`${list.map((d) => `${date(d.key)}: ${big(d.visitors)}`).join(". ")}.`);
    if (old.length && !(t === "last-month" && prev[0].slice(0, 7) <= "2026-10")) { const p = pctOf(v / list.length, total(old) / old.length), name = { "next-month": monthName(prev[0]), "last-month": monthName(prev[0]), "next-week": "this week", "next-weekend": "this weekend" }[t]; L.push(Math.abs(p) < 3 ? `That's about the same a day as ${name}.` : `That's ${Math.abs(p)}% ${p > 0 ? "more" : "fewer"} a day than ${name}.`); }
    if (!was) L.push(wxNote(list));
    return L.join("\n");
  }
  const OF = { conventions: "Conventions", sports: "Sports", concerts: "Concerts", festivals: "Festivals", parades: "Parades", youth: "Youth Events" };
  const NONE = { "": "big events", conventions: "conventions", cruises: "cruise ships", sports: "big games", concerts: "big concerts and shows", festivals: "festivals", parades: "parades", youth: "youth events" };
  function events(F, t, form = "") {
    const keys = TIMES[t].days(), list = known(F, t), where = keys.length === 1 ? TIMES[t].say : isMonth(t) ? `in ${monthName(keys[0])}` : TIMES[t].say;
    if (!list.length) return unknown(t, keys);
    if (form === "cruises") {
      const days = keys.map((k) => ({ k, ships: shipsOn(F, k), v: (F.day(k).kinds || []).filter(([c]) => c === "Cruise Ships").reduce((s, [, v]) => s + v, 0) })).filter((x) => x.ships.length);
      if (!days.length) return `The calendar lists no cruise ships starting or ending a trip ${where}.`;
      if (isMonth(t)) { const by = [...days].sort((a, b) => b.v - a.v).slice(0, 6); return [`The days with the most cruise passengers at the market ${where}:`, numbered(by.map((x) => `${date(x.k)}: ${join(x.ships)} (${big(x.v)} visitors)`)), "Some of the guests are in town the day before and after, too."].join("\n"); }
      return [`Ships starting or ending a trip ${where}:`, days.map((x) => `• ${date(x.k)}: ${join(x.ships)} (${big(x.v)} visitors at the market)`).join("\n")].join("\n");
    }
    const all = eventsOn(F, keys, OF[form] || ""), inOrder = form === "parades" || form === "festivals" || (form && !isMonth(t));
    const some = [...all].sort((a, b) => b.n - a.n).slice(0, /parades|festivals/.test(form) ? 14 : form ? 8 : 6).sort((a, b) => (inOrder ? (a.days[0] < b.days[0] ? -1 : 1) : b.n - a.n));
    const small = form === "conventions" ? smaller(F, keys) : "";
    if (!some.length) return small ? `No large ones ${where}. ${small}` : `The calendar lists no ${NONE[form]} ${where}.${form === "concerts" ? " Small shows aren't listed." : ""}`;
    const L = [`${form === "parades" ? `Parades ${where}` : form === "conventions" ? `The larger conventions ${where}` : form ? `${cap(NONE[form])} ${where}` : `The biggest events ${where}`}${some.length < 2 ? "" : inOrder ? ", in order" : ", biggest first"}:`, some.map((e) => `• ${eventLine(e)}`).join("\n")];
    if (small) L.push(small);
    if (all.length > some.length) L.push(`There ${all.length - some.length === 1 ? "is 1 more" : `are ${all.length - some.length} more`} on the calendar.`);
    if (form === "parades") L.push("Don't park along a parade's route from two hours before it starts.");
    L.push(tapWords(`Those are the people attending. Tap any day to see how many are expected at the market${form === "parades" ? ", and a map of the parade's route" : ""}.`));
    return L.join("\n");
  }
  function smaller(F, keys) { // "+ 6 smaller meetings", day by day
    const n = keys.map((k) => { const d = F.day(k), m = d.known && d.items.filter(({ ev }) => ev.category === "Conventions").map(({ ev }) => String(ev.title || "").match(/(\d+) smaller meeting/)).find(Boolean); return m ? Number(m[1]) : 0; }).filter(Boolean);
    if (!n.length) return "";
    const lo = Math.min(...n), hi = Math.max(...n);
    return `Smaller meetings: ${lo === hi ? lo : `${lo} to ${hi}`} a day${n.length < keys.length ? `, on ${n.length} of the ${keys.length} days` : ""}.`;
  }
  function rain(F, t) {
    const list = known(F, t).filter((d) => d.weather);
    if (!list.length) return "There's no forecast for those days yet. It reaches about two weeks ahead.";
    const wetOnes = list.filter((d) => d.weather.wet), dry = list.filter((d) => !d.weather.wet), L = [];
    if (!wetOnes.length) L.push(`No rain is expected in market hours ${TIMES[t].say}, ${dates(list.map((d) => d.key))}.`);
    else {
      L.push(`${wetOnes.length === 1 ? "One day has" : `${cap(["", "", "two", "three", "four", "five", "six", "seven"][wetOnes.length])} days have`} rain in the forecast during market hours:`, wetOnes.map((d) => `• ${date(d.key)}: ${d.weather.text}`).join("\n"));
      if (dry.length) L.push(`${join(dry.map((d) => DAY[d.wd]))} ${dry.length === 1 ? "looks" : "look"} dry.`);
    }
    L.push("Market hours are 10 AM to 5 PM. Forecasts more than a few days out change often.");
    return L.join("\n");
  }
  function weather(F, t) {
    const list = known(F, t).filter((d) => d.weather);
    if (!list.length) return "There's no forecast for that yet. It reaches about two weeks ahead.";
    const L = list.map((d) => `${list.length > 1 ? "• " : ""}${date(d.key)}: ${d.weather.text}.`);
    const moved = list.map((d) => ({ d, p: d.dry ? pctOf(d.visitors, d.dry) : 0 })).filter((x) => Math.abs(x.p) >= 3);
    if (moved.length) L.push(`That's likely to bring ${join(moved.map(({ d, p }) => `${Math.abs(p)}% ${p > 0 ? "more" : "fewer"} visitors${list.length > 1 ? ` on ${DAY[d.wd]}` : ""}`))} than ${monthName(list[0].key)}'s usual weather.`);
    L.push("The app counts 10 AM to 5 PM as market hours.");
    return L.join("\n");
  }

  // ---------------------------------------------------------------- how the app works: fixed answers
  const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const HOW = {
    crowds: ["How are the crowd numbers worked out?", "They're estimates of how many people will walk through the Farmers and Flea Market sheds between 10 AM and 5 PM.\nEach event counts by how many people attend, when it's on, and how far it is from the market. Everyday visitors come from how full the downtown hotels are and the time of year. For the next two weeks, the weather forecast counts too.\nTap any day to see each crowd and how it was worked out."],
    sales: ["How are my estimated sales worked out?", "Each day is compared with your own average for that weekday in that month. So +16% on a Saturday means 16% above your average Saturday.\nFour things go into it: the size of the crowd, how well that crowd fits your customers, the weather, and your own reports. The more you report, the more your reports count: about 10% after 5 reports, 25% after 20, and half after 60.\nTap any day on the Estimated Sales calendar to see each part. These are estimates, not promises."],
    accurate: ["How accurate are the estimates?", "They're careful estimates, not promises. Nobody publishes a daily count of the market's visitors, so there's no exact number to check them against.\nThey're built from published attendance, hotel and cruise figures, the weather, and what vendors report. A big crowd doesn't always mean big sales.\nYour own estimates get better with every day you report."],
    private: ["What does the app keep about me?", "No names, accounts, cookies, ads or tracking. The app gives your device a random ID and keeps your reports and sales details on it.\nA copy goes, without your name, to a private sheet kept by the vendor who makes the app. If you ask your own question, the question and its answer are kept there too.\nThe weather and the traffic are looked up for the market and the city, never for where you are."],
    safe: ["Is the app safe to use?", "Yes. It's a web page, so there's nothing to download from an app store, no updates to install and no notifications.\nIt loads no code from other sites, with one exception: the live traffic map is Waze's own page. It's on the Traffic & Weather page only, in a closed frame that can't see or change anything in the app. It has no ads, but Waze counts its visitors, and Google may leave a cookie there, to tell people from robots.\nNothing in an event, a weather report or another vendor's report can run on your device, because it's all shown as plain text. The app is checked for security problems every week.\nIt's still wise to keep your phone or computer updated."],
    reports: ["Why should I report my days?", "Your reports teach the app which days really sell for you, so your own estimates get better.\nAfter about 10 reports, YOUR DAYS shows what your good days have in common. Once at least 3 vendors report the same day, everyone can see how that day went, with no names.\nIt takes one tap, and the app never asks for dollar amounts."],
    offline: ["Does the app work without a signal?", "Yes, once you've opened it with a signal. The calendars, the last weather forecast and these FAQ's stay on your device, and a report you make is sent when the signal comes back.\nYou do need a signal for live traffic, the radar, the music and your own questions."],
    install: ["How do I put the app on my home screen?", "Tap GET THE APP and follow the steps for your phone, tablet or computer. It's free, it takes a few seconds, and nothing comes from an app store."
      // To iPhone users, the reasons always include this one (Adam, 2026-12-30)
      + (IPHONE ? "\nIt also keeps your reports and settings saved. In the browser, iPhones can erase them after about a week without a visit." : "")],
    // The new parts of January 2027 (Adam, 2026-12-30: "Yes to the new FAQ's")
    claudia: ["Who is Claudia?", "She's an AI pop-star character by anabology, who lets anyone use her for free. In this app, she reads things aloud.\nTap her on the calendar, then tap a day to hear about its crowds. Tap her again to ask a question. She also reads the FAQ's, your answers, and the traffic and weather.\nTap the speaker on her picture to mute her. She stays muted, on your next visit too, until you tap it again or ask to hear something.\nHer voice is made on your own device, so nothing you hear is sent anywhere."],
    traffic: ["Where can I see traffic, the radar and street cleaning?", "Tap the little moving street on the calendar. It opens Traffic & Weather: the weather hour by hour, a forecast for each of the next 13 days, the radar with its forecast for the next 6 or 24 hours, crashes and closed streets, a live traffic map, the next parades with maps of their routes, and street cleaning near the market."],
    music: ["What does the music note do?", "It plays WWOZ 90.7 FM, New Orleans' community radio, live. Tap it to turn the music on, and tap it again to turn it off.\nThe music goes quiet while Claudia speaks, and it stops when you leave the app. It uses about 1 MB of data a minute."],
    updates: ["How often is the calendar updated?", "The events are updated twice a month: on the Monday closest to the 15th, and on the last Monday, when a new month comes out.\nThe weather is refreshed whenever you open the app."],
    colors: ["What do the colors on the calendar mean?", "On the Event Calendar, each badge is a kind of crowd, and its number is about how many of those people will come through the market. The darker a day, the bigger its crowd. The Categories key shows which color is which.\nOn Estimated Sales, green days look better than your average and red days look slower."],
    free: ["Does the app cost anything?", "No. It's free for French Market vendors, with no ads. A fellow vendor makes it."],
  };

  // ---------------------------------------------------------------- the questions
  const AHEAD = ["week", "next-week", "month", "next-month"], BACK = ["last-week", "last-month"];
  const be = (most) => (t, f) => (TIMES[t].past ? (f === "1" ? `When was the ${most} day ${TIMES[t].say}?` : `What were the ${most} days ${TIMES[t].say}?`) : f === "1" ? `When will the ${most} day be ${TIMES[t].say}?` : `What will the ${most} days be ${TIMES[t].say}?`);
  const ASKS = { "": (s) => `What are the biggest events ${s}?`, conventions: (s) => `Which conventions are in town ${s}?`, cruises: (s) => (/^to/.test(s) ? `Which cruise ships are in town ${s}?` : `Which days have cruise ships ${s}?`), sports: (s) => `What are the big games ${s}?`, concerts: (s) => `What are the big concerts and shows ${s}?`, festivals: (s) => `Which festivals are ${s}?`, parades: (s) => `When are the parades ${s}?`, youth: (s) => `Which youth events are ${s}?` };
  const KINDS = {
    busiest: { times: [...AHEAD, ...BACK], forms: ["1", "all"], ask: be("busiest"), answer: (F, t, f) => ranked(F, t, f, false) },
    slowest: { times: [...AHEAD, ...BACK], forms: ["1", "all"], ask: be("slowest"), answer: (F, t, f) => ranked(F, t, f, true) },
    sales: { times: AHEAD, ask: (t) => `What will my best days for sales be ${TIMES[t].say}?`, answer: bestSales },
    look: { times: ["today", "tomorrow", "weekend", "next-weekend", "week", "next-week", "next-month"], ask: (t) => `How does ${TIMES[t].say} look?`, answer: look },
    compare: { times: ["weekend", "weekends", "weeks", "months"], ask: (t) => ({ weekend: "Will Saturday or Sunday be busier this weekend?", weekends: "Will this weekend or next weekend be busier?", weeks: "Will next week be busier than this week?", months: "Will next month be busier than this month?" })[t], answer: compare },
    visitors: { times: ["months", "today", "tomorrow", "weekend", "next-weekend", ...AHEAD, "last-weekend", ...BACK], ask: (t) => (t === "months" ? "How many visitors does each month bring?" : TIMES[t].past ? `How many visitors did ${TIMES[t].say} bring?` : `How many visitors are expected ${TIMES[t].say}?`), answer: visitors },
    events: { times: ["today", "tomorrow", "weekend", "next-weekend", ...AHEAD], forms: ["", "conventions", "cruises", "sports", "concerts", "festivals", "parades", "youth"], ask: (t, f = "") => ASKS[f](TIMES[t].say), answer: events },
    rain: { times: ["week", "next-week"], ask: (t) => `Which days might be rainy ${TIMES[t].say}?`, answer: rain },
    weather: { times: ["today", "tomorrow", "weekend", "next-weekend"], ask: (t) => `What will the weather be like ${TIMES[t].say}?`, answer: weather },
    how: { times: Object.keys(HOW), ask: (t) => HOW[t][0], answer: (F, t) => tapWords(HOW[t][1]) },
  };
  // What a new list starts with, in the order I'd expect; each gets a small head start, which real counts soon outgrow
  const START = ["busiest:next-week:all", "busiest:next-month:1", "sales:next-week", "look:weekend", "look:tomorrow", "rain:week", "events:next-month", "compare:weekend", "visitors:months", "how:crowds", "how:sales", "how:accurate", "how:claudia", "how:traffic", "how:reports", "how:private", "how:safe", "how:offline", "how:install", "how:music", "how:updates", "how:colors", "how:free"];

  function read(code) {
    const [kind, t, f = ""] = String(code || "").split(":"), K = Object.prototype.hasOwnProperty.call(KINDS, kind) ? KINDS[kind] : null;
    if (!K || !K.times.includes(t) || !(K.forms ? K.forms.includes(f) : f === "")) return null;
    return { kind, t, f, K };
  }
  const knows = (code) => { const r = read(code); return !!r && code === [r.kind, r.t, r.f].filter(Boolean).join(":"); };
  const question = (code) => { const r = read(code); return r ? r.K.ask(r.t, r.f) : ""; };
  // Not every question makes sense every day: on a Sunday, most of "this weekend" is over
  function fits(code) {
    const { kind, t } = read(code), w = wdNow();
    if ((t === "weekend" || (kind === "compare" && t === "weekends")) && w === 0) return false;
    if (t === "week" && w >= 5) return false;
    if (t === "month" && monthOf(0).filter((k) => k >= today()).length < 3) return false;
    if (code === "how:install") return !(typeof AppMode !== "undefined" && AppMode.hasApp && AppMode.hasApp());
    return true;
  }
  async function answer(code) {
    const r = read(code);
    if (!r) return "";
    if (r.kind !== "how") await Redesign.figuresReady();
    return r.K.answer(r.kind === "how" ? null : Redesign.figures(), r.t, r.f);
  }

  // ---------------------------------------------------------------- the order: most asked first
  const kept = () => { try { const o = JSON.parse(localStorage.getItem(KEEP)); return o && typeof o === "object" ? o : {}; } catch { return {}; } };
  const keep = (o) => { try { localStorage.setItem(KEEP, JSON.stringify({ ...kept(), ...o })); } catch { /* storage blocked */ } };
  function list() {
    const { asked = null, mine = {}, hide = [] } = kept(), n = {};
    for (const [k, v] of Object.entries(asked || mine)) if (knows(k) && Number(v) > 0) n[k] = Number(v);
    const score = (k) => (n[k] || 0) + (START.includes(k) ? 3 * (1 - START.indexOf(k) / START.length) : 0);
    return [...new Set([...START, ...Object.keys(n)])].filter((k) => knows(k) && fits(k) && !hide.includes(k)).sort((a, b) => score(b) - score(a));
  }
  // Asked here, by a tap or typed: once a day for each phone. Only the code goes to the script, with no ID
  function count(code) {
    const k = kept(), mine = { ...(k.mine || {}) }, days = Object.fromEntries(Object.entries(k.days || {}).filter(([, d]) => d === today()));
    if (days[code]) return;
    mine[code] = (mine[code] || 0) + 1;
    days[code] = today();
    keep({ mine, days, ...(k.asked ? { asked: { ...k.asked, [code]: (k.asked[code] || 0) + 1 } } : {}) });
    Redesign.codes({ action: "asked", code, question: question(code) }).catch(() => {});
  }
  // Everybody's counts, asked for when the window opens, at most every ten minutes; the list shows them the next time it's drawn
  function refresh() {
    if (Date.now() - (kept().at || 0) < 6e5) return;
    Redesign.codes({ action: "faq" }).then((r) => {
      if (!r || !r.ok || !r.asked || typeof r.asked !== "object") return keep({ at: Date.now() });
      keep({ at: Date.now(), asked: Object.fromEntries(Object.entries(r.asked).filter(([k, v]) => knows(k) && Number(v) > 0).slice(0, 200)), hide: (Array.isArray(r.hide) ? r.hide : []).filter(knows) });
    }).catch(() => {});
  }

  // ---------------------------------------------------------------- a typed question that is one of these
  // Every word has to be accounted for: its time, what it asks, and small words. Anything left over ("for jewelry", "why",
  // a date) means it isn't quite one of these, and it goes on to the script.
  const NUM = "(?:\\d{1,2}|two|three|four|five|six|seven|ten|top)";
  const SMALL = new Set("a an the of at in on for to is are was were be been being will would could should can do does did it its it's that that's there there's this and or i i'm we my me our us you your so please tell show give list say know want like if any all what what's which when when's who how who's how's whats hows many much most more expected expect expecting estimated estimate going gonna likely probably supposed day days date dates market markets french sheds shed farmers flea vendor vendors claudia hi hello hey ok okay thanks thank just also right now one ones coming upcoming think get have has had".split(" "));
  function timeIn(t) {
    const found = [], m = parseDate(today()).getMonth(), will = /\b(will|going to|gonna|expected|coming|upcoming)\b/.test(t);
    const take = (re, name) => { t = t.replace(re, () => { found.push(name); return " "; }); };
    take(new RegExp(`\\b(?:${MONTHS_LONG.concat(MONTHS_SHORT).join("|").toLowerCase()}) \\d{1,2}(?:st|nd|rd|th)?\\b(?! ?days)`, "g"), "?"); // a date
    take(/\b(?:the )?weekend after (?:next|this(?: one)?)\b/g, "?"); take(/\b(?:the )?week after (?:next|this(?: one)?)\b/g, "?"); take(/\b(?:the )?month after (?:next|this(?: one)?)\b/g, "?"); take(/\bday after tomorrow\b|\bday before yesterday\b|\byesterday\b/g, "?");
    take(/\bnext weekend(?:'s)?\b/g, "next-weekend"); take(/\b(?:last|past|previous) weekend(?:'s)?\b/g, "last-weekend"); take(/\b(?:this |the )?(?:coming |upcoming )?weekend(?:'s)?\b/g, "weekend");
    take(/\b(?:next|coming|upcoming|following) week(?:'s)?\b/g, "next-week"); take(/\b(?:last|past|previous) week(?:'s)?\b/g, "last-week"); take(/\b(?:the )?rest of (?:the|this) week\b|\b(?:this|the|current) week(?:'s)?\b/g, "week");
    take(/\b(?:next|coming|upcoming|following) month(?:'s)?\b/g, "next-month"); take(/\b(?:last|past|previous) month(?:'s)?\b/g, "last-month"); take(/\b(?:the )?rest of (?:the|this) month\b|\b(?:this|the|current) month(?:'s)?\b/g, "month");
    take(/\btomorrow(?:'s)?\b/g, "tomorrow"); take(/\b(?:today|tonight)(?:'s)?\b/g, "today");
    MONTHS_LONG.forEach((name, i) => take(new RegExp(name === "May" ? "\\b(?:in|during|for|of) may\\b" : `\\b(?:${name.toLowerCase()}|${MONTHS_SHORT[i].toLowerCase()})(?:'s)?(?: 20\\d\\d)?\\b`, "g"), i === (m + 1) % 12 ? "next-month" : i === m ? (will || !/\b(was|were|did)\b/.test(t) ? "month" : "?") : i === (m + 11) % 12 && !will ? "last-month" : "?"));
    return { t, times: [...new Set(found)] };
  }
  function match(q) {
    const said = ` ${String(q || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\bweek end\b/g, "weekend").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim()} `;
    if (said.length < 6) return null;
    let { t, times } = timeIn(said), code = null;
    if (times.includes("?")) return null;
    const one = times.length === 1 ? times[0] : null, has = (re) => { if (!re.test(t)) return false; t = t.replace(re, " "); return true; };
    const many = new RegExp(`\\b${NUM} (?:busiest|slowest|quietest|biggest|best) days\\b|\\bdays\\b`).test(t);
    const use = (kind, time, form = "") => { const c = [kind, time, form].filter(Boolean).join(":"); code = time && knows(c) && !(kind === "how" && times.length) ? c : null; return true; };
    const tidy = () => { t = t.replace(new RegExp(`\\b${NUM}\\b(?= (?:busiest|slowest|quietest|biggest|best|big|days|events|games|concerts)\\b)`, "g"), " ").replace(/\btop (?=busiest|slowest|quietest|best|days)/, " ").replace(/ +/g, " "); };
    const yesNo = /^ (?:do|does|did|is|are|am|can|could|should|would|have|has|will i|how (?:do|can|should|could|would|to)) /.test(said); // "Do I get the most people this month?" and "How do I get the most sales?" aren't asking for a day
    const all = [
      () => /\b(saturday|sat)\b.*\b(sunday|sun)\b|\b(sunday|sun)\b.*\b(saturday|sat)\b/.test(t) && /\b(busier|busiest|better|best|or|versus|vs)\b/.test(t) && (!times.length || one === "weekend") && has(/\b(saturday|sat)\b/g) && has(/\b(sunday|sun)\b/g) && (has(/\b(busier|busiest|better|best|busy|bigger|crowds?|traffic|foot|versus|vs|work|visitors|people)\b/g) || true) && use("compare", "weekend"),
      () => times.length === 2 && has(/\b(busier|better|bigger|busiest|more|higher)\b/g) && (has(/\b(busy|than|versus|vs|compared?|crowds?|traffic|foot|visitors|people)\b/g) || true) && use("compare", times.every((x) => /weekend/.test(x)) ? "weekends" : times.every((x) => /week$/.test(x)) ? "weeks" : times.every(isMonth) ? "months" : "") ,
      () => !times.length && /\b(each|every|all|per|by|monthly)\b/.test(t) && /\b(months?|monthly)\b/.test(t) && has(/\b(visitors?|people|foot|traffic|totals?|crowds?|customers|shoppers)\b/g) && has(/\b(each|every|per|by|monthly|months?|year|numbers?|calendar|bring|brings|come|came|gets?|compare|visit)\b/g) && use("visitors", "months"),
      () => has(/\bhow (?:do|can) (?:i|we) (?:put|add|get|install|save|download) (?:this|the|your)? ?(?:app|calendar|it|icon)(?: icon)?(?: (?:on|to|onto) (?:my|the) (?:home ?screen|phone|home screen|iphone|android|tablet|computer))?/g) && use("how", "install"),
      () => has(/\b(?:is|are) (?:this|the|your)? ?(?:app|calendar|site|website|page|it) (?:safe|secure)(?: to use)?\b/g) && use("how", "safe"),
      () => has(/\bhow (?:accurate|reliable|exact) (?:is|are)\b/g) && (has(/\b(?:app|calendar|estimates?|numbers|figures|predictions?|sales|they|these|crowds?|visitors?)\b/g) || true) && use("how", "accurate"),
      () => /^ how (?:is|are|do you|does (?:it|this|the app|this app|the calendar|this calendar)) /.test(said) && has(/\b(?:worked out|work out|calculated?|figured?(?: out)?|estimated?|determined?|computed?|predict(?:ed)?|counted|count|come up with|get)\b/g) && has(/\b(?:crowds?|visitors?|foot traffic|traffic|sales|numbers|attendance)\b/g) && (has(/\b(?:numbers?|sizes?|figures?|estimates?|predictions?|percentages?|app|calendar|estimated|crowds?|visitors?)\b/g) || true) && use("how", /\bsales\b/.test(said) ? "sales" : "crowds"),
      () => has(/\b(?:does|do|is) (?:this|the|it|your)? ?(?:app|calendar)? ?(?:cost|charge)(?: (?:anything|money|me|us))*\b|\b(?:is|are) (?:this|the|it|your)? ?(?:app|calendar)? ?free\b/g) && use("how", "free"),
      () => has(/\b(?:does|do|will|can) (?:this|the|it|your|i)? ?(?:app|calendar)? ?(?:use|work)(?: (?:this|the|it)(?: app| calendar)?)? (?:offline|without (?:a |an |any )?(?:signal|internet|wifi|service|connection|data)(?: connection| signal)?)\b/g) && use("how", "offline"),
      () => has(/\bhow often (?:is|are|do|does) (?:this|the|it|you|your)? ?(?:app|calendar|events?|calendars)? ?(?:updated|update|refreshed|refresh|changed?)(?: (?:the|this)? ?(?:app|calendar|events))?\b/g) && use("how", "updates"),
      () => has(/\bwhat (?:do|does|are) (?:the|these|those)? ?(?:different )?colou?rs?(?: on the calendar)?(?: mean| for| stand)*\b/g) && has(/\s|$/) && (has(/\b(calendar|days|badges|mean|for)\b/g) || true) && use("how", "colors"),
      () => has(/\bwhy (?:should|do|would) (?:i|we) (?:have to |need to )?(?:report|rate|submit|answer|share|enter)(?: (?:my|our|the))? ?(?:days?|sales|reports?|numbers|questions?|business)?\b/g) && use("how", "reports"),
      () => has(/\bwhat (?:data|information|info|personal information|does (?:this|the|it)(?: app)?|do you|is)? ?(?:does (?:this|the) app|do you|is|does it)? ?(?:keep|collect|store|save|track|know|kept|collected|stored|saved)\b/g) && has(/\b(about me|on me|about us|about my business|from me)\b/g) && use("how", "private"),
      () => has(/\b(?:who|what) (?:is|are) claudia\b|\b(?:who's|whos|what's|whats) claudia\b/g) && use("how", "claudia"),
      () => has(/\bmusic (?:note|icon|button|symbol)\b|\b(?:play|start|stop|mute|hear) (?:the |this |some )?(?:music|radio|wwoz)\b|\bturn (?:the )?(?:music|radio) (?:on|off)\b|\bturn (?:on|off) (?:the )?(?:music|radio)\b/g) && use("how", "music"),
      () => /\bwhere\b|\bis there\b|\bhow (?:do|can) (?:i|we) (?:see|find|check|open)\b/.test(t) && !/\bfoot\b/.test(t) && has(/\b(?:live )?traffic(?: map)?\b|\b(?:weather |rain )?radar(?: map)?\b|\bstreet (?:cleaning|sweeping)\b|\b(?:street|road) closures\b|\bclosed (?:streets|roads)\b/g) && (has(/\b(?:where|see|find|check|look|open|live|map|maps|page)\b/g) || true) && use("how", "traffic"),
      () => one && /^(week|next-week)$/.test(one) && has(/\b(rain|rains|raining|rainy|wet|showers)\b/g) && (has(/\b(might|may|have|chance|forecast)\b/g) || true) && use("rain", one),
      () => one && has(/\b(rain|raining|rainy|weather|forecast|storms?)\b/g) && (has(/\b(might|may|look|looks|chance)\b/g) || true) && use(/^(week|next-week)$/.test(one) ? "rain" : "weather", one),
      () => one && !yesNo && has(/\b(?:sales|sell|selling|sold|money|revenue|income|gross|earn|business|make|made)\b/g) && has(new RegExp(`\\b(?:${NUM} )?(?:best|highest|biggest|top|strongest|greatest|busiest|most)\\b`, "g")) && (has(/\b(daily|total|bring|brings|good)\b/g) || true) && use("sales", one),
      () => one && has(/\b(?:best|better|good) days? to (?:work|sell|set up|come|open|vend)\b|\bwhich days? (?:should|do) (?:i|we) (?:work|sell|set up|come)\b/g) && use("sales", one),
      () => one && has(/\bhow many (?:visitors|people|customers|shoppers|tourists)\b|\bhow much (?:foot )?traffic\b/g) && (has(/\b(visit|visiting|visited|come|walk|through|by|bring|brought|came|total|here|foot|traffic|get|see|be)\b/g) || true) && use("visitors", one),
      () => one && !yesNo && has(new RegExp(`\\b(?:${NUM} )?(?:busiest|most crowded)\\b|\\b(?:highest|most|biggest|largest|heaviest|best) (?:foot traffic|traffic|crowds?|people|visitors|number of (?:people|visitors))\\b`, "g")) && (has(/\b(foot|traffic|crowds?|visitors|people|time|times|total|by|with)\b/g) || true) && use("busiest", one, many ? "all" : "1"),
      () => one && !yesNo && has(new RegExp(`\\b(?:${NUM} )?(?:slowest|quietest|least busy|least crowded|deadest)\\b|\\b(?:lowest|least|fewest|smallest) (?:foot traffic|traffic|crowds?|people|visitors)\\b`, "g")) && (has(/\b(foot|traffic|crowds?|visitors|people|time|times|with)\b/g) || true) && use("slowest", one, many ? "all" : "1"),
      () => { const f = [["conventions", /\b(conventions?|conferences?|trade shows?|meetings)\b/g], ["cruises", /\b(cruise|cruises|ships?|cruise ships?|cruise passengers)\b/g], ["parades", /\bparades?\b/g], ["festivals", /\b(festivals?|fests?)\b/g], ["concerts", /\b(concerts?|shows?|music)\b/g], ["sports", /\b(games?|sports?|saints|pelicans|football|basketball)\b/g], ["youth", /\b(youth|field trips?|tournaments?)\b/g]].filter(([, re]) => { re.lastIndex = 0; return re.test(t); });
        if (!one || f.length !== 1 || /\b(saints|pelicans|music|field trips?|football|basketball)\b/.test(t)) return false; f[0][1].lastIndex = 0; t = t.replace(f[0][1], " "); has(/\b(big|biggest|major|large|largest|events?|town|city|port|scheduled|happening|here|going|times?|playing|new orleans|home|downtown|ones)\b/g); return use("events", one, f[0][0]); },
      () => one && has(/\b(?:events?|going on|happening|activities)\b/g) && (has(/\b(big|biggest|major|large|largest|main|town|city|downtown|new orleans|scheduled|top|special|planned|happening)\b/g) || true) && use("events", one),
      () => one && (has(/\b(?:look|looks|looking|shape|shaping)\b/g) || has(/\b(?:busy|slow|good|crowded)\b/g)) && (has(/\b(busy|slow|good|crowded|up|be|summary|overall)\b/g) || true) && use("look", one),
      () => one && has(/\bwhat (?:can|should) (?:i|we) expect\b|\bhow about\b|\bhow (?:is|will|'s)\b/g) && use("look", one),
    ];
    const start = t;
    for (const tryIt of all) {
      t = start; code = null;
      tidy();
      if (tryIt() && code && t.split(" ").every((w) => !w || SMALL.has(w))) return fits(code) || !/weekend|week$|month$/.test(code) ? code : null;
    }
    return null;
  }

  // The plain words assets/guide.js shares, for what Claudia reads out
  const count1 = (n) => (n < 100 ? "fewer than a hundred" : (Math.round(n / 100) * 100).toLocaleString("en-US"));
  return { list, question, answer, match, knows, count, refresh, holiday, eventsOn, shipsOn, KIND, ALSO, clauses, count1, _all: () => Object.entries(KINDS).flatMap(([k, K]) => K.times.flatMap((t) => (K.forms || [""]).map((f) => [k, t, f].filter(Boolean).join(":")))), _fits: fits, _times: TIMES };
})();
