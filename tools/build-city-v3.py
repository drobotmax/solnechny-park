#!/usr/bin/env python3
"""
Build lightweight semantic 3D city tiles (CityTile v3, 256x256m .json.gz) for Krasnodar.

Inputs (all local in repo):
  - park/park.json (projection origin + park bounds)
  - park/city/manifest.json + elevation-*.bin.gz (real Krasnodar GEDTM30 elevation)
  - tools/local/city-osm/local-osm-{buildings,roads,context}.json
  - tools/local/city-osm/*pois*.json (all real OSM shops, cafes, banks, pharmacies, salons)

Outputs (park/city-v3/):
  - manifest.json (grid, tile index, corridor/full stats, district bounds)
  - lod2-skyline.json.gz (city-wide >=4-floor silhouette boxes for 2.5km horizon in 1 draw call)
  - tiles/t_{ix}_{iz}.json.gz (compact vector buildings w/ 8 Krasnodar arch styles,
    wall-snapped real storefronts/signs, roads/alleys/sidewalks, context parks/water/parking,
    streetlights, crossings, and tree positions)
"""

import argparse
import gzip
import json
import math
import re
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from shapely import make_valid
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import polygonize, unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent
OSM_DIR = ROOT / "tools/local/city-osm"
PARK_JSON = ROOT / "park/park.json"
CITY_MANIFEST = ROOT / "park/city/manifest.json"
OUT_DIR = ROOT / "park/city-v3"

TILE_SIZE = 256
PARK_CUT = (-148.0, -386.0)

# Vertical-slice corridor waypoints in park coords:
# Solnechny -> Stavropolskaya -> KubSU -> Krasnodar-1 -> Krasnaya -> Teatralnaya -> Arch -> Severnaya -> Chistyakovskaya -> Galitsky
CORRIDOR_SEGMENTS = [
    ((0.0, -415.0), (-476.5, -549.8), 620.0),       # Solnechny -> Kubanskaya / Stavropolskaya
    ((-476.5, -549.8), (-1841.3, -1320.9), 680.0),  # Stavropolskaya -> Bulgaria -> KubSU
    ((-1841.3, -1320.9), (-5154.7, -1283.4), 560.0),# Stavropolskaya -> Vishnyakovsky -> Krasnodar-1
    ((-5154.7, -1283.4), (-6518.0, -1832.0), 640.0),# Krasnodar-1 -> Krasnaya South
    ((-6518.0, -1832.0), (-6002.0, -4286.0), 760.0),# Krasnaya -> Teatralnaya -> Triumphal Arch
    ((-6002.0, -4286.0), (-5880.0, -4820.0), 540.0),# Krasnaya North -> Avrora edge
    ((-6275.0, -3120.0), (-4420.0, -3238.0), 580.0),# Teatralnaya -> Severnaya bridges
    ((-4420.0, -3238.0), (-1826.0, -3978.0), 660.0),# Severnaya -> Park Galitskogo
    ((-4118.0, -4648.0), (-1826.0, -3978.0), 520.0),# Chistyakovskaya -> Galitsky
    ((-1826.0, -3978.0), (-1092.0, -4280.0), 620.0),# Galitsky -> Japanese Garden -> Cloud Park
    ((-1841.3, -1320.9), (-1826.0, -3978.0), 480.0),# Eastern link: KubSU / Selezneva -> Galitsky
]

# Road class codes: 0=primary/trunk, 1=secondary, 2=tertiary, 3=residential, 4=service, 5=footway, 6=pedestrian, 7=steps
ROAD_CLASS = {
    "motorway": (0, 14.0, 4),
    "trunk": (0, 13.0, 4),
    "primary": (0, 11.5, 4),
    "secondary": (1, 9.5, 2),
    "tertiary": (2, 7.5, 2),
    "unclassified": (3, 6.0, 2),
    "residential": (3, 5.8, 2),
    "living_street": (3, 4.8, 1),
    "service": (4, 3.8, 1),
    "road": (3, 5.5, 1),
    "pedestrian": (6, 7.0, 0),
    "footway": (5, 2.4, 0),
    "path": (5, 1.8, 0),
    "cycleway": (5, 2.5, 0),
    "track": (4, 3.2, 0),
    "steps": (7, 2.2, 0),
}

# Brand recognition table: (regex, category_code, display_sub, rgb)
BRAND_RULES = [
    (r"магнит\s*космет", "brand_magnit_c", "КОСМЕТИКА", (166, 36, 98)),
    (r"магнит", "brand_magnit", "ПРОДУКТЫ", (184, 30, 42)),
    (r"пят[её]рочк", "brand_pyaterochka", "ПРОДУКТЫ", (188, 36, 34)),
    (r"табрис", "brand_tabris", "СУПЕРМАРКЕТ", (30, 96, 68)),
    (r"перекр[её]сток", "brand_perekrestok", "СУПЕРМАРКЕТ", (34, 118, 62)),
    (r"агрокомплекс", "brand_agro", "ПРОДУКТЫ", (68, 122, 52)),
    (r"красное\s*[&и]\s*белое|к&б", "brand_kb", "МАГАЗИН", (168, 32, 36)),
    (r"сбербанк|сбер\b", "brand_sber", "БАНК", (28, 128, 60)),
    (r"\bвтб\b", "brand_vtb", "БАНК", (24, 68, 152)),
    (r"альфа-?банк", "brand_alfa", "БАНК", (186, 32, 38)),
    (r"совкомбанк", "brand_bank", "БАНК", (32, 74, 148)),
    (r"кубань\s*кредит", "brand_bank", "БАНК", (34, 114, 66)),
    (r"wildberries|вайлдберриз|\bwb\b", "brand_wb", "ПУНКТ ВЫДАЧИ", (134, 44, 148)),
    (r"\bozon\b|озон", "brand_ozon", "ПУНКТ ВЫДАЧИ", (24, 88, 198)),
    (r"яндекс\s*маркет", "brand_ym", "ПУНКТ ВЫДАЧИ", (210, 162, 24)),
    (r"\bсдэк\b|cdek", "brand_cdek", "ДОСТАВКА", (32, 134, 64)),
    (r"вкусно\s*[-–—]?\s*и\s*точка", "brand_vkusno", "РЕСТОРАН", (196, 86, 26)),
    (r"додо|dodo", "brand_dodo", "ПИЦЦЕРИЯ", (212, 94, 26)),
    (r"жар-?пицц", "brand_fastfood", "ПИЦЦЕРИЯ", (188, 56, 30)),
    (r"rostic|kfc|бургер\s*кинг", "brand_fastfood", "ФАСТФУД", (178, 38, 36)),
    (r"\bмтс\b", "brand_mts", "САЛОН СВЯЗИ", (194, 32, 36)),
    (r"билайн|beeline", "brand_beeline", "САЛОН СВЯЗИ", (42, 40, 34)),
    (r"мегафон", "brand_megafon", "САЛОН СВЯЗИ", (24, 134, 78)),
    (r"tele2|теле2|\bt2\b", "brand_tele2", "САЛОН СВЯЗИ", (34, 38, 46)),
    (r"апрель|аптечн|вита|ригла|планета\s*здоров|фарм", "pharmacy", "АПТЕКА", (28, 122, 78)),
    (r"sokolov|585|санлайт|sunlight|ювелир", "jewelry", "ЮВЕЛИРНЫЙ", (148, 36, 52)),
    (r"патрик\s*[&и]\s*мари|хлебн|булочн|пекарн|кондитер", "bakery", "ПЕКАРНЯ", (148, 80, 48)),
    (r"кофе|coffee|surf|stars|эспрессо|латте", "coffee", "КОФЕЙНЯ", (68, 48, 38)),
    (r"chop|барбер|barber|бритв", "barber", "БАРБЕРШОП", (44, 44, 42)),
    (r"оптик|очкарик|линз|взгляд", "optics", "ОПТИКА", (38, 78, 116)),
    (r"цвет|флор|букет|роза", "flowers", "ЦВЕТЫ", (156, 56, 86)),
    (r"fix\s*price|фикс\s*прайс", "shop", "МАГАЗИН", (34, 122, 86)),
    (r"\bdns\b|днс|м\.видео|эльдорадо", "tech", "ЭЛЕКТРОНИКА", (204, 102, 26)),
    (r"спортмастер|nike|adidas", "sport", "СПОРТ", (38, 68, 122)),
    (r"стоматолог|клиник|мед|лаборатор|инвитро|гемотест", "clinic", "КЛИНИКА", (44, 108, 124)),
]

