#!/usr/bin/env python3
"""The garage beta's data (docs/garage-design.md, "Beta"): four real matchups of 2026 to replay, from tools/garage/2026.json, with the draft prices.
Writes data/garage-beta.json: drivers [id, name, home series, price], races {id, s, t track, d, l label, cars, r [[position, [driver index]]]}, matchups {from, to, avg [average garage's points per race day]}.
Prices: tools/garage/prices-draft.json [[id, name, home, price, expected]]. They already know the 2026 results, so they are for testing only; the 2027 prices are step 2 of the plan."""
import json, random, datetime as D, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
R = json.load(open("tools/garage/2026.json"))["races"]; P = json.load(open("tools/garage/prices-draft.json"))
FROM, N = D.date(2026, 9, 14), 4
TRACK = {("nascar", "Bass Pro Shops Night Race"): "bristol", ("nascar", "Hollywood Casino 400"): "kansas", ("nascar", "South Point 400"): "las-vegas-motor-speedway", ("nascar", "Bank of America 400"): "charlotte",
  ("nascar", "Freeway Insurance 500"): "phoenix", ("nascar", "YellaWood 500"): "talladega", ("nascar", "Xfinity 500"): "martinsville", ("nascar", "NASCAR Cup Series Championship Race"): "homestead-miami",
  ("f1", "Azerbaijan Grand Prix"): "baku", ("f1", "Bahrain Grand Prix in Malaysia"): "sepang", ("f1", "Singapore Grand Prix"): "marina-bay", ("f1", "United States Grand Prix"): "cota", ("f1", "Mexico City Grand Prix"): "mexico-city", ("f1", "Brazilian Grand Prix"): "interlagos",
  ("motogp", "GRAND PRIX OF AUSTRIA"): "red-bull-ring", ("motogp", "GRAND PRIX OF JAPAN"): "motegi", ("motogp", "GRAND PRIX OF INDONESIA"): "mandalika", ("motogp", "GRAND PRIX OF MALAYSIA"): "sepang", ("motogp", "GRAND PRIX OF QATAR"): "lusail",
  ("wec", "6 hours of fuji"): "fuji", ("wec", "6 hours of barcelona"): "barcelona-catalunya", ("wec", "6 hours of monza"): "monza", ("imsa", "indianapolis"): "indianapolis", ("imsa", "road-atlanta"): "road-atlanta",
  ("gtwce", "zandvoort"): "zandvoort", ("gtwce", "barcelona"): "barcelona-catalunya", ("gtwce", "portimao"): "portimao"}
idx = {p[0]: i for i, p in enumerate(P)}; races = []
for r in sorted((r for r in R if r["d"] and FROM <= D.date.fromisoformat(r["d"]) < FROM + D.timedelta(14 * N)), key=lambda r: (r["d"], r["id"])):
    name, lab = r["name"].strip(), ""
    if r["s"] == "gtwce": name, part = name.split(" "); lab = {"race-1": "race 1", "race-2": "race 2"}.get(part, "")
    t = TRACK[(r["s"], name)]; assert os.path.exists(f"data/{t}.js"), t
    if len(r["rows"]) >= 8: races.append({"id": r["id"], "s": r["s"], "t": t, "d": r["d"], "l": lab, "cars": len(r["rows"]), "r": [[p, [idx[x] for x in who if x in idx]] for p, who in r["rows"]]})
pts = lambda pos, cars: int(100 * (cars - pos) / (cars - 1) + .5)
rnd, matchups = random.Random(7), []
def garage():
    while 1:
        g = rnd.sample(range(len(P)), 7)
        if 90 <= sum(P[i][3] for i in g) <= 100 and max(sum(P[i][2] == P[j][2] for i in g) for j in g) <= 2: return g
G = [garage() for _ in range(300)]
for m in range(N):
    a = FROM + D.timedelta(14 * m); b = a + D.timedelta(13); mine = [r for r in races if str(a) <= r["d"] <= str(b)]
    days = sorted({r["d"] for r in mine}); tot = dict.fromkeys(days, 0)
    for g in G:   # each garage starts its four best drivers (by the draft's expectation) who race, each at the first chance
        for i in sorted((i for i in g if any(i in w for r in mine for _, w in r["r"])), key=lambda i: -P[i][4])[:4]:
            r = next(r for r in mine if any(i in w for _, w in r["r"])); tot[r["d"]] += pts(next(p for p, w in r["r"] if i in w), r["cars"])
    matchups.append({"from": str(a), "to": str(b), "avg": {d: round(tot[d] / len(G), 1) for d in days}})
json.dump({"v": 1, "drivers": [p[:4] for p in P], "races": races, "matchups": matchups}, open("data/garage-beta.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(P), "drivers,", len(races), "races,", [round(sum(m["avg"].values())) for m in matchups], os.path.getsize("data/garage-beta.json") // 1024, "KB")
