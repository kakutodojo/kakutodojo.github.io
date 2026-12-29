import { describe, expect, it } from 'vitest'
import { BUTTON_EDGE } from '@/engine'
import { DIRECTION_STEP } from '@/engine/implementations/2d/directions'
import { SEQUENCE_CHECK } from '@/engine/implementations/2d/sequence/checks'
import type { TargetAnalysis } from '@/engine/observers/input-analysis'
import {
  DIRECTION_PATTERN_KIND,
  SEQUENCE_COMMAND_KIND,
  type DirectionStepMatch,
  type SequenceCommand,
} from '@/engine/implementations/2d/sequence/command'
import type { SequenceReaderConfig } from '@/engine/implementations/2d/sequence/reader-config'
import { SEQUENCE_INPUT_READER_ID, sequenceInputReaderMetadata } from '@/engine/implementations/2d/sequence/composition'
import { createSequenceHarness, parseFrames, TEST_READER_CONFIG } from '@/engine/implementations/2d/sequence/test-harness'
import { moveInputToCommand, type MoveInputCommandOptions } from './move-input-to-command'

type ReadOptions = MoveInputCommandOptions & {
  config?: Partial<SequenceReaderConfig>
  minSampleTick?: number
  historyLimit?: number
}


function createReader(input: string | SequenceCommand, options: ReadOptions = {}) {
  const { config, minSampleTick, historyLimit, ...commandOptions } = options
  return createSequenceHarness({
    commands: [typeof input === 'string' ? moveInputToCommand(input, commandOptions) : input],
    ...(config ? { config } : {}),
    ...(minSampleTick === undefined ? {} : { minSampleTick }),
    ...(historyLimit === undefined ? {} : { historyLimit }),
  })
}

function read(input: string | SequenceCommand, frames: string, options: ReadOptions = {}) {
  const reader = createReader(input, options)
  let analysis: TargetAnalysis | undefined
  for (const frame of parseFrames(frames)) {
    analysis = reader.step(frame).analysis
    if (analysis.completed) break
  }
  return {
    tick: reader.tick(),
    completed: analysis?.completed,
    missed: analysis?.missed,
    earlyInputs: analysis?.earlyInputs,
    totalFrames: analysis?.totalFrames,
    matched: analysis?.matched ?? [],
  }
}

function missedCheck(check: string, tick: number, actual: number, allowed: number) {
  return expect.objectContaining({ check, tick, actual, allowed })
}

function directionCommand(...steps: DirectionStepMatch[]): SequenceCommand {
  return {
    id: 'directions',
    kind: SEQUENCE_COMMAND_KIND,
    stages: [{ directions: { kind: DIRECTION_PATTERN_KIND.SEQUENCE, steps } }],
  }
}

describe('choosing between candidates', () => {
  it('uses a valid press after a stray one', () => {
    expect(read('236P', '5+P 2-P 3 6+P').completed).toBe(true)
    expect(read('236P', '5+LP 2-LP 3 5 6+HP', { buttonAliases: { P: ['LP', 'HP'] } }).completed).toBe(true)
    expect(read('LP > HP', '5+LP 5-LP 5+LP 5-LP 5*3 5+HP', { stageGaps: [undefined, { min: 2, max: 5 }] }).completed).toBe(true)
  })

  it('reports how early or late the button was', () => {
    expect(read('236P', '5+P 2-P 3 6')).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.BUTTON_WINDOW, 4, -3, 0)] })
    expect(read('236P', '2 3 6 5*10 5+P', { config: { lateButtonFrames: 8 } })).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.BUTTON_WINDOW, 14, 11, 8)] })
  })

  it('times the button against the latest completed motion', () => {
    expect(read('236P', '2 3 6 5*15 2 3 6+P').completed).toBe(true)
    expect(read('[4]6P', '4*10 6 5*8 4*10 6+P', { chargeDurations: 10 }).completed).toBe(true)
    expect(read('632146P', '6 2 4 8 5*15 6 2 4 8+P', { rotation: true }).completed).toBe(true)
    expect(read('236P', '2 3 6*10 6+P')).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.BUTTON_WINDOW, 13, 10, 3)] })
  })

  it('reads a listed form, and a motion with a stray direction', () => {
    expect(read('236P', '2 6+P', { alternatives: ['26'] }).completed).toBe(true)
    expect(read('236P', '2 6 3 6+P').completed).toBe(true)
  })

  it('keeps an alternative alive while another one fails', () => {
    expect(read('623P', '6 5*10 3 2 3+P', { alternatives: ['323'] }).completed).toBe(true)
    expect(read('623P', '6 2 3 5 2 3 3+P', { alternatives: ['323'] }).completed).toBe(true)
    expect(read('LP > 236P', '5+LP 5-LP 4 1*3 2 3 6+P', {
      alternatives: [undefined, ['41236']],
      stageGaps: { max: 8 },
    }).completed).toBe(true)
  })

  it('stays fast when a long chain is mashed without its last button', () => {
    const repeatedStages = 10
    const mashRepeats = 19
    const runtimeBudgetMs = 150
    const reader = createReader([...Array.from({ length: repeatedStages }, () => 'P'), 'K'].join(' > '))
    const mash = parseFrames('5+P 5-P')
    for (let count = 0; count < mashRepeats; count += 1) reader.run(mash)
    const start = performance.now()
    reader.run(mash)
    expect(performance.now() - start).toBeLessThan(runtimeBudgetMs)
  })
})

