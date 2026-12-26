import { describe, expect, it } from 'vitest'
import { DEFAULT_I18N } from '@/i18n/messages'
import { createCommandNotation } from '@/lib/notation-format'
import { NOTATION_PROFILES } from '@/lib/notation-profiles'
import { describeStage } from './stage-details'

const NOTATION = createCommandNotation(NOTATION_PROFILES.arrows, { actions: ['LP', 'LK'] })
const STAGE = { stage: 0, completed: true, parts: [], strayDirections: [] }

describe('describeStage', () => {
  it('shows frames next to real time', () => {
    const parts = [{ part: 'direction', inputs: ['down'], offsetFrames: 0 }, { part: 'button', inputs: ['LP'], offsetFrames: 0 }] as const
    expect(describeStage({ ...STAGE, parts: [...parts], motionFrames: 3, durationMs: 41.6 }, NOTATION, DEFAULT_I18N)).toEqual(['Took 3 frames · 42 ms', 'Every input on its ideal frame'])
  })

  it('measures a cancelled move', () => {
    const describe = (offsetFrames: number) => describeStage({ ...STAGE, parts: [{ part: 'cancelled-move', inputs: ['LP', 'LK'], offsetFrames }] }, NOTATION, DEFAULT_I18N)
    expect(describe(0)).toEqual(['Canceled as early as possible'])
    expect(describe(2)).toEqual(['LP+LK active 2 frames longer than needed'])
  })

  it('explains each offset', () => {
    expect(describeStage({
      ...STAGE,
      parts: [
        { part: 'direction', inputs: ['down-forward'], offsetFrames: 2 },
        { part: 'button', inputs: ['LP'], offsetFrames: -1 },
        { part: 'chord', inputs: ['LP', 'LK'], offsetFrames: 1 },
        { part: 'hold', inputs: ['LP'], offsetFrames: 4 },
        { part: 'stage-gap', inputs: [], offsetFrames: 3 },
      ],
      firstHold: { step: 'down', frames: 8 },
      strayDirections: [{ step: 'up', tick: 4, frames: 1 }],
      gapFromPrevious: 12,
      gapMarginFrames: 2,
    }, NOTATION, DEFAULT_I18N)).toEqual([
      '↓ held 8 frames first', '↘ held 2 frames too long', 'LP 1 frame early', 'LP+LK 1 frame apart', 'Hold of LP 4 frames longer than needed',
      'Follow-up 3 frames late', 'Stray ↑ for 1 frame', '12 frames after the part before', '2 frames to spare',
    ])
  })
})
