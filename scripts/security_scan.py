"""Safety check of the whole site, run by .github/workflows/security-scan.yml every Monday and whenever main changes
(Adam, 2026-12-24, 9:41 PM: check regularly for new threats, without spending more of his data than it's worth; this runs
free on GitHub). It fails when the site holds something its own code has never needed, which is what a hijacked site
looks like:
  - a script, frame, style or picture from another site, or any outside address not on the short list below;
  - code that builds code out of text, code hidden in a listing, or a page whose security policy was loosened;
  - a changed Excel reader, a new kind of file, or a GitHub job that is new, unpinned or allowed to do more.
When a real change needs one of these, add it here in the same commit and say why.
Usage: python3 -I scripts/security_scan.py <calendar repository> <short-address repository>"""
import hashlib, json, os, re, subprocess, sys
from html.parser import HTMLParser

HOSTS = {"namebracelets.github.io", "docs.google.com", "script.google.com", "*.googleusercontent.com",
         "api.weather.gov", "www.weather.gov", "mesonet.agron.iastate.edu",
         "open-meteo.com", "api.open-meteo.com", "archive-api.open-meteo.com", "previous-runs-api.open-meteo.com",
         "api.github.com", "github.com", "www.w3.org",
         "wwoz.org", "www.wwoz.org", "wwoz-sc.streamguys1.com", "wwoz.streamguys1.com", "*.streamguys1.com"} # the radio (2026-12-28)
SCRIPT_HOSTS = HOSTS | {"api.anthropic.com"}                      # Ask AI, from the Google script only
CONNECT = {"index.html": {"api.open-meteo.com", "archive-api.open-meteo.com", "previous-runs-api.open-meteo.com",
                          "api.weather.gov", "docs.google.com", "script.google.com", "*.googleusercontent.com"},
           "admin/index.html": {"api.github.com"}, "app/index.html": set()}
# The calendar and its test copy, for trying new features (2026-12-26; README, "The test copy"), may use the same addresses
BOTH = ("index.html", "test.html")
# WWOZ 90.7 FM, behind the music note (Adam, 2026-12-28). Sound only: no script, picture or other data comes from there. On computers the
# calendar fetches that sound itself and hands it to the player piece by piece ("blob:", sound made by the page; 2026-12-30, for Microsoft Edge)
MEDIA = {page: {"wwoz.org", "www.wwoz.org", "*.streamguys1.com", "blob:"} for page in BOTH}
CONNECT["index.html"] |= {"wwoz-sc.streamguys1.com", "wwoz.streamguys1.com"}
# The Traffic & Weather page (Adam, 2026-12-30): street and radar pictures, the city's 911 list, the state's roadwork list and the parade
# routes, as pictures and figures only; and Waze's live map, in a closed frame of its own that opens only when somebody asks for it
# (the radar is the Weather Service's own picture, and its forecast is read from NOAA's public files, as numbers)
ROADS = {"tile.openstreetmap.org", "opengeo.ncep.noaa.gov", "noaa-hrrr-bdp-pds.s3.amazonaws.com", "eocgis.nola.gov:6443", "maps.dotd.la.gov", "services.arcgis.com"}
PICTURES = {page: {"tile.openstreetmap.org", "opengeo.ncep.noaa.gov"} for page in BOTH}
CONNECT["index.html"] |= ROADS - PICTURES["index.html"]
CONNECT["test.html"] = CONNECT["index.html"]
FRAMES = {page: {"embed.waze.com", "www.waze.com"} for page in BOTH}
FRAME = {f"{folder}/traffic.js": ('const WAZE = "https://embed.waze.com/iframe?zoom=', "it.src = WAZE;", 'it.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox");', 'it.setAttribute("allow", "");') for folder in ("assets", "test-files")}
ROAD_HOSTS = {h.split(":")[0] for h in ROADS} | FRAMES["index.html"] | {"www.openstreetmap.org", "nola.gov", "streetwise.nola.gov", "ready.nola.gov", "511la.org", "radar.weather.gov"} # the last six are links
KINDS = {".html", ".js", ".css", ".json", ".md", ".svg", ".png", ".webp", ".webmanifest", ".csv", ".gs", ".mjs", ".py", ".yml",
         ".pem", ".txt", ".nojekyll"}                             # .webp: Claudia's pictures (2026-12-26)
