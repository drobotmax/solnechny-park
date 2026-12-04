"""Project the OpenStreetMap street furniture census onto the park/city frame.

The census is a single Overpass response (``out center tags``) for the playable
window 45.00036,39.02185,45.02815,39.06089.  It is kept out of Git because it is
an extract; only the projected result ``park/street-furniture.json`` is committed.

Regenerate::

    curl -s https://overpass-api.de/api/interpreter --data-urlencode data@tools/osm-furniture.ql \\
        -o tools/local/osm-furniture.json
    python3 tools/gen-street-furniture.py

The query is committed as ``tools/osm-furniture.ql``; the census response is an
extract and stays out of Git. Local city data improves the result when present:

* ``tools/local/city-osm/local-osm-roads.json``  - highway geometry, used to face
  furniture and infrastructure toward the nearest path or road;
* ``tools/local/city-osm/local-osm-buildings.json`` - building footprints, used
  to drop indoor points that should not become separate street models;
* ``tools/data/krasnodar-city-scenes.json`` - stops already present in the city bake.

Without the road extract furniture still projects, but turned objects face due south.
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
RENDERED = ("bench", "waste_basket", "street_lamp", "kiosk", "playground",
            "fitness_station", "fountain", "memorial", "artwork",
            "bicycle_parking", "board", "information", "transit_stop",
            "traffic_signals", "gate", "lift_gate", "bollard", "toilets",
            "drinking_water", "shelter", "picnic_table", "bicycle_rental",
            "charging_station", "post_box", "parcel_locker", "recycling",
            "waste_disposal", "vending_machine", "clock", "bbq",
            "street_cabinet", "water_tap", "surveillance", "flagpole",
            "water_well", "fire_hydrant", "defibrillator")
TURNED = ("bench", "street_lamp", "playground", "fitness_station", "memorial",
          "artwork", "bicycle_parking", "board", "information", "transit_stop",
          "traffic_signals", "gate", "lift_gate", "toilets", "shelter",
          "picnic_table", "charging_station", "post_box", "parcel_locker",
          "recycling", "waste_disposal", "vending_machine", "clock",
          "street_cabinet", "surveillance", "flagpole", "defibrillator")
# A single OSM playground or stop is often split into several elements; merge
# pieces that describe one place so the add-on does not draw repeated models.
CLUSTERED = {"playground": 32.0, "fitness_station": 32.0, "transit_stop": 14.0}
# These are already modelled by the park/city bake or its labelled landmarks.
ALREADY_MODELLED = {"1867079892", "2957031915", "11625046666", "6152369991",
                    "4420611692", "1332507601"}
BUILDING_INTERIOR = {"kiosk", "information", "toilets", "post_box",
                     "parcel_locker", "vending_machine", "defibrillator"}


def classify(tags):
    """Map the census tags to the add-on's object kinds."""
    if tags.get("highway") == "street_lamp":
        return "street_lamp"
    if tags.get("highway") == "traffic_signals":
        return "traffic_signals"
    if tags.get("highway") == "bus_stop" or tags.get("public_transport") == "platform":
        return "transit_stop"
    if tags.get("amenity") == "bench":
        return "bench"
    if tags.get("amenity") == "waste_basket":
        return "waste_basket"
    if tags.get("shop") == "kiosk":
        return "kiosk"
    if tags.get("amenity") == "fountain":
        return "fountain"
    if tags.get("historic"):
        return "memorial"
    if tags.get("tourism") == "artwork" or tags.get("artwork_type"):
        return "artwork"
    if tags.get("amenity") == "bicycle_parking":
        return "bicycle_parking"
    if tags.get("leisure") == "fitness_station":
        return "fitness_station"
    if tags.get("leisure") == "playground":
        return "playground"
    if tags.get("advertising"):
        return "board"
    if tags.get("tourism") == "information":
        return "information"
    if tags.get("barrier") in {"gate", "lift_gate", "bollard"}:
        return tags["barrier"]
    if tags.get("emergency") in {"fire_hydrant", "defibrillator"}:
        return tags["emergency"]
    if tags.get("man_made") in {"street_cabinet", "water_tap", "surveillance",
                                "flagpole", "water_well", "clock"}:
        return tags["man_made"]
    if tags.get("amenity") in {"toilets", "drinking_water", "shelter", "bicycle_rental",
                               "charging_station", "post_box", "parcel_locker", "recycling",
                               "waste_disposal", "vending_machine", "clock", "bbq"}:
        return tags["amenity"]
    if tags.get("leisure") == "picnic_table":
        return "picnic_table"
    return None


