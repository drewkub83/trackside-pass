#!/usr/bin/env python3
"""The Rolex 24 garage's data (docs/garage-design.md, "Rolex 24 garage"): one race, seven drivers for $100, one per car. Writes data/rolex-garage.json:
{id, name, t track, lock (UTC start of the race; null: a replay, each player locks by running it), cars [[number, team, class]], drivers [[id, name, class, price, car index; -1: no longer entered]],
 order {class: [car index, first to last]} or null, state "" | "provisional" (from race reports: maybe only the first places of a class) | "official", avg: what the average garage scored (official only)}.
  --replay [--lock 2027-01-20T20:00:00Z]   the 2026 race from tools/garage/2026.json. Its prices already know the 2026 results: testing only. --lock: a rehearsal that locks by the clock
  --entries      the 2027 race from the IMSA entry list in data/entries.js. Prices already given stay; a driver who left the list stays in the file with car -1
  --settle       its finishing order: the points sheet in tools/garage/2027.json (official), else what race reports gave in data/results.js and data/unofficial.json (provisional)
  --auto         for the timed jobs (race-weekend.yml, garage-results.yml): --entries before the race, --settle after it, and nothing at all until --entries has been run by hand once. An error becomes a line in ALERTS.md
  --test         self-check
A crew shares its result, so it shares its price: the mean expected score of its drivers (tools/garage/prices-draft.json), pulled toward the middle for drivers without one."""
import json, os, random, re, subprocess, sys, datetime as D
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); A = sys.argv[1:]; sys.argv = sys.argv[:1]
from garage_results import did, tidy
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
FILE, CLASSES, EVENT, LOCK = "data/rolex-garage.json", ["GTP", "LMP2", "GTD Pro", "GTD"], "2027-01-28", "2027-01-30T18:40:00Z"   # 13:40 in Daytona, data/daytona.js
load = lambda f: json.load(open(f, encoding="utf-8"))
def build(cars, eid, lock, old=None):
    """cars: [[number, team, class, [names]]]"""
    E = {p[0]: p[4] for p in load("tools/garage/prices-draft.json")}; assert {c[2] for c in cars} == set(CLASSES), "a class is missing"
    cars = [c for c in cars if c[3]]   # a crew not named yet: the car comes in when it is
    for c in CLASSES: assert sum(x[2] == c for x in cars) >= 8, f"{c}: fewer than eight cars"
    MID = 52; r = [sum(E.get(did(n), MID) for n in c[3]) / len(c[3]) for c in cars]; m = sum(r) / len(r); sd = (sum((x - m) ** 2 for x in r) / len(r)) ** .5
    had = {(old["cars"][d[4]][0], old["cars"][d[4]][2]): d[3] for d in (old or {"drivers": []})["drivers"] if d[4] >= 0}
    price = [had.get((c[0], c[2])) or max(4, min(30, round(15 + 6 * (x - m) / sd))) for c, x in zip(cars, r)]
    out, seen = [], set()
    for i, c in enumerate(cars):
        for n in c[3]:
            k = did(n)
            if k in seen: print(f"  {n} is entered twice: only the first car counts"); continue
            seen.add(k); out.append([k, tidy(n), c[2], price[i], i])
    out.sort(key=lambda d: (-d[3], d[4])); out += [d[:4] + [-1] for d in (old or {"drivers": []})["drivers"] if d[0] not in seen]
    return {"v": 1, "id": eid, "name": "Rolex 24", "t": "daytona", "lock": lock, "cars": [c[:3] for c in cars], "drivers": out, "order": None, "state": "", "avg": None}
def average(j):
    """300 random legal garages of $90 to $100"""
    pts = {i: int(100 * (len(o) - k - 1) / (len(o) - 1) + .5) for o in j["order"].values() for k, i in enumerate(o)}; P = {d[4]: d[3] for d in j["drivers"] if d[4] >= 0}
    rnd, tot = random.Random(7), []
    while len(tot) < 300:
        g = rnd.sample(sorted(P), 7)
        if 90 <= sum(P[i] for i in g) <= 100: tot.append(sum(pts.get(i, 0) for i in g))
    return round(sum(tot) / 300)
