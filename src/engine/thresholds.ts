/**
 * Every number the classifier uses (spec §4.1). These are app heuristics,
 * not from Swix, and the UI labels them so (Q7). Tune them here only.
 */
export const THRESHOLDS = {
  /** History considered before ski time. */
  historyDays: 21,
  /** Significant snowfall: at least this much snow within the window below. */
  significantSnowfallCm: 5,
  significantSnowfallWindowH: 24,
  /** New snow: the last significant snowfall ended at most this long before ski time. */
  newSnowMaxAgeH: 72,
  /** Thaw: air at or above this for at least thawMinHours consecutive hours… */
  thawMinAirC: 0.5,
  thawMinHours: 3,
  /** …or at least this much rain in one hour. */
  thawRainMm: 1,
  /** Refreeze after a thaw: air at or below this for at least refreezeMinHours consecutive hours. */
  refreezeMaxAirC: -2,
  refreezeMinHours: 6,
  /** Air at or above this at ski time means wet snow. */
  wetMinAirC: 0,
  /** Humid air near 0 °C flag: relative humidity at or above this, with air in [humidMinAirC, humidMaxAirC]. */
  humidMinPct: 80,
  humidMinAirC: -2,
  humidMaxAirC: 1,
  /** Little natural snow flag: model snow depth below this. */
  littleSnowDepthCm: 5,
} as const

export type Thresholds = { readonly [K in keyof typeof THRESHOLDS]: number }

/** What the UI shows next to any of these numbers. */
export const THRESHOLD_LABEL = 'app heuristic, not from Swix'
