// The parades on the calendar: when each one starts, and the route it takes, for the Traffic & Weather page and a day's window
// (assets/traffic.js) and for Claudia (assets/crowds.js). Adam, 2026-12-31, 7:46 AM: "when mentioning an upcoming parade, Claudia might
// verbally mention not to park along the parade route, starting two hours before.  If possible, it would be helpful to also have a link in
// the parade's listing to a map of the planned route."
//  - The big parades: the city's own lines for 2026 (Routewise), thinned out. Several krewes share a route.
//  - In the Quarter and the Marigny: the published turns, followed along the city's list of streets. Where each comes from, and the tool that
//    draws them: calendar-sources, calendar-tests/parade-routes/trace.py.
//  - Once the city has this season's line for a parade, that one is shown instead, without a change here (assets/traffic.js asks for it).
// A parade whose route isn't known gets no map: Krewe du Vieux and krewedelusion changed theirs in 2026, and nobody published every turn;
// Red Beans never settles on one.
const Routes = (() => {
  const LINE = { // latitude first
    joan: [[29.95262,-90.0642],[29.95428,-90.06667],[29.95662,-90.06457],[29.95592,-90.06353],[29.95865,-90.06106],[29.95961,-90.05956],[29.96062,-90.06099],[29.96217,-90.0596],[29.96113,-90.05809]],
    mosaique: [[29.96133,-90.06761],[29.95949,-90.06489],[29.96262,-90.06208],[29.962,-90.06118],[29.95887,-90.06399],[29.95827,-90.06309],[29.95984,-90.06169]],
    sugar: [[29.96656,-90.05682],[29.96195,-90.05649],[29.96177,-90.05653],[29.96155,-90.05666],[29.96104,-90.05718],[29.95957,-90.05963],[29.95865,-90.06106],[29.95834,-90.06136],[29.95505,-90.06431],[29.95128,-90.06605]],
    chewbacchus: [[29.96894,-90.05023],[29.96855,-90.05671],[29.96262,-90.05652],[29.96254,-90.05768],[29.96246,-90.05768],[29.95877,-90.06102],[29.9587,-90.06099],[29.95438,-90.06497]],
    boheme: [[29.96278,-90.05393],[29.96475,-90.05409],[29.96445,-90.05897],[29.96045,-90.06258],[29.95914,-90.06068],[29.95877,-90.06102],[29.9587,-90.06099],[29.95834,-90.06136],[29.95505,-90.06431],[29.95128,-90.06605],[29.95009,-90.06432]],
    cork: [[29.95723,-90.06547],[29.95489,-90.06756],[29.95549,-90.06846],[29.95949,-90.06489],[29.95827,-90.06309],[29.95741,-90.06387],[29.95801,-90.06477],[29.95567,-90.06686],[29.95628,-90.06775]],
    barkus: [[29.96133,-90.06761],[29.96212,-90.0669],[29.96149,-90.06598],[29.9607,-90.06668],[29.96009,-90.06578],[29.96088,-90.06508],[29.95966,-90.06329],[29.95843,-90.06439],[29.96086,-90.06802]],
    bosom: [[29.95704,-90.06707],[29.95949,-90.06489],[29.95887,-90.06399],[29.95411,-90.06826],[29.95471,-90.06915],[29.95628,-90.06775]],
    napoleon: [[29.91716,-90.10097],[29.92641,-90.10193],[29.92691,-90.09557],[29.92704,-90.09483],[29.92736,-90.09364],[29.92866,-90.09005],[29.92898,-90.08931],[29.93338,-90.08154],[29.93522,-90.07874],[29.9362,-90.07752],[29.94289,-90.07255],[29.94293,-90.07224],[29.94307,-90.07205],[29.94328,-90.07196],[29.94353,-90.07201],[29.94366,-90.07212],[29.94376,-90.07233],[29.95215,-90.06984],[29.9531,-90.06916],[29.95103,-90.06615],[29.95002,-90.06658],[29.94885,-90.06694]],
    magazine: [[29.92083,-90.10135],[29.92641,-90.10193],[29.92682,-90.09653],[29.92704,-90.09483],[29.92736,-90.09364],[29.92866,-90.09005],[29.92923,-90.08885],[29.93305,-90.08207],[29.93522,-90.07874],[29.9362,-90.07752],[29.94289,-90.07255],[29.94293,-90.07224],[29.94317,-90.07199],[29.94338,-90.07196],[29.94353,-90.07201],[29.94366,-90.07212],[29.94376,-90.07233],[29.95215,-90.06984],[29.9531,-90.06916],[29.95103,-90.06615],[29.95002,-90.06658],[29.94885,-90.06694]],
    jefferson: [[29.92088,-90.11502],[29.92045,-90.11209],[29.92031,-90.10798],[29.92083,-90.10135],[29.92641,-90.10193],[29.9269,-90.09556],[29.92736,-90.09364],[29.92864,-90.0901],[29.92921,-90.08889],[29.93305,-90.08207],[29.93524,-90.07869],[29.93621,-90.07751],[29.94287,-90.0726],[29.94296,-90.07218],[29.94313,-90.07201],[29.94336,-90.07194],[29.94348,-90.07197],[29.94361,-90.07205],[29.94377,-90.07234],[29.95222,-90.06981],[29.95309,-90.06917],[29.95102,-90.06614],[29.95003,-90.06655],[29.94888,-90.06693]],
    iris: [[29.93141,-90.10268],[29.92639,-90.10217],[29.92682,-90.09653],[29.92704,-90.09483],[29.92736,-90.09364],[29.92866,-90.09005],[29.92898,-90.08931],[29.93305,-90.08207],[29.93522,-90.07874],[29.9362,-90.07752],[29.94289,-90.07255],[29.94293,-90.07224],[29.94317,-90.07199],[29.94338,-90.07196],[29.94353,-90.07201],[29.94366,-90.07212],[29.94376,-90.07233],[29.95215,-90.06984],[29.9531,-90.06916],[29.95103,-90.06615],[29.95002,-90.06658],[29.94885,-90.06694]],
    thoth: [[29.91751,-90.1233],[29.91819,-90.12536],[29.91867,-90.12652],[29.92321,-90.12438],[29.92243,-90.12249],[29.92192,-90.12068],[29.92119,-90.11706],[29.92045,-90.11209],[29.92031,-90.10798],[29.92083,-90.10135],[29.92641,-90.10193],[29.9269,-90.09556],[29.92736,-90.09364],[29.92864,-90.0901],[29.92921,-90.08889],[29.93305,-90.08207],[29.93524,-90.07869],[29.93621,-90.07751],[29.94287,-90.0726],[29.94296,-90.07218],[29.94313,-90.07201],[29.94336,-90.07194],[29.94348,-90.07197],[29.94361,-90.07205],[29.94377,-90.07234],[29.95222,-90.06981],[29.9531,-90.06916],[29.95102,-90.06614],[29.95003,-90.06655],[29.94869,-90.06698]],
    zulu: [[29.94496,-90.08995],[29.93406,-90.08052],[29.93522,-90.07874],[29.9362,-90.07752],[29.94289,-90.07255],[29.94293,-90.07224],[29.94317,-90.07199],[29.94338,-90.07196],[29.94353,-90.07201],[29.94366,-90.07212],[29.94376,-90.07233],[29.95222,-90.06981],[29.95309,-90.06917],[29.95488,-90.07193],[29.95611,-90.07364],[29.9598,-90.07031],[29.96022,-90.07008],[29.9604,-90.07005],[29.96069,-90.07012],[29.96176,-90.07091],[29.96272,-90.0712],[29.96308,-90.07149],[29.9632,-90.07138],[29.97077,-90.08272]],
    rex: [[29.94007,-90.10357],[29.92639,-90.10218],[29.9269,-90.09556],[29.92736,-90.09364],[29.9286,-90.09024],[29.92882,-90.09022],[29.92934,-90.08902],[29.9315,-90.08517],[29.93321,-90.08217],[29.9342,-90.08064],[29.93406,-90.0805],[29.93524,-90.07869],[29.93621,-90.07751],[29.94287,-90.0726],[29.94296,-90.07218],[29.94313,-90.07201],[29.94336,-90.07194],[29.94348,-90.07197],[29.94361,-90.07205],[29.94377,-90.07234],[29.95222,-90.06981],[29.95309,-90.06917],[29.95102,-90.06614]],
    trucks: [[29.94007,-90.10357],[29.92639,-90.10217],[29.92691,-90.09557],[29.92704,-90.09483],[29.92736,-90.09364],[29.92866,-90.09005],[29.92898,-90.08931],[29.93338,-90.08154],[29.93522,-90.07874],[29.9362,-90.07752],[29.94289,-90.07255],[29.94293,-90.07224],[29.94307,-90.07205],[29.94328,-90.07196],[29.94353,-90.07201],[29.94366,-90.07212],[29.94376,-90.07233],[29.95215,-90.06984],[29.95303,-90.06922],[29.95785,-90.07616]],
  };
  const USUAL = "This is its usual route. 2027's isn't confirmed yet.", CITY = "This is 2026's route, from the city. 2027's isn't out yet.";
  // is: what the calendar calls it; city: its name on the city's list, where that's another one
  const ALL = [
    { is: /joan of arc|jeanne d.arc/i, line: "joan", note: "This is the krewe's plan for 2027. The police still have to approve it." },
    { is: /mosa[iï]que/i, line: "mosaique", note: "The krewe has announced where it starts and ends in 2027. The streets between are its usual ones." },
    { is: /sugar bowl/i, line: "sugar", note: "This is its usual route, with the blocks on Elysian Fields where it lines up. In past years the city banned parking along it from 8 AM." },
    { is: /chewbacchus/i, line: "chewbacchus", note: "This is its usual route. In 2026 it went behind the French Market, along N. Peters, because of work on Decatur. 2027's isn't confirmed yet." },
    { is: /boh[eè]me/i, line: "boheme", note: USUAL },
    { is: /krewe of cork/i, line: "cork", note: USUAL },
    { is: /barkus/i, line: "barkus", note: USUAL },
    { is: /bosom/i, line: "bosom", note: USUAL },
    { is: /krewe du vieux/i }, { is: /krewedelusion/i }, { is: /red beans/i }, { is: /dead beans/i },
    ...[["pontchartrain", "napoleon"], ["legion of mars", "napoleon"], ["choctaw", "napoleon"], ["freret", "napoleon"], ["tucks", "napoleon"], ["bacchus", "napoleon"], ["orpheus", "napoleon"], ["cleopatra", "napoleon"],
      ["femme fatale", "magazine"], ["pygmalion", "magazine"], ["oshun", "magazine"], ["chaos", "magazine"], ["babylon", "magazine"], ["proteus", "magazine"],
      ["sparta", "jefferson"], ["carrollton", "jefferson"], ["king arthur", "jefferson"], ["okeanos", "jefferson"], ["mid-city", "jefferson"], ["druids", "jefferson"], ["alla", "jefferson"], ["muses", "jefferson"], ["hermes", "jefferson"], ["d.etat", "jefferson"], ["morpheus", "jefferson"],
      ["iris", "iris"], ["thoth", "thoth"], ["zulu", "zulu"], ["rex", "rex"], ["elks", "trucks"], ["crescent city", "trucks"]].map(([name, line]) => ({ is: new RegExp(`\\b${name}\\b`, "i"), line, note: CITY })),
  ];
  // ---------------------------------------------------------------- a listing's parades
  const CLOCK = /\b(\d{1,2})(?::(\d\d))?(?:\s*[–-]\s*\d{1,2}(?::\d\d)?)?\s*([AP])M\b|\bnoon\b/i;
  const clock = (t) => { const m = CLOCK.exec(String(t || "")); return !m ? null : m[1] ? (Number(m[1]) % 12) + (/p/i.test(m[3]) ? 12 : 0) + Number(m[2] || 0) / 60 : 12; };
  // [{ name, who, at, clear, walk, routes, missing }], one for each route a listing holds: the title's, or, where the notes have several, each part's.
  //  who: the krewes, where the name doesn't say them ("Uptown parades"); many: more than one parade
  //  at: when the first of them starts, as an hour (19.5 is 7:30 PM), or null; clear: from when its route has to be empty, two hours before
  //  walk: a private second line, which only stops the traffic as it passes
  //  routes: [{ d: its lines, note, now }], each different one once; now: it's this season's own, from the city. missing: one of them isn't known
  // theirs: the city's lines for the parades to come, [{ name, at, d }]
  function parts(ev, theirs = []) {
    const title = String(ev.title || "").replace(/^Parades?:\s*/i, ""), walk = /second[- ]?line/i.test(title), whole = clock(/^\d/.test(String(ev.impactWindow || "").trim()) ? ev.impactWindow : "");
    const L = String(ev.notes || "").split("•").slice(1).map((s) => ({ name: (s.trim().match(/^(.*?):\s*about [\d,]+/) || [])[1] || "", at: clock((s.match(/Timing:([\s\S]*?)(?:Market estimate|$)/) || [])[1]) })).filter((x) => x.name);
    const uptown = (x) => /uptown route/i.test(x.name), who = (x) => (uptown(x) ? (x.name.match(/\((.*)\)$/) || [])[1] || "" : "");
    const all = L.length > 1 ? L.map((x) => ({ name: uptown(x) ? "Uptown parades" : x.name, who: who(x), at: x.at, text: x.name })) : [{ name: title, who: L[0] && /^uptown/i.test(title) ? who(L[0]) : "", at: whole === null && L[0] ? L[0].at : whole, text: `${title} · ${L[0] ? L[0].name : ""}` }];
    return all.map(({ name, who: w, at, text }) => ({ name, who: w, many: /parades$|, | and /i.test(w || name.replace(/ \(.*$/, "")) && !walk, at, clear: at === null || walk ? null : at - 2, walk, ...(walk ? { routes: [], missing: false } : lines(text, ev.startDate, theirs)) }));
  }
  function lines(text, day, theirs) {
    const out = new Map(), noon = Date.parse(`${day}T18:00:00Z`);
    let missing = false;
    for (const p of ALL) {
      if (!p.is.test(text)) continue;
      const now = theirs.find((r) => p.is.test(r.name) && Math.abs(r.at - noon) < 36 * 3600e3);
      if (now) out.set(now.name, { d: now.d, now: true, note: `This is ${day.slice(0, 4)}'s route, from the city.` });
      else if (p.line) out.set(p.line, { d: [LINE[p.line]], now: false, note: p.note });
      else missing = true;
    }
    return { routes: [...out.values()], missing };
  }
  // What to say under a map of them
  const note = (routes) => (routes.length < 2 ? (routes[0] || {}).note || "" : routes.every((r) => r.now) ? "These are this season's routes, from the city." : routes.some((r) => r.now) ? "Some of these are 2026's routes. 2027's aren't all out yet." : "These are 2026's routes, from the city. 2027's aren't out yet.");
  return { parts, note, clock, _LINE: LINE, _ALL: ALL };
})();
