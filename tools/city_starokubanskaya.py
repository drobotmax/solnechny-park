"""Starokubanskaya and Stavropolskaya roundabout junction, floral islands, and pocket square."""

import math

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from city_facades import wall_frame
from city_greenery import PLANE_TREE
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import bake_crown, sign_panel


PAVILION = 164490949
START = [-594.0, -918.5, 2.92]
SIGNS = (
    dict(name="СТАРОКУБАНСКОЕ КОЛЬЦО", crossStreet="ул. Ставропольская", kind="junction"),
    dict(name="СТАРОКУБАНСКАЯ", crossStreet="ТОРГОВЫЙ РЯД", kind="shop"),
)
STONE = (204, 198, 184)
GRANITE = (146, 144, 138)
DARK_STEEL = (48, 54, 58)
WARM_WOOD = (138, 92, 54)
LAMP_GLOBE = (234, 214, 160)
FLOWER_RED = (188, 58, 62)
FLOWER_GOLD = (224, 178, 56)
FLOWER_GREEN = (64, 114, 62)

# Closed roundabout traffic loop along the real OSM circular carriageways.
ROUNDABOUT_LOOP = [
    [-564.6, -900.3], [-578.2, -905.6], [-589.7, -904.9], [-604.8, -900.3],
    [-617.0, -888.2], [-622.5, -870.8], [-616.4, -851.2], [-605.0, -838.8],
    [-589.7, -832.3], [-565.7, -835.3], [-550.3, -846.6], [-546.0, -853.8],
    [-544.1, -868.2], [-550.5, -886.8], [-560.6, -897.7], [-564.6, -900.3],
]
WESTBOUND_STAV = [
    [-600.0, -902.7], [-614.7, -904.1], [-623.8, -907.0], [-712.8, -948.8], [-792.4, -973.4],
]
SOUTH_WALK = [
    [-534.5, -885.5], [-563.0, -900.9], [-598.8, -917.0], [-632.8, -917.9], [-710.9, -956.9],
]
CROSS_WALK = [
    [-602.6, -838.7], [-588.4, -860.9], [-579.1, -875.1], [-563.0, -900.9],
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


def twin_mast(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    box_part(mesh, at, -0.16, 0.16, -0.08, 0.82, -0.16, 0.16, DARK_STEEL, 1)
    box_part(mesh, at, -0.075, 0.075, 0.78, 7.65, -0.075, 0.075, (74, 82, 86), 1)
    box_part(mesh, at, -1.65, 1.65, 7.45, 7.62, -0.06, 0.06, (74, 82, 86), 1)
    for u in (-1.45, 1.45):
        box_part(mesh, at, u - 0.28, u + 0.28, 7.36, 7.52, -0.18, 0.18, DARK_STEEL, 1)
        box_part(mesh, at, u - 0.24, u + 0.24, 7.24, 7.38, -0.15, 0.15, LAMP_GLOBE, 77)


def traffic_signal(mesh, x, z, heading, terrain):
    at = frame(x, terrain.height(x, z), z, heading)
    box_part(mesh, at, -0.08, 0.08, -0.08, 4.45, -0.08, 0.08, (86, 92, 94), 1)
    box_part(mesh, at, -0.18, 0.18, 3.05, 4.18, -0.14, 0.16, (38, 42, 44), 1)
    # Red, amber, green lenses (red & green softly emissive at dusk/night).
    box_part(mesh, at, -0.10, 0.10, 3.84, 4.04, 0.15, 0.20, (214, 48, 42), 82)
    box_part(mesh, at, -0.10, 0.10, 3.52, 3.72, 0.15, 0.20, (226, 178, 46), 2)
    box_part(mesh, at, -0.10, 0.10, 3.20, 3.40, 0.15, 0.20, (54, 196, 108), 81)


def floral_terrace(mesh, x, z, r, terrain):
    y = terrain.height(x, z)
    sides = 14
    for tier, (rad, h0, h1, rim_col, fill_col) in enumerate((
        (r, -0.06, 0.44, GRANITE, FLOWER_GREEN),
        (r * 0.68, 0.42, 0.78, STONE, FLOWER_GOLD),
        (r * 0.36, 0.76, 1.08, STONE, FLOWER_RED),
    )):
        for i in range(sides):
            a0 = i * math.tau / sides
            a1 = (i + 1) * math.tau / sides
            am = (a0 + a1) / 2
            seg_w = rad * math.sin(math.pi / sides)
            sat = frame(x + math.cos(am) * (rad - 0.16), y, z + math.sin(am) * (rad - 0.16), am + math.pi / 2)
            box_part(mesh, sat, -seg_w - 0.04, seg_w + 0.04, h0, h1, -0.18, 0.18, rim_col)
        bake_crown(mesh, x, y + h1 + 0.06, z, rad * 0.78, 0.28 + 0.06 * tier, 0.31 * tier, fill_col, 6)


class StarokubanskayaJunction:
    def __init__(self, buildings, city, roads, rails, stops):
        self.pavilion = next((shape for identity, _, shape in buildings if identity == PAVILION), None)
        self.walks = []
        self.solids = []
        self.terraces = []
        self.masts = []
        self.signals = []
        self.benches = []
        self.bins = []
        self.trees = []
        self.stele = None

        center = Point(-583.0, -868.0)
        locality = center.buffer(115)
        nearby_buildings = unary_union([s for _, _, s in buildings if s.intersects(locality)])
        nearby_roads = unary_union([s for s in roads if s.intersects(locality)])
        nearby_rails = unary_union([s for s in rails if s.intersects(locality)])
        nearby_stops = unary_union([s for s in stops if s.intersects(locality)])
        forbidden = nearby_buildings.union(nearby_roads).union(nearby_rails).union(nearby_stops)
        start_pt = Point(START[:2])

        # Paved pocket square on the southern edge of the roundabout (around START).
        pocket = Polygon([
            (-608.0, -914.0), (-582.0, -910.0), (-578.0, -928.0), (-608.0, -932.0),
        ]).intersection(city).difference(forbidden)
        if not pocket.is_empty:
            self.walks.append(pocket)

        # Two tiered Krasnodar floral terraces on the north and south roundabout green islands.
        for tx, tz, rad in ((-580.5, -850.5, 3.6), (-590.5, -887.5, 3.4)):
            disc = Point(tx, tz).buffer(rad + 0.35)
            if not disc.intersects(forbidden) and disc.distance(start_pt) > 2.5:
                self.terraces.append((tx, tz, rad))
                self.solids.append(disc)

        # Illuminated "СТАРОКУБАНСКОЕ КОЛЬЦО" stele on the south island facing the approach.
        sx, sz, shead = -575.5, -889.0, -0.35
        st_box = footprint(sx, sz, shead, 2.35, 0.48)
        if not st_box.intersects(forbidden) and st_box.distance(start_pt) > 2.5 and not any(st_box.intersects(s) for s in self.solids):
            self.stele = (sx, sz, shead)
            self.solids.append(st_box)

        # Tall twin-arm streetlamp masts illuminating the roundabout and approaches.
        for mx, mz, mhead in (
            (-595.0, -848.0, 0.55),
            (-566.5, -884.0, 0.55),
            (-614.0, -906.0, 0.30),
            (-551.5, -834.0, -0.45),
        ):
            post = Point(mx, mz).buffer(0.28)
            if not post.intersects(forbidden) and post.distance(start_pt) > 2.2 and not any(post.intersects(s) for s in self.solids):
                self.masts.append((mx, mz, mhead))
                self.solids.append(post)

        # Traffic lights guarding the tram & roundabout approaches.
        for gx, gz, ghead in (
            (-610.5, -899.5, 2.55),
            (-557.0, -895.0, -2.55),
            (-556.0, -839.5, -0.55),
            (-612.5, -843.5, 0.55),
        ):
            post = Point(gx, gz).buffer(0.24)
            if not post.intersects(forbidden) and post.distance(start_pt) > 2.0 and not any(post.intersects(s) for s in self.solids):
                self.signals.append((gx, gz, ghead))
                self.solids.append(post)

        # Pocket square benches and litter bins at the south pedestrian terrace.
        for bx, bz, rot in (
            (-602.5, -922.0, 0.25),
            (-597.5, -924.5, 0.25),
            (-587.5, -921.5, -0.25),
            (-583.0, -919.5, -0.25),
        ):
            box = footprint(bx, bz, rot, 0.96, 0.34)
            if pocket.covers(box) and box.distance(start_pt) > 2.2 and not any(box.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, rot))
                self.solids.append(box)
                ux, uz = bx + math.cos(rot) * 1.32, bz + math.sin(rot) * 1.32
                bin_box = footprint(ux, uz, rot, 0.24, 0.24)
                if pocket.covers(bin_box) and bin_box.distance(start_pt) > 1.8 and not any(bin_box.intersects(s) for s in self.solids):
                    self.bins.append((ux, uz, rot))
                    self.solids.append(bin_box)

        # Framing plane trees in the south square and outer verges.
        for tx, tz, h in (
            (-606.5, -927.5, 11.4),
            (-581.5, -926.0, 12.0),
            (-601.5, -847.0, 10.6),
            (-561.5, -889.5, 10.8),
        ):
            trunk = Point(tx, tz).buffer(0.45)
            if not trunk.intersects(forbidden) and trunk.distance(start_pt) > 2.6 and not any(trunk.intersects(s) for s in self.solids):
                self.trees.append((tx, tz, h, PLANE_TREE))

    def vegetation(self, trees):
        trees.extend(self.trees)

    def traffic(self):
        return {
            "roads": [ROUNDABOUT_LOOP, WESTBOUND_STAV],
            "walks": [SOUTH_WALK, CROSS_WALK],
        }

    def bake(self, mesh, area, terrain, sign_row, rows):
        for tx, tz, rad in self.terraces:
            if area.covers(Point(tx, tz)):
                floral_terrace(mesh, tx, tz, rad, terrain)

        if self.stele and area.covers(Point(self.stele[0], self.stele[1])):
            sx, sz, shead = self.stele
            y = terrain.height(sx, sz)
            at = frame(sx, y, sz, shead)
            box_part(mesh, at, -2.25, 2.25, -0.06, 0.34, -0.28, 0.28, GRANITE)
            for u in (-2.05, 2.05):
                box_part(mesh, at, u - 0.09, u + 0.09, 0.32, 3.15, -0.09, 0.09, DARK_STEEL, 1)
            box_part(mesh, at, -2.18, 2.18, 3.12, 3.24, -0.14, 0.14, LAMP_GLOBE, 77)
            nx, nz = math.sin(shead), -math.cos(shead)
            sign_panel(mesh, (sx, y + 2.38, sz), (nx, nz), 4.2, 1.15, sign_row, rows, (26, 62, 92))
            sign_panel(mesh, (sx, y + 2.38, sz), (-nx, -nz), 4.2, 1.15, sign_row, rows, (26, 62, 92))

        for mx, mz, mhead in self.masts:
            if area.covers(Point(mx, mz)):
                twin_mast(mesh, mx, mz, mhead, terrain)
        for gx, gz, ghead in self.signals:
            if area.covers(Point(gx, gz)):
                traffic_signal(mesh, gx, gz, ghead, terrain)
        for bx, bz, rot in self.benches:
            if area.covers(Point(bx, bz)):
                bench(mesh, bx, bz, rot, terrain)
        for ux, uz, rot in self.bins:
            if area.covers(Point(ux, uz)):
                litter_bin(mesh, ux, uz, rot, terrain)

        # Retail pavilion frontage on Stavropolskaya 268/2 facing the western approach.
        if self.pavilion is not None:
            ring = list(self.pavilion.exterior.coords)
            edges = [(a, b) for a, b in zip(ring, ring[1:]) if math.dist(a, b) > 10]
            if edges:
                a, b = min(edges, key=lambda edge: LineString(edge).distance(Point(-660.0, -892.0)))
                plen, pnorm, pwall = wall_frame(a, b)
                px, _, pz = pwall(plen / 2, 0, 0.12)
                if area.covers(Point(px, pz)):
                    pbase = terrain.height(px, pz)
                    phead = math.atan2(pnorm[2], pnorm[0]) + math.pi / 2
                    pat = frame(px, pbase, pz, phead)
                    half = plen * 0.47
                    box_part(mesh, pat, -half, half, 2.75, 3.12, -0.04, 1.15, (52, 76, 94), 1)
                    box_part(mesh, pat, -half * 0.94, half * 0.94, 0.28, 2.70, -0.03, 0.14, (64, 98, 108), 3)
                    sx, sy, sz = pat(0.0, 3.45, 0.22)
                    sign_panel(mesh, (sx, sy, sz), (pnorm[0], pnorm[2]), min(8.2, plen * 0.62), 0.85, sign_row + 1, rows, (52, 76, 94))
