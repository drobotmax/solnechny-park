"""Kuban State University (KubSU) main entrance, forecourt fountain, and Stavropolskaya square."""

import math

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from city_facades import wall_frame
from city_greenery import PLANE_TREE
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import bake_crown, sign_panel


MAIN_HALL = 44677834
START = [-1841.3, -1320.9, 0.24]
SIGNS = (
    dict(name="СКВЕР КУБГУ", crossStreet="ул. Ставропольская, 149", kind="square"),
    dict(name="КУБГУ · 1920", crossStreet="ГЛАВНЫЙ КОРПУС", kind="university"),
)
LIMESTONE = (208, 204, 192)
GRANITE = (146, 144, 138)
DARK_GRANITE = (82, 85, 88)
DARK_STEEL = (48, 54, 58)
WARM_WOOD = (138, 92, 54)
WATER_BLUE = (58, 128, 146)
LAMP_GLOBE = (234, 214, 160)
SPRUCE = (48, 86, 62)

# Traffic and pedestrian routes along Stavropolskaya and through the KubSU forecourt.
WESTBOUND_ROAD = [
    [-1708.8, -1249.6], [-1818.0, -1282.5], [-1868.0, -1297.5], [-1989.2, -1334.0],
]
EASTBOUND_ROAD = [
    [-2028.1, -1326.7], [-1885.0, -1284.0], [-1825.0, -1266.0], [-1698.3, -1228.2],
]
CAMPUS_SIDEWALK = [
    [-1735.0, -1273.0], [-1815.0, -1297.0], [-1858.0, -1309.5], [-1960.0, -1339.0],
]
PROMENADE_WEST = [
    [-1853.5, -1312.5], [-1846.8, -1334.5], [-1841.0, -1351.0],
]
PROMENADE_EAST = [
    [-1833.5, -1306.5], [-1828.0, -1329.0], [-1822.5, -1345.5],
]


def front_edge(shape, target):
    ring = list(shape.exterior.coords)
    center = Point(target)
    edges = [(a, b) for a, b in zip(ring, ring[1:]) if math.dist(a, b) > 25]
    a, b = min(edges, key=lambda edge: LineString(edge).distance(center))
    return wall_frame(a, b)


