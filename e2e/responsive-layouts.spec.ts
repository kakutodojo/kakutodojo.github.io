import { expect, test, type Locator, type Page } from 'playwright/test'
import { LOCALES } from '../src/lib/locales.js'
import {
  MINIMUM_TOUCH_TARGET_PX,
  RESPONSIVE_VIEWPORTS,
  VIEWPORTS,
  expectNoElementOverflow,
  expectNoHorizontalOverflow,
} from './responsive-assertions'
import {
  ATTEMPT_INSPECTOR_LABEL,
  BINDING_GROUP_CLASSES,
  BROWSER_LOCALES,
  CONTROLLER_LAYOUT_BY_ID,
  DRILL_FIRST_SUCCESS_LABEL,
  DRILL_HISTORY_LABEL,
  DRILL_KEYS_LABEL,
  DRILL_PASS_GRADE,
  DRILL_PAUSE_LABELS,
  DRILL_RETRY_LABELS,
  DRILL_START_LABEL,
  DRILL_STATS_LABEL,
  DRILL_STATUS_LABEL,
  DRILL_STOP_LABEL,
  DRILL_STOPPED_LABEL,
  DRILL_SUMMARY_LABEL,
  E2E_LABELS,
  GAME_CASES,
  INPUT_TRAINER_PATHS,
  MOBILE_BINDING_LAYOUTS,
  PLAYBACK_SELECTORS,
  PLAYBACK_TEXT_MIME_TYPE,
  PREVIEW_MODE_LABELS,
  RAW_INPUT_SELECTORS,
  RESPONSIVE_PAGE_PATHS,
  SF6_PATH,
  SF6_SCHEME_CASES,
  SF6_SETTINGS_PATH,
  TWO_ATTEMPT_DRILL_PATH,
  enterFireball,
  openPlaybackFile,
  openSf6Generator,
  selectControllerLayout,
  selectSf6Scheme,
  startDrill,
} from './support'

const LONG_GAMEPAD_NAME = 'Wireless Controller Extended Gamepad Vendor Edition for Fighting Games (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'
const REPEATED_MOVE_COUNT = 30
const VISUAL_ALIGNMENT_TOLERANCE_PX = 3
const MAX_NAVIGATION_INSET_PX = 32
const MENU_WIDTH_TOLERANCE_PX = 1
const INTRINSIC_MENU_WIDTH_STYLE = 'width: max-content; max-width: none'
const INPUT_BUILDER_TOGGLE = '.open-input-builder'
const VISIBLE_ACTION_MENUS = '.input-action-button select:visible'
const DRILL_SELECTORS = {
  actions: '.drill-actions',
  feedback: '.drill-feedback',
  feedbackSlot: '.drill-feedback-slot',
  review: '.drill-review',
} as const
const SINGLE_ATTEMPT_DRILL_PATH = `${INPUT_TRAINER_PATHS.drill}?reps=1`
const ACTION_MENU_VIEWPORTS = RESPONSIVE_VIEWPORTS.filter(({ width }) => width >= VIEWPORTS.mobile.width)
const SCHEME_BUTTON_LABELS = { Classic: /Classic|Классическая/, Modern: /Modern|Современная/ } as const
const DESKTOP_VIEWPORTS = [VIEWPORTS.desktop, VIEWPORTS.largeDesktop] as const
const ACTION_GRID_VIEWPORTS = [VIEWPORTS.narrowMobile, VIEWPORTS.mobile, ...DESKTOP_VIEWPORTS] as const
const TRAINER_VIEWPORTS = [...ACTION_GRID_VIEWPORTS, VIEWPORTS.breakpointEdge, VIEWPORTS.wideBreakpointEdge]
const DRILL_FOOTER_WIDTHS = {
  narrowMobile: VIEWPORTS.narrowMobile.width,
  mobile: VIEWPORTS.mobile.width,
  wideMobile: 420,
  breakpointEdge: VIEWPORTS.breakpointEdge.width,
  aboveWideBreakpoint: 940,
  smallDesktop: 1280,
  desktop: VIEWPORTS.desktop.width,
} as const
const MOBILE_CONTROLLER_VIEWPORTS = [VIEWPORTS.narrowMobile, VIEWPORTS.mobile] as const

const PLAYBACK_CASES = Object.values(GAME_CASES)
const CONTROLLER_CASES = [SF6_SCHEME_CASES.classic, GAME_CASES.avatarLegends, GAME_CASES.marvelTokon, SF6_SCHEME_CASES.modern] as const
const LEFT_ALIGNED_ACTION_GRID_NAMES = new Set<string>([SF6_SCHEME_CASES.classic.name, GAME_CASES.avatarLegends.name])

async function openControllerCase(page: Page, gameCase: (typeof CONTROLLER_CASES)[number]) {
  if ('schemeName' in gameCase) await selectSf6Scheme(page, gameCase.schemeName)
  await page.goto(gameCase.path)
}

async function expectMinimumTouchTargets(locator: Locator, name: string) {
  const touchTargets = await locator.evaluateAll((controls) => controls.map((control) => {
    const bounds = (control as unknown as { getBoundingClientRect: () => { width: number; height: number } }).getBoundingClientRect()
    return { width: bounds.width, height: bounds.height }
  }))
  expect(touchTargets.length, `${name} exist`).toBeGreaterThan(0)
  for (const [index, target] of touchTargets.entries()) {
    expect(target.width, `${name} ${index + 1} width`).toBeGreaterThanOrEqual(MINIMUM_TOUCH_TARGET_PX)
    expect(target.height, `${name} ${index + 1} height`).toBeGreaterThanOrEqual(MINIMUM_TOUCH_TARGET_PX)
  }
}

