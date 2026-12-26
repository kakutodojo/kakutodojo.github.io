import { expect, test, type Page } from 'playwright/test'
import { expectNoHorizontalOverflow, VIEWPORTS } from './responsive-assertions'
import {
  BINDING_SELECTORS,
  CONTROLLER_LAYOUT_BY_ID,
  CONTROLLER_LAYOUTS,
  E2E_LABELS,
  GAME_CASES,
  SF6_SCHEME_CASES,
  selectControllerLayout,
  selectSf6Scheme,
} from './support'

const SEQUENCE_LOOP_COUNT = '3'
const EMPTY_BINDING_LABEL = '—'
const FIXED_START_BINDING_LABEL = 'START'
const REPRESENTATIVE_EDIT_CONTROL: RemappableControlKey = 'BtnX'

type PhysicalControlKey =
  | 'BtnBack'
  | 'BtnStart'
  | 'BtnX'
  | 'BtnY'
  | 'BtnShoulderR'
  | 'BtnShoulderL'
  | 'BtnA'
  | 'BtnB'
  | 'TriggerR'
  | 'TriggerL'
  | 'BtnThumbL'
  | 'BtnThumbR'
type RemappableControlKey = Exclude<PhysicalControlKey, 'BtnStart'>
type ExpectedBindings = Record<PhysicalControlKey, string>

const PHYSICAL_CONTROL_LABELS = {
  BtnBack: 'Back',
  BtnStart: 'Start',
  BtnX: 'X',
  BtnY: 'Y',
  BtnShoulderR: 'RB',
  BtnShoulderL: 'LB',
  BtnA: 'A',
  BtnB: 'B',
  TriggerR: 'RT',
  TriggerL: 'LT',
  BtnThumbL: 'LS',
  BtnThumbR: 'RS',
} as const satisfies Record<PhysicalControlKey, string>

const SF6_CLASSIC_DEFAULT_BINDINGS = {
  BtnBack: EMPTY_BINDING_LABEL, BtnStart: FIXED_START_BINDING_LABEL, BtnX: 'LP', BtnY: 'MP', BtnShoulderR: 'HP', BtnShoulderL: EMPTY_BINDING_LABEL,
  BtnA: 'LK', BtnB: 'MK', TriggerR: 'HK', TriggerL: EMPTY_BINDING_LABEL, BtnThumbL: EMPTY_BINDING_LABEL, BtnThumbR: EMPTY_BINDING_LABEL,
} satisfies ExpectedBindings
const SF6_CLASSIC_ASSIGNMENT_LABELS = [EMPTY_BINDING_LABEL, 'LP', 'MP', 'HP', 'LK', 'MK', 'HK', 'LP+LK', 'MP+MK', 'HP+HK', 'LP+MP', 'LP+HP', 'MP+HP', 'LP+MP+HP', 'LK+MK', 'LK+HK', 'MK+HK', 'LK+MK+HK', 'FN'] as const

