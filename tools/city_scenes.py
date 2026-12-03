"""Bake the streetscapes at the two featured Krasnodar starts."""

import json
import math
from pathlib import Path
from random import Random

from shapely.geometry import LineString, Point
from shapely.ops import unary_union
from shapely.strtree import STRtree

from city_facades import parts, style_for, wall_frame
from city_streets import sign_panel, terrain_marking


PLACARDS = [
    dict(name="УЛИЦА АЙВАЗОВСКОГО",crossStreet="ТРАМВАЙ",kind="stop"),
    dict(name="УЛИЦА СЕЛЕЗНЁВА",crossStreet="ТРАМВАЙ",kind="stop"),
    dict(name="СКВЕР ГАТОВА",crossStreet="ул. Стасова",kind="square"),
    dict(name="КУБАНСКИЙ ГОСУДАРСТВЕННЫЙ УНИВЕРСИТЕТ",crossStreet="",kind="facade"),
    dict(name="ПРЕМЬЕРА",crossStreet="ДВОРЕЦ ИСКУССТВ",kind="theatre"),
    dict(name="ВОСТОЧНЫЙ РЫНОК",crossStreet="ТРАМВАЙ",kind="stop"),
    dict(name="УЛИЦА СТАВРОПОЛЬСКАЯ",crossStreet="ТРАМВАЙ",kind="stop"),
    dict(name="КИНОТЕАТР «БОЛГАРИЯ»",crossStreet="ТРАМВАЙ",kind="stop"),
    dict(name="СТАРОКУБАНСКАЯ УЛИЦА",crossStreet="ТРАМВАЙ",kind="stop"),
    dict(name="СУПЕРМАРКЕТ",crossStreet="ТРАМВАЙ",kind="stop"),
]
STOP_ROWS = {"market-stop":5,"stavropolskaya-stop":6,"bulgaria-stop":7,"starokubanskaya-stop":8,"supermarket-stop":9}

# The listed points identify the publicly visible front edges of the mapped buildings.
FRONTS = {44677834:((-1833,-1354),3),30809764:((-889,-1964),4)}
SQUARE_SIGN = (-897.6,-1788.9)
SQUARE_BENCHES = [(-910.6,-1789.4),(-924.5,-1795.5),(-944.1,-1804.1),(-958.3,-1811.5)]


def frame(x, y, z, heading):
    sx,sz = math.cos(heading),math.sin(heading)
    return lambda u,h,v: (x+u*sx+v*sz,y+h,z+u*sz-v*sx)


def box_part(mesh, at, left, right, bottom, top, front, back, color, material=0):
    front,back = max(front,back),min(front,back)
    ring = ((left,front),(right,front),(right,back),(left,back))
    low,high = ([at(u,y,v) for u,v in ring] for y in (bottom,top))
    for i in range(4):
        j = (i+1)%4
        dx,dz = low[j][0]-low[i][0],low[j][2]-low[i][2]
        length = math.hypot(dx,dz)
        mesh.quad([low[j],low[i],high[i],high[j]],(dz/length,0,-dx/length),color,material)
    mesh.quad(high[::-1],(0,1,0),color,material)
    mesh.quad(low,(0,-1,0),color,material)


def shelter(mesh, stop, row, rows, terrain, variant):
    x,z = stop["at"]
    heading = stop["heading"]
    y = terrain.height(x,z)
    at = frame(x,y,z,heading)
    steel, roof = (77,91,92),((55,76,99),(72,91,75))[variant]
    for v in (-1.9,1.9):
        box_part(mesh,at,-.45,-.35,-.06,2.38,v-.045,v+.045,steel)
    box_part(mesh,at,-.58,.63,2.30,2.46,-2.16,2.16,roof)
    box_part(mesh,at,-.38,-.31,.37,2.07,-1.84,1.84,(108,151,154),3)
    for v in (-1.84,-.59,.66,1.84):
        box_part(mesh,at,-.414,-.29,.34,2.15,v-.033,v+.033,steel,1)
    for u in (-.295,-.19,-.085,.020):
        box_part(mesh,at,u-.045,u+.045,.455,.51,1.23,-1.23,(139,100,64),1)
    for v in (-.94,.94):
        box_part(mesh,at,-.25,-.11,.03,.46,v-.053,v+.053,steel,1)
    box_part(mesh,at,-.29,-.245,.70,1.83,-1.13,-1.77,(195,197,173),1)
    for j in range(6):
        ink=(96,83,56) if j==0 else (106,132,129)
        box_part(mesh,at,-.245,-.230,1.69-j*.122,1.725-j*.122,-1.22,-1.68,ink)
    box_part(mesh,at,-.29,-.24,.55,1.98,1.81,1.20,(70,93,105),3)
    tx,ty,tz = at(.61,2.20,0)
    sign_panel(mesh,(tx,ty,tz),(math.cos(heading),math.sin(heading)),3.6,.59,row,rows,roof)