def merge_close(kind, group, eps):
    """Greedy centroid merge for pieces of one mapped playground or stop."""
    clusters = []
    for item in group:
        for cluster in clusters:
            if math.hypot(item["x"] - cluster["x"], item["z"] - cluster["z"]) <= eps:
                cluster["members"].append(item)
                size = len(cluster["members"])
                cluster["x"] = sum(member["x"] for member in cluster["members"]) / size
                cluster["z"] = sum(member["z"] for member in cluster["members"]) / size
                if item.get("sub") and not cluster["sub"]:
                    cluster["sub"] = item["sub"]
                break
        else:
            clusters.append({"id": item["id"], "kind": kind, "x": item["x"],
                             "z": item["z"], "sub": item.get("sub", ""),
                             "members": [item]})
    return [{"id": cluster["id"], "kind": kind, "x": cluster["x"],
             "z": cluster["z"], "sub": cluster["sub"],
             "n": len(cluster["members"])} for cluster in clusters]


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
    scenes = load(ROOT / "tools/data/krasnodar-city-scenes.json") or {}
    baked_stops = [stop["at"] for district in scenes.get("districts", {}).values()
                   for stop in district.get("stops", [])]

    candidates, seen, skipped = [], set(), {}
    source_count = 0
    for element in census.get("elements", []):
        tags = element.get("tags", {})
        kind = classify(tags)
        if kind not in RENDERED:
            continue
        lat, lon = element.get("lat"), element.get("lon")
        if lat is None or lon is None:
            center = element.get("center") or {}
            lat, lon = center.get("lat"), center.get("lon")
        if lat is None or lon is None:
            continue
        x, z = projector(lat, lon)
        if not (x0 <= x <= x1 and z0 <= z <= z1):
            continue
        if str(element["id"]) in ALREADY_MODELLED:
            skipped["already_in_bake"] = skipped.get("already_in_bake", 0) + 1
            continue
        if kind == "fire_hydrant" and tags.get("fire_hydrant:type") not in {"pillar", "aboveground"}:
            skipped["hydrant_not_aboveground"] = skipped.get("hydrant_not_aboveground", 0) + 1
            continue
        if kind == "transit_stop" and any(math.hypot(x - sx, z - sz) < 10 for sx, sz in baked_stops):
            skipped["already_in_city"] = skipped.get("already_in_city", 0) + 1
            continue
        if kind in BUILDING_INTERIOR and inside_building(x, z, footprints):
            skipped["inside_building"] = skipped.get("inside_building", 0) + 1
            continue
        key = (kind, round(x, 1), round(z, 1))
        if key in seen:
            continue
        seen.add(key)
        sub = (tags.get("memorial") or tags.get("artwork_type") or
               tags.get("advertising") or tags.get("information") or "")
        if kind == "transit_stop" and tags.get("shelter") == "yes":
            sub = "shelter"
        candidates.append({"id": element["id"], "kind": kind, "x": x, "z": z,
                           "sub": sub})
        source_count += 1

    grouped = {}
    for candidate in candidates:
        grouped.setdefault(candidate["kind"], []).append(candidate)
    merged = []
    for kind, group in grouped.items():
        eps = CLUSTERED.get(kind)
        merged.extend(merge_close(kind, group, eps) if eps else group)

    items = []
    for candidate in merged:
        item = {"id": candidate["id"], "kind": candidate["kind"],
                "x": round(candidate["x"], 2), "z": round(candidate["z"], 2),
                "y": round(height(candidate["x"], candidate["z"]), 2)}
        if candidate["kind"] in TURNED:
            item["a"] = round(facing(candidate["x"], candidate["z"], lines), 3)
        if candidate.get("sub"):
            item["sub"] = candidate["sub"]
        if candidate.get("n", 1) > 1:
            item["n"] = candidate["n"]
        items.append(item)

    items.sort(key=lambda item: (item["kind"], item["x"], item["z"]))
    payload = {
        "source": "OpenStreetMap",
        "license": "ODbL 1.0",
        "query": "tools/osm-furniture.ql",
        "timestamp": census.get("osm3s", {}).get("timestamp_osm_base"),
        "counts": {kind: sum(item["kind"] == kind for item in items) for kind in RENDERED},
        "sources": source_count,
        "skipped": skipped,
        "items": items,
    }
    out = ROOT / "park/street-furniture.json"
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n")
    print(out.relative_to(ROOT), payload["counts"], skipped)


if __name__ == "__main__":
    main()
