import { expect, test, type Locator, type Page } from 'playwright/test'
import { RESOLVED_THEME, THEME_ATTRIBUTE, THEME_META_COLORS, THEME_META_SELECTOR, THEME_PREFERENCE, THEME_STORAGE_KEY } from '../src/theme/theme'
import { APP_SETTINGS_PATH, BINDING_SELECTORS, E2E_LABELS, GAME_CASES, INPUT_TRAINER_PATHS, SF6_PATH, SF6_SETTINGS_PATH } from './support'

const LIGHT_BACKGROUND_RGB = 'rgb(241, 245, 249)'
const DARK_BACKGROUND_RGB = 'rgb(15, 23, 42)'
const SF6_LIGHT_PUNCH_RGB = 'rgb(147, 197, 253)'
const SF6_MEDIUM_PUNCH_RGB = 'rgb(250, 204, 21)'
const SF6_HEAVY_PUNCH_RGB = 'rgb(248, 113, 113)'

const MIN_TEXT_CONTRAST = 4.5
const THEMES = Object.values(RESOLVED_THEME)

async function readLowestTextContrast(texts: Locator) {
  await expect(texts).not.toHaveCount(0)
  return texts.evaluateAll((elements) => {
    const SAMPLE_SIZE_PX = 1
    const MAX_RGB_CHANNEL = 255
    const SRGB_LINEAR_THRESHOLD = 0.04045
    const SRGB_LINEAR_DIVISOR = 12.92
    const SRGB_GAMMA_OFFSET = 0.055
    const SRGB_GAMMA_DIVISOR = 1.055
    const SRGB_GAMMA_EXPONENT = 2.4
    const RED_LUMINANCE_WEIGHT = 0.2126
    const GREEN_LUMINANCE_WEIGHT = 0.7152
    const BLUE_LUMINANCE_WEIGHT = 0.0722
    const CONTRAST_LUMINANCE_OFFSET = 0.05

    type NestedElement = { parentElement: NestedElement | null }
    const context = globalThis.document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const paint = (color: string) => {
      context.fillStyle = color
      context.fillRect(0, 0, SAMPLE_SIZE_PX, SAMPLE_SIZE_PX)
      const [red, green, blue] = [...context.getImageData(0, 0, SAMPLE_SIZE_PX, SAMPLE_SIZE_PX).data].map((channel) => {
        const value = channel / MAX_RGB_CHANNEL
        return value <= SRGB_LINEAR_THRESHOLD
          ? value / SRGB_LINEAR_DIVISOR
          : ((value + SRGB_GAMMA_OFFSET) / SRGB_GAMMA_DIVISOR) ** SRGB_GAMMA_EXPONENT
      })
      return RED_LUMINANCE_WEIGHT * red! + GREEN_LUMINANCE_WEIGHT * green! + BLUE_LUMINANCE_WEIGHT * blue!
    }
    return Math.min(...(elements as unknown as NestedElement[]).map((element) => {
      const backgrounds: string[] = []
      for (let current: NestedElement | null = element; current; current = current.parentElement) {
        backgrounds.unshift(globalThis.getComputedStyle(current).backgroundColor)
      }
      const background = backgrounds.map((color) => paint(color)).at(-1)!
      const text = paint(globalThis.getComputedStyle(element).color)
      return (Math.max(background, text) + CONTRAST_LUMINANCE_OFFSET) / (Math.min(background, text) + CONTRAST_LUMINANCE_OFFSET)
    }))
  })
}

function getThemeSelect(page: Page) {
  return page.getByRole('combobox', { name: /^(Theme|Тема)$/ })
}

test('follows the system color scheme by default and switches cleanly across settings pages', async ({ page }) => {
  const root = page.locator('html')
  const themeMeta = page.locator(THEME_META_SELECTOR)
  await page.emulateMedia({ colorScheme: RESOLVED_THEME.DARK })
  await page.goto(APP_SETTINGS_PATH)
  await expect(getThemeSelect(page)).toHaveValue(THEME_PREFERENCE.SYSTEM)
  await expect(root).toHaveAttribute(THEME_ATTRIBUTE, RESOLVED_THEME.DARK)
  await expect(root).toHaveCSS('background-color', DARK_BACKGROUND_RGB)
  await expect(themeMeta).toHaveAttribute('content', THEME_META_COLORS[RESOLVED_THEME.DARK])

  await page.emulateMedia({ colorScheme: RESOLVED_THEME.LIGHT })
  await expect(root).toHaveAttribute(THEME_ATTRIBUTE, RESOLVED_THEME.LIGHT)
  await expect(root).toHaveCSS('background-color', LIGHT_BACKGROUND_RGB)
  await expect(themeMeta).toHaveAttribute('content', THEME_META_COLORS[RESOLVED_THEME.LIGHT])

  await getThemeSelect(page).selectOption(THEME_PREFERENCE.DARK)
  await expect(root).toHaveAttribute(THEME_ATTRIBUTE, RESOLVED_THEME.DARK)
  await page.reload()
  await expect(getThemeSelect(page)).toHaveValue(THEME_PREFERENCE.DARK)
  await expect(root).toHaveAttribute(THEME_ATTRIBUTE, RESOLVED_THEME.DARK)

  await page.goto(SF6_SETTINGS_PATH)
  await expect(getThemeSelect(page)).toHaveValue(THEME_PREFERENCE.DARK)
  await getThemeSelect(page).selectOption(THEME_PREFERENCE.LIGHT)
  await expect(root).toHaveAttribute(THEME_ATTRIBUTE, RESOLVED_THEME.LIGHT)

  await page.goto(INPUT_TRAINER_PATHS.settings)
  await expect(getThemeSelect(page)).toHaveValue(THEME_PREFERENCE.LIGHT)
  await expect(root).toHaveAttribute(THEME_ATTRIBUTE, RESOLVED_THEME.LIGHT)
})

