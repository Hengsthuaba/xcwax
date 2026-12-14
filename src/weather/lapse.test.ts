import { describe, expect, it } from 'vitest'
import { FIXTURES } from './fixtures'
import { shiftToElevation } from './lapse'
import { parseForecast } from './parse'

const series = parseForecast(FIXTURES.seefeld!.response) // 1200 m

describe('shiftToElevation', () => {
  it('cools by 6.5 °C per 1000 m going up and warms going down', () => {
    const t = series.hours[0]!.temperatureC!
    expect(shiftToElevation(series, 2200).hours[0]!.temperatureC).toBeCloseTo(t - 6.5, 5)
    expect(shiftToElevation(series, 1000).hours[0]!.temperatureC).toBeCloseTo(t + 1.3, 5)
  })

  it('shifts dew point by the same amount and keeps everything else', () => {
    const h = series.hours[10]!
    const shifted = shiftToElevation(series, 1400).hours[10]!
    expect(shifted.dewPointC).toBeCloseTo(h.dewPointC! - 1.3, 5)
    expect({ ...shifted, temperatureC: 0, dewPointC: 0 }).toEqual({ ...h, temperatureC: 0, dewPointC: 0 })
  })

  it('records the new elevation and leaves the input untouched', () => {
    const before = structuredClone(series)
    expect(shiftToElevation(series, 1500).elevation).toBe(1500)
    expect(series).toEqual(before)
  })

  it('rounds to 0.1 °C and keeps nulls', () => {
    const withNull = { ...series, hours: [{ ...series.hours[0]!, temperatureC: -1, dewPointC: null }] }
    const shifted = shiftToElevation(withNull, 1210).hours[0]! // -0.065 °C
    expect(shifted.temperatureC).toBe(-1.1)
    expect(shifted.dewPointC).toBeNull()
  })

  it('returns the same series at the same elevation', () => {
    expect(shiftToElevation(series, 1200)).toBe(series)
  })
})
