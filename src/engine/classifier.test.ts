import { describe, expect, it } from 'vitest'
import { library } from '../data/library'
import { FIXTURES } from '../weather/fixtures'
import { parseForecast, type WeatherHour } from '../weather/parse'
import { classify, ClassifierInputError, HUMID_FLAG_QUOTE } from './classifier'

const HOUR = 3_600_000
/** Ski time: 2026-12-20 10:00 UTC; the series runs 21 days before it and 2 days after. */
const SKI = Date.parse('2026-12-20T10:00:00Z')
const START = SKI - 21 * 24 * HOUR

/** A cold, dry, snowy-ground default hour. */
const calm = (time: number): WeatherHour => ({
  time,
  temperatureC: -6,
  relativeHumidityPct: 70,
  dewPointC: -10,
  precipitationMm: 0,
  rainMm: 0,
  snowfallCm: 0,
  snowDepthM: 0.4,
  cloudCoverPct: 50,
  shortwaveRadiationWm2: 0,
})

/** Builds a series; `edit(h, hoursBeforeSki)` changes single hours (negative = after ski time). */
function series(edit: (h: WeatherHour, before: number) => Partial<WeatherHour> | void = () => {}): WeatherHour[] {
  const hours: WeatherHour[] = []
  for (let time = START; time <= SKI + 48 * HOUR; time += HOUR) {
    const h = calm(time)
    hours.push({ ...h, ...edit(h, (SKI - time) / HOUR) })
  }
  return hours
}

/** True for hours in [from, to] hours before ski time (from > to). */
const between = (before: number, from: number, to: number) => before <= from && before >= to

const run = (hours: WeatherHour[], now = SKI) => classify({ hours, skiTime: SKI, now })

describe('spec §8 scenarios', () => {
  it('rain, then freeze, then 2 cm → icy, with falling snow', () => {
    const c = run(
      series((_, b) => {
        if (between(b, 40, 37)) return { temperatureC: 1.5, rainMm: 2 } // rain
        if (between(b, 36, 20)) return { temperatureC: -5 } // hard freeze
        if (between(b, 1, 0)) return { snowfallCm: 1 } // 2 cm on top: not significant
      }),
    )
    expect(c.snowClass).toBe('icy')
    expect(c.rule).toBe('thawRefrozen')
    expect(c.flags).toContain('fallingSnow')
    expect(c.evidence.thaw).toMatchObject({ cause: 'warmAir' })
    expect(c.evidence.refreeze?.start).toBe(SKI - 36 * HOUR)
  })

  it('8 cm forecast overnight → new snow, marked as resting on forecast snowfall', () => {
    const now = SKI - 14 * HOUR // 20:00 the evening before
    const c = run(
      series((_, b) => {
        if (between(b, 10, 3)) return { snowfallCm: 1 } // 8 cm overnight, all forecast
      }),
      now,
    )
    expect(c.snowClass).toBe('new')
    expect(c.rule).toBe('recentSnowfall')
    expect(c.evidence.cover).toEqual({ end: SKI - 3 * HOUR, totalCm: 8 })
    expect(c.withoutForecastSnow).toEqual({ snowClass: 'transformed', rule: 'otherwise' })
  })

  it('the same 8 cm already fallen → new snow, not forecast-dependent', () => {
    const c = run(series((_, b) => (between(b, 10, 3) ? { snowfallCm: 1 } : undefined)))
    expect(c.snowClass).toBe('new')
    expect(c.withoutForecastSnow).toBeNull()
  })

  it('no snow in 21 days → transformed, with the explanation line', () => {
    const c = run(series())
    expect(c).toMatchObject({ snowClass: 'transformed', rule: 'otherwise', noSignificantSnowfall: true, flags: [] })
  })

  it('machine-made snow (model sees 2 cm) → little natural snow flag', () => {
    const c = run(series(() => ({ snowDepthM: 0.02 })))
    expect(c.flags).toEqual(['littleNaturalSnow'])
    expect(c.evidence.snowDepthCm).toBe(2)
  })
})

describe('classifier steps', () => {
  it('air ≥ 0 °C at ski time → wet, before anything else', () => {
    const c = run(series((_, b) => (b === 0 ? { temperatureC: 0 } : b <= 5 ? { snowfallCm: 2 } : undefined)))
    expect(c).toMatchObject({ snowClass: 'wet', rule: 'airAtOrAboveZero' })
  })

  it('a thaw that never refroze stays wet however long ago (−1 °C ever since)', () => {
    const c = run(series((_, b) => (between(b, 400, 397) ? { temperatureC: 2 } : b < 397 ? { temperatureC: -1 } : undefined)))
    expect(c).toMatchObject({ snowClass: 'wet', rule: 'thawNotRefrozen' })
  })

  it('a thaw buried by a later significant snowfall does not count', () => {
    const c = run(
      series((_, b) => {
        if (between(b, 60, 50)) return { temperatureC: 3 }
        if (between(b, 30, 26)) return { snowfallCm: 2 } // 10 cm
      }),
    )
    expect(c).toMatchObject({ snowClass: 'new', rule: 'recentSnowfall' })
    expect(c.evidence.thaw).toBeNull()
  })

  it('the most recent thaw decides: refrozen, then thawed again → wet', () => {
    const c = run(
      series((_, b) => {
        if (between(b, 100, 95)) return { temperatureC: 2 }
        if (between(b, 90, 80)) return { temperatureC: -5 }
        if (between(b, 30, 27)) return { temperatureC: 1 }
        if (b < 27) return { temperatureC: -1.5 }
      }),
    )
    expect(c).toMatchObject({ snowClass: 'wet', rule: 'thawNotRefrozen' })
    expect(c.evidence.thaw?.start).toBe(SKI - 30 * HOUR)
  })

  it('only the history window counts: a thaw 22 days ago is ignored', () => {
    const hours = series()
    const early = calm(START - 24 * HOUR)
    const c = run([{ ...early, temperatureC: 5 }, { ...early, time: early.time + HOUR, temperatureC: 5 }, ...hours])
    expect(c.snowClass).toBe('transformed')
  })
})