describe('rotations', () => {
  it('starts over after a 180 degree jump', () => {
    expect(read('632146P', '6 4 6 4+P', { rotation: true }).completed).toBe(false)
    expect(read('632146P', '6 4 6 4 6+P', { rotation: { rotations: 2 } }).completed).toBe(false)
    expect(read('632146P', '6 3 2 1 4 6+P', { rotation: true }).completed).toBe(false)
    expect(read('632146P', '4 6 2 4 8+P', { rotation: true }).completed).toBe(true)
  })
})

describe('directions held into a stage', () => {
  it('only needs a single direction to be held at the press', () => {
    expect(read('2LP', '2*20 2+LP').completed).toBe(true)
    expect(read('2LP', '2*4 5*6 5+LP').missed).toEqual([missedCheck(SEQUENCE_CHECK.BUTTON_WINDOW, 11, 7, 3)])
    expect(read('236K > 6K', '2 3 6+K 6-K 6*8 6+K').completed).toBe(true)
  })

  it('measures the gap of a single-direction stage to its press', () => {
    expect(read('236K > 6K', '2 3 6+K 6-K 6*3 6+K', { stageGaps: { min: 5 } }).completed).toBe(true)
    expect(read('236K > 6K', '2 3 6+K 6-K 6*12 6+K', { stageGaps: { max: 10 } })).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.STAGE_GAPS, 17, 14, 10)] })
  })

  it('starts the gap on the frame the previous stage completes, not on its first press', () => {
    const stageGaps = { min: 5 }
    expect(read('LP+MP > K', '5+LP 5+MP 5*4 5+K', { stageGaps })).toMatchObject({ tick: 7, completed: true })
    expect(read('LP+MP > K', '5+LP 5+MP 5*3 5+K', { stageGaps }).completed).toBe(false)
  })

  it('measures the gap of a motion to the frame it completes', () => {
    const accepted = read('236K > 236P', '2 3 6+K 5-K 2*3 3 6+P', { stageGaps: { min: 6 } })
    expect(accepted).toMatchObject({ tick: 9, completed: true, earlyInputs: undefined })
    expect(accepted.matched).toContainEqual(expect.objectContaining({ stage: 1, step: 'down', tick: 5, durationFrames: 3 }))

    const early = createReader('236K > 236P', { stageGaps: { min: 6 } }).run(parseFrames('2 3 6+K 5-K 2 3 6+P')).at(-1)
    expect(early?.analysis).toMatchObject({
      completed: false,
      earlyInputs: [{ inputs: [{ kind: 'button', button: 'P', tick: 7 }], framesEarly: 2 }],
    })
  })

  it('does not count a motion that starts in time but completes too late', () => {
    expect(read('236K > 236P', '2 3 6+K 5-K 5*3 2 3 6+P', { stageGaps: { max: 6 } })).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.STAGE_GAPS, 10, 7, 6)] })
    expect(read('236K > 236P', '2 3 6+K 5-K 5*2 2 3 6+P', { stageGaps: { max: 6 } })).toMatchObject({ tick: 9, completed: true })
  })

  it('measures the gap of a held button to its press', () => {
    const options = { holdDurations: [undefined, 5], stageGaps: { max: 4 } }
    expect(read('LP > [HP]', '5+LP 5-LP 5 5+HP 5*6 5-HP', options).completed).toBe(true)
    expect(read('LP > [HP]', '5+LP 5-LP 5*3 5+HP 5*6 5-HP', options)).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.STAGE_GAPS, 13, 5, 4)] })
  })

  it('needs a fresh onset for repeated digits and a real neutral for 5', () => {
    for (const [input, held, entered] of [
      ['22P', '2 2+P', '2 5 2+P'],
      ['66LP', '6 6+LP', '6 5 6+LP'],
      ['252P', '2 2+P', '2 5 2+P'],
      ['656', '6 6', '6 5 6'],
      ['5LP', '2+LP', '5+LP'],
    ] as const) {
      expect(read(input, held).completed).toBe(false)
      expect(read(input, entered).completed).toBe(true)
    }
    expect(() => moveInputToCommand('5')).toThrow('has an empty stage')
  })
})

