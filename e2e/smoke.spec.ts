import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import elevation from '../src/places/fixtures/elevation-seefeld.json' with { type: 'json' }
import search from '../src/places/fixtures/search-seefeld.json' with { type: 'json' }
import seefeld from '../src/weather/fixtures/seefeld.json' with { type: 'json' }

/**
 * Smoke test (T17): the built app from search to wax, on a phone, with recorded Open-Meteo
 * answers and the clock at the recording time. No request leaves the machine.
 */

test.use({ serviceWorkers: 'block' })

test('search a place, get glide and grip wax, explain, switch technique, wax box and language', async ({ page }) => {
  await page.clock.setFixedTime(new Date(seefeld.recordedAt))

  const calls = { forecast: 0, search: 0, elevation: 0, other: [] as string[] }
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => {
    calls.other.push(route.request().url())
    return route.abort()
  })
  await page.route('https://geocoding-api.open-meteo.com/v1/search?*', (route) => {
    calls.search++
    return route.fulfill({ json: search })
  })
  await page.route('https://api.open-meteo.com/v1/elevation?*', (route) => {
    calls.elevation++
    return route.fulfill({ json: elevation })
  })
  await page.route('https://api.open-meteo.com/v1/forecast?*', (route) => {
    calls.forecast++
    return route.fulfill({ json: seefeld.response })
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'xcwax', level: 1 })).toBeVisible()

  // 1. Place
  await page.getByLabel('Search for a place').fill('Seefeld')
  await page.getByRole('button', { name: /Seefeld in Tirol/ }).click()
  // A new place starts with trail elevation = the weather model's elevation (Elevation API).
  await expect(page.getByLabel('Trail elevation')).toHaveValue(String(elevation.elevation[0]))

  // 2. Recommendation for classic (the default): snow class, glide and grip cards
  const headline = page.locator('.headline')
  await expect(headline).toHaveText(/^[+-]?\d+(\.\d)? °C · (New|Transformed|Wet|Icy) snow$/)
  const glide = page.locator('section:has(> h2:text-is("Glide wax")) .wax-card')
  const grip = page.locator('section:has(> h2:text-is("Grip wax")) .wax-card')
  await expect(glide.first()).toBeVisible()
  await expect(grip.first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open-Meteo.com' })).toHaveAttribute('href', 'https://open-meteo.com/')
  await expect(page.getByText('Estimates from weather models and public product data. No guarantee. Test on snow.')).toBeVisible()

  // 3. "Why this wax?" quotes Swix with a link to the product page
  await page.getByText('Why this wax?').click()
  const quoteLink = page.locator('details.why blockquote a').first()
  await expect(quoteLink).toHaveAttribute('href', /^https:\/\/swixsport\.com\//)

  // 4. The result screen passes axe (WCAG 2.1 AA) with the panel open, in light and dark mode
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(axe.violations.map((v) => `${colorScheme} ${v.id}: ${v.nodes.length}× ${v.help}`)).toEqual([])
  }
  await page.emulateMedia({ colorScheme: 'light' })

  // 5. Skate: glide only
  await page.getByLabel('Skate').check()
  await expect(grip).toHaveCount(0)
  await expect(glide.first()).toBeVisible()

  // 6. Wax box: own PS solid only, then the recommendation shows only PS waxes
  await page.getByRole('navigation').getByRole('link', { name: 'Wax box' }).click()
  await page.getByLabel(/PS solid/).check()
  await page.getByRole('link', { name: 'Back to recommendation' }).click()
  await expect(glide.first()).toBeVisible()
  for (const name of await glide.locator('strong').allInnerTexts()) expect(name).toMatch(/^PS\d+ /)

  // 7. German
  await page.getByRole('button', { name: 'Sprache: Deutsch' }).click()
  await expect(page.getByRole('heading', { name: 'Gleitwachs' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')

  // One forecast call in total: technique, wax box and language never refetch (spec §3).
  expect(calls).toEqual({ forecast: 1, search: 1, elevation: 1, other: [] })
  expect(errors).toEqual([])
})
