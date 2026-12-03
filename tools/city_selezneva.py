"""Sidewalks, trees and road details in the courtyards behind Selezneva Street."""

import math
from random import Random

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import nearest_points, unary_union
from shapely.strtree import STRtree

from city_facades import parts, wall_frame
from city_public_realm import bake_curb, beetle_parking, footprint
from city_scenes import frame
from city_streets import terrain_marking


WEST_WALK = ((-981.31,-1732.95),(-1029.39,-1625.20),(-1032.38,-1620.14))
EAST_WALK = ((-934.58,-1711.35),(-980.47,-1611.40),(-984.42,-1602.14))
# Parallel to the mapped service lanes 178476613 and 178476617.
COURTYARD_WALKS = (
    WEST_WALK, EAST_WALK,
    ((-1013.4,-1759.3),(-978.6,-1743.5),(-931.2,-1722.1),(-904.0,-1709.8)),
    ((-981.31,-1732.95),(-976.6,-1743.1)),
    ((-934.58,-1711.35),(-930.0,-1721.6)),
    ((-1032.38,-1620.14),(-1027.9,-1618.6),(-984.42,-1602.14)),
)
# The frontage of 134 and the passages toward the main street and the yards.
FRONT_WALK = ((-999.4,-1778.6),(-993.7,-1776.4),(-909.0,-1741.15),(-895.7,-1735.1))
FRONT_LINKS = (
    FRONT_WALK,
    ((-1011.4,-1758.4),(-1001.8,-1764.25),(-1001.6,-1772.0),FRONT_WALK[0]),
    ((-980.5,-1770.9),(-977.2,-1781.9)),
    ((-946.3,-1756.75),(-941.8,-1767.6)),
)
HOUSES = (237621525, 237621526, 26942225)
COURTS = box(-1077,-1787,-896,-1593)


class SeleznevaCourts:
    def __init__(self, ground, buildings, entrances):
        mapped = [g for _,kind,g in ground if kind==3 and COURTS.intersects(g)]
        self.road = unary_union([g.intersection(COURTS) for g in mapped])
        building_block = unary_union([g for _,_,g in buildings if COURTS.intersects(g)])
        self.bay = beetle_parking()
        keep_clear = unary_union([building_block, self.bay.buffer(.18)])
        walks = [LineString(points) for points in COURTYARD_WALKS]
        self.spines = walks[:2]
        pavement = [line.buffer(1.11,cap_style="round",join_style="round") for line in walks]
        pavement.extend(LineString(points).buffer(1.36,cap_style="round",join_style="round")
                        for points in FRONT_LINKS)
        # Connect modeled entrances at their landings. A driveway crossing keeps its road surface.
        walk_index = STRtree(walks)
        for i,(identity,_,_) in enumerate(buildings):
            if identity not in HOUSES:
                continue
            for edge,middle in entrances[i].items():
                _, normal, at = wall_frame(*edge)
                door = Point(at(middle,0,.62)[::2])
                near = Point(at(middle,0,1.52)[::2])
                to = nearest_points(near,walks[walk_index.nearest(near)])[1]
                dx,dz = to.x-near.x,to.y-near.y
                if dx*normal[0]+dz*normal[2]<0 or near.distance(to)>39:
                    continue
                axis = LineString([door,near,to])
                approach = axis.buffer(.91,cap_style="flat",join_style="round")
                if approach.intersects(keep_clear):
                    continue
                pavement.append(approach)
        self.walks = list(parts(unary_union(pavement).difference(keep_clear),"Polygon"))
        clear = unary_union([self.road.buffer(.20),keep_clear.buffer(.18)])
        self.walk_edges = STRtree([edge for p in self.walks
                                  for edge in parts(p.boundary.difference(clear),"LineString") if edge.length>.65])
        self.walk_index = STRtree(self.walks)

    def trees(self, occupied, barriers):
        existing = [(x,z) for x,z,*_ in occupied]
        rng = Random(237621526)
        for row, axis in enumerate(self.spines):
            for offset,spacing,phase in ((3.1,10.5,4.0),(9.4,12.7,7.0),(17.2,16.0,12.0)):
                # The lines run from northeast to southwest; the gardens are on their west.
                grove = axis.offset_curve(offset)
                for step in range(int((grove.length-phase)/spacing)+1):
                    p = grove.interpolate(phase+step*spacing)
                    x,z = p.x+rng.uniform(-.72,.72),p.y+rng.uniform(-1.05,1.05)
                    point = Point(x,z)
                    if (not COURTS.covers(point) or self.bay.distance(point)<3.15 or
                            len(barriers.query(point,predicate="dwithin",distance=2.05)) or
                            any(math.hypot(x-px,z-pz)<5.4 for px,pz in existing)):
                        continue
                    existing.append((x,z))
                    variety = rng.choice((0,0,1,1,2,3) if row==0 else (0,1,2,2,3,4))
                    yield x,z,rng.uniform(5.8,9.85),variety

    def bake(self, mesh, area, terrain):
        if not area.intersects(COURTS):
            return
        for i in sorted(self.walk_edges.query(area,predicate="intersects")):
            for edge in parts(self.walk_edges.geometries[i].intersection(area),"LineString"):
                bake_curb(mesh,edge,terrain,self.walk_index)
        # Break up the old courtyard asphalt with repairs, covers and curb drains.
        road = self.road.intersection(area)
        rng = Random(178476613)
        for lane in self.spines:
            axis = lane.offset_curve(-3.3)
            for i, step in enumerate(range(8,math.floor(axis.length)-6,11)):
                distance = step+rng.uniform(-1.65,1.8)
                p = axis.interpolate(distance)
                next_point = axis.interpolate(distance+1)
                heading = math.atan2(next_point.x-p.x,p.y-next_point.y)
                at = frame(p.x,0,p.y,heading)
                x,_,z = at(rng.uniform(-.44,.44),0,0)
                stretch = rng.uniform(.72,1.35)
                repair = Polygon([at(u,0,v*stretch)[::2] for u,v in
                                  ((-.95,-1.15),(.72,-1.31),(1.02,.34),(.57,1.12),(-.83,.72))])
                tone = (83,84,81) if i%2 else (99,99,94)
                terrain_marking(mesh,repair.intersection(road),terrain,tone,.009)
                if i%3==0:
                    lid = Point(x,z).buffer(.34,quad_segs=5)
                    terrain_marking(mesh,lid.intersection(road),terrain,(56,58,56),.021)
                    rim = lid.difference(Point(x,z).buffer(.285,quad_segs=5))
                    terrain_marking(mesh,rim.intersection(road),terrain,(123,121,108),.026)
                    for j in (-.13,0,.13):
                        ribs = footprint(x+j,z,0,.019,.19)
                        terrain_marking(mesh,ribs.intersection(road),terrain,(100,99,91),.028)
                elif i%3==1:
                    gx,_,gz = at(-1.37,0,.8)
                    grate = footprint(gx,gz,heading,.16,.34)
                    terrain_marking(mesh,grate.intersection(road),terrain,(64,66,63),.024)
                    for j in (-.23,-.12,0,.12,.23):
                        sx,_,sz = at(-1.37,0,.8+j)
                        slat = footprint(sx,sz,heading,.13,.017)
                        terrain_marking(mesh,slat.intersection(road),terrain,(128,124,111),.029)
