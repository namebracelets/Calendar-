// What Claudia says about the crowds on a day: a sentence for every kind there can be, filled in from the calendar's own
// figures and its "Who's coming" notes. No AI is used, so it costs nothing, and a new month's events need nothing added here.
// (Adam, 2026-12-29, 8:32 AM: "I would like her to mention any crowd you have identified as particularly good for any specific
// vendor (like if their days indicate that a type of event or demographic is good for them), or that they have identified as
// particularly good for them ... Any metrics for which the vendor does not have any personal entries ... we should use the
// defaults I provided.  I think cruise ships and tour groups should also always get a mention if the expected market impact is
// over 50 people.  Other than that, I would like her to mention any group with expected foot traffic over 100." And for the
// details: "each group's numbers should be repeated along with a spoken description of the crowd (abbreviated if some of the info
// might not be "headline" numbers)". 8:34 AM: "a sentence-structure template for any possible event or crowd".)
//  - A listing's "Who's coming" holds one entry per group: "Name: who they are; more. About N expected through the market today."
//    list() takes them apart; short() names a group with its number for the summary; long() describes it for the details.
//  - The numbers are the calendar's, with the day's weather, as on its cards.
const Crowds = (() => {
  const LIMIT = 100, LIMIT_TRIPS = 50; // more than this many people through the market: everyone / cruise ships and tour groups
  const GOOD = 50; // a crowd that suits the vendor gets its mention from this many people on

  const int = (s) => Number(String(s).replace(/,/g, ""));
  // The way somebody would say it: 72 → 70, 225 → 225, 684 → 680, 4,436 → 4,400
  const say = (n) => (n < 10 || (n < 1000 && n % 5 === 0) ? Math.round(n) : n < 200 ? Math.round(n / 5) * 5 : n < 1000 ? Math.round(n / 10) * 10 : Math.round(n / 100) * 100).toLocaleString("en-US");
  const about = (n) => `about ${say(n)}`;
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const join = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")}${l.length > 2 || l[0].includes(",") ? "," : ""} and ${l[l.length - 1]}`);
  // Everything in brackets goes, and brackets within them
  const bare = (s) => { let t = String(s || "").replace(/\bU\.S\./g, "United States"), u; while ((u = t.replace(/\s*\([^()]*\)/g, "")) !== t) t = u; return t.replace(/\s+/g, " ").replace(/\s+([,.;:])/g, "$1").trim(); };

  // ---------------------------------------------------------------- taking a day's listings apart
  // The acts, games and meetings a listing's notes name: "The Notebook (Broadway tour; matinee) (Saenger Theatre): about 2,200 …"
  function acts(ev) {
    const out = [];
    for (const seg of String(ev.notes || "").split("•").slice(1)) {
      const m = seg.trim().match(/^(.*?):\s*about ([\d,]+)/);
      if (!m) continue;
      let name = m[1].replace(/\s+—\s+.*$/, "").trim(), venue = (m[1].match(/\s+—\s+(.*)$/) || [])[1] || "";
      for (let k = 0; k < 4 && name.endsWith(")"); k++) { // brackets at its end, the last ones first
        let depth = 0, i = name.length - 1;
        for (; i >= 0; i--) { if (name[i] === ")") depth++; else if (name[i] === "(") { depth--; if (!depth) break; } }
        if (i <= 0) break;
        if (!k && !venue) venue = name.slice(i + 1, -1);
        name = name.slice(0, i).trim();
      }
      out.push({ name, venue: bare(venue), head: m[1], n: int(m[2]), rest: seg.trim().slice(m[0].length) });
    }
    return out;
  }
  function kindOf(ev, name) {
    const c = ev.category || "";
    if (ev.listingType === "visitors" || /^free-range/i.test(ev.title || "")) return /^locals/i.test(ev.title || "") ? "locals" : /holiday/i.test(ev.title || "") ? "holiday" : "everyday";
    if (/cruise/i.test(c)) return "ship";
    if (/tour/i.test(c)) return "tour";
    if (c === "Conventions") return /^family members/i.test(name) ? "family" : /^(?:smaller|corporate) meetings?/i.test(name) ? "meetings" : "convention";
    if (/^school field trips/i.test(name)) return "school";
    return { Concerts: "show", Sports: "sport", "Youth Events": "youth", Parades: "parade", Festivals: "festival" }[c] || "other";
  }
  const COUNT = /\s*About ([\d,]+) (?:of (?:its people|them) )?(?:expected through the market|through the sheds) today\.?\s*$/;
  // d: a day of Redesign.figures(). Every group on it, the listings in the order the day's window shows them
  function list(d) {
    const out = [];
    for (const { ev, v, n } of [...(d.items || [])].sort((a, b) => b.n - a.n)) {
      const f = v ? n / v : 1, title = String(ev.title || ""), named = acts(ev), parts = String(ev.whosComing || "").split(/\s+•\s+/).map((s) => s.trim()).filter(Boolean), many = parts.filter((p) => COUNT.test(p)).length;
      const base = { ev, key: d.key, named, kind: kindOf(ev, ""), title: title.replace(/^[A-Z][\w /&]{2,28}:\s+(?=\S)/, (m) => (/^new year/i.test(m) ? m : "")) };
      if (!many && parts.length !== 1) { // an older month, whose groups have no numbers of their own: the listing speaks for them all
        const name = base.title.replace(/^Smaller conventions & meetings.*$/, "Smaller meetings").replace(/^(Live music|Smaller evening)/, (m) => m.toLowerCase());
        out.push({ ...base, kind: kindOf(ev, name), i: -1, n, name, text: "", several: parts.length > 1, parts: parts.map((p) => ({ name: p.split(": ")[0], text: p.slice(p.indexOf(": ") + 2) })) });
        continue;
      }
      parts.forEach((p, i) => {
        const c = p.match(COUNT), body = p.replace(COUNT, "").trim();
        if (!c && parts.length > 1) { if (out.length && out[out.length - 1].ev === ev) out[out.length - 1].more = body; return; } // ships: what holds for all of them
        // Some names hold a colon themselves ("Clue: Live on Stage: theater fans …"): then the notes have the whole name
        const act = base.kind === "show" && named.map((a) => a.name).filter((a) => a.includes(": ") && body.startsWith(`${a}: `)).sort((a, b) => b.length - a.length)[0];
        const name = act || body.split(": ")[0], kind = kindOf(ev, name);
        out.push({ ...base, kind, i, v: c ? int(c[1]) : v, n: Math.max(1, Math.round((c ? int(c[1]) : v) * f)), name, text: body.slice(name.length + 2) });
      });
    }
    return out;
  }

  // ---------------------------------------------------------------- naming a group
  const EVENT = /\b(?:Festival|Fest|Championships?|Conference|Convention|Meeting|Congress|Show|Shows|Parades?|parades?|Bowl|Finals?|finals|Nationals|Marathon|Classic|Symposium|Association|Academy|Society|Event|Party|Tour|Revival|Fair|Gala|Ball|Blastoff|Lighting|League|show|Trade Show|Summit|Forum|Invitational|Tournament|Weekend|second line|Krewe of .+|Krewe de .+|Krewe du .+)$/;
  // "the" in front of a name that wants one: the Sugar Bowl, but Matt Rife, Monster Jam and Every Woman's Marathon. A title keeps its own: The Notebook
  function the(name) {
    if (/^The\s/.test(name)) return EVENT.test(name.split(", ")[0]) ? `the ${name.slice(4)}` : name;
    if (/^An?\s/.test(name)) return name;
    if (/^(?:Wedding|Private|Anniversary|Engagement|Vow-renewal|Second)\b/i.test(name)) return `${/^[aeiou]/i.test(name) ? "an" : "a"} ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
    if (/^Evening Carnival/.test(name)) return `the evening Carnival${name.slice(16)}`;
    if (/^Children's |^French Market's |^Balcony Show\b/.test(name)) return `the ${name}`;
    if (/^(?:[\w.&]+ ){0,2}[\w.&]+(?:'s|s')(?= )/.test(name)) return name; // somebody's
    return EVENT.test(name) || /^(?:Krewe|Intergalactic Krewe)\b/.test(name) ? `the ${name}` : name;
  }
  const small = (name) => (/^(?:Family|Holiday|Everyday|Locals|Wedding|Costumed|Private|College|Smaller|Corporate)\b/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name);
  const PEOPLE = /\b(?:visitors|fans|guests|travelers|goers|revelers|runners|members|attendees|passengers|students|families)\b/i;
  // In town for something on another day: "Fans in town for Wednesday's Matt Rife arena show"
  const only = (g) => { const key = g.name.replace(/\s*\(.*$/, ""), here = (g.named || []).filter((a) => a.name.includes(key)); return !!here.length && here.every((a) => /^(?:Fans|Visitors) in town\b/i.test(a.name)); };
  // "from the Carnival Valor", "for Matt Rife at the Smoothie King Center", "holiday visitors staying with family"
  const spokenName = (s, full) => {
    const t = bare(s).replace(/\s*[!:–—-]?\s+The Musical$/, ", the musical").replace(/!(?=\s)/g, ",").replace(/\s+[–—-]\s+/g, ", "), i = t.indexOf(": ");
    if (i < 0) return full && /, the musical$/.test(t) ? `${t},` : t;
    const more = t.slice(i + 2);
    return more.split(" ").length < 4 ? `${t.slice(0, i)}, ${more}${full ? "," : ""}` : full ? `${t.slice(0, i)}, ${/[,&]/.test(more) && !/ with /.test(more) ? "with " : ""}${more},` : t.slice(0, i);
  };
  // An older month's listing of several: by its kind
  const SEVERAL = { Conventions: ["from", "conventions"], "Cruise Ships": ["from", "cruise ships"], Concerts: ["for", "concerts and shows"], Sports: ["for", "sports"], "Youth Events": ["for", "youth events"], Parades: ["for", "parades"], Festivals: ["for", "festivals"], "Tours/Charters": ["from", "tour groups"] };
  function phrase(g, full, bareName) { // bareName: without where it is
    const name = spokenName(g.name, full), P = (prep, what) => ({ prep, what });
    if (g.several && SEVERAL[g.ev.category]) return P(...SEVERAL[g.ev.category]);
    switch (g.kind) {
      case "everyday": return P("", "everyday visitors");
      case "locals": return P("", "locals and regional visitors");
      case "holiday": return P("", "holiday visitors staying with family");
      case "family": return P("", "family members traveling with them");
      case "meetings": return P("from", /^corporate/i.test(name) ? "a corporate meeting" : /meetings$/i.test(name) ? "smaller meetings" : "a smaller meeting");
      case "convention": return P("from", the(name));
      case "ship": return g.i < 0 ? P("from", "cruise ships") : P("from", `the ${boat(g)}`);
      case "tour": return PEOPLE.test(name) ? P("", name.replace(/\bon its\b/, "on the group's")) : P("from", `the ${name}`);
      case "school": return P("", "students and chaperones on school field trips");
      case "show": {
        if (only(g)) return P("", `${name} fans in town`);
        const a = (g.named || []).find((x) => x.name === g.name || g.name.startsWith(x.name) || x.name.startsWith(g.name)), at = a && a.venue && !/tour|comedy|show|ballet|tribute|matinee|evening|festival/i.test(a.venue) ? a.venue : (g.named || []).length < 2 ? bare(g.ev.location).split(/\s*[→,;]\s*/)[0].replace(/\s+and others$/, "") : "";
        const where = at && !bareName && !name.includes(at) ? ` at ${place(at)}` : "";
        return P("for", `${where ? the(name).replace(/ near the market$/i, "") : the(name)}${where}`); // "live music at the French Market", not "near the market at the French Market"
      }
      case "sport": {
        const vs = name.match(/^(.+?) vs\.? (.+)$/);
        if (vs) return P("for", `the ${vs[1]} game against the ${vs[2]}`);
        if (/\b(?:fans|visitors)\b/i.test(name)) return P("", name.replace(/ in town (?:before|after) the game$/, " in town").replace(/ in town for (?:the game|\w+day's game)$/, ", in town for the game"));
        return only(g) ? P("", `${name} fans in town`) : P("for", the(name));
      }
      case "parade": {
        const known = (String(g.ev.title || "").match(/\(([^()]*\bparade)\)/i) || [])[1]; // "Krewe de Jeanne d'Arc (Joan of Arc parade)": the name everybody knows it by
        if (known && !/^(?:dog|walking)\b/i.test(known)) return P("for", `the ${known}`);
        const krewes = g.i >= 0 && g.ev.whosComing && !/ • /.test(g.ev.whosComing) ? bare(g.title) : "";
        if (/^Evening Carnival parade$/i.test(name) && krewes) return P("for", `${the(krewes)}${/parades?$/i.test(krewes) ? "" : / and /.test(krewes) ? " parades" : " parade"}`);
        if (/^Uptown Carnival parades$/i.test(name)) return { ...P("for", "the Uptown Carnival parades"), names: krewes.replace(/\s*parades?$/i, "").split(/,\s*/).filter((x) => x && !/^uptown$/i.test(x)) };
        return P("for", /krewe/i.test(name) && !/parades?$/i.test(name) ? `the ${name} parade` : the(name));
      }
      case "festival":
        if (/ crowds$/i.test(name)) return P("", `people out for ${name.replace(/ crowds$/i, "")}`);
        return PEOPLE.test(name) ? P("", name) : P("for", the(name));
      default: {
        if (/new year's eve/i.test(name)) { const t = String(g.ev.title || ""); return /still in town/i.test(t) ? P("", "New Year's Eve visitors still in town") : /arriving/i.test(t) ? P("", "visitors arriving for New Year's Eve") : P("for", "New Year's Eve"); }
        return PEOPLE.test(name) ? P("", small(name)) : P("for", /^College graduations/.test(name) ? "college graduations" : the(name));
      }
    }
  }
  const boat = (g) => bare(g.name).split(",")[0];
  const place = (v) => (/^(?:The|House of|Champions Square|Mardi Gras World|Harrah|Tipitina|City Park)/.test(v) ? v.replace(/^The\b/, "the") : `the ${v}`);

  // ---------------------------------------------------------------- the people at the market, not everybody at an event
  // Adam, 2026-12-30, 10:56 PM: "In reality, the number of visitors that come through the market are a fraction of the total attendance, but
  // the way her description is worded, it might sound like that number is the expected visitors to the event itself. ... I think it would have
  // sounded better to say something like "about 70 guests that were already in town for the next day's sailing of the Carnival Valor likely
  // passed through" ... Could you please think of a way to phrase each of those details that at least infers the distinction?"
  // So a number is some "of the people" who are somewhere else, and they "should pass through" (gone by: "likely passed through"):
  // "About 105 of the people going to the Pelicans game against the New York Knicks should pass through the market"
  // One after another they're all worded differently (Adam, 2026-12-31, 8:04 AM: "please use synonyms whenever the text might become repetitive.  For
  // instance, instead of saying each expected group of visitors to the market "should pass through", you can mix it up with "are expected to visit",
  // "are predicted to come through", etc."). k: a turn each
  const PASS = [["should pass through", "likely passed through"], ["are expected to stop by", "probably stopped by"], ["will likely come by", "likely came by"], ["are predicted to come through", "probably came through"]];
  const pass = (past, k = 0) => PASS[k % PASS.length][past ? 1 : 0];
  // How a group's part of the details opens. n: how many; w: "of the people seeing Matt Rife"; m: " the market", or nothing where that's been said
  const OPEN = [
    (n, w, m) => `About ${n} ${w} should pass through${m}`, (n, w) => `Expect around ${n} ${w} to stop by`, (n, w, m) => `Roughly ${n} ${w} are expected to visit${m}`, (n, w, m) => `About ${n} ${w} will likely come by${m}`,
    (n, w) => `Around ${n} ${w} are predicted to come through`, (n, w, m) => `${m ? "At the market, look for" : "Look for"} about ${n} ${w}`, (n, w) => `An estimated ${n} ${w} should drop in`, (n, w, m) => `Around ${n} ${w} are likely to visit${m}`, (n, w) => `Roughly ${n} ${w} should stop by`,
  ];
  const OPENED = [
    (n, w, m) => `About ${n} ${w} likely passed through${m}`, (n, w) => `Around ${n} ${w} probably stopped by`, (n, w, m) => `Roughly ${n} ${w} likely visited${m}`, (n, w, m) => `About ${n} ${w} probably came by${m}`,
    (n, w) => `An estimated ${n} ${w} came through`, (n, w, m) => `Around ${n} ${w} likely visited${m}`, (n, w) => `Roughly ${n} ${w} probably dropped in`, (n, w, m) => `About ${n} ${w} likely came by${m}`,
  ];
  const open = (past, turn, n, w, m = " the market") => { const L = past ? OPENED : OPEN; return L[turn % L.length](say(n), w, m); };
  // The next of several small ones, each in a few words. leans: the sentence before it was about who passes through, so this one can go on from there
  const ON = [(n, w) => `Around ${n} ${w} should stop in as well`, (n, w) => `Add another ${n} or so ${w.replace(/,$/, "")}`, (n, w) => `About ${n} ${w} are expected, too`, (n, w) => `Another ${n} or so ${w} may come by`];
  const WENT_ON = [(n, w) => `Around ${n} ${w} probably stopped in as well`, (n, w) => `Add another ${n} or so ${w.replace(/,$/, "")}`, (n, w) => `About ${n} ${w} likely came, too`, (n, w) => `Another ${n} or so ${w} may have come by`];
  const goOn = (past, nth, n, w, leans) => (nth === 1 && leans ? `The same goes for about ${say(n)} ${w.replace(/,$/, "")}` : (past ? WENT_ON : ON)[(nth - (leans ? 2 : 1) + 4) % 4](say(n), w));
  // What takes them there: "seeing Matt Rife", "going to the Pelicans game", "out for the Sugar Bowl Parade", "here for a convention"
  function doing(g, what, past) {
    const [see, go] = past ? ["who saw", "who went to"] : ["seeing", "going to"];
    if (g.several) return /^(?:concerts and shows|festivals)$/.test(what) ? go : what === "parades" ? "out for" : "here for";
    switch (g.kind) {
      case "show": return /live music/i.test(what) ? "out for" : /\bFest(?:ival)?\b|\bEvent\b|Fridays|\bParty\b|Recital|evening shows/i.test(what) ? go : see;
      case "sport": return / game against |\bBowl\b|Monster Jam|\bWWE\b/.test(what) ? go : "here for";
      case "parade": return /second line$/i.test(what) ? "in" : "out for";
      case "festival": return /\bweekend\b|Decadence|NOLAxNOLA/i.test(what) ? "here for" : go;
      case "other": return /Marathon|\bRun\b|graduations|New Year|Mardi Gras/i.test(what) ? "here for" : go;
      default: return "here for";
    }
  }
  // Whether the calendar counts everybody in the group: a tour let off at the market, something on its own property
  const whole = (g) => { const x = near(g); return !!x && x.tier === 3 && g.v >= x.n * 0.95; };
  // The people behind a number. what: the group's name where it needs more than phrase() gives it; again: another one of a list
  function people(g, past, { full = false, again = false, what = "" } = {}) {
    const p = phrase(g, full), name = what || p.what, some = whole(g) ? "people" : again ? "of those" : "of the people";
    if (g.kind === "ship") return `${again ? "of those" : "of the guests"} from ${name}`;
    if (!p.prep) return `${whole(g) ? "" : "of the "}${name.replace(/, in town for /, " in town for ")}`;
    if (g.kind === "tour") return `people from ${name}`;
    // A society isn't a meeting: "here for the American Historical Association's meeting"
    return `${some} ${doing(g, p.what, past)} ${name}${g.kind === "convention" && /\b(?:Association|Society|Academy|Institute|Federation|Council|College|League|Union|Board)$/.test(name) ? "'s meeting" : ""}`;
  }

  // ---------------------------------------------------------------- the summary's sentences
  const trips = (g) => g.kind === "ship" || g.kind === "tour";
  const everyday = (g) => g.kind === "everyday" || g.kind === "locals";
  // Those worth a mention: over 100 people, cruise ships and tour groups over 50, and any that suit this vendor
  function picked(all, good = []) {
    const out = all.filter((g) => !everyday(g) && (g.n > (trips(g) ? LIMIT_TRIPS : LIMIT) || good.includes(g)));
    for (const kind of ["ship", "tour"]) { // together over 50, though none is by itself
      const some = all.filter((g) => g.kind === kind), sum = some.reduce((s, g) => s + g.n, 0);
      if (sum > LIMIT_TRIPS && !some.some((g) => out.includes(g))) out.push({ ...some[0], together: some, n: sum });
    }
    return out;
  }
  const ROUGH = ["about", "around", "roughly"];
  const short = (g, past, again, i = 0) => `${ROUGH[i % 3]} ${say(g.n)} ${g.alone ? "of the family members traveling with convention-goers" : people(g, past, { again })}`;
  // In port (off and on that day, or for the day), or its guests already here for a sailing
  function ship(g) {
    const t = `${g.name}. ${g.text || ""}`, m = t.match(/Turnaround today: about ([\d,]+) guests off this morning; about ([\d,]+) on this afternoon/);
    if (m) return { port: true, off: int(m[1]), on: int(m[2]) };
    if (/In port|Back today|Sails today/.test(t)) return { port: true, day: /In port for the day/.test(t), last: /last night/.test(t), back: /Back today/.test(t), sails: /Sails today/.test(t) };
    if (/sails tomorrow/i.test(t)) return { soon: "the next day" };
    const s = t.match(/Sails (\w+day), (\w+) (\d+)/);
    if (s) return { soon: s[1] };
    return /turnaround yesterday/i.test(t) ? { left: true } : /Sails soon/.test(t) ? { soon: "soon" } : {};
  }
  const mostOf = (g) => { const l = [...g.together].sort((a, b) => b.n - a.n); return l[0].n > g.n / 2 ? `most of them from the ${boat(l[0])}` : join(l.slice(0, 3).map((x) => `the ${boat(x)}`)).replace(/^/, "from "); };
  function ships(list, past) {
    const [is, are] = past ? ["was", "were"] : ["is", "are"], S = list.map((g) => ({ g, ...ship(g) })), out = [], T = S.filter((x) => x.g.together), older = S.filter((x) => x.g.i < 0 && !x.g.together);
    for (const x of older) out.push(`${cap(about(x.g.n))} of the guests from cruise ships ${pass(past, 1)}.`);
    for (const x of T) out.push(`${cap(about(x.g.n))} cruise guests ${pass(past, 1)}, ${mostOf(x.g)}.`);
    const port = S.filter((x) => x.port && !x.g.together), town = S.filter((x) => !x.port && !x.g.together && x.g.i >= 0);
    if (port.length) out.push(`${cap(join(port.map((x) => `the ${boat(x.g)}`)))} ${port.length > 1 ? are : is} in port, and about ${join(port.map((x) => say(x.g.n)))} of ${port.length > 1 ? "their" : "its"} people ${pass(past, 0)}.`);
    if (town.length) {
      const [a, ...rest] = town;
      out.push(`${cap(about(a.g.n))} of the guests ${where(a)} ${out.length ? (past ? "likely did, too" : port.length ? "should, too" : "are, too") : pass(past, 1)}${rest.length ? `, and ${join(rest.map((x) => `${about(x.g.n)} ${x.left ? "from" : "for"} the ${boat(x.g)}`))}` : ""}.`);
    }
    return out;
  }
  // "already in town for the next day's sailing of the Carnival Valor"
  const where = (x) => { const b = boat(x.g), of = /\bLines?$/.test(b) ? `with ${b}` : `of the ${b}`; return x.left ? `still in town from the ${b}` : x.soon && x.soon !== "soon" ? `already in town for ${x.soon === "the next day" ? "the next day's" : `${x.soon}'s`} sailing ${of}` : `in town for the coming sailing ${of}`; };
  function summary(list, past) {
    const sum = (l) => l.reduce((t, g) => t + g.n, 0), by = (l) => [...l].sort((a, b) => b.n - a.n), items = (l) => join(l.map((g, i) => short(g, past, i > 0, i)));
    const sea = by(list.filter((g) => g.kind === "ship")), meet = by(list.filter((g) => ["convention", "meetings", "family"].includes(g.kind))), rest = by(list.filter((g) => !sea.includes(g) && !meet.includes(g)));
    let also = 0; // the first of the others: "The market should also draw ..."; then "... should come by the market, too", and "... are expected as well"
    const more = (l) => [() => `The market ${past ? "likely also drew" : "should also draw"} ${items(l)}.`, () => `${cap(items(l))} ${past ? "probably came by the market, too" : "should come by the market, too"}.`, () => `${cap(items(l))} ${past ? "likely stopped in as well" : "are expected as well"}.`][also++ % 3]();
    // Conventions make a sentence of their own once there are two of them; the families come last
    const own = meet.filter((g) => g.kind !== "family").length > 1 || (meet.length > 1 && meet.some((g) => g.kind === "family")), segs = [];
    if (own) { const m = [...meet.filter((g) => g.kind !== "family"), ...meet.filter((g) => g.kind === "family")]; segs.push({ n: sum(m), text: (first) => [first ? `the market ${past ? "likely drew" : "should draw"} ${items(m)}.` : more(m)] }); } else rest.push(...meet.map((g) => (g.kind === "family" ? { ...g, alone: true } : g)));
    const sorted = by(rest);
    if (sorted.length) segs.push({ n: sum(sorted), text: (first) => {
      const out = [];
      for (let i = 0; i < sorted.length; i += 3) { const some = sorted.slice(i, i + 3), one = some.length === 1;
        out.push(!i && first ? `the biggest crowd${one ? "" : "s"} at the market ${past ? `${one ? "was" : "were"} likely` : "should be"} ${items(some)}.` : more(some)); }
      return out;
    } });
    if (sea.length) segs.push({ n: sum(sea), text: (first) => { const l = ships(sea, past); return first ? [l[0].charAt(0).toLowerCase() + l[0].slice(1), ...l.slice(1)] : l; } });
    segs.sort((a, b) => b.n - a.n);
    if (!segs.length) return [`There ${past ? "were" : "are"} no big crowds besides the everyday visitors.`];
    return segs.flatMap((x, i) => { const t = x.text(!i); if (!i) t[0] = `Besides the everyday visitors, ${t[0]}`; return t; });
  }

  // ---------------------------------------------------------------- the crowds that suit this vendor
  const GROUP = { women: "women", men: "men", families: "families with kids", teens: "teens", young: "young adults", adults: "adults from 26 to 65", retirees: "retirees and older travelers", local: "locals", regional: "visitors from around the region" };
  // Who a group is made of, where that stands out: from its own words, or the listing's mix when it's the only group in it
  function madeOf(g, F) {
    const t = `${g.name}: ${g.text}`, out = new Set(), pct = (re) => { const m = t.match(re); return m ? int(m[1]) : 0; };
    if (everyday(g)) return out;
    if (Math.max(pct(/mostly women \((\d+)%/), pct(/(\d+)% (?:are )?women\b/)) >= 58 || /mostly women\b|\bwomen runners/.test(t) || /Touring Broadway audiences are mostly women/.test(t)) out.add("women");
    if (pct(/about (\d+)% men\b/) >= 58 || /mostly men\b/.test(t)) out.add("men");
    if (/families with (?:young )?kids|families with teens|families visiting relatives|kids out of school|with parents and siblings|children's books|\bwith kids\b/.test(t) && !/draw many/.test(t)) out.add("families");
    if (/\bmostly teens\b|girls aged 1[0-3]–1\d|high school wrestlers|high school football/.test(t)) out.add("teens");
    if (/\byoung adults\b/.test(t) && !/draw many|alongside/.test(t)) out.add("young");
    if (/working professionals/.test(t) || (g.kind === "convention" && !/student/.test(t))) out.add("adults");
    if (/mostly retirees|mostly older|older adults|retirees and older couples|average age 7\d|jazz fans on a chartered|likely mostly 50 and older/i.test(t)) out.add("retirees");
    if (/mostly locals?\b(?! and)/i.test(t)) out.add("local");
    if (/mostly from the metro and the region|from across Louisiana|mostly from Louisiana/.test(t)) out.add("regional");
    const mix = F && F.mix && g.ev.crowdMix && !/ • /.test(g.ev.whosComing || "") ? F.mix(g.ev) : null;
    if (mix) { if (mix.women >= 0.62) out.add("women"); if (mix.women <= 0.4) out.add("men"); if (mix.age.retirees >= 0.6) out.add("retirees"); if (mix.age.families >= 0.35) out.add("families"); if (mix.age.young >= 0.55) out.add("young"); }
    return out;
  }
  // { groups, reasons, line }: by their rankings (the usual ones until they have their own), then by what their reports say
  const KIND = { Conventions: "Convention", "Cruise Ships": "Cruise", Sports: "Sports", Concerts: "Concert", "Youth Events": "Youth-event", Festivals: "Festival", Parades: "Parade", "Tours/Charters": "Tour-group" };
  function good(all, F, past) {
    const V = F.vendor, hits = [], lines = [];
    if (!V) return { groups: [], lines };
    const big = all.filter((g) => !everyday(g) && g.n >= GOOD && g.i >= 0).sort((a, b) => b.n - a.n), who = new Map(big.map((g) => [g, madeOf(g, F)]));
    const firsts = [V.first.gender, V.first.age, V.first.reach === "out" ? "" : V.first.reach].filter((x) => GROUP[x]);
    for (const x of firsts) for (const g of big.filter((b) => who.get(b).has(x) && (x !== "adults" || b.n > LIMIT)).slice(0, 2)) { const h = hits.find((y) => y.g === g); if (h) h.is.push(x); else hits.push({ g, is: [x] }); }
    // Both at once beats one; then the bigger crowd. Three at most
    hits.sort((a, b) => b.is.length - a.is.length || b.g.n - a.g.n);
    const top = hits.slice(0, 3), verb = (who) => (/^the crowd for /.test(who) ? (past ? "was" : "is") : past ? "were" : "are");
    if (top.length) {
      const same = new Map(); // groups with the same reason share a sentence
      for (const h of top) { const girls = /\bgirls\b|cheer/.test(h.g.text), k = girls && h.is.includes("women") && h.is.includes("families") ? "girls with their families" : h.is.map((x) => (x === "women" && girls ? "girls and women" : GROUP[x])).join(" and "); same.set(k, [...(same.get(k) || []), h.g]); }
      const why = V.own ? ["your number one customers", "also your number one customers"] : ["who tend to buy the most", "who also tend to buy a lot"];
      let i = 0;
      for (const [k, gs] of same) lines.push(`${i ? "And " : "Good for your business: "}${crowds(gs)} ${verb(crowds(gs))} mostly ${k}, ${why[i++ ? 1 : 0]}.`);
    }
    // Their reports: a kind of crowd that has gone better than its size suggested, over enough days to mean something
    const kinds = Object.entries(V.kinds).filter(([k, x]) => KIND[k] && x.days >= 3 && x.pct >= 4 && all.some((g) => g.ev.category === k && g.n >= GOOD)).sort((a, b) => b[1].pct - a[1].pct).slice(0, 2);
    for (const [k, x] of kinds) { lines.push(`${KIND[k]} crowds have been good for you: your reports ran about ${x.pct}% better than those crowds suggested.`); for (const g of big.filter((b) => b.ev.category === k)) if (!hits.some((h) => h.g === g)) hits.push({ g, is: [] }); }
    for (const x of (V.more || []).filter((y) => GROUP[y])) { const g = big.find((b) => who.get(b).has(x)); if (g) { lines.push(`Your reports also say ${GROUP[x]} buy more from you than you ranked them, and that ${past ? "was" : "is"} most of ${crowd(g)}.`); break; } }
    return { groups: [...new Set([...top.map((h) => h.g), ...hits.filter((h) => !h.is.length).map((h) => h.g)])], lines };
  }
  // "the crowd for Matt Rife", "the guests of the Viking Mississippi", "the Diamond Tours group"
  function crowd(g) {
    const p = phrase(g), what = p.what.replace(/ at (?:the )?[A-Z].*$/, "");
    if (g.kind === "ship") return `the guests of ${what}`;
    if (g.kind === "tour") return /^the /.test(what) ? `the people in ${what}` : `the ${what}`;
    if (p.prep === "for") return `the crowd for ${what}`;
    return p.prep ? `the people ${p.prep} ${what}` : `the ${what}`;
  }

  const crowds = (gs) => { const l = gs.map(crowd), same = ["the crowd for ", "the people from ", "the guests of "].find((x) => l.length > 1 && l.every((y) => y.startsWith(x))); return same ? `${same.replace("crowd ", "crowds ")}${join(l.map((y) => y.slice(same.length)))}` : join(l); };

  // ---------------------------------------------------------------- what goes on right by the market
  // (Adam, 2026-12-29, 9:12 AM: "we should probably give extra details, no matter the size of the group, if it is occurring during
  // business hours on the market property, right across the street, or within two blocks; and in that order, we should give all
  // details available, a couple extra details (if available), and one extra detail (if available)")
  // How near it is, 3, 2 or 1, comes from the notes, in the words of his distance rule. That rule counts nothing that starts after
  // 5 PM, so it settles the hours too. A tour whose stop isn't known only counts as if it were two blocks away: it isn't near
  const SHARE = "[^;]*?(?::|,? so) ?[1-9]\\d*%", NEAR = [[3, "(?:in the sheds|on the property|along the sheds)"], [2, "across the street"], [1, "within two blocks"]].map(([tier, x]) => [tier, new RegExp(x + SHARE, "i")]);
  // The notes' own parts about a group: "Smaller-meeting attendees staying on: about 1,100 …"
  function partsOf(g) {
    const L = g.named || [], key = bare(g.name).replace(/ groups?$/, ""), two = key.split(" ").slice(0, 2).join(" "), by = (re) => L.filter((a) => re.test(a.name));
    if (g.kind === "family") return by(/^Family members/);
    if (g.kind === "meetings") return by(/^Smaller/);
    if (L.length < 2) return L;
    if (/^Uptown Carnival/.test(key)) return by(/on the Uptown route/);
    if (/\b(?:fans|visitors)\b/i.test(key)) { const t = by(/^(?:Fans|Visitors) in town/); if (t.length) return t; }
    const M = L.filter((a) => !/^Family members/.test(a.name)), mine = M.filter((a) => a.head.includes(key) || key.includes(a.name));
    return mine.length ? mine : two.length > 5 ? M.filter((a) => a.name.startsWith(two)) : [];
  }
  const estimate = (a) => { const i = a.rest.indexOf("Market estimate"); return i < 0 ? "" : a.rest.slice(i); };
  const timing = (a) => { const i = a.rest.indexOf("Timing:"), j = a.rest.indexOf("Market estimate"); return i < 0 ? "" : a.rest.slice(i + 7, j < 0 ? undefined : j); };
  const SPOTS = [["in Dutch Alley", /Dutch Alley/i], ["at Marché", /March[ée]\b/], ["at Place de France", /Place de France|Joan of Arc statue/i], ["in Latrobe Park", /Latrobe/i], ["at the New Orleans Jazz Museum", /Jazz Museum|Old U\.S\. Mint|400 Esplanade/i], ["at the Farmers Market", /Farmers Market/i], ["at the Flea Market", /Flea Market/i], ["at the French Market", /French Market/i]];
  function near(g) {
    if (everyday(g) || g.kind === "holiday" || g.kind === "school" || g.kind === "ship" || g.i < 0) return null;
    let best = null;
    for (const a of partsOf(g)) { const est = estimate(a), t = NEAR.find(([, re]) => re.test(est)); if (t && (!best || t[0] > best.tier)) best = { tier: t[0], est, ...a }; }
    if (!best) return null;
    const at = g.kind === "tour" ? `${best.rest}` : g.named.length > 1 ? best.head : `${best.head} ${g.ev.location || ""}`;
    return { ...best, spot: (SPOTS.find(([, re]) => re.test(at)) || [""])[0], on: when(pieces(timing(best)), g.key) };
  }
  // "Gallatin Street Fridays at the New Orleans Jazz Museum, right across the street"
  function beside(g, x, what, past) {
    const spot = x.spot.replace(/^(?:at|in) /, ""), own = x.tier === 3 && spot === "the French Market";
    if (g.kind === "tour") return `${what}, ${/^(?:the|an?) /.test(what) ? `which ${past ? "came" : /groups$/.test(what) ? "come" : "comes"}` : `who ${past ? "came" : "come"}`} ${x.tier === 3 ? "right to the market" : x.tier === 2 ? `to ${spot || "a stop"}, right across the street` : "within two blocks of the market"}`;
    if (g.kind === "parade") return `${what}, which ${past ? "went" : "goes"} ${["", "by within two blocks", "by right across the street", "right past the market"][x.tier]}`;
    return `${what}${!spot || own || what.includes(spot) ? "" : ` ${x.spot}`}, ${["", "within two blocks", "right across the street", "right at the market"][x.tier]}`;
  }
  // In the summary too, whatever goes on right by the market is pointed out, however small: "Right across the street, the Balcony
  // Show should bring about 75 people, starting at 5 PM."
  const act = (g, name) => g.kind === "show" && !/^(?:the|an?) /i.test(name) && !EVENT.test(name) && !/\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days\b|\b(?:Concerts?|Recital|Music|Series|Nights?|Jam|Sessions?|Live|Workshop|Talk|Songbook)\b/.test(name); // only somebody's name: "Kateri Farrell's show is right across the street"
  function closeBy(all, picks, past) {
    const is = past ? "was" : "is", WHERE = ["", "within two blocks", "right across the street", "right at the market"], out = [];
    let was = 0;
    for (const { g, x } of all.map((g) => ({ g, x: near(g) })).filter((y) => y.x).sort((a, b) => b.x.tier - a.x.tier || b.g.n - a.g.n).slice(0, 3)) {
      const told = picks.some((y) => y === g || (y.ev === g.ev && y.i === g.i) || (y.together || []).includes(g)), name = phrase(g, false, true).what, what = act(g, name) ? `${name}${/s$/.test(name) ? "'" : "'s"} show` : name, hours = x.on ? (x.on.end ? `, from ${x.on.start} to ${x.on.end}` : `, starting at ${x.on.start}`) : "";
      if (g.kind === "tour") out.push(`${cap(beside(g, x, what, past).replace(/, (?:which|who) /, " "))}${told ? "" : whole(g) ? `, about ${say(g.n)} people in all` : `, and about ${say(g.n)} of them ${pass(past)}`}.`);
      else if (g.kind === "parade") { const by = (x.est.match(/along the sheds[^;]*?let go around ([\d:]+ [AP]M)/) || [])[1]; out.push(`${cap(beside(g, x, what, past).replace(/, which /, " "))}${by ? `, and ${past ? "was" : "should be"} past it by about ${by}` : hours}.`); }
      else if (!told) out.push(`${cap(WHERE[x.tier])}, ${what}${hours ? `${hours},` : ""} ${past ? "likely brought" : "should bring"} the market about ${say(g.n)} people.`);
      else out.push(was === x.tier ? `So ${is} ${what}${hours}.` : `${cap(what)} ${is} ${WHERE[x.tier]}${hours}.`);
      was = told && g.kind !== "tour" && g.kind !== "parade" ? x.tier : 0;
    }
    return out;
  }
  // From when not to park on a parade's route: two hours before it starts (Adam, 2026-12-31, 7:46 AM: "when mentioning an upcoming parade, Claudia might
  // verbally mention not to park along the parade route, starting two hours before"). hour: what time it is, on the day itself
  const clockOf = (h) => { const m = Math.round((h % 1) * 60); return `${((Math.floor(h) + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h % 24 < 12 ? "AM" : "PM"}`.replace(/^12 PM$/, "noon"); };
  function road(g, past, hour) { // { from, many }: that group's parades, unless they're over
    if (past || g.kind !== "parade" || typeof Routes === "undefined") return null;
    const L = Routes.parts(g.ev).filter((p) => !p.walk), up = /^Uptown/i.test(g.name), p = L.find((x) => /^Uptown/i.test(x.name) === up) || L[0];
    return !p || (hour && p.at !== null && hour > p.at + 3) ? null : { from: p.clear === null ? "two hours before" : clockOf(p.clear), many: p.many };
  }
  // In the summary, after the crowds: for each parade it mentioned, or that goes by right at the market
  function parking(all, picks, past, hour) {
    const L = all.filter((g) => g.kind === "parade" && (picks.some((y) => y === g || (y.ev === g.ev && y.i === g.i)) || near(g))).map((g) => ({ g, r: road(g, past, hour) })).filter((x) => x.r);
    if (!L.length) return [];
    const name = ({ g, r }) => { const t = phrase(g, false, true).what; return r.many && !/parades$/.test(t) ? `${t.replace(/ parade$/, "")} parades` : t; };
    return [L.length > 1 ? `Don't park along the parades' routes: ${L.map((x, i) => `${i && i === L.length - 1 ? "and " : ""}from ${x.r.from} for ${name(x)}`).join(", ")}.` : `Don't park along the route${L[0].r.many ? "s" : ""} of ${name(L[0])} from ${L[0].r.from} on.`];
  }
  // Which of a day's groups a line of the summary is about: those it names
  function named(line, all) {
    const l = line.toLowerCase(), says = (t) => t.length > 3 && l.includes(t.toLowerCase());
    return all.filter((g) => {
      if (g.kind === "everyday") return / everyday visitors were | should be everyday /.test(l);
      if (g.kind === "locals") return false;
      if (g.kind === "ship") return g.i < 0 ? /cruise ships/.test(l) : says(boat(g)) || /cruise guests/.test(l);
      const p = phrase(g, false, true);
      return [p.what, ...(p.names || []), spokenName(g.name), crowd(g).replace(/^the (?:crowd for|people (?:from|in)|guests of) /, "")].some((t) => says(t.replace(/^the /, "")));
    });
  }
  // A note's sentences and half sentences, one by one, without what's in brackets
  const pieces = (t) => bare(t).replace(/\b([NSEW]|St|Ave|Blvd|Dr)\. /g, "$1\u0001 ").split(/;\s+|\.\s+(?=[A-Z0-9"])|\.$/).map((x) => x.replace(/\u0001/g, ".").trim()).filter(Boolean);
  const CLOCK = /(\d{1,2})(?::(\d\d))?\s*([AP]M)?\s*[–-]\s*(\d{1,2})(?::(\d\d))?\s*([AP]M)|(\d{1,2})(?::(\d\d))?\s*([AP]M)\b/;
  const hour = (h, m, ap) => (+h === 12 && !+(m || 0) ? (ap === "PM" ? "noon" : "midnight") : `${+h}${+(m || 0) ? `:${m}` : ""}${ap ? ` ${ap}` : ""}`);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  // "Thu–Fri Nov 12–13 9 AM–6 PM": whether a piece that names its dates means this day; null when it names none
  function dated(t, key) {
    const L = [...t.matchAll(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d{1,2})(?!\d)(?:\s*[–-]\s*(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? )?(\d{1,2})(?![\d:]))?/g)], me = Number(key.slice(5).replace("-", ""));
    return L.length ? L.some((m) => { const a = (MON.indexOf(m[1]) + 1) * 100 + +m[2], b = (MON.indexOf(m[3] || m[1]) + 1) * 100 + +(m[4] || m[2]); return a <= b ? me >= a && me <= b : me >= a || me <= b; }) : null;
  }
  function when(P, key) { // { at: the piece, says: "starting at 2 PM" or "from 2 to 3 PM", rest: what follows it there }
    const L = P.filter((t) => CLOCK.test(t)), t = L.find((x) => dated(x, key)) || L.find((x) => dated(x, key) === null);
    if (!t) return null;
    const m = t.match(CLOCK), rest = t.slice(m.index + m[0].length).replace(/^[\s,]+/, ""), min = (h, mm, ap) => (+h % 12 + (ap === "PM" ? 12 : 0)) * 60 + +(mm || 0);
    if (m[7]) return { at: t, start: hour(m[7], m[8], m[9]), min: min(m[7], m[8], m[9]), rest };
    const from = m[3] || (m[6] === "PM" && +m[1] % 12 > +m[4] % 12 ? "AM" : m[6]), a = hour(m[1], m[2], from), b = hour(m[4], m[5], m[6]);
    return { at: t, start: from === m[6] && /M$/.test(b) ? a.replace(/ [AP]M$/, "") : a, end: b, min: min(m[1], m[2], from), rest };
  }
  const STATE = { Ala: "Alabama", Ariz: "Arizona", Ark: "Arkansas", Calif: "California", Colo: "Colorado", Conn: "Connecticut", Del: "Delaware", Fla: "Florida", Ga: "Georgia", Ill: "Illinois", Ind: "Indiana", Kan: "Kansas", Ky: "Kentucky", La: "Louisiana", Mass: "Massachusetts", Md: "Maryland", Mich: "Michigan", Minn: "Minnesota", Miss: "Mississippi", Mo: "Missouri", Mont: "Montana", Neb: "Nebraska", Nev: "Nevada", Okla: "Oklahoma", Ore: "Oregon", Pa: "Pennsylvania", Tenn: "Tennessee", Tex: "Texas", Va: "Virginia", Vt: "Vermont", Wash: "Washington", Wis: "Wisconsin", Wyo: "Wyoming", "N.C": "North Carolina", "N.D": "North Dakota", "N.H": "New Hampshire", "N.J": "New Jersey", "N.M": "New Mexico", "N.Y": "New York", "R.I": "Rhode Island", "S.C": "South Carolina", "S.D": "South Dakota", "W.Va": "West Virginia", Ont: "Ontario", Que: "Quebec" };
  const states = (t) => t.replace(/\b(N\.[CDHJMY]|R\.I|S\.[CD]|W\.Va|[A-Z][a-z]{1,4})\./g, (m, x) => STATE[x] || m);
  const NOTE = /^(?:about|roughly|as |day \d|on day|(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?s?\b|exact|start time|end time|its other|program|found )|publish|no count|estimate|assum|the default|drop-off|\bcalendar$|itinerary|\broute\b|turns onto|as planned/i;
  // What else there is to say about something near the market: all of it, the most useful first
  function extras(g, x, past, N) {
    const T = x.rest.indexOf("Timing:"), E = x.rest.indexOf("Market estimate"), P = pieces(timing(x)), w = x.on, out = [], add = (order, text) => { if (text) out.push({ order, text }); };
    if (g.kind === "tour") {
      const plan = P.find((t) => /French Market|Jazz Museum|\bMint\b|Dutch Alley|\bmarket\b/i.test(t) && !/doesn't|not mention|^day \d+ is\b/i.test(t)) || (bare(x.est).match(/let off; (.*?): (?:in the sheds|on the property|right across|across the street|within two)/) || [])[1];
      add(1, plan && `Their plan for the day: ${plan.replace(/^(?:on )?day \d+:?\s*/i, "").replace(/^[A-Z][a-z]+ [A-Z][a-z]+ \d+\s+/, "")}.`);
      const home = x.head.match(/\bfrom ((?:[A-Z]|St\. )[^()]*)\)/);
      add(6, home && `They ${past ? "came" : "come"} from ${states(home[1]).replace(/\.$/, "")}.`);
    } else {
      const what = P.find((t) => t !== (w && w.at) && !NOTE.test(t) && t.split(" ").length <= 16) || "", it = /^(?:an?|the|another|part of|played|held|hosted|one of|free)\b|^[A-Z][\w.]*(?: [A-Z][\w.]*)*'s\b/.test(what), named = what.replace(/^free (?=[a-z]+(?: [a-z]+)*$)/, "a free "), hours = w ? (w.end ? `from ${w.start} to ${w.end}` : `starting at ${w.start}`) : "", tail = w && /^with\b/.test(w.rest) ? `, ${w.rest}` : "";
      if (what) add(1, `${it ? `It${past ? " was" : "'s"} ${named}` : `${past ? "On the program:" : "Expect"} ${what}`}${hours ? `, ${hours}` : ""}${tail}.`);
      else if (w) add(1, `It ${w.end ? `${past ? "ran" : "runs"} from ${w.start} to ${w.end}` : `${past ? "started" : "starts"} at ${w.start}`}${tail}.`);
      const by = x.est.match(/along the sheds[^;]*?\(about ([\d,]+)(?:, let go around ([\d:]+ [AP]M))?\)/);
      add(2, by && `About ${by[1]} of them ${past ? "were" : "should be"} right along the market${by[2] ? `, and the parade ${past ? "was" : "should be"} past it by about ${by[2]}` : ""}.`);
      add(4, x.n > N * 1.15 && (/^\s*onlookers along/.test(x.rest) ? `About ${say(x.n)} people ${past ? "were" : "are"} expected along the whole route.` : `About ${say(x.n)} people ${past ? "were" : "are"} expected there in all.`));
      const more = pieces(x.rest.slice(0, T < 0 ? E : T).replace(/^[^.]*\.\s*/, ""));
      for (const t of more) { const fee = t.match(/^Ticketed, (\$[\d.]+)/); add(7, fee ? `Tickets ${past ? "were" : "are"} ${fee[1]}.` : /^RSVP only/.test(t) ? `It ${past ? "was" : "is"} by RSVP only.` : /\b(?:floats|bands?|stages?|live music|food|crafts?|vendors|bars|trick-or-treat\w*|dance|rides|cooking)\b/i.test(t) && !NOTE.test(t) && !/typical|parade-goers/.test(t) ? `${past ? "On the program:" : "Expect"} ${t.charAt(0).toLowerCase()}${t.slice(1)}.` : ""); }
      const WENT = { starts: "started", turns: "turned", runs: "ran", ends: "ended", winds: "wound", rolls: "rolled", passes: "passed", goes: "went" };
      for (const t of P) if (/\broute\b|turns onto|runs down|ends at/.test(t)) add(8, `${cap(past ? t.replace(/\b(?:starts|turns|runs|ends|winds|rolls|passes|goes)\b/g, (v) => WENT[v]) : t)}.`);
    }
    // On the property nothing is left out: the notes' other words about them too
    if (x.tier === 3) for (const t of pieces(g.text).slice(1)) if (!FACTS.some(([re]) => re.test(t) || re.test(`; ${t}.`)) && !/^no (?:figures|profiles)|^mostly locals|^most(?:ly)? repeat|estimate/i.test(t)) add(5, `${cap(t)}.`);
    return out;
  }

  // ---------------------------------------------------------------- what else could make a difference to a vendor's sales
  // (Adam, 2026-12-29, 9:24 AM: "Just as she will be mentioning noteworthy stand-out metrics like especially high income or
  // woman-heavy crowds, she should be sure to specifically point out whenever there are any other aspects to an event or crowd that
  // might affect sales, and close proximity to the market is no exception.") The notes say how near a crowd is and when it's free;
  // who they are and what they spend is in FACTS
  const EFFECTS = [ // [what the notes say, how she says it, and in the past, 5: for small crowds too]
    [/attendees arriving (?:a|one|two|three|several) days? early/, "They're arriving early, with the whole day free.", "They arrived early, with the whole day free.", 5],
    [/attendees staying on for the weekend/, "They're staying on for the weekend, with the whole day free.", "They stayed on for the weekend, with the whole day free.", 5],
    [/attendees staying on/, "They're staying on after the meeting, with the whole day free.", "They stayed on after the meeting, with the whole day free.", 5],
    [/in hotels at the edge of the Quarter/, "They're in sessions most of the day, but the market is a walk away, so look for them at lunch and late in the afternoon.", "They were in sessions most of the day, but the market was a walk away for a lunch break or the late afternoon.", 5],
    [/free time during market hours|3% on a meeting day/, "Most of them are in sessions while the market is open.", "Most of them were in sessions while the market was open.", 3],
    [/^Family members.*free all day/, "They have the whole day free.", "They had the whole day free.", 3],
    [/free the day before the (show|game)/, "The $1 is the next day, so they're free all day.", "The $1 was the next day, so they were free all day.", 5],
    [/free the day after the (show|game)/, "The $1 was the day before, so they're free all day.", "The $1 was the day before, so they were free all day.", 5],
    [/free ahead of the (show|game)/, "They're here ahead of the $1, with the day free.", "They were here ahead of the $1, with the day free.", 5],
    [/takes the middle of the market day/, "The game takes up the middle of the market day, so look for them before or after it.", "The game took up the middle of the market day.", 3],
    [/play in morning or afternoon waves/, "Teams play in the morning or the afternoon, so families have about half the day free.", "Teams played in the morning or the afternoon, so families had about half the day free.", 3],
    [/reach the market only a little before or after|spend the day at the Convention Center/, "They're at the Convention Center most of the day, so look for them early or late.", "They were at the Convention Center most of the day.", 3],
    [/(?:at the (Convention Center|Superdome)[^.;]*?, )?with sessions through the market day, so few get to the market/, "It runs all through the market day, so few people get here before closing.", "It ran all through the market day, so few people got here before closing.", 3],
    [/not past the sheds|away from the sheds/, "Its route stays away from the market.", "Its route stayed away from the market.", 5],
    [/on the Uptown route/, "They roll Uptown and through downtown, well away from the market.", "They rolled Uptown and through downtown, well away from the market.", 3],
    [/reach Canal St\.? around midday, so many people come into the Quarter in the afternoon/, "The big parades reach Canal Street around midday, so many people come into the Quarter in the afternoon.", "The big parades reached Canal Street around midday, so many people came into the Quarter in the afternoon.", 5],
    [/most of the day goes to the Uptown parades/, "Most of their day goes to the Uptown parades.", "Most of their day went to the Uptown parades.", 5],
    [/an open festival on the (?:Quarter )?riverfront/, "It's along the Quarter's riverfront, a walk from the market.", "It was along the Quarter's riverfront, a walk from the market.", 3],
    [/guided walk through the French Quarter/, "They take a guided walk through the Quarter.", "They took a guided walk through the Quarter.", 5],
    [/free time in the French Quarter|the group has free time/, "They have free time in the Quarter that day.", "They had free time in the Quarter that day.", 5],
    [/a free afternoon|afternoon is free/, "They have the afternoon free.", "They had the afternoon free.", 5],
    [/days on their own/, "They spend the day on their own.", "They spent the day on their own.", 5],
    [/^(?:Fans|Visitors) in town.*on a free day/, "They have the day free.", "They had the day free.", 3],
  ];
  function effect(g, past, x) { // { text, w }, the first that holds
    const L = partsOf(g), say = (now, then, w = 3) => ({ text: past ? then : now, w });
    if (!L.length || g.i < 0) return null;
    const all = L.map((a) => `${a.name}: ${a.rest}`), est = all.join(" ");
    if (x) { // right by the market
      if (g.kind === "tour") return x.tier === 3 ? say("That brings the whole group through the market.", "That brought the whole group through the market.") : say("That's an easy walk to the market.", "That was an easy walk to the market.");
      if (g.kind === "parade") return x.tier === 3 ? say("Once it has passed, all those people are free to shop.", "Once it had passed, all those people were free to shop.") : say("That's a short walk from the market.", "That was a short walk from the market.");
      if (x.tier === 3) return say("The whole crowd is close at hand, right on the market's property.", "The whole crowd was close at hand, right on the market's property.");
      return x.on && x.on.min >= 16 * 60 ? say("That's an easy walk to the market, so look for them before it starts.", "That was an easy walk to the market, beforehand.") : say("That's an easy walk to the market, before or after.", "That was an easy walk to the market, before or after.");
    }
    if (g.kind === "meetings" && L.length > 1 && /free all day/.test(est) && /on a meeting day/.test(est)) return say("Some of them are in sessions while the market is open, and some have the whole day free.", "Some of them were in sessions while the market was open, and some had the whole day free.");
    const w = L.map((a) => when(pieces(timing(a)), g.key)).find(Boolean), late = (w && w.min >= 17 * 60) || /evening (?:show|game|bowl)|\(evening\)|kickoff at night/i.test(est);
    if (g.kind === "parade" && /rolls after the market closes|an evening parade, so only/.test(est)) { const it = /parades$/.test(phrase(g).what) ? "They roll" : "It rolls"; return say(`${it} ${w ? `at ${w.start}, ` : ""}after the market closes, so only the early crowd is around during market hours.`, `${it.replace(/rolls?$/, "rolled")} ${w ? `at ${w.start}, ` : ""}after the market closed, so only the early crowd was around during market hours.`, 5); }
    if (g.kind === "show" && /matinee/.test(est)) return L.length > 1 ? say("There's a matinee as well as an evening show.", "There was a matinee as well as an evening show.") : say("It's a matinee, so there's less time to shop before the show.", "It was a matinee, so there was less time to shop before the show.");
    if ((g.kind === "show" || g.kind === "sport") && late && /free day for (?:those|fans) staying over/.test(est)) {
      const from = Number((est.match(/about (\d+)% of the crowd are out-of-town fans staying over/) || [])[1] || 0), what = g.kind === "sport" && / vs\.? |bowl|game/i.test(g.name) ? "game" : "show";
      return from >= 15 ? say(`${w ? `The ${what} isn't until ${w.start}` : `The ${what} is in the evening`}, so fans staying in town have the day free.`, `${w ? `The ${what} wasn't until ${w.start}` : `The ${what} was in the evening`}, so fans staying in town had the day free.`)
        : say(`It's an evening ${what}, and most of its crowd gets downtown after the market closes.`, `It was an evening ${what}, and most of its crowd got downtown after the market closed.`);
    }
    if (/New Year's Eve/.test(g.name) && /celebration itself is at night/.test(g.ev.impactWindow || "")) return say("The celebration is at night, so they have the day free.", "The celebration was at night, so they had the day free.");
    for (const [re, now, then, w2] of EFFECTS) for (const t of all) { const m = t.match(re); if (m) return say(now.replace("$1", m[1] || ""), then.replace("$1", m[1] || ""), w2); }
    return null;
  }

  // ---------------------------------------------------------------- describing a group, for the details
  // Headline facts, in the notes' own terms: gender, money, time in town, first visits, how far they've come
  const money = (s) => { const n = int(s); return `$${(n >= 1e5 ? Math.round(n / 1000) * 1000 : Math.round(n / 100) * 100).toLocaleString("en-US")}`; };
  const FACTS = [ // [what the notes say, how she says it, how much it matters, what it's about: one of each]
    [/Touring Broadway audiences are mostly women \(.*?\) and better off than most/, () => "Broadway audiences are mostly women, and better off than most.", 5, "who"],
    [/mostly women \((\d+)%/, (m) => `About ${m[1]}% are women.`, 5, "who"],
    [/(?:^|[\s,;])(\d+)% (?:are )?women\b/, (m) => `About ${m[1]}% are women.`, 5, "who"],
    [/mostly men \(women are about (\d+)%/, () => "They're mostly men.", 5, "who"],
    [/about (\d+)% men\b/, (m) => `About ${m[1]}% are men.`, 5, "who"],
    [/(\d+)% have a net worth of \$1 million or more/, (m) => `About ${m[1]}% have a net worth of a million dollars or more.`, 5, "money"],
    [/Retirees are the age group with the most savings/, () => "Retirees have the most savings of any age group.", 3, "money"],
    [/(?:^|[.;,] |and )([A-Za-z]+(?:s'|'s)) (?:median age is about \d+, and their )?(?:median|average) pay (?:is |was )?(?:about )?\$([\d,]+)/, (m) => (int(m[2]) >= 1e5 ? `${cap(m[1])} pay is high, around ${money(m[2])} a year.` : ""), 5, "money"],
    [/are affluent: median family income about \$([\d,]+)/, (m) => `These are well-off families, with a median income of about ${money(m[1])}.`, 5, "money"],
    [/the lowest income per person of any age group/, () => "Many are college students, who have the least to spend.", 4, "money"],
    [/Their spending power is likely much lower than most other visitors'/, () => "They likely have much less to spend than most visitors.", 5, "money"],
    [/stayed ([\d.]+) nights(?: on average)? and spent about \$([\d,]+) each/, (m) => `In 2023, the out-of-town fans stayed about ${["zero", "one", "two", "three", "four", "five", "six"][Math.round(m[1])] || Math.round(m[1])} nights and spent about $${(Math.round(int(m[2]) / 100) * 100).toLocaleString("en-US")} each.`, 5, "stay"],
    [/most stay for a long weekend/, () => "Most stay for a long weekend.", 4, "stay"],
    [/([Mm]ore than half|[Aa]bout half) are locals/, (m) => `${cap(m[1])} are locals.`, 3, "locals"],
    [/more than 68% of the 2023 crowd came from outside/, () => "More than two-thirds of 2023's crowd came from outside the area.", 3, "from"],
    [/about (\d+)% of the runners come from outside the New Orleans area/, (m) => `About ${m[1]}% of the runners come from out of town.`, 3, "from"],
    [/(?:[.;] )[Vv]isiting (?:([A-Z][\w ]+?) )?fans (?:come )?from ((?:the )?[A-Z][\w ]+?)(?: area)?(?:, about ([\d,]+) miles away)?[,;.]/, (m) => `The visiting fans come from ${m[2]}${/^the /.test(m[2]) ? " area" : ""}${m[3] ? `, about ${m[3]} miles away` : ""}.`, 3, "from"],
    [/from all 50 states and (more than )?(\d+) countries/i, (m) => `They come from all 50 states and ${m[1] || ""}${m[2]} countries.`, 3, "from"],
    [/(\d+)% come from abroad/, (m) => `About ${m[1]}% come from abroad.`, 3, "from"],
    [/Most come from far away/, () => "Most come from far away.", 2, "from"],
    [/for many it's likely a first visit/, () => "For many it's likely a first visit.", 3, "first"],
    [/many likely on a first Mardi Gras/, () => "Many are likely on their first Mardi Gras.", 3, "first"],
    [/(?:many (?:of them )?(?:are )?likely (?:on a )?first(?:-time| visit)|likely many first-time visitors|Many will be on a first or rare trip here)/, () => "Many are likely here for the first time.", 3, "first"],
    [/some are likely first-time visitors/, () => "Some are likely here for the first time.", 2, "first"],
    [/(?:likely |so )?(?:mostly|many are likely|likely many) repeat visitors|many (?:traveling fans )?have likely been here before/, () => "Many have been here before.", 1, "first"],
    [/while grandparents and siblings may be first-timers/, () => "Grandparents and siblings may be here for the first time.", 1, "first"],
    [/Broadway audiences average about (\d+)/, (m) => `Broadway audiences average about ${m[1]} years old.`, 2, "age"],
    [/(?:average age|travelers average) (\d+)/, (m) => (int(m[1]) >= 60 ? `They average ${m[1]} years old.` : ""), 4, "age"],
    // Only for a day's largest groups
    [/(?:average age about|median age) (\d+)|the typical Realtor is (\d+)/, (m) => `They're about ${m[1] || m[2]} years old on average.`, 1, "age"],
    [/was last (?:held )?(?:here|in New Orleans) in ((?:[A-Z][a-z]+ )?\d{4})/, (m) => `It was last here in ${m[1]}.`, 1, "last"],
    [/comes back to New Orleans every year/, () => "It comes back every year.", 1, "last"],
    [/many of them small-business owners/, () => "Many are small-business owners.", 1, "work"],
    [/a quarter are retired educators/, () => "A quarter are retired educators.", 1, "work"],
    [/From across North America/, () => "They come from across North America.", 1, "from"],
    [/in a festive, spending mood/, () => "They come in a festive, spending mood.", 2, "mood"],
    [/a mix of locals, regional fans who drive in|many driving in for the day|Many drive in from/, () => "Many drive in for the day.", 0, "drive"],
  ];
  const facts = (t, most = 3, least = 0) => { const by = new Map(); FACTS.forEach(([re, to, w, about], at) => { const m = t.match(re), s = m && to(m), was = by.get(about); if (s && w >= least && (most > 3 || w > 1 || about === "first") && (!was || w > was.w)) by.set(about, { s, w, at }); }); return [...by.values()].sort((a, b) => b.w - a.w || a.at - b.at).slice(0, most).sort((a, b) => a.at - b.at).map((x) => x.s); };
  // The notes' first words about them: "golf course superintendents, turf and grounds managers and the companies that supply them"
  function who(g) {
    let t = bare(g.text).split(/[;.](?:\s+|$)/)[0].replace(/:\s+/g, ", ");
    t = t.replace(/,? where the median household income.*$/, "").replace(/,? likely mostly |,? likely /, (m) => (m.startsWith(",") ? m : ` ${m.trim()} `)).replace(/, a TikTok-era fan base|, the generation that grew up with.*$/g, "");
    if (/^adults \((?:a )?Broadway tour\)/.test(g.text)) t = "Broadway theatergoers";
    if (g.kind === "parade" && t === "adults") t = [t, ...pieces(g.text).slice(1, 2)].join(", ");
    if (g.kind === "meetings") t = t.replace("agricultural, commodities", "agriculture").replace(/(?:greek & )?non greek letter soc/, "fraternal");
    if (/^locals and visitors, all ages/.test(t)) t = `${/all ages; music fans/.test(g.text) ? "music fans" : "people"} of all ages, ${/Mostly locals(?=\.|$)/.test(bare(g.text)) ? "mostly locals" : "locals and visitors alike"}`;
    t = t.replace(/^fans traveling for the show$/, "").replace(/, decided in the quarterfinals/, "").replace(/^visiting fans/, "the visiting fans").replace(/^average age .*$/, "");
    const age = bare(g.text).match(/(?:^|[;.,]\s+)likely (mostly )?((?:mid-)?\d+s?)(?:–| to )(\d+s?)/);
    if (g.kind === "show" && age && !/\d\d/.test(t)) t += `, likely ${age[1] || ""}${age[2]} to ${age[3]}`;
    return t.replace(/(\d+s?)–(\d+s?)/g, "$1 to $2").replace(/K to 12|K–12/, "K through 12").trim();
  }
  const FROM = [[/Mostly locals and regional theatergoers/, ", mostly from around here"], [/Mostly locals and regional fans/, ", mostly locals and regional fans"], [/[Aa] mix of locals, regional fans/, ", a mix of locals, regional fans and people traveling in"], [/Mostly locals(?=\.|$)/, ", mostly locals"]];
  // size: "big" for the day's largest groups (a couple of facts more), "small" for a few words only
  // about ten words of it. Cut in the middle of a list, its last two are joined ("history professors and teachers"), and half a list within a phrase goes ("older couples from church, senior-center and club groups")
  const few = (w) => {
    const l = w.split(", "), kept = [l[0]];
    for (const x of l.slice(1)) { if ([...kept, x].join(", ").split(" ").length > 11) break; kept.push(x); }
    const last = kept.length - 1;
    if (last && /^(?!(?:with|from|on|in|at|plus|mostly|likely|many|some|a|an|the|including)\b)[\w'&-]+(?: [\w'&-]+){0,3} and /.test(l[last + 1] || "")) {
      const cut = kept[last].replace(/ (?:from|for|in|of|on) [\w-]+$/, "");
      if (/^a mix of\b/.test(kept[last])) kept.pop();
      else if (cut !== kept[last]) kept[last] = cut;
      else if (/^[a-z'&-]+(?: [a-z'&-]+){0,2}$/.test(kept[last]) && !/^(?:mostly|likely|many|some|all|plus|with|from|on|in)\b| (?:and|in|mostly) /.test(kept[last])) kept.splice(last - 1, 2, `${kept[last - 1]} and ${kept[last]}`);
    }
    return kept.join(", ");
  };
  // turn: how many groups before it, so that each opens in its own words; before: the one just before it, whose sentence it may lean on; nth: its place
  // among several in a few words each, one right after the other
  // leans: is the sentence before this one still about who passes through? After "The ship gets back that morning.", "The same goes for ..." would say something else
  const ALONG = [["should come along, too", "likely came along, too"], ["are expected, too", "probably stopped by, too"], ["will likely stop by, too", "likely came by, too"]]; // family members
  function long(g, past, F = {}, size = "", turn = 0, before = null, nth = 0, leans = true, hour = 0) {
    const x = near(g), p = phrase(g, true, !!(x && x.spot)), N = cap(about(g.n)), t = g.text || "", will = x ? `${past ? "likely came" : "should come"} through${x.tier === 3 ? "" : " the market"}` : pass(past, turn);
    const said = (who, names) => { const w = `${who}${names || (who.match(/,(?!\d)/g) || []).length % 2 ? "," : ""}`; return nth ? goOn(past, nth, g.n, w, leans) : open(past, turn, g.n, w, x && x.tier === 3 ? "" : " the market"); }; // a name that opened with a comma closes with one
    if (g.kind === "everyday" || g.kind === "locals") p.what = `${N} ${before && everyday(before) ? "more" : "of the people at the market"} ${past ? "were" : "should be"} ${p.what}`;
    else if (x) p.what = beside(g, x, p.what, past);
    else if (/^(?:show|festival|parade|other)$/.test(g.kind) && g.i >= 0 && partsOf(g).some((a) => /in the Jackson Square group/.test(estimate(a)))) p.what += ", a few blocks from the market";
    // "About 105 of the people going to the Pelicans game against the New York Knicks should stop by"
    const names = !!(p.names && p.names.length), what = `${p.what.replace(/,$/, "")}${names ? `, ${join(p.names)}` : ""}`;
    const lead = everyday(g) ? what : x && g.kind === "tour" ? `${cap(what.replace(/, (?:which|who) /, " "))}, ${whole(g) ? `${about(g.n)} people in all` : `and ${about(g.n)} of them ${will}`}`
      : g.kind === "family" && !g.alone && before && /^(?:convention|meetings)$/.test(before.kind) ? `${N} of the ${what} ${ALONG[turn % 3][past ? 1 : 0]}` : said(people(g, past, { full: true, again: nth > 0, what: g.alone ? "family members traveling with convention-goers" : what }), names);
    if (g.kind === "everyday") {
      const age = t.match(/average age (\d+)/), inc = t.match(/average household income about \$([\d,]+)/), kids = /few have kids along/.test(t), first = t.match(/(about [a-z ]+?) are on their first trip to (\w+)/);
      const they = [age && `${past ? "were" : "are"} ${age[1]} years old on average`, inc && `${age ? "with" : "have"} an average household income of about $${inc[1]}`].filter(Boolean).join(", ");
      return [`${lead} from out of town.`, they && `They ${they}.`.replace(/^They are/, "They're"), first ? `${kids ? `Few ${past ? "had" : "have"} kids along, and ` : ""}${kids ? first[1] : cap(first[1])} ${past ? "were" : "are"} on their first trip to ${first[2]}.` : kids ? `Few ${past ? "had" : "have"} kids along.` : ""].filter(Boolean).join(" ");
    }
    if (g.kind === "locals") return F.vendor && F.vendor.own && /^(?:local|regional)$/.test(F.vendor.first.reach) ? `${lead}, your number one customers.` : `${lead}, who may be less likely to buy than the tourists, depending on your merchandise.`;
    if (g.kind === "school") return `${lead}. ${/mornings and middays/.test(t) ? `They ${past ? "came" : "come"} mostly in the morning and around midday. ` : ""}${facts(t, 1).join(" ")}`;
    const r = road(g, past, hour), stay = r ? ` ${turn % 2 ? `Keep your car off ${r.many ? "their routes" : "its route"} from ${r.from} on.` : `Don't park along ${r.many ? "their routes" : "its route"} from ${r.from} on.`}` : "";
    const does = effect(g, past, x);
    if (g.kind === "family") return `${lead}: ${who(g) || "spouses, partners and children"}.${does && size !== "small" ? ` ${does.text}` : ""}`;
    if (g.kind === "ship") return shipLong(g, past, size, will, said, nth);
    if (size === "small" && g.i >= 0 && !x) { const w = few(who(g)), one = facts(t, 1, 5)[0] || (does && does.w > 4 ? does.text : ""); return `${lead}${w ? `: ${w}` : ""}.${one ? ` ${one}` : ""}${stay}`; } // a few words, and what stands out most
    if (g.i < 0) return `${lead}.${g.parts && g.parts.length ? ` ${g.parts.filter((x) => !/^(?:Smaller|Family|Ocean cruisers)/.test(x.name)).slice(0, 3).map((x) => { const y = { ...g, i: 0, several: false, kind: kindOf(g.ev, x.name), name: x.name, text: x.text }; return `${cap(phrase(y).what)}: ${who(y)}. ${facts(x.text, 2).join(" ")}`.trim(); }).join(" ")}` : ""}`.trim();
    const w = who(g), from = w.includes("local") ? "" : (FROM.find(([re]) => re.test(bare(t))) || [])[1] || "", apart = from.startsWith(", mostly") && /\bmostly\b/.test(w), base = size === "big" ? 5 : size === "small" ? 0 : 3, known = (y) => !(/^Many drive in/.test(y) && /driving in for the day/.test(w));
    const first = `${lead}${w ? `: ${w}${apart ? "" : from}` : ""}.`, most = apart && `Most are ${from.slice(9)}.`.replace("Most are from", "Most come from");
    if (!x) return [first, most, does && does.text, ...facts(t, base).filter(known), stay.trim()].filter(Boolean).join(" ");
    // Near the market: everything there is, a couple of things more, or one thing more
    const more = extras(g, x, past, g.n), all = x.tier === 3, f = facts(t, all ? 99 : base), next = all ? [] : facts(t, 99).filter((y) => !f.includes(y));
    const take = all ? more : [...more.filter((y) => y.order <= 2), ...(most ? [{ order: 3, text: most }] : []), ...next.map((text) => ({ order: 5, text })), ...more.filter((y) => y.order > 2)].slice(0, x.tier);
    return [first, all && most, ...[...take, { order: 2.5, text: does.text }, ...f.map((text) => ({ order: 5, text }))].sort((a, b) => a.order - b.order).map((y) => y.text), stay.trim()].filter(Boolean).join(" ");
  }
  function shipLong(g, past, size, will, said, nth) {
    const x = ship(g), all = g.together, name = boat(g), t = g.text || "", N = cap(about(g.n)), [are, is, get, go] = past ? ["were", "was", "got off", "boarded"] : ["are", "is", "get off", "board"];
    if (all) return `${N} cruise guests ${will}, ${mostOf(g)}.`;
    if (g.i < 0) return `${said("of the guests from cruise ships")}.${g.parts && g.parts.length ? ` ${g.parts.filter((y) => !/^Ocean/.test(y.name)).slice(0, 3).map((y) => `${cap(bare(y.name))}: ${bare(y.text).split(/[;.](?:\s+|$)/)[0]}.`).join(" ")}` : ""}`;
    const lead = said(`of ${nth ? "those" : "the guests"} ${x.port ? `from the ${name}` : where({ g, ...x })}`);
    if (size === "small" && !x.port) return `${lead}.`;
    const own = bare(t).split(/[;.](?:\s+|$)/)[0].replace(/^about \d.*$/, "").replace(/^Carnival's (.*?) draw (.*)$/, "$2, on its $1").replace(/^cruise passengers of all ages$/, "people of all ages").replace(/^cruise passengers on/, "people on").replace(/(\d+)–(\d+)/g, "$1 to $2"), special = (bare(t).match(/The guests boarding are on (.+?)(?:\.|$)/) || [])[1];
    const moves = size === "small" && x.off ? "" : x.off ? `About ${say(x.off)} guests ${get} in the morning, and ${say(x.on) === say(x.off) ? "as many" : `about ${say(x.on)}`} ${go} in the afternoon.` : x.day ? `The ship ${is} in port for the day, so they ${past ? "had" : "have"} time to look around.` : x.sails ? `The ship ${past ? "sailed" : "sails"} that day.` : x.back ? `The ship ${past ? "got" : "gets"} back that morning.` : "";
    return `${lead}${own ? `: ${own}` : ""}.${size !== "small" && /Retirees are the age group/.test(t) ? " Retirees have the most savings of any age group." : ""}${moves ? ` ${moves}` : ""}${special ? ` Those boarding ${are} on ${special.replace(/:\s+/, ", ")}.` : ""}`;
  }
  // After the last ship: what holds for all of them
  function cruisers(all) { const m = all.map((g) => g.more || "").find((s) => /average age/.test(s)); if (!m) return ""; const a = m.match(/average age ([\d.]+)/), o = m.match(/(\d+)% of the port's cruise passengers come from out of state/); return a ? `Cruise passengers average about ${Math.round(a[1])} years old${o && int(o[1]) >= 88 && int(o[1]) <= 92 ? ", and nine in ten come from out of state" : ""}.` : ""; }

  // The details, in the order of the day's window: [{ gs: the groups, text }]. Every group is in them, however small (Adam, 8:55 AM:
  // "however small the crowd might be (even under 50 people) ... a couple extra details for the larger groups of the day, or a more
  // abbreviated mention of the smaller ones"): the two largest at length, those of the summary as they are, the others in a few
  // words, and the small ones of one listing together. Whatever is right by the market gets more, however small: see near()
  const LEANS = /^(?:The same goes|Add another|Another|Expect|(?:At the market, )?[Ll]ook for)\b|\b(?:pass(?:ed)? through|stop(?:ped)? (?:by|in)|c[oa]me (?:by|through)|visit(?:ed)?|drop(?:ped)? in)\b|\bexpected, too|\bcame, too/;
  function details(all, picks, F, past, hour = 0) {
    let turn = 0, before = null;
    const out = [], events = all.filter((g) => !everyday(g)), main = new Set([...picks.filter((g) => !g.together), ...events.filter((g) => g.i < 0)]), big = new Set([...events].sort((a, b) => b.n - a.n).slice(0, 2).filter((g) => g.n > LIMIT));
    const meets = all.some((g) => g.kind === "convention" || g.kind === "meetings"), river = (g) => /river cruise|small-ship|^Viking|^American /.test(`${g.name}: ${g.text}`);
    for (const g of all) {
      const size = everyday(g) || main.has(g) ? (big.has(g) ? "big" : "") : "small", x = g.kind === "family" && !meets ? { ...g, alone: true } : g, was = out[out.length - 1], few = size === "small" && !near(g), next = few && was && was.small && was.gs[0].ev === g.ev, leans = !next || LEANS.test(was.text.split(/(?<=[.!?])\s+(?=[A-Z])/).pop()), text = long(x, past, F, size, turn, before, next && g.kind !== "family" ? was.gs.length : 0, leans, hour);
      if (!everyday(g)) turn++;
      before = g;
      if (next) { // two ships in the same way: one sentence
        const a = ship(was.gs[was.gs.length - 1]), b = ship(g), same = g.kind === "ship" && ((a.left && b.left) || (a.soon && a.soon === b.soon));
        was.text = same ? `${was.text.replace(/\.$/, "")}, and ${about(g.n)} ${b.left ? "from" : "for"} the ${boat(g)}.` : `${was.text} ${text}`;
        was.gs.push(g);
      } else out.push({ gs: [g], text, small: few });
    }
    for (const x of out) if (x.gs.every((g) => { const s = g.kind === "ship" && g.i >= 0 && ship(g); return s && !s.port && (s.soon || s.left); })) x.text += past ? " They had the day free." : " They have the day free."; // before their cruise, or after it
    const last = out.map((x) => x.gs.some((g) => g.kind === "ship" && !river(g))).lastIndexOf(true), line = last < 0 ? "" : cruisers(all);
    if (line) out[last].text += ` ${line}`;
    const again = varied();
    for (const x of out) x.text = again(x.text);
    return out;
  }
  // What holds for several of a day's crowds is said in other words each time: a sentence she has just used gives way to the next one like it
  const LIKE = [ // the same thing said several ways; # is a number, kept as it is
    ["They have the day free.", "Their day is free, too.", "They're free all day as well.", "Nothing else is on their schedule that day."],
    ["They had the day free.", "Their day was free, too.", "They were free all day as well.", "Nothing else was on their schedule that day."],
    ["They have the whole day free.", "They have all day to themselves, too.", "Their whole day is open."],
    ["They had the whole day free.", "They had all day to themselves, too.", "Their whole day was open."],
    ["About # guests get off in the morning, and as many board in the afternoon.", "Around # leave the ship in the morning, and just as many come aboard in the afternoon.", "In the morning about # guests disembark, and as many get on in the afternoon."],
    ["About # guests got off in the morning, and as many boarded in the afternoon.", "Around # left the ship in the morning, and just as many came aboard in the afternoon.", "In the morning about # guests disembarked, and as many got on in the afternoon."],
    ["About # guests get off in the morning, and about # board in the afternoon.", "Around # leave the ship in the morning, and about # come aboard in the afternoon.", "In the morning about # guests disembark, and about # get on in the afternoon."],
    ["About # guests got off in the morning, and about # boarded in the afternoon.", "Around # left the ship in the morning, and about # came aboard in the afternoon.", "In the morning about # guests disembarked, and about # got on in the afternoon."],
    ["The ship is in port for the day, so they have time to look around.", "That one stays for the day, too, so there's time to look around.", "It's in port all day as well."],
    ["The ship was in port for the day, so they had time to look around.", "That one stayed for the day, too, so there was time to look around.", "It was in port all day as well."],
    ["Most of them are in sessions while the market is open.", "Their sessions run through most of the market day, too.", "They'll be busy with meetings for most of the day as well."],
    ["Most of them were in sessions while the market was open.", "Their sessions ran through most of the market day, too.", "They were busy with meetings for most of the day as well."],
    ["Many have been here before.", "A lot of them know the city already.", "These are mostly repeat visitors, too."],
    ["Many are likely here for the first time.", "For a lot of them, it's probably a first visit.", "They're likely new to the city, too."],
    ["For many it's likely a first visit.", "A lot of them are probably here for the first time.", "They're likely new to the city, too."],
    ["That's an easy walk to the market, before or after.", "It's close enough to walk over, before or after.", "The market is just a few steps away from there, too."],
    ["That was an easy walk to the market, before or after.", "It was close enough to walk over, before or after.", "The market was just a few steps away from there, too."],
    ["About # people are expected there in all.", "In all, around # are expected there.", "The whole event should draw about #."],
    ["About # people were expected there in all.", "In all, around # were expected there.", "The whole event was to draw about #."],
    ["About #% are women.", "Women make up around #%.", "Roughly #% of them are women."],
    ["About #% are men.", "Men make up around #%.", "Roughly #% of them are men."],
    ["They're mostly men.", "Those are mostly men, too.", "Men are the larger part there as well."],
    ["Most come from far away.", "They've come a long way, too.", "Most of them live far from here."],
    ["Many drive in for the day.", "A lot of them come by car for the day, too.", "Those are day trips for many, too."],
  ].map((L) => ({ re: new RegExp(L[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/#/g, "([\\d,]+)"), "g"), L }));
  function varied() {
    const used = new Map();
    return (text) => LIKE.reduce((t, x) => t.replace(x.re, (m, ...n) => { const k = used.get(x) || 0; used.set(x, k + 1); let i = 0; return k ? x.L[k % x.L.length].replace(/#/g, () => n[i++]) : m; }), text);
  }

  return { list, picked, good, summary, closeBy, parking, named, details, short, long, everyday, phrase, madeOf, say, _acts: acts, _bare: bare, _near: near, _effect: effect, _partsOf: partsOf };
})();
