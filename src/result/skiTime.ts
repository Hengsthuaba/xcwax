import type { WeatherHour } from '../weather/parse.ts'

const HOUR = 3_600_000

/** How far ahead the ski time can be (spec §1). */
export const MAX_AHEAD_H = 48

/** The start of the next full hour after `now` (the default ski time). */
export function nextFullHour(now: number): number {
  return Math.floor(now / HOUR) * HOUR + HOUR
}

export interface SkiTimeOption {
  time: number
  /** Past the cached forecast: shown but disabled (spec §3, offline). */
  disabled: boolean
}

/** Ski times from the next full hour up to +48 h. */
export function skiTimeOptions(now: number, hours: readonly WeatherHour[]): SkiTimeOption[] {
  const last = hours.at(-1)?.time ?? -Infinity
  const first = nextFullHour(now)
  return Array.from({ length: MAX_AHEAD_H }, (_, i) => {
    const time = first + i * HOUR
    return { time, disabled: time > last }
  })
}

/** "Mon 14:00" in the place's time zone. */
export function formatHour(time: number, timeZone: string, locale = 'en-GB'): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(time)
}

/** "14:00" in the place's time zone. */
export function formatClock(time: number, timeZone: string, locale = 'en-GB'): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(time)
}
