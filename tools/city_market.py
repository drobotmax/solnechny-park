"""The covered produce market and its approaches on Stasova."""

from dataclasses import replace
import math
from random import Random

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

from city_facades import SHOP, Roof, parts, roof_faces, wall_frame
from city_public_realm import footprint, parked_car
from city_scenes import box_part, frame
from city_streets import bake_crown, sign_panel, terrain_marking


HALL = 231622551
START = [-957.5,-1332.72,-.55]
HALL_ORIGIN = (-972.45,-1356.15)
ANGLE = .18
MARKET_SIGN = dict(name="ВОСТОЧНЫЙ РЫНОК",crossStreet="",kind="shop")
PARKING = Polygon(((-1069.8,-1346.0),(-1034.2,-1341.4),(-1027.3,-1335.5),(-1028.6,-1303.8),
                   (-1016.4,-1301.3),(-1016.4,-1273.4),(-1025.0,-1272.5),(-1037.1,-1281.3),
                   (-1040.9,-1301.8),(-1040.4,-1324.7),(-1056.7,-1325.3),(-1063.8,-1321.9)))
STALL_COLORS = ((61,115,133),(38,97,145),(76,125,120),(171,150,106),(72,112,151))
PRODUCE = ((198,74,43),(229,145,35),(188,172,46),(85,128,56),(145,68,76),(190,162,100))
STEEL = (52,90,120)
STREET_SHOPS = (231701175,231701186)
MARKET_BUILDINGS = {
    231622550: (5.45,(174,161,137),(204,194,163)),
    231701167: (3.74,(169,157,137),(143,153,149)),
    231701171: (3.36,(174,178,168),(175,187,190)),
    231701175: (3.02,(192,185,158),(178,190,183)),
    231701186: (3.12,(185,178,160),(199,201,187)),
}


def market_style(identity, style):
    if identity not in MARKET_BUILDINGS:
        return style
    height,wall,roof = MARKET_BUILDINGS[identity]
    return replace(style,material=SHOP,height=height,floors=1,wall=wall,roof=roof,
                   pitched=False,bare=identity in STREET_SHOPS)


def roadside_wall(shape):
    ring = list(shape.exterior.coords)
    a,b = max(zip(ring,ring[1:]),key=lambda edge:(edge[0][0]+edge[1][0])/2 if math.dist(*edge)>20 else -math.inf)
    return wall_frame(a,b)


