import { describe, expect, it } from 'vitest'
import { formatDecimal, formatFrames, formatMilliseconds } from './format'
import { DEFAULT_LOCALE, detectLocale, LOCALE } from './locale'
import { messages as englishMessages } from './locales/en.po'
import { messages } from './locales/ru.po'
import { DEFAULT_I18N, loadI18n } from './messages'

function getPlaceholders(message: unknown): string[] {
  if (Array.isArray(message)) return message.flatMap((part) => Array.isArray(part) ? [String(part[0]), ...part.slice(1).flatMap((nested) => getPlaceholders(nested))] : [])
  return typeof message === 'object' && message !== null ? Object.values(message).flatMap((nested) => getPlaceholders(nested)) : []
}

describe('detectLocale', () => {
  it('uses the first supported language of the browser', () => {
    expect(detectLocale(['ru-RU', 'en-US'])).toBe(LOCALE.RU)
    expect(detectLocale(['de-DE', 'RU'])).toBe(LOCALE.RU)
    expect(detectLocale(['en-GB', 'ru'])).toBe(LOCALE.EN)
    expect(detectLocale(['de'])).toBe(DEFAULT_LOCALE)
    expect(detectLocale([])).toBe(DEFAULT_LOCALE)
  })
})

describe('format', () => {
  it('uses the plural forms and the decimal separator of the language', async () => {
    const russian = await loadI18n(LOCALE.RU)
    expect([1, 2, 5, 11, 21, 22, 1.5].map((value) => formatFrames(russian, value))).toEqual(['1 кадр', '2 кадра', '5 кадров', '11 кадров', '21 кадр', '22 кадра', '1,5 кадра'])
    expect([1, 2, 21].map((value) => formatFrames(DEFAULT_I18N, value))).toEqual(['1 frame', '2 frames', '21 frames'])
    expect(formatDecimal(russian, 1234.5, 2)).toBe('1234,50')
    expect(formatDecimal(DEFAULT_I18N, 1234.5, 2)).toBe('1234.50')
  })

  it('shows no minus sign for a value that rounds to zero', () => {
    expect([-0.3, -0.6, 0.3].map((value) => formatMilliseconds(DEFAULT_I18N, value))).toEqual(['0 ms', '-1 ms', '0 ms'])
  })
})

describe('English messages', () => {
  it('have a text instead of the key that extraction fills in', () => {
    expect(Object.entries(englishMessages).filter(([id, message]) => [message].flat().join('') === id)).toEqual([])
  })
})

describe('Russian messages', () => {
  it('use every placeholder of the English ones', () => {
    const getUsed = (message: unknown) => [...new Set(getPlaceholders(message))].sort()
    for (const [id, message] of Object.entries(englishMessages)) expect(getUsed(messages[id]), JSON.stringify(message)).toEqual(getUsed(message))
  })

  it('leave only names in Latin letters', () => {
    const texts = Object.values(messages).map((message) => [message].flat().filter((part) => typeof part === 'string').join(''))
    expect(texts.filter((text) => /[a-z]/i.test(text) && !/[а-яё]/i.test(text)).sort()).toEqual(['Leverless', 'WASD'])
  })
})
