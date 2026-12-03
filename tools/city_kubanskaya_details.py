"""Buildings and streetscape details along Kubanskaya and the lake access."""

import math
from collections import defaultdict
from random import Random

from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely.strtree import STRtree

from city_courtyard import ground_frame, planting
from city_facades import parts
from city_kubanskaya import station
from city_kubanskaya_courts import bake_fence
from city_public_realm import footprint, hedge
from city_scenes import box_part, frame
from city_streets import terrain_marking


# Roofs visible in the aerial view without corresponding OSM building ways.
OUTBUILDINGS = (
    (-47101, ((-710.2,-346.7),(-704.3,-349.8),(-699.3,-341.3),(-705.4,-337.9)), (171,159,131),(202,197,173),2.64),
    (-47102, ((-510.9,-481.0),(-503.1,-483.9),(-496.8,-467.0),(-503.5,-464.3)), (153,148,133),(164,158,138),2.83),
    (-47103, ((-562.1,-451.1),(-567.7,-448.1),(-560.2,-436.8),(-556.84,-438.88),
              (-557.68,-440.53),(-555.63,-441.56)), (168,111,85),(151,97,76),2.57),
    (-47104, ((-789.3,-254.5),(-787.2,-257.4),(-791.5,-260.6),(-792.85,-259.94),
              (-791.94,-258.2),(-793.36,-257.46)), (159,154,136),(113,120,112),2.42),
)
WORKSHOP_CANOPY = (-404.4,-506.4,-.23,9.3,3.54)

# Distinct fences seen on the residential stretch. Other houses use the same
# range of materials with dimensions constrained by the neighboring plots.
FENCE_BY_ADDRESS = {
    "2А":"blue-sheet", "2Б":"gray-sheet", "8":"masonry", "19":"brown-sheet",
    "21":"brown-sheet", "27":"blue-sheet", "29":"gray-sheet", "31":"blue-sheet",
    "32/2":"gray-sheet", "32/5":"brown-sheet", "43":"gray-sheet", "43/1":"brown-sheet",
}
PUBLIC_BUILDINGS = {158312882,158312856,158312867,158312868,158312884,
                    171905772,172879226,172879227,292163344,292163345,1483263320}

TREE_GROVES = (
    ((-850,-368),(-813,-343),(-788,-312),(-811,-308),(-841,-339)),
    ((-777,-383),(-732,-382),(-700,-356),(-732,-337),(-754,-349),(-778,-365)),
    ((-745,-317),(-707,-333),(-677,-334),(-671,-314),(-714,-291),(-751,-291)),
    ((-684,-392),(-619,-412),(-576,-430),(-563,-406),(-620,-374),(-658,-373)),
    ((-572,-474),(-517,-501),(-491,-482),(-501,-455),(-531,-437),(-560,-449)),
    ((-635,-543),(-584,-565),(-544,-554),(-566,-531),(-586,-499),(-627,-512)),
    ((-628,-644),(-604,-633),(-565,-608),(-555,-592),(-589,-593),(-618,-615)),
    ((-422,-587),(-402,-588),(-377,-573),(-388,-549),(-421,-557)),
    ((-365,-559),(-341,-549),(-300,-550),(-272,-565),(-281,-546),(-328,-539)),
)

# The first site is visible on the 32/5 panorama. The remaining small
# collection points serve the yards and the lake end without occupying lanes.
COLLECTION_POINTS = (
    (-426.2,-474.0,-.55,3,False),
    (-775.6,-279.4,1.03,2,True),
    (-616.7,-383.9,-.07,2,True),
    (-510.7,-565.3,.81,3,True),
    (-343.3,-557.9,-.22,2,True),
)

URNS = (
    (-783.5,-288.1),(-755.6,-290.3),(-714.4,-307.0),(-660.0,-351.0),(-600.6,-390.3),
    (-538.6,-431.4),(-474.5,-564.8),(-471.4,-580.1),(-471.2,-603.9),(-497.1,-623.4),
    (-558.9,-572.2),(-337.0,-570.9),(-290.6,-633.8),(-248.2,-503.4),
)


