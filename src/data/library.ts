import raw from '../../data/swix-products.json'
import type { WaxLibrary } from './schema'

/**
 * The wax library as shipped. The build and the tests validate this file
 * against the schema, so the app doesn't ship zod or re-check it at runtime.
 */
export const library = raw as unknown as WaxLibrary
