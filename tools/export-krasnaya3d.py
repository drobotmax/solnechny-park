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
RX, RZ = 460.0, 860.0

GALEREYA_ID = 40794592
UNIVERMAG_ID = 26941657

# Real OSM-verified storefronts along Krasnaya St (from city_krasnaya_north.py)
RAW_STOREFRONTS = (
    (40794592, -6260.0, -3504.3, "СЧАСТЛИВЫЙ ВЗГЛЯД", "ОПТИКА", (38, 76, 112)),
    (40794592, -6246.3, -3541.7, "NIKE", "СПОРТ", (42, 42, 40)),
    (30988071, -6136.6, -3600.6, "ЛАЗЕР КЛИНИК", "КОСМЕТОЛОГИЯ", (152, 52, 88)),
    (203838327, -6121.0, -3644.0, "ОЧКАРИК", "ОПТИКА", (34, 78, 114)),
    (100277426, -6108.8, -3673.4, "МТС", "САЛОН СВЯЗИ", (194, 32, 36)),
    (78684875, -6166.6, -3677.6, "ВКУСНО И ТОЧКА", "РЕСТОРАН", (206, 94, 28)),
    (30988047, -6182.9, -3745.2, "КУБАНЬ КРЕДИТ", "БАНК", (34, 114, 66)),
    (39656316, -6121.2, -3839.5, "ПТИЧКА-НЕВЕЛИЧКА", "РЕСТОРАН", (74, 48, 42)),
    (26940422, -6048.3, -3926.6, "ЛЕДИ МАРМЕЛАД", "КОНДИТЕРСКАЯ", (148, 82, 96)),
    (31017870, -6098.6, -4079.1, "CHOP CHOP", "БАРБЕРШОП", (42, 42, 40)),
    (31017872, -6082.0, -4161.5, "СОВКОМБАНК", "ОТДЕЛЕНИЕ", (30, 74, 148)),
    (239164939, -6030.0, -4216.0, "БУМБАРАШ", "РЕСТОРАН", (82, 46, 36)),
    (39631807, -5967.9, -4241.4, "АПТЕЧНЫЙ СКЛАД", "АПТЕКА", (34, 122, 82)),
    (39631807, -5941.1, -4262.0, "SOKOLOV", "ЮВЕЛИРНЫЙ", (144, 36, 48)),
    (82487497, -5952.6, -4299.1, "СБЕРБАНК", "ОТДЕЛЕНИЕ", (30, 128, 62)),
    (82487465, -5927.9, -4324.5, "ASKONA", "МЕБЕЛЬ", (44, 78, 112)),
    (39631527, -5914.6, -4461.9, "КУБАНОЧКА", "КАФЕ", (66, 86, 62)),
    (26941700, -5952.2, -4691.2, "ПАТРИК & МАРИ", "КУЛИНАРИЯ", (144, 78, 48)),
    (26941657, -5940.0, -4510.0, "УНИВЕРМАГ КРАСНОДАР", "КРАСНАЯ, 157", (46, 68, 108)),
    (40794592, -6225.0, -3525.0, "ГАЛЕРЕЯ КРАСНОДАР", "ТОРГОВЫЙ ЦЕНТР", (36, 72, 118)),
)

# Krasnaya Street centerline in local coords (for snapping storefronts to street-facing walls)
AX_COS, AX_SIN = math.cos(0.23), math.sin(0.23)


def dist_to_krasnaya(x, z):
    # Axis line passes through (0, 0) with direction (-sin(0.23), cos(0.23))
    return abs(x * AX_COS + z * AX_SIN)


def point_in_poly(x, z, poly):
    inside = False
    n = len(poly)
    for i in range(n):
        x1, z1 = poly[i]
        x2, z2 = poly[(i + 1) % n]
        if ((z1 > z) != (z2 > z)) and (x < (x2 - x1) * (z - z1) / (z2 - z1 + 1e-12) + x1):
            inside = not inside
    return inside


