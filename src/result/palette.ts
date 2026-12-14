/**
 * Our own palette for tinting results by wax colour (spec §5). Not Swix's
 * colours: chosen so text on every tint meets WCAG AA (4.5:1) in light and
 * dark mode; a test checks it.
 */

export interface Tint {
  /** Fill for the wax illustration. */
  swatch: string
  light: { bg: string; fg: string }
  dark: { bg: string; fg: string }
}

export const PALETTE = {
  polar: { swatch: '#d9eef5', light: { bg: '#eef7fa', fg: '#123b4a' }, dark: { bg: '#163642', fg: '#e3f3f8' } },
  turquoise: { swatch: '#2bb3b1', light: { bg: '#e3f6f5', fg: '#0d4644' }, dark: { bg: '#0f3b3a', fg: '#d8f4f3' } },
  green: { swatch: '#3c9a4a', light: { bg: '#e8f5ea', fg: '#18451f' }, dark: { bg: '#173a1d', fg: '#dcf1df' } },
  blue: { swatch: '#2f6fd0', light: { bg: '#e8f0fc', fg: '#163a73' }, dark: { bg: '#172f55', fg: '#dfe9fb' } },
  violet: { swatch: '#7b4fc9', light: { bg: '#f1ebfb', fg: '#3b2170' }, dark: { bg: '#2e1f50', fg: '#ece4fa' } },
  red: { swatch: '#d0392f', light: { bg: '#fcebea', fg: '#6e1a14' }, dark: { bg: '#4d1914', fg: '#fbe2e0' } },
  yellow: { swatch: '#f2c230', light: { bg: '#fdf6dc', fg: '#5a4500' }, dark: { bg: '#463a0c', fg: '#fbf1cf' } },
  silver: { swatch: '#a9b0b7', light: { bg: '#f1f3f5', fg: '#30373e' }, dark: { bg: '#2d3237', fg: '#eceff2' } },
  black: { swatch: '#2b2b2b', light: { bg: '#ececec', fg: '#1f1f1f' }, dark: { bg: '#262626', fg: '#ededed' } },
  neutral: { swatch: '#c9c4b8', light: { bg: '#f5f3ef', fg: '#3a362e' }, dark: { bg: '#302d28', fg: '#efebe3' } },
} as const satisfies Record<string, Tint>

export type TintName = keyof typeof PALETTE

const ORDER: TintName[] = ['polar', 'turquoise', 'green', 'violet', 'blue', 'red', 'yellow', 'silver', 'black']

/** Picks the tint for a wax colour word: the first part of "red/silver", the base of "violet special". */
export function tintFor(waxColour: string | undefined): TintName {
  const first = (waxColour ?? '').split('/')[0]!
  return ORDER.find((name) => first.includes(name)) ?? 'neutral'
}

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}
