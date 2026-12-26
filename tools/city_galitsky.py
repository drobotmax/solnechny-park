"""Stadium Krasnodar, Park Krasnodar (Galitsky Park), Cloud Park, Japanese Garden, and Vostochno-Kruglikovskaya storefronts."""

from dataclasses import replace
import math

from shapely.geometry import LineString, Point
from shapely.ops import unary_union

from city_center import (CATHEDRAL, DARK_STEEL, GOLD, GRANITE, LAMP_GLOBE, MUSICAL_THEATRE, SPRUCE, STONE, WARM_WOOD, WATER_BLUE,
                         bench, litter_bin, park_lamp, spruce_tree, stop_shelter)
from city_facades import SHOP
from city_greenery import PLANE_TREE
from city_krasnaya_north import DRAMA_THEATRE, GALEREYA
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import sign_panel


STADIUM = 6390568
CAFE_162 = 527246491
TICKETS = 527246492
ICE_CREAM = 1168008698
LA_ROSEE = 1327900484
RYOTEI = 1183448656
KISSATEN = 1183448661
TEA_HOUSE = 1168004511
NOH_THEATRE = 1183448646
KOMINKA = 1183448645
TSUBONIWA = 1183448648
ZAZENDO = 1183448650
KAKEDZUKURI = 1183448652
JAPANESE_PAVILIONS = frozenset((RYOTEI, KISSATEN, TEA_HOUSE, NOH_THEATRE, KOMINKA, TSUBONIWA, ZAZENDO, KAKEDZUKURI))

GALITSKY_START = [-1826.0, -3978.0, -0.45]
JAPANESE_START = [-1408.0, -4018.0, 1.48]
CLOUD_PARK_START = [-1092.0, -4280.0, 1.52]


def galitsky_style(identity, style):
    """Architectural heights & materials for Krasnodar's signature civic landmarks."""
    if identity == STADIUM:
        return replace(style, material=SHOP, height=22.0, floors=6,
                       wall=(214, 204, 188), roof=(186, 178, 166), pitched=False, bare=True)
    if identity == DRAMA_THEATRE:
        return replace(style, material=SHOP, height=15.0, floors=4,
                       wall=(226, 222, 212), roof=(132, 136, 138), pitched=False, bare=True)
    if identity == GALEREYA:
        return replace(style, material=SHOP, height=16.0, floors=4,
                       wall=(204, 208, 212), roof=(116, 122, 126), pitched=False, bare=True)
    if identity == MUSICAL_THEATRE:
        return replace(style, material=SHOP, height=17.0, floors=5,
                       wall=(218, 212, 198), roof=(126, 130, 134), pitched=False, bare=True)
    if identity == CATHEDRAL:
        return replace(style, material=SHOP, height=16.5, floors=4,
                       wall=(178, 86, 68), roof=(72, 108, 84), pitched=False, bare=True)
    if identity in JAPANESE_PAVILIONS:
        return replace(style, material=SHOP, height=4.4, floors=1,
                       wall=(224, 214, 194), roof=(46, 52, 58), pitched=True, bare=True)
    return style

TRAVERTINE = (222, 212, 192)
TRAVERTINE_DARK = (176, 166, 148)
BASALT = (54, 58, 64)
CHROME = (206, 214, 222)
CEDAR = (128, 76, 46)
ROOF_DARK = (46, 52, 58)
BOUGAINVILLEA = (178, 48, 108)
DARK_GLASS = (54, 88, 102)

VK_AXIS = LineString([
    (-2148.0, -3380.0), (-2148.0, -3720.0), (-2148.0, -4050.0), (-2148.0, -4320.0),
    (-2148.0, -4560.0), (-1860.0, -4320.0),
])

LANDMARK_SIGNS = (
    dict(name="ПАРК КРАСНОДАР", crossStreet="ул. Разведчика Леонова", kind="square"),
    dict(name="СТАДИОН КРАСНОДАР", crossStreet="ФК КРАСНОДАР", kind="arena"),
    dict(name="ЯПОНСКИЙ САД", crossStreet="Парк «Краснодар»", kind="square"),
    dict(name="КОФЕЙНЯ 1.62", crossStreet="КОФЕ И ДЕСЕРТЫ", kind="coffee"),
    dict(name="БИЛЕТНЫЕ КАССЫ", crossStreet="ФК КРАСНОДАР", kind="arena"),
    dict(name="РЕСТОРАН РЁТЭЙ", crossStreet="ЯПОНСКАЯ КУХНЯ", kind="restaurant"),
    dict(name="КОФЕЙНЯ КИССАТЭН", crossStreet="ЧАЙ И КОФЕ", kind="coffee"),
    dict(name="ЧАЙНЫЙ ДОМИК", crossStreet="ЯПОНСКИЙ САД", kind="cafe"),
    dict(name="ТЕАТР НО", crossStreet="ЯПОНСКИЙ САД", kind="theatre"),
    dict(name="СТАДИОН КРАСНОДАР", crossStreet="ОСТАНОВКА", kind="stop"),
    dict(name="ПАРК КРАСНОДАР", crossStreet="ОСТАНОВКА", kind="stop"),
    dict(name="ПАРК ОБЛАКОВ", crossStreet="Ротонда · Каньон", kind="square"),
    dict(name="LA ROSÉE", crossStreet="КАФЕ · ПАРК ОБЛАКОВ", kind="cafe"),
    dict(name="МОРОЖЕНОЕ", crossStreet="ПАРК КРАСНОДАР", kind="bakery-warm"),
)

