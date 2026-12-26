"""Stadium Krasnodar, Park Krasnodar (Galitsky Park), Japanese Garden, and Vostochno-Kruglikovskaya details."""

import math

from shapely.geometry import LineString, Point
from shapely.ops import unary_union

from city_center import (DARK_STEEL, GOLD, GRANITE, LAMP_GLOBE, SPRUCE, STONE, WARM_WOOD, WATER_BLUE,
                         bench, litter_bin, park_lamp, spruce_tree, stop_shelter)
from city_greenery import PLANE_TREE
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import sign_panel


STADIUM = 6390568
CAFE_162 = 527246491
TICKETS = 527246492
RYOTEI = 1183448656
KISSATEN = 1183448661
TEA_HOUSE = 1168004511
NOH_THEATRE = 1183448646

GALITSKY_START = [-1826.0, -3978.0, 1.38]
JAPANESE_START = [-1410.0, -4016.0, -1.55]

TRAVERTINE = (222, 212, 192)
TRAVERTINE_DARK = (176, 166, 148)
CHROME = (206, 214, 222)
CEDAR = (128, 76, 46)
ROOF_DARK = (46, 52, 58)
VERMILION = (176, 52, 42)
DARK_GLASS = (54, 88, 102)

SIGNS = (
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
    [-1470.0, -4025.0], [-1420.0, -4020.0], [-1365.0, -4010.0], [-1310.0, -4035.0], [-1255.0, -4065.0],
]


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
    # Illuminated perimeter water ring jets.
    for i in range(12):
        a = i * math.tau / 12
        ux, uz = math.cos(a) * 4.8, math.sin(a) * 4.8
        box_part(mesh, cat, ux - 0.16, ux + 0.16, 1.10, 2.55, uz - 0.16, uz + 0.16, (176, 218, 232), 3)
        box_part(mesh, cat, ux - 0.20, ux + 0.20, 1.08, 1.24, uz - 0.20, uz + 0.20, LAMP_GLOBE, 77)


