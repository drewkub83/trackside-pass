#!/usr/bin/env python3
"""The season garage's drivers and prices for 2027 (docs/garage-design.md, step 2). Writes tools/garage/prices-2027.json: {scale, drivers: [[id, name, home series, price, expected score, matchups he races in, series]]}.
  (nothing)   price everybody in tools/garage/seats-2027.json again. Only while nobody has seen the prices
  --add       after they are shown: prices stay as they are, drivers new in seats-2027.json are added on the same scale
  --budget    a few minutes of play: do different ways of spending $100 end up close together?
  --test      self-check
Expected score = share of the class beaten, recent starts counting more, pulled toward what his 2027 team did (one driver per car) or toward the middle (shared cars). A newcomer (fewer than ten starts in the series; in shared cars none at all) starts halfway between that and 30: closest to the seven rookies of 2026 with a team mate.
Price = expected score plus a bonus for every two-week matchup he races in, on a scale of $4 to $30."""
import json, os, random, sys, datetime as D
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); A = sys.argv[1:]; sys.argv = sys.argv[:1]
from garage_results import did, tidy
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT, SOLO, NOW = "tools/garage/prices-2027.json", ("f1", "motogp", "indycar", "nascar"), 2026.99
START, MATCHUPS, SIZE, STARTS, MONEY, PER = D.date(2027, 3, 1), 19, 8, 5, 100, 2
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
def worth(X):
    """what one more matchup is worth in points of expected score, over random garages (least squares)"""
    r = random.Random(4); R = []
    while len(R) < 6000:
        g = r.sample(X, SIZE)
        if ok(g): R.append((sum(x["e"] for x in g), sum(len(x["av"]) for x in g), sum(score(g, w) for w in range(MATCHUPS))))
    m = [sum(c) / len(R) for c in zip(*R)]; c = lambda i, j: sum((q[i] - m[i]) * (q[j] - m[j]) for q in R); a, b, h, p, q = c(0, 0), c(1, 1), c(0, 1), c(0, 2), c(1, 2)
    return (q * a - p * h) / (p * b - q * h)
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
def check(X):
    P = {x["k"]: x for x in X}; assert len(X) > 200 and all(4 <= x["p"] <= 30 and x["av"] for x in X)
    assert P["jack-aitken"]["s"] == ["imsa", "wec"] and len(P["nicklas-nielsen"]["av"]) > len(fortnights("wec")) and P["will-stevens"]["h"] == "wec"
    assert P["senna-agius"]["e"] < P["luca-marini"]["e"], "a newcomer starts below his team"; print("garage prices self-check ok")
def main():
    X = new = table()
    if "--add" in A:
        J = load(OUT); price(X, J["scale"]); had = {d[0] for d in J["drivers"]}; new = [x for x in X if x["k"] not in had]
        for d in sorted(had - {x["k"] for x in X}): print("no seat any more, still in the list:", d)
    else:
        m = worth(X); V = sorted(x["e"] + m * len(x["av"]) for x in X)
        J = {"scale": {"matchup": round(m, 2), "low": round(V[len(V) // 10], 1), "high": round(V[-1], 1)}, "drivers": []}; price(X, J["scale"])
    if "--test" in A: return check(X)
    if "--budget" in A: return budget(X)
    J["drivers"] += [[x["k"], tidy(x["n"]), x["h"], x["p"], round(x["e"]), len(x["av"]), x["s"]] for x in new]; J["drivers"].sort(key=lambda d: (-d[3], -d[4], d[0]))
    line = lambda d: json.dumps(d, ensure_ascii=False, separators=(",", ":"))
    open(OUT, "w", encoding="utf-8").write('{"scale":' + json.dumps(J["scale"]) + ',\n"drivers":[\n' + ",\n".join(map(line, J["drivers"])) + "\n]}\n")
    print(len(J["drivers"]), "drivers,", len(new), "new,", dict(Counter(d[2] for d in J["drivers"])), J["scale"])
if __name__ == "__main__": main()
