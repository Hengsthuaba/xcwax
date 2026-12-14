import { createPlacesModel } from './places/model.ts'
import { PlacePicker } from './places/PlacePicker.tsx'
import { createPlaceStore } from './places/store.ts'

const places = createPlacesModel({
  store: createPlaceStore(localStorage),
  language: () => 'en',
  geolocation: 'geolocation' in navigator ? navigator.geolocation : undefined,
})

export function App() {
  return (
    <>
      <main>
        <h1>xcwax</h1>
        <PlacePicker model={places} />
      </main>
      <footer>
        <p>Not affiliated with or endorsed by Swix or Brav. Swix and all product names are trademarks of their owner.</p>
      </footer>
    </>
  )
}
