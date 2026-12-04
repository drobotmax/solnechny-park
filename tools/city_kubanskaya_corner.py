"""Rebuild the corner shops and street entrance at Kubanskaya 54."""

import math
from random import Random

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring, unary_union
from shapely.strtree import STRtree

from city_courtyard import ground_frame, resident_car
from city_facades import face, parts, wall_frame
from city_kubanskaya import station
from city_kubanskaya_podium import FRAME, RAIL, STONE, pedestrian_sign, rail, shop_window
from city_kubanskaya_towers import brick_panel, pane
from city_public_realm import footprint
from city_scenes import box_part
from city_streets import bake_crown, crossing_markings, sign_panel, terrain_marking


START = [-275.67,-651.47,-2.61]
FAMILY, PHARMACY, CLINIC, MAGNIT, GROCERY, ADDRESS = range(6)
SIGNS = (
    dict(name="СЕМЕЙНЫЕ ТРАДИЦИИ",crossStreet="",kind="dental"),
    dict(name="ДЕТСКАЯ АПТЕКА",crossStreet="",kind="pharmacy-front"),
    dict(name="ДЕТСКАЯ",crossStreet="ПОЛИКЛИНИКА",kind="clinic-front"),
    dict(name="МАГНИТ",crossStreet="КОСМЕТИК",kind="magnit"),
    dict(name="СОЛНЕЧНЫЙ",crossStreet="24 ЧАСА",kind="corner-grocery"),
    dict(name="54",crossStreet="КУБАНСКАЯ",kind="address"),
)
ORANGE = (187,83,43)


def orange_rail(mesh, edge, terrain):
    length,_,wall = wall_frame(*edge.coords)

    def at(u,y,v):
        x,_,z = wall(u,0,v)
        return x,terrain.height(x,z)+y,z

    for y in (.31,.61):
        box_part(mesh,at,0,length,y-.022,y+.025,.031,-.031,ORANGE,2)
    count = math.ceil(length/1.82)
    for i in range(count+1):
        u = length*i/count
        box_part(mesh,at,u-.038,u+.038,-.18,.655,.038,-.038,ORANGE,2)
        box_part(mesh,at,u-.04,u+.04,.651,.68,.04,-.04,RAIL,2)


def striped_gate(mesh, edge, terrain):
    length,_,wall = wall_frame(*edge.coords)
    grade = terrain.height(*edge.coords[0])

    def at(u,y,v):
        return wall(u,grade+y,v)

    box_part(mesh,at,-.13,.13,-.09,.83,.145,-.143,ORANGE,23)
    box_part(mesh,at,.04,length,.703,.807,.036,-.036,(215,212,197),2)
    for i in range(7):
        start = .12+i*(length-.20)/7
        box_part(mesh,at,start,start+.24,.70,.81,.039,-.039,(162,44,47),2)


def step_entry(mesh, at, terrain, u, width, sill):
    grade = terrain.height(*at(u,0,2.50)[::2])
    for i in range(5):
        run = 2.67-i*.324
        top = grade+(sill-grade)*(i+1)/5
        box_part(mesh,at,u-width,u+width,grade-.24,top,run,run-.331,STONE,1)
        box_part(mesh,at,u-width,u+width,top-.026,top-.011,run+.009,run-.057,(151,143,130),1)
    box_part(mesh,at,u-width,u+width,grade-.24,sill,1.055,.15,STONE,1)
    for s in (u-width+.055,u+width-.055):
        def slope(x,h,v):
            return at(x,h+grade+(sill-grade)*(2.67-v)/1.62,v)
        for v in (1.13,1.82,2.59):
            box_part(mesh,slope,s-.026,s+.026,0,.91,v-.026,v+.026,RAIL,2)
        box_part(mesh,slope,s-.028,s+.028,.86,.916,2.63,1.08,RAIL,2)


def paint_crossing_pole(mesh, at, normal):
    pedestrian_sign(mesh,at,normal)
    box_part(mesh,at,-.043,.043,2.65,4.27,-.043,.043,RAIL,2)
    border = (151,62,55)
    mesh.tri((at(-.298,3.55,.058),at(.298,3.55,.058),at(0,2.99,.058)),normal,border,2)
    mesh.tri((at(-.218,3.486,.062),at(.218,3.486,.062),at(0,3.09,.062)),
             normal,(224,218,206),2)
    box_part(mesh,at,-.395,.395,3.75,4.10,.062,-.037,(40,93,152),2)
    face(mesh,at,-.165,.272,3.901,3.949,.069,normal,(228,233,221),2)
    mesh.tri((at(-.142,3.823,.07),at(-.142,4.018,.07),at(-.299,3.924,.07)),
             normal,(228,233,221),2)
    box_part(mesh,at,-.179,.179,1.26,2.10,.19,.053,(52,59,61),23)
    for y,color,material in ((1.96,(77,46,43),2),(1.682,(235,157,48),77),(1.405,(56,77,64),2)):
        lens = [(math.cos(i*math.tau/10)*.087,math.sin(i*math.tau/10)*.087) for i in range(10)]
        for a,b in zip(lens,lens[1:]+lens[:1]):
            mesh.tri((at(0,y,.194),at(a[0],y+a[1],.194),at(b[0],y+b[1],.194)),normal,color,material)
        box_part(mesh,at,-.127,.127,y+.098,y+.131,.258,.139,(54,60,61),2)