describe('inputs before a stage opens', () => {
  const stageGaps = { min: 6, max: 12 }
  const early = (tick: number, framesEarly: number) => ({ inputs: [expect.objectContaining({ kind: 'button', button: 'K', tick })], framesEarly })

  it('accepts a later press and reports the ignored ones', () => {
    const result = read('236K > K', '2 3 6+K 5-K 5+K 5-K 5+K 5-K 5+K', { stageGaps })
    expect(result).toMatchObject({ tick: 9, completed: true })
    expect(result.matched.at(-1)).toMatchObject({ kind: 'button', button: 'K', tick: 9 })
    expect(result.earlyInputs).toEqual([early(5, 4), early(7, 2)])
  })

  it('reports nothing for a well timed press', () => {
    const result = read('236K > K', '2 3 6+K 5-K 5*4 5+K', { stageGaps })
    expect(result.completed).toBe(true)
    expect(result.earlyInputs).toBeUndefined()
  })

  it('reports a chord as one press with all its buttons, also when they come apart', () => {
    for (const [frames, lastTick] of [['5+MP 5-MP 5+LK+MK', 3], ['5+MP 5-MP 5+LK 5+MK', 4]] as const) {
      expect(read('MP > LK+MK', frames, { stageGaps: { min: 6 } }).earlyInputs).toEqual([{
        inputs: [expect.objectContaining({ button: 'LK', tick: 3 }), expect.objectContaining({ button: 'MK', tick: lastTick })],
        framesEarly: 7 - lastTick,
      }])
    }
  })

  it('explains a target without a press in time', () => {
    const reader = createReader('236K > K', { stageGaps })
    const results = reader.run(parseFrames('2 3 6+K 5-K 5+K 5-K 5*12'))
    expect(results[4]?.analysis).toMatchObject({ completed: false, stage: 1, stageCount: 2, earlyInputs: [early(5, 4)] })
    expect(results.at(-1)?.analysis).toMatchObject({ completed: false, stage: 1, earlyInputs: [early(5, 4)] })
  })

  it('reports the first input of a stage that starts too early', () => {
    const result = read('236K > 6K', '2 3 6+K 5-K 6+K 5-K 5*2 6+K', { stageGaps })
    expect(result.completed).toBe(true)
    expect(result.earlyInputs).toEqual([early(5, 4)])
    expect(read('LP > 66', '5+LP 6-LP 5 6 5 6', { stageGaps: [undefined, 3] })).toMatchObject({
      completed: true,
      earlyInputs: [{ inputs: [{ kind: 'direction', step: 'forward', tick: 2 }], framesEarly: 2 }],
    })
  })
})

describe('button edges', () => {
  it('reads a press without a frame of release in between as one held press', () => {
    expect(read('236K > 6K', '2 3 6+K 6+K 6+K').completed).toBe(false)
    expect(read('236K > 6K', '2 3 6+K 6-K+K 6').completed).toBe(false)
    expect(read('236K > 6K', '2 3 6+K 6-K 6+K').completed).toBe(true)
    expect(read(']P[', '5+P 5-P+P 5')).toMatchObject({ completed: false })
    expect(read('[LP]', '5+LP 5*14 5-LP+LP 5*6 5-LP', { holdDurations: 20 }).matched[0]).toMatchObject({ kind: 'hold', startTick: 1, heldFrames: 22 })
  })

  it('ignores a repeated press of an unrelated button held since before the attempt', () => {
    expect(read('LP', '5+HP 5-HP+HP 5+LP', { minSampleTick: 2 }).completed).toBe(true)
  })
})

describe('releases of a button that has to be pressed', () => {
  it('ignores them and waits for a press', () => {
    const minSampleTick = 3
    expect(read('236P', '5+P 5 2-P 3 3 3 6 6+P', { minSampleTick }).completed).toBe(true)
    expect(read('236P', '2+P 2 2 3 6-P').completed).toBe(false)
    expect(read('LP', '5+LP 5 5-LP 5', { minSampleTick }).completed).toBe(false)
    expect(read('LP', '5+LP 5 5-LP 5 5+LP', { minSampleTick })).toMatchObject({ tick: 5, completed: true })
  })
})

