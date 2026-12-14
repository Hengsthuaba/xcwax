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
