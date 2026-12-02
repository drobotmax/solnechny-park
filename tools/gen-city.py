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

from PIL import Image, ImageDraw
from shapely import make_valid
from shapely.geometry import LineString, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import polygonize, unary_union
from shapely.strtree import STRtree
from city_facades import Mesh, bake_building, number, parts
from city_terrain import STEP, Terrain

SIZE = 512
PIXELS = 1024
GRID = (0, -256)
LIMITS = (-3, -2, 1, 2)
LAWN, PATH, ROAD, WATER, BUILDING, SAND, WOOD, PARKING, OUTSIDE = 1, 2, 3, 4, 5, 6, 8, 9, 10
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
    ground, buildings = [], []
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
                elif highway in WALKING_WIDTH:
                    paved = tags.get("surface") not in UNPAVED and highway not in {"track", "bridleway", "steps"}
                    width = number(tags.get("width")) or WALKING_WIDTH[highway]
                    ground.append((6, PATH if paved else SAND, line.buffer(max(1, min(12, width))/2, quad_segs=3)))
                continue
            geometry = projector.area(obj)
            if geometry is None or geometry.is_empty or not projector.window.intersects(geometry):
                continue
            if group == "buildings":
                if tags["building"] not in INACTIVE:
                    for polygon in parts(geometry, "Polygon"):
                        if polygon.area >= 2:
                            buildings.append((obj["id"], tags, orient(polygon, sign=1)))
            elif tags.get("natural") == "water" or tags.get("waterway") == "riverbank":
                ground.append((3, WATER, geometry))
            else:
                category = WOOD if tags.get("natural") == "wood" else LAWN
                ground.append((2, category, geometry))
    return timestamps, ground, buildings


def paint(image, polygon, value, x0, z0):
    # Local patch painting preserves any previous surface in courtyard holes.
    def pixels(ring):
        return [((x-x0)*PIXELS/SIZE, (z-z0)*PIXELS/SIZE) for x,z in ring.coords]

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


def make_tiles(source, park_path, dem, out):
    park = json.loads(park_path.read_text())
    park_bounds = box(park["x0"], park["z0"], park["x0"]+park["w"]*park["mpp"],
                      park["z0"]+park["h"]*park["mpp"])
    west, north, east, south = LIMITS
    world = box(GRID[0]+west*SIZE, GRID[1]+north*SIZE, GRID[0]+east*SIZE, GRID[1]+south*SIZE)
    if not world.covers(park_bounds):
        raise ValueError("The pilot must contain the existing park")
    projection = Projector(park["origin"], world.buffer(32))
    timestamps, ground, buildings = features(source, projection)
    if len(set(timestamps.values())) != 1:
        raise ValueError("City extracts must come from the same OSM snapshot")
    water = unary_union([geometry for _,category,geometry in ground if category==WATER])
    terrain = Terrain(dem,projection,world,park_bounds,water)
    ground_index = STRtree([item[2] for item in ground])
    buildings_index = STRtree([item[2] for item in buildings])
    park_buildings = [corrected(Polygon(building["pts"])) for building in park["buildings"]]
    legacy_index = STRtree(park_buildings)
    inherited = set()
    for i,(_,_,footprint) in enumerate(buildings):
        if park_bounds.covers(footprint):
            continue
        # A building crossing the park's edge still has one complete legacy
        # mesh. Include its outside collision mask without adding a second skin.
        if any(footprint.intersection(park_buildings[j]).area>=.88*max(footprint.area,park_buildings[j].area)
               for j in legacy_index.query(footprint)):
            inherited.add(i)
    out.mkdir(parents=True, exist_ok=True)
    elevation_bytes=gzip.compress(terrain.grid.tobytes(),mtime=0)
    elevation_name=f"elevation-{sha256(elevation_bytes).hexdigest()[:12]}.bin.gz"
    (out/elevation_name).write_bytes(elevation_bytes)
    with tempfile.TemporaryDirectory(prefix="park-city-") as directory:
        scratch = Path(directory)
        jobs = []
        for iz in range(north, south):
            for ix in range(west, east):
                x0, z0 = GRID[0]+ix*SIZE, GRID[1]+iz*SIZE
                rect = box(x0, z0, x0+SIZE, z0+SIZE)
                area = rect.difference(park_bounds)
                if area.is_empty:
                    continue
                image, mesh = Image.new("L", (PIXELS,PIXELS), OUTSIDE), Mesh()
                for index in sorted(ground_index.query(area), key=lambda index: (ground[index][0], index)):
                    _, value, geometry = ground[index]
                    for polygon in parts(geometry.intersection(area), "Polygon"):
                        paint(image, polygon, value, x0, z0)
                for index in sorted(buildings_index.query(area)):
                    identity, tags, geometry = buildings[index]
                    clipped = geometry.intersection(area)
                    if clipped.area<=.03:
                        continue
                    for polygon in parts(clipped, "Polygon"):
                        paint(image, polygon, BUILDING, x0, z0)
                    if index not in inherited:
                        bake_building(mesh, geometry, clipped, area, terrain, tags, identity)
                mask_source, mesh_source, uv_source = (scratch/f"{prefix}-{ix}-{iz}" for prefix in ("mask","mesh","uv"))
                mask_source.write_bytes(image.tobytes())
                if sys.byteorder != "little":
                    mesh.data.byteswap()
                    mesh.uv.byteswap()
                mesh_source.write_bytes(mesh.data.tobytes())
                uv_source.write_bytes(mesh.uv.tobytes())
                jobs.append(dict(ix=ix, iz=iz, cx=x0+SIZE/2, cz=z0+SIZE/2, pixels=PIXELS,
                                 mask=str(mask_source), mesh=str(mesh_source), uv=str(uv_source)))
        job_file = scratch/"jobs.json"
        job_file.write_text(json.dumps(jobs))
        packer = Path(__file__).with_name("pack-city-tile.cjs")
        packed = subprocess.check_output(["node", str(packer), str(job_file), str(out)], text=True)
        tiles = json.loads(packed)
    elevation = dict(step=STEP, cols=terrain.grid.shape[1], rows=terrain.grid.shape[0],
                     src=elevation_name, bytes=len(elevation_bytes), datum=round(terrain.datum,3))
    manifest = dict(version=2, size=SIZE, pixels=PIXELS, origin=GRID, limits=LIMITS,
                    start=[4.5,-451,-0.22], timestamp=timestamps["roads"], elevation=elevation, tiles=tiles)
    (out/"manifest.json").write_text(json.dumps(manifest, indent=2)+"\n")
    print(f"{len(tiles)} tiles, {sum(t['bytes'] for t in tiles):,} bytes, {len(inherited)} legacy buildings retained")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--park", type=Path, default=Path("park/park.json"))
    parser.add_argument("--elevation", type=Path, default=Path("tools/data/krasnodar-gedtm30.tif"))
    parser.add_argument("--out", type=Path, default=Path("park/city"))
    args = parser.parse_args()
    make_tiles(args.source, args.park, args.elevation, args.out)