async function getActionBounds(controller: Locator, action: string) {
  const bounds = await controller.getByLabel(`${action} action`, { exact: true }).locator('..').boundingBox()
  expect(bounds, `${action} action is visible`).not.toBeNull()
  return bounds!
}

function expectSameRow(first: { y: number; height: number }, second: { y: number; height: number }, name: string) {
  const firstCenter = first.y + first.height / 2
  const secondCenter = second.y + second.height / 2
  expect(Math.abs(firstCenter - secondCenter), name).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
}

function expectSameColumn(first: { x: number; width: number }, second: { x: number; width: number }, name: string) {
  const firstCenter = first.x + first.width / 2
  const secondCenter = second.x + second.width / 2
  expect(Math.abs(firstCenter - secondCenter), name).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
}

function expectBelow(upper: { y: number; height: number }, lower: { y: number }, name: string) {
  expect(lower.y, name).toBeGreaterThanOrEqual(upper.y + upper.height - VISUAL_ALIGNMENT_TOLERANCE_PX)
}

function isRightOf(left: { x: number; width: number }, right: { x: number }) {
  return right.x >= left.x + left.width - VISUAL_ALIGNMENT_TOLERANCE_PX
}

test('keeps every page within standard viewport widths', async ({ page }) => {
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    for (const path of RESPONSIVE_PAGE_PATHS) {
      await page.goto(path)
      await expectNoHorizontalOverflow(page)
    }
  }
})

test('keeps back links in the same top-left position across pages', async ({ page }) => {
  const paths = [...RESPONSIVE_PAGE_PATHS.filter((path) => path !== '/'), '/training/unknown-game', '/input/unknown-game']

  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    let reference: { x: number; y: number } | undefined

    for (const path of paths) {
      await test.step(`${path} at ${viewport.width}×${viewport.height}`, async () => {
        await page.goto(path)
        const navigation = page.getByRole('navigation', { name: 'Page navigation' })
        const backLink = navigation.locator('.back-link')
        await expect(backLink).toBeVisible()
        const bounds = (await backLink.boundingBox())!
        reference ??= bounds

        expect(Math.abs(bounds.x - reference.x)).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        expect(Math.abs(bounds.y - reference.y)).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        expect(bounds.x).toBeLessThanOrEqual(MAX_NAVIGATION_INSET_PX)
        expect(bounds.y).toBeLessThanOrEqual(MAX_NAVIGATION_INSET_PX)
        expect(bounds.height).toBeGreaterThanOrEqual(MINIMUM_TOUCH_TARGET_PX)
        const headingBounds = (await page.getByRole('heading', { level: 1 }).boundingBox())!
        expectBelow(bounds, headingBounds, 'back navigation stays above the page title')
        const eyebrow = page.locator('.eyebrow').first()
        if (await eyebrow.count()) expectBelow((await navigation.boundingBox())!, (await eyebrow.boundingBox())!, 'page navigation stays above the game name')
        const actions = navigation.locator('.training-header-actions, .trainer-nav-actions')
        if (await actions.count()) {
          const actionBounds = (await actions.boundingBox())!
          expect(actionBounds.x).toBeGreaterThanOrEqual(bounds.x + bounds.width)
          expectSameRow(bounds, actionBounds, 'back navigation aligns with header actions')
        }
        await expectNoHorizontalOverflow(page)
      })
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

test('keeps a gamepad with a long name within mobile widths', async ({ page }) => {
  await page.addInitScript((id) => {
    const pad = { id, index: 0, connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 })) }
    Object.assign(navigator, { getGamepads: () => [pad] })
  }, LONG_GAMEPAD_NAME)
  for (const viewport of MOBILE_CONTROLLER_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await page.goto(INPUT_TRAINER_PATHS.settings)
    await selectControllerLayout(page, CONTROLLER_LAYOUT_BY_ID.gamepad)
    await expect(page.getByLabel('Assigned gamepad')).toHaveValue('0')
    await expectNoElementOverflow(page.locator('.controller-assignment'), 'gamepad assignment')
    await expectNoHorizontalOverflow(page)
  }
})

test('keeps every trainer view within standard viewport widths', async ({ page }) => {
  for (const viewport of TRAINER_VIEWPORTS) {
    await page.setViewportSize(viewport)
    const controller = page.getByRole('region', { name: 'Live controller' })
    await page.goto(INPUT_TRAINER_PATHS.drill)
    await expectNoElementOverflow(controller, `live controller at ${viewport.width}px`)
    await expectNoHorizontalOverflow(page)

    await page.goto(INPUT_TRAINER_PATHS.settings)
    await page.getByRole('button', { name: 'Keyboard', exact: true }).click()
    await expectNoElementOverflow(controller, `settings controller at ${viewport.width}px`)
    await expectNoElementOverflow(page.locator('.binding-panel'), `keyboard bindings at ${viewport.width}px`)
    for (const layout of MOBILE_BINDING_LAYOUTS) {
      await selectControllerLayout(page, layout)
      await expectNoHorizontalOverflow(page)
    }
    await page.getByRole('button', { name: 'Bind by pressing a button' }).click()
    await expectNoElementOverflow(page.locator('.binding-panel'), `gamepad bindings at ${viewport.width}px`)
  }
})

