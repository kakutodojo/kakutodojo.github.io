import { expect, test, type Page } from 'playwright/test'
import {
  ATTEMPT_INSPECTOR_LABEL,
  BINDING_SELECTORS,
  CONTROLLER_LAYOUT_BY_ID,
  CONTROLLER_LAYOUTS,
  DOWN_KEY,
  DRILL_COMPLETE_LABEL,
  DRILL_FIRST_SUCCESS_LABEL,
  DRILL_GO_LABEL,
  DRILL_HISTORY_LABEL,
  DRILL_KEY_HOLD_MS,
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
  FIREBALL_FORWARD_KEYS,
  GAME_CASES,
  INPUT_TRAINER_PATHS,
  LIGHT_PUNCH_KEY,
  RAW_INPUT_SELECTORS,
  SF6_SCHEME_CASES,
  TWO_ATTEMPT_DRILL_PATH,
  enterFireball,
  selectControllerLayout,
  selectSf6Scheme,
  startDrill,
} from './support'

const CUSTOMIZE_DRILL = 'Drill options'
const BACK_TO_DRILL = 'Back to drill'
const ASSIGNED_GAMEPAD_LABEL = 'Assigned gamepad'
const ALL_EXERCISES_LABEL = 'All exercises'
const INPUT_DELAY_LABEL = 'Input delay (frames)'
const HISTORY_ROWS_LABEL = 'Input history rows'
const HISTORY_ROWS_VALUES = { custom: '10', default: '5' } as const
const HISTORY_ROWS_PROPERTY = '--history-rows'
const HISTORY_ATTEMPT_LABELS = { first: 'Attempt 1', second: 'Attempt 2' } as const
const DOWN_DIRECTION_LABEL = 'Down'
const DOWN_FORWARD_DIRECTION_LABEL = 'Down-forward'
const KEYBOARD_BINDINGS_LABEL = 'Keyboard bindings'
const LIVE_CONTROLLER_LABEL = 'Live controller'
const HELD_BUTTON_SELECTOR = '.live-button.is-held'
const DRILL_CUE_SELECTOR = '.drill-feedback-cue'
const START_WITH_DOWN_CUE = 'Start with down (2).'
const ALLOWED_BUTTON_WINDOW_LABEL = /^Allowed button window/
const MIN_SCORE_LABEL = 'Minimum score to pass'
const MIN_SCORE_VALUES = { custom: '90', default: '0' } as const
const INPUT_CHOICES_LABEL = 'Inputs that count'
const TIME_LIMIT = 'Time for each move (seconds)'
const COPY_DRILL_LINK_LABEL = 'Copy shareable link'
const COPIED_STATUS = 'Copied'
const CLIPBOARD_PERMISSIONS = ['clipboard-read', 'clipboard-write']
const TRAINER_SETTINGS_STORAGE_KEY = 'dojo-input-trainer-settings'
const GAMEPAD_AXES = { NEUTRAL: [0, 0], DOWN: [0, 1], DOWN_RIGHT: [1, 1] } satisfies Record<string, readonly [number, number]>
const STANDARD_GAMEPAD_BUTTON_COUNT = 16
const STANDARD_GAMEPAD_BUTTON = { B: 1, X: 2, BACK: 8, START: 9 } as const
const DRILL_RESTART_CHECK_MS = 140
const TWO_ATTEMPT_TIMEOUT_MS = 4000
const TIMELINE_DRILL_OPTIONS = 'pause=0.5&delay=0'
const SINGLE_ATTEMPT_TIMELINE_PATH = `${INPUT_TRAINER_PATHS.drill}?reps=1&${TIMELINE_DRILL_OPTIONS}`
const NARROW_TIMELINE_VIEWPORT = { width: 360, height: 480 }
const NARROW_TIMELINE_TIMEOUT_SECONDS = 2.5
const POSITION_TOLERANCE_PX = 1
const MIN_HELD_BUTTON_FRAMES = 40
const LIGHT_PUNCH_LABEL = SF6_SCHEME_CASES.classic.representativeAction
const TIMELINE_SCROLL_LABEL = 'Scrollable frame timeline'
const WAIT_FOR_GO_LABEL = 'Wait for “Go!”'
const SECOND_FAILED_ATTEMPT_LABEL = 'Attempt 2: failed'
const CAPPED_PRESS_LABEL = '> 1 s'
const FIREBALL_ARROWS = { playerOne: '↓↘→', playerTwo: '↓↙←' } as const
const PLAYER_LABELS = { playerOne: 'Player 1', playerTwo: 'Player 2' } as const
const ENTER_KEY = 'Enter'
const PRESS_DURATION_PATTERN = /^\d+ ms$/
const TIMELINE_OVERFLOW_WAIT_MS = 600
const MIN_VISIBLE_POST_MOVE_SHARE = 0.25

// Poll on one frame and render on the next.
async function waitForPoll(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => {
    const { requestAnimationFrame: request } = globalThis as unknown as { requestAnimationFrame: (run: () => void) => void }
    request(() => request(() => resolve()))
  }))
}

function readClipboard(page: Page) {
  return page.evaluate(() => {
    const { clipboard } = navigator as unknown as { clipboard: { readText: () => Promise<string> } }
    return clipboard.readText()
  })
}

function getStages(page: Page) {
  return page.getByLabel('Input to enter')
}

test('opens a drill from the home page', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /input practice/i }).click()
  await expect(page.getByRole('heading', { name: E2E_LABELS.selectGame })).toBeVisible()
  await page.getByRole('link', { name: /choose sf6/i }).click()
  await expect(page.getByRole('heading', { name: 'Choose an exercise' })).toBeVisible()
  await page.getByRole('link', { name: /^quarter circle forward 236P/i }).click()
  await expect(page).toHaveURL(/\/input\/sf6\/qcf-p$/)
  await page.getByRole('link', { name: ALL_EXERCISES_LABEL }).click()
  await page.getByRole('link', { name: 'Change game' }).click()
  await expect(page).toHaveURL(/\/input$/)
})

test('explains an unknown game and exercise', async ({ page }) => {
  await page.goto('/input/unknown')
  await expect(page.getByText('This game is not available.')).toBeVisible()
  for (const { id, chooseName } of [GAME_CASES.avatarLegends, GAME_CASES.marvelTokon]) {
    await page.goto(`${INPUT_TRAINER_PATHS.games}/${id}`)
    await expect(page.getByText(`${chooseName} has no input practice yet.`)).toBeVisible()
  }
  await page.goto(INPUT_TRAINER_PATHS.games)
  await expect(page.getByRole('link', { name: /^available now/i })).toHaveCount(1)
  await page.goto('/input/sf6/unknown')
  await expect(page.getByText('SF6 has no such exercise for Classic.')).toBeVisible()
  await page.goto('/input/sf6/unknown/customize')
  await expect(page.getByText('SF6 has no such exercise for Classic.')).toBeVisible()
})

