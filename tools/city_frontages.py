"""Individual street elevations on the existing Krasnodar building footprints."""

from dataclasses import replace
import math

from shapely.geometry import LineString, Point

from city_facades import BRICK, HOUSE, PANEL, PLASTER_HOUSE, CourtyardFacade, face, parts, style_for, wall_frame
from city_kubanskaya_towers import BRICK_COLORS as PAIR_COLORS, PAIR_SIGNS, bake_pair, style_pair
from city_scenes import box_part, frame
from city_streets import joined_rings, ring, sign_panel


ARCHIVE = 41407114
MAIN_CAMPUS = 44677834
THEATRE = 30809764
CHURCH = 294171544
CHAPEL = 115371836
PARISH_HALL = 294171548
MEDIA_PLAZA = 37767199
KUBANSKAYA_46 = 158312882
KUBANSKAYA_47 = 158312856

# The 45 complex has three matching beige towers, light slab edges and dark
# window strips. Keep the two separate brick buildings at the lake distinct.
KUBANSKAYA_BUILDINGS = {
    171905772: ("45/3", (-610,-459), (163,139,112), (220,217,201), 3.08, .95),
    172879226: ("45/2", (-550,-501), (163,139,112), (220,217,201), 3.08, .95),
    172879227: ("45/1", (-498,-540), (163,139,112), (220,217,201), 3.08, .95),
    KUBANSKAYA_47: ("47", (-482,-581), (186,96,60), (224,218,193), 3.12, .55),
    292163344: ("52", (-369,-598), (192,156,120), (220,207,181), 2.98, .62),
    1483263320: ("54", (-285,-625), (194,162,136), (227,216,185), 2.98, .61),
    292163345: ("58", (-256,-511), (180,130,91), (223,211,182), 2.91, .86),
    446077645: (None, None, (165,110,82), (221,208,186), 2.91, .86),
}
KUBANSKAYA_VENUES = (
    # The pickup point opens west onto Kubanskaya. The gym uses the north lobby.
    (KUBANSKAYA_46, (-474,-585), "WILDBERRIES", "", "wildberries", (115,45,115), 7.5, False),
    (KUBANSKAYA_46, (-465.7,-601.7), "АРЕНА", "ВХОД В СПОРТКЛУБ", "arena", (60,67,73), 3.25, False),
    (KUBANSKAYA_46, (-471.5,-601), "МЕЛЬНИЦА", "ПЕКАРНЯ", "bakery", (155,82,57), 4.1, False),
    (KUBANSKAYA_47, (-491.5,-618), "АГРОКОМПЛЕКС", "ВЫСЕЛКОВСКИЙ", "agrokompleks", (77,122,56), 7.2, True),
    (KUBANSKAYA_47, (-485.4,-594), "ЧЕРЁМУШКИ", "УНИВЕРСАМ", "grocery", (62,101,95), 7.5, True),
    (KUBANSKAYA_47, (-485.7,-584), "СОЛНЫШКО МОЁ", "ЦЕНТР СЕМЬИ И ДЕТСТВА", "childcare", (38,112,123), 4.4, True),
    (KUBANSKAYA_47, (-502,-640.6), "OZON", "", "pickup", (40,93,164), 4.4, False),
    (KUBANSKAYA_47, (-540.6,-679.5), "NICOLE", "КОСМЕТОЛОГИЯ", "clinic", (59,124,122), 4.3, False),
)

KUBANSKAYA_HOUSES = (
    ((196,170,130),(111,64,52)),
    ((199,198,177),(86,97,103)),
    ((193,146,108),(100,102,80)),
    ((171,187,172),(85,99,86)),
    ((210,201,181),(116,86,71)),
)
KUBANSKAYA_HOUSE_FINISHES = {
    92038396: ((196,164,115),(153,86,67),HOUSE),   # 2A, lakeside brick house
    376681234: ((152,137,112),(99,89,80),HOUSE),  # 8, garage frontage
    376680921: ((186,113,77),(112,79,71),HOUSE),  # 19, red brick behind the trees
    376680938: ((187,111,72),(138,78,59),HOUSE),  # 29, warm metal roof
    728796522: ((170,122,91),(114,86,77),HOUSE),  # 43, gray entrance screen
    376681093: ((202,169,123),(145,87,68),HOUSE), # 2B, red roof above the access lane
    376680896: ((187,185,173),(79,105,141),PLASTER_HOUSE), # 1/18, blue roof
}
KUBANSKAYA_GARAGE_FRONTS = {
    376681234: (-715.3,-322.7),
    -47101: (-699.4,-332.0),
    -47102: (-496.0,-456.2),
    -47103: (-555.6,-427.6),
    -47104: (-789.4,-264.7),
}


def kubanskaya_style(identity, tags, style):
    if identity in PAIR_COLORS:
        return style_pair(style,identity)
    profile = KUBANSKAYA_BUILDINGS.get(identity)
    if profile:
        _, _, wall, band, bay, _ = profile
        roof = (102,94,83) if bay==3.08 else tuple(round(c*.68) for c in wall)
        return replace(style, material=BRICK, wall=wall, roof=roof, bay=bay, pitched=False,
                       balcony="enclosed")
    if identity==KUBANSKAYA_46:
        return replace(style, material=PLASTER_HOUSE, wall=(170,178,177), roof=(118,126,126),
                       pitched=False, height=10.6, floors=3, bay=1.65, bare=True)
    if identity in KUBANSKAYA_HOUSE_FINISHES:
        wall,roof,material = KUBANSKAYA_HOUSE_FINISHES[identity]
        return replace(style,material=material,wall=wall,roof=roof,bare=identity in KUBANSKAYA_GARAGE_FRONTS)
    if tags.get("addr:street")=="Кубанская улица" and style.material in (HOUSE,PLASTER_HOUSE):
        wall,roof=KUBANSKAYA_HOUSES[identity%len(KUBANSKAYA_HOUSES)]
        return replace(style, wall=wall, roof=roof, bay=2.2+(identity%3)*.26)
    return style


