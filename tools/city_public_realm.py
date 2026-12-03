"""Terrain-seated street furniture and small public spaces in the featured districts."""

import json
import math
from pathlib import Path
from random import Random

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

from city_facades import parts, wall_frame
from city_frontages import face, lathe
from city_scenes import box_part, frame
from city_streets import bake_crown, joined_rings, ring, terrain_marking


# Furniture positions are laid out on the model. The parking outlines are mapped.
FURNITURE = (
    ("bed",-1710.1,-1227.4,-.27), ("bed",-1725.4,-1232.4,-.27),
    ("hedge",-1710.8,-1225.2,-.28), ("hedge",-1715.5,-1226.6,-.28),
    ("hedge",-1720.8,-1228.1,-.28), ("hedge",-1728.6,-1230.3,-.28),
    ("hedge",-1741.5,-1239.0,-.28), ("hedge",-1752.7,-1240.6,-.28),
    ("signal",-1697.1,-1219.3,.29), ("signal",-1703.4,-1259.0,3.43),
    ("bin",-1723.4,-1224.2,-.27), ("rack",-1732.6,-1200.4,-.27),
    ("bench",-1731.7,-1235.3,-.27), ("bed",-1748.3,-1300.7,-.28),
    ("bench",-1773.0,-1305.7,-.28), ("rack",-1801.9,-1320.7,-.29),
    ("bed",-1810.2,-1323.2,-.29), ("flag",-1814.8,-1321.5,-.29),
    ("bed",-1845.9,-1330.3,-.29), ("flag",-1840.0,-1329.3,-.29),
    ("bed",-1678.8,-1264.8,-.25), ("rack",-1695.9,-1280.8,-.24),
    ("bench",-1705.5,-1207.8,1.22), ("bin",-1722.0,-1182.2,1.86),
    ("signal",-897.2,-1745.9,.39), ("signal",-888.7,-1779.8,3.54),
    ("bed",-895.9,-1786.0,.38), ("bed",-902.3,-1798.9,1.58),
    ("bench",-912.9,-1796.3,-.38), ("bin",-917.2,-1802.0,-.38),
    ("bed",-934.7,-1802.5,-.39), ("bench",-945.7,-1816.8,-.40),
    ("gatov",-905.9,-1811.7,.07), ("bed",-903.0,-1814.3,1.57),
    ("bench",-908.8,-1832.7,1.56), ("bed",-901.2,-1836.8,1.58),
    ("play",-955.1,-1833.3,.02), ("bin",-941.5,-1840.4,1.56),
    ("play",-969.5,-1845.7,-.04), ("bed",-903.7,-1866.9,1.57),
    ("bench",-911.2,-1871.8,1.57), ("bin",-877.9,-1874.4,1.57),
    ("bed",-878.4,-1894.4,1.57), ("rack",-878.8,-1945.1,1.57),
    ("bench",-836.7,-1885.3,1.57), ("bed",-832.0,-1914.7,1.57),
    ("bed",-820.6,-1941.8,1.57), ("bin",-832.7,-1931.7,1.57),
    # Planting between the walkways and the apartment entrances.
    ("bed",-1005.3,-1709.2,.42), ("bench",-1001.8,-1703.2,.42),
    ("hedge",-1007.2,-1693.9,.42), ("hedge",-1008.4,-1690.8,.42),
    ("bed",-1014.3,-1676.4,.42), ("hedge",-1023.7,-1652.3,.42),
    ("bed",-951.4,-1691.0,.43), ("hedge",-958.3,-1674.5,.43),
    ("bench",-958.9,-1669.5,.43), ("bed",-966.5,-1653.2,.43),
    ("hedge",-981.8,-1626.7,.43), ("hedge",-935.8,-1691.0,.43),
    ("bed",-953.7,-1645.0,.43), ("bed",-961.0,-1769.3,1.96),
    ("hedge",-939.6,-1758.4,1.96), ("bench",-914.5,-1749.8,1.96),
)
FOOTPRINTS = {"bed":(2.6,.69),"hedge":(1.33,.33),"bench":(1.05,.48),"rack":(1.41,.63),"signal":(.31,.31),
              "bin":(.35,.34),"flag":(.28,.28),"gatov":(1.08,.88),"play":(3.1,2.25)}

