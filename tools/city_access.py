"""Join dry entrance landings to nearby paved footways."""

import math

from shapely.geometry import LineString, Point
from shapely.ops import nearest_points
from shapely.strtree import STRtree

from city_facades import wall_frame


WIDTH = 1.85
REACH = 18
MAX_GRADE = .18


def gentle_grade(terrain, points):
    for start, end in zip(points, points[1:]):
        length = math.dist(start, end)
        profile = terrain.profile(start, end)
        for (lo, y0), (hi, y1) in zip(profile, profile[1:]):
            if abs(y1-y0) > MAX_GRADE*length*(hi-lo)+1e-6:
                return False
    return True


def paved_links(sites, footways, obstacles, city, terrain):
    sidewalks = STRtree(footways)
    # Finish inside the old walkable surface so rounding cannot leave a grass cell.
    interiors = STRtree([area.buffer(-.54) for area in footways])
    for entrances in sites:
        for (a, b), middle in entrances.items():
            _, normal, at = wall_frame(a, b)
            start = at(middle, 0, .86)[::2]
            lead = at(middle, 0, 1.7)[::2]
            if len(sidewalks.query(Point(start), predicate="intersects")):
                continue
            probe = Point(lead)
            nearby = interiors.query(probe, predicate="dwithin", distance=REACH)
            candidates = sorted((probe.distance(interiors.geometries[i]), i) for i in nearby)
            for _, index in candidates:
                end = nearest_points(probe, interiors.geometries[index])[1].coords[0]
                out = (end[0]-lead[0])*normal[0]+(end[1]-lead[1])*normal[2]
                if out < -.08:
                    continue
                points = [start, lead] if math.dist(lead, end)<.08 else [start, lead, end]
                center = LineString(points)
                if center.length>REACH or not gentle_grade(terrain, points):
                    continue
                # Extend under the landing to cover the first exposed raster cells.
                apron = at(middle, 0, .54)[::2]
                shape = LineString([apron,*points]).buffer(WIDTH/2, cap_style="flat", join_style="round")
                if not city.covers(shape) or len(obstacles.query(shape, predicate="dwithin", distance=.24)):
                    continue
                yield shape, center
                break
