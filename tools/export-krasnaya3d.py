#!/usr/bin/env python3
"""Export real Krasnaya Street / Alexandrovsky Boulevard OSM district for krasnaya3d."""

import json
import math
from pathlib import Path


def seg_intersect(a, b, c, d):
    ax, az = a
    bx, bz = b
    cx, cz = c
    dx, dz = d
    den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx)
    if abs(den) < 1e-6:
        return None
    t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den
    u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den
    if 0.0 <= t <= 1.0 and 0.0 <= u <= 1.0:
        return (ax + t * (bx - ax), az + t * (bz - az))
    return None

ROOT = Path(__file__).resolve().parent.parent
OSM_DIR = ROOT / "tools/local/city-osm"
OUT_PATH = ROOT / "krasnaya3d/assets/krasnaya-real-osm.json"

# Origin centered on the Triumphal Arch at Krasnaya / Babushkina (-6002, -4286 in park coords)
CX, CZ = -6002.0, -4286.0
RX, RZ = 460.0, 560.0

DRIVING_W = {
    "motorway": 14.0, "trunk": 13.0, "primary": 11.5, "secondary": 10.0,
    "tertiary": 8.0, "unclassified": 6.5, "residential": 6.0,
    "living_street": 5.0, "service": 4.0, "road": 5.5,
}
WALK_W = {"footway": 2.6, "path": 2.0, "pedestrian": 7.0, "cycleway": 2.5}


def main():
    park = json.loads((ROOT / "park/park.json").read_text())
    lat0, lon0 = park["origin"]
    kx = 111320.0 * math.cos(math.radians(lat0))
    kz = 110540.0

    def proj(lon, lat):
        return round((lon - lon0) * kx - CX, 2), round((lat0 - lat) * kz - CZ, 2)

    def in_box(pts):
        return any(abs(x) <= RX and abs(z) <= RZ for x, z in pts)

    buildings = []
    b_data = json.loads((OSM_DIR / "local-osm-buildings.json").read_text())
    for el in b_data["elements"]:
        if el["type"] != "way" or "geometry" not in el:
            continue
        raw = el["geometry"]
        if len(raw) < 4:
            continue
        pts = [proj(p["lon"], p["lat"]) for p in raw[:-1]]
        if not in_box(pts):
            continue
        tags = el.get("tags", {})
        if tags.get("building") in {"no", "construction", "razed", "demolished"}:
            continue
        lvl = 0.0
        try:
            lvl = float(str(tags.get("building:levels", "0")).replace(",", "."))
        except ValueError:
            pass
        h = 0.0
        try:
            h = float(str(tags.get("height", "0")).replace("m", "").replace(",", ".").strip())
        except ValueError:
            pass
        btype = tags.get("building", "yes")
        if h <= 0:
            h = (lvl * 3.25) if lvl > 0 else (
                16.0 if btype == "apartments" else 11.5 if btype in {"commercial", "retail", "office"} else 8.0
            )
        h = round(max(3.6, min(75.0, h)), 1)
        buildings.append({
            "pts": pts,
            "h": h,
            "lvl": int(round(lvl or h / 3.25)),
            "kind": btype,
            "mat": tags.get("building:material", ""),
            "year": tags.get("start_date", "")[:4],
            "name": tags.get("name", ""),
            "col": tags.get("building:colour", ""),
        })

    roads, walks, crossings = [], [], []
    r_data = json.loads((OSM_DIR / "local-osm-roads.json").read_text())
    major_lines = []
    for el in r_data["elements"]:
        if el["type"] != "way" or "geometry" not in el:
            continue
        pts = [proj(p["lon"], p["lat"]) for p in el["geometry"]]
        if len(pts) < 2 or not in_box(pts):
            continue
        tags = el.get("tags", {})
        hw = tags.get("highway", "").removesuffix("_link")
        if hw in DRIVING_W:
            lanes = 0
            try:
                lanes = int(tags.get("lanes", 0))
            except ValueError:
                pass
            w = max(4.0, min(18.0, lanes * 3.3 if lanes else DRIVING_W[hw]))
            entry = {
                "pts": pts,
                "w": round(w, 1),
                "hw": hw,
                "name": tags.get("name", ""),
                "oneway": tags.get("oneway") == "yes",
            }
            roads.append(entry)
            if hw in {"primary", "secondary", "tertiary"} and len(pts) >= 2:
                major_lines.append((entry["name"], pts))
        elif hw in WALK_W:
            if tags.get("footway") == "crossing":
                crossings.append({"pts": pts, "w": 3.4})
            else:
                walks.append({"pts": pts, "w": WALK_W[hw]})

    # Detect real major intersections for traffic lights (deduplicated within 24m)
    junctions = []
    for i in range(len(major_lines)):
        n1, p1 = major_lines[i]
        for j in range(i + 1, len(major_lines)):
            n2, p2 = major_lines[j]
            if n1 and n2 and n1 == n2:
                continue
            for si in range(len(p1) - 1):
                for sj in range(len(p2) - 1):
                    pt = seg_intersect(p1[si], p1[si + 1], p2[sj], p2[sj + 1])
                    if not pt:
                        continue
                    jx, jz = pt
                    if abs(jx) > RX - 30 or abs(jz) > RZ - 30:
                        continue
                    if all(math.hypot(jx - ex, jz - ez) > 24.0 for ex, ez in junctions):
                        junctions.append((round(jx, 1), round(jz, 1)))

    parks = []
    c_data = json.loads((OSM_DIR / "local-osm-context.json").read_text())
    for el in c_data["elements"]:
        if el["type"] != "way" or "geometry" not in el:
            continue
        raw = el["geometry"]
        if len(raw) < 4:
            continue
        pts = [proj(p["lon"], p["lat"]) for p in raw[:-1]]
        if not in_box(pts):
            continue
        tags = el.get("tags", {})
        if tags.get("leisure") in {"park", "garden"} or tags.get("landuse") in {"grass", "meadow", "recreation_ground"}:
            parks.append(pts)

    # Real Triumphal Arch corner fountains & bus stops from city_krasnaya_north.py
    fountains = [
        [round(-5995.8 - CX, 2), round(-4290.8 - CZ, 2)],
        [round(-6007.2 - CX, 2), round(-4293.3 - CZ, 2)],
        [round(-6010.6 - CX, 2), round(-4281.5 - CZ, 2)],
        [round(-5998.2 - CX, 2), round(-4278.7 - CZ, 2)],
    ]
    stops = [
        {"x": round(-6037.2 - CX, 2), "z": round(-4231.8 - CZ, 2), "yaw": 1.38, "name": "Александровский бульвар"},
        {"x": round(-6002.0 + 24.0 - CX, 2), "z": round(-4210.0 - CZ, 2), "yaw": -1.76, "name": "ул. Красная / Бабушкина"},
    ]

    payload = {
        "center": [CX, CZ],
        "arch": [0.0, 0.0, 0.23],
        "fountains": fountains,
        "stops": stops,
        "junctions": junctions,
        "buildings": buildings,
        "roads": roads,
        "walks": walks,
        "crossings": crossings,
        "parks": parks,
    }
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    print(
        f"Exported {OUT_PATH.name}: {len(buildings)} buildings, {len(roads)} roads, "
        f"{len(walks)} walks, {len(crossings)} crossings, {len(junctions)} traffic-light junctions, "
        f"{len(fountains)} fountains -> {OUT_PATH.stat().st_size // 1024} KB"
    )


if __name__ == "__main__":
    main()
