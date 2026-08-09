import { expect, test, type Page } from 'playwright/test'

const SF6_PATH = '/training/sf6'
const SECTION_LOOP_COUNT = '2'
const SEQUENCE_LOOP_COUNT = '3'
const WAIT_FRAME_COUNT = '4'
const SECOND_SEQUENCE_INDEX = 1
const MULTIPLE_SEQUENCE_COUNT = 2
const THIRD_OPTION_INDEX = 2

async function openSf6Generator(page: Page) {
  await page.goto(SF6_PATH)
  await expect(page.getByRole('heading', { name: 'Eddienput generator' })).toBeVisible()
}

test('opens the SF6 generator from the home page', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Kakuto Dojo' })).toBeVisible()
  await page.getByRole('link', { name: /training setup/i }).click()
  await expect(page.getByRole('heading', { name: 'Select your game' })).toBeVisible()

  await page.getByRole('link', { name: /choose sf6/i }).click()
  await expect(page).toHaveURL(/\/training\/sf6\/?$/)
  await expect(page.getByRole('heading', { name: 'Eddienput generator' })).toBeVisible()
  await expect(page.getByLabel('Eddieinput playback')).toBeVisible()
  await page.getByRole('link', { name: 'Change game' }).click()
  await expect(page.getByRole('heading', { name: 'Select your game' })).toBeVisible()
  await expect(page.locator('.game-card-disabled')).toHaveAttribute('aria-disabled', 'true')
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
  await expect(page.getByLabel('Eddieinput playback')).toContainText('# Section note')
  await expect(page.getByLabel('Eddieinput playback')).toContainText('5 LP')
  const inputHistory = page.locator('.collapsible-input-history').first()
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
  for (const [label, layout] of [['Leverless', 'leverless'], ['WASD', 'wasd'], ['Stick', 'stick'], ['Gamepad', 'controller']] as const) {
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
