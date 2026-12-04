"""Rebuild the Lexica entrance and the parking across Kubanskaya Street."""

import math
from random import Random

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring, unary_union

from city_courtyard import CAR_PROFILES, ground_frame, resident_car
from city_facades import face, parts, wall_frame
from city_greenery import PLANE_TREE
from city_kubanskaya import station
from city_kubanskaya_corner import orange_rail, striped_gate
from city_kubanskaya_podium import RAIL
from city_kubanskaya_towers import brick_panel, pane
from city_public_realm import footprint
from city_scenes import box_part
from city_streets import bake_crown, sign_panel, terrain_marking


LEXICA, OPPOSITE = 292163366, 376681185
START = [-309.43,-640.66,-2.49]
SIGNS = (
    dict(name="Lexica",crossStreet="ЯЗЫКОВАЯ ШКОЛА",kind="lexica"),
    dict(name="КУБАНСКАЯ",crossStreet="ВОДИЦА",kind="water-kiosk"),
)
SILVER = (201,205,202)
GRAPHITE = (55,65,73)


def ladder_rack(mesh, at, model):
    roof = CAR_PROFILES[model][4]
    for v in (.18,-1.13):
        box_part(mesh,at,-.66,.66,roof+.07,roof+.15,v+.058,v-.058,(45,50,53),2)
    for offset,y,start,end in ((0,roof+.19,-2.15,2.52),(.015,roof+.27,-1.89,1.89)):
        for u in (-.258+offset,.258+offset):
            box_part(mesh,at,u-.029,u+.029,y-.034,y+.033,end,start,SILVER,2)
        for i in range(math.floor((end-start)/.30)):
            v = start+.16+i*.30
            box_part(mesh,at,-.264+offset,.264+offset,y-.018,y+.018,v+.025,v-.025,SILVER,2)


def tow_sign(mesh, at, normal):
    red,blue,white,ink = (186,53,60),(39,81,151),(216,216,197),(48,52,55)
    box_part(mesh,at,-.045,.045,-.19,3.01,.044,-.044,RAIL,2)
    for radius,depth,color in ((.37,.057,SILVER),(.351,.064,red),(.298,.071,blue)):
        ring = [(at(radius*math.cos(i*math.tau/24),2.71+radius*math.sin(i*math.tau/24),depth))
                for i in range(24)]
        for a,b in zip(ring,ring[1:]+ring[:1]):
            mesh.tri((at(0,2.71,depth),a,b),normal,color,2)
    for side in (-1,1):
        mesh.quad([at(-.220,2.71-side*.220-.031,.077),at(.220,2.71+side*.220-.031,.077),
                   at(.220,2.71+side*.220+.031,.077),at(-.220,2.71-side*.220+.031,.077)],normal,red,2)
    box_part(mesh,at,-.342,.342,1.94,2.24,.053,-.021,ink,2)
    face(mesh,at,-.320,.320,1.966,2.217,.059,normal,white,2)
    face(mesh,at,-.276,.03,2.031,2.084,.066,normal,ink,2)
    face(mesh,at,-.092,.031,2.061,2.129,.066,normal,ink,2)
    mesh.quad([at(-.247,2.091,.066),at(-.230,2.102,.066),at(.224,2.040,.066),
               at(.213,2.026,.066)],normal,ink,2)
    face(mesh,at,.117,.257,2.057,2.095,.068,normal,ink,2)
    for u in (-.222,-.035,.152,.227):
        y = 2.02 if u<.1 else 2.052
        face(mesh,at,u-.023,u+.023,y-.019,y+.020,.068,normal,ink,2)


