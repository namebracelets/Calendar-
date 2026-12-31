// The test copy (test.html), for trying new features before vendors see them (Adam, 2026-12-26, 7:37 PM: "yes, please create a
// test link, so I can try everything out as we create each feature"). Loaded before everything else on that page only:
//  - What the calendar saves goes under names of its own (fmtest: in place of fm:), starting each time as a fresh copy of
//    this device's real saved days, so nothing done here changes them.
//  - Reports, sales details and recovery codes given here go nowhere. A question to Ask AI is really asked, each under a
//    new ID starting with "test-", so it isn't held to one a day (every question still counts toward the day's total).
//  - The red TEST COPY tab at the bottom switches what a vendor would see.
(() => {
  const P = "fmtest:", S = Storage.prototype, real = { get: S.getItem, set: S.setItem, del: S.removeItem };
  const mine = (st, k) => (st === localStorage && /^fm:/.test(k) ? P + String(k).slice(3) : k);
  const OWN = ["asks", "claudia", "faq", "radio", "view"]; // kept from one visit to the test copy to the next
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(P) && !OWN.includes(k.slice(P.length))) real.del.call(localStorage, k);
    for (const k of Object.keys(localStorage)) if (k.startsWith("fm:") && !["fm:asks", "fm:claudia", "fm:faq", "fm:outbox", "fm:radio"].includes(k)) real.set.call(localStorage, P + k.slice(3), real.get.call(localStorage, k));
  } catch { /* storage blocked */ }
  S.getItem = function (k) { return real.get.call(this, mine(this, k)); };
  S.setItem = function (k, v) { return real.set.call(this, mine(this, k), v); };
  S.removeItem = function (k) { return real.del.call(this, mine(this, k)); };

  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const view = () => { try { return localStorage.getItem("fm:view") === "app" ? "app" : "browser"; } catch { return "browser"; } }; // browser or app
  const visits = () => { try { if (localStorage.getItem("fm:vendorId")) { localStorage.setItem("fm:visits", JSON.stringify({ n: 9, last: day() })); localStorage.setItem("fm:checkinDay", JSON.stringify(day())); } } catch { /* storage blocked */ } };
  visits(); // the daily question doesn't come up here: an answer meant for the real calendar would be lost

  const send = window.fetch, ok = (body) => Promise.resolve(new Response(body, { status: 200, headers: { "Content-Type": "application/json" } }));
  window.fetch = function (to, o) {
    const u = String((to && to.url) || to);
    if (/^https:\/\/docs\.google\.com\/forms\//.test(u)) return ok("");
    if (/^https:\/\/script\.google\.com\//.test(u) && o && typeof o.body === "string") {
      let b = null;
      try { b = JSON.parse(o.body); } catch { /* sent as it is */ }
      if (b && b.action === "ask") return send.call(window, to, { ...o, body: JSON.stringify({ ...b, vendorId: `test-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}` }) });
      if (b && ["claim", "details", "asked"].includes(b.action)) return ok('{"ok":true}'); // asked: one more for an FAQ; what's tried here doesn't count
    }
    return send.apply(window, arguments);
  };

  addEventListener("DOMContentLoaded", () => {
    AppMode.hasApp = () => view() === "app"; // as if in the browser, unless "With the app installed" is picked
    // Another question whenever Adam likes
    const win = document.getElementById("checkin-modal"), again = document.createElement("button");
    again.type = "button";
    again.textContent = "Ask another question (test copy only)";
    again.style.cssText = "display:block;width:100%;min-height:44px;margin:8px 0 40px;border:2px dashed #b91c1c;border-radius:12px;background:#fff;color:#b91c1c;font-weight:700;font-size:15px;cursor:pointer";
    again.addEventListener("click", () => {
      localStorage.removeItem("fm:asks");
      Redesign.askHome();
      win.querySelector('[data-rd="ask-own"]')?.click();
    });
    new MutationObserver(() => {
      const note = win.querySelector('[data-rd-askwin="answer"] .rd-ask-read > div:last-child > p:last-of-type');
      if (note && !again.isConnected) note.after(again);
    }).observe(win, { childList: true, subtree: true });

    // The tab and its panel
    const st = document.createElement("style");
    st.textContent = `#tc-tab { position: fixed; z-index: 95; left: 50%; bottom: 0; transform: translateX(-50%); padding: 3px 14px 2px; border: 0; border-radius: 9px 9px 0 0; background: #b91c1c; color: #fff; font: 700 11px/1.4 system-ui, sans-serif; letter-spacing: .06em; cursor: pointer; }
      body:has(#tw-big:not([hidden])) #tc-tab { display: none; } /* the whole-screen map has its times and its key down there (seen on 2026-12-30: the tab hid them) */
      #tc-tab::before { content: ""; position: absolute; left: -10px; right: -10px; bottom: 0; height: 34px; }
      #tc-panel { position: fixed; z-index: 96; left: 50%; bottom: 26px; transform: translateX(-50%); width: min(360px, calc(100vw - 20px)); max-height: calc(100vh - 60px); overflow-y: auto; padding: 14px 16px; border-radius: 16px; background: #fff; color: #1c1917; box-shadow: 0 12px 40px rgba(0,0,0,.4); font: 400 14px/1.45 system-ui, sans-serif; }
      #tc-panel[hidden] { display: none; }
      #tc-panel p { margin: 0 0 10px; }
      #tc-panel b { display: block; margin: 0 0 6px; }
      #tc-panel .tc-row { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-bottom: 12px; }
      #tc-panel button { min-height: 44px; padding: 4px 8px; border: 1px solid #d6d3d1; border-radius: 10px; background: #fafaf9; color: #1c1917; font: 600 13px/1.25 system-ui, sans-serif; cursor: pointer; }
      #tc-panel button[aria-pressed="true"] { background: #b91c1c; border-color: #b91c1c; color: #fff; }
      #tc-panel .tc-wide { display: block; width: 100%; margin-top: 6px; }`;
    document.head.appendChild(st);
    const tab = document.createElement("button"), panel = document.createElement("div");
    tab.id = "tc-tab"; tab.type = "button"; tab.textContent = "TEST COPY"; tab.setAttribute("aria-expanded", "false");
    panel.id = "tc-panel"; panel.hidden = true;
    panel.innerHTML = `<p>Nothing links to this page, so vendors won't run into it. Nothing you do here changes your real calendar, and reports you give here aren't sent.</p>
      <b>Show the calendar as it looks:</b><div class="tc-row"><button type="button" data-view="browser">In the browser</button><button type="button" data-view="app">With the app installed</button></div>
      <b>Show the little street in:</b><div class="tc-row"><button type="button" data-sky="">The real weather</button><button type="button" data-sky="sun">Sunshine</button><button type="button" data-sky="rain">Rain</button><button type="button" data-sky="night">A clear night</button></div>
      <p id="tc-her" style="margin-top:10px"></p>
      <p id="tc-voice"></p>
      <p id="tc-oz"></p>
      <p id="tc-tw"></p>
      <button type="button" class="tc-wide" data-meet>Meet Claudia over, as on a first visit</button>
      <button type="button" class="tc-wide" data-fresh>Forget Claudia's voice and my test questions</button>
      <button type="button" class="tc-wide" data-oz>Start WWOZ over, as on a first visit</button>
      <button type="button" class="tc-wide" data-home>Go to the real calendar</button>`;
    document.body.append(panel, tab);
    // GET THE APP or SHARE THE APP at the bottom, as picked here
    const links = () => {
      const app = view() === "app";
      document.documentElement.classList.toggle("in-app", app);
      document.querySelectorAll("[data-get-app]").forEach((e) => e.classList.toggle("hidden", app));
      document.querySelectorAll("[data-share-app]").forEach((e) => e.classList.toggle("hidden", !app));
    };
    const show = () => panel.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === view())));
    show();
    // Is Claudia moving, and if not, why not? (Adam, 2026-12-28: "Claudia is frozen")
    const her = () => {
      const s = typeof AskClaudia === "undefined" ? {} : AskClaudia._status();
      panel.querySelector("#tc-her").textContent = (s.alive ? "Claudia is moving." : s.why ? `Claudia is holding still because ${s.why}.` : s.up ? "Claudia is resting, because nobody can see her right now." : "Claudia is still loading, or this month has no room for her.") + (s.times && s.times.length ? ` (${s.times.join(", ")})` : "");
    };
    // Is her voice here, and how long did it take her to start? (Adam, 2026-12-29: "she didn't say anything")
    const voice = async () => {
      if (typeof AskClaudia === "undefined") return;
      const here = await AskClaudia.onDevice(), g = typeof Guide === "undefined" ? {} : Guide._status(), v = AskClaudia._status().voice || {};
      panel.querySelector("#tc-voice").textContent = (v.ok === false ? "Her voice doesn't run in this browser." : here ? "Her voice is on this device." : `Her voice is still on its way to this device (${Math.round(AskClaudia._here())}%). It comes by itself.`) + (v.simple ? " It's the simpler one, because this device can't run the other." : "")
        + (g.took ? ` The last day she read, her first word came ${(g.took / 1000).toFixed(1)} seconds after the tap.` : "") + (g.ended && !["spoken", "stopped"].includes(g.ended) ? ` The last reading ended with: ${g.ended}.` : "") + (v.speed ? ` (${v.speed.toFixed(2)})` : "");
    };
    // Is WWOZ playing, and if not, why not?
    const oz = () => {
      const r = typeof Radio === "undefined" ? null : Radio._status();
      if (r) panel.querySelector("#tc-oz").textContent = r.state === "on" ? "WWOZ is playing." : r.state === "wait" ? `WWOZ is connecting.${r.last ? ` (${r.last})` : ""}`
        : r.chosen === 0 ? "WWOZ is off, because the music note was turned off here." : r.chosen === undefined ? "WWOZ is off until the music note is tapped."
        : r.last === "waiting for a tap" ? "WWOZ was on last time, so it starts with the first tap: browsers allow no sound before one."
        : !r.wanted ? "WWOZ waits for a tap on the music note, because this phone's data saver is on." : `WWOZ is off${r.last ? `: ${r.last}` : ""}.`;
    };
    // Which of the Traffic & Weather page's sources answered?
    const tw = () => {
      if (typeof Traffic === "undefined") return;
      const h = Traffic._how(), n = (v, what) => (typeof v === "number" ? `${v} ${what}` : v === undefined ? "not asked yet" : `no answer (${v})`);
      panel.querySelector("#tc-tw").textContent = `Traffic & Weather: the city's reports: ${n(h.city, "listed")}. The state's: ${n(h.state, "listed")}. Parade routes: ${n(h.routes, "today or tomorrow")}. Radar: ${h.radar || "not opened yet"}. Temperature from: ${h.weather}.`;
    };
    const SKY = { sun: { night: false, rain: false, cloudy: false, line: "Dry today" }, rain: { night: false, rain: true, cloudy: false, line: "Rain now" }, night: { night: true, rain: false, cloudy: false, line: "Dry tonight" } };
    const open = (v) => { if (v) { her(); voice(); oz(); tw(); } panel.hidden = !v; tab.setAttribute("aria-expanded", String(v)); };
    tab.addEventListener("click", () => open(panel.hidden));
    document.addEventListener("click", (e) => { if (!panel.hidden && !e.target.closest("#tc-panel, #tc-tab")) open(false); }, true);
    panel.addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.view) { localStorage.setItem("fm:view", b.dataset.view); visits(); show(); links(); open(false); window.fitToScreen(); return Floaters.place(); }
      if ("sky" in b.dataset) { Traffic._pretend(SKY[b.dataset.sky] || null); return open(false); }
      if ("meet" in b.dataset) { // what she has said here before is forgotten; her voice stays on the device
        const c = JSON.parse(localStorage.getItem("fm:claudia") || "{}");
        for (const k of ["hi", "events", "sales", "voice", "aloud", "auto", "on"]) delete c[k];
        localStorage.setItem("fm:claudia", JSON.stringify(c));
        return location.reload();
      }
      if ("fresh" in b.dataset) {
        localStorage.removeItem("fm:asks");
        localStorage.removeItem("fm:claudia");
        localStorage.removeItem("fm:faq");
        try { for (const k of await caches.keys()) if (k.startsWith("claudia-voice")) await caches.delete(k); } catch { /* none kept */ }
        return location.reload();
      }
      if ("oz" in b.dataset) { localStorage.removeItem("fm:radio"); return location.reload(); }
      if ("home" in b.dataset) location.href = "./";
    });
    window.fitToScreen();
    Floaters.place();
    setTimeout(() => { links(); window.fitToScreen(); Floaters.place(); }); // after the calendar's own (assets/appmode.js)
  });
})();
