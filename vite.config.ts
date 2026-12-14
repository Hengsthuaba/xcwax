import { defineConfig } from 'vitest/config'
import preact from '@preact/preset-vite'
import { resolveBasePath } from './base-path.ts'
import { validateWaxData } from './src/data/vite-plugin-validate-wax.ts'

export default defineConfig({
  base: resolveBasePath(process.env.BASE_PATH),
  plugins: [validateWaxData(), preact()],
  test: {
    include: ['src/**/*.test.{ts,tsx}', '*.test.ts'],
  },
})