test('uses Classic when the selected scheme has no input practice', async ({ page }) => {
  await selectSf6Scheme(page, SF6_SCHEME_CASES.modern.schemeName)
  for (const search of ['', '?scheme=modern']) {
    await page.goto(`${INPUT_TRAINER_PATHS.exercises}${search}`)
    await expect(page.getByRole('link', { name: /^quarter circle forward \+ kick/i })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Control scheme' })).toHaveCount(0)
  }
})

test('runs a drill with the keyboard and explains both attempts', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.drill}?reps=2&pause=4`)
  const inspector = page.getByRole('region', { name: ATTEMPT_INSPECTOR_LABEL })
  const history = page.getByRole('region', { name: DRILL_HISTORY_LABEL })
  const getReviewTops = async () => Promise.all([inspector, history].map(async (region) => (await region.boundingBox())!.y))
  const initialReviewTops = await getReviewTops()
  const expectReviewStill = async (message: string) => {
    const tops = await getReviewTops()
    for (const [index, top] of tops.entries()) {
      expect(Math.abs(top - initialReviewTops[index]!), message).toBeLessThanOrEqual(POSITION_TOLERANCE_PX)
    }
  }
  await expect(page.getByText('Start the drill and wait for “Go!” before each input. Feedback for each attempt appears here.')).toBeVisible()
  await startDrill(page)
  await expect(page.getByRole('progressbar', { name: 'Time left' })).toBeVisible()
  await expect(page.getByText('Enter the shown input before time runs out.')).toBeVisible()
  await expectReviewStill('starting the drill keeps the review row still')
  await enterFireball(page)
  const badge = page.getByRole('status')
  await expect(badge).toHaveText(new RegExp(`${DRILL_PASS_GRADE.source}.*\\d+ frames · \\d+ ms`))
  await expectReviewStill('showing attempt feedback keeps the review row still')
  await expect(page.getByRole('progressbar', { name: 'Countdown' })).toBeVisible()
  await expect(page.getByText(DRILL_GO_LABEL, { exact: true })).toBeVisible()
  await expect(badge).toBeEmpty()
  await expectReviewStill('clearing feedback at Go keeps the review row still')
  await page.keyboard.press(LIGHT_PUNCH_KEY, { delay: DRILL_KEY_HOLD_MS })
  await expect(badge).toContainText(`${DRILL_COMPLETE_LABEL} · 1 of 2 successful`)
  await expect(badge).toContainText('You got LP')
  await expect(badge.locator(DRILL_CUE_SELECTOR)).toContainText(START_WITH_DOWN_CUE)
  await expectReviewStill('showing final failure feedback keeps the review row still')

  const summary = page.getByRole('region', { name: DRILL_SUMMARY_LABEL })
  await expect(summary).toContainText('1 of 2')
  await summary.getByRole('button', { name: DRILL_STATS_LABEL }).click()
  await expect(summary.getByRole('row', { name: /^All buttons 2 \d+ ms/ }), 'the last button was let go after the drill').toBeVisible()
  await expect(summary.getByRole('row', { name: /^LP T 2 \d+ ms/ })).toBeVisible()
  await expect(summary.getByRole('row', { name: /^Down S 1 \d+ ms/ })).toBeVisible()
  await expect(inspector).toContainText('You got LP')
  await expect(inspector).toContainText(START_WITH_DOWN_CUE)
  await expect(inspector.getByRole('button', { name: SECOND_FAILED_ATTEMPT_LABEL })).toHaveAttribute('aria-pressed', 'true')
  const buttonWindow = inspector.getByRole('img', { name: ALLOWED_BUTTON_WINDOW_LABEL })
  await expect(buttonWindow).toHaveCount(0)
  const down = history.getByRole('img', { name: DOWN_DIRECTION_LABEL, exact: true })
  await expect(history).toContainText(HISTORY_ATTEMPT_LABELS.second)
  await expect(down).toHaveCount(0)
  await inspector.getByRole('button', { name: DRILL_FIRST_SUCCESS_LABEL }).click()
  await expect(history).toContainText(HISTORY_ATTEMPT_LABELS.first)
  await expect(down).toBeVisible()
  await expect(history.getByRole('img', { name: DOWN_FORWARD_DIRECTION_LABEL, exact: true })).toBeVisible()
  const forward = page.getByRole('img', { name: 'Forward', exact: true })
  await expect(history.getByRole('listitem').filter({ has: forward, hasText: LIGHT_PUNCH_LABEL })).toBeVisible()
  await expect(history.getByRole('listitem').first().getByRole('img', { name: 'Neutral', exact: true }), 'does not add a trailing neutral row').toHaveCount(0)
  await expect(inspector.getByLabel('Result of each part')).toContainText('Completed')
  await expect(inspector.getByLabel('What you entered')).toContainText('LP')
  await expect(inspector.getByLabel('Frame by frame')).toContainText('LP')
  const keys = inspector.getByRole('region', { name: DRILL_KEYS_LABEL })
  await expect(buttonWindow).toBeVisible()
  await expect(keys.getByRole('term')).toHaveText(['Game', 'S', 'D', 'T'])
  await expect(keys.locator(RAW_INPUT_SELECTORS.bar).first()).toHaveText(PRESS_DURATION_PATTERN)
  await expect(keys.getByLabel('Timing between inputs')).toContainText(/Down \+ Right were held together for \d+ ms/)
  const getX = async (selector: string) => (await keys.locator(selector).last().boundingBox())?.x ?? 0
  const getShownDelay = async () => await getX(RAW_INPUT_SELECTORS.read) - await getX(RAW_INPUT_SELECTORS.bar)
  const shownDelay = await getShownDelay()
  await keys.getByRole('checkbox', { name: 'Add the input delay (2 frames)' }).check()
  expect(await getShownDelay(), 'the press moves to where the game read it').toBeLessThan(shownDelay)
  await page.keyboard.down('t')
  await expect(page.getByRole('region', { name: LIVE_CONTROLLER_LABEL }).locator(HELD_BUTTON_SELECTOR)).toHaveText('LP')
  await page.keyboard.up('t')
  await expect(summary.getByRole('row', { name: /^Last direction to button/ })).toBeVisible()
})

test('shows what is held before a drill starts', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.drill)
  const controller = page.getByRole('region', { name: LIVE_CONTROLLER_LABEL })
  await expect(controller).toBeVisible()
  await page.keyboard.down('t')
  await page.keyboard.down('s')
  await expect(controller.locator(HELD_BUTTON_SELECTOR)).toHaveText('LP')
  await expect(controller.getByRole('img', { name: DOWN_DIRECTION_LABEL, exact: true })).toBeVisible()
  await page.keyboard.up('t')
  await page.keyboard.up('s')
  await expect(controller.locator(HELD_BUTTON_SELECTOR)).toHaveCount(0)
  if (process.platform === 'darwin') {
    await page.keyboard.down('t')
    await expect(controller.locator(HELD_BUTTON_SELECTOR)).toHaveText('LP')
    await page.keyboard.down('Meta')
    await page.keyboard.up('t')
    await page.keyboard.up('Meta')
    await expect(controller.locator(HELD_BUTTON_SELECTOR)).toHaveCount(0)
  }
  await page.keyboard.down('Control')
  await page.keyboard.down('y')
  await page.keyboard.up('Control')
  await page.keyboard.down('u')
  await expect(controller.locator(HELD_BUTTON_SELECTOR), 'a shortcut presses no button').toHaveText('HP')
})

test('remaps a key in the settings and uses it in a drill', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.settings)
  const keyboard = page.getByRole('group', { name: KEYBOARD_BINDINGS_LABEL })
  await keyboard.getByRole('button', { name: 'LP T', exact: true }).click()
  await page.keyboard.press('z')
  await expect(keyboard.getByRole('button', { name: 'LP Z', exact: true })).toBeVisible()
  await page.goto(INPUT_TRAINER_PATHS.drill)
  const controller = page.getByRole('region', { name: LIVE_CONTROLLER_LABEL })
  await expect(controller).toBeVisible()
  await page.keyboard.down('z')
  await expect(controller.locator(HELD_BUTTON_SELECTOR)).toHaveText('LP')
  await page.keyboard.up('z')
  await page.goto(INPUT_TRAINER_PATHS.settings)
  await page.getByRole('button', { name: 'Reset bindings' }).click()
  await expect(keyboard.getByRole('button', { name: 'LP T', exact: true })).toBeVisible()
})

test('leaves Tab and browser shortcuts out of the bindings', async ({ page }) => {
  await page.addInitScript((storageKey) => localStorage.setItem(storageKey, JSON.stringify({
    state: { bindings: { 'sf6-classic': { keyboard: { LP: 'Tab', MP: 'KeyY' }, gamepad: {} } } },
    version: 0,
  })), TRAINER_SETTINGS_STORAGE_KEY)
  await page.goto(INPUT_TRAINER_PATHS.settings)
  const keyboard = page.getByRole('group', { name: KEYBOARD_BINDINGS_LABEL })
  const lightPunch = keyboard.getByRole('button', { name: 'LP Unassigned', exact: true })
  const mediumPunch = keyboard.getByRole('button', { name: 'MP Y', exact: true })
  await lightPunch.click()
  await page.keyboard.press('Control')
  await expect(keyboard.getByRole('button', { name: 'LP Press a key…' }), 'a modifier is not a binding').toBeVisible()
  await page.keyboard.press('Tab')
  await expect(lightPunch).toBeVisible()
  await expect(mediumPunch).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(lightPunch).toBeFocused()
})

test('cancels rebinding when the player moves to a number field', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.settings)
  const keyboard = page.getByRole('group', { name: KEYBOARD_BINDINGS_LABEL })
  await keyboard.getByRole('button', { name: 'LP T', exact: true }).click()
  const delay = page.getByRole('spinbutton', { name: INPUT_DELAY_LABEL })
  await delay.click()
  await page.keyboard.press('Backspace')
  await page.keyboard.press('6')
  await expect(delay).toHaveValue('6')
  await expect(keyboard.getByRole('button', { name: 'LP T', exact: true })).toBeVisible()
})

test('presses each page button once when its key is bound', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.settings)
  const keyboard = page.getByRole('group', { name: KEYBOARD_BINDINGS_LABEL })
  await keyboard.getByRole('button', { name: `${DRILL_START_LABEL} Enter` }).click()
  await page.keyboard.press('Space', { delay: DRILL_KEY_HOLD_MS })
  await expect(keyboard.getByRole('button', { name: `${DRILL_START_LABEL} Space` })).toBeVisible()
  await keyboard.getByRole('button', { name: 'LP T', exact: true }).click()
  await page.keyboard.press(ENTER_KEY)
  await expect(keyboard.getByRole('button', { name: 'LP Enter', exact: true })).toBeVisible()
  const arrows = page.getByRole('button', { name: 'Arrows', exact: true })
  await arrows.focus()
  await page.keyboard.press(ENTER_KEY)
  await expect(arrows).toHaveAttribute('aria-pressed', 'true')
})

test('lets go of keys whose release macOS hides behind Command', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.drill)
  const controller = page.getByRole('region', { name: LIVE_CONTROLLER_LABEL })
  await expect(controller).toBeVisible()
  const held = controller.locator(HELD_BUTTON_SELECTOR)
  await page.keyboard.down('t')
  await expect(held).toHaveText('LP')
  await page.keyboard.down('Meta')
  await page.keyboard.up('Meta')
  await expect(held).toHaveCount(0)
})

test('opens links with values that cannot be used', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.drill}?side=9&buttons=1&reps=1e3&inputs=236&unknown=1`)
  await expect(page.getByText('Classic · Player 1 · 2F input delay')).toBeVisible()
  await expect(page.getByText('1 / 10')).toBeVisible()
  await expect(page).not.toHaveURL(/unknown|side/)
  await page.goto(`${INPUT_TRAINER_PATHS.exercises}?side=9`)
  await expect(page.getByRole('navigation', { name: 'Exercises' })).toBeVisible()
})