# Scripts that may add one script to their page, and which: the admin page its Excel reader; the calendar Claudia (2026-12-26).
# Her code is a copy kept here; the large files of her face and voice come from Adam's own repository at the same address
ADDS = {"assets/admin.js": ("assets/vendor/",), "assets/ask-claudia.js": ('"assets/claudia/claudia.js"',), "test-files/ask-claudia.js": ('"assets/claudia/claudia.js"', '"test-files/claudia/claudia.js"')}
JOBS = {"build-weather-normals.yml": "write", "snapshot-pages.yml": "write", "station-weather.yml": "write",
        "security-scan.yml": "read", "launch-2027-01.yml": "write"}  # the last one only until the January 1 launch is done
EXCEL = ("assets/vendor/xlsx-0.20.3.full.min.js", "cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41")
# Claudia's own files, by their SHA-256: her code (as in her repository, plus her resting face, 2026-12-27), the
# worker that makes her voice, and the samples of the original Claudia's voice (data; .wasm is only the name)
CLAUDIA = {"claudia/claudia.js": "687060fe57ba9e1e74e1bf0a6f5363c80d016210ce260ceaaa4fc59f87dcdd88",
           "claudia/speak15.js": "762660e434ff17535ac3fb4facb8e29517cc6aff17292f568751e1c4f74cd7d6",
           "claudia/moods13.wasm": "79fa3e03896c3aecddba7a65ea3aad6333a6676decbeabe4f07559bd0bc0645a"}
# What she says when she's tapped, recorded (2026-12-28): sound, and the only .mp3 files here
LINES = {"events-click": "d60ef6e6259b988f307826b8d8478a41a25d120dc6a73b4a8200bfeb06a55ef1",
         "events-first-click": "810c4421e42d3827250958b5c4dbb791cddeba92b2f0017b0c880edcf97f2421",
         "events-first-tap": "e100c541e438cf897ff5145bdf9760a61a38d426cae44f7256c5fc3fa6224a8d",
         "events-tap": "0993c00623506a2d59abcd53757bfbb609ff3ffe570aa7c904755f20bb188ec4",
         "hello": "5daa6cfc24ce51e499b31c1ddd105f214b51ed71fb67161a6d7bd972009b1a8e",
         "method-click": "25ba85fe151fd6e0dc26bd8f77c27206e7dd2616dd47d10ad0385d72f3014eff",
         "method-tap": "264a3ea7c7803c126b3d802542e475739316af758463516442a29256849f383a",
         "moment": "865f835c974ddd9a4d9e6ce732d72d2d8caeaaf11f49dc61facbdfa44f2ff9e4",
         "moment-traffic": "300b3c64eb9bef2ea8465c55f814e6a23e046c3ee886871cd29f0cee89e04fe0",
         "more": "272ae88e69579b5c9b783dc72555de8203a5fe64b61dc3d9256d56c33d647cbe",
         "more-past": "8a58369b82e7896c7b114e46259c0c11a3c01b0ff7a129d0278a243aca03c24f",
         "sales-click": "df1c6b1c8158b76bc234082aeb01c6bfdf86ab0fd7e3333911b0743749237694",
         "sales-first-click": "c12694e6b333ca712b6f1a7f7c032bc81c5d934106da4999b4e8f08bdba3824e",
         "sales-first-tap": "cfa462a8e74d61d207bd8a2f8b9bdb385163fef99d4867b96ac10fc87ddbd493",
         "sales-tap": "b35e92b9c988622f407ffd62e77f8d17c9e8cf7248ae7deb53245402d28bcbe4",
         "soon": "365b4d9b88b41594e176bad2acab4d400b45de7565c18ecdf6bf57faffb5e039"}
CLAUDIA |= {f"lines/{name}.mp3": sha for name, sha in LINES.items()}
CLAUDIA = {f"{folder}/{name}": sha for folder in ("assets", "test-files") for name, sha in CLAUDIA.items()}
# The short address's two pages each hold one small script (straight to the calendar), by its SHA-256
INLINE = {"index.html": "723632e0b04b23dab50af943106d7de4ad1146a9e1104c20cdc7a96276fbbf57", "app/index.html": "4ffd5372696d307d2c67293bebd1d3ce8937feac8f92b4882b86df38efd60cf1"}

problems, looked = [], 0


def bad(where, what):
    problems.append(f"{where}: {what}")


