/**
 * wax:check (T16): fetches every product page named in data/swix-products.json and the
 * swixsport.com sitemap, then reports what no longer matches. Report only: it never edits the data.
 *
 *   npm run wax:check                         report against data/wax-check-baseline.json
 *   npm run wax:check -- --report out.md      also write the report to a file
 *   npm run wax:check -- --update-baseline    after settling the changes by hand: save this run as the new baseline
 *
 * Polite by design: one request at a time, a pause between them, an identifying User-Agent.
 * In GitHub Actions it writes `changed=true|false` to $GITHUB_OUTPUT.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkCodes, checkProduct, isChange, nextBaseline, renderReport, type Baseline, type Finding, type PageResult } from '../src/data/check/check.ts'
import { parseProductPage, waxCodesFromSitemap } from '../src/data/check/page.ts'
import type { WaxLibrary } from '../src/data/schema.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DATA = resolve(root, 'data/swix-products.json')
const BASELINE = resolve(root, 'data/wax-check-baseline.json')
const SITEMAP = 'https://swixsport.com/sitemap.xml'
const USER_AGENT = 'xcwax-wax-check/1 (+https://github.com/Hengsthuaba/xcwax)'
const PAUSE_MS = 1000

const args = process.argv.slice(2)
const updateBaseline = args.includes('--update-baseline')
const reportIndex = args.indexOf('--report')
const reportFile = reportIndex >= 0 ? args[reportIndex + 1] : undefined
if (args.some((a, i) => a !== '--update-baseline' && a !== '--report' && i !== reportIndex + 1) || (reportIndex >= 0 && !reportFile)) {
  console.error('usage: npm run wax:check [-- --report <file>] [-- --update-baseline]')
  process.exit(2)
}

const library = JSON.parse(readFileSync(DATA, 'utf8')) as WaxLibrary
const baseline: Baseline | undefined = existsSync(BASELINE) ? (JSON.parse(readFileSync(BASELINE, 'utf8')) as Baseline) : undefined
const today = new Date().toISOString().slice(0, 10)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function get(url: string): Promise<{ status: number; text: string } | { error: string }> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'user-agent': USER_AGENT }, redirect: 'follow', signal: AbortSignal.timeout(30_000) })
      if (response.status >= 500 && attempt === 0) throw new Error(`HTTP ${response.status}`)
      return { status: response.status, text: await response.text() }
    } catch (e) {
      if (attempt > 0) return { error: e instanceof Error ? e.message : String(e) }
      await sleep(5000)
    }
  }
}

async function page(url: string): Promise<PageResult> {
  const r = await get(url)
  if ('error' in r) return { kind: 'unreachable', detail: r.error }
  if (r.status >= 500) return { kind: 'unreachable', detail: `HTTP ${r.status}` }
  const facts = r.status === 200 ? parseProductPage(r.text) : null
  return facts ? { kind: 'ok', facts } : { kind: 'gone', status: r.status }
}

const sitemap = await get(SITEMAP)
if ('error' in sitemap || sitemap.status !== 200) {
  console.error(`Sitemap not readable: ${'error' in sitemap ? sitemap.error : `HTTP ${sitemap.status}`}`)
  process.exit(1)
}
const codes = waxCodesFromSitemap(sitemap.text)
if (codes.size === 0) {
  console.error('The sitemap lists no wax products: its format probably changed. Nothing was compared.')
  process.exit(1)
}

const pages = new Map<string, PageResult>()
const findings: Finding[] = []
for (const [i, product] of library.products.entries()) {
  await sleep(PAUSE_MS)
  if (process.stderr.isTTY) process.stderr.write(`\r${i + 1}/${library.products.length} ${product.id.padEnd(12)}`)
  const result = await page(product.source.url)
  pages.set(product.id, result)
  findings.push(...checkProduct(product, result, baseline?.products[product.id]))
}
if (process.stderr.isTTY) process.stderr.write('\n')
findings.push(...checkCodes(codes, baseline))

const unreachable = findings.filter((f) => f.type === 'unreachable').length
const report = renderReport(today, library.products.length, findings, baseline !== undefined)
console.log(report)
if (reportFile) writeFileSync(resolve(process.cwd(), reportFile), report)

// Without a baseline only broken quotes and pages count; everything else is new by definition.
const changed = baseline ? findings.some(isChange) : findings.some((f) => f.type === 'gone' || f.type === 'quoteMissing')
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`)

if (updateBaseline) {
  writeFileSync(BASELINE, `${JSON.stringify(nextBaseline(today, library.products, pages, codes, baseline), null, 2)}\n`)
  console.error(`Baseline saved: ${BASELINE}`)
}
if (unreachable > library.products.length / 2) {
  console.error(`${unreachable} of ${library.products.length} pages unreachable: swixsport.com may be down or blocking. Treat this run as failed.`)
  process.exit(1)
}