test('starts, stops, and retries a drill without the mouse', async ({ page }) => {
  await page.goto(TWO_ATTEMPT_DRILL_PATH)
  await expect(page.getByRole('button', { name: `${DRILL_START_LABEL} Enter` })).toBeVisible()
  await page.keyboard.press(ENTER_KEY)
  await expect(page.getByText(DRILL_GO_LABEL, { exact: true })).toBeVisible()
  await page.keyboard.press('t', { delay: DRILL_KEY_HOLD_MS })
  const feedback = page.getByRole('status')
  await expect(feedback).toContainText('You got LP')
  await page.keyboard.press(ENTER_KEY)
  await expect(feedback).toContainText('You got LP')
  const stop = page.getByRole('button', { name: DRILL_STOP_LABEL, exact: true })
  await stop.focus()
  await page.keyboard.press(ENTER_KEY)
  await expect(page.getByRole('status').getByText(DRILL_STOPPED_LABEL)).toBeVisible()
  await page.keyboard.press(ENTER_KEY)
  await expect(page.getByText(DRILL_GO_LABEL, { exact: true })).toBeVisible()
  await expect(feedback).not.toContainText('You got LP')

  await page.goto(INPUT_TRAINER_PATHS.settings)
  const keyboard = page.getByRole('group', { name: KEYBOARD_BINDINGS_LABEL })
  await keyboard.getByRole('button', { name: `${DRILL_START_LABEL} Enter` }).click()
  await page.keyboard.press('1')
  await expect(keyboard.getByRole('button', { name: `${DRILL_START_LABEL} 1` })).toBeVisible()
  await page.goto(INPUT_TRAINER_PATHS.drill)
  await expect(page.getByRole('button', { name: `${DRILL_START_LABEL} 1` })).toBeVisible()
  await page.keyboard.press('1')
  await expect(page.getByText(DRILL_GO_LABEL, { exact: true })).toBeVisible()
})

test('gives a key bound to a move to the drill, not to the focused button', async ({ page }) => {
  for (const key of ['Space', 'Enter']) {
    await page.goto(INPUT_TRAINER_PATHS.settings)
    const keyboard = page.getByRole('group', { name: KEYBOARD_BINDINGS_LABEL })
    await keyboard.getByRole('button', { name: /^LP / }).click()
    await page.keyboard.press(key)
    await expect(keyboard.getByRole('button', { name: `LP ${key}`, exact: true })).toBeVisible()
    await page.goto(`${INPUT_TRAINER_PATHS.drill}?reps=1`)
    await startDrill(page)
    await page.getByRole('button', { name: DRILL_STOP_LABEL, exact: true }).focus()
    await page.keyboard.down(key)
    await expect(page.getByRole('region', { name: ATTEMPT_INSPECTOR_LABEL })).toContainText('You got LP')
    await expect(page.getByRole('status').getByText(DRILL_COMPLETE_LABEL)).toBeVisible()
    await page.keyboard.up(key)
    await page.waitForTimeout(DRILL_RESTART_CHECK_MS)
    await expect(page.getByRole('status').getByText(DRILL_COMPLETE_LABEL), 'releasing a key held at completion does not retry').toBeVisible()
    await page.keyboard.press(key, { delay: DRILL_KEY_HOLD_MS })
    await page.waitForTimeout(DRILL_RESTART_CHECK_MS)
    await expect(page.getByRole('status').getByText(DRILL_COMPLETE_LABEL), 'the drill does not restart').toBeVisible()
  }
})

test('binds the buttons of a drawn controller', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.settings)
  for (const layout of CONTROLLER_LAYOUTS) {
    await selectControllerLayout(page, layout)
    await expect(page.getByLabel('Bind X', { exact: true })).toHaveText('LP')
  }
  await selectControllerLayout(page, CONTROLLER_LAYOUT_BY_ID.leverless)
  await page.getByLabel('Bind X', { exact: true }).click()
  await page.locator(BINDING_SELECTORS.openOptions).getByRole('button', { name: 'HP', exact: true }).click()
  await expect(page.getByLabel('Bind X', { exact: true })).toHaveText('HP')
  await expect(page.getByLabel('Bind RB', { exact: true }), 'an action has one button').toHaveText('—')
  await page.reload()
  await expect(page.getByLabel('Bind X', { exact: true })).toHaveText('HP')
})

test('plays with a gamepad and remaps one of its buttons', async ({ page }) => {
  await page.addInitScript(({ buttonCount, axes }) => {
    const pad = {
      id: 'Test pad', index: 0, connected: true, axes,
      buttons: Array.from({ length: buttonCount }, () => ({ pressed: false, touched: false, value: 0 })),
    }
    Object.assign(globalThis, { testPad: pad })
    Object.assign(navigator, { getGamepads: () => [pad, null] })
  }, { buttonCount: STANDARD_GAMEPAD_BUTTON_COUNT, axes: GAMEPAD_AXES.NEUTRAL })
  const setPad = (axes: number[], pressed: number[]) => page.evaluate(([nextAxes, indexes]) => {
    const { testPad } = globalThis as unknown as { testPad: { axes: number[]; buttons: { pressed: boolean }[] } }
    testPad.axes = nextAxes ?? []
    for (const [index, button] of testPad.buttons.entries()) button.pressed = indexes?.includes(index) ?? false
  }, [axes, pressed])
  await page.goto(INPUT_TRAINER_PATHS.settings)
  const controller = page.getByRole('region', { name: LIVE_CONTROLLER_LABEL })
  await expect(controller).toBeVisible()

  await setPad(GAMEPAD_AXES.DOWN_RIGHT, [STANDARD_GAMEPAD_BUTTON.X])
  await expect(controller.getByRole('img', { name: DOWN_FORWARD_DIRECTION_LABEL, exact: true })).toBeVisible()
  await expect(controller.locator(HELD_BUTTON_SELECTOR)).toHaveText('LP')
  await setPad(GAMEPAD_AXES.NEUTRAL, [])
  await expect(controller.locator(HELD_BUTTON_SELECTOR)).toHaveCount(0)

  await selectControllerLayout(page, CONTROLLER_LAYOUT_BY_ID.gamepad)
  const setConnected = (connected: boolean) => page.evaluate((isConnected) => {
    const { testPad, dispatchEvent: dispatch } = globalThis as unknown as { testPad: { connected: boolean }; dispatchEvent: (event: Event) => void }
    Object.assign(testPad, { connected: isConnected })
    dispatch.call(globalThis, Object.assign(new Event(isConnected ? 'gamepadconnected' : 'gamepaddisconnected'), { gamepad: testPad }))
  }, connected)
  await setConnected(false)
  await expect(page.getByLabel(ASSIGNED_GAMEPAD_LABEL)).toHaveValue('')
  await setConnected(true)
  await expect(page.getByLabel(ASSIGNED_GAMEPAD_LABEL)).toHaveValue('0')
  await page.getByRole('button', { name: 'Bind by pressing a button' }).click()
  const gamepad = page.getByRole('group', { name: 'Gamepad bindings' })
  await gamepad.getByRole('button', { name: 'LP X' }).click()
  await setPad(GAMEPAD_AXES.NEUTRAL, [STANDARD_GAMEPAD_BUTTON.BACK])
  await expect(gamepad.getByRole('button', { name: 'LP Back' })).toBeVisible()
  await expect(page.getByLabel('Bind Back', { exact: true })).toHaveText('LP')

  await page.getByLabel(ASSIGNED_GAMEPAD_LABEL).selectOption('None')
  await page.getByRole('button', { name: 'Assign by button press' }).click()
  await waitForPoll(page)
  await expect(page.getByLabel(ASSIGNED_GAMEPAD_LABEL), 'a held button does not claim').toHaveValue('')
  await setPad(GAMEPAD_AXES.NEUTRAL, [])
  await setPad(GAMEPAD_AXES.NEUTRAL, [STANDARD_GAMEPAD_BUTTON.B])
  await expect(page.getByLabel(ASSIGNED_GAMEPAD_LABEL)).toHaveValue('0')

  await setPad(GAMEPAD_AXES.NEUTRAL, [])
  const claim = page.getByRole('button', { name: 'Assign by button press' })
  const claiming = page.getByRole('button', { name: 'Press a button…' })
  await claim.click()
  await expect(claiming).toHaveAttribute('aria-pressed', 'true')
  await claiming.click()
  await expect(claim, 'a second click cancels').toHaveAttribute('aria-pressed', 'false')
  await claim.click()
  await page.keyboard.press('Escape')
  await expect(claim, 'Esc cancels').toHaveAttribute('aria-pressed', 'false')
  await claim.click()
  await setConnected(false)
  await setConnected(true)
  await expect(claim, 'a disconnected gamepad ends the claim').toBeVisible()

  await page.getByLabel(ASSIGNED_GAMEPAD_LABEL).selectOption('None')
  await page.getByRole('link', { name: ALL_EXERCISES_LABEL }).click()
  await page.getByRole('link', { name: /^quarter circle forward 236P/i }).click()
  await setPad(GAMEPAD_AXES.DOWN_RIGHT, [])
  await expect(controller).toBeVisible()
  await waitForPoll(page)
  await expect(controller.getByRole('img', { name: DOWN_FORWARD_DIRECTION_LABEL, exact: true }), 'the choice stays in a drill').toHaveCount(0)
  const shortcut = page.getByRole('button', { name: /^Start drill/ }).locator('kbd')
  await expect(shortcut).toHaveText('Enter')
  await setPad(GAMEPAD_AXES.NEUTRAL, [])
  await page.goto(INPUT_TRAINER_PATHS.drill)
  await expect(shortcut).toHaveText('Start')
  await setConnected(false)
  await expect(shortcut).toHaveText('Enter')
  await setConnected(true)
  await expect(shortcut).toHaveText('Start')
  await setPad(GAMEPAD_AXES.NEUTRAL, [STANDARD_GAMEPAD_BUTTON.START])
  await expect(page.getByRole('button', { name: DRILL_STOP_LABEL, exact: true }), 'Start starts the drill').toBeVisible()
  await setPad(GAMEPAD_AXES.NEUTRAL, [])
  await expect(page.getByText(DRILL_GO_LABEL, { exact: true })).toBeVisible()
  await setPad(GAMEPAD_AXES.DOWN, [STANDARD_GAMEPAD_BUTTON.BACK])
  const keys = page.getByRole('region', { name: DRILL_KEYS_LABEL })
  await expect(keys.getByRole('term')).toHaveText(['Game', 'Back', 'Stick ↓'])
  await expect(keys).toContainText('less exact')
})

