import { signal } from '@preact/signals'
import { library } from './data/library.ts'
import { createPlacesModel } from './places/model.ts'
import { PlacePicker } from './places/PlacePicker.tsx'
import { createPlaceStore } from './places/store.ts'
import { ResultScreen } from './result/ResultScreen.tsx'
import { createSession } from './result/session.ts'
import { openWeatherStore } from './weather/cache.ts'

const places = createPlacesModel({
  store: createPlaceStore(localStorage),
  language: () => 'en',
  geolocation: 'geolocation' in navigator ? navigator.geolocation : undefined,
})

/** Empty until the wax box screen (T12): the engine then matches the whole library. */
const waxBox = signal<readonly string[]>([])

const session = createSession({ place: places.current, weatherStore: openWeatherStore(), storage: localStorage, library, waxBox })

export function App() {
  const place = places.current.value
  return (
    <>
      <main>
        <h1>xcwax</h1>
        <PlacePicker model={places} />
        {place && <ResultScreen session={session} place={place} library={library} />}
      </main>
      <footer>
        <p>Not affiliated with or endorsed by Swix or Brav. Swix and all product names are trademarks of their owner.</p>
      </footer>
    </>
  )
}
