"""Play areas, planting and residential parking in the Selezneva courtyards."""

import math
from random import Random

from shapely.geometry import LineString, Point
from shapely.ops import nearest_points, unary_union
from shapely.strtree import STRtree

from city_beetle import panel, round_part
from city_public_realm import bench, footprint
from city_scenes import box_part, frame
from city_streets import bake_crown, terrain_marking


YARDS = (
    (-997,-1720,.4191, (116,123,110), (
        ("tower",-2.45,2.0,.07), ("swings",1.3,-3.85,0), ("bench",-4.55,-2.4,math.pi/2),
    )),
    (-970,-1671,.4191, (144,118,98), (
        ("climber",-2.6,3.2,.12), ("sandpit",2.3,-3.26,0),
        ("seesaw",-2.85,-3.4,.22), ("bench",-4.65,.3,math.pi/2),
    )),
)
PIECES = {
    "tower":(1.0,2.57,.56), "swings":(2.42,.98,0), "climber":(1.74,1.25,0),
    "sandpit":(1.70,1.27,0), "seesaw":(1.69,.55,0), "bench":(1.05,.48,0),
}
# The reference points are on the courtyard road axes; bays sit beside them.
PARKING = (
    (-1054.61,-1692.84,.4077,(0,1)),
    (-982.23,-1722.56,.4205,(2,3)),
    (-963.52,-1640.40,.4303,(1,0)),
    (-957.63,-1729.96,1.9965,(3,2)),
)
GARDENS = (
    (-1005.9,-1727.7,.50),(-1006.5,-1722.7,.30),(-1002.4,-1713.5,.58),
    (-1017.8,-1689.3,.42),(-1024.4,-1676.4,.58),(-1034.1,-1647.8,.23),
    (-1047.1,-1643.3,.43),(-973.3,-1680.9,.45),(-967.2,-1660.6,.47),
    (-981.1,-1649.4,.40),(-981.8,-1635.2,.80),(-954.2,-1695.5,.72),
    (-971.6,-1730.6,1.90),(-932.0,-1722.0,1.90),(-943.2,-1763.1,1.96),
)

TEAL, OCHRE, RED, BLUE = (63,131,133),(221,161,68),(171,76,62),(68,103,156)


def ground_frame(x,z,heading,terrain):
    flat = frame(x,0,z,heading)

    def at(u,y,v):
        x,_,z = flat(u,0,v)
        return (x,terrain.height(x,z)+y,z)

    return at


def slide_tower(mesh, at, variant):
    timber=(144,101,70)
    for u in (-.72,.72):
        for v in (-.64,.64):
            box_part(mesh,at,u-.07,u+.07,-.09,2.34,v+.07,v-.07,timber,1)
    box_part(mesh,at,-.80,.80,1.12,1.28,.72,-.72,TEAL)
    for u in (-.76,.76):
        box_part(mesh,at,u-.045,u+.045,1.31,1.95,.58,-.58,TEAL)
        box_part(mesh,at,u-.065,u+.065,1.93,2.01,.70,-.70,BLUE)
    for side in (-1,1):
        panel(mesh,[at(0,2.85,-.83),at(side*.97,2.33,-.83),
                    at(side*.97,2.33,.83),at(0,2.85,.83)],at(0,2.20,0),OCHRE,1)
    for i in range(5):
        v=-1.85+i*.25
        h=.18+i*.23
        box_part(mesh,at,-.40,.40,h-.06,h,v+.13,v-.13,BLUE,2)

    def stairs(u,y,v):
        return at(u,y+.12+(v+1.85)*.92,v)

    for u in (-.35,.35):
        box_part(mesh,stairs,u-.045,u+.045,-.08,.02,-.69,-1.96,timber,1)
        box_part(mesh,stairs,u-.031,u+.031,.55,.615,-.73,-1.86,TEAL,2)
        for v in (-1.84,-1.34,-.85):
            box_part(mesh,stairs,u-.026,u+.026,.027,.58,v+.034,v-.034,TEAL,2)
    slide=((.60,1.22),(1.05,1.13),(2.55,.25),(3.10,.14))
    for (a,y),(b,h) in zip(slide,slide[1:]):
        panel(mesh,[at(-.34,y,a),at(.34,y,a),at(.36,h,b),at(-.36,h,b)],
              at(0,-.8,1.8),RED,2)
        for side in (-1,1):
            panel(mesh,[at(side*.34,y,a),at(side*.36,h,b),at(side*.36,h+.13,b),
                        at(side*.34,y+.13,a)],at(0,0,1.8),OCHRE)


