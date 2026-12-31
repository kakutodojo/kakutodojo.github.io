import { describe, expect, it } from 'vitest'
import { DIRECTION_STEP } from '@/engine/implementations/2d/directions'
import { gradeOffset } from '@/engine/observers/graders'
import { INPUT_PART } from '@/engine/observers/input-quality-parts'
import { DEFAULT_I18N } from '@/i18n/messages'
import { createCommandNotation } from '@/lib/notation-format'
import { NOTATION_PROFILES } from '@/lib/notation-profiles'
import { describeStage } from './stage-details'

const NOTATION = createCommandNotation(NOTATION_PROFILES.arrows, { actions: ['LP', 'LK', 'A'] })
const SPAN = { startTick: 1, endTick: 1 }
const STAGE = { stage: 0, completed: true, parts: [], strayDirections: [] }

describe('describeStage', () => {
  it('shows frames next to real time', () => {
    const parts = [{ part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN, DIRECTION_STEP.DOWN_FORWARD], ...gradeOffset(0), span: SPAN }, { part: INPUT_PART.BUTTON, inputs: ['LP'], ...gradeOffset(0), span: SPAN }] as const
    expect(describeStage({ ...STAGE, parts: [...parts], motionFrames: 3, durationMs: 41.6 }, NOTATION, DEFAULT_I18N)).toEqual(['Took 3 frames · 42 ms', 'Every input on its ideal frame'])
  })

  it('measures a cancelled move', () => {
    const describe = (offsetFrames: number) => describeStage({ ...STAGE, parts: [{ part: INPUT_PART.CANCELLED_MOVE, inputs: ['LP', 'LK'], ...gradeOffset(offsetFrames), span: SPAN }] }, NOTATION, DEFAULT_I18N)
    expect(describe(0)).toEqual(['Canceled as early as possible'])
    expect(describe(2)).toEqual(['LP+LK active 2 frames longer than needed'])
  })

  it('names transitions and repeated taps', () => {
    expect(describeStage({
      ...STAGE,
      parts: [
        { part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN_FORWARD, DIRECTION_STEP.FORWARD], ...gradeOffset(2), span: SPAN },
        { part: INPUT_PART.BUTTON, inputs: ['LP'], ...gradeOffset(-1), span: SPAN },
        { part: INPUT_PART.CHORD, inputs: ['LP', 'LK'], ...gradeOffset(1), span: SPAN },
        { part: INPUT_PART.HOLD, inputs: ['LP'], ...gradeOffset(4), span: SPAN },
        { part: INPUT_PART.STAGE_GAP, inputs: [], ...gradeOffset(3), span: SPAN },
      ],
      firstHold: { step: DIRECTION_STEP.DOWN, frames: 8 },
      openHold: { step: DIRECTION_STEP.FORWARD, frames: 18, isGraded: false },
      strayDirections: [{ step: DIRECTION_STEP.UP, tick: 4, frames: 1 }],
      gapFromPrevious: 12,
      gapMarginFrames: 2,
    }, NOTATION, DEFAULT_I18N)).toEqual([
      '↓ held 8 frames first', '→ held 18 frames (not graded)', '↘ to → 2 frames slow', 'LP 1 frame early', 'LP+LK 1 frame apart', 'Hold of LP 4 frames longer than needed',
      'Follow-up 3 frames late', 'Stray ↑ for 1 frame', '12 frames after the part before', '2 frames to spare',
    ])

    expect(describeStage({ ...STAGE, openHold: { step: DIRECTION_STEP.FORWARD, frames: 18, isGraded: true } }, NOTATION, DEFAULT_I18N).join(' ')).not.toContain('not graded')

    expect(describeStage({
      ...STAGE,
      parts: [{ part: INPUT_PART.REPEATED_TAP, inputs: [DIRECTION_STEP.FORWARD], ...gradeOffset(2), span: SPAN }],
    }, NOTATION, DEFAULT_I18N)).toEqual(['Second → 2 frames late'])

    expect(describeStage({
      ...STAGE,
      parts: [
        { part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN, DIRECTION_STEP.DOWN_FORWARD], ...gradeOffset(-1), span: SPAN },
        { part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN_FORWARD, DIRECTION_STEP.DOWN_FORWARD], ...gradeOffset(2), span: SPAN },
        { part: INPUT_PART.REPEATED_TAP, inputs: [DIRECTION_STEP.FORWARD], ...gradeOffset(-1), span: SPAN },
      ],
    }, NOTATION, DEFAULT_I18N)).toEqual([
      '↓ to ↘ 1 frame early',
      'Motion 2 frames slow after ↘',
      'Second → 1 frame early',
    ])
  })
})
