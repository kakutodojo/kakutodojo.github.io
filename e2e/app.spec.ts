import { expect, test, type Page } from 'playwright/test'
import { expectNoHorizontalOverflow, RESPONSIVE_VIEWPORTS } from './responsive-assertions'

const SF6_PATH = '/training/sf6'
const AVATAR_LEGENDS_PATH = '/training/avatar-legends'
const RESPONSIVE_PAGE_PATHS = ['/', '/training', SF6_PATH, `${SF6_PATH}/settings`, AVATAR_LEGENDS_PATH, `${AVATAR_LEGENDS_PATH}/settings`]
const SECTION_LOOP_COUNT = '2'
const SEQUENCE_LOOP_COUNT = '3'
const WAIT_FRAME_COUNT = '4'
const SECOND_SEQUENCE_INDEX = 1
const MULTIPLE_SEQUENCE_COUNT = 2
const THIRD_OPTION_INDEX = 2
const MAX_PIXEL_DELTA = 1
const MOBILE_BINDING_LAYOUTS = [
  { label: 'Gamepad', groups: ['binding-button-group-shoulders', 'binding-button-group-center', 'binding-button-group-primary', 'binding-button-group-other'] },
  { label: 'Leverless', groups: ['binding-button-group-center', 'binding-button-group-direction', 'binding-button-group-actions', 'binding-button-group-other'] },
  { label: 'WASD', groups: ['binding-button-group-center', 'binding-button-group-direction', 'binding-button-group-actions', 'binding-button-group-other'] },
  { label: 'Stick', groups: ['binding-button-group-center', 'binding-button-group-direction', 'binding-button-group-actions', 'binding-button-group-other'] },
] as const

async function openSf6Generator(page: Page) {
  await page.goto(SF6_PATH)
  await expect(page.getByRole('heading', { name: 'Eddienput generator' })).toBeVisible()
}

async function openPlaybackFile(page: Page) {
  const playbackFile = page.locator('.playback-file')
  if (await playbackFile.getAttribute('open') === null) {
    await playbackFile.locator('summary').click()
  }
  return page.getByLabel('Eddieinput playback')
}

test('opens the SF6 generator from the home page', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Kakuto Dojo' })).toBeVisible()
  await page.getByRole('link', { name: /training setup/i }).click()
  await expect(page.getByRole('heading', { name: 'Select your game' })).toBeVisible()

  await page.getByRole('link', { name: /choose sf6/i }).click()
  await expect(page).toHaveURL(/\/training\/sf6\/?$/)
  await expect(page.getByRole('heading', { name: 'Eddienput generator' })).toBeVisible()
  await expect(page.locator('.playback-file summary')).toBeVisible()
  await expect(page.locator('.playback-file')).not.toHaveAttribute('open', '')
  await page.getByRole('link', { name: 'Change game' }).click()
  await expect(page.getByRole('heading', { name: 'Select your game' })).toBeVisible()
  await expect(page.getByRole('link', { name: /choose avatar legends/i })).toBeVisible()
})