def tower_bands(mesh, identity, footprint, area, terrain, style):
    profile=KUBANSKAYA_BUILDINGS.get(identity)
    if profile is None or identity in PAIR_COLORS:
        return
    _,_,_,trim,_,balcony_scale=profile
    origin=footprint.representative_point()
    base=terrain.height(origin.x,origin.y)
    if style.bay==3.08 and area.covers(origin):
        top=base+style.height
        corners=list(footprint.minimum_rotated_rectangle.exterior.coords)
        a,b=max(zip(corners,corners[1:]),key=lambda edge:math.dist(*edge))
        angle=math.atan2(b[1]-a[1],b[0]-a[0])
        roof=frame(origin.x,top,origin.y,angle)
        box_part(mesh,roof,-3.3,3.3,-.08,1.60,2.70,-2.70,(162,152,134),1)
        for u in (-3.22,-1.60,0,1.60,3.22):
            for v in (-2.62,2.62):
                box_part(mesh,roof,u-.066,u+.066,1.57,2.74,v+.062,v-.062,trim,2)
            box_part(mesh,roof,u-.062,u+.062,2.68,2.80,2.66,-2.66,trim,2)
        for v in (-2.58,-.86,.86,2.58):
            box_part(mesh,roof,-3.28,3.28,2.73,2.81,v+.05,v-.05,trim,2)
    floor=style.height/style.floors
    ring=list(footprint.exterior.coords)
    for a,b in zip(ring,ring[1:]):
        if math.dist(a,b)<2.2:
            continue
        length,normal,at=wall_frame(a,b)
        edge=LineString((a,b))
        for line in parts(edge.intersection(area),"LineString"):
            lo,hi=sorted(edge.project(Point(p)) for p in (line.coords[0],line.coords[-1]))
            if hi-lo<.08:
                continue
            for level in range(1,math.ceil(style.floors)):
                if identity == KUBANSKAYA_47 and level == 1:
                    continue
                y=base+floor*level
                y2=y+(.15 if level>1 else .27)
                mesh.quad([at(hi,y,.064),at(lo,y,.064),at(lo,y2,.064),at(hi,y2,.064)],normal,trim)
            y=base+style.height
            # The raised coping reads above the individual balcony stacks from the street.
            box_part(mesh,at,lo,hi,y-.08,y+.43,.13,-.25,trim)
            if length<7.6 or identity == KUBANSKAYA_47:
                continue
            bays=max(2,round(length/style.bay))
            for i in range(1,bays-1):
                if (i+identity)%4:
                    continue
                middle=(i+.5)*length/bays
                if middle-1.10<lo or middle+1.10>hi:
                    continue
                for level in range(2,math.ceil(style.floors)):
                    y=base+floor*level
                    if y+.98>=base+style.height:
                        break
                    depth=.26+balcony_scale*.34
                    width=min(1.05,.34*length/bays)
                    box_part(mesh,at,middle-width,middle+width,y-.10,y+.05,depth,-.04,trim)
                    glass=(86,110,119) if identity%2 else (99,128,134)
                    box_part(mesh,at,middle-width,middle+width,y+.06,y+floor*.79,depth-.024,depth-.082,glass,3)
                    for column in (middle-width,middle,middle+width):
                        box_part(mesh,at,column-.032,column+.032,y+.055,y+floor*.80,depth,depth-.076,trim,1)


# Storefront points follow mapped or documented businesses.
# Facade materials, entrance placement and sign styling are approximations.
SHOPS = (
    (26940774, (-1776.4,-1223.4), "NEWS & COFFEE", "КОФЕ", "cafe", (74,99,76), 6.3, True),
    (26940774, (-1734.3,-1208.1), "ДЕЛСТИ", "ОДЕЖДА", "shop", (75,83,100), 7.8, False),
    (26940774, (-1712.5,-1203.1), "ЗДЕСЬ АПТЕКА", "", "pharmacy", (52,130,97), 6.2, False),
    (717182410, (-1699.9,-1209.2), "ЛАКИ ФАРМА", "АПТЕКА", "pharmacy", (49,110,86), 5.1, False),
    (26939872, (-1667.4,-1194.8), "ВСЁ ЧТО НУЖНО", "", "shop", (51,91,117), 7.6, False),
    (26939872, (-1635.2,-1186.9), "HAPPY PC", "КОМПЬЮТЕРЫ", "shop", (92,75,111), 7.4, False),
    (26939872, (-1597.8,-1178.7), "УДАЧА", "ОДЕЖДА", "shop", (112,82,63), 6.2, False),
    (26941217, (-1614.6,-1253.6), "АГРОКОМПЛЕКС", "ПРОДУКТЫ", "food", (123,76,51), 8.2, True),
    (26941217, (-1607.0,-1251.0), "DIALOGUE", "КОФЕ", "cafe", (71,83,72), 5.8, True),
    (232733033, (-900.6,-1721.7), "ВАНИЛЬ", "КОНДИТЕРСКАЯ", "bakery", (155,94,105), 5.2, True),
    (232733035, (-862.9,-1733.9), "ЛАКИ ФАРМА", "АПТЕКА", "pharmacy", (49,110,86), 5.1, False),
    (30809700, (-842.8,-1694.7), "АГРОКОМПЛЕКС", "ПРОДУКТЫ", "food", (123,76,51), 8.2, True),
    (237621528, (-807.2,-1694.1), "DIM COFFEE", "", "cafe", (103,69,55), 5.7, True),
    (37767199, (-751.0,-1874.6), "СВЯЗЬ", "ТЕХНИКА", "shop", (59,66,79), 5.8, False),
)
COURTYARD_SHOPS = (
    (237621527, (-978.3,-1770.0), "ЭСКУЛАП", "СТОМАТОЛОГИЯ", "clinic", (57,106,119), 7.1, False),
    (237621527, (-951.3,-1758.7), "ТОРТОМАСТЕР", "ДЛЯ КОНДИТЕРОВ", "bakery", (153,83,100), 8.6, True),
    (237621527, (-920.4,-1745.9), "ЛОМБАРД-Л1", "", "pawn", (133,55,61), 6.0, False),
    (26942225, (-921.9,-1681.1), "КУБАНЬ КРЕДИТ", "БАНК", "bank", (48,76,108), 7.6, False),
)
SHOPS += COURTYARD_SHOPS + KUBANSKAYA_VENUES

