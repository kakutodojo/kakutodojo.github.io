import { describe, expect, it } from 'vitest'
import { DEFAULT_I18N } from '@/i18n/messages'
import { AXIS_NEGATIVE, AXIS_POSITIVE, INPUT_EDGE_KIND, INPUT_EDGE_SOURCE, MATCHED_INPUT_KIND, type InputSourceHold } from '@/engine'
import { createDrill } from './drill-session'
import { resolveDrillOptions } from './drill-options'
import { BUTTON_GAP_RESULT, getAttemptTiming, getButtonGapResult, getTimingStats } from './input-timing'
import { describeAttemptTiming, describeTimingStats } from './timing-text'
import { resolveTrainerSettings } from './trainer-settings'
import { TEST_INPUT_READER } from '@tests/games'

const SCHEME = { actions: ['LP', 'MP', 'LK', 'MK'], buttonAliases: { P: ['LP', 'MP'], K: ['LK', 'MK'] } }
const CONTROLS = ['down', 'left', 'right', 'up']
const ATTEMPT = { frames: [], goTick: 0, endTick: 0, inputDelayFrames: 0, startMs: 0, closedMs: 500 }

function getTiming(input: string, entries: readonly [input: string, startMs: number, endMs?: number][], { facing = AXIS_POSITIVE, hasCancelledMove = false, attempt = ATTEMPT, analysis }: {
  facing?: typeof AXIS_POSITIVE | typeof AXIS_NEGATIVE
  hasCancelledMove?: boolean
  attempt?: Parameters<typeof getAttemptTiming>[0]['attempt']
  analysis?: Parameters<typeof getAttemptTiming>[0]['analysis']
} = {}) {
  const options = resolveDrillOptions({}, resolveTrainerSettings(undefined, {}), {})
  const { goal } = createDrill({ exercise: { id: 'test', name: 'Test', input }, scheme: SCHEME, game: { inputReader: TEST_INPUT_READER }, options })
  const holds = entries.map(([id, startMs, endMs]): InputSourceHold => ({
    sourceId: id, startMs, endMs, source: INPUT_EDGE_SOURCE.EVENT,
    inputs: [{ input: id, inputKind: CONTROLS.includes(id) ? INPUT_EDGE_KIND.CONTROL : INPUT_EDGE_KIND.BUTTON }],
  }))
  return getAttemptTiming({ goal, attempt, holds, facing, hasCancelledMove, analysis })
}

