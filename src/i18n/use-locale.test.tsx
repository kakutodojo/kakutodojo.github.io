import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LOCALE } from './locale'

vi.mock('zustand', () => import('@tests/zustand'))

const RUSSIAN_MESSAGES_PATH = './locales/ru.po'
const ENGLISH_TITLE = 'Language<select>'
const RUSSIAN_TITLE = 'Язык<select>'
const LOAD_ERROR = 'Русский could not be loaded.'
const SELECTED_ENGLISH = `<option value="${LOCALE.EN}" lang="${LOCALE.EN}" selected="">`

async function openApp({ languages = ['en-US'], setItem = () => undefined }: { languages?: string[]; setItem?: () => void } = {}) {
  vi.resetModules()
  vi.stubGlobal('window', { navigator: { languages }, localStorage: { getItem: () => null, setItem, removeItem: () => undefined } })
  const { chooseLocale, showWantedLocale, useLanguageError, useLocale } = await import('./use-locale')
  const { ShownI18nProvider } = await import('./shown-i18n-provider')
  const { LanguageSetting } = await import('@/components/language-setting')
  function App() {
    return <main lang={useLocale()}>{useLanguageError()}<LanguageSetting /></main>
  }
  return { chooseLocale, showWantedLocale, render: () => renderToStaticMarkup(<ShownI18nProvider><App /></ShownI18nProvider>) }
}

function holdRussian() {
  let release = () => {}
  const released = new Promise<void>((resolve) => { release = resolve })
  vi.doMock(RUSSIAN_MESSAGES_PATH, async (importOriginal) => {
    await released
    return importOriginal<object>()
  })
  return () => release()
}

afterEach(() => {
  vi.doUnmock(RUSSIAN_MESSAGES_PATH)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('shown language', () => {
  it('starts in the language of the browser', async () => {
    const { showWantedLocale, render } = await openApp({ languages: ['ru-RU'] })
    await showWantedLocale()
    expect(render()).toContain(`<main lang="${LOCALE.RU}">`)
    expect(render()).toContain(RUSSIAN_TITLE)
  })

  it('changes to the chosen language and back', async () => {
    const { chooseLocale, render } = await openApp()
    expect(render()).toContain(ENGLISH_TITLE)
    chooseLocale(LOCALE.RU)
    await vi.waitFor(() => expect(render()).toContain(RUSSIAN_TITLE))
    chooseLocale(LOCALE.EN)
    await vi.waitFor(() => expect(render()).toContain(ENGLISH_TITLE))
  })

  it('ignores a language that loads after another one was chosen', async () => {
    const release = holdRussian()
    const { chooseLocale, showWantedLocale, render } = await openApp()
    chooseLocale(LOCALE.RU)
    const russian = showWantedLocale()
    chooseLocale(LOCALE.EN)
    release()
    await russian
    expect(render()).toContain(`<main lang="${LOCALE.EN}">`)
  })

  it('keeps the old language and explains when the chosen one cannot be loaded', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.doMock(RUSSIAN_MESSAGES_PATH, () => { throw new Error('Offline') })
    const { chooseLocale, render } = await openApp()
    chooseLocale(LOCALE.RU)
    await vi.waitFor(() => expect(render()).toContain(LOAD_ERROR))
    expect(render()).toContain(`<main lang="${LOCALE.EN}">`)
    expect(render(), 'the failed language can be chosen again').toContain(SELECTED_ENGLISH)
    expect(logged).toHaveBeenCalled()

    chooseLocale(LOCALE.EN)
    await vi.waitFor(() => expect(render()).not.toContain(LOAD_ERROR))
  })

  it('changes even when the choice cannot be saved', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const full = new Error('Full')
    const { chooseLocale, render } = await openApp({ setItem: () => { throw full } })
    chooseLocale(LOCALE.RU)
    await vi.waitFor(() => expect(render()).toContain(RUSSIAN_TITLE))
    expect(logged).toHaveBeenCalledWith(full)
  })
})
