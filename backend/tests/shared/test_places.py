from __future__ import annotations

import pytest

from app.shared.places import find_place


@pytest.mark.parametrize(
    ("text", "label"),
    [
        ("dialysis in Mumbai", "Mumbai, Maharashtra"),
        ("trauma centre Bengaluru", "Bengaluru, Karnataka"),
        ("icu in Bangalore", "Bengaluru, Karnataka"),
        ("dialysis near 855107", "PIN 855107"),
        ("dialysis near 855 107", "PIN 855107"),
        ("icu in Aurangabad Bihar", "Aurangabad, Bihar"),
        ("dialysis in Singheshwar within 50km", None),
        ("C-section near Madhepura within 50km with anesthesiologist", "Madhepura, Bihar"),
    ],
)
def test_finds_places(text: str, label: str | None) -> None:
    result = find_place(text)
    if label is None:
        assert result.match is None or "Singheshwar" in result.match.label
    else:
        assert result.match is not None
        assert result.match.label == label


def test_says_when_a_place_is_unknown_or_ambiguous() -> None:
    assert find_place("dialysis in Atlantis").unknown == "Atlantis"
    assert find_place("dialysis in 999999").unknown == "999999"
    assert len(find_place("icu in Aurangabad").ambiguous) == 2
    assert find_place("I need dialysis").match is None


def test_pin_codes_sit_near_their_own_district() -> None:
    """The source put some of these over 1,000 km away, or in the sea."""
    expected = {
        "846010": (26.15, 85.90),  # Darbhanga, was in the Bay of Bengal
        "788801": (24.68, 92.56),  # Hailakandi, was in Uttarakhand
        "276201": (26.07, 83.18),  # Azamgarh, was in Karnataka
        "246722": (29.37, 78.14),  # Bijnor, was in Telangana
        "855107": (26.30, 87.76),
    }
    for pin, (lat, lon) in expected.items():
        found = find_place(pin).match
        assert found is not None
        assert abs(found.lat - lat) < 0.6 and abs(found.lon - lon) < 0.6, pin
