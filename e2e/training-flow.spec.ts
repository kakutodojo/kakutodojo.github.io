import { expect, test } from 'playwright/test'
import {
  E2E_LABELS,
  GAME_CASES,
  PLAYBACK_SELECTORS,
  PREVIEW_MODE_LABELS,
  SF6_SCHEME_CASES,
  openPlaybackFile,
  openSf6Generator,
  selectSf6Scheme,
} from './support'
import { VIEWPORTS, expectNoHorizontalOverflow } from './responsive-assertions'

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
      await expect(page.getByLabel(E2E_LABELS.eddieinputSequence)).toHaveValue(gameCase.representativeAction)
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
  await expect(page.getByLabel(E2E_LABELS.eddieinputSequence)).toHaveValue(`6+${modern.representativeAction}`)
  const playback = await openPlaybackFile(page)
  await expect(playback).toContainText(modern.configName)
  await expect(playback).toContainText(`6+${modern.representativeAction}`)
})

test('edits generator controls without file actions', async ({ page }) => {
  await openSf6Generator(page)

  const sectionDescription = page.getByLabel('Section 1 description')
  const sequenceDescription = page.getByLabel('Sequence 1.1 description')
  const sequenceSource = page.getByLabel(E2E_LABELS.eddieinputSequence)

  await expect(page.getByRole('combobox').first()).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Remove section' })).toBeDisabled()
  await page.getByRole('button', { name: 'Player 2' }).click()
  await page.getByRole('button', { name: 'Player 1' }).click()
  await page.locator('.section-header input[type="number"]').fill(SECTION_LOOP_COUNT)
  await expect(page.locator('.section-header input[type="number"]')).toHaveValue(SECTION_LOOP_COUNT)
  await sectionDescription.fill('Section note')
  await sectionDescription.blur()
  const sectionToggle = page.getByRole('button', { name: 'Section 1' })
  const sectionContent = page.locator('.input-section').first().locator('.section-content')
  await expect(sectionToggle).toHaveAttribute('aria-expanded', 'true')
  await sectionToggle.click()
  await expect(sectionToggle).toHaveAttribute('aria-expanded', 'false')
  await expect(sectionContent).toBeHidden()
  await sectionToggle.click()
  await expect(sectionToggle).toHaveAttribute('aria-expanded', 'true')
  await expect(sectionContent).toBeVisible()
  const sequenceToggle = page.getByRole('button', { name: 'Sequence 1.1' })
  const sequenceContent = page.locator('.sequence-panel').first().locator('.sequence-content')
  await expect(sequenceToggle).toHaveAttribute('aria-expanded', 'true')
  await sequenceToggle.click()
  await expect(sequenceToggle).toHaveAttribute('aria-expanded', 'false')
  await expect(sequenceContent).toBeHidden()
  await sequenceToggle.click()
  await expect(sequenceContent).toBeVisible()
  await sequenceDescription.fill('Sequence note')
  await sequenceDescription.blur()
  await sequenceSource.fill('5 LP')
  await sequenceSource.blur()
  await expect(page.locator('.input-section').first().locator(':scope > .section-header .duration-summary')).toHaveText('4F · 0.07s')
  await expect(page.locator('.sequence-panel').first().locator(':scope > .sequence-title-row .duration-summary')).toHaveText('2F · 0.03s')
  await expect(page.locator('.playback-file > .collapsible-summary .duration-summary')).toHaveText('4F · 0.07s')
  const sequencePreview = page.locator('.sequence-panel').first().locator('.sequence-preview')
  const sequencePreviewToggle = sequencePreview.locator(PLAYBACK_SELECTORS.toggle)
  await expect(sequencePreviewToggle).toHaveAttribute('aria-expanded', 'false')
  await sequencePreviewToggle.click()
  await expect(sequencePreviewToggle).toHaveAttribute('aria-expanded', 'true')
  await expect(sequencePreview.locator('.preview-mode button')).toHaveText([PREVIEW_MODE_LABELS.full, PREVIEW_MODE_LABELS.compact, PREVIEW_MODE_LABELS.graph])
  await expect(sequencePreview.getByRole('button', { name: PREVIEW_MODE_LABELS.full, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await sequencePreview.getByRole('button', { name: PREVIEW_MODE_LABELS.full, exact: true }).click()
  await expect(sequencePreview.locator('.input-history-total')).toContainText('2F · 0.03s')
  const playbackFile = await openPlaybackFile(page)
  await expect(playbackFile).toContainText('# Section note')
  await expect(playbackFile).toContainText('5 LP')
  await sequencePreviewToggle.click()
  await expect(sequencePreviewToggle).toHaveAttribute('aria-expanded', 'false')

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
  await sequencePreviewToggle.click()
  await sequencePreview.getByRole('button', { name: PREVIEW_MODE_LABELS.compact, exact: true }).click()
  await expect(sequencePreview).toContainText('LP')
  await expect(sequencePreview).not.toContainText('W4')
  const playbackPreview = page.locator(PLAYBACK_SELECTORS.preview)
  const playbackPreviewToggle = playbackPreview.locator(PLAYBACK_SELECTORS.toggle)
  await expect(playbackPreviewToggle).toHaveAttribute('aria-expanded', 'false')
  await playbackPreviewToggle.click()
  await expect(playbackPreview.getByRole('button', { name: PREVIEW_MODE_LABELS.full, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await playbackPreview.getByRole('button', { name: PREVIEW_MODE_LABELS.compact, exact: true }).click()
  await expect(playbackPreview.getByRole('button', { name: PREVIEW_MODE_LABELS.compact, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(playbackPreview).toContainText('LP')
  await expect(playbackPreview).not.toContainText('W4')
  await playbackPreview.getByRole('button', { name: PREVIEW_MODE_LABELS.full, exact: true }).click()
  await expect(playbackPreview.getByRole('button', { name: PREVIEW_MODE_LABELS.full, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(playbackPreview.locator('.input-history')).toBeVisible()
  await playbackPreview.getByRole('button', { name: PREVIEW_MODE_LABELS.compact, exact: true }).click()

  await page.getByRole('button', { name: '+ Add alternative' }).click()
  await expect(page.getByRole('heading', { name: 'Mixup 1.1', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '+ Add option' }).click()
  await expect(page.getByRole('heading', { name: 'Mixup 1.1, option 3', exact: true })).toBeVisible()
  const mixupToggle = page.getByRole('button', { name: 'Mixup 1.1', exact: true })
  const mixupContent = page.locator('.mixup-panel').first().locator('.mixup-content')
  await expect(mixupToggle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.mixup-panel').first().locator(':scope > .sequence-title-row .duration-summary')).toContainText('0–')
  await mixupToggle.click()
  await expect(mixupToggle).toHaveAttribute('aria-expanded', 'false')
  await expect(mixupContent).toBeHidden()
  await mixupToggle.click()
  await expect(mixupContent).toBeVisible()
  await page.locator('.sequence-weight input').first().fill(SEQUENCE_LOOP_COUNT)
  await expect(page.locator('.sequence-weight input').first()).toHaveValue(SEQUENCE_LOOP_COUNT)
  const branchSelections = page.locator('.playback-config > .playback-preview .playback-selections')
  const branchSelectionsToggle = branchSelections.locator(PLAYBACK_SELECTORS.toggle)
  await expect(branchSelectionsToggle).toHaveAttribute('aria-expanded', 'false')
  await branchSelectionsToggle.click()
  const secondMixupOption = page.locator('.mixup-options button').filter({ hasText: 'Option 2' }).first()
  await secondMixupOption.click()
  await expect(secondMixupOption).toHaveClass(/selected/)
  await page.locator('.mixup-panel').getByRole('button', { name: 'Remove' }).nth(THIRD_OPTION_INDEX).click()
  await expect(page.getByRole('heading', { name: 'Mixup 1.1, option 3', exact: true })).not.toBeVisible()
  await page.getByRole('button', { name: 'Remove mixup' }).click()
  await expect(page.getByRole('heading', { name: 'Sequence 1.1' })).toBeVisible()

  await page.getByRole('button', { name: '+ Add sequence' }).click()
  await expect(page.getByLabel(E2E_LABELS.eddieinputSequence)).toHaveCount(MULTIPLE_SEQUENCE_COUNT)
  await page.getByRole('button', { name: 'Remove' }).nth(SECOND_SEQUENCE_INDEX).click()
  await expect(page.getByLabel(E2E_LABELS.eddieinputSequence)).toHaveCount(1)
  await page.getByRole('button', { name: '+ Add section' }).click()
  await expect(page.getByRole('heading', { name: 'Section 2' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove section' }).nth(1).click()
  await expect(page.getByRole('heading', { name: 'Section 2' })).not.toBeVisible()

  await page.getByRole('button', { name: 'Clear' }).click()
  await expect(page.getByLabel(E2E_LABELS.eddieinputSequence)).toHaveValue('')
})

test('shows graph waits and wraps long paths at waits', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.mobile)
  await openSf6Generator(page)

  const sequenceSource = page.getByLabel(E2E_LABELS.eddieinputSequence)
  await sequenceSource.fill('6+HP W4')
  await sequenceSource.blur()

  const sequencePreview = page.locator('.sequence-panel').first().locator('.sequence-preview')
  await sequencePreview.locator(PLAYBACK_SELECTORS.toggle).click()
  await sequencePreview.getByRole('button', { name: PREVIEW_MODE_LABELS.graph, exact: true }).click()
  await expect(sequencePreview.getByRole('button', { name: PREVIEW_MODE_LABELS.graph, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(sequencePreview).toContainText('4F')
  await expect(sequencePreview.locator('.input-graph-edge[aria-label="Wait 4 frames"]')).toHaveCount(1)

  await sequenceSource.fill('6+HP W10 2+LP W12 4+HK W8 3+MK')
  await sequenceSource.blur()
  await expect(sequencePreview.locator('.input-graph-break')).not.toHaveCount(0)
  expect(await sequencePreview.locator('.input-graph-row').count()).toBeGreaterThan(1)
  const breakLabels = await sequencePreview.locator('.input-graph-break-label').evaluateAll((labels) => labels.map((label) => (
    label as unknown as { getAttribute: (name: string) => string | null }
  ).getAttribute('aria-label')))
  expect(breakLabels.length).toBeGreaterThan(0)
  for (const label of breakLabels) expect(label).toMatch(/^Wait \d+ frames$/)
  await expectNoHorizontalOverflow(page)

  await sequenceSource.fill('6+HP W11 2+LP W12 4+HK W8 3+MK')
  await sequenceSource.blur()
  await expect(sequencePreview.locator('.input-graph-edge[aria-label="Wait 11 frames"], .input-graph-break-label[aria-label="Wait 11 frames"]')).toHaveCount(1)
  await expect(sequencePreview.locator('.input-graph-break')).not.toHaveCount(0)
})
