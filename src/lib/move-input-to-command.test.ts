import { describe, expect, it } from 'vitest'
import { DIRECTION_STEP } from '@/engine/implementations/2d/directions'
import { SEQUENCE_CHECK } from '@/engine/implementations/2d/sequence/checks'
import { LENIENCY } from '@/engine/implementations/2d/sequence/leniency'
import {
  BUTTON_TRIGGER_KIND,
  DIRECTION_PATTERN_KIND,
  DIRECTION_REGION,
  SEQUENCE_COMMAND_KIND,
  type SequenceCommand,
} from '@/engine/implementations/2d/sequence/command'
import { createSequenceHarness, type HarnessFrameOptions } from '@/engine/implementations/2d/sequence/test-harness'
import {
  moveInputToCommand,
  type AlternativePatternInput,
  type AlternativesOption,
  type DurationBounds,
  type MoveInputCommandOptions,
  type RotationPatternOptions,
} from './move-input-to-command'
import { SEQUENCE_READER_PRESET, type SequenceReaderConfig } from '@/engine/implementations/2d/sequence/presets'
import { SEQUENCE_INPUT_READER_ID, sequenceInputReaderMetadata } from '@/engine/implementations/2d/sequence/composition'

type ReaderOptions = {
  commandOptions?: MoveInputCommandOptions
  readerConfig?: Partial<SequenceReaderConfig>
  facing?: 1 | -1
}

function harness(input: string | SequenceCommand, options: ReaderOptions = {}) {
  const command = typeof input === 'string' ? moveInputToCommand(input, options.commandOptions) : input
  return {
    command,
    ...createSequenceHarness({
      commands: [command],
      ...(options.readerConfig ? { config: options.readerConfig } : {}),
      ...(options.facing ? { facing: options.facing } : {}),
    }),
  }
}

function holdFrames(options: HarnessFrameOptions, count: number): HarnessFrameOptions[] {
  return Array.from({ length: count }, () => options)
}

