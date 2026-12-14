import { formatIssues, waxLibrarySchema, type WaxLibrary } from './schema.ts'

/** Parses raw wax data, throwing one readable error listing every problem. */
export function validateWaxLibrary(raw: unknown, source = 'data/swix-products.json'): WaxLibrary {
  const result = waxLibrarySchema.safeParse(raw)
  if (!result.success) {
    throw new Error(`Invalid wax data in ${source}:\n${formatIssues(result.error)}`)
  }
  return result.data
}
