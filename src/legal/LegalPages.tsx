import { useSignal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { lang, t } from '../i18n/lang.ts'
import { forgetEverything } from './forget.ts'

/** Long-form pages (spec §6). Each language is written out in full rather than pieced together from strings. */

export const REPO_URL = 'https://github.com/Hengsthuaba/xcwax'
const ISSUES_URL = `${REPO_URL}/issues`
const DATA_NOTICE_URL = `${REPO_URL}/blob/main/DATA-NOTICE.md`
const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`
const OPEN_METEO = 'https://open-meteo.com/'
const OPEN_METEO_TERMS = 'https://open-meteo.com/en/terms'
const CC_BY = 'https://creativecommons.org/licenses/by/4.0/'
const SWIX = 'https://swixsport.com/'
const GITHUB_PRIVACY = 'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement'
const GITHUB_PAGES_DATA = 'https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages#data-collection'

/** Date the privacy text was last checked against the code and the recipients' terms. */
export const PRIVACY_AS_OF = '2026-12-14'

const A = ({ href, children }: { href: string; children: ComponentChildren }) => (
  <a href={href} rel="noopener noreferrer" target="_blank">
    {children}
  </a>
)

const Storage = () =>
  lang.value === 'de' ? (
    <ul>
      <li>gespeicherte Orte mit ihrer Loipenhöhe und der zuletzt geöffnete Ort</li>
      <li>deine Wachsbox, die gewählte Technik und die Sprache</li>
      <li>das zuletzt geladene Wetter je Ort, damit die App offline funktioniert</li>
      <li>die Dateien der App selbst (für den Offline-Betrieb)</li>
    </ul>
  ) : (
    <ul>
      <li>saved places with their trail elevation, and the last place you opened</li>
      <li>your wax box, the chosen technique and the language</li>
      <li>the last weather loaded for each place, so the app works offline</li>
      <li>the app’s own files (to run offline)</li>
    </ul>
  )

function ForgetButton() {
  const T = t.value.legal
  const step = useSignal<'idle' | 'confirm'>('idle')
  if (step.value === 'idle')
    return (
      <button type="button" onClick={() => (step.value = 'confirm')}>
        {T.deleteAll}
      </button>
    )
  return (
    <p role="alert">
      {T.confirmDelete}{' '}
      <button
        type="button"
        onClick={async () => {
          await forgetEverything(localStorage, indexedDB)
          location.replace(location.pathname)
        }}
      >
        {T.confirmYes}
      </button>{' '}
      <button type="button" class="link" onClick={() => (step.value = 'idle')}>
        {T.cancel}
      </button>
    </p>
  )
}

export function PrivacyPage() {
  const de = lang.value === 'de'
  return (
    <article class="legal" aria-labelledby="privacy-title">
      {de ? (
        <>
          <h2 id="privacy-title">Datenschutz</h2>
          <p class="small muted">Stand: {PRIVACY_AS_OF}</p>
          <p>
            <strong>Kurz:</strong> xcwax hat keinen eigenen Server, keine Konten, keine Cookies, keine Analyse, kein Tracking und keine Werbung. Deine Daten
            bleiben auf deinem Gerät. Nur zwei Stellen bekommen etwas: GitHub, weil es die App ausliefert, und Open-Meteo, weil es das Wetter liefert.
          </p>

          <h3>Wer hinter xcwax steht</h3>
          <p>
            xcwax ist ein kostenloses Open-Source-Hobbyprojekt ohne Einnahmen, betreut vom GitHub-Nutzer „Hengsthuaba“. Fragen zum Datenschutz bitte als{' '}
            <A href={ISSUES_URL}>Issue auf GitHub</A>.
          </p>

          <h3>GitHub Pages (Hosting)</h3>
          <p>
            Die App liegt auf GitHub Pages (GitHub, Inc., USA). Beim Laden bekommt GitHub wie bei jeder Website deine IP-Adresse, Browserdaten und die
            aufgerufene Adresse; laut GitHub werden die IP-Adressen von Besuchern aus Sicherheitsgründen protokolliert (
            <A href={GITHUB_PAGES_DATA}>GitHub-Pages-Dokumentation</A>, <A href={GITHUB_PRIVACY}>Datenschutzerklärung von GitHub</A>).
          </p>

          <h3>Open-Meteo (Wetter, Ortssuche, Höhe)</h3>
          <p>
            Dein Browser fragt <A href={OPEN_METEO}>Open-Meteo</A> (OpenMeteo GmbH, Bürglen, Schweiz) direkt, ohne Umweg über einen Server von xcwax.
            Open-Meteo bekommt dabei deine IP-Adresse und:
          </p>
          <ul>
            <li>fürs Wetter: die Koordinaten des Orts (auf 4 Nachkommastellen gerundet, etwa 10 m) und die Loipenhöhe</li>
            <li>für die Ortssuche: den eingegebenen Text und die App-Sprache</li>
            <li>für die Höhe des Wettermodells: die Koordinaten des Orts</li>
          </ul>
          <p>
            Laut Open-Meteo können die Server-Logs Koordinaten enthalten, werden nicht weitergegeben und nach 90 Tagen gelöscht (
            <A href={OPEN_METEO_TERMS}>Nutzungsbedingungen von Open-Meteo</A>).
          </p>

          <h3>Dein Standort</h3>
          <p>
            Nur wenn du „Meinen Standort verwenden“ tippst, fragt der Browser um Erlaubnis. Die Koordinaten gehen dann nur an Open-Meteo wie oben und werden
            nicht gespeichert, solange du den Ort nicht speicherst.
          </p>

          <h3>Was auf deinem Gerät bleibt</h3>
          <p>Im Speicher deines Browsers (localStorage, IndexedDB, Service-Worker-Cache), nie hochgeladen:</p>
          <Storage />
          <p>
            Du kannst alles hier löschen oder über die Website-Daten in den Browsereinstellungen. Die App-Dateien bleiben, damit xcwax weiter offline startet.
          </p>
        </>
      ) : (
        <>
          <h2 id="privacy-title">Privacy</h2>
          <p class="small muted">As of {PRIVACY_AS_OF}</p>
          <p>
            <strong>In short:</strong> xcwax has no server of its own, no accounts, no cookies, no analytics, no tracking and no ads. Your data stays on your
            device. Only two parties receive anything: GitHub, because it serves the app, and Open-Meteo, because it provides the weather.
          </p>

          <h3>Who runs xcwax</h3>
          <p>
            xcwax is a free, open-source hobby project with no income, maintained by the GitHub user “Hengsthuaba”. For privacy questions, please open an{' '}
            <A href={ISSUES_URL}>issue on GitHub</A>.
          </p>

          <h3>GitHub Pages (hosting)</h3>
          <p>
            The app is hosted on GitHub Pages (GitHub, Inc., USA). Loading it sends your IP address, browser details and the page address to GitHub, as with any
            website; GitHub says it logs visitors’ IP addresses for security purposes (<A href={GITHUB_PAGES_DATA}>GitHub Pages documentation</A>,{' '}
            <A href={GITHUB_PRIVACY}>GitHub’s privacy statement</A>).
          </p>

          <h3>Open-Meteo (weather, place search, elevation)</h3>
          <p>
            Your browser asks <A href={OPEN_METEO}>Open-Meteo</A> (OpenMeteo GmbH, Bürglen, Switzerland) directly, never through a server of ours. Open-Meteo
            receives your IP address and:
          </p>
          <ul>
            <li>for weather: the place’s coordinates (rounded to 4 decimals, about 10 m) and the trail elevation</li>
            <li>for place search: the text you type and the app language</li>
            <li>for the weather model’s elevation: the place’s coordinates</li>
          </ul>
          <p>
            Open-Meteo says its server logs may contain coordinates, aren’t shared with third parties and are deleted after 90 days (
            <A href={OPEN_METEO_TERMS}>Open-Meteo terms</A>).
          </p>

          <h3>Your location</h3>
          <p>
            Only when you tap “Use my location” does the browser ask for permission. The coordinates then go only to Open-Meteo as above, and aren’t stored unless
            you save the place.
          </p>

          <h3>What stays on your device</h3>
          <p>In your browser’s storage (localStorage, IndexedDB, service worker cache), never uploaded:</p>
          <Storage />
          <p>You can delete all of it here, or through the site data in your browser settings. The app files stay, so xcwax still opens offline.</p>
        </>
      )}
      <ForgetButton />
    </article>
  )
}

export function AboutPage() {
  const de = lang.value === 'de'
  return (
    <article class="legal" aria-labelledby="about-title">
      {de ? (
        <>
          <h2 id="about-title">Über xcwax</h2>
          <p>
            xcwax empfiehlt Swix-Wachs für den Langlauf: Steigwachs für klassisch, Gleitwachs für klassisch und Skating. Kostenlos, ohne Konto, ohne Werbung.
          </p>
          <h3>So entsteht die Empfehlung</h3>
          <ol>
            <li>Das Wetter der letzten 21 Tage und der nächsten 3 Tage kommt stündlich von Open-Meteo, umgerechnet auf die Loipenhöhe.</li>
            <li>
              Daraus ordnet die App den Schnee einer von vier Klassen zu: Neuschnee, umgewandelt, nass oder vereist. Die Schwellen dafür sind App-Faustregeln,
              nicht von Swix.
            </li>
            <li>Die Lufttemperatur zur Skizeit wird mit den Temperaturbereichen verglichen, die Swix auf seinen Produktseiten nennt.</li>
            <li>Gezeigt werden nur Wachse aus deiner Wachsbox. „Warum dieses Wachs?“ nennt für jede Zeile die Regel und den Swix-Satz dahinter.</li>
          </ol>
          <p class="disclaimer">{t.value.result.disclaimer}</p>
          <h3>Quellen</h3>
          <ul>
            <li>
              Wetterdaten von <A href={OPEN_METEO}>Open-Meteo.com</A> (<A href={CC_BY}>CC BY 4.0</A>), auf die Loipenhöhe umgerechnet.
            </li>
            <li>
              Wachsdaten von den öffentlichen Produktseiten auf <A href={SWIX}>swixsport.com</A>. Zitierte Swix-Sätze bleiben © ihres Inhabers; siehe{' '}
              <A href={DATA_NOTICE_URL}>Hinweis zu den Wachsdaten</A>.
            </li>
          </ul>
          <p>{t.value.footer}</p>
          <h3>Open Source</h3>
          <p>
            Der Code steht unter der <A href={LICENSE_URL}>MIT-Lizenz</A> auf <A href={REPO_URL}>GitHub</A>. Falsche Wachsdaten oder Fehler bitte als{' '}
            <A href={ISSUES_URL}>Issue</A> melden.
          </p>
        </>
      ) : (
        <>
          <h2 id="about-title">About xcwax</h2>
          <p>xcwax recommends Swix wax for cross-country skiing: grip wax for classic, glide wax for classic and skating. Free, no account, no ads.</p>
          <h3>How the recommendation works</h3>
          <ol>
            <li>Hourly weather for the last 21 days and the next 3 comes from Open-Meteo, adjusted to the trail elevation.</li>
            <li>From it the app sorts the snow into one of four classes: new, transformed, wet or icy. The thresholds are app heuristics, not from Swix.</li>
            <li>The air temperature at ski time is matched against the temperature ranges Swix gives on its product pages.</li>
            <li>Only waxes in your wax box are shown. “Why this wax?” gives the rule and the Swix sentence behind every line.</li>
          </ol>
          <p class="disclaimer">{t.value.result.disclaimer}</p>
          <h3>Sources</h3>
          <ul>
            <li>
              Weather data by <A href={OPEN_METEO}>Open-Meteo.com</A> (<A href={CC_BY}>CC BY 4.0</A>), adjusted to trail elevation.
            </li>
            <li>
              Wax data from the public product pages on <A href={SWIX}>swixsport.com</A>. Quoted Swix sentences remain © their owner; see the{' '}
              <A href={DATA_NOTICE_URL}>wax data notice</A>.
            </li>
          </ul>
          <p>{t.value.footer}</p>
          <h3>Open source</h3>
          <p>
            The code is <A href={LICENSE_URL}>MIT licensed</A> on <A href={REPO_URL}>GitHub</A>. Please report wrong wax data or bugs as an{' '}
            <A href={ISSUES_URL}>issue</A>.
          </p>
        </>
      )}
    </article>
  )
}