ARCHIVE_ROW, MEDIA_ROW, THEATRE_ROW = range(len(SHOPS),len(SHOPS)+3)
ADDRESS_ROW = THEATRE_ROW+1
ADDRESSES = (
    (237621525, "128", (-1025.5,-1738.3)),
    (237621526, "130", (-984.8,-1704.9)),
    (26942225, "132", (-916.7,-1696.7)),
    (237621527, "134", (-912.0,-1739.4)),
) + tuple((identity, number, target) for identity,(number,target,*_) in KUBANSKAYA_BUILDINGS.items() if number)
ENTRANCE_ROW = ADDRESS_ROW+len(ADDRESSES)
PAIR_ROW = ENTRANCE_ROW+8
FRONTAGE_SIGNS = [dict(name=name,crossStreet=sub,kind=kind) for _,_,name,sub,kind,*_ in SHOPS]+[
    dict(name="ГОСУДАРСТВЕННЫЙ АРХИВ",crossStreet="Ставропольская, 151А",kind="institution"),
    dict(name="МЕДИАПЛАЗА",crossStreet="ТОРГОВЫЙ КОМПЛЕКС",kind="mall"),
    dict(name="ПРЕМЬЕРА",crossStreet="КАССЫ  •  ВХОД",kind="theatre"),
]+[dict(name=number,crossStreet="КУБАНСКАЯ" if identity in KUBANSKAYA_BUILDINGS else "СЕЛЕЗНЁВА",
        kind="address") for identity,number,_ in ADDRESSES]+[
    dict(name=str(number),crossStreet="ПОДЪЕЗД",kind="entrance") for number in range(1,9)
]+list(PAIR_SIGNS)

# Different base finishes and balcony forms follow the selected blocks, not all houses on a street.
APARTMENT_PROFILES = {
    26940851: (PANEL,(176,177,170),3.12,"mixed"),      # Stavropolskaya 215/1 by the crossing
    169406712: (PANEL,(183,183,175),3.19,"enclosed"),  # Stavropolskaya 215/2
    26940774: (PANEL,(197,185,158),3.12,"enclosed"),   # Stavropolskaya 228
    26939872: (PANEL,(212,201,187),3.25,"enclosed"),   # Stavropolskaya 230
    26940700: (PANEL,(190,176,145),3.06,"open"),       # Stavropolskaya 226
    26941217: (BRICK,(181,152,125),3.22,"enclosed"),   # Stavropolskaya 151
    26940767: (BRICK,(185,158,143),2.88,"open"),       # Aivazovsky 115
    26939833: (PANEL,(185,184,172),3.10,"enclosed"),   # Aivazovsky 110
    26941170: (PANEL,(187,174,157),2.94,"open"),       # Stavropolskaya 155
    26940726: (BRICK,(173,141,120),3.06,"enclosed"),   # Stavropolskaya 155/1
    237621527: (PANEL,(199,186,165),3.39,"enclosed"),  # Selezneva 134
    237621524: (PANEL,(181,168,158),3.23,"open"),      # Selezneva 126
    30809700: (BRICK,(173,139,112),3.14,"enclosed"),   # Selezneva 136
    237621525: (BRICK,(187,156,126),3.12,"mixed"),     # Selezneva 128
    237621526: (BRICK,(196,172,140),2.97,"mixed"),     # Selezneva 130
    26942225: (PANEL,(190,197,182),3.12,"enclosed"),   # Selezneva 132
    244932318: (BRICK,(169,143,128),2.94,"open"),      # Selezneva 142
    1554213891: (PANEL,(157,165,171),3.54,"enclosed"),  # Stasova 174/3
}
COURTYARD_FACADES = {
    237621525: CourtyardFacade((85,62,54),(114,86,71),(140,114,94),.73),
    237621526: CourtyardFacade((42,67,75),(66,101,110),(116,139,145),.82),
    26942225: CourtyardFacade((48,74,60),(88,110,93),(155,164,143),.99),
    237621527: CourtyardFacade((63,65,66),(168,156,135),(150,135,118),1.04),
}


