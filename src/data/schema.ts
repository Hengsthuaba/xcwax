import { z } from 'zod'

/**
 * Schema for data/swix-products.json (spec §2, ADR 0002).
 *
 * Every temperature range carries the Swix sentence it comes from. A value
 * that can't be traced to its product page is only allowed with
 * `unverified: true`, and never in a core wax line.
 */

export const SNOW_CLASSES = ['new', 'transformed', 'wet', 'icy'] as const
export const snowClassSchema = z.enum(SNOW_CLASSES)

const isoDate = z.iso.date()
const swixUrl = z.url({ protocol: /^https$/, hostname: /(^|\.)swixsport\.com$/ })

export const modeSchema = z.enum(['grip', 'glide'])
export const kindSchema = z.enum(['hardWax', 'klister', 'binder', 'baseKlister', 'glide'])
export const formSchema = z.enum(['solid', 'liquid', 'spray', 'tube'])

/** A temperature range in °C, edges inclusive (spec §4.2). */
export const rangeSchema = z
  .object({
    min: z.number().min(-40).max(20),
    max: z.number().min(-40).max(20),
    /** The Swix sentence the range is taken from; required unless the product is unverified. */
    quote: z.string().min(1).optional(),
    /**
     * Where on the page the quote comes from when the description gives no range (ADR 0002):
     * the product name, or the structured spec table. Absent means the description text.
     */
    quoteFrom: z.enum(['name', 'specs']).optional(),
  })
  .strict()
  .refine((r) => r.min <= r.max, { message: 'min must be <= max' })
  .refine((r) => !r.quoteFrom || r.quote, { message: 'quoteFrom needs a quote' })

export const rangesSchema = z.discriminatedUnion('basis', [
  /** Hard waxes: separate ranges for new and transformed snow. */
  z.object({ basis: z.literal('bySnow'), new: rangeSchema, transformed: rangeSchema }).strict(),
  /** Everything else: one range. */
  z.object({ basis: z.literal('single'), all: rangeSchema }).strict(),
  /** Products whose page gives no temperature range (e.g. KX20 base klister). */
  z.object({ basis: z.literal('none') }).strict(),
])

const klisterTagSchema = z
  .object({
    snowClass: z.enum(['wet', 'icy']),
    quote: z.string().min(1),
  })
  .strict()

/** Which snow classes a klister is for (ADR 0002). */
export const klisterSnowSchema = z.discriminatedUnion('basis', [
  z.object({ basis: z.literal('description'), tags: z.array(klisterTagSchema).min(1) }).strict(),
  /** The description names no snow type: the klister counts for both wet and icy. */
  z.object({ basis: z.literal('temperatureOnly') }).strict(),
])

export const waxLineSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9-]+$/),
    name: z.string().min(1),
    mode: modeSchema,
    form: formSchema,
    /** Core lines must be fully sourced (definition of done). */
    core: z.boolean(),
  })
  .strict()

export const productSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9-]+$/),
    code: z.string().min(1),
    name: z.string().min(1),
    waxLine: z.string().min(1),
    kind: kindSchema,
    /** The colour word in the product name, lower case (e.g. "blue extra"); absent when the name has none. */
    waxColour: z.string().regex(/^[a-z]+( [a-z]+)*(\/[a-z]+( [a-z]+)*)?$/).optional(),
    ranges: rangesSchema,
    /** The Swix sentence saying what the product is for; quoted in explanations (e.g. the binder rule). */
    useQuote: z.string().min(1).optional(),
    /** Language of the quotes when Swix only publishes them in another language than English. */
    quoteLang: z.enum(['no']).optional(),
    klisterSnow: klisterSnowSchema.optional(),
    source: z.object({ url: swixUrl, checkedAt: isoDate }).strict(),
    /** Disagreements between name, description and structured page data, and how they were settled. */
    note: z.string().min(1).optional(),
    unverified: z.literal(true).optional(),
  })
  .strict()
  .superRefine((p, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message })

    if (p.kind === 'hardWax' && p.ranges.basis !== 'bySnow') {
      issue('a hard wax needs separate ranges for new and transformed snow')
    }
    if (p.kind !== 'hardWax' && p.ranges.basis === 'bySnow') {
      issue('only hard waxes have ranges by snow class')
    }
    if ((p.kind === 'klister' || p.kind === 'glide') && p.ranges.basis !== 'single') {
      issue(`a ${p.kind} needs a single temperature range`)
    }
    if (p.kind === 'klister' && !p.klisterSnow) issue('a klister needs klisterSnow')
    if (p.kind !== 'klister' && p.klisterSnow) issue('only klisters have klisterSnow')
    if (p.klisterSnow?.basis === 'description') {
      const classes = p.klisterSnow.tags.map((t) => t.snowClass)
      if (new Set(classes).size !== classes.length) issue('duplicate klister snow class tag')
    }

    const ranges =
      p.ranges.basis === 'bySnow' ? [p.ranges.new, p.ranges.transformed] : p.ranges.basis === 'single' ? [p.ranges.all] : []
    if (!p.unverified && ranges.some((r) => !r.quote)) {
      issue('every range needs its Swix quote unless the product is unverified')
    }
    if (ranges.some((r) => r.quoteFrom === 'specs') && !p.note) {
      issue('a range taken from the spec table needs a note saying why (ADR 0002)')
    }
  })

export const waxLibrarySchema = z
  .object({
    schemaVersion: z.literal(1),
    /** Date the data file was last edited. */
    updatedAt: isoDate,
    waxLines: z.array(waxLineSchema).min(1),
    products: z.array(productSchema),
  })
  .strict()
  .superRefine((lib, ctx) => {
    const issue = (message: string, path: (string | number)[]) => ctx.addIssue({ code: 'custom', message, path })

    const lines = new Map(lib.waxLines.map((l) => [l.id, l]))
    if (lines.size !== lib.waxLines.length) issue('duplicate wax line id', ['waxLines'])

    const ids = new Set<string>()
    lib.products.forEach((p, i) => {
      if (ids.has(p.id)) issue(`duplicate product id ${p.id}`, ['products', i, 'id'])
      ids.add(p.id)

      const line = lines.get(p.waxLine)
      if (!line) {
        issue(`unknown wax line ${p.waxLine}`, ['products', i, 'waxLine'])
        return
      }
      const glide = p.kind === 'glide'
      if (glide !== (line.mode === 'glide')) issue(`${p.id} kind ${p.kind} doesn't fit ${line.mode} line ${line.id}`, ['products', i, 'kind'])
      if (line.core && p.unverified) issue(`${p.id} is in core line ${line.id} and must not be unverified`, ['products', i, 'unverified'])
    })
  })

export type SnowClass = z.infer<typeof snowClassSchema>
export type Range = z.infer<typeof rangeSchema>
export type WaxLine = z.infer<typeof waxLineSchema>
export type Product = z.infer<typeof productSchema>
export type WaxLibrary = z.infer<typeof waxLibrarySchema>

/** Formats zod issues as one line each, for build and test output. */
export function formatIssues(error: z.ZodError): string {
  return error.issues.map((i) => `- ${i.path.join('.') || '(root)'}: ${i.message}`).join('\n')
}
