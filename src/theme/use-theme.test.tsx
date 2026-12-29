import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubBrowser } from '@tests/browser'
import { RESOLVED_THEME, THEME_ATTRIBUTE, THEME_META_COLORS, THEME_META_SELECTOR, THEME_PREFERENCE } from './theme'
import { applyTheme } from './use-theme'

vi.mock('zustand', () => import('@tests/zustand'))

async function openThemeApp({ prefersLight = false, setItem }: { prefersLight?: boolean; setItem?: () => void } = {}) {
  const mediaQuery = { matches: prefersLight }
  stubBrowser({ setItem, matchMedia: () => mediaQuery })
  const { chooseTheme, useResolvedTheme } = await import('./use-theme')
  const { ShownI18nProvider } = await import('@/i18n/shown-i18n-provider')
  const { ThemeSetting } = await import('@/components/theme-setting')
  function App() {
    return <main data-theme={useResolvedTheme()}><ThemeSetting /></main>
  }
  return {
    chooseTheme,
    setSystemLight: (matches: boolean) => { mediaQuery.matches = matches },
    render: () => renderToStaticMarkup(<ShownI18nProvider><App /></ShownI18nProvider>),
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('theme preference', () => {
  it('follows the system color scheme by default', async () => {
    const darkSystem = await openThemeApp({ prefersLight: false })
    expect(darkSystem.render()).toContain(`data-theme="${RESOLVED_THEME.DARK}"`)
    expect(darkSystem.render()).toContain(`<option value="${THEME_PREFERENCE.SYSTEM}" selected="">System</option>`)

    const lightSystem = await openThemeApp({ prefersLight: true })
    expect(lightSystem.render()).toContain(`data-theme="${RESOLVED_THEME.LIGHT}"`)
  })

  it('overrides the system color scheme when light or dark is chosen', async () => {
    const app = await openThemeApp({ prefersLight: false })
    app.chooseTheme(THEME_PREFERENCE.LIGHT)
    expect(app.render()).toContain(`data-theme="${RESOLVED_THEME.LIGHT}"`)
    app.chooseTheme(THEME_PREFERENCE.DARK)
    expect(app.render()).toContain(`data-theme="${RESOLVED_THEME.DARK}"`)
    app.setSystemLight(true)
    expect(app.render()).toContain(`data-theme="${RESOLVED_THEME.DARK}"`)
    app.chooseTheme(THEME_PREFERENCE.SYSTEM)
    expect(app.render()).toContain(`data-theme="${RESOLVED_THEME.LIGHT}"`)
  })

  it('changes even when localStorage throws', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const full = new Error('Full')
    const app = await openThemeApp({ setItem: () => { throw full } })
    app.chooseTheme(THEME_PREFERENCE.LIGHT)
    expect(app.render()).toContain(`data-theme="${RESOLVED_THEME.LIGHT}"`)
    expect(logged).toHaveBeenCalledWith(full)
  })

  it('applies data-theme and meta theme-color to the document', () => {
    const setRootAttribute = vi.fn()
    const setMetaAttribute = vi.fn()
    const querySelector = vi.fn(() => ({ setAttribute: setMetaAttribute }))
    vi.stubGlobal('document', {
      documentElement: { setAttribute: setRootAttribute },
      querySelector,
    })

    for (const theme of Object.values(RESOLVED_THEME)) {
      applyTheme(theme)
      expect(setRootAttribute).toHaveBeenLastCalledWith(THEME_ATTRIBUTE, theme)
      expect(querySelector).toHaveBeenLastCalledWith(THEME_META_SELECTOR)
      expect(setMetaAttribute).toHaveBeenLastCalledWith('content', THEME_META_COLORS[theme])
    }
  })
})