def frontage_style(identity, tags, area):
    style = kubanskaya_style(identity,tags,style_for(identity,tags,area))
    if identity==227619327:
        # The pink low house visible past the Kubanskaya 54 storefronts.
        return replace(style,material=PLASTER_HOUSE,wall=(180,133,126),roof=(102,106,100),
                       height=3.28,floors=1,pitched=True)
    if identity==227619374:
        return replace(style,material=PLASTER_HOUSE,wall=(162,115,119),roof=(92,97,96),
                       height=3.22,floors=1,pitched=True)
    if identity==376681185:
        return replace(style,wall=(70,78,87),roof=(143,148,147),height=6.01,floors=2,pitched=False,bare=True)
    if identity in APARTMENT_PROFILES:
        material,wall,bay,balcony = APARTMENT_PROFILES[identity]
        return replace(style,material=material,wall=wall,bay=bay,balcony=balcony,
                       courtyard=COURTYARD_FACADES.get(identity),
                       blind_west_end=identity in (26940851,169406712))
    if identity==ARCHIVE:
        return replace(style,material=PLASTER_HOUSE,wall=(180,165,125),roof=(90,85,69),pitched=False,bay=3.0)
    if identity==CHURCH:
        return replace(style,wall=(217,226,228),roof=(116,155,175),height=10.4,pitched=False,bare=True)
    if identity==CHAPEL:
        return replace(style,wall=(222,213,181),roof=(67,111,143),height=5.1,pitched=True,bare=True)
    if identity==PARISH_HALL:
        return replace(style,wall=(181,199,207),roof=(57,106,144),height=3.45,pitched=True,bay=2.42)
    if identity==MEDIA_PLAZA:
        return replace(style,wall=(149,163,165),roof=(98,114,118),bare=True)
    return style


def frontage_frame(footprint, target, min_length):
    points = list(footprint.exterior.coords)
    point = Point(target)
    edges = [(a,b) for a,b in zip(points,points[1:]) if math.dist(a,b)>=min_length]
    return wall_frame(*min(edges,key=lambda edge:LineString(edge).distance(point))) if edges else None


def tiled_span(mesh, at, left, right, low, high, depth, normal, bays, glass, frame_color):
    bay = (right-left)/bays
    for i in range(bays):
        tone = (.92,1.04,.97,1.10,1.0,1.03)[i%6]
        color=tuple(min(255,round(value*tone)) for value in glass)
        face(mesh,at,left+i*bay,left+(i+1)*bay,low,high,depth,normal,color,3)
    for i in range(bays+1):
        u = left+i*bay
        face(mesh,at,u-.045,u+.045,low,high,depth+.025,normal,frame_color)
    face(mesh,at,left,right,low,low+.09,depth+.025,normal,frame_color)
    face(mesh,at,left,right,high-.09,high,depth+.025,normal,frame_color)


def shop_span(footprint, record, style):
    _,target,_,_,_,_,width,_ = record
    frame_data = frontage_frame(footprint,target,3.8)
    if frame_data is None:
        return None
    length,normal,at = frame_data
    a,b = at(0,0),at(length,0)
    edge = LineString((a[::2],b[::2]))
    desired = edge.project(Point(target))
    if record in COURTYARD_SHOPS:
        bays = max(1,round(length/style.bay))
        pitch = length/bays
        count = min(bays,max(1,round(width/pitch)))
        start = max(0,min(bays-count,round(desired/pitch-count/2)))
        left,right = start*pitch+.065,(start+count)*pitch-.065
    else:
        width = min(width,length-.20)
        middle = max(width/2+.1,min(length-width/2-.1,desired))
        left,right = middle-width/2,middle+width/2
    return edge,normal,at,left,right


def frontage_entrances(identity, footprint, style, entrances):
    """Keep the original facade landings where a custom shop hasn't replaced them."""
    filtered = entrances.copy()
    if identity == KUBANSKAYA_46:
        return {}
    for record in COURTYARD_SHOPS + KUBANSKAYA_VENUES:
        if record[0]!=identity:
            continue
        span = shop_span(footprint,record,style)
        if span is None:
            continue
        edge,_,_,left,right = span
        for wall,middle in entrances.items():
            at = wall_frame(*wall)[2]
            door = Point(at(middle,0)[::2])
            if edge.distance(door)<.05 and left-1.09<=edge.project(door)<=right+1.09:
                filtered.pop(wall,None)
    return filtered


