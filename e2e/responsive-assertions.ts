import { expect, type Locator, type Page } from 'playwright/test'

export const VIEWPORTS = {
  narrowMobile: { name: 'narrow mobile', width: 320, height: 800 },
  mobile: { name: 'mobile', width: 360, height: 800 },
  smallTablet: { name: 'small tablet', width: 504, height: 900 },
  breakpointEdge: { name: 'breakpoint edge', width: 688, height: 900 },
  wideBreakpointEdge: { name: 'wide breakpoint edge', width: 928, height: 900 },
  desktop: { name: 'desktop', width: 1920, height: 1080 },
  largeDesktop: { name: 'large desktop', width: 2560, height: 1440 },
} as const

export const MINIMUM_TOUCH_TARGET_PX = 44

export const RESPONSIVE_VIEWPORTS = Object.freeze(Object.values(VIEWPORTS))

export async function expectNoHorizontalOverflow(page: Page) {
  const documentWidth = await page.locator('html').evaluate((element) => (element as unknown as { clientWidth: number }).clientWidth)
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', documentWidth)
}

export async function expectNoElementOverflow(locator: Locator, name: string, { vertical = false }: { vertical?: boolean } = {}) {
  const dimensions = await locator.evaluate((element) => {
    const htmlElement = element as unknown as {
      clientHeight: number
      clientWidth: number
      scrollHeight: number
      scrollWidth: number
    }
    return {
      clientHeight: htmlElement.clientHeight,
      clientWidth: htmlElement.clientWidth,
      scrollHeight: htmlElement.scrollHeight,
      scrollWidth: htmlElement.scrollWidth,
    }
  })

  expect(dimensions.scrollWidth, `${name} scrollWidth`).toBeLessThanOrEqual(dimensions.clientWidth)
  if (vertical) expect(dimensions.scrollHeight, `${name} scrollHeight`).toBeLessThanOrEqual(dimensions.clientHeight)
  return dimensions
}
