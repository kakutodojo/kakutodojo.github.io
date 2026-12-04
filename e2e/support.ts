import { expect, type Page } from 'playwright/test'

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
    path: `/training/${id}`,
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

export const SF6_PATH = GAME_CASES.sf6.path
export const AVATAR_LEGENDS_PATH = GAME_CASES.avatarLegends.path
export const MARVEL_TOKON_PATH = GAME_CASES.marvelTokon.path

export const E2E_LABELS = {
  actionInputBuilder: 'Action input builder',
  addInput: 'Add input',
  availableControllerButtons: 'Available controller buttons',
  eddieinputGenerator: 'Eddienput generator',
  eddieinputPlayback: 'Eddieinput playback',
  eddieinputSequence: 'Eddieinput sequence',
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
  await page.getByRole('button', { name: layout.label, exact: true }).click()
  await expect(page.getByLabel(`${layout.id} button layout`, { exact: true })).toBeVisible()
}

export async function selectSf6Scheme(page: Page, schemeName: (typeof SF6_SCHEME_CASES)[keyof typeof SF6_SCHEME_CASES]['schemeName']) {
  await page.goto(`${SF6_PATH}/settings`)
  const schemeButton = page.getByLabel('Control scheme').getByRole('button').filter({ hasText: schemeName })
  await schemeButton.click()
  await expect(schemeButton).toHaveClass(/selected/)
}
