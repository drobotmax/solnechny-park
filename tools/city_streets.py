"""Bake markings, urban trees and lamps into the existing city meshes."""

import math
from random import Random

from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely.strtree import STRtree

from city_facades import parts
from city_terrain import STEP


def crossing_markings(crossings, roads):
    index = STRtree(roads)
    marks = []
    for line, width in crossings:
        adjacent = index.query(line.buffer(width/2), predicate="intersects")
        carriageway = unary_union([roads[i] for i in adjacent])
        stripes = []
        for i in range(math.floor(line.length/.87)):
            start = line.interpolate(.19+i*.87).coords[0]
            end = line.interpolate(.59+i*.87).coords[0]
            stripe = LineString((start,end)).buffer(width/2, cap_style="flat").intersection(carriageway)
            if stripe.area>.035:
                stripes.append(stripe)
        if stripes:
            marks.append(unary_union(stripes))
    return marks


def terrain_marking(mesh, marking, terrain):
    if marking.is_empty:
        return
    x0,z0,x1,z1 = marking.bounds
    for col in range(math.floor((x0-terrain.x0)/STEP),math.ceil((x1-terrain.x0)/STEP)):
        for row in range(math.floor((z0-terrain.z0)/STEP),math.ceil((z1-terrain.z0)/STEP)):
            x,z = terrain.x0+col*STEP,terrain.z0+row*STEP
            a,b,c,d = (x,z),(x+STEP,z),(x,z+STEP),(x+STEP,z+STEP)
            for triangle in ((a,c,b),(b,c,d)):
                clipped = marking.intersection(Polygon(triangle))
                for polygon in parts(clipped,"Polygon"):
                    for face in parts(constrained_delaunay_triangles(polygon),"Polygon"):
                        coords = list(orient(face,sign=-1).exterior.coords)[:3]
                        vertices = [(px,terrain.height(px,pz)+.035,pz) for px,pz in coords]
                        mesh.tri(vertices,(0,1,0),(237,230,204))


def tree_sites(city,greens,barriers):
    spacing = 19
    index = STRtree(greens)
    x0,z0,x1,z1 = city.bounds
    for iz in range(math.floor(z0/spacing),math.ceil(z1/spacing)):
        for ix in range(math.floor(x0/spacing),math.ceil(x1/spacing)):
            rng = Random(ix*41129+iz*7919)
            x,z = (ix+rng.uniform(.15,.85))*spacing,(iz+rng.uniform(.15,.85))*spacing
            point = Point(x,z)
            if (city.covers(point) and len(index.query(point,predicate="within")) and
                    not len(barriers.query(point,predicate="dwithin",distance=1.5))):
                yield x,z,rng.uniform(4.7,9.3),rng.randrange(4)


def lamp_sites(city, road_lights, barriers):
    placed = []
    for lane,half in road_lights:
        for step in range(0,math.floor(lane.length/27)+1):
            at = lane.length/2 if lane.length<27 else 11+step*27
            if at>lane.length or lane.length<16:
                continue
            a,b = lane.interpolate(max(0,at-1)),lane.interpolate(min(at+1,lane.length))
            length = a.distance(b)
            if length<.1:
                continue
            middle = lane.interpolate(at)
            nx,nz = (b.y-a.y)/length,(a.x-b.x)/length
            for sign in (1,-1):
                x,z = middle.x+sign*nx*(half+2.35),middle.y+sign*nz*(half+2.35)
                point = Point(x,z)
                if (city.covers(point) and not len(barriers.query(point,predicate="dwithin",distance=.66)) and
                        all(math.hypot(x-px,z-pz)>16 for px,pz,_,_ in placed)):
                    placed.append((x,z,-sign*nx,-sign*nz))
                    break
    return placed


def ring(x,y,z,radius,phase,sides):
    return [(x+radius*math.cos(phase+i*math.tau/sides),y,z+radius*math.sin(phase+i*math.tau/sides))
            for i in range(sides)]


def joined_rings(mesh, lower, upper, phase, color, material=0, incline=0):
    for i in range(len(lower)):
        j = (i+1)%len(lower)
        angle = phase+(i+.5)*math.tau/len(lower)
        horizontal = math.sqrt(1-incline*incline)
        normal = (math.cos(angle)*horizontal,incline,math.sin(angle)*horizontal)
        mesh.quad([lower[j],lower[i],upper[i],upper[j]],normal,color,material)


def bake_tree(mesh, site, terrain):
    x,z,height,variety = site
    base = terrain.height(x,z)
    phase = x*.173+z*.121
    radius = height*(.29+variety*.015)
    stem = height*.024
    bottom = ring(x,base-.12,z,stem,phase,6)
    top = ring(x,base+height*.68,z,stem*.57,phase,6)
    joined_rings(mesh,bottom,top,phase,(112,85,56),1)
    leaf = ((92,121,63),(110,134,66),(79,112,65),(120,139,79))[variety]
    lower = ring(x,base+height*.36,z,radius*.46,phase,7)
    middle = ring(x,base+height*.59,z,radius,phase,7)
    upper = ring(x+.14,base+height*.83,z-.17,radius*.67,phase,7)
    joined_rings(mesh,lower,middle,phase,tuple(round(c*.85) for c in leaf),16,-.36)
    joined_rings(mesh,middle,upper,phase,leaf,16,.20)
    peak = (x+.18,base+height,z-.25)
    for i in range(len(upper)):
        angle = phase+(i+.5)*math.tau/len(upper)
        mesh.tri((upper[(i+1)%len(upper)],upper[i],peak),(.54*math.cos(angle),.84,.54*math.sin(angle)),leaf,16)


def bake_lamp(mesh, site, terrain):
    x,z,nx,nz = site
    y = terrain.height(x,z)
    base = ring(x,y-.07,z,.086,0,6)
    top = ring(x,y+5.73,z,.056,0,6)
    joined_rings(mesh,base,top,0,(101,109,108),1)
    right = (-nz,nx)

    def at(depth, width, height):
        return (x+depth*nx+width*right[0],y+height,z+depth*nz+width*right[1])

    shape = ((-.04,-.048),(.91,-.085),(.91,.085),(-.04,.048))
    roof = [at(d,w,5.79) for d,w in shape]
    bottom = [at(d,w,5.69) for d,w in shape]
    mesh.quad(roof[::-1],(0,1,0),(117,124,119),1)
    mesh.quad(bottom,(0,-1,0),(238,219,173),77)
    for i,normal in enumerate(((nz,0,-nx),(nx,0,nz),(-nz,0,nx),(-nx,0,-nz))):
        j = (i+1)%4
        mesh.quad([bottom[i],bottom[j],roof[j],roof[i]],normal,(109,117,112),1)
