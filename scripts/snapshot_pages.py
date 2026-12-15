"""Download the pages the French Market calendar updates read (Adam's link list), for the scheduled update to read.

Runs on GitHub's servers every Monday morning (.github/workflows/snapshot-pages.yml). The calendar's scheduled update
can't open these links itself (its page reader asks for an approval nobody is there to give), so this job fetches them
ahead of time. Pages are saved as downloaded, then packed and encrypted with the public key in
.github/snapshot-key.pub.pem: this repository is public, and the copies of other sites' pages aren't republished. Only the
private key, kept in Adam's private Claude Project, can open them.

Rules: identify the bot, honor each site's robots.txt, one page at a time with a pause between, and never try to get
around a refusal (a refused or failed page is logged as such, and the update falls back to searching for it).

Usage: python3 scripts/snapshot_pages.py <out dir> [YYYY-MM-DD run date, Central time; default today]
"""
import datetime as dt, gzip, json, os, sys, time, zlib, urllib.parse, urllib.request, urllib.robotparser
from zoneinfo import ZoneInfo

UA = "FrenchMarketCalendarBot/1.0 (+https://github.com/namebracelets/Calendar-; weekly, about 30 pages)"
EVERY_RUN = [
    ("arena-events", "https://www.smoothiekingcenter.com/events"),
    ("arena-start-times", "https://parking.com/new-orleans/sports/smoothie-king-center/events"),
    ("superdome", "https://new-orleans.events/venue/caesars-superdome/"),
    ("jazz-museum", "https://nolajazzmuseum.org/events"),
    ("convention-calendar", "https://www.neworleans.com/meeting-planners/convention-calendar/"),
    ("crew-center-port", "https://crew-center.com/new-orleans-louisiana-cruise-ship-schedule"),
    ("cruisemapper-port", "https://www.cruisemapper.com/ports/new-orleans-port-43"),
]
MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]


def month_pages(y, m):
    last = (dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1)).day
    tag = f"{y}-{m:02d}"
    sk = (f"https://www.songkick.com/metro-areas/11772-us-new-orleans?filters%5BminDate%5D={m:02d}%2F01%2F{y}"
          f"&filters%5BmaxDate%5D={m:02d}%2F{last:02d}%2F{y}")
    return [(f"{tag}-cruisedayguide", f"https://cruisedayguide.com/guide/new-orleans/sailings/{MONTH_NAMES[m - 1]}-{y}"),
            (f"{tag}-cruisemapper-port", f"https://www.cruisemapper.com/ports/new-orleans-port-43?month={tag}"),
            (f"{tag}-french-market", f"https://www.frenchmarket.org/events/month/{tag}/"),
            (f"{tag}-songkick-p1", sk), (f"{tag}-songkick-p2", sk + "&page=2"), (f"{tag}-songkick-p3", sk + "&page=3")]


def permit_pages(run_date):
    since = (run_date - dt.timedelta(days=42)).isoformat()          # about the last six weeks of filings (Adam's pattern)
    base = "https://data.nola.gov/resource/aib5-en5t.json?$q={q}&$where=application_submitted%3E%27{d}T00:00:00%27&$order=application_submitted&$limit=50"
    return [(f"permits-{name}", base.format(q=q, d=since)) for name, q in
            (("second-line", "second%20line"), ("2ndline", "2ndline"), ("attendees", "Attendees"))]


