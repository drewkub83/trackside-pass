#!/usr/bin/env python3
"""The Rolex 24 garage's data (docs/garage-design.md, "Rolex 24 garage"): one race, seven drivers for $100, one per car. Writes data/rolex-garage.json:
{id, name, t track, lock (UTC start of the race; null: a replay, each player locks by running it), cars [[number, team, class]], drivers [[id, name, class, price, car index; -1: no longer entered]],
 order {class: [car index, first to last]} or null, state "" | "provisional" | "official", avg: what the average garage scored}.
  --replay [--lock 2027-01-20T20:00:00Z]   the 2026 race from tools/garage/2026.json. Its prices already know the 2026 results: testing only. --lock: a rehearsal that locks by the clock
  --entries      the 2027 race from the IMSA entry list in data/entries.js. Prices already given stay; a driver who left the list stays in the file with car -1
  --settle       its finishing order: the points sheet in tools/garage/2027.json (official), else tools/garage/rolex-order.json {class: [car numbers, first to last]}, copied from published race reports (provisional)
  --auto         for the timed job: --entries before the race, --settle after it, and nothing at all until --entries has been run by hand once
  --test         self-check
A crew shares its result, so it shares its price: the mean expected score of its drivers (tools/garage/prices-draft.json), pulled toward the middle for drivers without one."""
import json, os, random, subprocess, sys, datetime as D
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); A = sys.argv[1:]; sys.argv = sys.argv[:1]
from garage_results import did, tidy
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
FILE, CLASSES, EVENT, LOCK = "data/rolex-garage.json", ["GTP", "LMP2", "GTD Pro", "GTD"], "2027-01-28", "2027-01-30T18:40:00Z"   # 13:40 in Daytona, data/daytona.js
load = lambda f: json.load(open(f, encoding="utf-8"))
def build(cars, eid, lock, old=None):
    """cars: [[number, team, class, [names]]]"""
    E = {p[0]: p[4] for p in load("tools/garage/prices-draft.json")}; assert {c[2] for c in cars} == set(CLASSES), "a class is missing"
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
    """order: {class: [car index]}: every class or nothing"""
    assert set(order) == set(CLASSES) and all(len(o) >= 8 and len(set(o)) == len(o) and all(j["cars"][i][2] == c for i in o) for c, o in order.items()), "that order does not fit the entry list"
    j["order"] = {c: order[c] for c in CLASSES}; j["state"] = state; j["avg"] = average(j); return j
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
    return build([[c[0], c[1], cls[k["h"].lower().replace(" ", "")], [n for n in (tidy(x) for x in c[2].split("/")) if n and n.upper() not in ("TBA", "TBD", "TBC")]] for k in g["classes"] for c in k["cars"] if c[2].strip()], "rolex-2027", LOCK, old if old["id"] == "rolex-2027" else None)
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
        O, f, state = sheet(old, 2027), "tools/garage/rolex-order.json", "official"
        if not O and os.path.exists(f):
            at = {(c[0], c[2]): i for i, c in enumerate(old["cars"])}; O = {c: [at[(str(n), c)] for n in o] for c, o in load(f).items()}; state = "provisional"
        return save(settle(old, O, state)) if O else print("no finishing order yet")
    sys.exit(__doc__)
def test():
    cars = [[str(100 * k + i), "Team", c, [f"Ann {c} {i}", f"Bo {c} {i}"]] for k, c in enumerate(CLASSES) for i in range(9)]; cars[0][3] = ["Max Verstappen", "Alex Palou"]
    j = build(cars, "x", LOCK); by = {d[0]: d for d in j["drivers"]}; assert by["max-verstappen"][3] == by["alex-palou"][3] > by["ann-gtp-1"][3]
    j["drivers"] = [d[:3] + [9] + d[4:] if d[4] == 1 else d for d in j["drivers"]]; cars[1][3][1] = "New Man"; cars[2][3][0] = "Alex Palou"
    k = build(cars, "x", LOCK, j); by = {d[0]: d for d in k["drivers"]}; assert by["bo-gtp-1"][4] == -1 and by["new-man"][3] == 9 and by["alex-palou"][4] == 0
    o = {c: [i for i, x in enumerate(k["cars"]) if x[2] == c] for c in CLASSES}; assert settle(k, o, "official")["avg"] > 0
    for bad in ({**o, "GTD": o["GTP"]}, {c: o[c] for c in CLASSES[:3]}):
        try: settle(k, bad, ""); raise SystemExit("a wrong order was taken")
        except AssertionError: pass
    print("garage_rolex: ok")
if __name__ == "__main__": test() if "--test" in A else main()
