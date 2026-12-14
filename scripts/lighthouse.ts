/**
 * Lighthouse on mobile (T17, spec §9: ≥ 90). Builds the app for the GitHub Pages base path,
 * serves it, audits the start page with Lighthouse's default mobile emulation and throttling,
 * and fails when any category scores below 90.
 *
 *   npm run lighthouse
 *
 * Lighthouse runs through npx at a pinned version, so it isn't a dependency of the project.
 * It uses the installed Google Chrome (set CHROME_PATH to pick another).
 * Reports: lighthouse-report/report.report.html and .json
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const LIGHTHOUSE = 'lighthouse@13.8.0'
const URL = 'http://localhost:4173/xcwax/'
const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'] as const
const MIN_SCORE = 0.9

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = resolve(root, 'lighthouse-report')
mkdirSync(outDir, { recursive: true })

const server = spawn('npm', ['run', '-s', 'preview:pages'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], detached: true })
const stop = () => {
  try {
    process.kill(-server.pid!, 'SIGTERM')
  } catch {}
}
process.on('exit', stop)

const deadline = Date.now() + 120_000
for (;;) {
  try {
    if ((await fetch(URL)).ok) break
  } catch {}
  if (Date.now() > deadline) {
    console.error(`The preview server didn't answer at ${URL}`)
    process.exit(1)
  }
  await new Promise((r) => setTimeout(r, 500))
}

const run = spawnSync(
  'npx',
  [
    '--yes',
    LIGHTHOUSE,
    URL,
    `--only-categories=${CATEGORIES.join(',')}`,
    '--output=json',
    '--output=html',
    `--output-path=${resolve(outDir, 'report')}`,
    '--chrome-flags=--headless=new --no-sandbox',
    '--quiet',
  ],
  { cwd: root, stdio: 'inherit' },
)
if (run.status !== 0) {
  console.error('Lighthouse failed to run.')
  process.exit(1)
}

const report = JSON.parse(readFileSync(resolve(outDir, 'report.report.json'), 'utf8')) as {
  configSettings: { formFactor: string }
  categories: Record<string, { title: string; score: number | null }>
}
let failed = false
console.log(`Lighthouse ${report.configSettings.formFactor}, ${URL}`)
for (const id of CATEGORIES) {
  const { title, score } = report.categories[id]!
  const points = Math.round((score ?? 0) * 100)
  const ok = (score ?? 0) >= MIN_SCORE
  failed ||= !ok
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${title.padEnd(16)} ${points}`)
}
process.exit(failed ? 1 : 0)
