#!/usr/bin/env python3
"""Session times that need no Claude: written into the `sessions` of data/<track>.js, in the track's local time, on every run of tools/auto_update.py, so a
session moved for rain or television moves in the app too.
  NASCAR (Cup, O'Reilly, Trucks)  NASCAR's own race list (cf.nascar.com/cacher/<year>/race_list_basic.json, the file nascar.com's schedule pages use)
  Formula 1                       the Jolpica F1 API, the source tools/f1_update.py uses for results
A race without published times is left alone. Only sessions inside the app's event count; its other series, fan events and published end times (`e`, which
these lists do not have) are kept. Copies what is published, guesses nothing. (MotoGP, Moto2, Moto3: tools/motogp_update.py.)
Options: --now 2026-10-29T12:00:00Z, --dry-run, --test (self-check, no network). Stdlib only; needs node."""
import sys, os, re, datetime
from zoneinfo import ZoneInfo
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dataio as D
import build_route as B
A = sys.argv[1:]; DRY = "--dry-run" in A
now = datetime.datetime.fromisoformat(A[A.index("--now") + 1].replace("Z", "+00:00")) if "--now" in A else datetime.datetime.now(datetime.timezone.utc)
NASCAR = {1: "NASCAR Cup Series", 2: "O'Reilly Auto Parts Series", 3: "FedEx Freight Truck Series"}   # only the Cup says NASCAR (CLAUDE.md, Event schedules)
F1 = {"FirstPractice": "Practice 1", "SecondPractice": "Practice 2", "ThirdPractice": "Practice 3", "SprintQualifying": "Sprint Qualifying", "Sprint": "Sprint", "Qualifying": "Qualifying"}
def nascar_rows(race):
    out = []
    for s in race.get("schedule") or []:
        if s.get("run_type") not in (1, 2, 3): continue
        n = re.sub(r"\s*\(.*?\)", "", s["event_name"]).strip(); duel = re.fullmatch(r"Qualifying Race (\d)", n)
        out.append((f"Duel {duel.group(1)}" if duel else "Race" if s["run_type"] == 3 else "Qualifying" if s["run_type"] == 2 or "Qualifying" in n else n, s["start_time_utc"]))
    return out
def f1_rows(race):
    if not race.get("time") or not (race.get("Qualifying") or {}).get("time"): return []
    return [("Race", race["date"] + "T" + race["time"])] + [(n, race[k]["date"] + "T" + race[k]["time"]) for k, n in F1.items() if (race.get(k) or {}).get("time")]
def merge(old, rows, suffix, tz, d0, d1):
    """The track's sessions with these [(kind, UTC time)] in place of the series' old ones, or `old` itself when no race time is published or nothing changed."""
    got = {}
    for kind, utc in rows:
        t = datetime.datetime.fromisoformat(utc.rstrip("Z")).replace(tzinfo=datetime.timezone.utc).astimezone(ZoneInfo(tz)); d = t.date().isoformat()
        if d0 <= d <= d1: got[(d, t.strftime("%H:%M"), f"{kind} - {suffix}")] = 1
    if not any(n.startswith("Race - ") for _, _, n in got): return old
    mine = lambda s: d0 <= s["d"] <= d1 and s["n"].endswith(" - " + suffix) and not s.get("fan")
    ends = {(s["d"], s["s"], s["n"]): s["e"] for s in old if mine(s) and s.get("e")}
    new = [{"d": k[0], "s": k[1], **({"e": ends[k]} if k in ends else {}), "n": k[2]} for k in got]
    out = sorted([s for s in old if not mine(s)] + new, key=lambda x: (x["d"], x["s"], x["n"]))
    key = lambda l: sorted(repr(sorted(s.items())) for s in l)
    return old if key(out) == key(old) else out
def write(events, track, day, rows, suffix):
    ev = D.app_event(events, track, day)
    if not ev: print(f"{suffix} {day}, {track}: no event in the app"); return
    T = B.load(track); old = T.get("sessions") or []
    ss = merge(old, rows, suffix, T["tz"], ev["d"], (datetime.date.fromisoformat(ev["d"]) + datetime.timedelta(days=ev["t"] - 1)).isoformat())
    if ss is old: return
    print("sessions", track, ev["d"], suffix)
    if DRY: [print("  ", s) for s in ss if s not in old]; [print("   out:", s) for s in old if s not in ss]; return
    o = {}
    for k, v in T.items():   # sessions right after events, as in every track file
        if k != "sessions": o[k] = v
        if k == "events": o["sessions"] = ss
    B.save(track, o)
