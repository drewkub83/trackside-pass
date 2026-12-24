#!/usr/bin/env python3
"""Finishing orders with driver names for "Your garage" (docs/garage-design.md): Formula 1, NASCAR Cup, IndyCar, MotoGP, IMSA, WEC and GT World Challenge Europe.
Writes tools/garage/<year>.json, one line per class of a race: {"id","s" series,"d" race day,"name","cls","cars","rows":[[position,[driver ids]]...]} plus "names" (id -> name).
Run by .github/workflows/garage-results.yml. A stored race is read again for 10 days (penalties), then left alone. Each source is read on its own:
one that fails is reported and the others still save.

IMSA: imsa.com blocks tools and its timing forbids reuse, so the order comes from the race points in the championship points sheet (a PDF) that NBC Sports
links in its race reports: points give the position in class. The sheet holds the whole season, so a report that was missed is made good by the next one.
nbcsports.com asks tools to wait 10 seconds between pages.

Options: --year 2026, --series imsa,wec, --all (read every race again), --sheet <file or address> (IMSA points sheet), --dry-run,
--missing (for the timed run: a race over 3 days old without a result adds one line to ALERTS.md; a source that is down for one run is no error), --test (self-check, no network).
Needs node, and PyMuPDF for IMSA and WEC."""
import sys, os, re, json, datetime, time, html, difflib, threading, unicodedata, subprocess, urllib.request
from concurrent.futures import ThreadPoolExecutor as Pool
A = sys.argv[1:]
def opt(n, d=None): return A[A.index(n) + 1] if n in A else d
sys.argv = sys.argv[:1]                                     # the readers below look at the command line too
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dataio as D
TODAY = datetime.datetime.now(datetime.timezone.utc).date()
YEAR = int(opt("--year", TODAY.year)); FILE = f"tools/garage/{YEAR}.json"; FRESH = 10
PDF = threading.Lock()                                      # PyMuPDF must not read two files at once
STORED = {}                                                 # id -> race, as saved

# ---- one id per driver, whatever a series calls them
ALIAS = {"phillip-peng": "philip-peng", "maximilian-goetz": "maximilian-gotz", "kazuko-kotaka": "kazuto-kotaka", "benji-goethe": "benjamin-goethe", "abdulla-ali-al-khelaifi": "abdulla-al-khelaifi",
         "ghanim-salah-al-maadheed": "ghanim-salah-al-maadeed", "ollie-millroy": "oliver-millroy", "sal-sanjay": "sai-sanjay", "marcos-siebert": "marco-siebert", "hh-prince-jefri-ibrahim": "prince-jefri-ibrahim",
         "matias-perez-companc": "mathias-perez-companc", "jeff-machiels": "jef-machiels", "philip-hanson": "phil-hanson", "nicolas-varrone": "nico-varrone", "nicolas-pino": "nico-pino", "matthew-bell": "matt-bell",
         "daniel-harper": "dan-harper", "benjamin-barker": "ben-barker", "thomas-sargent": "tom-sargent", "zach-robichon": "zacharie-robichon", "georgios-kolovos": "george-kolovos", "christopher-froggatt": "chris-froggatt",
         "aleksei-nesov": "alexey-nesov", "jonathan-adam": "jonny-adam", "edward-cheever": "eddie-cheever", "tomas-pintos": "tommy-pintos"}
