import { useMemo } from 'react'
import { createCommandNotation } from '@/lib/notation-format'
import { mirrorNotationProfile, NOTATION_PROFILES } from '@/lib/notation-profiles'
import { useInputTrainer } from './components/input-trainer-context'
import { DRILL_SIDE, type DrillSide } from './drill-options'

export function useSideNotation(side: DrillSide) {
  const { scheme, notation, settings: { notationProfile } } = useInputTrainer()
  return useMemo(() => {
    if (side === DRILL_SIDE.P1) return notation
    const profile = mirrorNotationProfile(NOTATION_PROFILES[notationProfile], scheme.directionNotation)
    return createCommandNotation(profile, scheme)
  }, [notation, notationProfile, scheme, side])
}