const SF6_MODERN_DEFAULT_BINDINGS = {
  BtnBack: EMPTY_BINDING_LABEL, BtnStart: FIXED_START_BINDING_LABEL, BtnX: 'L', BtnY: 'SP', BtnShoulderR: 'DP', BtnShoulderL: 'DI',
  BtnA: 'M', BtnB: 'H', TriggerR: 'Assist', TriggerL: 'Throw', BtnThumbL: EMPTY_BINDING_LABEL, BtnThumbR: EMPTY_BINDING_LABEL,
} satisfies ExpectedBindings
const SF6_MODERN_ASSIGNMENT_LABELS = [EMPTY_BINDING_LABEL, 'L', 'M', 'H', 'SP', 'DP', 'DI', 'Assist', 'Throw', 'L+M', 'L+H', 'M+H', 'L+M+H', 'H+SP', 'FN'] as const
const AVATAR_DEFAULT_BINDINGS = {
  BtnBack: EMPTY_BINDING_LABEL, BtnStart: FIXED_START_BINDING_LABEL, BtnX: 'A', BtnY: 'B', BtnShoulderR: 'C', BtnShoulderL: 'Super',
  BtnA: 'Flow', BtnB: 'Dash', TriggerR: 'Throw', TriggerL: 'GR', BtnThumbL: EMPTY_BINDING_LABEL, BtnThumbR: EMPTY_BINDING_LABEL,
} satisfies ExpectedBindings
const AVATAR_ASSIGNMENT_LABELS = [EMPTY_BINDING_LABEL, 'A', 'B', 'C', 'Flow', 'Dash', 'Super', 'Throw', 'GR', 'Reset'] as const
const AVATAR_GAMEPAD_BINDINGS = {
  BtnBack: EMPTY_BINDING_LABEL, BtnStart: FIXED_START_BINDING_LABEL, BtnX: 'A', BtnY: 'B', BtnShoulderR: 'GR', BtnShoulderL: 'Throw',
  BtnA: 'Flow', BtnB: 'C', TriggerR: 'Dash', TriggerL: 'Super', BtnThumbL: EMPTY_BINDING_LABEL, BtnThumbR: EMPTY_BINDING_LABEL,
} satisfies ExpectedBindings
const MARVEL_DEFAULT_BINDINGS = {
  BtnBack: EMPTY_BINDING_LABEL, BtnStart: FIXED_START_BINDING_LABEL, BtnX: 'L', BtnY: 'M', BtnShoulderR: 'H', BtnShoulderL: 'QD',
  BtnA: 'A', BtnB: 'U', TriggerR: 'QS', TriggerL: 'QA', BtnThumbL: EMPTY_BINDING_LABEL, BtnThumbR: EMPTY_BINDING_LABEL,
} satisfies ExpectedBindings
const MARVEL_GAMEPAD_BINDINGS = {
  BtnBack: EMPTY_BINDING_LABEL, BtnStart: FIXED_START_BINDING_LABEL, BtnX: 'L', BtnY: 'M', BtnShoulderR: 'U', BtnShoulderL: 'QD',
  BtnA: 'A', BtnB: 'H', TriggerR: 'QS', TriggerL: 'QA', BtnThumbL: EMPTY_BINDING_LABEL, BtnThumbR: EMPTY_BINDING_LABEL,
} satisfies ExpectedBindings
const MARVEL_ASSIGNMENT_LABELS = [EMPTY_BINDING_LABEL, 'L', 'M', 'H', 'A', 'U', 'QS', 'QD', 'T', 'QA', 'L+M', 'M+H', 'L+A', 'Reset'] as const
const MARVEL_FORBIDDEN_ASSIGNMENT_LABELS = ['Quick Skill', 'Quick Dash', 'Quick Assemble', 'Unique', 'Assemble', 'Dash', 'Throw'] as const

const MARVEL_COMPACT_ASSIGNMENTS = {
  tag: { control: 'Back', label: 'T', description: 'Tag', title: 'T (Tag)' },
  quickAssemble: { control: 'LS', label: 'QA', description: 'Quick Assemble', title: 'QA (Quick Assemble)' },
  throwChord: { control: 'RS', label: 'M+H', description: 'Throw', title: 'M+H (Throw)' },
} as const

const MARVEL_QA_BEHAVIOR = {
  label: 'QA behavior',
  defaultOption: 'independent',
  macroOption: 'l-plus-a',
} as const

const SF6_SCHEMES = ['Modern', 'Classic'] as const
const CONTROLLER_NOTATIONS = ['PC', 'PlayStation', 'Xbox', 'Switch'] as const

const DEFAULT_BINDING_MATRIX = [
  { ...GAME_CASES.sf6, defaults: SF6_CLASSIC_DEFAULT_BINDINGS, assignmentLabels: SF6_CLASSIC_ASSIGNMENT_LABELS },
  { ...GAME_CASES.avatarLegends, defaults: AVATAR_DEFAULT_BINDINGS, gamepad: AVATAR_GAMEPAD_BINDINGS, assignmentLabels: AVATAR_ASSIGNMENT_LABELS },
  { ...GAME_CASES.marvelTokon, defaults: MARVEL_DEFAULT_BINDINGS, gamepad: MARVEL_GAMEPAD_BINDINGS, assignmentLabels: MARVEL_ASSIGNMENT_LABELS },
] as const

async function selectGameFromList(page: Page, game: (typeof DEFAULT_BINDING_MATRIX)[number]) {
  await expect(page.getByRole('heading', { name: E2E_LABELS.selectGame })).toBeVisible()
  await page.getByRole('link', { name: new RegExp(`Choose ${game.chooseName}`, 'i') }).click()
  await expect(page).toHaveURL(new RegExp(`${game.path}/?$`))
  await page.getByRole('link', { name: E2E_LABELS.gameSettings }).click()
  await expect(page).toHaveURL(new RegExp(`${game.path}/settings$`))
}

