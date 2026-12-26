import { expect, test, type Page, type Route } from 'playwright/test'
import { LOCALE } from '../src/lib/locales.js'
import { expectNoElementOverflow, expectNoHorizontalOverflow, RESPONSIVE_VIEWPORTS, VIEWPORTS } from './responsive-assertions'
import { APP_SETTINGS_PATH, BROWSER_LOCALES, E2E_LABELS, enterFireball, HOME_PATH, INPUT_TRAINER_PATHS, RESPONSIVE_PAGE_PATHS, SF6_PATH, SF6_SETTINGS_PATH, startDrill, TRAINING_PATH } from './support'

const LANGUAGE_SETTLE_MS = 200
const BUNDLED_SCRIPT_GLOB = '**/assets/*.js'
const FIREBALL_SEQUENCE = '2 3 6+LP'
const UNKNOWN_GAME_PATH = `${TRAINING_PATH}/unknown-game`
const UNKNOWN_EXERCISE_PATH = `${INPUT_TRAINER_PATHS.exercises}/unknown`
const UNKNOWN_PAGE_PATH = '/unknown'
const GAME_LIST_GLOB = '**/games/index.json'
const STORAGE_QUOTA_ERROR_NAME = 'QuotaExceededError'
const SUCCESS_COUNTER_LABEL = /^(Successes|Удачно)$/
const ONE_SUCCESS = '1'
const RUSSIAN_LOAD_ERROR = 'Русский could not be loaded.'
const RUSSIAN_LABELS = {
  gameSettings: 'Настройки игры',
  backToTraining: 'Назад к тренировке',
  pageNotFound: 'Страница не найдена',
  pageError: 'Что-то пошло не так',
} as const

const RUSSIAN_PATHS = [...RESPONSIVE_PAGE_PATHS, UNKNOWN_PAGE_PATH, UNKNOWN_GAME_PATH, UNKNOWN_EXERCISE_PATH]

async function interceptRussian(page: Page, handle: (route: Route, deliver: () => Promise<void>) => Promise<void>) {
  await page.route(BUNDLED_SCRIPT_GLOB, async (route) => {
    const response = await route.fetch()
    const isRussian = (await response.text()).includes(RUSSIAN_LABELS.gameSettings)
    const deliver = () => route.fulfill({ response })
    await (isRussian ? handle(route, deliver) : deliver())
  })
}

async function holdRussian(page: Page) {
  let requestCount = 0
  let release = () => {}
  const released = new Promise<void>((resolve) => { release = resolve })
  await interceptRussian(page, async (_route, deliver) => {
    requestCount += 1
    await released
    await deliver()
  })
  return { release: () => release(), getRequestCount: () => requestCount }
}

function getLanguageSelect(page: Page) {
  return page.getByRole('combobox', { name: /^(Language|Язык)$/ })
}

test('keeps the chosen language on every page and after a reload', async ({ page }) => {
  await page.goto(SF6_SETTINGS_PATH)
  await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.EN)
  await expect(getLanguageSelect(page)).toHaveValue(LOCALE.EN)

  await getLanguageSelect(page).selectOption(LOCALE.RU)
  await expect(page.getByRole('heading', { name: RUSSIAN_LABELS.gameSettings })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.RU)

  await page.reload()
  await expect(page.getByRole('heading', { name: RUSSIAN_LABELS.gameSettings })).toBeVisible()
  await page.goto(INPUT_TRAINER_PATHS.exercises)
  await expect(page.getByRole('link', { name: /^Четверть круга вперёд 236P/ })).toBeVisible()

  await page.goto(INPUT_TRAINER_PATHS.settings)
  await expect(getLanguageSelect(page)).toHaveValue(LOCALE.RU)
  await getLanguageSelect(page).selectOption(LOCALE.EN)
  await page.getByRole('link', { name: 'All exercises' }).click()
  await expect(page.getByRole('link', { name: /^Quarter circle forward 236P/ })).toBeVisible()
})

test('reaches the language from every page', async ({ page }) => {
  for (const path of [HOME_PATH, TRAINING_PATH, INPUT_TRAINER_PATHS.games, UNKNOWN_GAME_PATH, SF6_PATH, INPUT_TRAINER_PATHS.exercises, INPUT_TRAINER_PATHS.drill, INPUT_TRAINER_PATHS.customize]) {
    await test.step(path, async () => {
      await page.goto(path)
      await page.getByRole('navigation', { name: 'Page navigation' }).getByRole('link', { name: /settings$/i }).click()
      await expect(getLanguageSelect(page)).toBeVisible()
    })
  }
  await page.goto(HOME_PATH)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await getLanguageSelect(page).selectOption(LOCALE.RU)
  await page.getByRole('link', { name: 'Назад в додзё' }).click()
  await expect(page.getByRole('link', { name: /Отработка ввода/ })).toBeVisible()
})

test('keeps the entered sequence when the language changes', async ({ page }) => {
  await page.goto(SF6_PATH)
  const sequence = page.getByLabel(E2E_LABELS.eddieinputSequence)
  await sequence.fill(FIREBALL_SEQUENCE)
  await sequence.blur()
  await page.getByRole('link', { name: E2E_LABELS.gameSettings }).click()
  await getLanguageSelect(page).selectOption(LOCALE.RU)
  await page.getByRole('link', { name: RUSSIAN_LABELS.backToTraining }).click()
  await expect(page.getByLabel('Последовательность Eddienput')).toHaveValue(FIREBALL_SEQUENCE)
})