# 14 real OSM storefronts around Stadium Krasnodar & Vostochno-Kruglikovskaya St.
STOREFRONTS = (
    (154726091, -2138.0, -4461.7, "МАГНИТ", "СУПЕРМАРКЕТ", "magnit-red", (184, 34, 42)),
    (298126167, -2135.0, -4321.4, "АГРОКОМПЛЕКС", "ВЫСЕЛКОВСКИЙ", "agrokompleks", (66, 118, 50)),
    (298126167, -2139.9, -4352.7, "МЕЛИССА", "АПТЕКА", "pharmacy-green", (34, 122, 82)),
    (154726091, -2138.1, -4495.2, "ТВОЙ ДОКТОР", "АПТЕКА", "pharmacy-green", (36, 118, 78)),
    (185064017, -1923.8, -4523.6, "ЕКАТЕРИНОДАРСКАЯ", "АПТЕКА", "pharmacy-green", (34, 122, 82)),
    (298126167, -2080.4, -4321.4, "МАГНИТ", "У ДОМА", "magnit-red", (184, 34, 42)),
    (185065076, -1973.3, -4431.4, "ЛЯМУР-ТУЖУР", "КОНДИТЕРСКАЯ", "bakery-warm", (146, 84, 96)),
    (102539432, -2069.7, -3424.0, "ЦВЕТАРИУМ", "ЦВЕТЫ", "florist", (156, 54, 84)),
    (329473928, -1857.9, -4315.3, "DIALOGUE", "КОФЕЙНЯ", "coffee", (48, 40, 36)),
    (135639479, -2158.0, -3645.9, "DIM COFFEE", "КОФЕЙНЯ", "coffee", (48, 40, 36)),
    (366772477, -2174.7, -3422.2, "МАК КРАСНЫЙ", "ЦВЕТЫ", "florist", (166, 44, 58)),
    (329371279, -1973.3, -4325.2, "ЗАЦЕПИ КОФЕ", "СТАДИОН", "coffee", (52, 42, 36)),
    (366772493, -2145.9, -3468.1, "ОСЕТИНСКИЕ ПИРОГИ", "ПЕКАРНЯ", "bakery-warm", (142, 74, 44)),
    (329473928, -1860.6, -4352.1, "OZON", "ПУНКТ ВЫДАЧИ", "ozon", (24, 88, 198)),
)

SIGNS = LANDMARK_SIGNS + tuple(
    dict(name=name, crossStreet=sub, kind=kind)
    for _, _, _, name, sub, kind, _ in STOREFRONTS
)

GALITSKY_STOPS = (
    (-2142.0, -3960.0, 1.57, 9),
    (-2142.0, -3720.0, 1.57, 10),
)

GALITSKY_ROAD = [
    [-2040.0, -3845.0], [-1920.0, -3850.0], [-1800.0, -3855.0], [-1680.0, -3855.0],
]
GALITSKY_WALK = [
    [-1900.0, -3960.0], [-1825.0, -3975.0], [-1765.0, -3960.0], [-1710.0, -3910.0], [-1665.0, -3845.0],
]
JAPANESE_WALK = [
    [-1404.0, -4020.0], [-1385.0, -4022.0], [-1360.0, -4018.0], [-1315.0, -4035.0],
]
CLOUD_WALK = [
    [-1095.0, -4320.0], [-1092.0, -4280.0], [-1072.0, -4255.0], [-1032.0, -4254.0],
]


def _closest_wall(poly, px, pz):
    ring = list(poly.exterior.coords)
    if len(ring) < 4:
        return None
    target = Point(px, pz)
    best = None
    best_score = 1e9
    for i in range(len(ring) - 1):
        ax, az = ring[i]
        bx, bz = ring[i + 1]
        length = math.hypot(bx - ax, bz - az)
        if length < 5.0:
            continue
        seg = LineString([(ax, az), (bx, bz)])
        d_poi = seg.distance(target)
        if d_poi > 16.0:
            continue
        mx, mz = (ax + bx) / 2.0, (az + bz) / 2.0
        tx, tz = (bx - ax) / length, (bz - az) / length
        nx, nz = tz, -tx
        if poly.contains(Point(mx + nx * 0.4, mz + nz * 0.4)):
            nx, nz = -nx, -nz
        d_out = Point(mx + nx * 3.0, mz + nz * 3.0).distance(VK_AXIS)
        d_mid = Point(mx, mz).distance(VK_AXIS)
        score = d_poi + (-4.0 if d_out < d_mid else 5.0)
        if score < best_score:
            best_score = score
            proj = max(2.8, min(length - 2.8, seg.project(target)))
            best = (ax + tx * proj, az + tz * proj, nx, nz, min(6.2, length - 1.2))
    return best


def _bake_storefront(mesh, sx, sz, nx, nz, width, sign_row, rows, awning_rgb, terrain):
    y = terrain.height(sx, sz)
    heading = math.atan2(nx, nz)
    at = frame(sx, y, sz, heading)
    hw = width * 0.48
    box_part(mesh, at, -hw, hw, 0.0, 0.46, 0.02, 0.24, GRANITE)
    box_part(mesh, at, -hw + 0.14, hw - 0.14, 0.46, 2.52, 0.04, 0.18, DARK_GLASS, 3)
    for u in (-hw + 0.08, -hw * 0.32, hw * 0.32, hw - 0.08):
        box_part(mesh, at, u - 0.05, u + 0.05, 0.44, 2.60, 0.06, 0.22, DARK_STEEL, 1)
    box_part(mesh, at, -hw, hw, 2.50, 2.62, 0.04, 0.24, DARK_STEEL, 1)
    box_part(mesh, at, -hw - 0.12, hw + 0.12, 2.66, 2.94, 0.02, 1.05, awning_rgb, 1)
    box_part(mesh, at, -hw + 0.25, hw - 0.25, 2.60, 2.66, 0.42, 0.56, LAMP_GLOBE, 77)
    box_part(mesh, at, -hw * 0.85, hw * 0.85, 3.04, 3.92, 0.02, 0.16, DARK_STEEL, 1)
    sign_panel(mesh, (sx + nx * 0.19, y + 3.48, sz + nz * 0.19), (nx, nz),
               width * 0.82, 0.78, sign_row, rows, awning_rgb)


