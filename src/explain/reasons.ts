import type { Product, Range, SnowClass } from '../data/schema.ts'
import { HUMID_FLAG_QUOTE, type ClassRule, type WarningFlag } from '../engine/classifier.ts'
import { BINDER_RULES, type BinderLine, type BinderOption, type GripResult, type MatchResult, type NearOption, type Option } from '../engine/match.ts'
import type { Recommendation } from '../engine/recommend.ts'
import type { Thresholds } from '../engine/thresholds.ts'
import { THRESHOLDS } from '../engine/thresholds.ts'

/** A Swix sentence (or name / spec-table text) with where it comes from. Shown in its original language. */
export interface Quote {
  text: string
  url: string
  productId: string
  /** Description text unless the range came from the product name or the spec table (ADR 0002). */
  from: 'description' | 'name' | 'specs'
  lang: 'en' | 'no'
}

/** A product as an explanation names it. */
export interface NamedProduct {
  id: string
  name: string
  inBox: boolean
}

/** Why the snow class is what it is (spec §4.1). Thresholds are app heuristics. */
export type SnowReason =
  | { type: 'chosenByUser'; snowClass: SnowClass; weatherClass: SnowClass }
  | { type: 'airAtOrAboveZero'; airC: number; minAirC: number }
  | { type: 'thawNotRefrozen'; thawHoursAgo: number; cause: 'warmAir' | 'rain'; t: Thresholds }
  | { type: 'thawRefrozen'; thawHoursAgo: number; refreezeHoursAgo: number; cause: 'warmAir' | 'rain'; t: Thresholds }
  | { type: 'recentSnowfall'; totalCm: number; hoursAgo: number; t: Thresholds }
  | { type: 'otherwise'; lastSnowfallHoursAgo: number | null; t: Thresholds }

/** Lines about the conditions, shown above the waxes. */
export type ConditionReason =
  | { type: 'temperature'; airC: number; setByUser: boolean }
  | { type: 'snowClass'; snowClass: SnowClass; reason: SnowReason }
  | { type: 'forecastDependent'; withoutForecast: SnowClass }
  | { type: 'noSignificantSnowfall'; days: number; minCm: number }
  | { type: 'flag'; flag: 'fallingSnow' }
  | { type: 'flag'; flag: 'humidNearZero'; humidityPct: number; quote: Quote | null }
  | { type: 'flag'; flag: 'littleNaturalSnow'; snowDepthCm: number; minCm: number }
  | { type: 'mayBeWet'; airC: number }
  | { type: 'waxBoxEmpty' }

/** Why a product is shown. */
export interface MatchReason {
  type: 'match'
  product: NamedProduct
  /** What the range is for: a snow class for grip waxes, `glide` for glide waxes. */
  rangeFor: SnowClass | 'glide'
  range: { min: number; max: number }
  airC: number
  viaPointTolerance: boolean
  /** The range's source sentence; null only for unverified products. */
  quote: Quote | null
  /** Klisters: the sentence naming the snow class, or null when the text names no snow type. */
  klisterSnow: { snowClass: SnowClass; quote: Quote | null } | null
  /** The product's data couldn't all be traced to its page; `note` says what. */
  unverified: { note: string } | null
}

export type WaxReason =
  | MatchReason
  | { type: 'ifSlips' | 'ifIces'; products: NamedProduct[] }
  | {
      type: 'binder'
      rule: BinderLine['rule']
      level: BinderLine['level']
      products: { product: NamedProduct; quote: Quote | null }[]
      alternatives: { product: NamedProduct; quote: Quote | null }[]
      maxAirC: number
    }
  | { type: 'noFit'; airC: number; nearest: (NamedProduct & { distanceC: number; rangeIs: NearOption['rangeIs'] })[]; elsewhere: NamedProduct[] }

export interface Explanation {
  conditions: ConditionReason[]
  glide: WaxReason[]
  /** Null for skate. */
  grip: WaxReason[] | null
}

const HOUR = 3_600_000

const named = (p: Product, inBox: boolean): NamedProduct => ({ id: p.id, name: p.name, inBox })

function quote(p: Product, text: string | undefined, from: Quote['from'] = 'description'): Quote | null {
  return text ? { text, url: p.source.url, productId: p.id, from, lang: p.quoteLang ?? 'en' } : null
}

const rangeQuote = (p: Product, r: Range) => quote(p, r.quote, r.quoteFrom ?? 'description')

function matchReason(o: Option, rangeFor: MatchReason['rangeFor'], airC: number): MatchReason {
  const p = o.product
  let klisterSnow: MatchReason['klisterSnow'] = null
  if (p.kind === 'klister' && (rangeFor === 'wet' || rangeFor === 'icy')) {
    const tag = p.klisterSnow?.basis === 'description' ? p.klisterSnow.tags.find((t) => t.snowClass === rangeFor) : undefined
    klisterSnow = { snowClass: rangeFor, quote: tag ? quote(p, tag.quote) : null }
  }
  return {
    type: 'match',
    product: named(p, o.inBox),
    rangeFor,
    range: { min: o.range.min, max: o.range.max },
    airC,
    viaPointTolerance: o.viaPointTolerance,
    quote: rangeQuote(p, o.range),
    klisterSnow,
    unverified: p.unverified ? { note: p.note ?? '' } : null,
  }
}

