"""Project the OpenStreetMap street furniture census onto the park/city frame.

The census is a single Overpass response (``out center tags``) for the playable
window 45.00036,39.02185,45.02815,39.06089.  It is kept out of Git because it is
an extract; only the projected result ``park/street-furniture.json`` is committed.

Regenerate::

    curl -s https://overpass-api.de/api/interpreter --data-urlencode data@tools/osm-furniture.ql \\
        -o tools/local/osm-furniture.json
    python3 tools/gen-street-furniture.py

The query is committed as ``tools/osm-furniture.ql``; the census response is an
extract and stays out of Git.  Two local city extracts improve the result when
present (they are produced by ``tools/gen-city.py``):

* ``tools/local/city-osm/local-osm-roads.json``  - highway geometry, used to face
  benches and lamps toward the nearest path or road;
* ``tools/local/city-osm/local-osm-buildings.json`` - building footprints, used
  to drop a mapped kiosk that sits inside an existing building.

Without them furniture still projects, but every bench and lamp faces due south.
"""
import gzip
import json
import math
import sys
from array import array
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LAT0, LON0 = 45.0073079, 39.0543808
KX = 111320 * math.cos(math.radians(LAT0))
KZ = 110540
RENDERED = ("bench", "waste_basket", "street_lamp", "kiosk")


def loc(lat, lon):
    return (lon - LON0) * KX, (LAT0 - lat) * KZ


def load(path):
    try:
        return json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return None


def playable_bounds():
    park = json.loads((ROOT / "park/park.json").read_text())
    city = json.loads((ROOT / "park/city/manifest.json").read_text())
    x0, z0 = park["x0"], park["z0"]
    x1, z1 = x0 + park["w"] * park["mpp"], z0 + park["h"] * park["mpp"]
    gx, gz = city["origin"]
    west, north, east, south = city["limits"]
    vx0, vz0 = gx + west * city["size"], gz + north * city["size"]
    vx1, vz1 = gx + east * city["size"], gz + south * city["size"]
    return min(x0, vx0), min(z0, vz0), max(x1, vx1), max(z1, vz1)


def elevation_height():
    """Sample the baked city height field exactly like park-city.js does."""
    city = json.loads((ROOT / "park/city/manifest.json").read_text())
    meta = city["elevation"]
    gx, gz = city["origin"]
    west, north, east, south = city["limits"]
    bx, bz = gx + west * city["size"], gz + north * city["size"]
    raw = gzip.decompress((ROOT / "park/city" / meta["src"]).read_bytes())
    cm = array("h", raw)
    if sys.byteorder != "little":
        cm.byteswap()
    step, cols, rows = meta["step"], meta["cols"], meta["rows"]

    def height(x, z):
        col, row = (x - bx) / step, (z - bz) / step
        i = min(cols - 2, max(0, int(col)))
        j = min(rows - 2, max(0, int(row)))
        u = min(1.0, max(0.0, col - i))
        v = min(1.0, max(0.0, row - j))
        k = j * cols + i
        a, b, c, d = cm[k], cm[k + 1], cm[k + cols], cm[k + cols + 1]
        if u + v <= 1:
            return (a + u * (b - a) + v * (c - a)) / 100
        return (d + (1 - u) * (c - d) + (1 - v) * (b - d)) / 100

    return height


def segments(raw, projector):
    out = []
    for way in (raw or {}).get("elements", []):
        points = [projector(p["lat"], p["lon"]) for p in way.get("geometry", []) if p]
        out.extend(zip(points, points[1:]))
    return out


def park_segments(projector):
    """The park extract stores way node ids, so resolve them before projecting."""
    raw = load(ROOT / "park/osm-solnechny.json")
    elements = (raw or {}).get("elements", [])
    nodes = {e["id"]: projector(e["lat"], e["lon"]) for e in elements
             if e.get("type") == "node"}
    out = []
    for way in elements:
        if way.get("type") != "way" or "highway" not in way.get("tags", {}):
            continue
        points = [nodes[n] for n in way.get("nodes", []) if n in nodes]
        out.extend(zip(points, points[1:]))
    return out


def facing(x, z, lines):
    """Heading across the nearest mapped path or road, so furniture faces the walk."""
    best = None
    for (ax, az), (bx, bz) in lines:
        dx, dz = bx - ax, bz - az
        length = math.hypot(dx, dz)
        if length < 1e-6:
            continue
        t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / (length * length)))
        px, pz = ax + dx * t, az + dz * t
        distance = math.hypot(px - x, pz - z)
        if best is None or distance < best[0]:
            best = (distance, px, pz, dx / length, dz / length)
    if best is None:
        return 0.0
    distance, px, pz, ux, uz = best
    if distance < 0.35:
        return math.atan2(uz, ux)
    return math.atan2(px - x, -(pz - z))


def inside_building(x, z, footprints):
    for ring in footprints:
        if len(ring) < 3:
            continue
        inside = False
        for (ax, az), (bx, bz) in zip(ring, ring[1:] + ring[:1]):
            if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax:
                inside = not inside
        if inside:
            return True
    return False


def main():
    census = load(ROOT / "tools/local/osm-furniture.json")
    if census is None:
        raise SystemExit("missing tools/local/osm-furniture.json")
    projector = loc
    roads = load(ROOT / "tools/local/city-osm/local-osm-roads.json")
    buildings = load(ROOT / "tools/local/city-osm/local-osm-buildings.json")
    lines = segments(roads, projector) + park_segments(projector)
    footprints = [
        [projector(p["lat"], p["lon"]) for p in item.get("geometry", []) if p]
        for item in (buildings or {}).get("elements", [])
    ]
    x0, z0, x1, z1 = playable_bounds()
    height = elevation_height()

    items, seen, skipped = [], set(), {}
    for element in census.get("elements", []):
        tags = element.get("tags", {})
        lat, lon = element.get("lat"), element.get("lon")
        if lat is None or lon is None:
            continue
        kind = ("street_lamp" if tags.get("highway") == "street_lamp" else
                "bench" if tags.get("amenity") == "bench" else
                "waste_basket" if tags.get("amenity") == "waste_basket" else
                "kiosk" if tags.get("shop") == "kiosk" else None)
        if kind not in RENDERED:
            continue
        x, z = projector(lat, lon)
        if not (x0 <= x <= x1 and z0 <= z <= z1):
            continue
        key = (kind, round(x, 1), round(z, 1))
        if key in seen:
            continue
        if kind == "kiosk" and inside_building(x, z, footprints):
            skipped["kiosk_inside_building"] = skipped.get("kiosk_inside_building", 0) + 1
            continue
        seen.add(key)
        item = {"id": element["id"], "kind": kind, "x": round(x, 2), "z": round(z, 2),
                "y": round(height(x, z), 2)}
        if kind in ("bench", "street_lamp"):
            item["a"] = round(facing(x, z, lines), 3)
        items.append(item)

    items.sort(key=lambda item: (item["kind"], item["x"], item["z"]))
    payload = {
        "source": "OpenStreetMap",
        "license": "ODbL 1.0",
        "query": "tools/osm-furniture.ql",
        "timestamp": census.get("osm3s", {}).get("timestamp_osm_base"),
        "counts": {kind: sum(item["kind"] == kind for item in items) for kind in RENDERED},
        "skipped": skipped,
        "items": items,
    }
    out = ROOT / "park/street-furniture.json"
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n")
    print(out.relative_to(ROOT), payload["counts"], skipped)


if __name__ == "__main__":
    main()
