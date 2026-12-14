import { describe, expect, it } from 'vitest'
import type { SnowClass } from '../data/schema'
import { library } from '../data/library'
import type { WeatherHour } from '../weather/parse'
import { makeBox, matchGlide, matchGrip } from './match'
import { recommend } from './recommend'

const ids = (list: { product: { id: string } }[]) => list.map((o) => o.product.id).sort()
const all = makeBox([], library)
const box = (...owned: string[]) => makeBox(owned, library)

/**
 * Spec §8 boundary table, whole library (empty box). Grip ids per snow class;
 * reviewed by hand against data/swix-products.json.
 */
const TABLE: Record<number, { glide: string; new: string; transformed: string; wet: string; icy: string }> = {
  [-20]: { glide: 'PS-Polar', new: 'V05', transformed: 'V05 VP30', wet: '', icy: '' },
  [-10]: {
    glide: 'HS5 HS6 HS6L PS5 PS6 PS6L',
    new: 'V20 V30 VP30 VP40',
    transformed: 'V20 V30 V40 VP40',
    wet: '',
    icy: 'KX30',
  },
  [-3]: {
    glide: 'HS7 HS7L HS8 HS8L PS7 PS7L PS8 PS8L',
    new: 'V30 V40 V45 VP45 VP50',
    transformed: 'V40 V45 V50 VP45 VP50 VP55 VP60 VP65',
    wet: 'K21S K22 K65C KN33 KN44 KX35 KX35N KX40S KX45N KX55',
    icy: 'K22 K65C KN33 KN44 KX30 KX35 KX35N KX45N KX55',
  },
  [-1]: {
    glide: 'HS8 HS8L PS8 PS8L',
    new: 'V40 V45 VP45 VP50 VP55 VP60',
    transformed: 'V50 V55 V60 VP50 VP55 VP60 VP65 VP70',
    wet: 'K21S K22 K65C KN33 KN44 KX35 KX35N KX40S KX45N KX55',
    icy: 'K22 K65C KN33 KN44 KX30 KX35 KX35N KX45N KX55',
  },
  0: {
    glide: 'HS10 HS8 HS8L PS10 PS10L PS8 PS8L',
    new: 'V45 V50 V55 V60 VP50 VP55 VP60 VP65 VP70',
    transformed: 'V55 V60 VP55 VP60 VP65 VP70',
    wet: 'K21S K22 K65C K70C KC60 KN33 KN44 KX35 KX35N KX40S KX45N KX55',
    icy: 'K22 K65C KC60 KN33 KN44 KX30 KX35 KX35N KX45N KX55',
  },
  1: {
    glide: 'HS10 HS8 HS8L PS10 PS10L PS8 PS8L',
    new: 'V55 V60 VP55 VP60 VP65 VP70',
    transformed: 'V60 VP60 VP70',
    wet: 'K21S K22 K65C K70C KC60 KN33 KN44 KX35 KX40S KX45N KX55 KX65',
    icy: 'K22 K65C KC60 KN33 KN44 KX35 KX45N KX55',
  },
  3: {
    glide: 'HS10 HS10L HS8 HS8L PS10 PS10L PS8 PS8L',
    new: 'V60 VP70',
    transformed: '',
    wet: 'K21S K22 K65C K70C KC60 KN44 KX55 KX65 KX75',
    icy: 'K22 K65C KC60 KN44 KX55',
  },
}
const CLASSES: SnowClass[] = ['new', 'transformed', 'wet', 'icy']
const split = (s: string) => (s ? s.split(' ').sort() : [])