SQUASH = {re.sub("-", "", k): v for k, v in ALIAS.items()}
def tidy(n): return re.sub(r"\s+", " ", re.sub(r"^[*#]\s*|\s*\(.{1,3}\)$|\s*#$", "", n or "")).strip()
def did(n):
    n = re.sub(r"\b(Jr|Sr|II|III)\b\.?", "", tidy(n)).replace("ø", "o").replace("Ø", "O").replace("ß", "ss").replace("ı", "i")
    s = re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", re.sub(r"['’.]", "", n)).encode("ascii", "ignore").decode().lower()).strip("-")
    return SQUASH.get(s.replace("-", ""), s)
def due(rid, d):
    """Read this race? Not stored yet, or still inside the days in which a penalty can move the order."""
    return "--all" in A or rid not in STORED or (d and (TODAY - datetime.date.fromisoformat(d)).days <= FRESH)
def race(s, d, name, cls, rows, key=None):
    """rows: [[position, [names]]]. Three cars or fewer is a broken page, not a race."""
    rows = [[p, [tidy(n) for n in w if tidy(n)]] for p, w in rows]
    if len(rows) < 4 or not all(w for _, w in rows): return None
    return {"id": f"{s}|{key or d}|{cls}", "s": s, "d": d, "name": name, "cls": cls, "cars": max(len(rows), max(p for p, _ in rows)), "rows": rows}
def order(names): return [[i + 1, w] for i, w in enumerate(names)]

# ---- the series
def f1():
    import f1_update as F
    R = {}; off, tot = 0, 1
    while off < tot:
        m = F.get(f"{YEAR}/results.json?limit=100&offset={off}"); tot = int(m["total"]); off += 100; time.sleep(.5)
        for r in m["RaceTable"]["Races"]: R.setdefault((r["date"], r["raceName"]), []).extend(r["Results"])
    return [race("f1", d, n, "Race", order([[x["Driver"]["givenName"] + " " + x["Driver"]["familyName"]] for x in sorted(q, key=lambda x: int(x["position"]))])) for (d, n), q in R.items()]
def nascar():
    import nascar_game as N
    def one(r):
        d = r["race_date"][:10]
        if re.search(r"Clash|All-Star|Duel", r["race_name"], re.I) or r.get("race_type_id") not in (1, None) or d > TODAY.isoformat() or not due(f"nascar|{d}|Race", d): return None
        rows = N.finished(r, N.feed(YEAR, r["race_id"]))
        return race("nascar", d, r["race_name"], "Race", order([[x["driver_fullname"]] for x in sorted(rows, key=lambda x: x["finishing_position"])])) if rows else None
    with Pool(4) as p: return list(p.map(one, N.calendar(YEAR)))
def indycar():
    import indycar_game as I
    out, seen = [], {}
    for r in I.seasons([str(YEAR)]):
        d = str(r["date"]); seen[d] = seen.get(d, 0) + 1    # INDYCAR gives both Milwaukee races the same date
        if r["rows"]: out.append(race("indycar", d, r["name"], "Race", order([[x["name"]] for x in sorted(r["rows"], key=lambda x: x["fin"])]), d if seen[d] == 1 else f"{d} race {seen[d]}"))
    return out
def motogp():
    import motogp_update as M
    S = next(x for x in M.get("results/seasons") if x["year"] == YEAR)
    def one(e):
        d = e["date_end"][:10]
        if e.get("test") or not due(f"motogp|{d}|Race", d): return None
        r = next((x for x in M.get(f"results/sessions?eventUuid={e['id']}&categoryUuid={M.CAT_MOTOGP}") or [] if x.get("type") == "RAC"), None)
        c = ((M.get(f"results/session/{r['id']}/classification?test=false") or {}).get("classification") or []) if r else []
        return race("motogp", d, e["name"], "Race", order([[x["rider"]["full_name"]] for x in sorted(c, key=lambda x: x.get("position") or 999)]))   # retired riders come last, in the page's order
    with Pool(4) as p: return list(p.map(one, M.get(f"results/events?seasonUuid={S['id']}&isFinished=true") or []))
def wec():
    import wec_game as E
    pages = " ".join(E.get(x) for x in ("/en/", f"/en/season/{YEAR}", "/en/page/resultats-1")); out = []
    def crew(n):   # the season's car page: only for a race whose entry list is not there any more
        h = E.get(f"/en/car/{YEAR}/{n}"); return [E.cap(E.clean(x), True) for x in dict.fromkeys(re.findall(r'<a[^>]*href="[^"]*/en/driver/[^"]*"[^>]*>([\s\S]*?)</a>', h)) if " " in E.clean(x)]
    for sl in dict.fromkeys(re.findall(r"/en/race/([a-z0-9-]+-%d)\b" % YEAR, pages)):
        if "prologue" in sl or not any(due(f"wec|{sl}|{c}", STORED.get(f"wec|{sl}|{c}", {}).get("d")) for c in ("Hypercar", "LMGT3")): continue
        pg = E.get(f"/en/race/{sl}"); rid = re.search(r"raceId=(\d+)", pg); days = [x for x in re.findall(r"(20\d\d-\d\d-\d\d)T\d\d:\d\d", pg) if x[:4] == str(YEAR)]
        if not rid or not days: continue
        T = {m.group(1): rows for hd, rows in E.tables(E.get(f"/en/race/summary/{rid.group(1)}")) if (m := re.match(r"(Hypercar|LMGT3) results", hd)) and len(rows) > 3}
        if not T: continue
        i = pg.find("ENTRY LIST"); m = re.search(r'href="([^"]*document/download/\d+)"', pg[pg.rfind("<a", 0, i):i]) if i > 0 else None
        pdf = E.get(m.group(1), True) if m else b""
        with PDF: who = {c[0]: c[2].split(" / ") for v in E.read_entry_list(pdf).values() for c in v if c[2]} if pdf else {}
        for cls, rows in T.items():
            k = rows[0].index("N°"); nums = [r[k].strip("#") for r in rows[1:]]; lost = [n for n in nums if n not in who]
            if lost and f"wec|{sl}|{cls}" in STORED: print(f"  wec: {sl} {cls}: no crew for {len(lost)} cars in the entry list, the stored order stays"); continue
            if lost:
                with Pool(4) as p: who.update(zip(lost, p.map(crew, lost)))
            out.append(race("wec", max(days), sl.replace("-", " ").rsplit(" ", 1)[0], cls, order([who[n] for n in nums]), sl))
    return out
def gtwce():
    import gtwce_lib as G
    end = {r["slug"]: r["end"] for r in G.entry_list_rows(str(YEAR)) if r["slug"]}; J = []
    for r in G.rounds(YEAR):
        d = end.get(r)
        if d and d <= TODAY and due(next((k for k in STORED if k.startswith(f"gtwce|{r} ")), ""), d.isoformat()): J += [(r, d.isoformat(), k) for k in ("main-race", "race-1", "race-2")]
    def one(a):
        r, d, k = a; t = [x for x in G.table(G.page(YEAR, r, k)) if x["Class"] == "Pro Cup" and x["Drivers"]]
        return race("gtwce", d, f"{r} {k}", "Pro", order([x["Drivers"].split(",") for x in t]), f"{r} {k}")
    with Pool(4) as p: return list(p.map(one, J))

# ---- IMSA
IMSA_AT = {"daytona": "Daytona", "sebring": "Sebring", "long-beach": "Long Beach", "laguna-seca": "WeatherTech Raceway", "detroit": "Detroit", "watkins-glen": "Watkins Glen", "canadian-tire-motorsport-park": "CTMP",
           "road-america": "Road America", "vir": "VIR", "indianapolis": "Indianapolis", "road-atlanta": "Michelin Raceway"}   # app track -> the sheet's column heading
PLACE = {350: 1, 320: 2, 300: 3, 280: 4, 260: 5, **{250 - 10 * i: 6 + i for i in range(25)}}
def read_sheet(data):
    """(year or None, {(class, heading): {position: [names]}}, problems) from a championship points sheet."""
    import pymupdf as fitz
    R, bad = {}, []
    for p in fitz.open(stream=data, filetype="pdf"):
        m = re.search(r"Championship (GTP|LMP2|GTDPRO|GTD PRO|GTD) Drivers", p.get_text())
        if not m: continue
        cls = "GTD Pro" if "PRO" in m.group(1) else m.group(1); W = p.get_text("words"); mid = lambda w: (w[0] + w[2]) / 2
        pos = next((w for w in W if w[4] == "Pos"), None)
        if not pos: bad.append(f"{cls}: no heading row"); continue
        top, body = pos[1] - 48, pos[3]                    # track names sit just above the turned "Qualifying" and "Race" headings
        cols = sorted((mid(w), w[4]) for w in W if w[4] in ("Race", "Qualifying") and pos[1] - 28 < w[1] < body and w[0] > pos[0] + 150)
        heads = {}
        for i in range(0, len(cols) - 1, 2):
            (a, qa), (b, rb) = cols[i:i + 2]
            if (qa, rb) != ("Qualifying", "Race"): bad.append(f"{cls}: headings out of order"); break
            c = (a + b) / 2; lo = c - 24; hi = c + 24
            heads[b] = " ".join(w[4] for w in sorted((w for w in W if w[4] != "Qualifying" and top < w[1] < pos[1] - 24 and lo < mid(w) < hi), key=lambda w: (round(w[1] / 4), w[0])))
        lines = {}
        for w in W:
            if w[1] > body - 1: lines.setdefault(round(w[1] / 3), []).append(w)
        off = 0
        for ws in lines.values():
            ws.sort(); first = cols[0][0] if cols else 999
            nm = " ".join(w[4] for w in ws if pos[2] + 5 < w[0] < first - 45); num = [w for w in ws if w[4].isdigit() and w[0] >= first - 45]
            if not nm or not num or not ws[0][4].isdigit(): continue
            total, cells = int(num[0][4]), num[1:]; off += total != sum(int(w[4]) for w in cells)
            for w in cells:
                x, kind = min(cols, key=lambda c: abs(c[0] - mid(w)))
                if kind != "Race": continue
                if int(w[4]) in PLACE: R.setdefault((cls, heads[x]), {}).setdefault(PLACE[int(w[4])], []).append(nm)
                elif int(w[4]): bad.append(f"{cls} {heads[x]}: {nm} has {w[4]} points, not a race score")
        if off: bad.append(f"{cls}: {off} rows do not add up to their total")
    return R, bad
def nbc(url):
    time.sleep(10)
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Trackside Pass data tools)"}), timeout=60) as r: return r.read()
def imsa():
    evs = [e for e in calendar("imsa") if e["d"][:4] == str(YEAR) and e["track"] in IMSA_AT]; day = {e["track"]: e["end"] for e in evs}; sheet = opt("--sheet")
    if sheet: data = open(sheet, "rb").read() if os.path.exists(sheet) else nbc(sheet)
    else:
        ran = sorted(e["end"] for e in evs if e["end"] < (TODAY + datetime.timedelta(days=1)).isoformat() and due(f"imsa|{e['track']}|GTP" if e["track"] != "canadian-tire-motorsport-park" else f"imsa|{e['track']}|GTD", e["end"]))
        if not ran: print("  imsa: nothing to read"); return []
        hub = nbc("https://www.nbcsports.com/imsa-on-nbc-sports").decode("utf-8", "replace"); data = None; best = ""
        news = [u for u in dict.fromkeys(re.findall(r"https://www\.nbcsports\.com/motor-sports/news/[a-z0-9-]+", hub)) if re.search(r"result|recap", u)]
        for u in news[:5]:                                 # the newest report that links a points sheet
            h = nbc(u).decode("utf-8", "replace"); pub = re.search(r'datePublished"\s*:\s*"(\d{4}-\d\d-\d\d)', h); pdf = re.search(r'https://nbcsports\.brightspotcdn\.com/[^"\'<> ]*championship-points[^"\'<> ]*\.pdf', h, re.I)
            if pub and pdf and pub.group(1)[:4] == str(YEAR) and pub.group(1) > best: best = pub.group(1); link = html.unescape(pdf.group(0))
        if not best or best < ran[0]: print(f"  imsa: no points sheet yet for the race of {ran[0]}"); return []
        print("  imsa: sheet", link); data = nbc(link)
    with PDF: R, bad = read_sheet(data)
    at = {v: k for k, v in IMSA_AT.items()}; out = []
    for b in bad: print("  imsa:", b)
    for (cls, head), P in R.items():
        t = at.get(head)
        if not t: print(f'  imsa: unknown column "{head}"'); FAILED.append("imsa"); continue
        out.append(race("imsa", day.get(t), t, cls, [[k, P[k]] for k in sorted(P)], t))
    return out
