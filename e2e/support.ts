import { expect, type Page } from 'playwright/test'
import { LOCALE } from '../src/lib/locales.js'

export const BROWSER_LOCALES = {
  [LOCALE.EN]: 'en-US',
  [LOCALE.RU]: 'ru-RU',
} as const

export const TRAINING_PATH = '/training'

type GameCaseDefinition = {
  name: string
  chooseName: string
  configName: string
  playbackFixture: string
  representativeAction: string
  contrastAction: string
}

const PLAYBACK_FIXTURE_DIRECTORY = 'tests/fixtures/playbacks'

function defineGameCase<const GameId extends string>(id: GameId, definition: GameCaseDefinition) {
  return {
    id,
    ...definition,
    path: `${TRAINING_PATH}/${id}`,
  } as const
}

export const GAME_CASES = {
  sf6: defineGameCase('sf6', {
    name: 'SF6 Classic', chooseName: 'SF6', configName: 'configs\\dojo-sf6-classic.json',
    playbackFixture: `${PLAYBACK_FIXTURE_DIRECTORY}/sf6-classic-comprehensive.txt`,
    representativeAction: 'LP', contrastAction: 'MP',
  }),
  avatarLegends: defineGameCase('avatar-legends', {
    name: 'Avatar Legends', chooseName: 'Avatar Legends', configName: 'configs\\dojo-avatar-legends-standard.json',
    playbackFixture: `${PLAYBACK_FIXTURE_DIRECTORY}/avatar-legends-comprehensive.txt`,
    representativeAction: 'A', contrastAction: 'B',
  }),
  marvelTokon: defineGameCase('marvel-tokon', {
    name: 'MARVEL Tōkon', chooseName: 'MARVEL Tōkon', configName: 'configs\\dojo-marvel-tokon-standard.json',
    playbackFixture: `${PLAYBACK_FIXTURE_DIRECTORY}/marvel-tokon-comprehensive.txt`,
    representativeAction: 'L', contrastAction: 'M',
  }),
} as const satisfies Record<string, ReturnType<typeof defineGameCase>>

function defineSf6SchemeCase<const SchemeName extends 'Classic' | 'Modern'>(definition: {
  name: `SF6 ${SchemeName}`
  schemeName: SchemeName
  configName: string
  representativeAction: string
  contrastAction: string
}) {
  return { ...GAME_CASES.sf6, ...definition } as const
}

export const SF6_SCHEME_CASES = {
  classic: defineSf6SchemeCase({
    name: 'SF6 Classic', schemeName: 'Classic', configName: 'configs\\dojo-sf6-classic.json',
    representativeAction: 'LP', contrastAction: 'MP',
  }),
  modern: defineSf6SchemeCase({
    name: 'SF6 Modern', schemeName: 'Modern', configName: 'configs\\dojo-sf6-modern.json',
    representativeAction: 'SP', contrastAction: 'A',
  }),
} as const

const INPUT_TRAINER_GAMES_PATH = '/input'
const SF6_EXERCISES_PATH = `${INPUT_TRAINER_GAMES_PATH}/${GAME_CASES.sf6.id}`
const FIREBALL_DRILL_PATH = `${SF6_EXERCISES_PATH}/qcf-p`

export const INPUT_TRAINER_PATHS = {
  games: INPUT_TRAINER_GAMES_PATH,
  exercises: SF6_EXERCISES_PATH,
  drill: FIREBALL_DRILL_PATH,
  customize: `${FIREBALL_DRILL_PATH}/customize`,
  stagedDrill: `${SF6_EXERCISES_PATH}/dash`,
  driveRush: `${SF6_EXERCISES_PATH}/drive-rush`,
  alternativesDrill: `${SF6_EXERCISES_PATH}/dp-p`,
  settings: `${SF6_EXERCISES_PATH}/settings`,
} as const