describe('getAttemptTiming', () => {
  it('measures the diagonal and the button of a fireball', () => {
    expect(getTiming('236P', [['down', 10, 60], ['right', 40], ['LP', 70, 120]])).toEqual({
      buttonGap: undefined, buttonDelayMs: 10, overlaps: [{ controls: ['down', 'right'], overlapMs: 20 }],
    })
    expect(getTiming('236P', [['down', 10, 60], ['left', 40], ['LP', 55, 120]], { facing: AXIS_NEGATIVE })).toMatchObject({
      buttonDelayMs: -5, overlaps: [{ controls: ['down', 'left'], overlapMs: 20 }],
    })
    expect(getTiming('236P', [['down', 10, 40], ['right', 48], ['LP', 50]]).overlaps, 'no diagonal').toEqual([{ controls: ['down', 'right'], overlapMs: -8 }])
  })

  it('measures both diagonals of a half circle, and none for a motion that ends on one', () => {
    const halfCircle = getTiming('63214P', [['right', 10, 60], ['down', 40, 100], ['left', 85], ['LP', 101]])
    expect(halfCircle).toMatchObject({ buttonDelayMs: 1, overlaps: [{ overlapMs: 20 }, { overlapMs: 15 }] })
    expect(getTiming('623P', [['right', 10, 40], ['down', 50], ['right', 70], ['LP', 75]])).toEqual({ buttonGap: undefined, buttonDelayMs: 5, overlaps: [] })
  })

  it('measures two buttons that belong together', () => {
    const motion: [string, number, number?][] = [['down', 10, 60], ['right', 40]]
    expect(getTiming('236PP', [...motion, ['MP', 70, 100], ['LP', 82, 100]])).toMatchObject({ buttonGap: { gapMs: 12, first: 'MP', second: 'LP' }, buttonDelayMs: 10 })
    expect(getTiming('236PP', [...motion, ['MP', 70, 100], ['LP', 300, 320]]).buttonGap, 'too far apart to belong together').toBeUndefined()
    expect(getTiming('236P', [...motion, ['MP', 70, 100], ['LP', 82, 100]]).buttonGap, 'one button is enough').toBeUndefined()
    expect(getTiming('66MP+MK', [['MP', 10], ['MK', 12], ['right', 30, 40]], { hasCancelledMove: true })).toEqual({ buttonGap: { gapMs: 2, first: 'MP', second: 'MK' }, overlaps: [] })
  })

  it('measures a chord of three buttons from its first press to its last', () => {
    const timing = getTiming('LP+MP+LK', [['LP', 10], ['MP', 14], ['LK', 30]])
    expect(timing.buttonGap).toEqual({ gapMs: 20, first: 'LP', second: 'LK' })
    expect(getTiming('LP+MP+LK', [['LP', 10], ['MP', 14]]).buttonGap, 'one button is missing').toEqual({ gapMs: 4, first: 'LP', second: 'MP' })
  })

  it('times the button from the direction that ended the entered form', () => {
    const matched = ([['forward', 1], ['down', 2], ['forward', 4]] as const).map(([step, tick]) => ({ kind: MATCHED_INPUT_KIND.DIRECTION, stage: 0, step, tick, durationFrames: 1 }))
    const holds: [string, number, number?][] = [['right', 10, 30], ['down', 40, 90], ['right', 60], ['LP', 95]]
    expect(getTiming('623P', holds).buttonDelayMs).toBe(35)
    expect(getTiming('623P', holds, { analysis: { stage: 1, completed: true, matched, stageTimings: [] } }).buttonDelayMs).toBe(5)
  })

  it('times the button from the last direction that the motion needed', () => {
    const matched = ([['back', 1], ['down', 2], ['forward', 3], ['up-forward', 4]] as const).map(([step, tick]) => ({ kind: MATCHED_INPUT_KIND.DIRECTION, stage: 0, step, tick, durationFrames: 1 }))
    const optional = { kind: MATCHED_INPUT_KIND.DIRECTION, stage: 0, step: 'up', tick: 5, durationFrames: 1, optional: true as const }
    const holds: [string, number, number?][] = [['left', 10, 20], ['down', 25, 35], ['right', 40, 128], ['up', 60, 140], ['LP', 128]]
    expect(getTiming('6248P', holds, { analysis: { stage: 1, completed: true, matched: [...matched, optional], stageTimings: [] } }).buttonDelayMs).toBe(68)
  })

  it('leaves the motion of an earlier stage out of the last one', () => {
    const attempt = { ...ATTEMPT, endTick: 6, frames: [1, 2, 3, 4, 5, 6].map((tick) => ({ tick, endMs: tick * 50 })) }
    const holds: [string, number, number?][] = [['down', 10, 60], ['right', 40, 80], ['LP', 70, 90], ['down', 160, 210], ['right', 200, 290], ['LP', 220]]
    const analysis = { stage: 2, completed: true, matched: [], stageTimings: [{ startTick: 1, inputTick: 2, endTick: 2, holds: [] }] }
    expect(getTiming('236P > 236P', holds, { attempt }).overlaps).toHaveLength(2)
    expect(getTiming('236P > 236P', holds, { attempt, analysis }).overlaps).toEqual([{ controls: ['down', 'right'], overlapMs: 10 }])
  })

  it('ignores a direction entered after the attempt and clips held overlap to its end', () => {
    expect(getTiming('236P', [['down', 440, 480], ['LP', 490], ['right', 510]]).buttonDelayMs).toBeUndefined()
    expect(getTiming('236P', [['down', 440, 560], ['right', 460, 570], ['LP', 490]]).overlaps).toEqual([
      { controls: ['down', 'right'], overlapMs: 40 },
    ])
  })

  it('tells how far apart two taps were', () => {
    const timing = getTiming('236P', [['down', 35, 38], ['right', 41], ['LP', 45]])
    expect(timing.overlaps).toEqual([{ controls: ['down', 'right'], overlapMs: -3 }])
    expect(describeAttemptTiming(timing, undefined, DEFAULT_I18N)).toContain('Down + Right were never held together: 3 ms apart.')
  })

  it('counts directions that swap at the same moment as not held together', () => {
    const timing = getTiming('236P', [['down', 10, 40], ['right', 40], ['LP', 45]])
    expect(timing.overlaps).toEqual([{ controls: ['down', 'right'], overlapMs: 0 }])
    expect(describeAttemptTiming(timing, undefined, DEFAULT_I18N)).toContain('Down + Right were never held together: one was let go as the other was pressed.')
    expect(getTimingStats([timing], 1).overlaps[0]?.missedCount).toBe(1)
  })

  it('measures the diagonals of the shortcut that was entered', () => {
    const matched = ([['down-forward', 1], ['neutral', 2], ['down-forward', 3]] as const).map(([step, tick]) => ({ kind: MATCHED_INPUT_KIND.DIRECTION, stage: 0, step, tick, durationFrames: 1 }))
    const holds: [string, number, number?][] = [['down', 10, 30], ['right', 12, 32], ['down', 50, 90], ['right', 54], ['LP', 60]]
    expect(getTiming('623P', holds).overlaps).toEqual([])
    expect(getTiming('623P', holds, { analysis: { stage: 1, completed: true, matched, stageTimings: [] } }).overlaps).toEqual([
      { controls: ['down', 'right'], overlapMs: 18 }, { controls: ['down', 'right'], overlapMs: 36 },
    ])
  })

  it('leaves out a stage that the attempt never reached', () => {
    const analysis = { stage: 0, completed: false, matched: [], stageTimings: [] }
    const holds: [string, number, number?][] = [['down', 10, 60], ['right', 40, 80], ['LP', 70, 90]]
    expect(getTiming('236P > 236P', holds, { analysis })).toEqual({ overlaps: [] })
    expect(getTiming('236P > 236P', holds, { analysis: { ...analysis, stage: 1 } }).overlaps).toHaveLength(1)
  })
})