describe('threshold edges (inclusive)', () => {
  const thawFor = (hours: number, air = 0.5) =>
    run(series((_, b) => (between(b, 50, 51 - hours) ? { temperatureC: air } : b < 51 - hours ? { temperatureC: -1 } : undefined)))

  it.each([
    ['3 h at +0.5 °C is a thaw', 3, 0.5, 'wet'],
    ['2 h at +0.5 °C is not', 2, 0.5, 'transformed'],
    ['3 h at +0.4 °C is not', 3, 0.4, 'transformed'],
  ])('%s', (_, hours, air, snowClass) => {
    expect(thawFor(hours, air).snowClass).toBe(snowClass)
  })

  it.each([
    ['1.0 mm rain in an hour is a thaw', 1, 'wet'],
    ['0.9 mm is not', 0.9, 'transformed'],
  ])('%s', (_, rainMm, snowClass) => {
    expect(run(series((_, b) => (b === 50 ? { rainMm } : b < 50 ? { temperatureC: -1 } : undefined))).snowClass).toBe(snowClass)
  })

  it.each([
    ['6 h at −2 °C refreezes', 6, -2, 'icy'],
    ['5 h at −2 °C does not', 5, -2, 'wet'],
    ['6 h at −1.9 °C does not', 6, -1.9, 'wet'],
  ])('%s', (_, hours, air, snowClass) => {
    const c = run(
      series((_, b) => {
        if (between(b, 50, 48)) return { temperatureC: 2 }
        if (between(b, 47, 48 - hours)) return { temperatureC: air }
        if (b < 48) return { temperatureC: -1 }
      }),
    )
    expect(c.snowClass).toBe(snowClass)
  })

  it.each([
    ['5.0 cm in 24 h is significant', 24, 5 / 24, 'new'],
    ['4.8 cm in 24 h is not', 24, 0.2, 'transformed'],
    ['5 cm spread over 25 h is not', 25, 0.2, 'transformed'],
  ])('%s', (_, hours, perHour, snowClass) => {
    expect(run(series((_, b) => (between(b, 30 + hours - 1, 30) ? { snowfallCm: perHour } : undefined))).snowClass).toBe(snowClass)
  })

  it.each([
    ['snowfall ending 72 h before ski time is new', 72, 'new'],
    ['73 h before is transformed', 73, 'transformed'],
  ])('%s', (_, ago, snowClass) => {
    expect(run(series((_, b) => (between(b, ago + 4, ago) ? { snowfallCm: 1 } : undefined))).snowClass).toBe(snowClass)
  })
})

describe('warning flags', () => {
  it.each([
    ['snowfall in the ski-time hour', 0, true],
    ['snowfall in the hour before', 1, true],
    ['snowfall two hours before', 2, false],
    ['snowfall the hour after', -1, false],
  ])('falling snow: %s → %s', (_, at, flagged) => {
    const c = run(series((_, b) => (b === at ? { snowfallCm: 0.1 } : undefined)))
    expect(c.flags.includes('fallingSnow')).toBe(flagged)
  })

  it.each([
    [80, -2, true],
    [80, 1, true],
    [79, -1, false],
    [90, -2.1, false],
    [90, 0.5, true], // wet snow, and still humid near 0 °C
    [90, 1.1, false],
  ])('humid air near 0 °C: %s %% at %s °C → %s', (rh, air, flagged) => {
    const c = run(series((_, b) => (b === 0 ? { relativeHumidityPct: rh, temperatureC: air } : undefined)))
    expect(c.flags.includes('humidNearZero')).toBe(flagged)
  })

  it('quotes a sentence from V40, which is in the wax library', () => {
    expect(library.products.some((p) => p.id === HUMID_FLAG_QUOTE.productId)).toBe(true)
  })

  it.each([
    [0.049, true],
    [0.05, false],
    [null, false],
  ])('little natural snow at %s m → %s', (depth, flagged) => {
    expect(run(series(() => ({ snowDepthM: depth }))).flags.includes('littleNaturalSnow')).toBe(flagged)
  })
})

describe('inputs', () => {
  it('rejects a ski time outside the series', () => {
    expect(() => classify({ hours: series(), skiTime: SKI + 30 * 60_000, now: SKI })).toThrow(ClassifierInputError)
  })

  it('rejects a missing ski-time temperature', () => {
    expect(() => run(series((_, b) => (b === 0 ? { temperatureC: null } : undefined)))).toThrow(/no air temperature/)
  })

  it('is pure: same input, same output, input untouched', () => {
    const hours = series((_, b) => (between(b, 10, 3) ? { snowfallCm: 1 } : undefined))
    const copy = structuredClone(hours)
    expect(run(hours, SKI - 14 * HOUR)).toEqual(run(hours, SKI - 14 * HOUR))
    expect(hours).toEqual(copy)
  })

  it.each(Object.keys(FIXTURES))('classifies every hour of the recorded %s forecast', (name) => {
    const { hours } = parseForecast(FIXTURES[name]!.response)
    const now = hours[21 * 24]!.time
    for (const h of hours.slice(24)) {
      const c = classify({ hours, skiTime: h.time, now })
      expect(['new', 'transformed', 'wet', 'icy']).toContain(c.snowClass)
    }
  })
})
