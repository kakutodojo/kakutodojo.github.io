import { createLink } from '@tanstack/react-router'
import type { ComponentPropsWithRef, ReactNode } from 'react'

export function PageNavigation({ children }: { children: ReactNode }) {
  return <nav className="page-navigation" aria-label="Page navigation">{children}</nav>
}

export const BackLink = createLink(function BackAnchor({ children, ...props }: ComponentPropsWithRef<'a'>) {
  return <a {...props} className="back-link"><span aria-hidden="true">←</span>{children}</a>
})