describe('getTimingStats', () => {
  it('tells how safe a gap between two buttons is', () => {
    expect([0, 16, 17, 33, 34].map((gapMs) => getButtonGapResult(gapMs, 1))).toEqual([
      BUTTON_GAP_RESULT.SAFE, BUTTON_GAP_RESULT.SAFE, BUTTON_GAP_RESULT.LUCKY, BUTTON_GAP_RESULT.LUCKY, BUTTON_GAP_RESULT.LATE,
    ])
  })

  it('sums up every attempt', () => {
    const controls = ['down', 'right'] as const
    const timings = [
      { buttonGap: { gapMs: 10, first: 'LP', second: 'MP' }, buttonDelayMs: 8, overlaps: [{ controls, overlapMs: 20 }] },
      { buttonGap: { gapMs: 30, first: 'LP', second: 'MP' }, buttonDelayMs: -4, overlaps: [{ controls, overlapMs: -6 }] },
      { overlaps: [] },
    ]
    const stats = getTimingStats(timings, 1)
    expect(stats.buttonGap).toMatchObject({ count: 2, average: 20, results: { safe: 1, lucky: 1, late: 0 } })
    expect(stats.buttonDelay).toMatchObject({ count: 2, average: 2, min: -4, max: 8 })
    expect(stats.overlaps).toMatchObject([{ controls, count: 2, average: 7 }])
    expect(describeTimingStats(stats, DEFAULT_I18N)).toEqual([
      'Gap between the two buttons: 1 × always works, 1 × works only sometimes.',
      'LP came first on 2 of 2 measured chords.',
      'The button came before the last direction on 1 of 2 measured reps.',
      'Down + Right had no overlap on 1 of 2 measured transitions.',
    ])
    expect(describeAttemptTiming(timings[1]!, 1, DEFAULT_I18N)).toEqual([
      'MP came 30 ms after LP: works only sometimes.',
      'The button came 4 ms before the last direction.',
      'Down + Right were never held together: 6 ms apart.',
    ])
    expect(getTimingStats([{ overlaps: [] }], 1)).toEqual({ buttonGap: undefined, buttonDelay: undefined, overlaps: [] })
  })
})
