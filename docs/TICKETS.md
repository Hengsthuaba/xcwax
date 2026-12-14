# Tickets (v1)

One ticket = one PR. Order is the build order; each ticket names what it depends on. Sizes: S < 1 h, M 1–3 h, L 3–6 h of implementation work.

## Foundation

- [x] **T01 Scaffold** (S): Vite + TS strict + Preact + Signals, Vitest, configurable base path, `npm test` / `npm run build`, GitHub Actions running test → build → deploy to Pages. README stub.
- [x] **T02 Wax data schema** (S, after T01): zod schema for `data/swix-products.json`, loader, derived types, build fails on invalid data, `DATA-NOTICE.md`.

## Wax data

- [x] **T03 Grip core data** (L, after T02): V, VP, VG/VGS, KX (incl. KX20), KB20C/KB20-150C from swixsport.com with quotes, `source.url`, `checkedAt`. Settle V05 and V30 conflicts in `note`. Klister `snowClasses` tags with quotes. No `unverified`.
- [x] **T04 Grip other data** (M, after T02): K21S, K22, K65C, K70C, KN33, KN44, KC60. Add the KC wax line once KC60's form (tube?) is checked on its page. `unverified` allowed where not traceable.
- [x] **T05 Glide data** (M, after T02): PS solid (Polar, 5–10), PS liquid, HS solid, HS liquid. One entry per wax, not per pack size. Liquid and solid ranges can differ (e.g. HS6 liquid −4…−12 vs HS6 solid −6…−12): take each from its own page.

## Engine

- [x] **T06 Weather client + fixtures** (M, after T01): Open-Meteo request builder (spec §3), response parsing to an hourly series, script to record fixtures, IndexedDB cache with the 60 min rule, offline lapse-rate shift.
- [x] **T07 Classifier** (M, after T06): pure classifier, thresholds table, the three warning flags, forecast-dependence marker, scenario tests.
- [x] **T08 Matcher** (L, after T03, T05, T07): grip and glide matching, inclusive edges, ±0.5 °C point ranges, slip/ice lines, binder rule, klister tags, wax box filter, empty box and no-fit cases, overrides, boundary test table.
- [x] **T09 Explanations** (M, after T08): structured "Why this wax?" reasons (rule fired, thresholds, Swix quotes with URL), rendered text EN/DE.

## App

- [x] **T10 Places** (M, after T06): place search, geolocation, saved places, trail vs. grid elevation, last place.
- [x] **T11 Result screen** (L, after T09, T10): technique toggle, ski time picker (+48 h), glide + grip together, flags, overrides with badge and reset, wax-colour tint, own wax illustrations, Open-Meteo attribution, disclaimer.
- [x] **T12 Wax library / wax box** (M, after T02): tick wax lines, edit toggle for single products, saved in localStorage.
- [x] **T13 i18n** (S, after T11): EN/DE dictionary, language switch; Swix quotes stay English and are marked.
- [x] **T14 PWA** (M, after T11): vite-plugin-pwa, precache shell + wax library, install prompt, offline banner, update toast.

## Release

- [x] **T15 Legal + outreach** (S): footer, About, privacy page EN/DE, email drafts in `docs/outreach/` (Open-Meteo, Swix/Brav).
- [x] **T16 `wax:check`** (M, after T03): fetch every product page, diff description ranges, structured data and existence against the data file, look for new codes on category pages; report only. Monthly Action Sep–Mar opens an issue on changes.
- [x] **T17 Smoke + Lighthouse** (S, after T14): one Playwright test against fixture weather, Lighthouse mobile ≥ 90 in CI.
- [ ] **T18 README + phone test** (S, after all): how the recommendation works, how to update wax data, deployed URL checked on a phone.

## Later (not v1)

- Norwegian UI
- "How was it?" log in localStorage, then tune thresholds
- Use sun / radiation data in the classifier
- Map pin for places
- Session length input for glide
- Impressum + move to an own domain (Hetzner)
- Product photos, if Swix/Brav agree
- Per-place "machine-made snow" switch