def calendar(sid=None):
    """The app's own events of the garage series: [{s, track, d, end, e}]."""
    js = """const fs=require('fs'),r=f=>fs.readFileSync('data/'+f,'utf8');const C=new Function(r('champs.js')+';return CHAMPS')(),T=[],o=[];
for(const f of fs.readdirSync('data')) if(f.endsWith('.js')&&r(f).startsWith('TRACKS.push')) new Function('TRACKS',r(f))(T);
for(const c of C) for(const t of T) for(const e of t.events||[]){ const x=(e.e||'')+' '+(e.s||''); if(c.match&&c.match.test&&c.match.test(x)&&!(c.skip&&c.skip.test&&c.skip.test(x))){ const d=new Date(e.d+'T12:00Z'); d.setUTCDate(d.getUTCDate()+(e.t||1)-1); o.push({s:c.id,track:t.id,d:e.d,end:d.toISOString().slice(0,10),e:x}); } }
console.log(JSON.stringify(o))"""
    ev = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, cwd=D.ROOT, check=True).stdout)
    return [e for e in ev if (e["s"] == sid if sid else e["s"] in SERIES) and not re.search(r"no WeatherTech|exhibition|All-Star|Duel|O'Reilly|Truck", e["e"], re.I)]
SERIES = {"f1": f1, "nascar": nascar, "indycar": indycar, "motogp": motogp, "imsa": imsa, "wec": wec, "gtwce": gtwce}; FAILED = []

