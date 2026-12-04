"""Bake terrain-seated buildings with façade bays and roofs."""

from dataclasses import dataclass
from array import array
import math
import re

from PIL import ImageColor
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import split


BRICK, PANEL, HOUSE, SHOP, SERVICE = range(64, 69)
PLASTER_HOUSE = 80
PLAIN_WALL_OFFSET = 8
APARTMENTS = {BRICK, PANEL}
SMALL_HOUSES = {HOUSE, PLASTER_HOUSE}
MATERIALS = {
    BRICK: ((196, 156, 120), (196, 172, 129), (180, 129, 106), (188, 156, 136)),
    PANEL: ((207, 204, 184), (185, 190, 188), (210, 192, 166), (181, 190, 195)),
    HOUSE: ((202, 178, 146), (176, 182, 151), (207, 192, 166), (177, 154, 127)),
    PLASTER_HOUSE: ((220, 207, 180), (197, 200, 187), (211, 190, 163), (191, 181, 168)),
    SHOP: ((161, 168, 164), (197, 194, 179), (177, 179, 183)),
    SERVICE: ((157, 162, 146), (163, 142, 113), (158, 163, 171)),
}
PITCHED_ROOFS = ((127, 74, 59), (100, 103, 99), (118, 100, 75), (94, 103, 106))
FLAT_ROOFS = ((105, 103, 92), (111, 106, 101), (118, 115, 105))
LANDMARK_WALLS = {
    44677834: (205,202,186),
    44677835: (188,188,171),
    31789177: (194,194,179),
    30809764: (193,200,201),
}


def parts(geometry, kind):
    if geometry.is_empty:
        return
    if geometry.geom_type == kind:
        yield geometry
        return
    for member in getattr(geometry, "geoms", ()):
        yield from parts(member, kind)


def number(tag):
    match = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*m?\s*", tag or "")
    return float(match[1].replace(",", ".")) if match else 0


def color(tag, fallback):
    try:
        return ImageColor.getrgb(tag)[:3] if tag else fallback
    except ValueError:
        return fallback


@dataclass(frozen=True)
class CourtyardFacade:
    door: tuple
    trim: tuple
    canopy: tuple
    projection: float


@dataclass(frozen=True)
class Style:
    material: int
    wall: tuple
    roof: tuple
    floors: float
    height: float
    pitched: bool
    bay: float
    balcony: str = "standard"
    bare: bool = False
    courtyard: CourtyardFacade | None = None
    blind_west_end: bool = False


def style_for(identity, tags, area):
    building = tags["building"]
    levels = number(tags.get("building:levels"))
    year = re.match(r"^\d{4}", tags.get("start_date", ""))
    old_masonry = year and int(year[0])<1995
    if building in {"garage", "garages", "shed", "service", "industrial", "warehouse", "roof", "hangar"}:
        material, nominal_floors, floor_height, bay = SERVICE, 1, 3.2, 3.25
    elif building in {"office", "retail", "commercial", "supermarket", "university"}:
        material, nominal_floors, floor_height, bay = SHOP, 1 if building=="retail" else 3, 3.5, 3.6
    elif building=="apartments" or levels>=4:
        material = BRICK if tags.get("building:material")=="brick" or old_masonry else PANEL
        nominal_floors, floor_height, bay = 5, 2.95, 3.15
    else:
        material = PLASTER_HOUSE if tags.get("building:material")=="plaster" else HOUSE
        nominal_floors, floor_height, bay = 1 if area<130 else 2, 2.85, 2.6
    floors = levels or nominal_floors
    height = max(2.4,min(105,number(tags.get("height")) or floor_height*floors+.2))
    roof_shape = tags.get("roof:shape")
    pitched = roof_shape in {"gabled","hipped","half-hipped","pyramidal"} or (
        not roof_shape and material in SMALL_HOUSES and floors<=2 and area<360)
    colors=MATERIALS[material]
    roofing=PITCHED_ROOFS if pitched else FLAT_ROOFS
    wall = LANDMARK_WALLS.get(identity,colors[identity%len(colors)])
    return Style(material,color(tags.get("building:colour"),wall),
                 color(tags.get("roof:colour"),roofing[identity%len(roofing)]),floors,height,pitched,bay)