# Between two entrances on the west side of Selezneva 130 (OSM way 237621526).
BEETLE_SITE = (-986.74, -1700.54, .4191)
BEETLE_START = [-990.00, -1705.27, 2.30]


def footprint(x,z,heading,half_width,half_depth):
    at=frame(x,0,z,heading)
    return Polygon([at(u,0,v)[::2] for u,v in ((-half_width,-half_depth),(half_width,-half_depth),
                                               (half_width,half_depth),(-half_width,half_depth))])


def beetle_parking():
    x,z,heading=BEETLE_SITE
    x,_,z=frame(x,0,z,heading)(-1.10,0,0)
    return footprint(x,z,heading,2.45,2.67).buffer(-.28).buffer(.28)


def mapped_parking():
    data=json.loads(Path(__file__).with_name("data").joinpath("krasnodar-parking.json").read_text())
    return [Polygon(item["outline"]) for item in data]


def curb_sections(roads, paved_paths, crossings, district):
    pavement = unary_union([road.intersection(district) for road in roads if road.intersects(district)])
    cutouts = [p.intersection(district) for p in paved_paths if p.intersects(district)]
    cutouts.extend(axis.buffer(width/2+.24) for axis,width in crossings if axis.intersects(district))
    cuts = unary_union(cutouts).buffer(.24)
    for poly in parts(pavement,"Polygon"):
        for boundary in [poly.exterior,*poly.interiors]:
            line=LineString(boundary.coords).difference(district.boundary.buffer(.35)).difference(cuts)
            for segment in parts(line,"LineString"):
                if segment.length>.67:
                    yield segment


def bake_curb(mesh, line, terrain, roads):
    for a,b in zip(line.coords,list(line.coords)[1:]):
        if math.dist(a,b)<.16:
            continue
        length,n,at=wall_frame(a,b)
        x,_,z=at(length/2,0,.13)
        side=1 if not len(roads.query(Point(x,z),predicate="intersects")) else -1
        normal=tuple(-side*v for v in n)
        breaks={0.,1.}
        for out in (0,.145*side):
            for t,_ in terrain.profile(at(0,0,out)[::2],at(length,0,out)[::2]):
                breaks.add(t)
        breaks=sorted(breaks)
        for t0,t1 in zip(breaks,breaks[1:]):
            lo,hi=t0*length,t1*length

            def at_ground(s,d,h):
                x,_,z=at(s,0,d)
                return (x,terrain.height(x,z)+h,z)

            left,right=at_ground(lo,0,.075),at_ground(hi,0,.075)
            edge=(right,left,at_ground(lo,.145*side,.066),at_ground(hi,.145*side,.066))
            front=(at_ground(lo,0,-.021),at_ground(hi,0,-.021),right,left)
            mesh.quad(edge[::-1] if side>0 else edge,(0,1,0),(166,164,151),79)
            mesh.quad(front if side>0 else front[::-1],normal,(122,119,107),79)