describe('charges and direction holds', () => {
  it('does not turn forward held through a side switch into back charge', () => {
    expect(read('[4]6P', '6*28 4@-1 4*2 6+P', { chargeDurations: 30 })).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.HOLD_DURATIONS, 32, 3, 30)] })
  })

  it('ends a charge when the next direction lies inside the charge region', () => {
    expect(read('[2]319K', '2*45 3 1 9+K').completed).toBe(true)
    expect(read('[2]319K', '3*80 1 9+K').completed).toBe(true)
    expect(read('[2]319K', '2*45 3 2*20 3 1 9+K').completed).toBe(true)
    expect(read('[2]36P', '2*45 3 6+P').completed).toBe(true)
  })

  it('measures a step with listed directions from its unbroken run', () => {
    expect(read(directionCommand({ accepts: ['down', 'down-back'], minHoldFrames: 40 }), '2*35 1*10')).toMatchObject({ tick: 40, completed: true })
    expect(read(directionCommand({ accepts: ['back'], minHoldFrames: 10 }), '1*8 4*12')).toMatchObject({ tick: 18, completed: true })
    const steps: DirectionStepMatch[] = [{ accepts: ['back'], minHoldFrames: 10 }, { accepts: ['forward'] }]
    expect(read(directionCommand(...steps), '4*16 6', { historyLimit: 5 }).completed).toBe(true)
  })

  it('rejects a maximum on a hold that has no end', () => {
    expect(() => read(directionCommand({ accepts: ['down'], minHoldFrames: 5, maxHoldFrames: 10 }), '2')).toThrow('last direction')
    expect(() => read('[P]', '5+P', { holdDurations: { min: 2, max: 3 }, holdRelease: false })).toThrow('needs a release')
  })
})

describe('button holds', () => {
  it('uses one press for one stage', () => {
    expect(read('LP > [LP]', '5+LP 5*5 5-LP').completed).toBe(false)
    expect(read('LP > [LP]', '5+LP 5-LP 5+LP 5*5 5-LP').completed).toBe(true)
    expect(read('[LP] > LP', '5+LP 5*6 5-LP', { holdDurations: 5, holdRelease: false }).completed).toBe(false)
    expect(read('[P] > [P]', '5+P 5*8', { holdDurations: 2, holdRelease: false }).completed).toBe(false)
    expect(read('[P] > 236P', '5+P 5*3 2 3 6-P', { holdDurations: 2, holdRelease: false }).completed).toBe(false)
  })

  it('completes a hold followed by its own release', () => {
    expect(read('[LP] > ]LP[', '5+LP 5*2 5-LP').completed).toBe(true)
    expect(moveInputToCommand('[LP] > LP > ]LP[').stages[0]?.buttons?.[0]?.trigger).toMatchObject({ release: true })
  })

  it('keeps a button held until the stage that releases it', () => {
    const drilled = '[P] > 236K > ]P['
    expect(read(drilled, '5+P 5*3 2 3 6+K 5-K 5*3 5-P').completed).toBe(true)
    expect(read(drilled, '5+P 5-P 5+P 2 3 6+K 5-K 5-P').completed).toBe(true)
    expect(read(drilled, '5+P 5*3 2 3-P 6+K 5-K 5*3 5+P 5*3 5-P')).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.HELD_BUTTONS, 7, 5, 7)] })
    expect(read(drilled, '5+P 5*3 2 3 6+K 5-K 5+P 5-P').completed).toBe(true)
    expect(read('P > 236]P[', '5+P 5-P 2+P 3 6-P').completed).toBe(false)
    expect(read('[P+K] > 6 > ]P+K[', '5+P+K 5*2 6 5-P 5-K').completed).toBe(true)
    expect(read('[P+K] > 6 > ]P+K[', '5+P+K 5-K 5+K 6 5-P-K').completed).toBe(true)
    expect(read('[P] > ]P[ > 236]P[', '5+P 5-P 5+P 2 3 6-P').completed).toBe(true)
    expect(read('[P] > ]P[', '5+P 5-P 5+P 5-P', { holdRelease: true }).completed).toBe(true)
  })

  it('reads different button triggers of one stage together', () => {
    const swap = '[A] > ]A[+[B] > ]B['
    for (const frames of ['5+A 5*3 5-A+B 5*3 5-B', '5+A 5*3 5-A 5 5+B 5*3 5-B', '5+A 5*3 5+B 5 5-A 5*3 5-B']) {
      expect(read(swap, frames).completed, frames).toBe(true)
    }
    expect(read(swap, '5+A 5*3 5-A 5*2 5+B 5*3 5-B')).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.CHORD_WINDOW, 8, 3, 2)] })
    expect(read(swap, '5+A 5*3 5+B 5-B 5-A 5*3').completed).toBe(false)
    expect(read(']A[+[B]+]C[+[D]', '5+A+C 5*3 5-A 5-C+B 5+D 5*3 5-B-D').completed).toBe(true)
    expect(read(']A[+[B]+]C[+[D]', '5+A+C 5*3 5-A+B+D 5*4 5-C 5-B-D').completed).toBe(false)
    expect(read('[A] > 236]A[+B', '5+A 2 3 6-A+B').completed).toBe(true)
    expect(read('[A]+B', '5+A+B 5*3 5-B 5*6 5-A', { holdDurations: 10 }).completed).toBe(true)
    expect(read('[A]+B', '5+A+B 5*3 5-A 5-B', { holdDurations: 10 })).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.HOLD_DURATIONS, 5, 4, 10)] })
  })

  it('does not let two parts of a stage share a button', () => {
    const buttonAliases = { P: ['LP', 'MP'] }
    const swap = '[P] > ]P[+[P]'
    expect(read(swap, '5+LP 5*3 5-LP 5+MP 5-MP', { buttonAliases }).completed).toBe(true)
    expect(read(swap, '5+LP 5*3 5-LP 5+LP 5-LP', { buttonAliases }).completed).toBe(false)
    expect(() => moveInputToCommand(']A[+[A]')).toThrow('need more distinct buttons')
  })

  it('reads held chords by overlap and keeps every press tick', () => {
    expect(read('[LP+MP]', '5+LP 5*15 5+MP 5*10 5-LP-MP', { holdDurations: 5 })).toMatchObject({ completed: false, missed: [expect.objectContaining({ check: SEQUENCE_CHECK.CHORD_WINDOW, actual: 16, allowed: 2 })] })
    const afterTap = read('[LP+MP]', '5+LP 5-LP 5 5+LP 5+MP 5*8 5-LP-MP', { holdDurations: 5 })
    expect(afterTap.completed).toBe(true)
    expect(afterTap.matched.map((entry) => entry.kind === 'hold' ? [entry.input, entry.startTick] : [])).toEqual([['LP', 4], ['MP', 5]])
  })
})

