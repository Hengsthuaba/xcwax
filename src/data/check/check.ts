import { createHash } from 'node:crypto'
import type { Product, Range } from '../schema.ts'
import { collapse, type PageFacts } from './page.ts'

/**
 * `wax:check` logic (T16): compares the live Swix pages with the data file and with the last
 * check's baseline. Report only: it never edits the data file (ADR 0002 says a person settles
 * every disagreement).
 */

export type PageResult = { kind: 'ok'; facts: PageFacts } | { kind: 'gone'; status: number } | { kind: 'unreachable'; detail: string }

/**
 * What the pages looked like at the last check. Descriptions are stored as hashes only: the full
 * Swix text is not ours to copy into the repository (DATA-NOTICE.md).
 */
export interface Baseline {
  checkedAt: string
  products: Record<string, { url: string; name: string; descriptionSha256: string; temperatures: Record<string, string> }>
  /** Base codes in the wax categories of the sitemap. */
  codes: string[]
}

export type Finding =
  | { type: 'gone'; id: string; url: string; status: number }
  | { type: 'unreachable'; id: string; url: string; detail: string }
  | { type: 'quoteMissing'; id: string; url: string; where: 'description' | 'name' | 'specs'; quote: string }
  | { type: 'nameChanged'; id: string; url: string; before: string; after: string }
  | { type: 'descriptionChanged'; id: string; url: string }
  | { type: 'temperaturesChanged'; id: string; url: string; before: Record<string, string>; after: Record<string, string> }
  | { type: 'notInBaseline'; id: string; url: string }
  | { type: 'newCode'; code: string; urls: string[] }
  | { type: 'codeGone'; code: string }
  | { type: 'specDisagrees'; id: string; url: string; field: string; page: string; data: number }

/** Findings that make the monthly run open an issue. Spec-table disagreements are known and listed only. */
export const isChange = (f: Finding) => f.type !== 'specDisagrees' && f.type !== 'unreachable'

export const sha256 = (text: string) => createHash('sha256').update(collapse(text)).digest('hex')

/** Every quote a product rests on, with where on the page it must be found. */
export function quotesOf(p: Product): { where: 'description' | 'name' | 'specs'; quote: string }[] {
  const ranges: Range[] = p.ranges.basis === 'bySnow' ? [p.ranges.new, p.ranges.transformed] : p.ranges.basis === 'single' ? [p.ranges.all] : []
  const all = [
    ...ranges.flatMap((r) => (r.quote ? [{ where: r.quoteFrom ?? ('description' as const), quote: r.quote }] : [])),
    ...(p.useQuote ? [{ where: 'description' as const, quote: p.useQuote }] : []),
    ...(p.klisterSnow?.basis === 'description' ? p.klisterSnow.tags.map((t) => ({ where: 'description' as const, quote: t.quote })) : []),
  ]
  const seen = new Set<string>()
  return all.filter((q) => !seen.has(`${q.where}\u0000${q.quote}`) && seen.add(`${q.where}\u0000${q.quote}`))
}

function quoteFound(where: 'description' | 'name' | 'specs', quote: string, facts: PageFacts): boolean {
  if (where === 'name') return facts.name.includes(collapse(quote))
  if (where === 'description') return facts.description.includes(collapse(quote))
  // "Temperature Low (°C): 0, Temperature High (°C): 10"
  return quote.split(/,\s*(?=Temperature)/).every((pair) => {
    const [key, value] = pair.split(/:\s*/)
    return key !== undefined && value !== undefined && facts.temperatures[key.trim()] === value.trim()
  })
}

const SPEC_FIELDS: Record<'single' | 'bySnow', [field: string, pick: (p: Product) => number | undefined][]> = {
  single: [
    ['Temperature Low (°C)', (p) => (p.ranges.basis === 'single' ? p.ranges.all.min : undefined)],
    ['Temperature High (°C)', (p) => (p.ranges.basis === 'single' ? p.ranges.all.max : undefined)],
  ],
  bySnow: [
    ['Temperature Low New Snow (°C)', (p) => (p.ranges.basis === 'bySnow' ? p.ranges.new.min : undefined)],
    ['Temperature High New Snow (°C)', (p) => (p.ranges.basis === 'bySnow' ? p.ranges.new.max : undefined)],
    ['Temperature Low Transformed Snow (°C)', (p) => (p.ranges.basis === 'bySnow' ? p.ranges.transformed.min : undefined)],
    ['Temperature High Transformed Snow (°C)', (p) => (p.ranges.basis === 'bySnow' ? p.ranges.transformed.max : undefined)],
  ],
}

/** Checks one product against its page and the baseline. */
export function checkProduct(p: Product, page: PageResult, before: Baseline['products'][string] | undefined): Finding[] {
  const url = p.source.url
  if (page.kind === 'gone') return [{ type: 'gone', id: p.id, url, status: page.status }]
  if (page.kind === 'unreachable') return [{ type: 'unreachable', id: p.id, url, detail: page.detail }]
  const { facts } = page
  const findings: Finding[] = []

  for (const q of quotesOf(p)) if (!quoteFound(q.where, q.quote, facts)) findings.push({ type: 'quoteMissing', id: p.id, url, ...q })

  if (!before || before.url !== url) findings.push({ type: 'notInBaseline', id: p.id, url })
  else {
    if (before.name !== facts.name) findings.push({ type: 'nameChanged', id: p.id, url, before: before.name, after: facts.name })
    if (before.descriptionSha256 !== sha256(facts.description)) findings.push({ type: 'descriptionChanged', id: p.id, url })
    if (JSON.stringify(sortKeys(before.temperatures)) !== JSON.stringify(sortKeys(facts.temperatures)))
      findings.push({ type: 'temperaturesChanged', id: p.id, url, before: before.temperatures, after: facts.temperatures })
  }

  if (p.ranges.basis === 'single' || p.ranges.basis === 'bySnow')
    for (const [field, pick] of SPEC_FIELDS[p.ranges.basis]) {
      const value = facts.temperatures[field]
      const data = pick(p)
      if (value !== undefined && data !== undefined && Number(value) !== data) findings.push({ type: 'specDisagrees', id: p.id, url, field, page: value, data })
    }
  return findings
}

