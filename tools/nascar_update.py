#!/usr/bin/env python3
"""NASCAR race results for data/results.js and points tables (Cup, O'Reilly, Trucks) for data/standings.js, read from NASCAR's own race data (cf.nascar.com/cacher, the files nascar.com's race pages use;
the weekend feed of a FINISHED race, never the live feed). Called by tools/auto_update.py on every run (every 30 minutes Thursday to Monday).
For every Cup race of the last 10 days at a venue the app has a NASCAR Cup event for, once the classification is in (40 or so cars with a finishing
position and laps run), the full classification is written as one entry (`s:"nascar"`, class "Race", lines "1. #5 Kyle Larson (Hendrick Motorsports)": the game
scores by the #NN), note starting "(automatic update)". It is re-read on later runs (a post-race penalty can move the order) and only rewritten when it
changed. A hand-written entry for the same race is kept. Options: --now, --dry-run, --print, --race <race_id> --track <id> --day YYYY-MM-DD (rehearse
on any race). Stdlib only; needs node."""
import sys, os, re, json, datetime, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dataio as D
A = sys.argv[1:]; DRY = "--dry-run" in A; PRINT = "--print" in A
def opt(n, d=None): return A[A.index(n) + 1] if n in A else d
now = datetime.datetime.fromisoformat(opt("--now").replace("Z", "+00:00")) if opt("--now") else datetime.datetime.now(datetime.timezone.utc)
MARK = "(automatic update)"
import nascar_game as G   # the NASCAR data helpers (get/feed/calendar/finished); importing it does not run it
def js(v): return json.dumps(v, ensure_ascii=False)
SER = {1: ("nascar", None, "Cup"), 2: ("oreilly", "Race - O'Reilly Auto Parts Series", "O'Reilly"), 3: ("trucks", "Race - FedEx Freight Truck Series", "FedEx Freight Truck")}
REPLACE = "--replace-hand" in A   # one-off backfill: also replace the short hand-written entries of the O'Reilly and Truck series
def import_result(track, appday, r, race, series=1):
    sid, racef, _ = SER[series]
    rows = sorted(G.finished(r, race) or [], key=lambda x: x["finishing_position"])
    if len(rows) < 25: print("  race classification not complete yet"); return False
    lines = ",\n".join("        " + js(f'{x["finishing_position"]}. #{x["car_number"]} {x["driver_fullname"]} ({x["team_name"]})') for x in rows)
    day = r["race_date"][:10]
    entry = (f'  {{ t:{js(track)}, d:{js(appday)}, s:{js(sid)},{" race:" + js(racef) + "," if racef else ""} event:{js(r["race_name"])},\n    groups:[\n      {{ h:"Race", order:[\n{lines}\n      ] }}\n    ],\n'
             f'    note:{js(MARK + " Source: NASCAR race data (cf.nascar.com, the files nascar.com race pages use), full classification of the race, race day " + day + ".")} }},\n')
    s = D.read("data/results.js")
    pat = r'^  \{ t:%s, d:%s, s:%s.*?\n    note:.*?\},\n' % (re.escape(js(track)), re.escape(js(appday)), re.escape(js(sid)))
    m = re.search(pat, s, flags=re.S | re.M)
    if m and MARK not in m.group(0) and not REPLACE: print("  results: a hand-written entry exists, kept"); return False
    if m and m.group(0) == entry: print("  results: already"); return False
    print("  results:", "refreshed" if m else "added")
    if DRY or PRINT:
        if PRINT: print(entry)
        return True
    if m: s = s[:m.start()] + entry + s[m.end():]
    else: k = s.index("const RESULTS = [") + len("const RESULTS = [\n"); s = s[:k] + entry + s[k:]
    D.write("data/results.js", s); return True
def standings(series, year):
    """The drivers' points table NASCAR publishes after each race, top 16. Last season's entry is replaced by the first table of the new one."""
    sid = SER[series][0]; rows = sorted(G.get(f"/{year}/{series}/points-feed.json") or [], key=lambda x: x["position"])[:16]
    if len(rows) < 16 or not rows[0]["points"] or any(a["points"] < b["points"] for a, b in zip(rows, rows[1:])): print("  standings: no table readable"); return
    line = lambda x: f'        {{ pos:{x["position"]}, who:{js(x["driver_name"].strip())}, pts:{x["points"]}' + (f', gap:{js(str(x["points"] - rows[0]["points"]))}' if x is not rows[0] else "") + " }"
    table = ",\n".join(map(line, rows)); s = D.read("data/standings.js"); m = re.search(r'^  \{ s:%s,.*?\n    note:.*?\},?\n(?=  \{|\];)' % js(sid), s, flags=re.S | re.M)
    if not m: print("  standings: no entry to replace for", sid); return
    old = m.group(0); asof = re.search(r"asOf:(.*)", old).group(1)
    if table in old: return
    if MARK not in old and str(year) in asof: print("  standings: a hand-written entry exists, kept"); return
    new = (f'  {{ s:{js(sid)}, asOf:{js(f"Current as of {now.date()}, from NASCAR (the points table nascar.com uses).")},\n    classes:[\n      {{ h:"Drivers", rows:[\n{table}\n      ] }}\n    ],\n'
           f'    note:{js(MARK + " Source: NASCAR points data (cf.nascar.com), top 16.")} }}' + ("," if old.rstrip().endswith(",") else "") + "\n")
    print("  standings:", sid, "updated")
    if not DRY: D.write("data/standings.js", s[:m.start()] + new + s[m.end():])
def main():
    if opt("--race"):
        y = int(opt("--day")[:4]); r = next((x for x in G.calendar(y) if str(x["race_id"]) == opt("--race")), None)
        if not r: print("no such race"); return
        import_result(opt("--track"), opt("--day"), r, G.feed(y, r["race_id"])); return
    today = now.date(); events = D.track_events()
    for series in (1, 2, 3):
      raced = False
      for r in G.calendar(today.year, series):
        day = datetime.date.fromisoformat(r["race_date"][:10])
        if day > today or (today - day).days > 10 or not r.get("actual_laps"): continue
        track = G.TRACKS.get(r["track_name"])
        if not track: print(f'{r["race_name"]}: no track in the app'); continue
        appev = D.app_event(events, track, day.isoformat())
        print(f'{r["race_name"]} ({day}) -> {track}; app event {appev["d"] if appev else "none"}')
        if appev: import_result(track, appev["d"], r, G.feed(today.year, r["race_id"], series), series)
        raced = raced or bool(G.finished(r, G.feed(today.year, r["race_id"], series)))
      if raced: standings(series, today.year)
if __name__ == "__main__": main()
