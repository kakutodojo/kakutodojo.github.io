import { describe, expect, it } from 'vitest'
import { LOCALE } from '@/i18n/locale'
import { DEFAULT_I18N, loadI18n } from '@/i18n/messages'
import { expandMacroStepEntries } from './eddieinput-macros'
import { parsePlaybackConfig } from './playback-config'
import { getParseErrorMessage } from './translated-error'

function getError(run: () => unknown): unknown {
  try {
    run()
  } catch (error) {
    return error
  }
  throw new Error('Expected an error.')
}

describe('errors that the user sees', () => {
  it('are shown in the current language', async () => {
    const ru = await loadI18n(LOCALE.RU)
    const loop = getError(() => parsePlaybackConfig('config.json\nloop 0'))
    expect(getParseErrorMessage(loop, DEFAULT_I18N)).toBe('Line 2: Loop counts must be positive integers.')
    expect(getParseErrorMessage(loop, ru)).toMatch(/^Строка 2: /)

    const macro = getError(() => expandMacroStepEntries('A', { A: 'A' }))
    expect(macro).toHaveProperty('message', 'Macro “A” references itself.')
    expect(getParseErrorMessage(macro, ru)).toContain('«A»')
  })

  it('fall back to the message of other errors', async () => {
    const ru = await loadI18n(LOCALE.RU)
    expect(getParseErrorMessage(new Error('Broken.'), ru)).toBe('Broken.')
    expect(getParseErrorMessage('broken', ru)).toBe('Не удалось разобрать ввод.')
  })
})
