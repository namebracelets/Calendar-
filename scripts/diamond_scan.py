"""Monthly Diamond Tours scan (2026-12-15), run by the page-snapshot job on the first Monday of each month and by hand.
Does on a GitHub runner, with a headless Chromium, what claude/tools/diamond/diamond_rescan.js did in the browser on
Adam's laptop: loads Diamond's public "Join a Bus Tour" search for each zip (Diamond loads its results with scripts,
so a plain download sees none), keeps the New Orleans and Biloxi trips, and reads the day-by-day itinerary of any trip
not in diamond_known.txt. robots.txt allows these pages (it disallows only /health/operations). It pauses between
pages, names itself, and never touches sign-in or "Request Information" forms.
Usage: python3 diamond_scan.py <out dir>   → <out dir>/diamond.json"""
import json, os, re, sys, time
from playwright.sync_api import sync_playwright

UA = "FrenchMarketCalendarBot/1.0 (+https://github.com/namebracelets/Calendar-; monthly, about 60 pages)"
BASE = "https://www.diamondtours.com"
ZIPS = ["61602", "17870", "15222", "19103", "21202", "23219", "14604", "14202", "12207", "10001", "06103", "02108", "25301",
        "24011", "27601", "28202", "29201", "30303", "32202", "32801", "33602", "33901", "32301", "35203", "36602", "39201",
        "38103", "37203", "37902", "40202", "45202", "43215", "44113", "48226", "49503", "46204", "60601", "53202", "55401",
        "50309", "63101", "64106", "65806", "74103", "73102", "72201", "75201", "77002", "78205", "47708", "18503", "08608",
        "31401", "70801", "16501"]
KNOWN = set(re.findall(r"\b\d{7}\b", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "diamond_known.txt")).read()))
CARD = re.compile(r"^(\d+) (\d{4}) Tour (.+?) Distance: ([\d,]+) miles away Tour Dates: (.+?) Departing From: (.+?) \$([\d,]+) pp")
FLAGS = [("FM", r"French Market"), ("FQ", r"French Quarter"), ("GT", r"GUIDED TOUR OF NEW ORLEANS"), ("MGW", r"MARDI GRAS WORLD"),
         ("RB", r"RIVERBOAT|river cruise"), ("DES", r"DESTREHAN"), ("WW2", r"WORLD WAR II"), ("CAS", r"casino"),
         ("BSL", r"Bay St\. Louis"), ("NOH", r"New Orleans area hotel|New Orleans hotel"), ("FPC", r"Free People of Color")]


def page_text(pg):
    return pg.inner_text("main") if pg.query_selector("main") else pg.inner_text("body")


def search(pg, z):
    """Loads one zip's search and waits until the list of trips stops growing (Diamond fills it in with scripts)."""
    pg.goto(f"{BASE}/join-a-bus-tour/search?zip={z}", wait_until="domcontentloaded", timeout=60000)
    last, stable, txt, t0 = -1, 0, "", time.time()
    while time.time() - t0 < 30:
        time.sleep(0.5)
        loaded = pg.evaluate("""() => [...document.querySelectorAll('[wire\\\\:snapshot]')].some(el => { try {
            const s = JSON.parse(el.getAttribute('wire:snapshot'));
            return s.memo && s.memo.name === 'tour-search-results' && s.data && s.data.hasLoadedResults === true; } catch (e) { return false; } })""")
        txt = page_text(pg)
        n = txt.count("Tour # ")
        stable = stable + 1 if n == last else 0
        last = n
        if (n > 0 and stable >= 3) or (loaded and stable >= 3) or (n == 0 and re.search(r"no tours|no results|0 tours", txt, re.I)):
            return txt, True
    return txt, last > 0


