"""Vishnyakovsky Square (park) and Krasnodar-1 central railway station & forecourt."""

from dataclasses import replace
import math

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from city_facades import SHOP, wall_frame
from city_greenery import PLANE_TREE
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import bake_crown, sign_panel


STATION = 32000816
VISHNYAKOVSKY_START = [-4408.0, -1442.0, 3.14]
KRASNODAR1_START = [-5154.7, -1283.4, -2.62]
SIGNS = (
    dict(name="ВИШНЯКОВСКИЙ СКВЕР", crossStreet="ул. Ставропольская", kind="square"),
    dict(name="КРАСНОДАР-I", crossStreet="ЖЕЛЕЗНОДОРОЖНЫЙ ВОКЗАЛ", kind="station"),
)
CREAM = (224, 214, 192)
LIMESTONE = (206, 198, 182)
GRANITE = (146, 144, 138)
DARK_STEEL = (48, 54, 58)
WARM_WOOD = (138, 92, 54)
WATER_BLUE = (56, 126, 144)
GOLD = (218, 184, 86)
LAMP_GLOBE = (234, 214, 160)
SPRUCE = (48, 86, 62)

VISH_EAST_ROAD = [[-4526.2, -1364.9], [-4389.0, -1373.3], [-4306.0, -1380.6], [-4180.0, -1396.0]]
VISH_WEST_ROAD = [[-4180.0, -1410.0], [-4301.0, -1398.2], [-4389.0, -1384.6], [-4526.2, -1372.0]]
VISH_WALK_NS = [[-4408.0, -1405.0], [-4408.0, -1462.0], [-4408.0, -1488.0], [-4408.0, -1542.0]]
VISH_WALK_EW = [[-4468.0, -1472.0], [-4418.0, -1472.0], [-4398.0, -1472.0], [-4352.0, -1472.0]]

K1_ROAD = [[-5182.5, -1275.6], [-5133.0, -1303.2], [-5100.9, -1313.2], [-5107.1, -1420.0]]
K1_WALK_1 = [[-5196.0, -1260.0], [-5162.0, -1280.0], [-5130.0, -1298.0]]
K1_WALK_2 = [[-5150.0, -1268.0], [-5140.0, -1292.0], [-5122.0, -1312.0]]


def krasnodar1_style(identity, style):
    if identity == STATION:
        return replace(style, material=SHOP, height=13.5, floors=3,
                       wall=CREAM, roof=(108, 118, 122), pitched=False, bare=True)
    return style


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


def fountain_basin(mesh, fx, fz, r, terrain):
    y = terrain.height(fx, fz)
    sides = 16
    for i in range(sides):
        a0 = i * math.tau / sides
        a1 = (i + 1) * math.tau / sides
        am = (a0 + a1) / 2
        seg_w = r * math.sin(math.pi / sides)
        sat = frame(fx + math.cos(am) * (r - 0.22), y, fz + math.sin(am) * (r - 0.22), am + math.pi / 2)
        box_part(mesh, sat, -seg_w - 0.04, seg_w + 0.04, -0.06, 0.62, -0.24, 0.24, GRANITE)
        box_part(mesh, sat, -seg_w - 0.05, seg_w + 0.05, 0.62, 0.72, -0.28, 0.28, LIMESTONE)
    fat = frame(fx, y, fz, 0.0)
    box_part(mesh, fat, -r * 0.78, r * 0.78, 0.42, 0.54, -r * 0.78, r * 0.78, WATER_BLUE, 3)
    box_part(mesh, fat, -0.82, 0.82, 0.45, 1.15, -0.82, 0.82, (82, 85, 88))
    box_part(mesh, fat, -0.48, 0.48, 1.15, 2.15, -0.48, 0.48, CREAM)
    box_part(mesh, fat, -0.20, 0.20, 2.15, 2.75, -0.20, 0.20, LAMP_GLOBE, 77)