def store(mesh, footprint, record, area, terrain, style, row, rows):
    span = shop_span(footprint,record,style)
    if span is None:
        return
    _,normal,at,left,right = span
    identity,_,_,_,_,trim,_,awning = record
    middle,width = (left+right)/2,right-left
    x,_,z = at(middle,0,.12)
    if not area.covers(Point(x,z)):
        return
    ground = terrain.height(x,z)
    raised = identity == KUBANSKAYA_47
    if raised:
        wall_at = at
        def at(u,y,depth=0):
            return wall_at(u,y,depth+.065)
        base = ground
        landing = .85
        ground += landing
        box_part(mesh,at,left,right,base-.12,ground+.035,1.24,.006,(84,102,97),1)
        # A railed landing and a short stair face the street at each business entrance.
        for i in range(5):
            box_part(mesh,at,middle-.76,middle+.76,base-.06,base+(i+1)*landing/5,
                     2.44-i*.24,1.20,(145,153,148),1)
        for start,end in ((left+.08,middle-.85),(middle+.85,right-.08)):
            box_part(mesh,at,start,end,ground+.80,ground+.86,1.23,1.17,(220,225,211),1)
            posts = max(1,math.ceil((end-start)/.24))
            for i in range(posts+1):
                u = start+(end-start)*i/posts
                box_part(mesh,at,u-.017,u+.017,ground,ground+.81,1.22,1.18,(220,225,211),1)
    tile = (62,113,104) if raised else ((65,64,59) if awning else (89,98,93))
    window=(48,76,83) if awning else (72,110,118)
    face(mesh,at,left,right,ground+.04,ground+3.03,.095,normal,tile,1)
    tiled_span(mesh,at,left+.12,right-.12,ground+.27,ground+2.42,.127,normal,max(2,round(width/1.35)),window,(192,194,179))
    for u in (left+width*.19,left+width*.75):
        face(mesh,at,u-.32,u+.32,ground+.38,ground+.81,.155,normal,(148,135,105))
    door=middle if raised else middle+width*.16
    face(mesh,at,door-.44,door+.48,ground+.15,ground+2.24,.166,normal,(38,60,65),3)
    face(mesh,at,door+.29,door+.34,ground+1.01,ground+1.29,.19,normal,(199,186,165))
    if record in COURTYARD_SHOPS:
        x,_,z = at(door,0,.58)
        grade = terrain.height(x,z)
        box_part(mesh,at,door-.61,door+.64,min(grade,ground)-.10,ground+.14,.77,.13,(152,148,136),14)
    box_part(mesh,at,left,right,ground+2.47,ground+3.00,.20,.04,trim)
    p = at(middle,ground+2.73,.19)
    sign_panel(mesh,p,normal[::2],width*.92,.47,row,rows,trim)
    if awning:
        a,b = ground+2.45,ground+2.34
        mesh.quad([at(right,a,.06),at(left,a,.06),at(left,b,.83),at(right,b,.83)],(0,1,0),trim)
        face(mesh,at,left,right,b-.105,b,.83,normal,trim)


def address_plate(mesh, footprint, target, area, terrain, style, row, rows):
    wall = frontage_frame(footprint,target,2)
    if wall is None:
        return
    length,normal,at = wall
    edge = LineString((at(0,0)[::2],at(length,0)[::2]))
    middle = max(.56,min(length-.56,edge.project(Point(target))))
    x,_,z = at(middle,0,.052)
    if area.covers(Point(x,z)):
        # Follow the same floor datum as the facade shader so the plaque sits between windows.
        center = footprint.representative_point()
        height = terrain.height(center.x,center.y)+1.06*style.height/style.floors
        sign_panel(mesh,(x,height,z),normal[::2],1.03,.44,row,rows,(43,77,97))


def arch(mesh, at, center, width, lo, spring, depth, normal, color):
    radius = width/2
    face(mesh,at,center-radius,center+radius,lo,spring,depth,normal,color)
    for i in range(7):
        a,b = i*math.pi/7,(i+1)*math.pi/7
        mesh.tri([at(center,spring,depth),at(center+radius*math.cos(b),spring+radius*math.sin(b),depth),
                  at(center+radius*math.cos(a),spring+radius*math.sin(a),depth)],normal,color)


def lathe(mesh, x, y, z, profile, color, material=0, sides=12, phase=0):
    for ((h0,r0),(h1,r1)) in zip(profile,profile[1:]):
        a,b = ring(x,y+h0,z,r0,phase,sides),ring(x,y+h1,z,r1,phase,sides)
        incline = (r0-r1)/math.hypot(r0-r1,h1-h0)
        joined_rings(mesh,a,b,phase,color,material,incline)


def dome(mesh, x, roof, z, radius, spire=False):
    blue,white,gold = (75,129,161),(218,226,221),(193,143,55)
    lathe(mesh,x,roof,z,((0,radius),(.24,radius*1.04),(.46,radius)),blue)
    lathe(mesh,x,roof+.46,z,((0,radius*.92),(1.57,radius*.92),(1.74,radius*1.01)),white)
    y = roof+2.20
    profile = ((0,.91),(.25,1),(.48,.78),(.88,.52),(1.48,.06)) if spire else (
        (0,.86),(.16,1.02),(.36,1.03),(.58,.78),(.83,.42),(1.,.09))
    lathe(mesh,x,y,z,tuple((h*radius,r*radius) for h,r in profile),gold,2,sides=16)
    top = y+profile[-1][0]*radius
    at=frame(x,top,z,.18)
    box_part(mesh,at,-.055,.055,.01,1.19,-.055,.055,gold,2)
    box_part(mesh,at,-.38,.38,.76,.84,-.049,.049,gold,2)
    box_part(mesh,at,-.25,.25,.52,.57,-.042,.042,gold,2)


