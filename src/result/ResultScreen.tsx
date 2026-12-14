import type { WaxLibrary } from '../data/schema.ts'
import type { Option } from '../engine/match.ts'
import type { WaxReason } from '../explain/reasons.ts'
import { heuristicLabel, renderExplanation, type Lang, type RenderedLine } from '../explain/render.ts'
import type { Place } from '../places/store.ts'
import { PALETTE, tintFor } from './palette.ts'
import type { Session } from './session.ts'
import { formatClock, formatHour, skiTimeOptions } from './skiTime.ts'
import { WaxIcon } from './WaxIcon.tsx'

const LANG: Lang = 'en'

/** UI text; T13 moves it into the EN/DE dictionary. */
const TEXT = {
  technique: 'Technique',
  classic: 'Classic',
  skate: 'Skate',
  skiTime: 'Ski time',
  refresh: 'Refresh weather',
  loading: 'Loading weather…',
  needsConnection: 'This place needs a connection once to load its weather.',
  error: 'Weather couldn’t be loaded. Try again with “Refresh weather”.',
  setUpBox: 'Set up your wax box',
  stale: (clock: string, ageH: number) => `Offline: weather from ${clock}, ${ageH} h old.`,
  shifted: (m: number, delta: number) =>
    `Temperatures moved to ${m} m (${delta > 0 ? '+' : ''}${delta} m, 6.5 °C per 1000 m) until the next weather update.`,
  noSkiTime: 'No weather for this ski time.',
  snowClass: { new: 'New snow', transformed: 'Transformed snow', wet: 'Wet snow', icy: 'Icy snow' },
  flag: { fallingSnow: 'Falling snow', humidNearZero: 'Humid air near 0 °C', littleNaturalSnow: 'Little natural snow' },
  useInstead: (c: string) => `Use ${c.toLowerCase()} instead`,
  adjusted: 'Adjusted',
  reset: 'Reset',
  adjust: 'Adjust temperature or snow',
  temperature: 'Temperature (°C)',
  snow: 'Snow',
  fromWeather: 'From the weather',
  glide: 'Glide wax',
  grip: 'Grip wax',
  noOptions: 'No wax fits.',
  notInBox: 'not in your box',
  pointRange: '±0.5 °C',
  why: 'Why this wax?',
  quoteSource: 'Source',
  attribution: ['Weather data by ', 'Open-Meteo.com', ' (', 'CC BY 4.0', '), adjusted to trail elevation.'],
  disclaimer: 'Estimates from weather models and public product data. No guarantee. Test on snow.',
}

const degC = (x: number) => `${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(x)} °C`