test('opens the Avatar Legends generator with Flow controls', async ({ page }) => {
  await page.goto('/training')

  await page.getByRole('link', { name: /choose avatar legends/i }).click()
  await expect(page).toHaveURL(new RegExp(`${AVATAR_LEGENDS_PATH}/?$`))
  await expect(page.getByRole('heading', { name: 'Eddienput generator' })).toBeVisible()
  await expect(page.getByLabel('Character').locator('option')).toHaveCount(12)
  await expect(page.getByLabel('Character')).toContainText('Nightmare Korra')

  await page.getByRole('button', { name: '+ Add input' }).click()
  await expect(page.getByLabel('Flow action')).toBeVisible()
  const avatarActionRows = page.getByLabel('Available controller buttons').locator('.controller-button-row')
  await expect(avatarActionRows).toHaveCount(2)
  await expect(avatarActionRows.nth(0).getByRole('combobox')).toHaveCount(3)
  await expect(avatarActionRows.nth(1).getByRole('combobox')).toHaveCount(1)
  await expect(await openPlaybackFile(page)).toContainText('configs\\dojo-avatar-legends-standard.json')

  await page.getByRole('link', { name: 'Game settings' }).click()
  await expect(page.getByLabel('Control scheme')).toHaveCount(0)
  await expect(page.getByLabel('Bind RB')).toHaveText('C')
  await expect(page.getByLabel('Bind B', { exact: true })).toHaveText('Dash')
  await page.getByRole('button', { name: 'Gamepad', exact: true }).click()
  await expect(page.getByLabel('gamepad button layout', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Bind B', { exact: true })).toHaveText('C')
  await expect(page.getByLabel('Bind RT')).toHaveText('Dash')
})

test('opens settings and returns to the generator', async ({ page }) => {
  await openSf6Generator(page)

  await page.getByRole('link', { name: 'Game settings' }).click()
  await expect(page).toHaveURL(/\/training\/sf6\/settings$/)
  await expect(page.getByRole('heading', { name: 'Game settings' })).toBeVisible()
  await expect(page.getByText('Default press length')).toBeVisible()

  await page.getByRole('link', { name: 'Back to training' }).click()
  await expect(page).toHaveURL(/\/training\/sf6\/?$/)
  await expect(page.getByRole('heading', { name: 'Eddienput generator' })).toBeVisible()
})

test('keeps every page within standard viewport widths', async ({ page }) => {
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    for (const path of RESPONSIVE_PAGE_PATHS) {
      await page.goto(path)
      await expectNoHorizontalOverflow(page)
    }
  }
})

test('keeps every controller layout within standard viewport widths', async ({ page }) => {
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await page.goto(`${SF6_PATH}/settings`)
    for (const layout of MOBILE_BINDING_LAYOUTS) {
      await page.getByRole('button', { name: layout.label, exact: true }).click()
      await expectNoHorizontalOverflow(page)
    }
  }
})

test('renders the comprehensive SF6 Classic playback within the viewport', async ({ page }) => {
  await openSf6Generator(page)

  await page.locator('input[type="file"]').setInputFiles('tests/fixtures/playbacks/sf6-classic-comprehensive.txt')

  await expect(await openPlaybackFile(page)).toContainText('# Loop with nested mixups')
  await page.locator('.playback-config > .playback-history > summary').click()
  await expect(page.locator('.playback-history .mixup-options')).toHaveCount(4)
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expectNoHorizontalOverflow(page)
  }
})

test('renders the comprehensive Avatar Legends playback within the viewport', async ({ page }) => {
  await page.goto(AVATAR_LEGENDS_PATH)
  await expect(page.getByRole('heading', { name: 'Eddienput generator' })).toBeVisible()

  await page.locator('input[type="file"]').setInputFiles('tests/fixtures/playbacks/avatar-legends-comprehensive.txt')

  await expect(await openPlaybackFile(page)).toContainText('# Loop with nested mixups')
  await page.locator('.playback-config > .playback-history > summary').click()
  await expect(page.locator('.playback-history .mixup-options')).toHaveCount(4)
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expectNoHorizontalOverflow(page)
  }
})

