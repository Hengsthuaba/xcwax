import { describe, expect, it } from 'vitest'
import { buildForecastUrl, FORECAST_ENDPOINT, HOURLY_VARIABLES } from './request'

describe('buildForecastUrl', () => {
  const url = new URL(buildForecastUrl({ latitude: 47.329712, longitude: 11.187834, trailElevation: 1200.4 }))
  const param = (name: string) => url.searchParams.get(name)

  it('calls the forecast endpoint with the spec §3 parameters', () => {
    expect(`${url.origin}${url.pathname}`).toBe(FORECAST_ENDPOINT)
    expect(param('past_days')).toBe('21')
    expect(param('forecast_days')).toBe('3')
    expect(param('timezone')).toBe('auto')
    expect(param('timeformat')).toBe('unixtime')
    expect(param('hourly')?.split(',')).toEqual([...HOURLY_VARIABLES])
  })

  it('passes the trail elevation in whole metres and coordinates to 4 decimals', () => {
    expect(param('elevation')).toBe('1200')
    expect(param('latitude')).toBe('47.3297')
    expect(param('longitude')).toBe('11.1878')
  })

  it.each([
    [{ latitude: 91, longitude: 0, trailElevation: 0 }],
    [{ latitude: 0, longitude: -181, trailElevation: 0 }],
    [{ latitude: Number.NaN, longitude: 0, trailElevation: 0 }],
    [{ latitude: 0, longitude: 0, trailElevation: Number.NaN }],
  ])('rejects %o', (location) => {
    expect(() => buildForecastUrl(location)).toThrow(RangeError)
  })
})