describe('moveInputToCommand', () => {
  it('converts canonical motions and buttons into staged commands', () => {
    const command = moveInputToCommand('236P')
    expect(command.id).toBe('236P')
    expect(command.stages).toHaveLength(1)
    expect(command.stages[0]?.directions).toEqual({
      kind: DIRECTION_PATTERN_KIND.SEQUENCE,
      steps: [
        { accepts: ['down'] },
        { accepts: ['down-forward'] },
        { accepts: ['forward'] },
      ],
    })
    expect(command.stages[0]?.buttons).toEqual([{
      groups: [['P']],
      trigger: { kind: BUTTON_TRIGGER_KIND.PRESS },
    }])
  })

  it('converts chords, chains, holds, releases, and charges', () => {
    expect(moveInputToCommand('214LP+LK').stages[0]?.buttons?.[0]?.groups).toEqual([['LP', 'LK']])
    expect(moveInputToCommand('236PP').stages[0]?.buttons?.[0]?.groups).toEqual([['PP']])
    const buttonAliases = { P: ['LP', 'MP', 'HP'], K: ['LK', 'MK', 'HK'] }
    expect(moveInputToCommand('236P', { buttonAliases }).stages[0]?.buttons?.[0]?.groups).toEqual([['LP'], ['MP'], ['HP']])
    expect(moveInputToCommand('236PP', { buttonAliases }).stages[0]?.buttons?.[0]?.groups)
      .toEqual([['LP', 'MP'], ['LP', 'HP'], ['MP', 'HP']])
    expect(moveInputToCommand('P+K', { buttonAliases }).stages[0]?.buttons?.[0]?.groups).toHaveLength(9)
    expect(() => moveInputToCommand('PPPP', { buttonAliases })).toThrow('need more distinct buttons')
    expect(moveInputToCommand('236]P[').stages[0]?.buttons?.[0]?.trigger).toEqual({ kind: BUTTON_TRIGGER_KIND.RELEASE })
    expect(moveInputToCommand('236[P]').stages[0]?.buttons?.[0]?.trigger).toEqual({
      kind: BUTTON_TRIGGER_KIND.HOLD,
      minFrames: 1,
      release: true,
    })
    const chain = moveInputToCommand('LP > LP > 6LK > HP')
    expect(chain.stages).toHaveLength(4)
    expect(chain.stages[2]?.directions).toEqual({
      kind: DIRECTION_PATTERN_KIND.SEQUENCE,
      steps: [{ accepts: ['forward'] }],
    })
    const charge = moveInputToCommand('[4]6P')
    expect(charge.stages[0]?.directions).toEqual({
      kind: DIRECTION_PATTERN_KIND.SEQUENCE,
      steps: [
        { accepts: DIRECTION_REGION.BACK, minHoldFrames: 40 },
        { accepts: ['forward'] },
      ],
    })
  })

  it('turns 66 and 44 into two tap stages', () => {
    for (const [input, step] of [['66', 'forward'], ['44', 'back']] as const) {
      const command = moveInputToCommand(input, { tapWindowFrames: 10 })
      expect(command.stages).toEqual([
        { directions: { kind: DIRECTION_PATTERN_KIND.TAP, step } },
        { directions: { kind: DIRECTION_PATTERN_KIND.TAP, step, fromNeutral: true }, maxGapFromPrevious: 10 },
      ])
    }
  })

  it('applies structured option mappers', () => {
    const secondStageGap: DurationBounds = { min: 4, max: 4 }
    const secondHold: DurationBounds = { min: 5, max: 8 }
    const chain = moveInputToCommand('LP > LP > 6LK > HP', {
      stageGaps: [undefined, secondStageGap, { min: 1, max: 2 }, { min: 2 }],
      holdDurations: [undefined, secondHold],
    })
    expect(chain.stages[1]?.minGapFromPrevious).toBe(4)
    expect(chain.stages[1]?.maxGapFromPrevious).toBe(4)
    expect(chain.stages[2]?.minGapFromPrevious).toBe(1)
    expect(chain.stages[3]?.maxGapFromPrevious).toBeUndefined()
    const uniform = moveInputToCommand('LP > LP > LP', { stageGaps: { min: 2, max: 6 } })
    expect(uniform.stages.map((stage) => [stage.minGapFromPrevious, stage.maxGapFromPrevious]))
      .toEqual([[undefined, undefined], [2, 6], [2, 6]])
    expect(moveInputToCommand('LP > LP', { stageGaps: 3 }).stages[1]).toMatchObject({ minGapFromPrevious: 3, maxGapFromPrevious: 3 })
    expect(moveInputToCommand('LP > LP', { stageGaps: [5] }).stages[0]).toMatchObject({ minGapFromPrevious: 5, maxGapFromPrevious: 5 })
    const held = moveInputToCommand('LP > 236[P]', { holdDurations: [undefined, { min: 5, max: 9 }] })
    expect(held.stages[1]?.buttons?.[0]?.trigger).toEqual({
      kind: BUTTON_TRIGGER_KIND.HOLD,
      minFrames: 5,
      maxFrames: 9,
      release: true,
    })
    const region = moveInputToCommand('[4]6P', { regions: { '4': DIRECTION_REGION.DOWN }, chargeDurations: 12 })
    expect(region.stages[0]?.directions).toEqual({
      kind: DIRECTION_PATTERN_KIND.SEQUENCE,
      steps: [
        { accepts: DIRECTION_REGION.DOWN, minHoldFrames: 12 },
        { accepts: ['forward'] },
      ],
    })
    const rotationOptions: RotationPatternOptions = { minDirections: 4, rotations: 2 }
    const rotated = moveInputToCommand('632146P', { rotation: rotationOptions })
    expect(rotated.stages[0]?.directions).toEqual({
      kind: DIRECTION_PATTERN_KIND.ROTATION,
      minDirections: 4,
      rotations: 2,
      exampleSteps: ['forward', 'down-forward', 'down', 'down-back', 'back', 'forward'],
    })
    const shortcut: AlternativePatternInput = '323'
    const alternatives: AlternativesOption = [shortcut]
    const dp = moveInputToCommand('623P', { alternatives })
    expect(dp.stages[0]?.directions?.kind).toBe(DIRECTION_PATTERN_KIND.ALTERNATIVES)
    if (dp.stages[0]?.directions?.kind === DIRECTION_PATTERN_KIND.ALTERNATIVES) {
      expect(dp.stages[0].directions.patterns).toHaveLength(2)
    }
  })
})

