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
    RS.run(tid, margin=50)          # margin so large that the street box is the whole (new) frame

if __name__ == "__main__":
    a = sys.argv[1:]; dry = "--dry" in a
    for tid in [x for x in a if not x.startswith("--")]:
        try: run(tid, dry)
        except SystemExit as e: print(f"{tid}: skipped ({e})")