test.describe('mobile game settings', () => {
  test.use({ viewport: { width: 360, height: 800 } })

  test('keeps settings controls within the viewport', async ({ page }) => {
    await page.goto(`${SF6_PATH}/settings`)

    await expect(page.getByRole('heading', { name: 'Game settings' })).toBeVisible()
    const nonGamepadLayoutHeights: number[] = []
    for (const layout of MOBILE_BINDING_LAYOUTS) {
      await page.getByRole('button', { name: layout.label, exact: true }).click()
      await expectNoHorizontalOverflow(page)
      const groupPositions = await Promise.all(layout.groups.map(async (group) => (await page.locator(`.${group}`).boundingBox())?.y ?? 0))
      expect(groupPositions).not.toContain(0)
      expect(groupPositions).toEqual([...groupPositions].sort((left, right) => left - right))

      if (layout.label === 'Gamepad') {
        const gamepad = page.getByLabel('Gamepad button layout')
        const [primaryBounds, dpadBounds, directionBounds] = await Promise.all([
          gamepad.locator('.binding-button-group-primary').boundingBox(),
          gamepad.locator('.gamepad-dpad').boundingBox(),
          gamepad.locator('.gamepad-direction').first().boundingBox(),
        ])

        expect(primaryBounds).not.toBeNull()
        expect(dpadBounds).not.toBeNull()
        expect(directionBounds).not.toBeNull()
        expect(Math.abs((dpadBounds?.x ?? 0) - (primaryBounds?.x ?? 0))).toBeLessThanOrEqual(MAX_PIXEL_DELTA)
        expect((dpadBounds?.width ?? 0) * 2).toBeLessThanOrEqual((primaryBounds?.width ?? 0) + MAX_PIXEL_DELTA)
        expect(Math.abs((directionBounds?.width ?? 0) - (directionBounds?.height ?? 0))).toBeLessThanOrEqual(MAX_PIXEL_DELTA)
      } else {
        const layoutBounds = await page.locator('.binding-layout > div').boundingBox()
        expect(layoutBounds).not.toBeNull()
        nonGamepadLayoutHeights.push(layoutBounds?.height ?? 0)
      }
    }
    expect(nonGamepadLayoutHeights).toEqual([nonGamepadLayoutHeights[0], nonGamepadLayoutHeights[0], nonGamepadLayoutHeights[0]])
  })
})

test.describe('mobile Eddienput generator', () => {
  test.use({ viewport: { width: 320, height: 800 } })

  test('keeps expanded input controls within the viewport', async ({ page }) => {
    await openSf6Generator(page)

    const [backLinkBounds, headerActionsBounds, gameEyebrowBounds, settingsBounds, eddienputBounds] = await Promise.all([
      page.getByRole('link', { name: 'Change game' }).boundingBox(),
      page.locator('.training-header-actions').boundingBox(),
      page.locator('.training-header .eyebrow').boundingBox(),
      page.getByRole('link', { name: 'Game settings' }).boundingBox(),
      page.getByRole('link', { name: 'Eddienput ↗' }).boundingBox(),
    ])
    expect(backLinkBounds).not.toBeNull()
    expect(headerActionsBounds).not.toBeNull()
    expect(gameEyebrowBounds).not.toBeNull()
    expect(settingsBounds).not.toBeNull()
    expect(eddienputBounds).not.toBeNull()
    expect((headerActionsBounds?.y ?? 0) + (headerActionsBounds?.height ?? 0)).toBeLessThanOrEqual(gameEyebrowBounds?.y ?? 0)
    expect(Math.abs((settingsBounds?.height ?? 0) - (eddienputBounds?.height ?? 0))).toBeLessThanOrEqual(MAX_PIXEL_DELTA)
    expect(Math.abs(((backLinkBounds?.y ?? 0) + (backLinkBounds?.height ?? 0) / 2) - ((eddienputBounds?.y ?? 0) + (eddienputBounds?.height ?? 0) / 2))).toBeLessThanOrEqual(MAX_PIXEL_DELTA)
    await expect(page.locator('.game-settings-label')).toBeHidden()

    await page.getByRole('button', { name: '+ Add input' }).click()
    await expect(page.getByRole('region', { name: 'Action input builder' })).toBeVisible()
    await expect.poll(() => page.evaluate('document.body.style.overflow')).toBe('hidden')
    await expectNoHorizontalOverflow(page)

    await page.getByRole('button', { name: 'Forward', exact: true }).click()
    await page.getByLabel('LP action').selectOption('press')
    await expectNoHorizontalOverflow(page)
    await page.getByRole('button', { name: 'Close', exact: true }).click()
    await expect.poll(() => page.evaluate('document.body.style.overflow')).toBe('')
  })
})

