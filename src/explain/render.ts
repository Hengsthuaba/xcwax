import type { SnowClass } from '../data/schema.ts'
import { POINT_TOLERANCE_C } from '../engine/match.ts'
import type { ConditionReason, Explanation, MatchReason, NamedProduct, Quote, SnowReason, WaxReason } from './reasons.ts'

export type Lang = 'en' | 'de'

/** A quote shown as-is, in its original language, with its source link. */
export interface RenderedQuote {
  text: string
  url: string
  /** e.g. "Swix product page, original English". */
  label: string
  /** The quote's own language, for the `lang` attribute: Swix text is never translated. */
  lang: 'en' | 'no'
}

export interface RenderedLine {
  text: string
  quotes: RenderedQuote[]
  /** The line rests on an app threshold: the UI adds `heuristicLabel(lang)`. */
  heuristic: boolean
}

export interface RenderedExplanation {
  conditions: RenderedLine[]
  glide: RenderedLine[]
  grip: RenderedLine[] | null
}

const LOCALE: Record<Lang, string> = { en: 'en-GB', de: 'de-DE' }

const num = (lang: Lang, x: number, signed = false) =>
  new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: 1, signDisplay: signed ? 'exceptZero' : 'auto' }).format(x)
/** A temperature with sign, e.g. "-2.5 °C" / "-2,5 °C", "+1 °C", "0 °C". */
const degC = (lang: Lang, x: number) => `${num(lang, x, true)} °C`

/** Shared words per language. Whole sentences sit in the render functions, always as an EN/DE pair. */
const STRINGS = {
  en: {
    heuristic: 'app heuristic, not from Swix',
    snowClass: { new: 'new snow', transformed: 'transformed snow', wet: 'wet snow', icy: 'icy snow' } satisfies Record<SnowClass, string>,
    /** After "for" / "für" (German accusative). */
    snowClassFor: { new: 'new snow', transformed: 'transformed snow', wet: 'wet snow', icy: 'icy snow' } satisfies Record<SnowClass, string>,
    notInBox: 'not in your box',
    quoteFrom: {
      description: 'Swix product page',
      name: 'Swix product name',
      specs: 'Swix product spec table',
    },
    original: { en: 'original English', no: 'original Norwegian' },
    hoursAgo: (h: number) => (h <= 0 ? 'at ski time' : h >= 48 ? `${Math.round(h / 24)} days before ski time` : `${h} h before ski time`),
    and: 'and',
  },
  de: {
    heuristic: 'App-Faustregel, nicht von Swix',
    snowClass: { new: 'Neuschnee', transformed: 'umgewandelter Schnee', wet: 'Nassschnee', icy: 'vereister Schnee' } satisfies Record<SnowClass, string>,
    snowClassFor: { new: 'Neuschnee', transformed: 'umgewandelten Schnee', wet: 'Nassschnee', icy: 'vereisten Schnee' } satisfies Record<SnowClass, string>,
    notInBox: 'nicht in deiner Wachsbox',
    quoteFrom: {
      description: 'Swix-Produktseite',
      name: 'Swix-Produktname',
      specs: 'Swix-Datenblatt',
    },
    original: { en: 'englisches Original', no: 'norwegisches Original' },
    hoursAgo: (h: number) => (h <= 0 ? 'zur Skizeit' : h >= 48 ? `${Math.round(h / 24)} Tage vor der Skizeit` : `${h} h vor der Skizeit`),
    and: 'und',
  },
} as const