async function returnToGameList(page: Page) {
  await page.getByRole('link', { name: 'Back to training' }).click()
  await page.getByRole('link', { name: 'Change game' }).click()
  await expect(page.getByRole('heading', { name: E2E_LABELS.selectGame })).toBeVisible()
}

function expectedBindingsFor(
  game: (typeof DEFAULT_BINDING_MATRIX)[number],
  layout: (typeof CONTROLLER_LAYOUTS)[number],
) {
  return layout.id === CONTROLLER_LAYOUT_BY_ID.gamepad.id && 'gamepad' in game ? game.gamepad : game.defaults
}

async function expectBindings(
  page: Page,
  layout: (typeof CONTROLLER_LAYOUTS)[number],
  expected: ExpectedBindings,
  caseLabel: string,
) {
  const bindingLayout = page.getByLabel(`${layout.label} button layout`, { exact: true })
  await expect(bindingLayout.getByLabel('Start binding'), `${caseLabel}: START is displayed`).toHaveValue(FIXED_START_BINDING_LABEL)
  await expect(bindingLayout.getByLabel('Start binding'), `${caseLabel}: START remains fixed`).toBeDisabled()
  for (const [control, action] of Object.entries(expected) as [PhysicalControlKey, string][]) {
    if (control === 'BtnStart') continue
    const label = PHYSICAL_CONTROL_LABELS[control]
    await expect(bindingLayout.getByLabel(`Bind ${label}`, { exact: true }), `${caseLabel}: ${control} (${label})`).toHaveText(action)
  }
}

async function expectAssignmentLabels(
  page: Page,
  layout: (typeof CONTROLLER_LAYOUTS)[number],
  expected: readonly string[],
  caseLabel: string,
) {
  const bindingLayout = page.getByLabel(`${layout.label} button layout`, { exact: true })
  const picker = bindingLayout.getByLabel('Bind Back', { exact: true })
  await picker.click()
  const visibleLabels = await bindingLayout.locator(`${BINDING_SELECTORS.openOptions} > button`).allTextContents()
  expect(visibleLabels, `${caseLabel}: complete assignment labels and order`).toEqual(expected)
  expect(new Set(visibleLabels).size, `${caseLabel}: assignment labels are unique`).toBe(visibleLabels.length)
  await picker.click()
}

async function clearBinding(page: Page, control: RemappableControlKey) {
  const label = PHYSICAL_CONTROL_LABELS[control]
  await page.getByLabel(`Bind ${label}`, { exact: true }).click()
  await page.locator(BINDING_SELECTORS.openOptions).getByRole('button', { name: EMPTY_BINDING_LABEL, exact: true }).click()
  await expect(page.getByLabel(`Bind ${label}`, { exact: true })).toHaveText(EMPTY_BINDING_LABEL)
}

