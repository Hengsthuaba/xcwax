# Weather fixtures

Recorded Open-Meteo Forecast API responses for tests, so tests never hit the network (spec §8). Weather data by [Open-Meteo.com](https://open-meteo.com/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Each file holds `recordedAt`, the `request` (URL and location) and the raw `response`. Record a new one with:

```
npm run weather:record -- <name> <latitude> <longitude> <trail elevation m>
```

Only record public places such as ski venues. After recording, add the file to `../fixtures.ts`.

| File | Place | Trail elevation |
|---|---|---|
| `seefeld.json` | Seefeld, Austria | 1200 m |
| `holmenkollen.json` | Holmenkollen, Oslo | 330 m |
| `davos.json` | Davos, Switzerland | 1560 m |
