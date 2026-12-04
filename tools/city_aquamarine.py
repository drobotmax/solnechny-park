"""Reconstruct the storefronts and sidewalk at Stavropolskaya 336/3."""

from dataclasses import replace
import math
from random import Random

from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely.strtree import STRtree

from city_courtyard import ground_frame, resident_car
from city_facades import HOUSE, SHOP, Roof, face, parts, roof_faces, wall_frame
from city_greenery import PLANE_TREE
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import bake_crown, sign_panel, terrain_marking


BUILDING = 65337057
HOUSE_336_4 = 292163342
STAVROPOLSKAYA_LANES = {186585958: (-1.575,1.575), 227476083: (-3.15,0,3.15)}
START = [-225.8,-626.45,-2.74]
NAME, LIQUOR, FLOWERS, PICKUP, CLUB, COFFEE, PARKING, ADDRESS = range(8)
SIGNS = [
    dict(name="АКВАМАРИН",crossStreet="",kind="aquamarine"),
    dict(name="Алкотека",crossStreet="",kind="liquor"),
    dict(name="ЦВЕТЫ",crossStreet="",kind="flowers"),
    dict(name="WB",crossStreet="",kind="wildberries"),
    dict(name="БИЛЬЯРДНЫЙ КЛУБ",crossStreet="VIP ЗАЛ",kind="club-window"),
    dict(name="ДИМ КОФЕ",crossStreet="",kind="cafe"),
    dict(name="P",crossStreet="",kind="pickup"),
    dict(name="336/3",crossStreet="",kind="address"),
]
STEEL = (170,177,177)
SLATE = (65,73,82)
PLINTH = (45,48,53)
RED = (163,38,44)


def rounded_front_corner(shape):
    outline = list(shape.exterior.coords)[:-1]
    i = min(range(len(outline)),key=lambda i:outline[i][1])
    corner = outline[i]
    def approach(point):
        scale = 1.26/math.dist(point,corner)
        return tuple(v+(p-v)*scale for p,v in zip(point,corner))

    left,right = approach(outline[i-1]),approach(outline[(i+1)%len(outline)])
    points = []
    for step in range(7):
        t = step/6
        points.append(tuple((1-t)**2*a+2*t*(1-t)*b+t*t*c for a,b,c in zip(left,corner,right)))
    return Polygon([*outline[:i],*points,*outline[i+1:]])


def aquamarine_style(identity, style):
    if identity == BUILDING:
        return replace(style, material=SHOP, height=10.72, pitched=False, bare=True,
                       wall=SLATE, roof=(107,113,116))
    if identity == HOUSE_336_4:
        return replace(style, material=HOUSE, height=5.28, pitched=True,
                       wall=(141,97,72), roof=(74,81,91))
    return style


def glazed_band(mesh, at, normal, width, lo, hi, columns, colors):
    pitch = width/columns
    transom = lo+(hi-lo)*.62
    for i in range(columns):
        left, right = i*pitch, (i+1)*pitch
        face(mesh,at,left+.035,right-.035,lo,transom-.023,.026,normal,colors[i%len(colors)],8)
        face(mesh,at,left+.035,right-.035,transom+.023,hi,.027,normal,colors[(i+2)%len(colors)],8)
        face(mesh,at,left-.018,left+.035,lo,hi,.052,normal,STEEL,2)
    face(mesh,at,width-.035,width,lo,hi,.052,normal,STEEL,2)
    face(mesh,at,0,width,transom-.024,transom+.024,.049,normal,(149,160,169),2)


def glass_door(mesh, at, normal, center, sill, height, depth):
    for offset in (-.43,.43):
        u = center+offset
        face(mesh,at,u-.43,u+.43,sill,sill+height,depth,normal,STEEL,2)
        face(mesh,at,u-.38,u+.38,sill+.16,sill+height-.055,depth+.019,normal,(38,60,67),8)
        handle = u-offset*.60
        face(mesh,at,handle-.026,handle+.026,sill+.82,sill+1.12,depth+.039,normal,(209,207,193),2)


def awning(mesh, at, normal, left, right, y):
    mesh.quad([at(right,y-.38,.99),at(left,y-.38,.99),at(left,y+.16,.12),at(right,y+.16,.12)],
              (normal[0]*.53,.85,normal[2]*.53),RED,1)
    face(mesh,at,left,right,y-.46,y-.35,1,normal,(176,47,51),1)
    for u in (left,right):
        box_part(mesh,at,u-.023,u+.023,y-.39,y-.32,.985,.085,(97,41,43),2)


