import { describe, expect, it } from 'vitest'
import { PLAYBACK_BLOCK_KIND } from './constants'
import { PLAYBACK_EDITOR_ACTION, PLAYBACK_EDITOR_ACTION_CREATORS, reducePlaybackSections } from './section-updates'
import type { InputSection, InputSequence, MixupBlock } from './types'

const INITIAL_SECTIONS: InputSection[] = [{
  id: 1,
  description: '',
  loopCount: 1,
  blocks: [{ kind: PLAYBACK_BLOCK_KIND.sequence, sequence: { id: 1, description: '', source: 'LP', loops: 1 } }],
}]

function getMixup(sections: InputSection[]) {
  return sections[0]!.blocks[0]! as MixupBlock
}

describe('reducePlaybackSections', () => {
  it('creates the supported editor actions', () => {
    const update = (sequence: InputSequence) => sequence
    const actions = [
      PLAYBACK_EDITOR_ACTION_CREATORS.addMixupOption(1, 1),
      PLAYBACK_EDITOR_ACTION_CREATORS.addSection(),
      PLAYBACK_EDITOR_ACTION_CREATORS.addSequence(1),
      PLAYBACK_EDITOR_ACTION_CREATORS.clearSequenceSources(),
      PLAYBACK_EDITOR_ACTION_CREATORS.convertSequenceToMixup(1, 1),
      PLAYBACK_EDITOR_ACTION_CREATORS.removeBlock(1, 1),
      PLAYBACK_EDITOR_ACTION_CREATORS.removeMixup(1, 1),
      PLAYBACK_EDITOR_ACTION_CREATORS.removeMixupOption(1, 1, 1),
      PLAYBACK_EDITOR_ACTION_CREATORS.removeSection(1),
      PLAYBACK_EDITOR_ACTION_CREATORS.setMixupDescription(1, 1, 'Description'),
      PLAYBACK_EDITOR_ACTION_CREATORS.setMixupOptionWeight(1, 1, 1, 1),
      PLAYBACK_EDITOR_ACTION_CREATORS.setSectionDescription(1, 'Description'),
      PLAYBACK_EDITOR_ACTION_CREATORS.setSectionLoopCount(1, 1),
      PLAYBACK_EDITOR_ACTION_CREATORS.updateMixupOptionSequence(1, 1, 1, update),
      PLAYBACK_EDITOR_ACTION_CREATORS.updateSequence(1, 1, update),
    ]

    expect(actions.map((action) => action.type)).toEqual(Object.values(PLAYBACK_EDITOR_ACTION))
  })

  it('adds, updates, and removes sections and sequence blocks', () => {
    const withSection = reducePlaybackSections(INITIAL_SECTIONS, { type: PLAYBACK_EDITOR_ACTION.addSection })
    const withSequence = reducePlaybackSections(withSection, { type: PLAYBACK_EDITOR_ACTION.addSequence, sectionId: 1 })
    const described = reducePlaybackSections(withSequence, { type: PLAYBACK_EDITOR_ACTION.setSectionDescription, sectionId: 1, description: 'Approach' })
    const withoutSequence = reducePlaybackSections(described, { type: PLAYBACK_EDITOR_ACTION.removeBlock, sectionId: 1, blockId: 2 })
    const withoutSection = reducePlaybackSections(withoutSequence, { type: PLAYBACK_EDITOR_ACTION.removeSection, sectionId: 2 })

    expect(withSequence[0]!.blocks).toHaveLength(2)
    expect(described[0]!.description).toBe('Approach')
    expect(withoutSequence[0]!.blocks).toHaveLength(1)
    expect(withoutSection).toHaveLength(1)
  })

  it('manages mixup options and collapses a one-option mixup', () => {
    const mixup = reducePlaybackSections(INITIAL_SECTIONS, {
      type: PLAYBACK_EDITOR_ACTION.convertSequenceToMixup,
      sectionId: 1,
      sequenceId: 1,
    })
    const described = reducePlaybackSections(mixup, {
      type: PLAYBACK_EDITOR_ACTION.setMixupDescription,
      sectionId: 1,
      mixupId: 1,
      description: 'Choose one',
    })
    const withOption = reducePlaybackSections(described, { type: PLAYBACK_EDITOR_ACTION.addMixupOption, sectionId: 1, mixupId: 1 })
    const weighted = reducePlaybackSections(withOption, {
      type: PLAYBACK_EDITOR_ACTION.setMixupOptionWeight,
      sectionId: 1,
      mixupId: 1,
      optionId: 3,
      weight: 4,
    })
    const withoutFirstOption = reducePlaybackSections(weighted, {
      type: PLAYBACK_EDITOR_ACTION.removeMixupOption,
      sectionId: 1,
      mixupId: 1,
      optionId: 1,
    })
    const collapsed = reducePlaybackSections(withoutFirstOption, {
      type: PLAYBACK_EDITOR_ACTION.removeMixupOption,
      sectionId: 1,
      mixupId: 1,
      optionId: 2,
    })
    const removed = reducePlaybackSections(mixup, { type: PLAYBACK_EDITOR_ACTION.removeMixup, sectionId: 1, mixupId: 1 })

    expect(getMixup(described).description).toBe('Choose one')
    expect(getMixup(weighted).options).toHaveLength(3)
    expect(getMixup(weighted).options[2]!.weight).toBe(4)
    expect(collapsed[0]!.blocks[0]!.kind).toBe(PLAYBACK_BLOCK_KIND.sequence)
    expect(removed[0]!.blocks[0]!.kind).toBe(PLAYBACK_BLOCK_KIND.sequence)
  })

  it('keeps loops exclusive between a section and its sequences', () => {
    const sectionWithLoop = reducePlaybackSections(INITIAL_SECTIONS, {
      type: PLAYBACK_EDITOR_ACTION.setSectionLoopCount,
      sectionId: 1,
      loopCount: 3,
    })
    const sequenceWithLoop = reducePlaybackSections(sectionWithLoop, {
      type: PLAYBACK_EDITOR_ACTION.updateSequence,
      sectionId: 1,
      sequenceId: 1,
      update: (sequence) => ({ ...sequence, loops: 2 }),
    })
    const mixup = reducePlaybackSections(INITIAL_SECTIONS, {
      type: PLAYBACK_EDITOR_ACTION.convertSequenceToMixup,
      sectionId: 1,
      sequenceId: 1,
    })
    const loopedSection = reducePlaybackSections(mixup, {
      type: PLAYBACK_EDITOR_ACTION.setSectionLoopCount,
      sectionId: 1,
      loopCount: 3,
    })
    const loopedSequence = reducePlaybackSections(loopedSection, {
      type: PLAYBACK_EDITOR_ACTION.updateMixupOptionSequence,
      sectionId: 1,
      mixupId: 1,
      optionId: 1,
      update: (sequence) => ({ ...sequence, loops: 2, source: 'MP' }),
    })
    const cleared = reducePlaybackSections(loopedSequence, { type: PLAYBACK_EDITOR_ACTION.clearSequenceSources })

    expect(sequenceWithLoop[0]!.loopCount).toBe(1)
    expect(getMixup(loopedSection).options.map((option) => option.sequence.loops)).toEqual([1, 1])
    expect(loopedSequence[0]!.loopCount).toBe(1)
    expect(getMixup(loopedSequence).options[0]!.sequence).toMatchObject({ loops: 2, source: 'MP' })
    expect(getMixup(cleared).options.map((option) => option.sequence.source)).toEqual(['', ''])
  })

  it('moves a removed loop description to the first block', () => {
    const loopedSection: InputSection[] = [{
      id: 1,
      description: 'Section description',
      loopCount: 2,
      blocks: [{ kind: PLAYBACK_BLOCK_KIND.sequence, sequence: { id: 1, description: 'Sequence description', source: 'LP', loops: 1 } }],
    }]

    const sections = reducePlaybackSections(loopedSection, {
      type: PLAYBACK_EDITOR_ACTION.setSectionLoopCount,
      sectionId: 1,
      loopCount: 1,
    })

    expect(sections[0]).toMatchObject({
      description: '',
      loopCount: 1,
      blocks: [{ sequence: { description: 'Section description\nSequence description' } }],
    })

    const mixup = reducePlaybackSections(INITIAL_SECTIONS, {
      type: PLAYBACK_EDITOR_ACTION.convertSequenceToMixup,
      sectionId: 1,
      sequenceId: 1,
    })
    const describedMixup = reducePlaybackSections(mixup, {
      type: PLAYBACK_EDITOR_ACTION.setSectionDescription,
      sectionId: 1,
      description: 'Mixup section description',
    })
    const collapsedMixup = reducePlaybackSections(reducePlaybackSections(describedMixup, {
      type: PLAYBACK_EDITOR_ACTION.setSectionLoopCount,
      sectionId: 1,
      loopCount: 2,
    }), {
      type: PLAYBACK_EDITOR_ACTION.setSectionLoopCount,
      sectionId: 1,
      loopCount: 1,
    })

    expect(getMixup(collapsedMixup).description).toBe('Mixup section description')
  })

  it('leaves blocks unchanged when an action targets the wrong block kind', () => {
    const sequenceActions = [
      { type: PLAYBACK_EDITOR_ACTION.addMixupOption, sectionId: 1, mixupId: 1 },
      { type: PLAYBACK_EDITOR_ACTION.removeMixup, sectionId: 1, mixupId: 1 },
      { type: PLAYBACK_EDITOR_ACTION.removeMixupOption, sectionId: 1, mixupId: 1, optionId: 1 },
      { type: PLAYBACK_EDITOR_ACTION.setMixupDescription, sectionId: 1, mixupId: 1, description: 'Ignored' },
    ] as const
    const mixup = reducePlaybackSections(INITIAL_SECTIONS, {
      type: PLAYBACK_EDITOR_ACTION.convertSequenceToMixup,
      sectionId: 1,
      sequenceId: 1,
    })
    const unchangedMixup = reducePlaybackSections(mixup, {
      type: PLAYBACK_EDITOR_ACTION.updateSequence,
      sectionId: 1,
      sequenceId: 1,
      update: (sequence) => ({ ...sequence, source: 'Ignored' }),
    })

    expect(sequenceActions.reduce((sections, action) => reducePlaybackSections(sections, action), INITIAL_SECTIONS)).toEqual(INITIAL_SECTIONS)
    expect(unchangedMixup).toEqual(mixup)
  })
})