describe('boundary table (spec §8)', () => {
  it.each(Object.keys(TABLE).map(Number))('glide at %s °C', (t) => {
    expect(ids(matchGlide(library, t, all).options)).toEqual(split(TABLE[t]!.glide))
  })

  it.each(Object.keys(TABLE).flatMap((t) => CLASSES.map((c) => [Number(t), c] as const)))('grip at %s °C on %s snow', (t, c) => {
    expect(ids(matchGrip(library, c, t, all).options)).toEqual(split(TABLE[t]![c]))
  })

  it('−1.0 vs −0.9 °C: edges are inclusive and the binder rule stops at −1', () => {
    const at = (t: number) => matchGrip(library, 'transformed', t, all)
    expect(ids(at(-1).options)).toContain('V50') // V50 transformed −3…−1
    expect(ids(at(-0.9).options)).not.toContain('V50')
    expect(at(-1).binder?.rule).toBe('transformedCold')
    expect(at(-0.9).binder).toBeNull()
  })

  it.each([
    [-0.5, true],
    [0.5, true],
    [-0.6, false],
    [0.6, false],
  ])('V50 "0 °C" on new snow at %s °C → %s, marked as the ±0.5 °C tolerance', (t, fits) => {
    const v50 = matchGrip(library, 'new', t, all).options.find((o) => o.product.id === 'V50')
    expect(Boolean(v50)).toBe(fits)
    if (v50) expect(v50.viaPointTolerance).toBe(true)
  })

  it('a value inside a normal range is not marked as tolerance', () => {
    expect(matchGrip(library, 'new', 0, all).options.every((o) => !o.viaPointTolerance)).toBe(true)
  })
})

describe('what takes part', () => {
  it('hard waxes only for new and transformed snow, klisters only for wet and icy', () => {
    for (const c of CLASSES) {
      const kinds = new Set(matchGrip(library, c, -3, all).options.map((o) => o.product.kind))
      expect([...kinds]).toEqual([c === 'new' || c === 'transformed' ? 'hardWax' : 'klister'])
    }
  })

  it('binders, base klisters and glide waxes never appear as grip options', () => {
    for (const c of CLASSES) for (const t of [-15, -3, 0, 3]) {
      expect(matchGrip(library, c, t, all).options.every((o) => o.product.kind === 'hardWax' || o.product.kind === 'klister')).toBe(true)
    }
  })

  it('klister tags: KX30 (icy) only on icy, KX40S (wet) only on wet, KX55 (no snow type) on both', () => {
    const at = (c: SnowClass) => ids(matchGrip(library, c, -2, all).options)
    expect(at('icy')).toContain('KX30')
    expect(at('wet')).not.toContain('KX30')
    expect(at('wet')).toContain('KX40S')
    expect(at('icy')).not.toContain('KX40S')
    expect(at('wet')).toContain('KX55')
    expect(at('icy')).toContain('KX55')
  })

  it('glide shows PS and HS, solid and liquid, as equal options', () => {
    expect(ids(matchGlide(library, -5, all).options)).toEqual(['HS6L', 'HS7', 'HS7L', 'PS7', 'PS7L']) // HS6L −12…−4
  })
})

describe('if it slips / if it ices', () => {
  it('names the next warmer and the next colder owned product of the same kind', () => {
    const g = matchGrip(library, 'new', -5, box('V20', 'V30', 'V40', 'V45', 'VP30'))
    expect(ids(g.options)).toEqual(['V30', 'V40']) // V30 −10…−2, V40 −7…−1
    expect(ids(g.ifSlips)).toEqual(['V45']) // midpoint −1.5
    expect(ids(g.ifIces)).toEqual(['V20']) // midpoint −11.5, nearer than VP30's
  })

  it('shows every product tied on the nearest midpoint', () => {
    expect(ids(matchGrip(library, 'new', 1, all).ifIces)).toEqual(['V45', 'VP50'])
  })

  it('is empty when nothing warmer or colder is owned, or nothing fits', () => {
    const g = matchGrip(library, 'new', -5, box('V30'))
    expect(g.ifSlips).toEqual([])
    expect(g.ifIces).toEqual([])
    expect(matchGrip(library, 'new', 5, box('V30', 'V60')).ifSlips).toEqual([])
  })

  it('stays within the snow class: an icy match never slips to a wet-only klister', () => {
    const g = matchGrip(library, 'icy', -5, box('KX30', 'KX40S', 'KX75'))
    expect(ids(g.options)).toEqual(['KX30'])
    expect(g.ifSlips).toEqual([])
  })
})

