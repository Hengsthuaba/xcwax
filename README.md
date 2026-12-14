# xcwax

Free, open-source cross-country ski wax recommender for Swix wax, based on the weather where you ski: grip wax for classic, glide wax for classic and skating.

**Open it:** https://hengsthuaba.github.io/xcwax/ (works on a phone; install it from the browser menu to use it offline)

No account, no ads, no tracking. English and German.

Not affiliated with or endorsed by Swix or Brav. Swix and all product names are trademarks of their owner.

## How a recommendation is made

1. **Weather.** For the place you pick, the app loads hourly weather for the last 21 days and the next 3 from [Open-Meteo](https://open-meteo.com/), at the trail elevation you set: air temperature, humidity, rain, snowfall, snow depth. It keeps the last answer on the device for 60 minutes, and uses it offline.
2. **Snow class.** The app sorts the snow into one of four classes. The first rule that matches wins:
   1. **Wet:** air at ski time is 0 °C or warmer, or a thaw since the last snowfall never refroze.
   2. **Icy:** a thaw since the last snowfall, followed by a refreeze.
   3. **New:** at least 5 cm of snow within 24 h, ending at most 72 h before ski time.
   4. **Transformed:** anything else.

   "Thaw" and "refreeze" have fixed definitions:
   - **Thaw:** air at +0.5 °C or warmer for 3 hours in a row, or 1 mm of rain in an hour.
   - **Refreeze:** air at −2 °C or colder for 6 hours in a row.

   These numbers are the app's own rules of thumb, not Swix's. They all live in [`src/engine/thresholds.ts`](src/engine/thresholds.ts), and the app labels them "app heuristic, not from Swix". Warning flags (falling snow, humid air near 0 °C, little natural snow) never change the wax; they add a hint.
3. **Matching.** The 2 m air temperature at ski time is compared with the temperature ranges Swix gives on its product pages ([ADR 0003](docs/adr/0003-match-wax-on-air-temperature.md)), with no rounding:
   - **Hard wax:** only for new and transformed snow, using Swix's separate ranges for each.
   - **Klister:** only for wet and icy snow, and only the klisters Swix describes for that snow.
   - **Glide wax:** matched on temperature alone. PS and HS, solid and liquid, are shown as equal options.

   On top of the matches:
   - **"If it slips" and "if it ices":** the next warmer or colder wax.
   - **Binder line:** with any klister, a base klister is always recommended. With hard wax, a binder is recommended on transformed snow at −1 °C or colder, and suggested as optional on new snow.
4. **Your wax box.** Only waxes you own are shown. If nothing you own fits, the app shows the nearest one you own and how far outside its range you are, plus what would fit. With an empty box, it uses every Swix wax it knows.
5. **Why this wax?** Every line explains the rule behind it and quotes the Swix sentence its range comes from, with a link to the product page. You can override the temperature or the snow class, and the screen then shows "Adjusted".

The full rules, edge cases and the reasons behind them are in [docs/SPEC.md](docs/SPEC.md) §4 and the [decision records](docs/adr).

## How to update the wax data

All wax data is in [`data/swix-products.json`](data/swix-products.json), collected by hand from public swixsport.com product pages. [DATA-NOTICE.md](DATA-NOTICE.md) covers where it comes from and what may be quoted.

1. **Find what changed:** run `npm run wax:check` (about 1.5 minutes). It fetches every product page and the Swix sitemap and reports:
   - pages that are gone
   - quotes no longer on their page
   - changed names, descriptions or spec tables
   - new wax codes

   A GitHub Action runs it on the 1st of each month from September to March and opens an issue when something changed.
2. **Edit the data file** for each finding, from the current product page only. Each product has:
   - its ranges (`min` and `max` in °C), each with the exact Swix `quote` it comes from. The description text wins over the page's spec table ([ADR 0002](docs/adr/0002-description-text-wins-over-structured-data.md)). When the description gives no range, take it from the name (`quoteFrom: "name"`), or else from the spec table (`quoteFrom: "specs"`, with a `note`).
   - `source.url` and `source.checkedAt`, today's date
   - a `note` wherever the name, the description and the spec table disagree, saying how you settled it
3. **Validate:** run `npm run check`. The build rejects a data file that breaks the schema. The tests then check that every core grip wax is fully sourced, and that every snow class and temperature in the engine tables still gets a sensible answer.
4. **Save the new baseline:** run `npm run wax:check -- --update-baseline`, so the next check compares against today. The tests fail until every product's source page is in the baseline.
5. **Open a pull request.** CI runs the tests, the phone smoke test and Lighthouse; merging deploys the site.

A new product follows the same steps. Put it in its wax line (`waxLine`), and don't use `unverified: true` for a core grip wax.

## Develop

Needs Node 22.18 or newer (the scripts run TypeScript directly) and, for the browser checks, Google Chrome.

```sh
npm install
npm run dev          # local dev server
npm run check        # typecheck, unit tests, production build
npm run test:e2e     # phone smoke test on the production build, with recorded weather
npm run lighthouse   # Lighthouse mobile on the production build; fails below 90
```

The other scripts:

- `npm run wax:check`: compares the wax data with swixsport.com (see above).
- `npm run weather:record -- <name> <lat> <lon> <elevation>`: records an Open-Meteo answer as a test fixture. Use public ski venues only. Tests never call the network.

`BASE_PATH` sets the path the app is served from: `/xcwax/` on GitHub Pages (set by CI), `/` by default.

The app is a static site with no backend ([ADR 0004](docs/adr/0004-static-only-no-backend.md)): Vite, TypeScript, Preact with signals, and a service worker for offline use. The code is organised by what it does:

| Folder | What's in it |
|---|---|
| `src/engine` | Classifier, matcher and `recommend()`: pure functions, no I/O |
| `src/explain` | "Why this wax?" reasons and their English and German text |
| `src/weather` | Open-Meteo client, parser, IndexedDB cache, elevation shift |
| `src/places` | Place search, location, saved places |
| `src/result`, `src/waxbox`, `src/legal` | Screens |
| `src/pwa` | Install button, offline banner, update toast |
| `src/i18n` | English and German UI text |
| `src/data` | Wax data schema, library, and the `wax:check` logic |

## Docs

- [CONTEXT.md](CONTEXT.md): the domain language (snow class, wax line, wax box, …)
- [docs/SPEC.md](docs/SPEC.md): the v1 spec
- [docs/adr](docs/adr): decisions that are hard to reverse
- [docs/TICKETS.md](docs/TICKETS.md): the v1 tickets
- [docs/outreach](docs/outreach): emails to Open-Meteo and Swix

## Credits and licence

- Weather data by [Open-Meteo.com](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Wax data from the public product pages on [swixsport.com](https://swixsport.com/). Quoted Swix sentences remain © their owner; see [DATA-NOTICE.md](DATA-NOTICE.md).
- Code: [MIT](LICENSE).
