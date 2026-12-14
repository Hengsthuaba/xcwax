/**
 * Open-Meteo Forecast API request (spec §3): one call per place, 21 days of
 * history plus 3 days of forecast, downscaled to the trail elevation.
 */

export const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast'

export const PAST_DAYS = 21
export const FORECAST_DAYS = 3

/** Hourly variables we request, in the order of spec §3. */
export const HOURLY_VARIABLES = [
  'temperature_2m',
  'relative_humidity_2m',
  'dew_point_2m',
  'precipitation',
  'rain',
  'snowfall',
  'snow_depth',
  'cloud_cover',
  'shortwave_radiation',
] as const

export type HourlyVariable = (typeof HOURLY_VARIABLES)[number]

/** The units Open-Meteo returns by default; the parser rejects anything else. */
export const EXPECTED_UNITS: Record<HourlyVariable, string> = {
  temperature_2m: '°C',
  relative_humidity_2m: '%',
  dew_point_2m: '°C',
  precipitation: 'mm',
  rain: 'mm',
  snowfall: 'cm',
  snow_depth: 'm',
  cloud_cover: '%',
  shortwave_radiation: 'W/m²',
}

export interface WeatherLocation {
  latitude: number
  longitude: number
  /** Trail elevation in metres; Open-Meteo downscales temperatures to it. */
  trailElevation: number
}

/** Builds the forecast URL for a place. Times come back as Unix seconds, so DST never makes an hour ambiguous. */
export function buildForecastUrl({ latitude, longitude, trailElevation }: WeatherLocation): string {
  if (!(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) {
    throw new RangeError(`invalid coordinates ${latitude}, ${longitude}`)
  }
  if (!Number.isFinite(trailElevation)) throw new RangeError(`invalid trail elevation ${trailElevation}`)

  const params = new URLSearchParams({
    // 4 decimals is about 10 m: more precision only reveals more about the skier.
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    elevation: String(Math.round(trailElevation)),
    hourly: HOURLY_VARIABLES.join(','),
    past_days: String(PAST_DAYS),
    forecast_days: String(FORECAST_DAYS),
    timezone: 'auto',
    timeformat: 'unixtime',
  })
  return `${FORECAST_ENDPOINT}?${params}`
}
