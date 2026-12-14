/**
 * Open-Meteo place search (Geocoding API) and point elevation (Elevation API).
 * The browser calls them directly (ADR 0004); they see the search text and coordinates.
 */

export const GEOCODING_ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search'
export const ELEVATION_ENDPOINT = 'https://api.open-meteo.com/v1/elevation'

/** A search hit, before the skier picks it. */
export interface PlaceCandidate {
  name: string
  /** Region and country, e.g. "Tyrol, Austria", to tell same-named places apart. */
  region: string
  countryCode: string
  latitude: number
  longitude: number
  /** The geocoder's own elevation (GeoNames), a fallback when the Elevation API call fails. */
  elevation: number | null
}

export class PlaceApiError extends Error {
  override name = 'PlaceApiError'
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** Coordinates go out at 4 decimals (~10 m), as for the forecast. */
const coord = (x: number) => x.toFixed(4)

export function buildSearchUrl(query: string, language: 'en' | 'de', count = 10): string {
  const params = new URLSearchParams({ name: query.trim(), count: String(count), language, format: 'json' })
  return `${GEOCODING_ENDPOINT}?${params}`
}

/** Minimum query length the Geocoding API answers usefully. */
export const MIN_QUERY_LENGTH = 2

export function parseSearch(raw: unknown): PlaceCandidate[] {
  if (!isRecord(raw)) throw new PlaceApiError('search response is not an object')
  if (raw.error === true) throw new PlaceApiError(`Open-Meteo error: ${String(raw.reason ?? 'no reason given')}`)
  if (raw.results === undefined) return [] // no hits: the key is missing
  if (!Array.isArray(raw.results)) throw new PlaceApiError('search results are not a list')
  return raw.results.flatMap((r): PlaceCandidate[] => {
    if (!isRecord(r) || !isNumber(r.latitude) || !isNumber(r.longitude) || !str(r.name)) return []
    const region = [str(r.admin1), str(r.country)].filter((s, i, all) => s && all.indexOf(s) === i).join(', ')
    const elevation = isNumber(r.elevation) ? Math.round(r.elevation) : null
    return [{ name: str(r.name), region, countryCode: str(r.country_code), latitude: r.latitude, longitude: r.longitude, elevation }]
  })
}

export function buildElevationUrl(latitude: number, longitude: number): string {
  return `${ELEVATION_ENDPOINT}?${new URLSearchParams({ latitude: coord(latitude), longitude: coord(longitude) })}`
}

/** Elevation in whole metres from the 90 m terrain model Open-Meteo downscales to by default. */
export function parseElevation(raw: unknown): number {
  if (!isRecord(raw)) throw new PlaceApiError('elevation response is not an object')
  if (raw.error === true) throw new PlaceApiError(`Open-Meteo error: ${String(raw.reason ?? 'no reason given')}`)
  const value = Array.isArray(raw.elevation) ? raw.elevation[0] : undefined
  if (!isNumber(value)) throw new PlaceApiError('no elevation in response')
  return Math.round(value)
}

export async function searchPlaces(query: string, language: 'en' | 'de', fetchFn: typeof fetch = fetch): Promise<PlaceCandidate[]> {
  if (query.trim().length < MIN_QUERY_LENGTH) return []
  return parseSearch(await (await fetchFn(buildSearchUrl(query, language))).json())
}

export async function fetchElevation(latitude: number, longitude: number, fetchFn: typeof fetch = fetch): Promise<number> {
  return parseElevation(await (await fetchFn(buildElevationUrl(latitude, longitude))).json())
}