def geolocation_pin(mesh, gx, gz, terrain):
    """Iconic mirror-steel Geolocation Pin sculpture in Park Krasnodar."""
    y = terrain.height(gx, gz)
    at = frame(gx, y, gz, 0.35)
    box_part(mesh, at, -2.6, 2.6, -0.8, 0.24, -2.6, 2.6, TRAVERTINE)
    # Tapered gleaming pin stem + ring head.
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
    # 5 stepped travertine seating tiers.
    for tier in range(5):
        w = 7.5 + tier * 1.4
        z0 = -2.0 - tier * 1.55
        h = 0.45 + tier * 0.48
        box_part(mesh, at, -w, w, -1.4, h, z0 - 1.35, z0, TRAVERTINE if tier % 2 == 0 else TRAVERTINE_DARK)
        box_part(mesh, at, -w + 0.5, w - 0.5, h - 0.06, h + 0.04, z0 - 0.12, z0 + 0.02, LAMP_GLOBE, 77)
    # Wide black cinema screen facing the seating tiers.
    box_part(mesh, at, -6.2, 6.2, -0.8, 0.55, 6.8, 7.6, GRANITE)
    box_part(mesh, at, -5.8, 5.8, 0.55, 5.45, 7.0, 7.4, DARK_STEEL, 1)
    box_part(mesh, at, -5.4, 5.4, 0.95, 5.05, 6.94, 7.02, (46, 78, 104), 3)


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
    # Twin warm paper lanterns hanging under the eaves.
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
    def __init__(self, buildings, city, roads, rails):
        by_id = {identity: shape for identity, _, shape in buildings}
        self.stadium = by_id.get(STADIUM)
        self.cafe_162 = by_id.get(CAFE_162)
        self.tickets = by_id.get(TICKETS)
        self.ryotei = by_id.get(RYOTEI)
        self.kissaten = by_id.get(KISSATEN)
        self.tea_house = by_id.get(TEA_HOUSE)
        self.noh_theatre = by_id.get(NOH_THEATRE)

        self.walks = []
        self.solids = []
        self.stops = []
        self.benches = []
        self.bins = []
        self.lamps = []
        self.lanterns = []
        self.spruces = []
        self.trees = []
        self.steles = []
        self.fountain = None
        self.geolocation = None
        self.abstracta = None
        self.inner_child = None
        self.amphitheatre = None
        self.karamon = None

        zone_bldg = unary_union([s for _, _, s in buildings if -2400 < s.bounds[0] < -900 and s.bounds[1] < -3200])
        zone_road = unary_union([s for s in roads if -2400 < s.bounds[0] < -900 and s.bounds[1] < -3200])
        forbid = zone_bldg.union(zone_road)

        g_start = Point(GALITSKY_START[:2])
        j_start = Point(JAPANESE_START[:2])

        # 1. Travertine promenades connecting Stadium, Infinity Fountain, Amphitheatre, and Japanese Garden.
        prom = LineString([
            (-1965.0, -3920.0), (-1830.0, -3975.0), (-1730.6, -3981.7),
            (-1733.1, -3894.6), (-1786.1, -3713.8),
        ]).buffer(6.5, cap_style="flat")
        j_path = LineString([
            (-1560.0, -4020.0), (-1450.0, -4024.0), (-1365.0, -4015.0), (-1260.0, -4065.0),
        ]).buffer(4.2, cap_style="flat")
        plaza = Point(-1730.6, -3981.7).buffer(24.0).union(prom).union(j_path)
        paved = plaza.intersection(city).difference(zone_bldg)
        if not paved.is_empty:
            self.walks.append(paved)

        # 2. Iconic Park Krasnodar monuments & fountains.
        inf_box = Point(-1730.6, -3981.7).buffer(11.0)
        if not inf_box.intersects(zone_bldg) and inf_box.distance(g_start) > 4.0:
            self.fountain = (-1730.6, -3981.7)
            self.solids.append(Point(-1730.6, -3981.7).buffer(10.6))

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

        # 3. Japanese Garden Karamon Gate & stone lanterns.
        kg_box = footprint(-1428.0, -4018.0, 1.35, 3.4, 1.3)
        if not kg_box.intersects(zone_bldg) and kg_box.distance(j_start) > 4.0:
            self.karamon = (-1428.0, -4018.0, 1.35)
            for side in (-2.4, 2.4):
                px = -1428.0 + math.cos(1.35) * side
                pz = -4018.0 + math.sin(1.35) * side
                self.solids.append(Point(px, pz).buffer(0.45))

        for lx, lz in (
            (-1442.0, -4014.0), (-1440.0, -4030.0), (-1398.0, -4012.0), (-1362.0, -4016.0),
            (-1324.0, -4038.0), (-1282.0, -4055.0), (-1248.0, -4085.0),
        ):
            lp = Point(lx, lz).buffer(0.35)
            if not lp.intersects(zone_bldg) and lp.distance(j_start) > 2.5:
                self.lanterns.append((lx, lz))
                self.solids.append(lp)

        # 4. Park Steles ("ПАРК КРАСНОДАР" & "ЯПОНСКИЙ САД").
        for sx, sz, rot, off, st_ref in (
            (-1846.0, -3966.0, 0.45, 0, g_start),
            (-1444.0, -4008.0, 0.25, 2, j_start),
        ):
            sb = footprint(sx, sz, rot, 2.2, 0.45)
            if not sb.intersects(forbid) and sb.distance(st_ref) > 2.5:
                self.steles.append((sx, sz, rot, off))
                self.solids.append(sb)

        # 5. Park benches, bins, warm lamps, spruces, and plane trees.
        for bx, bz, rot in (
            (-1810.0, -3988.0, 0.0), (-1785.0, -3992.0, 0.0),
            (-1756.0, -3996.0, 0.4), (-1705.0, -3992.0, -0.4),
            (-1742.0, -3952.0, math.pi), (-1718.0, -3952.0, math.pi),
            (-1752.0, -3895.0, math.pi / 2), (-1775.0, -3730.0, 0.0),
        ):
            bb = footprint(bx, bz, rot, 0.96, 0.34)
            if not bb.intersects(forbid) and bb.distance(g_start) > 2.5 and not any(bb.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, rot))
                self.bins.append((bx + math.cos(rot) * 1.35, bz + math.sin(rot) * 1.35, rot))
                self.solids.append(bb)

        for lx, lz in (
            (-1855.0, -3982.0), (-1812.0, -3968.0), (-1766.0, -3966.0), (-1710.0, -3966.0),
            (-1730.0, -3932.0), (-1755.0, -3880.0), (-1778.0, -3790.0), (-1795.0, -3725.0),
        ):
            lp = Point(lx, lz).buffer(0.26)
            if not lp.intersects(forbid):
                self.lamps.append((lx, lz))
                self.solids.append(lp)

        for sx, sz in (
            (-1848.0, -3995.0), (-1760.0, -4012.0), (-1695.0, -4005.0),
            (-1705.0, -3938.0), (-1465.0, -4004.0), (-1415.0, -4038.0), (-1345.0, -3995.0),
        ):
            sp = Point(sx, sz).buffer(0.55)
            if not sp.intersects(forbid):
                self.spruces.append((sx, sz))
                self.solids.append(sp)

        for tx, tz in (
            (-1880.0, -3955.0), (-1842.0, -3945.0), (-1762.0, -3925.0), (-1700.0, -3900.0),
            (-1765.0, -3840.0), (-1775.0, -3765.0), (-1385.0, -4035.0), (-1305.0, -4018.0),
        ):
            tp = Point(tx, tz).buffer(0.45)
            if not tp.intersects(forbid) and not any(tp.intersects(s) for s in self.solids):
                self.trees.append((tx, tz, 1.15, PLANE_TREE))

        # 6. Transit stops along Vostochno-Kruglikovskaya St near Stadium & Park.
        for sx, sz, shead, sig_off in GALITSKY_STOPS:
            sbox = footprint(sx, sz, shead, 0.72, 2.25)
            if not sbox.intersects(forbid) and city.covers(sbox):
                self.stops.append((sx, sz, shead, sig_off))
                self.solids.append(sbox)

    def vegetation(self, trees):
        trees.extend(self.trees)

    def bake(self, mesh, area, terrain, sign_row, rows):
        # Landmark facade signs on Stadium, Cafe 1.62, Tickets, and Japanese Garden pavilions.
        for poly, target, offset, w, h, rgb, z_lift in (
            (self.stadium, Point(-1880.0, -3960.0), 1, 18.0, 2.4, (196, 204, 208), 11.5),
            (self.cafe_162, Point(-1920.0, -3890.0), 3, 6.0, 0.9, (48, 40, 36), 3.4),
            (self.tickets, Point(-2020.0, -3890.0), 4, 6.8, 0.9, (36, 92, 62), 3.4),
            (self.ryotei, Point(-1410.0, -4020.0), 5, 6.4, 0.9, (78, 44, 36), 3.6),
            (self.kissaten, Point(-1378.0, -4040.0), 6, 6.0, 0.9, (52, 42, 36), 3.4),
            (self.tea_house, Point(-1265.0, -4090.0), 7, 5.4, 0.85, (64, 84, 62), 3.4),
            (self.noh_theatre, Point(-1255.0, -4055.0), 8, 5.8, 0.9, (38, 54, 72), 4.0),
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