class Mesh:
    def __init__(self):
        self.data = array("f")
        self.uv = array("f")

    def tri(self, vertices, normal, rgb, material=0, uv=((0,0),(0,0),(0,0))):
        tone = tuple(c/255 for c in rgb)
        for vertex, coord in zip(vertices, uv):
            self.data.extend((*vertex, *normal, *tone, material))
            self.uv.extend(coord)

    def quad(self, vertices, normal, rgb, material=0, uv=((0,0),)*4):
        for indices in ((0,1,2),(0,2,3)):
            self.tri([vertices[i] for i in indices],normal,rgb,material,[uv[i] for i in indices])


def face(mesh, at, left, right, low, high, depth, normal, color, material=0, uv=((0,0),)*4):
    mesh.quad([at(right,low,depth),at(left,low,depth),at(left,high,depth),at(right,high,depth)],
              normal,color,material,uv)


class Roof:
    def __init__(self, footprint, pitched, top):
        self.top=top
        self.ridge=None
        if not pitched:
            return
        ring=list(footprint.minimum_rotated_rectangle.exterior.coords)[:4]
        a,b=max(zip(ring,ring[1:]+ring[:1]),key=lambda edge:math.dist(*edge))
        extent=math.dist(a,b)
        ux,uz=(b[0]-a[0])/extent,(b[1]-a[1])/extent
        nx,nz=-uz,ux
        cx,cz=sum(p[0] for p in ring)/4,sum(p[1] for p in ring)/4
        self.axis=(cx,cz,nx,nz)
        self.half_width=max(.5,max(abs(self.offset(*p)) for p in ring))
        self.rise=min(3.2,.53*self.half_width)
        self.ridge=LineString([(cx-ux*extent,cz-uz*extent),(cx+ux*extent,cz+uz*extent)])

    def offset(self,x,z):
        cx,cz,nx,nz=self.axis
        return (x-cx)*nx+(z-cz)*nz

    def height(self,x,z):
        if self.ridge is None:
            return self.top
        return self.top+self.rise*max(0,1-abs(self.offset(x,z))/self.half_width)

    def faces(self,polygon):
        return [polygon] if self.ridge is None else parts(split(polygon,self.ridge),"Polygon")


def roof_faces(mesh, polygon, roof, rgb, underside=None):
    for plane in roof.faces(polygon):
        for face in parts(constrained_delaunay_triangles(plane), "Polygon"):
            coords=list(orient(face,sign=-1).exterior.coords)[:3]
            pts=[(x,roof.height(x,z),z) for x,z in coords]
            a,b,c=pts
            u,v=tuple(b[i]-a[i] for i in range(3)),tuple(c[i]-a[i] for i in range(3))
            n=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
            length=math.hypot(*n)
            if length>.0001:
                normal=tuple(component/length for component in n)
                mesh.tri(pts,normal,rgb,4 if roof.ridge else 0)
                if underside:
                    mesh.tri(pts[::-1],tuple(-v for v in normal),underside,4)


def clear_front(at, left, right, depth, blockers):
    area=Polygon([at(s,0,d)[::2] for s,d in ((left,.04),(right,.04),(right,depth),(left,depth))])
    return not len(blockers.query(area,predicate="intersects"))