def square_details(mesh, terrain, area, row, rows):
    x,z = SQUARE_SIGN
    if area.covers(Point(x,z)):
        y = terrain.height(x,z)
        at = frame(x,y,z,math.atan2(.973,.23)+math.pi/2)
        for u in (-2.01,2.01):
            box_part(mesh,at,u-.065,u+.065,-.08,2.35,-.075,.075,(73,77,64))
        sign_panel(mesh,(x,y+1.94,z),(.23,.973),4.3,.96,row,rows,(54,69,57))
    for x,z in SQUARE_BENCHES:
        if not area.covers(Point(x,z)):
            continue
        at = frame(x,terrain.height(x,z),z,-.37)
        for u in (-.72,.72):
            box_part(mesh,at,u-.04,u+.04,-.03,.86,-.25,.25,(62,66,61))
        box_part(mesh,at,-.92,.92,.44,.51,-.25,.25,(133,94,58))
        box_part(mesh,at,-.92,.92,.69,.83,-.27,-.21,(133,94,58))


def landmark_face(mesh, identity, tags, footprint, area, row_base, rows, terrain):
    if identity not in FRONTS:
        return
    target,row = FRONTS[identity]
    center = Point(target)
    points = list(footprint.exterior.coords)
    frontage = [(a,b) for a,b in zip(points,points[1:]) if math.dist(a,b)>12]
    a,b = min(frontage,key=lambda edge:LineString(edge).distance(center))
    length,normal,wall = wall_frame(a,b)
    if not area.covers(Point(*wall(length/2,0)[::2])):
        return
    origin = footprint.representative_point()
    base = terrain.height(origin.x,origin.y)
    height = style_for(identity,tags,footprint.area).height
    university = identity==44677834
    bays = 11 if university else 12
    face = frame(*wall(length/2,base,.12),
                 math.atan2(normal[2],normal[0])+math.pi/2)
    # KubSU has a tall glass front; the theatre has three separate window bands.
    trim, glass = (206,205,192),(63,100,115)
    if university:
        box_part(mesh,face,-length*.49,length*.49,.36,height-.9,-.03,.12,glass,3)
    else:
        box_part(mesh,face,-length*.49,length*.49,.27,height-.9,-.03,.15,(181,190,192))
        for low,high in ((.09,.27),(.38,.57),(.69,.86)):
            box_part(mesh,face,-length*.47,length*.47,height*low,height*high,.14,.21,glass,3)
    for i in range(bays+1):
        u = (i/bays-.5)*length*.97
        width = .30 if university else .16
        box_part(mesh,face,u-width,u+width,.32,height-.54,-.05,.64 if university else .31,trim)
        if i<bays:
            mid = u+length*.97/bays*.49
            box_part(mesh,face,mid-.036,mid+.036,.38,height-1.08,-.05,.23,trim)
    if university:
        for y in (3.15,6.0,9.4,12.2):
            if y<height-.9:
                depth = .34 if y<7 else .11
                box_part(mesh,face,-length*.49,length*.49,y-depth,y+depth,-.04,.51,trim)
    box_part(mesh,face,-length*.50,length*.50,height-1.6,height,-.04,.83,trim)
    if not university:
        box_part(mesh,face,-5.7,5.7,3.0,3.53,-.04,3.35,trim)
        for u,poster in ((-6.8,(144,106,47)),(6.7,(95,51,59))):
            box_part(mesh,face,u-.62,u+.62,.51,2.52,.23,.47,(57,67,66))
            box_part(mesh,face,u-.50,u+.50,.65,2.39,.46,.49,poster)
    x,y,z = wall(length/2,base+height-.86,.99)
    sign_panel(mesh,(x,y,z),(normal[0],normal[2]),length*(.85 if university else .42),
               1.24,row_base+row,rows,trim)


