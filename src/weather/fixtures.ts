import davos from './fixtures/davos.json'
import holmenkollen from './fixtures/holmenkollen.json'
import seefeld from './fixtures/seefeld.json'
import type { WeatherLocation } from './request.ts'

/** A recorded Open-Meteo response (scripts/record-weather-fixture.ts). Tests only. */
export interface WeatherFixture {
  recordedAt: string
  request: { url: string; location: WeatherLocation }
  response: unknown
}

export const FIXTURES: Record<string, WeatherFixture> = { seefeld, holmenkollen, davos }