def street_glass(mesh, at, normal, width, base, columns):
    band = ((42,68,85),(52,82,99),(36,59,80),(48,75,92))
    for low, high in ((1.02,3.54),(4.33,7.36),(7.81,10.48)):
        glazed_band(mesh,at,normal,width,base+low,base+high,columns,band)
        face(mesh,at,0,width,base+high,base+high+.18,.042,normal,STEEL,1)
    face(mesh,at,0,width,base+7.54,base+7.81,.06,normal,(156,170,182),1)


def fence(mesh, line, terrain, height, filled):
    a,b = line.coords
    span,normal,at = wall_frame(a,b)
    count = max(1,round(span/2.1))
    def grade(u,h,v):
        x,_,z = at(u,h,v)
        return x,terrain.height(x,z)+h,z

    color = (168,175,174) if filled else (64,83,75)
    for i in range(count+1):
        p = span*i/count
        box_part(mesh,grade,p-.044,p+.044,-.1,height+.055,-.044,.044,color,2)
    for i in range(count):
        left,right = span*i/count,span*(i+1)/count
        if filled:
            face(mesh,grade,left,right,.13,height-.04,0,normal,(145,153,155),23)
            for start,end in ((left,right),(right,left)):
                mesh.quad([grade(start,.14,.026),grade(end,height-.11,.026),grade(end,height-.04,.026),
                           grade(start,.21,.026)],normal,color,2)
        for y in (.16,height-.04):
            box_part(mesh,grade,left,right,y-.023,y+.023,-.026,.026,color,2)
    if not filled:
        for i in range(1,count*6):
            p = span*i/(count*6)
            box_part(mesh,grade,p-.011,p+.011,.16,height-.04,-.011,.011,color,2)


