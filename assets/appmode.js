// The app on the home screen (Adam, 2026-12-24). Loaded first on the calendar and on the "Get the app" page (app/).
//  - Tells the home-screen app from the browser: the "Get The App" link shows only in the browser (Adam, 2:35 PM: "if a
//    user initially chooses to use the browser version but changes their mind later, there is an easy path to switch").
//  - Brings a vendor's saved days into the iPhone app. On iPhones the home-screen app keeps its own storage, separate
//    from Safari's, but Safari copies the site's cookies into it when it's added (iOS 17.2 and later). So the "Get the
//    app" page puts the vendor's saved days into short-lived cookies just before they're added (writeCarry), and the
//    app's first launch moves them into its own storage and deletes the cookies (below). Android and computers share
//    the browser's storage, so nothing is needed there. If the cookies don't arrive, the usual "Have you used this
//    calendar before?" question restores from a recovery code.
//  - Registers the offline copy (sw.js): network first, the last saved copy when offline.
const AppMode = (() => {
  const base = new URL("..", document.currentScript ? document.currentScript.src : location.href).pathname; // /Calendar-/
  const standalone = () => window.__fmStandalone === true // tests
    || ["standalone", "fullscreen", "minimal-ui"].some((m) => matchMedia(`(display-mode: ${m})`).matches)
    || navigator.standalone === true;

  // ---------------------------------------------------------------- carrying saved days into the iPhone app
  // What's carried: the vendor's ID, answers, sales details, recovery code and where they are in the setup and the
  // tutorial; not caches (weather, summaries) or Ask AI's history. Answers go in a compact form (about 20 characters
  // each), the rest as saved. Everything here is anonymous.
  const KEEP = ["fm:vendorId", "fm:details", "fm:detailsSent", "fm:code", "fm:codeAsked", "fm:setup", "fm:setupDay", "fm:tutorialSeen",
    "fm:tourCalendarsSeen", "fm:visits", "fm:checkinDay", "fm:caughtUp", "fm:outbox"];
  const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const CHUNK = 3800, DAY = 86400;
  const parse = (s, d = null) => { try { return JSON.parse(s); } catch { return d; } };

  function pack() {
    const keep = {};
    for (const k of KEEP) { const v = localStorage.getItem(k); if (v !== null) keep[k] = v; }
    if (keep["fm:outbox"] && keep["fm:outbox"].length > 2000) delete keep["fm:outbox"]; // a long queue stays in the browser
    const versions = [];
    const answers = Object.values(parse(localStorage.getItem("fm:answers"), {}) || {}).filter((x) => x && /^\d{4}-\d\d-\d\d$/.test(x.date)).map((x) => {
      let vi = versions.indexOf(x.version);
      if (vi < 0) vi = versions.push(x.version) - 1;
      const at = Date.parse(x.at);
      return [x.date.replace(/-/g, ""), x.answer === "didn't work" ? "x" : String(x.answer), x.timing === "same day" ? "s" : "l", vi, Number.isFinite(at) ? Math.round(at / 1000).toString(36) : ""].join("|");
    });
    return JSON.stringify({ k: keep, a: answers.join(","), v: versions });
  }
  function unpack(text) {
    const o = parse(text);
    if (!o || typeof o.k !== "object") return false;
    for (const [k, v] of Object.entries(o.k)) if (KEEP.includes(k) && typeof v === "string") localStorage.setItem(k, v);
    const vid = parse(o.k["fm:vendorId"], o.k["fm:vendorId"] || null), answers = {};
    for (const row of String(o.a || "").split(",")) {
      const [d, a, t, vi, at] = row.split("|");
      if (!/^\d{8}$/.test(d || "")) continue;
      const date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, day = new Date(`${date}T12:00:00`);
      answers[date] = { vendorId: vid, date, answer: a === "x" ? "didn't work" : a, weekday: WEEKDAY[day.getDay()], month: MONTH[day.getMonth()],
        timing: t === "s" ? "same day" : "looking back", version: (o.v || [])[Number(vi)] ?? null,
        at: at ? new Date(parseInt(at, 36) * 1000).toISOString() : `${date}T23:00:00.000Z` };
    }
    if (Object.keys(answers).length) localStorage.setItem("fm:answers", JSON.stringify(answers));
    return true;
  }
  const cookieOpts = (maxAge) => `; Path=${base}; Max-Age=${maxAge}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  // The "Get the app" page calls this when it opens and again when "Add to my home screen" is tapped (on iPhones only)
  function writeCarry() {
    if (!localStorage.getItem("fm:vendorId") && !localStorage.getItem("fm:tutorialSeen")) return 0; // nothing saved yet
    const s = encodeURIComponent(pack()), n = Math.ceil(s.length / CHUNK);
    for (let i = 0; i < n; i++) document.cookie = `fmc${i}=${s.slice(i * CHUNK, (i + 1) * CHUNK)}${cookieOpts(DAY)}`;
    document.cookie = `fmcn=${n}${cookieOpts(DAY)}`;
    return s.length;
  }
  const cookies = () => Object.fromEntries(document.cookie.split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf("="); return [c.slice(0, i), c.slice(i + 1)]; }));
  function clearCarry() {
    const c = cookies(), n = Number(c.fmcn) || 0;
    for (let i = 0; i < Math.max(n, 8); i++) if (`fmc${i}` in c) document.cookie = `fmc${i}=${cookieOpts(0)}`;
    if ("fmcn" in c) document.cookie = `fmcn=${cookieOpts(0)}`;
  }
  let carried = false;
  // The home-screen app's first launch: nothing saved here yet, and the page that sent it here left the vendor's days
  (function carryIn() {
    const c = cookies(), n = Number(c.fmcn) || 0;
    if (!n || !standalone() || localStorage.getItem("fm:vendorId") || localStorage.getItem("fm:tutorialSeen")) return;
    let text = "";
    for (let i = 0; i < n; i++) text += c[`fmc${i}`] || "";
    try { carried = unpack(decodeURIComponent(text)); } catch { carried = false; }
    clearCarry();
  })();
  // In the app, a short note that the saved days came along
  if (carried) addEventListener("DOMContentLoaded", () => {
    const n = document.createElement("div");
    n.setAttribute("role", "status");
    n.textContent = "Welcome to the app! Your saved days came along.";
    n.style.cssText = "position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:90;max-width:92vw;background:#064e3b;color:#fff;font:600 14px/1.35 system-ui,sans-serif;padding:10px 14px;border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.25);text-align:center";
    document.body.appendChild(n);
    setTimeout(() => n.remove(), 6000);
  });

  // ---------------------------------------------------------------- "Get The App" (browser) and "Share The App" (app)
  // In the app, SHARE THE APP takes GET THE APP's place and opens a window with the QR code and the address, for another
  // vendor (Adam, 2026-12-24, 4:29 PM: "a pop-up window ... (with an X and a "Close" button) that displays the QR code
  // and the web address to download the app for another vendor")
  function showLinks() {
    const app = standalone();
    document.documentElement.classList.toggle("in-app", app);
    document.querySelectorAll("[data-get-app]").forEach((el) => el.classList.toggle("hidden", app));
    document.querySelectorAll("[data-share-app]").forEach((el) => el.classList.toggle("hidden", !app));
    if (app) setTimeout(() => fetch(base + "app/qr.svg").catch(() => {}), 3000); // saved for use with no signal (sw.js)
  }
  const SHARE_CSS = `#share-app-win { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; padding: 12px; }
    #share-app-win[hidden] { display: none; }
    #share-app-win .saw-back { position: absolute; inset: 0; background: rgba(0,0,0,.5); }
    #share-app-win .saw-box { position: relative; width: 100%; max-width: 380px; max-height: calc(100% - 8px); overflow-y: auto; background: #fff; border-radius: 16px; box-shadow: 0 20px 50px rgba(0,0,0,.35); padding: 16px 18px; text-align: center; }
    #share-app-win h2 { margin: 4px 44px 12px; font-size: 20px; line-height: 1.25; font-weight: 700; color: #1c1917; }
    #share-app-win img { display: block; width: min(240px, 66vw); height: auto; margin: 0 auto; }
    #share-app-win p { margin: 12px 0 0; font-size: 15px; line-height: 1.4; color: #57534e; }
    #share-app-win p b { color: #1c1917; white-space: nowrap; }
    #share-app-win .saw-x { position: absolute; top: 8px; right: 8px; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 9999px; background: #f5f5f4; color: #292524; font-size: 24px; font-weight: 700; line-height: 1; display: flex; align-items: center; justify-content: center; cursor: pointer; }
    #share-app-win .saw-x:hover { background: #e7e5e4; }
    #share-app-win .saw-send, #share-app-win .saw-close { display: block; width: 100%; min-height: 46px; border: 0; border-radius: 12px; font-size: 16px; font-weight: 700; cursor: pointer; }
    #share-app-win .saw-send { margin-top: 16px; background: #065f46; color: #fff; }
    #share-app-win .saw-send:hover { background: #047857; }
    #share-app-win .saw-close { margin-top: 8px; background: #f5f5f4; color: #1c1917; }
    #share-app-win .saw-close:hover { background: #e7e5e4; }`;
  // "Send the link" (Adam, 2026-12-24, 4:38 PM): the phone's own share menu (text, email, …); where a browser has none,
  // it copies the link instead
  const SHARE_URL = "https://namebracelets.github.io/app";
  async function sendLink(btn) {
    if (navigator.share) {
      try { await navigator.share({ title: "Mkt Calendar", text: "Here's the free French Market calendar app:", url: SHARE_URL }); } catch { /* closed without sending */ }
      return;
    }
    try { await navigator.clipboard.writeText(SHARE_URL); btn.textContent = "Link copied"; } catch { btn.textContent = "namebracelets.github.io/app"; }
    setTimeout(() => { btn.textContent = "Copy the link"; }, 2500);
  }
  function shareWindow() {
    let w = document.getElementById("share-app-win");
    if (!w) {
      const st = document.createElement("style");
      st.textContent = SHARE_CSS;
      document.head.appendChild(st);
      w = document.createElement("div");
      w.id = "share-app-win";
      w.hidden = true;
      w.setAttribute("role", "dialog");
      w.setAttribute("aria-modal", "true");
      w.setAttribute("aria-labelledby", "saw-title");
      w.innerHTML = `<div class="saw-back" data-saw-close></div><div class="saw-box">
        <button type="button" class="saw-x" data-saw-close aria-label="Close">×</button>
        <h2 id="saw-title">Share the app</h2>
        <img src="${base}app/qr.svg" alt="QR code that opens namebracelets.github.io/app" width="240" height="240">
        <p>Scan it with a phone's camera, or go to <b>namebracelets.github.io/app</b></p>
        <button type="button" class="saw-send">${navigator.share ? "Send the link" : "Copy the link"}</button>
        <button type="button" class="saw-close" data-saw-close>Close</button></div>`;
      document.body.appendChild(w);
      w.addEventListener("click", (e) => {
        if (e.target.closest("[data-saw-close]")) return closeShare();
        const send = e.target.closest(".saw-send");
        if (send) sendLink(send);
      });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !w.hidden) closeShare(); });
    }
    w.hidden = false;
    document.body.style.overflow = "hidden";
    w.querySelector(".saw-close").focus({ preventScroll: true });
  }
  function closeShare() {
    const w = document.getElementById("share-app-win");
    if (w) w.hidden = true;
    document.body.style.overflow = "";
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-share-app]")) { e.preventDefault(); shareWindow(); } });
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", showLinks); else showLinks();

  // ---------------------------------------------------------------- the floating "Get the app" button
  // (Adam, 2026-12-24, 2:46 PM: "a round button that floats around with a bit of motion in any empty space that is left
  // within the calendar by complete weeks not taking up the whole line ... This one might be harder for the user to
  // miss.") In the browser only, on both calendars: over the blank squares before the 1st or after the last day,
  // whichever group is bigger (before the 1st on a tie). A month with no blank squares has only the button below the
  // calendar. Not while a vendor is picking a day to report.
  const FLOAT_CSS = `.ga-float { position: absolute; left: 0; top: 0; bottom: 0; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; text-decoration: none; }
    .ga-dot { position: relative; width: clamp(30px, 10vw, 58px); aspect-ratio: 1; border-radius: 50%; box-shadow: 0 4px 12px rgba(6,78,59,.35), 0 0 0 2px #fff; animation: ga-float 3.4s ease-in-out infinite; }
    .ga-dot img { display: block; width: 100%; height: 100%; border-radius: 50%; }
    .ga-dot::after { content: ""; position: absolute; inset: -3px; border-radius: 50%; border: 2px solid #f59e0b; animation: ga-ring 3.4s ease-out infinite; }
    .ga-cap { font: 700 clamp(8px, 2.6vw, 12px)/1.15 system-ui, -apple-system, sans-serif; color: #065f46; background: rgba(255,255,255,.9); padding: 1px 6px; border-radius: 6px; white-space: nowrap; }
    .ga-float:hover .ga-cap { text-decoration: underline; }
    @keyframes ga-float { 0%, 100% { transform: translateY(1px) rotate(-4deg); } 50% { transform: translateY(-4px) rotate(4deg); } }
    @keyframes ga-ring { 0% { transform: scale(1); opacity: .9; } 70%, 100% { transform: scale(1.4); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .ga-dot, .ga-dot::after { animation: none; } }`;
  function placeFloat() {
    const grid = document.querySelector("#calendar .cal-days");
    if (!grid || standalone()) return;
    const old = grid.querySelector(".ga-float"), pick = document.getElementById("pick-banner");
    if (pick && !pick.classList.contains("hidden")) { if (old) old.remove(); return; }
    if (old) return;
    const kids = [...grid.children], blank = (el) => el.classList.contains("cal-pad");
    let lead = 0, trail = 0;
    while (lead < kids.length && blank(kids[lead])) lead++;
    while (trail < kids.length - lead && blank(kids[kids.length - 1 - trail])) trail++;
    if (!lead && !trail) return;
    const n = lead >= trail ? lead : trail, host = lead >= trail ? kids[0] : kids[kids.length - trail];
    if (!document.getElementById("ga-float-css")) {
      const st = document.createElement("style");
      st.id = "ga-float-css";
      st.textContent = FLOAT_CSS;
      document.head.appendChild(st);
    }
    host.style.position = "relative";
    const a = document.createElement("a");
    a.className = "ga-float";
    a.href = `${base}app/`;
    a.style.width = `${n * 100}%`; // the squares are all the same width
    a.setAttribute("aria-label", "Get the app");
    a.innerHTML = `<span class="ga-dot"><img src="${base}icons/icon-192.png" alt=""></span><span class="ga-cap">${n >= 2 ? "Get the app" : "Get app"}</span>`;
    host.appendChild(a);
  }
  const cal = document.getElementById("calendar");
  if (cal && !standalone()) new MutationObserver(placeFloat).observe(cal, { childList: true }); // each new month or tab

  // ---------------------------------------------------------------- a tip after a vendor's first report (browser only)
  // Adam, 2026-12-24, 7:23 PM: the prompt to install comes "after their first report, regardless of which visit they
  // are on", in the "Thanks!" window. iPhones, iPads and Safari on Macs: Safari can erase a site's saved data after
  // about a week of using Safari without opening it (the home-screen app keeps its own), so the tip says so, with
  // Show me how (the steps) and I already have it (Safari can't tell the page). Android phones and other computers:
  // Add it (the browser's own install box, or the steps where there's none). Never in the app, nor where the browser
  // reports the app installed. Shown once, and once more 30 days later if it was skipped; I already have it, No
  // thanks or installing ends it (fm:appTip). Each time, it stays in every "Thanks!" window while the vendor keeps
  // tapping Yes (another day), and No brings it once more on its own (Adam, 8:37 PM).
  const TIP = "fm:appTip";
  const ua = navigator.userAgent;
  const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const iPad = iOS && !/iPhone|iPod/.test(ua);
  const macSafari = !iOS && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua);
  const android = /Android/.test(ua);
  const desktopFirefox = !android && !iOS && /Firefox\//.test(ua); // can't install web apps
  let savedPrompt = null, installed = false;
  addEventListener("beforeinstallprompt", (e) => { savedPrompt = e; }); // Chrome's own little install bar stays as it was
  addEventListener("appinstalled", () => { installed = true; tipSet({ stop: true }); });
  try { if (navigator.getInstalledRelatedApps) navigator.getInstalledRelatedApps().then((r) => { if (r && r.length) installed = true; }).catch(() => {}); } catch { /* not offered */ }
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const tipGet = () => parse(localStorage.getItem(TIP), {}) || {};
  const tipSet = (patch) => { try { localStorage.setItem(TIP, JSON.stringify({ ...tipGet(), ...patch })); } catch { /* storage blocked */ } };
  function tipDue() {
    if (standalone() || installed || desktopFirefox) return false;
    const s = tipGet();
    if (s.stop || (s.n || 0) >= 2) return false;
    return !s.n || !s.at || (new Date(today()) - new Date(s.at)) / 864e5 >= 30;
  }
  const TIP_BTN = "w-full min-h-11 rounded-xl px-4 py-2.5 text-center text-base font-semibold bg-emerald-800 text-white hover:bg-emerald-700";
  const TIP_LINK = "min-h-10 inline-flex items-center text-sm font-semibold text-emerald-800 underline";
  let tipActive = false; // shown on this page already: it stays for the reports that follow, and after No
  function thanksTip() {
    if (standalone() || installed || desktopFirefox || tipGet().stop) return "";
    if (!tipActive) {
      if (!tipDue()) return "";
      tipActive = true;
      tipSet({ n: (tipGet().n || 0) + 1, at: today() });
    }
    return tipBox(false);
  }
  // No after a report: the window shrinks to the tip alone, once
  function afterThanksNo() {
    if (!tipActive || tipGet().stop || installed || standalone()) return false;
    tipActive = false;
    Checkin._api.showWindow(tipBox(true));
    return true;
  }
  function tipBox(only) {
    const apple = iOS || macSafari;
    const text = iOS ? `${iPad ? "iPads" : "iPhones"} can erase what this calendar saves, including your reports, if you go about a week without opening it. Put it on your home screen and your reports stay saved.`
      : macSafari ? "Safari can erase what this calendar saves on this computer, including your reports, if you go about a week without opening it. Add it to your Dock and your reports stay saved."
      : `Add the calendar as an app. It opens with one ${android ? "tap" : "click"}, even with no signal.`;
    const main = apple ? `<a href="${base}app/?show=steps" class="${TIP_BTN} block no-underline" data-app-tip="how">Show me how</a>`
      : `<button type="button" class="${TIP_BTN}" data-app-tip="add">Add it</button>`;
    const links = apple ? `<button type="button" class="${TIP_LINK}" data-app-tip="have">I already have it</button><span aria-hidden="true">·</span><button type="button" class="${TIP_LINK}" data-app-tip="no">No thanks</button>`
      : `<button type="button" class="${TIP_LINK}" data-app-tip="no">No thanks</button>`;
    return `<div data-app-tip-box${only ? ' data-app-tip-only style="margin-top:44px"' : ""} class="${only ? "" : "mt-4 "}rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
      <p><strong>Tip:</strong> ${text}</p><div class="mt-3">${main}</div><div class="mt-1 flex items-center justify-center gap-x-3">${links}</div></div>`;
  }
  // The tip's answer in its place; on its own in the window, the window then closes
  const tipDone = (box, msg) => {
    if (!box) return;
    box.innerHTML = `<p>${msg}</p>`;
    if (box.hasAttribute("data-app-tip-only") && typeof Checkin !== "undefined") setTimeout(() => { if (box.isConnected) Checkin._api.closeWindow(); }, 1800);
  };
  async function addApp(box) {
    if (savedPrompt) {
      const p = savedPrompt;
      savedPrompt = null;
      try {
        await p.prompt();
        const { outcome } = await p.userChoice;
        if (outcome === "accepted") { tipSet({ stop: true }); tipDone(box, "All set! Look for <strong>Mkt Calendar</strong> with your apps (it can take a few seconds to appear)."); }
        return;
      } catch { /* the steps instead */ }
    }
    if (!android && typeof navigator.install === "function") { // Chrome and Edge 158+ on computers
      try { await navigator.install(); tipSet({ stop: true }); tipDone(box, "All set! Open <strong>Mkt Calendar</strong> like any other app."); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    location.href = `${base}app/?show=steps`;
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-app-tip]");
    if (!t) return;
    const box = t.closest("[data-app-tip-box]"), what = t.dataset.appTip;
    if (what === "add") { e.preventDefault(); addApp(box); }
    if (what === "have" || what === "no") { tipSet({ stop: true }); tipDone(box, what === "have" ? "Great, then you're all set." : "No problem. GET THE APP under the calendar has it any time."); }
  });
  // checkin.js's "Thanks!" window asks for it (hooks.thanksTip); every script has run by DOMContentLoaded
  addEventListener("DOMContentLoaded", () => {
    if (typeof Checkin === "undefined" || !Checkin._api || !Checkin._api.hooks) return;
    Checkin._api.hooks.thanksTip = thanksTip;
    Checkin._api.hooks.afterThanksNo = afterThanksNo;
  });

  // ---------------------------------------------------------------- the offline copy
  // Every month opens with no signal, on every kind of device (Adam, 2026-12-24, 11:30 PM: "it would be better if every
  // month loaded while it has a signal, so that it can remember everything if opened later without a signal ... make
  // sure that will work with Androids, PC's, and all other devices, too"). sw.js saves each of the calendar's files on
  // its way through, so with a signal the page asks for all of them:
  //  - on the very first open, its own files again: sw.js only starts once they've loaded. They come from the browser's
  //    own cache, so nothing is downloaded twice. (Before, a new iPhone app needed a second open with a signal.)
  //  - every month's events and weather (app.js, monthFiles; weather.js, keepMonths): any that aren't saved yet, and all
  //    of them again when the last full round is more than 6 hours old. Unchanged files take next to no data.
  // (Not under automated tests, unless a test asks for it, so their stand-ins for outside services stay in charge.)
  const ROUND = 6 * 3600e3, ROUND_KEY = "fm:monthsSaved";
  if ("serviceWorker" in navigator && (!navigator.webdriver || localStorage.getItem("fm:testOffline"))) {
    const sw = navigator.serviceWorker, firstOpen = !sw.controller;
    const ask = (url, opts) => fetch(url, opts).then((r) => ({ ok: r.ok, settled: r.ok || r.status === 404 }), () => ({ ok: false, settled: false }));
    const savePage = () => {
      const files = new Set([location.origin + location.pathname, ...performance.getEntriesByType("resource").map((e) => e.name.split("#")[0])]);
      return Promise.all([...files].filter((f) => f.startsWith(location.origin + base)).map((f) => ask(f)));
    };
    let round = null;
    async function saveMonths() {
      if (typeof monthFiles !== "function" || !sw.controller || navigator.onLine === false) return; // monthFiles: the calendar's page only
      const at = Number(localStorage.getItem(ROUND_KEY)) || 0, due = !(at <= Date.now() && Date.now() - at < ROUND);
      const save = async (files) => {
        const todo = [];
        for (const f of files) if (due || !(await caches.match(f))) todo.push(f);
        return (await Promise.all(todo.map((f) => ask(f, { cache: "no-cache" })))).every((r) => r.settled);
      };
      const months = [1];
      for (let k = 0; k >= minOffset(); k--) months.push(k);
      // What every month needs first: on a slow first open these can finish after savePage has looked
      let all = await save([`${DATA_PATH}weather-normals.json`, `${DATA_PATH}weather-usual.json`, `${base}app/qr.svg`]);
      for (const k of months.sort((a, b) => Math.abs(a) - Math.abs(b) || b - a)) all = (await save(monthFiles(k))) && all; // nearest first
      if (due) {
        for (let k = 2; k <= MAX_AHEAD; k++) if (!(await ask(monthFiles(k)[0], { cache: "no-cache" })).ok) break; // any published further ahead
        const past = months.filter((k) => k <= 0).map((k) => { const { y, m } = monthFor(k); return monthKey(y, m); });
        if (typeof Weather !== "undefined") await Weather.keepMonths(past);
      }
      if (due && all) localStorage.setItem(ROUND_KEY, String(Date.now()));
    }
    const go = () => { round = round || saveMonths().catch((e) => console.warn("Offline copy incomplete:", e)).finally(() => { round = null; }); return round; };
    if (firstOpen) sw.addEventListener("controllerchange", () => savePage().then(go), { once: true });
    addEventListener("load", () => {
      sw.register(`${base}sw.js`).catch((e) => console.warn("Offline copy unavailable:", e));
      if (!firstOpen) setTimeout(go, 1500); // after the month on screen
    });
    addEventListener("online", () => setTimeout(go, 1500));
  }

  return { standalone, writeCarry, carried: () => carried, base, _pack: pack, _unpack: unpack };
})();
