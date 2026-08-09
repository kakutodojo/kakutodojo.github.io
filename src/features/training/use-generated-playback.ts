import { useMemo } from 'react'
import { generatePlayback } from './playback-generation'
import type { Game, InputScheme, InputSection } from './types'

export function useGeneratedPlayback(game: Game | undefined, scheme: InputScheme | undefined, macros: Record<string, string>, sections?: InputSection[]) {
  return useMemo(() => {
    if (!game || !scheme) return undefined
    return generatePlayback(game, scheme, macros, sections)
  }, [game, macros, scheme, sections])
}
