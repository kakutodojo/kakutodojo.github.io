import { useCallback, useMemo } from 'react'
import { useShallow } from 'zustand/shallow'
import { useGeneratorStore } from '../../store/generator-store'
import { selectPlaybackSections } from '../../store/generator-store-selectors'
import { getDefaultSections } from './playback-generation'
import { PLAYBACK_EDITOR_ACTION, reducePlaybackSections } from './section-updates'
import type { Game, InputSection } from './types'

export type SectionsChange = (update: (sections: InputSection[]) => InputSection[]) => void

export function usePlaybackSections(game: Game | undefined) {
  const gameId = game?.id
  const selector = useMemo(() => selectPlaybackSections(gameId), [gameId])
  const { sections, setSections } = useGeneratorStore(useShallow(selector))

  const updateSections = useCallback<SectionsChange>((update) => {
    if (!gameId) return
    setSections((current) => ({ ...current, [gameId]: update(current[gameId] ?? getDefaultSections()) }))
  }, [gameId, setSections])

  const clearSequenceSources = useCallback(() => updateSections((current) => (
    reducePlaybackSections(current, { type: PLAYBACK_EDITOR_ACTION.clearSequenceSources })
  )), [updateSections])

  return { sections, updateSections, clearSequenceSources }
}
