"""Chistyakovskaya Grove (Pervomaysky Park) and Severnaya Street bridge corridor connecting Krasnaya St to Stadium Krasnodar."""

import math

from shapely.geometry import LineString, Point
from shapely.ops import unary_union

from city_center import (DARK_STEEL, GOLD, GRANITE, LAMP_GLOBE, SPRUCE, STONE, WARM_WOOD, WATER_BLUE,
                         bench, litter_bin, park_lamp, playground_set, spruce_tree, stop_shelter)
from city_greenery import PLANE_TREE
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import sign_panel


KUBGTU = 98447988
CHISTYAKOVSKAYA_START = [-4118.0, -4648.0, 1.52]
SEVERNAYA_START = [-4420.0, -3238.0, 1.38]

DARK_GLASS = (54, 88, 102)
ARCH_CREAM = (224, 218, 202)
FLAME = (242, 138, 44)

SEVERNAYA_AXIS = LineString([
    (-6000.0, -3602.8), (-5600.0, -3512.1), (-5200.0, -3413.0), (-4800.0, -3324.5),
    (-4400.0, -3243.0), (-4000.0, -3155.1), (-3200.0, -2979.7), (-2800.0, -2998.6),
    (-2400.0, -2879.0),
])

LANDMARK_SIGNS = (
    dict(name="ЧИСТЯКОВСКАЯ РОЩА", crossStreet="ул. Колхозная", kind="square"),
    dict(name="КНИЖНЫЙ РЫНОК", crossStreet="Чистяковская роща", kind="shop"),
    dict(name="КУБГТУ · ПОЛИТЕХ", crossStreet="ул. Московская, 2", kind="university"),
    dict(name="УЛИЦА СЕВЕРНАЯ", crossStreet="ОСТАНОВКА", kind="stop"),
    dict(name="УЛИЦА САДОВАЯ", crossStreet="ОСТАНОВКА", kind="stop"),
    dict(name="СЕВЕРНЫЕ МОСТЫ", crossStreet="ОСТАНОВКА", kind="stop"),
    dict(name="ЧИСТЯКОВСКАЯ РОЩА", crossStreet="ОСТАНОВКА", kind="stop"),
)

# 20 real OSM-verified storefronts along Severnaya St (connecting Krasnaya St east to Stadium).
STOREFRONTS = (
    (32601741, -5153.3, -3435.1, "КРЕДИТ ЕВРОПА", "БАНК", "vtb", (28, 72, 146)),
    (43468438, -5114.2, -3425.8, "ВТБ", "БАНК", "vtb", (22, 68, 152)),
    (43468440, -5060.7, -3363.6, "СПОРТМАСТЕР", "СПОРТТОВАРЫ", "ozon", (24, 92, 186)),
    (43468437, -4995.2, -3343.9, "ВЫСШАЯ ЛИГА", "СПОРТ", "dodo", (204, 92, 28)),
    (100278349, -4973.7, -3394.2, "GYROS ORIGINAL", "КАФЕ", "fastfood", (174, 64, 34)),
    (93488699, -4930.0, -3331.1, "КОМУС", "КАНЦТОВАРЫ", "shop", (44, 78, 114)),
    (49833394, -4861.0, -3366.9, "ПРОМСВЯЗЬБАНК", "ОТДЕЛЕНИЕ", "dodo", (198, 88, 32)),
    (93488683, -4815.0, -3353.5, "DIM COFFEE", "КОФЕЙНЯ", "coffee", (48, 40, 36)),
    (204498854, -4766.6, -3304.4, "ПЕРВОМАЙСКИЙ", "БАНК", "bank", (44, 74, 116)),
    (102796787, -4702.2, -3272.9, "АБСОЛЮТ БАНК", "ОТДЕЛЕНИЕ", "dodo", (196, 86, 30)),
    (204497458, -4561.4, -3256.3, "LASER HOUSE", "КРАСОТА", "beauty", (152, 48, 86)),
    (49833409, -4460.3, -3227.0, "WILDBERRIES", "ПУНКТ ВЫДАЧИ", "magnit", (156, 36, 128)),
    (49833414, -4355.2, -3209.3, "UNIQUE", "ОПТИКА", "optics", (38, 76, 112)),
    (99754663, -4303.5, -3247.8, "АТЛАНТ", "СПОРТ", "shop", (42, 74, 108)),
    (43464921, -4229.7, -3223.6, "СБЕРБАНК", "ОТДЕЛЕНИЕ", "sber", (30, 128, 62)),
    (98899220, -4175.6, -3239.1, "ПЯТЁРОЧКА", "СУПЕРМАРКЕТ", "magnit-red", (186, 38, 36)),
    (727240087, -4113.7, -3156.1, "DIM COFFEE", "КОФЕЙНЯ", "coffee", (48, 40, 36)),
    (1346012030, -3825.6, -3094.1, "OZON", "ПУНКТ ВЫДАЧИ", "ozon", (24, 88, 198)),
    (448989172, -3710.5, -3110.4, "ЛАКИ ФАРМА", "АПТЕКА", "pharmacy-green", (34, 122, 82)),
    (101998979, -3322.0, -3039.9, "OLD SCHOOL BAR", "БАР", "restaurant", (72, 42, 36)),
)