test('keeps drill options in the link', async ({ page }) => {
  const minimumChargeTimeMessage = 'Set at least 0.8 seconds.'
  await page.goto(`${INPUT_TRAINER_PATHS.drill}?reps=10&timeout=3&side=p2&delay=2`)
  await page.getByRole('link', { name: CUSTOMIZE_DRILL }).click()
  await expect(page).toHaveURL(/\/qcf-p\/customize\?/)
  await expect(page.getByRole('button', { name: 'Player 2' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Reps', { exact: true })).toHaveValue('10')
  await expect(page.getByLabel(TIME_LIMIT, { exact: true })).toHaveValue('3')
  await page.getByLabel('Reps', { exact: true }).fill('3')
  await expect(page).toHaveURL(/reps=3/)
  await page.getByLabel(TIME_LIMIT, { exact: true }).fill('4')
  const scoreQuery = new RegExp(`minScore=${MIN_SCORE_VALUES.custom}`)
  const minimumScore = page.getByLabel(MIN_SCORE_LABEL, { exact: true })
  await expect(minimumScore).toHaveValue(MIN_SCORE_VALUES.default)
  await minimumScore.fill(MIN_SCORE_VALUES.custom)
  await expect(page).toHaveURL(scoreQuery)
  await page.getByRole('button', { name: `Reset ${MIN_SCORE_LABEL}` }).click()
  await expect(page).not.toHaveURL(/minScore/)
  await minimumScore.fill(MIN_SCORE_VALUES.custom)
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await expect(page).toHaveURL(scoreQuery)
  await expect(page.getByText(`Minimum score ${MIN_SCORE_VALUES.custom}`)).toBeVisible()
  await expect(page).toHaveURL(/\/qcf-p\?.*timeout=4/)
  await expect(page.getByText('1 / 3')).toBeVisible()
  await page.goto(`${INPUT_TRAINER_PATHS.exercises}/charge-down-k?timeout=0.5`)
  await expect(page.getByRole('heading', { name: 'Vertical charge' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText(minimumChargeTimeMessage)
  await page.getByRole('link', { name: CUSTOMIZE_DRILL }).click()
  await expect(page.getByRole('alert'), 'next to the option that causes it').toContainText(minimumChargeTimeMessage)
  await page.getByLabel(TIME_LIMIT, { exact: true }).fill('5')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: 'Player 2' }).click()
  await expect(page).toHaveURL(/side=p2/)
})

test('chooses which inputs of a drill count', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.alternativesDrill}/customize`)
  const inputs = page.getByRole('group', { name: INPUT_CHOICES_LABEL })
  const any = inputs.getByRole('button', { name: 'Any', exact: true })
  const written = inputs.getByRole('button', { name: '623', exact: true })
  await expect(any).toHaveAttribute('aria-pressed', 'true')
  await written.click()
  await inputs.getByRole('button', { name: '323', exact: true }).click()
  await expect(any).toHaveAttribute('aria-pressed', 'false')
  await expect(page).toHaveURL(/inputs=/)
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await expect(page.getByText('Only 623 or 323 counts.')).toBeVisible()
  await page.goBack()
  await written.click()
  await inputs.getByRole('button', { name: '323', exact: true }).click()
  await expect(any).toHaveAttribute('aria-pressed', 'true')
  await expect(page).not.toHaveURL(/inputs=/)
  await page.goto(`${INPUT_TRAINER_PATHS.stagedDrill}/customize`)
  await expect(page.getByLabel('Reps', { exact: true })).toBeVisible()
  await expect(inputs, 'a dash has only one form').toHaveCount(0)
})

test('colors each button in a slash-separated drill input', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.customize}?reps=1`)
  const choices = page.getByRole('group', { name: 'Buttons that count' })
  await choices.getByRole('button', { name: 'LP', exact: true }).click()
  await choices.getByRole('button', { name: 'HP', exact: true }).click()
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()

  const prompt = getStages(page).getByRole('img', { name: '236LP/HP', exact: true })
  await expect(prompt.locator('.compact-input-action, .compact-input-separator')).toHaveText(['LP', '/', 'HP'])
  await expect(prompt.getByText('LP', { exact: true })).toHaveCSS('background-color', 'rgb(147, 197, 253)')
  await expect(prompt.getByText('HP', { exact: true })).toHaveCSS('background-color', 'rgb(248, 113, 113)')

  await startDrill(page)
  await enterFireball(page)
  const result = page.getByLabel('Result of each part').getByRole('img', { name: '236LP/HP', exact: true })
  await expect(result.getByText('LP', { exact: true })).toHaveCSS('background-color', 'rgb(147, 197, 253)')
  await expect(result.getByText('HP', { exact: true })).toHaveCSS('background-color', 'rgb(248, 113, 113)')
})

test('keeps the linked scheme and uses the selected side in prompts and headers', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.settings)
  await page.getByRole('button', { name: 'Arrows', exact: true }).click()
  await page.goto(`${INPUT_TRAINER_PATHS.exercises}?scheme=classic`)
  await page.getByRole('link', { name: /^Quarter circle forward \+ kick/ }).click()
  await expect(page).toHaveURL(/scheme=classic/)
  await page.getByRole('link', { name: ALL_EXERCISES_LABEL }).click()
  await expect(page).toHaveURL(/scheme=classic/)
  await page.goto(`${INPUT_TRAINER_PATHS.customize}?side=p2`)
  await expect(page.locator('.trainer-title .message')).toContainText('↓↙← + P')
  await page.getByRole('group', { name: INPUT_CHOICES_LABEL }).getByRole('button', { name: '↓↙←', exact: true }).click()
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await expect(page.locator('.trainer-title .message')).toContainText('Only ↓↙← counts')
  await expect(getStages(page).getByRole('img', { name: '↓↙← + P', exact: true })).toContainText('P')
})

