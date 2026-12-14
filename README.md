# xcwax

Free, open-source cross-country ski wax recommender for Swix wax, based on the weather where you ski. Grip wax for classic, glide wax for classic and skating.

**Status:** work in progress. See [docs/SPEC.md](docs/SPEC.md) and [docs/TICKETS.md](docs/TICKETS.md).

Not affiliated with or endorsed by Swix or Brav. Swix and all product names are trademarks of their owner.

## Develop

Needs Node 22.12 or newer.

```sh
npm install
npm run dev      # local dev server
npm run check    # typecheck, tests, production build
```

`BASE_PATH` sets the path the app is served from: `/xcwax/` on GitHub Pages (set by CI), `/` by default.

## Docs

- [CONTEXT.md](CONTEXT.md): domain language
- [docs/adr](docs/adr): decisions that are hard to reverse
- [docs/SPEC.md](docs/SPEC.md): v1 spec

## License

Code: [MIT](LICENSE). The wax data in `data/` has its own notice: [DATA-NOTICE.md](DATA-NOTICE.md).
