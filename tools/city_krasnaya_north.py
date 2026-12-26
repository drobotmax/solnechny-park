"""Northern Krasnaya Street: Teatralnaya Square, Galereya, Aleksandrovsky Boulevard, Triumphal Arch, and 50 real OSM storefronts."""

import math

from shapely.geometry import LineString, Point
from shapely.ops import unary_union

from city_center import (DARK_STEEL, GOLD, GRANITE, LAMP_GLOBE, SPRUCE, STONE, WARM_WOOD, WATER_BLUE,
                         bench, litter_bin, park_lamp, spruce_tree, stop_shelter)
from city_facades import wall_frame
from city_greenery import PLANE_TREE
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import sign_panel


DRAMA_THEATRE = 30988064
GALEREYA = 40794592
UNIVERMAG = 26941657
DOM_KNIGI = 292676226

TEATRALNAYA_START = [-6275.0, -3120.0, 1.45]
ALEXANDROVSKY_START = [-6010.0, -4256.0, 0.23]

DARK_GLASS = (54, 88, 102)
ARCH_BRICK = (164, 72, 58)
ARCH_STONE = (224, 218, 204)
ARCH_ROOF = (52, 92, 74)

# Krasnaya Street centerline from Zhukov Square (-1600) north past Univermag Krasnodar (-4550).
KRASNAYA_AXIS = LineString([
    (-6624.6, -1841.8), (-6547.9, -2141.8), (-6487.6, -2441.8), (-6392.9, -2741.8),
    (-6326.0, -3041.8), (-6273.5, -3341.8), (-6175.0, -3641.8), (-6116.7, -3941.8),
    (-6009.3, -4241.8), (-5928.7, -4541.8), (-5891.5, -4841.8),
])

LANDMARK_SIGNS = (
    dict(name="ТЕАТРАЛЬНАЯ ПЛОЩАДЬ", crossStreet="ул. Красная", kind="square"),
    dict(name="ТЕАТР ДРАМЫ", crossStreet="им. М. Горького", kind="theatre"),
    dict(name="ГАЛЕРЕЯ КРАСНОДАР", crossStreet="ТОРГОВЫЙ ЦЕНТР", kind="mall"),
    dict(name="АЛЕКСАНДРОВСКИЙ БУЛЬВАР", crossStreet="Триумфальная арка", kind="square"),
    dict(name="УНИВЕРМАГ КРАСНОДАР", crossStreet="Красная, 157", kind="mall"),
    dict(name="ДОМ КНИГИ", crossStreet="Красная, 43", kind="institution"),
    dict(name="ТЕАТРАЛЬНАЯ ПЛОЩАДЬ", crossStreet="ОСТАНОВКА", kind="stop"),
    dict(name="ГАЛЕРЕЯ КРАСНОДАР", crossStreet="ОСТАНОВКА", kind="stop"),
    dict(name="АЛЕКСАНДРОВСКИЙ БУЛЬВАР", crossStreet="ОСТАНОВКА", kind="stop"),
)

