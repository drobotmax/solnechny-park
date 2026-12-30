#!/usr/bin/env python3
"""
Build a compact, road-snapped A* routing graph (park/city-v3/road-graph.json.gz)
for all 54 km2 of Krasnodar directly from local OSM roads.
"""

import gzip
import json
import math
from collections import Counter, defaultdict, deque
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PARK_JSON = ROOT / "park/park.json"
ROADS_JSON = ROOT / "tools/local/city-osm/local-osm-roads.json"
OUT_PATH = ROOT / "park/city-v3/road-graph.json.gz"

WEIGHT_BY_HW = {
    "motorway": 0.95,
    "motorway_link": 1.05,
    "trunk": 0.98,
    "trunk_link": 1.08,
    "primary": 1.00,
    "primary_link": 1.10,
    "secondary": 1.14,
    "secondary_link": 1.20,
    "tertiary": 1.30,
    "tertiary_link": 1.35,
    "unclassified": 1.55,
    "residential": 1.70,
    "living_street": 1.95,
}


def main():
    park = json.loads(PARK_JSON.read_text())
    lat0, lon0 = park["origin"]
    kx = 111320.0 * math.cos(math.radians(lat0))
    kz = 110540.0

    def proj(lon, lat):
        return (lon - lon0) * kx, (lat0 - lat) * kz

    ways = []
    seen_way_ids = set()
    for rf in [ROADS_JSON] + sorted(ROADS_JSON.parent.glob("expand-*-roads.json")):
        if not rf.exists():
            continue
        data = json.loads(rf.read_text())
        for e in data.get("elements", []):
            if e.get("type") == "way" and e.get("id") not in seen_way_ids:
                seen_way_ids.add(e.get("id"))
                ways.append(e)

    # World bounds in park coords (~25,230 km2 197x128 km Black Sea Golden Triangle: Anapa/Novorossiysk/Gelendzhik .. Ust-Labinsk, Timashevsk .. Gelendzhik!)
    MIN_X, MAX_X = -142000.0, 55500.0
    MIN_Z, MAX_Z = -73900.0, 54500.0

    # Snap nodes onto 1.2m grid so shared intersections merge cleanly
    node_map = {}
    node_coords = []

    def get_node(x, z):
        key = (round(x / 1.2), round(z / 1.2))
        idx = node_map.get(key)
        if idx is None:
            idx = len(node_coords)
            node_map[key] = idx
            node_coords.append([round(x, 1), round(z, 1)])
        return idx

    name_map = {}
    names = []

    def intern_name(nm):
        if not nm:
            return -1
        idx = name_map.get(nm)
        if idx is None:
            idx = len(names)
            name_map[nm] = idx
            names.append(nm)
        return idx

    raw_edges = []  # (u, v, dist, cost, oneway_dir, name_idx)
    vish_pts = []

    for w in ways:
        tags = w.get("tags", {})
        hw = tags.get("highway", "")
        aw = tags.get("aeroway", "")
        if hw not in WEIGHT_BY_HW and aw not in ("runway", "taxiway"):
            continue
        if aw in ("runway", "taxiway") and hw not in WEIGHT_BY_HW:
            hw = "motorway" if aw == "runway" else "secondary"
        geom = w.get("geometry") or []
        if len(geom) < 2:
            continue

        nm = (tags.get("name") or "").strip()
        if "Вишняков" in nm:
            for p in geom:
                vx, vz = proj(p["lon"], p["lat"])
                vish_pts.append((vx, vz, nm))

        ow_tag = str(tags.get("oneway", "")).lower()
        junc = str(tags.get("junction", "")).lower()
        if ow_tag in {"yes", "1", "true"} or hw in {"motorway", "motorway_link"} or junc == "roundabout":
            ow = 1
        elif ow_tag == "-1":
            ow = -1
        else:
            ow = 0

        w_mult = WEIGHT_BY_HW[hw]
        n_idx = intern_name(nm)

        pts = []
        for p in geom:
            if not p:
                continue
            px, pz = proj(p["lon"], p["lat"])
            if MIN_X - 80 <= px <= MAX_X + 80 and MIN_Z - 80 <= pz <= MAX_Z + 80:
                pts.append((px, pz))
        if len(pts) < 2:
            continue

        # Simplify very dense nearly-collinear points while keeping intersections & sharp bends
        prev_u = get_node(pts[0][0], pts[0][1])
        for i in range(1, len(pts)):
            cur_v = get_node(pts[i][0], pts[i][1])
            if cur_v == prev_u:
                continue
            ax, az = node_coords[prev_u]
            bx, bz = node_coords[cur_v]
            dist = math.hypot(bx - ax, bz - az)
            if dist < 0.8:
                continue
            cost = round(dist * w_mult, 1)
            if ow == -1:
                raw_edges.append((cur_v, prev_u, round(dist, 1), cost, 1, n_idx))
            else:
                raw_edges.append((prev_u, cur_v, round(dist, 1), cost, 1 if ow == 1 else 0, n_idx))
            prev_u = cur_v

    # Ensure Solnechny Island Park exit road connects cleanly across bridge into Tramvaynaya/Kubanskaya
    bridge_start = get_node(7.9, -432.9)   # Park side
    bridge_end = get_node(-14.2, -535.0)   # City side near bridge exit
    # Link bridge_end to nearest existing city node
    best_n, best_d = None, 1e9
    for idx, (nx, nz) in enumerate(node_coords):
        if idx in (bridge_start, bridge_end):
            continue
        d = math.hypot(nx - (-14.2), nz - (-535.0))
        if d < best_d:
            best_d = d
            best_n = idx
    b_name = intern_name("Мост «Солнечный остров»")
    raw_edges.append((bridge_start, bridge_end, 105.0, 120.0, 0, b_name))
    if best_n is not None and best_d < 120.0:
        raw_edges.append((bridge_end, best_n, round(best_d, 1), round(best_d * 1.1, 1), 0, b_name))

    # Deduplicate parallel edges (keep lowest cost)
    edge_best = {}
    for u, v, dist, cost, ow, n_idx in raw_edges:
        key = (u, v, ow) if ow else (min(u, v), max(u, v), 0)
        prev = edge_best.get(key)
        if prev is None or cost < prev[3]:
            edge_best[key] = (u, v, dist, cost, ow, n_idx)
    edges = list(edge_best.values())

    # Contract degree-2 collinear intermediate nodes (same name & oneway) to shrink file size 3x without losing curves!
    adj = defaultdict(list)
    for ei, (u, v, dist, cost, ow, n_idx) in enumerate(edges):
        adj[u].append((ei, v))
        adj[v].append((ei, u))

    # Keep largest weakly connected component
    visited = set()
    best_comp = set()
    for n in range(len(node_coords)):
        if n in visited or not adj[n]:
            continue
        comp = set()
        q = deque([n])
        visited.add(n)
        while q:
            cur = q.popleft()
            comp.add(cur)
            for _, nxt in adj[cur]:
                if nxt not in visited:
                    visited.add(nxt)
                    q.append(nxt)
        if len(comp) > len(best_comp):
            best_comp = comp

    # Re-index nodes inside largest connected component
    old_to_new = {}
    new_nodes = []
    for old_i in sorted(best_comp):
        old_to_new[old_i] = len(new_nodes) // 2
        x, z = node_coords[old_i]
        new_nodes.append(round(x, 1))
        new_nodes.append(round(z, 1))

    # Compact flat edge list: [u, v, dist, cost, ow, nameIdx]
    used_names = {}
    out_names = []
    flat_edges = []
    for u, v, dist, cost, ow, n_idx in edges:
        if u not in old_to_new or v not in old_to_new:
            continue
        nu, nv = old_to_new[u], old_to_new[v]
        if n_idx >= 0:
            nm = names[n_idx]
            if nm not in used_names:
                used_names[nm] = len(out_names)
                out_names.append(nm)
            on = used_names[nm]
        else:
            on = -1
        flat_edges.extend([nu, nv, round(dist, 1), round(cost, 1), ow, on])

    payload = {
        "v": 1,
        "nodeCount": len(new_nodes) // 2,
        "edgeCount": len(flat_edges) // 6,
        "nodes": new_nodes,
        "edges": flat_edges,
        "names": out_names,
    }
    raw_bytes = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    gz_bytes = gzip.compress(raw_bytes, compresslevel=9)
    OUT_PATH.write_bytes(gz_bytes)

    print(
        f"Built {OUT_PATH.relative_to(ROOT)}: "
        f"{payload['nodeCount']} nodes, {payload['edgeCount']} edges, {len(out_names)} street names -> "
        f"{len(gz_bytes) / 1024:.1f} KB gz (raw {len(raw_bytes) / 1024:.1f} KB)"
    )

    if vish_pts:
        # Print Vishnyakovoy St coords closest to Stavropolskaya (pz ~ -1400..-1700)
        vish_pts.sort(key=lambda p: abs(p[1] - (-1500)))
        print("Vishnyakovsky Market / ul. Vishnyakovoy sample park coords:", [(round(x, 1), round(z, 1)) for x, z, _ in vish_pts[:5]])


if __name__ == "__main__":
    main()
