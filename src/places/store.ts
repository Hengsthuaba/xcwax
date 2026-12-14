/**
 * Places on the device (spec §5): saved places and the last place, in
 * localStorage. Nothing here leaves the device.
 */

export interface Place {
  /** Derived from the coordinates, so saving the same point twice keeps one place; also the weather cache key. */
  id: string
  /** Empty for a temporary place from geolocation until the skier names it. */
  name: string
  region: string
  latitude: number
  longitude: number
  /** Metres; entered by the skier, weather is adjusted to it. */
  trailElevation: number
  /** Metres; what Open-Meteo assumes without our trail elevation (90 m terrain model). Null when it couldn't be fetched. */
  gridElevation: number | null
}

export const PLACES_KEY = 'xcwax.places.v1'
export const LAST_PLACE_KEY = 'xcwax.lastPlace.v1'

export const MIN_ELEVATION_M = -500
export const MAX_ELEVATION_M = 9000

export const placeId = (latitude: number, longitude: number) => `${latitude.toFixed(4)},${longitude.toFixed(4)}`

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Keeps only well-formed places; a hand-edited or old record is dropped rather than crashing the app. */
function readPlace(v: unknown): Place | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const p = v as Record<string, unknown>
  if (typeof p.name !== 'string' || typeof p.region !== 'string') return undefined
  if (!isNumber(p.latitude) || !isNumber(p.longitude) || !isNumber(p.trailElevation)) return undefined
  if (p.gridElevation !== null && !isNumber(p.gridElevation)) return undefined
  return {
    id: placeId(p.latitude, p.longitude),
    name: p.name,
    region: p.region,
    latitude: p.latitude,
    longitude: p.longitude,
    trailElevation: p.trailElevation,
    gridElevation: p.gridElevation,
  }
}

export function clampElevation(m: number): number {
  return Math.min(MAX_ELEVATION_M, Math.max(MIN_ELEVATION_M, Math.round(m)))
}

export interface PlaceStore {
  list(): Place[]
  /** Adds or replaces (same id) a place; returns the saved list. */
  save(place: Place): Place[]
  remove(id: string): Place[]
  lastPlaceId(): string | null
  setLastPlaceId(id: string | null): void
}

export function createPlaceStore(storage: Storage): PlaceStore {
  const read = (): Place[] => {
    try {
      const raw: unknown = JSON.parse(storage.getItem(PLACES_KEY) ?? '[]')
      return Array.isArray(raw) ? raw.flatMap((p) => readPlace(p) ?? []) : []
    } catch {
      return []
    }
  }
  const write = (places: Place[]) => {
    storage.setItem(PLACES_KEY, JSON.stringify(places))
    return places
  }
  return {
    list: read,
    save: (place) => {
      const places = read()
      const i = places.findIndex((p) => p.id === place.id)
      const clean = { ...place, trailElevation: clampElevation(place.trailElevation) }
      if (i >= 0) places[i] = clean
      else places.push(clean)
      return write(places)
    },
    remove: (id) => {
      if (storage.getItem(LAST_PLACE_KEY) === id) storage.removeItem(LAST_PLACE_KEY)
      return write(read().filter((p) => p.id !== id))
    },
    lastPlaceId: () => storage.getItem(LAST_PLACE_KEY),
    setLastPlaceId: (id) => (id === null ? storage.removeItem(LAST_PLACE_KEY) : storage.setItem(LAST_PLACE_KEY, id)),
  }
}