test('loads Russian only when it is chosen, and keeps the last choice', async ({ page }) => {
  const russian = await holdRussian(page)
  await page.goto(APP_SETTINGS_PATH)
  await expect(getLanguageSelect(page)).toHaveValue(LOCALE.EN)
  expect(russian.getRequestCount()).toBe(0)

  await getLanguageSelect(page).selectOption(LOCALE.RU)
  await expect.poll(russian.getRequestCount).toBe(1)
  await getLanguageSelect(page).selectOption(LOCALE.EN)
  const loaded = page.waitForResponse(async (response) => (await response.text()).includes(RUSSIAN_LABELS.gameSettings))
  russian.release()
  await loaded
  await page.waitForTimeout(LANGUAGE_SETTLE_MS)
  await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.EN)

  await getLanguageSelect(page).selectOption(LOCALE.RU)
  await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.RU)
  expect(russian.getRequestCount()).toBe(1)
})

test('changes the language when the choice cannot be saved', async ({ page }) => {
  await page.addInitScript((errorName) => {
    Storage.prototype.setItem = () => { throw new DOMException('Full', errorName) }
  }, STORAGE_QUOTA_ERROR_NAME)
  await page.goto(APP_SETTINGS_PATH)
  await getLanguageSelect(page).selectOption(LOCALE.RU)
  await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.RU)
  await expect(getLanguageSelect(page)).toHaveValue(LOCALE.RU)
})

test('shows an error when the chosen language cannot be loaded', async ({ page }) => {
  await interceptRussian(page, (route) => route.abort())
  await page.goto(APP_SETTINGS_PATH)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await getLanguageSelect(page).selectOption(LOCALE.RU)
  await expect(page.getByRole('alert')).toContainText(RUSSIAN_LOAD_ERROR)
  await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.EN)
  await page.setViewportSize(VIEWPORTS.narrowMobile)
  await expectNoHorizontalOverflow(page)

  await expect(getLanguageSelect(page)).toHaveValue(LOCALE.EN)

  await getLanguageSelect(page).selectOption(LOCALE.EN)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test.describe('in a Russian browser', () => {
  test.use({ locale: BROWSER_LOCALES[LOCALE.RU] })

  test('starts in Russian and explains an attempt', async ({ page }) => {
    await page.goto(INPUT_TRAINER_PATHS.drill)
    await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.RU)
    await page.keyboard.press('Enter')
    await expect(page.getByText('Старт!', { exact: true })).toBeVisible()
    await enterFireball(page)
    await expect(page.getByLabel('Разбор попыток').locator('.drill-feedback')).toContainText(/\d+ кадр/)
  })

  test('opens in English when Russian cannot be loaded', async ({ page }) => {
    await interceptRussian(page, (route) => route.abort())
    await page.goto(APP_SETTINGS_PATH)
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.EN)
    await expect(page.getByRole('alert')).toContainText(RUSSIAN_LOAD_ERROR)

    await page.unrouteAll()
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.RU)
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('opens in English while Russian is slow, and then changes to it', async ({ page }) => {
    const russian = await holdRussian(page)
    await page.goto(APP_SETTINGS_PATH)
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    russian.release()
    await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.RU)
    await expect(getLanguageSelect(page)).toHaveValue(LOCALE.RU)
  })

  test('keeps a running drill when Russian loads late', async ({ page }) => {
    const russian = await holdRussian(page)
    await page.goto(INPUT_TRAINER_PATHS.drill)
    await startDrill(page)
    await enterFireball(page)
    const successes = page.locator('.drill-counters > div').filter({ has: page.getByText(SUCCESS_COUNTER_LABEL) }).locator('dd')
    await expect(successes).toHaveText(ONE_SUCCESS)

    russian.release()
    await expect(page.locator('html')).toHaveAttribute('lang', LOCALE.RU)
    await expect(successes).toHaveText(ONE_SUCCESS)
    await expect(page.getByRole('button', { name: 'Стоп', exact: true })).toBeVisible()
  })

  test('explains missing pages and failed loads in Russian', async ({ page }) => {
    await page.goto(UNKNOWN_PAGE_PATH)
    await expect(page.getByRole('heading', { name: RUSSIAN_LABELS.pageNotFound })).toBeVisible()
    await page.route(GAME_LIST_GLOB, (route) => route.abort())
    await page.goto(TRAINING_PATH)
    await expect(page.getByRole('heading', { name: RUSSIAN_LABELS.pageError })).toBeVisible()
    await page.getByRole('navigation').getByRole('link', { name: 'Настройки' }).click()
    await expect(getLanguageSelect(page)).toHaveValue(LOCALE.RU)
  })

  test('fits every page into the standard viewport widths', async ({ page }) => {
    test.slow()
    for (const viewport of RESPONSIVE_VIEWPORTS) {
      await page.setViewportSize(viewport)
      for (const path of RUSSIAN_PATHS) {
        await test.step(`${path} at ${viewport.width}`, async () => {
          await page.goto(path)
          await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
          await expectNoHorizontalOverflow(page)
          for (const panel of await page.locator('.page-navigation, .back-link, .generator, .sequence-panel, .game-config, .trainer-panel').all()) await expectNoElementOverflow(panel, path)
        })
      }
    }
  })
})
