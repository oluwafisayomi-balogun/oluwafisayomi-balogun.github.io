"""Turn the public Lagos ferry GTFS feed into data/ferry.json for js/ferry.js.

    curl -o feed.zip https://lagosferries.com/gtfs.zip
    python3 _tools/build_ferry_data.py feed.zip

.github/workflows/ferry-timetable.yml runs this every week. It refuses to
replace the current file if the new feed has lost more than a third of its
jetties, routes or trips. Add --force when a drop that big is real.

Standard library only. Folders that start with an underscore are left off the
live site by GitHub Pages.

Output:
  version    feed_version from feed_info.txt
  counts     jetties, routes and trips in the feed
  holidays   dates (YYYYMMDD) when the "PH_OFF" services do not run
  stops      [name, lon, lat]
  shapes     [[lon, lat], ...] per path, stored as integers (degrees * 1e4)
  trips      [shape, days, off_on_holidays, start, end, headway, calls]
             days is a bitmask, Monday = 1. Times are minutes after midnight.
             calls is [stop, minutes after departure, position 0-1000 on shape]
  water      outlines of the lagoon, creeks and sea, same units as shapes.
             Copied from _tools/lagos_water.json, which was simplified from
             OpenStreetMap (ODbL, so the credit under the map has to stay).
"""
import csv
import io
import json
import math
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "ferry.json"
WATER = Path(__file__).resolve().parent / "lagos_water.json"
DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
KX = math.cos(math.radians(6.5))  # shrink longitude to match latitude in Lagos


def minutes(hms):
    h, m, s = map(int, hms.split(":"))
    return h * 60 + m + s / 60


def tidy(n):
    n = round(n, 2)
    return int(n) if n == int(n) else n


def simplify(points, tol=0.00012):
    """Douglas-Peucker, so nearly straight runs keep only their ends."""
    if len(points) < 3:
        return points
    (ax, ay), (bx, by) = points[0], points[-1]
    length = math.hypot(bx - ax, by - ay) or 1e-12
    dists = [abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length for x, y in points[1:-1]]
    i = max(range(len(dists)), key=dists.__getitem__)
    if dists[i] <= tol:
        return [points[0], points[-1]]
    return simplify(points[: i + 2], tol)[:-1] + simplify(points[i + 1 :], tol)


def locate(points, x, y, floor):
    """Distance along the path (0-1) nearest to a stop, never before `floor`."""
    seg = [math.hypot((b[0] - a[0]) * KX, b[1] - a[1]) for a, b in zip(points, points[1:])]
    total, run, best = sum(seg) or 1e-12, 0, (9e9, floor)
    for (a, b), length in zip(zip(points, points[1:]), seg):
        dx, dy = (b[0] - a[0]) * KX, b[1] - a[1]
        t = 0 if not length else max(0, min(1, (((x - a[0]) * KX) * dx + (y - a[1]) * dy) / length**2))
        at = (run + t * length) / total
        gap = math.hypot((a[0] - x) * KX + t * dx, a[1] - y + t * dy)
        if at >= floor and gap < best[0]:
            best = (gap, at)
        run += length
    return best[1]


def check_size(counts):
    """Stop before a broken or half-empty feed replaces a good one."""
    if not all(counts.values()):
        sys.exit(f"The feed is missing data: {counts}")
    if not OUT.exists():
        return
    before = json.loads(OUT.read_text())["counts"]
    fell = {k: f"{before[k]} to {n}" for k, n in counts.items() if n < before[k] * 2 / 3}
    if fell:
        sys.exit(f"The feed shrank too much, so the old timetable stays: {fell}. Use --force if this is right.")


def main(path, force=False):
    with zipfile.ZipFile(path) as z:
        def read(name):
            return list(csv.DictReader(io.TextIOWrapper(z.open(name), "utf-8-sig")))
        stops, trips, freqs = read("stops.txt"), read("trips.txt"), read("frequencies.txt")
        times, shape_rows = read("stop_times.txt"), read("shapes.txt")
        calendar, exceptions = read("calendar.txt"), read("calendar_dates.txt")
        routes, info = read("routes.txt"), read("feed_info.txt")[0]

    unexpected = [e for e in exceptions if e["exception_type"] != "2" or not e["service_id"].endswith("PH_OFF")]
    if unexpected:
        sys.exit(f"calendar_dates.txt has rows this script does not handle: {unexpected[:3]}")

    stop_index = {s["stop_id"]: i for i, s in enumerate(stops)}
    where = {s["stop_id"]: (float(s["stop_lon"]), float(s["stop_lat"])) for s in stops}
    mask = {c["service_id"]: sum(1 << i for i, d in enumerate(DAYS) if c[d] == "1") for c in calendar}

    raw = defaultdict(list)
    for r in shape_rows:
        raw[r["shape_id"]].append((int(r["shape_pt_sequence"]), float(r["shape_pt_lon"]), float(r["shape_pt_lat"])))
    paths = {k: simplify([(x, y) for _, x, y in sorted(v)]) for k, v in raw.items()}
    shape_index = {k: i for i, k in enumerate(paths)}

    calls = defaultdict(list)
    for t in sorted(times, key=lambda t: int(t["stop_sequence"])):
        calls[t["trip_id"]].append(t)
    windows = defaultdict(list)
    for f in freqs:
        windows[f["trip_id"]].append(f)

    out = []
    for t in trips:
        first, floor, legs = minutes(calls[t["trip_id"]][0]["departure_time"]), 0, []
        stops_on_trip = calls[t["trip_id"]]
        for n, c in enumerate(stops_on_trip):
            floor = 1 if n == len(stops_on_trip) - 1 else locate(paths[t["shape_id"]], *where[c["stop_id"]], floor)
            legs.append([stop_index[c["stop_id"]], tidy(minutes(c["arrival_time"]) - first), round(floor * 1000)])
        for f in windows[t["trip_id"]]:
            out.append([
                shape_index[t["shape_id"]], mask[t["service_id"]], int(t["service_id"].endswith("PH_OFF")),
                tidy(minutes(f["start_time"])), tidy(minutes(f["end_time"])), tidy(int(f["headway_secs"]) / 60), legs,
            ])

    data = {
        "version": info["feed_version"],
        "counts": {"jetties": len(stops), "routes": len(routes), "trips": len(trips)},
        "holidays": sorted({e["date"] for e in exceptions}),
        "stops": [[s["stop_name"], round(float(s["stop_lon"]), 4), round(float(s["stop_lat"]), 4)] for s in stops],
        "shapes": [[[round(x * 1e4), round(y * 1e4)] for x, y in p] for p in paths.values()],
        "trips": out,
        "water": json.loads(WATER.read_text()),
    }
    if not force:
        check_size(data["counts"])
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
    print(f"{OUT.name}: {OUT.stat().st_size / 1024:.0f} KB, {data['counts']}, feed {data['version']}")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--force"]
    if len(args) != 1:
        sys.exit(__doc__)
    main(args[0], force="--force" in sys.argv)
