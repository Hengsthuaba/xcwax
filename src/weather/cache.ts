import type { WeatherSeries } from './parse.ts'
import type { WeatherLocation } from './request.ts'

/** The last successful forecast for one place (spec §3: one entry per place). */
export interface CachedWeather {
  placeId: string
  /** When it was fetched, Unix milliseconds. */
  fetchedAt: number
  /** What was requested; a different trail elevation or position means a new fetch. */
  location: WeatherLocation
  series: WeatherSeries
}

export interface WeatherStore {
  get(placeId: string): Promise<CachedWeather | undefined>
  put(entry: CachedWeather): Promise<void>
  delete(placeId: string): Promise<void>
}

export const DB_NAME = 'xcwax-weather'
const STORE = 'forecasts'

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** Weather cache in IndexedDB, one record per place id. */
export function openWeatherStore(factory: IDBFactory = indexedDB): WeatherStore {
  let db: Promise<IDBDatabase> | undefined
  const open = () => {
    db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(DB_NAME, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'placeId' })
      request.onsuccess = () => {
        const opened = request.result
        // Let a delete (privacy page) or a future upgrade in another tab go ahead; the next call reopens.
        opened.onversionchange = () => {
          opened.close()
          db = undefined
        }
        resolve(opened)
      }
      request.onerror = () => reject(request.error)
    })
    return db
  }
  const run = async <T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>) =>
    done(fn((await open()).transaction(STORE, mode).objectStore(STORE)))

  return {
    get: (placeId) => run('readonly', (s) => s.get(placeId) as IDBRequest<CachedWeather | undefined>),
    put: async (entry) => void (await run('readwrite', (s) => s.put(entry))),
    delete: async (placeId) => void (await run('readwrite', (s) => s.delete(placeId))),
  }
}
