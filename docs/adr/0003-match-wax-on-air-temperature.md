# Match wax ranges on air temperature, not snow temperature

Swix's kick-wax category page says the right wax "depends on the snow temperature", but its wax manual calls the air temperature in the shade "the first primary starting point" and says to use air temperature once the snow reaches 0 °C (https://swixsport.com/eu/article/wax-manual/factors-influencing-ski-waxing, checked 2026-12-14). Open-Meteo gives 2 m air temperature but no reliable snow-surface temperature, so every wax range is matched against the 2 m air temperature at ski time, and the UI labels it as such.

## Considered Options

- Estimate snow-surface temperature from air temperature, radiation and cloud cover: physically closer, but our own model with no Swix source.
- Show both and let the skier choose: pushes an unexplained choice onto the skier.
