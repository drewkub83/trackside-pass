#!/usr/bin/env python3
"""Keeps the NTT INDYCAR SERIES and INDY NXT data current from INDYCAR's own site, with nobody's computer involved (called by tools/auto_update.py,
which GitHub Actions runs every 30 minutes Thu-Mon; also fine by hand). It reads
  indycar.com/api/results/SeasonDropDown      every event of every season with its session ids
  indycar.com/api/results/EventsSessionDetails the classification and every driver's best lap of one session
  indycar.com/Standings                        the official points table (plain HTML)
For each race that finished in the last 10 days at a venue the app has an event for:
  1. data/results.js   adds (or, on later runs, refreshes) the full classification of the race as an s:"indycar" entry
  2. data/standings.js rewrites the IndyCar driver standings (top 15) when a race was added or changed
  3. data/<track>.js   lowers the venue's lapRecord row if any session of the weekend produced a faster lap (the fastest lap in ANY session,
                       the project's rule; oval qualifying publishes only 4-lap averages, so only practice and race laps count there)
INDY NXT (s:"indynxt") comes from the same service with its own series id: results and standings only, no lap records. Two races in a weekend get one entry each,
told apart by `race` (the app's own session name, so the hub finds it).
Idempotent. Usage: python3 tools/indycar_update.py [--days 10] [--now 2026-09-07T12:00:00Z] [--since 2026-09-01] [--dry-run]"""
import sys, os, re, json, html, datetime, subprocess, urllib.request, concurrent.futures
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dataio as D
A = sys.argv[1:]; DRY = "--dry-run" in A
def opt(n, d=None): return A[A.index(n) + 1] if n in A else d
now = datetime.datetime.fromisoformat(opt("--now").replace("Z", "+00:00")) if opt("--now") else datetime.datetime.now(datetime.timezone.utc)
days = int(opt("--days", "10")); SINCE = datetime.date.fromisoformat(opt("--since")) if opt("--since") else now.date() - datetime.timedelta(days=days)
MARK = "(automatic update) "   # entries written by this script start their note with this; hand-written entries for the same race/season are never overwritten
SERIES = {   # id in the app -> INDYCAR's own series id, standings page, results page, name
 "indycar": ("b856a4f1-e85c-4fac-8c36-fd58d962227a", "https://www.indycar.com/Standings", "indycar.com/results/ntt-indycar-series", "INDYCAR.com"),
 "indynxt": ("09341e09-3216-4f89-a45f-db697d72ee13", "https://www.indynxt.com/Standings", "indynxt.com/results", "INDYNXT.com"),
}
API = "https://www.indycar.com/api/results/"
# venue -> (event-name regex, first year of the layout the map draws): the same table as tools/indycar_laprecords.py
VENUES = {
 "st-petersburg": (r"St\.? ?Pete", 2012), "long-beach": (r"Long Beach", 2009), "barber": (r"Barber|Alabama", 2010),
 "indianapolis": (r"^GMR Grand Prix$|^Sonsio Grand Prix$|Angie.s List Grand Prix|^INDYCAR Grand Prix$|^Grand Prix Of Indianapolis$|^Gallagher Grand Prix$", 2014),
 "indianapolis-oval": (r"Indianapolis 500|Indy 500", 1996), "detroit": (r"Detroit", 2023), "laguna-seca": (r"Laguna Seca|Monterey", 1996),
 "phoenix": (r"Phoenix|Desert Diamond|Good Ranchers", 2018), "arlington": (r"Arlington", 2026), "mid-ohio": (r"Mid-Ohio", 2010), "road-america": (r"Road America", 2016),
 # added Nov 6 2026: these venues were missing, so their results, standings and lap records were never imported automatically
 "wwt-raceway": (r"Bommarito|World Wide Technology|Gateway", 2010), "portland": (r"Portland", 2018), "milwaukee-mile": (r"Milwaukee|Makers and Fixers", 2010),
 "markham": (r"Markham", 2026), "barcelona-catalunya": (r"Barcelona", 2027), "kansas": (r"Kansas", 2027),
}
_seen = {}   # pages already read in this run
def get(path):
    if path not in _seen: _seen[path] = fetch(path)
    return _seen[path]
def fetch(path):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(path, headers={"User-Agent": "Mozilla/5.0 (Trackside Pass data tools)"}), timeout=40) as r: return r.read().decode("utf-8", "replace")
        except Exception: pass
    return ""
def api(name, **q): t = get(API + name + "?" + "&".join(f"{k}={v}" for k, v in q.items())); return json.loads(t) if t.startswith(("{", "[")) else None
def mdy(s): m, d, y = map(int, s.split("/")); return datetime.date(y, m, d)
def venue_of(name, sid="indycar"):
    if sid == "indynxt":   # its races carry no sponsor names ("Indianapolis Grand Prix Race 1", "INDY NXT by Firestone at Milwaukee Mile")
        if re.search(r"^Indianapolis Grand Prix", name): return "indianapolis", None
        name = re.sub(r"^INDY NXT by Firestone at ", "", name)
    for t, (rx, since) in VENUES.items():
        if re.search(rx, name, re.I) and not re.search(r"nxt|lights|test", name, re.I): return t, since
    return None, None