test('resolves and restores default bindings for every game and controller layout', async ({ page }) => {
  test.slow()
  await page.goto('/training')

  for (const [gameIndex, gameCase] of DEFAULT_BINDING_MATRIX.entries()) {
    await selectGameFromList(page, gameCase)
    if (gameCase.id === GAME_CASES.sf6.id) {
      await page.getByLabel('Control scheme').getByRole('button').filter({ hasText: 'Classic' }).click()
    }
    for (const [layoutIndex, layout] of CONTROLLER_LAYOUTS.entries()) {
      await test.step(`${gameCase.name} / ${layout.label}`, async () => {
        const expected = expectedBindingsFor(gameCase, layout)
        const otherLayout = CONTROLLER_LAYOUTS[(layoutIndex + 1) % CONTROLLER_LAYOUTS.length]
        const otherExpected = expectedBindingsFor(gameCase, otherLayout)
        await selectControllerLayout(page, layout)
        await expectBindings(page, layout, expected, `${gameCase.name} / ${layout.label} defaults`)
        await expectAssignmentLabels(page, layout, gameCase.assignmentLabels, `${gameCase.name} / ${layout.label}`)
        if (gameCase.id === GAME_CASES.marvelTokon.id) {
          const displayedBindings = await page.getByLabel(`${layout.label} button layout`, { exact: true }).locator(`${BINDING_SELECTORS.bindSummary}, ${BINDING_SELECTORS.optionButtons}`).allTextContents()
          for (const longLabel of MARVEL_FORBIDDEN_ASSIGNMENT_LABELS) expect(displayedBindings.join('\n'), `${gameCase.name} / ${layout.label}: excludes ${longLabel}`).not.toContain(longLabel)
        }

        await clearBinding(page, REPRESENTATIVE_EDIT_CONTROL)
        if (layoutIndex === 0) {
          await page.reload()
          await selectControllerLayout(page, layout)
          await expect(page.getByLabel('Bind X', { exact: true }), `${gameCase.name}: representative edit persists after reload`).toHaveText(EMPTY_BINDING_LABEL)
        }
        await selectControllerLayout(page, otherLayout)
        await expectBindings(page, otherLayout, otherExpected, `${gameCase.name} / ${otherLayout.label} after ${layout.label} edit`)
        await selectControllerLayout(page, layout)
        await expect(page.getByLabel('Bind X', { exact: true }), `${gameCase.name} / ${layout.label}: edit remains scoped to its layout`).toHaveText(EMPTY_BINDING_LABEL)
        await page.getByRole('button', { name: E2E_LABELS.restoreSettings, exact: true }).click()
        await selectControllerLayout(page, layout)
        await expectBindings(page, layout, expected, `${gameCase.name} / ${layout.label} restored`)
      })
    }
    if (gameIndex < DEFAULT_BINDING_MATRIX.length - 1) await returnToGameList(page)
  }

  await returnToGameList(page)
  const sf6 = DEFAULT_BINDING_MATRIX[0]
  const avatar = DEFAULT_BINDING_MATRIX[1]
  const gamepad = CONTROLLER_LAYOUT_BY_ID.gamepad
  await selectGameFromList(page, sf6)
  await page.getByLabel('Control scheme').getByRole('button').filter({ hasText: 'Classic' }).click()
  await selectControllerLayout(page, gamepad)
  await clearBinding(page, REPRESENTATIVE_EDIT_CONTROL)
  await returnToGameList(page)
  await selectGameFromList(page, avatar)
  await selectControllerLayout(page, gamepad)
  await expectBindings(page, gamepad, AVATAR_GAMEPAD_BINDINGS, 'Avatar gamepad after SF6 gamepad edit')
  await returnToGameList(page)
  await selectGameFromList(page, sf6)
  await page.getByLabel('Control scheme').getByRole('button').filter({ hasText: 'Classic' }).click()
  await selectControllerLayout(page, gamepad)
  await expect(page.getByLabel('Bind X', { exact: true }), 'SF6 gamepad edit remains scoped to SF6').toHaveText(EMPTY_BINDING_LABEL)
  await page.getByRole('button', { name: E2E_LABELS.restoreSettings, exact: true }).click()
  await selectControllerLayout(page, gamepad)
  await expectBindings(page, gamepad, SF6_CLASSIC_DEFAULT_BINDINGS, 'SF6 gamepad restored after game isolation check')
})

test('keeps SF6 Modern selection, bindings, and overrides isolated from Classic', async ({ page }) => {
  await selectSf6Scheme(page, SF6_SCHEME_CASES.modern.schemeName)
  await page.reload()
  await expect(page.getByLabel('Control scheme').getByRole('button').filter({ hasText: 'Modern' })).toHaveClass(/selected/)

  for (const layout of CONTROLLER_LAYOUTS) {
    await test.step(`Modern-specific ${layout.label} defaults`, async () => {
      await selectControllerLayout(page, layout)
      await expectBindings(page, layout, SF6_MODERN_DEFAULT_BINDINGS, `SF6 Modern / ${layout.label}`)
      await expectAssignmentLabels(page, layout, SF6_MODERN_ASSIGNMENT_LABELS, `SF6 Modern / ${layout.label}`)
    })
  }

  const layout = CONTROLLER_LAYOUT_BY_ID.leverless
  await selectControllerLayout(page, layout)
  const backBinding = page.getByLabel('Bind Back', { exact: true })
  await backBinding.click()
  await page.locator(BINDING_SELECTORS.openOptions).getByRole('button', { name: 'L+M', exact: true }).click()
  await page.reload()
  await expect(page.getByLabel('Bind Back', { exact: true }), 'Modern override persists after reload').toHaveText('L+M')

  await selectSf6Scheme(page, SF6_SCHEME_CASES.classic.schemeName)
  await selectControllerLayout(page, layout)
  await expectBindings(page, layout, SF6_CLASSIC_DEFAULT_BINDINGS, 'SF6 Classic remains isolated from Modern override')

  await selectSf6Scheme(page, SF6_SCHEME_CASES.modern.schemeName)
  await selectControllerLayout(page, layout)
  await expect(page.getByLabel('Bind Back', { exact: true }), 'Modern override survives a scheme round trip').toHaveText('L+M')
  await page.getByRole('button', { name: E2E_LABELS.restoreSettings, exact: true }).click()
  await expectBindings(page, layout, SF6_MODERN_DEFAULT_BINDINGS, 'SF6 Modern restored defaults')
})

