# xcwax spec (v1)

Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). Decisions that are hard to reverse are in [docs/adr](./adr).

## 1. What v1 does

A skier picks a **Place**, a **Ski time** (next full hour by default, up to +48 h) and a **Technique**. The app shows:

- **Glide mode** (classic and skate): every **Glide wax** in the **Wax box** whose range contains the **Ski-time temperature**, as equal options.
- **Grip mode** (classic only, shown on the same screen as glide): every fitting **Grip wax** in the **Wax box**, an "if it slips" and an "if it ices" line, and a **Binder** / **Base klister** line when the rules call for one.
- The **Snow class**, any **Warning flags**, and a "Why this wax?" panel that quotes the rule or Swix sentence behind every line.

Static site only, no backend ever (ADR 0004). No cookies, no analytics, no tracking.

## 2. Wax library (v1)

| Mode | Wax lines | Sourcing bar |
|---|---|---|
| Grip | V, VP, VG/VGS binders, KX klisters, KX20/KB20C base klister | core: fully sourced, no `unverified` |
| Grip | K21S, K22, K65C, K70C, KN33, KN44, KB20-150C, KC60 | may ship `unverified` |
| Glide | PS solid (Polar, 5, 6, 7, 8, 10), PS liquid, HS solid, HS liquid | fully sourced |

Excluded from v1: PS6 pellets, TS, Marathon, Bio, North, World Cup glide, F4, other lines. Shop availability is ignored.

### Data file `data/swix-products.json`

One JSON file, validated by a zod schema in tests and at build; a broken file fails CI. Per product:

- `id`, `code` (e.g. `V40`), `name`, `waxLine`, `mode` (`grip` | `glide`), `kind` (`hardWax` | `klister` | `binder` | `baseKlister` | `glide`), `form` (`solid` | `liquid` | `spray` | `tube`), `waxColour`
- `ranges`: hard waxes `{ new: [lo, hi], transformed: [lo, hi] }`; everything else `{ all: [lo, hi] }` (°C)
- `snowClasses` (klisters only): `wet` and/or `icy`, each with the quoted sentence it comes from
- `quotes`: the description sentences each range or tag comes from
- `source`: `{ url, checkedAt }`
- `note`: disagreements between name, description and structured data, and how they were settled (ADR 0002)
- `unverified`: `true` only when a value couldn't be traced to the page

The description text is the source of truth; the structured page data is only a cross-check (ADR 0002). Quoted Swix text stays © its owner; see `DATA-NOTICE.md`.

## 3. Weather

One Open-Meteo Forecast API call per place: `past_days=21`, `forecast_days=3`, `elevation=<trail elevation>`, `timezone=auto`, hourly: `temperature_2m`, `relative_humidity_2m`, `dew_point_2m`, `precipitation`, `rain`, `snowfall`, `snow_depth`, `cloud_cover`, `shortwave_radiation`.

- **Cache:** IndexedDB, last response per place. Refetch only when data is older than 60 min on opening or switching to the place, or on manual refresh. Ski time, technique, overrides and wax box never trigger a call.
- **Elevation:** the request passes the **Trail elevation**; the UI shows **Grid elevation** next to it. If the trail elevation changes while offline, cached temperatures are shifted by 6.5 °C per 1000 m until the next fetch, and the UI says so.
- **Offline:** last data with a "weather from 14:00, 6 h old" banner; ski times past the cached forecast are disabled; a never-fetched place says it needs a connection once.
- **Place search:** Open-Meteo Geocoding API. Browser geolocation is optional and gives a temporary place until saved.

## 4. Engine

Pure, deterministic TypeScript: `recommend(weather, skiTime, place, technique, waxBox, overrides, library) → Recommendation`. No I/O, no clock reads (ski time and "now" are inputs).

### 4.1 Classifier

All thresholds live in one named table and are labelled "app heuristic, not from Swix" in the UI (Q7). Starting values:

| Name | Value |
|---|---|
| significant snowfall | ≥ 5 cm within 24 h |
| new-snow age | ≤ 72 h before ski time |
| thaw | air ≥ +0.5 °C for ≥ 3 consecutive h, or rain ≥ 1 mm in an hour |
| refreeze | after a thaw, air ≤ −2 °C for ≥ 6 consecutive h |

Steps, first match wins. "Since cover" means after the most recent **Significant snowfall** within the 21 days, or the whole 21 days when there was none.

1. Air ≥ 0 °C at ski time, or a thaw since cover with no refreeze after it → **Wet snow**. (Decided after the grilling: a thaw that never refroze counts as wet however long ago it was; this replaces the earlier 12 h limit.)
2. A thaw since cover, followed by a refreeze → **Icy snow**.
3. Significant snowfall within the new-snow age → **New snow**.
4. Otherwise → **Transformed snow**.

Forecast hours up to ski time count like history. When the class depends on forecast snowfall, the UI says so and offers a one-tap switch to the class without it.

How the steps read the series (T07, `src/engine/classifier.ts`):

- The window is the 21 days before the ski-time hour, ski-time hour included; hours after ski time never count.
- The most recent significant snowfall ends at the last snowing hour whose trailing 24 h total reaches 5 cm; "since cover" means the hours after it.
- With several thaws since cover, the most recent one decides; the refreeze must come after it.
- Forecast hours are those starting after "now". The class "depends on forecast snowfall" when classifying again with their snowfall set to 0 gives a different class.
- Flags read the ski-time hour; a missing value (e.g. no snow depth) raises no flag.

**Warning flags** (never change the wax):

