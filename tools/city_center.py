"""Central Krasnodar (Krasnaya St, Zhukov Square, St. Catherine Cathedral), western stops, and courtyards."""

import math
from random import Random

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from city_courtyard import resident_car
from city_facades import wall_frame
from city_greenery import PLANE_TREE
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import bake_crown, sign_panel


CATHEDRAL = 99668099
MUSICAL_THEATRE = 30988022
START = [-6518.0, -1832.0, 0.10]
SIGNS = (
    dict(name="СКВЕР ЖУКОВА", crossStreet="ул. Красная", kind="square"),
    dict(name="МУЗЫКАЛЬНЫЙ ТЕАТР", crossStreet="Красная, 44", kind="theatre"),
    dict(name="УЛИЦА ТАМАНСКАЯ", crossStreet="ТРАМВАЙ", kind="stop"),
    dict(name="УЛИЦА ШЕВЧЕНКО", crossStreet="ТРАМВАЙ", kind="stop"),
    dict(name="ВИШНЯКОВСКИЙ СКВЕР", crossStreet="ТРАМВАЙ", kind="stop"),
    dict(name="ВОКЗАЛ КРАСНОДАР-1", crossStreet="ОСТАНОВКА", kind="stop"),
    dict(name="УЛИЦА КРАСНАЯ", crossStreet="ЦЕНТР", kind="stop"),
)
STONE = (206, 200, 186)
GRANITE = (146, 144, 138)
DARK_STEEL = (48, 54, 58)
WARM_WOOD = (138, 92, 54)
WATER_BLUE = (56, 126, 144)
GOLD = (224, 188, 76)
LAMP_GLOBE = (234, 214, 160)
SPRUCE = (48, 86, 62)

# Real transit stops along western Stavropolskaya -> Krasnodar-1 -> Krasnaya St: (x, z, heading, sign_offset)
STOPS = (
    (-3122.0, -1527.0, -1.68, 2),
    (-3168.0, -1542.5, 1.46, 2),
    (-3496.0, -1480.0, -1.68, 3),
    (-3524.0, -1497.0, 1.46, 3),
    (-4384.0, -1367.0, -1.68, 4),
    (-4418.0, -1382.0, 1.46, 4),
    (-5136.0, -1298.0, 2.55, 5),
    (-6572.0, -1878.0, 1.65, 6),
)

# Residential courtyard centers along western Stavropolskaya and Center for playgrounds, benches & parked cars.
COURTYARDS = (
    (-2230.0, -1385.0, 0.25),
    (-2875.0, -1622.0, -0.12),
    (-3395.0, -1490.0, -0.12),
    (-4025.0, -1480.0, -0.14),
    (-5820.0, -1515.0, 0.15),
)

KRASNAYA_ROAD = [
    [-6575.0, -2140.0], [-6592.0, -1980.0], [-6608.0, -1860.0],
    [-6635.0, -1720.0], [-6662.0, -1580.0], [-6692.0, -1420.0],
]
KRASNAYA_WALK_E = [[-6558.0, -2060.0], [-6575.0, -1920.0], [-6592.0, -1780.0], [-6615.0, -1640.0]]
ZHUKOV_WALK = [[-6515.0, -1810.0], [-6515.0, -1865.0], [-6515.0, -1925.0]]


def stop_shelter(mesh, x, z, heading, sign_row, rows, terrain):
    y = terrain.height(x, z)
    at = frame(x, y, z, heading)
    steel, roof = (72, 86, 90), (46, 72, 98)
    for v in (-1.9, 1.9):
        box_part(mesh, at, -0.45, -0.35, -0.06, 2.42, v - 0.045, v + 0.045, steel, 1)
    box_part(mesh, at, -0.58, 0.65, 2.34, 2.50, -2.18, 2.18, roof, 1)
    box_part(mesh, at, -0.38, -0.31, 0.36, 2.10, -1.84, 1.84, (104, 146, 152), 3)
    for v in (-1.84, -0.60, 0.64, 1.84):
        box_part(mesh, at, -0.41, -0.29, 0.34, 2.16, v - 0.032, v + 0.032, steel, 1)
    # Wooden bench inside shelter + warm roof light strip.
    for u in (-0.28, -0.16, -0.04):
        box_part(mesh, at, u - 0.045, u + 0.045, 0.45, 0.51, -1.25, 1.25, WARM_WOOD)
    box_part(mesh, at, -0.10, 0.20, 2.29, 2.34, -1.20, 1.20, LAMP_GLOBE, 77)
    # Schedule board.
    box_part(mesh, at, -0.29, -0.24, 0.72, 1.82, -1.75, -1.14, (206, 206, 188), 1)
    tx, ty, tz = at(0.64, 2.24, 0.0)
    sign_panel(mesh, (tx, ty, tz), (math.cos(heading), math.sin(heading)), 3.6, 0.60, sign_row, rows, roof)