test('assigns and persists compact MARVEL Tōkon QA, Tag, and chord labels', async ({ page }) => {
  await page.goto(`${GAME_CASES.marvelTokon.path}/settings`)
  const layout = CONTROLLER_LAYOUT_BY_ID.leverless
  await selectControllerLayout(page, layout)
  const bindingLayout = page.getByLabel(`${layout.label} button layout`, { exact: true })

  const backBinding = bindingLayout.getByLabel(`Bind ${MARVEL_COMPACT_ASSIGNMENTS.tag.control}`, { exact: true })
  await backBinding.click()
  await bindingLayout.locator(`${BINDING_SELECTORS.openOptions} > button[title="${MARVEL_COMPACT_ASSIGNMENTS.tag.title}"]`).click()
  const assignments = [MARVEL_COMPACT_ASSIGNMENTS.quickAssemble, MARVEL_COMPACT_ASSIGNMENTS.throwChord] as const
  for (const assignment of assignments) {
    const binding = bindingLayout.getByLabel(`Bind ${assignment.control}`, { exact: true })
    await binding.click()
    const options = bindingLayout.locator(BINDING_SELECTORS.openOptions)
    const option = options.locator(`> button[title="${assignment.title}"]`)
    await expect(option).toHaveText(assignment.label)
    await option.click()
    await expect(binding).toHaveText(assignment.label)
  }

  await expect(backBinding).toHaveText(MARVEL_COMPACT_ASSIGNMENTS.tag.label)
  const visibleCurrentLabels = await bindingLayout.locator(BINDING_SELECTORS.bindSummary).allTextContents()
  for (const descriptiveLabel of Object.values(MARVEL_COMPACT_ASSIGNMENTS).map(({ description }) => description)) {
    expect(visibleCurrentLabels, `current labels exclude ${descriptiveLabel}`).not.toContain(descriptiveLabel)
  }
  await page.reload()
  await expect(page.getByLabel(`Bind ${MARVEL_COMPACT_ASSIGNMENTS.tag.control}`, { exact: true })).toHaveText(MARVEL_COMPACT_ASSIGNMENTS.tag.label)
  for (const assignment of assignments) {
    await expect(page.getByLabel(`Bind ${assignment.control}`, { exact: true })).toHaveText(assignment.label)
  }

  await page.getByRole('button', { name: E2E_LABELS.restoreSettings, exact: true }).click()
  await expect(page.getByLabel(`Bind ${MARVEL_COMPACT_ASSIGNMENTS.tag.control}`, { exact: true })).toHaveText(EMPTY_BINDING_LABEL)
  for (const assignment of assignments) {
    await expect(page.getByLabel(`Bind ${assignment.control}`, { exact: true })).toHaveText(EMPTY_BINDING_LABEL)
  }
})

test('persists the MARVEL Tōkon QA behavior setting', async ({ page }) => {
  await page.goto(`${GAME_CASES.marvelTokon.path}/settings`)
  await expect(page.getByLabel(MARVEL_QA_BEHAVIOR.label)).toHaveValue(MARVEL_QA_BEHAVIOR.defaultOption)
  await page.getByLabel(MARVEL_QA_BEHAVIOR.label).selectOption(MARVEL_QA_BEHAVIOR.macroOption)
  await page.reload()
  await expect(page.getByLabel(MARVEL_QA_BEHAVIOR.label)).toHaveValue(MARVEL_QA_BEHAVIOR.macroOption)
})

