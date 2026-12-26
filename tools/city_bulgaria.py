"""Cinema Bulgaria (Burgas) cultural plaza and Stavropolskaya frontage."""

from dataclasses import replace
import math

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from city_facades import SHOP, wall_frame
from city_greenery import PLANE_TREE
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import bake_crown, sign_panel


CINEMA = 41063526
TANUKI = 186108397
START = [-1338.5, -1163.5, 0.43]
SIGNS = (
    dict(name="БОЛГАРИЯ", crossStreet="КИНОТЕАТР", kind="cinema"),
    dict(name="ТАНУКИ", crossStreet="РЕСТОРАН", kind="restaurant"),
)
STONE = (204, 198, 184)
DARK_STEEL = (48, 54, 58)
CANOPY_TRIM = (76, 86, 94)
WARM_WOOD = (138, 92, 54)
PLAZA_GLASS = (54, 88, 102)
LAMP_GLOBE = (232, 214, 162)

# Stavropolskaya Street traffic lanes and sidewalks passing Cinema Bulgaria.
WESTBOUND_ROAD = [
    [-1166.4, -1088.2], [-1253.5, -1114.8], [-1309.9, -1132.1],
    [-1320.5, -1135.3], [-1351.1, -1144.4], [-1364.3, -1148.3], [-1472.2, -1179.1],
]
EASTBOUND_ROAD = [
    [-1491.2, -1166.8], [-1429.7, -1148.1], [-1396.5, -1138.1],
    [-1364.0, -1128.3], [-1356.0, -1126.0], [-1325.4, -1117.1], [-1198.4, -1078.6],
]
SOUTH_WALK = [
    [-1248.0, -1126.0], [-1317.0, -1148.5], [-1347.3, -1157.8],
    [-1358.5, -1161.2], [-1372.2, -1165.1], [-1445.0, -1186.5],
]
NORTH_WALK = [
    [-1445.0, -1138.5], [-1400.5, -1124.3], [-1359.8, -1112.2],
    [-1339.1, -1106.0], [-1315.8, -1098.9], [-1242.0, -1076.5],
]
PLAZA_WALK = [
    [-1356.5, -1165.0], [-1344.0, -1166.5], [-1330.0, -1163.5], [-1318.5, -1159.5],
]


def bulgaria_style(identity, style):
    if identity == CINEMA:
        return replace(style, material=SHOP, height=9.4, floors=2,
                       wall=(206, 202, 189), roof=(112, 118, 122), pitched=False, bare=True)
    if identity == TANUKI:
        return replace(style, material=SHOP, height=4.4, floors=1,
                       wall=(84, 72, 62), roof=(68, 70, 72), pitched=False, bare=True)
    return style


def front_edge(shape, target):
    ring = list(shape.exterior.coords)
    center = Point(target)
    edges = [(a, b) for a, b in zip(ring, ring[1:]) if math.dist(a, b) > 10]
    a, b = min(edges, key=lambda edge: LineString(edge).distance(center))
    return wall_frame(a, b)


