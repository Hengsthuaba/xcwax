import type { Product, Range, WaxLibrary } from '../data/schema.ts'
import { lang, locale, t } from '../i18n/lang.ts'
import { groupedLines, type WaxBoxModel } from './model.ts'


const deg = (x: number) => new Intl.NumberFormat(locale(lang.value), { maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(x)
const span = (r: Range) => (r.min === r.max ? `${deg(r.min)} °C` : `${deg(r.min)} ${t.value.waxBox.to} ${deg(r.max)} °C`)

function rangeText(p: Product): string {
  const TEXT = t.value.waxBox
  if (p.ranges.basis === 'bySnow') return `${TEXT.newSnow} ${span(p.ranges.new)} · ${TEXT.transformed} ${span(p.ranges.transformed)}`
  if (p.ranges.basis === 'single') return span(p.ranges.all)
  return TEXT.noRange
}

export function WaxBoxScreen({ model, library }: { model: WaxBoxModel; library: WaxLibrary }) {
  const TEXT = t.value.waxBox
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
                    <strong>{TEXT.lineName[line.id] ?? line.name}</strong> <span class="muted small">{TEXT.count(owned, products.length)}</span>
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
