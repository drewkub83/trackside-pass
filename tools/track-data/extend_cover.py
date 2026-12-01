# Make a track's map big enough that the screen can be zoomed all the way out and turned to ANY angle without leaving the map (Nov 30 2026).
# The old extension (extend_frame.py) only covered the opening phone screen, so turning a zoomed-out map showed blank ground and the app
# had to zoom in to hide it. This covers the whole disc the screen can sweep:
#   for each screen shape (phone, foldable inner screen, tablet portrait and landscape) the opening view is fitted to the circuit exactly as
#   viewFor() in js/app.js does, scaled up MAXOUT times (the furthest zoom-out the app allows), and the disc round it (its diagonal) is the
#   ground the map must hold. The target is the union of those discs. The frame (`vb`, with `geo`) grows to hold it, the streets of the NEW
#   ground are downloaded (only the strips outside what the map already has), and `cov` (the area the map really covers) is saved in the
#   track file: the app treats `cov` as the edge of the map.
#   python3 tools/track-data/extend_cover.py <id> [<id> ...] [--dry]
import sys, os, re, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_route as B
import refresh_streets as RS
MAXOUT = 1.5          # the furthest zoom-out the app allows, as a multiple of the opening view (MAX_OUT_COVER in js/app.js)
PAD = 0.04            # margin round the disc
TOP, BOT, PADX = 104, 176, 22
SCREENS = [(375, 812), (844, 940), (768, 1024), (1024, 768)]     # phone, foldable inner screen, tablet portrait, tablet landscape (css px)
OVERLAP = 40          # map units: strips reach this far into ground the map already has

def circuit(T):
    n = [float(v) for v in re.findall(r'-?\d+\.?\d*', T["path"])]
    xs, ys = n[0::2], n[1::2]; return min(xs), min(ys), max(xs), max(ys)

def target(T):
    x0, y0, x1, y1 = circuit(T); bw, bh = max(1, x1 - x0), max(1, y1 - y0); out = None
    for CW, CH in SCREENS:
        s = min((CW - PADX * 2) / bw, max(CH * .3, CH - TOP - BOT) / bh)          # screen px per map unit, as viewFor()
        vw, vh = CW / s * MAXOUT, CH / s * MAXOUT; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2 + (BOT - TOP) / 2 / s
        r = math.hypot(vw, vh) / 2 * (1 + PAD)
        d = [cx - r, cy - r, cx + r, cy + r]
        out = d if out is None else [min(out[0], d[0]), min(out[1], d[1]), max(out[2], d[2]), max(out[3], d[3])]
    return out

def known(T):
    """what the map already has: the box of the streets it draws"""
    a = b = 1e9; e = g = -1e9; rx = re.compile(r'-?\d+\.?\d*')
    for l in T["base"]["lines"]:
        v = rx.findall(l["d"])
        for i in range(0, len(v) - 1, 2):
            x, y = float(v[i]), float(v[i + 1]); a, e, b, g = min(a, x), max(e, x), min(b, y), max(g, y)
    return [a, b, e, g] if a < 1e9 else [T["vb"][0], T["vb"][1], T["vb"][0] + T["vb"][2], T["vb"][1] + T["vb"][3]]

def run(tid, dry=False):
    T = B.load(tid); vb = list(T["vb"]); g = dict(T["geo"]); tg = target(T); kn = known(T)
    tx0, ty0, tx1, ty1 = tg; kx0, ky0, kx1, ky1 = kn; o = OVERLAP
    strips = []
    if ty0 < ky0: strips.append((tx0, ty0, tx1, ky0 + o))
    if ty1 > ky1: strips.append((tx0, ky1 - o, tx1, ty1))
    if tx0 < kx0: strips.append((tx0, max(ty0, ky0), kx0 + o, min(ty1, ky1)))
    if tx1 > kx1: strips.append((kx1 - o, max(ty0, ky0), tx1, min(ty1, ky1)))
    nvx0, nvy0 = min(vb[0], tx0), min(vb[1], ty0); nvx1, nvy1 = max(vb[0] + vb[2], tx1), max(vb[1] + vb[3], ty1)
    new = [round(nvx0, 1), round(nvy0, 1), round(nvx1 - nvx0, 1), round(nvy1 - nvy0, 1)]
    cov = [round(min(tx0, kx0), 1), round(min(ty0, ky0), 1), round(max(tx1, kx1), 1), round(max(ty1, ky1), 1)]
    area = sum((s[2] - s[0]) * (s[3] - s[1]) for s in strips)
    print(f"{tid}: target {[round(v) for v in tg]}, have {[round(v) for v in kn]}, frame {vb} -> {new}, {len(strips)} strips")
    if dry: return
    if not strips and T.get("cov") == cov: print(f"{tid}: already covered"); return
    lng = (g["e"] - g["w"]) / vb[2]; lat = (g["n"] - g["s"]) / vb[3]
    ng = {"n": g["n"] + (vb[1] - new[1]) * lat, "s": g["s"] - (new[1] + new[3] - vb[1] - vb[3]) * lat, "w": g["w"] - (vb[0] - new[0]) * lng, "e": g["e"] + (new[0] + new[2] - vb[0] - vb[2]) * lng}
    for k in g:
        if k not in ng: ng[k] = g[k]
    oldcov = T.get("cov"); T["vb"] = new; T["geo"] = ng; T["cov"] = cov; B.save(tid, T)
    G = ng; lngx = lambda x: G["w"] + (x - new[0]) / new[2] * (G["e"] - G["w"]); latx = lambda y: G["n"] - (y - new[1]) / new[3] * (G["n"] - G["s"])
    boxes = [(latx(y1), lngx(x0), latx(y0), lngx(x1)) for (x0, y0, x1, y1) in strips]
    try:
        if boxes: RS.run(tid, margin=50, boxes=boxes)
    except BaseException as e:            # streets could not be downloaded: put the old frame back, so a track is never left with empty new ground
        T2 = B.load(tid); T2["vb"] = vb; T2["geo"] = g
        if oldcov is None: T2.pop("cov", None)
        else: T2["cov"] = oldcov
        B.save(tid, T2); print(f"{tid}: streets failed ({e}); old frame restored, try again later"); raise SystemExit(str(e))

if __name__ == "__main__":
    a = sys.argv[1:]; dry = "--dry" in a
    for tid in [x for x in a if not x.startswith("--")]:
        try: run(tid, dry)
        except SystemExit as e: print(f"{tid}: skipped ({e})")