test('keeps trainer settings left panels still when gamepad bindings expand', async ({ page }) => {
  const panelSelectors = ['.trainer-language', '.trainer-defaults', '.controller-display'] as const
  const getDocumentTops = () => Promise.all(
    panelSelectors.map((selector) => page.locator(selector).evaluate((element) => {
      const htmlElement = element as unknown as { getBoundingClientRect: () => { top: number } }
      const { scrollY } = globalThis as unknown as { scrollY: number }
      return htmlElement.getBoundingClientRect().top + scrollY
    })),
  )

  for (const viewport of DESKTOP_VIEWPORTS) {
    await test.step(`${viewport.width}×${viewport.height}`, async () => {
      await page.setViewportSize(viewport)
      await page.goto(INPUT_TRAINER_PATHS.settings)
      await selectControllerLayout(page, CONTROLLER_LAYOUT_BY_ID.gamepad)
      const expandGamepad = page.getByRole('button', { name: 'Bind by pressing a button' })
      await expect(expandGamepad).toBeVisible()
      for (const selector of panelSelectors) await expect(page.locator(selector)).toBeVisible()

      const initialTops = await getDocumentTops()

      await expandGamepad.click()
      const gamepadBindings = page.getByRole('group', { name: 'Gamepad bindings' })
      await expect(gamepadBindings).toBeVisible()
      const afterTops = await getDocumentTops()
      for (const [index, selector] of panelSelectors.entries()) {
        expect(Math.abs(afterTops[index] - initialTops[index]), `${selector} y after expanding gamepad bindings`).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
      }

      const expandMacros = gamepadBindings.getByRole('button', { name: /Macros \(\d+\)$/ })
      await expect(expandMacros).toBeVisible()
      await expandMacros.click()
      const afterMacrosTops = await getDocumentTops()
      for (const [index, selector] of panelSelectors.entries()) {
        expect(Math.abs(afterMacrosTops[index] - initialTops[index]), `${selector} y after expanding macros`).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
      }
      await expectNoHorizontalOverflow(page)
    })
  }
})

for (const viewport of TRAINER_VIEWPORTS) {
  test(`fits an active and completed drill at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto(INPUT_TRAINER_PATHS.settings)
    await page.getByRole('button', { name: 'Pad', exact: true }).click()
    await page.goto(`${SINGLE_ATTEMPT_DRILL_PATH}&pause=0.5`)
    await startDrill(page)
    const statusRegion = page.getByRole('region', { name: DRILL_STATUS_LABEL })
    await expect(statusRegion.getByRole('button')).toHaveText([DRILL_STOP_LABEL])
    await expectNoElementOverflow(page.getByRole('region', { name: 'Live controller' }), 'live pad')
    await enterFireball(page)
    const summary = page.getByRole('region', { name: DRILL_SUMMARY_LABEL })
    await expect(summary).toContainText('1 of 1')
    const result = statusRegion.getByRole('status')
    await expect(statusRegion).toContainText('1 of 1 successful')
    await expect(result).toContainText(DRILL_PASS_GRADE)
    const retry = statusRegion.getByRole('button', { name: DRILL_RETRY_LABELS.withEnter })
    const retryOther = statusRegion.getByRole('button', { name: DRILL_RETRY_LABELS.asPlayerTwo, exact: true })
    await expect(retry).toBeVisible()
    await expect(retryOther).toBeInViewport()
    const grade = result.locator(DRILL_SELECTORS.feedback)
    const [gradeBounds, retryBounds, retryOtherBounds] = await Promise.all([grade.boundingBox(), retry.boundingBox(), retryOther.boundingBox()])
    if (viewport.width >= VIEWPORTS.desktop.width) {
      expectSameRow(gradeBounds!, retryBounds!, 'Retry aligns beside the grade on desktop')
      expect(isRightOf(gradeBounds!, retryBounds!), 'Retry sits to the right of the grade').toBe(true)
      expectSameRow(gradeBounds!, retryOtherBounds!, 'Opposite-side retry aligns beside the grade on desktop')
    } else {
      for (const [label, buttonBounds] of [['Retry', retryBounds!], ['Opposite-side retry', retryOtherBounds!]] as const) {
        if (!isRightOf(gradeBounds!, buttonBounds)) expectBelow(gradeBounds!, buttonBounds, `${label} stays clear of the grade`)
      }
    }
    await expect(statusRegion.getByRole('button')).toHaveCount(2)
    const history = page.getByRole('region', { name: DRILL_HISTORY_LABEL })
    const inspector = page.getByRole('region', { name: ATTEMPT_INSPECTOR_LABEL })
    await expectNoElementOverflow(summary, 'completed drill summary')
    await expectNoElementOverflow(history, 'completed drill input history')
    await expectNoElementOverflow(statusRegion, 'completed drill status')
    await expectNoElementOverflow(result, 'completed drill feedback')
    await expectNoElementOverflow(grade, 'completed drill badge')
    if (viewport.width >= VIEWPORTS.desktop.width) {
      await expect(summary).toBeInViewport()
      await expect(inspector).toBeInViewport()
      await expect(history).toBeInViewport()
      const [inspectorBounds, historyBounds, summaryBounds] = await Promise.all([inspector.boundingBox(), history.boundingBox(), summary.boundingBox()])
      expect(Math.abs(inspectorBounds!.y - historyBounds!.y), 'input history aligns with the top of Attempt inspector').toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
      expectBelow(historyBounds!, summaryBounds!, 'input history sits above Drill summary')
    } else {
      expectBelow((await history.boundingBox())!, (await inspector.boundingBox())!, 'input history sits above Attempt inspector')
    }
    await summary.getByRole('button', { name: DRILL_STATS_LABEL }).click()
    await expect(page.getByRole('table', { name: 'Timing between inputs' })).toBeVisible()
    const keys = page.getByRole('region', { name: DRILL_KEYS_LABEL })
    await expect(keys).toBeVisible()
    await expect(keys.locator(RAW_INPUT_SELECTORS.extendedBar).first()).toBeVisible()
    await expectNoElementOverflow(keys, 'raw input timeline')
    await expectNoHorizontalOverflow(page)
    await page.goto(INPUT_TRAINER_PATHS.settings)
    await page.getByRole('button', { name: 'Gated stick', exact: true }).click()
    await expectNoElementOverflow(page.getByRole('region', { name: 'Live controller' }), 'gated stick')
    await page.goto(`${INPUT_TRAINER_PATHS.customize}?side=p2&timeout=30&pause=1&pauseMax=4`)
    await expect(page.getByRole('group', { name: 'Inputs that count' })).toBeVisible()
    await expect(page.getByLabel(DRILL_PAUSE_LABELS.min, { exact: true })).toBeVisible()
    await expect(page.getByLabel(DRILL_PAUSE_LABELS.max, { exact: true })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
}

for (const locale of LOCALES) {
  test.describe(`drill status in ${locale}`, () => {
    test.use({ locale: BROWSER_LOCALES[locale] })

    for (const width of Object.values(DRILL_FOOTER_WIDTHS)) {
      test(`keeps the drill buttons and the review still at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: VIEWPORTS.desktop.height })
        await page.goto(SINGLE_ATTEMPT_DRILL_PATH)
        const actions = page.locator(DRILL_SELECTORS.actions)
        const review = page.locator(DRILL_SELECTORS.review)
        const slot = page.locator(DRILL_SELECTORS.feedbackSlot)
        const getOffsets = async () => {
          const [slotBounds, ...bounds] = await Promise.all([slot, actions, review].map(async (locator) => locator.boundingBox()))
          return bounds.map((box) => box!.y - slotBounds!.y)
        }
        const expectStill = async (message: string) => {
          for (const [index, offset] of (await getOffsets()).entries()) {
            expect(Math.abs(offset - readyOffsets[index]!), message).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
          }
        }
        await expect(actions).toBeVisible()
        const readyOffsets = await getOffsets()
        await actions.getByRole('button').click()
        await expect(page.getByRole('progressbar')).toBeVisible()
        await expectStill('starting a drill')
        if (width <= VIEWPORTS.wideBreakpointEdge.width) return
        await actions.getByRole('button').click()
        await expect(actions.getByRole('button')).toHaveCount(2)
        await expectStill('stopping a drill')
      })
    }
  })
}

