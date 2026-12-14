import { signal } from '@preact/signals'
import { renderToString } from 'preact-render-to-string'
import { describe, expect, it, vi } from 'vitest'
import { library } from '../data/library'
import type { Place } from '../places/store'
import type { CachedWeather, WeatherStore } from '../weather/cache'
import { FIXTURES } from '../weather/fixtures'
import { contrastRatio, PALETTE, tintFor } from './palette'
import { ResultScreen } from './ResultScreen'
import { createSession, TECHNIQUE_KEY } from './session'
import { formatHour, nextFullHour, skiTimeOptions } from './skiTime'
import { shapeFor } from './WaxIcon'

const HOUR = 3_600_000

describe('palette', () => {
  it.each(Object.entries(PALETTE))('%s meets WCAG AA (4.5:1) in light and dark mode', (_, tint) => {
    expect(contrastRatio(tint.light.bg, tint.light.fg)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tint.dark.bg, tint.dark.fg)).toBeGreaterThanOrEqual(4.5)
  })

  it.each([
    ['blue extra', 'blue'],
    ['violet special', 'violet'],
    ['red/silver', 'red'],
    ['black/red', 'black'],
    ['violet/red', 'violet'],
    ['polar', 'polar'],
    ['turquoise', 'turquoise'],
    [undefined, 'neutral'],
  ])('wax colour %s → %s tint', (colour, tint) => {
    expect(tintFor(colour)).toBe(tint)
  })

  it('every wax colour in the library has a tint other than neutral', () => {
    const colours = new Set(library.products.flatMap((p) => p.waxColour ?? []))
    for (const c of colours) expect(tintFor(c), c).not.toBe('neutral')
  })

  it('every product gets a drawing that fits its form', () => {
    const form = (id: string) => library.waxLines.find((l) => l.id === id)!.form
    const shape = (id: string) => {
      const p = library.products.find((x) => x.id === id)!
      return shapeFor(p, form(p.waxLine))
    }
    expect([shape('V40'), shape('KX30'), shape('KB20C'), shape('PS7'), shape('PS7L')]).toEqual(['tin', 'tube', 'spray', 'block', 'bottle'])
  })
})

describe('ski time', () => {
  it('defaults to the next full hour and offers 48 hours', () => {
    const now = Date.parse('2026-12-14T14:10:00Z')
    expect(nextFullHour(now)).toBe(Date.parse('2026-12-14T15:00:00Z'))
    expect(nextFullHour(Date.parse('2026-12-14T15:00:00Z'))).toBe(Date.parse('2026-12-14T16:00:00Z'))
    const hours = Array.from({ length: 30 }, (_, i) => ({ time: nextFullHour(now) + i * HOUR }))
    const options = skiTimeOptions(now, hours as never)
    expect(options).toHaveLength(48)
    expect(options.filter((o) => !o.disabled)).toHaveLength(30) // past the cached forecast: disabled
  })

  it('formats in the place’s time zone', () => {
    expect(formatHour(Date.parse('2026-12-14T15:00:00Z'), 'Europe/Vienna')).toBe('Mon 16:00')
    expect(formatHour(Date.parse('2026-12-14T15:00:00Z'), 'Europe/London')).toBe('Mon 15:00')
  })
})

/** In-memory weather store. */
function memoryWeatherStore(): WeatherStore {
  const data = new Map<string, CachedWeather>()
  return {
    get: async (id) => data.get(id),
    put: async (e) => void data.set(e.placeId, e),
    delete: async (id) => void data.delete(id),
  }
}