def recent_event(events_app):
    """True when a venue in VENUES has an app event that was on between SINCE and today. Otherwise there can be nothing to import, and INDYCAR's
    site is not read at all (finding race dates there means one slow request per race)."""
    for t in VENUES:
        for e in events_app.get(t, []):
            start = datetime.date.fromisoformat(e["d"])
            if start <= now.date() and start + datetime.timedelta(days=e["t"] - 1) >= SINCE: return True
    return False

def prefetch(years):
    """Read every race classification of these seasons side by side; the loop in main() then finds them already read."""
    ids = [s["EventsSessionID"] for y in years for ev in y["Events"] for s in ev["Sessions"] if s["SessionName"] == "Race"]
    with concurrent.futures.ThreadPoolExecutor(8) as pool: list(pool.map(lambda i: api("EventsSessionDetails", id=i), ids))

def main():
    events_app = D.track_events()
    if not recent_event(events_app): print(f"no event at an IndyCar venue since {SINCE}; nothing to read"); return
    for sid in SERIES: one_series(sid, events_app)

def app_race_name(track, appev, name):
    """The app's own name for this INDY NXT race ("Race 2 - INDY NXT by Firestone"): the hub matches a result to its session by it."""
    js = """const T=[];new Function('TRACKS',require('fs').readFileSync('data/'+process.argv[1]+'.js','utf8'))(T);console.log(JSON.stringify((T[0].sessions||[])
 .filter(s=>/INDY NXT/i.test(s.n)&&!s.fan&&!/practice|qualif|warm|test/i.test(s.n)&&s.d>=process.argv[2]&&s.d<=process.argv[3]).sort((a,b)=>(a.d+a.s).localeCompare(b.d+b.s)).map(s=>s.n)))"""
    end = (datetime.date.fromisoformat(appev["d"]) + datetime.timedelta(days=appev["t"] - 1)).isoformat()
    names = json.loads(subprocess.run(["node", "-e", js, track, appev["d"], end], capture_output=True, text=True, cwd=D.ROOT, check=True).stdout)
    m = re.search(r"Race (\d)$", name); k = int(m.group(1)) - 1 if m else 0
    return names[k] if k < len(names) else ("Race %d" % (k + 1) if m else "Race") + " - INDY NXT by Firestone"

def one_series(sid, events_app):
    years = api("SeasonDropDown", id=SERIES[sid][0])
    if not years: print(f"INDYCAR site unreadable ({sid})"); return
    wanted = [y for y in years if SINCE.year <= int(y["Year"]) <= now.year]
    prefetch(wanted)
    for yr in wanted:
        evs = yr["Events"]; newest = None   # INDYCAR lists the newest race first
        for n, ev in enumerate(evs):
            sess = {s["SessionName"]: s["EventsSessionID"] for s in ev["Sessions"]}
            if "Race" not in sess: continue
            race = api("EventsSessionDetails", id=sess["Race"])
            if not race or not race.get("records"): continue
            day = mdy(race["SessionDate"])
            if day < SINCE or day > now.date(): continue
            track, since = venue_of(ev["EventName"], sid)
            if not track: print(f'{ev["EventName"]}: no venue in the app'); continue
            appev = D.app_event(events_app, track, day.isoformat())
            print(f'{sid}: {ev["EventName"]} ({day}) -> {track}; app event {appev["d"] if appev else "none"}')
            if sid == "indynxt":
                if appev: import_result(sid, track, appev["d"], ev["EventName"], race, day, app_race_name(track, appev, ev["EventName"])); newest = newest or ev["EventName"]
                continue
            # a doubleheader weekend (Milwaukee 2026, 2027): INDYCAR lists each race as its own event (and its dates can repeat: in 2026 both showed Aug 30). The first race keeps
            # the weekend's start day as its key, the second uses the weekend's last day, so each race has its own result and its own Pick your podium game (keys are track|day|series).
            rkey = appev["d"] if appev else None
            if appev and any(venue_of(o["EventName"])[0] == track and mdy(((api("EventsSessionDetails", id={x["SessionName"]: x["EventsSessionID"] for x in o["Sessions"]}["Race"]) or {}).get("SessionDate")) or "1/1/1900") >= datetime.date.fromisoformat(appev["d"]) - datetime.timedelta(days=1) for o in evs[n + 1:n + 3] if "Race" in {x["SessionName"] for x in o["Sessions"]}):
                rkey = (datetime.date.fromisoformat(appev["d"]) + datetime.timedelta(days=appev["t"] - 1)).isoformat()
            if appev: import_result(sid, track, rkey, ev["EventName"], race, day); newest = newest or ev["EventName"]
            if day.year >= since: weekend_records(track, ev, sess, day.year)
        if newest: refresh_standings(sid, newest, evs[0], yr["Year"])   # on every run, not only when a result changed: the points page can be later than the result