test('keeps Stop in view after starting a drill on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: VIEWPORTS.narrowMobile.width, height: 480 })
  await page.goto(SINGLE_ATTEMPT_DRILL_PATH)
  const status = page.getByRole('region', { name: DRILL_STATUS_LABEL })
  await status.getByRole('button', { name: DRILL_START_LABEL }).evaluate((button) => {
    const control = button as unknown as { scrollIntoView: (options: { block: 'start' }) => void }
    control.scrollIntoView({ block: 'start' })
  })
  await startDrill(page)
  await expect(status.getByRole('button', { name: DRILL_STOP_LABEL, exact: true })).toBeInViewport({ ratio: 1 })
  await enterFireball(page)
  await expect(status.getByRole('button', { name: DRILL_RETRY_LABELS.withEnter })).toBeInViewport()
  await expect(status.getByRole('button', { name: DRILL_RETRY_LABELS.asPlayerTwo, exact: true })).toBeInViewport()
})

for (const viewport of TRAINER_VIEWPORTS) {
  test(`keeps the results when Stop is clicked twice at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto(TWO_ATTEMPT_DRILL_PATH)
    await startDrill(page)
    await enterFireball(page)
    await expect(page.getByRole('button', { name: DRILL_FIRST_SUCCESS_LABEL })).toBeVisible()
    const stop = page.getByRole('button', { name: DRILL_STOP_LABEL, exact: true })
    await stop.dblclick()
    await expect(page.getByRole('status').getByText(DRILL_STOPPED_LABEL)).toBeVisible()
    await expect(stop).toBeHidden()
    await expect(page.getByRole('region', { name: DRILL_SUMMARY_LABEL })).toContainText('1 of 1')
  })
}

function countOverflowingGraphNodes(preview: Locator) {
  return preview.locator('.input-graph-group').evaluateAll((nodes) => nodes.filter((node) => {
    const element = node as unknown as { scrollWidth: number; clientWidth: number }
    return element.scrollWidth > element.clientWidth
  }).length)
}

for (const withMotion of [false, true]) {
  test(`wraps ${withMotion ? 'mixed' : 'repeated'} moves and adjacent waits without scrolling`, async ({ page }) => {
    await openSf6Generator(page)
    const defaultMove = 'LP W14'
    const motionSources = ['LK W19', defaultMove, '2 3 6+[LP] W48 ]LP[ W82']
    const moves = Array.from({ length: REPEATED_MOVE_COUNT }, (_, index) => {
      const source = withMotion ? motionSources[index] ?? defaultMove : defaultMove
      return `# Move ${index + 1}\n${source}\n\n# Pause ${index + 1}\nW180`
    }).join('\n\n')
    await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles({
      name: 'repeated-moves.txt',
      mimeType: PLAYBACK_TEXT_MIME_TYPE,
      buffer: Buffer.from(`${GAME_CASES.sf6.configName}\nloop 1\nW120\n\n${moves}\n\n# End\nW120\nendloop`),
    })
    const preview = page.locator(PLAYBACK_SELECTORS.preview)
    await preview.locator(PLAYBACK_SELECTORS.toggle).click()

    for (const mode of [PREVIEW_MODE_LABELS.schema, PREVIEW_MODE_LABELS.graph]) {
      await preview.getByRole('button', { name: mode, exact: true }).click()
      const graph = preview.locator('.input-graph')
      for (const viewport of [VIEWPORTS.desktop, ...RESPONSIVE_VIEWPORTS, VIEWPORTS.mobile, VIEWPORTS.desktop]) {
        await page.setViewportSize(viewport)
        await expect(graph.locator('.input-graph-row').first()).toBeVisible()
        await expect.poll(() => graph.evaluateAll((graphs) => graphs.map((element) => {
          const graphElement = element as unknown as { scrollWidth: number; clientWidth: number }
          return graphElement.scrollWidth - graphElement.clientWidth
        }))).toEqual([0])
        await expectNoHorizontalOverflow(page)
      }
    }
  })
}

