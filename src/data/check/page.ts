/**
 * Reads the facts `wax:check` compares from a swixsport.com product page and from the sitemap.
 * Pure functions on text, so they're tested without the network.
 */

/** What a product page says, as far as the wax data depends on it. */
export interface PageFacts {
  /** The page title before " | ", e.g. "HS7 Violet -2°C/-8°C, 180g": the source of `quoteFrom: "name"`. */
  name: string
  /** Description text, whitespace collapsed. */
  description: string
  /** The temperature rows of the spec table, e.g. { "Temperature Low (°C)": "-7" }. */
  temperatures: Record<string, string>
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")

export const collapse = (s: string) => s.replace(/\s+/g, ' ').trim()

function* walk(o: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(o)) for (const v of o) yield* walk(v)
  else if (o && typeof o === 'object') {
    yield o as Record<string, unknown>
    for (const v of Object.values(o)) yield* walk(v)
  }
}

/** Parses a product page; null when the page has no product (a 404 page, a category page, a redesign). */
export function parseProductPage(html: string): PageFacts | null {
  const json = html.match(/<script id="__NEXT_DATA__"[^>]*>([^]*?)<\/script>/)?.[1]
  const title = html.match(/<title[^>]*>([^]*?)<\/title>/)?.[1]
  if (!json || !title) return null
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return null
  }
  for (const o of walk(data)) {
    if (!Array.isArray(o.specifications) || typeof o.description !== 'string') continue
    const temperatures: Record<string, string> = {}
    for (const s of o.specifications as unknown[]) {
      const row = s as { title?: unknown; value?: unknown }
      if (typeof row.title === 'string' && /^Temperature .*\(°C\)$/.test(row.title)) temperatures[row.title] = String(row.value).trim()
    }
    return { name: collapse(decode(title.split(' | ')[0]!)), description: collapse(o.description), temperatures }
  }
  return null
}

/** Wax categories whose products `wax:check` watches for new codes. */
export const WAX_CATEGORIES = ['kick-wax', 'klister', 'glide-wax'] as const

/**
 * A product's code without pack size: "HS07-18-V" → "HS07", "PS10L-80-V" → "PS10L", "V0040-V" → "V0040".
 * Pack sizes share one entry in the data file.
 */
export function baseCode(url: string): string | null {
  const suffix = url.split('--').at(-1)
  if (!suffix || suffix === url) return null
  return suffix.replace(/-V$/, '').replace(/-\d+$/, '')
}

/** Product URLs in the wax categories of the EU sitemap, by base code. */
export function waxCodesFromSitemap(xml: string): Map<string, string[]> {
  const codes = new Map<string, string[]>()
  const pattern = new RegExp(`<loc>(https://swixsport\\.com/eu/ski-wax/(?:${WAX_CATEGORIES.join('|')})/[^<]*--[^<]+)</loc>`, 'g')
  for (const [, url] of xml.matchAll(pattern)) {
    const code = baseCode(url!)
    if (code) codes.set(code, [...(codes.get(code) ?? []), url!])
  }
  return codes
}
