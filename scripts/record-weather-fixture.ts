/**
 * Records one Open-Meteo forecast response as a test fixture (spec §8:
 * tests never hit the network). Run it by hand, never in CI:
 *
 *   npm run weather:record -- <name> <latitude> <longitude> <trail elevation m>
 *   npm run weather:record -- seefeld 47.3297 11.1878 1200
 *
 * Writes src/weather/fixtures/<name>.json with the raw response and when and
 * how it was requested. Use only public places (ski venues), never a home.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseForecast } from '../src/weather/parse.ts'
import { buildForecastUrl } from '../src/weather/request.ts'

const [name, lat, lon, elevation] = process.argv.slice(2)
if (!name || !/^[a-z0-9-]+$/.test(name) || lat === undefined || lon === undefined || elevation === undefined) {
  console.error('usage: npm run weather:record -- <name: a-z0-9-> <latitude> <longitude> <trail elevation m>')
  process.exit(1)
}

const location = { latitude: Number(lat), longitude: Number(lon), trailElevation: Number(elevation) }
const url = buildForecastUrl(location)
const response = await fetch(url)
if (!response.ok) {
  console.error(`Open-Meteo answered ${response.status}: ${await response.text()}`)
  process.exit(1)
}
const raw: unknown = await response.json()
const series = parseForecast(raw) // refuse to save a response the app couldn't read

const file = resolve(dirname(fileURLToPath(import.meta.url)), '../src/weather/fixtures', `${name}.json`)
mkdirSync(dirname(file), { recursive: true })
const fixture = { recordedAt: new Date().toISOString(), request: { url, location }, response: raw }
writeFileSync(file, JSON.stringify(fixture, null, 1) + '\n')
console.log(`wrote ${file}: ${series.hours.length} hours, elevation ${series.elevation} m, ${series.timezone}`)
