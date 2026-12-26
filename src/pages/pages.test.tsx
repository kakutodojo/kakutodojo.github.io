import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BINDING_LAYOUT, DEFAULT_PLAYBACK_LOOP_COUNT, PLAYBACK_BLOCK_KIND } from '@/features/training/constants'
import { getSchemeSettingsKey } from '@/features/training/game-scheme'
import { toGameId, toSchemeId, type InputSection } from '@/features/training/types'
import { LOCALE } from '@/i18n/locale'
import { showWantedLocale } from '@/i18n/use-locale'
import { useGeneratorStore } from '@/store/generator-store'
import { useLocaleStore } from '@/store/locale-store'
import { GAMES, getCharacters, getGame } from '@tests/games'
import { renderPage } from '@tests/render-page'

vi.mock('zustand', () => import('@tests/zustand'))

// First visits also transform lazy routes.
const LAZY_ROUTE_TIMEOUT_MS = 20_000
vi.setConfig({ testTimeout: LAZY_ROUTE_TIMEOUT_MS })

const SF6_ID = toGameId('sf6')
const FIREBALL_PATH = '/input/sf6/qcf-p'
const GAME_DATA_PATH_SEGMENT = '/games/'
const GAME_INDEX_FILE = 'index.json'

function loadGameFile(url: string) {
  const [, path] = url.split(GAME_DATA_PATH_SEGMENT)
  if (path === GAME_INDEX_FILE) return GAMES
  const [gameId = '', , file = ''] = path!.split('/')
  return getCharacters(getGame(gameId)).find(({ id }) => file === `${id}.json`)
}

function createSequence(id: number, source: string) {
  return { id, description: '', source, loops: DEFAULT_PLAYBACK_LOOP_COUNT }
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.stubGlobal('fetch', (url: string) => Promise.resolve(Response.json(loadGameFile(url))))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('pages', () => {
  it.each([
    ['/', 'Choose how you would like to train today.'],
    ['/settings', 'For the whole app. Each game also has its own.'],
    ['/training', 'Build an Eddienput sequence for SF6.'],
    ['/training/sf6', 'Eddienput sequence'],
    ['/training/sf6/settings', 'Button bindings'],
    ['/input', 'Practice motions and button timing with a keyboard or gamepad.'],
    ['/input/sf6', 'Quarter circle forward'],
    ['/input/sf6/settings', 'Drill defaults'],
    [FIREBALL_PATH, 'Ready to practice'],
    [`${FIREBALL_PATH}/customize`, 'Inputs that count'],
    ['/unknown', 'There is no page at this address.'],
    ['/training/unknown', 'Game not found'],
    ['/input/unknown', 'Game not found'],
    ['/input/avatar-legends', 'has no input practice yet.'],
    ['/input/sf6/unknown', 'Exercise unavailable'],
    ['/input/sf6/charge-back-p?timeout=0.5', 'This input takes longer than the time for each move.'],
  ])('%s shows its content', async (path, text) => {
    expect(await renderPage(path)).toContain(text)
  })

  it('explains a page that cannot be loaded', async () => {
    vi.resetModules()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.stubGlobal('fetch', () => Promise.reject(new Error('Offline')))
    const { renderPage: renderFreshPage } = await import('@tests/render-page')
    expect(await renderFreshPage('/training')).toContain('This page could not be opened.')
  })
})

describe('pages in Russian', () => {
  beforeEach(async () => {
    useLocaleStore.setState({ chosenLocale: LOCALE.RU })
    await showWantedLocale()
  })
  afterEach(async () => {
    useLocaleStore.setState({ chosenLocale: undefined })
    await showWantedLocale()
  })

  it.each([
    ['/training/sf6/settings', 'Настройки игры'],
    ['/input/sf6', 'Четверть круга вперёд'],
    ['/unknown', 'Страница не найдена'],
  ])('%s translates the interface and the game', async (path, text) => {
    expect(await renderPage(path)).toContain(text)
  })
})

describe('training page', () => {
  afterEach(() => useGeneratorStore.setState({ sections: {}, bindingLayouts: {} }))

  it('shows the options of a mixup with their weights', async () => {
    const sections: InputSection[] = [{
      id: 1,
      description: '',
      loopCount: DEFAULT_PLAYBACK_LOOP_COUNT,
      blocks: [{
        kind: PLAYBACK_BLOCK_KIND.mixup,
        id: 1,
        description: 'Throw or shimmy',
        options: [
          { id: 1, weight: 3, sequence: createSequence(1, 'LP+LK') },
          { id: 2, weight: 1, sequence: createSequence(2, '4+MK') },
        ],
      }],
    }]
    useGeneratorStore.setState({ sections: { [SF6_ID]: sections } })
    const markup = await renderPage('/training/sf6')
    expect(markup).toContain('Mixup 1.1, option 2')
    expect(markup).toContain('Throw or shimmy')
    expect(markup).toContain('Weight 3 out of 4 (75%)')
  })

  it.each([
    [BINDING_LAYOUT.leverless, 'Leverless button layout'],
    [BINDING_LAYOUT.wasd, 'WASD button layout'],
    [BINDING_LAYOUT.stick, 'Stick button layout'],
    [BINDING_LAYOUT.gamepad, 'Gamepad button layout'],
  ])('draws the %s layout in the settings', async (layout, label) => {
    useGeneratorStore.setState({ bindingLayouts: { [getSchemeSettingsKey(SF6_ID, toSchemeId('classic'))]: layout } })
    const markup = await renderPage('/training/sf6/settings')
    expect(markup).toContain(`aria-label="${label}"`)
    expect(markup).toContain(`class="${layout}-binding-layout"`)
  })
})
