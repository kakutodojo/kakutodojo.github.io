import { describe, expect, it } from 'vitest'
import { DIRECTION_STEP } from '@/engine/implementations/2d/directions'
import { LENIENCY } from '@/engine/implementations/2d/sequence/leniency'
import { INPUT_PART } from '@/engine/observers/input-quality-parts'
import { DEFAULT_I18N } from '@/i18n/messages'
import { createCommandNotation } from '@/lib/notation-format'
import { NOTATION_PROFILES } from '@/lib/notation-profiles'
import { describeStage } from './stage-details'

const NOTATION = createCommandNotation(NOTATION_PROFILES.arrows, { actions: ['LP', 'LK', 'A'] })
const STAGE = { stage: 0, completed: true, parts: [], strayDirections: [] }

describe('describeStage', () => {
  it('shows frames next to real time', () => {
    const parts = [{ part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN, DIRECTION_STEP.DOWN_FORWARD], offsetFrames: 0 }, { part: INPUT_PART.BUTTON, inputs: ['LP'], offsetFrames: 0 }] as const
    expect(describeStage({ ...STAGE, parts: [...parts], motionFrames: 3, durationMs: 41.6 }, NOTATION, DEFAULT_I18N)).toEqual(['Took 3 frames · 42 ms', 'Every input on its ideal frame'])
  })

  it('measures a cancelled move', () => {
    const describe = (offsetFrames: number) => describeStage({ ...STAGE, parts: [{ part: INPUT_PART.CANCELLED_MOVE, inputs: ['LP', 'LK'], offsetFrames }] }, NOTATION, DEFAULT_I18N)
    expect(describe(0)).toEqual(['Canceled as early as possible'])
    expect(describe(2)).toEqual(['LP+LK active 2 frames longer than needed'])
  })

  it('names transitions, repeated taps, and leniencies', () => {
    expect(describeStage({
      ...STAGE,
      parts: [
        { part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN_FORWARD, DIRECTION_STEP.FORWARD], offsetFrames: 2 },
        { part: INPUT_PART.BUTTON, inputs: ['LP'], offsetFrames: -1 },
        { part: INPUT_PART.CHORD, inputs: ['LP', 'LK'], offsetFrames: 1 },
        { part: INPUT_PART.HOLD, inputs: ['LP'], offsetFrames: 4 },
        { part: INPUT_PART.STAGE_GAP, inputs: [], offsetFrames: 3 },
      ],
      firstHold: { step: DIRECTION_STEP.DOWN, frames: 8 },
      strayDirections: [{ step: DIRECTION_STEP.UP, tick: 4, frames: 1 }],
      gapFromPrevious: 12,
      gapMarginFrames: 2,
    }, NOTATION, DEFAULT_I18N)).toEqual([
      '↓ held 8 frames first', '↘ to → 2 frames slow', 'LP 1 frame early', 'LP+LK 1 frame apart', 'Hold of LP 4 frames longer than needed',
      'Follow-up 3 frames late', 'Stray ↑ for 1 frame', '12 frames after the part before', '2 frames to spare',
    ])

    expect(describeStage({
      ...STAGE,
      parts: [{ part: INPUT_PART.REPEATED_TAP, inputs: [DIRECTION_STEP.FORWARD], offsetFrames: 2 }],
    }, NOTATION, DEFAULT_I18N)).toEqual(['Second → 2 frames late'])

    expect(describeStage({
      ...STAGE,
      parts: [
        { part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN, DIRECTION_STEP.DOWN_FORWARD], offsetFrames: -1 },
        { part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN_FORWARD, DIRECTION_STEP.DOWN_FORWARD], offsetFrames: 2 },
        { part: INPUT_PART.REPEATED_TAP, inputs: [DIRECTION_STEP.FORWARD], offsetFrames: -1 },
      ],
    }, NOTATION, DEFAULT_I18N)).toEqual([
      '↓ to ↘ 1 frame early',
      'Motion 2 frames slow after ↘',
      'Second → 1 frame early',
    ])
  })

  it('reports leniency instead of claiming every input was on its ideal frame', () => {
    expect(describeStage({
      ...STAGE,
      parts: [{ part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN, DIRECTION_STEP.FORWARD], offsetFrames: 0 }, { part: INPUT_PART.BUTTON, inputs: ['A'], offsetFrames: 0 }],
      leniencyUsed: [LENIENCY.SKIPPED_DIAGONAL],
    }, NOTATION, DEFAULT_I18N)).toEqual(['Skipped a diagonal (accepted)'])
  })
})
