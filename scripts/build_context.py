import argparse
import json
import re
import subprocess
import urllib.request
from pathlib import Path

from build_network import simplify

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "data" / "paris-context.json"
SOURCE_URL = "https://download.bbbike.org/osm/bbbike/Paris/Paris.osm.pbf"
BOUNDS = 2.10, 48.70, 2.55, 49.00
CENTRAL_BOUNDS = 2.20, 48.80, 2.43, 48.91
ROAD_CLASSES = {"motorway", "trunk", "primary", "secondary"}
PARK_NAME = re.compile(r"Bois de Boulogne|Bois de Vincennes|Tuileries|Luxembourg|Jardin des Plantes|Parc de la Villette|Parc de Belleville|Buttes-Chaumont|Parc Montsouris|Parc Monceau|Parc de Saint-Cloud", re.IGNORECASE)

LANDMARKS = [
    ("Tour Eiffel", 2.2945, 48.8584), ("Arc de Triomphe", 2.2950, 48.8738),
    ("Louvre", 2.3376, 48.8606), ("Notre-Dame", 2.3499, 48.8530),
    ("Montmartre", 2.3433, 48.8867), ("Gare du Nord", 2.3808, 48.8809),
    ("Châtelet", 2.3470, 48.8585), ("La Défense", 2.2370, 48.8918),
    ("Bois de Boulogne", 2.2500, 48.8650), ("Bois de Vincennes", 2.4330, 48.8270),
    ("Gare de Lyon", 2.3740, 48.8443), ("Montparnasse", 2.3200, 48.8421),
    ("Bastille", 2.3690, 48.8532), ("Nation", 2.3950, 48.8484),
    ("République", 2.3638, 48.8675), ("Bercy", 2.3780, 48.8390),
]


def prepare(pbf):
    if not pbf.exists():
        urllib.request.urlretrieve(SOURCE_URL, pbf)
    filtered = pbf.with_name(pbf.stem + "-filtered.pbf")
    exported = pbf.with_name(pbf.stem + "-context.geojsonseq")
    subprocess.run([
        "osmium", "tags-filter", str(pbf),
        "w/highway=motorway,trunk,primary,secondary", "w/waterway=river", "w/leisure=park", "w/natural=water",
        "-o", str(filtered), "--overwrite",
    ], check=True)
    subprocess.run(["osmium", "export", str(filtered), "-f", "geojsonseq", "-o", str(exported), "--overwrite"], check=True)
    return exported


def inside(point, bounds=BOUNDS):
    lon, lat = point[:2]
    return bounds[0] <= lon <= bounds[2] and bounds[1] <= lat <= bounds[3]


def geometries(geometry):
    kind = geometry.get("type")
    coordinates = geometry.get("coordinates", [])
    if kind == "LineString":
        yield coordinates, False
    elif kind == "Polygon":
        for ring in coordinates:
            yield ring, True
    elif kind == "MultiLineString":
        for line in coordinates:
            yield line, False
    elif kind == "MultiPolygon":
        for polygon in coordinates:
            for ring in polygon:
                yield ring, True


def rounded(points):
    return [[round(lon, 5), round(lat, 5)] for lon, lat in points]


def build(source):
    features = []
    with source.open(encoding="utf-8") as handle:
        for raw in handle:
            raw = raw.lstrip("\x1e").strip()
            if not raw:
                continue
            feature = json.loads(raw)
            properties = feature.get("properties", {})
            highway = properties.get("highway")
            waterway = properties.get("waterway")
            leisure = properties.get("leisure")
            name = properties.get("name", "")
            if highway in ROAD_CLASSES:
                kind, category, tolerance = "road", highway, 4.5 if highway == "secondary" else 3.5
            elif "seine" in name.lower() and (waterway == "river" or properties.get("natural") == "water"):
                kind, category, tolerance = "water", "river", 1.2
            elif leisure == "park" and PARK_NAME.search(name):
                kind, category, tolerance = "park", "park", 2.5
            else:
                continue
            for points, polygon in geometries(feature.get("geometry", {})):
                if len(points) < 2 or not any(inside(point) for point in points):
                    continue
                if kind == "road" and category == "secondary" and not any(inside(point, CENTRAL_BOUNDS) for point in points):
                    continue
                points = simplify(points, tolerance)
                if len(points) < 2:
                    continue
                closed = polygon and points[0] == points[-1] and len(points) >= 4
                features.append({
                    "type": "Feature",
                    "geometry": {
                        "type": "Polygon" if closed else "LineString",
                        "coordinates": [rounded(points)] if closed else rounded(points),
                    },
                    "properties": {"kind": kind, "class": category, "name": name},
                })
    for name, lon, lat in LANDMARKS:
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [lon, lat]},
            "properties": {"kind": "landmark", "class": "landmark", "name": name},
        })
    collection = {
        "type": "FeatureCollection",
        "attribution": "© Contributeurs OpenStreetMap — ODbL",
        "features": features,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(collection, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    counts = {kind: sum(1 for feature in features if feature["properties"]["kind"] == kind) for kind in ["road", "water", "park", "landmark"]}
    print(f"{len(features)} objets {counts}, {OUTPUT.stat().st_size / 1024:.0f} Kio")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, default=Path("/tmp/paris-context.geojsonseq"))
    parser.add_argument("--pbf", type=Path)
    args = parser.parse_args()
    source = prepare(args.pbf) if args.pbf else args.input
    build(source)


if __name__ == "__main__":
    main()
