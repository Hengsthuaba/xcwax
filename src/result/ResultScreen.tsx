import type { WaxLibrary } from '../data/schema.ts'
import type { Option } from '../engine/match.ts'
import type { WaxReason } from '../explain/reasons.ts'
import { heuristicLabel, renderExplanation, type RenderedLine } from '../explain/render.ts'
import { lang, locale, t } from '../i18n/lang.ts'
import type { Place } from '../places/store.ts'
import { PALETTE, tintFor } from './palette.ts'
import type { Session } from './session.ts'
import { formatClock, formatHour, skiTimeOptions } from './skiTime.ts'
import { WaxIcon } from './WaxIcon.tsx'



const signed = (x: number) => new Intl.NumberFormat(locale(lang.value), { maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(x)
const degC = (x: number) => `${signed(x)} °C`

function WaxCard({ option, library, boxEmpty }: { option: Option; library: WaxLibrary; boxEmpty: boolean }) {
  const T = t.value.result
  const p = option.product
  const tint = PALETTE[tintFor(p.waxColour)]
  const form = library.waxLines.find((l) => l.id === p.waxLine)?.form ?? 'solid'
  const style = {
    '--wax-bg': tint.light.bg,
    '--wax-fg': tint.light.fg,
    '--wax-bg-dark': tint.dark.bg,
    '--wax-fg-dark': tint.dark.fg,
  } as Record<string, string>
  return (
    <li class="wax-card" style={style}>
      <WaxIcon product={p} form={form} />
      <div>
        <strong>{p.name}</strong>
        <div class="small">
          {option.range.min === option.range.max ? `${degC(option.range.min)} ±0.5 °C` : `${degC(option.range.min)} ${T.to} ${degC(option.range.max)}`}
          {!option.inBox && !boxEmpty && <span class="muted"> · {T.notInBox}</span>}
          {p.unverified && <span> · {T.unverified}</span>}
        </div>
      </div>
    </li>
  )
}

/** The rendered lines that aren't product matches (slip/ice, binder, no-fit); reasons and lines share their index. */
const notMatches = (reasons: WaxReason[], lines: RenderedLine[]) => lines.filter((_, i) => reasons[i]?.type !== 'match')

function Lines({ lines }: { lines: RenderedLine[] }) {
  return (
    <>
      {lines.map((l, i) => (
        <p key={i} class="small">
          {l.text}
        </p>
      ))}
    </>
  )
}

function WhyLine({ line }: { line: RenderedLine }) {
  return (
    <li>
      {line.text}
      {line.heuristic && <span class="muted"> ({heuristicLabel(lang.value)})</span>}
      {line.quotes.map((q, i) => (
        <blockquote key={i} lang={q.lang}>
          “{q.text}”{' '}
          <a href={q.url} target="_blank" rel="noopener noreferrer">
            {q.label}
          </a>
        </blockquote>
      ))}
    </li>
  )
}

export function ResultScreen({ session, place, library }: { session: Session; place: Place; library: WaxLibrary }) {
  const T = t.value.result
  const w = session.weather.value
  const status = session.status.value
  const result = session.result.value
  const timeZone = w?.series.timezone ?? 'UTC'
  const rendered = result ? renderExplanation(result.explanation, lang.value) : null
  const rec = result?.recommendation

  return (
    <section class="result" aria-label={T.sectionLabel}>
      <div class="controls">
        <fieldset class="technique">
          <legend>{T.technique}</legend>
          {(['classic', 'skate'] as const).map((tech) => (
            <label key={tech}>
              <input type="radio" name="technique" value={tech} checked={session.technique.value === tech} onChange={() => (session.technique.value = tech)} /> {T[tech]}
            </label>
          ))}
        </fieldset>
        <label>
          {T.skiTime}{' '}
          <select value={String(session.skiTime.value)} onChange={(e) => (session.skiTime.value = Number(e.currentTarget.value))} disabled={!w}>
            {skiTimeOptions(session.now.value, w?.series.hours ?? []).map((o) => (
              <option key={o.time} value={String(o.time)} disabled={o.disabled}>
                {formatHour(o.time, timeZone, locale(lang.value))}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => void session.refresh()} disabled={status === 'loading'}>
          {T.refresh}
        </button>
      </div>

      {status === 'loading' && !w && <p>{T.loading}</p>}
      {status === 'needsConnection' && <p role="status">{T.needsConnection}</p>}
      {status === 'error' && <p role="status">{T.error}</p>}
      {w?.refreshFailed && (
        <p class="banner" role="status">
          {T.stale(formatClock(w.fetchedAt, timeZone, locale(lang.value)), Math.max(0, Math.round((session.now.value - w.fetchedAt) / 3_600_000)))}
        </p>
      )}
      {w && w.elevationShiftM !== 0 && <p class="banner small">{T.shifted(place.trailElevation, signed(w.elevationShiftM))}</p>}
      {w && !result && status === 'ready' && <p>{T.noSkiTime}</p>}

      {rec && rendered && (
        <>
          <div class="conditions">
            <p class="headline">
              <span class="temp">{degC(rec.temperatureC)}</span> · <strong>{T.snowClass[rec.snowClass]}</strong>
              {rec.adjusted && (
                <span class="badge">
                  {T.adjusted}{' '}
                  <button type="button" class="link" onClick={() => session.resetOverrides()}>
                    {T.reset}
                  </button>
                </span>
              )}
            </p>
            {rec.classification.flags.length > 0 && (
              <ul class="flags">
                {rec.classification.flags.map((f) => (
                  <li key={f} class="flag">
                    {T.flag[f]}
                  </li>
                ))}
              </ul>
            )}
            {rec.classification.withoutForecastSnow && !rec.snowClassChosenByUser && (
              <button type="button" onClick={() => session.setOverride({ snowClass: rec.classification.withoutForecastSnow!.snowClass })}>
                {T.useInstead(rec.classification.withoutForecastSnow.snowClass)}
              </button>
            )}
            <Lines lines={rendered.conditions.filter((_, i) => i >= 2)} />
            {rec.waxBoxEmpty && (
              <p>
                <a href="#/wax-box">{T.setUpBox}</a>
              </p>
            )}
          </div>

          <details class="adjust">
            <summary>{T.adjust}</summary>
            <label>
              {T.temperature}{' '}
              <input
                type="number"
                step={0.5}
                min={-40}
                max={20}
                value={rec.temperatureC}
                onChange={(e) => {
                  const v = Number(e.currentTarget.value)
                  if (Number.isFinite(v)) session.setOverride({ temperatureC: v })
                }}
              />
            </label>
            <label>
              {T.snow}{' '}
              <select
                value={rec.snowClassChosenByUser ? rec.snowClass : ''}
                onChange={(e) => {
                  const v = e.currentTarget.value
                  if (v === '') {
                    const { snowClass: _, ...rest } = session.overrides.value
                    session.overrides.value = rest
                  } else session.setOverride({ snowClass: v as keyof typeof T.snowClass })
                }}
              >
                <option value="">{T.fromWeather}</option>
                {(['new', 'transformed', 'wet', 'icy'] as const).map((c) => (
                  <option key={c} value={c}>
                    {T.snowClass[c]}
                  </option>
                ))}
              </select>
            </label>
          </details>

          <h2>{T.glide}</h2>
          {rec.glide.options.length > 0 ? (
            <ul class="cards">
              {rec.glide.options.map((o) => (
                <WaxCard key={o.product.id} option={o} library={library} boxEmpty={rec.waxBoxEmpty} />
              ))}
            </ul>
          ) : (
            <Lines lines={notMatches(result.explanation.glide, rendered.glide)} />
          )}

          {rec.grip && rendered.grip && (
            <>
              <h2>{T.grip}</h2>
              {rec.grip.options.length > 0 && (
                <ul class="cards">
                  {rec.grip.options.map((o) => (
                    <WaxCard key={o.product.id} option={o} library={library} boxEmpty={rec.waxBoxEmpty} />
                  ))}
                </ul>
              )}
              <Lines lines={notMatches(result.explanation.grip ?? [], rendered.grip)} />
            </>
          )}

          <details class="why">
            <summary>{T.why}</summary>
            <ul>
              {[...rendered.conditions, ...rendered.glide, ...(rendered.grip ?? [])].map((l, i) => (
                <WhyLine key={i} line={l} />
              ))}
            </ul>
          </details>
        </>
      )}

      {w && (
        <p class="attribution small">
          {T.attribution[0]}
          <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
            {T.attribution[1]}
          </a>
          {T.attribution[2]}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
            {T.attribution[3]}
          </a>
          {T.attribution[4]}
        </p>
      )}
      {rec && <p class="disclaimer small">{T.disclaimer}</p>}
    </section>
  )
}
