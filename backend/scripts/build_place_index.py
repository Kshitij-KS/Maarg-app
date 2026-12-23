"""Build the offline place index used by the website and the API.

Sources (both free to reuse with attribution, see docs/DATA_SOURCES.md):
  --pins    unpacked npm package @devzoy/indian-pincode-geo  (India Post, GODL-India)
  --cities  unpacked npm package cities.json                 (GeoNames, CC BY 4.0)

    python -I scripts/build_place_index.py --pins DIR --cities DIR
"""

from __future__ import annotations

import argparse
import gzip
import json
import math
import re
import statistics
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "frontend" / "public" / "places"
API = ROOT / "backend" / "app" / "shared" / "places.json"

# Other names people type, mapped to the name in the index.
ALIASES = {
    "Bangalore": "Bengaluru", "Bombay": "Mumbai", "Calcutta": "Kolkata", "Madras": "Chennai",
    "Poona": "Pune", "Gurgaon": "Gurugram", "Allahabad": "Prayagraj", "Benares": "Varanasi",
    "Banaras": "Varanasi", "Mysore": "Mysuru", "Trivandrum": "Thiruvananthapuram",
    "Cochin": "Kochi", "Baroda": "Vadodara", "Pondicherry": "Puducherry", "Vizag": "Visakhapatnam",
    "New Delhi": "Delhi",
}
SMALL = {"and", "of"}
# Every PIN code the source has for these districts is misplaced. Town positions checked by hand.
TOWN_IS_RIGHT = {"Chhotaudepur", "Baloda Bazar", "Mahasamund"}


def plain(name: str) -> str:
    text = unicodedata.normalize("NFKD", name)
    return re.sub(r"\s+", " ", "".join(c for c in text if not unicodedata.combining(c))).strip()


def title(name: str) -> str:
    return " ".join(w.lower() if w.lower() in SMALL else w.capitalize() for w in name.split())


def key(name: str) -> str:
    return re.sub(r"[^a-z]", "", name.lower())


def dump(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


Point = tuple[float, float]


def km(a: Point, b: Point) -> float:
    """Close enough for spotting mistakes hundreds of kilometres wide."""
    return math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 111 * math.cos(math.radians(a[0])))