def church(mesh, footprint, area, terrain, style):
    p = footprint.representative_point()
    base = terrain.height(p.x,p.y)
    blue,white,glass = (80,139,174),(222,229,224),(51,77,91)
    points = list(footprint.exterior.coords)
    for a,b in zip(points,points[1:]):
        if math.dist(a,b)<2.7:
            continue
        length,normal,at = wall_frame(a,b)
        if not area.covers(Point(*at(length/2,0)[::2])):
            continue
        for y in (.64,style.height-1.0):
            box_part(mesh,at,.01,length-.01,base+y,base+y+.17,.115,.01,blue)
        for u in (length*.09,length*.91):
            face(mesh,at,u-.13,u+.13,base+.6,base+style.height-.87,.16,normal,blue)
        for i in range(max(1,round(length/3.65))):
            u=(i+.5)*length/max(1,round(length/3.65))
            arch(mesh,at,u,1.24,base+2.65,base+5.88,.045,normal,blue)
            arch(mesh,at,u,.86,base+2.89,base+5.67,.064,normal,glass)
            face(mesh,at,u-.044,u+.044,base+2.89,base+5.97,.077,normal,white)
    x,z = -801.15,-1954.10
    if area.covers(Point(x,z)):
        lathe(mesh,x,base+style.height-.03,z,((0,5.51),(1.86,4.87),(3.78,2.88)),blue)
        dome(mesh,x,base+style.height+3.75,z,2.84)
    x,z = -817.11,-1954.18
    if area.covers(Point(x,z)):
        at = frame(x,base,z,0)
        for j,(lo,hi,r) in enumerate(((8.8,12.1,2.8),(12.1,16.3,2.48),(16.3,20.23,2.14))):
            box_part(mesh,at,-r,r,lo,hi,r,-r,white)
            box_part(mesh,at,-r-.18,r+.18,lo,lo+.21,r+.18,-r-.18,blue)
            for step in range(4):
                heading=step*math.pi/2
                side=frame(x,base,z,heading)
                normal=(math.sin(heading),0,-math.cos(heading))
                arch(mesh,side,0,1.88-j*.19,lo+.56,hi-1.36,r+.035,normal,blue)
                arch(mesh,side,0,1.46-j*.15,lo+.78,hi-1.46,r+.048,normal,glass)
        dome(mesh,x,base+20.23,z,1.98,spire=True)


def archive(mesh, footprint, area, terrain, row, rows):
    frame_data=frontage_frame(footprint,(-1687,-1274),9)
    if frame_data is None:
        return
    length,normal,at = frame_data
    u=length*.51
    x,_,z=at(u,0,.1)
    if not area.covers(Point(x,z)):
        return
    ground=terrain.height(x,z)
    trim,wall=(110,111,96),(183,169,132)
    face(mesh,at,u-1.62,u+1.62,ground+.18,ground+2.77,.16,normal,wall,1)
    tiled_span(mesh,at,u-.93,u+.93,ground+.26,ground+2.37,.19,normal,2,(57,69,73),trim)
    for i in range(7):
        theta,other = i*math.pi/7,(i+1)*math.pi/7
        a,b = u+1.95*math.cos(theta),u+1.95*math.cos(other)
        hi,ho = ground+2.79+.56*math.sin(theta),ground+2.79+.56*math.sin(other)
        mesh.quad([at(a,hi,.04),at(b,ho,.04),at(b,ho,1.6),at(a,hi,1.6)],(0,1,0),(132,121,96),1)
    for v in (u-1.92,u+1.92):
        box_part(mesh,at,v-.041,v+.041,ground+.02,ground+2.9,1.57,1.48,trim)
    sign_panel(mesh,at(u,ground+3.63,.19),normal[::2],3.05,.51,row,rows,wall)
    for u,y in ((2.20,3.59),(length-.84,7.77),(length-1.91,10.22)):
        box_part(mesh,at,u-.31,u+.31,ground+y,ground+y+.42,.28,.022,(176,175,155),1)
        face(mesh,at,u-.23,u+.23,ground+y+.10,ground+y+.29,.289,normal,(111,121,113),1)


def campus_wing(mesh, footprint, target, area, terrain, style):
    frame_data=frontage_frame(footprint,target,22)
    if frame_data is None:
        return
    length,normal,at = frame_data
    x,_,z = at(length/2,0,.1)
    if not area.covers(Point(x,z)):
        return
    p=footprint.representative_point()
    y=terrain.height(p.x,p.y)
    frame_color,glass = (207,201,183),(63,105,124)
    face(mesh,at,.04,length-.04,y+.045,y+style.height-.25,.033,normal,frame_color,1)
    bay_count = round(length/4.0)
    for level in range(int(style.floors)):
        lo = y+level*style.height/style.floors+.70
        hi = lo+1.83
        tiled_span(mesh,at,.34,length-.34,lo,hi,.063,normal,bay_count,glass,frame_color)
        if level==0:
            continue
        box_part(mesh,at,.15,length-.15,lo-.37,lo-.13,.31,.013,frame_color)
    for i in range(bay_count+1):
        u=.30+(length-.60)*i/bay_count
        box_part(mesh,at,u-.14,u+.14,y+.12,y+style.height-.31,.27,.005,frame_color)


def public_entrance(mesh, footprint, target, area, terrain, row, rows):
    frame_data=frontage_frame(footprint,target,18)
    if frame_data is None:
        return
    length,normal,at=frame_data
    middle=length/2
    x,_,z=at(middle,0,.5)
    if not area.covers(Point(x,z)):
        return
    y=terrain.height(x,z)
    trim,glass=(203,202,186),(47,81,98)
    tiled_span(mesh,at,middle-5.3,middle+5.3,y+.15,y+2.95,.36,normal,7,glass,trim)
    box_part(mesh,at,middle-5.55,middle+5.55,y+2.94,y+3.24,1.97,.10,trim)
    for u in (middle-5.2,middle+5.2):
        box_part(mesh,at,u-.12,u+.12,y-.04,y+3.05,1.77,1.53,trim)
    if row is not None:
        sign_panel(mesh,at(middle,y+3.21,3.39),normal[::2],5.62,.38,row,rows,(54,69,80))


