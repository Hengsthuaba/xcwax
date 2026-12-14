import { signal } from '@preact/signals'
import { library } from './data/library.ts'
import { lang, persistLang, t } from './i18n/lang.ts'
import { createPlacesModel } from './places/model.ts'
import { InstallButton, PwaNotices } from './pwa/PwaBar.tsx'
import { PlacePicker } from './places/PlacePicker.tsx'
import { createPlaceStore } from './places/store.ts'
import { ResultScreen } from './result/ResultScreen.tsx'
import { createSession } from './result/session.ts'
import { createWaxBoxModel } from './waxbox/model.ts'
import { WaxBoxScreen } from './waxbox/WaxBoxScreen.tsx'
import { openWeatherStore } from './weather/cache.ts'

persistLang(localStorage)

const places = createPlacesModel({
  store: createPlaceStore(localStorage),
  language: () => lang.value,
  geolocation: 'geolocation' in navigator ? navigator.geolocation : undefined,
})
const waxBox = createWaxBoxModel(localStorage, library)
const session = createSession({ place: places.current, weatherStore: openWeatherStore(), storage: localStorage, library, waxBox: waxBox.ids })

/** Two views, addressed by hash so the browser's Back button works on any base path. */
type View = 'result' | 'waxBox'
const viewFromHash = (): View => (location.hash === '#/wax-box' ? 'waxBox' : 'result')
const view = signal<View>(viewFromHash())
addEventListener('hashchange', () => {
  view.value = viewFromHash()
  scrollTo(0, 0)
})

export function App() {
  const place = places.current.value
  const T = t.value
  return (
    <>
      <header class="top">
        <h1 class="brand">
          <a href="#/">xcwax</a>
        </h1>
        <nav>
          {view.value === 'result' ? <a href="#/wax-box">{T.nav.waxBox}</a> : <a href="#/">{T.nav.back}</a>}{' '}
          <button type="button" class="lang" lang={lang.value === 'en' ? 'de' : 'en'} onClick={() => (lang.value = lang.value === 'en' ? 'de' : 'en')}>
            {T.switchTo}
          </button>{' '}
          <InstallButton />
        </nav>
      </header>
      <PwaNotices />
      <main>
        {view.value === 'waxBox' ? (
          <WaxBoxScreen model={waxBox} library={library} />
        ) : (
          <>
            <PlacePicker model={places} />
            {place && <ResultScreen session={session} place={place} library={library} />}
          </>
        )}
      </main>
      <footer>
        <p>{T.footer}</p>
      </footer>
    </>
  )
}