describe('inputs held since before the attempt', () => {
  const minSampleTick = 7

  it('ignores a release on the first tick', () => {
    for (const input of [']P[', '[P]']) {
      const result = read(input, '5+P 5*5 5-P 5*3', { minSampleTick })
      expect(result).toMatchObject({ completed: false, matched: [], missed: undefined })
    }
    expect(read('6P', '5+P 5*5 6-P 6', { minSampleTick }).completed).toBe(false)
    expect(read('236P', '5+P 5*5 5-P 2 3 6+P', { minSampleTick })).toMatchObject({ completed: true, totalFrames: 3 })
  })

  it('accepts a release after a frame of holding', () => {
    expect(read(']P[', '5+P 5*6 5-P', { minSampleTick })).toMatchObject({ tick: 8, completed: true })
    expect(read('236]P[', '5+P 5*5 2 3 6-P', { minSampleTick })).toMatchObject({ tick: 9, completed: true })
  })

  it('needs a new press of a held button', () => {
    expect(read('P', '5+P 5*10', { minSampleTick })).toMatchObject({ completed: false, matched: [] })
    expect(read('6P', '6+P 6*10', { minSampleTick }).completed).toBe(false)
    expect(read('P', '5+P 5*5 5-P+P 5*3', { minSampleTick }).completed, 'one press per release').toBe(false)
    expect(read('P', '5*6 5+P 5', { minSampleTick })).toMatchObject({ tick: 7, completed: true })

    const reader = createReader('P', { minSampleTick })
    reader.run(parseFrames('5+P 5*10 5-P 5 5+P'))
    expect(reader.recognized().map((move) => move.tick)).toEqual([14])
  })

  it('reads a held direction as a new input', () => {
    expect(read('6P', '6*8 6+P', { minSampleTick })).toMatchObject({ tick: 9, completed: true })
    expect(read('66', '6*7 5 6', { minSampleTick })).toMatchObject({ tick: 9, completed: true })
  })

  it('measures holds from the first tick', () => {
    const options = { holdDurations: 3, minSampleTick }
    expect(read('[P]', '5+P 5*7 5-P', options)).toMatchObject({ completed: false, missed: [missedCheck(SEQUENCE_CHECK.HOLD_DURATIONS, 9, 2, 3)] })
    expect(read('[P]', '5+P 5*8 5-P', options).matched).toMatchObject([{ kind: 'hold', startTick: 7, heldFrames: 3 }])
    expect(read('[MP+MK]', '5+MP 5*6 5+MK 5*3 5-MP-MK', options).matched).toMatchObject([{ input: 'MP', startTick: 7 }, { input: 'MK', startTick: 8 }])
  })
})

