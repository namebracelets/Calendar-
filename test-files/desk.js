// Computers: the whole month on one screen, with purple columns on both sides (Adam, 2026-12-24, 5:12 PM: "Could we
// eliminate the purple bar up top, and have two purple columns/sidebars on either side, and maybe shrink the calendar
// a bit more horizontally, so that all of the text is a bit smaller, but more events show up in each day, even on a
// small screen?").
//  - Left column: the title and description, the month name with ‹ › and the three month buttons, then the green buttons
//    (HOW IT WORKS, YOUR DAYS, and GET THE APP, or SHARE THE APP in the app).
//  - Right column: Claudia with her box, then the Categories key (Event Calendar) or Ask AI (Estimated Sales). (Both
//    columns: Adam, 2026-12-26, 6:45 PM.) A click on Claudia opens the Ask AI window; her face is live, over a still picture (assets/ask-claudia.js).
//  - In each column the gaps between these, and above and below them, are all the same (index.html; Adam, 7:37 PM).
//  - The calendar fills the window's height. Each day shows its biggest events first, as many as fit, then "+N more";
//    when every event fits, the text grows (up to a little more than the usual size).
// Only on computers (a mouse or trackpad) with a window at least 1100 px wide, 480 px tall and wider than tall;
// narrower windows, tablets and phones keep the usual layouts. Turning the window or resizing it switches back and
// forth. ?layout=off turns it off in that browser (the installed app on that computer too), and ?layout=desk back on,
// for comparing; with DESK.forEveryone false, only a browser that opened ?layout=desk would see it.
(() => {
  const DESK = { forEveryone: true }; // Adam, 2026-12-24, 5:38 PM: "we could just put it live for a quick bit while I test it out"
  const KEY = "fm:deskLayout";
  const $ = (id) => document.getElementById(id);
  (function readLink() {
    let p;
    try { p = new URLSearchParams(location.search); } catch { return; }
    const v = p.get("layout");
    if (!v) return;
    try { if (v === "desk" || v === "off") localStorage.setItem(KEY, v === "desk" ? "1" : "0"); } catch { /* storage blocked */ }
    p.delete("layout");
    const q = p.toString();
    try { history.replaceState(null, "", location.pathname + (q ? `?${q}` : "") + location.hash); } catch { /* old browser */ }
  })();
  const wanted = () => { let v = null; try { v = localStorage.getItem(KEY); } catch { /* storage blocked */ } return v === "1" || (v !== "0" && DESK.forEveryone); };
  const MQ = window.matchMedia ? matchMedia("(min-width: 1100px) and (min-height: 480px) and (min-aspect-ratio: 5/4) and (hover: hover) and (pointer: fine)") : null;

  const SIZES = [12, 11, 10]; // the badges' text size (px), largest first; 10 is the smallest (shows the most)
  let active = false, left = null, right = null, talk = null;
  const parts = () => {
    const legend = document.querySelector('section[aria-label="Legend"]'), how = $("how-it-works");
    return { header: document.querySelector("body > header, #desk-left > header"), main: document.querySelector("main"), legend, ask: $("rd-ask"), links: how && how.parentElement, cal: $("calendar") };
  };

  // YOUR DAYS sits with the other green buttons in this layout (the usual layout puts it on Ask AI's line under
  // Estimated Sales: assets/redesign.js, showTab)
  function placeYourDays() {
    const yd = $("your-days-link"), { links } = parts(), askTop = document.querySelector("#rd-ask .rd-ask-top");
    if (!yd || !links) return;
    if (active || !document.body.classList.contains("rd-sales") || !askTop) links.insertBefore(yd, $("get-app"));
    else askTop.appendChild(yd);
  }

  function enter() {
    const { header, main, legend, ask, links } = parts();
    if (!header || !main || !legend || !links) return false;
    if (!left) { left = document.createElement("aside"); left.id = "desk-left"; }
    if (!right) { right = document.createElement("aside"); right.id = "desk-right"; }
    document.body.insertBefore(left, main);
    main.after(right);
    left.appendChild(header);
    left.append(links);
    if (!talk) {
      talk = document.createElement("div");
      talk.id = "claudia-desk";
      talk.innerHTML = `<button type="button" class="cl-win" data-ask-claudia aria-label="Claudia: ask AI" tabindex="-1"><img src="test-files/claudia.webp" alt="" draggable="false"></button><button type="button" class="cl-box" data-ask-claudia>Click Claudia to ask AI</button>`;
    }
    right.append(talk, legend);
    if (ask) right.append(ask);
    links.classList.add("desk-links");
    document.body.classList.add("desk");
    document.documentElement.classList.add("desk-root");
    return true;
  }
  function leave() {
    const { header, main, legend, ask, links, cal } = parts();
    document.body.classList.remove("desk");
    document.documentElement.classList.remove("desk-root");
    if (header && main) document.body.insertBefore(header, left && left.isConnected ? left : main);
    if (cal && legend) cal.after(legend);
    if (legend && ask) legend.after(ask);
    if (legend && links) { legend.appendChild(links); links.classList.remove("desk-links"); }
    if (talk) talk.remove();
    if (left) left.remove();
    if (right) right.remove();
    clearFit();
    const t = $("month-title");
    if (t) t.style.fontSize = "";
  }
  function apply() {
    const want = !!(MQ && MQ.matches && wanted() && document.body.classList.contains("rd-on"));
    if (want !== active) {
      active = want;
      if (want && !enter()) active = false;
      if (!want) leave();
      placeYourDays();
    }
    return active;
  }

  // ---------------------------------------------------------------- each day: as many events as fit
  // The month's name with ‹ › fits the left column: the name gets smaller (to 15 px), then loses its year
  function fitMonth() {
    const m = $("rd-month"), t = $("month-title"), row = document.querySelector(".rd-hrow");
    if (!m || !t) return;
    t.style.fontSize = "";
    if (row) row.classList.remove("rd-noyear");
    if (!active || !left) return;
    const avail = left.clientWidth - 8; // it may run a little into the column's padding
    let px = parseFloat(getComputedStyle(t).fontSize);
    while (m.scrollWidth > avail && px > 15) { px -= 1; t.style.fontSize = `${px}px`; }
    if (m.scrollWidth > avail && row) row.classList.add("rd-noyear");
  }
  function clearFit() {
    const cal = $("calendar");
    if (!cal) return;
    cal.querySelectorAll(".desk-more").forEach((n) => n.remove());
    cal.querySelectorAll(".badge.desk-hide").forEach((b) => b.classList.remove("desk-hide"));
    cal.style.removeProperty("--desk-text");
  }
  // Shows every badge that fits in its square (largest first, as drawn) and "+N more" for the rest. All badges on,
  // measure once, then hide; returns how many were left out.
  function pack(cal) {
    cal.querySelectorAll(".desk-more").forEach((n) => n.remove());
    const days = [...cal.querySelectorAll(".day-cell")].filter((d) => d.querySelector(".badge"));
    days.forEach((d) => d.querySelectorAll(".badge.desk-hide").forEach((b) => b.classList.remove("desk-hide")));
    const noteH = 14;
    const plans = days.map((d) => {
      const r = d.getBoundingClientRect(), cs = getComputedStyle(d);
      const bottom = r.bottom - parseFloat(cs.paddingBottom) - parseFloat(cs.borderBottomWidth) + 0.5;
      const ends = [...d.querySelectorAll(".badge")].map((b) => b.getBoundingClientRect().bottom);
      let shown = ends.length;
      if (ends[ends.length - 1] > bottom) { shown = 0; while (shown < ends.length && ends[shown] <= bottom - noteH) shown++; }
      return { d, total: ends.length, shown: Math.max(shown, Math.min(1, ends.length)) };
    });
    let hidden = 0;
    for (const { d, total, shown } of plans) {
      if (shown >= total) continue;
      d.querySelectorAll(".badge").forEach((b, i) => b.classList.toggle("desk-hide", i >= shown));
      const n = document.createElement("span");
      n.className = "desk-more";
      n.textContent = `+${total - shown} more`;
      d.appendChild(n);
      hidden += total - shown;
    }
    return hidden;
  }
  function fitDesk() {
    const cal = $("calendar");
    if (!cal || !active) return;
    fitMonth();
    if (!cal.querySelector(".day-cell .badge")) { clearFit(); return; } // Estimated Sales: nothing to pack
    for (const px of SIZES) {
      cal.style.setProperty("--desk-text", `${px}px`);
      if (pack(cal) === 0 || px === SIZES[SIZES.length - 1]) return;
    }
  }

  // After every drawing and resize (app.js and assets/redesign.js call fitToScreen), and when something above the
  // calendar (a note, the "pick a day" banner) changes its height
  const base = window.fitToScreen;
  window.fitToScreen = function () {
    apply();
    const r = typeof base === "function" ? base.apply(this, arguments) : undefined;
    if (active) fitDesk();
    return r;
  };
  if (MQ) {
    const onChange = () => window.fitToScreen();
    if (MQ.addEventListener) MQ.addEventListener("change", onChange); else if (MQ.addListener) MQ.addListener(onChange);
  }
  let raf = 0, lastH = 0;
  const cal = $("calendar");
  if (cal && window.ResizeObserver) new ResizeObserver(() => {
    const h = Math.round(cal.getBoundingClientRect().height);
    if (!active || h === lastH) return;
    lastH = h;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(fitDesk);
  }).observe(cal);
  // The tabs: keep YOUR DAYS with the green buttons in this layout
  new MutationObserver(() => { if (active) placeYourDays(); }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  if (document.querySelector("#calendar .day-cell")) window.fitToScreen();
  window.Desk = { _active: () => active, _fit: fitDesk, _fitMonth: fitMonth, DESK }; // fitMonth: assets/redesign.js (fitHeader); the rest for tests
})();
