import { useCallback, useMemo } from 'react'
import { PLAYBACK_EDITOR_ACTION_CREATORS, reducePlaybackSections } from './section-updates'
import type { PlaybackEditorAction } from './section-updates'
import type { InputSequence } from './types'
import type { SectionsChange } from './use-playback-sections'

export type SectionEditorActions = {
  addMixupOption: (mixupId: number) => void
  addSequence: () => void
  convertSequenceToMixup: (sequenceId: number) => void
  removeBlock: (blockId: number) => void
  removeMixup: (mixupId: number) => void
  removeMixupOption: (mixupId: number, optionId: number) => void
  removeSection: () => void
  setDescription: (description: string) => void
  setLoopCount: (loopCount: number) => void
  updateMixupDescription: (mixupId: number, description: string) => void
  updateMixupOptionSequence: (mixupId: number, optionId: number, update: (sequence: InputSequence) => InputSequence) => void
  updateMixupOptionWeight: (mixupId: number, optionId: number, weight: number) => void
  updateSequence: (sequenceId: number, update: (sequence: InputSequence) => InputSequence) => void
}

export function useSectionEditorActions(sectionId: number, onSectionsChange: SectionsChange): SectionEditorActions {
  const dispatch = useCallback((action: PlaybackEditorAction) => {
    onSectionsChange((sections) => reducePlaybackSections(sections, action))
  }, [onSectionsChange])

  return useMemo<SectionEditorActions>(() => ({
    addMixupOption: (mixupId) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.addMixupOption(sectionId, mixupId)),
    addSequence: () => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.addSequence(sectionId)),
    convertSequenceToMixup: (sequenceId) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.convertSequenceToMixup(sectionId, sequenceId)),
    removeBlock: (blockId) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.removeBlock(sectionId, blockId)),
    removeMixup: (mixupId) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.removeMixup(sectionId, mixupId)),
    removeMixupOption: (mixupId, optionId) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.removeMixupOption(sectionId, mixupId, optionId)),
    removeSection: () => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.removeSection(sectionId)),
    setDescription: (description) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.setSectionDescription(sectionId, description)),
    setLoopCount: (loopCount) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.setSectionLoopCount(sectionId, loopCount)),
    updateMixupDescription: (mixupId, description) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.setMixupDescription(sectionId, mixupId, description)),
    updateMixupOptionSequence: (mixupId, optionId, update) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.updateMixupOptionSequence(sectionId, mixupId, optionId, update)),
    updateMixupOptionWeight: (mixupId, optionId, weight) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.setMixupOptionWeight(sectionId, mixupId, optionId, weight)),
    updateSequence: (sequenceId, update) => dispatch(PLAYBACK_EDITOR_ACTION_CREATORS.updateSequence(sectionId, sequenceId, update)),
  }), [dispatch, sectionId])
}