def summary(txt):
    it = (txt.split("Daily Itinerary for this Tour")[1] if "Daily Itinerary for this Tour" in txt else "").split("Price Includes")[0]
    days = [d.strip() for d in re.split(r"\n\s*(?=Day \d+\s*\n)", it) if re.match(r"\s*Day \d+", d)]
    dates = re.search(r"([A-Z][a-z]+ \d{1,2}, \d{4} - [A-Z][a-z]+ \d{1,2}, \d{4})", txt)
    length = re.search(r"\((\d+) days", txt)
    flags = ";".join(re.match(r"Day (\d+)", d).group(1) + ":" + ",".join(k for k, r in FLAGS if re.search(r, d, re.I)) for d in days)
    return {"dates": dates.group(1) if dates else None, "days": length.group(1) if length else None, "summary": flags,
            "itinerary": it.strip()[:12000]}


def main(out):
    os.makedirs(out, exist_ok=True)
    res = {"started": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "zips": len(ZIPS), "errs": [], "cards": 0, "bad": 0,
           "trips": {}, "years": None}
    with sync_playwright() as p:
        b = p.chromium.launch()
        zips = ZIPS[:int(os.environ["DIAMOND_ZIPS"])] if os.environ.get("DIAMOND_ZIPS") else ZIPS
        for z in zips:
            t1, txt = time.time(), ""
            ctx = b.new_context(user_agent=UA)          # a fresh session per search (a reused page showed no trips after the first)
            pg = ctx.new_page()
            try:
                txt, ok = search(pg, z)
                if not ok:
                    res["errs"].append(f"{z}: results didn't finish loading")
                if res["years"] is None:
                    m = re.search(r"Display tours by year(.{0,120}?)Category", " ".join(pg.inner_text("body").split()))
                    res["years"] = re.findall(r"20\d\d", m.group(1)) if m else None
                cards = [" ".join(c.split("View Tour")[0].split()) for c in txt.split("Tour # ")[1:]]
                res["cards"] += len(cards)
                for c in cards:
                    if not re.search(r"New Orleans|Biloxi", c, re.I):
                        continue
                    m = CARD.match(c)
                    if not m:
                        res["bad"] += 1
                        continue
                    t = res["trips"].setdefault(m.group(1), {"name": m.group(3), "dates": m.group(5), "from": []})
                    if m.group(6) not in t["from"]:
                        t["from"].append(m.group(6))
            except Exception as e:
                res["errs"].append(f"{z}: {str(e)[:120]}")
            print(f"  zip {z}: {txt.count('Tour # ')} trips listed, {time.time() - t1:.0f}s"
                  + ("" if txt.count("Tour # ") else f" | page title {pg.title()!r} | text starts {' '.join(txt.split())[:160]!r}"), flush=True)
            ctx.close()
            time.sleep(2)
        res["new"] = sorted(n for n in res["trips"] if n not in KNOWN)
        res["gone"] = sorted(n for n in KNOWN if n not in res["trips"])
        res["itineraries"] = {}
        for n in res["new"]:
            ctx = b.new_context(user_agent=UA)
            pg = ctx.new_page()
            try:
                pg.goto(f"{BASE}/tours/{n}", wait_until="domcontentloaded", timeout=60000)
                txt = ""
                for _ in range(60):                       # up to about 30 seconds for the itinerary to appear
                    txt = pg.inner_text("body")
                    if "Daily Itinerary" in txt and "Price Includes" in txt:
                        break
                    time.sleep(0.5)
                res["itineraries"][n] = summary(txt) if "Daily Itinerary" in txt else {"error": "itinerary didn't load", "chars": len(txt)}
            except Exception as e:
                res["itineraries"][n] = {"error": str(e)[:120]}
            ctx.close()
            time.sleep(2)
        b.close()
    res["finished"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    json.dump(res, open(os.path.join(out, "diamond.json"), "w"), indent=1)
    print(f"Diamond scan: {res['zips']} zips, {len(res['errs'])} problems, {res['cards']} cards, {len(res['trips'])} New Orleans/Biloxi "
          f"trips, {len(res['new'])} new, {len(res['gone'])} no longer listed, years {res['years']}, itineraries read "
          f"{sum('summary' in v for v in res['itineraries'].values())}/{len(res['new'])}")
    for e in res["errs"][:10]:
        print("  problem:", e)


if __name__ == "__main__":
    main(sys.argv[1])