def balconies(mesh, at, left, right, base, style, bays, normal, identity, length, blockers):
    floor=style.height/style.floors
    bay=length/bays
    slab_color=tuple(round(c*.83) for c in style.wall)
    glass=(93,128,135) if style.material==PANEL else (136,150,137)
    rail_color=(173,176,168) if style.material==PANEL else (184,168,143)
    tangent=(-normal[2],0,normal[0])
    spacing=max(3,math.ceil(bays/4))
    detail=style.courtyard
    width=detail.projection if detail else .86 if style.material==PANEL else .71
    variant_seed=identity
    if detail:
        rail_color=detail.trim
        variant_seed+=round(at(0,0)[0])
    for i in range(bays):
        if (i+identity)%spacing!=0:
            continue
        x0,x1=bay*(i+.1),bay*(i+.9)
        if x0<left+.03 or x1>right-.03 or not clear_front(at,x0,x1,width,blockers):
            continue
        for j in range(1,min(26,math.ceil(style.floors))):
            y=base+floor*j
            if y+1.12>=base+style.height:
                break
            front=[at(x1,y,width),at(x0,y,width),at(x0,y+.19,width),at(x1,y+.19,width)]
            mesh.quad(front,normal,slab_color)
            for h,n in ((y,(0,-1,0)),(y+.19,(0,1,0))):
                rim=[at(x0,h,0),at(x1,h,0),at(x1,h,width),at(x0,h,width)]
                mesh.quad(rim if n[1]>0 else rim[::-1],n,slab_color)
            variant=(i+2*j+variant_seed)%(7 if detail else 5)
            closed = (style.balcony=="enclosed" and variant!=1) or (style.balcony=="mixed" and variant in (0,3))
            balcony_tone = glass if style.balcony=="standard" else (
                (97,133,141),(174,184,179),(124,157,151),(155,148,128))[((i*3+j+identity)%4)]
            depth=width-.04
            open_rail=detail and not closed
            if open_rail:
                # Painted steel railings keep the balcony openings readable at street level.
                for step in range(10):
                    center=x0+(x1-x0)*step/9
                    mesh.quad([at(center+.016,y+.20,depth),at(center-.016,y+.20,depth),
                               at(center-.016,y+1.02,depth),at(center+.016,y+1.02,depth)],normal,rail_color)
            else:
                guard=[at(x1,y+.19,depth),at(x0,y+.19,depth),at(x0,y+.98,depth),at(x1,y+.98,depth)]
                mesh.quad(guard,normal,balcony_tone,3 if style.balcony=="standard" else 1)
            rail=[at(x1,y+.95,width),at(x0,y+.95,width),at(x0,y+1.04,width),at(x1,y+1.04,width)]
            mesh.quad(rail,normal,rail_color)
            for s,side in ((x0,-1),(x1,1)):
                outward=tuple(side*v for v in tangent)
                for low,high,depth,color,material in (
                    (0,.19,width,slab_color,0),
                    (.19,.95,width-.04,balcony_tone,3 if style.balcony=="standard" else 1),
                    (.95,1.04,width,rail_color,0),
                ):
                    if open_rail and low==.19:
                        continue
                    face=[at(s,y+low,0),at(s,y+low,depth),at(s,y+high,depth),at(s,y+high,0)]
                    mesh.quad(face if side>0 else face[::-1],outward,color,material)
            if closed:
                lintel=min(floor-.11,style.height-floor*j-.1)
                if lintel>1.3:
                    reveal=[at(x1,y+1.04,width-.03),at(x0,y+1.04,width-.03),
                            at(x0,y+lintel,width-.03),at(x1,y+lintel,width-.03)]
                    mesh.quad(reveal,normal,balcony_tone,3)
                    for column in (0,.33,.67,1):
                        middle=x0+(x1-x0)*column
                        mesh.quad([at(middle+.03,y+1.03,width),at(middle-.03,y+1.03,width),
                                   at(middle-.03,y+lintel,width),at(middle+.03,y+lintel,width)],normal,rail_color)
                    for s,side in ((x0,-1),(x1,1)):
                        face=[at(s,y+1.03,0),at(s,y+1.03,width),at(s,y+lintel,width),at(s,y+lintel,0)]
                        mesh.quad(face if side>0 else face[::-1],tuple(side*v for v in tangent),balcony_tone,3)


def plinth(mesh, at, left, right, cap, normal, wall, terrain):
    # Match the slopes rendered by the terrain triangles under this wall.
    stone=tuple(round(c*.45+35) for c in wall)
    rim=tuple(round(c*.72+28) for c in wall)
    start,end=at(left,0,.038),at(right,0,.038)
    samples=[(left+(right-left)*t,min(cap,y-.13)) for t,y in terrain.profile(start[::2],end[::2])]
    for (a,y1),(b,y2) in zip(samples,samples[1:]):
        if min(y1,y2)>=cap:
            continue
        mesh.quad([at(b,y2,.038),at(a,y1,.038),at(a,cap,.038),at(b,cap,.038)],normal,stone,14)
        mesh.quad([at(b,cap-.078,.078),at(a,cap-.078,.078),
                   at(a,cap,.078),at(b,cap,.078)],normal,rim)


