#!/usr/bin/env python3
"""Export Solnechny Island Park (Krasnodar) from park.json + osm-solnechny.json for the unified Three.js PBR engine."""

import json
import math
from pathlib import Path
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
PARK_DIR = ROOT / "park"
OUT_PATH = ROOT / "krasnaya3d/assets/solnechny-real-osm.json"

# Origin centered near Solnechny Island main bridge entrance (park coords 0, -415)
CX, CZ = 0.0, -415.0
RX, RZ = 460.0, 480.0

DRIVING_W = {
    "primary": 12.0, "secondary": 10.0, "tertiary": 8.0,
    "unclassified": 6.5, "residential": 6.0, "service": 4.8, "road": 5.5,
}
WALK_W = {"footway": 3.4, "path": 2.4, "pedestrian": 7.5, "cycleway": 2.8}


def main():
    pj = json.loads((PARK_DIR / "park.json").read_text())
    lat0, lon0 = pj["origin"]
    kx = 111320.0 * math.cos(math.radians(lat0))
    kz = 110540.0

    def proj(lon, lat):
        return round((lon - lon0) * kx - CX, 2), round((lat0 - lat) * kz - CZ, 2)

    def shift(pt):
        return [round(pt[0] - CX, 2), round(pt[1] - CZ, 2)]

    def in_box(pts):
        return any(abs(x) <= RX and abs(z) <= RZ for x, z in pts)

    # 1. Buildings from park.json (pavilions, cafes, surrounding residential)
    buildings = []
    for b in pj.get("buildings", []):
        pts = [shift(p) for p in b.get("pts", [])]
        if len(pts) < 3 or not in_box(pts):
            continue
        h = round(max(3.4, min(42.0, float(b.get("h", 4.5)))), 1)
        arch = "historic" if h <= 6.5 else "brick" if h <= 14.0 else "panel"
        buildings.append({"pts": pts, "h": h, "arch": arch, "near": 1 if h <= 9.0 else 0})

    # 2. Roads, paved park alleys, and water bodies from osm-solnechny.json
    osm = json.loads((PARK_DIR / "osm-solnechny.json").read_text())
    nodes = {}
    for el in osm.get("elements", []):
        if el.get("type") == "node":
            nodes[el["id"]] = (el["lon"], el["lat"])

    roads, walks, waters = [], [], []
    for el in osm.get("elements", []):
        if el.get("type") != "way":
            continue
        nds = el.get("nodes", [])
        pts = [proj(*nodes[nid]) for nid in nds if nid in nodes]
        if len(pts) < 2 or not in_box(pts):
            continue
        tags = el.get("tags", {})
        hw = tags.get("highway", "").removesuffix("_link")
        if hw in DRIVING_W:
            roads.append({
                "pts": pts,
                "w": DRIVING_W[hw],
                "hw": hw,
                "name": tags.get("name", "Парк «Солнечный остров»"),
            })
        elif hw in WALK_W:
            walks.append({"pts": pts, "w": WALK_W[hw], "name": tags.get("name", "Аллея парка")})
        elif tags.get("natural") == "water" or tags.get("waterway") == "riverbank":
            if len(pts) >= 4:
                waters.append(pts[:-1] if pts[0] == pts[-1] else pts)

    # 3. Bridges & Landmarks from park.json
    bridges = []
    for br in pj.get("bridges", []):
        pts = [shift(p) for p in br.get("pts", [])]
        if len(pts) >= 2 and in_box(pts):
            bridges.append({"pts": pts, "w": br.get("w", 5.0), "kind": br.get("kind", "service")})

    landmarks = {}
    for lm in pj.get("landmarks", []):
        at = shift(lm["at"])
        if abs(at[0]) > RX or abs(at[1]) > RZ:
            continue
        k = lm["kind"]
        if k == "wheel":
            landmarks["wheel"] = {"x": at[0], "z": at[1], "d": lm.get("d", 32)}
        elif k == "fountain":
            landmarks.setdefault("fountains", []).append(at)
        elif k == "pier":
            landmarks.setdefault("piers", []).append(at)

    # 4. Real amusement rides from park.json inside our box
    rides = []
    for r in pj.get("rides", []):
        pts = [shift(p) for p in r.get("pts", [])]
        if len(pts) < 3 or not in_box(pts):
            continue
        cx_r = round(sum(p[0] for p in pts) / len(pts), 2)
        cz_r = round(sum(p[1] for p in pts) / len(pts), 2)
        rad = round(max(math.hypot(p[0] - cx_r, p[1] - cz_r) for p in pts), 2)
        rides.append({
            "x": cx_r, "z": cz_r, "r": max(3.5, min(22.0, rad)),
            "name": r.get("name", ""), "kind": r.get("kind", "ride"), "pts": pts,
        })

    # Real entrance alley from park.json
    alley = [shift(p) for p in pj.get("approach", {}).get("alley", [])]

    # 5. Bake exact curved island shoreline & terrain texture from park/albedo.webp + park/ground.png
    x0, z0, mpp = pj["x0"], pj["z0"], pj["mpp"]
    gw, gh = pj["w"], pj["h"]
    g_img = np.array(Image.open(PARK_DIR / "ground.png"))
    a_img = Image.open(PARK_DIR / "albedo.webp").convert("RGB").resize((gw, gh), Image.BILINEAR)
    a_arr = np.array(a_img)

    # World bounds of our exported Solnechny box in park coords:
    # x in [CX - RX, CX + RX], z in [CZ - RZ, CZ + RZ]
    out_sz = 1024
    xs = np.linspace(CX - RX, CX + RX, out_sz)
    zs = np.linspace(CZ - RZ, CZ + RZ, out_sz)
    ix = np.clip(((xs - x0) / mpp).astype(np.int32), 0, gw - 1)
    iz = np.clip(((zs - z0) / mpp).astype(np.int32), 0, gh - 1)
    gx, gz = np.meshgrid(ix, iz)

    rgb = a_arr[gz, gx].copy()
    cats = g_img[gz, gx] & 31
    # Category 4 is Staraya Kuban water -> alpha=0 so planar Reflector shows real curved water!
    alpha = np.where(cats == 4, 0, 255).astype(np.uint8)
    # Slightly preserve natural brightness for day/sunset/night dynamic lighting
    rgb = (rgb.astype(np.float32) * 0.88).clip(0, 255).astype(np.uint8)
    rgba = np.dstack([rgb, alpha])
    ground_out = ROOT / "krasnaya3d/assets/solnechny-island-ground.webp"
    Image.fromarray(rgba, "RGBA").save(ground_out, "WEBP", quality=84)

    # Export RGBA splat map for razor-sharp close-up PBR ground tiling:
    # R = paved cobblestone (2,9,11), G = asphalt (3,12), B = grass/woodland (1,7,8), A = land (!=4)
    r_w = np.where(np.isin(cats, [2, 9, 11]), 255, 0).astype(np.uint8)
    g_w = np.where(np.isin(cats, [3, 12]), 255, 0).astype(np.uint8)
    b_w = np.where(np.isin(cats, [1, 7, 8]), 255, 0).astype(np.uint8)
    splat_out = ROOT / "krasnaya3d/assets/solnechny-ground-splat.png"
    Image.fromarray(np.dstack([r_w, g_w, b_w, alpha]), "RGBA").save(splat_out, "PNG", optimize=True)

    # 6. Well-spaced real park trees (grid-thinned from 16,250 trees to ~360 lush organic trees)
    trees = []
    cells = set()
    for t in pj.get("trees", []):
        tx, tz = round(t[0] - CX, 1), round(t[1] - CZ, 1)
        if abs(tx) > 380 or abs(tz) > 400:
            continue
        # Keep the main bridge corridor clear
        if -22 <= tx <= 22 and -125 <= tz <= -12:
            continue
        key = (int(tx // 13), int(tz // 13))
        if key in cells:
            continue
        cells.add(key)
        scale = round(max(0.85, min(1.45, float(t[2]) / 14.0)), 2)
        trees.append([tx, tz, scale])
        if len(trees) >= 380:
            break

    payload = {
        "name": "Парк «Солнечный остров»",
        "bounds": [RX, RZ],
        "start": {"x": -9.8, "z": -104.0, "yaw": 3.347},
        "bridge": {"x0": -11.9, "z0": -112.8, "x1": 7.9, "z1": -17.9},
        "alley": alley,
        "landmarks": landmarks,
        "rides": rides,
        "buildings": buildings,
        "roads": roads,
        "walks": walks,
        "bridges": bridges,
        "trees": trees,
    }
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    print(
        f"Exported {OUT_PATH.name} ({OUT_PATH.stat().st_size // 1024} KB) + {ground_out.name} ({ground_out.stat().st_size // 1024} KB): "
        f"{len(buildings)} buildings, {len(rides)} rides, {len(alley)} alley pts, {len(trees)} trees"
    )


if __name__ == "__main__":
    main()
