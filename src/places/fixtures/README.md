# Place fixtures

Recorded Open-Meteo responses for tests, so tests never hit the network (spec §8). Recorded 2026-12-14 with public place names only.

| File | Request |
|---|---|
| `search-seefeld.json` | Geocoding API, `name=Seefeld&count=5&language=en` |
| `search-none.json` | Geocoding API, a query with no hits (`results` is missing) |
| `elevation-seefeld.json` | Elevation API, `latitude=47.3297&longitude=11.1878` |

Data by [Open-Meteo.com](https://open-meteo.com/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Place names from [GeoNames](https://www.geonames.org/) (CC BY 4.0); elevation from the Copernicus DEM (GLO-90).