def square_bench(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    for u in (-0.76, 0.76):
        box_part(mesh, at, u - 0.045, u + 0.045, -0.04, 0.45, -0.24, 0.24, DARK_STEEL, 1)
        box_part(mesh, at, u - 0.035, u + 0.035, 0.44, 0.84, -0.26, -0.20, DARK_STEEL, 1)
    for v in (-0.16, 0.0, 0.16):
        box_part(mesh, at, -0.95, 0.95, 0.43, 0.49, v - 0.06, v + 0.06, WARM_WOOD)
    for h in (0.64, 0.78):
        box_part(mesh, at, -0.95, 0.95, h - 0.055, h + 0.055, -0.24, -0.19, WARM_WOOD)


def square_lamp(mesh, x, z, terrain):
    at = frame(x, terrain.height(x, z), z, 0.0)
    box_part(mesh, at, -0.12, 0.12, -0.08, 0.68, -0.12, 0.12, DARK_STEEL, 1)
    box_part(mesh, at, -0.055, 0.055, 0.62, 4.35, -0.055, 0.055, DARK_STEEL, 1)
    box_part(mesh, at, -0.24, 0.24, 4.30, 4.40, -0.24, 0.24, DARK_STEEL, 1)
    box_part(mesh, at, -0.19, 0.19, 4.40, 4.74, -0.19, 0.19, LAMP_GLOBE, 77)
    box_part(mesh, at, -0.25, 0.25, 4.74, 4.84, -0.25, 0.25, DARK_STEEL, 1)


def litter_bin(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    box_part(mesh, at, -0.20, 0.20, -0.04, 0.70, -0.20, 0.20, (66, 74, 72), 1)
    box_part(mesh, at, -0.22, 0.22, 0.68, 0.74, -0.22, 0.22, DARK_STEEL, 1)


def spruce_tree(mesh, x, z, terrain, height=5.8):
    y = terrain.height(x, z)
    at = frame(x, y, z, 0.0)
    box_part(mesh, at, -0.14, 0.14, -0.06, height * 0.26, -0.14, 0.14, (84, 62, 46))
    for i, (h, r, tint) in enumerate((
        (height * 0.28, 1.45, (42, 78, 56)),
        (height * 0.48, 1.18, SPRUCE),
        (height * 0.68, 0.88, (54, 94, 68)),
        (height * 0.85, 0.56, (62, 102, 74)),
        (height * 0.98, 0.28, (68, 108, 78)),
    )):
        bake_crown(mesh, x, y + h, z, r, height * 0.18, 0.23 * i, tint, 6)


def flagpole(mesh, x, z, heading, terrain, stripes):
    at = frame(x, terrain.height(x, z), z, heading)
    box_part(mesh, at, -0.22, 0.22, -0.05, 0.36, -0.22, 0.22, GRANITE)
    box_part(mesh, at, -0.05, 0.05, 0.34, 8.6, -0.05, 0.05, (194, 198, 200), 1)
    box_part(mesh, at, -0.09, 0.09, 8.58, 8.74, -0.09, 0.09, (214, 194, 122), 2)
    h_band = 1.05 / len(stripes)
    for i, col in enumerate(stripes):
        y0 = 8.45 - (i + 1) * h_band
        box_part(mesh, at, 0.05, 1.68, y0, y0 + h_band, -0.025, 0.025, col)


class KubSUPlaza:
    def __init__(self, buildings, city, roads):
        self.hall = next((shape for identity, _, shape in buildings if identity == MAIN_HALL), None)
        self.active = self.hall is not None
        self.walks = []
        self.solids = []
        self.benches = []
        self.bins = []
        self.lamps = []
        self.spruces = []
        self.flagpoles = []
        self.trees = []
        self.fountain = None
        self.stele = None
        if not self.active:
            return

        self.wall = front_edge(self.hall, (-1833.5, -1353.7))
        length, normal, wall = self.wall
        heading = math.atan2(normal[2], normal[0]) + math.pi / 2

        # Broad ceremonial forecourt + central promenade down to Stavropolskaya sidewalk.
        upper = Polygon([
            wall(-2.0, 0, -0.2)[::2],
            wall(length + 2.0, 0, -0.2)[::2],
            wall(length + 2.0, 0, 26.0)[::2],
            wall(-2.0, 0, 26.0)[::2],
        ])
        promenade = Polygon([
            wall(length * 0.26, 0, 24.0)[::2],
            wall(length * 0.74, 0, 24.0)[::2],
            wall(length * 0.74, 0, 52.0)[::2],
            wall(length * 0.26, 0, 52.0)[::2],
        ])
        campus = upper.union(promenade).intersection(city)
        nearby_buildings = unary_union([s for _, _, s in buildings if s.intersects(campus)])
        nearby_roads = unary_union([s for s in roads if s.intersects(campus)])
        self.plaza = campus.difference(nearby_buildings.union(nearby_roads))
        if not self.plaza.is_empty:
            self.walks.append(self.plaza)

        start_pt = Point(START[:2])

        # Central granite fountain basin on the main university axis at v = 19.5m.
        fx, _, fz = wall(length * 0.50, 0, 19.5)
        basin = Point(fx, fz).buffer(3.85)
        if self.plaza.covers(basin) and basin.distance(start_pt) > 2.5:
            self.fountain = (fx, fz, 3.65)
            self.solids.append(basin)

        # Three ceremonial flagpoles flanking the east side of the grand entrance.
        flag_palettes = (
            ((232, 234, 232), (38, 76, 158), (186, 46, 48)),
            ((42, 86, 148), (156, 44, 92), (56, 124, 72)),
            ((24, 62, 114), (218, 188, 92), (24, 62, 114)),
        )
        for i, palette in enumerate(flag_palettes):
            px, _, pz = wall(length * 0.78 + i * 2.6, 0, 9.2)
            base = Point(px, pz).buffer(0.32)
            if self.plaza.covers(base) and base.distance(start_pt) > 2.0:
                self.flagpoles.append((px, pz, heading, palette))
                self.solids.append(base)

        # Symmetrical blue spruces flanking the entrance portico and fountain.
        for u, v, h in (
            (length * 0.14, 7.8, 6.2),
            (length * 0.24, 7.8, 5.4),
            (length * 0.14, 15.6, 5.8),
            (length * 0.86, 15.6, 5.8),
            (length * 0.20, 32.5, 6.0),
            (length * 0.80, 32.5, 6.0),
        ):
            sx, _, sz = wall(u, 0, v)
            trunk = Point(sx, sz).buffer(0.75)
            if trunk.distance(start_pt) > 2.6 and not any(trunk.intersects(s) for s in self.solids):
                self.spruces.append((sx, sz, h))
                self.solids.append(trunk)

        # University square benches along the forecourt and Stavropolskaya promenade.
        bench_specs = (
            (length * 0.30, 14.5, heading + math.pi / 2),
            (length * 0.30, 22.0, heading + math.pi / 2),
            (length * 0.70, 14.5, heading - math.pi / 2),
            (length * 0.70, 22.0, heading - math.pi / 2),
            (length * 0.31, 30.5, heading + math.pi / 2),
            (length * 0.31, 38.5, heading + math.pi / 2),
            (length * 0.69, 30.5, heading - math.pi / 2),
            (length * 0.69, 38.5, heading - math.pi / 2),
            (length * 0.36, 45.0, heading),
            (length * 0.64, 45.0, heading),
        )
        for u, v, rot in bench_specs:
            bx, _, bz = wall(u, 0, v)
            box = footprint(bx, bz, rot, 0.98, 0.34)
            if self.plaza.covers(box) and box.distance(start_pt) > 2.2 and not any(box.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, rot))
                self.solids.append(box)
                ux, _, uz = wall(u, 0, v + 1.45)
                bin_box = footprint(ux, uz, rot, 0.24, 0.24)
                if self.plaza.covers(bin_box) and bin_box.distance(start_pt) > 1.8 and not any(bin_box.intersects(s) for s in self.solids):
                    self.bins.append((ux, uz, rot))
                    self.solids.append(bin_box)

        # Warm glowing lamp posts lining the promenade and fountain.
        for u, v in (
            (length * 0.28, 10.2), (length * 0.72, 10.2),
            (length * 0.28, 25.5), (length * 0.72, 25.5),
            (length * 0.28, 35.0), (length * 0.72, 35.0),
            (length * 0.28, 46.5), (length * 0.72, 46.5),
        ):
            lx, _, lz = wall(u, 0, v)
            post = Point(lx, lz).buffer(0.22)
            if self.plaza.covers(post) and post.distance(start_pt) > 2.0 and not any(post.intersects(s) for s in self.solids):
                self.lamps.append((lx, lz))
                self.solids.append(post)

        # University square welcome stele near the Stavropolskaya entrance.
        stx, _, stz = wall(length * 0.36, 0, 48.2)
        st_box = footprint(stx, stz, heading, 2.2, 0.45)
        if self.plaza.covers(st_box) and st_box.distance(start_pt) > 2.5 and not any(st_box.intersects(s) for s in self.solids):
            self.stele = (stx, stz, heading, normal)
            self.solids.append(st_box)

        # Mature plane trees framing the outer edges of the Stavropolskaya square.
        for u, v, h in (
            (length * 0.08, 27.5, 13.0),
            (length * 0.08, 39.5, 12.2),
            (length * 0.92, 27.5, 12.8),
            (length * 0.92, 39.5, 13.4),
        ):
            tx, _, tz = wall(u, 0, v)
            trunk = Point(tx, tz).buffer(0.45)
            if trunk.distance(start_pt) > 2.5 and not any(trunk.intersects(s) for s in self.solids):
                self.trees.append((tx, tz, h, PLANE_TREE))

    def vegetation(self, trees):
        trees.extend(self.trees)

    def traffic(self):
        return {
            "roads": [],
            "walks": [PROMENADE_WEST, PROMENADE_EAST],
        }

    def bake(self, mesh, area, terrain, sign_row, rows):
        if not self.active:
            return
        length, normal, wall = self.wall
        mx, _, mz = wall(length / 2, 0, 0.16)
        heading = math.atan2(normal[2], normal[0]) + math.pi / 2

        # 1. Monumental KubSU main entrance steps, cantilevered canopy, and campus plaque.
        if area.covers(Point(mx, mz)):
            base = terrain.height(mx, mz)
            at = frame(mx, base, mz, heading)
            # Four-tier wide granite ceremonial staircase.
            for step, (w, d, y0, y1) in enumerate((
                (14.6, 4.6, -0.08, 0.22),
                (13.8, 3.8, 0.22, 0.46),
                (13.0, 3.0, 0.46, 0.70),
                (12.2, 2.2, 0.70, 0.94),
            )):
                box_part(mesh, at, -w, w, y0, y1, 0.0, d, GRANITE if step % 2 == 0 else (162, 160, 152))
            # Side granite stair parapets with planters.
            for side in (-1, 1):
                u0, u1 = sorted((side * 12.2, side * 14.8))
                box_part(mesh, at, u0, u1, -0.06, 1.05, 0.0, 4.65, LIMESTONE)
            # Deep cantilevered modernist university canopy + glowing soffit panels.
            box_part(mesh, at, -13.4, 13.4, 4.35, 4.92, -0.08, 5.25, LIMESTONE)
            box_part(mesh, at, -13.2, 13.2, 4.28, 4.36, 0.35, 4.95, (228, 222, 206))
            for u in (-8.5, -2.8, 2.8, 8.5):
                box_part(mesh, at, u - 1.5, u + 1.5, 4.24, 4.29, 1.9, 2.85, LAMP_GLOBE, 77)
            # Four limestone canopy columns.
            for u in (-11.6, -4.6, 4.6, 11.6):
                box_part(mesh, at, u - 0.24, u + 0.24, 0.20, 4.38, 4.25, 4.73, LIMESTONE)
            # Recessed university entrance doors and warm vestibule glow.
            box_part(mesh, at, -8.2, 8.2, 0.94, 4.10, -0.04, 0.16, (52, 84, 98), 3)
            for u in (-8.2, -4.1, 0.0, 4.1, 8.2):
                box_part(mesh, at, u - 0.08, u + 0.08, 0.92, 4.12, -0.02, 0.24, DARK_STEEL, 1)
            # Sign on entrance canopy fascia.
            sx, sy, sz = at(0.0, 4.65, 5.28)
            sign_panel(mesh, (sx, sy, sz), (normal[0], normal[2]), 9.4, 0.92, sign_row + 1, rows, (26, 48, 76))

        # 2. Central octagonal granite fountain basin with tiered pedestal.
        if self.fountain and area.covers(Point(self.fountain[0], self.fountain[1])):
            fx, fz, r = self.fountain
            y = terrain.height(fx, fz)
            sides = 16
            for i in range(sides):
                a0 = i * math.tau / sides
                a1 = (i + 1) * math.tau / sides
                am = (a0 + a1) / 2
                seg_w = r * math.sin(math.pi / sides)
                seg_at = frame(fx + math.cos(am) * (r - 0.22), y, fz + math.sin(am) * (r - 0.22), am + math.pi / 2)
                box_part(mesh, seg_at, -seg_w - 0.04, seg_w + 0.04, -0.06, 0.62, -0.24, 0.24, GRANITE)
                box_part(mesh, seg_at, -seg_w - 0.05, seg_w + 0.05, 0.62, 0.72, -0.28, 0.28, LIMESTONE)
            # Water surface disc inside the basin.
            fat = frame(fx, y, fz, 0.0)
            box_part(mesh, fat, -r * 0.78, r * 0.78, 0.42, 0.54, -r * 0.78, r * 0.78, WATER_BLUE, 3)
            # Central tiered granite pedestal and glowing water-jet crown.
            box_part(mesh, fat, -0.82, 0.82, 0.45, 1.12, -0.82, 0.82, DARK_GRANITE)
            box_part(mesh, fat, -0.52, 0.52, 1.12, 2.05, -0.52, 0.52, LIMESTONE)
            box_part(mesh, fat, -0.26, 0.26, 2.05, 2.85, -0.26, 0.26, (214, 224, 226), 3)
            box_part(mesh, fat, -0.18, 0.18, 2.85, 3.15, -0.18, 0.18, LAMP_GLOBE, 77)

        # 3. Welcome stele at the Stavropolskaya street entrance to the square.
        if self.stele and area.covers(Point(self.stele[0], self.stele[1])):
            stx, stz, sthead, stnorm = self.stele
            y = terrain.height(stx, stz)
            sat = frame(stx, y, stz, sthead)
            for u in (-1.92, 1.92):
                box_part(mesh, sat, u - 0.075, u + 0.075, -0.08, 2.48, -0.08, 0.08, DARK_STEEL, 1)
            box_part(mesh, sat, -2.05, 2.05, -0.06, 0.22, -0.22, 0.22, GRANITE)
            sign_panel(mesh, (stx, y + 1.98, stz), (stnorm[0], stnorm[2]), 4.1, 0.96, sign_row, rows, (44, 64, 52))

        # 4. Flagpoles, blue spruces, benches, bins, and warm glowing lamps.
        for px, pz, fhead, stripes in self.flagpoles:
            if area.covers(Point(px, pz)):
                flagpole(mesh, px, pz, fhead, terrain, stripes)
        for sx, sz, h in self.spruces:
            if area.covers(Point(sx, sz)):
                spruce_tree(mesh, sx, sz, terrain, h)
        for bx, bz, rot in self.benches:
            if area.covers(Point(bx, bz)):
                square_bench(mesh, bx, bz, rot, terrain)
        for ux, uz, rot in self.bins:
            if area.covers(Point(ux, uz)):
                litter_bin(mesh, ux, uz, rot, terrain)
        for lx, lz in self.lamps:
            if area.covers(Point(lx, lz)):
                square_lamp(mesh, lx, lz, terrain)