export const heuristicLabel = (lang: Lang) => STRINGS[lang].heuristic

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function list(lang: Lang, items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} ${STRINGS[lang].and} ${items.at(-1)}`
}

const productName = (lang: Lang, p: NamedProduct) => (p.inBox ? p.name : `${p.name} (${STRINGS[lang].notInBox})`)
const products = (lang: Lang, ps: NamedProduct[]) => list(lang, ps.map((p) => productName(lang, p)))

function renderQuote(lang: Lang, q: Quote | null): RenderedQuote[] {
  if (!q) return []
  const s = STRINGS[lang]
  return [{ text: q.text, url: q.url, label: `${s.quoteFrom[q.from]}, ${s.original[q.lang]}`, lang: q.lang }]
}

const line = (text: string, heuristic = false, quotes: RenderedQuote[] = []): RenderedLine => ({ text, quotes, heuristic })

function snowText(lang: Lang, r: SnowReason, snowClass: SnowClass): string {
  const sc = STRINGS[lang].snowClass
  const ago = STRINGS[lang].hoursAgo
  const Class = cap(sc[snowClass])
  const thawCause = (cause: 'warmAir' | 'rain', t: { thawMinAirC: number; thawMinHours: number; thawRainMm: number }) =>
    lang === 'en'
      ? cause === 'warmAir'
        ? `air at ${degC(lang, t.thawMinAirC)} or warmer for ${t.thawMinHours} h or more`
        : `${num(lang, t.thawRainMm)} mm of rain or more in an hour`
      : cause === 'warmAir'
        ? `Luft mindestens ${t.thawMinHours} h lang bei ${degC(lang, t.thawMinAirC)} oder wärmer`
        : `mindestens ${num(lang, t.thawRainMm)} mm Regen in einer Stunde`

  switch (r.type) {
    case 'chosenByUser':
      if (lang === 'en') return r.weatherClass === r.snowClass ? `${Class}: chosen by you.` : `${Class}: chosen by you. The weather says ${sc[r.weatherClass]}.`
      return r.weatherClass === r.snowClass ? `${Class}: von dir gewählt.` : `${Class}: von dir gewählt. Laut Wetter: ${sc[r.weatherClass]}.`
    case 'airAtOrAboveZero':
      return lang === 'en'
        ? `${Class}: the air is ${degC(lang, r.airC)} at ski time, ${degC(lang, r.minAirC)} or warmer.`
        : `${Class}: Die Luft hat zur Skizeit ${degC(lang, r.airC)}, also ${degC(lang, r.minAirC)} oder wärmer.`
    case 'thawNotRefrozen':
      return lang === 'en'
        ? `${Class}: the snow thawed ${ago(r.thawHoursAgo)} (${thawCause(r.cause, r.t)}) and hasn't frozen hard since (${r.t.refreezeMinHours} h at ${degC(lang, r.t.refreezeMaxAirC)} or colder).`
        : `${Class}: Der Schnee ist ${ago(r.thawHoursAgo)} getaut (${thawCause(r.cause, r.t)}) und seitdem nicht hart gefroren (${r.t.refreezeMinHours} h bei ${degC(lang, r.t.refreezeMaxAirC)} oder kälter).`
    case 'thawRefrozen':
      return lang === 'en'
        ? `${Class}: the snow thawed ${ago(r.thawHoursAgo)} (${thawCause(r.cause, r.t)}), then froze hard from ${ago(r.refreezeHoursAgo)} (${r.t.refreezeMinHours} h or more at ${degC(lang, r.t.refreezeMaxAirC)} or colder).`
        : `${Class}: Der Schnee ist ${ago(r.thawHoursAgo)} getaut (${thawCause(r.cause, r.t)}) und ab ${ago(r.refreezeHoursAgo)} hart gefroren (mindestens ${r.t.refreezeMinHours} h bei ${degC(lang, r.t.refreezeMaxAirC)} oder kälter).`
    case 'recentSnowfall':
      return lang === 'en'
        ? `${Class}: ${num(lang, r.totalCm)} cm fell within ${r.t.significantSnowfallWindowH} h, ending ${ago(r.hoursAgo)}. Snow counts as new for ${r.t.newSnowMaxAgeH} h.`
        : `${Class}: ${num(lang, r.totalCm)} cm sind innerhalb von ${r.t.significantSnowfallWindowH} h gefallen, bis ${ago(r.hoursAgo)}. Schnee gilt ${r.t.newSnowMaxAgeH} h lang als neu.`
    case 'otherwise':
      if (r.lastSnowfallHoursAgo === null) {
        return lang === 'en' ? `${Class}: no thaw and no recent snowfall, so the snow has settled.` : `${Class}: kein Tauwetter und kein frischer Schneefall, der Schnee hat sich gesetzt.`
      }
      return lang === 'en'
        ? `${Class}: the last significant snowfall ended ${ago(r.lastSnowfallHoursAgo)}, more than ${r.t.newSnowMaxAgeH} h ago, and the snow hasn't thawed since.`
        : `${Class}: Der letzte nennenswerte Schneefall endete ${ago(r.lastSnowfallHoursAgo)}, vor mehr als ${r.t.newSnowMaxAgeH} h, und der Schnee ist seitdem nicht getaut.`
  }
}