# Fallback category mapping from OSM tags
TAG_CAT_RULES = {
    ("amenity", "pharmacy"): ("pharmacy", "АПТЕКА", (28, 122, 78)),
    ("amenity", "cafe"): ("cafe", "КАФЕ", (78, 56, 44)),
    ("amenity", "restaurant"): ("restaurant", "РЕСТОРАН", (92, 46, 38)),
    ("amenity", "fast_food"): ("fastfood", "БИСТРО", (166, 68, 32)),
    ("amenity", "bar"): ("bar", "БАР", (66, 38, 52)),
    ("amenity", "pub"): ("bar", "ПАБ", (62, 42, 34)),
    ("amenity", "bank"): ("bank", "БАНК", (36, 72, 124)),
    ("amenity", "clinic"): ("clinic", "КЛИНИКА", (44, 108, 124)),
    ("amenity", "dentist"): ("clinic", "СТОМАТОЛОГИЯ", (44, 108, 124)),
    ("amenity", "cinema"): ("cinema", "КИНОТЕАТР", (34, 48, 72)),
    ("amenity", "theatre"): ("theatre", "ТЕАТР", (58, 42, 68)),
    ("shop", "supermarket"): ("grocery", "СУПЕРМАРКЕТ", (42, 102, 74)),
    ("shop", "convenience"): ("grocery", "ПРОДУКТЫ", (52, 98, 72)),
    ("shop", "bakery"): ("bakery", "ПЕКАРНЯ", (148, 80, 48)),
    ("shop", "confectionery"): ("bakery", "КОНДИТЕРСКАЯ", (152, 76, 94)),
    ("shop", "coffee"): ("coffee", "КОФЕЙНЯ", (68, 48, 38)),
    ("shop", "clothes"): ("clothes", "ОДЕЖДА", (58, 62, 82)),
    ("shop", "shoes"): ("clothes", "ОБУВЬ", (72, 58, 50)),
    ("shop", "beauty"): ("beauty", "САЛОН КРАСОТЫ", (146, 56, 92)),
    ("shop", "hairdresser"): ("beauty", "ПАРИКМАХЕРСКАЯ", (128, 54, 82)),
    ("shop", "florist"): ("flowers", "ЦВЕТЫ", (156, 56, 86)),
    ("shop", "optician"): ("optics", "ОПТИКА", (38, 78, 116)),
    ("shop", "jewelry"): ("jewelry", "ЮВЕЛИРНЫЙ", (148, 36, 52)),
    ("shop", "electronics"): ("tech", "ЭЛЕКТРОНИКА", (44, 62, 88)),
    ("shop", "mobile_phone"): ("tech", "СВЯЗЬ", (44, 68, 104)),
    ("shop", "books"): ("shop", "КНИГИ", (48, 82, 92)),
    ("shop", "alcohol"): ("liquor", "НАПИТКИ", (58, 40, 42)),
    ("shop", "pet"): ("shop", "ЗООМАГАЗИН", (54, 104, 66)),
    ("shop", "furniture"): ("shop", "МЕБЕЛЬ", (62, 78, 104)),
    ("shop", "hardware"): ("shop", "ХОЗТОВАРЫ", (72, 76, 84)),
    ("shop", "car_parts"): ("auto", "АВТОЗАПЧАСТИ", (52, 60, 74)),
    ("shop", "bicycle"): ("sport", "ВЕЛОМАГАЗИН", (42, 88, 96)),
    ("shop", "mall"): ("mall", "ТОРГОВЫЙ ЦЕНТР", (38, 74, 118)),
    ("shop", "department_store"): ("mall", "УНИВЕРМАГ", (44, 68, 108)),
    ("tourism", "hotel"): ("hotel", "ОТЕЛЬ", (46, 60, 88)),
    ("office", "company"): ("office", "ОФИС", (48, 62, 82)),
}

SKIP_BUILDINGS = {"no", "construction", "proposed", "razed", "demolished", "disused", "ruins"}

# Hero sculptural PBR landmarks rendered by krasnaya3d/landmarks.js (skip generic OSM extrusion to avoid overlap)
HERO_LANDMARK_IDS = {
    6390568,     # FC Krasnodar Stadium
    30988064,    # Drama Theatre (Teatralnaya Sq)
    99668099,    # St. Catherine Cathedral
    44677834,    # KubSU Main Hall
    41063526,    # Bulgaria Cinema
    32000816,    # Krasnodar-1 Train Station
    1183448656,  # Japanese Garden: Ryotei
    1183448661,  # Japanese Garden: Kissaten
    1168004511,  # Japanese Garden: Tea House
    1183448646,  # Japanese Garden: Noh Theatre
    1183448645,  # Japanese Garden: Kominka
}


def parse_num(val):
    if val is None:
        return 0.0
    m = re.search(r"[\d]+(?:[.,]\d+)?", str(val))
    return float(m.group(0).replace(",", ".")) if m else 0.0