def settle(j, order, state):
    """order: {class: [car index, first to last]}. Official: every class in full. Provisional: as deep as the reports go, without a gap; the places below are not known yet"""
    assert all(len(set(o)) == len(o) and all(j["cars"][i][2] == c for i in o) for c, o in order.items()), "that order does not fit the entry list"
    if state == "official": assert set(order) == set(CLASSES) and all(len(o) >= 8 for o in order.values()), "a class is missing or too short"
    j["order"] = {c: order.get(c, []) for c in CLASSES}; j["state"] = state; j["avg"] = average(j) if state == "official" else None; return j
def reports(j, res, un):
    """what published race reports gave: the race's entry in data/results.js and "weathertech|<race day>|result" in data/unofficial.json (both written by the Results routine), the deeper one per class"""
    at = {(c[0], c[2]): i for i, c in enumerate(j["cars"])}; cls = {c.lower().replace(" ", ""): c for c in CLASSES}; O = {}
    def take(c, nums):
        out = []
        for n in nums:
            if (n, c) not in at or at[n, c] in out: print(f"  {c}: car {n} is not on the entry list or is there twice, so the order stops before it"); break
            out.append(at[n, c])
        if len(out) > len(O.get(c, [])): O[c] = out
    for g in (res or {}).get("groups", []):
        c = cls.get(g["h"].lower().replace(" ", "")); nums = []
        if not c: continue
        for i, l in enumerate(g.get("order") or [f"1. {g.get('winner') or ''}"]):
            m = re.match(r"(\d+)\. #(\d+)\b", l)
            if not m or int(m[1]) != i + 1: break
            nums.append(m[2])
        take(c, nums)
    for c in CLASSES: take(c, [str(r.get("num") or "") for r in (un or {}).get("rows", []) if cls.get((r.get("cls") or "").lower().replace(" ", "")) == c])
    return O if any(O.values()) else None
def published():
    js = "const R=new Function(require('fs').readFileSync('data/results.js','utf8')+';return RESULTS')();console.log(JSON.stringify(R.find(x=>x.t==='daytona'&&x.s==='weathertech'&&x.d===%s&&(!x.race||/Rolex/.test(x.race)))||null))" % json.dumps(EVENT)
    return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout), load("data/unofficial.json").get(f"weathertech|{LOCK[:10]}|result")
def sheet(j, year):
    """the order in the results feed, by the crews' names"""
    f = f"tools/garage/{year}.json"; at = {d[0]: d[4] for d in j["drivers"]}; O = {}
    if not os.path.exists(f): return None
    for r in load(f)["races"]:
        if not r["id"].startswith("imsa|daytona|"): continue
        O[r["cls"]] = []
        for _, who in sorted(r["rows"], key=lambda x: x[0]):
            n = [at[w] for w in who if at.get(w, -1) >= 0 and j["cars"][at[w]][2] == r["cls"]]; assert n, f"no car for {who}"
            O[r["cls"]].append(max(set(n), key=n.count))
    return O if set(O) == set(CLASSES) else None
def replay(lock):
    F = load("tools/garage/2026.json"); N = {p[0]: p[1] for p in load("tools/garage/prices-draft.json")}
    cars = [["", "", r["cls"], [N.get(w) or F["names"][w] for w in dict.fromkeys(who)]] for c in CLASSES for r in F["races"] if r["id"] == f"imsa|daytona|{c}" for _, who in r["rows"]]
    j = build(cars, "rolex-2026", lock); return settle(j, sheet(j, 2026), "official")
def entries(old):
    js = "const E=new Function(require('fs').readFileSync('data/entries.js','utf8')+';return ENTRIES')();console.log(JSON.stringify(E.find(x=>x.t==='daytona'&&x.s==='weathertech'&&x.d===%s)||null))" % json.dumps(EVENT)
    g = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    if not g: return None
    cls = {c.lower().replace(" ", ""): c for c in CLASSES}
    return build([[c[0], c[1], cls[k["h"].lower().replace(" ", "")], [n for n in (tidy(x) for x in c[2].split("/")) if n and n.upper() not in ("TBA", "TBD", "TBC")]] for k in g["classes"] for c in k["cars"]], "rolex-2027", LOCK, old if old["id"] == "rolex-2027" else None)
def save(j):
    new = json.dumps(j, ensure_ascii=False, separators=(",", ":")); same = os.path.exists(FILE) and open(FILE, encoding="utf-8").read() == new
    if not same: open(FILE, "w", encoding="utf-8").write(new)
    p = [d[3] for d in j["drivers"]]; print(j["id"], "unchanged" if same else "written:", len(j["cars"]), "cars,", len(p), f"drivers, ${min(p)} to ${max(p)}, average garage", j["avg"], j["state"])
