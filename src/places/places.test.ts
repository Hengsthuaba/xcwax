import { describe, expect, it, vi } from 'vitest'
import elevationSeefeld from './fixtures/elevation-seefeld.json'
import searchNone from './fixtures/search-none.json'
import searchSeefeld from './fixtures/search-seefeld.json'
import { buildElevationUrl, buildSearchUrl, parseElevation, parseSearch, PlaceApiError, searchPlaces, type PlaceCandidate } from './api'
import { createPlacesModel } from './model'
import { createPlaceStore, LAST_PLACE_KEY, PLACES_KEY, placeId, type Place } from './store'

/** In-memory localStorage. */
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  }
}

const json = (body: unknown) => new Response(JSON.stringify(body))

/** Fake fetch: search answers with the Seefeld fixture, elevation with 1181 m. */
const fakeFetch = (elevation: unknown = elevationSeefeld) =>
  vi.fn(async (url: string | URL | Request) => {
    const u = String(url)
    if (u.includes('/v1/search')) return json(searchSeefeld)
    if (u.includes('/v1/elevation')) return elevation instanceof Error ? Promise.reject(elevation) : json(elevation)
    throw new Error(`unexpected ${u}`)
  })

const seefeldTirol = (): PlaceCandidate => parseSearch(searchSeefeld).find((c) => c.region === 'Tyrol, Austria')!

