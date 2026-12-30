// The "Get The App" page (Adam, 2026-12-24: "a link and a QR code that would take the user to a screen that displays a
// quick explanation of what is happening, along with a preview of what the icon will look like, and a button to
// initiate the process"). One button, which does what the phone allows:
//  - Android phones (Chrome, Samsung Internet, Edge) and computers (Chrome, Edge): the browser's own install box.
//  - iPhones and iPads: Apple lets no website add the icon or press its buttons, so Apple's steps one at a time, with
//    pictures, and the vendor's saved days put where the new app will find them (AppMode.writeCarry).
//  - Inside another app's built-in browser (Facebook, Instagram, a QR scanner): how to open it in the phone's browser.
//  - Opened inside the app (a link the phone or computer sent to the app): straight to the calendar.
//  - Opened in a browser that already has the app (Android; Chrome and Edge on computers): it says so and opens it.
//    iPhones can't tell a page whether the app is there, so the page says where its icon is.
// ?as=iphone|iphone18|ipad|iphone-chrome|iphone-other|android|android-noprompt|android-has-app|desktop|desktop-has-app|
// inapp|installed shows a given phone's version (previews and tests; "installed" shows the in-app page that real
// visits skip).
(() => {
  const $ = (id) => document.getElementById(id);
  const ua = navigator.userAgent, as = new URLSearchParams(location.search).get("as");
  const ipad = as ? as === "ipad" : /iPad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const iOS = as ? /^(iphone|ipad)/.test(as) : ipad || /iPhone|iPod/.test(ua);
  const android = as ? /^android/.test(as) : /Android/.test(ua);
  const iosChrome = as ? as === "iphone-chrome" : iOS && /CriOS/.test(ua);
  const iosOther = as ? as === "iphone-other" : iOS && /FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua);
  // Apps' built-in browsers can't add to the home screen (on iPhones, their pages don't say "Safari")
  const inApp = as ? as === "inapp" : /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|TikTok|musical_ly|LinkedInApp|Pinterest|GSA\/|; wv\)/.test(ua) || (iOS && !/Safari\//.test(ua));
  const safari = as === "iphone18" ? 18 : as ? 26 : Number((ua.match(/Version\/(\d+)/) || [])[1]) || 26;
  const installed = as ? as === "installed" : AppMode.standalone();
  // Opened inside the app, the page goes straight to the calendar (Adam, 2026-12-24, 3:48 PM: "if someone already had
  // the icon installed on their homescreen/desktop, and they clicked the link or entered the address for the
  // installation, ... the app would simply open for them"). Android phones and computers send links to the app's
  // addresses (the manifest's scope, the whole of namebracelets.github.io) to the app itself.
  if (installed && as !== "installed") { location.replace("../"); return; }
  const samsung = !as && /SamsungBrowser/.test(ua);
  const macSafari = as ? as === "mac-safari" : !iOS && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua);
  const LINK = "https://namebracelets.github.io/app";
  // On a computer: no home screen, and clicks instead of taps (Adam, 2026-12-30: "work out as many bugs, esthetics, awkward wording, etc")
  const desktop = !iOS && !android && !inApp;
  if (desktop) {
    document.querySelector("#intro .lead").textContent = "Put the French Market calendar on this computer as its own app. It opens with one click, in its own window.";
    $("add").textContent = "Add it to this computer";
  }

  // ---------------------------------------------------------------- pictures (simple drawings, not screenshots)
  const HL = `fill="#fef3c7" stroke="#f59e0b" stroke-width="3"`;
  const T = (x, y, s, t, o = "") => `<text x="${x}" y="${y}" font-family="system-ui,sans-serif" font-size="${s}" ${o}>${t}</text>`;
  const shareIcon = (x, y, c = "#1c1917") => `<g transform="translate(${x} ${y})" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M-7 -1 v11 h14 v-11"/><path d="M0 4 v-15 M-5 -6 l5 -5 l5 5"/></g>`;
  const plusIcon = (x, y) => `<g transform="translate(${x} ${y})" fill="none" stroke="#1c1917" stroke-width="2.2" stroke-linecap="round"><rect x="-9" y="-9" width="18" height="18" rx="4"/><path d="M0 -4.5 v9 M-4.5 0 h9"/></g>`;
  const svg = (h, body) => `<svg viewBox="0 0 330 ${h}" role="img" aria-hidden="true">${body}</svg>`;
  const P = {
    dots: svg(70, `<rect x="8" y="12" width="314" height="46" rx="23" fill="#f5f5f4" stroke="#d6d3d1"/>${T(30, 41, 15, "namebracelets.github.io", 'fill="#57534e"')}
      <circle cx="293" cy="35" r="20" ${HL}/>${T(293, 41, 22, "•••", 'text-anchor="middle" font-weight="700" fill="#1c1917"')}`),
    menuShare: svg(124, `<rect x="55" y="4" width="220" height="116" rx="14" fill="#fff" stroke="#d6d3d1"/>
      <rect x="61" y="10" width="208" height="34" rx="8" ${HL}/>${shareIcon(84, 30)}${T(104, 33, 16, "Share", 'font-weight="700" fill="#1c1917"')}
      ${T(104, 70, 15, "Add to Bookmarks", 'fill="#a8a29e"')}${T(104, 102, 15, "New Tab", 'fill="#a8a29e"')}`),
    sheetAdd: svg(136, `<rect x="20" y="4" width="290" height="128" rx="14" fill="#fff" stroke="#d6d3d1"/>
      ${T(44, 34, 15, "Copy", 'fill="#a8a29e"')}${T(44, 66, 15, "Add to Reading List", 'fill="#a8a29e"')}
      <rect x="27" y="80" width="276" height="38" rx="8" ${HL}/>${plusIcon(278, 99)}${T(44, 104, 16, "Add to Home Screen", 'font-weight="700" fill="#1c1917"')}`),
    addWebApp: svg(150, `<rect x="10" y="4" width="310" height="142" rx="14" fill="#fff" stroke="#d6d3d1"/>
      ${T(26, 32, 15, "Cancel", 'fill="#a8a29e"')}${T(165, 32, 15, "Add to Home Screen", 'text-anchor="middle" font-weight="700" fill="#1c1917"')}
      <rect x="262" y="12" width="50" height="30" rx="15" ${HL}/>${T(287, 33, 16, "Add", 'text-anchor="middle" font-weight="800" fill="#1c1917"')}
      <image href="../icons/icon-192.png" x="24" y="54" width="40" height="40"/>${T(76, 80, 16, "FM Events", 'fill="#1c1917"')}
      ${T(26, 128, 15, "Open as Web App", 'fill="#1c1917"')}<rect x="252" y="110" width="52" height="30" rx="15" fill="#22c55e"/><circle cx="289" cy="125" r="12" fill="#fff"/>`),
    addOld: svg(70, `<rect x="10" y="10" width="310" height="50" rx="12" fill="#fff" stroke="#d6d3d1"/>${T(26, 41, 15, "Cancel", 'fill="#a8a29e"')}
      ${T(165, 41, 15, "Add to Home Screen", 'text-anchor="middle" font-weight="700" fill="#1c1917"')}<rect x="262" y="18" width="50" height="32" rx="16" ${HL}/>${T(287, 40, 16, "Add", 'text-anchor="middle" font-weight="800" fill="#1c1917"')}`),
    toolbarShare: svg(64, `<rect x="8" y="8" width="314" height="48" rx="12" fill="#f5f5f4" stroke="#d6d3d1"/>${T(38, 40, 22, "‹", 'fill="#a8a29e"')}${T(92, 40, 22, "›", 'fill="#a8a29e"')}
      <circle cx="165" cy="32" r="20" ${HL}/>${shareIcon(165, 34)}<rect x="226" y="22" width="18" height="18" rx="3" fill="none" stroke="#a8a29e" stroke-width="2"/><rect x="276" y="22" width="18" height="18" rx="3" fill="none" stroke="#a8a29e" stroke-width="2"/>`),
    chromeShare: svg(70, `<rect x="8" y="12" width="314" height="46" rx="23" fill="#f5f5f4" stroke="#d6d3d1"/>${T(30, 41, 15, "namebracelets.github.io", 'fill="#57534e"')}
      <circle cx="293" cy="35" r="20" ${HL}/>${shareIcon(293, 37)}`),
    androidMenu: svg(70, `<rect x="8" y="12" width="314" height="46" rx="23" fill="#f5f5f4" stroke="#d6d3d1"/>${T(30, 41, 15, "namebracelets.github.io", 'fill="#57534e"')}
      <circle cx="296" cy="35" r="20" ${HL}/><g fill="#1c1917"><circle cx="296" cy="26" r="2.6"/><circle cx="296" cy="35" r="2.6"/><circle cx="296" cy="44" r="2.6"/></g>`),
    androidAdd: svg(124, `<rect x="55" y="4" width="220" height="116" rx="10" fill="#fff" stroke="#d6d3d1"/>${T(74, 34, 15, "New tab", 'fill="#a8a29e"')}${T(74, 66, 15, "Bookmarks", 'fill="#a8a29e"')}
      <rect x="61" y="80" width="208" height="34" rx="8" ${HL}/>${T(74, 103, 15, "Add to Home screen", 'font-weight="700" fill="#1c1917"')}`),
    androidInstall: svg(110, `<rect x="25" y="4" width="280" height="102" rx="16" fill="#fff" stroke="#d6d3d1"/>${T(45, 36, 17, "Install app?", 'font-weight="700" fill="#1c1917"')}
      ${T(45, 60, 14, "FM Events", 'fill="#57534e"')}${T(170, 92, 15, "Cancel", 'fill="#a8a29e"')}<rect x="222" y="72" width="72" height="30" rx="15" ${HL}/>${T(258, 92, 15, "Install", 'text-anchor="middle" font-weight="800" fill="#1c1917"')}`),
    desktopInstall: svg(70, `<rect x="8" y="12" width="314" height="46" rx="10" fill="#f5f5f4" stroke="#d6d3d1"/>${T(26, 41, 15, "namebracelets.github.io/Calendar-", 'fill="#57534e"')}
      <circle cx="296" cy="35" r="18" ${HL}/><g transform="translate(296 35)" fill="none" stroke="#1c1917" stroke-width="2"><rect x="-9" y="-8" width="18" height="12" rx="2"/><path d="M0 -4 v9 M-4 1 l4 4 l4 -4"/></g>`),
  };

  // ---------------------------------------------------------------- what each phone shows
  const step = (say, pic = "", tip = "") => `<li><span class="say">${say}</span>${tip ? `<span class="tip">${tip}</span>` : ""}${pic}</li>`;
  const then = `<p class="then">Then tap the new <b>FM Events</b> icon on your home screen.${iOS ? " Your reports and settings come along, and they stay saved there." : ""}</p>`;
  const copyBox = () => `<div class="copy"><input id="copy-link" readonly value="${LINK}" aria-label="Link to this page"><button type="button" id="copy-btn">Copy</button></div>`;
  function iosSteps() {
    const where = ipad ? "at the top of the screen" : "at the bottom of the screen (or at the top, if that's where your address bar is)";
    if (iosChrome) return `<div class="note"><h2>Three quick taps in Chrome</h2><ol class="how">
        ${step("Tap the Share button next to the address bar.", P.chromeShare, "It's a square with an arrow pointing up, at the top right.")}
        ${step("Tap <b>Add to Home Screen</b>.", P.sheetAdd, "If you don't see it, tap <b>More</b> and scroll down.")}
        ${step("Tap <b>Add</b>.", P.addOld)}</ol>${then}</div>`;
    if (safari >= 26) return `<div class="note"><h2>Four quick taps in Safari</h2>
        <p>Apple doesn't let any website do this part for you, as a safety feature, so here's exactly where to tap.</p><ol class="how">
        ${step("Tap the <b>•••</b> button next to the address bar.", P.dots, `It's ${where}. On some iPhones it's on the left side of the address bar.`)}
        ${step("Tap <b>Share</b>.", P.menuShare)}
        ${step("Tap <b>Add to Home Screen</b>.", P.sheetAdd, "If you don't see it, tap <b>More</b> or scroll down.")}
        ${step("Leave <b>Open as Web App</b> on, then tap <b>Add</b>.", P.addWebApp)}</ol>${then}</div>`;
    return `<div class="note"><h2>Three quick taps in Safari</h2>
        <p>Apple doesn't let any website do this part for you, as a safety feature, so here's exactly where to tap.</p><ol class="how">
        ${step("Tap the Share button.", P.toolbarShare, `It's a square with an arrow pointing up, ${ipad ? "at the top right" : "at the bottom of the screen"}.`)}
        ${step("Scroll down and tap <b>Add to Home Screen</b>.", P.sheetAdd)}
        ${step("Tap <b>Add</b>.", P.addOld)}</ol>${then}</div>`;
  }
  const otherBrowser = () => `<div class="note warn"><h2>Open this page in Safari first</h2>
      <p>On iPhones, the easiest way to add the calendar is from Safari. Copy the link, open Safari, and paste it into the address bar.</p>${copyBox()}</div>`;
  const inAppSteps = () => `<div class="note warn"><h2>Open this page in your phone's browser first</h2>
      <p>It's open inside another app, which can't add it to your home screen. Tap that app's <b>•••</b> or <b>⋮</b> menu and choose <b>Open in ${iOS ? "Safari" : "browser"}</b>, then tap the button again. Or copy the link and paste it into ${iOS ? "Safari" : "Chrome"}.</p>${copyBox()}</div>`;
  const androidSteps = () => samsung
    ? `<div class="note"><h2>Three quick taps</h2><ol class="how">
        ${step("Tap the <b>≡</b> menu at the bottom right.")}${step("Tap <b>Add page to</b>, then <b>Home screen</b>.")}${step("Tap <b>Add</b>.")}</ol>${then}</div>`
    : `<div class="note"><h2>Three quick taps</h2><ol class="how">
        ${step("Tap the <b>⋮</b> menu at the top right of Chrome.", P.androidMenu)}
        ${step("Tap <b>Add to Home screen</b>.", P.androidAdd, "On some phones it says <b>Install app</b>.")}
        ${step("Tap <b>Install</b>.", P.androidInstall, "On some phones it says <b>Add</b>.")}</ol>${then}</div>`;
  const desktopSteps = () => `<div class="note"><h2>On a computer</h2><ol class="how">
      ${step("In Chrome or Edge, click the install button at the right end of the address bar.", P.desktopInstall, "It looks like a screen with a small arrow. Then click <b>Install</b>.")}
      ${step("In Safari on a Mac, choose <b>File</b>, then <b>Add to Dock</b>.")}</ol></div>`;
  const doneNote = () => (desktop ? `<div class="note"><h2>All set!</h2><p>Open <b>FM Events</b> like any other app on this computer.</p></div>`
    : `<div class="note"><h2>All set!</h2><p>Look for the <b>FM Events</b> icon on your home screen${android ? " (it can take a few seconds to appear)" : ""}, and tap it to open the calendar.</p></div>`);
  const notNow = () => `<div class="note warn"><h2>No problem</h2><p>${desktop ? "Click" : "Tap"} the button again whenever you like.</p></div>`;

  function show(html) {
    const s = $("steps");
    s.innerHTML = html;
    s.hidden = !html;
    const c = $("copy-btn");
    if (c) c.addEventListener("click", async () => {
      const box = $("copy-link");
      try { await navigator.clipboard.writeText(LINK); } catch { box.select(); try { document.execCommand("copy"); } catch { /* the box is selected for copying by hand */ } }
      c.textContent = "Copied";
    });
    if (html) s.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  // ---------------------------------------------------------------- the button
  let prompt = null; // the browser's own install box (Android and computers), when it offers one
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; });
  addEventListener("appinstalled", () => show(doneNote()));

  async function add() {
    if (inApp) return show(inAppSteps());
    if (iOS) {
      if (iosOther) return show(otherBrowser());
      AppMode.writeCarry();
      show(iosSteps());
      if (!ipad && !iosChrome) { // a pointer toward Safari's toolbar for the first step
        $("arrow").textContent = safari >= 26 ? "The ••• button is down here" : "The Share button is down here";
        $("arrow").hidden = false;
        setTimeout(() => { $("arrow").hidden = true; }, 9000);
      }
      return;
    }
    if (prompt) {
      const p = prompt;
      prompt = null;
      try {
        await p.prompt();
        const { outcome } = await p.userChoice;
        return show(outcome === "accepted" ? doneNote() : notNow());
      } catch { /* fall back to the steps */ }
    }
    if (!android && typeof navigator.install === "function") { // Chrome and Edge 158+ on computers
      try { await navigator.install(); return show(doneNote()); } catch (e) { if (e && e.name === "AbortError") return show(notNow()); }
    }
    show(android ? androidSteps() : desktopSteps());
  }

  // ---------------------------------------------------------------- already on this phone or computer, in the browser
  // Android (Chrome 84+) and computers (Chrome and Edge 140+) tell a page whether its app is installed (the manifest's
  // related_applications). Then the page says so and offers to open it: on computers through the browser's own box
  // (navigator.install opens an app that's already installed, Chrome and Edge 158+), or the calendar in a new window
  // (Chrome 139+ opens links to an installed app in the app); on Android, where no page can open the app, the icon.
  async function hasApp() {
    if (as) return /has-app$/.test(as);
    try { return ((await (navigator.getInstalledRelatedApps ? navigator.getInstalledRelatedApps() : [])) || []).length > 0; } catch { return false; }
  }
  function appHere() {
    const canInstallApi = typeof navigator.install === "function";
    const btn = android && !canInstallApi ? ""
      : canInstallApi ? `<button id="open-app" class="big" type="button">Open FM Events</button>`
      : `<a id="open-app" class="big" href="../" target="_blank" rel="noopener" style="display:grid;place-items:center;text-decoration:none">Open FM Events</a>`;
    $("intro").innerHTML = `<h1>You already have the app</h1>
      <p class="lead"><b>FM Events</b> is already on this ${android ? "phone" : "computer"}.${btn ? "" : " Just tap its icon on your home screen to open it."}</p>${btn}`;
    const b = $("open-app");
    if (b && canInstallApi) b.addEventListener("click", async () => {
      try { await navigator.install(); } catch (e) { if (!(e && e.name === "AbortError")) open("../", "_blank", "noopener"); }
    });
    $("steps").hidden = true;
  }

  // ---------------------------------------------------------------- already in the app (?as=installed only: real visits go to the calendar)
  if (installed) {
    $("intro").innerHTML = `<h1>You're all set</h1><p class="lead">You're using the app version of the calendar.</p>
      <a class="big" href="../" style="display:grid;place-items:center;text-decoration:none">Open the calendar</a>`;
    $("browser-way").hidden = true;
  } else {
    $("add").addEventListener("click", add);
    if ((iOS && !inApp && !iosOther) || macSafari) AppMode.writeCarry(); // in case they use Safari's menu without the button (Safari copies cookies into an app added to a Mac's Dock too)
    // To iPhone users, the reasons always include this one (Adam, 2026-12-30): "Whenever we are mentioning reasons for using the
    // app to iPhone users, we should mention the fact that their reports and settings would be saved." Safari on Macs does the same
    if (iOS || macSafari) $("saved").innerHTML = `<span>Your reports and settings come along and stay saved<small>In the browser, ${ipad ? "iPads" : iOS ? "iPhones" : "Safari"} can erase them after about a week without a visit</small></span>`;
    // ?show=steps (the tip after a first report, assets/appmode.js): the steps right away
    if (new URLSearchParams(location.search).get("show") === "steps") add();
    // Where the page can't tell whether the app is there (iPhones, iPads, Android browsers without the check), a line
    // under the button for anyone who already has it
    const canCheck = as ? /^(android|desktop)/.test(as) : typeof navigator.getInstalledRelatedApps === "function";
    if (iOS || (android && !canCheck)) $("have-it").hidden = false;
    hasApp().then((yes) => { if (yes) appHere(); });
  }
  window.__install = { show, add, iOS, android, inApp, installed, safari, hasApp, P: Object.keys(P) }; // tests
})();