class Aquamarine:
    def __init__(self, buildings, city, roads, rails, stops, crossings, road_axes, sidewalk):
        self.shape = next(shape for identity,_,shape in buildings if identity == BUILDING)
        self.outline = rounded_front_corner(self.shape)
        ring = list(self.shape.exterior.coords)
        front = min(zip(ring,ring[1:]),key=lambda edge:(edge[0][1]+edge[1][1])/2)
        self.width,self.normal,self.at = wall_frame(*front)
        self.heading = math.atan2(self.normal[0],-self.normal[2])
        self.center = self.width*.50
        at = self.at
        self.focus = box(-284,-707,-173,-584)
        area = self.focus.intersection(city)
        self.road_axes = {identity: list(parts(axis.intersection(area),"LineString"))
                          for identity,axis in road_axes.items()}
        blockers = STRtree([shape for shape in (*roads,*rails,*(g for _,_,g in buildings))
                             if shape.intersects(area)])
        self.clear = lambda shape: city.covers(shape) and not len(blockers.query(shape,predicate="intersects"))

        def polygon(points):
            return orient(Polygon([at(u,0,v)[::2] for u,v in points]),sign=1)

        def local_box(u0,u1,v0,v1):
            return polygon(((u0,v0),(u1,v0),(u1,v1),(u0,v1)))

        def line(points):
            return LineString([at(u,0,v)[::2] for u,v in points])

        wing = polygon(((-4.5,-4.65),(-.035,-4.65),(-.035,.10),(-3.6,.84),(-4.5,.23)))
        pickup = local_box(self.width+.035,self.width+4.9,-4.75,.87)
        self.shops = [(shape,i) for i,shape in ((0,wing),(1,pickup)) if self.clear(shape)]
        steps = local_box(self.center-1.82,self.center+1.82,.05,2.98)
        ramp = local_box(self.center+1.82,self.center+8.22,.06,1.46)
        self.shop_solids = [shape for shape,_ in self.shops]+[steps,ramp]

        # A continuous strip runs between the head-in bays at the shops and the curbside bays.
        walk = LineString([*sidewalk,at(-2.2,0,10.45)[::2],
                           *[at(u,0,v)[::2] for u,v in ((17.5,10.6),(32,10.55),(42,11.1),(54,12))]])
        self.walk_axis = walk
        aisle = walk.buffer(1.48,cap_style="flat",join_style="round")
        approach = line(((self.center,2.8),(self.center,12.1))).buffer(1.82,cap_style="flat")
        crosswalk_link = LineString(((-249.38,-645.24),(-247.8,-641.9),(-246.7,-635.5))).buffer(1.28)
        apron = local_box(-5.8,28.5,.015,10.14)
        pavement = unary_union([aisle,approach,crosswalk_link,apron]).intersection(city)
        self.walk = pavement.difference(unary_union([*blockers.geometries,*self.shop_solids]))
        detail = line(((-2.15,10.12),(17.5,10.27),(32,10.22),(42,10.77),(53,11.62)))
        self.paver_band = detail.buffer(.17,cap_style="flat").intersection(self.walk)

        self.bays, self.cars = [], []
        bays = ((1.9,5.20,1,(132,141,145)),(4.7,5.32,2,(47,68,89)),(14,5.35,1,(47,53,57)),
                (16.78,5.50,0,(26,52,94)),(19.56,5.40,2,(212,215,210)),(22.38,5.26,0,(169,174,177)),
                (17.52,16.25,None,None),(21.8,16.0,2,(156,57,49)),(25.1,15.77,3,(218,220,218)),
                (28.3,15.3,None,None))
        for u,v,model,color in bays:
            x,_,z = at(u,0,v)
            bay = footprint(x,z,self.heading,1.3,2.4)
            if self.clear(bay) and not bay.intersects(aisle):
                self.bays.append((bay,u==17.52))
                if model is not None:
                    heading = self.heading+math.pi*(v<10)
                    self.cars.append((x,z,heading,model,color,footprint(x,z,heading,.91,2.22)))
        self.parking = unary_union([shape for shape,_ in self.bays]).buffer(.18).difference(self.walk)
        curb_apron = local_box(-8.3,31.0,8.35,17.32)
        self.paving = self.walk.union(curb_apron.intersection(area).difference(
            unary_union([*blockers.geometries,self.parking])))
        self.barrier = Point(at(19.8,0,13.05)[::2])
        self.parking_sign = Point(at(17.52,0,13.5)[::2])
        side_gate = line(((25.05,1.98),(30.75,.68)))
        self.gate = side_gate if self.clear(side_gate.buffer(.1)) else None
        cafe = Point(-214.2,-676.15)
        self.cafe_heading = self.heading+math.pi
        cafe_base = footprint(cafe.x,cafe.y,self.cafe_heading,1.51,1.16)
        safe_stop = STRtree([*stops,*crossings])
        self.cafe = cafe if self.clear(cafe_base) and not len(safe_stop.query(
            cafe_base,predicate="intersects")) else None
        self.cafe_base = cafe_base if self.cafe is not None else Polygon()

        # The tram platforms and the zebra keep their full clear widths.
        hedge = LineString(((-241.5,-655.07),(-230,-649.43),(-221,-644.62),(-215,-641.48),
                            (-208,-638.38),(-201,-635.35),(-190,-630.87),(-182,-627.66)))
        gaps = unary_union([*(g.buffer(.24) for g in blockers.geometries),
                            *(g.buffer(1.35) for g in crossings),*stops])
        self.fences = [LineString((a,b)) for part in parts(hedge.difference(gaps),"LineString")
                       for a,b in zip(part.coords,part.coords[1:]) if math.dist(a,b)>2]
        self.tree_wells = []

    def obstacles(self):
        gate = [self.gate.buffer(.12)] if self.gate is not None else []
        return [*self.shop_solids, self.barrier.buffer(.28), self.parking_sign.buffer(.19),
                *gate, self.cafe_base, *(line.buffer(.10) for line in self.fences),
                *(item[-1] for item in self.cars)]

    def lane_axes(self):
        return [axis.offset_curve(offset) for identity,axes in self.road_axes.items() for axis in axes
                for offset in STAVROPOLSKAYA_LANES[identity]]

    def traffic(self):
        def coords(lines):
            return [[(round(x,3),round(z,3)) for x,z in line.coords] for line in lines if line.length>21]

        roads = [axis.offset_curve(0 if identity==186585958 else 1.575)
                 for identity,axes in self.road_axes.items() for axis in axes]
        walks = parts(self.walk_axis.intersection(self.walk.buffer(-.44)), "LineString")
        return dict(roads=coords(roads),walks=coords(walks))

    def vegetation(self, trees):
        near = ((-10.2,15.3,14.4),(-4.4,14.4,15.9),(5.8,16.32,14.5),
                (12.21,17.2,16.4),(19.46,16.23,14.9),(31.22,15.3,14.75))
        sites = [(*self.at(u,0,v)[::2],h,PLANE_TREE) for u,v,h in near]
        sites.extend((x,z,h,form) for x,z,h,form in [
            (-240.1,-684.5,13.6,7),(-228.1,-679.4,16.3,6),(-218.2,-676.2,14.2,7),
            (-209.5,-671.3,16.0,6),(-196.3,-666.1,13.1,7),(-190.9,-662.7,14.5,6),
            (-224.8,-636.66,11.7,7),(-203.4,-626.9,9.1,7)])
        occupied = STRtree([*self.obstacles(), self.paver_band])
        for x,z,height,form in sites:
            trunk = Point(x,z).buffer(.48)
            if self.clear(trunk) and not len(occupied.query(trunk,predicate="intersects")):
                # Replace a generic tree at the same spot so the main trunks read on the sidewalk.
                trees[:] = [site for site in trees if math.hypot(site[0]-x,site[1]-z)>3.4]
                trees.append((x,z,height,form))
                if form==PLANE_TREE:
                    self.tree_wells.append(Point(x,z).buffer(.64,quad_segs=1))

    def bake_front(self, mesh, area, terrain, row, rows):
        center = self.outline.representative_point()
        if not area.covers(center):
            return
        a = self.at
        width, normal, middle = self.width,self.normal,self.center
        base = terrain.height(center.x,center.y)
        grade = terrain.height(*a(middle,0,2.60)[::2])
        sill = grade+1.06
        wall = list(self.outline.exterior.coords)
        for start,end in zip(wall,wall[1:]):
            length,n,at = wall_frame(start,end)
            if length<1.27 or n[0]*normal[0]+n[2]*normal[2]>.93:
                street_glass(mesh,at,n,length,base,max(1,round(length/2.05)))
            else:
                face(mesh,at,0,length,base+.43,base+10.62,.029,n,(174,179,181),23)
                for i in range(1,round(length/2.88)):
                    u=length*i/round(length/2.88)
                    for y in (base+1.55,base+4.66,base+7.82):
                        face(mesh,at,u-.53,u+.53,y,y+1.31,.040,n,STEEL,1)
                        face(mesh,at,u-.43,u+.43,y+.09,y+1.24,.050,n,(59,77,91),8)
                        face(mesh,at,u-.044,u+.044,y+.09,y+1.24,.057,n,STEEL)
                    if i%2==0:
                        box_part(mesh,at,u+.77,u+1.34,base+4.5,base+4.91,.28,.036,(167,170,164),23)
            face(mesh,at,0,length,base-.92,base+.43,.036,n,PLINTH,23)
            box_part(mesh,at,0,length,base+10.53,base+10.84,.12,-.18,(143,151,154),1)
        for u,w in ((1.24,.19),(middle-2.27,.64),(middle+2.25,.67),(width-.26,.22)):
            box_part(mesh,a,u,u+w,base-1.05,base+4.04,.23,.015,(150,159,165),1)
        for lo,hi,name in ((.75,middle+.75,LIQUOR),(middle+.75,width-.20,NAME)):
            sign_panel(mesh,a((lo+hi)/2,base+4.04,.30),normal[::2],hi-lo,.63,row+name,rows,SLATE,.047)
        glass_door(mesh,a,normal,middle,sill,2.16,.295)
        sign_panel(mesh,a(middle-4.1,base+2.15,.087),normal[::2],4.08,1.26,row+CLUB,rows,SLATE,.029)
        sign_panel(mesh,a(width-.62,base+3.46,.22),normal[::2],.54,.20,row+ADDRESS,rows,SLATE,.018)
        awning(mesh,a,normal,middle+2.87,width-.15,base+3.70)
        for index in range(6):
            v = 2.98-index*.31
            top = grade+1.06*(index+1)/6
            box_part(mesh,a,middle-1.82,middle+1.82,grade-.28,top,v,v-.32,PLINTH,1)
            box_part(mesh,a,middle-1.82,middle+1.82,top-.032,top-.018,v+.014,v-.045,(143,145,143),1)
        box_part(mesh,a,middle-1.82,middle+1.82,grade-.28,sill,1.14,.11,PLINTH,1)
        start = middle+1.82
        def slope(u,h,v):
            end_grade = terrain.height(*a(start+6.4,0,1.1)[::2])
            return a(u,h+sill+(end_grade-sill)*(u-start)/6.4,v)
        box_part(mesh,slope,start,start+6.4,-.23,-.008,1.44,.14,(103,104,101),1)
        for v in (.23,1.38):
            for h in (.33,.88):
                box_part(mesh,slope,start,start+6.4,h,h+.033,v-.021,v+.021,STEEL,2)
            for i in range(6):
                u = start+i*1.25+.04
                box_part(mesh,slope,u-.024,u+.024,-.017,.91,v-.024,v+.024,STEEL,2)

    def bake_shops(self, mesh, area, terrain, row, rows):
        for shape,index in self.shops:
            center = shape.representative_point()
            if not area.covers(center):
                continue
            base = terrain.height(center.x,center.y)
            top = base+(3.17 if index==0 else 3.23)
            edges = list(shape.exterior.coords)
            road_edge = max(zip(edges,edges[1:]),key=lambda edge:wall_frame(*edge)[1][0]*self.normal[0]
                            +wall_frame(*edge)[1][2]*self.normal[2])
            for a,b in zip(edges,edges[1:]):
                width,normal,at = wall_frame(a,b)
                face(mesh,at,0,width,base-1.13,top,0,normal,(125,37,44) if index==0 else SLATE,23)
                face(mesh,at,0,width,top-.30,top+.035,.042,normal,(148,154,158),1)
                if (a,b)!=road_edge:
                    continue
                sign = FLOWERS if index==0 else PICKUP
                u = width*.57
                glazed_band(mesh,at,normal,width,base+.33,base+2.31,3,((33,56,68),(61,80,87)))
                sill = terrain.height(*at(u,0,.24)[::2])+.055
                glass_door(mesh,at,normal,u,sill,2.13,.061)
                sign_panel(mesh,at(u,base+2.82,.149),normal[::2],1.85 if index==0 else .89,
                           .36 if index==0 else .52,row+sign,rows,SLATE,.026)
                awning(mesh,at,normal,u-1.02,u+1.02,base+2.60)
            roof_faces(mesh,shape,Roof(shape,False,top),(104,109,112))

    def bake_street(self, mesh, area, terrain, row, rows):
        if not area.intersects(self.focus):
            return
        terrain_marking(mesh,self.paver_band.intersection(area),terrain,(150,129,111),.023)
        for well in self.tree_wells:
            terrain_marking(mesh,well.intersection(area),terrain,(109,94,77),.022)
        for bay,accessible in self.bays:
            terrain_marking(mesh,bay.boundary.buffer(.036).intersection(area),terrain,(195,187,172))
            if accessible:
                terrain_marking(mesh,bay.centroid.buffer(.45).intersection(area),terrain,(76,111,160))
        for x,z,heading,model,color,_ in self.cars:
            if area.covers(Point(x,z)):
                resident_car(mesh,ground_frame(x,z,heading,terrain),model,paint=color)
        for p,index in ((self.barrier,0),(self.parking_sign,1),(self.cafe,2)):
            if p is None or not area.covers(p):
                continue
            heading = self.cafe_heading if index==2 else self.heading
            at = frame(p.x,terrain.height(p.x,p.y),p.y,heading)
            if index==0:
                box_part(mesh,at,-.16,.16,-.16,.91,.16,-.16,(150,59,51),23)
                def raised(u,h,v):
                    return at(u+h*.18,h,v)
                box_part(mesh,raised,-.045,.045,.78,3.42,.032,-.032,(211,204,186),2)
                for h in (1.01,1.70,2.39,3.08):
                    box_part(mesh,raised,-.046,.046,h,h+.22,.034,-.034,RED,2)
            elif index==1:
                box_part(mesh,at,-.032,.032,-.12,2.63,-.032,.032,STEEL,2)
                sign_panel(mesh,at(0,2.43,.044),self.normal[::2],.52,.51,row+PARKING,rows,SLATE,.021)
            else:
                box_part(mesh,at,-1.51,1.51,-.24,2.74,1.16,-1.16,(174,178,171),23)
                box_part(mesh,at,-1.62,1.62,2.72,2.92,1.26,-1.26,SLATE,2)
                box_part(mesh,at,-1.10,1.10,.99,2.15,1.18,1.14,(56,77,82),8)
                box_part(mesh,at,-1.13,1.13,.93,1.02,1.32,1.12,SLATE,1)
                sign_panel(mesh,at(0,2.42,1.18),(math.sin(heading),-math.cos(heading)),
                           2.38,.40,row+COFFEE,rows,SLATE,.035)
        if self.gate is not None and area.covers(self.gate.centroid):
            fence(mesh,self.gate,terrain,1.96,filled=True)
        rng = Random(3363)
        for rail in self.fences:
            if not area.covers(rail.centroid):
                continue
            fence(mesh,rail,terrain,.94,filled=False)
            for i in range(1,math.floor(rail.length)):
                p = rail.interpolate(i+rng.uniform(-.17,.17))
                y = terrain.height(p.x,p.y)
                bake_crown(mesh,p.x,y+.55,p.y,rng.uniform(.68,1.05),rng.uniform(.43,.64),
                           rng.random(),(68,96+rng.randrange(22),55),7)
