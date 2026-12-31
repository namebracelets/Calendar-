// The back button (Adam, 2026-12-31, 10:26 AM: "I would like each tap/click of the phone or computer's "back" button to take one step back to
// the previous window, all the way back to the calendar, before leaving the webpage, or for the app, having a prompt that pops up and says
// something like "Close the app?  (Close) (Stay)"").
//  - A step is an open window; a page inside the shared window (the FAQ's, then an answer: assets/checkin.js, showWindow, says which pages can
//    be gone back to); picking a day to report; or the introduction.
//  - In a browser every step has an entry in the tab's history. A window closed by its X takes its entry away again.
//  - In the installed app on Android, the back button reaches the page as a "close request" (CloseWatcher): one watcher for every step, and one
//    for the calendar itself, which asks. The history stays out of it there, because a page may only close its own window while its history has
//    a single entry. Where the browser has no CloseWatcher, the history does it, with one entry more for the question.
//  - iPhones have no back button. The swipe from the edge of the screen goes through the same steps, and there's no question at the end.
// Nothing is kept, and no other script needs to know: this one watches the windows themselves.
const Back = (() => {
  const $ = (id) => document.getElementById(id);
  const isOpen = (id) => { const e = $(id); return !!e && !e.hidden && !e.classList.contains("hidden"); };
  const press = (q) => { const b = document.querySelector(q); if (b) b.click(); };
  // Every window, the ones that open over others last, and its X
  const X = {
    modal: "#modal-close",
    "traffic-modal": "#traffic-modal .tw-x",
    "weather-modal": "#weather-close",
    "twday-modal": "#twday-modal .tw-x",
    "checkin-modal": "#checkin-modal [data-checkin-close]",
    "tw-big": "#tw-big .tw-x",
    "tw-route": "#tw-route .tw-x",
    "share-app-win": "#share-app-win .saw-x",
  };
  const SHARED = "checkin-modal";
  let stack = []; // the open ones, in the order they were opened
  let pages = []; // the shared window's: [{ key, again, outside }], the one on screen last. again: shows it once more
  function look() {
    stack = stack.filter(isOpen);
    for (const id of Object.keys(X)) if (isOpen(id) && !stack.includes(id)) stack.push(id);
  }
  // A page of the shared window is about to show. key: its name (the same page drawn again has the same one); again: how to show it once more,
  // or nothing if it can't be gone back to; from: what was open before, somewhere else; fresh: the pages before it are over
  function page({ key = "", again = null, from = null, fresh = false } = {}) {
    if (fresh || !isOpen(SHARED)) pages = from ? [{ key: "", again: from, outside: true }] : [];
    const at = key ? pages.findIndex((p) => p.key === key) : -1;
    if (at >= 0) pages.length = at; else pages = pages.filter((p) => p.again);
    pages.push({ key, again, outside: false });
    soon();
  }
  const picking = () => typeof state !== "undefined" && !!state.pick;
  const touring = () => typeof Tour !== "undefined" && Tour.on();
  function steps() {
    look();
    const pick = picking() ? 1 : 0;
    if (touring()) return Math.max(1, pick);
    return pick + stack.reduce((n, id) => n + (id === SHARED ? Math.max(1, pages.length) : 1), 0);
  }
  // One step back, by the window's own X. False where there's nothing left
  function stepBack() {
    look();
    const top = stack[stack.length - 1];
    if (touring()) { if (picking()) press("#pick-cancel"); else Tour.end(); return true; }
    if (!top) { if (!picking()) return false; press("#pick-cancel"); return true; }
    const p = top === SHARED && pages[pages.length - 2];
    if (!p) { press(X[top]); return true; }
    pages.length -= 1;
    if (p.outside) { pages = []; Checkin._api.closeWindow(); }
    returned = performance.now();
    p.again();
    return true;
  }
  // Whether the window that's just being drawn is one they've come back to: Claudia stands in it, but doesn't start over by herself
  let returned = -1e4;
  const returning = () => performance.now() - returned < 400;

  // ---------------------------------------------------------------- which way it's done here
  const app = typeof AppMode !== "undefined" && AppMode.standalone && AppMode.standalone();
  const android = /Android/i.test(navigator.userAgent);
  const watching = app && android && typeof window.CloseWatcher === "function";
  let timer = 0;
  const soon = () => { clearTimeout(timer); timer = setTimeout(settle, 25); }; // one window closing while another opens is no step
  const settle = () => { timer = 0; try { if (watching) watchers(); else entries(); } catch (e) { console.warn("Back:", e && e.message); } };

  // ---- the installed app on Android
  let watch = [], asking = false, pressed = -1e4;
  function watchers() {
    const want = steps() + (asking ? 0 : 1);
    while (watch.length > want) watch.pop().destroy();
    while (watch.length < want) {
      const w = new window.CloseWatcher();
      w.onclose = () => {
        const i = watch.indexOf(w), at = performance.now();
        if (i < 0) return;
        watch.splice(i, 1);
        if (at - pressed > 60) { pressed = at; if (!stepBack()) ask(); } // one press closes every watcher that was made without a tap in between: still one step
        soon();
      };
      watch.push(w);
    }
  }

  // ---- everywhere else: entries in the tab's history, numbered from 1
  let have = 0, going = 0, tries = 0, last = app && android && !watching; // last: one more for the calendar itself, in the app
  const here = () => (history.state && Number(history.state.fm)) || 0;
  function entries() {
    if (going) return;
    const want = steps() + (last ? 1 : 0);
    if (want < have && tries < 3) { going = setTimeout(landed, 900); history.go(want - have); return; }
    tries = 0;
    have = Math.min(have, want);
    while (have < want) { have += 1; history.pushState({ fm: have }, ""); }
  }
  function landed() { // our own step back has arrived (or hasn't, within a second)
    clearTimeout(going);
    going = 0;
    tries = here() === have ? tries + 1 : 0;
    have = here();
    entries();
  }
  function popped() {
    if (going) return landed();
    have = here(); // the person's: back, or forward again, which leads nowhere
    const spare = last ? 1 : 0;
    for (let n = steps(); n > 0 && n + spare > have; ) { stepBack(); const m = steps(); if (m >= n) break; n = m; }
    if (last && have === 0 && !steps()) { last = false; ask(); }
    entries();
  }

  // ---------------------------------------------------------------- "Close the app?"
  const CSS = `#close-app { position: fixed; inset: 0; z-index: 90; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(0,0,0,.5); }
    #close-app div.ca { width: 100%; max-width: 320px; padding: 20px; border-radius: 16px; background: #fff; color: #1c1917; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,.35); }
    #close-app p { margin: 0 0 16px; font-size: 19px; line-height: 1.35; font-weight: 700; }
    #close-app div.ca-two { display: flex; gap: 10px; }
    #close-app button { flex: 1; min-height: 46px; border: 0; border-radius: 12px; font-size: 16px; font-weight: 700; cursor: pointer; background: #f5f5f4; color: #1c1917; }
    #close-app button[data-ca="stay"] { background: #065f46; color: #fff; }`;
  function ask() {
    if ($("close-app")) return;
    asking = true;
    if (!$("close-app-css")) { const st = document.createElement("style"); st.id = "close-app-css"; st.textContent = CSS; document.head.appendChild(st); }
    const w = document.createElement("div");
    w.id = "close-app";
    w.setAttribute("role", "alertdialog");
    w.setAttribute("aria-modal", "true");
    w.setAttribute("aria-labelledby", "close-app-text");
    w.innerHTML = `<div class="ca"><p id="close-app-text">Close the app?</p><div class="ca-two"><button type="button" data-ca="close">Close</button><button type="button" data-ca="stay">Stay</button></div></div>`;
    w.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ca]");
      if (b && b.dataset.ca === "close") return leave(w);
      if (b || e.target === w) stay();
    });
    document.body.appendChild(w);
    w.querySelector('[data-ca="stay"]').focus({ preventScroll: true });
  }
  function stay() {
    const w = $("close-app");
    if (w) w.remove();
    asking = false;
    last = app && android && !watching;
    soon();
  }
  // The back button, pressed while the question is up, closes the app as well: nothing holds it any more
  function leave(w) {
    if (typeof Guide !== "undefined") Guide.over();
    try { window.close(); } catch { /* said below */ }
    setTimeout(() => {
      if (!w.isConnected) return;
      w.querySelector("p").textContent = "Press your phone's back button once more to close it.";
      const b = w.querySelector('[data-ca="close"]');
      if (b) b.remove();
    }, 500);
  }

  // ---------------------------------------------------------------- watching the windows
  const known = new WeakSet(), eye = new MutationObserver(soon);
  function attach() {
    for (const id of Object.keys(X)) { const e = $(id); if (e && !known.has(e)) { known.add(e); eye.observe(e, { attributes: true, attributeFilter: ["class", "hidden"] }); } }
  }
  function start() {
    attach();
    new MutationObserver(() => { attach(); soon(); }).observe(document.body, { childList: true }); // windows made later, and the introduction's captions
    if (!watching) {
      have = here(); // opened again with steps still in the tab's history: they lead nowhere now
      window.addEventListener("popstate", popped);
    }
    soon();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  return { page, soon, returning, _status: () => ({ steps: steps(), stack: [...stack], pages: pages.map((p) => p.key), have, watching, watch: watch.length, asking, last }), _back: stepBack };
})();
