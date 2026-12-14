import { renderToString } from 'preact-render-to-string'
import { describe, expect, it } from 'vitest'
import { library } from '../data/library'
import { recommend } from '../engine/recommend'
import { createWaxBoxModel, groupedLines, readWaxBox, WAX_BOX_KEY } from './model'
import { WaxBoxScreen } from './WaxBoxScreen'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  }
}

const V = library.products.filter((p) => p.waxLine === 'V').map((p) => p.id)

describe('wax box storage', () => {
  it('reads saved ids, dropping unknown ones, duplicates and junk', () => {
    const storage = memoryStorage({ [WAX_BOX_KEY]: JSON.stringify(['V40', 'GONE', 'V40', 7, 'PS7']) })
    expect(readWaxBox(storage, library)).toEqual(['V40', 'PS7'])
    expect(readWaxBox(memoryStorage({ [WAX_BOX_KEY]: '{broken' }), library)).toEqual([])
    expect(readWaxBox(memoryStorage(), library)).toEqual([])
  })
})

describe('wax box model', () => {
  it('ticking a line adds all its products and saves them in library order', () => {
    const storage = memoryStorage()
    const box = createWaxBoxModel(storage, library)
    box.toggleLine('PS-solid')
    box.toggleLine('V')
    expect(box.lineState('V')).toBe('all')
    expect(box.ids.value).toEqual([...V, 'PS-Polar', 'PS5', 'PS6', 'PS7', 'PS8', 'PS10'])
    expect(JSON.parse(storage.getItem(WAX_BOX_KEY)!)).toEqual(box.ids.value)
  })

  it('unticking a single product makes the line partial; ticking a partial line completes it; ticking a full line empties it', () => {
    const box = createWaxBoxModel(memoryStorage(), library)
    box.toggleLine('V')
    box.toggleProduct('V05')
    expect(box.lineState('V')).toBe('some')
    expect(box.owned.value.has('V05')).toBe(false)
    box.toggleLine('V')
    expect(box.lineState('V')).toBe('all')
    box.toggleLine('V')
    expect(box.lineState('V')).toBe('none')
  })

  it('survives a reload and can be emptied', () => {
    const storage = memoryStorage()
    createWaxBoxModel(storage, library).toggleLine('KX')
    const again = createWaxBoxModel(storage, library)
    expect(again.lineState('KX')).toBe('all')
    again.clear()
    expect(again.ids.value).toEqual([])
    expect(createWaxBoxModel(storage, library).ids.value).toEqual([])
  })

  it('groups every wax line under grip or glide', () => {
    const groups = groupedLines(library)
    expect(groups.map((g) => g.mode)).toEqual(['grip', 'glide'])
    expect(groups.flatMap((g) => g.lines).length).toBe(library.waxLines.length)
  })

  it('the box feeds the engine: only owned waxes are recommended', () => {
    const box = createWaxBoxModel(memoryStorage(), library)
    box.toggleLine('HS-solid')
    const HOUR = 3_600_000
    const skiTime = Date.parse('2026-12-20T10:00:00Z')
    const hours = Array.from({ length: 505 }, (_, i) => ({
      time: skiTime - (504 - i) * HOUR,
      temperatureC: -5,
      relativeHumidityPct: 70,
      dewPointC: -9,
      precipitationMm: 0,
      rainMm: 0,
      snowfallCm: 0,
      snowDepthM: 0.4,
      cloudCoverPct: 50,
      shortwaveRadiationWm2: 0,
    }))
    const r = recommend({ hours, skiTime, now: skiTime, technique: 'skate', waxBox: box.ids.value, library })
    expect(r.waxBoxEmpty).toBe(false)
    expect(r.glide.options.map((o) => o.product.id)).toEqual(['HS7'])
  })
})

describe('wax box screen', () => {
  it('lists every wax line with its count, and products only in edit mode', () => {
    const box = createWaxBoxModel(memoryStorage(), library)
    box.toggleLine('V')
    box.toggleProduct('V05')
    let html = renderToString(<WaxBoxScreen model={box} library={library} />)
    for (const line of library.waxLines) expect(html).toContain(line.name)
    expect(html).toContain('7 of 8')
    expect(html).toContain('data-state="some"')
    expect(html).not.toContain('V05 Polar')
    box.editing.value = true
    html = renderToString(<WaxBoxScreen model={box} library={library} />)
    expect(html).toContain('V05 Polar')
    expect(html).toContain('new -25 to -12 °C · transformed -30 to -15 °C')
    expect(html).toContain('KC60 World Cup Red Klister')
    expect(html).toMatch(/KC60[^]*?unverified/)
  })

  it('says when the box is empty', () => {
    const html = renderToString(<WaxBoxScreen model={createWaxBoxModel(memoryStorage(), library)} library={library} />)
    expect(html).toContain('Your box is empty, so recommendations use every Swix wax the app knows.')
  })
})
