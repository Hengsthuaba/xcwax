import type { WeatherSeries } from './parse.ts'

/** Standard-atmosphere lapse rate (spec §3): 6.5 °C colder per 1000 m higher. */
export const LAPSE_RATE_C_PER_M = 6.5 / 1000

const round1 = (x: number) => Math.round(x * 10) / 10

/**
 * Moves cached weather to another trail elevation without a new fetch, for
 * when the skier changes the elevation offline. Temperature and dew point
 * shift by the same amount, so the stored relative humidity stays consistent;
 * everything else is kept. Values are rounded to 0.1 °C like Open-Meteo's.
 */
export function shiftToElevation(series: WeatherSeries, elevation: number): WeatherSeries {
  const delta = -(elevation - series.elevation) * LAPSE_RATE_C_PER_M
  if (delta === 0) return series
  const shift = (t: number | null) => (t === null ? null : round1(t + delta))
  return {
    ...series,
    elevation,
    hours: series.hours.map((h) => ({ ...h, temperatureC: shift(h.temperatureC), dewPointC: shift(h.dewPointC) })),
  }
}