describe('Open-Meteo place search and elevation', () => {
  it('builds the search URL with the query and language', () => {
    const url = new URL(buildSearchUrl('  Seefeld ', 'de'))
    expect(url.origin + url.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search')
    expect(url.searchParams.get('name')).toBe('Seefeld')
    expect(url.searchParams.get('language')).toBe('de')
  })

  it('parses hits with region and country to tell them apart', () => {
    const hits = parseSearch(searchSeefeld)
    expect(hits).toHaveLength(5)
    expect(seefeldTirol()).toMatchObject({ name: 'Seefeld in Tirol', region: 'Tyrol, Austria', countryCode: 'AT', elevation: 1180 })
  })

  it('no hits is an empty list, not an error', () => {
    expect(parseSearch(searchNone)).toEqual([])
  })

  it('skips malformed hits and reports Open-Meteo errors', () => {
    expect(parseSearch({ results: [{ name: 'x' }, { name: 'ok', latitude: 1, longitude: 2 }] })).toHaveLength(1)
    expect(() => parseSearch({ error: true, reason: 'bad' })).toThrow(PlaceApiError)
  })

  it('does not call the API for a one-letter query', async () => {
    const fetchFn = fakeFetch()
    expect(await searchPlaces('S', 'en', fetchFn)).toEqual([])
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('elevation: 4-decimal coordinates, whole metres', () => {
    const url = new URL(buildElevationUrl(47.329712, 11.187834))
    expect(url.searchParams.get('latitude')).toBe('47.3297')
    expect(url.searchParams.get('longitude')).toBe('11.1878')
    expect(parseElevation(elevationSeefeld)).toBe(1181)
    expect(() => parseElevation({ elevation: [] })).toThrow(PlaceApiError)
  })
})

describe('place store (localStorage)', () => {
  const place = (over: Partial<Place> = {}): Place => ({
    id: placeId(47.3297, 11.1878),
    name: 'Seefeld',
    region: 'Tyrol, Austria',
    latitude: 47.3297,
    longitude: 11.1878,
    trailElevation: 1200,
    gridElevation: 1181,
    ...over,
  })

  it('saves, replaces by id and removes', () => {
    const store = createPlaceStore(memoryStorage())
    store.save(place())
    expect(store.save(place({ trailElevation: 1300 }))).toHaveLength(1)
    expect(store.list()[0]!.trailElevation).toBe(1300)
    store.setLastPlaceId(place().id)
    expect(store.remove(place().id)).toEqual([])
    expect(store.lastPlaceId()).toBeNull()
  })

  it('clamps the trail elevation to whole metres in range', () => {
    const store = createPlaceStore(memoryStorage())
    expect(store.save(place({ trailElevation: 1234.6 }))[0]!.trailElevation).toBe(1235)
    expect(store.save(place({ trailElevation: 99999 }))[0]!.trailElevation).toBe(9000)
  })

  it('survives corrupt or foreign data', () => {
    expect(createPlaceStore(memoryStorage({ [PLACES_KEY]: '{not json' })).list()).toEqual([])
    const mixed = JSON.stringify([{ name: 'bad' }, place(), 42])
    expect(createPlaceStore(memoryStorage({ [PLACES_KEY]: mixed })).list()).toEqual([place()])
  })

  it('the id comes from the coordinates, not from stored data', () => {
    const stored = JSON.stringify([{ ...place(), id: 'tampered' }])
    expect(createPlaceStore(memoryStorage({ [PLACES_KEY]: stored })).list()[0]!.id).toBe('47.3297,11.1878')
  })
})

describe('places model', () => {
  const setup = (opts: { storage?: Storage; fetchFn?: typeof fetch; geolocation?: Geolocation } = {}) => {
    const storage = opts.storage ?? memoryStorage()
    const model = createPlacesModel({
      store: createPlaceStore(storage),
      language: () => 'en',
      fetchFn: opts.fetchFn ?? fakeFetch(),
      geolocation: opts.geolocation,
    })
    return { model, storage }
  }
  const geo = (result: { latitude: number; longitude: number } | { code: number }): Geolocation =>
    ({
      getCurrentPosition: (ok: PositionCallback, fail: PositionErrorCallback) =>
        'code' in result ? fail(result as GeolocationPositionError) : ok({ coords: result } as GeolocationPosition),
    }) as unknown as Geolocation

  it('search fills results; choosing one saves it with the grid elevation as first trail elevation', async () => {
    const { model, storage } = setup()
    await model.search('Seefeld')
    expect(model.results.value).toHaveLength(5)
    const place = await model.choose(seefeldTirol())
    expect(place).toMatchObject({ name: 'Seefeld in Tirol', gridElevation: 1181, trailElevation: 1181 })
    expect(model.results.value).toEqual([])
    expect(model.current.value).toEqual(place)
    expect(model.temporary.value).toBe(false)
    expect(storage.getItem(LAST_PLACE_KEY)).toBe(place.id)
  })

  it('falls back to the geocoder elevation when the Elevation API fails', async () => {
    const { model } = setup({ fetchFn: fakeFetch(new TypeError('offline')) })
    expect(await model.choose(seefeldTirol())).toMatchObject({ gridElevation: null, trailElevation: 1180 })
  })

  it('choosing a place again keeps the trail elevation the skier set', async () => {
    const { model } = setup()
    await model.choose(seefeldTirol())
    model.setTrailElevation(1250)
    expect((await model.choose(seefeldTirol())).trailElevation).toBe(1250)
  })

  it('an older, slower search answer does not overwrite a newer one', async () => {
    let release: (r: Response) => void = () => {}
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(() => new Promise<Response>((r) => (release = r)))
      .mockImplementationOnce(async () => json({ results: [] }))
    const { model } = setup({ fetchFn })
    const first = model.search('Seef')
    await model.search('Seefeld xyz')
    release(json(searchSeefeld))
    await first
    expect(model.results.value).toEqual([])
    expect(model.searching.value).toBe(false)
  })

  it('a failed search is reported', async () => {
    const { model } = setup({ fetchFn: vi.fn(async () => Promise.reject(new TypeError('offline'))) })
    await model.search('Seefeld')
    expect(model.searchFailed.value).toBe(true)
  })

  it('restores the last saved place on start', async () => {
    const storage = memoryStorage()
    await setup({ storage }).model.choose(seefeldTirol())
    expect(setup({ storage }).model.current.value?.name).toBe('Seefeld in Tirol')
  })

  it('geolocation gives a temporary place until saved with a name', async () => {
    const { model, storage } = setup({ geolocation: geo({ latitude: 46.80271, longitude: 9.83601 }) })
    const here = await model.useMyLocation()
    expect(here).toMatchObject({ id: '46.8027,9.8360', name: '', gridElevation: 1181, trailElevation: 1181 })
    expect(model.temporary.value).toBe(true)
    expect(model.saved.value).toEqual([])
    expect(storage.getItem(LAST_PLACE_KEY)).toBeNull()

    model.setTrailElevation(1600) // in memory only
    expect(model.saved.value).toEqual([])
    model.saveCurrent('  ')
    expect(model.temporary.value).toBe(true)
    model.saveCurrent('Davos Loipe')
    expect(model.temporary.value).toBe(false)
    expect(model.saved.value[0]).toMatchObject({ name: 'Davos Loipe', trailElevation: 1600 })
    expect(storage.getItem(LAST_PLACE_KEY)).toBe('46.8027,9.8360')
  })

  it('geolocation at a saved place opens the saved place', async () => {
    const { model } = setup({ geolocation: geo({ latitude: 47.32970001, longitude: 11.18780001 }) })
    await model.choose({ ...seefeldTirol(), latitude: 47.3297, longitude: 11.1878 })
    model.current.value = null
    expect((await model.useMyLocation())?.name).toBe('Seefeld in Tirol')
    expect(model.temporary.value).toBe(false)
  })

  it.each([
    [undefined, 'unsupported'],
    [geo({ code: 1 }), 'denied'],
    [geo({ code: 3 }), 'unavailable'],
  ] as const)('geolocation error → %#: %s', async (geolocation, error) => {
    const { model } = setup(geolocation ? { geolocation } : {})
    expect(await model.useMyLocation()).toBeNull()
    expect(model.locateError.value).toBe(error)
    expect(model.locating.value).toBe(false)
  })

  it('removing the current place clears it', async () => {
    const { model } = setup()
    const p = await model.choose(seefeldTirol())
    model.remove(p.id)
    expect(model.current.value).toBeNull()
    expect(model.saved.value).toEqual([])
  })
})