function memoryStorage(): Storage {
  const data = new Map<string, string>()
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

const seefeld: Place = {
  id: '47.3297,11.1878',
  name: 'Seefeld',
  region: 'Tyrol, Austria',
  latitude: 47.3297,
  longitude: 11.1878,
  trailElevation: 1200,
  gridElevation: 1181,
}
/** Shortly after the fixture was recorded. */
const NOW = Date.parse('2026-12-14T14:10:00Z')
const flush = () => new Promise((r) => setTimeout(r, 0))

function setup(opts: { fetchFn?: typeof fetch; storage?: Storage } = {}) {
  const place = signal<Place | null>(seefeld)
  const fetchFn = opts.fetchFn ?? vi.fn(async () => new Response(JSON.stringify(FIXTURES.seefeld!.response)))
  const storage = opts.storage ?? memoryStorage()
  const session = createSession({ place, weatherStore: memoryWeatherStore(), storage, library, waxBox: signal([]), clock: () => NOW, fetchFn })
  return { session, place, fetchFn, storage }
}

describe('session', () => {
  it('loads the weather for the place and recommends for the next full hour', async () => {
    const { session, fetchFn } = setup()
    expect(session.status.value).toBe('loading')
    await flush()
    expect(fetchFn).toHaveBeenCalledOnce()
    expect(session.status.value).toBe('ready')
    expect(session.skiTime.value).toBe(Date.parse('2026-12-14T15:00:00Z'))
    const rec = session.result.value!.recommendation
    expect(rec.grip).not.toBeNull()
    expect(rec.glide.options.length + (rec.glide.noFit ? 1 : 0)).toBeGreaterThan(0)
  })

  it('technique, ski time and overrides re-run the engine without a weather call', async () => {
    const { session, fetchFn } = setup()
    await flush()
    session.technique.value = 'skate'
    expect(session.result.value!.recommendation.grip).toBeNull()
    session.skiTime.value += 5 * HOUR
    session.setOverride({ temperatureC: -12 })
    expect(session.result.value!.recommendation.temperatureC).toBe(-12)
    expect(fetchFn).toHaveBeenCalledOnce()
  })

  it('remembers the technique on the device', async () => {
    const storage = memoryStorage()
    setup({ storage }).session.technique.value = 'skate'
    expect(storage.getItem(TECHNIQUE_KEY)).toBe('skate')
    expect(setup({ storage }).session.technique.value).toBe('skate')
  })

  it('a new ski time drops overrides', async () => {
    const { session } = setup()
    await flush()
    session.setOverride({ snowClass: 'icy', temperatureC: -3 })
    expect(session.result.value!.recommendation.adjusted).toBe(true)
    session.skiTime.value += HOUR
    expect(session.overrides.value).toEqual({})
  })

  it('a new place drops overrides and the old weather, and loads again', async () => {
    const { session, place, fetchFn } = setup()
    await flush()
    session.setOverride({ temperatureC: 1 })
    place.value = { ...seefeld, id: '46.8027,9.8360', latitude: 46.8027, longitude: 9.836 }
    expect(session.overrides.value).toEqual({})
    expect(session.weather.value).toBeNull()
    await flush()
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  it('a trail elevation change reloads, keeping overrides', async () => {
    const { session, place, fetchFn } = setup()
    await flush()
    session.setOverride({ temperatureC: 1 })
    place.value = { ...seefeld, trailElevation: 1400 }
    await flush()
    expect(fetchFn).toHaveBeenCalledTimes(2)
    expect(session.overrides.value).toEqual({ temperatureC: 1 })
  })

  it('a never-fetched place offline says it needs a connection', async () => {
    const { session } = setup({ fetchFn: vi.fn(async () => Promise.reject(new TypeError('offline'))) })
    await flush()
    expect(session.status.value).toBe('needsConnection')
    expect(session.result.value).toBeNull()
  })
})

describe('result screen', () => {
  it('renders glide and grip, explanations, attribution and disclaimer', async () => {
    const { session } = setup()
    await flush()
    const html = renderToString(<ResultScreen session={session} place={seefeld} library={library} />)
    expect(html).toContain('Glide wax')
    expect(html).toContain('Grip wax')
    expect(html).toContain('Why this wax?')
    expect(html).toContain('Weather data by <a href="https://open-meteo.com/"')
    expect(html).toContain('adjusted to trail elevation')
    expect(html).toContain('Estimates from weather models and public product data. No guarantee. Test on snow.')
    expect(html).toContain('swixsport.com')
    expect(html).toMatch(/class="wax-card" style="--wax-bg:#/)
    expect(html).not.toMatch(/undefined|NaN/)
  })

  it('shows the adjusted badge with reset under an override', async () => {
    const { session } = setup()
    await flush()
    session.setOverride({ snowClass: 'wet' })
    const html = renderToString(<ResultScreen session={session} place={seefeld} library={library} />)
    expect(html).toContain('Adjusted')
    expect(html).toContain('Reset')
    expect(html).toContain('Wet snow')
  })

  it('skate shows no grip section', async () => {
    const { session } = setup()
    await flush()
    session.technique.value = 'skate'
    expect(renderToString(<ResultScreen session={session} place={seefeld} library={library} />)).not.toContain('Grip wax')
  })

  it('offline with old weather shows the age banner', async () => {
    const { session, fetchFn } = setup()
    await flush()
    ;(fetchFn as ReturnType<typeof vi.fn>).mockImplementation(async () => Promise.reject(new TypeError('offline')))
    await session.refresh()
    expect(renderToString(<ResultScreen session={session} place={seefeld} library={library} />)).toMatch(/Offline: weather from 15:10, 0 h old\./)
  })
})

describe('result screen with an empty wax box', () => {
  it('does not mark every card "not in your box" (the banner says it once)', async () => {
    const { session } = setup()
    await flush()
    const html = renderToString(<ResultScreen session={session} place={seefeld} library={library} />)
    expect(html).toContain('Your wax box is empty')
    expect(html).not.toMatch(/class="wax-card"[^]*?· not in your box/)
  })
})