def swings(mesh,at,variant):
    for u in (-2.15,2.15):
        for side in (-1,1):
            lo,hi = side*.84,side*.08
            lower = [at(u+s,-.11,lo+d) for s,d in ((-.064,-.064),(.064,-.064),(.064,.064),(-.064,.064))]
            upper = [at(u+s,2.42,hi+d) for s,d in ((-.064,-.064),(.064,-.064),(.064,.064),(-.064,.064))]
            for i in range(4):
                j=(i+1)%4
                panel(mesh,[lower[i],lower[j],upper[j],upper[i]],at(u,1.2,(lo+hi)/2),TEAL,2)
    box_part(mesh,at,-2.43,2.43,2.39,2.55,.11,-.11,BLUE,2)
    for u,color in ((-1.10,RED),(1.10,OCHRE)):
        for s in (-.29,.29):
            box_part(mesh,at,u+s-.015,u+s+.015,.53,2.40,.016,-.016,(141,147,143),2)
        box_part(mesh,at,u-.36,u+.36,.49,.58,.22,-.22,color)


def climber(mesh,at,variant):
    for u in (-1.50,1.50):
        for v in (-.97,.97):
            box_part(mesh,at,u-.048,u+.048,-.11,1.92,v+.048,v-.048,RED,2)
    for v in (-.97,.97):
        box_part(mesh,at,-1.62,1.62,1.85,1.96,v+.06,v-.06,TEAL,2)
    for u in (-1.43,-.95,-.47,0,.47,.95,1.43):
        box_part(mesh,at,u-.043,u+.043,1.88,1.97,1.02,-1.02,OCHRE,2)
    for sign in (-1,1):
        u=1.5*sign
        for h in (.28,.63,.98,1.33,1.68):
            box_part(mesh,at,u-.037,u+.037,h,h+.079,.99,-.99,BLUE,2)


def sandpit(mesh,at,variant):
    sand,wood=(190,160,119),(155,111,75)
    box_part(mesh,at,-1.60,1.60,-.12,.073,1.18,-1.18,sand)
    for u in (-1.61,1.61):
        box_part(mesh,at,u-.072,u+.072,-.10,.27,1.22,-1.22,wood,1)
    for v in (-1.17,1.17):
        box_part(mesh,at,-1.56,1.56,-.11,.25,v+.075,v-.075,wood,1)
    for u,v in ((-1.16,-.95),(1.16,.95)):
        box_part(mesh,at,u-.42,u+.42,.24,.31,v+.33,v-.33,TEAL,1)


def seesaw(mesh,at,variant):
    box_part(mesh,at,-.16,.16,-.10,.61,.23,-.23,TEAL,2)

    def tilted(u,y,v):
        return at(u,y+.61+u*.16,v)

    box_part(mesh,tilted,-1.65,1.65,-.035,.035,.16,-.16,OCHRE)
    for u in (-1.37,1.37):
        box_part(mesh,tilted,u-.23,u+.23,.034,.105,.23,-.23,RED)
        handle=u-math.copysign(.34,u)
        box_part(mesh,tilted,handle-.031,handle+.031,.03,.35,.042,-.042,BLUE,2)
        box_part(mesh,tilted,handle-.044,handle+.044,.31,.39,.22,-.22,BLUE,2)


PLAY_MESHES = {"tower":slide_tower, "swings":swings, "climber":climber,
               "sandpit":sandpit, "seesaw":seesaw, "bench":bench}


CAR_PROFILES = (
    # Paint, half-width, nose, tail, roof height, front and rear of roof.
    ((65,87,113),.81,1.88,1.76,1.41,.48,-1.04),
    ((173,174,166),.88,2.22,2.15,1.39,.33,-.82),
    ((167,118,65),.86,2.16,2.04,1.54,.48,-1.46),
    ((111,130,114),.90,2.19,2.13,1.71,.56,-1.44),
)


