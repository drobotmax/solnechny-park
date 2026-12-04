"""Match the canopy of the tram corridors and fill its understory."""

from collections import defaultdict
import json
import math
from pathlib import Path
from random import Random

from shapely.geometry import Point
from shapely.strtree import STRtree

from city_streets import bake_crown, joined_rings, ring


PLANE_TREE = 8


def plane_tree(mesh, site, terrain):
    x,z,height,_ = site
    y = terrain.height(x,z)
    phase = x*.173+z*.121
    radius = height*.024
    trunk = ring(x,y-.15,z,radius,phase,8)
    fork = ring(x+.17,y+height*.31,z-.13,radius*.81,phase,8)
    tip = ring(x+.28,y+height*.64,z+.16,radius*.32,phase,8)
    bark = (155,148,125)
    joined_rings(mesh,trunk,fork,phase,bark,24)
    joined_rings(mesh,fork,tip,phase,bark,24)
    leaves = ((97,123,62),(76,111,59),(101,134,69),(90,124,65))
    for i in range(5):
        angle = phase+i*2.39
        dx,dz = math.cos(angle),math.sin(angle)
        spread = height*(.15+.04*(i%3))
        end = y+height*(.67+.04*(i%3))
        root = ring(x+.17,y+height*(.29+.09*(i%3)),z-.13,radius*(.61-.065*i),angle,7)
        elbow = ring(x+dx*spread*.46,y+height*(.49+.035*(i%3)),z+dz*spread*.46,radius*.29,angle,7)
        twig = ring(x+dx*spread,end,z+dz*spread,radius*.11,angle,7)
        joined_rings(mesh,root,elbow,angle,(172,161,136),24)
        joined_rings(mesh,elbow,twig,angle,bark,24)
        leaf = leaves[i%len(leaves)]
        for j in range(3):
            shift = angle+j*2.24
            px = x+dx*spread+math.cos(shift)*height*.069
            pz = z+dz*spread+math.sin(shift)*height*.069
            bake_crown(mesh,px,end+height*j*.037,pz,height*(.14-.019*j),height*.123,shift,leaf,7)
    bake_crown(mesh,x+.28,y+height*.85,z+.16,height*.18,height*.14,phase,leaves[2],8)


def tall_tree(mesh, site, terrain):
    x,z,height,form = site
    y = terrain.height(x,z)
    phase = x*.173+z*.121
    column = form==6
    width = height*(.13 if column else .29)
    tint = (75,112,64) if column else (92,122,66)
    trunk = ring(x,y-.13,z,height*.021,phase,7)
    top = ring(x+.14,y+height*.81,z-.16,height*.007,phase,7)
    joined_rings(mesh,trunk,top,phase,(103,88,68),1)
    for i in range(5):
        angle = phase+i*2.39
        fraction = .46+i*.106 if column else .62+.047*(i%3)
        spread = width*(.36 if column else .63)
        xx,zz = x+math.cos(angle)*spread,z+math.sin(angle)*spread
        branch = ring(x+.10,y+height*(fraction-.19),z-.10,height*.006,angle,5)
        tip = ring(xx,y+height*fraction,zz,height*.003,angle,5)
        joined_rings(mesh,branch,tip,angle,(107,91,69),1)
        shade = tuple(round(c*(.88+i*.048)) for c in tint)
        bake_crown(mesh,xx,y+height*fraction,zz,width*(.82 if column else .68),
                   height*(.23 if column else .18),angle,shade,7)
    bake_crown(mesh,x+.14,y+height*.86,z-.13,width*.68,height*.17,phase,tint,7)


class CorridorGreenery:
    def __init__(self, origin, city, barriers, trees):
        data = json.loads(Path(__file__).with_name("data").joinpath("krasnodar-street-canopy.json").read_text())
        if data["origin"]!=origin:
            raise ValueError("Canopy positions use the park origin")
        rng = Random(94831)
        clustered = defaultdict(list)
        for x,z,_,_ in trees:
            clustered[math.floor(x/5),math.floor(z/5)].append((x,z))
        self.added = []
        self.shrubs = []
        for x,z in data["sites"]:
            point = Point(x,z)
            i,j = math.floor(x/5),math.floor(z/5)
            if (not city.covers(point) or len(barriers.query(point,predicate="dwithin",distance=1.30)) or
                    any(math.hypot(x-a,z-b)<4.8 for di in (-1,0,1) for dj in (-1,0,1)
                        for a,b in clustered[i+di,j+dj])):
                continue
            form = rng.choice((0,0,1,1,2,3,4,5,6,6,7,7,7))
            height = rng.uniform(9.9,16.2) if form>=6 else rng.uniform(5.3,12.9)
            self.added.append((x,z,height,form))
            clustered[i,j].append((x,z))
        trees.extend(self.added)
        trunks = STRtree([Point(x,z) for x,z,_,_ in trees])
        for x,z,_,_ in self.added:
            if rng.random()>.35:
                continue
            angle, gap = rng.uniform(0,math.tau),rng.uniform(1.7,3.8)
            center = Point(x+math.cos(angle)*gap,z+math.sin(angle)*gap)
            width,height = rng.uniform(.72,1.52),rng.uniform(.58,1.62)
            if (city.covers(center) and not len(barriers.query(center,predicate="dwithin",distance=width+.28))
                    and not len(trunks.query(center,predicate="dwithin",distance=.76))):
                self.shrubs.append((center,width,height,angle,rng.randrange(5)))
        self.index = STRtree([center for center,_,_,_,_ in self.shrubs])

    def ground(self):
        return [center.buffer(width*.87,quad_segs=5) for center,width,_,_,_ in self.shrubs]

    def obstacles(self):
        return [center.buffer(width*.39,quad_segs=4) for center,width,height,_,_ in self.shrubs if height>1.0]

    def bake(self, mesh, area, terrain):
        palette = ((82,122,60),(100,133,61),(77,109,66),(117,141,74),(73,119,70))
        for index in sorted(self.index.query(area,predicate="covers")):
            center,width,height,angle,form = self.shrubs[index]
            x,z = center.x,center.y
            y = terrain.height(x,z)
            for i in range(3+form%3):
                phase = angle+i*2.39
                reach = width*(.22+.065*i)
                rgb = tuple(round(c*(.86+.069*i)) for c in palette[form])
                bake_crown(mesh,x+math.cos(phase)*reach,y+height*(.36+.084*i),z+math.sin(phase)*reach,
                           width*(.68-.077*i),height*(.57-.044*i),phase,rgb,6+i%2)
