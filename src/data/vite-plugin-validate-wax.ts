import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { validateWaxLibrary } from './validate.ts'

/** Fails `vite build` and `vite dev` start-up when the wax data file is invalid. */
export function validateWaxData(file = 'data/swix-products.json'): Plugin {
  return {
    name: 'xcwax:validate-wax-data',
    buildStart() {
      const path = resolve(file)
      this.addWatchFile(path)
      validateWaxLibrary(JSON.parse(readFileSync(path, 'utf8')), file)
    },
  }
}
