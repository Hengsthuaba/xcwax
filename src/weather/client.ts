import type { CachedWeather, WeatherStore } from './cache.ts'
import { shiftToElevation } from './lapse.ts'
import { parseForecast, type WeatherSeries } from './parse.ts'
import { buildForecastUrl, type WeatherLocation } from './request.ts'

/** Cached weather younger than this is used without a call (spec §3). */
export const MAX_AGE_MS = 60 * 60 * 1000

export interface WeatherResult {
  series: WeatherSeries
  fetchedAt: number
  from: 'network' | 'cache'
  /** Metres the cached series was moved by the lapse rate; 0 when it matches the trail elevation. The UI says so when not 0. */
  elevationShiftM: number
  /** A fetch was due or asked for but failed; the series is the last cached one. */
  refreshFailed: boolean
}

/** No cached weather for the place and no connection: the UI says it needs one. */
export class NeedsConnectionError extends Error {
  override name = 'NeedsConnectionError'
}

const samePosition = (a: WeatherLocation, b: WeatherLocation) =>
  a.latitude.toFixed(4) === b.latitude.toFixed(4) && a.longitude.toFixed(4) === b.longitude.toFixed(4)

/** True when the cached entry answers the request without a call: same place and elevation, at most 60 min old. */
export function isFresh(entry: CachedWeather, location: WeatherLocation, now: number): boolean {
  return (
    samePosition(entry.location, location) &&
    Math.round(entry.location.trailElevation) === Math.round(location.trailElevation) &&
    now - entry.fetchedAt <= MAX_AGE_MS
  )
}

export interface LoadWeatherOptions {
  placeId: string
  location: WeatherLocation
  /** Current time, Unix ms; the engine never reads the clock itself. */
  now: number
  /** The skier pressed refresh: fetch even when the cache is fresh. */
  manual?: boolean
  store: WeatherStore
  fetchFn?: typeof fetch
}

/**
 * Weather for a place, called when the place is opened or switched to, or on
 * manual refresh; nothing else (ski time, technique, overrides, wax box) calls it.
 * Fresh cache → no call. Otherwise fetch; if that fails, fall back to the
 * cached series, shifted to the current trail elevation if it changed.
 */
export async function loadWeather({ placeId, location, now, manual = false, store, fetchFn = fetch }: LoadWeatherOptions): Promise<WeatherResult> {
  const cached = await store.get(placeId)
  const usable = cached && samePosition(cached.location, location) ? cached : undefined

  if (usable && !manual && isFresh(usable, location, now)) {
    return { series: usable.series, fetchedAt: usable.fetchedAt, from: 'cache', elevationShiftM: 0, refreshFailed: false }
  }

  try {
    const response = await fetchFn(buildForecastUrl(location))
    // Open-Meteo answers errors with a JSON body {error, reason}; parseForecast reports it.
    const series = parseForecast(await response.json())
    await store.put({ placeId, fetchedAt: now, location, series })
    return { series, fetchedAt: now, from: 'network', elevationShiftM: 0, refreshFailed: false }
  } catch (error) {
    if (!usable) {
      throw error instanceof TypeError ? new NeedsConnectionError('no cached weather for this place and no connection') : error
    }
    const elevationShiftM = Math.round(location.trailElevation) - usable.series.elevation
    return {
      series: shiftToElevation(usable.series, Math.round(location.trailElevation)),
      fetchedAt: usable.fetchedAt,
      from: 'cache',
      elevationShiftM,
      refreshFailed: true,
    }
  }
}