export const DRILL_KEY_HOLD_MS = 35
export const DOWN_KEY = 's'
export const LIGHT_PUNCH_KEY = 't'
export const FIREBALL_FORWARD_KEYS = { left: 'a', right: 'd' } as const
export const TWO_ATTEMPT_DRILL_PATH = `${INPUT_TRAINER_PATHS.drill}?reps=2&pause=1.5`
export const ATTEMPT_INSPECTOR_LABEL = 'Attempt inspector'
export const DRILL_COMPLETE_LABEL = 'Drill complete'
export const DRILL_FIRST_SUCCESS_LABEL = 'Attempt 1: success'
export const DRILL_GO_LABEL = 'Go!'
export const DRILL_HISTORY_LABEL = 'Input history'
export const DRILL_KEYS_LABEL = 'Keys and buttons'
export const DRILL_PASS_GRADE = /(?:Perfect|Near-perfect|Good|Fair|Sloppy)/
export const DRILL_START_LABEL = 'Start drill'
export const DRILL_STATS_LABEL = 'Timing and press statistics'
export const DRILL_STATUS_LABEL = 'Drill status'
export const DRILL_STOP_LABEL = 'Stop'
export const DRILL_STOPPED_LABEL = 'Drill stopped'
export const DRILL_SUMMARY_LABEL = 'Drill summary'
export const DRILL_RETRY_LABELS = {
  withEnter: /^Retry Enter$/,
  asPlayerOne: 'Retry as Player 1',
  asPlayerTwo: 'Retry as Player 2',
} as const
export const DRILL_PAUSE_LABELS = {
  mode: 'Time between attempts',
  fixed: 'Time between attempts (seconds)',
  min: 'Minimum pause (seconds)',
  max: 'Maximum pause (seconds)',
} as const

export const RAW_INPUT_SELECTORS = {
  bar: '.raw-inputs-bar',
  extendedBar: '.raw-inputs-bar[data-after="true"]',
  cappedBar: '.raw-inputs-bar[data-limit="true"]',
  afterMove: '.raw-inputs-after',
  duration: '.raw-inputs-duration',
  marker: '.raw-inputs-marker',
  read: '.raw-inputs-read',
} as const

export async function startDrill(page: Page) {
  await page.getByRole('button', { name: DRILL_START_LABEL }).click()
  await expect(page.getByText(DRILL_GO_LABEL, { exact: true })).toBeVisible()
}

export async function enterFireball(page: Page, attackKey = LIGHT_PUNCH_KEY, forwardKey: string = FIREBALL_FORWARD_KEYS.right) {
  await page.keyboard.down(DOWN_KEY)
  await page.waitForTimeout(DRILL_KEY_HOLD_MS)
  await page.keyboard.down(forwardKey)
  await page.waitForTimeout(DRILL_KEY_HOLD_MS)
  await page.keyboard.up(DOWN_KEY)
  await page.keyboard.press(attackKey, { delay: DRILL_KEY_HOLD_MS })
  await page.keyboard.up(forwardKey)
}

export const APP_SETTINGS_PATH = '/settings'
export const HOME_PATH = '/'
export const SF6_PATH = GAME_CASES.sf6.path
export const SF6_SETTINGS_PATH = `${SF6_PATH}/settings`
export const MARVEL_TOKON_PATH = GAME_CASES.marvelTokon.path

export const RESPONSIVE_PAGE_PATHS = [
  HOME_PATH,
  APP_SETTINGS_PATH,
  TRAINING_PATH,
  SF6_PATH,
  SF6_SETTINGS_PATH,
  GAME_CASES.avatarLegends.path,
  `${GAME_CASES.avatarLegends.path}/settings`,
  GAME_CASES.marvelTokon.path,
  `${GAME_CASES.marvelTokon.path}/settings`,
  ...Object.values(INPUT_TRAINER_PATHS),
] as const

export const E2E_LABELS = {
  actionInputBuilder: 'Action input builder',
  addInput: 'Add input',
  availableControllerButtons: 'Available controller buttons',
  eddieinputGenerator: 'Eddienput generator',
  eddieinputPlayback: 'Eddienput playback',
  eddieinputSequence: 'Eddienput sequence',
  gameSettings: 'Game settings',
  openInputBuilder: '+ Add input',
  resetShortcutButton: 'Reset shortcut button',
  restoreSettings: 'Restore settings',
  selectGame: 'Select your game',
} as const

export const PREVIEW_MODE_LABELS = {
  full: 'Full',
  compact: 'Compact',
  graph: 'Graph',
  schema: 'Schema',
} as const