def names_of(races):
    N = {}
    for r in races:
        for row in r["rows"]:
            for n in row[1]: N.setdefault(did(n), n)
    return N
def save(races, names):
    races = sorted(races, key=lambda r: (r["d"] or "", r["s"], r["name"], r["cls"])); J = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    os.makedirs(os.path.join(D.ROOT, "tools/garage"), exist_ok=True)
    D.write(FILE, '{"races":[\n' + ",\n".join(J(r) for r in races) + '\n],\n"names":{\n' + ",\n".join(f"{J(k)}:{J(names[k])}" for k in sorted(names)) + "\n}}\n")
def missing():
    """Races of the last 3 to 14 days with nothing stored: one line each in ALERTS.md, once."""
    al = D.read("ALERTS.md"); add = []
    for e in calendar():
        age = (TODAY - datetime.date.fromisoformat(e["end"])).days
        if not 3 <= age <= 14 or any(r["s"] == e["s"] and r["d"] and e["d"] <= r["d"] <= e["end"] for r in STORED.values()): continue
        tag = f"{e['s']} {e['track']} {e['d']}"; print("missing:", tag)
        if tag not in al: add.append(f"- {datetime.datetime.now(datetime.timezone.utc):%Y-%m-%dT%H:%MZ} | garage-results.yml | {tag} | no finishing order after {age} days | nothing scored; run tools/garage_results.py --series {e['s']} and read what it prints\n")
    if add and "--dry-run" not in A: D.write("ALERTS.md", al.replace("## OPEN\n", "## OPEN\n\n" + "".join(add), 1))

