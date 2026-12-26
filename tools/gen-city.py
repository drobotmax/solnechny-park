"""Bake streamed city assets from Overpass out geom JSON and a terrain GeoTIFF."""

import argparse
import gzip
from hashlib import sha256
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw
from shapely import make_valid
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import polygonize, unary_union
from shapely.strtree import STRtree
from city_access import paved_links
from city_aquamarine import (BUILDING as AQUAMARINE_BUILDING, SIGNS as AQUAMARINE_SIGNS,
                             START as AQUAMARINE_START, STAVROPOLSKAYA_LANES,
                             Aquamarine, aquamarine_style)
from city_beetle import bake_body, bake_wheel
from city_bulgaria import SIGNS as BULGARIA_SIGNS, START as BULGARIA_START, BulgariaCinema, bulgaria_style
from city_kubsu import SIGNS as KUBSU_SIGNS, START as KUBSU_START, KubSUPlaza
from city_starokubanskaya import SIGNS as STARO_SIGNS, START as STARO_START, StarokubanskayaJunction
from city_tamanskaya import SIGNS as TAMAN_SIGNS, START as TAMAN_START, TamanskayaWest
from city_krasnodar1 import (KRASNODAR1_START, SIGNS as K1_SIGNS, VISHNYAKOVSKY_START,
                             VishnyakovskyAndStation, krasnodar1_style)
from city_stavropolskaya import SIGNS as STAV_SIGNS, StavropolskayaStorefronts
from city_center import SIGNS as CENTER_SIGNS, START as CENTER_START, KrasnodarCenter
from city_krasnaya_north import (ALEXANDROVSKY_START, SIGNS as KRASNAYA_NORTH_SIGNS,
                                 TEATRALNAYA_START, KrasnayaNorth)
from city_galitsky import (CLOUD_PARK_START, GALITSKY_START, JAPANESE_START,
                           SIGNS as GALITSKY_SIGNS, GalitskyPark, galitsky_style)
from city_chistyakovskaya import (CHISTYAKOVSKAYA_START, SEVERNAYA_START,
                                  SIGNS as CHIST_SIGNS, ChistyakovskayaAndSevernaya)
from city_courtyard import CourtyardDressing
from city_facades import Mesh, bake_building, entrance_sites, number, parts, style_for
from city_frontages import (FRONTAGE_SIGNS, KUBANSKAYA_47, PAIR_ROW, bake_frontage, frontage_entrances,
                            frontage_style, kubanskaya_house_details, tower_bands)
from city_greenery import PLANE_TREE, CorridorGreenery, plane_tree, tall_tree
from city_kubanskaya import PARK_CUT, SHORE_START, START as KUBANSKAYA_START, Kubanskaya
from city_kubanskaya_corner import SIGNS as CORNER_SIGNS, START as CORNER_START, KubanskayaCorner
from city_kubanskaya_west import SIGNS as WEST_SIGNS, START as WEST_START, KubanskayaWestEntrance
from city_kubanskaya_courts import KubanskayaCourts
from city_kubanskaya_details import KubanskayaDetails, street_outbuildings
from city_kubanskaya_podium import SIGNS as PODIUM_SIGNS, START as PODIUM_START, KubanskayaPodium
from city_kubanskaya_towers import CITY_FRONTAGE as KUBANSKAYA_FRONTAGE, street_paving as kubanskaya_tower_paving
from city_market import HALL as MARKET_HALL, MARKET_SIGN, START as MARKET_START, EastMarket, market_front, market_style
from city_public_realm import BEETLE_SITE, BEETLE_START, PublicRealm, mapped_parking, street_tree
from city_scenes import CityScenes, PLACARDS, landmark_face
from city_selezneva import SeleznevaCourts
from city_shade import DaylightShade
from city_streets import (bake_birch, bake_lamp, bake_sign, bake_tree, crossing_markings, lamp_sites,
                          lane_markings, sign_sites, terrain_marking, tree_sites)
from city_terrain import STEP, Terrain

SIZE = 512
PIXELS = 1024
PAVING_SAMPLES = 4
GRID = (0, -256)
LIMITS = (-14, -9, 1, 2)
STARTS = {
    "city-aivazovsky": [-1707.2,-1218.03,-.74],
    "city-selezneva": [-902.24,-1752.08,.40],
    "city-kubanskaya": KUBANSKAYA_START,
    "city-market": MARKET_START,
}
STREET_NAMES = {
    "city-aivazovsky": ["Айвазовского","Ставропольская"],
    "city-selezneva": ["Селезнёва","Стасова"],
    "city-kubanskaya": ["Кубанская","Ставропольская"],
    "city-market": ["Восточный рынок","Стасова"],
}
LAWN, PATH, ROAD, WATER, BUILDING, SAND, WOOD, PARKING, OUTSIDE, FENCE = 1, 2, 3, 4, 5, 6, 8, 9, 10, 13
ASPHALT_PATH, CONCRETE_PATH = 40, 41
PATH_FINISHES = {"asphalt": ASPHALT_PATH, "concrete": CONCRETE_PATH,
                 "concrete:plates": CONCRETE_PATH, "concrete:lanes": CONCRETE_PATH}
DRIVING_WIDTH = {
    "motorway": 13, "trunk": 12, "primary": 10, "secondary": 9, "tertiary": 7,
    "unclassified": 5.5, "residential": 5.5, "living_street": 4.5, "service": 3.5, "road": 5,
}
WALKING_WIDTH = {"footway": 2, "path": 1.8, "cycleway": 2.5, "pedestrian": 6, "steps": 2, "track": 3, "bridleway": 2}
UNPAVED = {"unpaved", "dirt", "ground", "earth", "grass", "sand", "gravel", "fine_gravel", "compacted", "mud"}
INACTIVE = {"no", "construction", "proposed", "razed", "demolished", "disused"}


