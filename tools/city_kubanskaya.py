"""Rebuild Kubanskaya Street from its mapped centerlines and individual buildings."""

import math
from random import Random

from shapely.geometry import LineString, Point
from shapely.ops import nearest_points, substring, unary_union
from shapely.strtree import STRtree

from city_courtyard import ground_frame, planting, resident_car, sandpit, slide_tower, swings
from city_facades import parts
from city_public_realm import bench, footprint
from city_scenes import box_part, frame
from city_streets import sign_panel, terrain_marking


PARK_CUT = (-148, -386)
START = (-476.5, -549.8, -1.84)
SHORE_START = (-778.15, -282.25, 1.09)
MAIN_WAY, SHORE_WAY = 27089681, 118473622


def station(line, distance, offset=0):
    point=line.interpolate(distance)
    a=line.interpolate(max(0,distance-.65))
    b=line.interpolate(min(line.length,distance+.65))
    heading=math.atan2(b.x-a.x,a.y-b.y)
    return point.x+offset*math.cos(heading), point.y+offset*math.sin(heading), heading


def coordinates(line):
    return [[round(x,2),round(z,2)] for x,z in line.coords]


class Kubanskaya:
    def __init__(self, source_roads, projector, hard, city, water):
        lines={item["id"]:LineString(projector.points(item["geometry"]))
               for item in source_roads if item["id"] in (MAIN_WAY,SHORE_WAY)}
        self.axis=lines[MAIN_WAY]
        self.shore=lines[SHORE_WAY]
        self.city=city
        self.focus=unary_union((self.axis.buffer(108),self.shore.buffer(67)))
        self.solid=unary_union([g.intersection(self.focus) for g in hard if g.intersects(self.focus)])
        self.road=unary_union([line.buffer(2.75,quad_segs=3) for line in (self.axis,self.shore)])
        self.water=water
        sidewalks=unary_union([line.offset_curve(side*4.25,join_style="round").buffer(1.02,cap_style="round")
                               for line in (self.axis,self.shore) for side in (-1,1)])
        self.walks=list(parts(sidewalks.difference(self.solid.buffer(.36)).intersection(city),"Polygon"))
        self.cars=[]
        self.driveways=[]
        self.beds=[]
        self.play=[]
        self.pads=[]
        self.play_walks=[]
        self.benches=[]
        self.lookout=None

    def street_lights(self):
        # A local six-meter corridor for the poles leaves the sidewalk clear.
        return [(self.axis,4.31),(self.shore,4.31)]

    def vegetation(self, trees, occupied):
        index=STRtree(occupied)
        rng=Random(MAIN_WAY)
        existing=[Point(x,z) for x,z,*_ in trees if self.focus.covers(Point(x,z))]
        for line,spacing in ((self.axis,19),(self.shore,8)):
            for d in range(10,math.floor(line.length)-6,spacing):
                for offset in (-11.9,8.35,15.8):
                    x,z,_=station(line,d+rng.uniform(-1.3,1.3),offset)
                    p=Point(x,z)
                    if (not self.city.covers(p) or len(index.query(p,predicate="dwithin",distance=1.1))
                            or any(p.distance(tree)<5.4 for tree in existing)):
                        continue
                    existing.append(p)
                    trees.append((x,z,rng.uniform(5.1,10.4),rng.choice((0,1,1,2,3,4))))
                    break
        shore=self.water.boundary.intersection(self.focus).intersection(self.city)
        for line in parts(shore,"LineString"):
            for d in range(7,math.floor(line.length)-6,14):
                for side in (-1,1):
                    x,z,_=station(line,d,side*3.1)
                    p=Point(x,z)
                    if (not self.city.covers(p) or self.water.covers(p) or
                            len(index.query(p,predicate="dwithin",distance=1.35)) or
                            any(p.distance(tree)<5.4 for tree in existing)):
                        continue
                    existing.append(p)
                    trees.append((x,z,rng.uniform(5.5,8.5),rng.choice((0,1,3))))
                    break

    def furnish(self, blocked, fixtures, walks):
        keep=STRtree([g for g in blocked if g.intersects(self.focus)])
        barriers=STRtree([self.solid,*fixtures])
        walk_index=STRtree([g for g in walks if g.intersects(self.focus)])
        fixed=[]

        def place(shape):
            if (not self.city.covers(shape) or len(keep.query(shape,predicate="intersects")) or
                    any(shape.intersects(other) for other in fixed)):
                return False
            fixed.append(shape)
            return True

        # Leave turning space at the bends and the service entrances.
        for d in (41,64,86,108,155,201,305,351,413,442,470,506,552,608,653,701,741):
            for side in (1,-1):
                x,z,h=station(self.axis,d,side*7.1)
                bay=footprint(x,z,h,1.27,2.77)
                at=frame(x,0,z,h)
                mouth=LineString([at(-side*.91,0,1.98)[::2],at(-side*4.8,0,3.98)[::2]])
                drive=mouth.buffer(1.29,cap_style="flat").union(bay)
                if (len(barriers.query(drive,predicate="intersects")) or
                        not place(bay)):
                    continue
                self.driveways.append(drive)
                fixed.append(drive)
                self.cars.append((x,z,h,len(self.cars)%4,bay))
                break

        for d in (36,80,129,174,245,283,371,446,526,626,703,742):
            for side in (-1,1):
                x,z,h=station(self.axis,d,8.7*side)
                bounds=footprint(x,z,h+math.pi/2,1.94,.76)
                if place(bounds):
                    self.beds.append((x,z,h+math.pi/2,d,bounds))
                    break

        for x,z,h,alternate in ((-569,-493,.40,False),(-346,-544,.2,True),(-620,-453,.53,True)):
            pad=footprint(x,z,h,4.5,4.0)
            bridge=None
            for index in walk_index.query(pad,predicate="dwithin",distance=28):
                start,end=nearest_points(pad,walk_index.geometries[index])
                if start.distance(end)<.18:
                    bridge=pad
                    break
                link=LineString([start,end]).buffer(.85)
                if (self.city.covers(link) and not len(barriers.query(link,predicate="intersects"))
                        and not any(link.intersects(other) for other in fixed)
                        and (bridge is None or link.area<bridge.area)):
                    bridge=link
            if bridge is None:
                continue
            if not place(pad):
                continue
            self.pads.append(pad)
            if bridge is not pad:
                self.play_walks.append(bridge)
                fixed.append(bridge)
            pieces=((sandpit,-1.7,-1.15,1.75,1.3),(swings,.3,1.86,2.47,1.0)) if alternate else (
                (slide_tower,0,-.55,1.05,2.65),)
            at=frame(x,0,z,h)
            for bake,u,v,width,depth in pieces:
                px,_,pz=at(u,0,v)
                self.play.append((bake,px,pz,h,footprint(px,pz,h,width,depth)))

        for x,z,h in ((-799,-277,-1.94),(-751,-300,.97),(-476,-553,.23),(-360,-542,.54),
                      (-480,-563,.05),(-597,-447,.45),(-610,-448,.49)):
            bounds=footprint(x,z,h,1.11,.48)
            if place(bounds):
                self.benches.append((x,z,h,bounds))

        for d in (18,13,23):
            x,z,h=station(self.shore,d,6.1)
            bounds=Point(x,z).buffer(.4)
            if place(bounds):
                self.lookout=(x,z,h,bounds)
                break

    def obstacles(self):
        return [*(footprint(x,z,h,.92,2.25) for x,z,h,_,_ in self.cars),
                *(item[-1] for group in (self.beds,self.play,self.benches) for item in group),
                *([self.lookout[-1]] if self.lookout else [])]

    def traffic(self):
        output={}
        for identity,lo,hi in (("city-kubanskaya",17,403),("city-kubanskaya-shore",493,773)):
            road=substring(self.axis,lo,hi)
            routes=[line for side in (-1,1) for line in parts(road.offset_curve(side*1.22),"LineString")]
            walks=[line for side in (-1,1)
                   for line in parts(road.offset_curve(side*4.31).difference(self.solid.buffer(.32)),"LineString")
                   if line.length>21]
            output[identity]=dict(tracks=[],roads=[coordinates(line if i%2 else line.reverse())
                                                     for i,line in enumerate(routes)],
                                  walks=[coordinates(line) for line in sorted(walks,key=lambda line:-line.length)[:4]])
        return output

    def bake(self, mesh, area, terrain, sign_row, sign_rows):
        if not area.intersects(self.focus):
            return
        for x,z,h,variant,bay in self.cars:
            if not area.covers(Point(x,z)):
                continue
            resident_car(mesh,ground_frame(x,z,h,terrain),variant)
            shadow=footprint(x,z,h,.86,2.05).buffer(.19,quad_segs=3)
            terrain_marking(mesh,shadow,terrain,(53,53,49),.021)
            stripe=bay.difference(bay.buffer(-.048))
            terrain_marking(mesh,stripe,terrain,(198,191,164),.027)
        for x,z,h,variant,bounds in self.beds:
            if area.covers(Point(x,z)):
                terrain_marking(mesh,bounds.buffer(.12),terrain,(92,77,52),.021)
                planting(mesh,ground_frame(x,z,h,terrain),variant)
        for bake,x,z,h,_ in self.play:
            if area.covers(Point(x,z)):
                bake(mesh,ground_frame(x,z,h,terrain),0)
        for x,z,h,_ in self.benches:
            if area.covers(Point(x,z)):
                bench(mesh,ground_frame(x,z,h,terrain),0)
        if self.lookout:
            x,z,h,_=self.lookout
            if area.covers(Point(x,z)):
                at=ground_frame(x,z,h,terrain)
                box_part(mesh,at,-.06,.06,-.12,2.73,.064,-.064,(105,114,106),1)
                sign_panel(mesh,at(0,2.52,0),(math.sin(h),-math.cos(h)),2.1,.53,sign_row,sign_rows)