describe('waiting', () => {
  it('ignores how long the player walks before a motion', () => {
    expect(read('236P', '4*60 2 3 6+P').completed).toBe(true)
  })

  it('completes a stage on the first frame of a long gap', () => {
    expect(read('LP > LP', '5+LP 5-LP 5*38 5+LP', { stageGaps: 40 })).toMatchObject({ tick: 41, completed: true })
  })
})

describe('totals and history', () => {
  it('counts the first press as frame 1', () => {
    expect(read('236P', '2 3 6+P').totalFrames).toBe(3)
  })

  it('sizes the history for every hold and gap of a command', () => {
    const cases = [
      ['[LP] > [MP] > [HP] > [LK]', { holdDurations: 100 }, '5+LP 5*100 5-LP 5+MP 5*100 5-MP 5+HP 5*100 5-HP 5+LK 5*100 5-LK'],
      ['LP > LP', { stageGaps: { min: 130 } }, '5+LP 5-LP 5*140 5+LP'],
    ] as const
    for (const [input, options, frames] of cases) {
      const definition = { id: 'history', kind: SEQUENCE_INPUT_READER_ID, commands: [moveInputToCommand(input, options)] }
      const historyLimit = sequenceInputReaderMetadata.getRequiredHistoryFrames?.(definition) ?? 0
      expect(read(input, frames, { ...options, historyLimit }).completed).toBe(true)
    }
  })
})

