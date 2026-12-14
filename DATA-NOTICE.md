# Wax data notice

`data/swix-products.json` lists Swix ski wax products with their temperature ranges and the snow types they're made for. This notice covers that file. The code in this repository is MIT licensed (see `LICENSE`); the MIT license doesn't cover the quoted Swix text in the data file.

## Where the data comes from

Every product entry was collected by hand from its public product page on swixsport.com. Each entry stores:

- `source.url`: the product page it was taken from
- `source.checkedAt`: the date the page was last checked
- `quote`: the sentence from the product description each temperature range or snow-type tag is based on; when the description gives no range, `quoteFrom` says the quote is the product name (`name`) or the page's spec table (`specs`)
- `note`: where the product name, description and structured page data disagree, and how that was settled

The description text is treated as the source of truth (see `docs/adr/0002-description-text-wins-over-structured-data.md`). An entry marked `unverified: true` contains a value that couldn't be traced to its product page; the app says so wherever it's shown.

## Rights

- Swix and all product names are trademarks of their owner (Brav). This project is not affiliated with or endorsed by Swix or Brav.
- The quoted sentences are Swix's text and remain © their owner. They are reproduced as short quotations, each with its source, to explain why the app recommends a wax.
- Facts such as product codes and temperature ranges are reproduced as facts, with their source.

If you are the rights holder and want something changed or removed, please open an issue.

## Updating the data

See the README section on updating wax data (added with the wax check script). Change a value only from the current product page, update `source.checkedAt`, and keep the quote in sync with the value.
