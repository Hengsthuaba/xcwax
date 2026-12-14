import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { renderToString } from 'preact-render-to-string'
import { build } from 'vite'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { lang } from '../i18n/lang'
import { InstallButton, PwaNotices } from './PwaBar'
import { dismissUpdate, install, installPrompt, needRefresh, online, reloadForUpdate, startPwa, type InstallPromptEvent } from './pwa'

afterEach(() => {
  online.value = true
  needRefresh.value = false
  installPrompt.value = null
  lang.value = 'en'
})

function fakeWindow() {
  return new EventTarget() as unknown as Window
}

function installEvent() {
  const e = new Event('beforeinstallprompt', { cancelable: true }) as InstallPromptEvent
  e.prompt = vi.fn(async () => {})
  e.userChoice = Promise.resolve({ outcome: 'accepted' })
  return e
}

describe('PWA state', () => {
  it('follows online and offline events', () => {
    const w = fakeWindow()
    startPwa(w)
    w.dispatchEvent(new Event('offline'))
    expect(online.value).toBe(false)
    w.dispatchEvent(new Event('online'))
    expect(online.value).toBe(true)
  })

  it('keeps the browser install offer, uses it once, and drops it after install', async () => {
    const w = fakeWindow()
    startPwa(w)
    const e = installEvent()
    w.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(true)
    expect(installPrompt.value).toBe(e)
    await install()
    expect(e.prompt).toHaveBeenCalledOnce()
    expect(installPrompt.value).toBeNull()

    w.dispatchEvent(installEvent())
    w.dispatchEvent(new Event('appinstalled'))
    expect(installPrompt.value).toBeNull()
  })

  it('a new version only shows the toast; the reload happens on the user’s click', async () => {
    const update = vi.fn(async (_reload?: boolean) => {})
    let onNeedRefresh: (() => void) | undefined
    startPwa(fakeWindow(), (options) => {
      onNeedRefresh = options.onNeedRefresh
      return update
    })
    onNeedRefresh?.()
    expect(needRefresh.value).toBe(true)
    expect(update).not.toHaveBeenCalled()

    dismissUpdate()
    expect(needRefresh.value).toBe(false)
    expect(update).not.toHaveBeenCalled()

    onNeedRefresh?.()
    await reloadForUpdate()
    expect(update).toHaveBeenCalledWith(true)
    expect(needRefresh.value).toBe(false)
  })
})

describe('PWA notices', () => {
  it('render nothing when online, up to date and not installable', () => {
    expect(renderToString(<PwaNotices />)).toBe('')
    expect(renderToString(<InstallButton />)).toBe('')
  })

  it('show the offline banner, update toast and install button, in German too', () => {
    online.value = false
    needRefresh.value = true
    installPrompt.value = installEvent()
    expect(renderToString(<PwaNotices />)).toContain('You’re offline. The app uses the weather saved on this device.')
    expect(renderToString(<PwaNotices />)).toMatch(/role="alert".*A new version of xcwax is ready\..*Reload.*Later/)
    expect(renderToString(<InstallButton />)).toContain('Install app')
    lang.value = 'de'
    expect(renderToString(<PwaNotices />)).toMatch(/Du bist offline\..*Neu laden.*Später/)
    expect(renderToString(<InstallButton />)).toContain('App installieren')
  })
})

describe('built PWA (base /xcwax/)', async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'xcwax-pwa-'))
  afterAll(() => rmSync(outDir, { recursive: true, force: true }))
  await build({ configFile: 'vite.config.ts', base: '/xcwax/', logLevel: 'silent', build: { outDir, emptyOutDir: true } })
  const sw = readFileSync(join(outDir, 'sw.js'), 'utf8')
  const precached = [...sw.matchAll(/\burl:\s*"([^"]+)"/g)].map((m) => m[1]!)

  it('has a manifest scoped to the base path with 192 px, 512 px and maskable icons', () => {
    const manifest = JSON.parse(readFileSync(join(outDir, 'manifest.webmanifest'), 'utf8'))
    expect(manifest).toMatchObject({ short_name: 'xcwax', start_url: '/xcwax/', scope: '/xcwax/', display: 'standalone' })
    expect(manifest.icons.map((i: { sizes: string; purpose?: string }) => `${i.sizes}${i.purpose ? ` ${i.purpose}` : ''}`)).toEqual([
      '192x192',
      '512x512',
      '512x512 maskable',
    ])
    for (const icon of manifest.icons) expect(readdirSync(outDir)).toContain(icon.src)
  })

  it('precaches the shell, the icons and the wax library', () => {
    expect(precached).toEqual(expect.arrayContaining(['index.html', 'manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'icon-512.png']))
    const scripts = precached.filter((u) => u.endsWith('.js'))
    expect(scripts.some((u) => readFileSync(join(outDir, u), 'utf8').includes('KX30 Blue Ice Klister'))).toBe(true)
    expect(precached.filter((u) => u.endsWith('.css')).length).toBeGreaterThan(0)
  })

  it('never takes over by itself and never caches weather or place search', () => {
    expect(sw).toMatch(/SKIP_WAITING/)
    expect(sw.match(/skipWaiting\(\)/g)).toHaveLength(1)
    expect(sw).not.toMatch(/clientsClaim/)
    expect(sw).not.toMatch(/open-meteo/)
    expect(sw).toMatch(/NavigationRoute/)
  })
})