def main():
    if os.path.exists(os.path.join(D.ROOT, FILE)):
        o = json.loads(D.read(FILE)); names = o["names"]; STORED.update({r["id"]: r for r in o["races"]})
    else: names = {}
    old = json.dumps(STORED, sort_keys=True); todo = (opt("--series") or ",".join(SERIES)).split(",")
    def one(s):
        t = time.time()
        try: return s, [r for r in SERIES[s]() if r], time.time() - t
        except Exception as e: print(f"  {s} FAILED: {type(e).__name__}: {e}"); FAILED.append(s); return s, [], time.time() - t
    with Pool(len(todo)) as p:
        for s, got, t in p.map(one, todo):
            new = 0
            for r in got:
                if not due(r["id"], r["d"]): continue
                for n, nm in names_of([r]).items():
                    if n not in names:
                        if names and (c := difflib.get_close_matches(n, names, 1, .9)): print(f"  new driver {n}: the same person as {c[0]}? (ALIAS)")
                        names[n] = nm
                r["rows"] = [[p_, [did(n) for n in w]] for p_, w in r["rows"]]; new += STORED.get(r["id"]) != r; STORED[r["id"]] = r
            print(f"{s}: {len(got)} read, {new} new or changed, {t:.0f} s")
    if "--dry-run" not in A and json.dumps(STORED, sort_keys=True) != old: save(STORED.values(), names)
    if "--missing" in A: missing()
    if FAILED and "--missing" not in A: sys.exit("failed: " + ", ".join(sorted(set(FAILED))))
