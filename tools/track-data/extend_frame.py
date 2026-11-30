# Grow a track's map frame until the opening phone screen is full of map (Nov 29 2026).
# The app opens a track fitted to the circuit; on a tall phone a wide circuit leaves bands above and below that the downloaded
# rectangle (`vb`) does not reach, and the app can only show a flat edge there. This grows `vb` (and `geo` with it, so every
# existing coordinate stays valid) to cover that screen with a margin, then fills the new ground with the OpenStreetMap streets
# (refresh_streets.run over the whole frame). Land cover (woods, water) is not added to the new ground: streets on plain ground.
#   python3 tools/track-data/extend_frame.py <id> [<id> ...] [--dry]
import sys, os, re, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_route as B
import refresh_streets as RS
CW, CH, TOP, BOT, PADX = 375, 812, 104, 176, 22     # the phone screen the maps are tuned on (frame() in js/app.js)
PAD = 0.04                                          # margin round the screen, a fraction of it

def needed(T):
    n = [float(v) for v in re.findall(r'-?\d+\.?\d*', T["path"])]
    xs, ys = n[0::2], n[1::2]; x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    bw, bh = max(1, x1 - x0), max(1, y1 - y0)
    s = min((CW - PADX * 2) / bw, max(CH * .3, CH - TOP - BOT) / bh)         # screen px per map unit, as viewFor() in js/app.js
    vw, vh = CW / s, CH / s; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2 + (BOT - TOP) / 2 / s
    return [cx - vw / 2 * (1 + PAD), cy - vh / 2 * (1 + PAD), cx + vw / 2 * (1 + PAD), cy + vh / 2 * (1 + PAD)]

def run(tid, dry=False):
    T = B.load(tid); vb = list(T["vb"]); g = dict(T["geo"]); nd = needed(T)
    L = max(0, vb[0] - nd[0]); Tp = max(0, vb[1] - nd[1]); R = max(0, nd[2] - (vb[0] + vb[2])); Bt = max(0, nd[3] - (vb[1] + vb[3]))
    if not (L or R or Tp or Bt): print(f"{tid}: frame already fills the screen"); return
    new = [round(vb[0] - L, 1), round(vb[1] - Tp, 1), round(vb[2] + L + R, 1), round(vb[3] + Tp + Bt, 1)]
    print(f"{tid}: frame {vb} -> {new} (+{L:.0f} left, +{R:.0f} right, +{Tp:.0f} top, +{Bt:.0f} bottom)")
    if dry: return
    lng = (g["e"] - g["w"]) / vb[2]; lat = (g["n"] - g["s"]) / vb[3]
    T["vb"] = new
    T["geo"] = {"n": g["n"] + Tp * lat, "s": g["s"] - Bt * lat, "w": g["w"] - L * lng, "e": g["e"] + R * lng}
    for k in g:
        if k not in T["geo"]: T["geo"][k] = g[k]
    B.save(tid, T)
    # download streets for the NEW ground only (thin strips, overlapping the old edge a little): the whole frame was too heavy for the public Overpass servers
    ov = list(vb); nv = new; G = T["geo"]
    lngx = lambda x: G["w"] + (x - nv[0]) / nv[2] * (G["e"] - G["w"]); latx = lambda y: G["n"] - (y - nv[1]) / nv[3] * (G["n"] - G["s"])
    ox0, oy0, ox1, oy1 = ov[0], ov[1], ov[0] + ov[2], ov[1] + ov[3]; nx0, ny0, nx1, ny1 = nv[0], nv[1], nv[0] + nv[2], nv[1] + nv[3]; o = 40
    rects = []
    if L: rects.append((nx0, ny0, ox0 + o, ny1))
    if R: rects.append((ox1 - o, ny0, nx1, ny1))
    if Tp: rects.append((ox0, ny0, ox1, oy0 + o))
    if Bt: rects.append((ox0, oy1 - o, ox1, ny1))
    boxes = [(latx(y1), lngx(x0), latx(y0), lngx(x1)) for (x0, y0, x1, y1) in rects]
    try: RS.run(tid, margin=50, boxes=boxes)
    except BaseException as e:            # could not get the streets: put the old frame back, so a track is never left with empty new ground
        T2 = B.load(tid); T2["vb"] = vb; T2["geo"] = g; B.save(tid, T2); print(f"{tid}: streets failed ({e}); old frame restored, try again later"); raise SystemExit(str(e))

if __name__ == "__main__":
    a = sys.argv[1:]; dry = "--dry" in a
    for tid in [x for x in a if not x.startswith("--")]:
        try: run(tid, dry)
        except SystemExit as e: print(f"{tid}: skipped ({e})")
