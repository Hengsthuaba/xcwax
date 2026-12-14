/**
 * Normalises the public base path the app is served from.
 * GitHub Pages serves it under `/xcwax/`, an own domain under `/` (ADR 0004).
 */
export function resolveBasePath(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/^\/+|\/+$/g, '')
  return trimmed === '' ? '/' : `/${trimmed}/`
}