class KubanskayaWestEntrance:
    def __init__(self, buildings, city, roads, kuban, corner):
        self.school = next(shape for identity,_,shape in buildings if identity==LEXICA)
        self.opposite = next(shape for identity,_,shape in buildings if identity==OPPOSITE)
        ring = list(self.school.exterior.coords)
        self.school_wall = wall_frame(ring[0],ring[2])
        axis = kuban.axis
        locality = substring(axis,40,112).buffer(29)
        self.buildings = unary_union([s for _,_,s in buildings if s.intersects(locality)])
        road = unary_union([s for s in roads if s.intersects(locality)])
        dry = locality.intersection(city).difference(road.union(self.buildings))
        w,normal,at = self.school_wall

        def school_patch(left,right,near,far):
            return Polygon([at(u,0,v)[::2] for u,v in ((left,near),(right,near),(right,far),(left,far))])

        def strip(begin,end,near,far):
            return Polygon([station(axis,d,v)[:2] for d,v in ((begin,near),(end,near),(end,far),(begin,far))])

        self.apron = school_patch(-4.3,w+.66,.02,6.65).intersection(dry)
        driveway = strip(48.72,53.15,-5.03,-17.55).union(
            school_patch(-5.65,w+1.4,6.65,14.4))
        self.gate = LineString([station(axis,d,-12.58)[:2] for d in (48.90,53.10)])
        self.pole = station(axis,48.05,-11.63)
        self.ladder_car = station(axis,50.4,-6.37)
        x,z,h = self.ladder_car
        ladder_bay = footprint(x,z,h,1.20,2.48)
        self.bays = [ladder_bay]
        self.solids = [footprint(x,z,h,.93,2.25),self.gate.buffer(.36,cap_style="square"),
                       Point(self.pole[:2]).buffer(.18),school_patch(6.11,6.95,.58,1.29),
                       school_patch(.02,2.39,.02,.97),school_patch(2.30,2.65,.02,1.17)]
        self.cars = []
        x,_,z = at(-3.12,0,4.27)
        h = math.atan2(normal[0],-normal[2])-math.pi/2
        self.cars.append((x,z,h,3,(219,221,214)))
        self.solids.append(footprint(x,z,h,.95,2.20))

        north = strip(43.55,108.10,5.46,10.62).intersection(dry)
        paint_colors = ((175,183,181),(63,69,69),(216,219,207),(55,68,81),(132,132,120))
        for i in range(21):
            d = 45.0+i*3.00
            x,z,h = station(axis,d,7.88)
            h += math.pi/2+.116
            bay = footprint(x,z,h,1.21,2.32)
            if not dry.covers(bay) or bay.intersects(road.buffer(.52)):
                continue
            self.bays.append(bay)
            if i%7!=2:
                self.cars.append((x,z,h,(i*3+1)%4,paint_colors[i%len(paint_colors)]))
                self.solids.append(footprint(x,z,h,.94,2.24))

        fence = substring(axis,44.1,105.0).offset_curve(11.39)
        reserved = self.buildings.buffer(.68).union(road.buffer(.8))
        self.fences = [segment for segment in parts(fence.difference(reserved),"LineString") if segment.length>2.9]
        self.solids.extend(segment.buffer(.23,cap_style="flat") for segment in self.fences)

        self.parking = unary_union([north,driveway.intersection(dry),*(bay.buffer(.1) for bay in self.bays)])
        self.islands = unary_union([
            strip(42.4,48.82,-10.65,-13.02),
            strip(53.26,62.15,-10.65,-13.44),
            strip(71.37,92.63,-10.68,-12.63),
        ]).intersection(dry).difference(corner.walk.buffer(.2))
        self.rails = [LineString([station(axis,d,-10.57)[:2] for d in ends])
                      for ends in ((42.62,48.61),(53.43,61.95),(71.60,92.43))]
        self.solids.extend(segment.buffer(.14,cap_style="flat") for segment in self.rails)
        self.solids.append(self.islands.buffer(-.24))

    def vegetation(self, trees, axis):
        for d,offset,height in ((46.9,-12.36,8.5),(58.40,-12.30,9.2),(77.6,-11.69,8.3),
                                (48.2,15.4,9.4),(62.2,14.4,10.7),(76.7,14.9,9.0)):
            x,z,_ = station(axis,d,offset)
            point = Point(x,z)
            if self.buildings.distance(point)>.8:
                trees[:] = [tree for tree in trees if math.hypot(tree[0]-x,tree[1]-z)>3.10]
                trees.append((x,z,height,PLANE_TREE))

    def bake_portal(self, mesh, terrain, row, rows):
        w,n,at = self.school_wall
        center = self.school.representative_point()
        base = terrain.height(center.x,center.y)
        bottom = min(terrain.height(*at(u,0,.4)[::2]) for u in (0,w))-.24
        cream,steel,ink = (205,197,178),(170,179,177),(25,32,31)
        face(mesh,at,.13,2.28,bottom,base+2.99,.17,n,(39,43,42),23)
        face(mesh,at,2.59,w-.36,bottom,base+2.99,.17,n,ink,23)
        for left,right in ((.0,.22),(2.21,2.66),(w-.39,w)):
            box_part(mesh,at,left,right,bottom,base+3.22,1.13,.02,cream,1)
        box_part(mesh,at,.0,w,base+2.89,base+3.28,1.27,.013,(214,213,201),1)
        for left,right in ((0,.45),(w-.45,w)):
            brick_panel(mesh,at,left,right,base+3.20,base+8.87,.55,n,cream)
        box_part(mesh,at,.40,w-.40,base+3.31,base+8.82,.35,.006,(65,86,98),23)
        for low,high in ((3.34,4.66),(4.71,5.52),(5.59,6.87),(6.92,7.81)):
            pane(mesh,at,.43,w-.43,base+low,base+high,.57,n,(77,108,130),steel,3,8)
        box_part(mesh,at,.31,w-.31,base+7.82,base+8.94,.63,.03,GRAPHITE,23)
        sign_panel(mesh,at(w/2,base+8.39,.676),n[::2],w-.87,.94,row,rows,GRAPHITE,.026)
        machine_u = w-.68
        level = terrain.height(*at(machine_u,0,1.02)[::2])
        box_part(mesh,at,machine_u-.35,machine_u+.35,level-.08,level+1.77,1.25,.68,(33,94,152),2)
        sign_panel(mesh,at(machine_u,level+1.52,1.267),n[::2],.59,.34,row+1,rows,(39,103,158),.008)
        face(mesh,at,machine_u-.194,machine_u+.199,level+.44,level+1.12,1.256,n,(40,64,80),23)
        face(mesh,at,machine_u-.176,machine_u+.179,level+.433,level+.49,1.276,n,SILVER,2)
        box_part(mesh,at,machine_u-.034,machine_u+.024,level+1.04,level+1.10,1.294,1.247,SILVER,2)

    def bake_opposite(self, mesh, terrain):
        ring = list(self.opposite.exterior.coords)
        center = self.opposite.representative_point()
        base = terrain.height(center.x,center.y)
        for a,b in ((ring[3],ring[0]),(ring[2],ring[3])):
            width,n,at = wall_frame(a,b)
            box_part(mesh,at,-.014,width+.017,base+4.90,base+6.04,.235,-.04,SILVER,1)
            box_part(mesh,at,-.014,width+.017,base+4.75,base+4.92,.261,-.04,(130,139,143),2)
            windows = ((.75,2.20),(3.00,4.85),(5.48,6.75),(7.52,9.57),(10.75,12.92),
                       (13.47,14.51),(15.34,17.00))
            for left,right in windows:
                if right<width-.13:
                    pane(mesh,at,left,right,base+2.48,base+4.51,.052,n,(48,72,85),(120,130,134),
                         divisions=2 if right-left>1.8 else 1,material=8)
            face(mesh,at,.34,width-.30,base+.24,base+1.94,.053,n,(34,42,45),23)
            box_part(mesh,at,.045,width-.035,base+2.01,base+2.32,.19,.01,GRAPHITE,23)
            box_part(mesh,at,.08,width-.08,base+6.35,base+6.39,.043,-.043,GRAPHITE,2)
            for i in range(math.ceil(width/1.76)+1):
                u = width*i/math.ceil(width/1.76)
                box_part(mesh,at,u-.021,u+.021,base+6.0,base+6.39,.032,-.032,GRAPHITE,2)

    def bake(self, mesh, area, terrain, row, rows):
        if area.covers(self.opposite.representative_point()):
            self.bake_opposite(mesh,terrain)
        if not area.covers(self.school.representative_point()):
            return
        self.bake_portal(mesh,terrain,row,rows)
        for segment in self.rails:
            orange_rail(mesh,segment,terrain)
        striped_gate(mesh,self.gate,terrain)
        x,z,h = self.pole
        tow_sign(mesh,ground_frame(x,z,h,terrain),(math.sin(h),0,-math.cos(h)))

        for bay in self.bays:
            terrain_marking(mesh,bay.boundary.buffer(.032),terrain,(150,149,139),.030)
        for x,z,h,model,paint in self.cars:
            resident_car(mesh,ground_frame(x,z,h,terrain),model,paint=paint)
        x,z,h = self.ladder_car
        at = ground_frame(x,z,h,terrain)
        resident_car(mesh,at,2,paint=(36,69,123))
        ladder_rack(mesh,at,2)

        for segment in self.fences:
            length,n,wall = wall_frame(*segment.coords)

            def at(u,y,v):
                x,_,z = wall(u,0,v)
                return x,terrain.height(x,z)+y,z

            count = max(1,round(length/3.46))
            for i in range(count):
                left,right = length*i/count,length*(i+1)/count
                if i%3==1:
                    box_part(mesh,at,left+.12,right-.09,.02,1.76,.10,-.08,(93,102,105),2)
                    for fraction in (.25,.5,.75):
                        u = left+(right-left)*fraction
                        box_part(mesh,at,u-.015,u+.015,.10,1.72,.119,.099,(118,121,119),2)
                else:
                    box_part(mesh,at,left,right,-.19,1.10,.18,-.18,(128,76,59),23)
                    brick_panel(mesh,at,left,right,-.12,1.075,.184,n,(147,85,65))
                    box_part(mesh,at,left,right,1.07,1.15,.202,-.197,(149,119,99),1)
                box_part(mesh,at,left-.14,left+.14,-.12,1.84,.17,-.17,(128,85,68),23)

        rng = Random(521854)
        for patch in parts(self.islands,"Polygon"):
            xmin,zmin,xmax,zmax = patch.bounds
            for _ in range(round(patch.area*3)):
                x,z = rng.uniform(xmin,xmax),rng.uniform(zmin,zmax)
                point = Point(x,z)
                if not patch.covers(point) or patch.boundary.distance(point)<.24:
                    continue
                height = rng.uniform(.49,.85)
                bake_crown(mesh,x,terrain.height(x,z)+height*.70,z,.67,height*.68,rng.random()*math.tau,
                           (61+rng.randrange(24),94+rng.randrange(29),54),7)
