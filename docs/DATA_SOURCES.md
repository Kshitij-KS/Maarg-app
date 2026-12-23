# Data sources

| Data | Source | Licence | Changes made |
| --- | --- | --- | --- |
| Hospital records | Made up for testing (`backend/fixtures/mock_gold_facility_trust.json`) | None needed | None |
| Coverage by PIN code | Made up for testing (`backend/fixtures/mock_gold_pin_desert.json`) | None needed | The site recalculates distances from its own answers |
| PIN codes | Department of Posts, Government of India, through the npm package `@devzoy/indian-pincode-geo` | [Government Open Data License - India](https://www.data.gov.in/Godl) | One point for each PIN code, rounded. The source puts some far from their district; 576 use the district town instead, and say so |
| Towns and districts | [GeoNames](https://www.geonames.org/), through the npm package `cities.json` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | India only, duplicates merged |
| Street map, and real hospitals nearby | [OpenStreetMap](https://www.openstreetmap.org/copyright), served by [OpenFreeMap](https://openfreemap.org) | [ODbL](https://opendatacommons.org/licenses/odbl/) | Our own colours. No country or state borders are drawn |
| Reading text | [Figtree](https://github.com/erikdkennedy/figtree) by Erik Kennedy | SIL Open Font License 1.1 | Latin letters only, two weights |
| Titles | [Anek](https://github.com/EkType/Anek) by Ek Type | SIL Open Font License 1.1 | Latin and Hindi letters, one weight. The Hindi file holds the letter shapes Maarg's titles use |

The site credits the PIN code and town sources on `/about`. Both licences require it, so keep that text.

Rebuild the place files with `backend/scripts/build_place_index.py`, then the dot map with `node scripts/build-dots.mjs` in `frontend/`.

## The original hospital dataset

The records Maarg was designed for came from a file named `VF_Hackathon_Dataset_India_Large`, loaded into Databricks. It isn't in this repository, and its licence isn't recorded here. Confirm that it can be published before showing it.
