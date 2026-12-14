import type { Product, Range, WaxLibrary } from '../data/schema.ts'
import { groupedLines, type WaxBoxModel } from './model.ts'

/** UI text; T13 moves it into the EN/DE dictionary. */
const TEXT = {
  title: 'Your wax box',
  intro: 'Tick the wax lines you own. Recommendations then show only these waxes.',
  edit: 'Edit single waxes',
  doneEditing: 'Done',
  mode: { grip: 'Grip wax', glide: 'Glide wax' },
  count: (owned: number, total: number) => `${owned} of ${total}`,
  empty: 'Your box is empty, so recommendations use every Swix wax the app knows.',
  total: (n: number) => `${n} waxes in your box.`,
  clear: 'Empty the box',
  unverified: 'unverified',
  newSnow: 'new',
  transformed: 'transformed',
  noRange: 'no range',
}

const deg = (x: number) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(x)
const span = (r: Range) => (r.min === r.max ? `${deg(r.min)} °C` : `${deg(r.min)} to ${deg(r.max)} °C`)

function rangeText(p: Product): string {
  if (p.ranges.basis === 'bySnow') return `${TEXT.newSnow} ${span(p.ranges.new)} · ${TEXT.transformed} ${span(p.ranges.transformed)}`
  if (p.ranges.basis === 'single') return span(p.ranges.all)
  return TEXT.noRange
}

export function WaxBoxScreen({ model, library }: { model: WaxBoxModel; library: WaxLibrary }) {
  const editing = model.editing.value
  const total = model.ids.value.length
  return (
    <section class="waxbox" aria-labelledby="waxbox-title">
      <h2 id="waxbox-title">{TEXT.title}</h2>
      <p>{TEXT.intro}</p>
      <p class="small" role="status">
        {total === 0 ? TEXT.empty : TEXT.total(total)}
      </p>
      <p>
        <button type="button" aria-pressed={editing} onClick={() => (model.editing.value = !editing)}>
          {editing ? TEXT.doneEditing : TEXT.edit}
        </button>{' '}
        {total > 0 && (
          <button type="button" class="link" onClick={() => model.clear()}>
            {TEXT.clear}
          </button>
        )}
      </p>

      {groupedLines(library).map(({ mode, lines }) => (
        <div key={mode}>
          <h3>{TEXT.mode[mode]}</h3>
          <ul class="lines">
            {lines.map((line) => {
              const state = model.lineState(line.id)
              const products = model.productsOf(line.id)
              const owned = products.filter((p) => model.owned.value.has(p.id)).length
              return (
                <li key={line.id} data-state={state}>
                  <label class="line">
                    <input
                      type="checkbox"
                      checked={state === 'all'}
                      ref={(el) => {
                        if (el) el.indeterminate = state === 'some'
                      }}
                      onChange={() => model.toggleLine(line.id)}
                    />{' '}
                    <strong>{line.name}</strong> <span class="muted small">{TEXT.count(owned, products.length)}</span>
                  </label>
                  {editing && (
                    <ul class="products">
                      {products.map((p) => (
                        <li key={p.id}>
                          <label>
                            <input type="checkbox" checked={model.owned.value.has(p.id)} onChange={() => model.toggleProduct(p.id)} /> {p.name}{' '}
                            <span class="muted small">
                              {rangeText(p)}
                              {p.unverified && ` · ${TEXT.unverified}`}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