def mall(mesh, footprint, area, terrain, style, row, rows):
    for j,target in enumerate(((-741.2,-1787.3),(-750.2,-1833.4),(-750.7,-1935.7))):
        frame_data=frontage_frame(footprint,target,16)
        if frame_data is None:
            continue
        length,normal,at=frame_data
        x,_,z=at(length/2,0)
        if not area.covers(Point(x,z)):
            continue
        base=terrain.height(x,z)
        glass,trim=(52,94,108),(169,187,190)
        tiled_span(mesh,at,.15,length-.15,base+.22,base+3.39,.16,normal,round(length/2.5),glass,trim)
        color=(59,111,135) if j==1 else (86,112,123)
        box_part(mesh,at,.08,length-.08,base+3.38,base+5.61,.64,.04,color)
        box_part(mesh,at,.08,length-.08,base+5.61,base+5.86,.68,.04,(175,178,168))
        u=length*.51
        for column in (u-4.1,u+4.1):
            box_part(mesh,at,column-.41,column+.41,base-.05,base+5.72,.80,.02,(171,65,56))
        if j==1:
            tiled_span(mesh,at,u-3.68,u+3.68,base+.10,base+3.23,.725,normal,4,(51,73,81),(166,176,168))
            box_part(mesh,at,u-4.75,u+4.75,base+3.34,base+3.69,2.52,.62,(129,145,145),1)
            sign_panel(mesh,at(u,base+4.53,.68),normal[::2],9.5,1.18,row,rows,color)
        if style.height>6.38:
            tiled_span(mesh,at,.27,length-.27,base+6.03,base+style.height-.40,.049,normal,
                       round(length/2.85),(93,129,141),trim)


def kubanskaya_glass_block(mesh, footprint, area, terrain, style, row_base, rows):
    center = footprint.representative_point()
    base = terrain.height(center.x,center.y)
    stone, trim, mullion = (67,71,72), (187,193,192), (67,88,96)
    ring = list(footprint.exterior.coords)
    for a,b in zip(ring,ring[1:]):
        length,normal,at = wall_frame(a,b)
        if not area.covers(Point(at(length/2,0)[::2])):
            continue
        shopfront = normal[0]<-.5 or normal[2]<-.5
        if shopfront:
            tiled_span(mesh,at,.22,length-.20,base+.24,base+2.86,.057,normal,
                       round(length/1.94),(62,85,91),stone)
        else:
            face(mesh,at,0,length,base-.5,base+3.03,.026,normal,stone,1)
        for bottom,top in ((3.05,3.83),(6.37,6.52),(8.87,10.60)):
            box_part(mesh,at,0,length,base+bottom,base+top,.15,.0,trim,1)
        for bottom,top in ((3.83,6.37),(6.52,8.87)):
            tiled_span(mesh,at,.06,length-.06,base+bottom,base+top,.068,normal,
                       round(length/1.64),(77,129,151),mullion)
            for fraction in (.32,.65):
                y = base+bottom+(top-bottom)*fraction
                face(mesh,at,0,length,y-.022,y+.022,.101,normal,mullion)

    if area.covers(center):
        roof = frame(center.x,base+style.height,center.y,.247)
        box_part(mesh,roof,-3.0,2.52,-.10,.55,5.5,-4.9,(130,139,138),1)
        box_part(mesh,roof,-1.7,2.65,.50,2.36,5.32,1.44,(175,181,179),1)
        box_part(mesh,roof,-1.83,2.78,2.33,2.53,5.46,1.30,trim,1)
        for u,v in ((-2.1,-3.4),(.42,-3.6),(1.72,-2.8)):
            box_part(mesh,roof,u-.36,u+.36,.53,1.14,v+.36,v-.36,(109,122,126),2)

    for i,record in enumerate(SHOPS):
        if record[0] != KUBANSKAYA_46:
            continue
        span = shop_span(footprint,record,style)
        _,normal,at,left,right = span
        middle = (left+right)*.5
        x,_,z = at(middle,0,.15)
        if not area.covers(Point(x,z)):
            continue
        kind = record[4]
        sign_y = base+3.46 if kind == "wildberries" else base+2.69
        sign_color = record[5]
        sign_panel(mesh,at(middle,sign_y,.165),normal[::2],right-left,
                   .62 if kind == "wildberries" else .42,row_base+i,rows,sign_color)
        door = middle
        if kind == "wildberries":
            door -= .94
        tiled_span(mesh,at,door-.77,door+.77,base+.10,base+2.39,.135,normal,2,(38,66,79),stone)
        for u in (door-.08,door+.05):
            face(mesh,at,u,u+.024,base+.91,base+1.23,.172,normal,(213,208,182),1)
        box_part(mesh,at,door-.95,door+.95,min(base-.10,terrain.height(x,z)-.06),
                 base+.075,.86,.018,(126,134,133),1)


def kubanskaya_podium(mesh, footprint, area, terrain):
    ring = list(footprint.exterior.coords)
    for a,b in zip(ring,ring[1:]):
        length,normal,at = wall_frame(a,b)
        if length < 2.4:
            continue
        edge = LineString((a,b))
        for segment in parts(edge.intersection(area),"LineString"):
            left,right = sorted(edge.project(Point(p)) for p in (segment.coords[0],segment.coords[-1]))
            if right-left < .24:
                continue
            x,_,z = at((left+right)*.5,0)
            base = terrain.height(x,z)
            face(mesh,at,left,right,base-1.10,base+1.25,.098,normal,(79,109,99),1)
            face(mesh,at,left,right,base+1.25,base+5.88,.101,normal,(63,133,117),1)
            face(mesh,at,left,right,base+5.82,base+6.01,.175,normal,(221,218,191),1)
            count = max(1,round((right-left)/3.18))
            for i in range(count):
                u = left+(i+.50)*(right-left)/count
                half = min(.86,(right-left)/count*.35)
                tiled_span(mesh,at,u-half,u+half,base+3.89,base+5.15,.131,normal,
                           2,(88,126,133),(210,217,206))


