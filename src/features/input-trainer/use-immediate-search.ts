import { useNavigate } from '@tanstack/react-router'
import { useCallback, useMemo, useState } from 'react'
import type { DrillSearch } from './drill-options'

// Keep controlled fields from reverting while the router updates.
export function useImmediateSearch(search: DrillSearch) {
  const navigate = useNavigate()
  const [pending, setPending] = useState<{ base: DrillSearch; update: DrillSearch }>()
  const shown = useMemo(() => pending?.base === search ? { ...search, ...pending.update } : search, [pending, search])
  const updateSearch = useCallback((update: DrillSearch) => {
    setPending((current) => ({ base: search, update: current?.base === search ? { ...current.update, ...update } : update }))
    void navigate({ to: '.', search: (current) => ({ ...current, ...update }), replace: true })
  }, [navigate, search])
  return { search: shown, updateSearch }
}
