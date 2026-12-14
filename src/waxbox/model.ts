import { computed, signal } from '@preact/signals'
import type { Product, WaxLibrary, WaxLine } from '../data/schema.ts'

/** The wax box on the device (spec §5): a list of owned product ids. */
export const WAX_BOX_KEY = 'xcwax.waxBox.v1'

export type LineState = 'all' | 'some' | 'none'

/** Reads the saved ids, keeping only products the library knows (a product may leave the library). */
export function readWaxBox(storage: Storage, library: WaxLibrary): string[] {
  const known = new Set(library.products.map((p) => p.id))
  try {
    const raw: unknown = JSON.parse(storage.getItem(WAX_BOX_KEY) ?? '[]')
    return Array.isArray(raw) ? [...new Set(raw.filter((id): id is string => typeof id === 'string' && known.has(id)))] : []
  } catch {
    return []
  }
}

/**
 * Wax box state: tick a whole wax line, or (in edit mode) single products.
 * Saved on every change. Ids keep library order, so the stored list is stable.
 */
export function createWaxBoxModel(storage: Storage, library: WaxLibrary) {
  const owned = signal<ReadonlySet<string>>(new Set(readWaxBox(storage, library)))
  const editing = signal(false)
  const ids = computed<readonly string[]>(() => library.products.filter((p) => owned.value.has(p.id)).map((p) => p.id))

  const productsOf = (lineId: string): Product[] => library.products.filter((p) => p.waxLine === lineId)

  const set = (next: Set<string>) => {
    owned.value = next
    storage.setItem(WAX_BOX_KEY, JSON.stringify(library.products.filter((p) => next.has(p.id)).map((p) => p.id)))
  }

  return {
    owned,
    ids,
    editing,
    productsOf,

    lineState(lineId: string): LineState {
      const products = productsOf(lineId)
      const count = products.filter((p) => owned.value.has(p.id)).length
      return count === 0 ? 'none' : count === products.length ? 'all' : 'some'
    },

    /** None or some ticked → tick all; all ticked → untick all. */
    toggleLine(lineId: string) {
      const next = new Set(owned.value)
      const products = productsOf(lineId)
      const all = products.every((p) => next.has(p.id))
      for (const p of products) {
        if (all) next.delete(p.id)
        else next.add(p.id)
      }
      set(next)
    },

    toggleProduct(id: string) {
      const next = new Set(owned.value)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      set(next)
    },

    clear() {
      set(new Set())
    },
  }
}

export type WaxBoxModel = ReturnType<typeof createWaxBoxModel>

/** Wax lines grouped for the screen: grip first, then glide, in library order. */
export function groupedLines(library: WaxLibrary): { mode: WaxLine['mode']; lines: WaxLine[] }[] {
  return (['grip', 'glide'] as const).map((mode) => ({ mode, lines: library.waxLines.filter((l) => l.mode === mode) }))
}
