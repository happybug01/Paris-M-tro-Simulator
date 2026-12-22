import argparse
import csv
import io
import json
import math
import sys
import urllib.request
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

SOURCE_URL = "https://eu.ftp.opendatasoft.com/stif/GTFS/IDFM-gtfs.zip"
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "data" / "network.json"


def read_rows(archive, name):
    with archive.open(name) as handle:
        yield from csv.DictReader(io.TextIOWrapper(handle, encoding="utf-8-sig", newline=""))


def parse_time(value):
    hours, minutes, seconds = (int(part) for part in value.split(":"))
    return hours * 3600 + minutes * 60 + seconds


def line_key(line):
    name = line["route_short_name"]
    return int(name.rstrip("B")), 1 if name.endswith("B") else 0


def display_line(name):
    return name[:-1] + "bis" if name.endswith("B") else name


def distance_meters(a, b):
    mean_lat = math.radians((a[1] + b[1]) / 2)
    x = math.radians(b[0] - a[0]) * 6371000 * math.cos(mean_lat)
    y = math.radians(b[1] - a[1]) * 6371000
    return math.hypot(x, y)


def path_distances(points):
    distances = [0.0]
    for index in range(1, len(points)):
        distances.append(distances[-1] + distance_meters(points[index - 1], points[index]))
    return distances


def perpendicular_distance(point, start, end):
    mean_lat = math.radians((start[1] + end[1] + point[1]) / 3)
    scale_x = 6371000 * math.cos(mean_lat)
    scale_y = 6371000
    px = math.radians(point[0]) * scale_x
    py = math.radians(point[1]) * scale_y
    ax = math.radians(start[0]) * scale_x
    ay = math.radians(start[1]) * scale_y
    bx = math.radians(end[0]) * scale_x
    by = math.radians(end[1]) * scale_y
    dx, dy = bx - ax, by - ay
    length_squared = dx * dx + dy * dy
    if length_squared == 0:
        return math.hypot(px - ax, py - ay), 0.0
    fraction = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length_squared))
    projected_x = ax + fraction * dx
    projected_y = ay + fraction * dy
    return math.hypot(px - projected_x, py - projected_y), fraction


def project_point(point, points, distances):
    best = (float("inf"), 0.0)
    for index in range(1, len(points)):
        off_track, fraction = perpendicular_distance(point, points[index - 1], points[index])
        if off_track < best[0]:
            segment_length = distances[index] - distances[index - 1]
            best = off_track, distances[index - 1] + segment_length * fraction
    return best


def simplify(points, tolerance=3.0):
    if len(points) <= 2:
        return points
    keep = {0, len(points) - 1}
    stack = [(0, len(points) - 1)]
    while stack:
        start, end = stack.pop()
        if end <= start + 1:
            continue
        max_distance = -1.0
        max_index = start
        for index in range(start + 1, end):
            off_track, _ = perpendicular_distance(points[index], points[start], points[end])
            if off_track > max_distance:
                max_distance = off_track
                max_index = index
        if max_distance > tolerance and max_index not in keep:
            keep.add(max_index)
            stack.append((start, max_index))
            stack.append((max_index, end))
    return [point for index, point in enumerate(points) if index in keep]


def choose_candidates(groups):
    ordered = sorted(groups, key=lambda group: len(group[1]), reverse=True)
    if not ordered:
        return []
    threshold = max(12, len(ordered[0][1]) * 0.08)
    selected = [ordered[0]]
    for group in ordered[1:]:
        if len(selected) >= 4:
            break
        if len(group[1]) >= threshold:
            selected.append(group)
    return selected


