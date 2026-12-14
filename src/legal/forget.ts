import { DB_NAME } from '../weather/cache.ts'

/** Every localStorage key the app writes starts with this. */
const PREFIX = 'xcwax.'

/**
 * Deletes everything xcwax keeps on this device (privacy page): saved places, last place,
 * wax box, technique, language, and the weather cache. The app files in the service worker
 * cache hold no personal data and stay, so the app still opens offline.
 */
export async function forgetEverything(storage: Storage, factory: IDBFactory): Promise<string[]> {
  const keys: string[] = []
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (key?.startsWith(PREFIX)) keys.push(key)
  }
  for (const key of keys) storage.removeItem(key)
  await new Promise<void>((resolve) => {
    const request = factory.deleteDatabase(DB_NAME)
    // "blocked": this page still holds the weather cache open; the delete runs as soon as the reload closes it.
    request.onsuccess = request.onerror = request.onblocked = () => resolve()
  })
  return keys
}
