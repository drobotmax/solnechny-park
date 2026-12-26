"""Western Stavropolskaya & Tamanskaya Street junction, tram corridor, and corner plaza."""

import math

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from city_facades import wall_frame
from city_greenery import PLANE_TREE
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import sign_panel


CORNER_SHOP = 46691627
START = [-3136.0, -1554.0, 0.08]
SIGNS = (
    dict(name="ТАМАНСКАЯ УЛИЦА", crossStreet="ул. Ставропольская", kind="junction"),
    dict(name="ТАМАНСКИЙ", crossStreet="ТОРГОВЫЙ ДОМ", kind="shop"),
)
GRANITE = (146, 144, 138)
DARK_STEEL = (48, 54, 58)
WARM_WOOD = (138, 92, 54)
LAMP_GLOBE = (234, 214, 160)

# Live Stavropolskaya Westbound & Eastbound carriageways and sidewalks around Tamanskaya.
EASTBOUND_ROAD = [
    [-3402.15, -1494.57], [-3224.63, -1516.84], [-3133.72, -1528.09], [-2956.25, -1550.17],
]
WESTBOUND_ROAD = [
    [-2963.0, -1564.2], [-3066.48, -1551.56], [-3155.58, -1540.78], [-3332.63, -1518.71],
]
SOUTH_WALK = [
    [-3040.0, -1563.5], [-3120.0, -1554.5], [-3160.0, -1550.0], [-3260.0, -1538.0],
]
NORTH_WALK = [
    [-3260.0, -1506.0], [-3145.0, -1519.0], [-3050.0, -1530.5],
]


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


