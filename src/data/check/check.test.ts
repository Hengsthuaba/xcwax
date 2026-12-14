import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { library } from '../library'
import type { Product } from '../schema'
import { checkCodes, checkProduct, isChange, nextBaseline, quotesOf, renderReport, sha256, type Baseline, type PageResult } from './check'
import { baseCode, parseProductPage, waxCodesFromSitemap, type PageFacts } from './page'

/** A made-up page in the shape swixsport.com serves (Next.js data block, title "<name> | <category> | Swix"). */
function productPage(name: string, description: string, specs: [string, string][]) {
  const data = { props: { pageProps: { page: { product: { title: name, description, specifications: specs.map(([title, value]) => ({ title, value })) } } } } }
  return `<html><head><title>${name.replace(/&/g, '&amp;')} | Kick Wax | Swix</title></head><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></body></html>`
}

const byId = (id: string) => library.products.find((p) => p.id === id)!
const V40 = byId('V40')
const HS7 = byId('HS7')
const PS10L = byId('PS10L')
const KX30 = byId('KX30')

const v40Facts: PageFacts = {
  name: 'V40 Blue Extra Hardwax -7°C to -1°C, 43g',
  description: `Blue Extra. ${V40.ranges.basis === 'bySnow' ? V40.ranges.new.quote : ''} Rub on thin layers.`,
  temperatures: {
    'Temperature High New Snow (°C)': '-1',
    'Temperature Low New Snow (°C)': '-7',
    'Temperature High Transformed Snow (°C)': '-3',
    'Temperature Low Transformed Snow (°C)': '-10',
  },
}
const ok = (facts: PageFacts): PageResult => ({ kind: 'ok', facts })
const baselineOf = (p: Product, facts: PageFacts) => ({ url: p.source.url, name: facts.name, descriptionSha256: sha256(facts.description), temperatures: facts.temperatures })

describe('reading a product page', () => {
  it('finds name, description and the temperature rows of the spec table', () => {
    const html = productPage('KX30 Blue Ice Klister -12°C to 0°C, 55g & more', 'For coarse-grained\n snow/ice.', [
      ['Product ID', 'KX30-V'],
      ['Temperature Low (°C)', '-12'],
      ['Temperature High (°C)', ' 0'],
      ['Klister Type', 'Tube'],
    ])
    expect(parseProductPage(html)).toEqual({
      name: 'KX30 Blue Ice Klister -12°C to 0°C, 55g & more',
      description: 'For coarse-grained snow/ice.',
      temperatures: { 'Temperature Low (°C)': '-12', 'Temperature High (°C)': '0' },
    })
  })

  it('returns null for a 404 page, broken data or a page without a product', () => {
    expect(parseProductPage('<title>404 — Swix</title><script id="__NEXT_DATA__">{"props":{}}</script>')).toBeNull()
    expect(parseProductPage('<title>x</title><script id="__NEXT_DATA__">{broken</script>')).toBeNull()
    expect(parseProductPage('<html>no data</html>')).toBeNull()
  })

  it('reduces sitemap URLs to base codes, wax categories only, pack sizes merged', () => {
    expect(baseCode('https://swixsport.com/eu/ski-wax/glide-wax/solid/hs7-violet-2c-8c-180g--HS07-18-V')).toBe('HS07')
    expect(baseCode('https://swixsport.com/eu/ski-wax/glide-wax/liquid/ps10-liquid-yellow-80ml--PS10L-80-V')).toBe('PS10L')
    expect(baseCode('https://swixsport.com/eu/ski-wax/kick-wax/v40-blue-extra-hardwax-7c-to-1c-43g--V0040-V')).toBe('V0040')
    expect(baseCode('https://swixsport.com/eu/category/ski-wax')).toBeNull()
    const xml = [
      'https://swixsport.com/eu/ski-wax/glide-wax/solid/hs7-violet-2c-8c-180g--HS07-18-V',
      'https://swixsport.com/eu/ski-wax/glide-wax/solid/hs7-violet-2c-8c-60g--HS07-6-V',
      'https://swixsport.com/eu/ski-wax/klister/kx30-blue-ice-klister-12c-to-0c-55g--KX30-V',
      'https://swixsport.com/eu/ski-wax/cleaners/glide-wax-cleaner--I0084-V',
      'https://swixsport.com/eu/category/ski-wax/klister',
    ]
      .map((u) => `<url><loc>${u}</loc></url>`)
      .join('\n')
    const codes = waxCodesFromSitemap(xml)
    expect([...codes.keys()]).toEqual(['HS07', 'KX30'])
    expect(codes.get('HS07')).toHaveLength(2)
  })
})

