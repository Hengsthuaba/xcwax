import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { renderToString } from 'preact-render-to-string'
import { afterEach, describe, expect, it } from 'vitest'
import { DICTIONARY } from '../i18n/dictionary'
import { LANG_KEY, lang } from '../i18n/lang'
import { ELEVATION_ENDPOINT, GEOCODING_ENDPOINT } from '../places/api'
import { LAST_PLACE_KEY, PLACES_KEY } from '../places/store'
import { TECHNIQUE_KEY } from '../result/session'
import { WAX_BOX_KEY } from '../waxbox/model'
import { DB_NAME, openWeatherStore } from '../weather/cache'
import { FORECAST_ENDPOINT } from '../weather/request'
import { forgetEverything } from './forget'
import { AboutPage, PrivacyPage } from './LegalPages'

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

const STORAGE_KEYS = [PLACES_KEY, LAST_PLACE_KEY, WAX_BOX_KEY, TECHNIQUE_KEY, LANG_KEY]
const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')

describe('delete everything on this device', () => {
  it('removes every key the app writes and the weather cache, and nothing else', async () => {
    const storage = memoryStorage({ 'other.app': 'keep' })
    for (const key of STORAGE_KEYS) storage.setItem(key, 'x')
    const weather = openWeatherStore(indexedDB)
    await weather.put({ placeId: 'p', fetchedAt: 1, location: { latitude: 1, longitude: 2, elevation: 3 }, series: { hours: [], timeZone: 'UTC' } } as never)

    const removed = await forgetEverything(storage, indexedDB)
    expect(removed.sort()).toEqual([...STORAGE_KEYS].sort())
    expect(storage.getItem('other.app')).toBe('keep')
    expect(storage.length).toBe(1)
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain(DB_NAME)
    // The open cache let the delete through and still works afterwards, empty.
    expect(await weather.get('p')).toBeUndefined()
  })
})

describe('nothing is stored that the user didn’t choose', () => {
  it('starting the app writes no language or technique; changing them does', async () => {
    const { signal } = await import('@preact/signals')
    const { createSession } = await import('../result/session')
    const { library } = await import('../data/library')
    const { persistLang } = await import('../i18n/lang')
    const storage = memoryStorage()
    const fakeDocument = { documentElement: { lang: '' } }
    Object.assign(globalThis, { document: fakeDocument })
    try {
      const stopLang = persistLang(storage)
      const session = createSession({ place: signal(null), weatherStore: openWeatherStore(indexedDB), storage, library, waxBox: signal([]) })
      expect(storage.length).toBe(0)
      expect(fakeDocument.documentElement.lang).toBe('en')
      lang.value = 'de'
      session.technique.value = 'skate'
      expect(storage.getItem(LANG_KEY)).toBe('de')
      expect(storage.getItem(TECHNIQUE_KEY)).toBe('skate')
      expect(fakeDocument.documentElement.lang).toBe('de')
      stopLang()
      session.dispose()
    } finally {
      delete (globalThis as { document?: unknown }).document
    }
  })
})

describe('privacy promise matches the code', () => {
  it('the app only talks to its own host and Open-Meteo (CSP), as the privacy page says', () => {
    const csp = readFileSync('index.html', 'utf8').match(/connect-src ([^;]+);/)![1]!.split(/\s+/)
    expect(csp).toEqual(["'self'", 'https://api.open-meteo.com', 'https://geocoding-api.open-meteo.com'])
    for (const url of [FORECAST_ENDPOINT, GEOCODING_ENDPOINT, ELEVATION_ENDPOINT]) expect(csp).toContain(new URL(url).origin)
  })

  it.each(['en', 'de'] as const)('privacy page (%s) names both recipients, what they get, and what stays on the device', (l) => {
    lang.value = l
    const page = text(renderToString(<PrivacyPage />))
    const words =
      l === 'en'
        ? ['GitHub Pages', 'IP address', 'Open-Meteo', 'OpenMeteo GmbH', '4 decimals', 'trail elevation', 'the text you type', '90 days', 'no cookies, no analytics, no tracking', 'Use my location', 'saved places', 'wax box', 'weather']
        : ['GitHub Pages', 'IP-Adresse', 'Open-Meteo', 'OpenMeteo GmbH', '4 Nachkommastellen', 'Loipenhöhe', 'eingegebenen Text', '90 Tagen', 'keine Cookies, keine Analyse, kein Tracking', 'Meinen Standort verwenden', 'gespeicherte Orte', 'Wachsbox', 'Wetter']
    for (const w of words) expect(page, w).toContain(w)
    expect(page).toContain(DICTIONARY[l].legal.deleteAll)
    // The location button's label on the page is the one in the app.
    expect(page).toContain(DICTIONARY[l].place.useMyLocation)
  })

  it.each(['en', 'de'] as const)('about page (%s) has the disclaimer, attribution, trademark line and licence', (l) => {
    lang.value = l
    const html = renderToString(<AboutPage />)
    const page = text(html)
    expect(page).toContain(DICTIONARY[l].result.disclaimer)
    expect(page).toContain(DICTIONARY[l].footer)
    expect(page).toContain('CC BY 4.0')
    expect(html).toContain('href="https://open-meteo.com/"')
    expect(html).toContain('href="https://creativecommons.org/licenses/by/4.0/"')
    expect(html).toContain('DATA-NOTICE.md')
    expect(html).toContain('/LICENSE')
  })

  it('German pages have German headings', () => {
    lang.value = 'de'
    const html = renderToString(<PrivacyPage />) + renderToString(<AboutPage />)
    for (const h of ['Datenschutz', 'Was auf deinem Gerät bleibt', 'Über xcwax', 'So entsteht die Empfehlung', 'Quellen']) expect(html).toContain(h)
    for (const h of ['Privacy</h2>', 'What stays on your device', 'How the recommendation works', 'Sources</h3>']) expect(html).not.toContain(h)
  })
})