def stadium_lighting(mesh, poly, area, terrain):
    """Architectural warm travertine crown & vertical pilaster uplights around Stadium Krasnodar."""
    ring = list(poly.exterior.coords)
    for i in range(len(ring) - 1):
        ax, az = ring[i]
        bx, bz = ring[i + 1]
        length = math.hypot(bx - ax, bz - az)
        if length < 3.5:
            continue
        mx, mz = (ax + bx) / 2.0, (az + bz) / 2.0
        if not area.covers(Point(mx, mz)):
            continue
        tx, tz = (bx - ax) / length, (bz - az) / length
        nx, nz = tz, -tx
        if poly.contains(Point(mx + nx * 0.5, mz + nz * 0.5)):
            nx, nz = -nx, -nz
        y = terrain.height(mx, mz)
        heading = math.atan2(nx, nz)
        at = frame(mx + nx * 0.18, y, mz + nz * 0.18, heading)
        hw = length * 0.49
        # Warm glowing upper fascia crown ribbon + mid-tier architectural light band matching 22m travertine wall.
        box_part(mesh, at, -hw, hw, 21.3, 22.1, -0.05, 0.30, LAMP_GLOBE, 77)
        box_part(mesh, at, -hw, hw, 11.0, 11.5, -0.05, 0.24, TRAVERTINE)
        # Travertine colonnade vertical pilasters every ~9m.
        steps = max(1, int(length // 9.0))
        for k in range(steps):
            u = -hw + (k + 0.5) * (length / steps)
            box_part(mesh, at, u - 0.30, u + 0.30, 0.0, 21.3, -0.04, 0.36, TRAVERTINE)
            box_part(mesh, at, u - 0.16, u + 0.16, 1.2, 4.2, 0.30, 0.40, LAMP_GLOBE, 77)


def infinity_fountain(mesh, fx, fz, terrain):
    """Circular travertine multi-tier Infinity Fountain in Park Krasnodar."""
    y = min(terrain.height(fx + dx, fz + dz) for dx in (-9.0, 0.0, 9.0) for dz in (-9.0, 0.0, 9.0)) + 0.25
    sides = 20
    for radius, h0, h1, col, mat in (
        (10.5, -1.5, 0.45, TRAVERTINE, 0),
        (9.2, 0.40, 0.56, WATER_BLUE, 3),
        (6.2, 0.40, 1.15, TRAVERTINE_DARK, 0),
        (5.4, 1.05, 1.24, WATER_BLUE, 3),
    ):
        for i in range(sides):
            a0 = i * math.tau / sides
            a1 = (i + 1) * math.tau / sides
            am = (a0 + a1) / 2
            seg_w = radius * math.sin(math.pi / sides)
            sat = frame(fx + math.cos(am) * radius, y, fz + math.sin(am) * radius, am + math.pi / 2)
            box_part(mesh, sat, -seg_w - 0.06, seg_w + 0.06, h0, h1, -0.45, 0.45, col, mat)
    cat = frame(fx, y, fz, 0.0)
    box_part(mesh, cat, -5.0, 5.0, 0.85, 1.12, -5.0, 5.0, WATER_BLUE, 3)
    for i in range(12):
        a = i * math.tau / 12
        ux, uz = math.cos(a) * 4.8, math.sin(a) * 4.8
        box_part(mesh, cat, ux - 0.16, ux + 0.16, 1.10, 2.55, uz - 0.16, uz + 0.16, (176, 218, 232), 3)
        box_part(mesh, cat, ux - 0.20, ux + 0.20, 1.08, 1.24, uz - 0.20, uz + 0.20, LAMP_GLOBE, 77)


def bougainvillea_fountain(mesh, fx, fz, terrain):
    """Curved travertine Bougainvillea terrace fountain with magenta planters & lit jets."""
    y = terrain.height(fx, fz)
    at = frame(fx, y, fz, 0.35)
    box_part(mesh, at, -5.8, 5.8, -1.2, 0.48, -2.6, 2.6, TRAVERTINE)
    box_part(mesh, at, -5.0, 5.0, 0.44, 0.56, -1.9, 1.9, WATER_BLUE, 3)
    box_part(mesh, at, -4.6, 4.6, 0.52, 1.35, -2.4, -1.7, TRAVERTINE_DARK)
    box_part(mesh, at, -4.4, 4.4, 1.32, 1.72, -2.32, -1.78, BOUGAINVILLEA)
    for u in (-3.2, -1.6, 0.0, 1.6, 3.2):
        box_part(mesh, at, u - 0.14, u + 0.14, 0.52, 2.05, -0.3, 0.3, (176, 218, 232), 3)
        box_part(mesh, at, u - 0.18, u + 0.18, 0.50, 0.64, -0.34, 0.34, LAMP_GLOBE, 77)


def water_wall(mesh, wx, wz, heading, terrain):
    """Signature dark basalt vertical Water Wall with glowing cyan cascade."""
    y = terrain.height(wx, wz)
    at = frame(wx, y, wz, heading)
    box_part(mesh, at, -5.2, 5.2, -1.0, 0.38, -1.6, 1.6, GRANITE)
    box_part(mesh, at, -4.8, 4.8, 0.34, 0.44, -1.2, 1.2, WATER_BLUE, 3)
    box_part(mesh, at, -4.6, 4.6, 0.38, 3.65, -0.28, 0.28, BASALT)
    box_part(mesh, at, -4.3, 4.3, 0.42, 3.45, 0.28, 0.38, (112, 188, 210), 3)
    box_part(mesh, at, -4.3, 4.3, 0.42, 3.45, -0.38, -0.28, (112, 188, 210), 3)
    box_part(mesh, at, -4.4, 4.4, 3.45, 3.62, -0.34, 0.34, LAMP_GLOBE, 77)


def fountain_alley(mesh, ax, az, heading, terrain):
    """Row of 8 illuminated vertical jets along the southern entrance Fountain Alley."""
    y = terrain.height(ax, az)
    at = frame(ax, y, az, heading)
    box_part(mesh, at, -1.6, 1.6, -0.6, 0.12, -14.0, 14.0, GRANITE)
    box_part(mesh, at, -1.1, 1.1, 0.10, 0.18, -13.2, 13.2, WATER_BLUE, 3)
    for k in range(8):
        vz = -11.2 + k * 3.2
        box_part(mesh, at, -0.15, 0.15, 0.16, 2.35, vz - 0.15, vz + 0.15, (176, 218, 232), 3)
        box_part(mesh, at, -0.20, 0.20, 0.15, 0.28, vz - 0.20, vz + 0.20, LAMP_GLOBE, 77)


def overlook_deck(mesh, ox, oz, terrain):
    """Travertine circular viewing overlook with glass railing & warm handrail LED."""
    y = terrain.height(ox, oz)
    at = frame(ox, y, oz, 0.0)
    box_part(mesh, at, -4.8, 4.8, -1.2, 0.65, -4.8, 4.8, TRAVERTINE)
    for side in (-4.6, 4.6):
        box_part(mesh, at, side - 0.08, side + 0.08, 0.65, 1.65, -4.6, 4.6, DARK_GLASS, 3)
        box_part(mesh, at, -4.6, 4.6, 0.65, 1.65, side - 0.08, side + 0.08, DARK_GLASS, 3)
        box_part(mesh, at, side - 0.10, side + 0.10, 1.64, 1.72, -4.6, 4.6, LAMP_GLOBE, 77)


def cloud_rotonda(mesh, rx, rz, terrain):
    """Monumental white-stone circular colonnade Rotonda in Cloud Park (Парк Облаков)."""
    y = min(terrain.height(rx + dx, rz + dz) for dx in (-11.0, 0.0, 11.0) for dz in (-11.0, 0.0, 11.0)) + 0.30
    r = 11.0
    sides = 16
    for i in range(sides):
        a = i * math.tau / sides
        cx, cz = rx + math.cos(a) * r, rz + math.sin(a) * r
        cat = frame(cx, y, cz, a)
        # Base ring plinth + tall white stone column + upper ring entablature.
        seg_w = r * math.sin(math.pi / sides)
        box_part(mesh, cat, -0.85, 0.85, -1.8, 0.45, -seg_w - 0.08, seg_w + 0.08, TRAVERTINE)
        if i % 4 != 2:  # Leave 4 grand arched cardinal entrances open
            box_part(mesh, cat, -0.34, 0.34, 0.45, 5.60, -0.34, 0.34, (236, 232, 224))
            box_part(mesh, cat, -0.44, 0.44, 5.45, 5.75, -0.44, 0.44, TRAVERTINE)
        box_part(mesh, cat, -0.78, 0.78, 5.75, 6.75, -seg_w - 0.08, seg_w + 0.08, (236, 232, 224))
        box_part(mesh, cat, -0.62, 0.62, 5.65, 5.76, -seg_w + 0.2, seg_w - 0.2, LAMP_GLOBE, 77)
    # Central reflecting pool & tall central water spire inside the Rotonda.
    center = frame(rx, y, rz, 0.0)
    box_part(mesh, center, -5.2, 5.2, -1.2, 0.42, -5.2, 5.2, TRAVERTINE)
    box_part(mesh, center, -4.6, 4.6, 0.36, 0.48, -4.6, 4.6, WATER_BLUE, 3)
    box_part(mesh, center, -0.26, 0.26, 0.45, 4.20, -0.26, 0.26, (176, 218, 232), 3)
    box_part(mesh, center, -0.36, 0.36, 0.42, 0.58, -0.36, 0.36, LAMP_GLOBE, 77)


def canyon_cascade(mesh, cx, cz, terrain):
    """Stepped dark-stone & travertine Canyon waterfall in Cloud Park."""
    y = terrain.height(cx, cz)
    at = frame(cx, y, cz, 0.20)
    for tier in range(4):
        z0 = -6.0 + tier * 3.0
        h = 2.8 - tier * 0.62
        box_part(mesh, at, -5.5, 5.5, -1.2, h, z0, z0 + 2.8, BASALT if tier % 2 == 0 else TRAVERTINE_DARK)
        box_part(mesh, at, -4.6, 4.6, h - 0.08, h + 0.06, z0 + 0.2, z0 + 2.7, WATER_BLUE, 3)
        box_part(mesh, at, -4.6, 4.6, h - 0.68, h, z0 + 2.68, z0 + 2.84, (132, 198, 218), 3)


def floating_gardens(mesh, gx, gz, terrain):
    """Elevated travertine pergola 'Floating Gardens' (Парящие сады) in Cloud Park."""
    y = terrain.height(gx, gz)
    at = frame(gx, y, gz, -0.15)
    for sx in (-4.2, 0.0, 4.2):
        for sz in (-2.4, 2.4):
            box_part(mesh, at, sx - 0.22, sx + 0.22, -0.8, 3.85, sz - 0.22, sz + 0.22, TRAVERTINE)
    box_part(mesh, at, -4.8, 4.8, 3.85, 4.35, -3.0, 3.0, TRAVERTINE)
    box_part(mesh, at, -4.4, 4.4, 4.35, 4.95, -2.6, 2.6, (58, 108, 62))
    box_part(mesh, at, -4.2, 4.2, 3.74, 3.85, -2.5, 2.5, LAMP_GLOBE, 77)


def modern_sculpture(mesh, sx, sz, tint, terrain):
    """Contemporary Cloud Park art installation on a lit travertine plinth."""
    y = terrain.height(sx, sz)
    at = frame(sx, y, sz, 0.4)
    box_part(mesh, at, -2.2, 2.2, -0.8, 0.45, -2.2, 2.2, TRAVERTINE)
    box_part(mesh, at, -0.85, 0.85, 0.45, 2.10, -0.85, 0.85, tint, 1)
    box_part(mesh, at, -0.58, 0.58, 2.10, 3.45, -0.58, 0.58, CHROME, 1)
    box_part(mesh, at, -1.6, 1.6, 0.42, 0.52, -1.6, 1.6, LAMP_GLOBE, 77)


def led_bollard(mesh, x, z, terrain):
    """Sleek modern Park Krasnodar LED bollard light."""
    y = terrain.height(x, z)
    at = frame(x, y, z, 0.0)
    box_part(mesh, at, -0.10, 0.10, -0.3, 0.88, -0.10, 0.10, DARK_STEEL, 1)
    box_part(mesh, at, -0.09, 0.09, 0.88, 1.06, -0.09, 0.09, LAMP_GLOBE, 77)
    box_part(mesh, at, -0.11, 0.11, 1.06, 1.12, -0.11, 0.11, DARK_STEEL, 1)


def geolocation_pin(mesh, gx, gz, terrain):
    """Iconic mirror-steel Geolocation Pin sculpture in Park Krasnodar."""
    y = terrain.height(gx, gz)
    at = frame(gx, y, gz, 0.35)
    box_part(mesh, at, -2.6, 2.6, -0.8, 0.24, -2.6, 2.6, TRAVERTINE)
    box_part(mesh, at, -0.32, 0.32, 0.24, 1.65, -0.32, 0.32, CHROME, 1)
    box_part(mesh, at, -0.78, 0.78, 1.65, 3.20, -0.52, 0.52, CHROME, 1)
    for sx in (-1.25, 1.25):
        box_part(mesh, at, sx - 0.36, sx + 0.36, 3.05, 5.45, -0.46, 0.46, CHROME, 1)
    box_part(mesh, at, -1.55, 1.55, 5.20, 5.95, -0.48, 0.48, CHROME, 1)
    box_part(mesh, at, -0.95, 0.95, 5.95, 6.40, -0.42, 0.42, LAMP_GLOBE, 77)


def abstracta_sculpture(mesh, ax, az, terrain):
    """Wireframe classical colonnade 'Abstracta' in Park Krasnodar."""
    y = terrain.height(ax, az)
    at = frame(ax, y, az, -0.25)
    box_part(mesh, at, -4.8, 4.8, -0.8, 0.26, -3.2, 3.2, TRAVERTINE)
    for u in (-3.6, -1.2, 1.2, 3.6):
        for v in (-2.0, 2.0):
            box_part(mesh, at, u - 0.14, u + 0.14, 0.26, 4.65, v - 0.14, v + 0.14, CHROME, 1)
    for v in (-2.0, 2.0):
        box_part(mesh, at, -3.9, 3.9, 4.55, 4.92, v - 0.18, v + 0.18, CHROME, 1)
    box_part(mesh, at, -4.0, 4.0, 4.92, 5.18, -2.2, 2.2, (218, 224, 228), 3)


def inner_child_sculptures(mesh, cx, cz, terrain):
    """Four gleaming chrome 'Inner Child' sculptures on travertine terrace."""
    y = terrain.height(cx, cz)
    at = frame(cx, y, cz, 0.0)
    box_part(mesh, at, -5.2, 5.2, -0.8, 0.22, -5.2, 5.2, TRAVERTINE)
    for ux, uz in ((-2.4, -2.4), (2.4, -2.4), (-2.4, 2.4), (2.4, 2.4)):
        box_part(mesh, at, ux - 0.58, ux + 0.58, 0.22, 1.45, uz - 0.58, uz + 0.58, CHROME, 1)
        box_part(mesh, at, ux - 0.46, ux + 0.46, 1.45, 2.38, uz - 0.46, uz + 0.46, CHROME, 1)


def amphitheatre(mesh, ax, az, heading, terrain):
    """Stepped travertine Amphitheatre with wide open-air cinema screen."""
    y = min(terrain.height(ax + dx, az + dz) for dx in (-10.0, 0.0, 10.0) for dz in (-10.0, 0.0, 10.0)) + 0.15
    at = frame(ax, y, az, heading)
    for tier in range(5):
        w = 7.5 + tier * 1.4
        z0 = -2.0 - tier * 1.55
        h = 0.45 + tier * 0.48
        box_part(mesh, at, -w, w, -1.4, h, z0 - 1.35, z0, TRAVERTINE if tier % 2 == 0 else TRAVERTINE_DARK)
        box_part(mesh, at, -w + 0.5, w - 0.5, h - 0.06, h + 0.04, z0 - 0.12, z0 + 0.02, LAMP_GLOBE, 77)
    box_part(mesh, at, -6.2, 6.2, -0.8, 0.55, 6.8, 7.6, GRANITE)
    box_part(mesh, at, -5.8, 5.8, 0.55, 5.45, 7.0, 7.4, DARK_STEEL, 1)
    box_part(mesh, at, -5.4, 5.4, 0.95, 5.05, 6.94, 7.02, (46, 78, 104), 3)


def ryotei_facade_trim(mesh, poly, area, terrain):
    """Japanese cedar eaves, timber posts, and warm shoji glow along Ryotei restaurant walls."""
    ring = list(poly.exterior.coords)
    for i in range(len(ring) - 1):
        ax, az = ring[i]
        bx, bz = ring[i + 1]
        length = math.hypot(bx - ax, bz - az)
        if length < 3.0:
            continue
        mx, mz = (ax + bx) / 2.0, (az + bz) / 2.0
        if not area.covers(Point(mx, mz)):
            continue
        tx, tz = (bx - ax) / length, (bz - az) / length
        nx, nz = tz, -tx
        if poly.contains(Point(mx + nx * 0.4, mz + nz * 0.4)):
            nx, nz = -nx, -nz
        y = terrain.height(mx, mz)
        heading = math.atan2(nx, nz)
        at = frame(mx + nx * 0.14, y, mz + nz * 0.14, heading)
        hw = length * 0.49
        # Overhanging dark Japanese eaves + cedar frieze + warm shoji band.
        box_part(mesh, at, -hw - 0.15, hw + 0.15, 3.85, 4.18, -0.05, 0.95, ROOF_DARK, 1)
        box_part(mesh, at, -hw, hw, 3.52, 3.85, -0.05, 0.24, CEDAR)
        box_part(mesh, at, -hw + 0.3, hw - 0.3, 1.35, 3.25, -0.02, 0.12, (242, 224, 182), 77)
        steps = max(2, int(length // 3.2))
        for k in range(steps + 1):
            u = -hw + k * (length / steps)
            box_part(mesh, at, u - 0.11, u + 0.11, -2.5, 3.85, -0.04, 0.22, CEDAR)


def karamon_gate(mesh, gx, gz, heading, terrain):
    """Traditional Japanese Karamon timber entrance gate for the Japanese Garden."""
    y = terrain.height(gx, gz)
    at = frame(gx, y, gz, heading)
    for sx in (-2.4, 2.4):
        box_part(mesh, at, sx - 0.34, sx + 0.34, -0.8, 0.45, -0.34, 0.34, GRANITE)
        box_part(mesh, at, sx - 0.24, sx + 0.24, 0.45, 3.85, -0.24, 0.24, CEDAR)
    box_part(mesh, at, -3.2, 3.2, 3.55, 3.92, -0.36, 0.36, CEDAR)
    box_part(mesh, at, -3.8, 3.8, 3.92, 4.35, -1.25, 1.25, ROOF_DARK, 1)
    box_part(mesh, at, -2.6, 2.6, 4.35, 4.85, -0.78, 0.78, ROOF_DARK, 1)
    box_part(mesh, at, -1.6, 1.6, 4.85, 5.10, -0.26, 0.26, GOLD, 77)
    for sx in (-1.75, 1.75):
        box_part(mesh, at, sx - 0.18, sx + 0.18, 2.85, 3.35, -0.18, 0.18, LAMP_GLOBE, 77)


def stone_lantern(mesh, x, z, terrain):
    """Japanese Toro stone garden lantern."""
    y = terrain.height(x, z)
    at = frame(x, y, z, 0.0)
    box_part(mesh, at, -0.28, 0.28, -0.4, 0.35, -0.28, 0.28, GRANITE)
    box_part(mesh, at, -0.12, 0.12, 0.35, 1.15, -0.12, 0.12, GRANITE)
    box_part(mesh, at, -0.20, 0.20, 1.15, 1.52, -0.20, 0.20, LAMP_GLOBE, 77)
    box_part(mesh, at, -0.34, 0.34, 1.52, 1.72, -0.34, 0.34, GRANITE)


class GalitskyPark:
    def __init__(self, buildings, city, roads, rails, water=None):
        by_id = {identity: shape for identity, _, shape in buildings}
        self.stadium = by_id.get(STADIUM)
        self.cafe_162 = by_id.get(CAFE_162)
        self.tickets = by_id.get(TICKETS)
        self.ice_cream = by_id.get(ICE_CREAM)
        self.la_rosee = by_id.get(LA_ROSEE)
        self.ryotei = by_id.get(RYOTEI)
        self.kissaten = by_id.get(KISSATEN)
        self.tea_house = by_id.get(TEA_HOUSE)
        self.noh_theatre = by_id.get(NOH_THEATRE)

        self.walks = []
        self.solids = []
        self.stops = []
        self.items = []
        self.benches = []
        self.bins = []
        self.lamps = []
        self.bollards = []
        self.lanterns = []
        self.spruces = []
        self.trees = []
        self.steles = []
        self.water_walls = []
        self.sculptures = []
        self.fountain = None
        self.bougainvillea = None
        self.fountain_alley = None
        self.overlook = None
        self.geolocation = None
        self.abstracta = None
        self.inner_child = None
        self.amphitheatre = None
        self.karamon = None
        self.rotonda = None
        self.canyon = None
        self.floating = None

        zone_bldg = unary_union([s for _, _, s in buildings if -2400 < s.bounds[0] < -850 and s.bounds[1] < -3200])
        zone_road = unary_union([s for s in roads if -2400 < s.bounds[0] < -850 and s.bounds[1] < -3200])
        zone_water = water.buffer(1.4) if water is not None and not water.is_empty else Point(0, 0).buffer(0)
        forbid = zone_bldg.union(zone_road).union(zone_water)

        g_start = Point(GALITSKY_START[:2])
        j_start = Point(JAPANESE_START[:2])
        c_start = Point(CLOUD_PARK_START[:2])

        # 0. Real OSM storefronts around Stadium & Vostochno-Kruglikovskaya.
        placed = []
        for idx, (bid, px, pz, _name, _sub, _kind, awning) in enumerate(STOREFRONTS):
            poly = by_id.get(bid)
            if poly is None:
                continue
            wall = _closest_wall(poly, px, pz)
            if wall is None:
                continue
            sx, sz, nx, nz, width = wall
            if any(math.hypot(sx - ox, sz - oz) < 7.5 for ox, oz in placed):
                continue
            placed.append((sx, sz))
            self.items.append((sx, sz, nx, nz, width, len(LANDMARK_SIGNS) + idx, awning))

        # 1. Travertine promenades connecting Stadium, Infinity, Amphitheatre, Japanese Garden, and Cloud Park (never overwriting water).
        prom = LineString([
            (-1965.0, -3920.0), (-1830.0, -3975.0), (-1730.6, -3981.7),
            (-1733.1, -3894.6), (-1786.1, -3713.8),
        ]).buffer(6.5, cap_style="flat")
        j_path = LineString([
            (-1408.0, -4018.0), (-1360.0, -4018.0), (-1315.0, -4035.0),
        ]).buffer(3.8, cap_style="flat")
        cloud_path = LineString([
            (-1096.0, -4320.0), (-1092.0, -4280.0), (-1072.0, -4255.0), (-1025.0, -4255.0),
        ]).buffer(4.2, cap_style="flat")
        plaza = (Point(-1730.6, -3981.7).buffer(24.0)
                 .union(Point(-1034.9, -4284.2).buffer(16.0))
                 .union(prom).union(j_path).union(cloud_path))
        paved = plaza.intersection(city).difference(zone_bldg).difference(zone_water)
        if not paved.is_empty:
            self.walks.append(paved)

        # 2. Iconic Park Krasnodar monuments & water features.
        inf_box = Point(-1730.6, -3981.7).buffer(11.0)
        if not inf_box.intersects(zone_bldg) and inf_box.distance(g_start) > 4.0:
            self.fountain = (-1730.6, -3981.7)
            self.solids.append(Point(-1730.6, -3981.7).buffer(10.6))

        bg_box = footprint(-1808.7, -3953.2, 0.35, 6.0, 2.8)
        if not bg_box.intersects(zone_bldg) and bg_box.distance(g_start) > 4.0:
            self.bougainvillea = (-1808.7, -3953.2)
            self.solids.append(bg_box)

        for wx, wz, wh in ((-1782.0, -3810.3, 0.25), (-2019.1, -3608.1, -0.35)):
            wb = footprint(wx, wz, wh, 5.4, 1.8)
            if not wb.intersects(zone_bldg):
                self.water_walls.append((wx, wz, wh))
                self.solids.append(wb)

        fa_box = footprint(-2039.8, -3489.1, 0.15, 1.8, 14.2)
        if not fa_box.intersects(zone_bldg):
            self.fountain_alley = (-2039.8, -3489.1, 0.15)
            self.solids.append(fa_box)

        ov_box = Point(-1970.8, -3754.7).buffer(5.0)
        if not ov_box.intersects(zone_bldg):
            self.overlook = (-1970.8, -3754.7)
            self.solids.append(ov_box)

        geo_box = Point(-1786.1, -3713.8).buffer(2.8)
        if not geo_box.intersects(zone_bldg):
            self.geolocation = (-1786.1, -3713.8)
            self.solids.append(geo_box)

        abs_box = footprint(-1733.1, -3894.6, -0.25, 4.9, 3.3)
        if not abs_box.intersects(zone_bldg):
            self.abstracta = (-1733.1, -3894.6)
            self.solids.append(abs_box)

        ic_box = Point(-2002.0, -3549.6).buffer(5.3)
        if not ic_box.intersects(zone_bldg):
            self.inner_child = (-2002.0, -3549.6)
            self.solids.append(ic_box)

        amp_box = footprint(-1805.0, -3912.0, 0.30, 12.0, 8.5)
        if not amp_box.intersects(zone_bldg) and amp_box.distance(g_start) > 6.0:
            self.amphitheatre = (-1805.0, -3912.0, 0.30)
            self.solids.append(amp_box)

        # 3. Cloud Park (Парк Облаков): Rotonda, Canyon, Floating Gardens & art sculptures.
        rot_box = Point(-1034.9, -4284.2).buffer(12.0)
        if not rot_box.intersects(zone_bldg) and rot_box.distance(c_start) > 6.0:
            self.rotonda = (-1034.9, -4284.2)
            self.solids.append(Point(-1034.9, -4284.2).buffer(5.4))

        can_box = footprint(-979.8, -4433.6, 0.20, 5.8, 6.4)
        if not can_box.intersects(zone_bldg):
            self.canyon = (-979.8, -4433.6)
            self.solids.append(can_box)

        fg_box = footprint(-1107.8, -4480.1, -0.15, 5.0, 3.2)
        if not fg_box.intersects(zone_bldg):
            self.floating = (-1107.8, -4480.1)
            self.solids.append(fg_box)

        for sx, sz, tint in (
            (-1170.6, -3949.1, (148, 128, 98)),   # Мать Земля
            (-1091.0, -4445.1, (186, 174, 152)),  # Эмпатия
            (-986.3, -4249.1, (82, 88, 96)),      # Кроличья нора
        ):
            sb = Point(sx, sz).buffer(2.4)
            if not sb.intersects(zone_bldg):
                self.sculptures.append((sx, sz, tint))
                self.solids.append(sb)

        # 4. Japanese Garden Karamon Gate & stone lanterns (strictly on dry ground).
        kg_box = footprint(-1395.0, -4020.0, 1.48, 3.4, 1.3)
        if not kg_box.intersects(forbid) and kg_box.distance(j_start) > 4.0:
            self.karamon = (-1395.0, -4020.0, 1.48)
            for side in (-2.4, 2.4):
                px = -1395.0 + math.cos(1.48) * side
                pz = -4020.0 + math.sin(1.48) * side
                self.solids.append(Point(px, pz).buffer(0.45))

        for lx, lz in (
            (-1402.0, -4013.0), (-1402.0, -4026.0), (-1382.0, -4015.0), (-1362.0, -4016.0),
            (-1342.0, -4022.0), (-1322.0, -4032.0), (-1282.0, -4055.0),
        ):
            lp = Point(lx, lz).buffer(0.35)
            if not lp.intersects(forbid) and lp.distance(j_start) > 2.5:
                self.lanterns.append((lx, lz))
                self.solids.append(lp)

        # 5. Park Steles ("ПАРК КРАСНОДАР", "ЯПОНСКИЙ САД", "ПАРК ОБЛАКОВ") strictly on dry land.
        for sx, sz, rot, off, st_ref in (
            (-1846.0, -3966.0, 0.45, 0, g_start),
            (-1400.0, -4008.0, 0.25, 2, j_start),
            (-1090.0, -4268.0, 0.35, 11, c_start),
        ):
            sb = footprint(sx, sz, rot, 2.2, 0.45)
            if not sb.intersects(forbid) and sb.distance(st_ref) > 2.5:
                self.steles.append((sx, sz, rot, off))
                self.solids.append(sb)

        # 6. Modern LED bollards, benches, bins, lamps, spruces, and plane trees.
        for bx, bz in (
            (-1814.0, -3970.0), (-1814.0, -3986.0), (-1790.0, -3970.0), (-1790.0, -3986.0),
            (-1766.0, -3972.0), (-1766.0, -3990.0), (-1058.0, -4278.0), (-1058.0, -4290.0),
            (-1048.0, -4278.0), (-1048.0, -4290.0), (-1016.0, -4335.0), (-1004.0, -4375.0),
        ):
            bp = Point(bx, bz).buffer(0.22)
            if not bp.intersects(forbid) and bp.distance(g_start) > 2.5 and bp.distance(c_start) > 2.5:
                self.bollards.append((bx, bz))

        for bx, bz, rot in (
            (-1810.0, -3988.0, 0.0), (-1785.0, -3992.0, 0.0),
            (-1756.0, -3996.0, 0.4), (-1705.0, -3992.0, -0.4),
            (-1742.0, -3952.0, math.pi), (-1718.0, -3952.0, math.pi),
            (-1752.0, -3895.0, math.pi / 2), (-1775.0, -3730.0, 0.0),
            (-1054.0, -4294.0, 0.0), (-1020.0, -4266.0, math.pi), (-1020.0, -4302.0, 0.0),
        ):
            bb = footprint(bx, bz, rot, 0.96, 0.34)
            if (not bb.intersects(forbid) and bb.distance(g_start) > 2.5 and bb.distance(c_start) > 2.5
                    and not any(bb.intersects(s) for s in self.solids)):
                self.benches.append((bx, bz, rot))
                self.bins.append((bx + math.cos(rot) * 1.35, bz + math.sin(rot) * 1.35, rot))
                self.solids.append(bb)

        for lx, lz in (
            (-1855.0, -3982.0), (-1812.0, -3968.0), (-1766.0, -3966.0), (-1710.0, -3966.0),
            (-1730.0, -3932.0), (-1755.0, -3880.0), (-1778.0, -3790.0), (-1795.0, -3725.0),
            (-1078.0, -4274.0), (-1078.0, -4294.0), (-1012.0, -4264.0), (-1012.0, -4304.0),
            (-995.0, -4410.0), (-1088.0, -4470.0),
        ):
            lp = Point(lx, lz).buffer(0.26)
            if not lp.intersects(forbid):
                self.lamps.append((lx, lz))
                self.solids.append(lp)

        for sx, sz in (
            (-1848.0, -3995.0), (-1760.0, -4012.0), (-1695.0, -4005.0),
            (-1705.0, -3938.0), (-1465.0, -4004.0), (-1415.0, -4038.0), (-1345.0, -3995.0),
            (-1062.0, -4262.0), (-1062.0, -4306.0), (-1012.0, -4256.0), (-1012.0, -4312.0),
        ):
            sp = Point(sx, sz).buffer(0.55)
            if not sp.intersects(forbid):
                self.spruces.append((sx, sz))
                self.solids.append(sp)

        for tx, tz in (
            (-1880.0, -3955.0), (-1842.0, -3945.0), (-1762.0, -3925.0), (-1700.0, -3900.0),
            (-1765.0, -3840.0), (-1775.0, -3765.0), (-1385.0, -4035.0), (-1305.0, -4018.0),
            (-1090.0, -4272.0), (-1090.0, -4296.0), (-998.0, -4355.0), (-1032.0, -4395.0),
        ):
            tp = Point(tx, tz).buffer(0.45)
            if not tp.intersects(forbid) and not any(tp.intersects(s) for s in self.solids):
                self.trees.append((tx, tz, 1.15, PLANE_TREE))

        # 7. Transit stops along Vostochno-Kruglikovskaya St near Stadium & Park.
        for sx, sz, shead, sig_off in GALITSKY_STOPS:
            sbox = footprint(sx, sz, shead, 0.72, 2.25)
            if not sbox.intersects(forbid) and city.covers(sbox):
                self.stops.append((sx, sz, shead, sig_off))
                self.solids.append(sbox)

    def vegetation(self, trees):
        trees.extend(self.trees)

    def bake(self, mesh, area, terrain, sign_row, rows):
        # Architectural evening crown & colonnade lighting on Stadium Krasnodar.
        if self.stadium is not None and area.intersects(self.stadium):
            stadium_lighting(mesh, self.stadium, area, terrain)
        if self.ryotei is not None and area.intersects(self.ryotei):
            ryotei_facade_trim(mesh, self.ryotei, area, terrain)

        # Storefronts around Stadium & Vostochno-Kruglikovskaya.
        for sx, sz, nx, nz, width, offset, awning in self.items:
            if area.covers(Point(sx, sz)):
                _bake_storefront(mesh, sx, sz, nx, nz, width, sign_row + offset, rows, awning, terrain)

        # Landmark facade signs.
        for poly, target, offset, w, h, rgb, z_lift in (
            (self.stadium, Point(-1880.0, -3960.0), 1, 18.0, 2.4, (196, 204, 208), 11.5),
            (self.cafe_162, Point(-1920.0, -3890.0), 3, 6.0, 0.9, (48, 40, 36), 3.4),
            (self.tickets, Point(-2020.0, -3890.0), 4, 6.8, 0.9, (36, 92, 62), 3.4),
            (self.ryotei, Point(-1410.0, -4020.0), 5, 6.4, 0.9, (78, 44, 36), 3.6),
            (self.kissaten, Point(-1378.0, -4040.0), 6, 6.0, 0.9, (52, 42, 36), 3.4),
            (self.tea_house, Point(-1265.0, -4090.0), 7, 5.4, 0.85, (64, 84, 62), 3.4),
            (self.noh_theatre, Point(-1255.0, -4055.0), 8, 5.8, 0.9, (38, 54, 72), 4.0),
            (self.la_rosee, Point(-1035.0, -4160.0), 12, 6.2, 0.9, (148, 86, 96), 3.6),
            (self.ice_cream, Point(-1570.0, -3950.0), 13, 5.6, 0.85, (144, 78, 48), 3.4),
        ):
            if poly is not None and area.intersects(poly):
                ring = list(poly.exterior.coords)
                best = None
                for i in range(len(ring) - 1):
                    a, b = ring[i], ring[i + 1]
                    if math.dist(a, b) < 4.5:
                        continue
                    mx, mz = (a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0
                    d = Point(mx, mz).distance(target)
                    if best is None or d < best[0]:
                        best = (d, a, b, mx, mz)
                if best is not None:
                    _, a, b, mx, mz = best
                    if area.covers(Point(mx, mz)):
                        length = math.dist(a, b)
                        tx, tz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
                        nx, nz = tz, -tx
                        if poly.contains(Point(mx + nx * 0.4, mz + nz * 0.4)):
                            nx, nz = -nx, -nz
                        my = terrain.height(mx, mz) + z_lift
                        sign_panel(mesh, (mx + nx * 0.24, my, mz + nz * 0.24), (nx, nz),
                                   w, h, sign_row + offset, rows, rgb)

        if self.fountain is not None and area.covers(Point(self.fountain)):
            infinity_fountain(mesh, *self.fountain, terrain)
        if self.bougainvillea is not None and area.covers(Point(self.bougainvillea)):
            bougainvillea_fountain(mesh, *self.bougainvillea, terrain)
        for wx, wz, wh in self.water_walls:
            if area.covers(Point(wx, wz)):
                water_wall(mesh, wx, wz, wh, terrain)
        if self.fountain_alley is not None and area.covers(Point(self.fountain_alley[:2])):
            fountain_alley(mesh, *self.fountain_alley, terrain)
        if self.overlook is not None and area.covers(Point(self.overlook)):
            overlook_deck(mesh, *self.overlook, terrain)
        if self.geolocation is not None and area.covers(Point(self.geolocation)):
            geolocation_pin(mesh, *self.geolocation, terrain)
        if self.abstracta is not None and area.covers(Point(self.abstracta)):
            abstracta_sculpture(mesh, *self.abstracta, terrain)
        if self.inner_child is not None and area.covers(Point(self.inner_child)):
            inner_child_sculptures(mesh, *self.inner_child, terrain)
        if self.amphitheatre is not None and area.covers(Point(self.amphitheatre[:2])):
            amphitheatre(mesh, *self.amphitheatre, terrain)
        if self.karamon is not None and area.covers(Point(self.karamon[:2])):
            karamon_gate(mesh, *self.karamon, terrain)
        if self.rotonda is not None and area.covers(Point(self.rotonda)):
            cloud_rotonda(mesh, *self.rotonda, terrain)
        if self.canyon is not None and area.covers(Point(self.canyon)):
            canyon_cascade(mesh, *self.canyon, terrain)
        if self.floating is not None and area.covers(Point(self.floating)):
            floating_gardens(mesh, *self.floating, terrain)
        for sx, sz, tint in self.sculptures:
            if area.covers(Point(sx, sz)):
                modern_sculpture(mesh, sx, sz, tint, terrain)

        for sx, sz, rot, offset in self.steles:
            if area.covers(Point(sx, sz)):
                at = frame(sx, terrain.height(sx, sz), sz, rot)
                box_part(mesh, at, -2.0, 2.0, -0.5, 0.36, -0.36, 0.36, TRAVERTINE)
                box_part(mesh, at, -1.78, 1.78, 0.36, 2.52, -0.18, 0.18, DARK_STEEL, 1)
                nx, nz = math.sin(rot), math.cos(rot)
                sign_panel(mesh, (sx + nx * 0.21, terrain.height(sx, sz) + 1.48, sz + nz * 0.21),
                           (nx, nz), 3.3, 1.2, sign_row + offset, rows, (54, 74, 60))

        for sx, sz, shead, sig_off in self.stops:
            if area.covers(Point(sx, sz)):
                stop_shelter(mesh, sx, sz, shead, sign_row + sig_off, rows, terrain)
        for bx, bz, rot in self.benches:
            if area.covers(Point(bx, bz)):
                bench(mesh, bx, bz, rot, terrain)
        for ux, uz, rot in self.bins:
            if area.covers(Point(ux, uz)):
                litter_bin(mesh, ux, uz, rot, terrain)
        for lx, lz in self.lamps:
            if area.covers(Point(lx, lz)):
                park_lamp(mesh, lx, lz, terrain)
        for bx, bz in self.bollards:
            if area.covers(Point(bx, bz)):
                led_bollard(mesh, bx, bz, terrain)
        for lx, lz in self.lanterns:
            if area.covers(Point(lx, lz)):
                stone_lantern(mesh, lx, lz, terrain)
        for sx, sz in self.spruces:
            if area.covers(Point(sx, sz)):
                spruce_tree(mesh, sx, sz, terrain)

    def galitsky_traffic(self):
        return dict(roads=[GALITSKY_ROAD], walks=[GALITSKY_WALK])

    def japanese_traffic(self):
        return dict(roads=[], walks=[JAPANESE_WALK])

    def cloud_traffic(self):
        return dict(roads=[], walks=[CLOUD_WALK])