def get_elements(source, group):
    data = json.loads((source / f"local-osm-{group}.json").read_text())
    if data.get("remark") or not data.get("elements"):
        raise ValueError(f"Incomplete OSM extract for {group}: {data.get('remark')}")
    return data["osm3s"]["timestamp_osm_base"], data["elements"]


def corrected(geometry):
    return geometry if geometry.is_valid else make_valid(geometry)


class Projector:
    def __init__(self, origin, window):
        self.lat, self.lon = origin
        self.kx = 111320 * math.cos(math.radians(self.lat))
        self.kz = 110540
        self.window = window
        x0, z0, x1, z1 = window.bounds
        self.west, self.east = self.lon+x0/self.kx, self.lon+x1/self.kx
        self.south, self.north = self.lat-z1/self.kz, self.lat-z0/self.kz

    def overlaps(self, bounds):
        return (bounds["maxlon"] >= self.west and bounds["minlon"] <= self.east
                and bounds["maxlat"] >= self.south and bounds["minlat"] <= self.north)

    def points(self, raw):
        return [((p["lon"]-self.lon)*self.kx, (self.lat-p["lat"])*self.kz) for p in raw if p]

    def area(self, obj):
        if obj["type"] == "way":
            raw = obj.get("geometry", [])
            if len(raw) >= 4 and raw[0] == raw[-1]:
                return corrected(Polygon(self.points(raw)))
        if obj["type"] != "relation" or obj["tags"].get("type") != "multipolygon":
            return None
        if "bounds" in obj and not self.overlaps(obj["bounds"]):
            return None
        rings = {"outer": [], "inner": []}
        for member in obj.get("members", []):
            role = member.get("role") or "outer"
            coords = self.points(member.get("geometry", []))
            if member["type"] == "way" and role in rings and len(coords) >= 2:
                rings[role].append(LineString(coords))
        outer = unary_union([corrected(p) for p in polygonize(rings["outer"])])
        inner = unary_union([corrected(p) for p in polygonize(rings["inner"])])
        return outer.difference(inner)


def features(source, projector):
    timestamps = {}
    ground, buildings, crossings, road_lights = [], [], [], []
    road_axes, painted_axes = [], []
    path_finishes = {}
    for group in ("context", "roads", "buildings"):
        timestamps[group], objects = get_elements(source, group)
        for obj in objects:
            tags = obj.get("tags", {})
            if obj["type"] == "node":
                continue
            if group == "roads":
                raw = obj.get("geometry", [])
                if len(raw) < 2:
                    continue
                line = LineString(projector.points(raw))
                if not projector.window.intersects(line) or line.length < .1:
                    continue
                highway = tags["highway"].removesuffix("_link")
                if highway in DRIVING_WIDTH:
                    width = number(tags.get("width")) or 3.15*number(tags.get("lanes")) or DRIVING_WIDTH[highway]
                    half = max(2, min(24, width))/2
                    paved = tags.get("surface") not in UNPAVED
                    if (paved and highway in {"primary","secondary","tertiary","residential"} and
                            tags.get("sidewalk") not in {"no","separate"} and tags.get("bridge") in {None,"no"}):
                        ground.append((4, PATH, line.buffer(half+1.35, quad_segs=3)))
                    ground.append((5, ROAD if paved else SAND, line.buffer(half, quad_segs=3)))
                    if paved and tags.get("lit")=="yes" and tags.get("bridge") in {None,"no"}:
                        road_lights.append((line,half))
                    if all(tags.get(tag) in (None,"no","0") for tag in ("bridge","tunnel","layer")):
                        road_axes.append(line)
                        lanes = number(tags.get("lanes"))
                        if (paved and tags["highway"] in {"primary","secondary","tertiary"}
                                and line.length>24 and half>=3
                                and tags.get("junction") not in {"roundabout","circular"}
                                and (lanes==2 or not lanes and tags.get("oneway") in (None,"no"))):
                            painted_axes.append(line)
                elif highway in WALKING_WIDTH:
                    paved = tags.get("surface") not in UNPAVED and highway not in {"track", "bridleway", "steps"}
                    width = number(tags.get("width")) or WALKING_WIDTH[highway]
                    crossing = tags.get("footway")=="crossing"
                    shape = line.buffer(max(1,min(12,width))/2,quad_segs=3)
                    ground.append((4 if crossing else 6,PATH if paved else SAND,shape))
                    finish = PATH_FINISHES.get(tags.get("surface"))
                    if paved and finish:
                        path_finishes[id(shape)] = finish
                    if crossing and paved and tags.get("crossing") not in {"no","unmarked"} and tags.get("crossing:markings")!="no":
                        crossings.append((line,min(4.2,max(2.4,width))))
                continue
            geometry = projector.area(obj)
            if geometry is None or geometry.is_empty or not projector.window.intersects(geometry):
                continue
            if group == "buildings":
                if tags["building"] not in INACTIVE:
                    for polygon in parts(geometry, "Polygon"):
                        if polygon.area >= 2:
                            buildings.append((obj["id"], tags, orient(polygon, sign=1)))
            elif (tags.get("natural") == "water" or tags.get("waterway") == "riverbank") and tags.get("amenity") != "fountain" and tags.get("water") != "fountain" and not (tags.get("water") in ("pond", "reflecting_pool", "basin") and geometry.area < 8000):
                ground.append((3, WATER, geometry))
            else:
                category = WOOD if tags.get("natural") == "wood" else LAWN
                ground.append((2, category, geometry))
    return timestamps, ground, buildings, crossings, road_lights, road_axes, painted_axes, path_finishes