# 50 real OSM-verified storefronts along Krasnaya St (from Dom Knigi south to Univermag Krasnodar north).
STOREFRONTS = (
    (170896986, -6540.5, -2057.7, "СЫРОВАРНЯ", "РЕСТОРАН", "restaurant", (78, 46, 36)),
    (170896986, -6533.6, -2088.5, "МОСКВА", "РЕСТОРАН", "restaurant", (72, 42, 38)),
    (78687955, -6539.3, -2119.0, "585 ЗОЛОТОЙ", "ЮВЕЛИРНЫЙ", "jewelry", (148, 36, 46)),
    (292676226, -6586.9, -2145.0, "Я ТЕБЯ ЛЮБЛЮ", "КОФЕЙНЯ", "coffee", (56, 42, 40)),
    (49161381, -6522.3, -2172.4, "ДОМ.РФ", "БАНК", "sber", (36, 122, 68)),
    (1378020225, -6518.4, -2214.1, "LUBO COFFEE", "КОФЕЙНЯ", "coffee", (48, 40, 36)),
    (108011140, -6501.8, -2282.4, "INCITY", "ОДЕЖДА", "beauty", (146, 46, 84)),
    (82011350, -6494.7, -2312.8, "FRANK BY БАСТА", "РЕБЕРНАЯ", "restaurant", (44, 38, 36)),
    (78687944, -6511.6, -2339.5, "БАРМУЗЕЙ", "ВАСИ ЛОЖКИНА", "restaurant", (84, 46, 34)),
    (1378020223, -6483.3, -2355.0, "ONE PRICE COFFEE", "КОФЕЙНЯ", "coffee", (46, 38, 34)),
    (90952654, -6499.3, -2395.4, "ROSTIC'S", "РЕСТОРАН", "magnit-red", (182, 34, 38)),
    (45940459, -6467.9, -2411.8, "KANTATA", "ЧАЙ И КОФЕ", "bakery-warm", (134, 78, 44)),
    (107727034, -6488.6, -2435.4, "ЗОЛОТАЯ АНТИЛОПА", "ЮВЕЛИРНЫЙ", "jewelry", (148, 38, 48)),
    (45940459, -6456.1, -2446.6, "ТЕРЕМОК", "БЛИННАЯ", "fastfood", (176, 66, 34)),
    (107727018, -6482.5, -2489.5, "RAMEN BY ROBO", "РАМЕННАЯ", "restaurant", (72, 40, 36)),
    (231050001, -6464.1, -2546.1, "ТАЙДАЙ", "РЕСТОРАН", "cafe", (64, 82, 66)),
    (78690587, -6433.0, -2549.3, "KUCHENLAND", "ТОВАРЫ ДЛЯ ДОМА", "shop", (48, 66, 88)),
    (78690619, -6427.3, -2583.9, "SOBRANIE", "БУТИК", "beauty", (136, 48, 82)),
    (78690616, -6405.9, -2607.1, "CAMORRA PIZZA", "ПИЦЦЕРИЯ", "fastfood", (172, 62, 34)),
    (32603238, -6441.7, -2639.7, "ПЛЕЗИР", "КОНДИТЕРСКАЯ", "bakery-warm", (146, 84, 96)),
    (32603226, -6434.1, -2672.9, "FANCY DIAMOND", "ЮВЕЛИРНЫЙ", "jewelry", (142, 34, 48)),
    (242505744, -6395.3, -2721.4, "ЛОКО БАНК", "ОТДЕЛЕНИЕ", "vtb", (28, 72, 146)),
    (109771675, -6387.5, -2750.4, "РИВ ГОШ", "КОСМЕТИКА", "magnit", (158, 36, 94)),
    (45940471, -6384.3, -2865.0, "ВОЛШЕБНАЯ ЛАВКА", "КНИГИ И ПОДАРКИ", "shop", (44, 72, 104)),
    (30988055, -6224.3, -3217.4, "УРАЛСИБ", "БАНК", "vtb", (32, 62, 138)),
    (202648313, -6306.2, -3258.4, "СИЦИЛИЯ", "ПИЦЦЕРИЯ", "fastfood", (174, 62, 34)),
    (202648313, -6318.8, -3294.8, "МЯСОLOVE", "СТЕЙК-ХАУС", "restaurant", (84, 38, 34)),
    (30988053, -6202.7, -3299.8, "ПЕТРУШКА", "КАФЕ", "cafe", (58, 96, 62)),
    (1177174159, -6273.1, -3377.9, "IL ПАТИО", "РЕСТОРАН", "restaurant", (156, 48, 36)),
    (53266415, -6266.9, -3412.1, "ПРОСУШИ", "ЯПОНСКАЯ КУХНЯ", "fastfood", (166, 52, 36)),
    (30988054, -6256.3, -3442.9, "ЮГ-ИНВЕСТБАНК", "БАНК", "bank", (42, 74, 118)),
    (26940937, -6157.9, -3462.8, "БУЛАНЖИР", "ПЕКАРНЯ", "bakery-warm", (142, 76, 44)),
    (40794592, -6260.0, -3504.3, "СЧАСТЛИВЫЙ ВЗГЛЯД", "ОПТИКА", "optics", (38, 76, 112)),
    (40794592, -6246.3, -3541.7, "NIKE", "СПОРТ", "beeline", (42, 42, 40)),
    (30988071, -6136.6, -3600.6, "ЛАЗЕР КЛИНИК", "КОСМЕТОЛОГИЯ", "beauty", (152, 52, 88)),
    (203838327, -6121.0, -3644.0, "ОЧКАРИК", "ОПТИКА", "optics", (34, 78, 114)),
    (100277426, -6108.8, -3673.4, "МТС", "САЛОН СВЯЗИ", "magnit-red", (194, 32, 36)),
    (78684875, -6166.6, -3677.6, "ВКУСНО И ТОЧКА", "РЕСТОРАН", "dodo", (206, 94, 28)),
    (30988047, -6182.9, -3745.2, "КУБАНЬ КРЕДИТ", "БАНК", "sber", (34, 114, 66)),
    (39656316, -6121.2, -3839.5, "ПТИЧКА-НЕВЕЛИЧКА", "РЕСТОРАН", "restaurant", (74, 48, 42)),
    (26940422, -6048.3, -3926.6, "ЛЕДИ МАРМЕЛАД", "КОНДИТЕРСКАЯ", "bakery-warm", (148, 82, 96)),
    (31017870, -6098.6, -4079.1, "CHOP CHOP", "БАРБЕРШОП", "beeline", (42, 42, 40)),
    (31017872, -6082.0, -4161.5, "СОВКОМБАНК", "ОТДЕЛЕНИЕ", "vtb", (30, 74, 148)),
    (239164939, -6030.0, -4216.0, "БУМБАРАШ", "РЕСТОРАН", "restaurant", (82, 46, 36)),
    (39631807, -5967.9, -4241.4, "АПТЕЧНЫЙ СКЛАД", "АПТЕКА", "pharmacy-green", (34, 122, 82)),
    (39631807, -5941.1, -4262.0, "SOKOLOV", "ЮВЕЛИРНЫЙ", "jewelry", (144, 36, 48)),
    (82487497, -5952.6, -4299.1, "СБЕРБАНК", "ОТДЕЛЕНИЕ", "sber", (30, 128, 62)),
    (82487465, -5927.9, -4324.5, "ASKONA", "МЕБЕЛЬ", "shop", (44, 78, 112)),
    (39631527, -5914.6, -4461.9, "КУБАНОЧКА", "КАФЕ", "cafe", (66, 86, 62)),
    (26941700, -5952.2, -4691.2, "ПАТРИК & МАРИ", "КУЛИНАРИЯ", "bakery-warm", (144, 78, 48)),
)

