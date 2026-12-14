import type { Product, Range, SnowClass, WaxLibrary } from '../data/schema.ts'

/** A one-point range (e.g. V50 "0 °C") matches within this many °C either side (spec §4.2). */
export const POINT_TOLERANCE_C = 0.5
/** Float slack so 0.1 °C steps never miss an inclusive edge. */
const EPS = 1e-9

export type Technique = 'classic' | 'skate'

/** One product shown as an option. */
export interface Option {
  product: Product
  /** The range it was matched on (its new or transformed range for hard waxes). */
  range: Range
  /** False when the product is shown from the library, not the skier's wax box. */
  inBox: boolean
  /** Matched only thanks to the ±0.5 °C one-point tolerance; the explanation says so. */
  viaPointTolerance: boolean
}

/** An owned product near the temperature when nothing owned fits (spec §4.4). */
export interface NearOption {
  product: Product
  range: Range
  /** How far the temperature is outside the range, °C, > 0. */
  distanceC: number
  /** Where the range lies relative to the temperature. */
  rangeIs: 'colder' | 'warmer'
  inBox: boolean
}

/** Nothing in the wax box fits (spec §4.4), or with an empty box nothing in the library. */
export interface NoFit {
  /** The owned product(s) closest to fitting (library products with an empty box); empty when there are none of this kind. */
  nearest: NearOption[]
  /** Library products that would fit, marked not in the box. */
  elsewhere: Option[]
}

export interface MatchResult {
  options: Option[]
  noFit: NoFit | null
}

/** The set of products a match picks from, with the range each is judged on. */
interface Candidate {
  product: Product
  range: Range
}

/** The range a product is matched on for a snow class, or undefined when it doesn't take part. */
export function gripRange(p: Product, snowClass: SnowClass): Range | undefined {
  if (p.kind === 'hardWax' && p.ranges.basis === 'bySnow') {
    if (snowClass === 'new') return p.ranges.new
    if (snowClass === 'transformed') return p.ranges.transformed
    return undefined
  }
  if (p.kind === 'klister' && p.ranges.basis === 'single' && (snowClass === 'wet' || snowClass === 'icy')) {
    const tagged = p.klisterSnow?.basis === 'temperatureOnly' || p.klisterSnow?.tags.some((t) => t.snowClass === snowClass)
    return tagged ? p.ranges.all : undefined
  }
  return undefined
}

const isPoint = (r: Range) => r.min === r.max

/** Inclusive edges; a one-point range widens by ±0.5 °C. */
export function fits(r: Range, temperatureC: number): { fits: boolean; viaPointTolerance: boolean } {
  if (temperatureC >= r.min - EPS && temperatureC <= r.max + EPS) return { fits: true, viaPointTolerance: false }
  if (isPoint(r) && Math.abs(temperatureC - r.min) <= POINT_TOLERANCE_C + EPS) return { fits: true, viaPointTolerance: true }
  return { fits: false, viaPointTolerance: false }
}

/** Distance from the temperature to the (tolerance-widened) range, 0 inside. */
function distance(r: Range, temperatureC: number): { d: number; rangeIs: NearOption['rangeIs'] } {
  const pad = isPoint(r) ? POINT_TOLERANCE_C : 0
  if (temperatureC < r.min - pad) return { d: r.min - pad - temperatureC, rangeIs: 'warmer' }
  if (temperatureC > r.max + pad) return { d: temperatureC - r.max - pad, rangeIs: 'colder' }
  return { d: 0, rangeIs: 'colder' }
}

const midpoint = (r: Range) => (r.min + r.max) / 2
const round1 = (x: number) => Math.round(x * 10) / 10

/** The wax box as the matcher sees it: owned ids, or the whole library when empty (spec §4.4). */
export interface Box {
  empty: boolean
  owns(id: string): boolean
}

export function makeBox(ids: readonly string[], library: WaxLibrary): Box {
  const known = new Set(library.products.map((p) => p.id))
  const owned = new Set(ids.filter((id) => known.has(id)))
  return { empty: owned.size === 0, owns: (id) => owned.has(id) }
}

/**
 * Matches candidates against the temperature. With an empty box every
 * library product is offered (inBox false); otherwise owned products only,
 * and the no-fit case of spec §4.4 when none of them fits.
 */
function matchCandidates(candidates: Candidate[], temperatureC: number, box: Box): MatchResult {
  const toOption = (c: Candidate, inBox: boolean): Option | undefined => {
    const f = fits(c.range, temperatureC)
    return f.fits ? { ...c, inBox, viaPointTolerance: f.viaPointTolerance } : undefined
  }
  const fitting = (list: Candidate[], inBox: boolean) => list.flatMap((c) => toOption(c, inBox) ?? [])

  const owned = box.empty ? candidates : candidates.filter((c) => box.owns(c.product.id))
  const options = fitting(owned, !box.empty)
  if (options.length > 0) return { options, noFit: null }

  const near = owned.map((c) => ({ ...c, ...distance(c.range, temperatureC) }))
  const best = Math.min(...near.map((n) => n.d))
  return {
    options: [],
    noFit: {
      nearest: near
        .filter((n) => n.d === best)
        .map(({ product, range, d, rangeIs }) => ({ product, range, distanceC: round1(d), rangeIs, inBox: !box.empty })),
      elsewhere: box.empty ? [] : fitting(candidates.filter((c) => !box.owns(c.product.id)), false),
    },
  }
}

