import { describe, expect, it } from 'vitest'
import { library } from './library'

/** Grip core products (spec §2): must all be present and fully sourced. */
const GRIP_CORE = {
  V: ['V05', 'V20', 'V30', 'V40', 'V45', 'V50', 'V55', 'V60'],
  VP: ['VP30', 'VP40', 'VP45', 'VP50', 'VP55', 'VP60', 'VP65', 'VP70'],
  VG: ['VG30', 'VG35'],
  VGS: ['VGS35C'],
  KX: ['KX20', 'KX30', 'KX35', 'KX35N', 'KX40S', 'KX45N', 'KX55', 'KX65', 'KX75'],
  KB: ['KB20C', 'KB20-150C'],
}

/** Other grip products (spec §2): may ship unverified, but every unverified one says why in a note. */
const GRIP_OTHER = {
  K: ['K21S', 'K22'],
  'K-spray': ['K65C', 'K70C'],
  KN: ['KN33', 'KN44'],
  KC: ['KC60'],
}

/** Glide products (spec §2): one entry per wax, not per pack size; must all be fully sourced. */
const GLIDE = {
  'PS-solid': ['PS-Polar', 'PS5', 'PS6', 'PS7', 'PS8', 'PS10'],
  'PS-liquid': ['PS6L', 'PS7L', 'PS8L', 'PS10L'],
  'HS-solid': ['HS5', 'HS6', 'HS7', 'HS8', 'HS10'],
  'HS-liquid': ['HS6L', 'HS7L', 'HS8L', 'HS10L'],
}

const byId = new Map(library.products.map((p) => [p.id, p]))

describe('grip core data', () => {
  it.each(Object.entries(GRIP_CORE))('wax line %s has exactly the expected products', (line, codes) => {
    const inLine = library.products.filter((p) => p.waxLine === line).map((p) => p.id)
    expect(inLine.sort()).toEqual([...codes].sort())
  })

  it.each(Object.values(GRIP_CORE).flat())('%s is sourced and verified', (id) => {
    const p = byId.get(id)
    expect(p).toBeDefined()
    expect(p?.unverified).toBeUndefined()
    expect(p?.source.url).toMatch(/^https:\/\/swixsport\.com\//)
  })

  it('every klister has a snow-class basis and every hard wax has both snow ranges', () => {
    for (const p of library.products) {
      if (p.kind === 'klister') expect(p.klisterSnow, p.id).toBeDefined()
      if (p.kind === 'hardWax') expect(p.ranges.basis, p.id).toBe('bySnow')
    }
  })

  it('there is at least one base klister and one klister for icy snow', () => {
    expect(library.products.some((p) => p.kind === 'baseKlister')).toBe(true)
    expect(
      library.products.some(
        (p) => p.klisterSnow?.basis === 'description' && p.klisterSnow.tags.some((t) => t.snowClass === 'icy'),
      ),
    ).toBe(true)
  })
})

describe('glide data', () => {
  it.each(Object.entries(GLIDE))('wax line %s has exactly the expected products', (line, codes) => {
    const inLine = library.products.filter((p) => p.waxLine === line).map((p) => p.id)
    expect(inLine.sort()).toEqual([...codes].sort())
  })

  it.each(Object.values(GLIDE).flat())('%s is a sourced, verified glide wax with one range', (id) => {
    const p = byId.get(id)
    expect(p?.kind).toBe('glide')
    expect(p?.unverified).toBeUndefined()
    expect(p?.source.url).toMatch(/^https:\/\/swixsport\.com\//)
    expect(p?.ranges.basis).toBe('single')
  })

  it('takes liquid and solid ranges from their own pages (HS6 liquid -12…-4, HS6 solid -12…-6)', () => {
    const range = (id: string) => {
      const r = byId.get(id)?.ranges
      return r?.basis === 'single' ? [r.all.min, r.all.max] : undefined
    }
    expect(range('HS6L')).toEqual([-12, -4])
    expect(range('HS6')).toEqual([-12, -6])
  })
})

describe('other grip data', () => {
  it.each(Object.entries(GRIP_OTHER))('wax line %s has exactly the expected products', (line, codes) => {
    const inLine = library.products.filter((p) => p.waxLine === line).map((p) => p.id)
    expect(inLine.sort()).toEqual([...codes].sort())
  })

  it.each(Object.values(GRIP_OTHER).flat())('%s is a klister from swixsport.com, with a note if unverified', (id) => {
    const p = byId.get(id)
    expect(p?.kind).toBe('klister')
    expect(p?.source.url).toMatch(/^https:\/\/swixsport\.com\//)
    if (p?.unverified) expect(p.note).toBeDefined()
  })

  it('only KC60 is unverified', () => {
    expect(library.products.filter((p) => p.unverified).map((p) => p.id)).toEqual(['KC60'])
  })
})