function renderCondition(lang: Lang, r: ConditionReason): RenderedLine {
  const sc = STRINGS[lang].snowClass
  const en = lang === 'en'
  switch (r.type) {
    case 'temperature':
      if (r.setByUser) {
        return line(en ? `Temperature set by you: ${degC(lang, r.airC)}. The snow class still comes from the weather.` : `Temperatur von dir gesetzt: ${degC(lang, r.airC)}. Die Schneeart kommt weiter aus dem Wetter.`)
      }
      return line(
        en
          ? `Air temperature at ski time: ${degC(lang, r.airC)}, in the shade at 2 m (Open-Meteo, adjusted to trail elevation). Wax ranges are matched to it without rounding.`
          : `Lufttemperatur zur Skizeit: ${degC(lang, r.airC)}, im Schatten in 2 m Höhe (Open-Meteo, auf die Loipenhöhe umgerechnet). Die Wachsbereiche werden ohne Runden damit verglichen.`,
      )
    case 'snowClass':
      return line(snowText(lang, r.reason, r.snowClass), r.reason.type !== 'chosenByUser')
    case 'forecastDependent':
      return line(en ? `This rests on forecast snowfall. Without it, the snow would be ${sc[r.withoutForecast]}.` : `Das beruht auf vorhergesagtem Schneefall. Ohne ihn wäre es ${sc[r.withoutForecast]}.`)
    case 'noSignificantSnowfall':
      return line(
        en
          ? `No significant snowfall (${num(lang, r.minCm)} cm or more within 24 h) in the last ${r.days} days.`
          : `Kein nennenswerter Schneefall (mindestens ${num(lang, r.minCm)} cm in 24 h) in den letzten ${r.days} Tagen.`,
        true,
      )
    case 'flag':
      if (r.flag === 'fallingSnow') {
        return line(en ? 'Falling snow at ski time: hard wax near 0 °C may ice up.' : 'Schneefall zur Skizeit: Hartwachs kann um 0 °C stollen.')
      }
      if (r.flag === 'humidNearZero') {
        return line(
          en ? `Humid air near 0 °C (${num(lang, r.humidityPct)} % humidity): hard wax may not grip well.` : `Feuchte Luft um 0 °C (${num(lang, r.humidityPct)} % Luftfeuchte): Hartwachs greift dann oft schlecht.`,
          true,
          renderQuote(lang, r.quote),
        )
      }
      return line(
        en
          ? `Little natural snow: the weather model sees ${num(lang, r.snowDepthCm)} cm. Machine-made trails behave like transformed or icy snow.`
          : `Wenig Naturschnee: Das Wettermodell sieht ${num(lang, r.snowDepthCm)} cm. Kunstschnee-Loipen verhalten sich wie umgewandelter oder vereister Schnee.`,
        true,
      )
    case 'mayBeWet':
      return line(en ? `At ${degC(lang, r.airC)} the snow may be wet. If it is, choose wet snow.` : `Bei ${degC(lang, r.airC)} kann der Schnee nass sein. Wenn ja, wähle Nassschnee.`)
    case 'waxBoxEmpty':
      return line(
        en
          ? 'Your wax box is empty, so every Swix wax the app knows is shown. Set up your wax box to see only yours.'
          : 'Deine Wachsbox ist leer, darum zeigt die App alle Swix-Wachse, die sie kennt. Richte deine Wachsbox ein, um nur deine zu sehen.',
      )
  }
}

function renderMatch(lang: Lang, r: MatchReason): RenderedLine {
  const en = lang === 'en'
  const name = productName(lang, r.product)
  const forWhat = r.rangeFor === 'glide' ? '' : en ? ` for ${STRINGS[lang].snowClassFor[r.rangeFor]}` : ` für ${STRINGS[lang].snowClassFor[r.rangeFor]}`
  const parts: string[] = []
  if (r.viaPointTolerance) {
    const p = r.range.min
    parts.push(
      en
        ? `${name}: ${degC(lang, p)}${forWhat}. Swix gives one temperature, so the app counts ${degC(lang, p - POINT_TOLERANCE_C)} to ${degC(lang, p + POINT_TOLERANCE_C)}; ${degC(lang, r.airC)} is inside.`
        : `${name}: ${degC(lang, p)}${forWhat}. Swix nennt eine Temperatur, die App rechnet ${degC(lang, p - POINT_TOLERANCE_C)} bis ${degC(lang, p + POINT_TOLERANCE_C)}; ${degC(lang, r.airC)} liegt darin.`,
    )
  } else {
    parts.push(
      en
        ? `${name}: ${degC(lang, r.range.min)} to ${degC(lang, r.range.max)}${forWhat}, which includes ${degC(lang, r.airC)}.`
        : `${name}: ${degC(lang, r.range.min)} bis ${degC(lang, r.range.max)}${forWhat}, das schließt ${degC(lang, r.airC)} ein.`,
    )
  }
  if (r.klisterSnow) {
    const cls = STRINGS[lang].snowClassFor[r.klisterSnow.snowClass]
    parts.push(
      r.klisterSnow.quote
        ? en ? `Swix names it for ${cls}.` : `Swix nennt ihn für ${cls}.`
        : en ? 'Its text names no snow type, so it counts for wet and icy snow by its temperature range alone.' : 'Sein Text nennt keine Schneeart, darum zählt er allein nach dem Temperaturbereich für Nass- und vereisten Schnee.',
    )
  }
  if (r.unverified) parts.push(en ? `Not verified on the Swix page: ${r.unverified.note}` : `Nicht auf der Swix-Seite bestätigt (Hinweis auf Englisch): ${r.unverified.note}`)
  return line(parts.join(' '), r.viaPointTolerance, [...renderQuote(lang, r.quote), ...renderQuote(lang, r.klisterSnow?.quote ?? null)])
}

