import { expect, test } from 'playwright/test'
import {
  E2E_LABELS,
  GAME_CASES,
  SF6_SCHEME_CASES,
  openPlaybackFile,
  openSf6Generator,
  selectSf6Scheme,
} from './support'
import { VIEWPORTS } from './responsive-assertions'

const SECTION_LOOP_COUNT = '2'
const SEQUENCE_LOOP_COUNT = '3'
const WAIT_FRAME_COUNT = '4'
const SECOND_SEQUENCE_INDEX = 1
const MULTIPLE_SEQUENCE_COUNT = 2
const THIRD_OPTION_INDEX = 2
const MARVEL_ACTION_VISIBILITY = {
  visible: ['L', 'M', 'H', 'A', 'QD', 'T', 'U', 'QS'],
  hidden: ['QA'],
} as const
const SF6_MODERN_ACTION_VISIBILITY = {
  visible: ['DI', 'DP', 'SP', 'A', 'L', 'M', 'H', 'TH'],
  classicOnly: ['LP', 'MP', 'HP', 'LK', 'MK', 'HK'],
} as const

const GAME_FLOW_CASES = [
  { ...GAME_CASES.sf6, viewport: VIEWPORTS.mobile },
  { ...GAME_CASES.avatarLegends, viewport: VIEWPORTS.desktop },
  { ...GAME_CASES.marvelTokon, viewport: VIEWPORTS.mobile },
] as const

test('adds a representative action and updates playback for every game', async ({ page }) => {
  for (const gameCase of GAME_FLOW_CASES) {
    await test.step(gameCase.name, async () => {
      await page.setViewportSize(gameCase.viewport)
      await page.goto(gameCase.path)
      await expect(page.getByRole('heading', { name: E2E_LABELS.eddieinputGenerator })).toBeVisible()
      await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()

      if (gameCase.id === GAME_CASES.marvelTokon.id) {
        const virtualController = page.getByLabel(E2E_LABELS.availableControllerButtons)
        for (const action of MARVEL_ACTION_VISIBILITY.visible) {
          await expect(virtualController.getByLabel(`${action} action`, { exact: true })).toBeVisible()
        }
        for (const action of MARVEL_ACTION_VISIBILITY.hidden) {
          await expect(virtualController.getByLabel(`${action} action`, { exact: true })).toBeHidden()
        }
      }

      await page.getByLabel(`${gameCase.representativeAction} action`, { exact: true }).selectOption('press')
      await page.getByRole('button', { name: E2E_LABELS.addInput, exact: true }).click()
      await expect(page.getByLabel('Eddieinput sequence')).toHaveValue(gameCase.representativeAction)
      const playback = await openPlaybackFile(page)
      await expect(playback).toContainText(gameCase.configName)
      await expect(playback).toContainText(gameCase.representativeAction)
    })
  }
})

test('uses the SF6 Modern roster and notation in generated playback', async ({ page }) => {
  const modern = SF6_SCHEME_CASES.modern
  await selectSf6Scheme(page, modern.schemeName)
  await page.getByRole('link', { name: 'Back to training' }).click()
  await expect(page).toHaveURL(new RegExp(`${modern.path}/?$`))
  await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()

  const controllerGrid = page.getByLabel(E2E_LABELS.availableControllerButtons)
  const actionLabels = await controllerGrid.locator('select[aria-label$=" action"]').evaluateAll((selects) => selects.map((select) => (
    select as unknown as { getAttribute: (name: string) => string | null }
  ).getAttribute('aria-label')?.replace(/ action$/, '')))
  expect(actionLabels, 'Modern-specific action order and labels').toEqual(SF6_MODERN_ACTION_VISIBILITY.visible)
  for (const action of SF6_MODERN_ACTION_VISIBILITY.classicOnly) {
    await expect(controllerGrid.getByLabel(`${action} action`, { exact: true }), `${action} is Classic-only`).toHaveCount(0)
  }

  await page.getByRole('button', { name: 'Forward', exact: true }).click()
  await controllerGrid.getByLabel(`${modern.representativeAction} action`, { exact: true }).selectOption('press')
  await page.getByRole('button', { name: E2E_LABELS.addInput, exact: true }).click()
  await expect(page.getByLabel('Eddieinput sequence')).toHaveValue(`6+${modern.representativeAction}`)
  const playback = await openPlaybackFile(page)
  await expect(playback).toContainText(modern.configName)
  await expect(playback).toContainText(`6+${modern.representativeAction}`)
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

  await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()
  await expect(page.getByRole('region', { name: E2E_LABELS.actionInputBuilder })).toBeVisible()
  await expect(page.getByRole('button', { name: E2E_LABELS.addInput })).toBeDisabled()
  await page.getByRole('button', { name: 'Forward', exact: true }).click()
  await page.getByLabel('LP action').selectOption('press')
  await page.getByRole('button', { name: E2E_LABELS.addInput }).click()
  await expect(sequenceSource).toHaveValue('5 LP 6+LP')

  await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()
  await page.getByLabel('Wait frames').fill(WAIT_FRAME_COUNT)
  await page.getByRole('button', { name: 'Add wait' }).click()
  await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()
  await page.locator('.special-action-button').filter({ hasText: 'Add start' }).click()
  await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()
  await page.locator('.special-action-button').filter({ hasText: 'Add beep' }).click()
  await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()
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