test('falls back to valid trainer settings when stored values are malformed', async ({ page }) => {
  await page.addInitScript((storageKey) => localStorage.setItem(storageKey, JSON.stringify({
    state: {
      settings: { sf6: { side: 'old-side', notationProfile: 'retired', controllerLayout: true } },
      bindings: { 'sf6-classic': { keyboard: null } },
    },
    version: 0,
  })), TRAINER_SETTINGS_STORAGE_KEY)
  await page.goto(INPUT_TRAINER_PATHS.settings)
  await expect(page.getByRole('button', { name: 'Numpad', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Player 1', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('group', { name: KEYBOARD_BINDINGS_LABEL }).getByRole('button', { name: 'LP T', exact: true })).toBeVisible()
})

test('offers the drills of a character', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.exercises)
  const character = page.getByRole('combobox', { name: 'Character' })
  const options = page.getByRole('option')
  const exercises = page.getByRole('navigation', { name: 'Exercises' })
  await expect(character).toHaveValue('General motions')
  await character.click()
  await expect(options).toHaveText(['General motions', 'Guile', 'Ryu'])
  await character.fill('zzz')
  await expect(page.getByText('No match')).toBeVisible()
  await character.press('Escape')
  await expect(character, 'leaves the choice as it was').toHaveValue('General motions')
  await character.fill('gui')
  await expect(options).toHaveText(['Guile'])
  await character.press('Enter')
  await expect(character).toHaveValue('Guile')
  await expect(exercises.getByRole('link', { name: /^Sonic Boom/ })).toBeVisible()
  await character.press('ArrowDown')
  await character.press('ArrowDown')
  await character.press('Enter')
  await expect(character).toHaveValue('Ryu')
  await expect(exercises.getByRole('link')).toHaveCount(12)
  await exercises.getByRole('link', { name: /^Shoryuken/ }).click()
  await expect(page.getByRole('heading', { name: 'Ryu: Shoryuken' })).toBeVisible()
  await page.getByRole('link', { name: CUSTOMIZE_DRILL }).click()
  await page.getByRole('group', { name: 'Buttons that count' }).getByRole('button', { name: 'LP', exact: true }).click()
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await expect(page.getByText('Only LP counts.')).toBeVisible()
  await expect(getStages(page).getByRole('img', { name: '623LP', exact: true })).toBeVisible()
  await page.getByRole('link', { name: ALL_EXERCISES_LABEL }).click()
  await expect(character, 'the choice is kept').toHaveValue('Ryu')
  await character.click()
  await options.filter({ hasText: 'General motions' }).click()
  await exercises.getByRole('link', { name: /^Horizontal charge/ }).click()
  await expect(page.getByRole('heading', { name: 'Horizontal charge' })).toBeVisible()
})

test('chooses the character of a drill on the customize page', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.stagedDrill}/customize?reps=3`)
  const character = page.getByRole('combobox', { name: 'Character' })
  const reps = page.getByLabel('Reps', { exact: true })
  await expect(character).toHaveValue('Any')
  await character.click()
  await expect(page.getByRole('option')).toHaveText(['Any', 'Guile', 'Ryu'])
  await character.fill('ryu')
  await character.press('Enter')
  await expect(page.getByText('Ryu: Forward dash, 66')).toBeVisible()
  await expect(character).toBeFocused()
  await expect(character).toHaveValue('Ryu')
  await expect(reps, 'the other options are kept').toHaveValue('3')
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await expect(page.getByRole('heading', { name: 'Ryu: Forward dash' })).toBeVisible()
  await page.getByRole('link', { name: CUSTOMIZE_DRILL }).click()
  await character.fill('any')
  await character.press('Enter')
  await expect(page.getByText('Forward dash, 66', { exact: true })).toBeVisible()
  await expect(character).toHaveValue('Any')
  await page.goto(`${INPUT_TRAINER_PATHS.exercises}/rotation-p/customize`)
  await expect(reps).toBeVisible()
  await expect(character, 'no character has a drill with this input yet').toHaveCount(0)
  await expect(page.getByRole('group', { name: INPUT_CHOICES_LABEL })).toBeVisible()
  await page.goto(`${INPUT_TRAINER_PATHS.exercises}/long-rotation-p/customize`)
  await expect(page.getByText('Long full circle, 4268P', { exact: true })).toBeVisible()
  await expect(page.getByRole('group', { name: INPUT_CHOICES_LABEL }), 'the drill counts one input').toHaveCount(0)
})

test('applies the settings of a game to its drills', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.settings)
  await page.getByRole('button', { name: 'Arrows' }).click()
  await page.getByRole('button', { name: 'Player 2' }).click()
  await page.getByLabel(INPUT_DELAY_LABEL, { exact: true }).fill('0')
  const historyRows = page.getByLabel(HISTORY_ROWS_LABEL, { exact: true })
  await historyRows.fill(HISTORY_ROWS_VALUES.custom)
  await page.getByRole('link', { name: ALL_EXERCISES_LABEL }).click()
  await page.getByRole('link', { name: /^quarter circle forward ↓↙← \+ P/i }).click()
  await expect(getStages(page).getByRole('img', { name: '↓↙← + P', exact: true }), 'arrows show the screen of Player 2').toHaveText('↓↙←P')
  await startDrill(page)
  await page.keyboard.press(LIGHT_PUNCH_KEY, { delay: DRILL_KEY_HOLD_MS })
  await expect(page.getByRole('region', { name: DRILL_HISTORY_LABEL }).locator('ol')).toHaveCSS(HISTORY_ROWS_PROPERTY, HISTORY_ROWS_VALUES.custom)
  await page.getByRole('link', { name: CUSTOMIZE_DRILL }).click()
  await expect(page.getByRole('button', { name: 'Player 2' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel(INPUT_DELAY_LABEL, { exact: true })).toHaveValue('0')
  await page.goto(INPUT_TRAINER_PATHS.settings)
  await expect(historyRows).toHaveValue(HISTORY_ROWS_VALUES.custom)
  await page.getByRole('button', { name: 'Restore drill defaults' }).click()
  await expect(historyRows).toHaveValue(HISTORY_ROWS_VALUES.default)
})

test('draws whole motions as icons', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.settings)
  await page.getByRole('button', { name: 'Motion icons' }).click()
  await page.getByRole('link', { name: ALL_EXERCISES_LABEL }).click()
  const getIcons = (name: RegExp) => page.getByRole('link', { name }).locator('.motion-icon')
  await expect(getIcons(/^double quarter circle ↓/i)).toHaveCount(2)
  await expect(getIcons(/^forward dash/i)).toHaveAttribute('data-shape', 'double-forward')
  await page.getByRole('link', { name: /^quarter circle forward ↓↘→ \+ P/i }).click()
  const icon = getStages(page).locator('.motion-icon')
  await expect(icon).toHaveAttribute('data-shape', 'quarter-circle')
  await expect(icon).toHaveAttribute('data-points-left', 'false')
  await page.goto(`${INPUT_TRAINER_PATHS.drill}?side=p2`)
  await expect(icon).toHaveAttribute('data-points-left', 'true')
})

test('mirrors Player 2 prompts even with an old facing-right preference', async ({ page }) => {
  await page.addInitScript((storageKey) => localStorage.setItem(storageKey, JSON.stringify({
    state: { settings: { sf6: { side: 'p2', notationProfile: 'motions', playerTwoPrompts: 'facing-right' } } },
    version: 0,
  })), TRAINER_SETTINGS_STORAGE_KEY)
  await page.goto(INPUT_TRAINER_PATHS.settings)
  await expect(page.getByRole('button', { name: 'Motion icons' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Always face right' })).toHaveCount(0)
  await page.getByRole('link', { name: ALL_EXERCISES_LABEL }).click()
  await page.getByRole('link', { name: /^quarter circle forward ↓↙← \+ P/i }).click()
  await expect(getStages(page).getByRole('img', { name: '↓↙← + P', exact: true }).locator('.motion-icon')).toHaveAttribute('data-points-left', 'true')
})

test('hides and shows the drill views', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.drill)
  const history = page.getByRole('region', { name: DRILL_HISTORY_LABEL })
  const inspector = page.getByRole('region', { name: ATTEMPT_INSPECTOR_LABEL })
  await expect(history).toBeVisible()
  await expect(inspector).toContainText('Each attempt appears here with its frames and timing.')
  await page.getByRole('link', { name: CUSTOMIZE_DRILL }).click()
  await page.getByRole('button', { name: DRILL_HISTORY_LABEL }).click()
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await expect(page.getByRole('region', { name: LIVE_CONTROLLER_LABEL })).toBeVisible()
  await expect(inspector).toBeVisible()
  await expect(history).toBeHidden()
  await page.reload()
  await expect(page.getByRole('region', { name: LIVE_CONTROLLER_LABEL })).toBeVisible()
  await expect(inspector).toBeVisible()
  await expect(history).toBeHidden()
  await page.getByRole('link', { name: CUSTOMIZE_DRILL }).click()
  await page.getByRole('button', { name: DRILL_HISTORY_LABEL }).click()
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await expect(history).toBeVisible()
})

test('draws a trail through the gate and removes it', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.settings)
  await page.getByRole('button', { name: 'Gated stick', exact: true }).click()
  const trails = page.getByRole('region', { name: LIVE_CONTROLLER_LABEL }).locator('.live-gate-trail')
  await expect(trails).toHaveCount(0)
  await page.keyboard.down('s')
  await expect(trails).toHaveCount(1)
  await page.keyboard.up('s')
  await expect(trails).toHaveCount(2)
  await expect(trails).toHaveCount(0)
})

test('sets the times of a drill and resets them', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.customize)
  const timeLimit = page.getByLabel(TIME_LIMIT, { exact: true })
  const resetTimeLimit = page.getByRole('button', { name: `Reset ${TIME_LIMIT}` })
  await expect(timeLimit).toHaveValue('5')
  await expect(resetTimeLimit).toBeHidden()
  await timeLimit.fill('8')
  await resetTimeLimit.click()
  await expect(timeLimit).toHaveValue('5')
  await expect(page).not.toHaveURL(/timeout=/)
  await timeLimit.fill('0.5')
  await page.getByLabel(DRILL_PAUSE_LABELS.fixed, { exact: true }).fill('0.8')
  await page.getByLabel('Reps', { exact: true }).fill('2')
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await expect(page.getByRole('button', { name: `${DRILL_START_LABEL} Enter` })).toBeVisible()
  await page.keyboard.press(ENTER_KEY)
  await expect(page.getByRole('region', { name: DRILL_SUMMARY_LABEL })).toContainText('0 of 2', { timeout: TWO_ATTEMPT_TIMEOUT_MS })
})

test('configures a random pause range, validates bounds, and carries it in exact drill links', async ({ page, context }) => {
  const initialRange = { pause: '1', pauseMax: '4' }
  const defaultFixedPause = '2'
  const customFixedPause = '3'
  const equalBoundsPause = '5'
  const sharedRange = { pause: '0.5', pauseMax: '0.7' }
  const reps = 2
  const expectPauseSearch = (pause: string | null, pauseMax: string | null = null) => expect(page).toHaveURL(({ searchParams }) => (
    searchParams.get('pause') === pause && searchParams.get('pauseMax') === pauseMax
  ))

  await page.goto(INPUT_TRAINER_PATHS.customize)
  const pauseGroup = page.getByRole('group', { name: DRILL_PAUSE_LABELS.mode })
  const fixedMode = pauseGroup.getByRole('button', { name: 'Fixed', exact: true })
  const randomMode = pauseGroup.getByRole('button', { name: 'Random', exact: true })
  await expect(fixedMode).toHaveAttribute('aria-pressed', 'true')
  await randomMode.click()

  const minPause = page.getByLabel(DRILL_PAUSE_LABELS.min, { exact: true })
  const maxPause = page.getByLabel(DRILL_PAUSE_LABELS.max, { exact: true })
  await expect(minPause).toHaveValue(initialRange.pause)
  await expect(maxPause).toHaveValue(initialRange.pauseMax)
  await expectPauseSearch(initialRange.pause, initialRange.pauseMax)

  const fixedPause = page.getByLabel(DRILL_PAUSE_LABELS.fixed, { exact: true })
  await fixedMode.click()
  await expect(fixedPause).toHaveValue(defaultFixedPause)
  await expectPauseSearch(null)
  await fixedPause.fill(customFixedPause)
  await randomMode.click()
  await expectPauseSearch(customFixedPause, initialRange.pauseMax)
  await fixedMode.click()
  await expect(fixedPause).toHaveValue(customFixedPause)
  await randomMode.click()
  await minPause.fill(initialRange.pause)
  await expectPauseSearch(initialRange.pause, initialRange.pauseMax)

  await minPause.fill(equalBoundsPause)
  await expect(page.getByRole('alert')).toHaveText(`Minimum pause must be at most the maximum pause. The drill and its link still use ${initialRange.pause}–${initialRange.pauseMax} seconds.`)
  await expectPauseSearch(initialRange.pause, initialRange.pauseMax)

  await maxPause.fill(equalBoundsPause)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expectPauseSearch(equalBoundsPause)
  await fixedMode.click()
  await expect(fixedPause, 'equal bounds are already a fixed pause').toHaveValue(equalBoundsPause)
  await expectPauseSearch(equalBoundsPause)
  await randomMode.click()

  await minPause.fill(sharedRange.pause)
  await maxPause.fill(sharedRange.pauseMax)
  await expectPauseSearch(sharedRange.pause, sharedRange.pauseMax)

  await context.grantPermissions(CLIPBOARD_PERMISSIONS)
  await page.getByRole('button', { name: COPY_DRILL_LINK_LABEL }).click()
  await expect(page.getByRole('status')).toHaveText(COPIED_STATUS)
  const shareUrl = new URL(await readClipboard(page))
  expect(Object.fromEntries(shareUrl.searchParams)).toMatchObject(sharedRange)

  await page.getByRole('button', { name: `Reset ${DRILL_PAUSE_LABELS.mode}` }).click()
  await expect(fixedMode).toHaveAttribute('aria-pressed', 'true')
  await expect(fixedPause).toHaveValue(defaultFixedPause)
  await expect(fixedPause).toBeFocused()
  await expectPauseSearch(null)

  shareUrl.searchParams.set('reps', String(reps))
  await page.goto(shareUrl.href)
  await startDrill(page)
  await page.keyboard.press(LIGHT_PUNCH_KEY, { delay: DRILL_KEY_HOLD_MS })
  await expect(page.getByRole('button', { name: 'Attempt 1: failed' })).toBeVisible()
  await expect(page.getByText(DRILL_GO_LABEL, { exact: true })).toBeVisible({ timeout: TWO_ATTEMPT_TIMEOUT_MS })
  await page.keyboard.press(LIGHT_PUNCH_KEY, { delay: DRILL_KEY_HOLD_MS })
  await expect(page.getByRole('region', { name: DRILL_SUMMARY_LABEL })).toContainText(`0 of ${reps}`)
})

test('keeps completed attempts after stopping a drill early', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.drill}?reps=5`)
  await startDrill(page)
  await enterFireball(page)
  await expect(page.getByRole('button', { name: DRILL_FIRST_SUCCESS_LABEL })).toBeVisible()
  await expect(page.getByText(DRILL_GO_LABEL, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: DRILL_STOP_LABEL, exact: true }).click()
  await expect(page.getByRole('status').getByText(DRILL_STOPPED_LABEL)).toBeVisible()
  await expect(page.getByRole('region', { name: DRILL_SUMMARY_LABEL })).toContainText('1 of 1')
  await expect(page.getByRole('button', { name: DRILL_FIRST_SUCCESS_LABEL })).toBeVisible()
  await expect(page.getByRole('region', { name: DRILL_STATUS_LABEL })).toContainText('1 of 1 successful')
  await expect(page.getByRole('status')).toContainText(DRILL_PASS_GRADE)
})