describe('motion forms limited to buttons', () => {
  const countForms = (input: string, button: string) => {
    const motions = { 236: { forms: [{ steps: '2 3 6' }, { steps: '4 1 3 6', buttons: [button] }] } }
    const directions = moveInputToCommand(input, { motions, buttonAliases: { P: ['LP', 'MP'], K: ['LK', 'MK'] } }).stages[0]?.directions
    return directions?.kind === DIRECTION_PATTERN_KIND.ALTERNATIVES ? directions.patterns.length : 1
  }

  it('compares the whole chord with the buttons of a form', () => {
    expect(countForms('236LP+MP', 'PP')).toBe(2)
    expect(countForms('236LP+LK', 'P')).toBe(1)
    expect(countForms('236LP', 'P')).toBe(2)
    expect(countForms('236LP', 'PP')).toBe(1)
  })
})

describe('target analysis per-frame behavior', () => {
  it('accepts a quick QCF+P and reports matched inputs in order', () => {
    const h = harness('236P')
    const first = h.step({ direction: '2' })
    expect(first.analysis).toMatchObject({ completed: false, stage: 0, stageCount: 1 })
    expect(first.analysis.matched).toHaveLength(1)
    h.step({ direction: '3' })
    const result = h.step({ direction: '6', press: ['P'] })
    const { analysis } = result
    expect(analysis.completed).toBe(true)
    expect(analysis.matched.map((entry) => entry.kind === 'direction' ? entry.step : entry.kind)).toEqual([
      'down', 'down-forward', 'forward', 'button',
    ])
    expect(analysis.matched.find((entry) => entry.kind === 'button')).toMatchObject({
      button: 'P',
      tick: 3,
      trigger: 'press',
    })
  })

  it('does not complete motions that stall after the opening direction', () => {
    const h = harness('236P')
    h.step({ direction: '2' })
    h.run(holdFrames({ direction: '3' }, 16))
    const result = h.step({ direction: '6', press: ['P'] })
    expect(result.analysis).toMatchObject({ completed: false, missed: [{ check: SEQUENCE_CHECK.DIRECTION_STEP_GAP, tick: 18, actual: 16, allowed: 8 }] })
  })

  it('accepts a motion entered straight from walking or crouching and counts from the first press', () => {
    const restFrames = 30
    for (const [command, directions] of [['623P', ['6', '2', '3']], ['236P', ['2', '3', '6']]] as const) {
      const h = harness(command, { readerConfig: { preset: SEQUENCE_READER_PRESET.STRICT } })
      h.run([...holdFrames({ direction: directions[0] }, restFrames), { direction: directions[1] }])
      const result = h.step({ direction: directions[2], press: ['P'] })
      expect(result.analysis.completed).toBe(true)
      expect(result.analysis.totalFrames).toBe(restFrames + 2)
      expect(result.analysis.matched[0]).toMatchObject({ durationFrames: restFrames })
    }
  })

  it('accepts a clean motion after an earlier opening direction went stale', () => {
    const h = harness('623P')
    h.run([
      ...holdFrames({ direction: '6' }, 30),
      ...holdFrames({ direction: '5' }, 15),
      { direction: '6' },
      { direction: '2' },
    ])
    const result = h.step({ direction: '3', press: ['P'] })
    expect(result.analysis.completed).toBe(true)
    expect(result.analysis.matched[0]).toMatchObject({ kind: 'direction', step: 'forward', tick: 46 })
  })

  it('does not complete a motion once its opening direction is too old and no newer one follows', () => {
    const h = harness('623P')
    const results = h.run([{ direction: '6' }, ...holdFrames({ direction: '5' }, 10), { direction: '2' }])
    expect(results.at(-1)?.analysis.missed).toEqual([{ check: SEQUENCE_CHECK.DIRECTION_STEP_GAP, stage: 0, tick: 12, actual: 11, allowed: 8, direction: DIRECTION_STEP.FORWARD, nextDirection: DIRECTION_STEP.DOWN }])
  })

  it('accepts a rotation once all four cardinals are covered, however far it turns', () => {
    const rotate = (inputs: readonly string[], framesEach = 1, rotations = 1) => {
      const h = harness('632146P', { commandOptions: { rotation: { minDirections: 4, rotations } } })
      h.run(inputs.slice(0, -1).flatMap((direction) => holdFrames({ direction }, framesEach)))
      const last = inputs.at(-1)
      return h.step({ ...(last === undefined ? {} : { direction: last }), press: ['P'] })
    }
    expect(rotate(['8', '4', '2', '6']).analysis.completed).toBe(true)
    expect(rotate(['6', '2', '4', '8']).analysis.completed).toBe(true)
    expect(rotate(['6', '3', '2', '1', '4', '7', '8', '9', '6'], 4).analysis.completed).toBe(true)
    expect(rotate(['6', '2', '4', '8', '6', '2', '4', '8'], 1, 2).analysis.completed).toBe(true)
    expect(rotate(['6', '3', '2', '1', '4']).analysis.completed).toBe(false)
    expect(rotate(['9', '6', '3', '2', '1', '4', '7']).analysis.completed).toBe(false)
    expect(rotate(['6', '2', '4', '8'], 1, 2).analysis.completed).toBe(false)
  })

  it('accepts a rotation entered from walking, after a stale direction, or after a reversal', () => {
    const circle = ['6', '3', '2', '1', '4', '7', '8', '9'].map((direction) => ({ direction }))
    const leadIns = [
      holdFrames({ direction: '6' }, 30),
      [...holdFrames({ direction: '6' }, 30), ...holdFrames({ direction: '5' }, 15)],
      [{ direction: '2' }, { direction: '3' }],
    ]
    for (const leadIn of leadIns) {
      const h = harness('632146P', { commandOptions: { rotation: { minDirections: 4, rotations: 1 } } })
      h.run([...leadIn, ...circle])
      expect(h.step({ direction: '6', press: ['P'] }).analysis.completed).toBe(true)
    }
  })

  it('keeps resting holds alive and completes on release', () => {
    const h = harness('[LP]', { commandOptions: { holdDurations: { min: 5 } } })
    h.step({ press: ['LP'] })
    for (let index = 0; index < 40; index += 1) {
      const result = h.step({})
      expect(result.analysis.completed).toBe(false)
    }
    const result = h.step({ release: ['LP'] })
    expect(result.analysis.completed).toBe(true)
    const hold = result.analysis.matched[0]
    expect(hold?.kind).toBe('hold')
    if (hold?.kind === 'hold') {
      expect(hold.heldFrames).toBeGreaterThanOrEqual(5)
    }
  })

  it('reads chords with per-button ticks within the chord window', () => {
    const h = harness('236P+LK')
    h.step({ direction: '2' })
    h.step({ direction: '3' })
    h.step({ direction: '6', press: ['P'] })
    const result = h.step({ direction: '6', press: ['LK'] })
    expect(result.analysis.completed).toBe(true)
    const buttons = result.analysis.matched.filter((entry) => entry.kind === 'button') ?? []
    expect(buttons).toHaveLength(2)
    expect(buttons.map((entry) => entry.kind === 'button' ? entry.tick : 0)).toEqual([3, 4])

    const buttonAliases = { P: ['LP', 'MP', 'HP'] }
    const generic = harness('236PP', { commandOptions: { buttonAliases } })
    generic.step({ direction: '2' })
    generic.step({ direction: '3' })
    generic.step({ direction: '6', press: ['LP'] })
    const genericResult = generic.step({ direction: '6', press: ['HP'] })
    expect(genericResult.analysis.completed).toBe(true)
    const genericButtons = genericResult.analysis.matched.filter((entry) => entry.kind === 'button') ?? []
    expect(genericButtons.map((entry) => entry.kind === 'button' ? [entry.button, entry.tick] : [])).toEqual([['LP', 3], ['HP', 4]])

    const samePunchTwice = harness('236PP', { commandOptions: { buttonAliases } })
    samePunchTwice.step({ direction: '2' })
    samePunchTwice.step({ direction: '3' })
    samePunchTwice.step({ direction: '6', press: ['LP'] })
    samePunchTwice.step({ direction: '6', release: ['LP'] })
    expect(samePunchTwice.step({ direction: '6', press: ['LP'] }).analysis.completed).toBe(false)
  })

  it('does not count the release of an earlier stage press as negative edge', () => {
    const h = harness('LP > LP')
    h.step({ press: ['LP'] })
    expect(h.step({ release: ['LP'] }).analysis.completed).toBe(false)
    expect(h.step({ press: ['LP'] }).analysis.completed).toBe(true)
  })

  it('applies a single stage gap only between stages', () => {
    const h = harness('LP > LP', { commandOptions: { stageGaps: { min: 2, max: 6 } } })
    expect(h.step({ press: ['LP'] }).analysis.completed).toBe(false)
    h.step({ release: ['LP'] })
    h.step({})
    expect(h.step({ press: ['LP'] }).analysis.completed).toBe(true)
  })

  it('accepts chained strings with exact stage gaps and ignores early stages', () => {
    const options: ReaderOptions = {
      commandOptions: {
        stageGaps: [undefined, { min: 4, max: 4 }, { min: 2, max: 2 }, { min: 1, max: 1 }],
      },
    }
    const h = harness('LP > LP > 6LK > HP', options)
    h.step({ press: ['LP'] })
    h.step({ release: ['LP'] })
    h.step({})
    h.step({})
    const second = h.step({ press: ['LP'] })
    expect(second.analysis).toMatchObject({ completed: false, stage: 2, stageCount: 4 })
    h.step({ release: ['LP'], direction: '6' })
    const third = h.step({ direction: '6', press: ['LK'] })
    expect(third.analysis).toMatchObject({ completed: false, stage: 3 })
    const fourth = h.step({ direction: '6', press: ['HP'] })
    expect(fourth.analysis.completed).toBe(true)
    expect(fourth.analysis.matched).toHaveLength(5)

    const tooEarly = harness('LP > LP', {
      commandOptions: { stageGaps: [undefined, { min: 4, max: 4 }] },
    })
    tooEarly.step({ press: ['LP'] })
    tooEarly.step({ release: ['LP'] })
    const result = tooEarly.step({ press: ['LP'] })
    expect(result.analysis.completed).toBe(false)
    expect(result.analysis.earlyInputs).toMatchObject([{ framesEarly: 2 }])
  })

  it('accepts a pre-held button for a release trigger', () => {
    const h = harness('236]P[')
    h.step({ press: ['P'] })
    h.step({ direction: '2' })
    h.step({ direction: '3' })
    h.step({ direction: '6' })
    const result = h.step({ direction: '6', release: ['P'] })
    expect(result.analysis.completed).toBe(true)
    expect(result.analysis.matched.find((entry) => entry.kind === 'button')).toMatchObject({
      button: 'P',
      trigger: 'release',
    })
  })

  it('accepts a motionless release', () => {
    const h = harness(']P[')
    h.step({ press: ['P'] })
    const result = h.step({ release: ['P'] })
    expect(result.analysis.completed).toBe(true)
  })

  it('accepts a charged motion but not a short charge', () => {
    const h = harness('[4]6P', { commandOptions: { chargeDurations: 10 } })
    for (const _ of holdFrames({ direction: '4' }, 12)) h.step(_)
    const result = h.step({ direction: '6', press: ['P'] })
    expect(result.analysis.completed).toBe(true)
    const hold = result.analysis.matched.find((entry) => entry.kind === 'hold')
    expect(hold).toMatchObject({ inputKind: 'direction', input: DIRECTION_REGION.BACK, heldFrames: 12 })

    const short = harness('[4]6P', { commandOptions: { chargeDurations: 10 } })
    for (const _ of holdFrames({ direction: '4' }, 5)) short.step(_)
    const rejected = short.step({ direction: '6', press: ['P'] })
    expect(rejected.analysis).toMatchObject({ completed: false, missed: [{ check: SEQUENCE_CHECK.HOLD_DURATIONS, actual: 5, allowed: 10 }] })
  })

  it('lets a down-back charge satisfy back and down separately', () => {
    for (const [input, finalDirection] of [['[4]6P', '6'], ['[2]8P', '8']] as const) {
      const h = harness(input, { commandOptions: { chargeDurations: 10 } })
      for (let index = 0; index < 12; index += 1) h.step({ direction: '1' })
      const result = h.step({ direction: finalDirection, press: ['P'] })
      expect(result.analysis.completed).toBe(true)
    }
  })

  it('counts a charge from the start of the attempt', () => {
    for (const [heldFrames, completed] of [[9, false], [10, true]] as const) {
      const h = harness('[4]6P', { commandOptions: { chargeDurations: 10 } })
      for (let index = 0; index < 5; index += 1) h.step({ direction: '4' })
      h.setMinSampleTick(h.tick() + 1)
      for (let index = 0; index < heldFrames; index += 1) h.step({ direction: '4' })
      const result = h.step({ direction: '6', press: ['P'] })
      expect(result.analysis.completed).toBe(completed)
    }
  })

  it('distinguishes strict 360 sequences from flexible rotations and handles 720', () => {
    const seq = ['6', '3', '2', '1', '4', '6']
    const strict = harness('632146P')
    for (const direction of seq) strict.step({ direction })
    const strictResult = strict.step({ direction: '6', press: ['P'] })
    expect(strictResult.analysis.completed).toBe(true)

    const skipStrict = harness('632146P', { readerConfig: { preset: SEQUENCE_READER_PRESET.STRICT } })
    for (const direction of ['6', '2', '1', '4', '6']) skipStrict.step({ direction })
    const skipResult = skipStrict.step({ direction: '6', press: ['P'] })
    expect(skipResult.analysis.completed).toBe(false)

    const rotation = harness('632146P', { commandOptions: { rotation: { minDirections: 4, rotations: 1 } } })
    const circle = [...seq.slice(0, -1), '7', '8', '9']
    for (const direction of [...circle, '6']) rotation.step({ direction })
    const rotationResult = rotation.step({ direction: '6', press: ['P'] })
    expect(rotationResult.analysis.completed).toBe(true)
    expect(rotationResult.analysis.readerData?.patternKind).toBe('rotation')

    const double = harness('632146632146P', { commandOptions: { rotation: { minDirections: 4, rotations: 2 } } })
    for (const direction of [...circle, ...circle, '6']) double.step({ direction })
    const doubleResult = double.step({ direction: '6', press: ['P'] })
    expect(doubleResult.analysis.completed).toBe(true)
  })

  it('accepts DP via 623 and the 323 shortcut when alternatives are enabled', () => {
    const h = harness('623P', { commandOptions: { alternatives: ['323'] } })
    h.step({ direction: '3' })
    h.step({ direction: '2' })
    const shortcut = h.step({ direction: '3', press: ['P'] })
    expect(shortcut.analysis.completed).toBe(true)
    expect(shortcut.analysis.readerData).toMatchObject({ patternIndex: 1 })

    const direct = harness('623P', { commandOptions: { alternatives: ['323'] } })
    direct.step({ direction: '6' })
    direct.step({ direction: '2' })
    const result = direct.step({ direction: '3', press: ['P'] })
    expect(result.analysis.completed).toBe(true)
    expect(result.analysis.readerData).toMatchObject({ patternIndex: 0 })
  })

  it('accepts 66 and 44 double taps but not a single tap', () => {
    for (const [input, direction] of [['66', '6'], ['44', '4']] as const) {
      const h = harness(input, { commandOptions: { tapWindowFrames: 10 } })
      h.step({ direction })
      h.step({})
      const result = h.step({ direction })
      expect(result.analysis.completed).toBe(true)

      const expired = harness(input, { commandOptions: { tapWindowFrames: 10 } })
      expired.step({ direction })
      for (let index = 0; index < 10; index += 1) expired.step({})
      const expiredResult = expired.step({})
      expect(expiredResult.analysis).toMatchObject({ completed: false, stage: 1, stageCount: 2 })
      expect(expiredResult.analysis.matched).toHaveLength(1)
    }
  })

  it('evaluates each sample relative to its facing across a side switch', () => {
    const h = harness('236P')
    h.step({ direction: '2', facing: 1 })
    h.step({ direction: '3', facing: -1 })
    const result = h.step({ direction: '6', facing: -1, press: ['P'] })
    expect(result.analysis.completed).toBe(true)
  })

  it('times the button window against directions even when a button shares a direction name', () => {
    const command: SequenceCommand = {
      id: 'qcf-up-button',
      kind: SEQUENCE_COMMAND_KIND,
      stages: [{
        directions: {
          kind: DIRECTION_PATTERN_KIND.SEQUENCE,
          steps: [{ accepts: ['down'] }, { accepts: ['down-forward'] }, { accepts: ['forward'] }],
        },
        buttons: [{ groups: [['up']], trigger: { kind: BUTTON_TRIGGER_KIND.HOLD, minFrames: 1, release: false } }],
      }],
    }
    const h = harness(command)
    h.step({ direction: '2' })
    h.step({ direction: '3' })
    h.step({ direction: '6' })
    for (let index = 0; index < 8; index += 1) h.step({})
    const result = h.step({ press: ['up'] })
    expect(result.analysis).toMatchObject({ completed: false, missed: [{ check: SEQUENCE_CHECK.BUTTON_WINDOW, actual: 9, allowed: 3 }] })
    expect(result.analysis.matched.find((entry) => entry.kind === 'hold')).toMatchObject({ inputKind: 'button', input: 'up' })
  })

  it('supports preset profiles and leniency reporting', () => {
    const skipped = harness('236P', { readerConfig: { preset: SEQUENCE_READER_PRESET.STANDARD } })
    skipped.step({ direction: '2' })
    skipped.step({ direction: '6' })
    const result = skipped.step({ direction: '6', press: ['P'] })
    expect(result.analysis.completed).toBe(true)
    expect(result.analysis.leniencyUsed).toContain(LENIENCY.SKIPPED_DIAGONAL)

    const strict = harness('236P', { readerConfig: { preset: SEQUENCE_READER_PRESET.STRICT } })
    strict.step({ direction: '2' })
    strict.step({ direction: '6' })
    const rejected = strict.step({ direction: '6', press: ['P'] })
    expect(rejected.analysis.completed).toBe(false)
  })

  it('accepts an early button within the profile window but not in strict mode', () => {
    const standard = harness('236P')
    standard.step({ direction: '2' })
    standard.step({ direction: '3', press: ['P'] })
    const accepted = standard.step({ direction: '6' })
    expect(accepted.analysis.completed).toBe(true)
    expect(accepted.analysis.leniencyUsed).toContain(LENIENCY.EARLY_BUTTON)

    const strict = harness('236P', { readerConfig: { preset: SEQUENCE_READER_PRESET.STRICT } })
    strict.step({ direction: '2' })
    strict.step({ direction: '3', press: ['P'] })
    const rejected = strict.step({ direction: '6' })
    expect(rejected.analysis.completed).toBe(false)
  })

  it('accepts negative edge only when the config turns it on', () => {
    for (const negativeEdgeOnPress of [false, true]) {
      const h = harness('236P', { readerConfig: { negativeEdgeOnPress } })
      h.step({ press: ['P'] })
      h.step()
      h.step({ direction: '2' })
      h.step({ direction: '3' })
      h.step({ direction: '6' })
      const result = h.step({ direction: '6', release: ['P'] })
      if (!negativeEdgeOnPress) {
        expect(result.analysis.completed).toBe(false)
        expect(h.step({ direction: '6', press: ['P'] }).analysis.completed).toBe(true)
      } else {
        expect(result.analysis.completed).toBe(true)
        expect(result.analysis.leniencyUsed).toContain(LENIENCY.NEGATIVE_EDGE)
      }
    }
  })

  it('requires a press within the cancel window even when negative edge is enabled', () => {
    const h = harness('66P', {
      commandOptions: { cancelledMove: { minFrames: 3, activeFrames: 12, maxFrames: 30 } },
      readerConfig: { negativeEdgeOnPress: true },
    })
    h.step({ press: ['P'] })
    for (let index = 0; index < 31; index += 1) h.step()
    h.step({ direction: '6' })
    h.step()
    const result = h.step({ direction: '6', release: ['P'] })
    expect(result.analysis).toMatchObject({
      completed: false, missed: [expect.objectContaining({ check: SEQUENCE_CHECK.CANCEL_WINDOW, actual: 34, allowed: 11 })],
    })
  })

  it('measures holds that began before the retained history limit via run/hold-start tracking', () => {
    const command = moveInputToCommand('[4]6P', { chargeDurations: 12 })
    const h = createSequenceHarness({ commands: [command], historyLimit: 5 })
    for (let index = 0; index < 16; index += 1) h.step({ direction: '4' })
    const result = h.step({ direction: '6', press: ['P'] })
    expect(result.analysis.completed).toBe(true)
    expect(result.analysis.matched[0]).toMatchObject({ kind: 'hold', input: DIRECTION_REGION.BACK, heldFrames: 16 })
  })

  it('reports missing required history for long holds and charge commands', () => {
    const definition = {
      id: 'history-test',
      kind: SEQUENCE_INPUT_READER_ID,
      commands: [moveInputToCommand('[4]6P', { chargeDurations: 90 })],
    }
    expect(sequenceInputReaderMetadata.getRequiredHistoryFrames?.(definition)).toBeGreaterThanOrEqual(90)
  })
})
