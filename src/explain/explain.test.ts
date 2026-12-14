import { describe, expect, it } from 'vitest'
import { library } from '../data/library'
import type { SnowClass } from '../data/schema'
import { recommend, type Overrides } from '../engine/recommend'
import type { Technique } from '../engine/match'
import type { WeatherHour } from '../weather/parse'
import { explain, type MatchReason } from './reasons'
import { heuristicLabel, render, renderExplanation, type Lang, type RenderedLine } from './render'

const HOUR = 3_600_000
const SKI = Date.parse('2026-12-20T10:00:00Z')

/** 21 days at −5 °C, snow on the ground, plus edits by hours before ski time. */
function series(edit: (before: number) => Partial<WeatherHour> | void = () => {}): WeatherHour[] {
  return Array.from({ length: 21 * 24 + 1 }, (_, i) => {
    const time = SKI - (21 * 24 - i) * HOUR
    const base: WeatherHour = {
      time,
      temperatureC: -5,
      relativeHumidityPct: 70,
      dewPointC: -9,
      precipitationMm: 0,
      rainMm: 0,
      snowfallCm: 0,
      snowDepthM: 0.4,
      cloudCoverPct: 50,
      shortwaveRadiationWm2: 0,
    }
    return { ...base, ...edit((SKI - time) / HOUR) }
  })
}

interface Case {
  hours?: WeatherHour[]
  technique?: Technique
  waxBox?: string[]
  overrides?: Overrides
  now?: number
}
const explainCase = ({ hours = series(), technique = 'classic', waxBox = [], overrides = {}, now = SKI }: Case) =>
  explain({ recommendation: recommend({ hours, skiTime: SKI, now, technique, waxBox, overrides, library }), skiTime: SKI, products: library.products })

const texts = (lines: RenderedLine[] | null) => (lines ?? []).map((l) => l.text)
const matchFor = (e: ReturnType<typeof explainCase>, id: string) =>
  [...e.glide, ...(e.grip ?? [])].find((r): r is MatchReason => r.type === 'match' && r.product.id === id)