def street_outbuildings(buildings, city, reserved):
    blocked = STRtree([*(shape for _,_,shape in buildings),*reserved])
    added = []
    for identity,points,wall,roof,height in OUTBUILDINGS:
        shape = orient(Polygon(points))
        if not city.covers(shape) or len(blocked.query(shape,predicate="intersects")):
            continue
        def hex_color(rgb):
            return "#"+"".join(f"{channel:02x}" for channel in rgb)
        added.append((identity,{"building":"garage","building:colour":hex_color(wall),
                                "roof:colour":hex_color(roof),"height":str(height)},shape))
    return added


class KubanskayaDetails:
    def __init__(self, street, buildings, blocked, parking):
        self.street = street
        self.city = street.city.intersection(street.focus)
        self.blockers = [g for g in blocked if g.intersects(street.focus)]
        clipping = [g.intersection(street.focus) for g in [*self.blockers,*parking]
                    if g.intersects(street.focus)]
        self.clear = self.city.difference(unary_union(clipping).buffer(.26))
        self.fences, self.waste, self.urns, self.plants = [], [], [], []
        self.aprons, self.fixed = [], []
        self.trees = []
        self.plan_fences(buildings)
        self.plan_gate()
        self.plan_waste()
        self.canopy = self.plan_canopy()

    def place(self, shape):
        if not self.clear.covers(shape) or any(shape.intersects(other) for other in self.fixed):
            return False
        self.fixed.append(shape)
        return True

    def add_fence(self, style, a, b):
        line = LineString((a,b))
        adjacent = [shape for shape in self.fixed if shape.dwithin(line,.08)]
        clear = self.clear.difference(unary_union(adjacent).buffer(.08)) if adjacent else self.clear
        for piece in parts(line.intersection(clear),"LineString"):
            if piece.length < 1.16:
                continue
            bounds = piece.buffer(.25,cap_style="flat")
            self.fences.append((style,piece))
            self.fixed.append(bounds)

    def plan_fences(self, buildings):
        plots = defaultdict(list)
        sides = (self.street.axis,self.street.shore)
        for identity,tags,shape in buildings:
            if (tags.get("addr:street")!="Кубанская улица" or identity in PUBLIC_BUILDINGS or
                    not 16<shape.area<390 or tags["building"]=="apartments"):
                continue
            line = min(sides,key=shape.distance)
            setback = shape.distance(line)
            if not 5.85<setback<27.0:
                continue
            center = shape.representative_point()
            distance = line.project(center)
            x,z,h = station(line,distance)
            side = 1 if (center.x-x)*math.cos(h)+(center.y-z)*math.sin(h)>0 else -1
            along = [line.project(Point(coord)) for coord in shape.exterior.coords]
            half_span = max(3.9,min(9.8,(max(along)-min(along))/2+2.55))
            plots[(sides.index(line),side)].append((distance,identity,tags["addr:housenumber"],setback,half_span))

        for (index,side),row in plots.items():
            line = sides[index]
            row.sort()
            for i,(distance,identity,address,setback,half_span) in enumerate(row):
                if distance<5.5 or distance>line.length-6:
                    continue
                left,right = max(1.0,distance-half_span),min(line.length-1.0,distance+half_span)
                if i:
                    left = max(left,(row[i-1][0]+distance)/2+.24)
                if i+1<len(row):
                    right = min(right,(row[i+1][0]+distance)/2-.24)
                offset = side*max(5.65,min(11.15,setback-.52))
                style = FENCE_BY_ADDRESS.get(address,("brown-sheet","gray-sheet","masonry","blue-sheet")[identity%4])
                gap = 1.43 if right-left>9 else .97
                for start,end in ((left,distance-gap),(distance+gap,right)):
                    if end-start>1.3:
                        self.add_fence(style,station(line,start,offset)[:2],station(line,end,offset)[:2])
                for end,extent in ((left,distance-gap-left),(right,right-distance-gap)):
                    if extent>2.65 and setback>8.5:
                        self.add_fence(style,station(line,end,offset)[:2],station(line,end,offset+side*2.15)[:2])

    def plan_gate(self):
        # OSM node 1332507601 is the lake end gate. Leave the vehicle access open.
        line = self.street.axis
        d = line.project(Point(-803.67,-273.54))
        x,z,heading = station(line,d)
        at = frame(x,0,z,heading)
        for side in (-1,1):
            self.add_fence("teal",at(side*5.53,0,0)[::2],at(side*7.56,0,0)[::2])

    def plan_waste(self):
        for x,z,heading,count,screen in COLLECTION_POINTS:
            at = frame(x,0,z,heading)
            for u,v in ((0,0),(.9,0),(-.9,0),(0,1.17),(0,-1.17),(1.2,-1.4),(-1.2,1.4),(0,-2.36)):
                a,_,b = at(u,0,v)
                pad = footprint(a,b,heading,count*.79+.21,.99)
                if self.place(pad):
                    self.waste.append((a,b,heading,count,screen,pad))
                    self.aprons.append(pad.buffer(.15,quad_segs=2).intersection(self.clear))
                    break
        for x,z in URNS:
            at = frame(x,0,z,.23)
            for u,v in ((0,0),(.77,0),(-.77,0),(0,.81),(0,-.81)):
                a,_,b = at(u,0,v)
                body = footprint(a,b,.23,.25,.27)
                if self.place(body):
                    self.urns.append((a,b,body))
                    break

    def plan_canopy(self):
        shape = footprint(*WORKSHOP_CANOPY)
        if self.place(shape):
            self.aprons.append(shape)
            return (WORKSHOP_CANOPY,shape)
        return None

    def vegetation(self, trees):
        rng = Random(51971)
        terrain_fixtures = STRtree([*self.blockers,*self.fixed])
        positions = [Point(site[:2]) for site in trees if self.street.focus.covers(Point(site[:2]))]
        for distance in (460,489,523,548,577,596,626,647,678,691,719):
            for offset in (-6.5,6.65,-7.8,7.8):
                x,z,_ = station(self.street.axis,distance+rng.uniform(-1.3,1.3),offset)
                p = Point(x,z)
                if (self.clear.covers(p) and not len(terrain_fixtures.query(p,predicate="dwithin",distance=.64)) and
                        all(p.distance(other)>4.4 for other in positions)):
                    variant = 5 if distance in (577,596,626,647) else rng.choice((0,1,2,3))
                    trees.append((x,z,rng.uniform(6.6,9.3),variant))
                    self.trees.append(p)
                    positions.append(p)
                    break
        for coords in TREE_GROVES:
            grove = Polygon(coords)
            min_x,min_z,max_x,max_z = grove.bounds
            for x in range(math.floor(min_x),math.ceil(max_x),6):
                for z in range(math.floor(min_z),math.ceil(max_z),6):
                    if rng.random()<.30:
                        continue
                    point = Point(x+rng.uniform(-1.70,1.7),z+rng.uniform(-1.70,1.70))
                    if (not grove.covers(point) or not self.clear.covers(point) or
                            len(terrain_fixtures.query(point,predicate="dwithin",distance=.88)) or
                            any(point.distance(other)<4.4 for other in positions)):
                        continue
                    positions.append(point)
                    scale = rng.uniform(4.3,8.85)
                    trees.append((point.x,point.y,scale,rng.choices(range(5),weights=(4,4,3,2,1))[0]))
                    self.trees.append(point)
        occupied = STRtree([p.buffer(.49) for p in positions])
        for index,(_,line) in enumerate(tuple(self.fences)):
            if line.length<2.8 or index%3==1:
                continue
            a,b = line.coords[0],line.coords[-1]
            angle = math.atan2(b[1]-a[1],b[0]-a[0])
            p = line.interpolate(.55,normalized=True)
            at = frame(p.x,0,p.y,angle)
            for side in (-1,1):
                x,_,z = at(0,0,side*1.17)
                bed = footprint(x,z,angle,1.28,.49)
                if not len(occupied.query(bed,predicate="intersects")) and self.place(bed):
                    self.plants.append((x,z,angle,index,bed))
                    break

    def obstacles(self):
        posts = []
        if self.canopy:
            (x,z,heading,w,d),_ = self.canopy
            at = frame(x,0,z,heading)
            posts = [Point(at(u,0,v)[::2]).buffer(.18) for u in (-w+.25,0,w-.25) for v in (-d+.22,d-.22)]
        return [*(piece.buffer(.20,cap_style="flat") for _,piece in self.fences),
                *(item[-1] for group in (self.waste,self.urns,self.plants) for item in group),*posts]

    def bake(self, mesh, area, terrain):
        if not area.intersects(self.city):
            return
        for style,line in self.fences:
            for part in parts(line.intersection(area),"LineString"):
                bake_fence(mesh,part,terrain,style)
        for index,(x,z,heading,count,screen,pad) in enumerate(self.waste):
            if not area.covers(Point(x,z)):
                continue
            terrain_marking(mesh,pad.buffer(.095,quad_segs=2),terrain,(139,137,123),.038)
            at = ground_frame(x,z,heading,terrain)
            for i in range(count):
                center = (i-(count-1)/2)*1.47
                color = ((62,106,72),(76,117,78),(42,92,87),(73,106,120))[(i+index)%4]
                dumpster(mesh,at,center,color,i%2)
            if screen:
                edge = count*.75+.10
                box_part(mesh,at,-edge,edge,.10,1.68,-.80,-.92,(111,115,106),1)
                for u in (-edge,0,edge):
                    box_part(mesh,at,u-.049,u+.049,-.08,1.78,-.77,-.94,(72,81,75),2)
        for x,z,_ in self.urns:
            if area.covers(Point(x,z)):
                litter_bin(mesh,ground_frame(x,z,.23,terrain))
        for x,z,heading,variant,bed in self.plants:
            if area.covers(Point(x,z)):
                soil = bed.buffer(.13,quad_segs=3)
                terrain_marking(mesh,soil,terrain,(105,86,60),.023)
                model = hedge if variant%3 else planting
                model(mesh,ground_frame(x,z,heading,terrain),variant)
        if self.canopy:
            (x,z,heading,w,d),_ = self.canopy
            if area.covers(Point(x,z)):
                at = ground_frame(x,z,heading,terrain)
                for u in (-w+.25,0,w-.25):
                    for v in (-d+.22,d-.22):
                        box_part(mesh,at,u-.085,u+.085,-.33,2.78,v+.082,v-.082,(116,123,110),2)
                box_part(mesh,at,-w,w,2.69,2.83,d,-d,(204,193,148),1)
                for i in range(math.ceil(w*2/.69)):
                    u = min(w-.035,-w+.025+i*.69)
                    box_part(mesh,at,u-.019,u+.019,2.817,2.861,d,-d,(172,164,129),1)


