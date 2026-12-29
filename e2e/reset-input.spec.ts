import { expect, test } from 'playwright/test'
import { MINIMUM_TOUCH_TARGET_PX, VIEWPORTS, expectNoHorizontalOverflow } from './responsive-assertions'
import { E2E_LABELS, GAME_CASES, PLAYBACK_SELECTORS, PREVIEW_MODE_LABELS, SF6_PATH, openPlaybackFile, readTokenColor } from './support'

const RESET_SHORTCUT_BUTTON = 'BtnShoulderR'

for (const game of Object.values(GAME_CASES)) {
  test(`previews and generates RESET for ${game.name}`, async ({ page }) => {
    await page.goto(game.path)
    await page.getByLabel(E2E_LABELS.eddieinputSequence).fill(`${game.representativeAction} RESET W10`)
    await page.getByLabel(E2E_LABELS.eddieinputSequence).blur()
    const preview = page.locator(PLAYBACK_SELECTORS.preview)
    await preview.locator(PLAYBACK_SELECTORS.toggle).click()

    for (const mode of [PREVIEW_MODE_LABELS.full, PREVIEW_MODE_LABELS.compact, PREVIEW_MODE_LABELS.graph, PREVIEW_MODE_LABELS.schema]) {
      await preview.getByRole('button', { name: mode, exact: true }).click()
      await expect(preview.locator('.input-error')).toHaveCount(0)
      await expect(preview).toContainText(game.representativeAction)
    }

    await expect(await openPlaybackFile(page)).toContainText(`${game.representativeAction} RESET W10`)
    await expect(page.getByRole('status')).toContainText('RESET is not bound')
    await expect(page.locator('.playback-file')).not.toContainText('Unknown input')
  })
}

test('binds and persists the SF6 reset shortcut', async ({ page }) => {
  await page.goto(`${SF6_PATH}/settings`)
  await page.getByLabel('Bind Back', { exact: true }).click()
  const options = page.locator('.binding-select[open] .binding-select-options')
  await expect(options.getByRole('button', { name: 'Reset', exact: true })).toHaveCount(0)
  await options.getByRole('button', { name: 'FN', exact: true }).click()
  await expect(page.getByLabel(E2E_LABELS.resetShortcutButton).locator('option[value="BtnBack"]')).toBeDisabled()
  await page.getByLabel(E2E_LABELS.resetShortcutButton).selectOption(RESET_SHORTCUT_BUTTON)
  await expect(page.getByLabel('Use FN modifier')).toBeChecked()

  for (const viewport of [VIEWPORTS.narrowMobile, VIEWPORTS.mobile, VIEWPORTS.desktop]) {
    await page.setViewportSize(viewport)
    await expectNoHorizontalOverflow(page)
  }

  await page.reload()
  await expect(page.getByLabel(E2E_LABELS.resetShortcutButton)).toHaveValue(RESET_SHORTCUT_BUTTON)
  await page.locator('.game-config-json-preview > summary').click()
  await expect(page.locator('.game-config-preview')).toContainText('"RESET": "FN+RESET_BUTTON"')
  await expect(page.locator('.game-config-preview')).toContainText(`"RESET_BUTTON": "${RESET_SHORTCUT_BUTTON}"`)
  await page.getByRole('link', { name: 'Back to training' }).click()
  await page.getByLabel(E2E_LABELS.eddieinputSequence).fill('RESET')
  await page.getByLabel(E2E_LABELS.eddieinputSequence).blur()
  await expect(await openPlaybackFile(page)).toContainText('RESET')
  await expect(page.getByRole('status')).toHaveCount(0)
})

test('styles preview mode controls across viewport widths', async ({ page }) => {
  await page.goto(SF6_PATH)
  await page.getByLabel(E2E_LABELS.eddieinputSequence).fill('LP W10 MP')
  await page.getByLabel(E2E_LABELS.eddieinputSequence).blur()
  const previews = [
    page.locator('.sequence-panel').first().locator('.sequence-preview'),
    page.locator(PLAYBACK_SELECTORS.sectionPreview),
    page.locator(PLAYBACK_SELECTORS.preview),
  ]

  const selectedBackground = await readTokenColor(page, '--color-primary')
  const unselectedBackground = await readTokenColor(page, '--color-surface')

  for (const preview of previews) {
    await preview.locator(PLAYBACK_SELECTORS.toggle).click()
    const tabs = preview.getByRole('group', { name: 'Preview mode', exact: true })
    await expect(tabs).toHaveCSS('display', 'flex')
    const full = tabs.getByRole('button', { name: PREVIEW_MODE_LABELS.full, exact: true })
    await expect(full).toHaveCSS('background-color', selectedBackground)
    const compact = tabs.getByRole('button', { name: PREVIEW_MODE_LABELS.compact, exact: true })
    await compact.click()
    await expect(compact).toHaveCSS('background-color', selectedBackground)
    await expect(full).toHaveCSS('background-color', unselectedBackground)
    for (const viewport of [VIEWPORTS.narrowMobile, VIEWPORTS.mobile, VIEWPORTS.desktop]) {
      await page.setViewportSize(viewport)
      await expect(full).toHaveCSS('min-height', `${MINIMUM_TOUCH_TARGET_PX}px`)
      await expectNoHorizontalOverflow(page)
      await tabs.screenshot({ path: test.info().outputPath(`preview-tabs-${previews.indexOf(preview)}-${viewport.width}.png`) })
    }
  }
})