class KubanskayaCorner:
    def __init__(self, buildings, city, road_areas, roads, crossing_masks, podium):
        self.shape = podium.shape
        ring = list(self.shape.exterior.coords)
        self.width,self.normal,self.at = wall_frame(ring[0],ring[1])
        self.heading = math.atan2(self.normal[0],-self.normal[2])
        self.join = wall_frame(self.at(self.width,0,1.203)[::2],podium.at(0,0,1.203)[::2])
        local = substring(roads.axis,14.4,105.5)
        polygon = local.buffer(27)
        road = unary_union([g.intersection(polygon) for g in road_areas if g.intersects(polygon)])
        buildings = [g for _,_,g in buildings if g.intersects(polygon)]
        cross = unary_union([g for g in crossing_masks if g.intersects(polygon)])
        dry = polygon.intersection(city).difference(unary_union([road,*buildings]))
        at,w = self.at,self.width

        def apron(left,right,near,far):
            return Polygon([at(u,0,v)[::2] for u,v in (
                (left,near),(right,near),(right,far),(left,far))])

        self.entries = ((11.5,.97),(20.5,1.22),(28.8,1.35),(36.55,1.43),(44.55,1.82))
        south_side = substring(roads.axis,23,105).offset_curve(-9.18)
        connector = LineString([podium.sidewalk[0],(-275.67,-651.47),*south_side.coords])
        branches = [
            LineString(((-275.67,-651.47),(-273.14,-650.90),(-271.54,-647.41))),
            LineString(((-298.3,-645.2),(-297.82,-641.87),at(19.2,0,3.9)[::2])),
        ]
        self.walk = unary_union([connector.buffer(1.13,cap_style="flat"),
                                 *(path.buffer(1.02,cap_style="flat") for path in branches)]).intersection(dry)
        self.front_walk = apron(.3,w-.15,.08,4.4).intersection(dry)
        self.parking_front = apron(4.0,w+1.65,4.41,12.85).intersection(dry)
        branch_zebra = LineString(((-275.67,-661.18),(-273.68,-655.58)))
        self.zebra = unary_union(crossing_markings([(branch_zebra,3.20)],[road]))
        self.walk = self.walk.union(branch_zebra.buffer(1.28).intersection(dry))
        clear = unary_union([road.buffer(.29),self.walk.buffer(.33),self.front_walk,
                             self.zebra.buffer(2.1),cross.buffer(1.5),*buildings,*podium.solids])
        keep = STRtree([clear])

        self.cars, self.bays = [], []
        colors = ((171,176,178),(224,221,214),(75,80,85),(118,128,134),(45,64,78))
        for station_index,d in enumerate((26.9,32.4,38.2,44.0,50.4,57.2,63.3,69.4,76.4,83.5,89.7,96.1)):
            for side in (-1,1):
                if (side==1 and d>=44) or (side==-1 and d==50.4):
                    continue
                x,z,h = station(roads.axis,d,side*6.37)
                h += math.pi*(side<0)
                bay = footprint(x,z,h,1.24,2.47)
                if dry.covers(bay) and not len(keep.query(bay,predicate="intersects")):
                    self.bays.append(bay)
                    if (station_index+side)%5!=1:
                        car = footprint(x,z,h,.92,2.25)
                        self.cars.append((x,z,h,station_index%4,colors[(station_index+2*side)%len(colors)],car))
        for u,v,model,color in ((14.3,8.0,1,(214,220,220)),(22.7,8.3,2,(148,154,156)),
                                (30.55,7.88,1,(219,221,217)),(42.4,7.6,3,(218,219,210))):
            x,_,z = at(u,0,v)
            h = self.heading+math.pi/2
            bay = footprint(x,z,h,1.20,2.38)
            if self.parking_front.covers(bay) and not bay.intersects(self.walk):
                self.bays.append(bay)
                self.cars.append((x,z,h,model,color,footprint(x,z,h,.93,2.24)))
        self.parking = unary_union([self.parking_front,*(bay.buffer(.11) for bay in self.bays)])

        shrubs = apron(37.8,w-1.10,13.18,15.95).intersection(dry).difference(self.walk.buffer(.23))
        self.green = shrubs.difference(clear)
        rail_axis = substring(roads.axis,25,103).offset_curve(-7.65)
        rail_clear = unary_union([road.buffer(.29),self.walk.buffer(.10),self.zebra.buffer(2.1),
                                  cross.buffer(1.5),*buildings,*podium.solids])
        rails = [part for part in parts(rail_axis.difference(rail_clear),"LineString") if part.length>2.7]
        self.rail_segments = [LineString((a,b)) for part in rails for a,b in zip(part.coords,part.coords[1:])
                              if math.dist(a,b)>2]
        self.pole = Point(-273.05,-654.58)
        _,_,self.pole_heading = station(roads.axis,18)
        self.gate = LineString(((-276.20,-646.68),(-271.98,-647.69)))
        self.stops = [Point(at(u,0,3.41)[::2]) for u in (31.7,40.5,47.02)]
        self.solids = [*(apron(u-half,u+half,.11,2.68) for u,half in self.entries),
                       apron(5.5,10.51,.068,1.56),
                       *(point.buffer(.29) for point in self.stops),
                       *(bay[-1] for bay in self.cars),
                       *(rail.buffer(.125,cap_style="flat") for rail in self.rail_segments),
                       self.pole.buffer(.18),self.gate.buffer(.135,cap_style="flat"),self.green.buffer(-.15)]
        self.solids = [s for s in self.solids if not s.is_empty]

        # The hatched area belongs to Stavropolskaya and leaves both zebras clear.
        center = LineString(((-268.83,-664.39),(-254.30,-655.69)))
        zebra_clear = cross.union(self.zebra).buffer(.35)
        hatch = center.buffer(3.63,cap_style="flat").intersection(road).difference(zebra_clear)
        self.hatch = unary_union([hatch.boundary.buffer(.039),
            *[LineString(((x,-668),(x+side*22,-648))).buffer(.046,cap_style="flat").intersection(hatch)
              for x in range(-289,-240,3) for side in (-1,1)]]).intersection(road).difference(zebra_clear)

    def vegetation(self, trees):
        for x,z,h in ((-274.06,-646.59,7.7),(-281.21,-645.05,9.1),(-298.21,-641.12,8.6),
                      (-317.93,-640.15,8.25),(-342.98,-645.41,10.8)):
            p = Point(x,z)
            if self.walk.distance(p)>.7 and self.parking.distance(p)>.64:
                trees[:] = [tree for tree in trees if math.hypot(tree[0]-x,tree[1]-z)>3.10]
                trees.append((x,z,h,3))

    def bake(self, mesh, area, terrain, row, bakery_row, rows):
        center = self.shape.representative_point()
        if not area.covers(center):
            return
        at,n,w = self.at,self.normal,self.width
        base = terrain.height(center.x,center.y)
        top = base+4.32
        shops = ((.3,5.31,None,0),(5.4,16.3,11.50,bakery_row),(16.4,24.65,20.50,row+GROCERY),
                 (24.75,34.49,28.80,row+MAGNIT),(38.55,w,44.55,row+PHARMACY))
        for left,right,door,sign in shops:
            grade = terrain.height(*at((left+right)*.5,0,.66)[::2])
            sill = grade+(.72 if door and door>34 else .54)
            brick_panel(mesh,at,left,right,grade-.36,top-.215,.056,n,STONE)
            shop_window(mesh,at,n,left+.26,right-.24,sill,top-.40,door)
            for u in (left+.17,right-.17):
                box_part(mesh,at,u-.17,u+.17,grade-.13,top-.28,.39,.066,STONE,23)
            if door==11.50:
                box_part(mesh,at,left,right,top-.24,top+.035,.89,.059,(215,214,199),1)
                sign_panel(mesh,at(12.05,top-.37,.874),n[::2],4.63,.43,sign,rows,FRAME,.035)
                box_part(mesh,at,5.50,10.51,grade-.29,sill,1.56,.068,STONE,1)
                for u in (6.28,7.36,8.48):
                    face(mesh,at,u-.34,u+.34,sill+.28,sill+.57,.194,n,(171,131,55),2)
                    face(mesh,at,u-.32,u+.31,sill+.32,sill+.37,.197,n,(232,190,69),77)
                length,_,rail_at = wall_frame(at(left+.1,0,1.52)[::2],at(door-.99,0,1.52)[::2])
                rail(mesh,lambda u,y,v:rail_at(u,sill+y,v),0,length,bottom=.07,height=.90)
            elif sign:
                sign_panel(mesh,at((left+right)/2,top-.13,1.254),n[::2],
                           right-left-.06,.72,sign,rows,FRAME,.043)
            if door is not None:
                half = next(half for u,half in self.entries if u==door)
                step_entry(mesh,at,terrain,door,half,sill)
        for left,right,sign in ((24.78,34.48,CLINIC),(38.53,w,FAMILY)):
            box_part(mesh,at,left,right,top+.17,base+8.5,1.17,-.07,FRAME,23)
            for lo,hi in ((.33,1.19),(1.24,2.17),(2.24,3.18)):
                pane(mesh,at,left+.064,right-.064,top+lo,top+hi,1.203,n,(52,82,102),FRAME,
                     divisions=round((right-left)/1.58),material=8)
            box_part(mesh,at,left,right,base+7.61,base+8.48,1.27,-.1,(67,76,83),23)
            sign_panel(mesh,at((left+right)*.5,base+8.037,1.31),n[::2],right-left-.5,.69,row+sign,rows,FRAME,.028)
        span,normal,join = self.join
        if span>.08:
            box_part(mesh,join,-.022,span+.022,top-.46,base+8.5,.047,-1.23,FRAME,23)
            for lo,hi in ((.34,1.16),(1.24,2.15),(2.25,3.19)):
                pane(mesh,join,.022,span-.022,top+lo,top+hi,.055,normal,(52,82,102),FRAME,1,8)
        entry = 36.55
        sill = terrain.height(*at(entry,0,.35)[::2])+.63
        brick_panel(mesh,at,34.54,38.47,sill-.75,top+.32,.049,n,(120,86,72))
        box_part(mesh,at,34.56,38.45,top-.43,top-.16,1.16,.06,FRAME,23)
        pane(mesh,at,entry-.87,entry+.87,sill,sill+2.11,.16,n,(52,68,72),RAIL,2,8)
        sign_panel(mesh,at(entry,top-.85,.249),n[::2],.70,.46,row+ADDRESS,rows,FRAME,.021)
        step_entry(mesh,at,terrain,entry,1.43,sill)
        cross_u = w-.88
        face(mesh,at,cross_u-.19,cross_u+.19,top-.205,top-.105,1.307,n,(212,113,139),2)
        face(mesh,at,cross_u-.053,cross_u+.053,top-.33,top+.014,1.31,n,(212,113,139),2)

        for bay in self.bays:
            terrain_marking(mesh,bay.boundary.buffer(.036),terrain,(181,176,160),.035)
        for x,z,h,model,color,_ in self.cars:
            resident_car(mesh,ground_frame(x,z,h,terrain),model,paint=color)
        for edge in self.rail_segments:
            orange_rail(mesh,edge,terrain)
        striped_gate(mesh,self.gate,terrain)
        for p in self.stops:
            at_stop = ground_frame(p.x,p.y,self.heading,terrain)
            box_part(mesh,at_stop,-.25,.25,-.085,.19,.245,-.245,(173,147,78),1)

        rng = Random(54116)
        for patch in parts(self.green,"Polygon"):
            center = patch.representative_point()
            x,z = center.x,center.y
            if patch.area>1.3:
                y = terrain.height(x,z)
                bake_crown(mesh,x,y+1.23,z,.93,.74,.53,(65,106,65),8)
                for i in range(4):
                    angle = .53+i*math.tau/4
                    bake_crown(mesh,x+.48*math.cos(angle),y+.86,z+.48*math.sin(angle),
                               .66,.49,angle,(74+i*6,109+i*4,63),7)
            for _ in range(round(patch.area*1.35)):
                px,pz = x+rng.uniform(-2.2,2.2),z+rng.uniform(-1.35,1.35)
                if patch.covers(Point(px,pz)):
                    h = rng.uniform(.38,.93)
                    bake_crown(mesh,px,terrain.height(px,pz)+h*.65,pz,.72,h*.54,rng.uniform(0,math.tau),
                               (64+rng.randrange(21),105+rng.randrange(21),61),7)
        at_sign = ground_frame(self.pole.x,self.pole.y,self.pole_heading,terrain)
        facing = (math.sin(self.pole_heading),0,-math.cos(self.pole_heading))
        paint_crossing_pole(mesh,at_sign,facing)
        terrain_marking(mesh,self.zebra,terrain,(219,215,200),.041)
        terrain_marking(mesh,self.hatch,terrain,(179,150,82),.037)