def snap_storefront_to_wall(pts, px, pz):
    best = None
    best_score = 1e9
    n = len(pts)
    for i in range(n):
        ax, az = pts[i]
        bx, bz = pts[(i + 1) % n]
        dx, dz = bx - ax, bz - az
        length = math.hypot(dx, dz)
        if length < 4.5:
            continue
        tx, tz = dx / length, dz / length
        t = max(2.2, min(length - 2.2, (px - ax) * tx + (pz - az) * tz))
        sx, sz = ax + tx * t, az + tz * t
        d_poi = math.hypot(px - sx, pz - sz)
        if d_poi > 55.0:
            continue
        nx, nz = dz / length, -dx / length
        if point_in_poly(sx + nx * 0.35, sz + nz * 0.35, pts):
            nx, nz = -nx, -nz
        d_out = dist_to_krasnaya(sx + nx * 3.0, sz + nz * 3.0)
        d_cur = dist_to_krasnaya(sx, sz)
        facing_bonus = -18.0 if d_out < d_cur - 0.8 else 14.0
        score = d_poi + facing_bonus
        if score < best_score:
            best_score = score
            best = (round(sx, 2), round(sz, 2), round(nx, 4), round(nz, 4), round(min(7.4, length - 1.0), 2))
    return best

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
    buildings_by_id = {}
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
        osm_id = el.get("id", 0)
        cx_b = sum(p[0] for p in pts) / len(pts)
        cz_b = sum(p[1] for p in pts) / len(pts)
        near_krasnaya = dist_to_krasnaya(cx_b, cz_b) < 72.0
        mat = tags.get("building:material", "")
        year = tags.get("start_date", "")[:4]
        if osm_id in (GALEREYA_ID, UNIVERMAG_ID) or btype in {"commercial", "retail", "office", "mall"}:
            arch = "mall"
        elif near_krasnaya and h <= 13.5:
            arch = "historic"
        elif near_krasnaya and h <= 24.0:
            arch = "stalinist"
        elif mat == "brick" or (year.isdigit() and int(year) < 1970):
            arch = "brick"
        else:
            arch = "panel"
        b_rec = {
            "id": osm_id,
            "pts": pts,
            "h": h,
            "lvl": int(round(lvl or h / 3.25)),
            "kind": btype,
            "arch": arch,
            "near": 1 if near_krasnaya else 0,
            "name": tags.get("name", ""),
        }
        buildings.append(b_rec)
        buildings_by_id[osm_id] = b_rec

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

    # Snap real Krasnaya storefronts to their OSM building walls facing Krasnaya St
    storefronts = []
    for osm_id, wx, wz, title, sub, rgb in RAW_STOREFRONTS:
        b = buildings_by_id.get(osm_id)
        if not b:
            continue
        lx, lz = wx - CX, wz - CZ
        snapped = snap_storefront_to_wall(b["pts"], lx, lz)
        if not snapped:
            continue
        sx, sz, nx, nz, w = snapped
        storefronts.append({
            "x": sx, "z": sz, "nx": nx, "nz": nz, "w": w,
            "name": title, "sub": sub, "rgb": list(rgb),
        })

    # Also add curated Krasnaya street-front shopfronts on nearby buildings along Alexandrovsky Blvd
    # that don't yet have a mapped storefront, using real Krasnaya brands/venues
    payload = {
        "center": [CX, CZ],
        "arch": [0.0, 0.0, 0.23],
        "fountains": fountains,
        "stops": stops,
        "junctions": junctions,
        "storefronts": storefronts,
        "buildings": buildings,
        "roads": roads,
        "walks": walks,
        "crossings": crossings,
        "parks": parks,
    }
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    print(
        f"Exported {OUT_PATH.name}: {len(buildings)} buildings, {len(storefronts)} storefronts, "
        f"{len(roads)} roads, {len(walks)} walks, {len(crossings)} crossings, "
        f"{len(junctions)} junctions, {len(fountains)} fountains -> {OUT_PATH.stat().st_size // 1024} KB"
    )


if __name__ == "__main__":
    main()