def test():
    assert did("Kyle Larson Jr.") == "kyle-larson" and did("Sébastien Bourdais") == "sebastien-bourdais" and did("Nicolas Varrone") == did("Nico Varrone") and did("Ayhancan Güven") == "ayhancan-guven" and did("* Denny Hamlin(P)") == "denny-hamlin"
    assert race("f1", "2026-01-01", "x", "Race", order([["A B"]] * 3)) is None and race("f1", "2026-01-01", "x", "Race", order([["A B"], [], ["C D"], ["E F"]])) is None
    r = race("imsa", "2026-01-01", "x", "GTP", [[1, ["A B"]], [2, ["C D"]], [3, ["E F"]], [6, ["G H"]]], "daytona"); assert r["cars"] == 6 and r["id"] == "imsa|daytona|GTP"
    day = lambda n: (TODAY - datetime.timedelta(days=n)).isoformat(); STORED["a"] = {}; assert due("b", day(40)) and due("a", day(9)) and not due("a", day(11))
    assert [PLACE[x] for x in (350, 260, 250, 10)] == [1, 5, 6, 30]
    import pymupdf as fitz; doc = fitz.open(); p = doc.new_page(width=792, height=612); put = lambda x, y, s: p.insert_text((x, y), s, fontsize=7)   # a small sheet drawn like the real one
    put(40, 130, "Championship GTP Drivers"); put(219, 216, "Daytona"); put(268, 216, "Sebring"); put(35, 260, "Pos"); put(58, 260, "Driver"); put(186, 250, "Total")
    for x in (216, 262): put(x - 10, 258, "Qualifying")
    for x in (240, 286): put(x - 6, 258, "Race")
    for i, (n, *c) in enumerate((("Ann One", 700, 30, 350, "/", 320), ("Bo Two", 675, 25, 300, "/", 350), ("Cy Three", 320, "/", 320, "/", "/"))):
        for x, v in zip((41, 58, 185, 216, 234, 262, 280), (i + 1, n, *c)): put(x, 272 + 10 * i, str(v))
    R, bad = read_sheet(doc.tobytes()); assert R == {("GTP", "Daytona"): {1: ["Ann One"], 3: ["Bo Two"], 2: ["Cy Three"]}, ("GTP", "Sebring"): {2: ["Ann One"], 1: ["Bo Two"]}} and bad == [], (R, bad)
    print("garage_results: ok")
if __name__ == "__main__": test() if "--test" in A else main()