def main():
    import nascar_game as G, f1_update as F
    events = D.track_events(); today = now.date()
    soon = lambda d: -2 <= (datetime.date.fromisoformat(d) - today).days <= 60
    for series, suffix in NASCAR.items():
        for r in G.calendar(today.year, series):
            if soon(r["race_date"][:10]) and r.get("schedule") and r["track_name"] in G.TRACKS: write(events, G.TRACKS[r["track_name"]], r["race_date"][:10], nascar_rows(r), suffix)
    if any(soon(e["d"]) for t in F.TRACKS.values() for e in events.get(t, []) if "Grand Prix" in e["e"]):
        for r in ((F.get(f"{today.year}/races.json?limit=40") or {}).get("RaceTable") or {}).get("Races") or []:
            t = F.TRACKS.get(r["Circuit"]["circuitId"])
            if t and soon(r["date"]) and f1_rows(r):   # the local race day can be the day before the UTC one (Las Vegas)
                day = datetime.datetime.fromisoformat(r["date"] + "T" + r["time"].rstrip("Z")).replace(tzinfo=datetime.timezone.utc).astimezone(ZoneInfo(B.load(t)["tz"])).date().isoformat()
                write(events, t, day, f1_rows(r), "Formula 1")
def test():
    sch = lambda *x: {"schedule": [{"event_name": n, "run_type": t, "start_time_utc": u} for n, t, u in x]}
    old = [{"d": "2026-11-07", "s": "13:00", "e": "14:00", "n": "Qualifying - NASCAR Cup Series"}, {"d": "2026-11-08", "s": "15:00", "e": "18:30", "n": "Race - NASCAR Cup Series"},
           {"d": "2026-11-08", "s": "11:00", "n": "Autograph session - NASCAR Cup Series", "fan": True}, {"d": "2026-11-07", "s": "17:00", "n": "Race - O'Reilly Auto Parts Series"}]
    m = lambda r, o=old: merge(o, nascar_rows(r), "NASCAR Cup Series", "America/New_York", "2026-11-06", "2026-11-08")
    out = m(sch(("Garage Hours", 0, "2026-11-08T16:00:00"), ("Practice", 1, "2026-11-05T22:30:00"), ("Qualifying (Impound)", 2, "2026-11-07T19:30:00"), ("Race", 3, "2026-11-08T20:00:00")))
    assert [(s["d"][8:], s["s"], s.get("e"), s["n"][:4]) for s in out] == [("07", "14:30", None, "Qual"), ("07", "17:00", None, "Race"), ("08", "11:00", None, "Auto"), ("08", "15:00", "18:30", "Race")], out
    assert m({"schedule": []}) is old and m(sch(("Practice", 1, "2026-11-06T22:30:00"))) is old   # nothing published, or no race time yet: untouched
    assert m(sch(("Qualifying (Impound)", 2, "2026-11-07T19:30:00"), ("Race", 3, "2026-11-08T20:00:00")), out) is out   # a second run changes nothing
    assert nascar_rows(sch(("Qualifying Race 2", 2, "x"))) == [("Duel 2", "x")]
    truck = merge([{"d": "2027-02-19", "s": "19:30", "n": "Race - FedEx Freight Truck Series"}], nascar_rows(sch(("Race", 3, "2027-02-20T01:00:00"))), NASCAR[3], "America/New_York", "2027-02-17", "2027-02-21")
    assert truck == [{"d": "2027-02-19", "s": "20:00", "n": "Race - FedEx Freight Truck Series"}], truck   # the 2027 name: moved, not doubled
    vegas = {"date": "2026-11-22", "time": "04:00:00Z", "Qualifying": {"date": "2026-11-21", "time": "04:00:00Z"}}
    assert [(s["d"], s["s"]) for s in merge([], f1_rows(vegas), "Formula 1", "America/Los_Angeles", "2026-11-19", "2026-11-21")] == [("2026-11-20", "20:00"), ("2026-11-21", "20:00")]
    assert f1_rows({"date": "2027-03-14"}) == []
    print("ok")
if __name__ == "__main__": test() if "--test" in A else main()