test('edits game settings without config downloads', async ({ page }) => {
  await page.goto(`${GAME_CASES.sf6.path}/settings`)

  const pressLength = page.locator('.default-press-length input')
  await pressLength.fill(SEQUENCE_LOOP_COUNT)
  await expect(pressLength).toHaveValue(SEQUENCE_LOOP_COUNT)

  const controlSchemes = page.getByLabel('Control scheme').getByRole('button')
  for (const scheme of SF6_SCHEMES) {
    const schemeButton = controlSchemes.filter({ hasText: scheme })
    await schemeButton.click()
    await expect(schemeButton).toHaveClass(/selected/)
  }
  for (const notation of CONTROLLER_NOTATIONS) {
    await page.getByRole('button', { name: notation, exact: true }).click()
    await expect(page.getByRole('button', { name: notation, exact: true })).toHaveClass(/selected/)
  }
  for (const layout of CONTROLLER_LAYOUTS) {
    await page.getByRole('button', { name: layout.label, exact: true }).click()
    await expect(page.getByLabel(`${layout.label} button layout`, { exact: true })).toBeVisible()
  }
  await expect(page.getByRole('button', { name: 'Keyboard', exact: true })).toBeDisabled()
  await expect(page.getByLabel('Start binding')).toBeDisabled()

  const bindingSummaries = page.locator(BINDING_SELECTORS.bindingSummaries)
  const bindingCount = await bindingSummaries.count()
  for (let index = 0; index < bindingCount; index += 1) {
    await bindingSummaries.nth(index).click()
    await page.locator(`${BINDING_SELECTORS.openOptions} button`).first().click()
    await expect(bindingSummaries.nth(index)).toHaveText(EMPTY_BINDING_LABEL)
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
  await page.getByRole('button', { name: E2E_LABELS.restoreSettings }).click()
})

test('keeps SF6 chord labels readable and colors each action across layouts', async ({ page }) => {
  await page.goto(`${GAME_CASES.sf6.path}/settings`)
  const light = 'rgb(147, 197, 253)'
  const medium = 'rgb(250, 204, 21)'
  const heavy = 'rgb(248, 113, 113)'
  const assignments = [
    { button: 'LS', label: 'HP+HK', partColors: [heavy, heavy] },
    { button: 'RS', label: 'PPP', partColors: [light, medium, heavy], description: 'LP+MP+HP' },
    { button: 'Back', label: 'KKK', partColors: [light, medium, heavy], description: 'LK+MK+HK' },
    { button: 'LB', label: 'LP+LK', partColors: [light, light] },
    { button: 'LT', label: 'MP+MK', partColors: [medium, medium] },
    { button: 'RB', label: 'LP+MP', partColors: [light, medium] },
    { button: 'RT', label: 'MK+HK', partColors: [medium, heavy] },
  ]
  const labelParts = '.binding-label-parts > span:not(.binding-label-separator)'

  for (const layout of CONTROLLER_LAYOUTS) {
    await selectControllerLayout(page, layout)
    for (const assignment of assignments) {
      await page.getByLabel(`Bind ${assignment.button}`, { exact: true }).click()
      const option = page.locator(BINDING_SELECTORS.openOptions).getByRole('button', { name: assignment.description ?? assignment.label, exact: true })
      for (const [index, color] of assignment.partColors.entries()) {
        const part = option.locator(labelParts).nth(index)
        await expect(part).toHaveCSS('color', color)
        await expect(part).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      }
      await option.click()
    }

    for (const viewport of [VIEWPORTS.narrowMobile, VIEWPORTS.mobile, VIEWPORTS.desktop]) {
      await page.setViewportSize(viewport)
      for (const assignment of assignments) {
        const binding = page.getByLabel(`Bind ${assignment.button}`, { exact: true })
        await expect(binding).toHaveText(assignment.label)
        for (const [index, color] of assignment.partColors.entries()) {
          const part = binding.locator(labelParts).nth(index)
          await expect(part).toHaveCSS('color', color)
          await expect(part).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
        }
        if (assignment.description) await expect(binding).toHaveAttribute('title', assignment.description)
        const dimensions = await binding.evaluate((element) => {
          const summary = element as unknown as { clientWidth: number; scrollWidth: number }
          return { clientWidth: summary.clientWidth, scrollWidth: summary.scrollWidth }
        })
        expect(dimensions.scrollWidth, `${layout.label} ${assignment.label} at ${viewport.width}px`).toBeLessThanOrEqual(dimensions.clientWidth)
      }
      await expectNoHorizontalOverflow(page)
      await page.locator('.binding-layout').screenshot({ path: test.info().outputPath(`chord-bindings-${layout.id}-${viewport.width}.png`) })
      await page.getByLabel('Bind RS', { exact: true }).click()
      await expect(page.locator(BINDING_SELECTORS.openOptions).getByRole('button', { name: 'LP+MP+HP', exact: true })).toBeVisible()
      await expectNoHorizontalOverflow(page)
      await page.locator(BINDING_SELECTORS.openOptions).screenshot({ path: test.info().outputPath(`chord-options-${layout.id}-${viewport.width}.png`) })
      await page.getByLabel('Bind RS', { exact: true }).click()
    }
  }
})