describe('checking a product', () => {
  it('collects every quote with where it must be found', () => {
    expect(quotesOf(HS7)).toEqual([{ where: 'name', quote: 'HS7 Violet -2°C/-8°C' }])
    expect(quotesOf(PS10L)).toEqual([{ where: 'specs', quote: 'Temperature Low (°C): 0, Temperature High (°C): 10' }])
    // V40's new and transformed ranges share one sentence: listed once.
    expect(quotesOf(V40)).toHaveLength(1)
    expect(quotesOf(KX30).map((q) => q.where)).toEqual(['description', 'description', 'description'])
  })

  it('an unchanged page gives no findings', () => {
    expect(checkProduct(V40, ok(v40Facts), baselineOf(V40, v40Facts))).toEqual([])
  })

  it('a reworded description loses the quote and counts as changed', () => {
    const facts = { ...v40Facts, description: 'Blue Extra for new snow around -4 °C.' }
    const findings = checkProduct(V40, ok(facts), baselineOf(V40, v40Facts))
    expect(findings.map((f) => f.type)).toEqual(['quoteMissing', 'descriptionChanged'])
    expect(findings.every(isChange)).toBe(true)
  })

  it('name and spec table changes are reported with before and after', () => {
    const facts = { ...v40Facts, name: 'V40 Blue Extra 45g', temperatures: { ...v40Facts.temperatures, 'Temperature Low New Snow (°C)': '-8' } }
    const findings = checkProduct(V40, ok(facts), baselineOf(V40, v40Facts))
    expect(findings).toContainEqual(expect.objectContaining({ type: 'nameChanged', before: 'V40 Blue Extra Hardwax -7°C to -1°C, 43g', after: 'V40 Blue Extra 45g' }))
    expect(findings).toContainEqual(expect.objectContaining({ type: 'temperaturesChanged' }))
    // ...and the new spec value now disagrees with the data, listed but not counted as a change.
    const disagree = findings.find((f) => f.type === 'specDisagrees')!
    expect(disagree).toMatchObject({ field: 'Temperature Low New Snow (°C)', page: '-8', data: -7 })
    expect(isChange(disagree)).toBe(false)
  })

  it('a spec-table quote must match the table; a name quote the page title', () => {
    const ps10l: PageFacts = { name: 'PS10 Liquid Yellow, 80ml', description: 'Warm, fine-grained snow.', temperatures: { 'Temperature Low (°C)': '0', 'Temperature High (°C)': '10' } }
    expect(checkProduct(PS10L, ok(ps10l), baselineOf(PS10L, ps10l))).toEqual([])
    const moved = { ...ps10l, temperatures: { 'Temperature Low (°C)': '10' } }
    expect(checkProduct(PS10L, ok(moved), baselineOf(PS10L, ps10l)).map((f) => f.type)).toEqual(['quoteMissing', 'temperaturesChanged', 'specDisagrees'])
    const hs7: PageFacts = { name: 'HS7 Violet -3°C/-8°C, 180g', description: '', temperatures: {} }
    expect(checkProduct(HS7, ok(hs7), baselineOf(HS7, hs7))).toEqual([expect.objectContaining({ type: 'quoteMissing', where: 'name' })])
  })

  it('a missing page, an unreachable one, and one not in the baseline', () => {
    expect(checkProduct(V40, { kind: 'gone', status: 404 }, undefined)).toEqual([{ type: 'gone', id: 'V40', url: V40.source.url, status: 404 }])
    const down = checkProduct(V40, { kind: 'unreachable', detail: 'timeout' }, undefined)
    expect(down[0]!.type).toBe('unreachable')
    expect(isChange(down[0]!)).toBe(false)
    expect(checkProduct(V40, ok(v40Facts), undefined)).toEqual([{ type: 'notInBaseline', id: 'V40', url: V40.source.url }])
  })
})