SIGNS = LANDMARK_SIGNS + tuple(
    dict(name=name, crossStreet=sub, kind=kind)
    for _, _, _, name, sub, kind, _ in STOREFRONTS
)

NORTH_STOPS = (
    (-6303.2, -3106.8, 1.38, 6),
    (-6210.2, -3551.8, 1.38, 7),
    (-6037.2, -4231.8, 1.38, 8),
)

# Four real OSM corner fountains flanking the Triumphal Arch at Krasnaya / Babushkina.
ARCH_FOUNTAINS = (
    (-5995.8, -4290.8), (-6007.2, -4293.3), (-6010.6, -4281.5), (-5998.2, -4278.7),
)

TEATRALNAYA_ROAD = [
    [-6390.2, -2761.8], [-6325.2, -3041.8], [-6290.2, -3221.8], [-6245.2, -3421.8],
]
TEATRALNAYA_WALK = [
    [-6290.2, -3071.8], [-6265.2, -3126.8], [-6215.2, -3126.8], [-6180.2, -3081.8],
]
ALEXANDROVSKY_ROAD = [
    [-6120.2, -3901.8], [-6050.2, -4141.8], [-5980.2, -4391.8], [-5920.2, -4661.8],
]
ALEXANDROVSKY_WALK = [
    [-6065.2, -4061.8], [-6027.2, -4201.8], [-5987.2, -4351.8], [-5947.2, -4521.8],
]


