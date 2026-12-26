import { useLingui } from '@lingui/react'
import { createLink } from '@tanstack/react-router'
import type { ComponentPropsWithRef, ReactNode } from 'react'

export function PageNavigation({ children }: { children: ReactNode }) {
  const { i18n } = useLingui()
  return <nav className="page-navigation" aria-label={i18n.t('common.pageNavigation')}>{children}</nav>
}

export const BackLink = createLink(function BackAnchor({ children, ...props }: ComponentPropsWithRef<'a'>) {
  return <a {...props} className="back-link"><span aria-hidden="true">←</span>{children}</a>
})
