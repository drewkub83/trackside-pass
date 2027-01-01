#!/usr/bin/env python3
"""The season garage's drivers and prices for 2027 (docs/garage-design.md, step 2). Writes data/garage-2027.json, which the app loads and tools/sync_games.mjs copies to the server:
{id, lock, scale, drivers: [[id, name, home series, price, matchups he races in, series]], gone: [ids without a seat any more], crews: [[ids who share a car]]}.
  --add       after a change in tools/garage/seats-2027.json: new drivers come in, a driver without a seat is marked gone. Prices and home series never change (owner's yes to the prices: Dec 29 2026)
  --budget    a few minutes of play: do different ways of spending $120 end up close together?
  --test      self-check
Expected score = share of the class beaten, recent starts counting more, pulled toward what his 2027 team did (one driver per car) or toward the middle (shared cars). A newcomer (fewer than ten starts in the series; in shared cars none at all) starts halfway between that and 30: closest to the seven rookies of 2026 with a team mate.
Price = expected score plus a bonus for every two-week matchup he races in, on a scale of $4 to $30."""
import json, os, random, sys, datetime as D
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); A = sys.argv[1:]; sys.argv = sys.argv[:1]
from garage_results import did, tidy
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT, SOLO, NOW = "data/garage-2027.json", ("f1", "motogp", "indycar", "nascar"), 2026.99
START, MATCHUPS, SIZE, STARTS, MONEY, PER = D.date(2027, 3, 1), 19, 8, 5, 120, 2
# first days of the race weekends, from data/<track>.js. IMSA: the classes at each track are those of 2026 (motorsport.com, Mar 19 2026)
CAL = {"f1": "03-12 03-19 04-02 04-09 04-16 04-30 05-21 06-04 06-18 07-02 07-09 07-23 07-30 09-03 09-10 09-24 10-01 10-08 10-22 10-29 11-05 11-18",
  "nascar": "03-05 03-12 03-19 04-02 04-09 04-16 04-23 04-30 05-07 05-14 05-21 05-28 06-04 06-11 06-18 06-25 07-02 07-09 07-16 07-23 07-30 08-12 08-20 08-27 09-03 09-10 09-17 09-24 10-01 10-08 10-15 10-22 10-29 11-05 11-12",
  "indycar": "03-05 03-12 03-19 04-02 04-16 05-14 05-28 06-04 06-11 06-24 07-02 07-16 07-30 08-13 08-27 09-03",
  "motogp": "03-05 03-12 04-02 04-09 04-23 05-07 05-14 05-28 06-11 06-25 07-09 07-16 08-13 08-27 09-10 09-17 10-01 10-15 10-22 10-29 11-12",
  "wec": "03-25 04-09 04-23 05-13 06-12 07-09 09-10 09-24 11-04",
  "GTP": "03-17 04-16 04-30 06-04 06-24 08-05 09-17 10-06", "LMP2": "03-17 06-24 07-09 08-05 09-17 10-06", "GTD Pro": "03-17 04-30 06-04 06-24 07-09 08-05 08-20 09-17 10-06",
  "GTD": "03-17 04-16 04-30 06-24 07-09 08-05 08-20 09-17 10-06", "four": "03-17 06-24 08-05 10-06", "two": "03-17 10-06"}