def addresses(where, text, allowed):
    for host in set(re.findall(r"https?://([\w.*-]+)", text)) - allowed:
        bad(where, f"an address the app has never used: {host}")


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags, self.inline, self._in = [], [], False

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, {k: v or "" for k, v in attrs}))
        self._in = tag == "script" and "src" not in dict(attrs)
        if self._in: self.inline.append("")

    handle_startendtag = handle_starttag

    def handle_data(self, data):
        if self._in: self.inline[-1] += data

    def handle_endtag(self, tag):
        if tag == "script": self._in = False


def check_page(name, text, root):
    p = Page(); p.feed(text)
    addresses(name, text, HOSTS | (ROAD_HOSTS if name in BOTH and not root else set()))
    for tag, a in p.tags:
        if tag in ("iframe", "frame", "object", "embed", "base", "applet", "portal", "fencedframe"): bad(name, f"a <{tag}> tag")
        for k, v in a.items():
            if k.startswith("on"): bad(name, f"code in a tag ({k})")
            if re.match(r"\s*(javascript|vbscript|data:text)", v, re.I): bad(name, f"code in a link ({k})")
            if k in ("src", "srcset", "action", "formaction", "poster") and re.match(r"\s*(https?:)?//", v): bad(name, f"something loaded from another site: {v[:80]}")
        if tag == "link" and a.get("rel") != "canonical" and re.match(r"\s*(https?:)?//", a.get("href", "")): bad(name, f"a file from another site: {a['href'][:80]}")
        if tag == "meta" and a.get("http-equiv", "").lower() == "refresh" and not (root and re.fullmatch(r"0; url=/Calendar-/(app/)?", a.get("content", ""))): bad(name, "a page that sends visitors elsewhere")
    code = [s for s in p.inline if s.strip()]
    if root:
        if [hashlib.sha256(s.encode()).hexdigest() for s in code] != [INLINE.get(name)]: bad(name, "its script changed")
        return
    if code: bad(name, "a script written into the page")
    csp = [a.get("content", "") for t, a in p.tags if t == "meta" and a.get("http-equiv", "").lower() == "content-security-policy"]
    if len(csp) != 1: return bad(name, "no security policy" if not csp else "more than one security policy")
    rules = {r.split()[0]: set(r.split()[1:]) for r in csp[0].split(";") if r.strip()}
    if len(rules) != len([r for r in csp[0].split(";") if r.strip()]): bad(name, "its security policy says something twice (browsers go by the first)")
    want = {"default-src": {"'self'"}, "script-src": {"'self'"}, "object-src": {"'none'"}, "base-uri": {"'self'"}, "form-action": {"'self'"}}
    for k, v in want.items():
        if rules.get(k) != v: bad(name, f"its security policy was loosened ({k})")
    extra = {re.sub(r"^https://", "", c) for c in rules.get("connect-src", {"'self'"})} - {"'self'"} - CONNECT[name]
    if extra: bad(name, f"its security policy allows new addresses: {', '.join(sorted(extra))}")
    if {re.sub(r"^https://", "", c) for c in rules.get("media-src", set())} - {"'self'"} - MEDIA.get(name, set()): bad(name, "its security policy allows sound or video from a new address")
    if {re.sub(r"^https://", "", c) for c in rules.get("frame-src", {"'self'"})} - {"'self'"} - FRAMES.get(name, set()): bad(name, "its security policy allows a frame from a new address")
    if {re.sub(r"^https://", "", c) for c in rules.get("img-src", set())} - {"'self'", "data:"} - PICTURES.get(name, set()) or rules.get("style-src", set()) - {"'self'", "'unsafe-inline'"} or rules.get("font-src", set()) - {"'self'"}: bad(name, "its security policy allows new sources")


def check_script(name, text):
    addresses(name, text, SCRIPT_HOSTS if name.endswith(".gs") else HOSTS | ROAD_HOSTS)
    for pattern, what in ((r"\beval\s*\(", "eval"), (r"\bnew\s+Function\b|\bFunction\s*\(\s*[\"'`]", "new Function"), (r"document\.write", "document.write"),
                          (r"\bimportScripts\b|\bimport\s*\(", "a script loaded from elsewhere"), (r"\bset(Timeout|Interval)\s*\(\s*[\"'`]", "a timer that runs text"),
                          (r"\bsrcdoc\b|createElement\(\s*[\"'`](object|embed)", "a hidden frame"), (r"(\\x[0-9a-f]{2}){12}|(\\u[0-9a-f]{4}){12}", "hidden (encoded) text")):
        if re.search(pattern, text, re.I): bad(name, what)
    frames = len(re.findall(r"createElement\(\s*[\"'`]iframe", text, re.I))
    if frames and (frames > 1 or name not in FRAME or not all(x in text for x in FRAME[name])): bad(name, "a hidden frame")
    made = len(re.findall(r"createElement\(\s*[\"'`]script", text, re.I))
    if made > (1 if name in ADDS else 0) or (name in ADDS and not any(x in text for x in ADDS[name])): bad(name, "a script added to the page")
    if any(len(line) > 6000 for line in text.splitlines()): bad(name, "a very long line, the way hidden code looks")


