# Static site only, permanently: no backend

The app is a static site, wherever it's hosted (GitHub Pages first, possibly a paid host such as Hetzner later). The browser calls Open-Meteo directly; no server of ours ever sees a skier's coordinates or search text. That keeps the privacy promise simple ("location only goes to Open-Meteo"), avoids redistributing Open-Meteo data from our own server, and leaves nothing to run or patch. A caching proxy was considered and rejected: per-skier call volume sits far below Open-Meteo's 10,000/day free limit, so it solves no real problem.

## Consequences

- Moving hosts means copying the build folder; the base path is configurable (`/xcwax/` on GitHub Pages, `/` on an own domain).
- Anything that would need a server (shared caching, accounts, sync between devices) is out of scope.
