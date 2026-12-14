import { signal } from '@preact/signals'
import { renderToString } from 'preact-render-to-string'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { library } from '../data/library'
import { createPlacesModel } from '../places/model'
import { PlacePicker } from '../places/PlacePicker'
import { createPlaceStore, type Place } from '../places/store'
import { ResultScreen } from '../result/ResultScreen'
import { createSession } from '../result/session'
import { createWaxBoxModel } from '../waxbox/model'
import { WaxBoxScreen } from '../waxbox/WaxBoxScreen'
import type { CachedWeather, WeatherStore } from '../weather/cache'
import { FIXTURES } from '../weather/fixtures'
import { DICTIONARY } from './dictionary'
import { initialLang, lang, LANG_KEY } from './lang'

afterEach(() => {
  lang.value = 'en'
})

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

/** Every plain string in a dictionary branch, with its path. */
function leaves(o: unknown, path = ''): [string, string][] {
  if (typeof o === 'string') return [[path, o]]
  if (Array.isArray(o)) return o.flatMap((v, i) => leaves(v, `${path}[${i}]`))
  if (o && typeof o === 'object') return Object.entries(o).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k))
  return []
}

describe('starting language', () => {
  it.each([
    [{ [LANG_KEY]: 'de' }, ['en-US'], 'de'],
    [{ [LANG_KEY]: 'en' }, ['de-AT'], 'en'],
    [{}, ['de-AT', 'en'], 'de'],
    [{}, ['fr-FR', 'en-US', 'de'], 'en'],
    [{}, ['fr-FR'], 'en'],
    [{ [LANG_KEY]: 'xx' }, [], 'en'],
  ])('saved %o, browser %o → %s', (saved, browser, expected) => {
    expect(initialLang(memoryStorage(saved), browser)).toBe(expected)
  })
})

describe('dictionary', () => {
  it('has no empty strings in either language', () => {
    for (const l of ['en', 'de'] as const) for (const [path, text] of leaves(DICTIONARY[l])) expect(text.trim(), `${l}.${path}`).not.toBe('')
  })

  it('names every wax line in German', () => {
    for (const line of library.waxLines) expect(DICTIONARY.de.waxBox.lineName[line.id], line.id).toBeDefined()
  })
})

describe('German screens', () => {
  const seefeld: Place = {
    id: '47.3297,11.1878',
    name: 'Seefeld',
    region: 'Tyrol, Austria',
    latitude: 47.3297,
    longitude: 11.1878,
    trailElevation: 1200,
    gridElevation: 1181,
  }
  const store = (): WeatherStore => {
    const data = new Map<string, CachedWeather>()
    return { get: async (id) => data.get(id), put: async (e) => void data.set(e.placeId, e), delete: async (id) => void data.delete(id) }
  }

  async function renderAll(): Promise<string> {
    const place = signal<Place | null>(seefeld)
    const session = createSession({
      place,
      weatherStore: store(),
      storage: memoryStorage(),
      library,
      waxBox: signal([]),
      clock: () => Date.parse('2026-12-14T14:10:00Z'),
      fetchFn: vi.fn(async () => new Response(JSON.stringify(FIXTURES.seefeld!.response))),
    })
    await new Promise((r) => setTimeout(r, 0))
    const places = createPlacesModel({ store: createPlaceStore(memoryStorage()), language: () => lang.value })
    const box = createWaxBoxModel(memoryStorage(), library)
    box.editing.value = true
    return [
      renderToString(<PlacePicker model={places} />),
      renderToString(<ResultScreen session={session} place={seefeld} library={library} />),
      renderToString(<WaxBoxScreen model={box} library={library} />),
    ].join('\n')
  }

  it('show German text and none of the English UI strings', async () => {
    lang.value = 'de'
    const html = await renderAll()
    expect(html).toContain('Gleitwachs')
    expect(html).toContain('Steigwachs')
    expect(html).toContain('Warum dieses Wachs?')
    expect(html).toContain('Schätzungen aus Wettermodellen und öffentlichen Produktdaten. Keine Gewähr. Auf Schnee testen.')
    expect(html).toContain('Deine Wachsbox')
    expect(html).toContain('KX Klister')
    expect(html).toContain('Ort suchen')

    // Swix quotes stay English on purpose; everything else must be German. Phrases only: single words like
    // "transformed" also occur in product data.
    // Unverified-product notes are data, shown in English and marked "Hinweis auf Englisch".
    const ui = html.replace(/<blockquote[^]*?<\/blockquote>/g, '').replace(/Hinweis auf Englisch\): [^<]*/g, '')
    const de = new Map(leaves(DICTIONARY.de))
    const english = leaves(DICTIONARY.en).filter(([path, text]) => text.includes(' ') && text.length > 6 && de.get(path) !== text)
    expect(english.length).toBeGreaterThan(40)
    for (const [path, text] of english) expect(ui, `English "${text}" (${path}) on a German screen`).not.toContain(text)
  })

  it('keep Swix quotes in English, marked as such', async () => {
    lang.value = 'de'
    const html = await renderAll()
    expect(html).toMatch(/<blockquote lang="en">“[A-Z][^”]+”/)
    expect(html).toContain('englisches Original')
    expect(html).not.toContain('original English')
  })

  it('format numbers and times the German way', async () => {
    lang.value = 'de'
    const html = await renderAll()
    expect(html).toMatch(/Mo\., 16:00/)
    expect(html).toMatch(/-?\d+,\d °C|[+-]\d+ °C bis/)
  })
})
