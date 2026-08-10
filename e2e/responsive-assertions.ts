import { expect, type Page } from 'playwright/test'

export const RESPONSIVE_VIEWPORTS = [
  { name: 'narrow mobile', width: 320, height: 800 },
  { name: 'mobile', width: 360, height: 800 },
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'full hd', width: 1920, height: 1080 },
] as const

export async function expectNoHorizontalOverflow(page: Page) {
  const documentWidth = await page.locator('html').evaluate((element) => (element as unknown as { clientWidth: number }).clientWidth)
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', documentWidth)
}
