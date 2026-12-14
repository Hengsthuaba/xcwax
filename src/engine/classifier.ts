import type { SnowClass } from '../data/schema.ts'
import type { WeatherHour } from '../weather/parse.ts'
import { THRESHOLDS, type Thresholds } from './thresholds.ts'

const HOUR = 3_600_000

/** Which step of spec §4.1 decided the snow class. */
export type ClassRule = 'airAtOrAboveZero' | 'thawNotRefrozen' | 'thawRefrozen' | 'recentSnowfall' | 'otherwise'

/** Warning flags never change the wax (spec §4.1). */
export type WarningFlag = 'fallingSnow' | 'humidNearZero' | 'littleNaturalSnow'

/** The Swix sentence the humid-air flag quotes, from V40's page (checked 2026-12-14). */
export const HUMID_FLAG_QUOTE = { productId: 'V40', quote: 'Near 0°C, dry air and fresh snow are required.' } as const

/** A run of hours, as Unix ms of the first and last hour start. */
export interface Span {
  start: number
  end: number
}

export interface Thaw extends Span {
  /** Warm air for thawMinHours, or one hour of rain at or above thawRainMm. */
  cause: 'warmAir' | 'rain'
}

/** The weather facts behind a classification, for "Why this wax?" (T09). */
export interface Evidence {
  skiTimeAirC: number
  skiTimeHumidityPct: number | null
  snowDepthCm: number | null
  /** The most recent significant snowfall: its 24 h total and its last snowing hour. */
  cover: { end: number; totalCm: number } | null
  /** The most recent thaw since cover, and the refreeze after it if there was one. */
  thaw: Thaw | null
  refreeze: Span | null
}

export interface Classification {
  snowClass: SnowClass
  rule: ClassRule
  flags: WarningFlag[]
  /** No significant snowfall in the history window: an explanation line, not a flag. */
  noSignificantSnowfall: boolean
  /**
   * Set when forecast snowfall decides the class: the class without it, for
   * the UI's one-tap switch. Null when the class rests on history alone.
   */
  withoutForecastSnow: { snowClass: SnowClass; rule: ClassRule } | null
  evidence: Evidence
}

export class ClassifierInputError extends Error {
  override name = 'ClassifierInputError'
}

/** Finds the runs of consecutive hours where `test` holds, at least `minHours` long. */
function runs(hours: WeatherHour[], test: (h: WeatherHour) => boolean, minHours: number): Span[] {
  const found: Span[] = []
  let start = -1
  hours.forEach((h, i) => {
    if (test(h)) {
      if (start < 0) start = i
    } else start = -1
    const last = i === hours.length - 1 || !test(hours[i + 1]!)
    if (start >= 0 && last && i - start + 1 >= minHours) found.push({ start: hours[start]!.time, end: h.time })
  })
  return found
}

interface Core {
  snowClass: SnowClass
  rule: ClassRule
  cover: Evidence['cover']
  thaw: Thaw | null
  refreeze: Span | null
}