def plaza_bench(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    for u in (-0.74, 0.74):
        box_part(mesh, at, u - 0.045, u + 0.045, -0.04, 0.45, -0.24, 0.24, DARK_STEEL, 1)
        box_part(mesh, at, u - 0.035, u + 0.035, 0.44, 0.84, -0.26, -0.20, DARK_STEEL, 1)
    for v in (-0.16, 0.0, 0.16):
        box_part(mesh, at, -0.92, 0.92, 0.43, 0.49, v - 0.06, v + 0.06, WARM_WOOD)
    for h in (0.64, 0.78):
        box_part(mesh, at, -0.92, 0.92, h - 0.055, h + 0.055, -0.24, -0.19, WARM_WOOD)


def plaza_lamp(mesh, x, z, terrain):
    at = frame(x, terrain.height(x, z), z, 0.0)
    box_part(mesh, at, -0.11, 0.11, -0.08, 0.65, -0.11, 0.11, DARK_STEEL, 1)
    box_part(mesh, at, -0.055, 0.055, 0.60, 4.15, -0.055, 0.055, DARK_STEEL, 1)
    box_part(mesh, at, -0.22, 0.22, 4.10, 4.20, -0.22, 0.22, DARK_STEEL, 1)
    box_part(mesh, at, -0.18, 0.18, 4.20, 4.52, -0.18, 0.18, LAMP_GLOBE, 77)
    box_part(mesh, at, -0.24, 0.24, 4.52, 4.62, -0.24, 0.24, DARK_STEEL, 1)


def litter_bin(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    box_part(mesh, at, -0.21, 0.21, -0.04, 0.72, -0.21, 0.21, (64, 74, 72), 1)
    box_part(mesh, at, -0.23, 0.23, 0.70, 0.76, -0.23, 0.23, DARK_STEEL, 1)


class BulgariaCinema:
    def __init__(self, buildings, city, roads):
        self.cinema = next((shape for identity, _, shape in buildings if identity == CINEMA), None)
        self.tanuki = next((shape for identity, _, shape in buildings if identity == TANUKI), None)
        self.active = self.cinema is not None and self.tanuki is not None
        self.walks = []
        self.solids = []
        self.benches = []
        self.lamps = []
        self.bins = []
        self.planters = []
        self.trees = []
        if not self.active:
            return
        self.cinema_wall = front_edge(self.cinema, (-1333.0, -1172.0))
        self.tanuki_wall = front_edge(self.tanuki, (-1311.0, -1150.0))
        length, normal, wall = self.cinema_wall
        heading = math.atan2(normal[2], normal[0]) + math.pi / 2

        # Paved pedestrian plaza between Cinema Bulgaria and Stavropolskaya sidewalk.
        corners = [
            wall(-5.5, 0, -0.2)[::2],
            wall(length + 3.5, 0, -0.2)[::2],
            wall(length + 3.5, 0, 21.5)[::2],
            wall(-5.5, 0, 21.5)[::2],
        ]
        plaza = Polygon(corners).intersection(city)
        nearby_buildings = unary_union([s for _, _, s in buildings if s.intersects(plaza)])
        nearby_roads = unary_union([s for s in roads if s.intersects(plaza)])
        self.plaza = plaza.difference(nearby_buildings.union(nearby_roads))
        if not self.plaza.is_empty:
            self.walks.append(self.plaza)

        start_pt = Point(START[:2])
        # Modernist central planter/fountain rim off to the east of the spawn line-of-sight.
        for u, v, r in ((length * 0.22, 11.2, 2.15), (length * 0.80, 11.4, 2.15)):
            px, _, pz = wall(u, 0, v)
            circle = Point(px, pz).buffer(r)
            if self.plaza.covers(circle) and circle.distance(start_pt) > 2.4:
                self.planters.append((px, pz, r))
                self.solids.append(circle)

        # Plaza benches facing the central walkway.
        for u, v, rot in (
            (length * 0.14, 7.6, heading),
            (length * 0.30, 7.6, heading),
            (length * 0.72, 7.6, heading),
            (length * 0.86, 7.6, heading),
            (length * 0.22, 15.2, heading + math.pi),
            (length * 0.80, 15.2, heading + math.pi),
        ):
            bx, _, bz = wall(u, 0, v)
            box = footprint(bx, bz, rot, 0.96, 0.34)
            if self.plaza.covers(box) and box.distance(start_pt) > 2.2 and not any(box.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, rot))
                self.solids.append(box)
                ux, _, uz = wall(u + 1.35, 0, v)
                bin_box = footprint(ux, uz, rot, 0.24, 0.24)
                if self.plaza.covers(bin_box) and bin_box.distance(start_pt) > 1.8 and not any(bin_box.intersects(s) for s in self.solids):
                    self.bins.append((ux, uz, rot))
                    self.solids.append(bin_box)

        # Warm glowing modernist plaza lamps flanking the promenade.
        for u, v in (
            (-1.2, 5.2), (length + 1.2, 5.2),
            (-1.2, 15.6), (length + 1.2, 15.6),
            (length * 0.50, 16.5),
        ):
            lx, _, lz = wall(u, 0, v)
            post = Point(lx, lz).buffer(0.22)
            if self.plaza.covers(post) and post.distance(start_pt) > 2.0 and not any(post.intersects(s) for s in self.solids):
                self.lamps.append((lx, lz))
                self.solids.append(post)

        # Framing plane trees on the western edge of the cinema plaza.
        for u, v, h in (
            (-3.8, 3.2, 11.2),
            (-3.8, 10.6, 12.1),
            (-3.8, 17.4, 10.8),
        ):
            tx, _, tz = wall(u, 0, v)
            trunk = Point(tx, tz).buffer(0.45)
            if self.plaza.covers(trunk) and trunk.distance(start_pt) > 2.5 and not any(trunk.intersects(s) for s in self.solids):
                self.trees.append((tx, tz, h, PLANE_TREE))

    def vegetation(self, trees):
        trees.extend(self.trees)

    def traffic(self):
        return {
            "roads": [WESTBOUND_ROAD, EASTBOUND_ROAD],
            "walks": [SOUTH_WALK, NORTH_WALK, PLAZA_WALK],
        }

    def bake(self, mesh, area, terrain, sign_row, rows):
        if not self.active:
            return
        # 1. Cinema Bulgaria modernist glass foyer, deep cantilevered canopy, steps, marquee, and poster boxes.
        length, normal, wall = self.cinema_wall
        mx, _, mz = wall(length / 2, 0, 0.14)
        if area.covers(Point(mx, mz)):
            base = terrain.height(mx, mz)
            heading = math.atan2(normal[2], normal[0]) + math.pi / 2
            at = frame(mx, base, mz, heading)
            half = length * 0.49
            # Stone plinth and wide entrance steps.
            box_part(mesh, at, -half * 0.85, half * 0.85, -0.06, 0.24, 0.0, 2.35, STONE)
            box_part(mesh, at, -half * 0.72, half * 0.72, 0.24, 0.44, 0.0, 1.45, (194, 188, 174))
            # Tall two-story glazed foyer facade with slim vertical mullions.
            box_part(mesh, at, -half * 0.94, half * 0.94, 0.44, 7.65, -0.04, 0.16, PLAZA_GLASS, 3)
            bays = 10
            for i in range(bays + 1):
                u = -half * 0.94 + i * (half * 1.88 / bays)
                box_part(mesh, at, u - 0.065, u + 0.065, 0.42, 7.72, -0.02, 0.24, DARK_STEEL, 1)
            for h in (3.15, 5.55, 7.68):
                box_part(mesh, at, -half * 0.95, half * 0.95, h - 0.07, h + 0.07, -0.02, 0.24, DARK_STEEL, 1)
            # Signature deep cantilevered entrance canopy with warm soffit lighting strips.
            box_part(mesh, at, -half * 0.98, half * 0.98, 4.15, 4.62, -0.06, 4.45, CANOPY_TRIM, 1)
            box_part(mesh, at, -half * 0.94, half * 0.94, 4.08, 4.16, 0.45, 4.15, (226, 218, 198))
            for u in (-half * 0.6, 0.0, half * 0.6):
                box_part(mesh, at, u - 1.4, u + 1.4, 4.05, 4.09, 1.8, 2.45, LAMP_GLOBE, 77)
            # Twin steel canopy support columns flanking the steps.
            for u in (-half * 0.76, half * 0.76):
                box_part(mesh, at, u - 0.14, u + 0.14, -0.05, 4.18, 3.65, 3.95, DARK_STEEL, 1)
            # Upper modernist attic cornice band.
            box_part(mesh, at, -half * 1.01, half * 1.01, 7.75, 9.48, -0.10, 0.55, STONE)
            # Cinema marquee sign centered on the cantilevered canopy fascia.
            sx, sy, sz = at(0.0, 5.38, 4.48)
            sign_panel(mesh, (sx, sy, sz), (normal[0], normal[2]), 10.6, 1.55, sign_row, rows, (32, 46, 62))
            # Illuminated cinema poster lightboxes flanking the main doors.
            for u in (-half * 0.84, half * 0.84):
                box_part(mesh, at, u - 0.82, u + 0.82, 0.72, 2.75, 0.22, 0.42, DARK_STEEL, 1)
                box_part(mesh, at, u - 0.72, u + 0.72, 0.84, 2.62, 0.41, 0.46, (218, 186, 134), 77)

        # 2. Tanuki restaurant frontage on the east side of the plaza.
        tlen, tnorm, twall = self.tanuki_wall
        tx, _, tz = twall(tlen / 2, 0, 0.12)
        if area.covers(Point(tx, tz)):
            tbase = terrain.height(tx, tz)
            thead = math.atan2(tnorm[2], tnorm[0]) + math.pi / 2
            tat = frame(tx, tbase, tz, thead)
            thalf = tlen * 0.48
            box_part(mesh, tat, -thalf, thalf, 2.85, 3.25, -0.04, 1.35, (64, 48, 42), 1)
            box_part(mesh, tat, -thalf * 0.92, thalf * 0.92, 0.35, 2.80, -0.03, 0.14, (74, 102, 106), 3)
            for i in range(5):
                u = -thalf * 0.92 + i * (thalf * 1.84 / 4)
                box_part(mesh, tat, u - 0.05, u + 0.05, 0.35, 2.85, -0.02, 0.18, WARM_WOOD, 1)
            sx, sy, sz = tat(0.0, 3.62, 0.22)
            sign_panel(mesh, (sx, sy, sz), (tnorm[0], tnorm[2]), 6.8, 0.92, sign_row + 1, rows, (56, 36, 32))

        # 3. Circular stone planters with clipped greenery.
        for px, pz, r in self.planters:
            if not area.covers(Point(px, pz)):
                continue
            y = terrain.height(px, pz)
            sides = 12
            for i in range(sides):
                a0 = i * math.tau / sides
                a1 = (i + 1) * math.tau / sides
                am = (a0 + a1) / 2
                seg_w = r * math.sin(math.pi / sides)
                seg_at = frame(px + math.cos(am) * (r - 0.18), y, pz + math.sin(am) * (r - 0.18), am + math.pi / 2)
                box_part(mesh, seg_at, -seg_w - 0.04, seg_w + 0.04, -0.05, 0.56, -0.20, 0.20, STONE)
                box_part(mesh, seg_at, -seg_w - 0.05, seg_w + 0.05, 0.56, 0.64, -0.24, 0.24, (176, 170, 158))
            bake_crown(mesh, px, y + 0.68, pz, r * 0.72, 0.62, 0.37, (76, 118, 66), 5)
            bake_crown(mesh, px, y + 1.05, pz, r * 0.42, 0.55, 0.81, (94, 134, 74), 5)

        # 4. Plaza benches, litter bins, and glowing modernist lamps.
        for bx, bz, rot in self.benches:
            if area.covers(Point(bx, bz)):
                plaza_bench(mesh, bx, bz, rot, terrain)
        for ux, uz, rot in self.bins:
            if area.covers(Point(ux, uz)):
                litter_bin(mesh, ux, uz, rot, terrain)
        for lx, lz in self.lamps:
            if area.covers(Point(lx, lz)):
                plaza_lamp(mesh, lx, lz, terrain)