describe('binder rule (spec §4.3)', () => {
  it.each([
    ['wet', 2, 'baseKlister', 'always'],
    ['icy', -8, 'baseKlister', 'always'],
    ['transformed', -1, 'transformedCold', 'recommended'],
    ['transformed', -12, 'transformedCold', 'recommended'],
    ['new', -8, 'newSnow', 'optional'],
  ] as const)('%s snow at %s °C → %s (%s)', (c, t, rule, level) => {
    expect(matchGrip(library, c, t, all).binder).toMatchObject({ rule, level })
  })

  it('lists the rule products, with KX30 as alternative for base klister', () => {
    const b = matchGrip(library, 'wet', 2, all).binder!
    expect(ids(b.options)).toEqual(['KB20-150C', 'KB20C', 'KX20'])
    expect(ids(b.alternatives)).toEqual(['KX30'])
    expect(ids(matchGrip(library, 'transformed', -5, all).binder!.options)).toEqual(['VG35', 'VGS35C'])
    expect(ids(matchGrip(library, 'new', -5, all).binder!.options)).toEqual(['VG30'])
  })

  it('every rule product has a useQuote to quote', () => {
    for (const [c, t] of [['wet', 2], ['transformed', -5], ['new', -5]] as const) {
      const b = matchGrip(library, c, t, all).binder!
      for (const o of [...b.options, ...b.alternatives]) expect(o.product.useQuote, o.product.id).toBeDefined()
    }
  })

  it('shows only owned binders, or the rule products marked not in the box when none is owned', () => {
    const owned = matchGrip(library, 'wet', 2, box('KX65', 'KB20C')).binder!
    expect(owned.options.map((o) => [o.product.id, o.inBox])).toEqual([['KB20C', true]])
    expect(owned.alternatives).toEqual([])
    const none = matchGrip(library, 'wet', 2, box('KX65')).binder!
    expect(none.options.every((o) => !o.inBox)).toBe(true)
    expect(ids(none.options)).toEqual(['KB20-150C', 'KB20C', 'KX20'])
    expect(ids(matchGrip(library, 'wet', 2, box('KX65', 'KX30')).binder!.alternatives)).toEqual(['KX30'])
  })
})

describe('wax box (spec §4.4)', () => {
  it('matches only owned products', () => {
    const g = matchGrip(library, 'new', -5, box('V30', 'VP30')) // VP30 new −16…−8 doesn't fit
    expect(ids(g.options)).toEqual(['V30'])
    expect(g.options[0]!.inBox).toBe(true)
  })

  it('an empty box (or only unknown ids) matches the whole library, marked not in the box', () => {
    for (const b of [box(), box('NOPE')]) {
      expect(b.empty).toBe(true)
      const g = matchGlide(library, -5, b)
      expect(g.options.length).toBe(5)
      expect(g.options.every((o) => !o.inBox)).toBe(true)
    }
  })

  it('nothing owned fits: nearest owned product with its distance, and what would fit elsewhere', () => {
    const g = matchGrip(library, 'new', -15, box('V30', 'V40'))
    expect(g.options).toEqual([])
    expect(g.noFit?.nearest.map((n) => [n.product.id, n.distanceC, n.rangeIs, n.inBox])).toEqual([['V30', 5, 'warmer', true]])
    expect(ids(g.noFit!.elsewhere)).toEqual(['V05', 'V20', 'VP30'])
    expect(g.noFit!.elsewhere.every((o) => !o.inBox)).toBe(true)
  })

  it('nearest of a point range counts from the ±0.5 °C edge', () => {
    const g = matchGrip(library, 'new', 2, box('V50'))
    expect(g.noFit?.nearest[0]).toMatchObject({ distanceC: 1.5, rangeIs: 'colder' })
  })

  it('a box with none of the kind has no nearest, only what fits elsewhere', () => {
    const g = matchGrip(library, 'wet', 2, box('V30'))
    expect(g.noFit?.nearest).toEqual([])
    expect(g.noFit?.elsewhere.length).toBeGreaterThan(0)
  })

  it('empty box and nothing in the library fits: nearest library product', () => {
    const g = matchGrip(library, 'wet', -20, all)
    expect(g.options).toEqual([])
    expect(g.noFit?.nearest.map((n) => [n.product.id, n.distanceC, n.inBox])).toEqual([['KX35N', 12, false]])
    expect(g.noFit?.elsewhere).toEqual([])
  })
})

