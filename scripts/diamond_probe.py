"""Test (2026-12-15): can a GitHub runner read Diamond Tours' public "Join a Bus Tour" search without Adam's laptop?
1) robots.txt, 2) a plain download of one search page, 3) a headless Chromium (Playwright) loading two searches and
one trip page. Prints counts and New Orleans/Biloxi trip numbers only. Never touches sign-in or request forms."""
import re, sys, json, time, urllib.request, urllib.robotparser

UA = "FrenchMarketCalendarBot/1.0 (+https://github.com/namebracelets/Calendar-; monthly, a few pages)"
BASE = "https://www.diamondtours.com"
ZIPS = ["61602", "70801"]

rp = urllib.robotparser.RobotFileParser(BASE + "/robots.txt")
try:
    with urllib.request.urlopen(urllib.request.Request(BASE + "/robots.txt", headers={"User-Agent": UA}), timeout=30) as r:
        print("robots.txt text:\n" + r.read().decode("utf-8", "replace")[:1500])
    rp.read()
    print("robots.txt: search allowed for our bot:", rp.can_fetch(UA, BASE + "/join-a-bus-tour/search?zip=61602"),
          "| trip pages allowed:", rp.can_fetch(UA, BASE + "/tours/2319543"))
except Exception as e:
    print("robots.txt: could not read", e)

try:
    req = urllib.request.Request(BASE + "/join-a-bus-tour/search?zip=61602", headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        html = r.read().decode("utf-8", "replace")
        print("plain download:", r.status, len(html), "bytes; 'Tour # ' cards:", html.count("Tour # "),
              "; livewire:", "wire:snapshot" in html)
except Exception as e:
    print("plain download failed:", e)

if "--browser" not in sys.argv or not rp.can_fetch(UA, BASE + "/join-a-bus-tour/search?zip=61602"):
    sys.exit(0)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(user_agent=UA)
    for z in ZIPS:
        t0 = time.time()
        try:
            pg.goto(f"{BASE}/join-a-bus-tour/search?zip={z}", wait_until="domcontentloaded", timeout=60000)
            last, stable = -1, 0
            for _ in range(80):
                txt = pg.inner_text("main") if pg.query_selector("main") else pg.inner_text("body")
                n = txt.count("Tour # ")
                stable = stable + 1 if (n == last and n > 0) else 0
                if stable >= 4:
                    break
                last = n
                time.sleep(0.5)
            cards = [c.split("View Tour")[0] for c in txt.split("Tour # ")[1:]]
            nola = [re.match(r"\s*(\d+)", c).group(1) for c in cards if re.search(r"New Orleans|Biloxi", c, re.I) and re.match(r"\s*(\d+)", c)]
            print(f"browser zip {z}: {len(cards)} cards, {len(nola)} New Orleans/Biloxi: {nola[:12]} ({time.time()-t0:.0f}s)")
        except Exception as e:
            print(f"browser zip {z}: failed {e}")
        time.sleep(3)
    try:
        pg.goto(f"{BASE}/tours/2319543", wait_until="domcontentloaded", timeout=60000)
        time.sleep(2)
        txt = pg.inner_text("body")
        print("trip page 2319543:", len(txt), "chars; has itinerary:", "Daily Itinerary" in txt)
    except Exception as e:
        print("trip page failed:", e)
    b.close()
