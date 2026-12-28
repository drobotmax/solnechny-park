#!/usr/bin/env python3
"""Export Solnechny Island Park (Krasnodar) from park.json + osm-solnechny.json for the unified Three.js PBR engine."""

import json
import math
from pathlib import Path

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

    # 4. Well-spaced real park trees (grid-thinned from 16,250 trees to ~320 lush organic trees)
    trees = []
    cells = set()
    for t in pj.get("trees", []):
        tx, tz = round(t[0] - CX, 1), round(t[1] - CZ, 1)
        if abs(tx) > 360 or abs(tz) > 380:
            continue
        # Keep the main bridge corridor & entrance plaza clear
        if -26 <= tx <= 28 and -135 <= tz <= 18:
            continue
        key = (int(tx // 14), int(tz // 14))
        if key in cells:
            continue
        cells.add(key)
        scale = round(max(0.85, min(1.45, float(t[2]) / 14.0)), 2)
        trees.append([tx, tz, scale])
        if len(trees) >= 340:
            break

    payload = {
        "name": "Парк «Солнечный остров»",
        "start": {"x": -4.0, "z": -100.0, "yaw": 3.35},
        "bridge": {"x0": -11.9, "z0": -112.8, "x1": 7.9, "z1": -17.9},
        "landmarks": landmarks,
        "buildings": buildings,
        "roads": roads,
        "walks": walks,
        "bridges": bridges,
        "waters": waters,
        "trees": trees,
    }
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    print(
        f"Exported {OUT_PATH.name}: {len(buildings)} buildings, {len(roads)} roads, "
        f"{len(walks)} walks, {len(waters)} water polys, {len(trees)} trees -> {OUT_PATH.stat().st_size // 1024} KB"
    )


if __name__ == "__main__":
    main()