test('announces a drill stopped before the first attempt without the start hint', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.drill)
  await startDrill(page)
  await page.getByRole('button', { name: DRILL_STOP_LABEL, exact: true }).click()
  await expect(page.getByRole('status')).toHaveText(`${DRILL_STOPPED_LABEL} · 0 of 0 successful`)
  await expect(page.getByRole('region', { name: DRILL_STATUS_LABEL })).not.toContainText('Start the drill')
})

test('measures a button that is let go after the drill was stopped', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.drill}?reps=5`)
  await startDrill(page)
  await page.keyboard.down('t')
  await expect(page.getByRole('button', { name: 'Attempt 1: failed' })).toBeVisible()
  await page.getByRole('button', { name: DRILL_STOP_LABEL, exact: true }).click()
  await expect(page.getByRole('status').getByText(DRILL_STOPPED_LABEL)).toBeVisible()
  await page.keyboard.up('t')
  const summary = page.getByRole('region', { name: DRILL_SUMMARY_LABEL })
  await summary.getByRole('button', { name: DRILL_STATS_LABEL }).click()
  await expect(summary.getByRole('row', { name: /^LP T 1 \d+ ms/ })).toBeVisible()
  await expect(page.getByRole('status').getByText(DRILL_STOPPED_LABEL)).toBeVisible()
})

test('follows new attempts again after selecting the newest one', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.drill}?reps=4&pause=1`)
  await startDrill(page)
  const inspector = page.getByRole('region', { name: ATTEMPT_INSPECTOR_LABEL })
  const history = page.getByRole('region', { name: DRILL_HISTORY_LABEL })
  const go = page.getByText(DRILL_GO_LABEL, { exact: true })
  const attempt = (number: number) => inspector.getByRole('button', { name: `Attempt ${number}: failed` })
  const miss = () => page.keyboard.press('t', { delay: DRILL_KEY_HOLD_MS })

  await miss()
  await expect(attempt(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(history).toContainText(HISTORY_ATTEMPT_LABELS.first)
  await expect(go).toBeVisible()
  await miss()
  await expect(attempt(2)).toHaveAttribute('aria-pressed', 'true')
  await expect(history).toContainText(HISTORY_ATTEMPT_LABELS.second)
  await attempt(1).click()
  await expect(history).toContainText(HISTORY_ATTEMPT_LABELS.first)
  await expect(go).toBeVisible()
  await miss()
  await expect(attempt(3)).toBeVisible()
  await expect(attempt(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(history, 'pinned attempt keeps its input history').toContainText(HISTORY_ATTEMPT_LABELS.first)
  await attempt(3).click()
  await expect(history).toContainText('Attempt 3')
  await expect(go).toBeVisible()
  await miss()
  await expect(attempt(4)).toHaveAttribute('aria-pressed', 'true')
  await expect(history).toContainText('Attempt 4')
})

test('returns from trainer settings to the same configured drill', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.drill}?reps=7&side=p2&scheme=classic&delay=5`)
  await page.getByRole('link', { name: 'Trainer settings' }).click()
  await expect(page.getByLabel('Gamepad labels')).toBeHidden()
  await page.getByRole('button', { name: 'Arrows' }).click()
  await page.reload()
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await expect(page.getByText('Classic · Player 2 · 5F input delay')).toBeVisible()
  await expect(page.getByText('1 / 7')).toBeVisible()
  await expect(getStages(page).getByRole('img', { name: '↓↙← + P', exact: true })).toBeVisible()
})

test('returns from trainer settings to the options of the drill', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.customize}?reps=7&side=p2&delay=5`)
  await page.getByRole('link', { name: 'Trainer settings' }).click()
  await page.getByRole('button', { name: 'Player 1', exact: true }).click()
  await page.getByRole('spinbutton', { name: INPUT_DELAY_LABEL }).fill('4')
  await page.getByRole('link', { name: 'Back to drill options' }).click()
  await expect(page.getByRole('spinbutton', { name: 'Reps' })).toHaveValue('7')
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await expect(page.getByText('Player 1 · 4F input delay'), 'the changed settings replace those of the link').toBeVisible()
})

test('ignores a drill to return to that does not exist', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.settings}?returnDrill=settings`)
  await page.getByRole('link', { name: ALL_EXERCISES_LABEL }).click()
  await expect(page.getByRole('heading', { name: 'Choose an exercise' })).toBeVisible()
})

test('keeps the caret while a number is typed', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.customize}?reps=5`)
  const reps = page.getByRole('spinbutton', { name: 'Reps' })
  await reps.focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type('12')
  await expect(reps).toHaveValue('125')
  await page.getByRole('button', { name: 'Reset Reps' }).click()
  await expect(reps).toBeFocused()
})

test('shows the link when it cannot be copied', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.customize)
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('blocked')) } }))
  await page.getByRole('button', { name: COPY_DRILL_LINK_LABEL }).click()
  await expect(page.getByRole('status')).toHaveText('Select the link to copy it.')
  const link = page.getByRole('textbox', { name: 'Shareable drill link' })
  await expect(link).toHaveValue(new RegExp(INPUT_TRAINER_PATHS.drill))
  await link.focus()
  expect(await page.evaluate(() => String((globalThis as unknown as { getSelection: () => unknown }).getSelection())), 'ready to copy').toBe(await link.inputValue())
})

test('copies the configured drill as a shareable link', async ({ page, context }) => {
  await context.grantPermissions(CLIPBOARD_PERMISSIONS)
  await page.goto(`${INPUT_TRAINER_PATHS.customize}?reps=7&side=p2`)
  await page.getByRole('button', { name: COPY_DRILL_LINK_LABEL }).click()
  await expect(page.getByRole('status')).toHaveText(COPIED_STATUS)
  await expect(page.getByRole('status')).toBeEmpty()
  const shareUrl = new URL(await readClipboard(page))
  expect(shareUrl.pathname).toBe(INPUT_TRAINER_PATHS.drill)
  expect(Object.fromEntries(shareUrl.searchParams)).toMatchObject({
    reps: '7', side: 'p2', scheme: 'classic', delay: '2', timeout: '5',
  })
})

