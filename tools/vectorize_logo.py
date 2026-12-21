"""Vectorize the ORIGINAL KAOS logo into separate, named SVG groups (no redrawing).
Each connected yellow component of the original raster is traced individually with vtracer,
so the geometry is the original, only split into animatable parts."""
import json, re, sys
from pathlib import Path
import cv2, numpy as np, vtracer

SRC = Path(r"D:\KAOS-Brand-Engine\projects\kaos-master-identity\originals\kaos-logo-original-yellow-graphite.png")
OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)

img = cv2.imread(str(SRC), cv2.IMREAD_COLOR)
H0, W0 = img.shape[:2]
S = 3  # trace at 3x for smooth curves, then scale paths back
big = cv2.resize(img, (W0 * S, H0 * S), interpolation=cv2.INTER_LANCZOS4)
hsv = cv2.cvtColor(big, cv2.COLOR_BGR2HSV)
mask = cv2.inRange(hsv, (15, 90, 110), (40, 255, 255))
mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
n, lab, stats, cent = cv2.connectedComponentsWithStats(mask, 8)

comps = []
for i in range(1, n):
    x, y, w, h, a = stats[i]
    if a < 400 * S * S:
        continue
    comps.append(dict(i=i, x=x / S, y=y / S, w=w / S, h=h / S, area=a / S / S, cx=cent[i][0] / S, cy=cent[i][1] / S))

def trace(i):
    x, y, w, h, _ = stats[i]
    p = 12
    x0, y0 = max(0, x - p), max(0, y - p)
    crop = np.where(lab[y0:y + h + p, x0:x + w + p] == i, 0, 255).astype(np.uint8)  # black shape on white
    ok, buf = cv2.imencode(".png", crop)
    cfg = vtracer.Config(clustering="bw", mode="spline", filter_speckle=8, corner_threshold=55,
                         length_threshold=4.0, splice_threshold=45, path_precision=2)
    svg = vtracer.convert_bytes(buf.tobytes(), cfg, "png")
    paths = []
    for tag in re.findall(r"<path[^>]*>", svg):
        d = re.search(r'\sd="([^"]+)"', tag)
        if not d:
            continue
        fill = re.search(r'fill="([^"]+)"', tag)
        if fill and fill.group(1).lower() in ("#ffffff", "#fff", "white"):
            continue
        t = re.search(r'translate\(([-\d.]+),\s*([-\d.]+)\)', tag)
        paths.append((d.group(1), float(t.group(1) if t else 0) + x0, float(t.group(2) if t else 0) + y0))
    return paths

# classify by position (logo centre ~ (627,627) in 1254 space; normalise)
cxL, cyL = W0 / 2, H0 / 2
named = {}
for c in comps:
    nx, ny = (c["cx"] - cxL) / W0, (c["cy"] - cyL) / H0
    big_ring = c["w"] > W0 * 0.45
    if big_ring:
        name = "ring-top" if ny < 0 else "ring-bottom"
    elif c["area"] < W0 * H0 * 0.004 and abs(nx) > 0.12 and c["w"] > c["h"] * 1.2:
        name = ("slash-t" if ny < 0 else "slash-b")
    elif c["w"] < W0 * 0.1 and c["h"] < H0 * 0.1 and nx > 0.15 and ny > 0.1:
        name = "dot"
    elif ny < 0:
        name = "K" if nx < -0.08 else "A"
    else:
        name = "O" if nx < -0.05 else "S"
    named.setdefault(name, []).append(c)

# order slashes top->bottom
groups = {}
for name, lst in named.items():
    if name.startswith("slash"):
        lst.sort(key=lambda c: c["cy"])
        for k, c in enumerate(lst, 1):
            groups[f"{name}{k}"] = [c]
    else:
        groups[name] = lst

def fmt(d, tx, ty):
    # scale numbers back to 1x and apply translate
    out = []
    tokens = re.findall(r"[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?", d)
    coord_idx = 0
    rel = False
    for t in tokens:
        if t.isalpha():
            out.append(t); coord_idx = 0; rel = t.islower()
        else:
            v = float(t)
            if not rel:
                v += tx if coord_idx % 2 == 0 else ty
            out.append(f"{v / S:.2f}"); coord_idx += 1
    return " ".join(out)

order = ["ring-top", "ring-bottom", "slash-t1", "slash-t2", "slash-t3", "slash-b1", "slash-b2", "slash-b3", "K", "A", "O", "S", "dot"]
parts = []
meta = {}
for name in order + [k for k in groups if k not in order]:
    if name not in groups:
        continue
    ds = []
    for c in groups[name]:
        for d, tx, ty in trace(c["i"]):
            ds.append(fmt(d, float(tx or 0), float(ty or 0)))
    xs = [c["x"] for c in groups[name]]; ys = [c["y"] for c in groups[name]]
    x2 = [c["x"] + c["w"] for c in groups[name]]; y2 = [c["y"] + c["h"] for c in groups[name]]
    bb = [min(xs), min(ys), max(x2), max(y2)]
    meta[name] = dict(bbox=[round(v, 1) for v in bb], origin=[round((bb[0] + bb[2]) / 2, 1), round((bb[1] + bb[3]) / 2, 1)], pieces=len(groups[name]))
    parts.append(f'  <path id="kaos-{name}" fill-rule="evenodd" d="{" ".join(ds)}"/>')

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W0} {H0}" fill="#FEDD02">\n'
       + "\n".join(parts) + "\n</svg>\n")
(OUT / "kaos-logo-parts.svg").write_text(svg, encoding="utf-8")
(OUT / "kaos-logo-parts.json").write_text(json.dumps(dict(source=str(SRC), size=[W0, H0], parts=meta), indent=2), encoding="utf-8")
print(json.dumps({k: v["pieces"] for k, v in meta.items()}), len(comps), "components")