def check_job(name, text):
    short = os.path.basename(name)
    if short not in JOBS: return bad(name, "a new GitHub job")
    for uses in re.findall(r"uses:\s*(\S+)", text):
        if not re.fullmatch(r"actions/(checkout|setup-node|upload-artifact|download-artifact)@[0-9a-f]{40}", uses): bad(name, f"an action that isn't GitHub's own, pinned: {uses}")
    if re.search(r"pull_request|workflow_run|issue|secrets\.|self-hosted|id-token|packages:|write-all", text): bad(name, "a trigger, secret or right it has never needed")
    rights = set(re.findall(r"^\s+([a-z-]+): (?:write|read)\s*$", text, re.M))
    if rights - {"contents"} or (JOBS[short] == "read" and "contents: write" in text): bad(name, "more rights than it needs")


def check(folder, root=False):
    global looked
    names = subprocess.run(["git", "-C", folder, "ls-files", "-z"], capture_output=True, check=True, text=True).stdout.split("\0")
    for name in filter(None, names):
        path, ext = os.path.join(folder, name), os.path.splitext(name)[1] or os.path.basename(name)
        where = f"short address: {name}" if root else name
        looked += 1
        if os.path.islink(path): bad(where, "a link to another file"); continue
        raw = open(path, "rb").read()
        if name in CLAUDIA and not root:
            if hashlib.sha256(raw).hexdigest() != CLAUDIA[name]: bad(where, "one of Claudia's own files changed")
            continue
        if ext not in KINDS: bad(where, "a kind of file this site has never had"); continue
        if name == EXCEL[0]:
            if hashlib.sha256(raw).hexdigest() != EXCEL[1]: bad(where, "the Excel reader isn't SheetJS's official file")
            continue
        if ext == ".png":
            if not raw.startswith(b"\x89PNG\r\n\x1a\n") or not raw.endswith(b"IEND\xaeB`\x82"): bad(where, "a picture with something added")
            continue
        if ext == ".webp":
            if raw[:4] != b"RIFF" or raw[8:12] != b"WEBP" or int.from_bytes(raw[4:8], "little") + 8 != len(raw): bad(where, "a picture with something added")
            continue
        text = raw.decode("utf-8")
        if ext == ".html": check_page(name, text, root) if root or name in CONNECT else bad(where, "a new page")
        elif ext in (".js", ".gs"): check_script(name, text) if not root else bad(where, "a new script")
        elif ext == ".svg":
            if re.search(r"<script|<foreignObject|\son\w+\s*=|href\s*=\s*[\"'](?!#)|<!ENTITY", text, re.I): bad(where, "code or links inside a picture")
        elif ext in (".json", ".webmanifest"):
            json.loads(text)
            if re.search(r"<[a-z/!]|javascript:", text, re.I): bad(where, "code in the data")
            if "http://" in text: print(f"::warning title=Security scan::{where}: a source link without https (worth changing; not a danger to visitors)")
        elif ext == ".css":
            text = re.sub(r'@import "tailwindcss"[^;]*;', "", text) if name == "assets/site.src.css" else text    # the build's own source file
            if re.search(r"@import|url\(\s*[\"']?(https?:)?//|expression\(", text, re.I): bad(where, "a style loaded from another site")
        elif ext == ".yml": check_job(name, text)
    if not root:
        gone = {EXCEL[0], *CONNECT, *(f".github/workflows/{j}" for j in JOBS)} - set(names)
        for g in sorted(gone): bad(g, "missing")


if __name__ == "__main__":
    check(sys.argv[1]); check(sys.argv[2], root=True)
    for p in problems: print(f"::error title=Security scan::{p}")
    print(f"{looked} files looked at, {len(problems)} problem{'' if len(problems) == 1 else 's'}")
    sys.exit(1 if problems else 0)
