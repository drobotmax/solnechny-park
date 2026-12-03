"""Courtyard surfaces and barriers traced around Kubanskaya 45–54."""

import math

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

from city_courtyard import PLAY_MESHES, ground_frame, planting, resident_car
from city_facades import parts
from city_public_realm import footprint
from city_scenes import box_part, frame
from city_streets import terrain_marking


# The aerial view shows three distinct parking courts: inside No. 47, at the
# north entrance to No. 46, and between the wings of Nos. 52 and 54.
PARKING_OUTLINES = (
    ((-644,-657),(-635,-651),(-628,-631),(-613,-619),(-608,-606),
     (-597,-586),(-601,-565),(-584,-565),(-580,-551),(-595,-548),
     (-618,-567),(-631,-594),(-647,-625),(-656,-647)),
    ((-478,-605.5),(-468,-611),(-450.6,-614.8),(-448.4,-608),(-459,-599),(-474.5,-596)),
    ((-351,-594),(-325,-604),(-282,-609),(-281,-597),(-294,-590),(-323,-585),(-346,-583)),
    ((-526,-557),(-502,-563),(-491,-557),(-490,-549),(-510,-541),(-531,-541)),
    ((-374,-617),(-355,-625),(-351,-623),(-366,-615)),
)

PARKING_ROWS = (
    ((-636,-641),(-627,-625),1,3.10),
    ((-626,-615),(-613,-596),-1,2.95),
    ((-617,-590),(-606,-564),-1,2.75),
    ((-470.7,-606),(-453.8,-609.3),-1,2.69),
    ((-343,-591.7),(-324,-596.1),1,2.82),
    ((-321,-598.2),(-285.4,-606),1,2.78),
    ((-525,-549.7),(-495.7,-556.7),1,2.75),
)

# The service apron at 46 and the raised shop frontage at 47 meet the street
# on opposite sides. The courtyard paths approach from the open gate ends.
WALKS = (
    (2.23,((-473.1,-578),(-473.8,-584.9),(-476.2,-593.9),(-475.4,-600.9),(-468.5,-602.6),(-461.6,-603.9))),
    (1.66,((-484.3,-577.1),(-487.8,-590.2),(-491.8,-605.8),(-497.9,-628.1),(-505.0,-639.6),(-524.2,-655.7),(-544.3,-672.8))),
    (1.10,((-625.8,-604),(-616.1,-594.4),(-605.4,-588.0),(-589.2,-586.5),(-568.1,-582.6),(-553.8,-589.2))),
    (1.02,((-595,-568.5),(-576,-569.2),(-568.4,-570.2),(-568.2,-573.8))),
    (1.14,((-372.6,-617.3),(-381.2,-615.1),(-381.0,-608),(-376.5,-594),(-369.7,-566),
           (-357,-552),(-341,-549.1),(-330,-552.9),(-330,-568))),
    (1.0,((-330,-565.5),(-315,-568.5),(-298,-573.4),(-282,-576),(-273.6,-580.1))),
)

COURTYARD_TREES = (
    (-608.1,-607.3,8.4,1),(-596.2,-601.1,9.0,0),(-589.7,-589.9,6.9,2),
    (-579.0,-563.2,7.2,0),(-554.6,-574.3,7.7,1),(-495.7,-574.1,6.5,0),
    (-345.1,-574.3,7.4,1),(-338.4,-565.5,6.8,0),(-289.7,-577.6,6.2,1),
)
PLANTED_BEDS = (
    (-607.5,-601.1,.42),(-597.8,-594.4,.48),(-586.3,-591.5,.75),
    (-563.8,-568.5,.14),(-557.4,-579.1,1.43),(-493.6,-568.1,.22),
    (-340.1,-573.1,-.23),(-312.2,-566.7,-.23),(-298.9,-573.0,-.23),
)

# Keep the playground gates open onto the approaches. The positions of the
# smaller play equipment on each pad are reconstructed from the visible area.
PLAYGROUNDS = (
    (-569.3,-580.3,-.17,10.3,7.15,(126,83,66),
     (("tower",3.7,1.42,1.22,2.69),("swings",-3.63,-2.36,2.55,1.10),
      ("climber",.7,-2.9,1.4,1.35),("sandpit",-4.0,3.0,1.85,1.34),
      ("bench",7.9,-3.39,1.13,.48))),
    (-322.8,-576.3,-.23,11.0,6.1,(154,115,85),
     (("tower",5.35,1.35,1.22,2.69),("swings",-4.4,2.34,2.52,1.11),
      ("seesaw",-.25,-2.60,1.75,.71),("sandpit",6.48,-2.35,1.85,1.36),
      ("bench",-8.28,-2.55,1.13,.48))),
)