class VishnyakovskyAndStation:
    def __init__(self, buildings, city, roads, rails):
        self.station = next((shape for identity, _, shape in buildings if identity == STATION), None)
        self.walks = []
        self.solids = []
        self.benches = []
        self.bins = []
        self.lamps = []
        self.spruces = []
        self.trees = []
        self.fountains = []
        self.stele = None
        self.station_wall = None

        # --- 1. Vishnyakovsky Square (-4408, -1472) ---
        v_center = Point(-4408.0, -1472.0)
        v_loc = v_center.buffer(110)
        v_forbid = unary_union([
            *[s for _, _, s in buildings if s.intersects(v_loc)],
            *[s for s in roads if s.intersects(v_loc)],
            *[s for s in rails if s.intersects(v_loc)],
        ])
        v_start = Point(VISHNYAKOVSKY_START[:2])
        ns_walk = LineString([(-4408.0, -1398.0), (-4408.0, -1552.0)]).buffer(3.2, cap_style="flat")
        ew_walk = LineString([(-4480.0, -1472.0), (-4344.0, -1472.0)]).buffer(3.0, cap_style="flat")
        rotunda = v_center.buffer(12.5)
        v_paved = ns_walk.union(ew_walk).union(rotunda).intersection(city).difference(v_forbid)
        if not v_paved.is_empty:
            self.walks.append(v_paved)

        v_basin = v_center.buffer(3.8)
        if not v_basin.intersects(v_forbid) and v_basin.distance(v_start) > 2.5:
            self.fountains.append((-4408.0, -1472.0, 3.6))
            self.solids.append(v_basin)

        st_box = footprint(-4402.0, -1412.0, 0.0, 2.2, 0.45)
        if not st_box.intersects(v_forbid) and st_box.distance(v_start) > 2.5:
            self.stele = (-4402.0, -1412.0, 0.0)
            self.solids.append(st_box)

        for bx, bz, rot in (
            (-4414.5, -1454.0, math.pi / 2), (-4401.5, -1454.0, -math.pi / 2),
            (-4414.5, -1490.0, math.pi / 2), (-4401.5, -1490.0, -math.pi / 2),
            (-4426.0, -1466.5, math.pi), (-4426.0, -1477.5, 0.0),
            (-4390.0, -1466.5, math.pi), (-4390.0, -1477.5, 0.0),
        ):
            box = footprint(bx, bz, rot, 0.96, 0.34)
            if not box.intersects(v_forbid) and box.distance(v_start) > 2.2 and not any(box.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, rot))
                self.solids.append(box)
                ux, uz = bx + math.cos(rot) * 1.32, bz + math.sin(rot) * 1.32
                bin_box = footprint(ux, uz, rot, 0.24, 0.24)
                if not bin_box.intersects(v_forbid) and bin_box.distance(v_start) > 1.8 and not any(bin_box.intersects(s) for s in self.solids):
                    self.bins.append((ux, uz, rot))
                    self.solids.append(bin_box)

        for lx, lz in (
            (-4413.5, -1434.0), (-4402.5, -1434.0),
            (-4413.5, -1462.0), (-4402.5, -1462.0),
            (-4413.5, -1482.0), (-4402.5, -1482.0),
            (-4413.5, -1512.0), (-4402.5, -1512.0),
        ):
            post = Point(lx, lz).buffer(0.24)
            if not post.intersects(v_forbid) and post.distance(v_start) > 2.0 and not any(post.intersects(s) for s in self.solids):
                self.lamps.append((lx, lz))
                self.solids.append(post)

        for tx, tz, h in (
            (-4424.0, -1438.0, 12.6), (-4392.0, -1438.0, 12.2),
            (-4426.0, -1506.0, 13.0), (-4390.0, -1506.0, 12.4),
            (-4444.0, -1456.0, 11.8), (-4372.0, -1456.0, 12.0),
            (-4444.0, -1488.0, 12.5), (-4372.0, -1488.0, 11.9),
        ):
            trunk = Point(tx, tz).buffer(0.45)
            if not trunk.intersects(v_forbid) and trunk.distance(v_start) > 2.6 and not any(trunk.intersects(s) for s in self.solids):
                self.trees.append((tx, tz, h, PLANE_TREE))

        # --- 2. Krasnodar-1 Station & Privokzalnaya Square (-5171, -1254) ---
        if self.station is not None:
            ring = list(self.station.exterior.coords)
            edges = [(a, b) for a, b in zip(ring, ring[1:]) if math.dist(a, b) > 40]
            if edges:
                a, b = min(edges, key=lambda edge: LineString(edge).distance(Point(-5145.0, -1305.0)))
                length, normal, wall = wall_frame(a, b)
                # Ensure outward normal points toward Privokzalnaya Square (more negative z).
                if normal[2] > 0:
                    length, normal, wall = wall_frame(b, a)
                self.station_wall = (length, normal, wall)
                heading = math.atan2(normal[2], normal[0]) + math.pi / 2
                k_start = Point(KRASNODAR1_START[:2])
                k_loc = Point(-5155.0, -1285.0).buffer(95)
                k_forbid = unary_union([
                    *[s for _, _, s in buildings if s.intersects(k_loc)],
                    *[s for s in roads if s.intersects(k_loc)],
                ])
                forecourt = Polygon([
                    wall(-4.0, 0, -0.2)[::2],
                    wall(length + 4.0, 0, -0.2)[::2],
                    wall(length + 4.0, 0, 44.0)[::2],
                    wall(-4.0, 0, 44.0)[::2],
                ]).intersection(city).difference(k_forbid)
                if not forecourt.is_empty:
                    self.walks.append(forecourt)

                # Station forecourt fountain slightly east of the spawn sightline.
                fx, _, fz = wall(length * 0.25, 0, 22.0)
                k_basin = Point(fx, fz).buffer(3.6)
                if not k_basin.intersects(k_forbid) and k_basin.distance(k_start) > 2.5:
                    self.fountains.append((fx, fz, 3.3))
                    self.solids.append(k_basin)

                # Blue spruces & lamps framing the grand station portico.
                for u, v, h in (
                    (length * 0.12, 10.0, 6.2), (length * 0.88, 10.0, 6.2),
                    (length * 0.16, 26.0, 5.8), (length * 0.84, 26.0, 5.8),
                ):
                    sx, _, sz = wall(u, 0, v)
                    sp = Point(sx, sz).buffer(0.75)
                    if not sp.intersects(k_forbid) and sp.distance(k_start) > 2.5 and not any(sp.intersects(s) for s in self.solids):
                        self.spruces.append((sx, sz, h))
                        self.solids.append(sp)

                for u, v in (
                    (length * 0.32, 11.5), (length * 0.68, 11.5),
                    (length * 0.32, 24.5), (length * 0.68, 24.5),
                    (length * 0.32, 37.5), (length * 0.68, 37.5),
                ):
                    lx, _, lz = wall(u, 0, v)
                    post = Point(lx, lz).buffer(0.24)
                    if not post.intersects(k_forbid) and post.distance(k_start) > 2.0 and not any(post.intersects(s) for s in self.solids):
                        self.lamps.append((lx, lz))
                        self.solids.append(post)

                for u, v, rot in (
                    (length * 0.36, 16.5, heading + math.pi / 2),
                    (length * 0.64, 16.5, heading - math.pi / 2),
                    (length * 0.36, 30.5, heading + math.pi / 2),
                    (length * 0.64, 30.5, heading - math.pi / 2),
                ):
                    bx, _, bz = wall(u, 0, v)
                    box = footprint(bx, bz, rot, 0.96, 0.34)
                    if not box.intersects(k_forbid) and box.distance(k_start) > 2.2 and not any(box.intersects(s) for s in self.solids):
                        self.benches.append((bx, bz, rot))
                        self.solids.append(box)

    def vegetation(self, trees):
        trees.extend(self.trees)

    def vishnyakovsky_traffic(self):
        return {
            "roads": [VISH_EAST_ROAD, VISH_WEST_ROAD],
            "walks": [VISH_WALK_NS, VISH_WALK_EW],
        }

    def krasnodar1_traffic(self):
        return {
            "roads": [K1_ROAD],
            "walks": [K1_WALK_1, K1_WALK_2],
        }

    def bake(self, mesh, area, terrain, sign_row, rows):
        # 1. Vishnyakovsky entrance stele.
        if self.stele and area.covers(Point(self.stele[0], self.stele[1])):
            sx, sz, shead = self.stele
            y = terrain.height(sx, sz)
            at = frame(sx, y, sz, shead)
            box_part(mesh, at, -2.15, 2.15, -0.06, 0.28, -0.24, 0.24, GRANITE)
            for u in (-1.95, 1.95):
                box_part(mesh, at, u - 0.08, u + 0.08, 0.26, 2.75, -0.08, 0.08, DARK_STEEL, 1)
            sign_panel(mesh, (sx, y + 2.15, sz), (0.0, -1.0), 4.2, 1.02, sign_row, rows, (44, 68, 52))
            sign_panel(mesh, (sx, y + 2.15, sz), (0.0, 1.0), 4.2, 1.02, sign_row, rows, (44, 68, 52))

        # 2. Krasnodar-1 grand classical station facade, 6-column portico, clock tower & golden spire.
        if self.station_wall is not None:
            length, normal, wall = self.station_wall
            mx, _, mz = wall(length / 2, 0, 0.16)
            if area.covers(Point(mx, mz)):
                base = terrain.height(mx, mz)
                heading = math.atan2(normal[2], normal[0]) + math.pi / 2
                at = frame(mx, base, mz, heading)
                half = length * 0.48
                # Wide granite entrance stairs.
                for step, (w, d, y0, y1) in enumerate((
                    (16.5, 4.4, -0.08, 0.24),
                    (15.6, 3.6, 0.24, 0.50),
                    (14.7, 2.8, 0.50, 0.76),
                    (13.8, 2.0, 0.76, 1.02),
                )):
                    box_part(mesh, at, -w, w, y0, y1, 0.0, d, GRANITE if step % 2 == 0 else LIMESTONE)
                # Full-length classical facade window bays (tall arched-style glazing + cream pilasters).
                box_part(mesh, at, -half, half, 1.0, 11.4, -0.04, 0.16, (52, 82, 98), 3)
                bays = 16
                for i in range(bays + 1):
                    u = -half + i * (half * 2 / bays)
                    box_part(mesh, at, u - 0.34, u + 0.34, 0.9, 11.8, -0.04, 0.55, CREAM)
                box_part(mesh, at, -half - 0.4, half + 0.4, 11.6, 13.6, -0.08, 0.95, CREAM)
                # Grand 6-column central Stalinist-classical portico.
                box_part(mesh, at, -14.8, 14.8, 10.4, 12.2, 0.0, 5.4, CREAM)
                box_part(mesh, at, -15.2, 15.2, 12.1, 13.4, 0.2, 5.8, LIMESTONE)
                for u in (-12.5, -7.5, -2.5, 2.5, 7.5, 12.5):
                    box_part(mesh, at, u - 0.55, u + 0.55, 0.75, 1.35, 3.85, 4.95, GRANITE)
                    box_part(mesh, at, u - 0.42, u + 0.42, 1.35, 10.1, 3.98, 4.82, CREAM)
                    box_part(mesh, at, u - 0.56, u + 0.56, 10.1, 10.45, 3.84, 4.96, LIMESTONE)
                # Warm glowing portico soffit.
                for u in (-8.5, 0.0, 8.5):
                    box_part(mesh, at, u - 2.2, u + 2.2, 10.35, 10.42, 2.0, 3.2, LAMP_GLOBE, 77)
                # Iconic central clock tower & spire rising to 27m!
                box_part(mesh, at, -6.2, 6.2, 13.4, 19.2, -1.8, 2.8, CREAM)
                box_part(mesh, at, -6.6, 6.6, 19.0, 19.7, -2.1, 3.1, LIMESTONE)
                # Glowing station clock face on the tower front.
                box_part(mesh, at, -1.75, 1.75, 14.6, 18.1, 2.75, 2.95, DARK_STEEL, 1)
                box_part(mesh, at, -1.48, 1.48, 14.88, 17.82, 2.92, 3.04, LAMP_GLOBE, 77)
                # Upper lantern tier + golden spire.
                box_part(mesh, at, -3.6, 3.6, 19.7, 22.8, -1.0, 1.8, CREAM)
                box_part(mesh, at, -2.0, 2.0, 22.8, 24.4, -0.4, 1.2, (112, 128, 130))
                box_part(mesh, at, -0.22, 0.22, 24.4, 28.4, 0.2, 0.6, GOLD, 2)
                box_part(mesh, at, -0.58, 0.58, 28.1, 29.2, 0.1, 0.7, GOLD, 77)
                # Station title sign centered on the portico entablature.
                sx, sy, sz = at(0.0, 11.4, 5.84)
                sign_panel(mesh, (sx, sy, sz), (normal[0], normal[2]), 14.5, 1.65, sign_row + 1, rows, (34, 52, 74))

        for fx, fz, rad in self.fountains:
            if area.covers(Point(fx, fz)):
                fountain_basin(mesh, fx, fz, rad, terrain)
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