export function matchGlide(library: WaxLibrary, temperatureC: number, box: Box): MatchResult {
  const candidates = library.products.flatMap((p) => (p.kind === 'glide' && p.ranges.basis === 'single' ? [{ product: p, range: p.ranges.all }] : []))
  return matchCandidates(candidates, temperatureC, box)
}

/** Binder / base klister lines (spec §4.3). Product ids are named by the rule itself. */
export const BINDER_RULES = {
  baseKlister: { level: 'always', products: ['KX20', 'KB20C', 'KB20-150C'], alternatives: ['KX30'] },
  transformedCold: { level: 'recommended', maxAirC: -1, products: ['VG35', 'VGS35C'], alternatives: [] },
  newSnow: { level: 'optional', products: ['VG30'], alternatives: [] },
} as const

export type BinderRule = keyof typeof BINDER_RULES

/** A binder line names products by rule, not by temperature range; its quote is each product's `useQuote`. */
export interface BinderOption {
  product: Product
  inBox: boolean
}

export interface BinderLine {
  rule: BinderRule
  level: (typeof BINDER_RULES)[BinderRule]['level']
  /** Owned rule products; the rule's products from the library (inBox false) when none is owned. */
  options: BinderOption[]
  /** Owned alternatives (KX30 for base klister); all of them, not in box, when the box is empty. */
  alternatives: BinderOption[]
}

export interface GripResult extends MatchResult {
  kind: 'hardWax' | 'klister'
  /** Next warmer owned product(s) of the same kind and snow class; empty when none or nothing fits. */
  ifSlips: Option[]
  /** Next colder owned product(s). */
  ifIces: Option[]
  binder: BinderLine | null
}

function binderLine(rule: BinderRule, library: WaxLibrary, box: Box): BinderLine {
  const spec = BINDER_RULES[rule]
  const byId = new Map(library.products.map((p) => [p.id, p]))
  const asOptions = (ids: readonly string[], inBox: boolean): BinderOption[] =>
    ids.flatMap((id) => {
      const product = byId.get(id)
      return product ? [{ product, inBox }] : []
    })
  const ownedIds = (ids: readonly string[]) => ids.filter((id) => box.owns(id))

  const owned = box.empty ? [] : ownedIds(spec.products)
  return {
    rule,
    level: spec.level,
    options: owned.length > 0 ? asOptions(owned, true) : asOptions(spec.products, false),
    alternatives: box.empty ? asOptions(spec.alternatives, false) : asOptions(ownedIds(spec.alternatives), true),
  }
}

function binderRuleFor(kind: GripResult['kind'], snowClass: SnowClass, temperatureC: number): BinderRule | null {
  if (kind === 'klister') return 'baseKlister'
  if (snowClass === 'transformed') return temperatureC <= BINDER_RULES.transformedCold.maxAirC + EPS ? 'transformedCold' : null
  return 'newSnow'
}

/** Grip matching for classic skis (spec §4.2, §4.3). */
export function matchGrip(library: WaxLibrary, snowClass: SnowClass, temperatureC: number, box: Box): GripResult {
  const kind = snowClass === 'new' || snowClass === 'transformed' ? 'hardWax' : 'klister'
  const candidates = library.products.flatMap((p) => {
    const range = gripRange(p, snowClass)
    return range ? [{ product: p, range }] : []
  })
  const result = matchCandidates(candidates, temperatureC, box)

  // Slip/ice: the nearest midpoint beyond the warmest / coldest match, among owned products (or all, empty box).
  const pool = candidates.filter((c) => (box.empty || box.owns(c.product.id)) && !result.options.some((o) => o.product.id === c.product.id))
  const mids = result.options.map((o) => midpoint(o.range))
  const step = (pick: (c: Candidate) => boolean, better: (a: number, b: number) => boolean): Option[] => {
    if (mids.length === 0) return []
    const beyond = pool.filter(pick)
    if (beyond.length === 0) return []
    const target = beyond.map((c) => midpoint(c.range)).reduce((a, b) => (better(a, b) ? a : b))
    return beyond.filter((c) => midpoint(c.range) === target).map((c) => ({ ...c, inBox: !box.empty, viaPointTolerance: false }))
  }
  const warmest = Math.max(...mids)
  const coldest = Math.min(...mids)

  const rule = binderRuleFor(kind, snowClass, temperatureC)
  return {
    kind,
    ...result,
    ifSlips: step((c) => midpoint(c.range) > warmest, (a, b) => a < b),
    ifIces: step((c) => midpoint(c.range) < coldest, (a, b) => a > b),
    binder: rule ? binderLine(rule, library, box) : null,
  }
}