def _closest_street_wall(poly, px, pz):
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
        d_out = Point(mx + nx * 3.0, mz + nz * 3.0).distance(KRASNAYA_AXIS)
        d_mid = Point(mx, mz).distance(KRASNAYA_AXIS)
        facing_bonus = -5.0 if d_out < d_mid else 6.0
        score = d_poi + facing_bonus
        if score < best_score:
            best_score = score
            proj = seg.project(target)
            proj = max(2.8, min(length - 2.8, proj))
            sx = ax + tx * proj
            sz = az + tz * proj
            best = (sx, sz, nx, nz, min(6.2, length - 1.2))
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


def musical_fountain(mesh, fx, fz, terrain):
    """Flat Teatralnaya Square light-and-music fountain with granite plinth and lit water jets."""
    y = min(terrain.height(fx + dx, fz + dz) for dx in (-12.0, 0.0, 12.0) for dz in (-12.0, 0.0, 12.0)) + 0.35
    at = frame(fx, y, fz, -0.22)
    box_part(mesh, at, -14.0, 14.0, -2.0, 0.22, -14.0, 14.0, GRANITE)
    box_part(mesh, at, -12.6, 12.6, 0.20, 0.30, -12.6, 12.6, WATER_BLUE, 3)
    for r, h, count in ((0.0, 4.4, 1), (4.6, 3.0, 8), (9.2, 1.9, 12)):
        for i in range(count):
            a = i * math.tau / count
            ux, uz = math.cos(a) * r, math.sin(a) * r
            box_part(mesh, at, ux - 0.18, ux + 0.18, 0.24, h, uz - 0.18, uz + 0.18, (176, 218, 232), 3)
            box_part(mesh, at, ux - 0.22, ux + 0.22, 0.22, 0.36, uz - 0.22, uz + 0.22, LAMP_GLOBE, 77)


def triumphal_arch(mesh, ax, az, heading, terrain):
    """Neo-Russian Alexandrovskaya Triumphal Arch on Krasnaya St."""
    y = terrain.height(ax, az)
    at = frame(ax, y, az, heading)
    # Four massive red-brick & white-stone piers flanking the central pedestrian passage.
    for sx in (-4.4, 4.4):
        box_part(mesh, at, sx - 1.55, sx + 1.55, -0.06, 1.15, -1.65, 1.65, GRANITE)
        box_part(mesh, at, sx - 1.35, sx + 1.35, 1.15, 6.40, -1.45, 1.45, ARCH_BRICK)
        box_part(mesh, at, sx - 1.46, sx + 1.46, 3.60, 3.92, -1.56, 1.56, ARCH_STONE)
        box_part(mesh, at, sx - 1.46, sx + 1.46, 6.10, 6.55, -1.56, 1.56, ARCH_STONE)
        # Side pillar ornamental turrets.
        box_part(mesh, at, sx - 0.72, sx + 0.72, 6.55, 8.60, -0.72, 0.72, ARCH_STONE)
        box_part(mesh, at, sx - 0.56, sx + 0.56, 8.60, 9.65, -0.56, 0.56, ARCH_ROOF, 1)
        box_part(mesh, at, sx - 0.22, sx + 0.22, 9.65, 10.25, -0.22, 0.22, GOLD, 77)
    # Upper entablature & gabled attic spanning the central archway.
    box_part(mesh, at, -5.85, 5.85, 6.45, 8.55, -1.55, 1.55, ARCH_BRICK)
    box_part(mesh, at, -6.05, 6.05, 8.40, 8.85, -1.72, 1.72, ARCH_STONE)
    box_part(mesh, at, -3.10, 3.10, 8.85, 10.45, -1.35, 1.35, ARCH_STONE)
    box_part(mesh, at, -1.95, 1.95, 10.45, 11.75, -1.05, 1.05, ARCH_ROOF, 1)
    # Central golden spire / cupola crown.
    box_part(mesh, at, -0.68, 0.68, 11.75, 12.65, -0.68, 0.68, GOLD, 77)
    box_part(mesh, at, -0.16, 0.16, 12.65, 13.75, -0.16, 0.16, GOLD, 77)
    # Warm arch soffit lights.
    for sx in (-2.0, 0.0, 2.0):
        box_part(mesh, at, sx - 0.28, sx + 0.28, 6.32, 6.45, -0.28, 0.28, LAMP_GLOBE, 77)