test('edits generator controls without file actions', async ({ page }) => {
  await openSf6Generator(page)

  const sectionDescription = page.getByLabel('Section 1 description')
  const sequenceDescription = page.getByLabel('Sequence 1.1 description')
  const sequenceSource = page.getByLabel('Eddieinput sequence')

  await expect(page.getByRole('combobox').first()).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Remove section' })).toBeDisabled()
  await page.getByRole('button', { name: 'Player 2' }).click()
  await page.getByRole('button', { name: 'Player 1' }).click()
  await page.locator('.section-header input[type="number"]').fill(SECTION_LOOP_COUNT)
  await expect(page.locator('.section-header input[type="number"]')).toHaveValue(SECTION_LOOP_COUNT)
  await sectionDescription.fill('Section note')
  await sectionDescription.blur()
  await sequenceDescription.fill('Sequence note')
  await sequenceDescription.blur()
  await sequenceSource.fill('5 LP')
  await sequenceSource.blur()
  const playbackFile = await openPlaybackFile(page)
  await expect(playbackFile).toContainText('# Section note')
  await expect(playbackFile).toContainText('5 LP')
  const inputHistory = page.locator('.collapsible-input-history').first()
  await expect(inputHistory).toHaveAttribute('open', '')
  await inputHistory.locator('summary').click()
  await expect(inputHistory).not.toHaveAttribute('open', '')
  await inputHistory.locator('summary').click()
  await expect(inputHistory).toHaveAttribute('open', '')

  await page.getByRole('button', { name: '+ Add input' }).click()
  await expect(page.getByRole('region', { name: 'Action input builder' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add input' })).toBeDisabled()
  await page.getByRole('button', { name: 'Forward', exact: true }).click()
  await page.getByLabel('LP action').selectOption('press')
  await page.getByRole('button', { name: 'Add input' }).click()
  await expect(sequenceSource).toHaveValue('5 LP 6+LP')

  await page.getByRole('button', { name: '+ Add input' }).click()
  await page.getByLabel('Wait frames').fill(WAIT_FRAME_COUNT)
  await page.getByRole('button', { name: 'Add wait' }).click()
  await page.getByRole('button', { name: '+ Add input' }).click()
  await page.locator('.special-action-button').filter({ hasText: 'Add start' }).click()
  await page.getByRole('button', { name: '+ Add input' }).click()
  await page.locator('.special-action-button').filter({ hasText: 'Add beep' }).click()
  await page.getByRole('button', { name: '+ Add input' }).click()
  await page.locator('.special-action-button').filter({ hasText: 'Add fn' }).click()
  await expect(sequenceSource).toHaveValue('5 LP 6+LP W4 START BEEP FN')

  await page.getByRole('button', { name: '+ Add alternative' }).click()
  await expect(page.getByRole('heading', { name: 'Mixup 1.1', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '+ Add option' }).click()
  await expect(page.getByRole('heading', { name: 'Mixup 1.1, option 3', exact: true })).toBeVisible()
  await page.locator('.sequence-weight input').first().fill(SEQUENCE_LOOP_COUNT)
  await expect(page.locator('.sequence-weight input').first()).toHaveValue(SEQUENCE_LOOP_COUNT)
  await page.locator('.playback-config > .playback-history > summary').click()
  const secondMixupOption = page.locator('.mixup-options button').filter({ hasText: 'Option 2' }).first()
  await secondMixupOption.click()
  await expect(secondMixupOption).toHaveClass(/selected/)
  await page.locator('.mixup-panel').getByRole('button', { name: 'Remove' }).nth(THIRD_OPTION_INDEX).click()
  await expect(page.getByRole('heading', { name: 'Mixup 1.1, option 3', exact: true })).not.toBeVisible()
  await page.getByRole('button', { name: 'Remove mixup' }).click()
  await expect(page.getByRole('heading', { name: 'Sequence 1.1' })).toBeVisible()

  await page.getByRole('button', { name: '+ Add sequence' }).click()
  await expect(page.getByLabel('Eddieinput sequence')).toHaveCount(MULTIPLE_SEQUENCE_COUNT)
  await page.getByRole('button', { name: 'Remove' }).nth(SECOND_SEQUENCE_INDEX).click()
  await expect(page.getByLabel('Eddieinput sequence')).toHaveCount(1)
  await page.getByRole('button', { name: '+ Add section' }).click()
  await expect(page.getByRole('heading', { name: 'Section 2' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove section' }).nth(1).click()
  await expect(page.getByRole('heading', { name: 'Section 2' })).not.toBeVisible()

  await page.getByRole('button', { name: 'Clear' }).click()
  await expect(page.getByLabel('Eddieinput sequence')).toHaveValue('')
})

test('edits game settings without config downloads', async ({ page }) => {
  await page.goto(`${SF6_PATH}/settings`)

  const [controlSchemeBounds, controllerNotationBounds] = await Promise.all([
    page.getByLabel('Control scheme').locator('..').boundingBox(),
    page.getByLabel('Controller notation').locator('..').boundingBox(),
  ])
  expect(controlSchemeBounds).not.toBeNull()
  expect(controllerNotationBounds).not.toBeNull()
  expect(controllerNotationBounds?.y ?? 0).toBeGreaterThan(controlSchemeBounds?.y ?? 0)

  const pressLength = page.locator('.default-press-length input')
  await pressLength.fill(SEQUENCE_LOOP_COUNT)
  await expect(pressLength).toHaveValue(SEQUENCE_LOOP_COUNT)

  const controlSchemes = page.getByLabel('Control scheme').getByRole('button')
  for (const scheme of ['Modern', 'Classic']) {
    const schemeButton = controlSchemes.filter({ hasText: scheme })
    await schemeButton.click()
    await expect(schemeButton).toHaveClass(/selected/)
  }
  for (const notation of ['PC', 'PlayStation', 'Xbox', 'Switch']) {
    await page.getByRole('button', { name: notation, exact: true }).click()
    await expect(page.getByRole('button', { name: notation, exact: true })).toHaveClass(/selected/)
  }
  for (const [label, layout] of [['Leverless', 'leverless'], ['WASD', 'wasd'], ['Stick', 'stick'], ['Gamepad', 'gamepad']] as const) {
    await page.getByRole('button', { name: label, exact: true }).click()
    await expect(page.getByLabel(`${layout} button layout`, { exact: true })).toBeVisible()
  }
  await expect(page.getByRole('button', { name: 'Keyboard', exact: true })).toBeDisabled()
  await expect(page.getByLabel('Start binding')).toBeDisabled()

  const bindingSummaries = page.locator('.binding-layout summary')
  const bindingCount = await bindingSummaries.count()
  for (let index = 0; index < bindingCount; index += 1) {
    await bindingSummaries.nth(index).click()
    await page.locator('.binding-select[open] .binding-select-options button').first().click()
    await expect(bindingSummaries.nth(index)).toHaveText('—')
  }

  const macroSelects = page.locator('.configurable-macro select')
  const macroCount = await macroSelects.count()
  for (let index = 0; index < macroCount; index += 1) {
    const options = await macroSelects.nth(index).locator('option').all()
    await macroSelects.nth(index).selectOption(await options.at(-1)?.getAttribute('value') ?? '')
  }
  for (const checkbox of await page.locator('.keep-macro input').all()) {
    await checkbox.check()
    await expect(checkbox).toBeChecked()
  }

  await page.getByText('Preview JSON config').click()
  await expect(page.locator('.game-config-preview')).toBeVisible()
  await page.getByRole('button', { name: 'Restore settings' }).click()
})
