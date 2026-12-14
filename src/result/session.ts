import { computed, effect, signal, untracked, type ReadonlySignal } from '@preact/signals'
import type { WaxLibrary } from '../data/schema.ts'
import type { Technique } from '../engine/match.ts'
import { recommend, type Overrides, type Recommendation } from '../engine/recommend.ts'
import { explain, type Explanation } from '../explain/reasons.ts'
import type { Place } from '../places/store.ts'
import type { WeatherStore } from '../weather/cache.ts'
import { loadWeather, NeedsConnectionError, type WeatherResult } from '../weather/client.ts'
import { nextFullHour } from './skiTime.ts'

export const TECHNIQUE_KEY = 'xcwax.technique.v1'

export type WeatherStatus = 'idle' | 'loading' | 'ready' | 'needsConnection' | 'error'

export interface SessionDeps {
  /** The current place (from the places model). */
  place: ReadonlySignal<Place | null>
  weatherStore: WeatherStore
  storage: Storage
  library: WaxLibrary
  /** Owned product ids; empty until the wax box screen (T12) exists. */
  waxBox: ReadonlySignal<readonly string[]>
  clock?: () => number
  fetchFn?: typeof fetch
}

/**
 * Result-screen state. Weather is (re)loaded only when the place or its
 * trail elevation changes, or on refresh (spec §3); ski time, technique,
 * overrides and wax box only re-run the pure engine. Overrides are dropped
 * when place or ski time changes and never saved (spec §4.5).
 */
export function createSession({ place, weatherStore, storage, library, waxBox, clock = Date.now, fetchFn }: SessionDeps) {
  const now = signal(clock())
  const technique = signal<Technique>(storage.getItem(TECHNIQUE_KEY) === 'skate' ? 'skate' : 'classic')
  const skiTime = signal(nextFullHour(now.value))
  const overrides = signal<Overrides>({})
  const status = signal<WeatherStatus>('idle')
  const weather = signal<WeatherResult | null>(null)
  let seq = 0

  async function load(manual: boolean) {
    const p = untracked(() => place.value)
    const mine = ++seq
    if (!p) {
      status.value = 'idle'
      weather.value = null
      return
    }
    status.value = 'loading'
    now.value = clock()
    try {
      const result = await loadWeather({
        placeId: p.id,
        location: { latitude: p.latitude, longitude: p.longitude, trailElevation: p.trailElevation },
        now: now.value,
        manual,
        store: weatherStore,
        ...(fetchFn ? { fetchFn } : {}),
      })
      if (mine !== seq) return
      weather.value = result
      status.value = 'ready'
    } catch (e) {
      if (mine !== seq) return
      status.value = e instanceof NeedsConnectionError ? 'needsConnection' : 'error'
    }
  }

  // Narrow keys, so an effect re-runs only when its part of the place changes.
  const placeId = computed(() => place.value?.id ?? null)
  const weatherKey = computed(() => (place.value ? `${place.value.id}@${place.value.trailElevation}` : null))

  let firstTechnique = true
  const disposers = [
    // Saved only once the user picks a technique, so a fresh or wiped device keeps nothing it didn't choose.
    effect(() => {
      const value = technique.value
      if (firstTechnique) firstTechnique = false
      else storage.setItem(TECHNIQUE_KEY, value)
    }),
    // A new place: forget the old weather and overrides, default ski time.
    effect(() => {
      void placeId.value
      untracked(() => {
        weather.value = null
        overrides.value = {}
        skiTime.value = nextFullHour(clock())
      })
    }),
    // Place or trail elevation changed: load weather (cache first).
    effect(() => {
      void weatherKey.value
      void load(false)
    }),
    // A new ski time drops overrides.
    effect(() => {
      void skiTime.value
      untracked(() => (overrides.value = {}))
    }),
  ]

  const result = computed((): { recommendation: Recommendation; explanation: Explanation } | null => {
    const w = weather.value
    if (!w || !w.series.hours.some((h) => h.time === skiTime.value)) return null
    try {
      const recommendation = recommend({
        hours: w.series.hours,
        skiTime: skiTime.value,
        now: now.value,
        technique: technique.value,
        waxBox: waxBox.value,
        overrides: overrides.value,
        library,
      })
      return { recommendation, explanation: explain({ recommendation, skiTime: skiTime.value, products: library.products }) }
    } catch {
      return null // e.g. no temperature at ski time
    }
  })

  return {
    now,
    technique,
    skiTime,
    overrides,
    status,
    weather,
    result,
    refresh: () => load(true),
    setOverride(change: Overrides) {
      overrides.value = { ...overrides.value, ...change }
    },
    resetOverrides() {
      overrides.value = {}
    },
    dispose: () => disposers.forEach((d) => d()),
  }
}

export type Session = ReturnType<typeof createSession>
