import { expect, test } from 'playwright/test'
import {
  E2E_LABELS,
  GAME_CASES,
  openPlaybackFile,
  openSf6Generator,
} from './support'

test('opens the SF6 generator from the home page', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Kakuto Dojo' })).toBeVisible()
  await page.getByRole('link', { name: /training setup/i }).click()
  await expect(page.getByRole('heading', { name: E2E_LABELS.selectGame })).toBeVisible()

  await page.getByRole('link', { name: /choose sf6/i }).click()
  await expect(page).toHaveURL(/\/training\/sf6\/?$/)
  await expect(page.getByRole('heading', { name: E2E_LABELS.eddieinputGenerator })).toBeVisible()
  await expect(page.locator('.playback-file > .collapsible-summary')).toBeVisible()
  await expect(page.locator('.playback-file > .collapsible-summary')).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('link', { name: 'Change game' }).click()
  await expect(page.getByRole('heading', { name: E2E_LABELS.selectGame })).toBeVisible()
  await expect(page.getByRole('link', { name: /choose avatar legends/i })).toBeVisible()
  await expect(page.getByRole('link', { name: /choose marvel tōkon/i })).toBeVisible()
  await page.getByRole('link', { name: 'Back to the dojo', exact: true }).click()
  await expect(page).toHaveURL('/')
})

test('opens the Avatar Legends generator with Flow controls', async ({ page }) => {
  await page.goto('/training')

  await page.getByRole('link', { name: /choose avatar legends/i }).click()
  await expect(page).toHaveURL(new RegExp(`${GAME_CASES.avatarLegends.path}/?$`))
  await expect(page.getByRole('heading', { name: E2E_LABELS.eddieinputGenerator })).toBeVisible()
  await expect(page.getByLabel('Character').locator('option')).toHaveCount(12)
  await expect(page.getByLabel('Character')).toContainText('Nightmare Korra')

  await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()
  await expect(page.getByLabel('Flow action')).toBeVisible()
  await expect(await openPlaybackFile(page)).toContainText('configs\\dojo-avatar-legends-standard.json')
})


test('opens settings and returns to the generator', async ({ page }) => {
  await openSf6Generator(page)

  await page.getByRole('link', { name: E2E_LABELS.gameSettings }).click()
  await expect(page).toHaveURL(/\/training\/sf6\/settings$/)
  await expect(page.getByRole('heading', { name: E2E_LABELS.gameSettings })).toBeVisible()
  await expect(page.getByText('Default press length')).toBeVisible()

  await page.getByRole('link', { name: 'Back to training' }).click()
  await expect(page).toHaveURL(/\/training\/sf6\/?$/)
  await expect(page.getByRole('heading', { name: E2E_LABELS.eddieinputGenerator })).toBeVisible()
})
