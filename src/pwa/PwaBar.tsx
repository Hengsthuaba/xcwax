import { t } from '../i18n/lang.ts'
import { dismissUpdate, install, installPrompt, needRefresh, online, reloadForUpdate } from './pwa.ts'

/** Install button for the header; shown only when the browser offers installation. */
export function InstallButton() {
  if (!installPrompt.value) return null
  return (
    <button type="button" class="install" onClick={() => void install()}>
      {t.value.pwa.install}
    </button>
  )
}

/** Offline banner at the top, update toast at the bottom. */
export function PwaNotices() {
  const T = t.value.pwa
  return (
    <>
      {!online.value && (
        <p class="banner offline" role="status">
          {T.offline}
        </p>
      )}
      {needRefresh.value && (
        <div class="toast" role="alert">
          <span>{T.updateReady}</span>
          <button type="button" onClick={() => void reloadForUpdate()}>
            {T.reload}
          </button>
          <button type="button" class="link" onClick={dismissUpdate}>
            {T.later}
          </button>
        </div>
      )}
    </>
  )
}