describe('inputs of a failed check', () => {
  const motionWithMixedEdges = '236]LP[+MP'
  const lightPunchPress = { button: 'LP', edge: BUTTON_EDGE.PRESS }
  const lightPunchRelease = { button: 'LP', edge: BUTTON_EDGE.RELEASE }
  const mediumPunchPress = { button: 'MP', edge: BUTTON_EDGE.PRESS }

  it('names the buttons and the direction that the button window measured', () => {
    const lateButtonMiss = {
      check: SEQUENCE_CHECK.BUTTON_WINDOW,
      actual: 5,
      allowed: TEST_READER_CONFIG.lateButtonFrames,
    }
    const forward = { direction: DIRECTION_STEP.FORWARD, directionTick: 3 }
    const forwardAfterPress = { ...forward, directionTick: 4 }
    expect(read('236LP+MP', '2 3 6 5*4 5+LP 5+MP').missed).toEqual([expect.objectContaining({
      ...lateButtonMiss, inputs: { buttons: [lightPunchPress], ...forward },
    })])
    expect(read('236LP+MP', '2 3 6 5*4 5+LP+MP').missed).toEqual([expect.objectContaining({
      ...lateButtonMiss, inputs: { buttons: [lightPunchPress, mediumPunchPress], ...forward },
    })])
    expect(read('236LP+MP', '2 3+LP 6+MP').missed).toEqual([expect.objectContaining({
      check: SEQUENCE_CHECK.BUTTON_WINDOW, actual: -1, allowed: 0, inputs: { buttons: [lightPunchPress], ...forward },
    })])
    expect(read('236]LP+MP[', '5+LP+MP 2 3 6 5*4 5-LP 5-MP').missed).toEqual([expect.objectContaining({
      check: SEQUENCE_CHECK.BUTTON_WINDOW, inputs: { buttons: [lightPunchRelease], ...forwardAfterPress },
    })])
    expect(read(motionWithMixedEdges, '5+LP 2 3 6 5*4 5-LP 5+MP').missed).toEqual([expect.objectContaining({
      ...lateButtonMiss, inputs: { buttons: [lightPunchRelease], ...forwardAfterPress },
    })])
    expect(read('236[LP]', '2 3 6 5*4 5+LP 5*5 5-LP', { holdDurations: 4 }).missed).toEqual([expect.objectContaining({
      ...lateButtonMiss, inputs: { buttons: [lightPunchPress], ...forward },
    })])
  })

  it('names the first and the last button of a chord that was too wide', () => {
    expect(read('LP+MP+HP', '5+LP 5+MP 5*3 5+HP').missed).toEqual([expect.objectContaining({
      check: SEQUENCE_CHECK.CHORD_WINDOW,
      actual: 5,
      allowed: TEST_READER_CONFIG.simultaneousButtonWindow,
      inputs: { buttons: [lightPunchPress, { button: 'HP', edge: BUTTON_EDGE.PRESS }] },
    })])
  })

  it('gives the frames of the measured presses when a held button is checked at its release', () => {
    expect(read('[LP+MP+HP]', '5+LP 5+MP 5*3 5+HP 5*5 5-LP-MP-HP', { holdDurations: 2 }).missed).toEqual([expect.objectContaining({
      check: SEQUENCE_CHECK.CHORD_WINDOW, tick: 12, span: { startTick: 1, endTick: 6 },
    })])
    expect(read('236[LP]', '2 3 6 5*8 5+LP 5*5 5-LP', { holdDurations: 4 }).missed).toEqual([expect.objectContaining({
      check: SEQUENCE_CHECK.BUTTON_WINDOW, tick: 18, span: { startTick: 12, endTick: 12 },
    })])
  })

  it('names a release and a press that came on the same frame', () => {
    const buttons = [lightPunchRelease, mediumPunchPress]
    const cases = [
      ['5+LP 2 3-LP+MP 6', -1, 0],
      ['5+LP 2 3 6 5*4 5-LP+MP', 5, TEST_READER_CONFIG.lateButtonFrames],
    ] as const
    for (const [frames, actual, allowed] of cases) {
      const [miss] = read(motionWithMixedEdges, frames).missed ?? []
      expect(miss, frames).toMatchObject({ check: SEQUENCE_CHECK.BUTTON_WINDOW, actual, allowed, inputs: { direction: DIRECTION_STEP.FORWARD } })
      expect(miss?.inputs?.buttons, frames).toHaveLength(buttons.length)
      expect(miss?.inputs?.buttons, frames).toEqual(expect.arrayContaining(buttons))
    }
  })

  it('names the hold that failed, not the last hold of the stage', () => {
    const chargeIntoHold = '[4]6[LP]'
    const requiredFrames = { chargeDurations: 30, holdDurations: 10 }
    expect(read(chargeIntoHold, '4*3 6+LP 5*11 5-LP', requiredFrames).missed).toEqual([expect.objectContaining({
      check: SEQUENCE_CHECK.HOLD_DURATIONS, actual: 3, allowed: requiredFrames.chargeDurations, inputs: { heldInput: DIRECTION_STEP.BACK },
    })])
    expect(read(chargeIntoHold, `4*${requiredFrames.chargeDurations} 6+LP 5*3 5-LP`, requiredFrames).missed).toEqual([expect.objectContaining({
      check: SEQUENCE_CHECK.HOLD_DURATIONS, actual: 4, allowed: requiredFrames.holdDurations, inputs: { heldInput: 'LP' },
    })])
    expect(read('[LP+MP]', '5+MP 5+LP 5*3 5-LP-MP', { holdDurations: 5 }).missed).toEqual([expect.objectContaining({
      check: SEQUENCE_CHECK.HOLD_DURATIONS, actual: 4, allowed: 5, inputs: { heldInput: 'LP' },
    })])
  })

  it('leaves out the inputs when the check measured none', () => {
    const [miss] = read('236K > 6K', '2 3 6+K 6-K 6*12 6+K', { stageGaps: { max: 10 } }).missed ?? []
    expect(miss).toMatchObject({ check: SEQUENCE_CHECK.STAGE_GAPS })
    expect(miss).not.toHaveProperty('inputs')
  })
})