def resident_car(mesh,at,model,paint=None):
    body,w,front,tail,roof,nose_roof,tail_roof = CAR_PROFILES[model]
    body = body if paint is None else paint
    glass,tire=(55,77,85),(39,42,42)
    profiles=((-tail,.78,.53),(-tail+.18,.97,.72),(-tail+.46,1,.77),
              (front-.72,1,.78),(front-.18,.93,.68),(front,.78,.54))
    sections=[]
    for v,s,y in profiles:
        sections.append([at(u*w*s,h,v) for u,h in ((-.85,.24),(.85,.24),(1,.40),(.98,y),
                                                     (-.98,y),(-1,.40))])
    for i,(rear,nose) in enumerate(zip(sections,sections[1:])):
        mid=(profiles[i][0]+profiles[i+1][0])/2
        for j in range(len(rear)):
            k=(j+1)%len(rear)
            panel(mesh,[rear[j],rear[k],nose[k],nose[j]],at(0,.40,mid),body,2)
    for i in (0,-1):
        section=sections[i]
        center=at(0,.43,profiles[i][0])
        for j in range(len(section)):
            panel(mesh,[center,section[j],section[(j+1)%len(section)]],at(0,.43,0),body,2)
    rear=-tail+.23 if model in (0,2,3) else -tail+.71
    def window_band(span,y,near,far):
        return [at(-span,y,near),at(span,y,near),at(span,y,far),at(-span,y,far)]

    lower=window_band(w*.90,.762,.98,rear)
    upper=window_band(w*.73,roof,nose_roof,tail_roof)
    for i in range(4):
        j=(i+1)%4
        panel(mesh,[lower[i],lower[j],upper[j],upper[i]],at(0,1,0),glass,3)
    box_part(mesh,at,-w*.74,w*.74,roof-.018,roof+.047,nose_roof,tail_roof,body,2)
    for side in (-1,1):
        edge=sorted((side*w*.91,side*w*.94))
        box_part(mesh,at,*edge,.751,.787,.81,rear+.1,body,2)
        pillars=(.43,.78) if model in (2,3) else (.48,)
        for fraction in pillars:
            low=.98+(rear-.98)*fraction
            high=nose_roof+(tail_roof-nose_roof)*fraction
            lw,hw=side*(w*.90+.013),side*(w*.73+.013)
            panel(mesh,[at(lw,.766,low-.045),at(lw,.766,low+.045),
                        at(hw,roof,high+.041),at(hw,roof,high-.041)],at(0,1.1,low),(48,57,58),2)
        mirror=sorted((side*w*.89,side*(w+.09)))
        box_part(mesh,at,*mirror,.866,.93,.78,.62,(55,63,63),2)
        grip=sorted((side*w*.998,side*(w+.018)))
        box_part(mesh,at,*grip,.688,.716,.22,.07,(186,187,172),2)
        if model in (2,3):
            rail=sorted((side*w*.56,side*w*.62))
            box_part(mesh,at,*rail,roof+.052,roof+.107,nose_roof-.13,tail_roof+.13,(56,62,61),2)
        for axle in (-tail+.66,front-.67):
            def wheel(d,h,v):
                return at(side*(w*.98+d),.276+h,axle+v)
            round_part(mesh,wheel,.274,.158,tire,sides=12)
            round_part(mesh,lambda d,h,v:wheel(d+.015,h,v),.155,.017,(158,163,161),2,sides=10)
        for v,color in ((front,(225,223,187)),(-tail,(169,54,49))):
            u=side*w*.62
            box_part(mesh,at,u-.14,u+.14,.45,.56,v+.018,v-.018,color,2)
    for v in (front,-tail):
        box_part(mesh,at,-w*.53,w*.53,.32,.396,v+.024,v-.024,(63,69,67),2)
        box_part(mesh,at,-.18,.18,.404,.490,v+.025,v-.025,(184,185,173),2)


def planting(mesh,at,variant):
    rng=Random(71869+variant)
    colors=((82,125,70),(105,143,76),(106,129,64),(70,111,74))
    flowers=((217,176,81),(193,101,113),(207,192,159))
    for i in range(7):
        u=(i-3)*.51+rng.uniform(-.10,.10)
        v=rng.uniform(-.39,.39)
        height=rng.uniform(.31,.59)
        x,y,z=at(u,height*.68,v)
        bake_crown(mesh,x,y,z,height*.66,height,i*.73,colors[(i+variant)%len(colors)],7)
        if variant%3!=1:
            for j in range(3):
                qx,qy,qz=at(u+rng.uniform(-.22,.22),height*.99+rng.uniform(.03,.16),v+rng.uniform(-.23,.23))
                bake_crown(mesh,qx,qy,qz,.083,.086,j+variant,flowers[variant%len(flowers)],5)