def bench(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    for u in (-0.74, 0.74):
        box_part(mesh, at, u - 0.045, u + 0.045, -0.04, 0.45, -0.24, 0.24, DARK_STEEL, 1)
        box_part(mesh, at, u - 0.035, u + 0.035, 0.44, 0.84, -0.26, -0.20, DARK_STEEL, 1)
    for v in (-0.16, 0.0, 0.16):
        box_part(mesh, at, -0.92, 0.92, 0.43, 0.49, v - 0.06, v + 0.06, WARM_WOOD)
    for h in (0.64, 0.78):
        box_part(mesh, at, -0.92, 0.92, h - 0.055, h + 0.055, -0.24, -0.19, WARM_WOOD)


def litter_bin(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    box_part(mesh, at, -0.20, 0.20, -0.04, 0.70, -0.20, 0.20, (66, 74, 72), 1)
    box_part(mesh, at, -0.22, 0.22, 0.68, 0.74, -0.22, 0.22, DARK_STEEL, 1)


def park_lamp(mesh, x, z, terrain):
    at = frame(x, terrain.height(x, z), z, 0.0)
    box_part(mesh, at, -0.12, 0.12, -0.08, 0.68, -0.12, 0.12, DARK_STEEL, 1)
    box_part(mesh, at, -0.055, 0.055, 0.62, 4.35, -0.055, 0.055, DARK_STEEL, 1)
    box_part(mesh, at, -0.24, 0.24, 4.30, 4.40, -0.24, 0.24, DARK_STEEL, 1)
    box_part(mesh, at, -0.19, 0.19, 4.40, 4.74, -0.19, 0.19, LAMP_GLOBE, 77)
    box_part(mesh, at, -0.25, 0.25, 4.74, 4.84, -0.25, 0.25, DARK_STEEL, 1)


def playground_set(mesh, x, z, heading, terrain):
    y = terrain.height(x, z)
    at = frame(x, y, z, heading)
    # Colorful wooden slide tower.
    for u in (-1.9, -0.7):
        for v in (-0.6, 0.6):
            box_part(mesh, at, u - 0.06, u + 0.06, -0.05, 2.35, v - 0.06, v + 0.06, WARM_WOOD)
    box_part(mesh, at, -2.0, -0.6, 1.15, 1.26, -0.65, 0.65, (196, 152, 74))
    box_part(mesh, at, -2.1, -0.5, 2.25, 2.55, -0.75, 0.75, (184, 58, 48))
    box_part(mesh, at, -0.6, 0.9, 0.12, 1.18, -0.28, 0.28, (218, 174, 54), 1)
    # Swing A-frame beside tower.
    for u in (1.4, 3.2):
        box_part(mesh, at, u - 0.055, u + 0.055, -0.05, 2.25, -0.06, 0.06, (44, 96, 146), 1)
    box_part(mesh, at, 1.35, 3.25, 2.18, 2.28, -0.06, 0.06, (44, 96, 146), 1)
    for u in (1.95, 2.65):
        box_part(mesh, at, u - 0.22, u + 0.22, 0.52, 0.58, -0.16, 0.16, (192, 64, 52))
    # Wooden sandbox.
    box_part(mesh, at, -1.6, 0.4, -0.04, 0.28, 1.45, 3.15, (62, 134, 86))
    box_part(mesh, at, -1.42, 0.22, 0.18, 0.26, 1.63, 2.97, (212, 192, 142))


def zhukov_fountain(mesh, fx, fz, r, terrain):
    y = terrain.height(fx, fz)
    sides = 16
    for i in range(sides):
        a0 = i * math.tau / sides
        a1 = (i + 1) * math.tau / sides
        am = (a0 + a1) / 2
        seg_w = r * math.sin(math.pi / sides)
        sat = frame(fx + math.cos(am) * (r - 0.24), y, fz + math.sin(am) * (r - 0.24), am + math.pi / 2)
        box_part(mesh, sat, -seg_w - 0.04, seg_w + 0.04, -0.06, 0.65, -0.26, 0.26, GRANITE)
        box_part(mesh, sat, -seg_w - 0.05, seg_w + 0.05, 0.65, 0.76, -0.30, 0.30, STONE)
    fat = frame(fx, y, fz, 0.0)
    box_part(mesh, fat, -r * 0.78, r * 0.78, 0.44, 0.56, -r * 0.78, r * 0.78, WATER_BLUE, 3)
    # Zhukov Square memorial arch & equestrian pedestal.
    box_part(mesh, fat, -1.1, 1.1, 0.48, 1.65, -1.1, 1.1, (112, 58, 52))
    box_part(mesh, fat, -0.65, 0.65, 1.65, 3.35, -0.65, 0.65, (68, 72, 66), 2)
    box_part(mesh, fat, -0.28, 0.28, 3.35, 3.95, -0.28, 0.28, GOLD, 77)


def spruce_tree(mesh, x, z, terrain, height=6.0):
    y = terrain.height(x, z)
    at = frame(x, y, z, 0.0)
    box_part(mesh, at, -0.14, 0.14, -0.06, height * 0.26, -0.14, 0.14, (84, 62, 46))
    for i, (h, r, tint) in enumerate((
        (height * 0.28, 1.45, (42, 78, 56)),
        (height * 0.50, 1.15, SPRUCE),
        (height * 0.72, 0.84, (54, 94, 68)),
        (height * 0.92, 0.46, (64, 104, 76)),
    )):
        bake_crown(mesh, x, y + h, z, r, height * 0.18, 0.23 * i, tint, 6)


class KrasnodarCenter:
    def __init__(self, buildings, city, roads, rails):
        by_id = {identity: shape for identity, _, shape in buildings}
        self.cathedral = by_id.get(CATHEDRAL)
        self.theatre = by_id.get(MUSICAL_THEATRE)
        self.walks = []
        self.pads = []
        self.solids = []
        self.stops = []
        self.playgrounds = []
        self.cars = []
        self.benches = []
        self.bins = []
        self.lamps = []
        self.spruces = []
        self.trees = []
        self.fountain = None
        self.stele = None

        all_bldg = unary_union([s for _, _, s in buildings if s.bounds[0] < -2000])
        all_road = unary_union([s for s in roads if s.bounds[0] < -2000])
        all_rail = unary_union([s for s in rails if s.bounds[0] < -2000])
        forbid = all_bldg.union(all_road).union(all_rail)

        # 1. Transit stop shelters along western Stavropolskaya, Krasnodar-1, and Krasnaya St.
        for sx, sz, shead, sig_off in STOPS:
            box = footprint(sx, sz, shead, 0.72, 2.25)
            if not box.intersects(forbid) and city.covers(box):
                self.stops.append((sx, sz, shead, sig_off))
                self.solids.append(box)

        # 2. Detailed residential courtyards along western Stavropolskaya & Center.
        rng = Random(4419)
        for cx, cz, chead in COURTYARDS:
            pad = footprint(cx, cz, chead, 4.2, 4.0)
            if pad.intersects(forbid) or not city.covers(pad):
                continue
            self.pads.append(pad)
            self.playgrounds.append((cx, cz, chead))
            self.solids.append(footprint(cx, cz, chead, 3.6, 3.3))
            # Courtyard bench, bin, lamp, and 2 parked resident cars nearby.
            at = frame(cx, 0, cz, chead)
            bx, _, bz = at(0.0, 0, -4.8)
            bbox = footprint(bx, bz, chead, 0.96, 0.34)
            if not bbox.intersects(forbid) and not any(bbox.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, chead))
                self.solids.append(bbox)
            lx, _, lz = at(4.8, 0, -4.4)
            lpost = Point(lx, lz).buffer(0.24)
            if not lpost.intersects(forbid):
                self.lamps.append((lx, lz))
                self.solids.append(lpost)
            for u_car in (-5.6, 5.6):
                px, _, pz = at(u_car, 0, 1.5)
                cbox = footprint(px, pz, chead + math.pi / 2, 0.96, 2.25)
                if not cbox.intersects(forbid) and not any(cbox.intersects(s) for s in self.solids):
                    self.cars.append((px, pz, chead + math.pi / 2, rng.randrange(4)))
                    self.solids.append(cbox)

        # 3. Zhukov Square & Krasnaya Street (-6515, -1867).
        z_center = Point(-6515.0, -1867.0)
        z_start = Point(START[:2])
        ns_walk = LineString([(-6515.0, -1798.0), (-6515.0, -1936.0)]).buffer(4.2, cap_style="flat")
        ew_walk = LineString([(-6582.0, -1867.0), (-6452.0, -1867.0)]).buffer(3.8, cap_style="flat")
        rotunda = z_center.buffer(15.0)
        z_paved = ns_walk.union(ew_walk).union(rotunda).intersection(city).difference(forbid)
        if not z_paved.is_empty:
            self.walks.append(z_paved)

        z_basin = z_center.buffer(4.4)
        if not z_basin.intersects(forbid) and z_basin.distance(z_start) > 2.5:
            self.fountain = (-6515.0, -1867.0, 4.1)
            self.solids.append(z_basin)

        st_box = footprint(-6564.0, -1860.0, -1.45, 2.2, 0.45)
        if not st_box.intersects(forbid) and st_box.distance(z_start) > 2.5:
            self.stele = (-6564.0, -1860.0, -1.45)
            self.solids.append(st_box)

        for bx, bz, rot in (
            (-6522.5, -1845.0, math.pi / 2), (-6507.5, -1845.0, -math.pi / 2),
            (-6522.5, -1889.0, math.pi / 2), (-6507.5, -1889.0, -math.pi / 2),
            (-6538.0, -1860.5, math.pi), (-6538.0, -1873.5, 0.0),
            (-6492.0, -1860.5, math.pi), (-6492.0, -1873.5, 0.0),
            (-6522.5, -1820.0, math.pi / 2), (-6507.5, -1820.0, -math.pi / 2),
            (-6522.5, -1912.0, math.pi / 2), (-6507.5, -1912.0, -math.pi / 2),
        ):
            box = footprint(bx, bz, rot, 0.96, 0.34)
            if not box.intersects(forbid) and box.distance(z_start) > 2.2 and not any(box.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, rot))
                self.solids.append(box)
                ux, uz = bx + math.cos(rot) * 1.32, bz + math.sin(rot) * 1.32
                bin_box = footprint(ux, uz, rot, 0.24, 0.24)
                if not bin_box.intersects(forbid) and bin_box.distance(z_start) > 1.8 and not any(bin_box.intersects(s) for s in self.solids):
                    self.bins.append((ux, uz, rot))
                    self.solids.append(bin_box)

        for lx, lz in (
            (-6521.5, -1832.0), (-6508.5, -1832.0),
            (-6521.5, -1856.0), (-6508.5, -1856.0),
            (-6521.5, -1878.0), (-6508.5, -1878.0),
            (-6521.5, -1904.0), (-6508.5, -1904.0),
            (-6546.0, -1861.5), (-6546.0, -1872.5),
        ):
            post = Point(lx, lz).buffer(0.24)
            if not post.intersects(forbid) and post.distance(z_start) > 2.0 and not any(post.intersects(s) for s in self.solids):
                self.lamps.append((lx, lz))
                self.solids.append(post)

        for sx, sz, h in (
            (-6530.0, -1852.0, 6.2), (-6500.0, -1852.0, 6.2),
            (-6530.0, -1882.0, 6.2), (-6500.0, -1882.0, 6.2),
        ):
            sp = Point(sx, sz).buffer(0.75)
            if not sp.intersects(forbid) and sp.distance(z_start) > 2.5 and not any(sp.intersects(s) for s in self.solids):
                self.spruces.append((sx, sz, h))
                self.solids.append(sp)

        for tx, tz, h in (
            (-6542.0, -1836.0, 13.0), (-6488.0, -1836.0, 12.6),
            (-6542.0, -1898.0, 13.2), (-6488.0, -1898.0, 12.8),
            (-6558.0, -1844.0, 12.4), (-6558.0, -1890.0, 12.6),
            (-6472.0, -1850.0, 12.8), (-6472.0, -1884.0, 12.4),
        ):
            trunk = Point(tx, tz).buffer(0.45)
            if not trunk.intersects(forbid) and trunk.distance(z_start) > 2.6 and not any(trunk.intersects(s) for s in self.solids):
                self.trees.append((tx, tz, h, PLANE_TREE))

    def vegetation(self, trees):
        trees.extend(self.trees)

    def traffic(self):
        return {
            "roads": [KRASNAYA_ROAD],
            "walks": [KRASNAYA_WALK_E, ZHUKOV_WALK],
        }

    def bake(self, mesh, area, terrain, sign_row, rows):
        for sx, sz, shead, sig_off in self.stops:
            if area.covers(Point(sx, sz)):
                stop_shelter(mesh, sx, sz, shead, sign_row + sig_off, rows, terrain)

        for cx, cz, chead in self.playgrounds:
            if area.covers(Point(cx, cz)):
                playground_set(mesh, cx, cz, chead, terrain)

        car_colors = ((188, 192, 190), (62, 86, 114), (154, 58, 52), (218, 184, 58))
        for px, pz, phead, idx in self.cars:
            if area.covers(Point(px, pz)):
                resident_car(mesh, px, pz, phead, idx % 4, car_colors[idx % 4], terrain)

        if self.stele and area.covers(Point(self.stele[0], self.stele[1])):
            sx, sz, shead = self.stele
            y = terrain.height(sx, sz)
            at = frame(sx, y, sz, shead)
            box_part(mesh, at, -2.15, 2.15, -0.06, 0.28, -0.24, 0.24, GRANITE)
            for u in (-1.95, 1.95):
                box_part(mesh, at, u - 0.08, u + 0.08, 0.26, 2.75, -0.08, 0.08, DARK_STEEL, 1)
            nx, nz = math.sin(shead), -math.cos(shead)
            sign_panel(mesh, (sx, y + 2.15, sz), (nx, nz), 4.2, 1.02, sign_row, rows, (44, 68, 52))
            sign_panel(mesh, (sx, y + 2.15, sz), (-nx, -nz), 4.2, 1.02, sign_row, rows, (44, 68, 52))

        if self.fountain and area.covers(Point(self.fountain[0], self.fountain[1])):
            zhukov_fountain(mesh, self.fountain[0], self.fountain[1], self.fountain[2], terrain)

        # Golden onion domes crowning St. Catherine Cathedral (Kommunarov 52).
        if self.cathedral is not None:
            c = self.cathedral.representative_point()
            if area.covers(c):
                y = terrain.height(c.x, c.y)
                cat = frame(c.x, y, c.y, 0.0)
                # Central drum + golden dome + cross.
                box_part(mesh, cat, -4.2, 4.2, 14.0, 21.5, -4.2, 4.2, (168, 88, 72))
                bake_crown(mesh, c.x, y + 23.2, c.y, 4.5, 4.2, 0.0, GOLD, 8)
                box_part(mesh, cat, -0.18, 0.18, 26.8, 30.2, -0.18, 0.18, GOLD, 77)
                box_part(mesh, cat, -0.95, 0.95, 28.8, 29.1, -0.16, 0.16, GOLD, 77)
                # Four flanking golden cupolas.
                for dx, dz in ((-7.5, -7.5), (7.5, -7.5), (-7.5, 7.5), (7.5, 7.5)):
                    box_part(mesh, cat, dx - 2.1, dx + 2.1, 13.5, 18.2, dz - 2.1, dz + 2.1, (168, 88, 72))
                    bake_crown(mesh, c.x + dx, y + 19.4, c.y + dz, 2.3, 2.5, 0.3, GOLD, 6)

        # Musical Theatre "Premiera" (Krasnaya 44) fascia sign.
        if self.theatre is not None:
            ring = list(self.theatre.exterior.coords)
            edges = [(a, b) for a, b in zip(ring, ring[1:]) if math.dist(a, b) > 15]
            if edges:
                a, b = min(edges, key=lambda e: LineString(e).distance(Point(-6660.0, -1580.0)))
                tlen, tnorm, twall = wall_frame(a, b)
                tx, _, tz = twall(tlen / 2, 0, 0.16)
                if area.covers(Point(tx, tz)):
                    ty = terrain.height(tx, tz)
                    sign_panel(mesh, (tx, ty + 9.2, tz), (tnorm[0], tnorm[2]), 13.5, 1.45,
                               sign_row + 1, rows, (35, 51, 66))

        for sx, sz, h in self.spruces:
            if area.covers(Point(sx, sz)):
                spruce_tree(mesh, sx, sz, terrain, h)
        for bx, bz, rot in self.benches:
            if area.covers(Point(bx, bz)):
                bench(mesh, bx, bz, rot, terrain)
        for ux, uz, rot in self.bins:
            if area.covers(Point(ux, uz)):
                litter_bin(mesh, ux, uz, rot, terrain)
        for lx, lz in self.lamps:
            if area.covers(Point(lx, lz)):
                park_lamp(mesh, lx, lz, terrain)
