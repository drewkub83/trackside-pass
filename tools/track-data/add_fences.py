# Walking-route barriers from OpenStreetMap: fences, walls and no-access (private) areas, plus their gates. NOT drawn on the map; the
# app (walkRows in js/app.js) makes crossing them very expensive, so Directions goes round them or through a gate instead of walking straight through.
#   python3 tools/track-data/add_fences.py <id> [<id> ...]
# Stored as "bar" in data/maps/<id>.js: {"f": [[x,y,x,y,...], ...]  fence and wall lines, "g": [[x,y], ...] gates, "a": [[x,y,...], ...] private areas}.
# Raw OpenStreetMap answers are cached in tools/street-circuits/osm/<id>-barriers.json (delete one to download again).
import sys, os, re, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_route import load, save, pts
from refresh_streets import overpass, dp
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "street-circuits", "osm")
LINE = "fence|wall|retaining_wall|chain|city_wall"   # guard rails and hedges are left out: the guard rail is the circuit's own edge
def run(tid):
    T = load(tid); g, vb = T["geo"], T["vb"]; mpu = T["route"]["mpu"]
    n = [float(v) for v in re.findall(r'-?\d+\.?\d*', T["path"])]; xs, ys = n[0::2], n[1::2]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    for p in T.get("pois", []): x0, x1, y0, y1 = min(x0, p["x"]), max(x1, p["x"]), min(y0, p["y"]), max(y1, p["y"])
    m = max(x1 - x0, y1 - y0) * 0.15; x0, y0, x1, y1 = x0 - m, y0 - m, x1 + m, y1 + m
    lng = lambda x: g["w"] + (x - vb[0]) / vb[2] * (g["e"] - g["w"]); lat = lambda y: g["n"] - (y - vb[1]) / vb[3] * (g["n"] - g["s"])
    X = lambda lo: vb[0] + (lo - g["w"]) / (g["e"] - g["w"]) * vb[2]; Y = lambda la: vb[1] + (g["n"] - la) / (g["n"] - g["s"]) * vb[3]
    cache = os.path.join(CACHE, tid + "-barriers.json")
    if os.path.exists(cache): els = json.load(open(cache))
    else:
        bb = f"{lat(y1):.6f},{lng(x0):.6f},{lat(y0):.6f},{lng(x1):.6f}"
        q = f'[out:json][timeout:90];(way["barrier"~"^({LINE})$"]({bb});way["access"~"^(private|no|military)$"]["highway"!~"."]({bb});way["landuse"="military"]({bb});way["barrier"="gate"]({bb});node["barrier"="gate"]({bb}););out geom;'
        els = overpass(q, tries=5)["elements"]; json.dump(els, open(cache, "w"))
    C = pts(T["path"]); cs = 12 / mpu; ch = {}
    for a, b in zip(C, C[1:]):
        k = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / (cs / 2)))
        for i in range(k + 1): ch[(int((a[0] + (b[0] - a[0]) * i / k) // cs), int((a[1] + (b[1] - a[1]) * i / k) // cs))] = 1
    near_circuit = lambda x, y: any((int(x // cs) + dx, int(y // cs) + dy) in ch for dx in (-1, 0, 1) for dy in (-1, 0, 1))
    poisxy = [(p["x"], p["y"]) for p in T.get("pois", []) if p["k"] != "cross"]
    def inside(P, x, y):
        c = False
        for a, b in zip(P, P[1:] + P[:1]):
            if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]: c = not c
        return c
    fences, gates, areas = [], [], []; eps = 1.5 / mpu
    for el in els:
        t = el.get("tags", {}); geo = el.get("geometry") or ([{"lat": el["lat"], "lon": el["lon"]}] if el["type"] == "node" else [])
        if not geo: continue
        P = [(X(c["lon"]), Y(c["lat"])) for c in geo]
        if t.get("barrier") == "gate":
            cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P); gates.append([round(cx, 1), round(cy, 1)]); continue
        if t.get("barrier") and re.fullmatch(LINE, t["barrier"]):
            if near_circuit(*P[len(P) // 2]): continue          # along the circuit's own edge: the circuit band already blocks it
            Q = dp(P, eps); fences.append([round(v, 1) for p in Q for v in p]); continue
        if (t.get("access") in ("private", "no", "military") or t.get("landuse") == "military") and len(P) >= 4 and P[0] == P[-1]:
            P = P[:-1]
            if any(inside(P, x, y) for x, y in poisxy): continue   # a private area with a badge in it is somewhere people go
            Q = dp(P + [P[0]], eps)[:-1]
            if len(Q) >= 3: areas.append([round(v, 1) for p in Q for v in p])
    if not (fences or gates or areas): print(tid, "nothing found"); return
    T["bar"] = {"f": fences, "g": gates, "a": areas}; save(tid, T)
    print(tid, f"{len(fences)} fences, {len(gates)} gates, {len(areas)} private areas, {len(json.dumps(T['bar']))} bytes")
if __name__ == "__main__":
    for tid in sys.argv[1:]: run(tid)
