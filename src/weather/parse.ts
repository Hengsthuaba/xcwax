import { EXPECTED_UNITS, HOURLY_VARIABLES, type HourlyVariable } from './request.ts'

/** One hour of weather. `null` where Open-Meteo has no value (e.g. snow depth in some models). */
export interface WeatherHour {
  /** Start of the hour, Unix milliseconds (UTC). */
  time: number
  temperatureC: number | null
  relativeHumidityPct: number | null
  dewPointC: number | null
  precipitationMm: number | null
  rainMm: number | null
  snowfallCm: number | null
  snowDepthM: number | null
  cloudCoverPct: number | null
  shortwaveRadiationWm2: number | null
}

/** A parsed forecast response: the hourly series for one place, oldest hour first. */
export interface WeatherSeries {
  latitude: number
  longitude: number
  /** The elevation Open-Meteo downscaled to: the trail elevation we sent. */
  elevation: number
  timezone: string
  utcOffsetSeconds: number
  hours: WeatherHour[]
}

const FIELD: Record<HourlyVariable, Exclude<keyof WeatherHour, 'time'>> = {
  temperature_2m: 'temperatureC',
  relative_humidity_2m: 'relativeHumidityPct',
  dew_point_2m: 'dewPointC',
  precipitation: 'precipitationMm',
  rain: 'rainMm',
  snowfall: 'snowfallCm',
  snow_depth: 'snowDepthM',
  cloud_cover: 'cloudCoverPct',
  shortwave_radiation: 'shortwaveRadiationWm2',
}

export class WeatherResponseError extends Error {
  override name = 'WeatherResponseError'
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * Parses an Open-Meteo forecast response (requested with `timeformat=unixtime`).
 * Hand-written rather than zod so the app bundle stays small; throws a
 * WeatherResponseError on anything unexpected, including changed units.
 */
export function parseForecast(raw: unknown): WeatherSeries {
  const fail = (message: string): never => {
    throw new WeatherResponseError(message)
  }
  if (!isRecord(raw)) return fail('response is not an object')
  if (raw.error === true) return fail(`Open-Meteo error: ${String(raw.reason ?? 'no reason given')}`)

  const { latitude, longitude, elevation, timezone, utc_offset_seconds: utcOffsetSeconds, hourly, hourly_units: units } = raw
  if (!isNumber(latitude) || !isNumber(longitude)) fail('missing coordinates')
  if (!isNumber(elevation)) fail('missing elevation')
  if (typeof timezone !== 'string') fail('missing timezone')
  if (!isNumber(utcOffsetSeconds)) fail('missing utc_offset_seconds')
  if (!isRecord(hourly) || !isRecord(units)) return fail('missing hourly data')

  const time = hourly.time
  if (!Array.isArray(time) || time.length === 0 || !time.every(isNumber)) {
    return fail('hourly.time must be a non-empty list of Unix seconds (timeformat=unixtime)')
  }
  for (let i = 1; i < time.length; i++) {
    if (time[i]! - time[i - 1]! !== 3600) fail(`hourly.time is not hourly at index ${i}`)
  }

  const columns = {} as Record<HourlyVariable, (number | null)[]>
  for (const variable of HOURLY_VARIABLES) {
    const column = hourly[variable]
    if (!Array.isArray(column)) return fail(`missing hourly.${variable}`)
    if (column.length !== time.length) fail(`hourly.${variable} has ${column.length} values for ${time.length} hours`)
    if (!column.every((v) => v === null || isNumber(v))) fail(`hourly.${variable} has a non-numeric value`)
    if (units[variable] !== EXPECTED_UNITS[variable]) {
      fail(`hourly.${variable} is in ${String(units[variable])}, expected ${EXPECTED_UNITS[variable]}`)
    }
    columns[variable] = column as (number | null)[]
  }

  const hours = time.map((t, i) => {
    const hour = { time: t * 1000 } as WeatherHour
    for (const variable of HOURLY_VARIABLES) hour[FIELD[variable]] = columns[variable][i] ?? null
    return hour
  })

  return {
    latitude: latitude as number,
    longitude: longitude as number,
    elevation: elevation as number,
    timezone: timezone as string,
    utcOffsetSeconds: utcOffsetSeconds as number,
    hours,
  }
}