test('draws full press lengths after the move and stops a held button at the 1-second limit', async ({ page }) => {
  await page.goto(SINGLE_ATTEMPT_TIMELINE_PATH)
  await startDrill(page)
  await page.keyboard.down(LIGHT_PUNCH_KEY)
  const keys = page.getByRole('region', { name: DRILL_KEYS_LABEL })
  await expect(keys.locator(RAW_INPUT_SELECTORS.cappedBar)).toHaveText(CAPPED_PRESS_LABEL)
  await expect(keys.locator(RAW_INPUT_SELECTORS.extendedBar).locator(RAW_INPUT_SELECTORS.afterMove)).toHaveCount(1)
  await expect(keys).toContainText('The striped part of a bar came after the move and did not affect the result.')
  await expect(keys).toContainText('A press held for more than 1 second after the move stops recording there and stays out of the averages.')
  await expect(page.getByRole('region', { name: DRILL_HISTORY_LABEL }).getByRole('listitem').first(), 'the last input counts to the same limit').toContainText('61F')
  await page.keyboard.up(LIGHT_PUNCH_KEY)

  const summary = page.getByRole('region', { name: DRILL_SUMMARY_LABEL })
  await expect(summary.getByRole('button', { name: DRILL_STATS_LABEL })).toHaveCount(0)
})

test('shows a release after the drill while another key is still held', async ({ page }) => {
  await page.goto(SINGLE_ATTEMPT_TIMELINE_PATH)
  await startDrill(page)
  await page.keyboard.down(DOWN_KEY)
  await page.keyboard.down(LIGHT_PUNCH_KEY)
  const keys = page.getByRole('region', { name: DRILL_KEYS_LABEL })
  await expect(keys).toBeVisible()
  await page.keyboard.up(DOWN_KEY)
  const measuredWhileRecording = keys.locator('dl').filter({
    has: page.locator(RAW_INPUT_SELECTORS.duration, { hasText: PRESS_DURATION_PATTERN }),
    hasNot: page.locator(RAW_INPUT_SELECTORS.cappedBar),
  })
  await expect(measuredWhileRecording).toBeVisible()
  await page.keyboard.up(LIGHT_PUNCH_KEY)
})

test('scrolls the timeline to the end of the move until the player scrolls it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${INPUT_TRAINER_PATHS.drill}?reps=2&pause=0.5&delay=1&timeout=2.5`)
  await startDrill(page)
  await page.waitForTimeout(TIMELINE_OVERFLOW_WAIT_MS)
  await page.keyboard.down(LIGHT_PUNCH_KEY)
  const keys = page.getByRole('region', { name: DRILL_KEYS_LABEL })
  const timeline = keys.getByRole('region', { name: TIMELINE_SCROLL_LABEL })
  const limitedBar = keys.locator(RAW_INPUT_SELECTORS.cappedBar)
  const getScrollLeft = () => timeline.evaluate((element) => (element as unknown as { scrollLeft: number }).scrollLeft)
  await expect(limitedBar).toBeVisible()
  const timelineBounds = (await timeline.boundingBox())!
  const afterBounds = (await limitedBar.locator(RAW_INPUT_SELECTORS.afterMove).boundingBox())!
  const shownAfterWidth = timelineBounds.x + timelineBounds.width - afterBounds.x
  expect(shownAfterWidth, 'the longer recording is scrolled into view').toBeGreaterThan(timelineBounds.width * MIN_VISIBLE_POST_MOVE_SHARE)
  await page.keyboard.up(LIGHT_PUNCH_KEY)

  await expect(page.getByRole('region', { name: DRILL_SUMMARY_LABEL })).toBeVisible()
  const inspector = page.getByRole('region', { name: ATTEMPT_INSPECTOR_LABEL })
  const [firstAttempt, secondAttempt] = [1, 2].map((number) => inspector.getByRole('button', { name: new RegExp(`Attempt ${number}\\b`) }))
  await firstAttempt!.click()
  const autoScrollLeft = await getScrollLeft()
  expect(autoScrollLeft).toBeGreaterThan(0)
  await timeline.evaluate((element) => { (element as unknown as { scrollLeft: number }).scrollLeft = 0 })
  await keys.getByRole('checkbox').click()
  await expect(keys).toContainText('Each bar is moved')
  expect(await getScrollLeft(), 'a manual position is kept').toBe(0)

  await secondAttempt!.click()
  await firstAttempt!.click()
  expect(await getScrollLeft(), 'opening an attempt scrolls again').toBeCloseTo(autoScrollLeft, 0)
})

test('retries on the same or opposite side after completion and stop without changing saved side', async ({ page }) => {
  await page.goto(INPUT_TRAINER_PATHS.settings)
  await page.getByRole('button', { name: 'Arrows', exact: true }).click()
  await page.goto(`${TWO_ATTEMPT_DRILL_PATH}&delay=0&inputs=236`)
  const header = page.locator('.trainer-title .message')
  const statusRegion = page.getByRole('region', { name: DRILL_STATUS_LABEL })
  const summary = page.getByRole('region', { name: DRILL_SUMMARY_LABEL })
  const inspector = page.getByRole('region', { name: ATTEMPT_INSPECTOR_LABEL })
  const retrySame = statusRegion.getByRole('button', { name: DRILL_RETRY_LABELS.withEnter })
  const retryAsP2 = statusRegion.getByRole('button', { name: DRILL_RETRY_LABELS.asPlayerTwo, exact: true })
  const retryAsP1 = statusRegion.getByRole('button', { name: DRILL_RETRY_LABELS.asPlayerOne, exact: true })
  const stop = statusRegion.getByRole('button', { name: DRILL_STOP_LABEL, exact: true })
  const firstSuccessfulAttempt = inspector.getByRole('button', { name: DRILL_FIRST_SUCCESS_LABEL })
  const go = page.getByText(DRILL_GO_LABEL, { exact: true })
  const waitForGo = statusRegion.getByText(WAIT_FOR_GO_LABEL, { exact: true })
  const completed = page.getByRole('status').getByText(DRILL_COMPLETE_LABEL)
  const playerOneStage = getStages(page).getByRole('img', { name: `${FIREBALL_ARROWS.playerOne} + P`, exact: true })
  const playerTwoStage = getStages(page).getByRole('img', { name: `${FIREBALL_ARROWS.playerTwo} + P`, exact: true })
  const firstOfTwoAttempts = '1 / 2'

  await expect(statusRegion).toContainText(PLAYER_LABELS.playerOne)
  await expect(playerOneStage).toBeVisible()
  await expect(header).toContainText(`Only ${FIREBALL_ARROWS.playerOne} counts`)
  await startDrill(page)
  await enterFireball(page)
  await expect(waitForGo).toBeVisible()
  await expect(go).toBeVisible()
  await enterFireball(page)
  await expect(completed).toBeVisible()
  await expect(summary).toContainText(PLAYER_LABELS.playerOne)
  await expect(summary).toContainText('2 of 2')
  await expect(retrySame).toBeVisible()
  await expect(retryAsP2).toBeVisible()

  await retryAsP2.click()
  await expect(waitForGo).toBeVisible()
  await expect(statusRegion, 'mirrors immediately before the first Go').toContainText(PLAYER_LABELS.playerTwo)
  await expect(header, 'the instructions follow the side of the run').toContainText(`Only ${FIREBALL_ARROWS.playerTwo} counts`)
  await expect(statusRegion).toContainText('0F input delay')
  await expect(statusRegion).toContainText(firstOfTwoAttempts)
  await expect(playerTwoStage).toBeVisible()
  await expect(go).toBeVisible()
  await enterFireball(page, LIGHT_PUNCH_KEY, FIREBALL_FORWARD_KEYS.left)
  await expect(waitForGo).toBeVisible()
  await expect(go).toBeVisible()
  await page.keyboard.press(LIGHT_PUNCH_KEY, { delay: DRILL_KEY_HOLD_MS })
  await expect(completed).toBeVisible()
  await expect(summary).toContainText(PLAYER_LABELS.playerTwo)
  await expect(summary).toContainText('1 of 2')
  await expect(retryAsP1).toBeVisible()

  await firstSuccessfulAttempt.click()
  await expect(inspector.getByLabel('What you entered')).toContainText(`${FIREBALL_ARROWS.playerTwo}LP`)
  await summary.getByRole('heading').click()

  await page.keyboard.press(ENTER_KEY)
  await expect(go).toBeVisible()
  await expect(statusRegion, 'Start shortcut retries on the current side').toContainText(PLAYER_LABELS.playerTwo)
  await enterFireball(page, LIGHT_PUNCH_KEY, FIREBALL_FORWARD_KEYS.left)
  await expect(firstSuccessfulAttempt).toBeVisible()
  await stop.click()
  await expect(page.getByRole('status').getByText(DRILL_STOPPED_LABEL)).toBeVisible()
  await expect(statusRegion).toContainText(firstOfTwoAttempts)
  await expect(summary).toContainText(`${PLAYER_LABELS.playerTwo} · Stopped`)
  await expect(summary).toContainText('1 of 1')
  await expect(retrySame).toBeVisible()
  await expect(retryAsP1).toBeVisible()

  await retryAsP1.focus()
  await page.keyboard.press(ENTER_KEY)
  await expect(waitForGo).toBeVisible()
  await expect(statusRegion, 'activating a focused retry action follows its label').toContainText(PLAYER_LABELS.playerOne)
  await expect(header).toContainText(`Only ${FIREBALL_ARROWS.playerOne} counts`)
  await expect(playerOneStage).toBeVisible()
  await stop.click()

  await page.goto(INPUT_TRAINER_PATHS.settings)
  await expect(page.getByRole('button', { name: PLAYER_LABELS.playerOne, exact: true }), 'saved side preference is unchanged').toHaveAttribute('aria-pressed', 'true')
})

