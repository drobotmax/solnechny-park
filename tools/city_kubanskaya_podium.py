"""Rebuild the Stavropolskaya side of Kubanskaya 54 from street panoramas."""

import math
from random import Random

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from city_courtyard import ground_frame, resident_car
from city_facades import face, parts, wall_frame
from city_greenery import PLANE_TREE
from city_kubanskaya_towers import HOUSE_54, brick_panel, pane
from city_public_realm import footprint
from city_scenes import box_part
from city_streets import bake_crown, joined_rings, ring, sign_panel, terrain_marking
from city_terrain import STEP


START = [-252.2,-643.3,-2.62]
SIGNS = (
    dict(name="Подружка",crossStreet="",kind="cosmetics"),
    dict(name="КУЛИНАРИЯ",crossStreet="",kind="culinary"),
    dict(name="ДЕТСКАЯ СТОМАТОЛОГИЯ",crossStreet="",kind="dental"),
)
STONE = (94,62,54)
CAP = (124,126,126)
RAIL = (159,166,166)
FRAME = (48,56,63)
PODIUM_EDGE = 1


def rail(mesh, at, left, right, bottom=.08, height=.96, color=RAIL):
    count = max(1,math.ceil((right-left)/1.53))
    for level in (bottom,height):
        box_part(mesh,at,left,right,level-.022,level+.022,-.032,.032,color,2)
    for i in range(count+1):
        u = left+(right-left)*i/count
        box_part(mesh,at,u-.029,u+.029,-.15,height+.02,-.029,.029,color,2)
    for i in range(1,count*8):
        u = left+(right-left)*i/(count*8)
        box_part(mesh,at,u-.009,u+.009,bottom,height,-.011,.011,color,2)


def shop_window(mesh, at, normal, left, right, low, high, door):
    pane(mesh,at,left,right,low,high,.167,normal,(46,70,78),FRAME,
         divisions=max(2,round((right-left)/1.55)),material=8)
    for y in (low+.88,high-.88):
        face(mesh,at,left,right,y-.027,y+.027,.182,normal,FRAME,2)
    if door is not None:
        pane(mesh,at,door-.84,door+.84,low,low+2.42,.235,normal,(52,76,80),RAIL,material=8)
        for u in (door-.28,door+.28):
            box_part(mesh,at,u-.029,u+.029,low+.85,low+1.17,.29,.232,RAIL,2)
    for i in range(4):
        u = left+(right-left)*(i+.5)/4
        face(mesh,at,u-.24,u+.24,high-.36,high-.318,.178,normal,(173,188,183),2)


def pedestrian_sign(mesh, at, normal):
    yellow,blue,white,ink = (222,226,76),(43,91,157),(227,228,213),(43,51,53)
    box_part(mesh,at,-.044,.044,-.1,2.77,-.044,.044,RAIL,2)
    box_part(mesh,at,-.336,.336,2.18,2.85,.052,-.038,yellow,2)
    face(mesh,at,-.277,.277,2.24,2.80,.055,normal,blue,2)
    mesh.tri((at(-.218,2.30,.061),at(.218,2.30,.061),at(0,2.72,.061)),normal,white,2)
    face(mesh,at,-.023,.024,2.56,2.61,.066,normal,ink)
    mesh.quad([at(-.04,2.55,.068),at(.022,2.546,.068),at(.038,2.425,.068),
               at(-.031,2.426,.068)],normal,ink)
    for a,b in ((-.086,-.013),(.104,.025)):
        mesh.quad([at(a-.018,2.346,.068),at(a+.018,2.346,.068),at(b+.013,2.447,.068),
                   at(b-.014,2.447,.068)],normal,ink)