def small_fountain(mesh, fx, fz, terrain):
    y = terrain.height(fx, fz)
    at = frame(fx, y, fz, 0.0)
    box_part(mesh, at, -2.5, 2.5, -0.05, 0.58, -2.5, 2.5, GRANITE)
    box_part(mesh, at, -2.15, 2.15, 0.44, 0.56, -2.15, 2.15, WATER_BLUE, 3)
    box_part(mesh, at, -0.22, 0.22, 0.52, 1.85, -0.22, 0.22, (176, 218, 232), 3)


def flagpole(mesh, x, z, terrain):
    y = terrain.height(x, z)
    at = frame(x, y, z, 0.0)
    box_part(mesh, at, -0.22, 0.22, -0.05, 0.35, -0.22, 0.22, GRANITE)
    box_part(mesh, at, -0.055, 0.055, 0.32, 9.20, -0.055, 0.055, (198, 202, 206), 1)
    box_part(mesh, at, 0.06, 1.75, 7.65, 8.05, -0.03, 0.03, (186, 42, 42))
    box_part(mesh, at, 0.06, 1.75, 8.05, 8.45, -0.03, 0.03, (34, 72, 152))
    box_part(mesh, at, 0.06, 1.75, 8.45, 8.85, -0.03, 0.03, (236, 236, 232))