def dumpster(mesh, at, center, body, open_lid):
    rubber,steel = (43,46,43),(91,100,95)
    base = tuple(round(v*.73) for v in body)
    box_part(mesh,at,center-.59,center+.59,.15,1.01,.54,-.54,body,2)
    box_part(mesh,at,center-.633,center+.633,.90,1.02,.58,-.58,base,2)
    for u in (-.43,-.23,.23,.43):
        box_part(mesh,at,center+u-.026,center+u+.026,.31,.89,.561,.534,base,2)
    for u in (-.46,.46):
        for v in (-.38,.38):
            box_part(mesh,at,center+u-.074,center+u+.074,.013,.21,v+.079,v-.079,rubber,1)
    lid = tuple(min(255,round(v*1.27)) for v in body)
    if open_lid:
        def tilted(u,y,v):
            return at(u,y+(v+.58)*.28,v)
        box_part(mesh,at,center-.545,center+.545,1.019,1.03,.47,-.50,rubber)
        box_part(mesh,tilted,center-.614,center+.614,1.03,1.086,.558,-.566,lid,2)
    else:
        box_part(mesh,at,center-.624,center+.624,1.014,1.09,.575,-.575,lid,2)
    box_part(mesh,at,center-.20,center+.20,1.086+.28*open_lid,1.125+.28*open_lid,.54,.477,steel,2)
    box_part(mesh,at,center-.14,center+.16,.625,.738,.568,.551,(192,188,153),1)


def litter_bin(mesh, at):
    steel,wood = (64,76,71),(135,113,85)
    box_part(mesh,at,-.23,.23,.12,.76,.21,-.21,steel,2)
    box_part(mesh,at,-.19,.19,.018,.14,.17,-.17,(114,111,93),1)
    for i in range(5):
        u = (i-2)*.076
        box_part(mesh,at,u-.025,u+.025,.20,.63,.219,.205,wood,1)
    box_part(mesh,at,-.25,.25,.73,.77,.24,-.24,steel,2)
    box_part(mesh,at,-.172,.172,.770,.777,.171,-.171,(34,42,38),1)