FENCE_LINES = (
    ("teal",((-486.7,-580.5),(-484.6,-571.1),(-487.5,-566.5),(-498.8,-565.3))),
    ("teal",((-500.7,-565.1),(-509.3,-566.6),(-513.4,-574.3))),
    ("teal",((-527.9,-555.5),(-515.5,-560.7),(-498.4,-563.2))),
    ("teal",((-490.0,-562.3),(-484.7,-554.8),(-485.7,-547.6),(-491.6,-543.4))),
    ("yard",((-655,-637),(-647,-620),(-636,-606),(-631,-594),(-620,-581),(-618,-571))),
    ("yard",((-372,-568),(-367,-551),(-354,-544),(-344,-542))),
    ("yard",((-281,-578),(-277.1,-574.9),(-263.8,-572.2),(-250,-568.8),(-242.7,-564.4))),
)

FENCE_STYLES = {
    "teal": ((62,111,102),(169,144,99),1.68,.22),
    "yard": ((92,108,96),(169,158,132),1.44,.15),
    "play": ((79,126,104),(169,159,136),.99,.23),
    "brown-sheet": ((112,79,64),(151,111,87),1.79,.24),
    "blue-sheet": ((58,117,127),(147,134,106),1.66,.25),
    "gray-sheet": ((102,105,98),(162,144,114),1.84,.23),
    "masonry": ((149,123,100),(165,137,111),1.56,.31),
}
SOLID_FENCES = {"brown-sheet","blue-sheet","gray-sheet","masonry"}


class KubanskayaCourts:
    def __init__(self, city, solids, roads):
        self.city = city
        self.solids = solids
        self.roads = roads
        open_ground = city.difference(solids.buffer(.14))
        self.walks = [LineString(points).buffer(width,cap_style="flat",join_style="round")
                      .intersection(open_ground).difference(roads.buffer(.06)) for width,points in WALKS]
        path_area = unary_union(self.walks)
        self.parking = [Polygon(points).intersection(open_ground).difference(roads.union(path_area.buffer(.08)))
                        for points in PARKING_OUTLINES]
        self.pads = []
        self.sites = []
        self.fences = []
        fences = [(style,LineString(points)) for style,points in FENCE_LINES]
        for x,z,h,width,depth,color,pieces in PLAYGROUNDS:
            pad = footprint(x,z,h,width,depth).intersection(open_ground).difference(roads)
            if pad.area < width*depth*2:
                continue
            self.pads.append((pad,color))
            self.sites.append((pad,frame(x,0,z,h),h,pieces))
            at = frame(x,0,z,h)
            sides = [((-width,-depth),(-width,depth)),((width,-depth),(width,depth))]
            for v in (-depth,depth):
                sides.extend([((-width,v),(-1.28,v)),((1.28,v),(width,v))])
            for line in sides:
                fences.append(("play",LineString([at(u,0,v)[::2] for u,v in line])))
        self.fence_lines = fences
        self.cars, self.bays, self.play, self.beds = [], [], [], []
        self.reserved = unary_union([*self.parking,*self.walks,*(shape for shape,_ in self.pads),
                                    *(line.buffer(.44) for _,line in fences)])
        self.kiosk = (-490.4,-571.2,.23,footprint(-490.4,-571.2,.23,1.16,.90))

    def vegetation(self, trees, occupied):
        blockers = STRtree(occupied)
        for site in COURTYARD_TREES:
            x,z = site[:2]
            p = Point(x,z)
            if (self.city.covers(p) and p.distance(self.reserved)>.88 and
                    not len(blockers.query(p,predicate="dwithin",distance=.79)) and
                    all(math.hypot(x-u,z-v)>3.7 for u,v,*_ in trees)):
                trees.append(site)

    def furnish(self, blocked, paths):
        fixed = [g.intersection(self.reserved.buffer(5)) for g in blocked if g.intersects(self.reserved)]
        fixtures = STRtree(fixed)
        blocked_paths = unary_union([g.intersection(self.reserved.buffer(5)) for g in paths if g.intersects(self.reserved)])
        forbidden = unary_union([self.solids,self.roads,blocked_paths,*fixed]).buffer(.18)
        parking = unary_union(self.parking)
        for first,last,side,pitch in PARKING_ROWS:
            row = LineString((first,last))
            dx,dz = last[0]-first[0],last[1]-first[1]
            heading = math.atan2(dx,-dz) + side*math.pi/2
            for i in range(math.floor(row.length/pitch)+1):
                p = row.interpolate(i*pitch)
                bay = footprint(p.x,p.y,heading,pitch*.45,2.39)
                if parking.intersection(bay).area < bay.area*.92 or len(fixtures.query(bay,predicate="intersects")):
                    continue
                self.bays.append(bay)
                if (i+len(self.cars))%7 != 2:
                    obstacle = footprint(p.x,p.y,heading,.93,2.22)
                    self.cars.append((p.x,p.y,heading,(i+len(self.cars))%4,obstacle))

        for pad,at,heading,pieces in self.sites:
            for kind,u,v,half_width,half_depth in pieces:
                x,_,z = at(u,0,v)
                bounds = footprint(x,z,heading,half_width,half_depth)
                if pad.covers(bounds) and not len(fixtures.query(bounds,predicate="intersects")):
                    self.play.append((kind,x,z,heading,bounds))

        for variant,(x,z,heading) in enumerate(PLANTED_BEDS):
            bounds = footprint(x,z,heading,1.69,.75)
            if (self.city.covers(bounds) and not bounds.intersects(self.reserved) and
                    not bounds.intersects(forbidden)):
                self.beds.append((x,z,heading,variant,bounds))

        if self.kiosk[-1].intersects(forbidden):
            self.kiosk = None
        for style,line in self.fence_lines:
            usable = line.intersection(self.city).difference(forbidden)
            for part in parts(usable,"LineString"):
                for a,b in zip(part.coords,list(part.coords)[1:]):
                    length = math.dist(a,b)
                    if length>.78:
                        self.fences.append((style,LineString((a,b))))

    def obstacles(self):
        return [*(item[-1] for item in self.cars),*(item[-1] for item in self.play),
                *(item[-1] for item in self.beds),*([self.kiosk[-1]] if self.kiosk else []),
                *(line.buffer(.22,cap_style="flat") for _,line in self.fences)]

    def bake(self, mesh, area, terrain):
        if not area.intersects(self.reserved):
            return
        for pad,color in self.pads:
            clipped = pad.intersection(area)
            terrain_marking(mesh,clipped,terrain,color,.020)
            rim = pad.difference(pad.buffer(-.28)).intersection(area)
            terrain_marking(mesh,rim,terrain,(189,175,149),.039)
        for bay in self.bays:
            stripe = bay.difference(bay.buffer(-.066)).intersection(area)
            terrain_marking(mesh,stripe,terrain,(202,197,173),.028)
        for x,z,h,model,_ in self.cars:
            if area.covers(Point(x,z)):
                resident_car(mesh,ground_frame(x,z,h,terrain),model)
                shade = footprint(x,z,h,.91,2.19).buffer(.17,quad_segs=3)
                terrain_marking(mesh,shade,terrain,(57,59,54),.021)
        for kind,x,z,heading,_ in self.play:
            if area.covers(Point(x,z)):
                PLAY_MESHES[kind](mesh,ground_frame(x,z,heading,terrain),0)
        for x,z,heading,variant,bounds in self.beds:
            if area.covers(Point(x,z)):
                terrain_marking(mesh,bounds.buffer(.16,quad_segs=3),terrain,(116,94,62),.032)
                planting(mesh,ground_frame(x,z,heading,terrain),variant)
        if self.kiosk:
            x,z,heading,_ = self.kiosk
            if area.covers(Point(x,z)):
                at = ground_frame(x,z,heading,terrain)
                box_part(mesh,at,-1.16,1.16,-.16,2.50,.90,-.90,(187,156,62),1)
                box_part(mesh,at,-1.27,1.27,2.49,2.63,1.01,-1.01,(75,82,72),1)
                box_part(mesh,at,.17,.94,.06,2.18,.939,.891,(68,79,67),1)
                box_part(mesh,at,-.87,-.10,.99,1.97,.944,.891,(75,109,113),3)
        for style,line in self.fences:
            for part in parts(line.intersection(area),"LineString"):
                bake_fence(mesh,part,terrain,style)


