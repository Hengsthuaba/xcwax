import { describe, expect, it } from 'vitest'
import { FIXTURES } from './fixtures'
import { parseForecast, WeatherResponseError } from './parse'
import { FORECAST_DAYS, PAST_DAYS } from './request'

const seefeld = FIXTURES.seefeld!.response as { hourly: Record<string, unknown[]>; hourly_units: Record<string, string> }

/** A deep copy of the Seefeld response with one change applied. */
const variant = (change: (r: typeof seefeld) => void) => {
  const copy = structuredClone(seefeld)
  change(copy)
  return copy
}

describe('parseForecast on recorded responses', () => {
  it.each(Object.entries(FIXTURES))('%s parses to a full hourly series at the trail elevation', (_, fixture) => {
    const series = parseForecast(fixture.response)
    expect(series.hours).toHaveLength((PAST_DAYS + FORECAST_DAYS) * 24)
    expect(series.elevation).toBe(fixture.request.location.trailElevation)
    expect(series.timezone).toMatch(/^Europe\//)
    const first = series.hours[0]!
    expect(first.time % 3_600_000).toBe(0)
    expect(typeof first.temperatureC).toBe('number')
    expect(series.hours.at(-1)!.time - first.time).toBe((series.hours.length - 1) * 3_600_000)
  })

  it('maps every column to its hour', () => {
    const series = parseForecast(seefeld)
    const i = 100
    expect(series.hours[i]).toEqual({
      time: (seefeld.hourly.time![i] as number) * 1000,
      temperatureC: seefeld.hourly.temperature_2m![i],
      relativeHumidityPct: seefeld.hourly.relative_humidity_2m![i],
      dewPointC: seefeld.hourly.dew_point_2m![i],
      precipitationMm: seefeld.hourly.precipitation![i],
      rainMm: seefeld.hourly.rain![i],
      snowfallCm: seefeld.hourly.snowfall![i],
      snowDepthM: seefeld.hourly.snow_depth![i],
      cloudCoverPct: seefeld.hourly.cloud_cover![i],
      shortwaveRadiationWm2: seefeld.hourly.shortwave_radiation![i],
    })
  })

  it('keeps missing values as null', () => {
    const series = parseForecast(variant((r) => (r.hourly.snow_depth![5] = null)))
    expect(series.hours[5]!.snowDepthM).toBeNull()
  })
})

describe('parseForecast rejects', () => {
  it.each([
    ['an Open-Meteo error body', { error: true, reason: 'Latitude must be in range of -90 to 90°.' }, /Latitude must be/],
    ['a non-object', 'nope', /not an object/],
    ['ISO times (timeformat not unixtime)', variant((r) => (r.hourly.time = r.hourly.time!.map(() => '2026-12-14T00:00'))), /Unix seconds/],
    ['a gap in the hours', variant((r) => ((r.hourly.time![3] as number) += 60)), /not hourly at index 3/],
    ['a missing column', variant((r) => delete r.hourly.snowfall), /missing hourly.snowfall/],
    ['a short column', variant((r) => r.hourly.rain!.pop()), /hourly.rain has 575 values/],
    ['a string value', variant((r) => (r.hourly.cloud_cover![0] = '50')), /cloud_cover has a non-numeric/],
    ['changed units', variant((r) => (r.hourly_units.temperature_2m = '°F')), /temperature_2m is in °F/],
  ])('%s', (_, raw, message) => {
    expect(() => parseForecast(raw)).toThrow(WeatherResponseError)
    expect(() => parseForecast(raw)).toThrow(message)
  })
})