function renderWax(lang: Lang, r: WaxReason): RenderedLine {
  const en = lang === 'en'
  switch (r.type) {
    case 'match':
      return renderMatch(lang, r)
    case 'ifSlips':
    case 'ifIces': {
      const owned = r.products.some((p) => p.inBox)
      const warmer = r.type === 'ifSlips'
      if (en) {
        return line(`If it ${warmer ? 'slips' : 'ices'}: ${products(lang, r.products)}, the next ${warmer ? 'warmer' : 'colder'} wax${owned ? ' in your box' : ''}.`)
      }
      return line(`Wenn es ${warmer ? 'rutscht' : 'stollt'}: ${products(lang, r.products)}, das nächst${warmer ? 'wärmere' : 'kältere'} Wachs${owned ? ' in deiner Box' : ''}.`)
    }
    case 'binder': {
      const names = products(lang, r.products.map((p) => p.product))
      const alts = r.alternatives.length > 0 ? products(lang, r.alternatives.map((p) => p.product)) : ''
      const quotes = [...r.products, ...r.alternatives].flatMap((p) => renderQuote(lang, p.quote))
      if (r.rule === 'baseKlister') {
        return line(
          en ? `Base klister first, always under klister: ${names}.${alts ? ` Or: ${alts}.` : ''}` : `Zuerst Grundklister, immer unter Klister: ${names}.${alts ? ` Oder: ${alts}.` : ''}`,
          false,
          quotes,
        )
      }
      if (r.rule === 'transformedCold') {
        return line(
          en ? `Binder recommended on transformed snow at ${degC(lang, r.maxAirC)} or colder: ${names}.` : `Grundwachs empfohlen auf umgewandeltem Schnee bei ${degC(lang, r.maxAirC)} oder kälter: ${names}.`,
          false,
          quotes,
        )
      }
      return line(en ? `Optional, for durability: ${names} as a first layer.` : `Optional, für mehr Haltbarkeit: ${names} als erste Schicht.`, false, quotes)
    }
    case 'noFit': {
      const owned = r.nearest.some((n) => n.inBox) || r.elsewhere.length > 0
      const head = owned
        ? en ? `Nothing in your wax box fits ${degC(lang, r.airC)}.` : `Nichts in deiner Wachsbox passt zu ${degC(lang, r.airC)}.`
        : en ? `No Swix wax the app knows fits ${degC(lang, r.airC)}.` : `Kein Swix-Wachs, das die App kennt, passt zu ${degC(lang, r.airC)}.`
      const nearest = r.nearest.map((n) =>
        en
          ? `${n.name} (${num(lang, n.distanceC)} °C outside its range, which is ${n.rangeIs})`
          : `${n.name} (${num(lang, n.distanceC)} °C außerhalb seines Bereichs, der ${n.rangeIs === 'colder' ? 'kälter' : 'wärmer'} ist)`,
      )
      const parts = [head]
      if (nearest.length > 0) parts.push(en ? `Closest: ${list(lang, nearest)}.` : `Am nächsten: ${list(lang, nearest)}.`)
      if (r.elsewhere.length > 0) parts.push(en ? `Would fit: ${products(lang, r.elsewhere)}.` : `Würde passen: ${products(lang, r.elsewhere)}.`)
      return line(parts.join(' '))
    }
  }
}

export function render(reason: ConditionReason | WaxReason, lang: Lang): RenderedLine {
  switch (reason.type) {
    case 'match':
    case 'ifSlips':
    case 'ifIces':
    case 'binder':
    case 'noFit':
      return renderWax(lang, reason)
    default:
      return renderCondition(lang, reason)
  }
}

export function renderExplanation(e: Explanation, lang: Lang): RenderedExplanation {
  return {
    conditions: e.conditions.map((r) => render(r, lang)),
    glide: e.glide.map((r) => render(r, lang)),
    grip: e.grip?.map((r) => render(r, lang)) ?? null,
  }
}