def kubanskaya_house_details(mesh, identity, tags, footprint, area, terrain, style, doors):
    garage = KUBANSKAYA_GARAGE_FRONTS.get(identity)
    if not garage and (tags.get("addr:street")!="Кубанская улица" or style.material not in (HOUSE,PLASTER_HOUSE)
                       or identity==KUBANSKAYA_46 or style.floors>2 or footprint.area>440):
        return
    center = footprint.representative_point()
    base = terrain.height(center.x,center.y)
    if doors:
        (a,b),middle = next(iter(doors.items()))
        x,_,z = wall_frame(a,b)[2](middle,0,.09)
        base = max(base,terrain.height(x,z))
    height = base+style.height
    trim = tuple(round(c*.83) for c in style.roof)
    corners = list(footprint.exterior.coords)
    for i,(a,b) in enumerate(zip(corners,corners[1:])):
        length,normal,at = wall_frame(a,b)
        if length<1.6:
            continue
        edge = LineString((a,b))
        for line in parts(edge.intersection(area),"LineString"):
            lo,hi = sorted(edge.project(Point(p)) for p in (line.coords[0],line.coords[-1]))
            if hi-lo<.25:
                continue
            box_part(mesh,at,lo,hi,height-.17,height-.055,.27,.005,trim,1)
            if (i+identity)%3==0:
                u = lo+min(.24,(hi-lo)/2)
                x,_,z = at(u,0,.108)
                base = terrain.height(x,z)
                box_part(mesh,at,u-.037,u+.037,base+.15,height-.07,.122,.040,(92,98,90),2)
                box_part(mesh,at,u-.060,u+.060,base+.13,base+.23,.285,.062,(111,115,105),2)
    if garage:
        wall = frontage_frame(footprint,garage,2.1)
        if wall is None:
            return
        length,normal,at = wall
        u = length/2
        x,_,z = at(u,0,.16)
        if not area.covers(Point(x,z)):
            return
        base = terrain.height(x,z)
        wide = min(2.07,length*.42)
        door = (93,86,76) if identity==376681234 else (113,114,106)
        box_part(mesh,at,u-wide-.093,u+wide+.093,base-.035,base+2.35,.124,.011,trim,1)
        face(mesh,at,u-wide,u+wide,base+.04,base+2.28,.157,normal,door,2)
        for row in range(10):
            y = base+.13+row*.207
            face(mesh,at,u-wide+.025,u+wide-.025,y,y+.028,.172,normal,trim,1)
        face(mesh,at,u-.14,u+.14,base+.83,base+.93,.201,normal,(164,157,137),2)


def bake_frontage(mesh, identity, footprint, area, terrain, style, doors, row_base, rows):
    if identity in PAIR_COLORS:
        bake_pair(mesh,identity,footprint,area,terrain,style)
    if identity == KUBANSKAYA_46:
        kubanskaya_glass_block(mesh,footprint,area,terrain,style,row_base,rows)
    else:
        if identity == KUBANSKAYA_47:
            kubanskaya_podium(mesh,footprint,area,terrain)
        for i,record in enumerate(SHOPS):
            if identity==record[0]:
                store(mesh,footprint,record,area,terrain,style,row_base+i,rows)
    for i,(house,_,target) in enumerate(ADDRESSES):
        if identity==house:
            address_plate(mesh,footprint,target,area,terrain,style,row_base+ADDRESS_ROW+i,rows)
    if style.courtyard:
        ordered = sorted(doors.items(), key=lambda entry: (entry[0][0][1],entry[0][0][0]))
        for i,(edge,middle) in enumerate(ordered):
            _,normal,at = wall_frame(*edge)
            x,_,z = at(middle+.80,0,.147)
            if area.covers(Point(x,z)):
                y=terrain.height(x,z)+1.91
                sign_panel(mesh,(x,y,z),normal[::2],.32,.23,row_base+ENTRANCE_ROW+i,rows,depth=.022)
    if identity==ARCHIVE:
        archive(mesh,footprint,area,terrain,row_base+ARCHIVE_ROW,rows)
    elif identity==CHURCH:
        church(mesh,footprint,area,terrain,style)
    elif identity==CHAPEL:
        x,z=-821.2,-1878.6
        if area.covers(Point(x,z)):
            dome(mesh,x,terrain.height(x,z)+style.height+1.93,z,1.18)
    elif identity==MEDIA_PLAZA:
        mall(mesh,footprint,area,terrain,style,row_base+MEDIA_ROW,rows)
    elif identity==MAIN_CAMPUS:
        public_entrance(mesh,footprint,(-1833.5,-1353.7),area,terrain,None,rows)
    elif identity in (44677835,31789177):
        campus_wing(mesh,footprint,(-1760.4,-1332.4) if identity==44677835 else (-1903.5,-1374.9),area,terrain,style)
    elif identity==THEATRE:
        public_entrance(mesh,footprint,(-889.1,-1965.6),area,terrain,row_base+THEATRE_ROW,rows)