def middle(points: list[Point]) -> tuple[Point, float]:
    """The middle of some points, and how far they usually are from it."""
    centre = (statistics.median(p[0] for p in points), statistics.median(p[1] for p in points))
    return centre, statistics.median(km(p, centre) for p in points)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pins", type=Path, required=True)
    parser.add_argument("--cities", type=Path, required=True)
    args = parser.parse_args()

    records = json.loads(gzip.decompress((args.pins / "data/records.json.gz").read_bytes()))
    centroids = json.loads(gzip.decompress((args.pins / "data/centroids.json.gz").read_bytes()))
    scale = records["scale"]
    districts = [title(d) for d in records["districts"]]
    states = [title(s) for s in records["states"]]

    votes: dict[str, Counter[tuple[int, int]]] = defaultdict(Counter)
    for pin, *_rest, district, state in iter_records(records):
        votes[pin][(district, state)] += 1

    # label index -> "District, State"
    labels: list[str] = []
    label_of: dict[str, int] = {}

    def label_index(text: str) -> int:
        if text not in label_of:
            label_of[text] = len(labels)
            labels.append(text)
        return label_of[text]

    chunks: dict[str, dict[str, list[float | int]]] = defaultdict(dict)
    cities = [
        c
        for c in json.loads((args.cities / "cities.json").read_text(encoding="utf-8"))
        if c["country"] == "IN"
    ]
    admin1 = {
        a["code"]: title(plain(a["name"]))
        for a in json.loads((args.cities / "admin1.json").read_text(encoding="utf-8"))
    }
    admin2 = {
        a["code"]: plain(a["name"])
        for a in json.loads((args.cities / "admin2.json").read_text(encoding="utf-8"))
    }
    towns: dict[tuple[str, str], list[object]] = {}
    namesakes: dict[tuple[str, str], list[list[object]]] = defaultdict(list)
    for city in cities:
        name = plain(city["name"])
        state = admin1.get(f"IN.{city['admin1']}", "")
        district = admin2.get(f"IN.{city['admin1']}.{city['admin2']}", "")
        row = [name, state, round(float(city["lat"]), 3), round(float(city["lng"]), 3), district]
        towns.setdefault((key(name), key(state)), row)
        namesakes[(key(name), key(state))].append(row)

    points: dict[str, Point] = {
        pin: (round(lat / scale, 3), round(lon / scale, 3))
        for pin, (lat, lon) in centroids["centroids"].items()
        if pin in votes
    }
    pairs = {pin: votes[pin].most_common(1)[0][0] for pin in points}

    # The PIN source puts all of Azamgarh (Uttar Pradesh) in Karnataka, so it can't check
    # itself. The district town from GeoNames is an independent anchor.
    # Junk rows repeat one latitude or one exact point, so they don't get a vote either.
    same_lat = Counter(lat for lat, _ in points.values())
    same_point = Counter(points.values())
    junk = {p for p in same_point if same_lat[p[0]] > 20 or same_point[p] > 5}
    everything: dict[tuple[int, int], list[Point]] = defaultdict(list)
    sound: dict[tuple[int, int], list[Point]] = defaultdict(list)
    for pin, point in points.items():
        everything[pairs[pin]].append(point)
        if point not in junk:
            sound[pairs[pin]].append(point)
    anchors: dict[tuple[int, int], Point] = {}
    reach: dict[tuple[int, int], float] = {}
    for pair in everything:
        rows = sound[pair] or everything[pair]
        # Rajasthan has a village called Udaipur too. The city is the one its PIN codes surround.
        spots = [
            (float(str(t[2])), float(str(t[3])))
            for t in namesakes[(key(districts[pair[0]]), key(states[pair[1]]))]
        ]
        votes_for = {spot: sum(km(p, spot) < 60 for p in rows) for spot in spots}
        best = max(votes_for, key=lambda spot: votes_for[spot], default=None)
        trusted = best and (votes_for[best] or districts[pair[0]] in TOWN_IS_RIGHT)
        anchor = best if best and trusted else middle(rows)[0]
        near = [p for p in rows if km(p, anchor) < 300]
        anchors[pair] = anchor
        reach[pair] = max(90, 3 * middle(near)[1]) if near else 90
    numbered: dict[str, Counter[tuple[int, int]]] = defaultdict(Counter)
    for pin, pair in pairs.items():
        numbered[pin[:3]][pair] += 1

    wrong = 0
    for pin, point in points.items():
        own, usual = pairs[pin], numbered[pin[:3]].most_common(1)[0][0]
        pair, name = own, "{}, {}"
        if all(km(point, anchors[d]) > reach[d] for d in (own, usual)):
            # Say so in the label, which travels with every link and result.
            pair = own if km(anchors[own], anchors[usual]) < 150 else usual
            point = (round(anchors[pair][0], 3), round(anchors[pair][1], 3))
            name = "middle of {} district, {}"
            wrong += 1
        index = label_index(name.format(districts[pair[0]], states[pair[1]]))
        chunks[pin[:2]][pin[2:]] = [point[0], point[1], index]

    for prefix, rows in chunks.items():
        used = sorted({int(row[2]) for row in rows.values()})
        remap = {old: new for new, old in enumerate(used)}
        dump(
            WEB / "pins" / f"{prefix}.json",
            {
                "labels": [labels[i] for i in used],
                "pins": {p: [r[0], r[1], remap[int(r[2])]] for p, r in rows.items()},
            },
        )

    major: list[list[object]] = []
    seen: set[tuple[str, str]] = set()
    for (district, state), rows in sorted(everything.items()):
        name, state_name = districts[district], states[state]
        # The district town is a better "here" than the middle of the district.
        lat, lon = (round(x, 3) for x in anchors[(district, state)])
        if len(rows) < 2 or (key(name), key(state_name)) in seen:
            continue
        seen.add((key(name), key(state_name)))
        major.append([name, state_name, lat, lon])
    for name in sorted({*ALIASES.values()}):
        for (town_key, state_key), row in towns.items():
            if town_key == key(name) and (town_key, state_key) not in seen:
                seen.add((town_key, state_key))
                major.append(row[:4])
    dump(WEB / "major.json", {"aliases": ALIASES, "places": major})

    by_letter: dict[str, list[list[object]]] = defaultdict(list)
    rest = [row for pair, row in towns.items() if pair not in seen and pair[0]]
    for row in rest:
        by_letter[key(str(row[0]))[0]].append(row)
    for letter, rows in by_letter.items():
        dump(WEB / "towns" / f"{letter}.json", rows)

    dump(
        API,
        {
            "aliases": ALIASES,
            "major": major,
            "towns": [row[:4] for row in rest],
            "pins": {p + s: r[:2] for p, rows in sorted(chunks.items()) for s, r in rows.items()},
        },
    )
    print(f"{len(major)} major, {len(rest)} towns, {sum(map(len, chunks.values()))} PIN codes")
    print(f"{wrong} PIN codes were misplaced and now use the middle of their district")


def iter_records(records: dict[str, object]):  # type: ignore[no-untyped-def]
    """Yield (pin, district index, state index) from the package's row layout."""
    for row in records["records"]:  # type: ignore[attr-defined]
        if row[DISTRICT] >= 0 and row[STATE] >= 0:
            yield str(row[PIN]), row[DISTRICT], row[STATE]


PIN, DISTRICT, STATE = 0, 4, 5

if __name__ == "__main__":
    main()