describe('recommend and overrides (spec §4.5)', () => {
  const HOUR = 3_600_000
  const SKI = Date.parse('2026-12-20T10:00:00Z')
  // 21 days at −5 °C, 10 cm of snow 20 h before ski time → new snow, −5 °C.
  const hours: WeatherHour[] = Array.from({ length: 21 * 24 + 1 }, (_, i) => {
    const time = SKI - (21 * 24 - i) * HOUR
    const b = (SKI - time) / HOUR
    return {
      time,
      temperatureC: -5,
      relativeHumidityPct: 70,
      dewPointC: -9,
      precipitationMm: 0,
      rainMm: 0,
      snowfallCm: b >= 20 && b < 25 ? 2 : 0,
      snowDepthM: 0.4,
      cloudCoverPct: 50,
      shortwaveRadiationWm2: 0,
    }
  })
  const base = { hours, skiTime: SKI, now: SKI, technique: 'classic' as const, waxBox: [], library }

  it('no overrides: matches the classifier at the ski-time temperature', () => {
    const r = recommend(base)
    expect(r).toMatchObject({ snowClass: 'new', temperatureC: -5, adjusted: false, snowClassChosenByUser: false, mayBeWet: false, waxBoxEmpty: true })
    expect(ids(r.grip!.options)).toEqual(ids(matchGrip(library, 'new', -5, all).options))
  })

  it('a temperature override re-matches only; the class stays', () => {
    const r = recommend({ ...base, overrides: { temperatureC: -12 } })
    expect(r).toMatchObject({ snowClass: 'new', temperatureC: -12, temperatureSetByUser: true, adjusted: true })
    expect(ids(r.glide.options)).toEqual(ids(matchGlide(library, -12, all).options))
    expect(r.classification.evidence.skiTimeAirC).toBe(-5)
  })

  it.each([
    [{ temperatureC: 0 }, true],
    [{ temperatureC: -0.1 }, false],
    [{ temperatureC: 1, snowClass: 'wet' as const }, false],
  ])('override %o → "may be wet" hint: %s', (overrides, hint) => {
    expect(recommend({ ...base, overrides }).mayBeWet).toBe(hint)
  })

  it('a snow-class override replaces the classifier, which is still reported', () => {
    const r = recommend({ ...base, overrides: { snowClass: 'icy' } })
    expect(r).toMatchObject({ snowClass: 'icy', snowClassChosenByUser: true, adjusted: true })
    expect(r.classification.snowClass).toBe('new')
    expect(r.grip!.kind).toBe('klister')
  })

  it('skate gets glide only', () => {
    const r = recommend({ ...base, technique: 'skate' })
    expect(r.grip).toBeNull()
    expect(r.glide.options.length).toBeGreaterThan(0)
  })

  it('a wax box filters both glide and grip', () => {
    const r = recommend({ ...base, waxBox: ['PS7', 'V40'] })
    expect(r.waxBoxEmpty).toBe(false)
    expect(ids(r.glide.options)).toEqual(['PS7'])
    expect(ids(r.grip!.options)).toEqual(['V40'])
  })
})