load = lambda f: json.load(open(f, encoding="utf-8"))
def fortnights(k):
    w = [(D.date(2027, *map(int, d.split("-"))) - START).days // 14 for d in CAL[k].split()]
    return {i for i in w if 0 <= i < MATCHUPS}
def drivers():
    """everybody with a full 2027 seat: {id: [name, {series: matchups}, (series, team) if he drives alone]}"""
    S, P = load("tools/garage/seats-2027.json"), {}
    for s, T in S["seats"].items():
        for t, names in T.items():
            for n in names:
                p = P.setdefault(did(n), [n, defaultdict(set), None]); p[1][s] |= fortnights(t if s == "imsa" else s)
                if s in SOLO: assert not p[2], n + " has two seats"; p[2] = (s, t)
    for k, names in S["endurance"].items():
        for n in names: P[did(n)][1]["imsa"] |= fortnights(k)
    return P
def crews():
    C = load("tools/garage/seats-2027.json"); return [[did(n) for n in c] for s in ("imsa", "wec") for c in C["crews"][s].values()]
def rate(P):
    F = load("tools/garage/form.json"); T = defaultdict(lambda: [0, 0]); E = {}
    for v in F["starts"].values():
        for a in v:
            if a[1] in SOLO: w = .5 ** ((NOW - a[0]) / .5); q = T[a[1], F["teams"][a[3]]]; q[0] += w * a[2]; q[1] += w
    for d, (n, _, seat) in P.items():
        v = [a for a in F["starts"].get(d, []) if (a[1] == seat[0] if seat else a[1] not in SOLO)]; base = 50
        if seat: assert seat[1] in F["teams"], seat; q = T[seat]; base = (q[0] + 200) / (q[1] + 4)
        if len(v) < (10 if seat else 1): base = (base + 30) / 2
        w = [.5 ** ((NOW - a[0]) / (.5 if seat else 1)) for a in v]; k = 10 if seat else 8
        E[d] = (sum(x * a[2] for x, a in zip(w, v)) + k * base) / (sum(w) + k)
    return E
def table():
    P = drivers(); E = rate(P); old = {p[0]: p[2] for p in load("tools/garage/prices-draft.json")}; X = []
    for d, (n, S, _) in P.items():
        home = max(S, key=lambda s: (s == old.get(d) and len(S[s]) > 4, len(S[s])))   # two full seats: last year's home stays
        X.append({"k": d, "n": n, "h": home, "e": E[d], "av": set().union(*S.values()), "s": sorted(S, key=lambda s: s != home)})
    return X
def score(g, w): return sum(sorted((x["e"] for x in g if w in x["av"]), reverse=True)[:STARTS])
def ok(g): return len({x["k"] for x in g}) == SIZE and max(Counter(x["h"] for x in g).values()) <= PER
# scale (in the file): what one more matchup is worth in points of expected score, by least squares over 6,000 random garages, and the values that cost $4 and $30
def price(X, sc):
    for x in X: x["p"] = max(4, min(30, round(4 + 26 * (x["e"] + sc["matchup"] * len(x["av"]) - sc["low"]) / (sc["high"] - sc["low"]))))
def best(X, r, cond, steps=20000):
    pool = [x for x in X if cond(x)]; top = (0, None); tot = lambda g: sum(score(g, w) for w in range(MATCHUPS)) / MATCHUPS
    for _ in range(12):
        while 1:
            g = r.sample(pool, SIZE)
            if ok(g) and sum(x["p"] for x in g) <= MONEY: break
        b = tot(g)
        for _ in range(steps):
            h = g[:]
            for i in r.sample(range(SIZE), r.choice((1, 1, 2, 2, 3))): h[i] = r.choice(pool)
            if ok(h) and sum(x["p"] for x in h) <= MONEY:
                q = tot(h)
                if q >= b: g, b = h, q
        if b > top[0]: top = (b, g)
    return top
def budget(X):
    r = random.Random(7); print("average price", round(sum(x["p"] for x in X) / len(X), 1), "| at $4:", sum(x["p"] == 4 for x in X))
    for name, c in (("anybody", lambda x: True), ("nobody over $20", lambda x: x["p"] <= 20), ("nobody under $8", lambda x: x["p"] >= 8), ("only up to $6 or from $20", lambda x: x["p"] <= 6 or x["p"] >= 20), ("no Formula 1", lambda x: x["h"] != "f1"), ("no sports cars", lambda x: x["h"] not in ("imsa", "wec"))):
        b, g = best(X, r, c); print(f"{name}: {b:.0f} per matchup, ${sum(x['p'] for x in g)}:", ", ".join(f"{x['n']} {x['p']}" for x in sorted(g, key=lambda x: -x["p"])))
def check(X, J):
    assert J["id"] == "2027" and {x["k"] for x in X} == {d[0] for d in J["drivers"]} - set(J["gone"]), "seats-2027.json has changed: run --add"
    S = load("tools/garage/seats-2027.json"); assert J["crews"] == crews() and all(len(c) > 1 for c in J["crews"]), "the crews have changed: run --add"
    for s in ("imsa", "wec"):   # everybody in a crew has a seat in that series, and only one car there
        L = [n for c in S["crews"][s].values() for n in c]; assert len(L) == len(set(L)) and set(L) <= {n for T in S["seats"][s].values() for n in T}, s
    P = {x["k"]: x for x in X}; assert len(X) > 200 and all(4 <= x["p"] <= 30 and x["av"] for x in X)
    assert P["jack-aitken"]["s"] == ["imsa", "wec"] and len(P["nicklas-nielsen"]["av"]) > len(fortnights("wec")) and P["will-stevens"]["h"] == "wec"
    assert P["senna-agius"]["e"] < P["luca-marini"]["e"], "a newcomer starts below his team"; print("garage prices self-check ok")
def main():
    J = load(OUT); X = table(); price(X, J["scale"]); P = {x["k"]: x for x in X}; had = {d[0]: d for d in J["drivers"]}
    if "--test" in A: return check(X, J)
    if "--budget" in A: return budget(X)
    if "--add" not in A: return print(__doc__)
    J["crews"] = crews()
    row = lambda x: [x["k"], tidy(x["n"]), x["h"], x["p"]]
    J["gone"] = sorted(set(had) - set(P)); new = [k for k in P if k not in had]
    L = [(had[k][:4] if k in had else row(x)) + [len(x["av"]), x["s"]] for k, x in P.items()] + [had[k] for k in J["gone"]]
    L.sort(key=lambda d: (-d[3], -P[d[0]]["e"] if d[0] in P else 0, d[0])); line = lambda d: json.dumps(d, ensure_ascii=False, separators=(",", ":"))
    head = json.dumps({k: J[k] for k in ("id", "lock", "scale", "gone", "crews")})
    open(OUT, "w", encoding="utf-8").write(head[:-1] + ',\n"drivers":[\n' + ",\n".join(map(line, L)) + "\n]}\n")
    print(len(L), "drivers, new:", ", ".join(f"{P[k]['n']} ${P[k]['p']}" for k in new) or "nobody", "| gone:", ", ".join(J["gone"]) or "nobody")
if __name__ == "__main__": main()
