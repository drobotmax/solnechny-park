"""Bake markings, urban trees and lamps into the existing city meshes."""

import math
from random import Random

from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import substring, unary_union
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


def lane_markings(axes, painted_axes, crossings):
    junctions = STRtree(axes)
    crossings_index = STRtree(crossings)
    for line in painted_axes:
        # Leave space for vehicles turning into side streets and for pedestrians.
        gaps = [part.buffer(5) for i in junctions.query(line,predicate="intersects")
                for part in parts(line.intersection(axes[i]),"Point")]
        gaps.extend(crossings[i].buffer(1.6) for i in crossings_index.query(line,predicate="dwithin",distance=2))
        keep_clear = unary_union(gaps)
        for start in range(7,math.floor(line.length)-10,8):
            dash = substring(line,start,start+3.1).buffer(.077,cap_style="flat")
            yield from (part for part in parts(dash.difference(keep_clear),"Polygon") if part.area>.14)


def terrain_marking(mesh, marking, terrain, color=(237,230,204), lift=.035):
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
                        vertices = [(px,terrain.height(px,pz)+lift,pz) for px,pz in coords]
                        mesh.tri(vertices,(0,1,0),color,79)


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


def sign_sites(starts, lamps, city, barriers):
    for row,(x,z,heading) in enumerate(starts.values()):
        forward = (math.sin(heading),-math.cos(heading))
        candidates = []
        for px,pz,_,_ in lamps:
            dx,dz = px-x,pz-z
            distance = math.hypot(dx,dz)
            ahead = dx*forward[0]+dz*forward[1]
            if 5<distance<40 and ahead>distance*.75:
                candidates.append((distance+24*(1-ahead/distance),px,pz,-dx/distance,-dz/distance))
        if candidates:
            _,px,pz,nx,nz = min(candidates)
            yield px,pz,nx,nz,row,False
            continue

        # A street without mapped lights gets its own post clear of the pavement.
        for ahead in range(10,38,2):
            for offset in (-3,3,-5,5,-7,7,-9,9):
                dx = ahead*forward[0]-offset*forward[1]
                dz = ahead*forward[1]+offset*forward[0]
                anchor = Point(x+dx,z+dz)
                if city.covers(anchor) and not len(barriers.query(anchor,predicate="dwithin",distance=.65)):
                    length = math.hypot(dx,dz)
                    candidates.append((ahead+abs(offset),anchor.x,anchor.y,-dx/length,-dz/length))
        if candidates:
            _,px,pz,nx,nz = min(candidates)
            yield px,pz,nx,nz,row,True


def bake_sign(mesh, sign, rows, terrain):
    x,z,nx,nz,row,post = sign
    base = terrain.height(x,z)
    if post:
        joined_rings(mesh,ring(x,base-.05,z,.063,0,6),ring(x,base+3.13,z,.057,0,6),
                     0,(112,124,122),1)
    sign_panel(mesh,(x,base+3.04,z),(nx,nz),2.8,.66,row,rows)


def sign_panel(mesh, at, facing, width, height, row, rows, finish=(26,60,81), depth=.094):
    x,y,z = at
    nx,nz = facing

    def corners(depth):
        return [(x+nx*depth+s*nz,y+h,z+nz*depth-s*nx)
                for s,h in ((-width/2,-height/2),(width/2,-height/2),(width/2,height/2),(-width/2,height/2))]

    front,back = corners(depth),corners(-depth)
    lo,hi = (row+.02)/rows,(row+.98)/rows
    uv = [(.01,hi),(.99,hi),(.99,lo),(.01,lo)]
    mesh.quad(front,(nx,0,nz),finish,78,uv)
    mesh.quad([back[i] for i in (1,0,3,2)],(-nx,0,-nz),finish,78,uv)
    for i,normal in enumerate(((0,-1,0),(nz,0,-nx),(0,1,0),(-nz,0,nx))):
        j = (i+1)%4
        mesh.quad([front[j],front[i],back[i],back[j]],normal,finish)


def ring(x,y,z,radius,phase,sides):
    return [(x+radius*math.cos(phase+i*math.tau/sides),y,z+radius*math.sin(phase+i*math.tau/sides))
            for i in range(sides)]


