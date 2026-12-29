import { expect, test, type Locator, type Page } from 'playwright/test'
import { RESPONSIVE_VIEWPORTS, VIEWPORTS, expectNoHorizontalOverflow } from './responsive-assertions'
import { GAME_CASES, PLAYBACK_SELECTORS, PLAYBACK_TEXT_MIME_TYPE, PREVIEW_MODE_LABELS, SF6_PATH, openSf6Generator } from './support'

const EXPECTED_INPUTS = ['LP', 'MP', 'HP', 'LK']
const HIGHLIGHT_SELECTORS = {
  [PREVIEW_MODE_LABELS.full]: '.mixup-history-entry',
  [PREVIEW_MODE_LABELS.compact]: '.compact-input-row.is-highlighted',
  [PREVIEW_MODE_LABELS.graph]: '.input-graph-item.is-highlighted',
}

async function openPreview(preview: Locator) {
  const summary = preview.locator(PLAYBACK_SELECTORS.toggle)
  if (await summary.getAttribute('aria-expanded') !== 'true') await summary.click()
}

async function expectPreviewHighlighting(preview: Locator, enabled: boolean, inputColor: string) {
  for (const [mode, selector] of Object.entries(HIGHLIGHT_SELECTORS)) {
    await preview.getByRole('button', { name: mode, exact: true }).click()
    const highlighted = preview.locator(selector)
    if (enabled) await expect(highlighted).not.toHaveCount(0)
    else await expect(highlighted).toHaveCount(0)

    if (mode === PREVIEW_MODE_LABELS.full) {
      await expect(preview.locator('.input-history li[title*="Mixup"]')).not.toHaveCount(0)
    } else {
      await expect(preview.locator('.compact-input-action')).toHaveText(EXPECTED_INPUTS)
      await expect(preview.locator('.compact-input-action').filter({ hasText: /^MP$/ })).toHaveCSS('background-color', inputColor)
    }
    if (mode === PREVIEW_MODE_LABELS.compact) {
      const mixup = preview.locator('.compact-inputs[title*="Mixup"]')
      await expect(mixup).toHaveCount(1)
      await expect(mixup).toHaveAttribute('title', /Chosen sequence/)
      const ordinaryColor = await preview.locator('.compact-input-row').first().evaluate((element) => globalThis.getComputedStyle(element).backgroundColor)
      if (enabled) await expect(mixup.locator('.compact-input-row')).not.toHaveCSS('background-color', ordinaryColor)
      else await expect(mixup.locator('.compact-input-row')).toHaveCSS('background-color', ordinaryColor)
    }
    if (mode === PREVIEW_MODE_LABELS.graph) {
      await expect(preview.locator('[data-input-graph-item][title*="Mixup"]')).not.toHaveCount(0)
      await expect(preview.locator('.input-graph-highlights')).toHaveCount(enabled ? 1 : 0)
    }
  }
}

async function uploadMixup(page: Page) {
  await openSf6Generator(page)
  await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles({
    name: 'mixup-highlighting.txt',
    mimeType: PLAYBACK_TEXT_MIME_TYPE,
    buffer: Buffer.from(`${GAME_CASES.sf6.configName}\nLP\nstartmix\n# Chosen sequence\noption 1\nMP W12 HP\noption 1\nHK\nendmix\nLK`),
  })
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await openPreview(preview)
  return preview
}

test('marks mixup rows with a border in forced-colors mode', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  const preview = await uploadMixup(page)
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.full, exact: true }).click()
  await expect(preview.locator(HIGHLIGHT_SELECTORS[PREVIEW_MODE_LABELS.full]).first()).toHaveCSS('border-left-style', 'solid')
})

test('persists mixup highlighting across preview modes, reloads, and games', async ({ page }) => {
  test.slow()
  const preview = await uploadMixup(page)
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.compact, exact: true }).click()
  const inputColor = await preview.locator('.compact-input-action').filter({ hasText: /^MP$/ }).evaluate((element) => globalThis.getComputedStyle(element).backgroundColor)
  await expectPreviewHighlighting(preview, true, inputColor)
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.compact, exact: true }).click()
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expectNoHorizontalOverflow(page)
    if (viewport.width === VIEWPORTS.narrowMobile.width || viewport.width === VIEWPORTS.desktop.width) {
      await preview.locator('.preview-compact-content').screenshot({ path: test.info().outputPath(`compact-highlight-${viewport.width}.png`) })
    }
  }

  await page.getByRole('link', { name: 'Game settings', exact: true }).click()
  const toggle = page.getByRole('checkbox', { name: 'Highlight mixups', exact: true })
  await expect(toggle).toBeChecked()
  await page.locator('.preview-settings').screenshot({ path: test.info().outputPath('preview-settings.png') })
  await toggle.uncheck()
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expect(toggle).toBeVisible()
    await expectNoHorizontalOverflow(page)
  }
  await page.reload()
  await expect(toggle).not.toBeChecked()
  await page.getByRole('link', { name: 'Back to training', exact: true }).click()
  await openPreview(preview)
  await expectPreviewHighlighting(preview, false, inputColor)

  await page.goto(`${GAME_CASES.marvelTokon.path}/settings`)
  await expect(toggle).not.toBeChecked()
  await toggle.check()
  await page.reload()
  await expect(toggle).toBeChecked()
  await page.goto(SF6_PATH)
  await openPreview(preview)
  await expectPreviewHighlighting(preview, true, inputColor)
})
