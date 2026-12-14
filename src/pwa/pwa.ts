import { signal } from '@preact/signals'

/**
 * PWA state for the UI (spec §5): online or not, an install offer from the browser,
 * and a waiting new version. A new version never reloads the page by itself;
 * the user reloads from the toast.
 */
export const online = signal(typeof navigator === 'undefined' ? true : navigator.onLine)
export const needRefresh = signal(false)

/** Chrome / Edge / Android: the deferred `beforeinstallprompt` event. Safari has none. */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
export const installPrompt = signal<InstallPromptEvent | null>(null)

let applyUpdate: (() => Promise<void>) | null = null

/** Asks the browser to install the app; the offer is used up either way. */
export async function install() {
  const e = installPrompt.value
  if (!e) return
  installPrompt.value = null
  await e.prompt()
}

/** Activates the waiting service worker; the page reloads once it has taken over. */
export async function reloadForUpdate() {
  needRefresh.value = false
  await applyUpdate?.()
}

export function dismissUpdate() {
  needRefresh.value = false
}

type RegisterSW = (options: { onNeedRefresh?: () => void }) => (reloadPage?: boolean) => Promise<void>

/** Wires browser events to the signals. `registerSW` comes from `virtual:pwa-register` in main.tsx. */
export function startPwa(target: Window, registerSW?: RegisterSW) {
  target.addEventListener('online', () => (online.value = true))
  target.addEventListener('offline', () => (online.value = false))
  target.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installPrompt.value = e as InstallPromptEvent
  })
  target.addEventListener('appinstalled', () => (installPrompt.value = null))
  if (registerSW) {
    const update = registerSW({ onNeedRefresh: () => (needRefresh.value = true) })
    applyUpdate = () => update(true)
  }
}
