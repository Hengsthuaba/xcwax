import { defineConfig } from 'vitest/config'
import preact from '@preact/preset-vite'
import { VitePWA } from 'vite-plugin-pwa'
import { resolveBasePath } from './base-path.ts'
import { validateWaxData } from './src/data/vite-plugin-validate-wax.ts'

export default defineConfig({
  base: resolveBasePath(process.env.BASE_PATH),
  plugins: [
    validateWaxData(),
    preact(),
    VitePWA({
      // Spec §5: a new version waits for the user's "Reload"; it never reloads by itself.
      registerType: 'prompt',
      injectRegister: false,
      // Same minified service worker in tests as in the deployed build.
      mode: 'production',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'xcwax – cross-country ski wax',
        short_name: 'xcwax',
        description: 'Free, open-source cross-country ski wax recommender for Swix wax, based on local weather.',
        lang: 'en',
        theme_color: '#1d4f7a',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The shell and the wax library (bundled into the JS) are precached.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // Weather and place search are not cached by the service worker: weather lives in IndexedDB (spec §3).
        runtimeCaching: [],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.{ts,tsx}', '*.test.ts'],
  },
})