def joined_rings(mesh, lower, upper, phase, color, material=0, incline=0):
    for i in range(len(lower)):
        j = (i+1)%len(lower)
        angle = phase+(i+.5)*math.tau/len(lower)
        horizontal = math.sqrt(1-incline*incline)
        normal = (math.cos(angle)*horizontal,incline,math.sin(angle)*horizontal)
        vertices = [lower[j],lower[i],upper[i],upper[j]]
        if material==24:
            left,right = i/len(lower),(i+1)/len(lower)
            base,top = lower[i][1]*.65,upper[i][1]*.65
            mesh.quad(vertices,normal,color,material,((right,base),(left,base),(left,top),(right,top)))
        else:
            mesh.quad(vertices,normal,color,material)


def bake_tree(mesh, site, terrain):
    x,z,height,variety = site
    base = terrain.height(x,z)
    phase = x*.173+z*.121
    radius = height*(.29+variety*.015)
    stem = height*.024
    bottom = ring(x,base-.12,z,stem,phase,6)
    top = ring(x+.09,base+height*.74,z-.12,stem*.51,phase,6)
    joined_rings(mesh,bottom,top,phase,(112,85,56),1)
    if variety==4:
        for i in range(3):
            bake_crown(mesh,x,base+height*(.45+i*.18),z,radius*(.78-i*.18),
                       height*.19,phase+i*.29,(71+i*6,105+i*5,65),7)
        return
    leaf = ((92,121,63),(110,134,66),(79,112,65),(120,139,79))[variety]
    bake_crown(mesh,x+.10,base+height*.69,z-.15,radius*.70,height*.31,phase,leaf,8)
    for i in range(3):
        angle = phase+i*math.tau/3
        scale = .40+.07*((i+variety)%3)
        cx,cz = x+math.cos(angle)*radius*.44,z+math.sin(angle)*radius*.44
        color = tuple(round(c*(.88+.06*i)) for c in leaf)
        bake_crown(mesh,cx,base+height*(.54+i*.056),cz,radius*scale,height*.21,angle,color,6)


def bake_birch(mesh, site, terrain):
    x,z,height,_ = site
    y = terrain.height(x,z)
    phase = x*.173+z*.121
    stem = height*.0175

    def trunk(fraction):
        return ring(x+fraction*.29,y+height*fraction,z-fraction*.18,
                    stem*(1-fraction*.78),phase,6)

    levels = (-.018,.14,.155,.31,.327,.44,.459,.62,.635,.83)
    for i,(lo,hi) in enumerate(zip(levels,levels[1:])):
        bark = (194,187,165) if i%2==0 else (87,84,71)
        joined_rings(mesh,trunk(lo),trunk(hi),phase,bark,14)
    for i in range(5):
        angle = phase+i*math.tau/5
        radius = height*(.14+i%2*.018)
        px,pz = x+math.cos(angle)*radius,z+math.sin(angle)*radius
        high = y+height*(.64+.054*i)
        root = ring(x+.14,y+height*(.37+.039*i),z-.09,stem*.38,angle,6)
        tip = ring(px,high,pz,stem*.13,angle,6)
        joined_rings(mesh,root,tip,angle,(154,142,116),14)
        tint = ((128,153,77),(103,138,63),(143,156,79))[i%3]
        bake_crown(mesh,px,high,pz,radius*.92,height*.19,angle,tint,7)
    bake_crown(mesh,x+.28,y+height*.86,z-.18,height*.135,height*.14,phase,(136,154,74),8)


def bake_crown(mesh, x, y, z, radius, height, phase, leaf, sides):
    lower = ring(x,y-height*.69,z,radius*.43,phase,sides)
    middle = ring(x,y,z,radius,phase,sides)
    upper = ring(x,y+height*.66,z,radius*.68,phase,sides)
    joined_rings(mesh,lower,middle,phase,tuple(round(c*.82) for c in leaf),16,-.43)
    joined_rings(mesh,middle,upper,phase,leaf,16,.28)
    for i in range(sides):
        angle = phase+(i+.5)*math.tau/sides
        mesh.tri((upper[(i+1)%sides],upper[i],(x,y+height,z)),
                 (.54*math.cos(angle),.84,.54*math.sin(angle)),leaf,16)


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