function WaxCard({ option, library, boxEmpty }: { option: Option; library: WaxLibrary; boxEmpty: boolean }) {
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
          {option.range.min === option.range.max ? `${degC(option.range.min)} ${TEXT.pointRange}` : `${degC(option.range.min)} to ${degC(option.range.max)}`}
          {!option.inBox && !boxEmpty && <span class="muted"> · {TEXT.notInBox}</span>}
          {p.unverified && <span> · unverified</span>}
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
      {line.heuristic && <span class="muted"> ({heuristicLabel(LANG)})</span>}
      {line.quotes.map((q, i) => (
        <blockquote key={i} lang="en">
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
  const w = session.weather.value
  const status = session.status.value
  const result = session.result.value
  const timeZone = w?.series.timezone ?? 'UTC'
  const rendered = result ? renderExplanation(result.explanation, LANG) : null
  const rec = result?.recommendation

  return (
    <section class="result" aria-label="Recommendation">
      <div class="controls">
        <fieldset class="technique">
          <legend>{TEXT.technique}</legend>
          {(['classic', 'skate'] as const).map((t) => (
            <label key={t}>
              <input type="radio" name="technique" value={t} checked={session.technique.value === t} onChange={() => (session.technique.value = t)} /> {TEXT[t]}
            </label>
          ))}
        </fieldset>
        <label>
          {TEXT.skiTime}{' '}
          <select value={String(session.skiTime.value)} onChange={(e) => (session.skiTime.value = Number(e.currentTarget.value))} disabled={!w}>
            {skiTimeOptions(session.now.value, w?.series.hours ?? []).map((o) => (
              <option key={o.time} value={String(o.time)} disabled={o.disabled}>
                {formatHour(o.time, timeZone)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => void session.refresh()} disabled={status === 'loading'}>
          {TEXT.refresh}
        </button>
      </div>

      {status === 'loading' && !w && <p>{TEXT.loading}</p>}
      {status === 'needsConnection' && <p role="status">{TEXT.needsConnection}</p>}
      {status === 'error' && <p role="status">{TEXT.error}</p>}
      {w?.refreshFailed && (
        <p class="banner" role="status">
          {TEXT.stale(formatClock(w.fetchedAt, timeZone), Math.max(0, Math.round((session.now.value - w.fetchedAt) / 3_600_000)))}
        </p>
      )}
      {w && w.elevationShiftM !== 0 && <p class="banner small">{TEXT.shifted(place.trailElevation, w.elevationShiftM)}</p>}
      {w && !result && status === 'ready' && <p>{TEXT.noSkiTime}</p>}

      {rec && rendered && (
        <>
          <div class="conditions">
            <p class="headline">
              <span class="temp">{degC(rec.temperatureC)}</span> · <strong>{TEXT.snowClass[rec.snowClass]}</strong>
              {rec.adjusted && (
                <span class="badge">
                  {TEXT.adjusted}{' '}
                  <button type="button" class="link" onClick={() => session.resetOverrides()}>
                    {TEXT.reset}
                  </button>
                </span>
              )}
            </p>
            {rec.classification.flags.length > 0 && (
              <ul class="flags">
                {rec.classification.flags.map((f) => (
                  <li key={f} class="flag">
                    {TEXT.flag[f]}
                  </li>
                ))}
              </ul>
            )}
            {rec.classification.withoutForecastSnow && !rec.snowClassChosenByUser && (
              <button type="button" onClick={() => session.setOverride({ snowClass: rec.classification.withoutForecastSnow!.snowClass })}>
                {TEXT.useInstead(TEXT.snowClass[rec.classification.withoutForecastSnow.snowClass])}
              </button>
            )}
            <Lines lines={rendered.conditions.filter((_, i) => i >= 2)} />
            {rec.waxBoxEmpty && (
              <p>
                <a href="#/wax-box">{TEXT.setUpBox}</a>
              </p>
            )}
          </div>

          <details class="adjust">
            <summary>{TEXT.adjust}</summary>
            <label>
              {TEXT.temperature}{' '}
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
              {TEXT.snow}{' '}
              <select
                value={rec.snowClassChosenByUser ? rec.snowClass : ''}
                onChange={(e) => {
                  const v = e.currentTarget.value
                  if (v === '') {
                    const { snowClass: _, ...rest } = session.overrides.value
                    session.overrides.value = rest
                  } else session.setOverride({ snowClass: v as keyof typeof TEXT.snowClass })
                }}
              >
                <option value="">{TEXT.fromWeather}</option>
                {(['new', 'transformed', 'wet', 'icy'] as const).map((c) => (
                  <option key={c} value={c}>
                    {TEXT.snowClass[c]}
                  </option>
                ))}
              </select>
            </label>
          </details>

          <h2>{TEXT.glide}</h2>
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
              <h2>{TEXT.grip}</h2>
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
            <summary>{TEXT.why}</summary>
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
          {TEXT.attribution[0]}
          <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
            {TEXT.attribution[1]}
          </a>
          {TEXT.attribution[2]}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
            {TEXT.attribution[3]}
          </a>
          {TEXT.attribution[4]}
        </p>
      )}
      {rec && <p class="disclaimer small">{TEXT.disclaimer}</p>}
    </section>
  )
}