def entrance(mesh, at, middle, normal, terrain, style):
    def grade(s,depth):
        x,_,z=at(s,0,depth)
        return terrain.height(x,z)

    threshold=grade(middle,.09)+.12
    tangent=(-normal[2],0,normal[0])
    scale=.76 if style.material in SMALL_HOUSES else 1
    vertical=min(1.,(style.height-.15)/2.53)

    def face(width, low, high, depth, color, material=0):
        l,r=middle-width*scale,middle+width*scale
        mesh.quad([at(r,threshold+low*vertical,depth),at(l,threshold+low*vertical,depth),
                   at(l,threshold+high*vertical,depth),at(r,threshold+high*vertical,depth)],
                  normal,color,material)

    def slab(width, depth, top, bottom_at, finish):
        l,r=middle-width*scale,middle+width*scale
        corners=((l,0),(r,0),(r,depth),(l,depth))
        upper=[at(s,top,d) for s,d in corners]
        lower=[at(s,min(top,bottom_at(s,d)),d) for s,d in corners]
        mesh.quad(upper,(0,1,0),finish,1)
        mesh.quad(lower[::-1],(0,-1,0),finish,1)
        nosing=tuple(round(c*.85) for c in finish)
        for i,j,n in ((0,3,tuple(-v for v in tangent)),(3,2,normal),(2,1,tangent)):
            mesh.quad([lower[j],lower[i],upper[i],upper[j]],n,nosing,1)

    surround=tuple(round(c*.67+20) for c in style.wall)
    detail=style.courtyard
    door=detail.door if detail else (55,70,69) if style.material==PANEL else (75,70,59)
    face(.96,-.24,2.53,.10,surround,1)
    face(.72,0,2.22,.13,detail.trim if detail else (136,130,113))
    face(.64,.012,2.14,.146,door)
    face(.49,1.37,1.96,.158,(91,127,137),3)
    face(.49,.15,.82,.158,(68,79,73),1)
    finish=(178,173,155)
    canopy=min(2.47,style.height-.12)
    slab(1.09,1.19 if detail else .92,threshold+canopy,lambda s,d:threshold+canopy-.19,
         detail.canopy if detail else finish)
    if detail:
        face(.61,.86,.90,.162,detail.trim,2)
        handle=middle+.43
        mesh.quad([at(handle+.026,threshold+.99,.18),at(handle-.026,threshold+.99,.18),
                   at(handle-.026,threshold+1.28,.18),at(handle+.026,threshold+1.28,.18)],normal,(153,165,162),2)
        face(.095,2.29,2.39,.154,(226,210,165),2)
    footing=lambda s,d:grade(s,d)-.10
    if threshold-grade(middle,1.32)>.25:
        slab(1.05,1.32,threshold-.15,footing,finish)
    slab(1.05,1.02,threshold,footing,finish)


def wall_frame(a,b):
    length=math.dist(a,b)
    ux,uz=(b[0]-a[0])/length,(b[1]-a[1])/length

    def at(s,y,out=0):
        return (a[0]+s*ux+out*uz,y,a[1]+s*uz-out*ux)

    return length,(uz,0,-ux),at