def planter(mesh, at, variant):
    stone=(148,140,126) if variant%2 else (168,158,140)
    soil=(92,75,54)
    box_part(mesh,at,-2.59,2.59,-.18,.16,.68,-.68,stone,14)
    box_part(mesh,at,-2.48,2.48,.16,.18,.56,-.56,soil)
    petals=((181,72,61),(213,166,63),(157,110,169),(221,203,177))
    for i in range(10):
        u=-2.25+i*.49
        v=math.sin(i*1.77+variant)*.27
        x,y,z=at(u,.30,v)
        leaf=(86+i%3*13,120+i%2*10,66+i%2*12)
        bake_crown(mesh,x,y,z,.29,.26,i*.61,leaf,5)
        for j in range(3):
            ux,y,zz=at(u+.13*math.cos(j*2.7),.54+.07*(i%3),v+.12*math.sin(j*2.7))
            bake_crown(mesh,ux,y,zz,.101,.078,j*.7,petals[(variant+i//3)%4],5)


def bench(mesh, at, variant):
    steel=(54,66,61)
    wood=(149,107,69) if variant%2 else (112,82,57)
    for u in (-.81,.81):
        box_part(mesh,at,u-.055,u+.055,-.15,.84,.30,-.26,steel)
        box_part(mesh,at,u-.13,u+.13,.59,.65,.29,-.16,steel)
    for i in range(4):
        depth=-.12+i*.13
        box_part(mesh,at,-1.02,1.02,.43,.49,depth+.104,depth,wood,1)
    for i in range(3):
        box_part(mesh,at,-1.02,1.02,.58+i*.09,.645+i*.09,-.145,-.212,wood,1)


def hedge(mesh, at, variant):
    rng=Random(16913+variant)
    for i in range(6):
        u=(i-2.5)*.37+rng.uniform(-.10,.10)
        v=rng.uniform(-.12,.13)
        radius=rng.uniform(.29,.47)
        h=rng.uniform(.25,.55)
        x,y,z=at(u,h,v)
        tone=rng.uniform(.83,1.15)
        leaf=tuple(round(c*tone) for c in (84,119,63))
        bake_crown(mesh,x,y,z,radius,h*.92,rng.uniform(0,math.tau),leaf,7)
        x,y,z=at(u+rng.uniform(-.18,.18),h*.67,v+.15)
        bake_crown(mesh,x,y,z,radius*.76,h*.65,rng.uniform(0,math.tau),leaf,6)


def bike_rack(mesh, at):
    steel=(84,100,103)
    for u in (-1.10,0,1.10):
        for v in (-.40,.40):
            box_part(mesh,at,u-.035,u+.035,-.08,.68,v+.035,v-.035,steel,2)
        box_part(mesh,at,u-.035,u+.035,.63,.70,.435,-.435,steel,2)
    for u,color in ((-1.11,(72,138,150)),(.06,(175,123,62))):
        for v in (-.42,.43):
            wheel=[at(u,.345+.295*math.sin(i*math.tau/10),v+.295*math.cos(i*math.tau/10)) for i in range(10)]
            for j in range(10):
                a,b=wheel[j],wheel[(j+1)%10]
                mesh.quad([a,b,(b[0],b[1]-.041,b[2]),(a[0],a[1]-.041,a[2])],(1,0,0),(52,59,57),1)
        for lo,hi in ((.41,.45),(.61,.65)):
            box_part(mesh,at,u-.033,u+.033,lo,hi,.34,-.34,color,2)
        box_part(mesh,at,u-.12,u+.12,.73,.77,.31,.23,(63,64,61),1)


def signal(mesh, at, heading):
    pole,hood=(102,112,110),(54,62,60)
    box_part(mesh,at,-.065,.065,-.2,4.35,.065,-.065,pole,2)
    box_part(mesh,at,-.16,.16,3.28,4.12,.16,-.10,hood)
    normal=(math.sin(heading),0,-math.cos(heading))
    for i,color in enumerate(((84,46,43),(83,71,38),(77,152,99))):
        y=3.45+i*.242
        box_part(mesh,at,-.125,.125,y+.10,y+.142,.235,.14,hood)
        face(mesh,at,-.083,.083,y-.064,y+.082,.167,normal,color)
    box_part(mesh,at,.08,.23,1.15,1.38,.13,-.11,(159,127,61),1)


def playground(mesh, at, alternate):
    blue,timber,red,yellow=(67,111,163),(148,97,57),(169,81,56),(201,153,67)
    box_part(mesh,at,-3.1,3.1,-.28,.04,2.24,-2.24,(132,102,79),1)
    if alternate:
        for u in (-2.52,2.52):
            for v in (-.95,.95):
                box_part(mesh,at,u-.083,u+.083,-.03,2.48,v+.083,v-.083,blue,1)
        box_part(mesh,at,-2.64,2.64,2.43,2.57,.14,-.14,blue,1)
        for u in (-1.33,1.33):
            for s in (-.23,.23):
                box_part(mesh,at,u+s-.017,u+s+.017,.52,2.46,.026,-.026,(113,118,113),2)
            box_part(mesh,at,u-.27,u+.27,.46,.54,.19,-.19,red,1)
        return
    u=-1.05
    for s in (-.60,.60):
        for v in (-.64,.64):
            box_part(mesh,at,u+s-.081,u+s+.081,-.06,2.64,v+.08,v-.08,timber,1)
    box_part(mesh,at,u-.69,u+.69,1.38,1.54,.70,-.70,blue)
    box_part(mesh,at,u-.82,u+.82,2.65,2.80,.84,-.84,yellow)
    for step in range(5):
        x,y=u-2.0+step*.29,step*.285+.15
        box_part(mesh,at,x-.13,x+.13,y-.062,y,.43,-.43,blue)
    for d in (-.39,.39):
        mesh.quad([at(u+.64,1.49,d),at(u+3.46,.09,d),at(u+3.46,.26,d),at(u+.64,1.68,d)],
                  (0,0,1),yellow,1)
    mesh.quad([at(u+.64,1.49,-.39),at(u+.64,1.49,.39),at(u+3.46,.09,.39),at(u+3.46,.09,-.39)],
              (.42,.90,0),red,1)


def gatov(mesh, at):
    bronze,stone=(107,102,84),(143,94,83)
    box_part(mesh,at,-1.05,1.05,-.13,.14,.83,-.83,stone,14)
    for u in (-.73,-.26):
        box_part(mesh,at,u-.024,u+.024,.15,.87,.34,-.24,bronze,2)
    box_part(mesh,at,-.78,-.20,.60,.66,.33,-.25,bronze,2)
    box_part(mesh,at,-.75,-.24,.65,.99,-.183,-.25,bronze,2)
    for u,h in ((.22,1.11),(.49,1.02)):
        x,y,z=at(u,.20,.045)
        lathe(mesh,x,y,z,((0,.091),(.48,.105),(h,.13)),bronze,2,sides=7)
    x,y,z=at(.36,1.09,.025)
    lathe(mesh,x,y,z,((0,.26),(.30,.25),(.66,.34),(.78,.28),(.86,.14)),bronze,2,sides=9)
    x,y,z=at(.36,1.9,.035)
    lathe(mesh,x,y,z,((0,.089),(.14,.155),(.35,.16),(.44,.108),(.48,.025)),bronze,2,sides=10)
    for u,lo in ((.048,1.04),(.663,1.39)):
        x,y,z=at(u,lo,.04)
        lathe(mesh,x,y,z,((0,.075),(.46,.101),(1.72-lo,.11)),bronze,2,sides=7)


def street_tree(mesh, site, terrain):
    x,z,h,form=site
    y=terrain.height(x,z)
    phase=x*.173+z*.121
    # Distinct silhouettes: spreading crown, linden, narrow poplar and conifer.
    radius=h*(.26,.23,.145,.29,.19)[form]
    palette=((86,119,62),(111,138,73),(75,111,68),(131,149,82),(65,99,68))[form]
    stem=h*(.021 if form!=0 else .025)
    a=ring(x,y-.13,z,stem,phase,6)
    b=ring(x+.14,y+h*.63,z-.13,stem*.44,phase,6)
    joined_rings(mesh,a,b,phase,(103,83,60),1)
    top=(.72,.72,.69,.65,.79)[form]
    bake_crown(mesh,x+.14,y+h*top,z-.14,radius*.79,h*(.23 if form!=2 else .32),phase,palette,8)
    for i in range(4):
        theta=phase+i*math.tau/4
        r=radius*(.21 if form in (2,4) else .56)
        xx,zz=x+math.cos(theta)*r,z+math.sin(theta)*r
        center=(.58+.048*i) if form not in (2,4) else (.43+.11*i)
        cin=tuple(round(c*(.85+i*.061)) for c in palette)
        bake_crown(mesh,xx,y+h*center,zz,radius*(.47+.10*(i%2)),h*(.15 if form!=2 else .145),theta,cin,6)


def parked_car(mesh, x, z, terrain, index):
    body=((162,169,172),(56,74,89),(158,77,64),(195,191,173),(99,111,91))[index%5]
    glass,rubber=(50,76,83),(49,53,53)
    y=terrain.height(x,z)
    at=frame(x,y,z,math.pi/2)
    box_part(mesh,at,-.87,.87,.20,.73,2.17,-2.11,body,2)
    roof=1.25+.12*(index%3==0)
    low,wide=.65,.77
    lower=[at(-wide,.73,1.06),at(wide,.73,1.06),at(wide,.73,-1.28),at(-wide,.73,-1.28)]
    upper=[at(-low,roof,.66),at(low,roof,.66),at(low,roof,-.86),at(-low,roof,-.86)]
    for i,n in enumerate(((1,0,0),(0,0,1),(-1,0,0),(0,0,-1))):
        j=(i+1)%4
        mesh.quad([lower[j],lower[i],upper[i],upper[j]],n,glass,3)
    box_part(mesh,at,-low,low,roof,roof+.073,.68,-.89,body,2)
    for u in (-.76,.76):
        for v in (-1.25,1.31):
            xx,_,zz=at(u,0,v)
            wheel=frame(xx,y+.29,zz,math.pi/2)
            for j in range(8):
                a,b=j*math.tau/8,(j+1)*math.tau/8
                for side in (-.105,.105):
                    mesh.tri([wheel(side,0,0),wheel(side,.30*math.sin(a),.30*math.cos(a)),
                              wheel(side,.30*math.sin(b),.30*math.cos(b))],(0,0,1),rubber)
        for v,color in ((2.18,(224,216,169)),(-2.12,(158,59,49))):
            box_part(mesh,at,u-.13,u+.13,.51,.63,v+.013,v-.013,color,2)


class PublicRealm:
    def __init__(self, starts, grounds, blocked, crossings, occupied, city, parking):
        self.district = unary_union([Point(x,z).buffer(216) for x,z,_ in starts.values()])
        road_areas=[g for _,kind,g in grounds if kind==3]
        paths=[g for priority,kind,g in grounds if kind==2 and priority in (2.5,6)]
        self.details=[]
        avoid=STRtree([*blocked,*occupied,*parking])
        beetle_bounds=footprint(*BEETLE_SITE,.85,2.06)
        if (not city.covers(beetle_bounds) or
                len(avoid.query(beetle_bounds.buffer(.25),predicate="intersects"))):
            raise ValueError("The Beetle parking spot at Selezneva 130 is obstructed")
        self.beetle_bay=beetle_parking()
        curb_lines=list(curb_sections(road_areas,[*paths,self.beetle_bay],crossings,self.district))
        self.curbs=STRtree(curb_lines)
        self.roads=STRtree(road_areas)
        reserved=[self.beetle_bay.buffer(.18)]
        for kind,x,z,heading in FURNITURE:
            w,h=FOOTPRINTS[kind]
            offsets=((0,0),(-1.3,0),(1.3,0),(0,-1.3),(0,1.3),(-2.6,0),(2.6,0),(0,-2.6),(0,2.6))
            for dx,dz in offsets:
                bounds=footprint(x+dx,z+dz,heading,w+.19,h+.19)
                if (not city.covers(bounds) or len(avoid.query(bounds,predicate="intersects")) or
                        any(bounds.intersects(other) for other in reserved)):
                    continue
                self.details.append((kind,x+dx,z+dz,heading,bounds))
                reserved.append(bounds)
                break
        self.parking=[]
        self.cars=[]
        if parking:
            mall=max(parking,key=lambda shape:shape.area)
            hard=STRtree([*blocked,*occupied])
            for x in (-778.8,-764.7):
                for z in range(-1756,-1931,-3):
                    bay=footprint(x,z,math.pi/2,1.23,2.37)
                    if not mall.covers(bay) or len(hard.query(bay,predicate="intersects")):
                        continue
                    n=len(self.parking)
                    self.parking.append((x,z,bay))
                    if n%7 not in (2,5,6):
                        self.cars.append((x,z,footprint(x,z,math.pi/2,.88,2.16)))
        self.crossings=[(line,width) for line,width in crossings if self.district.intersects(line)]

    def obstacles(self):
        return [*(bounds.buffer(-.19) for *_,bounds in self.details),
                *(bounds for _,_,bounds in self.cars)]

    def bake(self, mesh, area, terrain, driveway_gaps=None):
        for i in sorted(self.curbs.query(area,predicate="intersects")):
            outline = self.curbs.geometries[i].intersection(area)
            if driveway_gaps is not None and outline.intersects(driveway_gaps):
                outline = outline.difference(driveway_gaps)
            for line in parts(outline,"LineString"):
                bake_curb(mesh,line,terrain,self.roads)
        for i,(kind,x,z,heading,_) in enumerate(self.details):
            if not area.covers(Point(x,z)):
                continue
            y=terrain.height(x,z)
            at=frame(x,y,z,heading)
            if kind=="bed":
                planter(mesh,at,i)
            elif kind=="hedge":
                hedge(mesh,at,i)
            elif kind=="bench":
                bench(mesh,at,i)
            elif kind=="rack":
                bike_rack(mesh,at)
            elif kind=="signal":
                signal(mesh,at,heading)
            elif kind=="play":
                playground(mesh,at,i%2==0)
            elif kind=="gatov":
                gatov(mesh,at)
            elif kind=="bin":
                lathe(mesh,x,y,z,((-.08,.30),(.55,.35),(.68,.30),(.74,.11)),(96,107,97),1,sides=7)
            elif kind=="flag":
                box_part(mesh,at,-.042,.042,-.13,5.2,.042,-.042,(120,129,126),2)
                for j,color in enumerate(((218,217,201),(64,96,162),(172,64,59))):
                    face(mesh,at,.03,1.27,5.05-j*.23,5.28-j*.23,.01,(math.sin(heading),0,-math.cos(heading)),color)
        for i,(x,z,_) in enumerate(self.cars):
            if area.covers(Point(x,z)):
                parked_car(mesh,x,z,terrain,i)
        bays = {(x,z) for x,z,_ in self.parking}
        for x,z in sorted(bays):
            offsets = (1.5,) if (x,z-3) in bays else (-1.5,1.5)
            stripes=[footprint(x,z+dz,math.pi/2,.039,2.36) for dz in offsets]
            for shape in stripes:
                if area.intersects(shape):
                    terrain_marking(mesh,shape.intersection(area),terrain,(214,207,181),.028)
        for axis,width in self.crossings:
            for a,b in ((axis.interpolate(0),axis.interpolate(.65)),(axis.interpolate(axis.length),axis.interpolate(axis.length-.65))):
                angle=math.atan2(b.y-a.y,b.x-a.x)
                x,z=a.x-.18*math.cos(angle),a.y-.18*math.sin(angle)
                warning=footprint(x,z,angle+math.pi/2,width*.44,.205)
                if area.intersects(warning):
                    terrain_marking(mesh,warning.intersection(area),terrain,(176,142,58),.032)