def stall(mesh, x,z,terrain,heading,wide,index):
    at = frame(x,terrain.height(x,z),z,heading)
    for u in (-.39,.39):
        for v in (-wide+.15,wide-.15):
            box_part(mesh,at,u-.045,u+.045,-.06,.9,v-.044,v+.044,STEEL,1)
    color = STALL_COLORS[index%len(STALL_COLORS)]
    box_part(mesh,at,-.52,.52,.79,.92,-wide,wide,(179,163,126),1)
    box_part(mesh,at,-.53,-.42,.19,.81,-wide,wide,color)
    rng = Random(index+399)
    for i in range(math.floor(wide*3.2)):
        v = (i+.5)*.59-wide+.02
        tint = PRODUCE[(index+i//2)%len(PRODUCE)]
        u = rng.uniform(-.12,.12)
        box_part(mesh,at,u-.32,u+.32,.92,1.02,v-.258,v+.258,(142,111,75),1)
        for p,q in ((-.17,-.13),(.15,-.14),(-.13,.124),(.16,.122),(.01,.0)):
            px,py,pz = at(u+p,1.04+rng.uniform(-.02,.04),v+q)
            bake_crown(mesh,px,py,pz,rng.uniform(.115,.159),.112,rng.random(),tint,5)
        if i%2==0:
            box_part(mesh,at,-.31,-.27,1.0,1.16,v-.088,v+.088,(224,209,154))


def brace(mesh, at, a, b, depth):
    ux,uy = b[0]-a[0],b[1]-a[1]
    span = math.hypot(ux,uy)
    nx,ny = .04*uy/span,-.04*ux/span
    face = [at(u+n*nx,h+n*ny,depth) for (u,h),n in ((a,-1),(b,-1),(b,1),(a,1))]
    normal = (math.sin(ANGLE),0,-math.cos(ANGLE))
    mesh.quad(face,normal,(124,130,130),1)
    mesh.quad(face[::-1],tuple(-n for n in normal),(124,130,130),1)


class EastMarket:
    def __init__(self, buildings, city, roads, rails):
        self.hall = next(shape for identity,_,shape in buildings if identity==HALL)
        self.axis = frame(HALL_ORIGIN[0],0,HALL_ORIGIN[1],ANGLE)
        self.posts, self.stalls = [], []
        sizes = Random(7741)
        inner = self.hall.buffer(-.87)
        for u in (-15.0,-7.8,7.8,15.0):
            for v in (-16,-8,0,8,16):
                x,_,z = self.axis(u,0,v)
                point = Point(x,z)
                if inner.covers(point):
                    self.posts.append((x,z,point.buffer(.15)))
            for v in (-13,-7,-1,5,11,17):
                x,_,z = self.axis(u,0,v)
                width = sizes.uniform(1.48,2.15)
                bounds = footprint(x,z,ANGLE,.55,width+.06)
                if inner.covers(bounds):
                    self.stalls.append((x,z,width,bounds))
        gap = LineString(((-1030.2,-1338.0),(-1007.6,-1335.9),(-973,-1332.1),
                          (-955.8,-1331.1),(-950.7,-1329.6),(-944.3,-1328.2)))
        paved = [*roads,*rails,*(shape for identity,_,shape in buildings if identity!=HALL)]
        passages = [gap.buffer(1.95,cap_style="flat")]
        for identity,_,shape in buildings:
            if identity in STREET_SHOPS:
                length,_,wall = roadside_wall(shape)
                path = LineString((wall(0,0,1.58)[::2],wall(length,0,1.58)[::2]))
                passages.append(path.buffer(1.48,cap_style="flat"))
        self.walks = [self.hall]
        for passage in passages:
            clipped = passage.intersection(city)
            self.walks.append(clipped.difference(unary_union([shape for shape in paved if shape.intersects(clipped)])))
        self.parking = PARKING.intersection(city)
        avoid = STRtree(paved)
        self.bays, self.cars = [], []
        for x in (-1053.3,-1046.7):
            for i,z in enumerate(range(-1341,-1327,3)):
                bay = footprint(x,z,math.pi/2,1.24,2.4)
                if self.parking.covers(bay) and not len(avoid.query(bay,predicate="intersects")):
                    self.bays.append(bay)
                    if i%3!=1:
                        self.cars.append((x,z,footprint(x,z,math.pi/2,.87,2.16)))

    def obstacles(self):
        return [bounds for *_,bounds in (*self.posts,*self.stalls,*self.cars)]

    def traffic(self):
        return {"roads":[],"walks":[[list(self.axis(u,0,v)[::2]) for v in (-15,0,16)] for u in (-2.4,2.8)]}

    def bake(self, mesh, area, terrain, sign_row, rows):
        x,z = HALL_ORIGIN
        center = terrain.height(x,z)
        clipped = self.hall.intersection(area)
        if not clipped.is_empty:
            roof = Roof(self.hall,True,center+4.18)
            roof.rise = 1.18
            for piece in parts(clipped,"Polygon"):
                roof_faces(mesh,piece,roof,(116,138,150),(188,187,172))
            at = frame(x,center,z,ANGLE)
            for v in (-15,-7,1,9,16):
                box_part(mesh,at,-15.8,15.8,3.55,3.66,v-.072,v+.072,STEEL,1)
                for u in (-8.4,0,8.4):
                    box_part(mesh,at,u-.63,u+.63,3.44,3.53,v-.18,v+.18,(218,211,172),2)
                for u in (-15,-9,-3,3,9):
                    brace(mesh,at,(u,3.65),(u+3,4.2+(1-abs(u+3)/15)*.85),v)
                    brace(mesh,at,(u+3,4.2+(1-abs(u+3)/15)*.85),(u+6,3.65),v)
            entrance = (-973.1,-1335.3)
            if area.covers(Point(entrance)):
                y = terrain.height(*entrance)
                at = frame(entrance[0],y,entrance[1],ANGLE)
                box_part(mesh,at,-12.1,12.1,3.47,3.77,-.44,.14,STEEL,1)
                sign_panel(mesh,(entrance[0],y+3.46,entrance[1]+.55),(-math.sin(ANGLE),math.cos(ANGLE)),
                           12.2,1.15,sign_row,rows,STEEL)
        for x,z,_ in self.posts:
            if area.covers(Point(x,z)):
                y = terrain.height(x,z)
                at = frame(x,y,z,ANGLE)
                box_part(mesh,at,-.094,.094,-.12,center+4.28-y,-.094,.094,STEEL,1)
                box_part(mesh,at,-.13,.13,-.09,.27,-.13,.13,(111,117,112))
        for i,(x,z,width,_) in enumerate(self.stalls):
            if area.covers(Point(x,z)):
                stall(mesh,x,z,terrain,ANGLE+math.pi*(i%2),width,i)
        for bay in self.bays:
            line = bay.boundary.buffer(.039).intersection(area)
            if not line.is_empty:
                terrain_marking(mesh,line,terrain,(198,195,173))
        for i,(x,z,_) in enumerate(self.cars):
            if area.covers(Point(x,z)):
                parked_car(mesh,x,z,terrain,i+1)


def market_front(mesh, identity, shape, area, terrain, row, rows):
    if identity not in STREET_SHOPS:
        return
    length,normal,wall = roadside_wall(shape)
    bays = round(length/4.55)
    for i in range(bays):
        x,_,z = wall((i+.5)*length/bays,0,.12)
        if not area.covers(Point(x,z)):
            continue
        y = terrain.height(x,z)
        at = frame(x,y,z,math.atan2(normal[2],normal[0])+math.pi/2)
        colors = ((55,95,122),(104,113,102),(115,131,138),(88,114,94))
        trim = colors[i%len(colors)]
        box_part(mesh,at,-2.16,2.16,2.4,2.63,-.03,.96,trim,1)
        box_part(mesh,at,-1.95,1.95,.10,2.35,-.10,.012,trim,1)
        if i%4==1:
            box_part(mesh,at,-1.81,1.81,.16,2.23,.019,.042,(151,152,138),1)
            for h in range(3,34,2):
                box_part(mesh,at,-1.79,1.79,h/16,h/16+.021,.042,.053,(113,124,122),1)
        else:
            for u in (-1.39,-.44,.51):
                box_part(mesh,at,u-.43,u+.43,.78,2.19,.015,.038,(72,111,115),3)
            box_part(mesh,at,.99,1.83,.14,2.20,.015,.041,(65,98,106),3)
            box_part(mesh,at,1.61,1.68,1.05,1.31,.04,.109,(171,170,157),2)
        if identity==231701186 and i==4:
            sign_panel(mesh,(x,y+2.88,z),(normal[0],normal[2]),9.6,.80,row,rows,STEEL)
