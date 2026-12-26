"""Real OSM-backed ground-floor storefronts, Russian signs, and streetscape along Stavropolskaya."""

import math

from shapely.geometry import LineString, Point

from city_facades import wall_frame
from city_scenes import box_part, frame
from city_streets import sign_panel


DARK_STEEL = (46, 52, 56)
GLASS = (54, 88, 102)
GRANITE = (158, 156, 148)
WARM_LIGHT = (232, 212, 158)

# Stavropolskaya Street reference centerline from Starokubanskaya (-640) all the way to Krasnodar-1 (-5260).
STAV_AXIS = LineString([
    (-640.0, -895.0), (-960.0, -1012.0), (-1340.0, -1135.0), (-1700.0, -1242.0),
    (-1940.0, -1315.0), (-2450.0, -1460.0), (-2850.0, -1560.0), (-3144.0, -1535.0),
    (-3510.0, -1488.0), (-3950.0, -1430.0), (-4380.0, -1375.0), (-4775.0, -1195.0),
    (-5155.0, -1285.0), (-5260.0, -1325.0),
])

# 42 real OSM-verified shops & amenities along Stavropolskaya: (osm_building_id, x, z, name, subtitle, kind, awning_rgb)
STOREFRONTS = (
    (164490949, -659.7, -887.3, "ОАЗИС", "ПРОДУКТЫ", "grocery", (48, 108, 76)),
    (26941542, -701.2, -874.9, "СДЭК", "ПУНКТ ВЫДАЧИ", "sber", (32, 134, 66)),
    (26941517, -766.1, -903.4, "МАГНИТ", "СУПЕРМАРКЕТ", "magnit-red", (184, 34, 42)),
    (26941472, -766.1, -986.7, "OZON", "ПУНКТ ВЫДАЧИ", "ozon", (24, 88, 198)),
    (26942094, -904.3, -951.6, "СБЕРБАНК", "ОТДЕЛЕНИЕ", "sber", (30, 128, 62)),
    (26942094, -935.4, -969.8, "ЖИВОЕ ПИВО", "МАГАЗИН", "bakery-warm", (134, 78, 42)),
    (26941431, -950.0, -1052.8, "ЦВЕТЫ", "ЦВЕТОЧНЫЙ РЫНОК", "florist", (156, 56, 84)),
    (160536011, -964.0, -973.7, "ЛОРА ПЛЮС", "АПТЕКА", "pharmacy-green", (36, 118, 78)),
    (155585378, -992.9, -981.9, "COFFEE LIKE", "КОФЕ С СОБОЙ", "coffee", (44, 36, 32)),
    (26941839, -1017.4, -1066.0, "DIM COFFEE", "КОФЕЙНЯ", "coffee", (48, 40, 36)),
    (155585378, -1020.1, -996.5, "РОСПЕЧАТЬ", "ПРЕССА", "shop", (42, 74, 108)),
    (26942609, -1045.1, -1004.8, "ХЛЕБНИЦА", "ПЕКАРНЯ", "bakery-warm", (142, 74, 44)),
    (26942609, -1061.8, -1012.9, "БИЛАЙН", "САЛОН СВЯЗИ", "beeline", (42, 42, 40)),
    (26942609, -1092.9, -1020.4, "3Z", "ОФТАЛЬМОЛОГИЯ", "optics", (34, 76, 112)),
    (26942289, -1142.1, -1036.0, "МАГНИТ КОСМЕТИК", "КОСМЕТИКА", "magnit", (162, 38, 96)),
    (26942289, -1174.3, -1045.8, "МАГНИТ", "У ДОМА", "magnit-red", (184, 34, 42)),
    (155585379, -1201.1, -1050.6, "ВЕРШКИ & КОРЕШКИ", "ОВОЩИ И ФРУКТЫ", "agrokompleks", (64, 118, 52)),
    (26942295, -1215.2, -1057.0, "БАРСИК", "ЗООМАГАЗИН", "grocery", (56, 104, 88)),
    (26942295, -1229.2, -1059.3, "ВИТА ЭКСПРЕСС", "АПТЕКА", "pharmacy-green", (34, 122, 82)),
    (26941762, -1234.3, -1139.2, "ЧИО ЧИО", "ПАРИКМАХЕРСКАЯ", "beauty", (152, 48, 86)),
    (26941762, -1257.1, -1149.7, "АВИТО", "ПУНКТ ВЫДАЧИ", "ozon", (32, 104, 186)),
    (26942295, -1267.3, -1071.7, "ОПТИКА", "СУХАРЕВСКОЙ", "optics", (38, 72, 106)),
    (41063526, -1311.0, -1176.5, "ПАШКОВСКИЙ ХЛЕБ", "ПЕКАРНЯ", "bakery-warm", (138, 76, 46)),
    (186108397, -1324.2, -1163.3, "ВКУСНОЛЮБОВ", "БЛИННАЯ", "fastfood", (176, 68, 34)),
    (64105503, -1333.2, -1066.2, "ЛИЗА", "КАФЕ", "cafe", (72, 82, 66)),
    (64105504, -1367.4, -1095.2, "У ТРЁХ БЕРЁЗ", "КАФЕ", "cafe", (64, 86, 64)),
    (26941388, -1409.8, -1186.8, "OZON", "ПУНКТ ВЫДАЧИ", "ozon", (24, 88, 198)),
    (26942664, -1429.3, -1123.4, "DIM COFFEE", "КОФЕЙНЯ", "coffee", (48, 40, 36)),
    (26942664, -1441.2, -1120.4, "ЦЕНТР-ИНВЕСТ", "БАНК", "sber", (38, 114, 62)),
    (26941384, -1482.5, -1212.1, "АВИТО", "ПУНКТ ВЫДАЧИ", "ozon", (32, 104, 186)),
    (717182414, -1507.0, -1146.3, "ВАНИЛЬ", "КОНДИТЕРСКАЯ", "bakery-warm", (146, 86, 98)),
    (41407105, -1541.8, -1215.4, "МАК КРАСНЫЙ", "ЦВЕТЫ", "florist", (166, 44, 58)),
    (26941217, -1614.6, -1253.6, "АГРОКОМПЛЕКС", "ВЫСЕЛКОВСКИЙ", "agrokompleks", (66, 118, 50)),
    (26941217, -1625.0, -1262.2, "ПЕРВОМАЙСКИЙ", "БАНК", "bank", (44, 74, 116)),
    (26939872, -1625.7, -1183.4, "OZON", "ПУНКТ ВЫДАЧИ", "ozon", (24, 88, 198)),
    (26939872, -1635.2, -1186.9, "HAPPYPC", "КОМПЬЮТЕРЫ", "tech", (40, 52, 68)),
    (26939872, -1679.2, -1190.5, "ПЕЧКА", "ПИРОЖКОВАЯ", "bakery-warm", (144, 72, 42)),
    (717182410, -1699.9, -1209.2, "ЛАКИ ФАРМА", "АПТЕКА", "pharmacy-green", (34, 122, 82)),
    (26940774, -1712.5, -1203.1, "ЗДЕСЬ АПТЕКА", "АПТЕКА", "pharmacy-green", (38, 118, 76)),
    (26940774, -1776.4, -1223.4, "NEWS & COFFEE", "КОФЕЙНЯ", "coffee", (48, 42, 38)),
    (26940700, -1858.4, -1246.9, "УНИВЕРСИТЕТ", "КАФЕ", "cafe", (64, 76, 62)),
    (26940744, -1890.7, -1256.7, "585 ЗОЛОТОЙ", "ЮВЕЛИРНЫЙ", "jewelry", (148, 36, 46)),
    # Western Stavropolskaya corridor: KubSU (-1920) -> Tamanskaya -> Shevchenko -> Vishnyakovsky -> Krasnodar-1 (-5240)
    (26940744, -1924.5, -1265.4, "РИГЛА", "АПТЕКА", "pharmacy-green", (34, 122, 82)),
    (169447991, -1958.2, -1276.9, "УНИ ПИЦЦА", "ПИЦЦЕРИЯ", "fastfood", (176, 66, 36)),
    (26940812, -1988.9, -1285.6, "ТАБРИС", "СУПЕРМАРКЕТ", "tabris", (34, 86, 64)),
    (26940812, -2025.6, -1303.1, "БИЛАЙН", "САЛОН СВЯЗИ", "beeline", (42, 42, 40)),
    (985227090, -2075.0, -1287.3, "THE КУХНЯ", "КАФЕ", "coffee", (52, 44, 38)),
    (165237600, -2153.0, -1342.5, "ДОДО ПИЦЦА", "ПИЦЦЕРИЯ", "dodo", (212, 96, 26)),
    (26940943, -2195.9, -1434.5, "КУБАНЬ КРЕДИТ", "БАНК", "sber", (36, 112, 66)),
    (26940898, -2267.6, -1445.8, "DNS", "ЭЛЕКТРОНИКА", "dodo", (206, 98, 28)),
    (26941273, -2429.7, -1487.5, "ФАРМСЕРВИС", "АПТЕКА", "pharmacy-green", (36, 118, 78)),
    (26941273, -2463.5, -1503.8, "КОФЕ МУЗ", "КОФЕЙНЯ", "coffee", (48, 40, 36)),
    (26941178, -2508.3, -1510.1, "СПЕКТР ЛИНЗ", "ОПТИКА", "optics", (38, 72, 106)),
    (26941178, -2545.0, -1521.3, "СУШИ WOK", "ЯПОНСКАЯ КУХНЯ", "fastfood", (168, 52, 34)),
    (26941183, -2600.4, -1543.8, "РОЗАЛИЙ", "ЦВЕТЫ", "florist", (158, 52, 82)),
    (26941319, -2733.2, -1579.0, "LA SANTE", "САЛОН КРАСОТЫ", "beauty", (152, 50, 88)),
    (26942524, -2826.3, -1527.6, "ВТБ", "БАНК", "vtb", (22, 68, 152)),
    (26941294, -2860.2, -1592.2, "ЛАКИ ФАРМА", "АПТЕКА", "pharmacy-green", (34, 122, 82)),
    (172022073, -2922.9, -1590.1, "ПЕКАРНЯ", "СВЕЖАЯ ВЫПЕЧКА", "bakery-warm", (142, 74, 44)),
    (711649777, -2974.6, -1527.1, "РАЙФФАЙЗЕН", "БАНК", "beeline", (44, 44, 40)),
    (172022074, -3045.4, -1581.5, "PRO SUSHI", "РЕСТОРАН", "restaurant", (72, 38, 34)),
    (26942306, -3078.7, -1567.5, "ПЯТЁРОЧКА", "СУПЕРМАРКЕТ", "magnit-red", (186, 38, 36)),
    (265935695, -3123.9, -1512.9, "АПТЕКА", "СОЦИАЛЬНАЯ", "pharmacy-green", (36, 118, 78)),
    (26942314, -3133.6, -1598.2, "АПРЕЛЬ", "АПТЕКА", "pharmacy-green", (32, 128, 74)),
    (46691627, -3160.6, -1565.0, "KFC", "РЕСТОРАН", "magnit-red", (178, 32, 40)),
    (32888111, -3240.9, -1466.8, "МАГНИТ", "У ДОМА", "magnit-red", (184, 34, 42)),
    (715537387, -3350.2, -1539.4, "OZON", "ПУНКТ ВЫДАЧИ", "ozon", (24, 88, 198)),
    (37854040, -3411.2, -1523.7, "ВЕНЕЦИЯ", "РЕСТОРАН", "restaurant", (74, 44, 38)),
    (711649770, -3455.2, -1470.3, "МТС", "САЛОН СВЯЗИ", "magnit-red", (194, 32, 36)),
    (37854049, -3464.6, -1512.7, "АПТЕКА № 3", "КРУГЛОСУТОЧНО", "pharmacy-green", (34, 122, 82)),
    (32888710, -3839.0, -1399.0, "ПОЛИКЛИНИКА № 3", "ГОРОДСКАЯ", "optics", (38, 86, 118)),
    (32888704, -3914.2, -1411.2, "DIM COFFEE", "КОФЕЙНЯ", "coffee", (48, 40, 36)),
    (37854042, -3962.9, -1454.2, "МТС", "САЛОН СВЯЗИ", "magnit-red", (194, 32, 36)),
    (135491251, -4007.8, -1400.4, "МАГНИТ", "СУПЕРМАРКЕТ", "magnit-red", (184, 34, 42)),
    (173561324, -4048.0, -1361.4, "НОВЫЙ ТЕАТР КУКОЛ", "ТЕАТР", "theatre", (38, 56, 78)),
    (715905618, -4082.8, -1442.4, "585 ЗОЛОТОЙ", "ЮВЕЛИРНЫЙ", "jewelry", (148, 36, 46)),
    (707349253, -4091.5, -1390.0, "OZON", "ПУНКТ ВЫДАЧИ", "ozon", (24, 88, 198)),
    (715905622, -4150.7, -1428.9, "ВТБ", "БАНК", "vtb", (22, 68, 152)),
    (707349237, -4167.3, -1336.2, "СДЭК", "ПУНКТ ВЫДАЧИ", "sber", (32, 134, 66)),
    (715905633, -4240.3, -1425.4, "ROYAL CITY MALL", "ТОРГОВЫЙ ЦЕНТР", "mall", (42, 92, 122)),
    (265762041, -4269.9, -1356.5, "KFC", "РЕСТОРАН", "magnit-red", (178, 32, 40)),
    (171981649, -4416.4, -1352.6, "ВКУСНОЛЮБОВ", "БЛИННАЯ", "fastfood", (176, 68, 34)),
    (171981649, -4433.3, -1329.7, "СОВКОМБАНК", "ОТДЕЛЕНИЕ", "vtb", (30, 74, 148)),
    (265774208, -4462.6, -1310.4, "СБЕРБАНК", "ОТДЕЛЕНИЕ", "sber", (30, 128, 62)),
    (117766032, -4493.4, -1334.3, "МАГНИТ КОСМЕТИК", "КОСМЕТИКА", "magnit", (162, 38, 96)),
    (38859589, -4688.1, -1209.7, "АГРОКОМПЛЕКС", "ВЫСЕЛКОВСКИЙ", "agrokompleks", (66, 118, 50)),
    (32000809, -5112.8, -1347.1, "DIM COFFEE", "ПРИВОКЗАЛЬНАЯ", "coffee", (48, 40, 36)),
    (32000819, -5235.5, -1323.6, "ЛАКИ ФАРМА", "АПТЕКА", "pharmacy-green", (34, 122, 82)),
)