/** Spec §4.1 steps 1–4 over the window ending at the ski-time hour (last element). */
function classifyWindow(window: WeatherHour[], t: Thresholds): Core {
  const skiHour = window.at(-1)!
  const skiTime = skiHour.time

  // Most recent significant snowfall: the last snowing hour whose trailing 24 h total reaches the threshold.
  let cover: Evidence['cover'] = null
  for (let i = window.length - 1; i >= 0 && !cover; i--) {
    if (!((window[i]!.snowfallCm ?? 0) > 0)) continue
    const from = window[i]!.time - (t.significantSnowfallWindowH - 1) * HOUR
    const totalCm = window.filter((h) => h.time >= from && h.time <= window[i]!.time).reduce((s, h) => s + (h.snowfallCm ?? 0), 0)
    if (totalCm >= t.significantSnowfallCm - 1e-9) cover = { end: window[i]!.time, totalCm: Math.round(totalCm * 10) / 10 }
  }

  // Since cover: hours after the cover's last snowing hour, or the whole window.
  const since = cover ? window.filter((h) => h.time > cover.end) : window
  const thaws: Thaw[] = [
    ...runs(since, (h) => h.temperatureC !== null && h.temperatureC >= t.thawMinAirC, t.thawMinHours).map((s) => ({ ...s, cause: 'warmAir' as const })),
    ...since.filter((h) => (h.rainMm ?? 0) >= t.thawRainMm).map((h) => ({ start: h.time, end: h.time, cause: 'rain' as const })),
  ]
  const thaw = thaws.reduce<Thaw | null>((latest, x) => (!latest || x.end > latest.end ? x : latest), null)
  const refreeze = thaw
    ? (runs(since.filter((h) => h.time > thaw.end), (h) => h.temperatureC !== null && h.temperatureC <= t.refreezeMaxAirC, t.refreezeMinHours)[0] ?? null)
    : null

  const base = { cover, thaw, refreeze }
  if (skiHour.temperatureC! >= t.wetMinAirC) return { snowClass: 'wet', rule: 'airAtOrAboveZero', ...base }
  if (thaw && !refreeze) return { snowClass: 'wet', rule: 'thawNotRefrozen', ...base }
  if (thaw && refreeze) return { snowClass: 'icy', rule: 'thawRefrozen', ...base }
  if (cover && skiTime - cover.end <= t.newSnowMaxAgeH * HOUR) return { snowClass: 'new', rule: 'recentSnowfall', ...base }
  return { snowClass: 'transformed', rule: 'otherwise', ...base }
}

export interface ClassifyInput {
  /** Hourly series, oldest first (from parseForecast). */
  hours: WeatherHour[]
  /** Start of the ski-time hour, Unix ms. */
  skiTime: number
  /** Current time, Unix ms: hours starting after it are forecast. */
  now: number
  thresholds?: Thresholds
}

/**
 * Sorts the snow surface at ski time into one of the four snow classes and
 * raises the warning flags (spec §4.1, ADR 0001). Pure: no I/O, no clock.
 * Forecast hours up to ski time count like history.
 */
export function classify({ hours, skiTime, now, thresholds: t = THRESHOLDS }: ClassifyInput): Classification {
  const skiIndex = hours.findIndex((h) => h.time === skiTime)
  if (skiIndex < 0) throw new ClassifierInputError('ski time is not an hour of the weather series')
  const skiHour = hours[skiIndex]!
  if (skiHour.temperatureC === null) throw new ClassifierInputError('no air temperature at ski time')

  const windowStart = skiTime - t.historyDays * 24 * HOUR
  const window = hours.slice(0, skiIndex + 1).filter((h) => h.time > windowStart)

  const core = classifyWindow(window, t)
  const noForecastSnow = classifyWindow(
    window.map((h) => (h.time > now ? { ...h, snowfallCm: 0 } : h)),
    t,
  )
  const forecastDecides = noForecastSnow.snowClass !== core.snowClass

  const before = hours[skiIndex - 1]
  const snowDepthCm = skiHour.snowDepthM === null ? null : Math.round(skiHour.snowDepthM * 1000) / 10
  const flags: WarningFlag[] = []
  if ((skiHour.snowfallCm ?? 0) > 0 || (before?.snowfallCm ?? 0) > 0) flags.push('fallingSnow')
  const humidity = skiHour.relativeHumidityPct
  if (humidity !== null && humidity >= t.humidMinPct && skiHour.temperatureC >= t.humidMinAirC && skiHour.temperatureC <= t.humidMaxAirC) {
    flags.push('humidNearZero')
  }
  if (snowDepthCm !== null && snowDepthCm < t.littleSnowDepthCm) flags.push('littleNaturalSnow')

  return {
    snowClass: core.snowClass,
    rule: core.rule,
    flags,
    noSignificantSnowfall: core.cover === null,
    withoutForecastSnow: forecastDecides ? { snowClass: noForecastSnow.snowClass, rule: noForecastSnow.rule } : null,
    evidence: {
      skiTimeAirC: skiHour.temperatureC,
      skiTimeHumidityPct: humidity,
      snowDepthCm,
      cover: core.cover,
      thaw: core.thaw,
      refreeze: core.refreeze,
    },
  }
}
