import { describe, expect, it } from 'vitest'
import shipped from '../../data/swix-products.json'
import { validateWaxLibrary } from './validate'

const source = { url: 'https://swixsport.com/eu/ski-wax/kick-wax/example', checkedAt: '2026-12-14' }
const q = 'quoted Swix sentence'

const lines = [
  { id: 'V', name: 'V hard wax', mode: 'grip', form: 'solid', core: true },
  { id: 'KX', name: 'KX klister', mode: 'grip', form: 'tube', core: true },
  { id: 'K', name: 'K klister', mode: 'grip', form: 'tube', core: false },
  { id: 'PS-solid', name: 'PS solid', mode: 'glide', form: 'solid', core: true },
]

const hardWax = {
  id: 'V40',
  code: 'V40',
  name: 'V40 Blue Extra',
  waxLine: 'V',
  kind: 'hardWax',
  waxColour: 'blue extra',
  ranges: { basis: 'bySnow', new: { min: -7, max: -1, quote: q }, transformed: { min: -10, max: -3, quote: q } },
  source,
}
const klister = {
  id: 'KX30',
  code: 'KX30',
  name: 'KX30 Blue Ice Klister',
  waxLine: 'KX',
  kind: 'klister',
  waxColour: 'blue',
  ranges: { basis: 'single', all: { min: -12, max: 0, quote: q } },
  klisterSnow: { basis: 'description', tags: [{ snowClass: 'icy', quote: q }] },
  source,
}
const baseKlister = {
  id: 'KX20',
  code: 'KX20',
  name: 'KX20 Green Base Klister',
  waxLine: 'KX',
  kind: 'baseKlister',
  waxColour: 'green',
  ranges: { basis: 'none' },
  source,
}
const glide = {
  id: 'PS7',
  code: 'PS7',
  name: 'PS7 Violet',
  waxLine: 'PS-solid',
  kind: 'glide',
  waxColour: 'violet',
  ranges: { basis: 'single', all: { min: -8, max: -2, quote: q } },
  source,
}

const lib = (products: unknown[]) => ({ schemaVersion: 1, updatedAt: '2026-12-14', waxLines: lines, products })
const expectInvalid = (products: unknown[], message: RegExp) =>
  expect(() => validateWaxLibrary(lib(products))).toThrow(message)

describe('shipped wax data', () => {
  it('passes the schema', () => {
    expect(() => validateWaxLibrary(shipped)).not.toThrow()
  })
})

describe('wax data schema', () => {
  it('accepts one valid product of every kind', () => {
    expect(validateWaxLibrary(lib([hardWax, klister, baseKlister, glide])).products).toHaveLength(4)
  })

  it('accepts an inclusive point range (V50 "0 °C")', () => {
    const v50 = { ...hardWax, id: 'V50', ranges: { ...hardWax.ranges, new: { min: 0, max: 0, quote: q } } }
    expect(() => validateWaxLibrary(lib([v50]))).not.toThrow()
  })

  it('accepts a product without a colour word and with Norwegian quotes', () => {
    const { waxColour: _, ...noColour } = glide
    expect(() => validateWaxLibrary(lib([{ ...noColour, quoteLang: 'no' }]))).not.toThrow()
  })

  it('rejects a quote language other than Norwegian', () => {
    expectInvalid([{ ...glide, quoteLang: 'de' }], /quoteLang/)
  })

  it('accepts a range quoted from the product name, and one from the spec table with a note', () => {
    const fromName = { ...glide, ranges: { basis: 'single', all: { min: -8, max: -2, quote: 'PS7 Violet -2°C/-8°C', quoteFrom: 'name' } } }
    const fromSpecs = {
      ...glide,
      id: 'PS10L',
      ranges: { basis: 'single', all: { min: 0, max: 10, quote: 'Temperature Low (°C): 0, Temperature High (°C): 10', quoteFrom: 'specs' } },
      note: 'Description and name give no range.',
    }
    expect(() => validateWaxLibrary(lib([fromName, fromSpecs]))).not.toThrow()
  })

  it('accepts a klister whose text names no snow type', () => {
    expect(() => validateWaxLibrary(lib([{ ...klister, klisterSnow: { basis: 'temperatureOnly' } }]))).not.toThrow()
  })

  it.each([
    ['min above max', { ...glide, ranges: { basis: 'single', all: { min: 2, max: -2, quote: q } } }, /min must be <= max/],
    ['hard wax with a single range', { ...hardWax, ranges: glide.ranges }, /separate ranges for new and transformed/],
    ['glide with ranges by snow', { ...glide, ranges: hardWax.ranges }, /only hard waxes/],
    ['klister without klisterSnow', { ...klister, klisterSnow: undefined }, /needs klisterSnow/],
    ['klisterSnow on a hard wax', { ...hardWax, klisterSnow: klister.klisterSnow }, /only klisters/],
    [
      'duplicate klister tag',
      { ...klister, klisterSnow: { basis: 'description', tags: [{ snowClass: 'icy', quote: q }, { snowClass: 'icy', quote: q }] } },
      /duplicate klister snow class/,
    ],
    [
      'quoteFrom without a quote',
      { ...glide, ranges: { basis: 'single', all: { min: -8, max: -2, quoteFrom: 'name' } }, unverified: true, waxLine: 'K' },
      /quoteFrom needs a quote/,
    ],
    [
      'range from the spec table without a note',
      { ...glide, ranges: { basis: 'single', all: { min: -8, max: -2, quote: q, quoteFrom: 'specs' } } },
      /spec table needs a note/,
    ],
    ['unknown quoteFrom', { ...glide, ranges: { basis: 'single', all: { min: -8, max: -2, quote: q, quoteFrom: 'packaging' } } }, /quoteFrom/],
    ['range without quote', { ...glide, ranges: { basis: 'single', all: { min: -8, max: -2 } } }, /needs its Swix quote/],
    ['source outside swixsport.com', { ...glide, source: { ...source, url: 'https://example.com/ps7' } }, /source/],
    ['source over http', { ...glide, source: { ...source, url: 'http://swixsport.com/eu/x' } }, /source/],
    ['bad checkedAt date', { ...glide, source: { ...source, checkedAt: '14.12.2026' } }, /checkedAt/],
    ['unknown wax line', { ...glide, waxLine: 'TS-solid' }, /unknown wax line/],
    ['glide in a grip line', { ...glide, waxLine: 'V' }, /doesn't fit grip line/],
    ['unverified product in a core line', { ...glide, unverified: true }, /core line PS-solid and must not be unverified/],
    ['unknown field', { ...glide, colour: 'violet' }, /Unrecognized key/],
  ])('rejects %s', (_, product, message) => {
    expectInvalid([product], message)
  })

  it('rejects duplicate product ids', () => {
    expectInvalid([glide, glide], /duplicate product id PS7/)
  })

  it('allows an unverified product without quotes in a non-core line', () => {
    const k21s = {
      ...klister,
      id: 'K21S',
      waxLine: 'K',
      ranges: { basis: 'single', all: { min: -5, max: 3 } },
      klisterSnow: { basis: 'temperatureOnly' },
      unverified: true,
    }
    expect(() => validateWaxLibrary(lib([k21s]))).not.toThrow()
  })

  it('lists every problem in one error', () => {
    const bad = { ...glide, waxLine: 'TS-solid', source: { ...source, checkedAt: 'x' } }
    expect(() => validateWaxLibrary(lib([bad]))).toThrow(/checkedAt[\s\S]*\n- /)
  })
})