def representative_trip(group):
    trips = group[1]
    service_counts = Counter(trip["service_id"] for trip in trips)
    service_id = service_counts.most_common(1)[0][0]
    candidates = sorted((trip for trip in trips if trip["service_id"] == service_id), key=lambda trip: trip["trip_id"])
    trip = candidates[len(candidates) // 2]
    headsign = Counter(item["trip_headsign"] for item in trips).most_common(1)[0][0]
    return trip, headsign


def build(input_path):
    sys.setrecursionlimit(10000)
    with zipfile.ZipFile(input_path) as archive:
        routes = {
            row["route_id"]: row
            for row in read_rows(archive, "routes.txt")
            if row["route_type"] == "1"
        }
        grouped_trips = defaultdict(list)
        calendars = list(read_rows(archive, "calendar.txt"))
        for trip in read_rows(archive, "trips.txt"):
            if trip["route_id"] in routes:
                key = trip["route_id"], trip["direction_id"], trip["shape_id"]
                grouped_trips[key].append(trip)

        candidates = []
        for (route_id, direction, shape_id), trips in grouped_trips.items():
            candidates.append(((route_id, direction, shape_id), trips))
        by_direction = defaultdict(list)
        for candidate in candidates:
            by_direction[candidate[0][:2]].append(candidate)
        selected = []
        for group in by_direction.values():
            selected.extend(choose_candidates(group))

        representatives = {}
        for key, trips in selected:
            trip, headsign = representative_trip((key, trips))
            representatives[trip["trip_id"]] = (key, trip, headsign)

        stop_times = defaultdict(list)
        for row in read_rows(archive, "stop_times.txt"):
            if row["trip_id"] in representatives:
                stop_times[row["trip_id"]].append(row)

        needed_stops = {
            row["stop_id"]
            for rows in stop_times.values()
            for row in rows
        }
        stops = {
            row["stop_id"]: row
            for row in read_rows(archive, "stops.txt")
            if row["stop_id"] in needed_stops
        }

        needed_shapes = {key[2] for key, _, _ in representatives.values()}
        shape_rows = defaultdict(list)
        for row in read_rows(archive, "shapes.txt"):
            if row["shape_id"] in needed_shapes:
                shape_rows[row["shape_id"]].append(row)

        patterns = []
        for trip_id, (key, trip, headsign) in sorted(representatives.items(), key=lambda item: (line_key(routes[item[1][0][0]]), item[1][0][1], item[1][0][2])):
            route_id, direction, shape_id = key
            route = routes[route_id]
            times = sorted(stop_times[trip_id], key=lambda row: int(row["stop_sequence"]))
            raw_shape = sorted(shape_rows[shape_id], key=lambda row: int(row["shape_pt_sequence"]))
            points = [[float(row["shape_pt_lon"]), float(row["shape_pt_lat"])] for row in raw_shape]
            if len(times) < 2 or len(points) < 2:
                continue
            points = simplify(points)
            distances = path_distances(points)
            stop_points = [[float(stops[row["stop_id"]]["stop_lon"]), float(stops[row["stop_id"]]["stop_lat"])] for row in times]
            projections = [project_point(point, points, distances) for point in stop_points]
            if projections[0][1] > projections[-1][1]:
                points.reverse()
                distances = path_distances(points)
                projections = [project_point(point, points, distances) for point in stop_points]
            max_off_track = max(item[0] for item in projections)
            inversions = sum(1 for index in range(1, len(projections)) if projections[index][1] + 35 < projections[index - 1][1])
            if max_off_track > 180 or inversions > 1:
                print(f"Ignoré {route['route_short_name']} direction {direction} {shape_id}: hors tracé {max_off_track:.0f} m, inversions {inversions}")
                continue

            first_departure = parse_time(times[0]["departure_time"] or times[0]["arrival_time"])
            pattern_stops = []
            previous_distance = 0.0
            previous_arrival = 0
            previous_departure = 0
            for index, (row, projection) in enumerate(zip(times, projections)):
                stop = stops[row["stop_id"]]
                arrival = max(previous_arrival, parse_time(row["arrival_time"] or row["departure_time"]) - first_departure)
                departure = max(arrival, previous_departure, parse_time(row["departure_time"] or row["arrival_time"]) - first_departure)
                stop_distance = max(previous_distance, min(distances[-1], projection[1]))
                if index == 0:
                    stop_distance = 0.0
                if index == len(times) - 1:
                    stop_distance = distances[-1]
                pattern_stops.append({
                    "id": row["stop_id"],
                    "name": stop["stop_name"],
                    "coordinates": [round(float(stop["stop_lon"]), 6), round(float(stop["stop_lat"]), 6)],
                    "distance": round(stop_distance, 1),
                    "arrival": arrival,
                    "departure": departure,
                })
                previous_distance = stop_distance
                previous_arrival = arrival
                previous_departure = departure

            line_name = display_line(route["route_short_name"])
            patterns.append({
                "id": f"{route['route_short_name']}-{direction}-{shape_id.rsplit('_', 1)[-1]}",
                "routeId": route_id,
                "line": line_name,
                "direction": int(direction),
                "shapeId": shape_id,
                "tripId": trip_id,
                "serviceId": trip["service_id"],
                "headsign": headsign or pattern_stops[-1]["name"],
                "origin": pattern_stops[0]["name"],
                "destination": pattern_stops[-1]["name"],
                "color": f"#{route['route_color']}",
                "textColor": f"#{route['route_text_color']}",
                "shape": [[round(lon, 5), round(lat, 5)] for lon, lat in points],
                "stops": pattern_stops,
                "distance": round(distances[-1], 1),
                "duration": pattern_stops[-1]["arrival"],
                "offTrack": round(max_off_track, 1),
            })

        patterns_by_line = defaultdict(list)
        for pattern in patterns:
            patterns_by_line[pattern["line"]].append(pattern["id"])
        lines = []
        for route in sorted(routes.values(), key=line_key):
            name = display_line(route["route_short_name"])
            lines.append({
                "id": name,
                "routeId": route["route_id"],
                "name": name,
                "color": f"#{route['route_color']}",
                "textColor": f"#{route['route_text_color']}",
                "patterns": patterns_by_line[name],
            })

        feed_start = min((row["start_date"] for row in calendars), default="")
        feed_end = max((row["end_date"] for row in calendars), default="")
        network = {
            "meta": {
                "name": "Paris Métro",
                "source": "Île-de-France Mobilités — GTFS",
                "sourceUrl": SOURCE_URL,
                "generatedAt": datetime.now(timezone.utc).isoformat(),
                "feedStart": feed_start,
                "feedEnd": feed_end,
                "lineCount": len(lines),
                "patternCount": len(patterns),
                "positionData": "simulated",
            },
            "lines": lines,
            "patterns": patterns,
        }
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(json.dumps(network, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"{len(lines)} lignes, {len(patterns)} missions, {OUTPUT.stat().st_size / 1024:.0f} Kio")
        for line in lines:
            line_patterns = [pattern for pattern in patterns if pattern["line"] == line["id"]]
            print(f"Ligne {line['id']}: {len(line_patterns)} missions, {sum(len(pattern['stops']) for pattern in line_patterns)} arrêts")
        missing = [line["id"] for line in lines if not line["patterns"]]
        if missing:
            raise RuntimeError(f"Lignes sans tracés: {missing}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, default=Path("/tmp/idfm-gtfs.zip"))
    args = parser.parse_args()
    if not args.input.exists():
        args.input.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(SOURCE_URL, args.input)
    build(args.input)


if __name__ == "__main__":
    main()