test('renders every comprehensive game playback within the viewport', async ({ page }) => {
  test.slow()
  for (const gameCase of PLAYBACK_CASES) {
    await test.step(gameCase.name, async () => {
      await page.goto(gameCase.path)
      await expect(page.getByRole('heading', { name: E2E_LABELS.eddieinputGenerator })).toBeVisible()
      await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles(gameCase.playbackFixture)
      await expect(await openPlaybackFile(page)).toContainText('# Loop with nested mixups')
      const preview = page.locator(PLAYBACK_SELECTORS.preview)
      await preview.locator(PLAYBACK_SELECTORS.toggle).click()
      await preview.locator(PLAYBACK_SELECTORS.branchSelectionsToggle).click()
      await expect(preview.locator('.playback-selections .mixup-options')).toHaveCount(4)
      const sequencePreview = page.locator('.sequence-panel').first().locator('.sequence-preview')
      await sequencePreview.locator(PLAYBACK_SELECTORS.toggle).click()
      await expect(sequencePreview.getByRole('button', { name: PREVIEW_MODE_LABELS.schema, exact: true })).toHaveCount(0)
      for (const viewport of RESPONSIVE_VIEWPORTS) {
        await page.setViewportSize(viewport)
        for (const mode of [PREVIEW_MODE_LABELS.compact, PREVIEW_MODE_LABELS.graph, PREVIEW_MODE_LABELS.full]) {
          await preview.getByRole('button', { name: mode, exact: true }).click()
          await sequencePreview.getByRole('button', { name: mode, exact: true }).click()
          await expectNoHorizontalOverflow(page)
        }
        await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.graph, exact: true }).click()
        await expect(preview.locator('.input-graph-row').first()).toBeVisible()
        await expect.poll(() => preview.locator('.input-graph').evaluateAll((graphs) => graphs.filter((graph) => {
          const element = graph as unknown as { scrollWidth: number; clientWidth: number }
          return element.scrollWidth > element.clientWidth
        }).length)).toBe(0)
        await expect.poll(() => countOverflowingGraphNodes(preview)).toBe(0)
        await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.schema, exact: true }).click()
        await expect(preview.locator('.input-schema-section').first()).toBeVisible()
        await expect.poll(() => countOverflowingGraphNodes(preview)).toBe(0)
        expect(await preview.locator('.input-schema-section').evaluateAll((sections) => sections.filter((section) => {
          const element = section as unknown as { scrollWidth: number; clientWidth: number }
          return element.scrollWidth > element.clientWidth
        }).length)).toBe(0)
        await expectNoHorizontalOverflow(page)
      }
    })
  }
})

test('uses the unified action grid semantics for every game and SF6 scheme', async ({ page }) => {
  for (const gameCase of CONTROLLER_CASES) {
    await test.step(gameCase.name, async () => {
      await openControllerCase(page, gameCase)
      await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()
      const controllerButtons = page.getByLabel(E2E_LABELS.availableControllerButtons)
      const controllerGrid = controllerButtons.locator('.controller-button-grid')

      await expect(controllerGrid).toHaveCount(1)
      await expect(controllerGrid.locator('.input-action-button')).not.toHaveCount(0)
    })
  }
})

test('renders game-owned action grid geometry at mobile and desktop widths', async ({ page }) => {
  const geometryCases = [
    { gameCase: SF6_SCHEME_CASES.classic, firstRow: ['LP', 'MP', 'HP'], secondRow: ['LK', 'MK', 'HK'] },
    { gameCase: SF6_SCHEME_CASES.modern, firstRow: ['DI', 'DP', 'SP', 'A'], secondRow: ['L', 'M', 'H', 'TH'] },
    { gameCase: GAME_CASES.avatarLegends, firstRow: ['A', 'B', 'C'], secondRow: ['Flow'] },
  ] as const

  for (const viewport of [VIEWPORTS.mobile, ...DESKTOP_VIEWPORTS]) {
    await page.setViewportSize(viewport)
    for (const geometryCase of geometryCases) {
      await test.step(`${geometryCase.gameCase.name} at ${viewport.width}px`, async () => {
        await openControllerCase(page, geometryCase.gameCase)
        await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()
        const controller = page.getByLabel(E2E_LABELS.availableControllerButtons)
        const controllerGrid = controller.locator('.controller-button-grid')
        const firstRowBounds = await Promise.all(geometryCase.firstRow.map((action) => getActionBounds(controller, action)))
        const secondRowBounds = await Promise.all(geometryCase.secondRow.map((action) => getActionBounds(controller, action)))
        const [controllerBounds, gridBounds] = await Promise.all([controller.boundingBox(), controllerGrid.boundingBox()])

        for (const bounds of firstRowBounds.slice(1)) expectSameRow(firstRowBounds[0], bounds, `${geometryCase.gameCase.name} first row aligns`)
        for (const bounds of secondRowBounds.slice(1)) expectSameRow(secondRowBounds[0], bounds, `${geometryCase.gameCase.name} second row aligns`)
        expectBelow(firstRowBounds[0], secondRowBounds[0], `${geometryCase.gameCase.name} second row follows first row`)
        expectSameColumn(firstRowBounds[0], secondRowBounds[0], `${geometryCase.gameCase.name} first column aligns`)
        if (LEFT_ALIGNED_ACTION_GRID_NAMES.has(geometryCase.gameCase.name)) {
          expect(controllerBounds).not.toBeNull()
          expect(gridBounds).not.toBeNull()
          expect(
            Math.abs((controllerBounds?.x ?? 0) - (gridBounds?.x ?? 0)),
            `${geometryCase.gameCase.name} action grid retains its left-aligned placement`,
          ).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        }
      })
    }
  }
})

