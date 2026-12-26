"""Cinema Bulgaria (Burgas) cultural plaza, shaded Stavropolskaya boulevard square, and Tanuki terrace."""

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
START = [-1354.5, -1096.0, 0.18]
SIGNS = (
    dict(name="БОЛГАРИЯ", crossStreet="КИНОТЕАТР", kind="cinema"),
    dict(name="ТАНУКИ", crossStreet="РЕСТОРАН", kind="restaurant"),
    dict(name="СКВЕР У «БОЛГАРИИ»", crossStreet="ул. Ставропольская", kind="square"),
)
STONE = (204, 198, 184)
GRANITE = (148, 146, 140)
DARK_STEEL = (48, 54, 58)
CANOPY_TRIM = (76, 86, 94)
WARM_WOOD = (138, 92, 54)
PLAZA_GLASS = (54, 88, 102)
WATER_BLUE = (56, 126, 144)
LAMP_GLOBE = (232, 214, 162)
FLOWER_RED = (188, 62, 64)
FLOWER_GOLD = (224, 178, 56)
HEDGE_GREEN = (62, 108, 58)
SPRUCE = (48, 86, 62)

# Stavropolskaya Street traffic lanes and sidewalks passing Cinema Bulgaria and its boulevard square.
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
SQUARE_BOULEVARD_WALK = [
    [-1350.0, -1102.0], [-1355.0, -1078.0], [-1361.0, -1052.0], [-1368.0, -1024.0],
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
    box_part(mesh, at, -0.055, 0.055, 0.60, 4.25, -0.055, 0.055, DARK_STEEL, 1)
    box_part(mesh, at, -0.22, 0.22, 4.20, 4.30, -0.22, 0.22, DARK_STEEL, 1)
    box_part(mesh, at, -0.18, 0.18, 4.30, 4.64, -0.18, 0.18, LAMP_GLOBE, 77)
    box_part(mesh, at, -0.24, 0.24, 4.64, 4.74, -0.24, 0.24, DARK_STEEL, 1)


def litter_bin(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    box_part(mesh, at, -0.21, 0.21, -0.04, 0.72, -0.21, 0.21, (64, 74, 72), 1)
    box_part(mesh, at, -0.23, 0.23, 0.70, 0.76, -0.23, 0.23, DARK_STEEL, 1)


def flower_bed(mesh, x, z, heading, half_w, half_l, terrain, accent):
    at = frame(x, terrain.height(x, z), z, heading)
    box_part(mesh, at, -half_w, half_w, -0.05, 0.34, -half_l, half_l, STONE)
    box_part(mesh, at, -half_w + 0.18, half_w - 0.18, 0.28, 0.44, -half_l + 0.18, half_l - 0.18, (88, 74, 56))
    steps = max(2, int(half_l * 1.4))
    for i in range(steps):
        v = -half_l + 0.7 + i * ((half_l * 2 - 1.4) / max(1, steps - 1))
        px, py, pz = at(0.0, 0.56, v)
        col = accent if i % 2 == 0 else HEDGE_GREEN
        bake_crown(mesh, px, py, pz, min(half_w * 0.85, 0.95), 0.34, 0.37 * i, col, 5)


def square_fountain(mesh, fx, fz, r, terrain):
    y = terrain.height(fx, fz)
    sides = 14
    for i in range(sides):
        a0 = i * math.tau / sides
        a1 = (i + 1) * math.tau / sides
        am = (a0 + a1) / 2
        seg_w = r * math.sin(math.pi / sides)
        sat = frame(fx + math.cos(am) * (r - 0.20), y, fz + math.sin(am) * (r - 0.20), am + math.pi / 2)
        box_part(mesh, sat, -seg_w - 0.04, seg_w + 0.04, -0.06, 0.56, -0.22, 0.22, GRANITE)
        box_part(mesh, sat, -seg_w - 0.05, seg_w + 0.05, 0.56, 0.66, -0.26, 0.26, STONE)
    fat = frame(fx, y, fz, 0.0)
    box_part(mesh, fat, -r * 0.78, r * 0.78, 0.38, 0.50, -r * 0.78, r * 0.78, WATER_BLUE, 3)
    box_part(mesh, fat, -0.68, 0.68, 0.42, 1.05, -0.68, 0.68, (82, 85, 88))
    box_part(mesh, fat, -0.38, 0.38, 1.05, 1.95, -0.38, 0.38, STONE)
    box_part(mesh, fat, -0.18, 0.18, 1.95, 2.35, -0.18, 0.18, LAMP_GLOBE, 77)


def cafe_umbrella(mesh, x, z, terrain, color):
    y = terrain.height(x, z)
    at = frame(x, y, z, 0.0)
    box_part(mesh, at, -0.04, 0.04, -0.04, 2.45, -0.04, 0.04, DARK_STEEL, 1)
    box_part(mesh, at, -0.52, 0.52, 0.70, 0.76, -0.52, 0.52, WARM_WOOD)
    box_part(mesh, at, -1.35, 1.35, 2.32, 2.48, -1.35, 1.35, color)
    box_part(mesh, at, -0.92, 0.92, 2.48, 2.64, -0.92, 0.92, color)


def spruce_tree(mesh, x, z, terrain, height=5.8):
    y = terrain.height(x, z)
    at = frame(x, y, z, 0.0)
    box_part(mesh, at, -0.14, 0.14, -0.06, height * 0.26, -0.14, 0.14, (84, 62, 46))
    for i, (h, r, tint) in enumerate((
        (height * 0.28, 1.35, (42, 78, 56)),
        (height * 0.50, 1.08, SPRUCE),
        (height * 0.72, 0.78, (54, 94, 68)),
        (height * 0.92, 0.44, (64, 104, 76)),
    )):
        bake_crown(mesh, x, y + h, z, r, height * 0.18, 0.23 * i, tint, 6)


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
        self.flower_beds = []
        self.umbrellas = []
        self.spruces = []
        self.trees = []
        self.fountain = None
        self.stele = None
        if not self.active:
            return
        self.cinema_wall = front_edge(self.cinema, (-1333.0, -1172.0))
        self.tanuki_wall = front_edge(self.tanuki, (-1311.0, -1150.0))
        length, normal, wall = self.cinema_wall
        heading = math.atan2(normal[2], normal[0]) + math.pi / 2

        locality = Point(-1355.0, -1115.0).buffer(145)
        nearby_buildings = unary_union([s for _, _, s in buildings if s.intersects(locality)])
        nearby_roads = unary_union([s for s in roads if s.intersects(locality)])
        forbidden = nearby_buildings.union(nearby_roads)
        start_pt = Point(START[:2])

        # 1. Cinema forecourt pulled slightly back from Stavropolskaya with a green hedge buffer.
        corners = [
            wall(-4.5, 0, -0.2)[::2],
            wall(length + 3.5, 0, -0.2)[::2],
            wall(length + 3.5, 0, 17.5)[::2],
            wall(-4.5, 0, 17.5)[::2],
        ]
        self.plaza = Polygon(corners).intersection(city).difference(forbidden)
        if not self.plaza.is_empty:
            self.walks.append(self.plaza)

        # Green hedge planters buffering the cinema forecourt from Stavropolskaya Road.
        for u in (length * 0.20, length * 0.80):
            hx, _, hz = wall(u, 0, 15.6)
            h_box = footprint(hx, hz, heading, 3.6, 0.72)
            if not h_box.intersects(forbidden) and h_box.distance(start_pt) > 2.2:
                self.flower_beds.append((hx, hz, heading, 3.4, 0.62, FLOWER_RED))
                self.solids.append(h_box)

        # Tanuki outdoor summer terrace umbrellas.
        tlen, _, twall = self.tanuki_wall
        for u in (tlen * 0.25, tlen * 0.75):
            ux, _, uz = twall(u, 0, 3.4)
            u_disc = Point(ux, uz).buffer(0.95)
            if not u_disc.intersects(forbidden) and not any(u_disc.intersects(s) for s in self.solids):
                self.umbrellas.append((ux, uz, (168, 56, 48)))
                self.solids.append(u_disc)

        # Cinema forecourt benches & lamps.
        for u, v, rot in (
            (length * 0.22, 8.8, heading),
            (length * 0.78, 8.8, heading),
        ):
            bx, _, bz = wall(u, 0, v)
            box = footprint(bx, bz, rot, 0.96, 0.34)
            if self.plaza.covers(box) and not any(box.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, rot))
                self.solids.append(box)
        for u, v in ((-0.8, 5.5), (length + 0.8, 5.5), (-0.8, 14.2), (length + 0.8, 14.2)):
            lx, _, lz = wall(u, 0, v)
            post = Point(lx, lz).buffer(0.22)
            if self.plaza.covers(post) and not any(post.intersects(s) for s in self.solids):
                self.lamps.append((lx, lz))
                self.solids.append(post)

        # 2. REAL Shaded Boulevard Square ("Сквер у «Болгарии»") across Stavropolskaya (342866101 + 342866102).
        sq_axis = LineString([(-1350.0, -1104.0), (-1372.0, -1016.0)])
        boulevard = sq_axis.buffer(9.2, cap_style="flat")
        cross_path = LineString([(-1392.0, -1062.0), (-1328.0, -1054.0)]).buffer(2.6, cap_style="flat")
        sq_paved = boulevard.union(cross_path).intersection(city).difference(forbidden)
        if not sq_paved.is_empty:
            self.walks.append(sq_paved)

        # Central fountain in the heart of the boulevard square at (-1360.5, -1060.0).
        f_disc = Point(-1360.5, -1060.0).buffer(3.2)
        if not f_disc.intersects(forbidden) and f_disc.distance(start_pt) > 2.5:
            self.fountain = (-1360.5, -1060.0, 2.95)
            self.solids.append(f_disc)

        # Stone-bordered central flower beds down the boulevard median (south & north of fountain).
        b_head = math.atan2(-22.0, 88.0)  # aligned along the boulevard axis
        for fx, fz, accent in (
            (-1355.5, -1080.0, FLOWER_GOLD),
            (-1365.5, -1040.0, FLOWER_RED),
            (-1369.5, -1025.0, FLOWER_GOLD),
        ):
            fb_box = footprint(fx, fz, b_head, 1.35, 3.8)
            if not fb_box.intersects(forbidden) and fb_box.distance(start_pt) > 2.4 and not any(fb_box.intersects(s) for s in self.solids):
                self.flower_beds.append((fx, fz, b_head, 1.25, 3.6, accent))
                self.solids.append(fb_box)

        # Illuminated welcome stele at the Stavropolskaya entrance to the square.
        st_box = footprint(-1348.5, -1101.0, 0.25, 2.2, 0.45)
        if not st_box.intersects(forbidden) and st_box.distance(start_pt) > 2.5 and not any(st_box.intersects(s) for s in self.solids):
            self.stele = (-1348.5, -1101.0, 0.25)
            self.solids.append(st_box)

        # 12 park benches + bins & 8 warm lanterns lining both sides of the shaded boulevard.
        for t in (0.18, 0.34, 0.50, 0.66, 0.82):
            pt = sq_axis.interpolate(t, normalized=True)
            for side in (-1, 1):
                bx = pt.x + side * 6.8
                bz = pt.y + side * 1.6
                rot = (math.pi / 2 if side < 0 else -math.pi / 2) + b_head
                box = footprint(bx, bz, rot, 0.96, 0.34)
                if not box.intersects(forbidden) and box.distance(start_pt) > 2.2 and not any(box.intersects(s) for s in self.solids):
                    self.benches.append((bx, bz, rot))
                    self.solids.append(box)
                    ux, uz = bx - 0.35, bz + 1.35
                    bin_box = footprint(ux, uz, rot, 0.24, 0.24)
                    if not bin_box.intersects(forbidden) and bin_box.distance(start_pt) > 1.8 and not any(bin_box.intersects(s) for s in self.solids):
                        self.bins.append((ux, uz, rot))
                        self.solids.append(bin_box)
            if t in (0.18, 0.42, 0.66, 0.88):
                for side in (-1, 1):
                    lx = pt.x + side * 7.8
                    lz = pt.y + side * 1.9 - 2.2
                    post = Point(lx, lz).buffer(0.22)
                    if not post.intersects(forbidden) and post.distance(start_pt) > 2.0 and not any(post.intersects(s) for s in self.solids):
                        self.lamps.append((lx, lz))
                        self.solids.append(post)

        # Lush park canopy: mature plane trees & blue spruces filling both sides of the square (342866101 & 342866102).
        for tx, tz, h in (
            (-1374.0, -1088.0, 12.6), (-1384.0, -1072.0, 13.4), (-1392.0, -1050.0, 12.8),
            (-1386.0, -1032.0, 13.0), (-1338.0, -1084.0, 12.4), (-1332.0, -1066.0, 13.2),
            (-1342.0, -1044.0, 12.6), (-1348.0, -1024.0, 12.8),
            (-1370.0, -1098.0, 11.8), (-1336.0, -1096.0, 11.6),
        ):
            trunk = Point(tx, tz).buffer(0.45)
            if not trunk.intersects(forbidden) and trunk.distance(start_pt) > 2.6 and not any(trunk.intersects(s) for s in self.solids):
                self.trees.append((tx, tz, h, PLANE_TREE))

        for sx, sz, h in (
            (-1372.0, -1064.0, 5.8), (-1346.0, -1056.0, 5.8),
            (-1378.0, -1042.0, 5.4), (-1350.0, -1036.0, 5.4),
        ):
            sp = Point(sx, sz).buffer(0.75)
            if not sp.intersects(forbidden) and sp.distance(start_pt) > 2.5 and not any(sp.intersects(s) for s in self.solids):
                self.spruces.append((sx, sz, h))
                self.solids.append(sp)

    def vegetation(self, trees):
        trees.extend(self.trees)

    def traffic(self):
        return {
            "roads": [WESTBOUND_ROAD, EASTBOUND_ROAD],
            "walks": [SOUTH_WALK, NORTH_WALK, SQUARE_BOULEVARD_WALK],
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
            box_part(mesh, at, -half * 0.85, half * 0.85, -0.06, 0.24, 0.0, 2.35, STONE)
            box_part(mesh, at, -half * 0.72, half * 0.72, 0.24, 0.44, 0.0, 1.45, (194, 188, 174))
            box_part(mesh, at, -half * 0.94, half * 0.94, 0.44, 7.65, -0.04, 0.16, PLAZA_GLASS, 3)
            bays = 10
            for i in range(bays + 1):
                u = -half * 0.94 + i * (half * 1.88 / bays)
                box_part(mesh, at, u - 0.065, u + 0.065, 0.42, 7.72, -0.02, 0.24, DARK_STEEL, 1)
            for h in (3.15, 5.55, 7.68):
                box_part(mesh, at, -half * 0.95, half * 0.95, h - 0.07, h + 0.07, -0.02, 0.24, DARK_STEEL, 1)
            box_part(mesh, at, -half * 0.98, half * 0.98, 4.15, 4.62, -0.06, 4.45, CANOPY_TRIM, 1)
            box_part(mesh, at, -half * 0.94, half * 0.94, 4.08, 4.16, 0.45, 4.15, (226, 218, 198))
            for u in (-half * 0.6, 0.0, half * 0.6):
                box_part(mesh, at, u - 1.4, u + 1.4, 4.05, 4.09, 1.8, 2.45, LAMP_GLOBE, 77)
            for u in (-half * 0.76, half * 0.76):
                box_part(mesh, at, u - 0.14, u + 0.14, -0.05, 4.18, 3.65, 3.95, DARK_STEEL, 1)
            box_part(mesh, at, -half * 1.01, half * 1.01, 7.75, 9.48, -0.10, 0.55, STONE)
            sx, sy, sz = at(0.0, 5.38, 4.48)
            sign_panel(mesh, (sx, sy, sz), (normal[0], normal[2]), 10.6, 1.55, sign_row, rows, (32, 46, 62))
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

        # 3. Boulevard square stele, fountain, flower beds, spruces, umbrellas, benches, bins, and lamps.
        if self.stele and area.covers(Point(self.stele[0], self.stele[1])):
            sx, sz, shead = self.stele
            y = terrain.height(sx, sz)
            sat = frame(sx, y, sz, shead)
            box_part(mesh, sat, -2.15, 2.15, -0.06, 0.28, -0.24, 0.24, GRANITE)
            for u in (-1.95, 1.95):
                box_part(mesh, sat, u - 0.08, u + 0.08, 0.26, 2.75, -0.08, 0.08, DARK_STEEL, 1)
            nx, nz = math.sin(shead), -math.cos(shead)
            sign_panel(mesh, (sx, y + 2.15, sz), (nx, nz), 4.2, 1.02, sign_row + 2, rows, (44, 68, 52))
            sign_panel(mesh, (sx, y + 2.15, sz), (-nx, -nz), 4.2, 1.02, sign_row + 2, rows, (44, 68, 52))

        if self.fountain and area.covers(Point(self.fountain[0], self.fountain[1])):
            square_fountain(mesh, self.fountain[0], self.fountain[1], self.fountain[2], terrain)
        for fx, fz, fhead, hw, hl, accent in self.flower_beds:
            if area.covers(Point(fx, fz)):
                flower_bed(mesh, fx, fz, fhead, hw, hl, terrain, accent)
        for ux, uz, col in self.umbrellas:
            if area.covers(Point(ux, uz)):
                cafe_umbrella(mesh, ux, uz, terrain, col)
        for sx, sz, h in self.spruces:
            if area.covers(Point(sx, sz)):
                spruce_tree(mesh, sx, sz, terrain, h)
        for bx, bz, rot in self.benches:
            if area.covers(Point(bx, bz)):
                plaza_bench(mesh, bx, bz, rot, terrain)
        for ux, uz, rot in self.bins:
            if area.covers(Point(ux, uz)):
                litter_bin(mesh, ux, uz, rot, terrain)
        for lx, lz in self.lamps:
            if area.covers(Point(lx, lz)):
                plaza_lamp(mesh, lx, lz, terrain)
