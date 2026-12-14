import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openWeatherStore, type WeatherStore } from './cache'
import { isFresh, loadWeather, MAX_AGE_MS, NeedsConnectionError } from './client'
import { FIXTURES } from './fixtures'
import { WeatherResponseError } from './parse'

const fixture = FIXTURES.seefeld!
const location = fixture.request.location // 1200 m
const placeId = 'seefeld'
const T0 = Date.parse('2026-12-14T10:00:00Z')
const MIN = 60_000

const online = () => vi.fn(async () => new Response(JSON.stringify(fixture.response)))
const offline = () => vi.fn(async (): Promise<Response> => Promise.reject(new TypeError('Failed to fetch')))

let store: WeatherStore
beforeEach(() => {
  store = openWeatherStore(new IDBFactory())
})

/** Fills the cache with one fetch at T0. */
const prime = () => loadWeather({ placeId, location, now: T0, store, fetchFn: online() })

describe('weather store (IndexedDB)', () => {
  it('keeps one entry per place and survives a reopen', async () => {
    const factory = new IDBFactory()
    const series = (await loadWeather({ placeId, location, now: T0, store: openWeatherStore(factory), fetchFn: online() })).series
    const reopened = openWeatherStore(factory)
    expect((await reopened.get(placeId))?.series).toEqual(series)
    expect(await reopened.get('elsewhere')).toBeUndefined()
    await reopened.delete(placeId)
    expect(await reopened.get(placeId)).toBeUndefined()
  })
})

describe('loadWeather: 60 min rule', () => {
  it('fetches when nothing is cached, and stores the result', async () => {
    const fetchFn = online()
    const result = await loadWeather({ placeId, location, now: T0, store, fetchFn })
    expect(fetchFn).toHaveBeenCalledOnce()
    expect(result).toMatchObject({ from: 'network', fetchedAt: T0, elevationShiftM: 0, refreshFailed: false })
    expect((await store.get(placeId))?.fetchedAt).toBe(T0)
  })

  it.each([
    ['30 min', 30 * MIN, false],
    ['exactly 60 min', 60 * MIN, false],
    ['61 min', 61 * MIN, true],
  ])('cache %s old → fetch: %s', async (_, age, fetches) => {
    await prime()
    const fetchFn = online()
    const result = await loadWeather({ placeId, location, now: T0 + age, store, fetchFn })
    expect(fetchFn).toHaveBeenCalledTimes(fetches ? 1 : 0)
    expect(result.from).toBe(fetches ? 'network' : 'cache')
  })

  it('manual refresh fetches even when the cache is fresh', async () => {
    await prime()
    const fetchFn = online()
    await loadWeather({ placeId, location, now: T0 + MIN, manual: true, store, fetchFn })
    expect(fetchFn).toHaveBeenCalledOnce()
  })

  it('a changed trail elevation or position makes the cache stale', async () => {
    const entry = (await prime(), (await store.get(placeId))!)
    expect(isFresh(entry, location, T0 + MIN)).toBe(true)
    expect(isFresh(entry, { ...location, trailElevation: 1300 }, T0 + MIN)).toBe(false)
    expect(isFresh(entry, { ...location, latitude: location.latitude + 0.01 }, T0 + MIN)).toBe(false)
    expect(isFresh(entry, location, T0 + MAX_AGE_MS + 1)).toBe(false)
  })
})

describe('loadWeather: offline', () => {
  it('a never-fetched place needs a connection', async () => {
    await expect(loadWeather({ placeId, location, now: T0, store, fetchFn: offline() })).rejects.toThrow(NeedsConnectionError)
  })

  it('falls back to old cached weather and says the refresh failed', async () => {
    const cached = (await prime()).series
    const result = await loadWeather({ placeId, location, now: T0 + 6 * 60 * MIN, store, fetchFn: offline() })
    expect(result).toMatchObject({ from: 'cache', fetchedAt: T0, refreshFailed: true, elevationShiftM: 0 })
    expect(result.series).toEqual(cached)
  })

  it('shifts cached temperatures by the lapse rate when the trail elevation changed offline', async () => {
    const cached = (await prime()).series
    const result = await loadWeather({ placeId, location: { ...location, trailElevation: 1400 }, now: T0 + MIN, store, fetchFn: offline() })
    expect(result.elevationShiftM).toBe(200)
    expect(result.series.elevation).toBe(1400)
    expect(result.series.hours[0]!.temperatureC).toBeCloseTo(cached.hours[0]!.temperatureC! - 1.3, 5)
    // the stored entry stays at the fetched elevation; the next fetch replaces it
    expect((await store.get(placeId))!.series.elevation).toBe(1200)
  })

  it('does not reuse another position as a fallback', async () => {
    await prime()
    const moved = { ...location, latitude: 47.5 }
    await expect(loadWeather({ placeId, location: moved, now: T0, store, fetchFn: offline() })).rejects.toThrow(NeedsConnectionError)
  })

  it('an Open-Meteo error with nothing cached is reported as such', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ error: true, reason: 'Parameter x invalid' }), { status: 400 }))
    await expect(loadWeather({ placeId, location, now: T0, store, fetchFn })).rejects.toThrow(WeatherResponseError)
  })
})