class CourtyardDressing:
    def __init__(self, yards, blocked, occupied, realm):
        obstacles=[*occupied,*realm.obstacles(),realm.beetle_bay.buffer(.6)]
        placement=STRtree([*blocked,*obstacles])
        verge=STRtree(obstacles)
        self.plays=[]
        self.links=[]
        self.pads=[]
        self.parking=[]
        self.parking_marks=[]
        self.cars=[]
        self.plants=[]
        reserved=[]
        for x,z,heading,tone,pieces in YARDS:
            at=frame(x,0,z,heading)
            pad=footprint(x,z,heading,5.86,7.26).buffer(-.56).buffer(.56)
            # Keep established trees as small grassy islands in the play surface.
            blockers=placement.query(pad,predicate="intersects")
            for index in blockers:
                pad=pad.difference(placement.geometries[index].buffer(.42))
            entry=Point(at(5.1,0,0)[::2])
            sidewalk=yards.walk_index.geometries[yards.walk_index.nearest(entry)].buffer(-.48)
            target=nearest_points(entry,sidewalk)[1]
            connector=LineString([entry,target]).buffer(.88,cap_style="flat")
            if pad.area<145 or len(verge.query(connector,predicate="intersects")) or connector.intersects(yards.road):
                raise ValueError(f"Playground approach is obstructed at {x},{z}")
            self.pads.append((pad,tone))
            self.links.append(connector)
            reserved.extend((pad,connector))
            for kind,u,v,rotation in pieces:
                px,_,pz=at(u,0,v)
                direction=heading+rotation
                w,d,offset=PIECES[kind]
                bx,_,bz=frame(px,0,pz,direction)(0,0,offset)
                shape=footprint(bx,bz,direction,w,d)
                if not pad.covers(shape) or shape.intersects(connector):
                    raise ValueError(f"{kind} does not fit the playground at {x},{z}")
                self.plays.append((kind,px,pz,direction,shape))
        for x,z,heading,models in PARKING:
            at=frame(x,0,z,heading)
            bx,_,bz=at(3.23,0,0)
            bay=footprint(bx,bz,heading,1.54,5.55)
            if len(verge.query(bay,predicate="intersects")) or any(bay.intersects(s) for s in reserved):
                raise ValueError(f"Residential parking bay is obstructed at {x},{z}")
            self.parking.append(bay)
            reserved.append(bay)
            for v in (-5.11,0,5.11):
                sx,_,sz=at(3.43,0,v)
                self.parking_marks.append(footprint(sx,sz,heading,1.12,.032))
            for along,model in zip((-2.66,2.66),models):
                px,_,pz=at(3.24,0,along)
                direction=heading+(math.pi if along<0 else 0)
                _,w,front,tail,*_=CAR_PROFILES[model]
                cx,_,cz=frame(px,0,pz,direction)(0,0,(front-tail)/2)
                shape=footprint(cx,cz,direction,w+.035,(front+tail)/2+.035)
                if not bay.covers(shape) or len(placement.query(shape.buffer(.20),predicate="intersects")):
                    raise ValueError(f"Parked car does not have clearance at {px},{pz}")
                self.cars.append((px,pz,direction,model,shape))
        for variant,(x,z,heading) in enumerate(GARDENS):
            lateral=math.cos(heading),math.sin(heading)
            for delta in (0,-1.35,1.35,-2.65,2.65):
                px,pz=x+delta*lateral[0],z+delta*lateral[1]
                shape=footprint(px,pz,heading,1.94,.83).buffer(-.27).buffer(.27)
                if (len(placement.query(shape,predicate="intersects")) or
                        any(shape.intersects(s.buffer(.25)) for s in reserved)):
                    continue
                self.plants.append((px,pz,heading,variant,shape))
                reserved.append(shape)
                break

    def obstacles(self):
        return [*(s for *_,s in self.plays),*(s for *_,s in self.cars),*(s for *_,s in self.plants)]

    def bake(self, mesh, area, terrain):
        for pad,tone in self.pads:
            if area.intersects(pad):
                visible=pad.intersection(area)
                terrain_marking(mesh,visible,terrain,tone,.017)
                edge=visible.difference(pad.buffer(-.092))
                terrain_marking(mesh,edge,terrain,tuple(c+23 for c in tone),.021)
        for i,(kind,x,z,heading,_) in enumerate(self.plays):
            if area.covers(Point(x,z)):
                PLAY_MESHES[kind](mesh,ground_frame(x,z,heading,terrain),i)
        for mark in self.parking_marks:
            if area.intersects(mark):
                terrain_marking(mesh,mark.intersection(area),terrain,(196,191,172),.020)
        for x,z,heading,model,shape in self.cars:
            if area.covers(Point(x,z)):
                shadow=shape.buffer(-.37).buffer(.27)
                terrain_marking(mesh,shadow,terrain,(65,64,58),.016)
                resident_car(mesh,ground_frame(x,z,heading,terrain),model)
        for x,z,heading,variant,shape in self.plants:
            if area.intersects(shape):
                terrain_marking(mesh,shape.intersection(area),terrain,(94,83,60),.014)
            if area.covers(Point(x,z)):
                planting(mesh,ground_frame(x,z,heading,terrain),variant)