def street_lamp(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    box_part(mesh, at, -0.14, 0.14, -0.08, 0.74, -0.14, 0.14, DARK_STEEL, 1)
    box_part(mesh, at, -0.065, 0.065, 0.70, 6.85, -0.065, 0.065, (72, 80, 84), 1)
    box_part(mesh, at, -1.25, 1.25, 6.68, 6.82, -0.06, 0.06, (72, 80, 84), 1)
    for u in (-1.08, 1.08):
        box_part(mesh, at, u - 0.24, u + 0.24, 6.56, 6.72, -0.16, 0.16, DARK_STEEL, 1)
        box_part(mesh, at, u - 0.20, u + 0.20, 6.46, 6.58, -0.13, 0.13, LAMP_GLOBE, 77)


def traffic_signal(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    box_part(mesh, at, -0.08, 0.08, -0.08, 4.45, -0.08, 0.08, (86, 92, 94), 1)
    box_part(mesh, at, -0.18, 0.18, 3.05, 4.18, -0.14, 0.16, (38, 42, 44), 1)
    box_part(mesh, at, -0.10, 0.10, 3.84, 4.04, 0.15, 0.20, (214, 48, 42), 82)
    box_part(mesh, at, -0.10, 0.10, 3.52, 3.72, 0.15, 0.20, (226, 178, 46), 2)
    box_part(mesh, at, -0.10, 0.10, 3.20, 3.40, 0.15, 0.20, (54, 196, 108), 81)


class TamanskayaWest:
    def __init__(self, buildings, city, roads, rails):
        self.shop = next((shape for identity, _, shape in buildings if identity == CORNER_SHOP), None)
        self.walks = []
        self.solids = []
        self.benches = []
        self.bins = []
        self.lamps = []
        self.signals = []
        self.trees = []
        self.stele = None

        center = Point(-3144.0, -1536.0)
        locality = center.buffer(95)
        nearby_buildings = unary_union([s for _, _, s in buildings if s.intersects(locality)])
        nearby_roads = unary_union([s for s in roads if s.intersects(locality)])
        nearby_rails = unary_union([s for s in rails if s.intersects(locality)])
        forbidden = nearby_buildings.union(nearby_roads).union(nearby_rails)
        start_pt = Point(START[:2])

        # Paved corner plazas on south and north sides of Stavropolskaya x Tamanskaya.
        south_plaza = Polygon([
            (-3182.0, -1546.0), (-3102.0, -1555.0), (-3102.0, -1574.0), (-3182.0, -1566.0),
        ]).intersection(city).difference(forbidden)
        north_plaza = Polygon([
            (-3180.0, -1502.0), (-3100.0, -1511.0), (-3100.0, -1524.0), (-3180.0, -1516.0),
        ]).intersection(city).difference(forbidden)
        for p in (south_plaza, north_plaza):
            if not p.is_empty:
                self.walks.append(p)

        # Corner stele "ТАМАНСКАЯ УЛИЦА / ул. Ставропольская".
        stx, stz, sthead = -3122.0, -1556.5, 0.12
        st_box = footprint(stx, stz, sthead, 2.2, 0.45)
        if not st_box.intersects(forbidden) and st_box.distance(start_pt) > 2.5:
            self.stele = (stx, stz, sthead)
            self.solids.append(st_box)

        # Benches & bins along the south and north corner plazas.
        for bx, bz, rot in (
            (-3148.0, -1557.5, -0.12),
            (-3128.0, -1559.5, -0.12),
            (-3152.0, -1512.0, math.pi - 0.12),
            (-3126.0, -1515.0, math.pi - 0.12),
        ):
            box = footprint(bx, bz, rot, 0.96, 0.34)
            if not box.intersects(forbidden) and box.distance(start_pt) > 2.2 and not any(box.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, rot))
                self.solids.append(box)
                ux, uz = bx + math.cos(rot) * 1.32, bz + math.sin(rot) * 1.32
                bin_box = footprint(ux, uz, rot, 0.24, 0.24)
                if not bin_box.intersects(forbidden) and bin_box.distance(start_pt) > 1.8 and not any(bin_box.intersects(s) for s in self.solids):
                    self.bins.append((ux, uz, rot))
                    self.solids.append(bin_box)

        # Warm glowing streetlamps and corner traffic lights.
        for lx, lz, lhead in (
            (-3162.0, -1552.0, -0.12),
            (-3114.0, -1557.5, -0.12),
            (-3162.0, -1515.0, -0.12),
            (-3114.0, -1520.5, -0.12),
        ):
            post = Point(lx, lz).buffer(0.24)
            if not post.intersects(forbidden) and post.distance(start_pt) > 2.2 and not any(post.intersects(s) for s in self.solids):
                self.lamps.append((lx, lz, lhead))
                self.solids.append(post)

        for gx, gz, ghead in (
            (-3146.5, -1550.5, 1.45),
            (-3135.0, -1521.5, -1.68),
        ):
            post = Point(gx, gz).buffer(0.24)
            if not post.intersects(forbidden) and post.distance(start_pt) > 2.0 and not any(post.intersects(s) for s in self.solids):
                self.signals.append((gx, gz, ghead))
                self.solids.append(post)

        for tx, tz, h in (
            (-3170.0, -1558.5, 11.8),
            (-3108.0, -1564.5, 12.2),
            (-3170.0, -1508.0, 11.4),
            (-3108.0, -1515.5, 12.0),
        ):
            trunk = Point(tx, tz).buffer(0.45)
            if not trunk.intersects(forbidden) and trunk.distance(start_pt) > 2.6 and not any(trunk.intersects(s) for s in self.solids):
                self.trees.append((tx, tz, h, PLANE_TREE))

    def vegetation(self, trees):
        trees.extend(self.trees)

    def traffic(self):
        return {
            "roads": [EASTBOUND_ROAD, WESTBOUND_ROAD],
            "walks": [SOUTH_WALK, NORTH_WALK],
        }

    def bake(self, mesh, area, terrain, sign_row, rows):
        if self.stele and area.covers(Point(self.stele[0], self.stele[1])):
            sx, sz, shead = self.stele
            y = terrain.height(sx, sz)
            at = frame(sx, y, sz, shead)
            box_part(mesh, at, -2.15, 2.15, -0.06, 0.28, -0.24, 0.24, GRANITE)
            for u in (-1.95, 1.95):
                box_part(mesh, at, u - 0.08, u + 0.08, 0.26, 2.75, -0.08, 0.08, DARK_STEEL, 1)
            nx, nz = math.sin(shead), -math.cos(shead)
            sign_panel(mesh, (sx, y + 2.18, sz), (nx, nz), 4.0, 1.02, sign_row, rows, (26, 62, 92))
            sign_panel(mesh, (sx, y + 2.18, sz), (-nx, -nz), 4.0, 1.02, sign_row, rows, (26, 62, 92))

        for bx, bz, rot in self.benches:
            if area.covers(Point(bx, bz)):
                bench(mesh, bx, bz, rot, terrain)
        for ux, uz, rot in self.bins:
            if area.covers(Point(ux, uz)):
                litter_bin(mesh, ux, uz, rot, terrain)
        for lx, lz, lhead in self.lamps:
            if area.covers(Point(lx, lz)):
                street_lamp(mesh, lx, lz, lhead, terrain)
        for gx, gz, ghead in self.signals:
            if area.covers(Point(gx, gz)):
                traffic_signal(mesh, gx, gz, ghead, terrain)

        if self.shop is not None:
            ring = list(self.shop.exterior.coords)
            edges = [(a, b) for a, b in zip(ring, ring[1:]) if math.dist(a, b) > 8]
            if edges:
                a, b = min(edges, key=lambda edge: LineString(edge).distance(Point(-3160.0, -1550.0)))
                plen, pnorm, pwall = wall_frame(a, b)
                px, _, pz = pwall(plen / 2, 0, 0.12)
                if area.covers(Point(px, pz)):
                    pbase = terrain.height(px, pz)
                    phead = math.atan2(pnorm[2], pnorm[0]) + math.pi / 2
                    pat = frame(px, pbase, pz, phead)
                    half = plen * 0.46
                    box_part(mesh, pat, -half, half, 2.75, 3.12, -0.04, 1.15, (52, 76, 94), 1)
                    box_part(mesh, pat, -half * 0.92, half * 0.92, 0.28, 2.70, -0.03, 0.14, (64, 98, 108), 3)
                    sx, sy, sz = pat(0.0, 3.45, 0.22)
                    sign_panel(mesh, (sx, sy, sz), (pnorm[0], pnorm[2]), min(8.0, plen * 0.65), 0.85, sign_row + 1, rows, (52, 76, 94))