describe('codes, baseline and report', () => {
  const baseline: Baseline = { checkedAt: '2026-12-14', products: { V40: baselineOf(V40, v40Facts) }, codes: ['HS07', 'KX30', 'V0040'] }

  it('reports new and vanished wax codes against the baseline, none without one', () => {
    const now = new Map([
      ['HS07', ['u1']],
      ['KX30', ['u2']],
      ['KX99', ['https://swixsport.com/eu/ski-wax/klister/kx99--KX99-V']],
    ])
    expect(checkCodes(now, baseline)).toEqual([
      { type: 'newCode', code: 'KX99', urls: ['https://swixsport.com/eu/ski-wax/klister/kx99--KX99-V'] },
      { type: 'codeGone', code: 'V0040' },
    ])
    expect(checkCodes(now, undefined)).toEqual([])
  })

  it('the next baseline takes this run’s pages and keeps old entries for pages it couldn’t read', () => {
    const next = nextBaseline('2027-01-01', [V40, HS7], new Map([['V40', { kind: 'unreachable', detail: 'x' }], ['HS7', ok({ name: 'HS7 Violet -2°C/-8°C, 180g', description: 'd', temperatures: { b: '1', a: '2' } })]]), new Map([['HS07', []]]), baseline)
    expect(next.products.V40).toEqual(baseline.products.V40)
    expect(Object.keys(next.products.HS7!.temperatures)).toEqual(['a', 'b'])
    expect(next.codes).toEqual(['HS07'])
    expect(next.checkedAt).toBe('2027-01-01')
  })

  it('renders a quiet report when nothing changed and a full one otherwise', () => {
    expect(renderReport('2027-01-01', 56, [])).toContain('All 56 product pages match the data file and the last check. Nothing to do.')
    const report = renderReport('2027-01-01', 56, [
      { type: 'gone', id: 'V40', url: 'https://swixsport.com/v40', status: 404 },
      { type: 'quoteMissing', id: 'HS7', url: 'https://swixsport.com/hs7', where: 'name', quote: 'HS7 Violet -2°C/-8°C' },
      { type: 'nameChanged', id: 'HS7', url: 'https://swixsport.com/hs7', before: 'a', after: 'b' },
      { type: 'newCode', code: 'KX99', urls: ['https://swixsport.com/kx99'] },
      { type: 'unreachable', id: 'KX30', url: 'https://swixsport.com/kx30', detail: 'timeout' },
      { type: 'specDisagrees', id: 'V30', url: 'https://swixsport.com/v30', field: 'Temperature Low (°C)', page: '10', data: -10 },
    ])
    expect(report).toContain('4 changes on swixsport.com across 56 product pages')
    expect(report).toContain('## Needs a data fix')
    expect(report).toContain('- [V40](https://swixsport.com/v40): page answers 404.')
    expect(report).toContain('quote no longer in the name: “HS7 Violet -2°C/-8°C”')
    expect(report).toContain('name “a” → “b”')
    expect(report).toContain('- New: **KX99** <https://swixsport.com/kx99>')
    expect(report).toContain('## Not reachable this time')
    expect(report).toMatch(/<details>[^]*V30[^]*Temperature Low \(°C\) is 10 on the page, -10 in the data[^]*<\/details>/)
  })

  it('the first run says there is no baseline yet instead of listing every product', () => {
    const report = renderReport('2026-12-14', 2, [{ type: 'notInBaseline', id: 'V40', url: 'u' }], false)
    expect(report).toContain('First run: no baseline yet')
    expect(report).not.toContain('Changed since the last check')
  })
})

describe('the committed baseline', () => {
  const baseline = JSON.parse(readFileSync('data/wax-check-baseline.json', 'utf8')) as Baseline

  it('covers every product in the data file, at its current source page', () => {
    for (const p of library.products) expect(baseline.products[p.id]?.url, p.id).toBe(p.source.url)
  })

  it('stores no Swix description text, only hashes', () => {
    for (const entry of Object.values(baseline.products)) {
      expect(entry.descriptionSha256).toMatch(/^[0-9a-f]{64}$/)
      expect(Object.keys(entry).sort()).toEqual(['descriptionSha256', 'name', 'temperatures', 'url'])
    }
  })

  it('every spec-table quote in the data file can be checked (Temperature key: value pairs)', () => {
    for (const p of library.products)
      for (const q of quotesOf(p).filter((q) => q.where === 'specs')) expect(q.quote, p.id).toMatch(/^Temperature [^:]+\(°C\): -?\d+(, Temperature [^:]+\(°C\): -?\d+)*$/)
  })
})