class KubanskayaPodium:
    def __init__(self, buildings, city, roads, crossings):
        self.shape = next(shape for identity,_,shape in buildings if identity == HOUSE_54)
        ring = list(self.shape.exterior.coords)
        self.width,self.normal,self.at = wall_frame(ring[PODIUM_EDGE],ring[PODIUM_EDGE+1])
        self.heading = math.atan2(self.normal[0],-self.normal[2])
        self.focus = self.shape.buffer(27)
        at = self.at
        self.road = unary_union([shape for shape in roads if shape.intersects(self.focus)])
        occupied = unary_union([shape for _,_,shape in buildings if shape.intersects(self.focus)])
        allowed = city.difference(self.road.union(occupied))
        keep_crossing = unary_union([geometry.buffer(1.05) for geometry in crossings
                                     if geometry.intersects(self.focus)])

        def line(*points):
            return LineString([at(u,0,v)[::2] for u,v in points])

        def strip(left,right,near,far):
            return Polygon([at(u,0,v)[::2] for u,v in (
                (left,near),(right,near),(right,far),(left,far))])

        axis = line((-12,13.8),(-4,13.55),(3,13.05),(11.9,13.2),(20.8,12.95),(24.5,12.35))
        # This last bend brings the public walk back behind the Aquamarine bays.
        self.sidewalk = (*axis.coords,(-238.8,-634.2))
        lower = LineString(self.sidewalk).buffer(1.30,cap_style="flat",join_style="round")
        zebra_to_walk = LineString(((-249.38,-645.24),(-250.95,-644.11),(-251.25,-642.62))).buffer(1.01)
        upper = strip(.56,self.width-.39,.12,10.43)
        west_ramp = line((-6.15,12.30),(-3.9,9.12),(1.65,7.77)).buffer(1.38)
        east_ramp = line((21.9,7.75),(24.8,7.45),(28,8.35)).buffer(1.62)
        plaza_link = line((11.97,13.23),(11.97,9.88)).buffer(.92,cap_style="flat")
        self.walk = unary_union([lower,zebra_to_walk,plaza_link,west_ramp,east_ramp]).intersection(allowed)
        self.apron = upper.intersection(allowed)
        self.parking = strip(1.7,self.width-1.6,3.8,10.36).intersection(self.apron)
        self.stripe = line((-11.8,13.53),(-4,13.28),(3,12.78),(11.9,12.93),(20.8,12.68),
                           (24.5,12.08)).buffer(.145,cap_style="flat").intersection(lower)

        self.retaining = [(1.0,10.83),(13.1,self.width-1.6)]
        guard = [line((left,10.62),(right,10.62)).buffer(.24,cap_style="flat")
                 for left,right in self.retaining]

        # Reserve the zebra, the two ends of the frontage and every shop staircase.
        hedge = line((-.15,15.77),(10.64,15.73),(13.65,15.5),(22.5,15.28))
        hedge_clear = keep_crossing.union(zebra_to_walk.buffer(.52)).union(self.road.buffer(.25))
        self.hedges = [part for part in parts(hedge.difference(hedge_clear),"LineString") if part.length>1]
        fence = line((-1.7,17.41),(22.65,17.14))
        clearance = keep_crossing.union(zebra_to_walk.buffer(.56)).union(self.road.buffer(.23))
        self.street_fences = [part for part in parts(fence.difference(clearance),"LineString") if part.length>1]
        self.cars, self.bays = [], []
        for u,v,model,color in ((4.11,7.48,2,(96,103,109)),(9.12,7.53,1,(170,176,178)),
                                (18.9,6.83,1,(219,221,214)),(22.7,3.54,0,(56,61,67))):
            x,_,z = at(u,0,v)
            heading = self.heading-math.pi/2
            bay = footprint(x,z,heading,1.20,2.29)
            if self.apron.covers(bay):
                car = footprint(x,z,heading,.94,2.23)
                self.cars.append((x,z,heading,model,color,car))
                self.bays.append(bay)
        self.doors = (4.38,12.20,19.73,None)
        self.steps = [(u-1.42,u+1.42) for u in self.doors if u is not None]
        self.ramp = (self.steps[1][1],self.steps[2][0])
        self.bollards = [Point(at(u,0,v)[::2]) for u,v in ((7.1,5.25),(13.88,5.56),(17.12,5.47),(21.72,5.15))]
        self.zebra_sign = Point(-251.14,-645.75)
        self.solids = [*guard,strip(*self.ramp,1.28,2.82),
                       *(strip(left,right,.15,2.82) for left,right in self.steps),
                       *(point.buffer(.29) for point in self.bollards),self.zebra_sign.buffer(.20),
                       *(path.buffer(.62,cap_style="flat") for path in self.hedges),
                       *(path.buffer(.12,cap_style="flat") for path in self.street_fences),
                       *(car[-1] for car in self.cars)]
        self.planter = strip(self.width-.30,self.width+3.1,3.15,5.2).intersection(allowed)
        if self.planter.area>.8:
            self.solids.append(self.planter)

    def grade(self, terrain):
        # Lift the apron without moving any vertices that influence road
        # triangles. The local slopes merge back into the existing sidewalk.
        terrace = LineString((self.at(1.2,0,3.6)[::2],self.at(23.7,0,3.6)[::2])).buffer(4.7)
        for x in range(-272,-237,STEP):
            for z in range(-640,-618,STEP):
                p = Point(x,z)
                if terrace.covers(p) and p.distance(self.road)>STEP*math.sqrt(2):
                    row,col = int((z-terrain.z0)/STEP),int((x-terrain.x0)/STEP)
                    terrain.grid[row,col] += 56

    def vegetation(self, trees):
        space = self.walk.union(self.apron)
        trees[:] = [site for site in trees if not space.buffer(.36).covers(Point(site[:2]))]
        for u,v,h in ((.54,16.0,15.4),(4.36,16.4,12.2),(8.44,15.98,15.7),(15.16,15.72,14.4),
                      (19.8,15.65,13.8),(24.76,14.62,13.6)):
            x,_,z = self.at(u,0,v)
            trunk = Point(x,z)
            if space.distance(trunk)>.60 and self.road.distance(trunk)>.63 and trunk.distance(self.zebra_sign)>1.7:
                trees[:] = [site for site in trees if math.hypot(site[0]-x,site[1]-z)>2.9]
                trees.append((x,z,h,PLANE_TREE))

    def bake(self, mesh, area, terrain, row, patrik_row, rows):
        center = self.shape.representative_point()
        if not area.covers(center):
            return
        at,normal,width = self.at,self.normal,self.width
        base = terrain.height(center.x,center.y)
        band = base+4.32
        facade_top = base+7.82
        sill = terrain.height(*at(width*.52,0,.60)[::2])+.54
        brick_panel(mesh,at,.01,width-.01,base-1.2,band,.052,normal,STONE)
        columns = (.18,7.62,15.09,21.82,width-.16)
        for left,right,door in zip(columns,columns[1:],self.doors):
            shop_window(mesh,at,normal,left+.38,right-.32,sill,band-.44,door)
        for u in columns:
            box_part(mesh,at,max(0,u-.28),min(width,u+.31),base-.28,band-.15,.331,.040,STONE,23)
        box_part(mesh,at,0,width,band-.46,band-.28,1.26,.028,(133,132,124),1)
        for left,right,sign in ((.18,5.96,row+1),(5.96,15.42,patrik_row),(15.42,width-.19,row)):
            sign_panel(mesh,at((left+right)/2,band-.108,1.25),normal[::2],
                       right-left,.62,sign,rows,FRAME,.044)
        box_part(mesh,at,0,width,band+.15,facade_top+.15,1.17,-.11,FRAME,23)
        for lower,upper in ((.22,1.05),(1.13,1.96),(2.04,2.89),(2.97,3.43)):
            pane(mesh,at,.065,width-.065,band+lower,band+upper,1.203,normal,(48,72,86),
                 FRAME,divisions=10,material=8)
        box_part(mesh,at,0,width,facade_top-.12,facade_top+.68,1.27,-.13,(72,81,87),23)
        sign_panel(mesh,at(width*.317,facade_top+.295,1.30),normal[::2],
                   width*.61,.53,row+2,rows,FRAME,.028)

        for left,right in self.steps:
            grade = terrain.height(*at((left+right)/2,0,2.70)[::2])
            for i in range(5):
                v = 2.82-i*.35
                y = grade+(sill-grade)*(i+1)/5
                box_part(mesh,at,left,right,grade-.28,y,v,v-.36,STONE,1)
                box_part(mesh,at,left,right,y-.019,y-.004,v+.012,v-.05,(150,142,134),1)
            box_part(mesh,at,left,right,grade-.28,sill,1.08,.14,STONE,1)
            for u in (left+.08,right-.08):
                def ramp(s,h,v):
                    return at(s,h+grade+(sill-grade)*(2.82-v)/1.74,v)
                for v in (1.10,1.92,2.73):
                    box_part(mesh,ramp,u-.024,u+.024,0,.86,v-.024,v+.024,RAIL,2)
                box_part(mesh,ramp,u-.024,u+.024,.82,.872,2.79,1.08,RAIL,2)

        left,right = self.ramp
        end = terrain.height(*at(right,0,2.05)[::2])+.035
        def storefront_ramp(u,h,v):
            high = sill+(end-sill)*(u-left)/(right-left)
            return at(u,high+h,2.79+v)
        box_part(mesh,storefront_ramp,left,right,-.20,0,-1.51,.028,STONE,23)
        rail(mesh,storefront_ramp,left,right,bottom=.28,height=.89)

        for left,right in self.retaining:
            def cap(u,h,v):
                x,_,z = at(u,0,10.62+v)
                crown = terrain.height(*at(u,0,7.50)[::2])+.06
                return x,crown+h,z

            for i in range(math.ceil((right-left)/2.1)):
                a = left+i*2.1
                b = min(right,a+2.1)
                box_part(mesh,cap,a,b,-.88,0,.20,-.20,(73,76,78),23)
                box_part(mesh,cap,a,b,-.035,.037,.239,-.24,CAP,1)
            rail(mesh,cap,left,right)
        for part in self.street_fences:
            span,_,wall = wall_frame(*part.coords)
            def ground(u,h,v):
                x,_,z = wall(u,0,v)
                return x,terrain.height(x,z)+h,z
            rail(mesh,ground,0,span,bottom=.18,height=.80,color=(68,81,76))

        terrain_marking(mesh,self.stripe,terrain,(149,119,108),.026)
        for i,bay in enumerate(self.bays):
            terrain_marking(mesh,bay.boundary.buffer(.039),terrain,(196,191,173),.038)
            x,z,heading,model,color,_ = self.cars[i]
            resident_car(mesh,ground_frame(x,z,heading,terrain),model,paint=color)
        for point in self.bollards:
            x,z = point.x,point.y
            y = terrain.height(x,z)
            edge = ring(x,y-.07,z,.29,0,10)
            shoulder = ring(x,y+.13,z,.25,0,10)
            crown = ring(x,y+.241,z,.11,0,10)
            joined_rings(mesh,edge,shoulder,0,(179,156,98),1)
            joined_rings(mesh,shoulder,crown,0,(193,171,109),1,.38)
            for j in range(len(crown)):
                mesh.tri((crown[(j+1)%10],crown[j],(x,y+.26,z)),(0,1,0),(199,178,116),1)
        at_sign = ground_frame(self.zebra_sign.x,self.zebra_sign.y,self.heading,terrain)
        pedestrian_sign(mesh,at_sign,normal)

        rng = Random(54033)
        for hedge in self.hedges:
            count = math.ceil(hedge.length/.64)
            for i in range(count):
                p = hedge.interpolate((i+.5)*hedge.length/count)
                y = terrain.height(p.x,p.y)
                leaf = (64+rng.randrange(16),100+rng.randrange(24),57+rng.randrange(12))
                bake_crown(mesh,p.x,y+.61,p.y,.74,rng.uniform(.38,.47),rng.uniform(0,math.tau),leaf,7)
                bake_crown(mesh,p.x+.11,y+1.02,p.y-.15,.57,rng.uniform(.21,.30),rng.uniform(0,math.tau),leaf,7)
        if self.planter.area>.8:
            terrain_marking(mesh,self.planter,terrain,(97,75,60),.025)
            for i in range(5):
                p = Point(at(width-.10+i*.63,0,4.14)[::2])
                if self.planter.covers(p):
                    y = terrain.height(p.x,p.y)
                    bake_crown(mesh,p.x,y+.38,p.y,.46,.39,i*.93,(94,130,68),7)
