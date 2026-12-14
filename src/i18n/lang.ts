import { computed, effect, signal } from '@preact/signals'
import { DICTIONARY } from './dictionary.ts'

export type Lang = 'en' | 'de'

export const LANG_KEY = 'xcwax.lang.v1'

/** The saved language, else German for a German browser, else English. */
export function initialLang(storage: Pick<Storage, 'getItem'> | undefined, browserLanguages: readonly string[] = []): Lang {
  const saved = storage?.getItem(LANG_KEY)
  if (saved === 'en' || saved === 'de') return saved
  return browserLanguages.find((l) => /^(en|de)\b/i.test(l))?.slice(0, 2).toLowerCase() === 'de' ? 'de' : 'en'
}

const hasDom = typeof document !== 'undefined'

/** The app language. Tests set it directly; the app starts it from the device. */
export const lang = signal<Lang>(
  hasDom ? initialLang(localStorage, typeof navigator === 'undefined' ? [] : navigator.languages) : 'en',
)

/** The current dictionary. */
export const t = computed(() => DICTIONARY[lang.value])

/** Locale for numbers and times. */
export const locale = (l: Lang) => (l === 'de' ? 'de-DE' : 'en-GB')

/**
 * Keeps <html lang> in step (screen readers, hyphenation) and saves the language once the user
 * switches it; a language only detected from the browser isn't written to the device.
 */
export function persistLang(storage: Storage) {
  let first = true
  return effect(() => {
    document.documentElement.lang = lang.value
    if (!first) storage.setItem(LANG_KEY, lang.value)
    first = false
  })
}
