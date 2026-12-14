import { useSignal, useSignalEffect } from '@preact/signals'
import { t } from '../i18n/lang.ts'
import type { PlacesModel } from './model.ts'
import { MAX_ELEVATION_M, MIN_ELEVATION_M } from './store.ts'


export function PlacePicker({ model }: { model: PlacesModel }) {
  const TEXT = t.value.place
  const query = useSignal('')
  const picking = useSignal(model.current.value === null)
  const saveName = useSignal('')

  // Debounced search: one request after typing pauses.
  useSignalEffect(() => {
    const q = query.value
    if (q.trim().length < 2) {
      model.clearResults()
      return
    }
    const timer = setTimeout(() => void model.search(q), 300)
    return () => clearTimeout(timer)
  })

  const place = model.current.value
  const showPicker = picking.value || place === null

  return (
    <section class="places" aria-label={TEXT.sectionLabel}>
      {place && !showPicker && (
        <div class="place-current">
          <p class="place-name">
            <strong>{place.name || TEXT.currentLocation}</strong>
            {place.region && <span class="muted"> · {place.region}</span>}
          </p>
          <label class="elevation">
            {TEXT.trailElevation}{' '}
            <input
              type="number"
              inputMode="numeric"
              min={MIN_ELEVATION_M}
              max={MAX_ELEVATION_M}
              step={10}
              value={place.trailElevation}
              onChange={(e) => model.setTrailElevation(Number(e.currentTarget.value))}
            />{' '}
            m
          </label>
          <p class="muted small">{place.gridElevation === null ? TEXT.gridUnknown : TEXT.gridElevation(place.gridElevation)}</p>
          {model.temporary.value && (
            <form
              class="save-place"
              onSubmit={(e) => {
                e.preventDefault()
                model.saveCurrent(saveName.value)
                saveName.value = ''
              }}
            >
              <label>
                {TEXT.saveAs} <input value={saveName.value} onInput={(e) => (saveName.value = e.currentTarget.value)} required />
              </label>{' '}
              <button type="submit">{TEXT.save}</button>
            </form>
          )}
          <button type="button" class="link" onClick={() => (picking.value = true)}>
            {TEXT.change}
          </button>
        </div>
      )}

      {showPicker && (
        <div class="place-picker">
          <label>
            {TEXT.searchLabel}
            <input type="search" placeholder={TEXT.searchPlaceholder} value={query.value} onInput={(e) => (query.value = e.currentTarget.value)} autoFocus />
          </label>
          {model.searching.value && <p class="muted small">{TEXT.searching}</p>}
          {model.searchFailed.value && <p class="small">{TEXT.searchFailed}</p>}
          {!model.searching.value && query.value.trim().length >= 2 && model.results.value.length === 0 && !model.searchFailed.value && (
            <p class="muted small">{TEXT.noHits}</p>
          )}
          <ul class="results">
            {model.results.value.map((c) => (
              <li key={`${c.latitude},${c.longitude}`}>
                <button
                  type="button"
                  onClick={async () => {
                    await model.choose(c)
                    query.value = ''
                    picking.value = false
                  }}
                >
                  {c.name} <span class="muted">· {c.region}</span>
                </button>
              </li>
            ))}
          </ul>

          <button
            type="button"
            disabled={model.locating.value}
            onClick={async () => {
              if (await model.useMyLocation()) picking.value = false
            }}
          >
            {model.locating.value ? TEXT.locating : TEXT.useMyLocation}
          </button>
          {model.locateError.value && <p class="small">{TEXT.locateError[model.locateError.value]}</p>}

          {model.saved.value.length > 0 && (
            <>
              <h2>{TEXT.saved}</h2>
              <ul class="saved">
                {model.saved.value.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        model.select(p.id)
                        picking.value = false
                      }}
                    >
                      {p.name} <span class="muted">· {p.trailElevation} m</span>
                    </button>{' '}
                    <button type="button" class="link" aria-label={TEXT.remove(p.name)} onClick={() => model.remove(p.id)}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  )
}
