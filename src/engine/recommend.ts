import type { SnowClass, WaxLibrary } from '../data/schema.ts'
import type { WeatherHour } from '../weather/parse.ts'
import { classify, type Classification } from './classifier.ts'
import { makeBox, matchGlide, matchGrip, type GripResult, type MatchResult, type Technique } from './match.ts'
import { THRESHOLDS, type Thresholds } from './thresholds.ts'

/** One-off corrections by the skier (spec §4.5). Dropped by the app when place or ski time changes; never saved. */
export interface Overrides {
  temperatureC?: number
  snowClass?: SnowClass
}

export interface RecommendInput {
  hours: WeatherHour[]
  /** Start of the ski-time hour, Unix ms. */
  skiTime: number
  /** Current time, Unix ms. */
  now: number
  technique: Technique
  /** Owned product ids; empty means "match the whole library" (spec §4.4). */
  waxBox: readonly string[]
  overrides?: Overrides
  library: WaxLibrary
  thresholds?: Thresholds
}

export interface Recommendation {
  /** What the weather says, always computed, also under overrides. */
  classification: Classification
  /** The class matched on, and whether the skier chose it. */
  snowClass: SnowClass
  snowClassChosenByUser: boolean
  /** The temperature matched on (raw 0.1 °C, ADR 0003), and whether the skier set it. */
  temperatureC: number
  temperatureSetByUser: boolean
  /** Any override is active: show the "adjusted" badge with reset. */
  adjusted: boolean
  /** Temperature override at ≥ 0 °C on New or Transformed snow: hint that the snow may be wet. */
  mayBeWet: boolean
  /** No product in the wax box: matched against the whole library; show the set-up banner. */
  waxBoxEmpty: boolean
  glide: MatchResult
  /** Classic only. */
  grip: GripResult | null
}

/** `recommend(weather, skiTime, technique, waxBox, overrides, library)` from spec §4. Pure. */
export function recommend({ hours, skiTime, now, technique, waxBox, overrides = {}, library, thresholds = THRESHOLDS }: RecommendInput): Recommendation {
  const classification = classify({ hours, skiTime, now, thresholds })
  const snowClass = overrides.snowClass ?? classification.snowClass
  const temperatureC = overrides.temperatureC ?? classification.evidence.skiTimeAirC
  const temperatureSetByUser = overrides.temperatureC !== undefined
  const box = makeBox(waxBox, library)

  return {
    classification,
    snowClass,
    snowClassChosenByUser: overrides.snowClass !== undefined,
    temperatureC,
    temperatureSetByUser,
    adjusted: overrides.snowClass !== undefined || temperatureSetByUser,
    mayBeWet: temperatureSetByUser && temperatureC >= thresholds.wetMinAirC && (snowClass === 'new' || snowClass === 'transformed'),
    waxBoxEmpty: box.empty,
    glide: matchGlide(library, temperatureC, box),
    grip: technique === 'classic' ? matchGrip(library, snowClass, temperatureC, box) : null,
  }
}
