import { useLingui } from '@lingui/react'
import { getParseErrorMessage } from '@/lib/translated-error'

export function InputError({ error, role }: { error: unknown; role?: 'alert' }) {
  const { i18n } = useLingui()
  return <p className="input-error" role={role}>{getParseErrorMessage(error, i18n)}</p>
}
