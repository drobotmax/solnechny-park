"""Bake terrain-seated buildings with façade bays and roofs."""

from dataclasses import dataclass
from array import array
import math
import re

from PIL import ImageColor
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString
from shapely.geometry.polygon import orient
from shapely.ops import split


BRICK, PANEL, HOUSE, SHOP, SERVICE = range(64, 69)
APARTMENTS = {BRICK, PANEL}
MATERIALS = {
    BRICK: ((196, 156, 120), (196, 172, 129), (180, 129, 106), (188, 156, 136)),
    PANEL: ((207, 204, 184), (185, 190, 188), (210, 192, 166), (181, 190, 195)),
    HOUSE: ((202, 178, 146), (176, 182, 151), (207, 192, 166), (177, 154, 127)),
    SHOP: ((161, 168, 164), (197, 194, 179), (177, 179, 183)),
    SERVICE: ((157, 162, 146), (163, 142, 113), (158, 163, 171)),
}
PITCHED_ROOFS = ((127, 74, 59), (100, 103, 99), (118, 100, 75), (94, 103, 106))
FLAT_ROOFS = ((105, 103, 92), (111, 106, 101), (118, 115, 105))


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
class Style:
    material: int
    wall: tuple
    roof: tuple
    floors: float
    height: float
    pitched: bool
    bay: float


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
        material, nominal_floors, floor_height, bay = HOUSE, 1 if area<130 else 2, 2.85, 2.6
    floors = levels or nominal_floors
    height = max(2.4,min(105,number(tags.get("height")) or floor_height*floors+.2))
    roof_shape = tags.get("roof:shape")
    pitched = roof_shape in {"gabled","hipped","half-hipped","pyramidal"} or (
        not roof_shape and material==HOUSE and floors<=2 and area<360)
    colors=MATERIALS[material]
    roofing=PITCHED_ROOFS if pitched else FLAT_ROOFS
    return Style(material,color(tags.get("building:colour"),colors[identity%len(colors)]),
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


def roof_faces(mesh, polygon, roof, rgb):
    for plane in roof.faces(polygon):
        for face in parts(constrained_delaunay_triangles(plane), "Polygon"):
            coords=list(orient(face,sign=-1).exterior.coords)[:3]
            pts=[(x,roof.height(x,z),z) for x,z in coords]
            a,b,c=pts
            u,v=tuple(b[i]-a[i] for i in range(3)),tuple(c[i]-a[i] for i in range(3))
            n=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
            length=math.hypot(*n)
            if length>.0001:
                mesh.tri(pts,tuple(component/length for component in n),rgb,4 if roof.ridge else 0)


def balconies(mesh, at, left, right, base, style, bays, normal, identity, length):
    floor=style.height/style.floors
    bay=length/bays
    slab_color=tuple(round(c*.83) for c in style.wall)
    glass=(93,128,135) if style.material==PANEL else (136,150,137)
    for i in range(bays):
        if (i+identity)%3!=0:
            continue
        x0,x1=bay*(i+.1),bay*(i+.9)
        if x0<left+.03 or x1>right-.03:
            continue
        for j in range(1,min(26,math.ceil(style.floors))):
            y=base+floor*j
            if y+1.12>=base+style.height:
                break
            width=.86 if style.material==PANEL else .71
            front=[at(x1,y,width),at(x0,y,width),at(x0,y+.19,width),at(x1,y+.19,width)]
            mesh.quad(front,normal,slab_color)
            for h,n in ((y,(0,-1,0)),(y+.19,(0,1,0))):
                rim=[at(x0,h,0),at(x1,h,0),at(x1,h,width),at(x0,h,width)]
                mesh.quad(rim if n[1]>0 else rim[::-1],n,slab_color)
            guard=[at(x1,y+.19,width-.04),at(x0,y+.19,width-.04),at(x0,y+.98,width-.04),at(x1,y+.98,width-.04)]
            mesh.quad(guard,normal,glass,3)
            rail=[at(x1,y+.95,width),at(x0,y+.95,width),at(x0,y+1.04,width),at(x1,y+1.04,width)]
            mesh.quad(rail,normal,(188,182,155))


def plinth(mesh, at, left, right, cap, normal, wall, terrain):
    # Keep one level cap and bury the lower edge across the changing grade.
    count=math.ceil((right-left)/1.4)
    stone=tuple(round(c*.45+35) for c in wall)
    rim=tuple(round(c*.72+28) for c in wall)
    samples=[]
    for i in range(count+1):
        s=left+(right-left)*i/count
        x,_,z=at(s,0,.038)
        samples.append((s,min(cap,terrain.height(x,z)-.13)))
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

    def face(width, low, high, depth, color, material=0):
        l,r=middle-width,middle+width
        mesh.quad([at(r,threshold+low,depth),at(l,threshold+low,depth),
                   at(l,threshold+high,depth),at(r,threshold+high,depth)],
                  normal,color,material)

    def slab(width, depth, top, bottom_at, finish):
        l,r=middle-width,middle+width
        corners=((l,0),(r,0),(r,depth),(l,depth))
        upper=[at(s,top,d) for s,d in corners]
        lower=[at(s,min(top,bottom_at(s,d)),d) for s,d in corners]
        mesh.quad(upper,(0,1,0),finish,1)
        mesh.quad(lower[::-1],(0,-1,0),finish,1)
        nosing=tuple(round(c*.85) for c in finish)
        for i,j,n in ((0,3,tuple(-v for v in tangent)),(3,2,normal),(2,1,tangent)):
            mesh.quad([lower[j],lower[i],upper[i],upper[j]],n,nosing,1)

    surround=tuple(round(c*.67+20) for c in style.wall)
    face(.96,-.24,2.53,.10,surround,1)
    face(.72,0,2.22,.13,(136,130,113))
    face(.64,.012,2.14,.146,(55,70,69) if style.material==PANEL else (75,70,59))
    face(.49,1.37,1.96,.158,(91,127,137),3)
    face(.49,.15,.82,.158,(68,79,73),1)
    finish=(178,173,155)
    slab(1.09,.92,threshold+2.47,lambda s,d:threshold+2.28,finish)
    slab(1.05,1.02,threshold,lambda s,d:grade(s,d)-.10,finish)


def bake_building(mesh, footprint, clipped, area, terrain, tags, identity):
    style=style_for(identity,tags,footprint.area)
    center=footprint.representative_point()
    base=terrain.height(center.x,center.y)
    ground=min([base]+[terrain.height(x,z) for x,z in footprint.exterior.coords])-.18
    roof=Roof(footprint,style.pitched,base+style.height)
    detailed=style.material in APARTMENTS and math.hypot(center.x-15,center.y+674)<132
    for ring in [footprint.exterior,*footprint.interiors]:
        for a,b in zip(ring.coords,list(ring.coords)[1:]):
            length=math.dist(a,b)
            if length<.03:
                continue
            ux,uz=(b[0]-a[0])/length,(b[1]-a[1])/length
            nx,nz=uz,-ux
            segment=LineString((a,b))
            bays=max(1,round(length/style.bay))
            material=style.material if length>=1.55 else 0

            def at(s,y,out=0):
                return (a[0]+s*ux+out*nx,y,a[1]+s*uz+out*nz)

            for line in parts(segment.intersection(area),"LineString"):
                left,right=sorted(segment.project(end) for end in (line.boundary.geoms[0],line.boundary.geoms[1]))
                if right-left<.02:
                    continue
                normal=(nx,0,nz)
                l,r=left*bays/length,right*bays/length
                low=(ground-base)*style.floors/style.height
                wall=[at(right,ground),at(left,ground),at(left,roof.top),at(right,roof.top)]
                mesh.quad(wall,normal,style.wall,material,((r,low),(l,low),(l,style.floors),(r,style.floors)))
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
                if detailed and length>=6 and ring.is_ccw:
                    plinth(mesh,at,left,right,base+min(.66,.21*style.height/style.floors),normal,style.wall,terrain)
                    balconies(mesh,at,left,right,base,style,bays,normal,identity,length)
                middle=(max(0,bays//2)+.5)*length/bays
                if detailed and ring.is_ccw and length>=8 and left+1.12<middle<right-1.12:
                    entrance(mesh,at,middle,normal,terrain,style)
    for polygon in parts(clipped,"Polygon"):
        roof_faces(mesh,polygon,roof,style.roof)