for (const viewport of DESKTOP_VIEWPORTS) {
  test(`keeps every desktop virtual controller side-by-side at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)

    for (const gameCase of CONTROLLER_CASES) {
      await test.step(gameCase.name, async () => {
        await openControllerCase(page, gameCase)
        await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()

        const controller = page.getByRole('region', { name: E2E_LABELS.actionInputBuilder }).locator('.virtual-controller')
        const directions = controller.locator('.directional-controls')
        const actions = controller.locator('.controller-buttons')
        const [directionBounds, actionBounds] = await Promise.all([
          directions.boundingBox(),
          actions.boundingBox(),
        ])

        expect(directionBounds).not.toBeNull()
        expect(actionBounds).not.toBeNull()
        expect(
          Math.abs((directionBounds?.y ?? 0) - (actionBounds?.y ?? 0)),
          'direction and action regions share a row',
        ).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        expect(actionBounds?.x ?? 0, 'action region is to the right of the direction region').toBeGreaterThanOrEqual(
          (directionBounds?.x ?? 0) + (directionBounds?.width ?? 0) - VISUAL_ALIGNMENT_TOLERANCE_PX,
        )
        await expectNoElementOverflow(controller, `${gameCase.name} desktop controller`)
        await expectNoHorizontalOverflow(page)
      })
    }
  })
}

test('uses one outer mobile virtual-controller contract across games', async ({ page }) => {
  for (const viewport of MOBILE_CONTROLLER_VIEWPORTS) {
    await page.setViewportSize(viewport)
    let referenceGeometry: { builderX: number; builderWidth: number; controllerX: number; controllerWidth: number } | undefined

    for (const gameCase of CONTROLLER_CASES) {
      await test.step(`${gameCase.name} at ${viewport.width}px`, async () => {
        await openControllerCase(page, gameCase)
        await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()

        const builder = page.getByRole('region', { name: E2E_LABELS.actionInputBuilder })
        const header = builder.locator('.action-input-builder-header')
        const controller = builder.locator('.virtual-controller')
        const directions = controller.locator('.directional-controls')
        const actions = controller.locator('.controller-buttons')
        const controllerGrid = actions.locator('.controller-button-grid')
        const [builderBounds, headerBounds, controllerBounds, directionBounds, actionBounds, gridBounds] = await Promise.all([
          builder.boundingBox(),
          header.boundingBox(),
          controller.boundingBox(),
          directions.boundingBox(),
          actions.boundingBox(),
          controllerGrid.boundingBox(),
        ])

        expect(builderBounds).not.toBeNull()
        expect(headerBounds).not.toBeNull()
        expect(controllerBounds).not.toBeNull()
        expect(directionBounds).not.toBeNull()
        expect(actionBounds).not.toBeNull()
        expect(gridBounds).not.toBeNull()
        const geometry = {
          builderX: builderBounds?.x ?? 0,
          builderWidth: builderBounds?.width ?? 0,
          controllerX: controllerBounds?.x ?? 0,
          controllerWidth: controllerBounds?.width ?? 0,
        }
        referenceGeometry ??= geometry
        for (const key of Object.keys(geometry) as (keyof typeof geometry)[]) {
          expect(Math.abs(geometry[key] - referenceGeometry[key]), `${gameCase.name} ${key}`).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        }

        expect(Math.abs((headerBounds?.x ?? 0) - geometry.controllerX), 'header and controller left edges align').toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        expect(Math.abs((headerBounds?.width ?? 0) - geometry.controllerWidth), 'header and controller widths match').toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        expect(Math.abs((directionBounds?.width ?? 0) - geometry.controllerWidth), 'directions use the controller width').toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        expect(Math.abs((actionBounds?.width ?? 0) - geometry.controllerWidth), 'actions use the controller width').toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        expect(actionBounds?.y ?? 0, 'actions flow below directions').toBeGreaterThanOrEqual((directionBounds?.y ?? 0) + (directionBounds?.height ?? 0))
        if (LEFT_ALIGNED_ACTION_GRID_NAMES.has(gameCase.name)) {
          expect(
            Math.abs((actionBounds?.x ?? 0) - (gridBounds?.x ?? 0)),
            `${gameCase.name} action grid retains its left-aligned placement`,
          ).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        } else {
          const actionCenter = (actionBounds?.x ?? 0) + (actionBounds?.width ?? 0) / 2
          const gridCenter = (gridBounds?.x ?? 0) + (gridBounds?.width ?? 0) / 2
          expect(Math.abs(actionCenter - gridCenter), `${gameCase.name} action grid stays centered`).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        }

        await expectNoElementOverflow(builder, `${gameCase.name} builder at ${viewport.width}px`)
        await expectNoElementOverflow(controller, `${gameCase.name} controller at ${viewport.width}px`)
        await expectNoElementOverflow(controllerGrid, `${gameCase.name} action grid at ${viewport.width}px`, { vertical: true })
        await expectNoHorizontalOverflow(page)
        await expectMinimumTouchTargets(directions.locator('.direction-button'), 'direction buttons')
        await expectMinimumTouchTargets(directions.locator('.input-action-select select'), 'direction action select')
        await expectMinimumTouchTargets(controllerGrid.locator('.input-action-button:visible select'), 'action selects')
      })
    }
  }
})

test('keeps the MARVEL Tōkon action grid and Release control usable', async ({ page }) => {
  await page.goto(GAME_CASES.marvelTokon.path)
  await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()

  const builder = page.getByRole('region', { name: E2E_LABELS.actionInputBuilder })
  const controllerGrid = page.getByLabel(E2E_LABELS.availableControllerButtons).locator('.controller-button-grid')
  const visibleActionControls = await controllerGrid.locator('.input-action-button:visible select').all()
  expect((await Promise.all(visibleActionControls.map((control) => control.getAttribute('aria-label')))).sort()).toEqual([
    'A action', 'H action', 'L action', 'M action', 'QD action', 'QS action', 'T action', 'U action',
  ])
  const releaseControl = controllerGrid.getByLabel('M action', { exact: true })
  const assistControl = controllerGrid.getByLabel('A action', { exact: true })
  const lightControlItem = controllerGrid.getByLabel('L action', { exact: true }).locator('..')
  const releaseControlItem = releaseControl.locator('..')
  const assistControlItem = assistControl.locator('..')
  const heavyControlItem = controllerGrid.getByLabel('H action', { exact: true }).locator('..')
  await expect(releaseControlItem).toHaveClass(/action-marvel-tokon-standard-m/)
  await expect(assistControlItem).toHaveClass(/action-marvel-tokon-standard-a/)
  const [lightBounds, releaseBounds, assistBounds, heavyBounds] = await Promise.all([
    lightControlItem.boundingBox(),
    releaseControlItem.boundingBox(),
    assistControlItem.boundingBox(),
    heavyControlItem.boundingBox(),
  ])
  expect(lightBounds).not.toBeNull()
  expect(releaseBounds).not.toBeNull()
  expect(assistBounds).not.toBeNull()
  expect(heavyBounds).not.toBeNull()
  const columnTwoCenter = (lightBounds?.x ?? 0) + (lightBounds?.width ?? 0) / 2
  const columnThreeCenter = (heavyBounds?.x ?? 0) + (heavyBounds?.width ?? 0) / 2
  const halfColumnCenter = (columnTwoCenter + columnThreeCenter) / 2
  for (const [action, bounds] of [['M', releaseBounds], ['A', assistBounds]] as const) {
    const actionCenter = (bounds?.x ?? 0) + (bounds?.width ?? 0) / 2
    expect(Math.abs(actionCenter - halfColumnCenter), `${action} is centered between columns 2 and 3`).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
  }
  await expect(page.getByLabel('QA action')).toBeHidden()
  for (const viewport of ACTION_GRID_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await releaseControl.selectOption({ label: 'Release' })
    await expect(releaseControl.locator('option:checked')).toHaveText('Release')
    await expectNoElementOverflow(builder, `action input builder at ${viewport.width}px`)
    await expectNoElementOverflow(controllerGrid, `action grid at ${viewport.width}px`, { vertical: true })
    await expectNoElementOverflow(releaseControl, `Release control at ${viewport.width}px`, { vertical: true })
    await expectNoHorizontalOverflow(page)
    if (viewport.width <= VIEWPORTS.mobile.width) {
      const bounds = await releaseControl.boundingBox()
      expect(bounds).not.toBeNull()
      expect(bounds?.width ?? 0).toBeGreaterThanOrEqual(MINIMUM_TOUCH_TARGET_PX)
      expect(bounds?.height ?? 0).toBeGreaterThanOrEqual(MINIMUM_TOUCH_TARGET_PX)
    }
  }
})

test.describe('mobile game settings', () => {
  test.use({ viewport: VIEWPORTS.mobile })

  test('orders semantic controller groups without overflow', async ({ page }) => {
    await page.goto(`${SF6_PATH}/settings`)
    await expect(page.getByRole('heading', { name: E2E_LABELS.gameSettings })).toBeVisible()

    const [controlSchemeBounds, controllerNotationBounds] = await Promise.all([
      page.getByLabel('Control scheme').locator('..').boundingBox(),
      page.getByLabel('Gamepad labels').locator('..').boundingBox(),
    ])
    expect(controlSchemeBounds).not.toBeNull()
    expect(controllerNotationBounds).not.toBeNull()
    expect(controllerNotationBounds?.y ?? 0, 'controller notation follows control scheme').toBeGreaterThan(
      (controlSchemeBounds?.y ?? 0) + (controlSchemeBounds?.height ?? 0) - VISUAL_ALIGNMENT_TOLERANCE_PX,
    )

    const nonGamepadLayoutHeights: number[] = []
    for (const layout of MOBILE_BINDING_LAYOUTS) {
      await page.getByRole('button', { name: layout.label, exact: true }).click()
      await expectNoHorizontalOverflow(page)
      const groupPositions = await Promise.all(
        layout.groups.map(async (group) => (await page.locator(`.${group}`).boundingBox())?.y ?? 0),
      )
      expect(groupPositions).not.toContain(0)
      expect(groupPositions).toEqual([...groupPositions].sort((left, right) => left - right))

      if (layout.label === 'Gamepad') {
        const gamepad = page.getByLabel('Gamepad button layout')
        const [primaryBounds, dpadBounds, directionBounds] = await Promise.all([
          gamepad.locator(`.${BINDING_GROUP_CLASSES.primary}`).boundingBox(),
          gamepad.locator('.gamepad-dpad').boundingBox(),
          gamepad.locator('.gamepad-direction').first().boundingBox(),
        ])
        expect(primaryBounds).not.toBeNull()
        expect(dpadBounds).not.toBeNull()
        expect(directionBounds).not.toBeNull()
        expect(Math.abs((dpadBounds?.x ?? 0) - (primaryBounds?.x ?? 0)), 'D-pad aligns with the primary controls').toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
        expect((dpadBounds?.width ?? 0) * 2, 'D-pad occupies at most half of the primary-control row').toBeLessThanOrEqual((primaryBounds?.width ?? 0) + VISUAL_ALIGNMENT_TOLERANCE_PX)
        expect(Math.abs((directionBounds?.width ?? 0) - (directionBounds?.height ?? 0)), 'D-pad directions remain square').toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
      } else {
        const layoutBounds = await page.locator('.binding-layout > div').boundingBox()
        expect(layoutBounds).not.toBeNull()
        nonGamepadLayoutHeights.push(layoutBounds?.height ?? 0)
      }
    }

    expect(
      Math.max(...nonGamepadLayoutHeights) - Math.min(...nonGamepadLayoutHeights),
      'leverless, WASD, and stick layouts have equal heights',
    ).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
  })
})

async function getMissingMenuWidth(menu: Locator) {
  return menu.evaluate((element, intrinsicWidthStyle) => {
    const select = element as unknown as { style: { cssText: string }; getBoundingClientRect: () => { width: number } }
    const { width: renderedWidth } = select.getBoundingClientRect()
    select.style.cssText = intrinsicWidthStyle
    const { width: intrinsicWidth } = select.getBoundingClientRect()
    select.style.cssText = ''
    return intrinsicWidth - renderedWidth
  }, INTRINSIC_MENU_WIDTH_STYLE)
}

for (const locale of LOCALES) {
  test.describe(`action menus in ${locale}`, () => {
    test.use({ locale: BROWSER_LOCALES[locale] })

    test('show the whole chosen action', async ({ page }) => {
      test.slow()
      for (const viewport of ACTION_MENU_VIEWPORTS) {
        await page.setViewportSize(viewport)
        for (const gameCase of CONTROLLER_CASES) {
          await test.step(`${gameCase.name} at ${viewport.width}px`, async () => {
            if ('schemeName' in gameCase) {
              await page.goto(SF6_SETTINGS_PATH)
              await page.getByRole('button').filter({ hasText: SCHEME_BUTTON_LABELS[gameCase.schemeName] }).click()
            }
            await page.goto(gameCase.path)
            await expect(page.locator('html')).toHaveAttribute('lang', locale)
            await page.locator(INPUT_BUILDER_TOGGLE).click()
            const menus = page.locator(VISIBLE_ACTION_MENUS)
            await expect(menus.first()).toBeVisible()
            for (const menu of await menus.all()) expect(await getMissingMenuWidth(menu)).toBeLessThanOrEqual(MENU_WIDTH_TOLERANCE_PX)
            await expectNoHorizontalOverflow(page)
          })
        }
      }
    })
  })
}

test.describe('mobile Eddienput generator', () => {
  test.use({ viewport: VIEWPORTS.narrowMobile })

  test('keeps expanded input controls within the viewport', async ({ page }) => {
    await openSf6Generator(page)

    const [backLinkBounds, headerActionsBounds, gameEyebrowBounds, settingsBounds, eddienputBounds] = await Promise.all([
      page.getByRole('link', { name: 'Change game' }).boundingBox(),
      page.locator('.training-header-actions').boundingBox(),
      page.locator('.training-header .eyebrow').boundingBox(),
      page.getByRole('link', { name: E2E_LABELS.gameSettings }).boundingBox(),
      page.getByRole('link', { name: 'Eddienput ↗' }).boundingBox(),
    ])
    expect(backLinkBounds).not.toBeNull()
    expect(headerActionsBounds).not.toBeNull()
    expect(gameEyebrowBounds).not.toBeNull()
    expect(settingsBounds).not.toBeNull()
    expect(eddienputBounds).not.toBeNull()
    expect(
      (headerActionsBounds?.y ?? 0) + (headerActionsBounds?.height ?? 0),
      'header actions stay above the game name',
    ).toBeLessThanOrEqual(gameEyebrowBounds?.y ?? 0)
    expect(
      Math.abs((settingsBounds?.height ?? 0) - (eddienputBounds?.height ?? 0)),
      'header actions have equal heights',
    ).toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
    const backLinkCenter = (backLinkBounds?.y ?? 0) + (backLinkBounds?.height ?? 0) / 2
    const eddienputCenter = (eddienputBounds?.y ?? 0) + (eddienputBounds?.height ?? 0) / 2
    expect(Math.abs(backLinkCenter - eddienputCenter), 'header links are vertically aligned').toBeLessThanOrEqual(VISUAL_ALIGNMENT_TOLERANCE_PX)
    await expect(page.locator('.game-settings-label')).toBeHidden()

    await page.getByRole('button', { name: E2E_LABELS.openInputBuilder }).click()
    await expect(page.getByRole('region', { name: E2E_LABELS.actionInputBuilder })).toBeVisible()
    await expect.poll(() => page.evaluate('document.body.style.overflow')).toBe('hidden')
    await expectNoHorizontalOverflow(page)

    await page.getByRole('button', { name: 'Forward', exact: true }).click()
    await page.getByLabel('LP action').selectOption('press')
    await expectNoHorizontalOverflow(page)
    await page.getByRole('button', { name: 'Close', exact: true }).click()
    await expect.poll(() => page.evaluate('document.body.style.overflow')).toBe('')
  })
})
