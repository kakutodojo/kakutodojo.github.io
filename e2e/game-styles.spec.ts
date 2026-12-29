import { expect, test, type Locator } from 'playwright/test'
import { BINDING_SELECTORS, E2E_LABELS, GAME_CASES, MARVEL_TOKON_PATH, SF6_SCHEME_CASES, readTokenColor, selectSf6Scheme } from './support'

const STYLE_CASES = Object.values(GAME_CASES)

async function renderedColor(locator: Locator, property: 'backgroundColor' | 'color') {
  return locator.evaluate((element, name) => globalThis.getComputedStyle(element)[name], property)
}

test('applies each game style to representative actions and bindings', async ({ page }) => {
  for (const gameCase of STYLE_CASES) {
    await test.step(gameCase.name, async () => {
      await page.goto(gameCase.path)
      await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()

      const controllerGrid = page.getByLabel(E2E_LABELS.availableControllerButtons)
      const action = controllerGrid.getByLabel(`${gameCase.representativeAction} action`).locator('..')
      const contrastAction = controllerGrid.getByLabel(`${gameCase.contrastAction} action`).locator('..')
      const actionColor = await renderedColor(action, 'backgroundColor')
      expect(actionColor, `${gameCase.name} representative action has a visible game style`).not.toBe('rgba(0, 0, 0, 0)')
      await expect(contrastAction).not.toHaveCSS('background-color', actionColor)

      await page.getByRole('link', { name: E2E_LABELS.gameSettings }).click()
      const binding = page.getByLabel('Bind Back', { exact: true })
      await binding.click()
      const option = page.locator(BINDING_SELECTORS.openOptions)
        .getByRole('button', { name: gameCase.representativeAction, exact: true })
        .first()
      await expect(option, `${gameCase.name} picker options reuse their action color`).toHaveCSS('color', actionColor)
      await option.click()
      await expect(binding).toHaveText(gameCase.representativeAction)
      await expect(binding, `${gameCase.name} binding reuses its action color`).toHaveCSS('color', actionColor)
    })
  }
})

test('applies SF6 Modern-specific action and binding colors', async ({ page }) => {
  const modern = SF6_SCHEME_CASES.modern
  await selectSf6Scheme(page, modern.schemeName)
  await page.getByRole('link', { name: 'Back to training' }).click()
  await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()

  const controllerGrid = page.getByLabel(E2E_LABELS.availableControllerButtons)
  const specialAction = controllerGrid.getByLabel('SP action', { exact: true }).locator('..')
  const assistAction = controllerGrid.getByLabel('A action', { exact: true }).locator('..')
  await expect(specialAction, 'Modern SP uses the configured lavender style').toHaveCSS('background-color', 'rgb(196, 181, 253)')
  await expect(assistAction, 'Modern Assist uses the configured green style').toHaveCSS('background-color', 'rgb(134, 239, 172)')

  await page.getByRole('link', { name: E2E_LABELS.gameSettings }).click()
  const binding = page.getByLabel('Bind Back', { exact: true })
  await binding.click()
  await page.locator(BINDING_SELECTORS.openOptions).getByRole('button', { name: 'SP', exact: true }).click()
  await expect(binding).toHaveText('SP')
  await expect(binding, 'Modern binding reuses the SP color').toHaveCSS('color', 'rgb(196, 181, 253)')

  await binding.click()
  const chord = page.locator(BINDING_SELECTORS.openOptions).getByRole('button', { name: 'H+SP', exact: true })
  await expect(chord.getByText('H', { exact: true })).toHaveCSS('color', 'rgb(248, 113, 113)')
  await expect(chord.getByText('SP', { exact: true })).toHaveCSS('color', 'rgb(196, 181, 253)')
  await chord.click()
  await expect(binding).toHaveText('H+SP')
  await expect(binding.getByText('H', { exact: true })).toHaveCSS('color', 'rgb(248, 113, 113)')
  await expect(binding.getByText('SP', { exact: true })).toHaveCSS('color', 'rgb(196, 181, 253)')
})

test('uses direct Marvel colors in bindings and picker options while keeping compounds neutral', async ({ page }) => {
  const lightColor = 'rgb(232, 121, 249)'

  await page.goto(MARVEL_TOKON_PATH)
  const genericTextColor = await readTokenColor(page, '--color-control-text')
  const sequence = page.getByLabel('Eddienput sequence')
  await sequence.fill('L')
  await sequence.blur()
  const sequencePreview = page.locator('.sequence-panel').first().locator('.sequence-preview')
  await expect(sequencePreview.locator('.collapsible-summary')).toHaveAttribute('aria-expanded', 'false')
  await sequencePreview.locator('.collapsible-summary').click()
  await sequencePreview.getByRole('button', { name: 'Full', exact: true }).click()
  const historyAction = sequencePreview.locator('.action-marvel-tokon-standard-l').first()
  await expect(historyAction, 'history tokens use the direct L action class').toHaveCSS('background-color', lightColor)
  const preview = page.locator('.playback-config > .playback-preview')
  await preview.locator('.collapsible-summary').click()
  await preview.getByRole('button', { name: 'Full', exact: true }).click()
  const playbackAction = preview.locator('.action-marvel-tokon-standard-l').first()
  await expect(playbackAction, 'playback tokens use the direct L action class').toHaveCSS('background-color', lightColor)

  await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()
  const generatorAction = page.getByLabel(E2E_LABELS.availableControllerButtons).getByLabel('L action', { exact: true }).locator('..')
  await expect(generatorAction, 'generator actions use the same direct L action class').toHaveCSS('background-color', lightColor)

  await page.getByRole('link', { name: E2E_LABELS.gameSettings }).click()
  const binding = page.getByLabel('Bind Back', { exact: true })
  await binding.click()
  const options = page.locator(BINDING_SELECTORS.openOptions)
  const lightOption = options.getByRole('button', { name: 'L', exact: true })
  await expect(lightOption, 'Marvel options reuse the L action color').toHaveCSS('color', lightColor)
  await lightOption.click()
  await expect(binding, 'selected bindings use the matching direct binding color').toHaveCSS('color', lightColor)

  for (const compound of ['L+M', 'M+H', 'L+A']) {
    await binding.click()
    const compoundOption = options.getByRole('button', { name: compound, exact: true })
    await expect(compoundOption, `${compound} options retain generic picker text styling`).toHaveCSS('color', genericTextColor)
    await compoundOption.click()
    await expect(binding, `${compound} selected bindings remain neutral`).toHaveCSS('color', genericTextColor)
  }
})
