import type { I18n, MessageDescriptor } from '@lingui/core'
import { DEFAULT_I18N } from '@/i18n/messages'

export type ErrorText = MessageDescriptor | ((i18n: I18n) => string)

function describe(i18n: I18n, text: ErrorText, line: number | undefined): string {
  const message = typeof text === 'function' ? text(i18n) : i18n.t(text)
  return line === undefined ? message : i18n.t('error.atLine', { line, message })
}

export class TranslatedError extends Error {
  constructor(private readonly text: ErrorText, private readonly line?: number) {
    super(describe(DEFAULT_I18N, text, line))
  }

  describe(i18n: I18n): string {
    return describe(i18n, this.text, this.line)
  }
}

export function getParseErrorMessage(error: unknown, i18n: I18n): string {
  if (error instanceof TranslatedError) return error.describe(i18n)
  return error instanceof Error ? error.message : i18n.t('error.unparsedInput')
}