SIGNS = LANDMARK_SIGNS + tuple(
    dict(name=name, crossStreet=sub, kind=kind)
    for _, _, _, name, sub, kind, _ in STOREFRONTS
)

STOPS = (
    (-5020.0, -3365.0, -1.78, 3),
    (-4380.0, -3228.0, -1.78, 4),
    (-3455.0, -3025.0, -1.78, 5),
    (-4185.0, -4645.0, 1.55, 6),
)

SEVERNAYA_ROAD = [
    [-4620.0, -3290.0], [-4420.0, -3246.0], [-4220.0, -3204.0], [-4020.0, -3160.0],
]
SEVERNAYA_WALK = [
    [-4500.0, -3232.0], [-4425.0, -3218.0], [-4340.0, -3200.0],
]
GROVE_ROAD = [
    [-4225.0, -4560.0], [-4215.0, -4648.0], [-4205.0, -4740.0],
]
GROVE_WALK = [
    [-4145.0, -4648.0], [-4090.0, -4648.0], [-4030.0, -4648.0], [-3980.0, -4620.0],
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
        d_out = Point(mx + nx * 3.0, mz + nz * 3.0).distance(SEVERNAYA_AXIS)
        d_mid = Point(mx, mz).distance(SEVERNAYA_AXIS)
        score = d_poi + (-5.0 if d_out < d_mid else 6.0)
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


def grove_arch(mesh, ax, az, heading, sign_row, rows, terrain):
    """Classic white colonnade entrance arch of Chistyakovskaya Grove."""
    y = terrain.height(ax, az)
    at = frame(ax, y, az, heading)
    for sx in (-3.6, -2.5, 2.5, 3.6):
        box_part(mesh, at, sx - 0.32, sx + 0.32, -0.6, 0.55, -0.32, 0.32, GRANITE)
        box_part(mesh, at, sx - 0.24, sx + 0.24, 0.55, 4.45, -0.24, 0.24, ARCH_CREAM)
    box_part(mesh, at, -4.3, 4.3, 4.40, 5.55, -0.58, 0.58, ARCH_CREAM)
    box_part(mesh, at, -4.5, 4.5, 5.55, 5.82, -0.68, 0.68, STONE)
    nx, nz = math.sin(heading), math.cos(heading)
    sign_panel(mesh, (ax + nx * 0.62, y + 4.98, az + nz * 0.62), (nx, nz),
               5.4, 0.92, sign_row, rows, (54, 74, 60))


def grove_fountain(mesh, fx, fz, terrain):
    y = min(terrain.height(fx + dx, fz + dz) for dx in (-4.5, 0.0, 4.5) for dz in (-4.5, 0.0, 4.5)) + 0.18
    sides = 16
    r = 4.5
    for i in range(sides):
        a0 = i * math.tau / sides
        a1 = (i + 1) * math.tau / sides
        am = (a0 + a1) / 2
        seg_w = r * math.sin(math.pi / sides)
        sat = frame(fx + math.cos(am) * (r - 0.25), y, fz + math.sin(am) * (r - 0.25), am + math.pi / 2)
        box_part(mesh, sat, -seg_w - 0.04, seg_w + 0.04, -1.2, 0.62, -0.28, 0.28, GRANITE)
        box_part(mesh, sat, -seg_w - 0.05, seg_w + 0.05, 0.62, 0.74, -0.32, 0.32, STONE)
    fat = frame(fx, y, fz, 0.0)
    box_part(mesh, fat, -3.6, 3.6, 0.42, 0.54, -3.6, 3.6, WATER_BLUE, 3)
    box_part(mesh, fat, -0.95, 0.95, 0.45, 1.55, -0.95, 0.95, STONE)
    box_part(mesh, fat, -0.22, 0.22, 1.55, 2.95, -0.22, 0.22, (176, 218, 232), 3)


def memorial_obelisk(mesh, mx, mz, terrain):
    """Granite memorial obelisk & eternal flame in Chistyakovskaya Grove."""
    y = terrain.height(mx, mz)
    at = frame(mx, y, mz, 0.0)
    box_part(mesh, at, -3.4, 3.4, -0.8, 0.36, -3.4, 3.4, GRANITE)
    box_part(mesh, at, -1.4, 1.4, 0.36, 1.65, -1.4, 1.4, (112, 58, 52))
    box_part(mesh, at, -0.78, 0.78, 1.65, 6.80, -0.78, 0.78, GRANITE)
    box_part(mesh, at, -0.45, 0.45, 6.80, 7.60, -0.45, 0.45, GOLD, 77)
    box_part(mesh, at, -0.42, 0.42, 0.36, 0.68, 1.85, 2.65, DARK_STEEL, 1)
    box_part(mesh, at, -0.18, 0.18, 0.68, 1.25, 2.08, 2.42, FLAME, 77)


def book_kiosk(mesh, kx, kz, heading, terrain):
    y = terrain.height(kx, kz)
    at = frame(kx, y, kz, heading)
    box_part(mesh, at, -1.9, 1.9, -0.4, 2.35, -1.1, 1.1, WARM_WOOD)
    box_part(mesh, at, -2.1, 2.1, 2.30, 2.55, -1.35, 1.35, (48, 78, 62), 1)
    box_part(mesh, at, -1.5, 1.5, 0.95, 1.95, 1.06, 1.16, DARK_GLASS, 3)


class ChistyakovskayaAndSevernaya:
    def __init__(self, buildings, city, roads, rails):
        by_id = {identity: shape for identity, _, shape in buildings}
        self.kubgtu = by_id.get(KUBGTU)

        self.walks = []
        self.pads = []
        self.solids = []
        self.stops = []
        self.items = []
        self.benches = []
        self.bins = []
        self.lamps = []
        self.spruces = []
        self.trees = []
        self.kiosks = []
        self.playgrounds = []
        self.arch = None
        self.fountain = None
        self.memorial = None

        zone_bldg = unary_union([s for _, _, s in buildings if -5400 < s.bounds[0] < -2400 and s.bounds[1] < -2600])
        zone_road = unary_union([s for s in roads if -5400 < s.bounds[0] < -2400 and s.bounds[1] < -2600])
        forbid = zone_bldg.union(zone_road)

        c_start = Point(CHISTYAKOVSKAYA_START[:2])

        # 1. Real OSM storefronts along Severnaya St.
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

        # 2. Chistyakovskaya Grove central promenade, arch, fountain, memorial, book market & playground.
        main_alley = LineString([(-4175.0, -4648.0), (-3960.0, -4648.0)]).buffer(4.8, cap_style="flat")
        cross_alley = LineString([(-4078.0, -4560.0), (-4078.0, -4735.0)]).buffer(4.0, cap_style="flat")
        rotunda = Point(-4078.0, -4648.0).buffer(14.5)
        paved = main_alley.union(cross_alley).union(rotunda).intersection(city).difference(zone_bldg)
        if not paved.is_empty:
            self.walks.append(paved)

        # Entrance arch just east of start point looking down the main grove alley.
        arch_box = footprint(-4104.0, -4648.0, -math.pi / 2, 4.4, 0.7)
        if not arch_box.intersects(zone_bldg) and arch_box.distance(c_start) > 4.0:
            self.arch = (-4104.0, -4648.0, -math.pi / 2)
            for side in (-3.1, 3.1):
                self.solids.append(Point(-4104.0, -4648.0 + side).buffer(0.8))

        f_box = Point(-4078.0, -4648.0).buffer(4.8)
        if not f_box.intersects(zone_bldg) and f_box.distance(c_start) > 4.0:
            self.fountain = (-4078.0, -4648.0)
            self.solids.append(f_box)

        m_box = Point(-4022.0, -4648.0).buffer(3.6)
        if not m_box.intersects(zone_bldg):
            self.memorial = (-4022.0, -4648.0)
            self.solids.append(m_box)

        # Book market wooden kiosks along the northern grove alley.
        for kx, kz, rot in ((-4088.0, -4612.0, math.pi / 2), (-4088.0, -4600.0, math.pi / 2),
                            (-4068.0, -4612.0, -math.pi / 2), (-4068.0, -4600.0, -math.pi / 2)):
            kb = footprint(kx, kz, rot, 2.0, 1.2)
            if not kb.intersects(forbid) and not any(kb.intersects(s) for s in self.solids):
                self.kiosks.append((kx, kz, rot))
                self.solids.append(kb)

        # Grove children's playground.
        pg_pad = footprint(-4078.0, -4695.0, 0.0, 4.2, 4.0)
        if not pg_pad.intersects(forbid):
            self.pads.append(pg_pad)
            self.playgrounds.append((-4078.0, -4695.0, 0.0))
            self.solids.append(footprint(-4078.0, -4695.0, 0.0, 3.6, 3.3))

        for bx, bz, rot in (
            (-4095.0, -4638.0, math.pi), (-4095.0, -4658.0, 0.0),
            (-4060.0, -4638.0, math.pi), (-4060.0, -4658.0, 0.0),
            (-4040.0, -4641.0, math.pi), (-4040.0, -4655.0, 0.0),
            (-4085.0, -4674.0, math.pi / 2), (-4071.0, -4674.0, -math.pi / 2),
        ):
            bb = footprint(bx, bz, rot, 0.96, 0.34)
            if not bb.intersects(forbid) and bb.distance(c_start) > 2.5 and not any(bb.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, rot))
                self.bins.append((bx + math.cos(rot) * 1.35, bz + math.sin(rot) * 1.35, rot))
                self.solids.append(bb)

        for lx, lz in (
            (-4112.0, -4640.0), (-4112.0, -4656.0), (-4090.0, -4636.0), (-4090.0, -4660.0),
            (-4066.0, -4636.0), (-4066.0, -4660.0), (-4036.0, -4640.0), (-4036.0, -4656.0),
        ):
            lp = Point(lx, lz).buffer(0.26)
            if not lp.intersects(forbid):
                self.lamps.append((lx, lz))
                self.solids.append(lp)

        for sx, sz in (
            (-4110.0, -4634.0), (-4110.0, -4662.0), (-4022.0, -4636.0), (-4022.0, -4660.0),
        ):
            sp = Point(sx, sz).buffer(0.55)
            if not sp.intersects(forbid):
                self.spruces.append((sx, sz))
                self.solids.append(sp)

        for tx, tz in (
            (-4135.0, -4636.0), (-4135.0, -4660.0), (-4050.0, -4630.0), (-4050.0, -4666.0),
            (-4005.0, -4636.0), (-4005.0, -4660.0),
        ):
            tp = Point(tx, tz).buffer(0.45)
            if not tp.intersects(forbid) and not any(tp.intersects(s) for s in self.solids):
                self.trees.append((tx, tz, 1.15, PLANE_TREE))

        # 3. Transit stops along Severnaya St & Chistyakovskaya Grove.
        for sx, sz, shead, sig_off in STOPS:
            sbox = footprint(sx, sz, shead, 0.72, 2.25)
            if not sbox.intersects(forbid) and city.covers(sbox):
                self.stops.append((sx, sz, shead, sig_off))
                self.solids.append(sbox)

    def vegetation(self, trees):
        trees.extend(self.trees)

    def bake(self, mesh, area, terrain, sign_row, rows):
        for sx, sz, nx, nz, width, offset, awning in self.items:
            if area.covers(Point(sx, sz)):
                _bake_storefront(mesh, sx, sz, nx, nz, width, sign_row + offset, rows, awning, terrain)

        if self.kubgtu is not None and area.intersects(self.kubgtu):
            ring = list(self.kubgtu.exterior.coords)
            best = None
            target = Point(-4050.0, -4320.0)
            for i in range(len(ring) - 1):
                a, b = ring[i], ring[i + 1]
                if math.dist(a, b) < 8.0:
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
                    if self.kubgtu.contains(Point(mx + nx * 0.4, mz + nz * 0.4)):
                        nx, nz = -nx, -nz
                    my = terrain.height(mx, mz) + 6.4
                    sign_panel(mesh, (mx + nx * 0.24, my, mz + nz * 0.24), (nx, nz),
                               12.0, 1.6, sign_row + 2, rows, (28, 57, 94))

        if self.arch is not None and area.covers(Point(self.arch[:2])):
            grove_arch(mesh, *self.arch, sign_row + 0, rows, terrain)
        if self.fountain is not None and area.covers(Point(self.fountain)):
            grove_fountain(mesh, *self.fountain, terrain)
        if self.memorial is not None and area.covers(Point(self.memorial)):
            memorial_obelisk(mesh, *self.memorial, terrain)
        for kx, kz, rot in self.kiosks:
            if area.covers(Point(kx, kz)):
                book_kiosk(mesh, kx, kz, rot, terrain)
        for px, pz, phead in self.playgrounds:
            if area.covers(Point(px, pz)):
                playground_set(mesh, px, pz, phead, terrain)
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
        for sx, sz in self.spruces:
            if area.covers(Point(sx, sz)):
                spruce_tree(mesh, sx, sz, terrain)

    def chistyakovskaya_traffic(self):
        return dict(roads=[GROVE_ROAD], walks=[GROVE_WALK])

    def severnaya_traffic(self):
        return dict(roads=[SEVERNAYA_ROAD], walks=[SEVERNAYA_WALK])