SIGNS = tuple(
    dict(name=name, crossStreet=sub, kind=kind)
    for _, _, _, name, sub, kind, _ in STOREFRONTS
)


def street_facing_edge(shape, px, pz):
    """Pick the exterior wall edge closest to the POI and facing toward Stavropolskaya."""
    ring = list(shape.exterior.coords)
    pt = Point(px, pz)
    candidates = []
    for a, b in zip(ring, ring[1:]):
        span = math.dist(a, b)
        if span < 5.2:
            continue
        seg = LineString([a, b])
        length, normal, wall = wall_frame(a, b)
        mid = Point(wall(length / 2, 0, 1.5)[::2])
        back = Point(wall(length / 2, 0, -1.5)[::2])
        # Prefer edges whose outward normal points closer to Stavropolskaya Street.
        facing_bonus = 0.0 if STAV_AXIS.distance(mid) < STAV_AXIS.distance(back) else 18.0
        candidates.append((seg.distance(pt) + facing_bonus, seg, length, normal, wall))
    if not candidates:
        return None
    _, seg, length, normal, wall = min(candidates, key=lambda c: c[0])
    along = max(2.6, min(length - 2.6, seg.project(pt)))
    return along, length, normal, wall


class StavropolskayaStorefronts:
    def __init__(self, buildings):
        by_id = {identity: shape for identity, _, shape in buildings}
        self.shops = []
        for idx, (bid, px, pz, _name, _sub, _kind, awning) in enumerate(STOREFRONTS):
            shape = by_id.get(bid)
            if shape is None:
                continue
            found = street_facing_edge(shape, px, pz)
            if found is None:
                continue
            along, length, normal, wall = found
            bay_w = min(5.4, length - 0.8)
            mx, _, mz = wall(along, 0, 0.10)
            self.shops.append((idx, mx, mz, normal, bay_w, awning))

    def bake(self, mesh, area, terrain, sign_row_base, rows):
        for idx, mx, mz, normal, bay_w, awning in self.shops:
            if not area.covers(Point(mx, mz)):
                continue
            base = terrain.height(mx, mz)
            heading = math.atan2(normal[2], normal[0]) + math.pi / 2
            at = frame(mx, base, mz, heading)
            half = bay_w * 0.48
            # Granite entrance plinth & threshold step.
            box_part(mesh, at, -half, half, -0.08, 0.24, -0.02, 0.62, GRANITE)
            # Dark steel storefront surround & recessed glazed display windows (glow at night).
            box_part(mesh, at, -half, half, 0.22, 2.74, -0.04, 0.14, DARK_STEEL, 1)
            # Left & center display glass panes + right recessed glass door.
            box_part(mesh, at, -half + 0.14, half * 0.28, 0.72, 2.54, 0.04, 0.17, GLASS, 3)
            box_part(mesh, at, half * 0.36, half - 0.14, 0.24, 2.46, 0.04, 0.17, (44, 72, 86), 3)
            # Door handle & threshold mat.
            box_part(mesh, at, half * 0.42, half * 0.48, 1.02, 1.42, 0.16, 0.24, (198, 200, 194), 2)
            # Colored architectural fascia + cantilevered shop awning.
            box_part(mesh, at, -half - 0.08, half + 0.08, 2.72, 3.68, -0.04, 0.34, awning, 1)
            box_part(mesh, at, -half - 0.06, half + 0.06, 2.66, 2.86, 0.24, 1.02, awning, 1)
            # Warm under-awning light strip.
            box_part(mesh, at, -half * 0.65, half * 0.65, 2.62, 2.66, 0.45, 0.65, WARM_LIGHT, 77)
            # Crisp Russian shop sign on the fascia.
            sx, sy, sz = at(0.0, 3.22, 0.38)
            sign_panel(mesh, (sx, sy, sz), (normal[0], normal[2]), min(bay_w * 0.92, 4.9), 0.86,
                       sign_row_base + idx, rows, awning)
            # Small AC condenser unit mounted high beside the awning.
            box_part(mesh, at, -half + 0.12, -half + 0.72, 3.74, 4.18, 0.02, 0.36, (206, 208, 204), 1)