def import_result(sid, track, d, name, race, day, rname=None):
    rows = sorted((r for r in race["records"] if r.get("PositionFinish")), key=lambda r: r["PositionFinish"])
    if len(rows) < 10: print("  race classification not complete yet"); return False
    lines = ",\n".join("        " + json.dumps(f'{r["PositionFinish"]}. #{r["CarNumber"]} {r["DriverName"]} ({r["TeamName"]})', ensure_ascii=False) for r in rows)
    entry = (f'  {{ t:{json.dumps(track)}, d:{json.dumps(d)}, s:"{sid}",{f" race:{json.dumps(rname)}," if rname else ""} event:{json.dumps(name, ensure_ascii=False)},\n    groups:[\n      {{ h:"Race", order:[\n{lines}\n      ] }}\n    ],\n'
             f'    note:{json.dumps(MARK + f"Source: {SERIES[sid][3]} official results ({SERIES[sid][2]}), full classification of the race, race day " + day.isoformat() + ".")} }},\n')
    s = D.read("data/results.js")
    pat = r'^  \{ t:%s, d:%s, s:"%s"%s.*?\n    note:.*?\},\n' % (re.escape(json.dumps(track)), re.escape(json.dumps(d)), sid, r'[^\n]* event:%s,' % re.escape(json.dumps(name, ensure_ascii=False)) if rname else "")
    m = re.search(pat, s, flags=re.S | re.M)
    if m and MARK not in m.group(0): print("  results: a hand-written entry exists, kept"); return False
    if m and m.group(0) == entry: print("  results: already"); return False
    print("  results:", "refreshed" if m else "added")
    if DRY: return True
    if m: s = s[:m.start()] + entry + s[m.end():]
    else: k = s.index("const RESULTS = [") + len("const RESULTS = [\n"); s = s[:k] + entry + s[k:]
    D.write("data/results.js", s); return True

def weekend_records(track, ev, sess, year):
    best = None
    for sname, sid in sess.items():
        det = api("EventsSessionDetails", id=sid)
        for r in (det or {}).get("records") or []:
            v = D.secs(r.get("BestLapTime"))
            if v and v > 8 and (best is None or v < best[0]): best = (v, sname, r)
    if not best: return
    v, sname, r = best; car = "Dallara IR-18" if year >= 2018 else "Dallara DW12"
    D.set_record(track, "IndyCar", D.fmt(v), r["DriverName"], car, year, f'fastest lap of any session ({sname}, {r["TeamName"]})', dry=DRY)

def refresh_standings(sid, last_event, finale, year):
    h = get(SERIES[sid][1]); i = h.find("<table")
    if i < 0: print("  standings page unreadable"); return
    cl = lambda x: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).strip()
    rows = []; head = [cl(x).lower() for x in re.findall(r"<th[^>]*>(.*?)</th>", h[i:h.find("</tr>", i)], flags=re.S)]   # found by heading: the two series' tables differ
    try: P, W, N, R = (head.index(k) for k in ("points", "wins", "driver", "rank"))
    except ValueError: print("  standings page has other columns than expected:", head); return
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", h[i:h.find("</table>", i)], flags=re.S):
        c = [cl(x) for x in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, flags=re.S)]
        if len(c) == len(head) and c[R].isdigit(): rows.append((int(c[R]), c[N], int(re.match(r"\d+", c[P]).group()), int(c[W])))
    if not rows: return
    fin = api("EventsSessionDetails", id=next((s["EventsSessionID"] for s in finale["Sessions"] if s["SessionName"] == "Race"), 0))
    complete = bool(fin and fin.get("records") and finale["EventName"] == last_event)
    asof = f"Current after the {last_event}" + ("; the season is complete." if complete else ".")
    out = ",\n".join("        { pos:%d, who:%s, pts:%d%s }" % (p, json.dumps(n, ensure_ascii=False), pts, (", gap:" + json.dumps(f"{w} win{'s' if w != 1 else ''}")) if w else "") for p, n, pts, w in rows[:15])
    block = ('  { s:"%s", asOf:%s,\n    classes:[\n      { h:"Drivers", rows:[\n%s\n      ] }\n    ],\n    note:%s }'
             % (sid, json.dumps(asof, ensure_ascii=False), out, json.dumps(MARK + f"Source: {SERIES[sid][3]} official championship standings, read " + now.date().isoformat() + "; wins are the official wins column.")))
    s = D.read("data/standings.js"); m = re.search(r'^  \{ s:"%s".*?^(?:  \}|    note:.*? \})(,?)\n' % sid, s, flags=re.S | re.M)
    new = block + (m.group(1) if m else ",") + "\n"
    if m and MARK not in m.group(0) and str(year) in re.search(r'asOf:"([^"]*)"', m.group(0)).group(1): print("  standings: a hand-written entry for this season exists, kept"); return
    if m and re.sub(r"read \d{4}-\d\d-\d\d", "", m.group(0)) == re.sub(r"read \d{4}-\d\d-\d\d", "", new): print("  standings: unchanged"); return
    print("  standings: updated")
    if DRY: return
    if m: s = s[:m.start()] + new + s[m.end():]
    else: k = s.rstrip().rfind("];"); s = s[:k].rstrip().rstrip(",") + ",\n" + block + "\n];\n"
    D.write("data/standings.js", s)

if __name__ == "__main__": main()