def paint(image, polygon, value, pixels):
    # Local patch painting preserves any previous surface in courtyard holes.
    outer = pixels(polygon.exterior)
    draw = ImageDraw.Draw(image)
    if not polygon.interiors:
        draw.polygon(outer, fill=value)
        return
    mask = Image.new("1", image.size)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.polygon(outer, fill=1)
    for ring in polygon.interiors:
        mask_draw.polygon(pixels(ring), fill=0)
    image.paste(value, (0, 0), mask)


def surface_layers(ground, buildings, park_bounds, finishes, shade, x0, z0):
    # One shared texel on either side lets the GPU filter across tile boundaries.
    side = PIXELS + 2
    resolution = PIXELS/SIZE*PAVING_SAMPLES
    origin_x,origin_z=round(x0*resolution),round(z0*resolution)

    def pixels(ring):
        return [(math.floor(x*resolution)-origin_x, math.floor(z*resolution)-origin_z)
                for x,z in ring.coords]

    field = Image.new("L", (side*PAVING_SAMPLES,)*2)
    for _, value, geometry in ground:
        if value not in (PATH, ROAD, PARKING, SAND):
            continue
        # Rasterize the same ring in both tiles to keep scanlines aligned.
        finish = 0 if value==SAND else finishes.get(id(geometry),ROAD if value==PARKING else value)
        for polygon in parts(geometry, "Polygon"):
            paint(field, polygon, finish, pixels)
    paint(field, park_bounds, 0, pixels)
    shadow = shade.tile(x0+SIZE/PIXELS,z0+SIZE/PIXELS,SIZE,paint)
    if not field.getbbox() and not shadow.getbbox():
        return None,None
    for geometry in buildings:
        for polygon in parts(geometry, "Polygon"):
            paint(field, polygon, 0, pixels)
    def coverage(image, values, extent):
        return image.point([255 if i in values else 0 for i in range(256)]).resize((extent,extent),Image.Resampling.BOX)

    path = coverage(field,(PATH,ASPHALT_PATH,CONCRETE_PATH),side)
    road = coverage(field,(ROAD,),side)
    end = (PIXELS+1)*PAVING_SAMPLES
    interior = field.crop((PAVING_SAMPLES,PAVING_SAMPLES,end,end))
    asphalt = coverage(interior,(ASPHALT_PATH,),SIZE)
    concrete = coverage(interior,(CONCRETE_PATH,),SIZE)
    appearance = Image.merge("RGB",(asphalt,concrete,shadow))
    padded = np.pad(np.asarray(appearance),((1,1),(1,1),(0,0)),mode="edge")
    return Image.merge("LA",(path,road)).tobytes(),padded.tobytes()


def match_tile_edges(jobs, layer, side, channels):
    # Copy neighboring interior samples into the gutter, including diagonal corners.
    shape=(side+2,side+2,channels)
    tiles={(job["ix"],job["iz"]):np.memmap(job[layer],dtype=np.uint8,mode="r+",shape=shape)
           for job in jobs if job[layer]}
    inner=slice(1,-1)
    padding={-1:(0,-2),0:(inner,inner),1:(-1,1)}
    for (x,z), tile in tiles.items():
        for dz,(out_z,in_z) in padding.items():
            for dx,(out_x,in_x) in padding.items():
                neighbor=tiles.get((x+dx,z+dz))
                if neighbor is not None and (dx or dz):
                    tile[out_z,out_x]=neighbor[in_z,in_x]
        tile.flush()


def plan_entrances(ground, buildings, inherited, blockers, park_buildings, city, terrain):
    paths = STRtree([geometry for _,category,geometry in ground if category in (PATH,ROAD)])
    sites = {}
    for i,(identity,tags,footprint) in enumerate(buildings):
        if i in inherited or not city.intersects(footprint):
            continue
        ring = list(footprint.exterior.coords)
        style = style_for(identity,tags,footprint.area)
        sites[i] = entrance_sites(zip(ring,ring[1:]),style,paths,blockers)
    footways = [geometry for _,category,geometry in ground if category==PATH]
    barriers = STRtree([*blockers.geometries, *park_buildings,
                        *(geometry for _,category,geometry in ground if category in (ROAD,SAND))])
    return sites,list(paved_links(sites.values(),footways,barriers,city,terrain))


def legacy_facade_cuts(park_rect, park_bounds, park_buildings, buildings, building_index, inherited):
    cuts = []
    for frontage_ids in (KUBANSKAYA_FRONTAGE,(KUBANSKAYA_47,)):
        frontage = unary_union([shape for identity,_,shape in buildings if identity in frontage_ids])
        left,north,right,_ = frontage.buffer(1).bounds
        clip = box(left,north,right,park_rect.bounds[1])
        for shape in park_buildings:
            if not clip.intersects(shape):
                continue
            if shape.intersection(park_bounds).area>.03 or not any(
                    j not in inherited and shape.intersection(buildings[j][2]).area>=.88*shape.area
                    for j in building_index.query(shape)):
                raise ValueError("The Kubanskaya facade clip would hide a building without a city replacement")
        cuts.append(clip.bounds)
    return cuts