def bake_fence(mesh, line, terrain, style):
    color,base_color,height,spacing = FENCE_STYLES[style]
    (x,z),(u,v) = line.coords[0],line.coords[-1]
    length = line.length
    at = frame(x,0,z,math.atan2(v-z,u-x))

    def graded(s,y,depth):
        px,_,pz = at(s,0,depth)
        return px,terrain.height(px,pz)+y,pz

    levels = terrain.profile((x,z),(u,v))
    if style in SOLID_FENCES:
        for (start,_),(end,_) in zip(levels,levels[1:]):
            a,b = start*length,end*length
            material = 14 if style == "masonry" else 2
            box_part(mesh,graded,a,b,.06,height,.073,-.073,color,material)
            box_part(mesh,graded,a,b,-.075,.19,.124,-.124,base_color,14)
            box_part(mesh,graded,a,b,height-.033,height+.036,.082,-.082,base_color,1)
        if style != "masonry":
            seam = tuple(round(c*.83) for c in color)
            for i in range(math.ceil(length/spacing)):
                s = min(length-.025,.045+i*spacing)
                for side in (-1,1):
                    box_part(mesh,graded,s-.012,s+.012,.21,height-.04,side*.084,side*.071,seam,2)
    elif style == "teal":
        for (start,_),(end,_) in zip(levels,levels[1:]):
            box_part(mesh,graded,start*length,end*length,-.08,.24,.14,-.14,base_color,1)
    if style not in SOLID_FENCES:
        for level in (.34,height-.16):
            box_part(mesh,graded,0,length,level,level+.039,.032,-.032,color,2)
        for i in range(math.ceil(length/spacing)):
            s = min(length-.025,.045+i*spacing)
            box_part(mesh,graded,s-.016,s+.016,.24,height,.022,-.022,color,2)
    posts = max(1,math.ceil(length/2.5))
    for i in range(posts+1):
        s = i*length/posts
        width,depth = (.13,.13) if style in SOLID_FENCES else (.053,.062)
        post = base_color if style in SOLID_FENCES else color
        box_part(mesh,graded,s-width,s+width,-.085,height+.054,depth,-depth,post,2)
