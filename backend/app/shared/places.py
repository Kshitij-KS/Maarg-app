"""Find an Indian place or PIN code named in free text, offline."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

PLACES_PATH = Path(__file__).with_name("places.json")
_PREPOSITION = re.compile(r"\b(?:in|near|at|around|from)\s+([a-z][a-z .'-]*)", re.IGNORECASE)
_STOP = re.compile(
    r"\b(?:within|with|under|inside|for|that|which|who|and|or|please|me|my|pin|the)\b.*$",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class PlaceMatch:
    label: str
    lat: float
    lon: float


@dataclass(frozen=True)
class PlaceLookup:
    match: PlaceMatch | None = None
    unknown: str | None = None
    ambiguous: tuple[str, ...] = ()


def _key(name: str) -> str:
    return re.sub(r"[^a-z]", "", name.lower())


@lru_cache(maxsize=1)
def _index() -> dict[str, Any]:
    raw = json.loads(PLACES_PATH.read_text(encoding="utf-8"))
    major: dict[str, list[list[Any]]] = {}
    towns: dict[str, list[list[Any]]] = {}
    for target, rows in ((major, raw["major"]), (towns, raw["towns"])):
        for row in rows:
            target.setdefault(_key(row[0]), []).append(row)
    aliases = {_key(alias): _key(name) for alias, name in raw["aliases"].items()}
    states = {_key(row[1]): row[1] for row in raw["major"]}
    return {
        "major": major,
        "towns": towns,
        "aliases": aliases,
        "states": states,
        "pins": raw["pins"],
    }


def find_place(text: str) -> PlaceLookup:
    index = _index()
    pin = re.search(r"(?<!\d)([1-9]\d{2})\s?(\d{3})(?!\d)", text)
    if pin:
        code = pin.group(1) + pin.group(2)
        point = index["pins"].get(code)
        if point is None:
            return PlaceLookup(unknown=code)
        return PlaceLookup(match=PlaceMatch(f"PIN {code}", point[0], point[1]))

    said = _PREPOSITION.search(text)
    phrase = _STOP.sub("", said.group(1)).strip(" .'-") if said else ""
    # Small towns share names with ordinary words, so only trust them after "in" or "near".
    for source, names in ((phrase, ("major", "towns")), (text, ("major",))):
        found = _longest(source, names)
        if found is not None:
            return found
    return PlaceLookup(unknown=phrase or None)


def _longest(source: str, names: tuple[str, ...]) -> PlaceLookup | None:
    index = _index()
    words = re.findall(r"[a-z]+", source.lower())
    state_words = _key(source)
    for size in range(min(4, len(words)), 0, -1):
        for start in range(len(words) - size + 1):
            key = "".join(words[start : start + size])
            key = index["aliases"].get(key, key)
            for name in names:
                rows = index[name].get(key)
                if not rows:
                    continue
                named = [row for row in rows if _key(row[1]) in state_words and row[1]]
                rows = named or rows
                if len(rows) > 1:
                    return PlaceLookup(
                        ambiguous=tuple(f"{row[0]}, {row[1]}" for row in rows[:6])
                    )
                row = rows[0]
                return PlaceLookup(match=PlaceMatch(f"{row[0]}, {row[1]}", row[2], row[3]))
    return None