def load_elevation():
    m = json.loads(CITY_MANIFEST.read_text())
    el = m["elevation"]
    raw = gzip.decompress((CITY_MANIFEST.parent / el["src"]).read_bytes())
    grid = np.frombuffer(raw, dtype="<i2").reshape(el["rows"], el["cols"])
    ox, oz = m["origin"]
    sz = m["size"]
    l, t, r, b = m["limits"]
    min_x, min_z = ox + l * sz, oz + t * sz
    step = el["step"]
    cols, rows = el["cols"], el["rows"]

    def height_at(px, pz):
        col = (px - min_x) / step
        row = (pz - min_z) / step
        i = max(0, min(cols - 2, int(math.floor(col))))
        j = max(0, min(rows - 2, int(math.floor(row))))
        u = max(0.0, min(1.0, col - i))
        v = max(0.0, min(1.0, row - j))
        a = int(grid[j, i])
        b_v = int(grid[j, i + 1])
        c = int(grid[j + 1, i])
        d = int(grid[j + 1, i + 1])
        val = (a + u * (b_v - a) + v * (c - a)) if (u + v <= 1.0) else (d + (1 - u) * (c - d) + (1 - v) * (b_v - d))
        return round(val / 100.0, 2)

    bounds = (min_x, min_z, ox + r * sz, oz + b * sz)
    return height_at, bounds, m


def is_in_corridor(cx, cz):
    for (ax, az), (bx, bz), rad in CORRIDOR_SEGMENTS:
        dx, dz = bx - ax, bz - az
        len_sq = dx * dx + dz * dz
        t = max(0.0, min(1.0, ((cx - ax) * dx + (cz - az) * dz) / max(1.0, len_sq)))
        px, pz = ax + t * dx, az + t * dz
        if math.hypot(cx - px, cz - pz) <= rad:
            return True
    return False


def classify_building(tags, area, levels, height, cx, cz):
    """Classify a Krasnodar building into 1 of 8 architectural styles + roof type."""
    btype = tags.get("building", "yes")
    mat = tags.get("building:material", "").lower()
    roof_shape = tags.get("roof:shape", "").lower()

    # Distance to Historic Center / Krasnaya St core (-6450..-5800, -4700..-1600)
    in_historic_core = (-7000 <= cx <= -5200) and (-4900 <= cz <= -1400)
    near_krasnaya = abs((cx + 6002) * math.cos(0.23) + (cz + 4286) * math.sin(0.23)) < 380

    # 1. Utility / garages / industrial / sheds
    if btype in {"garages", "garage", "industrial", "warehouse", "service", "shed", "roof", "kiosk", "greenhouse", "transformer_tower"}:
        return "utility", 0

    # 2. Malls, large offices, commercial glass buildings
    if btype in {"retail", "commercial", "office", "supermarket", "mall", "hotel"} or (
        btype == "public" and area > 900
    ) or (tags.get("shop") in {"mall", "department_store", "supermarket"}):
        if height <= 8.0 and area < 280 and in_historic_core:
            return "historic", 1
        return "mall", 0

    # 3. Private Kuban houses (huge signature part of Krasnodar!)
    is_private = (
        btype in {"house", "detached", "bungalow", "semidetached_house", "terrace", "cabin"}
        or (btype == "yes" and area < 230 and (levels <= 2 or (levels == 0 and height <= 7.0)))
    )
    if is_private:
        if in_historic_core and (mat == "brick" or area > 130):
            return "historic", 1
        return "private", 1

    # 4. Modern Krasnodar high-rises (13+ floors or >38m)
    if levels >= 13 or height >= 38.0:
        return "modern", 0

    # 5. Soviet 7-12 floor panel apartments
    if levels >= 7 or height >= 22.0:
        return "panel", 0

    # 6. Historic center 1-4 floor merchant brick & Stalinist buildings
    if in_historic_core:
        if near_krasnaya and (levels >= 3 or height >= 11.0):
            return "stalinist", 0
        if levels <= 3 and height <= 13.0:
            return "historic", 1 if roof_shape != "flat" else 0
        return "stalinist", 0

    # 7. Civic / university / theatre / school / hospital
    if btype in {"university", "school", "kindergarten", "hospital", "civic", "administrative", "train_station", "stadium"}:
        return "stalinist", 0

    # 8. Mid-rise 3-6 floor brick/block Khrushchevki (CMR / Stavropolskaya / Severnaya)
    if levels >= 3 or height >= 10.0 or btype in {"apartments", "residential", "dormitory"}:
        if mat == "brick" or levels <= 5:
            return "khrushchev", 0
        return "panel", 0

    # Remaining medium-area low buildings
    if area < 340:
        return "private", 1
    return "khrushchev", 0


def classify_poi(tags):
    name = (tags.get("name") or tags.get("brand") or "").strip()
    if not name or len(name) < 2:
        return None
    low = name.lower()
    for pattern, cat, sub, rgb in BRAND_RULES:
        if re.search(pattern, low):
            return name.upper()[:26], sub, cat, list(rgb)

    for (k, v), (cat, sub, rgb) in TAG_CAT_RULES.items():
        if tags.get(k) == v:
            return name.upper()[:26], sub, cat, list(rgb)

    if "shop" in tags:
        return name.upper()[:26], "МАГАЗИН", "shop", [52, 74, 102]
    if tags.get("amenity") in {"cafe", "restaurant", "fast_food", "food_court", "ice_cream"}:
        return name.upper()[:26], "КАФЕ", "cafe", [84, 58, 44]
    if "office" in tags:
        return name.upper()[:26], "ОФИС", "office", [48, 66, 90]
    return None


def extract_polygon(el, proj):
    if el["type"] == "way":
        raw = el.get("geometry", [])
        if len(raw) < 4:
            return None
        pts = [proj(p["lon"], p["lat"]) for p in raw if p]
        if len(pts) < 4:
            return None
        if pts[0] != pts[-1]:
            pts.append(pts[0])
        poly = Polygon(pts)
        return poly if poly.is_valid else make_valid(poly)
    if el["type"] == "relation" and el.get("tags", {}).get("type") == "multipolygon":
        outers = []
        for mem in el.get("members", []):
            if mem.get("type") == "way" and (mem.get("role") in ("", "outer")):
                raw = mem.get("geometry", [])
                if len(raw) >= 2:
                    outers.append(LineString([proj(p["lon"], p["lat"]) for p in raw if p]))
        if not outers:
            return None
        polys = [p if p.is_valid else make_valid(p) for p in polygonize(outers)]
        if not polys:
            return None
        return max(polys, key=lambda p: p.area)
    return None


def snap_poi_to_building(px, pz, bld_idx, bld_geoms, bld_meta, road_idx, road_geoms):
    """Snap a POI point onto the street-facing wall of the nearest valid building."""
    pt = Point(px, pz)
    candidates = list(bld_idx.query(pt.buffer(34.0)))
    if not candidates:
        return None

    # Find nearest road segment to determine which wall faces the street
    near_roads = list(road_idx.query(pt.buffer(70.0)))
    road_union = unary_union([road_geoms[i] for i in near_roads]) if near_roads else None

    best = None
    best_score = 1e9
    for idx in candidates:
        meta = bld_meta[idx]
        if meta["style"] == "utility":
            continue
        ring = meta["ring"]
        n = len(ring)
        for i in range(n):
            ax, az = ring[i]
            bx, bz = ring[(i + 1) % n]
            dx, dz = bx - ax, bz - az
            edge_len = math.hypot(dx, dz)
            if edge_len < 3.6:
                continue
            tx, tz = dx / edge_len, dz / edge_len
            t = max(1.6, min(edge_len - 1.6, (px - ax) * tx + (pz - az) * tz))
            sx, sz = ax + tx * t, az + tz * t
            d_poi = math.hypot(px - sx, pz - sz)
            if d_poi > 38.0:
                continue
            # Outward normal for CCW ring
            nx, nz = dz / edge_len, -dx / edge_len
            # Verify normal points outward from polygon
            if bld_geoms[idx].contains(Point(sx + nx * 0.3, sz + nz * 0.3)):
                nx, nz = -nx, -nz

            street_bonus = 0.0
            if road_union is not None:
                d_wall = road_union.distance(Point(sx, sz))
                d_out = road_union.distance(Point(sx + nx * 3.0, sz + nz * 3.0))
                if d_out < d_wall - 0.4:
                    street_bonus = -14.0
                else:
                    street_bonus = 10.0
                street_bonus += min(25.0, d_wall * 0.25)

            score = d_poi + street_bonus
            if score < best_score:
                best_score = score
                w = round(max(3.2, min(7.4, edge_len - 0.8)), 2)
                best = (idx, sx, sz, nx, nz, w)
    return best