export const PLAYBACK_SELECTORS = {
  preview: '.playback-config > .playback-preview',
  sectionPreview: '.sequence-list > .playback-preview',
  toggle: ':scope > .collapsible-summary',
  branchSelectionsToggle: '.playback-selections > .collapsible-summary',
  file: '.playback-file',
  upload: 'input[type="file"]',
} as const

export const PLAYBACK_TEXT_MIME_TYPE = 'text/plain'

export const BINDING_SELECTORS = {
  openOptions: '.binding-select[open] .binding-select-options',
  optionButtons: '.binding-select-options > button',
  bindingSummaries: '.binding-layout summary',
  bindSummary: 'summary[aria-label^="Bind "]',
} as const

export const BINDING_GROUP_CLASSES = {
  shoulders: 'binding-button-group-shoulders',
  center: 'binding-button-group-center',
  primary: 'binding-button-group-primary',
  other: 'binding-button-group-other',
  direction: 'binding-button-group-direction',
  actions: 'binding-button-group-actions',
} as const

export const CONTROLLER_LAYOUT_BY_ID = {
  leverless: { label: 'Leverless', id: 'leverless' },
  wasd: { label: 'WASD', id: 'wasd' },
  stick: { label: 'Stick', id: 'stick' },
  gamepad: { label: 'Gamepad', id: 'gamepad' },
} as const

export const CONTROLLER_LAYOUTS = Object.freeze(Object.values(CONTROLLER_LAYOUT_BY_ID))

export const MOBILE_BINDING_LAYOUTS = [
  { ...CONTROLLER_LAYOUT_BY_ID.gamepad, groups: [BINDING_GROUP_CLASSES.shoulders, BINDING_GROUP_CLASSES.center, BINDING_GROUP_CLASSES.primary, BINDING_GROUP_CLASSES.other] },
  { ...CONTROLLER_LAYOUT_BY_ID.leverless, groups: [BINDING_GROUP_CLASSES.center, BINDING_GROUP_CLASSES.direction, BINDING_GROUP_CLASSES.actions, BINDING_GROUP_CLASSES.other] },
  { ...CONTROLLER_LAYOUT_BY_ID.wasd, groups: [BINDING_GROUP_CLASSES.center, BINDING_GROUP_CLASSES.direction, BINDING_GROUP_CLASSES.actions, BINDING_GROUP_CLASSES.other] },
  { ...CONTROLLER_LAYOUT_BY_ID.stick, groups: [BINDING_GROUP_CLASSES.center, BINDING_GROUP_CLASSES.direction, BINDING_GROUP_CLASSES.actions, BINDING_GROUP_CLASSES.other] },
] as const

export async function readTokenColor(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = globalThis.document.createElement('div')
    probe.style.color = `var(${name})`
    globalThis.document.body.append(probe)
    const color = globalThis.getComputedStyle(probe).color
    probe.remove()
    return color
  }, token)
}

export async function openSf6Generator(page: Page) {
  await page.goto(SF6_PATH)
  await expect(page.getByRole('heading', { name: E2E_LABELS.eddieinputGenerator })).toBeVisible()
}

export async function openPlaybackFile(page: Page) {
  const playbackFile = page.locator(PLAYBACK_SELECTORS.file)
  const toggle = playbackFile.locator(PLAYBACK_SELECTORS.toggle)
  if (await toggle.getAttribute('aria-expanded') === 'false') {
    await toggle.click()
  }
  return page.getByLabel(E2E_LABELS.eddieinputPlayback)
}

export async function selectControllerLayout(
  page: Page,
  layout: (typeof CONTROLLER_LAYOUTS)[number],
) {
  await page.getByLabel('Binding layout').getByRole('button', { name: layout.label, exact: true }).click()
  await expect(page.getByLabel(`${layout.label} button layout`, { exact: true })).toBeVisible()
}

export async function selectSf6Scheme(page: Page, schemeName: (typeof SF6_SCHEME_CASES)[keyof typeof SF6_SCHEME_CASES]['schemeName']) {
  await page.goto(SF6_SETTINGS_PATH)
  const schemeButton = page.getByLabel('Control scheme').getByRole('button').filter({ hasText: schemeName })
  await schemeButton.click()
  await expect(schemeButton).toHaveClass(/selected/)
}