def make_tiles(source, park_path, dem, out):
    park = json.loads(park_path.read_text())
    park_rect = box(park["x0"], park["z0"], park["x0"]+park["w"]*park["mpp"],
                    park["z0"]+park["h"]*park["mpp"])
    park_bounds = park_rect.difference(box(park["x0"],park["z0"],*PARK_CUT))
    west, north, east, south = LIMITS
    world = box(GRID[0]+west*SIZE, GRID[1]+north*SIZE, GRID[0]+east*SIZE, GRID[1]+south*SIZE)
    if not world.covers(park_rect):
        raise ValueError("The pilot must contain the existing park")
    projection = Projector(park["origin"], world.buffer(32))
    timestamps, ground, buildings, crossings, road_lights, road_axes, painted_axes, finishes = features(source, projection)
    if len(set(timestamps.values())) != 1:
        raise ValueError("City extracts must come from the same OSM snapshot")
    water = unary_union([geometry for _,category,geometry in ground if category==WATER])
    city = world.difference(park_bounds)
    outbuildings = street_outbuildings(buildings,city,[water,*(g for _,category,g in ground if category==ROAD)])
    buildings.extend(outbuildings)
    terrain = Terrain(dem,projection,world,park_rect,water,PARK_CUT)
    buildings_index = STRtree([item[2] for item in buildings])
    entrances_blocked_by = STRtree([*buildings_index.geometries, water])
    park_buildings = [corrected(Polygon(building["pts"])) for building in park["buildings"]]
    legacy = [shape for shape in park_buildings if shape.intersection(park_bounds).area>.03]
    legacy_index = STRtree(legacy)
    inherited = set()
    for i,(_,_,footprint) in enumerate(buildings):
        if park_bounds.covers(footprint):
            continue
        # A building crossing the park's edge still has one complete legacy
        # mesh. Include its outside collision mask without adding a second skin.
        if any(footprint.intersection(legacy[j]).area>=.88*max(footprint.area,legacy[j].area)
               for j in legacy_index.query(footprint)):
            inherited.add(i)
    facade_cuts = legacy_facade_cuts(park_rect,park_bounds,park_buildings,buildings,buildings_index,inherited)
    _,raw_roads = get_elements(source,"roads")
    kuban = Kubanskaya(raw_roads,projection,[*entrances_blocked_by.geometries,*legacy],city,water)
    ground.append((6.1,ROAD,kuban.road))
    for walk in kuban.walks:
        ground.append((2.5,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    court_roads = unary_union([shape.intersection(kuban.focus) for _,category,shape in ground
                               if category==ROAD and shape.intersects(kuban.focus)])
    kuban_courts = KubanskayaCourts(city,kuban.solid,court_roads)
    for walk in kuban_courts.walks:
        ground.append((2.6,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    ground.extend((2.4,PARKING,shape) for shape in kuban_courts.parking)
    ground.extend((2.3,SAND,shape) for shape,_ in kuban_courts.pads)
    sites,links = plan_entrances(ground, buildings, inherited, entrances_blocked_by, legacy, city, terrain)
    # Existing mapped surfaces and footprints keep draw priority over the new approaches.
    ground.extend((2.5,PATH,shape) for shape,_ in links)
    ground.extend((2.5,PATH,shape) for shape in kubanskaya_tower_paving(buildings,entrances_blocked_by.geometries))
    courts = SeleznevaCourts(ground,buildings,sites)
    for walk in courts.walks:
        ground.append((2.5,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    road_areas = [geometry for _,category,geometry in ground if category==ROAD]
    marked = crossing_markings(crossings,road_areas)
    scenes = CityScenes(park["origin"],road_areas)
    tram_bounds = [track.buffer(2.4) for track in scenes.tracks]
    stop_bounds = [Point(stop["at"]).buffer(2.35) for stop,_ in scenes.stops]
    market = EastMarket(buildings,city,road_areas,tram_bounds)
    bulgaria = BulgariaCinema(buildings,city,road_areas)
    kubsu = KubSUPlaza(buildings,city,road_areas)
    staro = StarokubanskayaJunction(buildings,city,road_areas,tram_bounds,stop_bounds)
    taman = TamanskayaWest(buildings,city,road_areas,tram_bounds)
    k1 = VishnyakovskyAndStation(buildings,city,road_areas,tram_bounds)
    stav_shops = StavropolskayaStorefronts(buildings)
    center = KrasnodarCenter(buildings,city,road_areas,tram_bounds)
    krasnaya_north = KrasnayaNorth(buildings,city,road_areas,tram_bounds)
    galitsky = GalitskyPark(buildings,city,road_areas,tram_bounds,water)
    chist = ChistyakovskayaAndSevernaya(buildings,city,road_areas,tram_bounds)
    podium = KubanskayaPodium(buildings,city,road_areas,marked)
    podium.grade(terrain)
    corner = KubanskayaCorner(buildings,city,road_areas,kuban,marked,podium)
    west_entrance = KubanskayaWestEntrance(buildings,city,road_areas,kuban,corner)
    frontage_axes = {item["id"]: LineString(projection.points(item["geometry"])) for item in raw_roads
                     if item["id"] in STAVROPOLSKAYA_LANES}
    aquamarine = Aquamarine(buildings,city,road_areas,tram_bounds,stop_bounds,marked,
                           frontage_axes,podium.sidewalk)
    ground.extend((2.59,PATH,shape) for shape in (podium.walk,podium.apron))
    ground.append((2.61,PARKING,podium.parking))
    finishes[id(podium.parking)] = CONCRETE_PATH
    ground.extend((2.64,PATH,shape) for shape in (corner.walk,corner.front_walk))
    ground.append((2.62,PARKING,corner.parking))
    finishes[id(corner.front_walk)] = CONCRETE_PATH
    ground.append((2.65,PATH,west_entrance.apron))
    ground.append((2.63,PARKING,west_entrance.parking))
    ground.append((2.67,LAWN,west_entrance.islands))
    finishes[id(west_entrance.apron)] = CONCRETE_PATH
    ground.append((2.58,PATH,aquamarine.paving))
    ground.append((2.46,PARKING,aquamarine.parking))
    for walk in market.walks:
        ground.append((2.57,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    for walk in bulgaria.walks:
        ground.append((2.58,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    for walk in kubsu.walks:
        ground.append((2.58,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    for walk in staro.walks:
        ground.append((2.58,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    for walk in taman.walks:
        ground.append((2.58,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    for walk in k1.walks:
        ground.append((2.58,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    for walk in center.walks:
        ground.append((2.58,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    for walk in krasnaya_north.walks:
        ground.append((2.58,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    for walk in galitsky.walks:
        ground.append((2.58,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    for walk in chist.walks:
        ground.append((2.58,PATH,walk))
        finishes[id(walk)] = CONCRETE_PATH
    ground.extend((2.3,SAND,shape) for shape in chist.pads)
    ground.extend((2.3,SAND,shape) for shape in center.pads)
    ground.append((2.47,PARKING,market.parking))
    marked_index = STRtree(marked)
    lane_dashes = list(lane_markings(road_axes,[*painted_axes,*aquamarine.lane_axes()],marked))
    lane_index = STRtree(lane_dashes)
    obstructions = [*entrances_blocked_by.geometries, *legacy,
                    *(geometry for _,category,geometry in ground if category in (PATH,ROAD,SAND,PARKING))]
    parking = mapped_parking()
    kuban_details = KubanskayaDetails(kuban,buildings,obstructions,[*parking,kuban_courts.reserved])
    for apron in kuban_details.aprons:
        ground.append((2.46,PATH,apron))
        finishes[id(apron)] = CONCRETE_PATH
    obstructions.extend([*kuban_details.fixed,*aquamarine.obstacles(),*podium.solids,*corner.solids,
                         *west_entrance.solids,*bulgaria.solids,*kubsu.solids,*staro.solids,*taman.solids,*k1.solids,*center.solids,*krasnaya_north.solids,*galitsky.solids,*chist.solids])
    greens = [geometry for _,category,geometry in ground if category in (WOOD,LAWN)]
    barriers = STRtree(obstructions)
    trees = list(tree_sites(city,greens,barriers))
    aquamarine.vegetation(trees)
    podium.vegetation(trees)
    corner.vegetation(trees)
    west_entrance.vegetation(trees,kuban.axis)
    bulgaria.vegetation(trees)
    kubsu.vegetation(trees)
    staro.vegetation(trees)
    taman.vegetation(trees)
    k1.vegetation(trees)
    center.vegetation(trees)
    krasnaya_north.vegetation(trees)
    galitsky.vegetation(trees)
    chist.vegetation(trees)
    _,context = get_elements(source,"context")
    square = next((projection.area(item) for item in context if item["id"]==scenes.square_id),None)
    scenes.vegetation(square,STRtree([*obstructions,*tram_bounds,*stop_bounds]),trees,city)
    greenery = CorridorGreenery(park["origin"],city,
                               STRtree([*obstructions,*tram_bounds,*stop_bounds,*parking,market.parking]),trees)
    ground.extend((1.7,LAWN,shape) for shape in greenery.ground())
    obstructions.extend(greenery.obstacles())
    kuban.vegetation(trees,obstructions)
    kuban_courts.vegetation(trees,obstructions)
    kuban_details.vegetation(trees)
    obstructions.extend(item[-1] for item in kuban_details.plants)
    tree_trunks = [Point(site[:2]).buffer(.31) for site in trees]
    lamps = lamp_sites(city,[*road_lights,*kuban.street_lights()],STRtree([*obstructions,*tree_trunks]))
    signs = list(sign_sites({key:STARTS[key] for key in STREET_NAMES},lamps,city,
                            STRtree([*obstructions,*tree_trunks])))
    placards = [*PLACARDS,MARKET_SIGN,*FRONTAGE_SIGNS,*AQUAMARINE_SIGNS,*PODIUM_SIGNS,*CORNER_SIGNS,*WEST_SIGNS,
                *BULGARIA_SIGNS,*KUBSU_SIGNS,*STARO_SIGNS,*TAMAN_SIGNS,*K1_SIGNS,*STAV_SIGNS,*CENTER_SIGNS,
                *KRASNAYA_NORTH_SIGNS,*GALITSKY_SIGNS,*CHIST_SIGNS,
                dict(name="СТАРАЯ КУБАНЬ",crossStreet="",kind="square")]
    sign_rows = len(STREET_NAMES)+len(placards)
    market_row = len(STREET_NAMES)+len(PLACARDS)
    frontage_row_base = market_row+1
    aquamarine_row = frontage_row_base+len(FRONTAGE_SIGNS)
    podium_row = aquamarine_row+len(AQUAMARINE_SIGNS)
    corner_row = podium_row+len(PODIUM_SIGNS)
    west_row = corner_row+len(CORNER_SIGNS)
    bulgaria_row = west_row+len(WEST_SIGNS)
    kubsu_row = bulgaria_row+len(BULGARIA_SIGNS)
    staro_row = kubsu_row+len(KUBSU_SIGNS)
    taman_row = staro_row+len(STARO_SIGNS)
    k1_row = taman_row+len(TAMAN_SIGNS)
    stav_row = k1_row+len(K1_SIGNS)
    center_row = stav_row+len(STAV_SIGNS)
    krasnaya_north_row = center_row+len(CENTER_SIGNS)
    galitsky_row = krasnaya_north_row+len(KRASNAYA_NORTH_SIGNS)
    chist_row = galitsky_row+len(GALITSKY_SIGNS)
    street_fixtures = [*(Point(site[:2]).buffer(.28) for site in lamps),
                *(Point(sign[:2]).buffer(.27) for sign in signs),*tram_bounds,
                *stop_bounds,*market.obstacles()]
    courtyard_trees = list(courts.trees(trees,STRtree([*obstructions,*street_fixtures,*parking])))
    trees.extend(courtyard_trees)
    tree_trunks.extend(Point(site[:2]).buffer(.31) for site in courtyard_trees)
    shade = DaylightShade(buildings,trees,terrain)
    occupied = [*tree_trunks,*street_fixtures]
    realm = PublicRealm({**STARTS,"city-kubanskaya-shore":SHORE_START},ground,obstructions,crossings,occupied,city,parking)
    dressing = CourtyardDressing(courts,obstructions,occupied,realm)
    paths = [shape for _,category,shape in ground if category==PATH]
    kuban_courts.furnish([*occupied,*realm.obstacles(),*dressing.obstacles()],paths)
    kuban.furnish([*obstructions,*occupied,*realm.obstacles(),*parking,kuban_courts.reserved],occupied,paths)
    driveway_gaps = unary_union([*dressing.parking,*kuban.driveways,*kuban_courts.parking]).buffer(.24)
    ground.extend((2.4,PARKING,shape) for shape in [*parking,*dressing.parking])
    ground.extend((2.4,PARKING,drive) for drive in kuban.driveways)
    ground.append((2.4,PARKING,realm.beetle_bay))
    ground.extend((2.3,SAND,shape) for shape,_ in dressing.pads)
    ground.extend((2.3,SAND,shape) for shape in kuban.pads)
    for link in [*dressing.links,*kuban.play_walks]:
        ground.append((2.5,PATH,link))
        finishes[id(link)] = CONCRETE_PATH
    ground.extend((3.6,FENCE,shape) for shape in
                  [*realm.obstacles(),*dressing.obstacles(),*kuban.obstacles(),*kuban_courts.obstacles(),
                   *kuban_details.obstacles(),*market.obstacles(),*greenery.obstacles()])
    ground.extend((3.5,FENCE,footprint) for footprint in tree_trunks)
    ground.extend((6.2,FENCE,shape) for shape in aquamarine.obstacles() if not shape.is_empty)
    ground.extend((6.2,FENCE,shape) for shape in podium.solids)
    ground.extend((6.2,FENCE,shape) for shape in corner.solids)
    ground.extend((6.2,FENCE,shape) for shape in west_entrance.solids if not shape.is_empty)
    ground.extend((6.2,FENCE,shape) for shape in bulgaria.solids if not shape.is_empty)
    ground.extend((6.2,FENCE,shape) for shape in kubsu.solids if not shape.is_empty)
    ground.extend((6.2,FENCE,shape) for shape in staro.solids if not shape.is_empty)
    ground.extend((6.2,FENCE,shape) for shape in taman.solids if not shape.is_empty)
    ground.extend((6.2,FENCE,shape) for shape in k1.solids if not shape.is_empty)
    ground.extend((6.2,FENCE,shape) for shape in center.solids if not shape.is_empty)
    ground.extend((6.2,FENCE,shape) for shape in krasnaya_north.solids if not shape.is_empty)
    ground.extend((6.2,FENCE,shape) for shape in galitsky.solids if not shape.is_empty)
    ground.extend((6.2,FENCE,shape) for shape in chist.solids if not shape.is_empty)
    ground.extend((3.5,FENCE,Point(site[:2]).buffer(.22)) for site in lamps)
    ground.extend((3.5,FENCE,Point(sign[:2]).buffer(.19)) for sign in signs if sign[-1])
    tree_index = STRtree([Point(site[:2]) for site in trees])
    lamp_index = STRtree([Point(site[:2]) for site in lamps])
    sign_index = STRtree([Point(sign[:2]) for sign in signs])
    ground_index = STRtree([item[2] for item in ground])
    out.mkdir(parents=True, exist_ok=True)
    elevation_bytes=gzip.compress(terrain.grid.tobytes(),mtime=0)
    elevation_name=f"elevation-{sha256(elevation_bytes).hexdigest()[:12]}.bin.gz"
    (out/elevation_name).write_bytes(elevation_bytes)
    with tempfile.TemporaryDirectory(prefix="park-city-") as directory:
        scratch = Path(directory)
        jobs = []
        for iz in range(north, south):
            for ix in range(west, east):
                if iz < -4 and not (-14 <= ix <= -2):
                    continue
                x0, z0 = GRID[0]+ix*SIZE, GRID[1]+iz*SIZE
                rect = box(x0, z0, x0+SIZE, z0+SIZE)
                area = rect.difference(park_bounds)
                if area.is_empty:
                    continue
                image, mesh = Image.new("L", (PIXELS,PIXELS), OUTSIDE), Mesh()
                texel = SIZE/PIXELS
                gutter = box(x0-texel, z0-texel, x0+SIZE+texel, z0+SIZE+texel).difference(park_bounds)
                tile_ground = [ground[index] for index in sorted(ground_index.query(gutter),
                               key=lambda index: (ground[index][0], index))]
                tile_buildings = sorted(buildings_index.query(gutter))

                def mask_pixels(ring):
                    return [((x-x0)*PIXELS/SIZE, (z-z0)*PIXELS/SIZE) for x,z in ring.coords]

                for _, value, geometry in tile_ground:
                    for polygon in parts(geometry.intersection(area), "Polygon"):
                        paint(image, polygon, value, mask_pixels)
                for index in tile_buildings:
                    identity, tags, geometry = buildings[index]
                    if identity==MARKET_HALL:
                        continue
                    clipped = geometry.intersection(area)
                    if clipped.area<=.03:
                        continue
                    for polygon in parts(clipped, "Polygon"):
                        paint(image, polygon, BUILDING, mask_pixels)
                    if index not in inherited:
                        style = galitsky_style(identity,krasnodar1_style(identity,bulgaria_style(identity,aquamarine_style(identity,market_style(identity,frontage_style(identity,tags,geometry.area))))))
                        doors = ({} if identity==AQUAMARINE_BUILDING else
                                 frontage_entrances(identity,geometry,style,sites[index]))
                        if identity==AQUAMARINE_BUILDING:
                            bake_building(mesh,aquamarine.outline,aquamarine.outline.intersection(area),
                                          area,terrain,tags,identity,doors,entrances_blocked_by,style)
                        else:
                            bake_building(mesh,geometry,clipped,area,terrain,tags,identity,doors,entrances_blocked_by,style)
                        landmark_face(mesh,identity,tags,geometry,area,len(STREET_NAMES),sign_rows,terrain)
                        market_front(mesh,identity,geometry,area,terrain,market_row,sign_rows)
                        bake_frontage(mesh,identity,geometry,area,terrain,style,doors,frontage_row_base,sign_rows)
                        kubanskaya_house_details(mesh,identity,tags,geometry,area,terrain,style,doors)
                        tower_bands(mesh,identity,geometry,area,terrain,style)
                for index in sorted(marked_index.query(area,predicate="intersects")):
                    terrain_marking(mesh,marked[index].intersection(area),terrain)
                for index in sorted(lane_index.query(area,predicate="intersects")):
                    terrain_marking(mesh,lane_dashes[index].intersection(area),terrain,(213,208,190))
                for index in sorted(tree_index.query(area,predicate="covers")):
                    site = trees[index]
                    if site[3]==PLANE_TREE:
                        plane_tree(mesh,site,terrain)
                    elif site[3]>=6:
                        tall_tree(mesh,site,terrain)
                    elif site[3]==5:
                        bake_birch(mesh,site,terrain)
                    else:
                        render_tree = street_tree if realm.district.covers(tree_index.geometries[index]) else bake_tree
                        render_tree(mesh,site,terrain)
                for index in sorted(lamp_index.query(area,predicate="covers")):
                    bake_lamp(mesh,lamps[index],terrain)
                for index in sorted(sign_index.query(area,predicate="covers")):
                    bake_sign(mesh,signs[index],sign_rows,terrain)
                # The tracks cross the legacy ground at Tramvaynaya without replacing its surface.
                scenes.rail_tile(mesh,rect,terrain)
                scenes.tile(mesh,area,terrain,len(STREET_NAMES),sign_rows)
                market.bake(mesh,area,terrain,market_row,sign_rows)
                aquamarine.bake_front(mesh,area,terrain,aquamarine_row,sign_rows)
                aquamarine.bake_shops(mesh,area,terrain,aquamarine_row,sign_rows)
                aquamarine.bake_street(mesh,area,terrain,aquamarine_row,sign_rows)
                podium.bake(mesh,area,terrain,podium_row,frontage_row_base+PAIR_ROW+1,sign_rows)
                corner.bake(mesh,area,terrain,corner_row,frontage_row_base+PAIR_ROW,sign_rows)
                west_entrance.bake(mesh,area,terrain,west_row,sign_rows)
                bulgaria.bake(mesh,area,terrain,bulgaria_row,sign_rows)
                kubsu.bake(mesh,area,terrain,kubsu_row,sign_rows)
                staro.bake(mesh,area,terrain,staro_row,sign_rows)
                taman.bake(mesh,area,terrain,taman_row,sign_rows)
                k1.bake(mesh,area,terrain,k1_row,sign_rows)
                stav_shops.bake(mesh,area,terrain,stav_row,sign_rows)
                center.bake(mesh,area,terrain,center_row,sign_rows)
                krasnaya_north.bake(mesh,area,terrain,krasnaya_north_row,sign_rows)
                galitsky.bake(mesh,area,terrain,galitsky_row,sign_rows)
                chist.bake(mesh,area,terrain,chist_row,sign_rows)
                greenery.bake(mesh,area,terrain)
                realm.bake(mesh,area,terrain,driveway_gaps)
                courts.bake(mesh,area,terrain)
                dressing.bake(mesh,area,terrain)
                kuban.bake(mesh,area,terrain,sign_rows-1,sign_rows)
                kuban_courts.bake(mesh,area,terrain)
                kuban_details.bake(mesh,area,terrain)
                closed_buildings = (buildings[i][2] for i in tile_buildings if buildings[i][0]!=MARKET_HALL)
                coverage,appearance = surface_layers(tile_ground,closed_buildings,
                                                     park_bounds,finishes,shade,x0-texel,z0-texel)
                coverage_path = scratch/f"paving-{ix}-{iz}" if coverage is not None else None
                appearance_path = scratch/f"appearance-{ix}-{iz}" if appearance is not None else None
                if coverage_path is not None:
                    coverage_path.write_bytes(coverage)
                if appearance_path is not None:
                    appearance_path.write_bytes(appearance)
                mask_source, mesh_source, uv_source = (scratch/f"{prefix}-{ix}-{iz}" for prefix in ("mask","mesh","uv"))
                mask_source.write_bytes(image.tobytes())
                if sys.byteorder != "little":
                    mesh.data.byteswap()
                    mesh.uv.byteswap()
                mesh_source.write_bytes(mesh.data.tobytes())
                uv_source.write_bytes(mesh.uv.tobytes())
                jobs.append(dict(ix=ix, iz=iz, cx=x0+SIZE/2, cz=z0+SIZE/2, pixels=PIXELS,
                                 paving=str(coverage_path) if coverage_path is not None else None,
                                 appearance=str(appearance_path) if appearance_path is not None else None,
                                 mask=str(mask_source), mesh=str(mesh_source), uv=str(uv_source)))
        match_tile_edges(jobs,"paving",PIXELS,2)
        match_tile_edges(jobs,"appearance",SIZE,3)
        beetle_jobs = []
        for key,bake,radius in (("body",bake_body,2.42),("wheel",bake_wheel,.34)):
            mesh = Mesh()
            bake(mesh)
            source_mesh = scratch/f"beetle-{key}"
            if sys.byteorder != "little":
                mesh.data.byteswap()
            source_mesh.write_bytes(mesh.data.tobytes())
            beetle_jobs.append(dict(id=key,mesh=str(source_mesh),radius=radius))
        job_file = scratch/"jobs.json"
        job_file.write_text(json.dumps(dict(tiles=jobs,beetle=beetle_jobs)))
        packer = Path(__file__).with_name("pack-city-tile.cjs")
        packed = json.loads(subprocess.check_output(["node", str(packer), str(job_file), str(out)], text=True))
    elevation = dict(step=STEP, cols=terrain.grid.shape[1], rows=terrain.grid.shape[0],
                     src=elevation_name, bytes=len(elevation_bytes), datum=round(terrain.datum,3))
    streets = [dict(id=key,name=name,crossStreet=cross_street) for key,(name,cross_street) in STREET_NAMES.items()]
    districts = {key:{mode:data[mode] for mode in ("roads","walks")}
                 for key,data in scenes.districts.items()}
    districts.update(kuban.traffic())
    districts["city-market"] = market.traffic()
    districts["city-aquamarine"] = aquamarine.traffic()
    districts["city-bulgaria"] = bulgaria.traffic()
    districts["city-kubsu"] = kubsu.traffic()
    districts["city-starokubanskaya"] = staro.traffic()
    districts["city-tamanskaya"] = taman.traffic()
    districts["city-vishnyakovsky"] = k1.vishnyakovsky_traffic()
    districts["city-krasnodar-one"] = k1.krasnodar1_traffic()
    districts["city-krasnaya"] = center.traffic()
    districts["city-teatralnaya"] = krasnaya_north.teatralnaya_traffic()
    districts["city-alexandrovsky"] = krasnaya_north.alexandrovsky_traffic()
    districts["city-galitsky"] = galitsky.galitsky_traffic()
    districts["city-japanese-garden"] = galitsky.japanese_traffic()
    districts["city-cloud-park"] = galitsky.cloud_traffic()
    districts["city-chistyakovskaya"] = chist.chistyakovskaya_traffic()
    districts["city-severnaya"] = chist.severnaya_traffic()
    starts = {**STARTS, "city-selezneva-beetle": BEETLE_START, "city-kubanskaya-shore": SHORE_START,
              "city-aquamarine": AQUAMARINE_START, "city-kubanskaya-shops": PODIUM_START,
              "city-kubanskaya-corner": CORNER_START, "city-kubanskaya-lexica": WEST_START,
              "city-bulgaria": BULGARIA_START, "city-kubsu": KUBSU_START,
              "city-starokubanskaya": STARO_START, "city-tamanskaya": TAMAN_START,
              "city-vishnyakovsky": VISHNYAKOVSKY_START, "city-krasnodar-one": KRASNODAR1_START,
              "city-krasnaya": CENTER_START, "city-teatralnaya": TEATRALNAYA_START,
              "city-alexandrovsky": ALEXANDROVSKY_START, "city-galitsky": GALITSKY_START,
              "city-japanese-garden": JAPANESE_START, "city-cloud-park": CLOUD_PARK_START,
              "city-chistyakovskaya": CHISTYAKOVSKAYA_START,
              "city-severnaya": SEVERNAYA_START}
    manifest = dict(version=2, size=SIZE, pixels=PIXELS, origin=GRID, limits=LIMITS,
                    start=[4.5,-451,-0.22], starts=starts, streets=streets, parkCut=PARK_CUT,
                    parkFacadeCut=facade_cuts[0], parkFacadeCuts=facade_cuts,
                    placards=placards, districts=districts, tramRoutes=scenes.routes,
                    timestamp=timestamps["roads"], elevation=elevation, tiles=packed["tiles"],
                    beetle=dict(home=BEETLE_SITE, **packed["beetle"]))
    (out/"manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False)+"\n")
    tiles=packed["tiles"]
    print(f"{len(tiles)} tiles, {sum(t['bytes'] for t in tiles):,} bytes, "
          f"{len(inherited)} legacy buildings retained, {len(links)} entrance walkways")
    print(f"{len(marked)} marked crossings, {len(lane_dashes)} lane dashes, "
          f"{len(trees)} trees, {len(lamps)} lamps, {len(signs)} street signs")
    print(f"Tram corridors: {len(greenery.added)} canopy trees, {len(greenery.shrubs)} shrub clusters. "
          f"East Market: {len(market.stalls)} produce stalls, {len(market.bays)} parking bays")
    print(f"{len(realm.details)} furniture sites, {len(realm.parking)} parking bays, {len(realm.cars)} parked cars")
    print(f"{len(courtyard_trees)} courtyard trees, {sum(walk.area for walk in courts.walks):.0f} m² of courtyard paving")
    print(f"{len(dressing.pads)} courtyard playgrounds, {len(dressing.cars)} residential cars, "
          f"{len(dressing.plants)} planted patches")
    print(f"Kubanskaya: {len(kuban.cars)} parking bays, "
          f"{len(kuban.pads)} play areas, {len(kuban.beds)} flower beds, {len(kuban.benches)} benches")
    print(f"Kubanskaya courtyards: {len(kuban_courts.bays)} marked bays, {len(kuban_courts.cars)} cars, "
          f"{len(kuban_courts.pads)} playgrounds, {len(kuban_courts.play)} play fixtures, "
          f"{len(kuban_courts.fences)} fence sections")
    addresses = sum(tags.get("addr:street")=="Кубанская улица" and shape.intersects(kuban.focus)
                    for _,tags,shape in buildings)
    print(f"Kubanskaya streetscape: {addresses} addressed buildings, {len(outbuildings)} outbuildings, "
          f"{int(kuban_details.canopy is not None)} canopy, {sum(line.length for _,line in kuban_details.fences):.0f} m "
          f"of fencing, {len(kuban_details.trees)} trees, {len(kuban_details.plants)} hedges and flower beds, "
          f"{len(kuban_details.waste)} waste collection sites and {len(kuban_details.urns)} litter bins")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--park", type=Path, default=Path("park/park.json"))
    parser.add_argument("--elevation", type=Path, default=Path("tools/data/krasnodar-gedtm30.tif"))
    parser.add_argument("--out", type=Path, default=Path("park/city"))
    args = parser.parse_args()
    make_tiles(args.source, args.park, args.elevation, args.out)