def entrance_sites(edges, style, paths, blockers):
    if style.material==SERVICE:
        return {}
    options=[]
    apartment=style.material in APARTMENTS
    margin=.86 if style.material in SMALL_HOUSES else 1.12
    for a,b in edges:
        if math.dist(a,b)<(7.5 if apartment else 3.4):
            continue
        length,_,at=wall_frame(a,b)
        bays=max(1,round(length/style.bay))
        # Choose an intact bay with room for a landing, facing the nearest pavement.
        for bay in range(bays):
            middle=(bay+.5)*length/bays
            if not margin<middle<length-margin:
                continue
            if not clear_front(at,middle-margin,middle+margin,1.33,blockers):
                continue
            front=Point(*at(middle,0,1.33)[::2])
            nearest=paths.nearest(front)
            distance=paths.geometries[nearest].distance(front) if nearest is not None else 0
            center_penalty=1.1*abs(bay-bays//2)*length/bays if apartment else abs(middle/length-.5)*3
            options.append((distance+center_penalty,-length,(a,b),middle))
    if not options:
        return {}
    limit=8 if apartment else 1
    sites={}
    ordered=sorted(options)
    for distance,_,edge,middle in ordered:
        if len(sites)>=limit or distance>ordered[0][0]+12:
            break
        sites.setdefault(edge,middle)
    return sites


def bake_building(mesh, footprint, clipped, area, terrain, tags, identity, sites, blockers, style=None):
    style=style or style_for(identity,tags,footprint.area)
    center=footprint.representative_point()
    base=terrain.height(center.x,center.y)
    rings=[list(ring.coords) for ring in [footprint.exterior,*footprint.interiors]]
    walls=[list(zip(points,points[1:])) for points in rings]
    exterior=walls[0]
    if sites and style.material not in APARTMENTS:
        (a,b),middle=next(iter(sites.items()))
        _,_,at=wall_frame(a,b)
        x,_,z=at(middle,0,.09)
        base=max(base,terrain.height(x,z))
    ground=min([base]+[y for edges in walls for a,b in edges for _,y in terrain.profile(a,b)])-.18
    roof=Roof(footprint,style.pitched,base+style.height)
    longest=max(math.dist(a,b) for a,b in exterior)
    blind_wall = min((edge for edge in exterior if math.dist(*edge)>6),
                     key=lambda edge:(edge[0][0]+edge[1][0])*.5,
                     default=None) if style.blind_west_end else None
    for edges in walls:
        for a,b in edges:
            length=math.dist(a,b)
            if length<.03:
                continue
            _,normal,at=wall_frame(a,b)
            segment=LineString((a,b))
            bays=max(1,round(length/style.bay))
            bare = style.bare or (a,b)==blind_wall
            material=(style.material+PLAIN_WALL_OFFSET*bare) if length>=1.55 else 0
            us,vs=bays/length,style.floors/style.height
            middle=None if bare else sites.get((a,b))

            def wall(left,right,bottom,top,finish=material):
                if right-left<=.02 or top-bottom<=.02:
                    return
                l,r=left*us,right*us
                low,high=(bottom-base)*vs,(top-base)*vs
                pts=[at(right,bottom),at(left,bottom),at(left,top),at(right,top)]
                mesh.quad(pts,normal,style.wall,finish,((r,low),(l,low),(l,high),(r,high)))

            for line in parts(segment.intersection(area),"LineString"):
                left,right=sorted(segment.project(end) for end in (line.boundary.geoms[0],line.boundary.geoms[1]))
                if right-left<.02:
                    continue
                half_bay=.5/us
                if middle is not None and middle+half_bay>left and middle-half_bay<right:
                    begin,end=max(left,middle-half_bay),min(right,middle+half_bay)
                    x,_,z=at(middle,0,.09)
                    lintel=min(roof.top,max(base+1/vs,terrain.height(x,z)+2.64))
                    wall(left,begin,ground,roof.top)
                    wall(begin,end,ground,lintel,material+PLAIN_WALL_OFFSET)
                    wall(begin,end,lintel,roof.top)
                    wall(end,right,ground,roof.top)
                else:
                    wall(left,right,ground,roof.top)
                if roof.ridge is not None:
                    ax,_,az=at(left,0)
                    bx,_,bz=at(right,0)
                    start,end=roof.offset(ax,az),roof.offset(bx,bz)
                    spans=[left,right]
                    if start*end<0:
                        spans.insert(1,left+(right-left)*start/(start-end))
                    for sl,sr in zip(spans,spans[1:]):
                        lx,_,lz=at(sl,0)
                        rx,_,rz=at(sr,0)
                        cap=[at(sr,roof.top),at(sl,roof.top),at(sl,roof.height(lx,lz)),at(sr,roof.height(rx,rz))]
                        mesh.quad(cap,normal,style.wall)
                elif right-left>1.5:
                    trim=tuple(min(255,round(c*1.14)) for c in style.wall)
                    cap=[at(right,roof.top-.26,.045),at(left,roof.top-.26,.045),
                         at(left,roof.top,.045),at(right,roof.top,.045)]
                    mesh.quad(cap,normal,trim)
                if length>=2.8:
                    plinth(mesh,at,left,right,base+min(.66,.21*style.height/style.floors),normal,style.wall,terrain)
                min_balcony_wall=8 if style.courtyard else max(6,longest*.38)
                if (not bare and style.material in APARTMENTS and identity not in LANDMARK_WALLS
                        and edges is exterior and length>=min_balcony_wall):
                    balconies(mesh,at,left,right,base,style,bays,normal,identity,length,blockers)
                if middle is not None and left<=middle<right:
                    entrance(mesh,at,middle,normal,terrain,style)
    for polygon in parts(clipped,"Polygon"):
        roof_faces(mesh,polygon,roof,style.roof)