class CityScenes:
    def __init__(self, origin, road_areas):
        directory = Path(__file__).with_name("data")
        data = json.loads(directory.joinpath("krasnodar-city-scenes.json").read_text())
        network = json.loads(directory.joinpath("krasnodar-trams.json").read_text())
        if data["origin"]!=origin or network["origin"]!=origin:
            raise ValueError("City scene positions use the park origin")
        self.districts = data["districts"]
        self.square_id = data["square"]
        axes = network["axes"]
        self.tracks = [LineString(points) for points in axes.values()]
        self.routes = []
        for route in network["routes"]:
            points = []
            for name in route["axis"]:
                axis = axes[name]
                if points and points[-1]!=axis[0]:
                    raise ValueError(f"Disconnected tram route {route['id']} at {name}")
                points.extend(axis[1:] if points else axis)
            seed = LineString(points).project(Point(route["seedAt"]))
            self.routes.append(dict(id=route["id"],points=points,spacing=route["spacing"],seed=round(seed,2)))
        self.stops = [(stop,i) for i,district in enumerate(self.districts.values()) for stop in district["stops"]]
        self.stops.extend((stop,STOP_ROWS[stop["sign"]]) for stop in network["stops"])
        road_index = STRtree(road_areas)
        rails = []
        sleepers = []
        for track in self.tracks:
            bed = track.buffer(1.02,cap_style="flat")
            pavement = unary_union([road_areas[i] for i in road_index.query(bed,predicate="intersects")])
            rails.append((bed.difference(pavement),(116,107,88),.016))
            for step in range(2,math.floor(track.length),2):
                point = track.interpolate(step)
                if len(road_index.query(point,predicate="dwithin",distance=.94)):
                    continue
                a,b = track.interpolate(step-.5),track.interpolate(step+.5)
                sleepers.append((point,math.atan2(b.x-a.x,a.y-b.y)))
            for offset in (-.72,.72):
                rail = track.offset_curve(offset)
                rails.append((rail.buffer(.10,cap_style="flat"),(75,78,78),.046))
                rails.append((rail.buffer(.043,cap_style="flat"),(168,170,165),.065))
        self.rails = rails
        self.rail_index = STRtree([rail[0] for rail in rails])
        self.sleepers = sleepers
        self.sleeper_index = STRtree([point for point,_ in sleepers])
        self.masts = []
        for pair in network["pairs"]:
            near,far = (LineString(axes[name]) for name in pair)
            for step in range(25,math.floor(near.length)-15,47):
                p = near.interpolate(step)
                q = far.interpolate(far.project(p))
                gap = p.distance(q)
                if not 2.4<gap<10:
                    continue
                ux,uz = (p.x-q.x)/gap,(p.y-q.y)/gap
                at = Point(p.x+ux*2.7,p.y+uz*2.7)
                if not len(road_index.query(at,predicate="dwithin",distance=.8)):
                    self.masts.append((at,math.atan2(uz,ux),gap+3.1))

    def vegetation(self, square, barriers, trees, city):
        rng = Random(57180)
        def place(x,z,height,variety):
            p = Point(x,z)
            if (city.covers(p) and not len(barriers.query(p,predicate="dwithin",distance=1.30))
                    and all(math.hypot(x-a,z-b)>4.4 for a,b,_,_ in trees)):
                trees.append((x,z,height,variety))

        if square is not None:
            x0,z0,x1,z1 = square.bounds
            for zi in range(math.floor(z0),math.ceil(z1),9):
                for xi in range(math.floor(x0),math.ceil(x1),9):
                    x,z = xi+rng.uniform(-2,2),zi+rng.uniform(-2,2)
                    if square.contains(Point(x,z)):
                        place(x,z,rng.uniform(6.7,12.9),rng.randrange(5))
        for district in self.districts.values():
            for points in district["walks"][:2]:
                axis = LineString(points)
                for d in range(9,math.floor(axis.length)-7,13):
                    a,b = axis.interpolate(d-1),axis.interpolate(d+1)
                    center = axis.interpolate(d)
                    angle = math.atan2(b.y-a.y,b.x-a.x)
                    for side in (-1,1):
                        gap = side*rng.uniform(2.6,3.8)
                        place(center.x+math.sin(angle)*gap,center.y-math.cos(angle)*gap,
                              rng.uniform(7.5,12.4),rng.randrange(4))

    def rail_tile(self, mesh, area, terrain):
        for i in sorted(self.rail_index.query(area,predicate="intersects")):
            shape,color,lift = self.rails[i]
            terrain_marking(mesh,shape.intersection(area),terrain,color,lift)
        for i in sorted(self.sleeper_index.query(area,predicate="covers")):
            point,heading = self.sleepers[i]
            at = frame(point.x,terrain.height(point.x,point.y),point.y,heading)
            box_part(mesh,at,-.96,.96,.01,.033,-.11,.11,(124,118,101),1)
        for track in self.tracks:
            for section in parts(track.intersection(area),"LineString"):
                for (ax,az),(bx,bz) in zip(section.coords,section.coords[1:]):
                    a = terrain.height(ax,az)+5.24
                    b = terrain.height(bx,bz)+5.24
                    mesh.quad([(ax,a-.025,az),(bx,b-.025,bz),(bx,b+.025,bz),(ax,a+.025,az)],
                              (0,0,1),(67,75,73))
        for point,heading,reach in self.masts:
            if area.covers(point):
                at = frame(point.x,terrain.height(point.x,point.y),point.y,heading)
                box_part(mesh,at,-.10,.10,-.1,5.75,-.10,.10,(115,121,118),1)
                box_part(mesh,at,-reach,.17,5.49,5.59,-.036,.036,(99,108,103),1)

    def tile(self, mesh, area, terrain, row_base, rows):
        for stop,i in self.stops:
            if area.covers(Point(stop["at"])):
                shelter(mesh,stop,row_base+i,rows,terrain,i%2)
        square_details(mesh,terrain,area,row_base+2,rows)