function waxReasons(result: MatchResult, rangeFor: MatchReason['rangeFor'], airC: number): WaxReason[] {
  const reasons: WaxReason[] = result.options.map((o) => matchReason(o, rangeFor, airC))
  if (result.noFit) {
    reasons.push({
      type: 'noFit',
      airC,
      nearest: result.noFit.nearest.map((n) => ({ ...named(n.product, n.inBox), distanceC: n.distanceC, rangeIs: n.rangeIs })),
      elsewhere: result.noFit.elsewhere.map((o) => named(o.product, false)),
    })
  }
  return reasons
}

function gripReasons(grip: GripResult, snowClass: SnowClass, airC: number): WaxReason[] {
  const reasons = waxReasons(grip, snowClass, airC)
  const names = (list: Option[]) => list.map((o) => named(o.product, o.inBox))
  if (grip.ifSlips.length > 0) reasons.push({ type: 'ifSlips', products: names(grip.ifSlips) })
  if (grip.ifIces.length > 0) reasons.push({ type: 'ifIces', products: names(grip.ifIces) })
  if (grip.binder) {
    const withQuote = (list: BinderOption[]) => list.map((o) => ({ product: named(o.product, o.inBox), quote: quote(o.product, o.product.useQuote) }))
    reasons.push({
      type: 'binder',
      rule: grip.binder.rule,
      level: grip.binder.level,
      products: withQuote(grip.binder.options),
      alternatives: withQuote(grip.binder.alternatives),
      maxAirC: BINDER_RULES.transformedCold.maxAirC,
    })
  }
  return reasons
}

const hoursAgo = (skiTime: number, time: number) => Math.round((skiTime - time) / HOUR)

function snowReason(rec: Recommendation, skiTime: number, t: Thresholds): SnowReason {
  const c = rec.classification
  if (rec.snowClassChosenByUser) return { type: 'chosenByUser', snowClass: rec.snowClass, weatherClass: c.snowClass }
  const e = c.evidence
  const rule: ClassRule = c.rule
  switch (rule) {
    case 'airAtOrAboveZero':
      return { type: rule, airC: e.skiTimeAirC, minAirC: t.wetMinAirC }
    case 'thawNotRefrozen':
      return { type: rule, thawHoursAgo: hoursAgo(skiTime, e.thaw!.end), cause: e.thaw!.cause, t }
    case 'thawRefrozen':
      return { type: rule, thawHoursAgo: hoursAgo(skiTime, e.thaw!.end), refreezeHoursAgo: hoursAgo(skiTime, e.refreeze!.start), cause: e.thaw!.cause, t }
    case 'recentSnowfall':
      return { type: rule, totalCm: e.cover!.totalCm, hoursAgo: hoursAgo(skiTime, e.cover!.end), t }
    case 'otherwise':
      return { type: rule, lastSnowfallHoursAgo: e.cover ? hoursAgo(skiTime, e.cover.end) : null, t }
  }
}

export interface ExplainInput {
  recommendation: Recommendation
  /** Start of the ski-time hour, Unix ms, for "x h before ski time". */
  skiTime: number
  /** Needed for the humid-air flag's quote (V40's page). */
  products: readonly Product[]
  thresholds?: Thresholds
}

/** Turns a recommendation into structured "Why this wax?" reasons. Pure; render() turns them into text. */
export function explain({ recommendation: rec, skiTime, products, thresholds: t = THRESHOLDS }: ExplainInput): Explanation {
  const c = rec.classification
  const conditions: ConditionReason[] = [
    { type: 'temperature', airC: rec.temperatureC, setByUser: rec.temperatureSetByUser },
    { type: 'snowClass', snowClass: rec.snowClass, reason: snowReason(rec, skiTime, t) },
  ]
  if (c.withoutForecastSnow && !rec.snowClassChosenByUser) conditions.push({ type: 'forecastDependent', withoutForecast: c.withoutForecastSnow.snowClass })
  if (c.noSignificantSnowfall) conditions.push({ type: 'noSignificantSnowfall', days: t.historyDays, minCm: t.significantSnowfallCm })

  const flagReason = (flag: WarningFlag): ConditionReason => {
    if (flag === 'humidNearZero') {
      const v40 = products.find((p) => p.id === HUMID_FLAG_QUOTE.productId)
      return { type: 'flag', flag, humidityPct: c.evidence.skiTimeHumidityPct ?? 0, quote: v40 ? quote(v40, HUMID_FLAG_QUOTE.quote) : null }
    }
    if (flag === 'littleNaturalSnow') return { type: 'flag', flag, snowDepthCm: c.evidence.snowDepthCm ?? 0, minCm: t.littleSnowDepthCm }
    return { type: 'flag', flag }
  }
  conditions.push(...c.flags.map(flagReason))
  if (rec.mayBeWet) conditions.push({ type: 'mayBeWet', airC: rec.temperatureC })
  if (rec.waxBoxEmpty) conditions.push({ type: 'waxBoxEmpty' })

  return {
    conditions,
    glide: waxReasons(rec.glide, 'glide', rec.temperatureC),
    grip: rec.grip ? gripReasons(rec.grip, rec.snowClass, rec.temperatureC) : null,
  }
}