def page_list(run_date):
    pages = list(EVERY_RUN)
    y, m = run_date.year, run_date.month
    for i in range(3):                                              # this month and the next two cover both kinds of run
        yy, mm = y + (m - 1 + i) // 12, (m - 1 + i) % 12 + 1
        pages += month_pages(yy, mm)
    # Backups for the cruise list if CruiseMapper fails: cruisetimetables' whole-year port schedule (times and
    # passenger counts) for each year the three months touch, and cruisedig's next 50 arrivals. Neither lists river boats.
    # Last Monday of the month (a week later is next month): the end-of-month update also builds basic forecast months
    # up to a year ahead (Adam, 2026-12-15), so add CruiseMapper's month page and Songkick's first page for months 3–11 ahead.
    far = (run_date + dt.timedelta(days=7)).month != run_date.month
    if far:
        for i in range(3, 12):
            yy, mm = y + (m - 1 + i) // 12, (m - 1 + i) % 12 + 1
            tag, last = f"{yy}-{mm:02d}", (dt.date(yy + (mm == 12), mm % 12 + 1, 1) - dt.timedelta(days=1)).day
            pages.append((f"{tag}-cruisemapper-port", f"https://www.cruisemapper.com/ports/new-orleans-port-43?month={tag}"))
            pages.append((f"{tag}-songkick-p1", "https://www.songkick.com/metro-areas/11772-us-new-orleans?filters%5BminDate%5D="
                          f"{mm:02d}%2F01%2F{yy}&filters%5BmaxDate%5D={mm:02d}%2F{last:02d}%2F{yy}"))
    years = sorted({y, y + (m + 1) // 12} | ({y + (m + 10) // 12} if far else set()))
    pages += [(f"{yy}-cruisetimetables-year", f"https://www.cruisetimetables.com/new-orleans-louisiana-cruise-ship-schedule-{yy}.html")
              for yy in years]
    pages.append(("cruisedig-arrivals", "https://cruisedig.com/ports/new-orleans-louisiana/arrivals?page=1"))
    return pages + permit_pages(run_date)


ROBOTS = {}


def allowed(url):
    p = urllib.parse.urlsplit(url)
    root = f"{p.scheme}://{p.netloc}"
    if root not in ROBOTS:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(root + "/robots.txt", headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                rp.parse(r.read().decode("utf-8", "replace").splitlines())
        except urllib.error.HTTPError as e:
            rp.parse([] if e.code in (404, 410) else ["User-agent: *", "Disallow: /"])   # no robots.txt: allowed; refused: treat as not allowed
        except Exception:
            rp.parse([])
        ROBOTS[root] = rp
    return ROBOTS[root].can_fetch(UA, url)


def fetch(url, hops=0):
    """GET one page: follows a redirect within the same site (up to 3), and unpacks gzip or deflate bodies."""
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,application/json;q=0.9,*/*;q=0.8",
                                               "Accept-Encoding": "gzip, deflate"})
    try:
        r = urllib.request.urlopen(req, timeout=45)
    except urllib.error.HTTPError as e:
        loc = e.headers.get("Location")
        if e.code in (301, 302, 303, 307, 308) and loc and hops < 3:
            nxt = urllib.parse.urljoin(url, loc)
            if urllib.parse.urlsplit(nxt).netloc.split(":")[0].removeprefix("www.") == urllib.parse.urlsplit(url).netloc.removeprefix("www.") and allowed(nxt):
                return fetch(nxt, hops + 1)
        raise
    with r:
        body = r.read(); enc = (r.headers.get("Content-Encoding") or "").lower()
        if enc == "gzip" or body[:2] == b"\x1f\x8b": body = gzip.decompress(body)
        elif enc == "deflate": body = zlib.decompress(body, -zlib.MAX_WBITS) if body[:1] != b"x" else zlib.decompress(body)
        return body, r.headers.get("Content-Type") or "", r.status


def main(out, run_date):
    os.makedirs(out, exist_ok=True)
    index = []
    for name, url in page_list(run_date):
        rec = dict(name=name, url=url)
        if not allowed(url):
            rec.update(status="robots.txt disallows", ok=False)
        else:
            for attempt in (1, 2):
                try:
                    body, ctype, status = fetch(url)
                    ext = "json" if "json" in ctype or url.split("?")[0].endswith(".json") else "html"
                    fn = f"{name}.{ext}"
                    open(os.path.join(out, fn), "wb").write(body)
                    rec.update(status=status, ok=True, file=fn, bytes=len(body))
                    break
                except urllib.error.HTTPError as e:
                    rec.update(status=e.code, ok=False)
                    if e.code == 429 and attempt == 1:          # asked to slow down: wait as told (at most 2 minutes), try once more
                        wait = e.headers.get("Retry-After") or "60"
                        time.sleep(min(120, int(wait)) if wait.isdigit() else 60)
                        continue
                    break
                except Exception as e:
                    rec.update(status=f"error: {type(e).__name__}", ok=False)
                    break
        rec["fetched_at"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
        index.append(rec)
        print(name, rec["status"], rec.get("bytes", ""))
        time.sleep(3)
    json.dump(dict(run_date=run_date.isoformat(), pages=index), open(os.path.join(out, "index.json"), "w"), indent=1)


if __name__ == "__main__":
    today = dt.datetime.now(ZoneInfo("America/Chicago")).date()
    main(sys.argv[1], dt.date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else today)