describe('what was closest', () => {
  it('times the button against the latest time the final direction was entered', () => {
    expect(read('236P', '2 3 6 5*4 6+P')).toMatchObject({ tick: 8, completed: true })
    expect(read('236P', '2 3 6 5*7 6+P').completed).toBe(false)
    expect(read('236P', '2 3 6 5 6+P').matched).toContainEqual(expect.objectContaining({ step: 'forward', tick: 5 }))
    expect(read('6P', '6 5 6+P').matched).toMatchObject([{ step: 'forward', tick: 3 }, { button: 'P', tick: 3 }])
    expect(read('236P', '2 3 6 5 6 5*5 5+P').missed).toEqual([missedCheck(SEQUENCE_CHECK.BUTTON_WINDOW, 11, 6, 3)])
  })

  it('reports the closest presses of a missed chord', () => {
    expect(read('LP+LK', '5+LP 5-LP 5*20 5+LP 5*3 5+LK').missed).toEqual([missedCheck(SEQUENCE_CHECK.CHORD_WINDOW, 27, 4, 2)])
  })

  it('does not count a button held from before the attempt that the command does not use', () => {
    expect(read('LP', '5+HP 5*20 5+LP', { minSampleTick: 7 }).totalFrames).toBe(1)
    expect(read('LP', '5+HP 5*20 5+LP').totalFrames).toBe(22)
    expect(read('[LP]', '5+LP 5*9 5-LP', { minSampleTick: 7 }).totalFrames).toBe(5)
  })

  it('follows the button that was held when an alias allows several', () => {
    const options = { buttonAliases: { P: ['LP', 'MP'] } }
    const move = '[P] > 236K > ]P['
    expect(read(move, '5+LP 5 2 3 6+K 5-K 5+MP 5-MP', options).completed).toBe(false)
    expect(read(move, '5+LP 5 2 3 6+K 5-K 5+MP 5-MP 5-LP', options)).toMatchObject({ tick: 9, completed: true })
    expect(read(move, '5+LP+MP 5-LP 2 3 6+K 5-K 5-MP', options)).toMatchObject({ tick: 7, completed: true })
    expect(read(move, '5+LP+MP 5-MP 2 3 6+K 5-K 5-LP', options)).toMatchObject({ tick: 7, completed: true })
  })
})

describe('structured options', () => {
  it('applies a single charge or rotation only to the stages it is meant for', () => {
    const charge = moveInputToCommand('236K > [4]6P', { regions: { 2: 'down' }, chargeDurations: 45 })
    expect(charge.stages.map(({ directions }) => directions)).toMatchObject([{ steps: [{ accepts: 'down' }, {}, {}] }, { steps: [{ minHoldFrames: 45 }, {}] }])
    expect(charge.stages[0]?.directions).not.toHaveProperty('steps.0.minHoldFrames')
    const rotation = moveInputToCommand('6K > 632146P', { rotation: true })
    expect(rotation.stages.map(({ directions }) => directions?.kind)).toEqual([DIRECTION_PATTERN_KIND.SEQUENCE, DIRECTION_PATTERN_KIND.ROTATION])
  })

  it('rejects options a stage cannot follow', () => {
    expect(() => moveInputToCommand('[LP] > ]LP[', { holdDurations: { min: 2, max: 10 } })).toThrow('needs a release')
    expect(() => moveInputToCommand('66', { alternatives: ['956'] })).toThrow('double tap')
  })

  it('indexes per-stage options by the stages as written', () => {
    expect(read('66', '6 5 5 6', { stageGaps: 30 }).completed).toBe(true)
    const gaps = moveInputToCommand('66 > 236P', { stageGaps: [undefined, 10], tapWindowFrames: 12 })
    expect(gaps.stages.map((stage) => [stage.minGapFromPrevious, stage.maxGapFromPrevious]))
      .toEqual([[undefined, undefined], [undefined, 12], [10, 10]])
    expect(moveInputToCommand('66 > 6[LP]', { holdDurations: [undefined, 5] }).stages[2]?.buttons?.[0]?.trigger).toMatchObject({ minFrames: 5 })
    expect(moveInputToCommand('66 > 632146P', { rotation: [undefined, true] }).stages[2]?.directions?.kind).toBe(DIRECTION_PATTERN_KIND.ROTATION)
  })

  it('keeps charges and double taps in alternatives', () => {
    expect(read('236P', '4 6+P', { alternatives: ['[4]6'] }).missed).toEqual([missedCheck(SEQUENCE_CHECK.HOLD_DURATIONS, 2, 1, 40)])
    expect(read('236P', '4*12 6+P', { alternatives: ['[4]6'], chargeDurations: 10 }).completed).toBe(true)
    expect(read('236P', '6 6+P', { alternatives: ['66'] }).completed).toBe(false)
    expect(read('236P', '6 5 6+P', { alternatives: ['66'] }).completed).toBe(true)
  })

  it('applies charge durations to regions set by options', () => {
    const walk = moveInputToCommand('6 > 236P', { regions: { 6: 'forward' }, chargeDurations: [10] })
    expect(walk.stages[0]?.directions).toMatchObject({ steps: [{ accepts: 'forward', minHoldFrames: 10 }] })
  })

  it('reads only configured aliases', () => {
    expect(moveInputToCommand('constructor', { buttonAliases: { P: ['LP'] } }).stages[0]?.buttons?.[0]?.groups).toEqual([['constructor']])
  })
})