test('diagnoses recurring misses, marks evidence on the Game row, and opens a hidden inspector from the summary', async ({ page }) => {
  await page.goto(`${INPUT_TRAINER_PATHS.drill}?reps=3&${TIMELINE_DRILL_OPTIONS}`)
  await startDrill(page)
  const statusRegion = page.getByRole('region', { name: DRILL_STATUS_LABEL })
  const go = page.getByText(DRILL_GO_LABEL, { exact: true })
  const summary = page.getByRole('region', { name: DRILL_SUMMARY_LABEL })
  const inspector = page.getByRole('region', { name: ATTEMPT_INSPECTOR_LABEL })

  await enterFireball(page)
  await expect(statusRegion).toContainText('2 / 3')
  await expect(go).toBeVisible()
  await page.keyboard.press(LIGHT_PUNCH_KEY, { delay: DRILL_KEY_HOLD_MS })
  await expect(statusRegion).toContainText('3 / 3')
  await expect(go).toBeVisible()
  await page.keyboard.press(LIGHT_PUNCH_KEY, { delay: DRILL_KEY_HOLD_MS })

  await expect(summary).toBeVisible()
  await expect(summary).toContainText('Unfinished motion caused 2 of 2 misses.')
  await expect(summary).toContainText(START_WITH_DOWN_CUE)
  const missingMotionScore = -60
  await expect(summary).toContainText(`Average without the move${missingMotionScore}`)
  await expect(summary).toContainText('Length uses successful reps only.')
  await expect(inspector.getByRole('button', { name: DRILL_FIRST_SUCCESS_LABEL })).toContainText(DRILL_PASS_GRADE)

  await summary.getByRole('button', { name: 'Inspect attempt 3' }).click()
  await expect(inspector.getByRole('button', { name: 'Attempt 3: failed' })).toHaveAttribute('aria-pressed', 'true')
  const keys = inspector.getByRole('region', { name: DRILL_KEYS_LABEL })
  await expect(inspector.getByText(`Score: ${missingMotionScore}`, { exact: true })).toBeVisible()
  await expect(keys.locator(RAW_INPUT_SELECTORS.marker)).toHaveAttribute('data-tone', 'failure')
  await expect(keys).toContainText('The highlighted frame on the Game row marks what drove this result.')

  await page.goto(`${INPUT_TRAINER_PATHS.customize}?reps=2&${TIMELINE_DRILL_OPTIONS}`)
  await page.getByRole('button', { name: ATTEMPT_INSPECTOR_LABEL }).click()
  await page.getByRole('link', { name: BACK_TO_DRILL }).click()
  await startDrill(page)
  await page.keyboard.press(LIGHT_PUNCH_KEY, { delay: DRILL_KEY_HOLD_MS })
  await expect(statusRegion).toContainText('2 / 2')
  await expect(go).toBeVisible()
  await page.keyboard.press(LIGHT_PUNCH_KEY, { delay: DRILL_KEY_HOLD_MS })

  await expect(summary).toBeVisible()
  await expect(inspector).toBeHidden()
  await summary.getByRole('button', { name: 'Inspect attempt 2' }).click()
  await expect(inspector).toBeVisible()
  await expect(inspector.getByRole('button', { name: SECOND_FAILED_ATTEMPT_LABEL })).toHaveAttribute('aria-pressed', 'true')
  await expect(inspector.getByRole('region', { name: DRILL_KEYS_LABEL }).locator(RAW_INPUT_SELECTORS.marker)).toBeVisible()
})

test('keeps counting a held button after the direction is let go', async ({ page }) => {
  await page.goto(SINGLE_ATTEMPT_TIMELINE_PATH)
  await startDrill(page)
  await page.keyboard.down(DOWN_KEY)
  await page.waitForTimeout(DRILL_KEY_HOLD_MS)
  await page.keyboard.down(FIREBALL_FORWARD_KEYS.right)
  await page.waitForTimeout(DRILL_KEY_HOLD_MS)
  await page.keyboard.up(DOWN_KEY)
  await page.keyboard.down(LIGHT_PUNCH_KEY)
  await page.waitForTimeout(DRILL_KEY_HOLD_MS)
  await page.keyboard.up(FIREBALL_FORWARD_KEYS.right)

  const keys = page.getByRole('region', { name: DRILL_KEYS_LABEL })
  await expect(keys.locator(RAW_INPUT_SELECTORS.cappedBar)).toHaveText(CAPPED_PRESS_LABEL)
  const latestInput = page.getByRole('region', { name: DRILL_HISTORY_LABEL }).getByRole('listitem').first()
  await expect(latestInput).toContainText(LIGHT_PUNCH_LABEL)
  const frames = Number.parseInt(await latestInput.innerText(), 10)
  expect(frames, 'the button was held for a second').toBeGreaterThan(MIN_HELD_BUTTON_FRAMES)
  await page.keyboard.up(LIGHT_PUNCH_KEY)
})

test('shows a button pressed again after a correct input', async ({ page }) => {
  await page.goto(SINGLE_ATTEMPT_TIMELINE_PATH)
  await startDrill(page)
  await enterFireball(page)
  await page.waitForTimeout(DRILL_KEY_HOLD_MS)
  await page.keyboard.press(LIGHT_PUNCH_KEY, { delay: DRILL_KEY_HOLD_MS })

  const expectedPresses = 2
  const punches = page.getByRole('region', { name: DRILL_HISTORY_LABEL }).getByRole('listitem').filter({ hasText: LIGHT_PUNCH_LABEL })
  await expect.poll(async () => punches.count()).toBeGreaterThanOrEqual(expectedPresses)
  const inspector = page.getByRole('region', { name: ATTEMPT_INSPECTOR_LABEL })
  await expect(inspector.getByRole('button', { name: DRILL_FIRST_SUCCESS_LABEL })).toBeVisible()
  await expect(inspector.locator(RAW_INPUT_SELECTORS.extendedBar).last()).toBeVisible()
  await expect(inspector.getByRole('region', { name: DRILL_KEYS_LABEL }).locator(RAW_INPUT_SELECTORS.read).filter({ hasText: LIGHT_PUNCH_LABEL })).toHaveCount(expectedPresses)
})

test('brings the marked input into view from the summary on a narrow screen', async ({ page }) => {
  await page.setViewportSize(NARROW_TIMELINE_VIEWPORT)
  await page.goto(`${SINGLE_ATTEMPT_TIMELINE_PATH}&timeout=${NARROW_TIMELINE_TIMEOUT_SECONDS}`)
  await startDrill(page)
  await page.keyboard.down(DOWN_KEY)
  await page.waitForTimeout(DRILL_KEY_HOLD_MS)
  await page.keyboard.down(FIREBALL_FORWARD_KEYS.right)
  await page.waitForTimeout(DRILL_KEY_HOLD_MS)
  await page.keyboard.up(DOWN_KEY)
  await page.keyboard.up(FIREBALL_FORWARD_KEYS.right)

  await page.getByRole('region', { name: DRILL_SUMMARY_LABEL }).getByRole('button', { name: 'Inspect attempt 1' }).click()
  const inspector = page.getByRole('region', { name: ATTEMPT_INSPECTOR_LABEL })
  await expect(inspector.getByRole('button', { name: 'Attempt 1: failed' })).toBeInViewport()
  await expect(inspector.locator('.drill-feedback')).toBeInViewport()

  const timeline = inspector.getByRole('region', { name: TIMELINE_SCROLL_LABEL })
  const marker = timeline.locator(RAW_INPUT_SELECTORS.marker)
  const label = timeline.locator('dt').first()
  const getBounds = async (locator: typeof marker) => (await locator.boundingBox())!
  const [markerBounds, labelBounds, timelineBounds] = await Promise.all([marker, label, timeline].map((locator) => getBounds(locator)))
  expect(markerBounds!.x, 'right of the sticky label').toBeGreaterThanOrEqual(labelBounds!.x + labelBounds!.width - POSITION_TOLERANCE_PX)
  expect(markerBounds!.x + markerBounds!.width).toBeLessThanOrEqual(timelineBounds!.x + timelineBounds!.width)

  await timeline.getByTitle('down-forward', { exact: false }).first().hover({ trial: true })
  const read = timeline.locator(RAW_INPUT_SELECTORS.read).first()
  const [readBounds, labelNow] = await Promise.all([getBounds(read), getBounds(label)])
  await timeline.evaluate((element, distance) => { (element as unknown as { scrollLeft: number }).scrollLeft += distance }, readBounds.x - labelNow.x)
  // Hover would scroll the covered input into view.
  const topElement = await read.locator('[role="img"]').evaluate((symbol) => {
    type Box = { left: number; top: number; width: number; height: number }
    const { getBoundingClientRect, ownerDocument } = symbol as unknown as { getBoundingClientRect: () => Box; ownerDocument: { elementFromPoint: (x: number, y: number) => { tagName: string } | null } }
    const { left, top, width, height } = getBoundingClientRect.call(symbol)
    return ownerDocument.elementFromPoint(left + width / 2, top + height / 2)?.tagName
  })
  expect(topElement, 'the sticky label covers the inputs that scroll under it').toBe('DT')
})