def main():
    old = load(FILE) if os.path.exists(FILE) else {"id": ""}; now = D.datetime.now(D.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    if "--replay" in A: return save(replay(A[A.index("--lock") + 1] if "--lock" in A else None))
    if "--auto" in A and old["id"] != "rolex-2027": return print("rolex garage: 2027 not started")
    if "--entries" in A or ("--auto" in A and now < LOCK):
        assert now < LOCK, "the race has started: the entry list is closed"; j = entries(old)
        return save(j) if j else print("no Rolex 24 entry list in data/entries.js yet")
    if "--settle" in A or "--auto" in A:
        assert now >= LOCK or old["id"] != "rolex-2027", "the race has not started"
        O, state = sheet(old, 2027), "official"
        if not O and old["state"] == "official": return print("official already")
        if not O: O, state = reports(old, *published()), "provisional"
        return save(settle(old, O, state)) if O else print("no finishing order yet")
    sys.exit(__doc__)
def test():
    cars = [[str(100 * k + i), "Team", c, [f"Ann {c} {i}", f"Bo {c} {i}"]] for k, c in enumerate(CLASSES) for i in range(9)]; cars[0][3] = ["Max Verstappen", "Alex Palou"]
    j = build(cars, "x", LOCK); by = {d[0]: d for d in j["drivers"]}; assert by["max-verstappen"][3] == by["alex-palou"][3] > by["ann-gtp-1"][3]
    j["drivers"] = [d[:3] + [9] + d[4:] if d[4] == 1 else d for d in j["drivers"]]; cars[1][3][1] = "New Man"; cars[2][3][0] = "Alex Palou"
    assert len(build(cars + [["77", "Team", "GTD", []]], "x", LOCK)["cars"]) == len(cars)   # nobody named yet
    k = build(cars, "x", LOCK, j); by = {d[0]: d for d in k["drivers"]}; assert by["bo-gtp-1"][4] == -1 and by["new-man"][3] == 9 and by["alex-palou"][4] == 0
    o = {c: [i for i, x in enumerate(k["cars"]) if x[2] == c] for c in CLASSES}; assert settle(k, o, "official")["avg"] > 0
    for bad in ({**o, "GTD": o["GTP"]}, {c: o[c] for c in CLASSES[:3]}):
        try: settle(k, bad, "official"); raise SystemExit("a wrong order was taken")
        except AssertionError: pass
    n = lambda c, i: k["cars"][o[c][i]][0]; res = {"groups": [{"h": "GTP", "order": [f"1. #{n('GTP', 3)} Team", f"2. #{n('GTP', 0)} Team", f"4. #{n('GTP', 1)} Team"]}, {"h": "GTD PRO", "winner": f"#{n('GTD Pro', 5)} Team", "podium": ["#1 (3rd)"]}, {"h": "GTD", "order": ["1. #999 Team"]}]}
    un = {"rows": [{"pos": i + 1, "num": n("LMP2", i), "cls": "LMP2"} for i in range(9)] + [{"pos": 1, "num": n("GTP", 3), "cls": "GTP"}]}
    r = reports(k, res, un); assert r == {"GTP": [o["GTP"][3], o["GTP"][0]], "GTD Pro": [o["GTD Pro"][5]], "LMP2": o["LMP2"]}, r   # stops at a gap, a winner line is first place, a strange number is not taken, the deeper source wins
    p = settle(k, r, "provisional"); assert p["avg"] is None and p["order"]["GTD"] == [] and reports(k, None, None) is None
    print("garage_rolex: ok")
if __name__ == "__main__":
    if "--test" in A: test()
    else:
        try: main()
        except Exception as e:   # never stops the job that carries every other series
            if "--auto" not in A: raise
            e = f"{type(e).__name__}: {e}" if not isinstance(e, AssertionError) else e
            print(f"::error::Rolex 24 garage: {e}"); al = open("ALERTS.md", encoding="utf-8").read()
            if os.environ.get("GITHUB_WORKFLOW") == "Garage results" and f"garage_rolex.py --auto | {e}" not in al.split("## RESOLVED")[0]:   # the one job that commits ALERTS.md
                open("ALERTS.md", "w", encoding="utf-8").write(al.replace("## OPEN\n", f"## OPEN\n\n- {D.datetime.now(D.timezone.utc):%Y-%m-%dT%H:%MZ} | garage-results.yml | tools/garage_rolex.py --auto | {e} | data/rolex-garage.json was left as it was\n", 1))