describe('conditions', () => {
  const newSnow = series((b) => (b >= 20 && b < 25 ? { snowfallCm: 2 } : undefined))

  it('explains new snow with the snowfall and its age, as a heuristic (EN and DE)', () => {
    const e = explainCase({ hours: newSnow })
    const en = render(e.conditions[1]!, 'en')
    expect(en.text).toBe('New snow: 10 cm fell within 24 h, ending 20 h before ski time. Snow counts as new for 72 h.')
    expect(en.heuristic).toBe(true)
    expect(render(e.conditions[1]!, 'de').text).toBe('Neuschnee: 10 cm sind innerhalb von 24 h gefallen, bis 20 h vor der Skizeit. Schnee gilt 72 h lang als neu.')
  })

  it('explains the temperature source and that it is not rounded', () => {
    const e = explainCase({ hours: series(() => ({ temperatureC: -2.5 })) })
    expect(render(e.conditions[0]!, 'en').text).toMatch(/^Air temperature at ski time: -2\.5 °C, in the shade at 2 m \(Open-Meteo/)
    expect(render(e.conditions[0]!, 'de').text).toMatch(/^Lufttemperatur zur Skizeit: -2,5 °C/)
  })

  it('icy snow names the thaw and the refreeze', () => {
    const hours = series((b) => (b <= 40 && b >= 37 ? { temperatureC: 2, rainMm: 2 } : b <= 36 && b >= 20 ? { temperatureC: -6 } : undefined))
    const line = render(explainCase({ hours }).conditions[1]!, 'en').text
    expect(line).toBe(
      'Icy snow: the snow thawed 37 h before ski time (air at +0.5 °C or warmer for 3 h or more), then froze hard from 36 h before ski time (6 h or more at -2 °C or colder).',
    )
  })

  it('snowfall up to the ski-time hour ends "at ski time"', () => {
    const e = explainCase({ hours: series((b) => (b <= 4 ? { snowfallCm: 1.2 } : undefined)) })
    expect(render(e.conditions[1]!, 'en').text).toMatch(/fell within 24 h, ending at ski time\./)
    expect(render(e.conditions[1]!, 'de').text).toMatch(/gefallen, bis zur Skizeit\./)
  })

  it('old events are counted in days', () => {
    const hours = series((b) => (b <= 200 && b >= 197 ? { temperatureC: 2 } : b < 197 ? { temperatureC: -1 } : undefined))
    expect(render(explainCase({ hours }).conditions[1]!, 'en').text).toMatch(/thawed 8 days before ski time/)
  })

  it('a snow-class override says "chosen by you" and is not a heuristic', () => {
    const e = explainCase({ hours: newSnow, overrides: { snowClass: 'wet' } })
    const en = render(e.conditions[1]!, 'en')
    expect(en.text).toBe('Wet snow: chosen by you. The weather says new snow.')
    expect(en.heuristic).toBe(false)
    expect(render(e.conditions[1]!, 'de').text).toBe('Nassschnee: von dir gewählt. Laut Wetter: Neuschnee.')
  })

  it('forecast snowfall, no significant snowfall, flags, may-be-wet and empty box each get a line', () => {
    const forecast = explainCase({ hours: series((b) => (b <= 10 && b >= 3 ? { snowfallCm: 1 } : undefined)), now: SKI - 14 * HOUR })
    expect(texts(renderExplanation(forecast, 'en').conditions)).toContain('This rests on forecast snowfall. Without it, the snow would be transformed snow.')

    const dry = renderExplanation(explainCase({ hours: series(() => ({ snowDepthM: 0.02 })) }), 'en').conditions
    expect(texts(dry)).toContain('No significant snowfall (5 cm or more within 24 h) in the last 21 days.')
    expect(texts(dry)).toContain('Little natural snow: the weather model sees 2 cm. Machine-made trails behave like transformed or icy snow.')
    expect(texts(dry)).toContain('Your wax box is empty, so every Swix wax the app knows is shown. Set up your wax box to see only yours.')

    const humid = explainCase({ hours: series((b) => (b === 0 ? { temperatureC: -1, relativeHumidityPct: 90, snowfallCm: 0.3 } : undefined)) })
    const lines = renderExplanation(humid, 'en').conditions
    expect(texts(lines)).toContain('Falling snow at ski time: hard wax near 0 °C may ice up.')
    const humidLine = lines.find((l) => l.text.startsWith('Humid air'))!
    expect(humidLine.quotes).toEqual([
      {
        text: 'Near 0°C, dry air and fresh snow are required.',
        url: library.products.find((p) => p.id === 'V40')!.source.url,
        label: 'Swix product page, original English',
        lang: 'en',
      },
    ])

    const wet = explainCase({ overrides: { temperatureC: 0.5 } })
    expect(texts(renderExplanation(wet, 'en').conditions)).toContain('At +0.5 °C the snow may be wet. If it is, choose wet snow.')
  })
})

describe('wax lines', () => {
  it('a match gives its range and quotes its Swix sentence with the page URL', () => {
    const e = explainCase({ waxBox: ['V40', 'PS7'] })
    const v40 = render(matchFor(e, 'V40')!, 'en')
    expect(v40.text).toBe('V40 Blue Extra: -10 °C to -3 °C for transformed snow, which includes -5 °C.')
    expect(v40.quotes[0]!.url).toMatch(/^https:\/\/swixsport\.com\//)
    expect(v40.quotes[0]!.label).toBe('Swix product page, original English')
    expect(render(matchFor(e, 'V40')!, 'de').text).toBe('V40 Blue Extra: -10 °C bis -3 °C für umgewandelten Schnee, das schließt -5 °C ein.')
    expect(render(matchFor(e, 'V40')!, 'de').quotes[0]!.label).toBe('Swix-Produktseite, englisches Original')
  })

  it('V50 at −0.5 °C says the ±0.5 °C tolerance is the app’s', () => {
    const hours = series((b) => (b >= 20 && b < 25 ? { snowfallCm: 2 } : b === 0 ? { temperatureC: -0.5 } : undefined))
    const line = render(matchFor(explainCase({ hours, waxBox: ['V50'] }), 'V50')!, 'en')
    expect(line.text).toBe('V50 Violet: 0 °C for new snow. Swix gives one temperature, so the app counts -0.5 °C to +0.5 °C; -0.5 °C is inside.')
    expect(line.heuristic).toBe(true)
  })

  it('labels quotes from the product name, the spec table and in Norwegian', () => {
    const label = (id: string, c: Case) => render(matchFor(explainCase(c), id)!, 'en').quotes[0]!.label
    expect(label('HS7', { waxBox: ['HS7'] })).toBe('Swix product name, original English')
    expect(label('PS10L', { hours: series(() => ({ temperatureC: 5 })), waxBox: ['PS10L'] })).toBe('Swix product spec table, original English')
    expect(label('VP55', { hours: series(() => ({ temperatureC: -1 })), waxBox: ['VP55'] })).toBe('Swix product page, original Norwegian')
  })

  it('klisters say which snow class Swix names them for, or that they count by temperature alone', () => {
    const icy = series((b) => (b <= 40 && b >= 37 ? { temperatureC: 2 } : b <= 36 && b >= 20 ? { temperatureC: -6 } : undefined))
    const e = explainCase({ hours: icy, waxBox: ['KX30', 'KX55'] })
    const kx30 = render(matchFor(e, 'KX30')!, 'en')
    expect(kx30.text).toMatch(/Swix names it for icy snow\.$/)
    expect(kx30.quotes).toHaveLength(2)
    expect(render(matchFor(e, 'KX55')!, 'en').text).toMatch(/counts for wet and icy snow by its temperature range alone\.$/)
  })

  it('an unverified product says so, with its note', () => {
    const e = explainCase({ hours: series(() => ({ temperatureC: 1 })), waxBox: ['KC60'] })
    const kc60 = render(matchFor(e, 'KC60')!, 'en')
    expect(kc60.text).toMatch(/Not verified on the Swix page: The page gives no range/)
    expect(kc60.quotes).toEqual([])
  })

  it('slip, ice, binder and no-fit lines', () => {
    const newSnow = series((b) => (b >= 20 && b < 25 ? { snowfallCm: 2 } : undefined))
    const grip = texts(renderExplanation(explainCase({ hours: newSnow, waxBox: ['V20', 'V30', 'V45', 'VG30'] }), 'en').grip)
    expect(grip).toContain('If it slips: V45 Violet Special, the next warmer wax in your box.')
    expect(grip).toContain('If it ices: V20 Green, the next colder wax in your box.')
    expect(grip).toContain('Optional, for durability: VG30 Base Wax Blue as a first layer.')

    const wet = series(() => ({ temperatureC: 2 }))
    const klister = renderExplanation(explainCase({ hours: wet, waxBox: ['KX65', 'KX30'] }), 'de').grip!
    const binder = klister.find((l) => l.text.startsWith('Zuerst Grundklister'))!
    expect(binder.text).toBe(
      'Zuerst Grundklister, immer unter Klister: KX20 Green Base Klister (nicht in deiner Wachsbox), KB20C Base Klister Spray 70 ml (nicht in deiner Wachsbox) und KB20-150C Base Klister Spray 150 ml (nicht in deiner Wachsbox). Oder: KX30 Blue Ice Klister.',
    )
    expect(binder.quotes.length).toBe(4)

    const cold = renderExplanation(explainCase({ hours: series(() => ({ temperatureC: -15 })), waxBox: ['V30', 'PS7'] }), 'en')
    expect(texts(cold.glide)).toEqual([
      'Nothing in your wax box fits -15 °C. Closest: PS7 Violet (7 °C outside its range, which is warmer). Would fit: PS Polar (not in your box), PS5 Turquoise (not in your box) and HS5 Turquoise (not in your box).',
    ])
  })

  it('skate has no grip lines', () => {
    expect(renderExplanation(explainCase({ technique: 'skate' }), 'en').grip).toBeNull()
  })
})

describe('every reason renders in both languages', () => {
  const classes: (SnowClass | undefined)[] = [undefined, 'new', 'transformed', 'wet', 'icy']
  const boxes = [[], ['V30', 'V40', 'KX30', 'KX65', 'PS7', 'HS8', 'VG35'], ['V05']]
  const cases: Case[] = []
  for (const t of [-20, -10, -3, -1, -0.5, 0, 1, 3]) for (const snowClass of classes) for (const waxBox of boxes) {
    cases.push({ hours: series((b) => (b >= 20 && b < 25 ? { snowfallCm: 2, temperatureC: t } : { temperatureC: t })), waxBox, overrides: snowClass ? { snowClass } : {} })
  }

  it.each(['en', 'de'] as Lang[])('%s: no empty text, no undefined or NaN, every quote linked', (lang) => {
    for (const c of cases) {
      const r = renderExplanation(explainCase(c), lang)
      for (const l of [...r.conditions, ...r.glide, ...(r.grip ?? [])]) {
        expect(l.text.length).toBeGreaterThan(10)
        expect(l.text).not.toMatch(/undefined|NaN|\[object|null/)
        for (const q of l.quotes) {
          expect(q.url).toMatch(/^https:\/\/swixsport\.com\//)
          expect(q.text.length).toBeGreaterThan(0)
        }
      }
    }
  })

  it('heuristic labels exist in both languages', () => {
    expect(heuristicLabel('en')).toBe('app heuristic, not from Swix')
    expect(heuristicLabel('de')).toBe('App-Faustregel, nicht von Swix')
  })
})
