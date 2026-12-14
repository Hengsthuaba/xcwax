import { computed, signal } from '@preact/signals'
import { fetchElevation, searchPlaces, type PlaceCandidate } from './api.ts'
import { clampElevation, placeId, type Place, type PlaceStore } from './store.ts'

export type LocateError = 'unsupported' | 'denied' | 'unavailable'

export interface PlacesDeps {
  store: PlaceStore
  language: () => 'en' | 'de'
  fetchFn?: typeof fetch
  /** `navigator.geolocation`; undefined where the browser has none. */
  geolocation?: Geolocation | undefined
}

/** Asks the browser for the position once; coarse accuracy is enough for weather. */
function locate(geolocation: Geolocation): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) =>
    geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
      (e) => reject(e),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 5 * 60_000 },
    ),
  )
}

/**
 * Places state (spec §3, §5). A searched place is saved when picked; a
 * geolocated place is temporary until the skier saves it with a name. The
 * last saved place opens again next time; a temporary one doesn't.
 */
export function createPlacesModel({ store, language, fetchFn = fetch, geolocation }: PlacesDeps) {
  const saved = signal<Place[]>(store.list())
  const lastId = store.lastPlaceId()
  const current = signal<Place | null>(saved.value.find((p) => p.id === lastId) ?? null)
  const temporary = computed(() => current.value !== null && !saved.value.some((p) => p.id === current.value!.id))

  const results = signal<PlaceCandidate[]>([])
  const searching = signal(false)
  const searchFailed = signal(false)
  const locating = signal(false)
  const locateError = signal<LocateError | null>(null)
  let searchSeq = 0

  const gridElevation = (latitude: number, longitude: number) => fetchElevation(latitude, longitude, fetchFn).catch(() => null)

  const clearResults = () => {
    searchSeq++
    results.value = []
    searching.value = false
    searchFailed.value = false
  }

  const select = (place: Place) => {
    current.value = place
    if (saved.value.some((p) => p.id === place.id)) store.setLastPlaceId(place.id)
  }

  return {
    saved,
    current,
    temporary,
    results,
    searching,
    searchFailed,
    locating,
    locateError,

    /** Searches by name; a slower, older answer never overwrites a newer one. */
    async search(query: string) {
      const seq = ++searchSeq
      searching.value = true
      searchFailed.value = false
      try {
        const found = await searchPlaces(query, language(), fetchFn)
        if (seq === searchSeq) results.value = found
      } catch {
        if (seq === searchSeq) {
          results.value = []
          searchFailed.value = true
        }
      } finally {
        if (seq === searchSeq) searching.value = false
      }
    },

    clearResults,

    /** Picks a search hit: saves it (keeping a trail elevation set earlier for the same point) and opens it. */
    async choose(c: PlaceCandidate): Promise<Place> {
      const id = placeId(c.latitude, c.longitude)
      const existing = saved.value.find((p) => p.id === id)
      const grid = await gridElevation(c.latitude, c.longitude)
      const place: Place = {
        id,
        name: c.name,
        region: c.region,
        latitude: c.latitude,
        longitude: c.longitude,
        trailElevation: existing?.trailElevation ?? clampElevation(grid ?? c.elevation ?? 0),
        gridElevation: grid ?? existing?.gridElevation ?? null,
      }
      saved.value = store.save(place)
      clearResults()
      select(place)
      return place
    },

    /** Uses the browser's position as a temporary place. */
    async useMyLocation(): Promise<Place | null> {
      locateError.value = null
      if (!geolocation) {
        locateError.value = 'unsupported'
        return null
      }
      locating.value = true
      try {
        const { latitude, longitude } = await locate(geolocation)
        const id = placeId(latitude, longitude)
        const known = saved.value.find((p) => p.id === id)
        if (known) {
          select(known)
          return known
        }
        const grid = await gridElevation(latitude, longitude)
        const place: Place = { id, name: '', region: '', latitude, longitude, trailElevation: clampElevation(grid ?? 0), gridElevation: grid }
        select(place)
        return place
      } catch (e) {
        locateError.value = (e as GeolocationPositionError).code === 1 ? 'denied' : 'unavailable'
        return null
      } finally {
        locating.value = false
      }
    },

    select(id: string) {
      const place = saved.value.find((p) => p.id === id)
      if (place) select(place)
    },

    /** Saves the current (temporary) place under a name. */
    saveCurrent(name: string) {
      const place = current.value
      const trimmed = name.trim()
      if (!place || !trimmed) return
      const named = { ...place, name: trimmed }
      saved.value = store.save(named)
      select(named)
    },

    remove(id: string) {
      saved.value = store.remove(id)
      if (current.value?.id === id) current.value = null
    },

    /** Sets the trail elevation of the current place; saved places keep it. */
    setTrailElevation(metres: number) {
      const place = current.value
      if (!place || !Number.isFinite(metres)) return
      const updated = { ...place, trailElevation: clampElevation(metres) }
      current.value = updated
      if (!temporary.value) saved.value = store.save(updated)
    },
  }
}

export type PlacesModel = ReturnType<typeof createPlacesModel>