const sortKeys = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)))

/** New and vanished base codes in the wax categories, against the baseline. */
export function checkCodes(current: Map<string, string[]>, baseline: Baseline | undefined): Finding[] {
  if (!baseline) return []
  const known = new Set(baseline.codes)
  const found: Extract<Finding, { code: string }>[] = [
    ...[...current].filter(([code]) => !known.has(code)).map(([code, urls]) => ({ type: 'newCode' as const, code, urls })),
    ...baseline.codes.filter((code) => !current.has(code)).map((code) => ({ type: 'codeGone' as const, code })),
  ]
  return found.sort((a, b) => a.code.localeCompare(b.code))
}

/** The baseline for this run's pages; products whose page couldn't be read keep their old entry. */
export function nextBaseline(
  checkedAt: string,
  products: Product[],
  pages: Map<string, PageResult>,
  codes: Map<string, string[]>,
  previous: Baseline | undefined,
): Baseline {
  const entries: Baseline['products'] = {}
  for (const p of products) {
    const page = pages.get(p.id)
    if (page?.kind === 'ok')
      entries[p.id] = { url: p.source.url, name: page.facts.name, descriptionSha256: sha256(page.facts.description), temperatures: sortKeys(page.facts.temperatures) }
    else if (previous?.products[p.id]) entries[p.id] = previous.products[p.id]!
  }
  return { checkedAt, products: entries, codes: [...codes.keys()].sort() }
}

const fmt = (o: Record<string, string>) =>
  Object.entries(o)
    .map(([k, v]) => `${k.replace(/^Temperature /, '').replace(/ \(°C\)$/, '')} ${v}`)
    .join(', ') || '(none)'

/** Markdown for the terminal and the GitHub issue. */
export function renderReport(checkedAt: string, productCount: number, findings: Finding[], hasBaseline = true): string {
  const link = (f: { id: string; url: string }) => `[${f.id}](${f.url})`
  const of = <T extends Finding['type']>(...types: T[]) => findings.filter((f): f is Extract<Finding, { type: T }> => (types as string[]).includes(f.type))

  const broken = of('gone', 'quoteMissing')
  const changed = of('nameChanged', 'descriptionChanged', 'temperaturesChanged', 'notInBaseline')
  const codes = of('newCode', 'codeGone')
  const unreachable = of('unreachable')
  const disagree = of('specDisagrees')
  const changes = findings.filter(isChange).length

  const out = [
    `# wax:check ${checkedAt}`,
    '',
    !hasBaseline
      ? `First run: no baseline yet, so only the quotes were checked against ${productCount} product pages. Save one with \`npm run wax:check -- --update-baseline\`.`
      : changes === 0
      ? `All ${productCount} product pages match the data file and the last check. Nothing to do.`
      : `${changes} change${changes === 1 ? '' : 's'} on swixsport.com across ${productCount} product pages. Settle each one by hand (ADR 0002), then run \`npm run wax:check -- --update-baseline\`.`,
  ]
  if (broken.length)
    out.push(
      '',
      '## Needs a data fix',
      '',
      ...broken.map((f) =>
        f.type === 'gone'
          ? `- ${link(f)}: ${f.status === 200 ? 'page shows no product any more (redirect or redesign)' : `page answers ${f.status}`}. Find the product's new page, or drop it.` : `- ${link(f)}: quote no longer in the ${f.where}: “${f.quote}”`,
      ),
    )
  if (changed.length && hasBaseline)
    out.push(
      '',
      '## Changed since the last check',
      '',
      ...changed.map((f) =>
        f.type === 'nameChanged'
          ? `- ${link(f)}: name “${f.before}” → “${f.after}”`
          : f.type === 'descriptionChanged'
            ? `- ${link(f)}: description text changed. Reread the page; the quotes above say whether the sentences we use survived.`
            : f.type === 'temperaturesChanged'
              ? `- ${link(f)}: spec table ${fmt(f.before)} → ${fmt(f.after)}`
              : `- ${link(f)}: not in the baseline yet (new product or new source page).`,
      ),
    )
  if (codes.length)
    out.push(
      '',
      '## Wax codes in the sitemap',
      '',
      ...codes.map((f) => (f.type === 'newCode' ? `- New: **${f.code}** ${f.urls.map((u) => `<${u}>`).join(' ')}` : `- No longer listed: **${f.code}**`)),
    )
  if (unreachable.length) out.push('', '## Not reachable this time (retried once)', '', ...unreachable.map((f) => `- ${link(f)}: ${f.detail}`))
  if (disagree.length)
    out.push(
      '',
      '<details><summary>Spec table disagrees with the data (known; the description text wins, ADR 0002)</summary>',
      '',
      ...disagree.map((f) => `- ${link(f)}: ${f.field} is ${f.page} on the page, ${f.data} in the data`),
      '',
      '</details>',
    )
  return `${out.join('\n')}\n`
}