def main():
    parser = argparse.ArgumentParser(description="Build CityTile v3 (256x256m semantic 3D tiles)")
    parser.add_argument("--scope", choices=["corridor", "full"], default="corridor",
                        help="corridor = vertical slice (Solnechny->Stavropolskaya->Krasnaya->Galitsky); full = all 54 km2")
    parser.add_argument("--out", type=Path, default=OUT_DIR)
    args = parser.parse_args()

    t0 = time.time()
    park = json.loads(PARK_JSON.read_text())
    lat0, lon0 = park["origin"]
    kx = 111320.0 * math.cos(math.radians(lat0))
    kz = 110540.0

    def proj(lon, lat):
        return (lon - lon0) * kx, (lat0 - lat) * kz

    park_rect = box(park["x0"], park["z0"], park["x0"] + park["w"] * park["mpp"], park["z0"] + park["h"] * park["mpp"])
    park_bounds = park_rect.difference(box(park["x0"], park["z0"], *PARK_CUT))

    height_at, world_bounds, old_manifest = load_elevation()
    min_x, min_z, max_x, max_z = world_bounds
    print(f"[1/6] Loaded elevation & park bounds in {time.time() - t0:.1f}s (world {min_x}..{max_x}, {min_z}..{max_z})")

    # Build active tile list
    ix_min = int(math.floor(min_x / TILE_SIZE))
    ix_max = int(math.ceil(max_x / TILE_SIZE)) - 1
    iz_min = int(math.floor(min_z / TILE_SIZE))
    iz_max = int(math.ceil(max_z / TILE_SIZE)) - 1

    # Restrict to tiles covered by existing 54 km2 city manifest
    old_ox, old_oz = old_manifest["origin"]
    old_sz = old_manifest["size"]
    old_coverage = unary_union([
        box(old_ox + t["ix"] * old_sz, old_oz + t["iz"] * old_sz,
            old_ox + (t["ix"] + 1) * old_sz, old_oz + (t["iz"] + 1) * old_sz)
        for t in old_manifest["tiles"]
    ] + [
        # West Expansion: Turgenevsky Bridge + YuMR (Prospekt Chekistov, Christmas Cathedral & Embankment)
        box(-11008, -3584, -7168, -1280),
        # East Expansion: SBS Megamall + TRK Galaktika + Uralskaya + Karasun Lakes + KMR
        box(512, -3584, 2816, -1280),
        # North Expansion: FMR (Festivalny, Atarbekova, Turgeneva North, Dzerzhinskogo)
        box(-8192, -7424, -4864, -4864),
        # South-East Expansion: GMR (Gidrostroy, Blagoeva, Avtolyubiteley, Pashkovsky)
        box(512, -1280, 2816, 1280),
        # North-East Expansion: Panorama / Gubernsky / Vostochno-Kruglikovskaya North
        box(-2816, -7424, 512, -4864),
        # Far-North Expansion: TRK Krasnaya Ploshchad / Enka / Dzerzhinskogo North
        box(-6912, -10496, -4352, -7424),
        # Contiguous City Gaps: ZIP/Moskovskaya/KKB + Botanical Garden/KubGAU + Park Pobedy (Zaton)
        box(-4864, -7424, -2816, -4864),
        box(-11008, -4864, -7168, -3584),
        box(-8960, -1280, -7168, 256),
        # Legendary Outer Landmarks: OZ Mall East + Basket Hall North + Nemetskaya Derevnya NW
        box(2816, -2560, 6144, 768),
        box(-6912, -12544, -3840, -10496),
        box(-12032, -8192, -8192, -4864),
        # Mega Expansion: Krasnodar International Airport (Pashkovsky KRR, 3 km Runway!) + MEGA Adygeya & Yablonovsky
        box(6144, -4608, 12032, -512),
        box(2816, -3584, 6144, -2560),
        box(-11008, -1280, -5120, 2816),
        # 110K+ Buildings Contiguous Expansion: Rossiyskaya/Muzykalny NE + KMR North + Krasnodar Reservoir (Kuban Sea)
        box(-4864, -10496, 512, -7424),
        box(512, -4864, 6144, -3584),
        box(2816, 768, 7168, 2816),
        # 130K+ Buildings Outer Ring: NE Ring (Plodorodny/Novoznamensky) + Western Bypass (ZhK Samolet / Slavyansky West)
        box(512, -10496, 4864, -4864),
        box(-14848, -8192, -11008, -1280),
        # 530 km2 Greater Krasnodar Frontier: Rostov Hwy North + Elizavetinskaya West + South Kozet/Kuban
        box(-3840, -14848, 4864, -10496),
        box(-17920, -5632, -14848, -1280),
        box(-5120, 768, 2816, 2816),
        # 600 km2 Complete Outer Ring (150K+ Real OSM Buildings): Berezovy/Eyskoye Hwy NW + Znamensky/M4 NE
        box(-8192, -14848, -3840, -10496),
        box(4864, -9216, 10240, -4608),
        # 650 km2 Full Krasnodar Agglomeration: Enem South + Hutor Lenina/Kuban Sea SE + Loris/Industrialny NE
        box(-11008, 2816, -5120, 6144),
        box(6144, -512, 12032, 2816),
        box(4864, -14848, 10240, -9216),
        # 720 km2 Full Agglomeration Ring: Kolosisty NW + Hutor Lenina East (past KRR!)
        box(-14848, -14848, -8192, -8192),
        box(12032, -4608, 16384, 768),
        # 945 km2 Greater Krasnodar Region: Yuzhny/Novotitarovskaya North + Starokorsunskaya Far East!
        box(-8192, -18432, 4864, -14848),
        box(16384, -4608, 20480, 768),
        # 1,250+ km2 Megapolis (200K+ Real OSM Buildings): Novotitarovskaya N, Afipsky SW, Dinskaya NE, Takhtamukay S!
        box(-8192, -22016, 2048, -18432),
        box(-16384, 1536, -10240, 6144),
        box(4864, -22016, 16384, -11264),
        box(10240, -24576, 20480, -21504),
        box(-10240, 2816, -2048, 8192),
        # 1,475 km2 Mega-Region (225K+ Real OSM Buildings): st. Maryanskaya Far West + North Corridor + Tlyustenkhabl SE + East Corridor!
        box(-24576, -6144, -17920, 0),
        box(2048, -24576, 10240, -18432),
        box(-2048, 2816, 6144, 8192),
        box(10240, -11264, 20480, -4608),
        # 1,850+ km2 Krasnodar Krai Metro (250K+ Real OSM Buildings): Severskaya SW, Vasiurinskaya Far East, Plastunovskaya NE!
        box(-24576, 0, -16384, 8192),
        box(20480, -6144, 28672, 768),
        box(16384, -24576, 24576, -16384),
        # Solid NW Quadrant Fill: Kopanskoy, Novovelichkovskaya & Novomyshastovskaya!
        box(-17920, -24576, -8192, -14848),
        box(-24576, -14848, -17920, -6144),
        # 2,050+ km2 Krasnodar Krai Metro (255K+ Real OSM Buildings): Staromyshastovskaya N + Plastunovskaya Center + Voronezhskaya E!
        box(-8192, -28672, 4864, -22016),
        box(4864, -28672, 16384, -24576),
        box(20480, -16384, 28672, -6144),
        # 2,550 km2 Krasnodar Krai Mega-Corridor: Severskaya Town SW, Ust-Labinsk West, Plastunovskaya East!
        box(-32768, 0, -24576, 8192),
        box(28672, -14336, 36864, -4608),
        box(36864, -14336, 45056, -4608),
        box(16384, -28672, 28672, -21504),
        # 3,665 km2 Krasnodar Krai & Adygea: Adygeysk, M-4 Don South Corridor, Shendzhiy & Enem South!
        box(-16384, 6656, 18432, 18432),
        box(6144, 2816, 18432, 8192),
        # 4,930 km2 Krasnodar Krai Mega-World (100 km E-W, 315K+ OSM Buildings): Ilsky SW + R-251 Corridor + Full Ust-Labinsk Center!
        box(-45056, 2048, -29696, 20480),
        box(28672, -23552, 43008, -13824),
        box(41984, -28672, 55296, -13824),
        # 7,400 km2 Krasnodar Krai -> Caucasus Foothills: M-4 Don South, st. Saratovskaya & Goryachy Klyuch!
        box(-2048, 16384, 18432, 45056),
        # 10,070 km2 (100x100 km!) Krasnodar Krai North: st. Medvedovskaya & Korenovsk (M-4 Don North)!
        box(-14848, -55296, 14336, -28160),
        box(14336, -55296, 38912, -28160),
        # 15,570 km2 (131x119 km!) Mega-Krai: Abinsk & Kholmskaya (A-146 West) + Timashevsk (Far North)!
        box(-75776, 8192, -44544, 24064),
        box(-18432, -73728, 4096, -54784),
        # 19,340 km2 (163x119 km! 500,000+ Real OSM Buildings!) BLACK SEA EDITION: Krymsk, Slavyansk-na-Kubani, A-289 & Hero-City Novorossiysk!
        box(-91648, 0, -73728, 18432),
        box(-107520, 12288, -86016, 39424),
        box(-81920, -35840, -51200, -10240),
        box(-53248, -30720, -24576, -9216),
        # 20,840 km2 BLACK SEA RIVIERA: Kabardinka, Gelendzhik Bay & Divnomorskoye (M-4 Coastal Serpentine!)
        box(-93184, 34816, -68096, 54272),
        # 25,230 km2 BLACK SEA GOLDEN TRIANGLE (197x128 km! 600,000+ Real OSM Buildings!): Anapa Resort, Vityazevo & A-290!
        box(-141824, -1024, -104448, 21504),
    ])
    min_x = min(min_x, -141824)
    max_x = max(max_x, 55296)
    min_z = min(min_z, -73728)
    max_z = max(max_z, 54272)
    ix_min = int(math.floor(min_x / TILE_SIZE))
    ix_max = int(math.ceil(max_x / TILE_SIZE)) - 1
    iz_min = int(math.floor(min_z / TILE_SIZE))
    iz_max = int(math.ceil(max_z / TILE_SIZE)) - 1

    active_tiles = []
    for iz in range(iz_min, iz_max + 1):
        for ix in range(ix_min, ix_max + 1):
            x0, z0 = ix * TILE_SIZE, iz * TILE_SIZE
            cx, cz = x0 + TILE_SIZE * 0.5, z0 + TILE_SIZE * 0.5
            tile_box = box(x0, z0, x0 + TILE_SIZE, z0 + TILE_SIZE)
            if not old_coverage.intersects(tile_box):
                continue
            if park_bounds.contains(tile_box):
                continue
            if args.scope == "corridor" and not is_in_corridor(cx, cz):
                continue
            active_tiles.append((ix, iz))

    active_set = set(active_tiles)
    print(f"[2/6] Scope={args.scope}: {len(active_tiles)} active 256x256m tiles (~{len(active_tiles) * 0.0655:.1f} km^2)")

    # Parse roads (base + all expansion OSM road files, deduplicated by OSM id)
    roads_data = []
    seen_road_ids = set()
    for rf in [OSM_DIR / "local-osm-roads.json"] + sorted(OSM_DIR.glob("expand-*-roads.json")):
        if not rf.exists():
            continue
        for el in json.loads(rf.read_text()).get("elements", []):
            key = (el.get("type"), el.get("id"))
            if key in seen_road_ids:
                continue
            seen_road_ids.add(key)
            roads_data.append(el)
    road_geoms = []
    road_meta = []
    driving_geoms = []
    junction_counts = Counter()

    for el in roads_data:
        if el.get("type") != "way":
            continue
        tags = el.get("tags", {})
        hw = tags.get("highway", "").removesuffix("_link")
        aw = tags.get("aeroway", "")
        if hw in ROAD_CLASS:
            cls, def_w, def_lanes = ROAD_CLASS[hw]
            max_w = 22.0
        elif aw == "runway":
            cls, def_w, def_lanes = 0, 34.0, 6
            max_w = 42.0
        elif aw == "taxiway":
            cls, def_w, def_lanes = 1, 15.0, 2
            max_w = 24.0
        else:
            continue
        raw = el.get("geometry", [])
        if len(raw) < 2:
            continue
        pts = [proj(p["lon"], p["lat"]) for p in raw if p]
        if len(pts) < 2:
            continue
        line = LineString(pts).simplify(0.35, preserve_topology=False)
        if line.is_empty or line.length < 1.0:
            continue
        w = parse_num(tags.get("width")) or (3.2 * parse_num(tags.get("lanes")) if cls <= 3 and not aw else 0.0) or def_w
        w = round(max(1.6, min(max_w, w)), 1)
        lanes = int(parse_num(tags.get("lanes"))) or def_lanes
        name = (tags.get("name") or ("ВПП Аэропорт Краснодар (KRR)" if aw == "runway" else "Рулёжная дорожка KRR" if aw == "taxiway" else "")).strip()
        road_geoms.append(line)
        road_meta.append({"line": line, "cls": cls, "w": w, "lanes": lanes, "name": name, "is_air": bool(aw)})
        if cls <= 3:
            driving_geoms.append(line)
            for p in list(line.coords):
                key = (round(p[0] / 3.0), round(p[1] / 3.0))
                junction_counts[key] += 1

    road_idx = STRtree(driving_geoms)
    print(f"[3/6] Parsed {len(road_meta)} roads/alleys/sidewalks ({len(driving_geoms)} driving) in {time.time() - t0:.1f}s")

    # Parse buildings (base + all expansion OSM building files, deduplicated by OSM id)
    b_elements = []
    seen_bld_ids = set()
    for bf in [OSM_DIR / "local-osm-buildings.json"] + sorted(OSM_DIR.glob("expand-*-buildings.json")):
        if not bf.exists():
            continue
        for el in json.loads(bf.read_text()).get("elements", []):
            key = (el.get("type"), el.get("id"))
            if key in seen_bld_ids:
                continue
            seen_bld_ids.add(key)
            b_elements.append(el)
    bld_geoms = []
    bld_meta = []
    tile_buildings = defaultdict(list)
    lod2_skyline = []
    style_counts = Counter()

    for el in b_elements:
        if el.get("id") in HERO_LANDMARK_IDS:
            continue
        tags = el.get("tags", {})
        if tags.get("building") in SKIP_BUILDINGS:
            continue
        poly = extract_polygon(el, proj)
        if poly is None or poly.is_empty:
            continue
        if poly.geom_type == "MultiPolygon":
            poly = max(poly.geoms, key=lambda g: g.area)
        if poly.geom_type != "Polygon" or poly.area < 10.0:
            continue

        c = poly.centroid
        cx, cz = c.x, c.y
        if park_bounds.contains(c):
            continue

        levels = parse_num(tags.get("building:levels"))
        h = parse_num(tags.get("height"))
        btype = tags.get("building", "yes")
        if h <= 0:
            if levels > 0:
                floor_h = 3.45 if (levels <= 5 and -7000 <= cx <= -5200) else 3.05
                h = levels * floor_h + 0.6
            elif btype in {"house", "detached", "bungalow"}:
                h = 4.6
            elif btype in {"garages", "garage", "shed"}:
                h = 3.1
            elif btype == "apartments":
                h = 16.5
            elif btype in {"retail", "commercial", "office", "supermarket"}:
                h = 7.8 if poly.area < 500 else 11.5
            else:
                h = 4.5 if poly.area < 210 else 10.5 if poly.area < 750 else 15.5
        h = round(max(2.8, min(88.0, h)), 1)

        style, roof = classify_building(tags, poly.area, levels, h, cx, cz)
        base_y = height_at(cx, cz)

        # Always collect >= 11m buildings across all 54 km2 into global LOD2 skyline
        if h >= 11.0 and poly.area >= 90.0:
            minx, minz, maxx, maxz = poly.bounds
            lod2_skyline.append([
                round(cx, 1), round(base_y, 1), round(cz, 1),
                round(maxx - minx, 1), round(h, 1), round(maxz - minz, 1),
                style[0],
            ])

        ix = int(math.floor(cx / TILE_SIZE))
        iz = int(math.floor(cz / TILE_SIZE))
        if (ix, iz) not in active_set:
            continue

        simp = orient(poly.simplify(0.28, preserve_topology=True), sign=1.0)
        if simp.is_empty or simp.geom_type != "Polygon":
            continue
        ring = list(simp.exterior.coords)[:-1]
        if len(ring) < 3 or len(ring) > 48:
            if len(ring) > 48:
                simp2 = orient(poly.simplify(0.8, preserve_topology=True), sign=1.0)
                ring = list(simp2.exterior.coords)[:-1]
            if len(ring) < 3:
                continue

        idx = len(bld_geoms)
        bld_geoms.append(simp)
        meta = {
            "id": el.get("id", idx),
            "ix": ix, "iz": iz,
            "cx": cx, "cz": cz,
            "y": base_y,
            "h": h,
            "style": style,
            "roof": roof,
            "ring": ring,
            "has_shop": 0,
            "tags": tags,
        }
        bld_meta.append(meta)
        tile_buildings[(ix, iz)].append(idx)
        style_counts[style] += 1

    bld_idx = STRtree(bld_geoms)
    print(f"[4/6] Indexed {len(bld_meta)} buildings in scope + {len(lod2_skyline)} LOD2 skyline blocks in {time.time() - t0:.1f}s")
    print("      Style breakdown:", dict(style_counts.most_common()))

    # Collect & deduplicate ALL real POIs (5 POI files + named buildings + curated manifest placards)
    raw_pois = []
    seen_poi_keys = set()

    def add_poi(px, pz, tags):
        parsed = classify_poi(tags)
        if not parsed:
            return
        name, sub, cat, rgb = parsed
        # Deduplicate same name within 22m
        dedup = (name, round(px / 22.0), round(pz / 22.0))
        if dedup in seen_poi_keys:
            return
        seen_poi_keys.add(dedup)
        raw_pois.append((px, pz, name, sub, cat, rgb))

    for poi_file in sorted(OSM_DIR.glob("*pois*.json")):
        els = json.loads(poi_file.read_text()).get("elements", [])
        for el in els:
            tags = el.get("tags", {})
            if el.get("type") == "node" and "lat" in el and "lon" in el:
                px, pz = proj(el["lon"], el["lat"])
                add_poi(px, pz, tags)
            elif "center" in el:
                px, pz = proj(el["center"]["lon"], el["center"]["lat"])
                add_poi(px, pz, tags)
            elif "bounds" in el:
                b = el["bounds"]
                px, pz = proj((b["minlon"] + b["maxlon"]) * 0.5, (b["minlat"] + b["maxlat"]) * 0.5)
                add_poi(px, pz, tags)

    # Also mine POI-tagged buildings directly from local-osm-buildings.json
    for m in bld_meta:
        tags = m["tags"]
        if tags.get("name") and any(k in tags for k in ("shop", "amenity", "tourism", "office")):
            add_poi(m["cx"], m["cz"], tags)

    # Snap POIs to street-facing building walls
    tile_storefronts = defaultdict(list)
    snapped_count = 0
    occupied_walls = set()

    for px, pz, name, sub, cat, rgb in raw_pois:
        ix = int(math.floor(px / TILE_SIZE))
        iz = int(math.floor(pz / TILE_SIZE))
        if (ix, iz) not in active_set:
            continue
        snap = snap_poi_to_building(px, pz, bld_idx, bld_geoms, bld_meta, road_idx, driving_geoms)
        if not snap:
            continue
        b_i, sx, sz, nx, nz, w = snap
        # Avoid overlapping storefronts on the exact same 4.5m wall slot
        slot = (round(sx / 4.5), round(sz / 4.5))
        if slot in occupied_walls:
            continue
        occupied_walls.add(slot)
        bld_meta[b_i]["has_shop"] = 1
        t_ix = int(math.floor(sx / TILE_SIZE))
        t_iz = int(math.floor(sz / TILE_SIZE))
        if (t_ix, t_iz) not in active_set:
            continue
        tile_storefronts[(t_ix, t_iz)].append({
            "x": sx, "z": sz, "y": height_at(sx, sz),
            "nx": round(nx, 3), "nz": round(nz, 3), "w": w,
            "n": name, "sub": sub, "cat": cat, "rgb": rgb,
        })
        snapped_count += 1

    print(f"[5/6] Snapped {snapped_count} real storefronts/signs to building walls (from {len(raw_pois)} unique POIs) in {time.time() - t0:.1f}s")

    # Parse context features (base + expansion parks, grass, water, parking, Kuban River & Karasun Lakes)
    ctx_elements = []
    seen_ctx_ids = set()
    for cf in [OSM_DIR / "local-osm-context.json"] + sorted(OSM_DIR.glob("expand-*-context.json")):
        if not cf.exists():
            continue
        for el in json.loads(cf.read_text()).get("elements", []):
            key = (el.get("type"), el.get("id"))
            if key in seen_ctx_ids:
                continue
            seen_ctx_ids.add(key)
            ctx_elements.append(el)
    tile_context = defaultdict(list)
    tile_trees = defaultdict(list)

    for el in ctx_elements:
        tags = el.get("tags", {})
        # Tree rows -> sample tree coordinates every 10m
        if tags.get("natural") == "tree_row" and el.get("type") == "way":
            raw = el.get("geometry", [])
            if len(raw) >= 2:
                line = LineString([proj(p["lon"], p["lat"]) for p in raw if p])
                d = 2.0
                while d < line.length:
                    pt = line.interpolate(d)
                    ix, iz = int(math.floor(pt.x / TILE_SIZE)), int(math.floor(pt.y / TILE_SIZE))
                    if (ix, iz) in active_set and not park_bounds.contains(pt):
                        tile_trees[(ix, iz)].append((pt.x, pt.y, height_at(pt.x, pt.y), 1.0))
                    d += 10.5
            continue

        # Determine context kind
        kind = None
        if tags.get("natural") == "water" or tags.get("waterway") == "riverbank":
            kind = "water"
        elif tags.get("leisure") in {"park", "garden"}:
            kind = "park"
        elif tags.get("natural") in {"wood"} or tags.get("landuse") == "forest":
            kind = "wood"
        elif tags.get("landuse") in {"grass", "meadow", "village_green"}:
            kind = "grass"
        elif tags.get("amenity") == "parking":
            kind = "parking"
        elif tags.get("leisure") in {"pitch", "playground"}:
            kind = tags.get("leisure")
        if not kind:
            continue

        poly = extract_polygon(el, proj)
        if poly is None or poly.is_empty:
            continue
        if poly.geom_type == "MultiPolygon":
            polys = list(poly.geoms)
        elif poly.geom_type == "Polygon":
            polys = [poly]
        else:
            continue
        for pg in polys:
            if pg.area < 30.0:
                continue
            bx0, bz0, bx1, bz1 = pg.bounds
            for iz in range(int(math.floor(bz0 / TILE_SIZE)), int(math.floor(bz1 / TILE_SIZE)) + 1):
                for ix in range(int(math.floor(bx0 / TILE_SIZE)), int(math.floor(bx1 / TILE_SIZE)) + 1):
                    if (ix, iz) not in active_set:
                        continue
                    tbox = box(ix * TILE_SIZE, iz * TILE_SIZE, (ix + 1) * TILE_SIZE, (iz + 1) * TILE_SIZE)
                    clipped = pg.intersection(tbox)
                    if clipped.is_empty:
                        continue
                    sub_polys = list(clipped.geoms) if clipped.geom_type == "MultiPolygon" else ([clipped] if clipped.geom_type == "Polygon" else [])
                    for sp in sub_polys:
                        if sp.area < 20.0:
                            continue
                        simp = orient(sp.simplify(0.6, preserve_topology=True), sign=1.0)
                        if simp.geom_type == "Polygon" and not simp.is_empty:
                            ring = list(simp.exterior.coords)[:-1]
                            if len(ring) >= 3:
                                tile_context[(ix, iz)].append((kind, ring))
                                # Scatter park/wood trees deterministically
                                if kind in {"park", "wood"} and sp.area > 300:
                                    step_t = 16.0 if kind == "wood" else 22.0
                                    sx0, sz0, sx1, sz1 = simp.bounds
                                    tx = math.ceil(sx0 / step_t) * step_t
                                    while tx < sx1:
                                        tz = math.ceil(sz0 / step_t) * step_t
                                        while tz < sz1:
                                            pt = Point(tx + ((int(tx * 7 + tz * 13) % 7) - 3), tz + ((int(tx * 11 + tz * 5) % 7) - 3))
                                            if simp.contains(pt) and not park_bounds.contains(pt):
                                                tile_trees[(ix, iz)].append((pt.x, pt.y, height_at(pt.x, pt.y), 0.95))
                                            tz += step_t
                                        tx += step_t

    # Index roads into tiles & extract streetlamps + junctions
    tile_roads = defaultdict(list)
    tile_lamps = defaultdict(list)
    tile_junctions = defaultdict(list)

    for (jx, jz), cnt in junction_counts.items():
        if cnt >= 3:
            wx, wz = jx * 3.0, jz * 3.0
            ix, iz = int(math.floor(wx / TILE_SIZE)), int(math.floor(wz / TILE_SIZE))
            if (ix, iz) in active_set and not park_bounds.contains(Point(wx, wz)):
                tile_junctions[(ix, iz)].append((wx, wz, height_at(wx, wz)))

    for rm in road_meta:
        line = rm["line"]
        bx0, bz0, bx1, bz1 = line.bounds
        for iz in range(int(math.floor(bz0 / TILE_SIZE)), int(math.floor(bz1 / TILE_SIZE)) + 1):
            for ix in range(int(math.floor(bx0 / TILE_SIZE)), int(math.floor(bx1 / TILE_SIZE)) + 1):
                if (ix, iz) not in active_set:
                    continue
                tbox = box(ix * TILE_SIZE - 4, iz * TILE_SIZE - 4, (ix + 1) * TILE_SIZE + 4, (iz + 1) * TILE_SIZE + 4)
                clipped = line.intersection(tbox)
                if clipped.is_empty:
                    continue
                segs = list(clipped.geoms) if clipped.geom_type == "MultiLineString" else ([clipped] if clipped.geom_type == "LineString" else [])
                for sg in segs:
                    if sg.length < 1.5:
                        continue
                    coords = list(sg.coords)
                    tile_roads[(ix, iz)].append((coords, rm["w"], rm["cls"], rm["lanes"], rm["name"]))
                    # Place streetlights along primary/secondary/tertiary roads every 28m (never on airport runways!)
                    if rm["cls"] <= 2 and not rm.get("is_air") and sg.length >= 24.0:
                        d = 12.0
                        while d < sg.length - 6.0:
                            p0 = sg.interpolate(d)
                            p1 = sg.interpolate(min(sg.length, d + 1.0))
                            dx, dz = p1.x - p0.x, p1.y - p0.y
                            ll = math.hypot(dx, dz) or 1.0
                            nx, nz = -dz / ll, dx / ll
                            off = rm["w"] * 0.5 + 1.1
                            for side in (-1, 1) if rm["cls"] == 0 else (1,):
                                lx, lz = p0.x + nx * off * side, p0.y + nz * off * side
                                if ix * TILE_SIZE <= lx < (ix + 1) * TILE_SIZE and iz * TILE_SIZE <= lz < (iz + 1) * TILE_SIZE:
                                    if not park_bounds.contains(Point(lx, lz)):
                                        tile_lamps[(ix, iz)].append((lx, lz, height_at(lx, lz)))
                            d += 28.0

    # Write tiles & manifest
    tiles_dir = args.out / "tiles"
    tiles_dir.mkdir(parents=True, exist_ok=True)
    # Clean old tiles in output dir
    for old_f in tiles_dir.glob("t_*.json.gz"):
        old_f.unlink()

    manifest_tiles = []
    total_bytes = 0
    total_blds = 0
    total_sfs = 0
    total_roads = 0
    total_trees = 0

    for ix, iz in sorted(active_tiles):
        cx = (ix + 0.5) * TILE_SIZE
        cz = (iz + 0.5) * TILE_SIZE

        # Deduplicate street names per tile
        name_table = []
        name_to_id = {}

        def intern_name(nm):
            if not nm:
                return -1
            if nm not in name_to_id:
                name_to_id[nm] = len(name_table)
                name_table.append(nm)
            return name_to_id[nm]

        # Buildings (local coords relative to tile center cx, cz)
        b_list = []
        for bi in tile_buildings.get((ix, iz), []):
            m = bld_meta[bi]
            pts = [[round(x - cx, 1), round(z - cz, 1)] for x, z in m["ring"]]
            b_list.append({
                "id": m["id"],
                "p": pts,
                "h": m["h"],
                "y": m["y"],
                "s": m["style"],
                "r": m["roof"],
                "fl": m["has_shop"],
            })

        # Storefronts / real signs
        sf_list = []
        for sf in tile_storefronts.get((ix, iz), []):
            sf_list.append({
                "x": round(sf["x"] - cx, 1),
                "z": round(sf["z"] - cz, 1),
                "y": sf["y"],
                "nx": sf["nx"],
                "nz": sf["nz"],
                "w": sf["w"],
                "n": sf["n"],
                "sub": sf["sub"],
                "cat": sf["cat"],
                "rgb": sf["rgb"],
            })

        # Roads & alleys
        rd_list = []
        for coords, w, cls, lanes, nm in tile_roads.get((ix, iz), []):
            pts = [[round(x - cx, 1), round(z - cz, 1)] for x, z in coords]
            rd_list.append([pts, w, cls, lanes, intern_name(nm)])

        # Context polygons (parks, grass, water, parking, playgrounds)
        gr_list = []
        for kind, ring in tile_context.get((ix, iz), []):
            pts = [[round(x - cx, 1), round(z - cz, 1)] for x, z in ring]
            gr_list.append([kind, pts])

        # Trees (deduplicate to >= 6m spacing)
        tr_list = []
        tr_cells = set()
        for tx, tz, ty, sc in tile_trees.get((ix, iz), []):
            k = (round(tx / 6.0), round(tz / 6.0))
            if k in tr_cells:
                continue
            tr_cells.add(k)
            tr_list.append([round(tx - cx, 1), round(ty, 1), round(tz - cz, 1), sc])

        # Lamps (deduplicate to >= 14m spacing)
        lm_list = []
        lm_cells = set()
        for lx, lz, ly in tile_lamps.get((ix, iz), []):
            k = (round(lx / 14.0), round(lz / 14.0))
            if k in lm_cells:
                continue
            lm_cells.add(k)
            lm_list.append([round(lx - cx, 1), round(ly, 1), round(lz - cz, 1)])

        # Junctions (for traffic lights / crossings)
        jn_list = [
            [round(jx - cx, 1), round(jy, 1), round(jz - cz, 1)]
            for jx, jz, jy in tile_junctions.get((ix, iz), [])[:16]
        ]

        if not (b_list or rd_list or gr_list or sf_list):
            continue

        payload = {
            "v": 3,
            "ix": ix,
            "iz": iz,
            "cx": cx,
            "cz": cz,
            "names": name_table,
            "b": b_list,
            "sf": sf_list,
            "rd": rd_list,
            "gr": gr_list,
            "tr": tr_list,
            "lm": lm_list,
            "jn": jn_list,
        }
        raw_bytes = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        gz_bytes = gzip.compress(raw_bytes, compresslevel=7, mtime=0)
        fname = f"t_{ix}_{iz}.json.gz"
        (tiles_dir / fname).write_bytes(gz_bytes)

        total_bytes += len(gz_bytes)
        total_blds += len(b_list)
        total_sfs += len(sf_list)
        total_roads += len(rd_list)
        total_trees += len(tr_list)
        manifest_tiles.append({
            "ix": ix, "iz": iz,
            "cx": cx, "cz": cz,
            "src": f"tiles/{fname}",
            "bytes": len(gz_bytes),
            "b": len(b_list),
            "sf": len(sf_list),
        })

    # Write global LOD2 skyline file
    skyline_gz = gzip.compress(
        json.dumps({"v": 3, "blocks": lod2_skyline}, separators=(",", ":")).encode("utf-8"),
        compresslevel=7, mtime=0,
    )
    (args.out / "lod2-skyline.json.gz").write_bytes(skyline_gz)

    manifest = {
        "version": 3,
        "scope": args.scope,
        "tileSize": TILE_SIZE,
        "origin": [0, 0],
        "bounds": [min_x, min_z, max_x, max_z],
        "elevation": old_manifest["elevation"],
        "lod2": {"src": "lod2-skyline.json.gz", "blocks": len(lod2_skyline), "bytes": len(skyline_gz)},
        "stats": {
            "tiles": len(manifest_tiles),
            "totalBytes": total_bytes,
            "buildings": total_blds,
            "storefronts": total_sfs,
            "roads": total_roads,
            "trees": total_trees,
            "styles": dict(style_counts),
        },
        "tiles": manifest_tiles,
    }
    (args.out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")))

    avg_kb = (total_bytes / max(1, len(manifest_tiles))) / 1024.0
    print(
        f"[6/6] Done in {time.time() - t0:.1f}s!\n"
        f"      Tiles: {len(manifest_tiles)} ({total_bytes / (1024*1024):.2f} MB total, avg {avg_kb:.1f} KB/tile)\n"
        f"      LOD2 skyline: {len(lod2_skyline)} blocks ({len(skyline_gz) / 1024:.1f} KB)\n"
        f"      Buildings: {total_blds} | Real storefronts/signs: {total_sfs} | Road segs: {total_roads} | Trees: {total_trees}"
    )


if __name__ == "__main__":
    main()