- **Falling snow**: snowfall > 0 in the ski-time hour or the hour before.
- **Humid air near 0 °C**: relative humidity ≥ 80 % and air between −2 and +1 °C at ski time; quotes V40's "Near 0°C, dry air and fresh snow are required."
- **Little natural snow**: model snow depth < 5 cm.
- No significant snowfall in 21 days: an explanation line, not a flag.

### 4.2 Matching

- Temperature = 2 m air temperature at ski time, raw 0.1 °C, no rounding (ADR 0003).
- Range edges are inclusive. A one-point range (e.g. V50 "0 °C") matches within ±0.5 °C, and the explanation says so.
- **Hard wax**: only for New snow (its `new` range) and Transformed snow (its `transformed` range).
- **Klister**: only for Wet and Icy snow, and only klisters tagged for that class; a klister whose text names no snow type counts for both (ADR 0002).
- **Glide**: temperature only. Solid and liquid are forms of the same tier; PS and HS are both shown.
- All matches from the wax box are equal options, with no ranking (Q10, Q12).
- **If it slips** → the next warmer product of the same kind in the wax box; **if it ices** → the next colder. "Warmer" and "colder" compare range midpoints.

How the matcher reads this (T08, `src/engine/match.ts`):

- "Next warmer" is the owned product with the nearest midpoint above the warmest match ("next colder": below the coldest), among products that take part for the snow class; all products tied on that midpoint are shown. No line when nothing fits.
- Hard-wax ranges above 0 °C (e.g. V60 transformed −1…+1, V55 new 0…+1) only fire under an override, because the classifier calls ≥ 0 °C wet. They stay as Swix publishes them; the "may be wet" hint covers the override case.

### 4.3 Binder rule (Q13)

| Situation | Line | Products |
|---|---|---|
| any klister | always: base klister first | KX20, KB20C (KX30 as alternative) |
| hard wax, Transformed snow, ≤ −1 °C | recommended | VG35, VGS35C |
| hard wax, New snow | optional, for durability | VG30 |

Each line quotes the Swix sentence it rests on (the product's `useQuote`). KB20-150C, the 150 ml KB20C, counts with KB20C. A binder line shows the owned rule products; when none is owned, all of them, marked "not in your box". KX30 is listed as an alternative only when owned.

### 4.4 Wax box edge cases (Q19)

- Empty wax box → match against the whole library, with a banner to set up the box.
- Nothing in the box fits → say so, show the nearest owned product with how far it is out of range, and the library products that would fit, marked "not in your box".
- "Nearest" measures from the closest range edge (from ±0.5 °C around a one-point range); ties are all shown. With an empty box and nothing in the library fitting (e.g. klister at −20 °C), the nearest library product is shown.

### 4.5 Overrides (Q18)

- Temperature override → re-matches only; the class stays. At ≥ 0 °C with a New or Transformed class, hint that the snow may be wet.
- Snow-class override → replaces the classifier; the explanation says "chosen by you".
- Both show an "adjusted" badge with reset, and are dropped when place or ski time changes. Never saved.

## 5. App

- **Saved on the device (localStorage):** places (name, lat/lon, trail elevation), last place, technique, wax box (list of product ids), language.
- **Wax library screen:** tick **Wax lines**; an "edit" toggle unticks single products.
- **Look:** result tinted from our own palette by **Wax colour**, WCAG AA contrast. Our own wax-stick illustrations; no Swix logos ever; product photos only after written permission from Swix/Brav, then self-hosted.
- **Language:** EN and DE. Swix quotes stay in the original English, marked as such. °C and metres only.
- **PWA:** installable; shell and wax library precached; a new version shows a "reload" toast and never reloads by itself.

## 6. Legal

- Footer on every page: "Not affiliated with or endorsed by Swix or Brav. Swix and all product names are trademarks of their owner."
- Next to every weather display: "Weather data by Open-Meteo.com (CC BY 4.0), adjusted to trail elevation", with links.
- Disclaimer under each result and on About: "Estimates from weather models and public product data. No guarantee. Test on snow."
- Privacy page (EN + DE): names the host (GitHub Pages) and Open-Meteo as recipients (IP address, lat/lon, search text); lists what stays on the device; no cookies, analytics or tracking.
- Impressum when moving to an own domain (Hetzner).
- `LICENSE`: MIT for the code. `DATA-NOTICE.md`: where the wax data comes from; quoted Swix sentences stay © their owner.
- Email drafts in `docs/outreach/`: Open-Meteo (confirm non-commercial use) and Swix/Brav (quotes and product photos).

## 7. Tech

Vite + TypeScript (strict), Preact + Signals, zod, vite-plugin-pwa, own i18n dictionary, Vitest, Playwright (one smoke test), npm, GitHub Actions (test → build → deploy to GitHub Pages). The base path can be configured (`/xcwax/` on Pages, `/` on an own domain).

## 8. Tests

- Table-driven engine tests at −20, −10, −3, −1, 0, +1, +3 °C for every snow class, both techniques, plus edges (−1.0 vs −0.9, V50 at ±0.5).
- Classifier scenarios: rain then freeze then 2 cm (icy plus falling snow), 8 cm forecast overnight (new), no snow in 21 days, machine-made snow.
- Fixture tests on recorded Open-Meteo responses; tests never hit the network.
- Data tests: the schema passes; every grip core product has `source`, `checkedAt` and no `unverified`.

## 9. Definition of done

Tests green; grip core data fully sourced; README explains how a recommendation is made and how to update wax data; deployed URL works on a phone; Lighthouse ≥ 90 on mobile.