class KrasnayaNorth:
    def __init__(self, buildings, city, roads, rails):
        by_id = {identity: shape for identity, _, shape in buildings}
        self.drama = by_id.get(DRAMA_THEATRE)
        self.galereya = by_id.get(GALEREYA)
        self.univermag = by_id.get(UNIVERMAG)
        self.dom_knigi = by_id.get(DOM_KNIGI)

        self.walks = []
        self.solids = []
        self.stops = []
        self.benches = []
        self.bins = []
        self.lamps = []
        self.spruces = []
        self.trees = []
        self.flagpoles = []
        self.fountains = []
        self.steles = []
        self.items = []
        self.teatralnaya_fountain = None
        self.arch = None

        north_bldg = unary_union([s for _, _, s in buildings if s.bounds[0] < -5400 and s.bounds[1] < -1500])
        north_road = unary_union([s for s in roads if s.bounds[0] < -5400 and s.bounds[1] < -1500])
        north_rail = unary_union([s for s in rails if s.bounds[0] < -5400 and s.bounds[1] < -1500])
        forbid = north_bldg.union(north_road).union(north_rail)

        # 1. Real OSM storefronts along Krasnaya St.
        placed = []
        for idx, (bid, px, pz, _name, _sub, _kind, awning) in enumerate(STOREFRONTS):
            poly = by_id.get(bid)
            if poly is None:
                continue
            wall = _closest_street_wall(poly, px, pz)
            if wall is None:
                continue
            sx, sz, nx, nz, width = wall
            if any(math.hypot(sx - ox, sz - oz) < 7.5 for ox, oz in placed):
                continue
            placed.append((sx, sz))
            self.items.append((sx, sz, nx, nz, width, len(LANDMARK_SIGNS) + idx, awning))

        # 2. Teatralnaya Square around (-6242.7, -3119.8).
        t_start = Point(TEATRALNAYA_START[:2])
        t_center = Point(-6242.7, -3119.8)
        t_plaza = t_center.buffer(44.0).intersection(city).difference(forbid)
        if not t_plaza.is_empty:
            self.walks.append(t_plaza)
        t_fbox = t_center.buffer(15.0)
        if not t_fbox.intersects(north_bldg) and t_fbox.distance(t_start) > 2.5:
            self.teatralnaya_fountain = (-6242.7, -3119.8)
            self.solids.append(t_center.buffer(14.0))
        st_t = footprint(-6287.2, -3125.8, -1.42, 2.2, 0.45)
        if not st_t.intersects(forbid) and st_t.distance(t_start) > 2.5:
            self.steles.append((-6287.2, -3125.8, -1.42, 0))
            self.solids.append(st_t)
        for fx, fz in ((-6180.2, -3089.8), (-6176.2, -3107.8), (-6172.2, -3125.8)):
            fp = Point(fx, fz).buffer(0.35)
            if not fp.intersects(forbid):
                self.flagpoles.append((fx, fz))
                self.solids.append(fp)
        for bx, bz, rot in (
            (-6265.2, -3101.8, 0.0), (-6265.2, -3117.8, 0.0), (-6265.2, -3149.8, 0.0),
            (-6220.2, -3097.8, math.pi), (-6220.2, -3141.8, math.pi),
            (-6243.2, -3093.8, -math.pi / 2), (-6243.2, -3145.8, math.pi / 2),
        ):
            bb = footprint(bx, bz, rot, 0.96, 0.34)
            if not bb.intersects(forbid) and bb.distance(t_start) > 2.5 and not any(bb.intersects(s) for s in self.solids):
                self.benches.append((bx, bz, rot))
                self.bins.append((bx + math.cos(rot) * 1.35, bz + math.sin(rot) * 1.35, rot))
                self.solids.append(bb)
        for lx, lz in (
            (-6277.2, -3097.8), (-6277.2, -3139.8), (-6207.2, -3097.8), (-6207.2, -3139.8),
            (-6243.2, -3087.8), (-6243.2, -3151.8),
        ):
            lp = Point(lx, lz).buffer(0.26)
            if not lp.intersects(forbid):
                self.lamps.append((lx, lz))
                self.solids.append(lp)
        for sx, sz in ((-6193.2, -3081.8), (-6187.2, -3137.8), (-6283.2, -3087.8), (-6279.2, -3155.8)):
            sp = Point(sx, sz).buffer(0.55)
            if not sp.intersects(forbid):
                self.spruces.append((sx, sz))
                self.solids.append(sp)

        # 3. Aleksandrovsky Boulevard & Triumphal Arch (-6003.2, -4285.8).
        a_start = Point(ALEXANDROVSKY_START[:2])
        blvd_line = LineString([
            (-6097.2, -3901.8), (-6050.2, -4081.8), (-6003.2, -4285.8),
            (-5960.2, -4481.8), (-5920.2, -4681.8),
        ])
        blvd_walk = blvd_line.buffer(5.2, cap_style="flat").intersection(city).difference(north_bldg)
        if not blvd_walk.is_empty:
            self.walks.append(blvd_walk)

        # Triumphal Arch centered right between the 4 OSM fountains at (-6003.2, -4285.8).
        arch_heading = -0.22
        arch_box = footprint(-6003.2, -4285.8, arch_heading, 6.0, 1.8)
        if not arch_box.intersects(north_bldg) and arch_box.distance(a_start) > 4.0:
            self.arch = (-6003.2, -4285.8, arch_heading)
            for side in (-4.4, 4.4):
                px = -6028.0 + math.cos(arch_heading) * side
                pz = -3944.0 + math.sin(arch_heading) * side
                self.solids.append(footprint(px, pz, arch_heading, 1.6, 1.7))

        for fx, fz in ARCH_FOUNTAINS:
            fbox = Point(fx, fz).buffer(2.6)
            if not fbox.intersects(north_bldg):
                self.fountains.append((fx, fz))
                self.solids.append(fbox)

        st_a = footprint(-6021.2, -4239.8, -0.22, 2.2, 0.45)
        if not st_a.intersects(forbid) and st_a.distance(a_start) > 2.5:
            self.steles.append((-6021.2, -4239.8, -0.22, 3))
            self.solids.append(st_a)

        # Boulevard lamps, benches, and plane trees every ~45m along Aleksandrovsky Boulevard.
        length = blvd_line.length
        d = 25.0
        idx_b = 0
        while d < length - 20.0:
            p = blvd_line.interpolate(d)
            if p.distance(Point(-6003.2, -4285.8)) > 22.0 and p.distance(a_start) > 5.0:
                if not p.buffer(0.6).intersects(forbid):
                    if idx_b % 2 == 0:
                        self.lamps.append((p.x + 3.2, p.y))
                        self.lamps.append((p.x - 3.2, p.y))
                        self.benches.append((p.x + 2.6, p.y + 4.0, math.pi))
                        self.benches.append((p.x - 2.6, p.y + 4.0, 0.0))
                    else:
                        self.trees.append((p.x + 3.4, p.y, 1.05, PLANE_TREE))
                        self.trees.append((p.x - 3.4, p.y, 1.05, PLANE_TREE))
            d += 38.0
            idx_b += 1

        # 4. Transit stops along northern Krasnaya.
        for sx, sz, shead, sig_off in NORTH_STOPS:
            sbox = footprint(sx, sz, shead, 0.72, 2.25)
            if not sbox.intersects(forbid) and city.covers(sbox):
                self.stops.append((sx, sz, shead, sig_off))
                self.solids.append(sbox)

    def bake(self, mesh, area, terrain, sign_row, rows):
        # Storefronts along Krasnaya St.
        for sx, sz, nx, nz, width, offset, awning in self.items:
            if area.covers(Point(sx, sz)):
                _bake_storefront(mesh, sx, sz, nx, nz, width, sign_row + offset, rows, awning, terrain)

        # Landmark facade signs (Drama Theatre, Galereya Krasnodar, Univermag Krasnodar, Dom Knigi).
        for poly, target, offset, w, h, rgb in (
            (self.drama, Point(-6242.7, -3119.8), 1, 14.0, 1.8, (35, 51, 66)),
            (self.galereya, Point(-6230.2, -3551.8), 2, 16.0, 2.0, (42, 92, 122)),
            (self.univermag, Point(-5935.2, -4761.8), 4, 13.0, 1.7, (42, 92, 122)),
            (self.dom_knigi, Point(-6560.2, -2086.8), 5, 10.5, 1.4, (132, 114, 82)),
        ):
            if poly is not None and area.intersects(poly):
                ring = list(poly.exterior.coords)
                best = None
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
                        if poly.contains(Point(mx + nx * 0.4, mz + nz * 0.4)):
                            nx, nz = -nx, -nz
                        my = terrain.height(mx, mz) + 6.4
                        sign_panel(mesh, (mx + nx * 0.24, my, mz + nz * 0.24), (nx, nz),
                                   w, h, sign_row + offset, rows, rgb)

        if self.teatralnaya_fountain is not None and area.covers(Point(self.teatralnaya_fountain)):
            musical_fountain(mesh, *self.teatralnaya_fountain, terrain)

        if self.arch is not None and area.covers(Point(self.arch[:2])):
            triumphal_arch(mesh, *self.arch, terrain)

        for fx, fz in self.fountains:
            if area.covers(Point(fx, fz)):
                small_fountain(mesh, fx, fz, terrain)

        for sx, sz, rot, offset in self.steles:
            if area.covers(Point(sx, sz)):
                at = frame(sx, terrain.height(sx, sz), sz, rot)
                box_part(mesh, at, -2.0, 2.0, -0.05, 0.36, -0.36, 0.36, GRANITE)
                box_part(mesh, at, -1.78, 1.78, 0.36, 2.52, -0.18, 0.18, DARK_STEEL, 1)
                nx, nz = math.sin(rot), math.cos(rot)
                sign_panel(mesh, (sx + nx * 0.21, terrain.height(sx, sz) + 1.48, sz + nz * 0.21),
                           (nx, nz), 3.3, 1.2, sign_row + offset, rows, (54, 74, 60))

        for fx, fz in self.flagpoles:
            if area.covers(Point(fx, fz)):
                flagpole(mesh, fx, fz, terrain)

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

    def vegetation(self, trees):
        trees.extend(self.trees)

    def teatralnaya_traffic(self):
        return dict(roads=[TEATRALNAYA_ROAD], walks=[TEATRALNAYA_WALK])

    def alexandrovsky_traffic(self):
        return dict(roads=[ALEXANDROVSKY_ROAD], walks=[ALEXANDROVSKY_WALK])
