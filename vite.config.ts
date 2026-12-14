import { defineConfig } from 'vitest/config'
import preact from '@preact/preset-vite'
import { resolveBasePath } from './base-path.ts'

export default defineConfig({
  base: resolveBasePath(process.env.BASE_PATH),
  plugins: [preact()],
  test: {
    include: ['src/**/*.test.ts', '*.test.ts'],
  },
})