test('shows the right theme before the app loads', async ({ page }) => {
  const root = page.locator('html')
  const themeMeta = page.locator(THEME_META_SELECTOR)
  await page.route('**/*', (route) => route.request().resourceType() === 'script' ? route.abort() : route.continue())
  await page.emulateMedia({ colorScheme: RESOLVED_THEME.LIGHT })
  await page.goto(APP_SETTINGS_PATH)
  await expect(root).toHaveAttribute(THEME_ATTRIBUTE, RESOLVED_THEME.LIGHT)
  await expect(themeMeta).toHaveAttribute('content', THEME_META_COLORS[RESOLVED_THEME.LIGHT])

  const reloadWithSaved = async (saved: string) => {
    await page.evaluate(([key, value]) => globalThis.localStorage.setItem(key, value), [THEME_STORAGE_KEY, saved] as const)
    await page.reload()
  }
  for (const saved of ['{', JSON.stringify({ state: { theme: 'sepia' } })]) {
    await reloadWithSaved(saved)
    await expect(root, `ignores ${saved}`).toHaveAttribute(THEME_ATTRIBUTE, RESOLVED_THEME.LIGHT)
  }

  await reloadWithSaved(JSON.stringify({ state: { theme: THEME_PREFERENCE.DARK } }))
  await expect(root).toHaveAttribute(THEME_ATTRIBUTE, RESOLVED_THEME.DARK)
  await expect(themeMeta).toHaveAttribute('content', THEME_META_COLORS[RESOLVED_THEME.DARK])
})

test('preserves game button colors with outlines in light theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: RESOLVED_THEME.LIGHT })
  await page.goto(SF6_PATH)
  await expect(page.locator('html')).toHaveAttribute(THEME_ATTRIBUTE, RESOLVED_THEME.LIGHT)

  const sequence = page.getByLabel(E2E_LABELS.eddieinputSequence)
  await sequence.fill('LP MP HP')
  await sequence.blur()
  const preview = page.locator('.sequence-panel').first().locator('.sequence-preview')
  await preview.locator('.collapsible-summary').click()
  const lp = preview.locator('.action-sf6-c-lp').first()
  const mp = preview.locator('.action-sf6-c-mp').first()
  const hp = preview.locator('.action-sf6-c-hp').first()
  await expect(lp).toHaveCSS('background-color', SF6_LIGHT_PUNCH_RGB)
  await expect(mp).toHaveCSS('background-color', SF6_MEDIUM_PUNCH_RGB)
  await expect(hp).toHaveCSS('background-color', SF6_HEAVY_PUNCH_RGB)
  await expect(mp).not.toHaveCSS('box-shadow', 'none')
})

for (const theme of THEMES) {
  test(`keeps controller bindings readable in the ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    for (const { name, path } of Object.values(GAME_CASES)) {
      await page.goto(`${path}/settings`)
      const labels = page.locator('.controller-notation-label, .binding-select summary, .binding-select-options button, .binding-label-parts > span')
      expect(await readLowestTextContrast(labels), name).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
    }

    await page.goto(SF6_SETTINGS_PATH)
    await page.getByLabel('Bind Back', { exact: true }).click()
    const option = page.locator(BINDING_SELECTORS.openOptions).getByRole('button', { name: 'HP', exact: true })
    await option.hover()
    expect(await readLowestTextContrast(option), 'hovered option').toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })

  test(`keeps the current character readable in the open picker in the ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await page.goto(INPUT_TRAINER_PATHS.exercises)
    await page.getByRole('combobox', { name: 'Character' }).click()
    const current = page.locator('[role="option"][aria-selected="true"][data-active="true"]')
    expect(await readLowestTextContrast(current)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })
}
