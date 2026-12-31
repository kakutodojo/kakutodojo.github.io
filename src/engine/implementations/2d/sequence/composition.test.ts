import { describe, expect, it } from 'vitest'
import {
  AXIS_NEGATIVE,
  AXIS_POSITIVE,
  BUTTON_EDGE,
  createExtensionRegistry,
  createPlayerState,
  updateInput,
  type InputReaderMetadata,
  type InputReaderStrategy,
  type PlayerInputFrame,
  type PlayerState,
} from '@/engine'
import {
  BUTTON_TRIGGER_KIND,
  DIRECTION_PATTERN_KIND,
  DIRECTION_REGION,
  SEQUENCE_COMMAND_KIND,
  type ButtonTriggerMap,
  type DirectionPatternMap,
  type SequenceCommand,
} from './command'
import { SEQUENCE_CHECK } from './checks'
import {
  createSequenceInputReader,
  registerSequenceInputReader,
  SEQUENCE_INPUT_READER_ID,
  sequenceInputReader,
  sequenceInputReaderMetadata,
  type SequenceInputReader,
  type SequenceReaderExtensionOptions,
  type SequenceReaderFactoryOptions,
} from './composition'
import type { ButtonEventMatcher, CandidateResolver, DirectionPatternMatcher, ReplacementRule, TimingOrigin } from './types'
import { readSequenceReaderConfig } from './reader-config'
import { createSequenceHarness, parseFrames, TEST_READER_CONFIG } from './test-harness'
import { readFrames } from './validation'
import { DIRECTION_AXIS, DIRECTION_STEP, type SignFacing } from '../directions'

const TEST_ANY_DOWN = 'test-any-down'
const TEST_PRESS_COUNT = 'test-press-count'
const READER_ID = 'reader'
const INVALID_READER_OPTION = 'Invalid sequence reader option'

declare module './command' {
  interface DirectionPatternMap {
    [TEST_ANY_DOWN]: { kind: typeof TEST_ANY_DOWN }
  }
  interface ButtonTriggerMap {
    [TEST_PRESS_COUNT]: { kind: typeof TEST_PRESS_COUNT; count: number }
  }
}

const QCF_PUNCH: SequenceCommand = {
  id: 'qcf-p',
  kind: SEQUENCE_COMMAND_KIND,
  stages: [{
    directions: {
      kind: DIRECTION_PATTERN_KIND.SEQUENCE,
      steps: [
        { accepts: [DIRECTION_STEP.DOWN] },
        { accepts: [DIRECTION_STEP.DOWN_FORWARD] },
        { accepts: [DIRECTION_STEP.FORWARD] },
      ],
    },
    buttons: [{
      groups: [['LP', 'MP', 'HP']],
      trigger: { kind: BUTTON_TRIGGER_KIND.PRESS },
    }],
  }],
}

const LONG_CHARGE: SequenceCommand = {
  id: 'long-charge',
  kind: SEQUENCE_COMMAND_KIND,
  stages: [{
    directions: {
      kind: DIRECTION_PATTERN_KIND.SEQUENCE,
      steps: [
        { accepts: DIRECTION_REGION.BACK, minHoldFrames: 200 },
        { accepts: [DIRECTION_STEP.FORWARD] },
      ],
    },
  }],
}

describe('sequence reader button window analysis', () => {
  const firstStage = 0
  const punchPresses = '+LP+MP+HP'
  const cancelCommand = { ...QCF_PUNCH, cancelledMove: { minFrames: 1, activeFrames: 3, maxFrames: 5 } }
  const heldCancelWindow = { stage: firstStage, referenceTick: 5, minOffset: -4, maxOffset: 0 }
  const analyze = (frames: string, command = QCF_PUNCH) => (
    createSequenceHarness({ commands: [command] }).run(parseFrames(frames)).at(-1)!.analysis
  )

  it('keeps the same inclusive window for an on-time button, a late button, and a missing button', () => {
    const window = { stage: firstStage, referenceTick: 3, minOffset: 0, maxOffset: TEST_READER_CONFIG.lateButtonFrames }
    expect(analyze(`2 3 6*3 6${punchPresses}`)).toMatchObject({ completed: true, buttonWindows: [{ ...window, buttonTick: 6 }] })
    expect(analyze(`2 3 6*4 6${punchPresses}`)).toMatchObject({ completed: false, buttonWindows: [{ ...window, buttonTick: 7 }] })
    expect(analyze('2 3 6 5*5').buttonWindows).toEqual([window])
    expect(analyze('2 3 5+LP').buttonWindows).toBeUndefined()
  })

  it('uses the last held frame and the stage override for a single direction', () => {
    const lateButtonFrames = 1
    const command: SequenceCommand = {
      ...QCF_PUNCH,
      stages: [{
        ...QCF_PUNCH.stages[firstStage],
        directions: { kind: DIRECTION_PATTERN_KIND.SEQUENCE, steps: [{ accepts: [DIRECTION_STEP.DOWN] }] },
        lateButtonFrames,
      }],
    }
    const window = { stage: firstStage, referenceTick: 4, minOffset: -3, maxOffset: lateButtonFrames }
    expect(analyze(`2*4 5${punchPresses}`, command)).toMatchObject({ completed: true, buttonWindows: [{ ...window, buttonTick: 5 }] })
    expect(analyze('2*4 5', command).buttonWindows).toEqual([window])
  })

  it('uses the charge deadline when it closes the window sooner', () => {
    const chargeToButtonFrames = 3
    const command: SequenceCommand = {
      ...QCF_PUNCH,
      stages: [{
        ...LONG_CHARGE.stages[firstStage],
        directions: { kind: DIRECTION_PATTERN_KIND.SEQUENCE, steps: [{ accepts: DIRECTION_REGION.BACK, minHoldFrames: 3 }, { accepts: [DIRECTION_STEP.FORWARD] }] },
        buttons: QCF_PUNCH.stages[firstStage]!.buttons,
        chargeToButtonFrames,
      }],
    }
    const window = { stage: firstStage, referenceTick: 3, minOffset: 2, maxOffset: chargeToButtonFrames }
    expect(analyze(`4*3 5 6 6${punchPresses}`, command)).toMatchObject({ completed: true, buttonWindows: [{ ...window, buttonTick: 6 }] })
    expect(analyze(`4*3 5 6*2 6${punchPresses}`, command)).toMatchObject({ completed: false, buttonWindows: [{ ...window, buttonTick: 7 }] })
  })

  it('uses the appropriate cancel window for a held or released chord', () => {
    const window = { ...heldCancelWindow, buttonTick: 1 }
    expect(analyze(`5${punchPresses} 5 2 3 6`, cancelCommand)).toMatchObject({ completed: true, buttonWindows: [window] })
    expect(analyze(`5${punchPresses} 5-LP-MP-HP 2 3 6`, cancelCommand)).toMatchObject({ completed: false, buttonWindows: [{ ...window, minOffset: -2 }] })
  })

  it('uses the longest cancel window when the chord is missing or incomplete', () => {
    for (const frames of ['5*2 2 3 6 5', '5+LP 5 2 3 6 5', '5*2 2 3 6+LP 5']) {
      const { completed, buttonWindows } = analyze(frames, cancelCommand)
      expect({ completed, buttonWindows }, frames).toEqual({ completed: false, buttonWindows: [heldCancelWindow] })
    }
  })

  it('reports passing upper-bound limits for motion steps, buttons, chords, charges, cancels, holds, double taps, rotations, and stage gaps', () => {
    const buttons = ['LP', 'MP', 'HP'].map((button) => ({ button, edge: BUTTON_EDGE.PRESS }))
    const qcfLimits = analyze(`2 3 6*3 6${punchPresses}`).limits
    expect(qcfLimits).toEqual([
      { check: SEQUENCE_CHECK.DIRECTION_STEP_GAP, stage: firstStage, tick: 2, actual: 1, allowed: TEST_READER_CONFIG.directionStepGapFrames, tightest: 1, inputs: { direction: DIRECTION_STEP.DOWN, nextDirection: DIRECTION_STEP.DOWN_FORWARD }, span: { startTick: 2, endTick: 2 } },
      { check: SEQUENCE_CHECK.DIRECTION_STEP_GAP, stage: firstStage, tick: 3, actual: 1, allowed: TEST_READER_CONFIG.directionStepGapFrames, tightest: 1, inputs: { direction: DIRECTION_STEP.DOWN_FORWARD, nextDirection: DIRECTION_STEP.FORWARD }, span: { startTick: 3, endTick: 3 } },
      { check: SEQUENCE_CHECK.BUTTON_WINDOW, stage: firstStage, tick: 6, actual: 3, allowed: TEST_READER_CONFIG.lateButtonFrames, tightest: 0, inputs: { buttons, direction: DIRECTION_STEP.FORWARD, directionTick: 3 }, span: { startTick: 6, endTick: 6 } },
      { check: SEQUENCE_CHECK.CHORD_WINDOW, stage: firstStage, tick: 6, actual: 0, allowed: TEST_READER_CONFIG.simultaneousButtonWindow, tightest: 0, inputs: { buttons }, span: { startTick: 6, endTick: 6 } },
    ])

    const cancelLimits = analyze(`5${punchPresses} 5 2 3 6`, cancelCommand).limits
    expect(cancelLimits).toContainEqual(expect.objectContaining({ check: SEQUENCE_CHECK.CANCEL_WINDOW, stage: firstStage, tick: 5, actual: 4, allowed: 4 }))

    const zeroWindowCommand: SequenceCommand = { ...QCF_PUNCH, stages: [{ ...QCF_PUNCH.stages[firstStage], lateButtonFrames: 0 }] }
    const zeroWindowLimits = createSequenceHarness({ commands: [zeroWindowCommand], config: { ...TEST_READER_CONFIG, simultaneousButtonWindow: 0 } }).run(parseFrames(`2 3 6${punchPresses}`)).at(-1)!.analysis.limits
    expect(zeroWindowLimits?.filter(({ allowed, tightest }) => allowed === tightest).map(({ check }) => check)).toEqual([SEQUENCE_CHECK.BUTTON_WINDOW, SEQUENCE_CHECK.CHORD_WINDOW])

    const chargeCommand: SequenceCommand = {
      ...QCF_PUNCH,
      stages: [{
        ...LONG_CHARGE.stages[firstStage],
        directions: { kind: DIRECTION_PATTERN_KIND.SEQUENCE, steps: [{ accepts: DIRECTION_REGION.BACK, minHoldFrames: 3 }, { accepts: [DIRECTION_STEP.FORWARD] }] },
        buttons: [{ groups: [['LP']], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS } }],
        chargeToButtonFrames: 3,
      }],
    }
    expect(analyze('4*3 5 6 6+LP', chargeCommand).limits).toContainEqual(expect.objectContaining({ check: SEQUENCE_CHECK.CHARGE_TO_BUTTON, stage: firstStage, tick: 6, actual: 3, allowed: 3 }))

    const doubleTapCommand: SequenceCommand = {
      id: 'dash',
      kind: SEQUENCE_COMMAND_KIND,
      stages: [
        { directions: { kind: DIRECTION_PATTERN_KIND.TAP, step: DIRECTION_STEP.FORWARD } },
        { directions: { kind: DIRECTION_PATTERN_KIND.TAP, step: DIRECTION_STEP.FORWARD }, doubleTapFrames: 4 },
      ],
    }
    expect(analyze('6*4 5*4 6', doubleTapCommand).limits).toEqual([
      { check: SEQUENCE_CHECK.DOUBLE_TAP_HOLD, stage: 1, tick: 4, actual: 4, allowed: 4, tightest: 1, inputs: { direction: DIRECTION_STEP.FORWARD }, span: { startTick: 1, endTick: 4 } },
      { check: SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL, stage: 1, tick: 9, actual: 4, allowed: 4, tightest: 1, inputs: { direction: DIRECTION_STEP.FORWARD }, span: { startTick: 9, endTick: 9 } },
    ])

    const holdCommand: SequenceCommand = {
      id: 'hold',
      kind: SEQUENCE_COMMAND_KIND,
      stages: [{ buttons: [{ groups: [['LP']], trigger: { kind: BUTTON_TRIGGER_KIND.HOLD, minFrames: 2, maxFrames: 4, release: true } }] }],
    }
    expect(analyze('5+LP 5*3 5-LP', holdCommand).limits).toEqual([
      { check: SEQUENCE_CHECK.HOLD_DURATIONS, stage: firstStage, tick: 4, actual: 4, allowed: 4, tightest: 2, inputs: { heldInput: 'LP' }, span: { startTick: 1, endTick: 4 } },
    ])

    const exactHoldCommand: SequenceCommand = {
      id: 'exact-hold',
      kind: SEQUENCE_COMMAND_KIND,
      stages: [{ buttons: [{ groups: [['LP']], trigger: { kind: BUTTON_TRIGGER_KIND.HOLD, minFrames: 3, maxFrames: 3, release: true } }] }],
    }
    expect(analyze('5+LP 5*2 5-LP', exactHoldCommand).limits).toMatchObject([{ check: SEQUENCE_CHECK.HOLD_DURATIONS, allowed: 3, tightest: 3 }])

    const linkFrames = '5+LP 5-LP 5*2 5+MP'
    const linkCommand: SequenceCommand = {
      id: 'link',
      kind: SEQUENCE_COMMAND_KIND,
      stages: [
        { buttons: [{ groups: [['LP']], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS } }] },
        { buttons: [{ groups: [['MP']], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS } }], minGapFromPrevious: 2, maxGapFromPrevious: 4 },
      ],
    }
    expect(analyze(linkFrames, linkCommand).limits).toEqual([
      { check: SEQUENCE_CHECK.STAGE_GAPS, stage: 1, tick: 5, actual: 4, allowed: 4, tightest: 2, span: { startTick: 5, endTick: 5 } },
    ])

    const exactLinkCommand: SequenceCommand = {
      ...linkCommand,
      stages: [linkCommand.stages[firstStage]!, { ...linkCommand.stages[1]!, minGapFromPrevious: 4, maxGapFromPrevious: 4 }],
    }
    expect(analyze(linkFrames, exactLinkCommand).limits).toMatchObject([{ check: SEQUENCE_CHECK.STAGE_GAPS, allowed: 4, tightest: 4 }])

    const rotationCommand: SequenceCommand = {
      id: 'spin',
      kind: SEQUENCE_COMMAND_KIND,
      stages: [{ directions: { kind: DIRECTION_PATTERN_KIND.ROTATION, minDirections: 4, rotations: 1, maxFrames: 6 } }],
    }
    for (const frames of ['6 2*4 4 8', '6 3 2 1 4 7 8']) {
      expect(analyze(frames, rotationCommand).limits, frames).toEqual([
        { check: SEQUENCE_CHECK.TURN_DURATION, stage: firstStage, tick: 7, actual: 6, allowed: 6, tightest: 3, span: { startTick: 7, endTick: 7 } },
      ])
    }
  })
})

describe('sequence reader metadata', () => {
  it('describes commands semantically without display symbols', () => {
    const description = sequenceInputReaderMetadata.describeCommand?.(QCF_PUNCH)
    expect(description).toEqual({
      stages: [{
        directions: {
          pattern: 'sequence',
          steps: [{ accepts: ['down'] }, { accepts: ['down-forward'] }, { accepts: ['forward'] }],
        },
        buttons: [{
          groups: [['LP', 'MP', 'HP']],
          trigger: 'press',
        }],
      }],
    })
    expect(sequenceInputReaderMetadata.describeDirection?.(
      { [DIRECTION_AXIS.HORIZONTAL]: AXIS_POSITIVE, [DIRECTION_AXIS.VERTICAL]: AXIS_NEGATIVE },
      AXIS_POSITIVE,
    )).toBe(DIRECTION_STEP.DOWN_FORWARD)
    expect(sequenceInputReaderMetadata.describeDirection?.(
      { [DIRECTION_AXIS.HORIZONTAL]: AXIS_NEGATIVE, [DIRECTION_AXIS.VERTICAL]: AXIS_NEGATIVE },
      AXIS_NEGATIVE,
    )).toBe(DIRECTION_STEP.DOWN_FORWARD)
  })

  it('describes charges, rotations, and every alternative', () => {
    const description = sequenceInputReaderMetadata.describeCommand?.({
      id: 'mixed',
      kind: SEQUENCE_COMMAND_KIND,
      stages: [
        LONG_CHARGE.stages[0],
        { directions: { kind: DIRECTION_PATTERN_KIND.ROTATION, minDirections: 4, rotations: 2 } },
        {
          directions: {
            kind: DIRECTION_PATTERN_KIND.ALTERNATIVES,
            patterns: [
              { kind: DIRECTION_PATTERN_KIND.TAP, step: DIRECTION_STEP.FORWARD },
              { kind: DIRECTION_PATTERN_KIND.SEQUENCE, steps: [{ accepts: [DIRECTION_STEP.DOWN] }] },
            ],
          },
        },
      ],
    })
    expect(description?.stages.map((stage) => stage.directions)).toEqual([
      { pattern: 'sequence', steps: [{ region: 'back', minHoldFrames: 200 }, { accepts: ['forward'] }] },
      { pattern: 'rotation', properties: { minDirections: 4, rotations: 2 } },
      {
        pattern: 'alternatives',
        alternatives: [
          { pattern: 'tap', steps: [{ accepts: ['forward'] }] },
          { pattern: 'sequence', steps: [{ accepts: ['down'] }] },
        ],
      },
    ])
  })

  it('computes required history frames from holds and windows', () => {
    const frames = sequenceInputReaderMetadata.getRequiredHistoryFrames?.({
      id: READER_ID,
      kind: SEQUENCE_INPUT_READER_ID,
      config: TEST_READER_CONFIG,
      commands: [LONG_CHARGE],
    })
    expect(frames).toBeGreaterThanOrEqual(200)
  })

  it('returns undefined for commands of another kind or malformed commands', () => {
    expect(sequenceInputReaderMetadata.describeCommand?.({ id: 'other', kind: 'motion' })).toBeUndefined()
    expect(sequenceInputReaderMetadata.describeCommand?.({ id: 'bad', kind: SEQUENCE_COMMAND_KIND, stages: 'nope' }))
      .toBeUndefined()
  })
})

describe('sequence reader config', () => {
  it('requires every timing rule and accepts a button priority', () => {
    const buttonPriority = [['HP'], ['LP']]
    expect(readSequenceReaderConfig({ ...TEST_READER_CONFIG, buttonPriority })).toEqual({ ...TEST_READER_CONFIG, buttonPriority })
    for (const key of Object.keys(TEST_READER_CONFIG)) {
      expect(() => readSequenceReaderConfig({ ...TEST_READER_CONFIG, [key]: undefined }), key).toThrow(`${INVALID_READER_OPTION} “${key}”`)
    }
    for (const config of [{ simultaneousButtonWindow: -1 }, { lateButtonFrames: 1.5 }, { buttonPriority: ['HP'] }]) {
      expect(() => readSequenceReaderConfig({ ...TEST_READER_CONFIG, ...config })).toThrow(INVALID_READER_OPTION)
    }
    expect(() => readSequenceReaderConfig()).toThrow(INVALID_READER_OPTION)
  })
})

describe('sequence reader composition', () => {
  it('creates readers with custom options and registers them in a registry', () => {
    const resolver: CandidateResolver = {
      id: 'none',
      resolve: () => undefined,
    }
    const extensionOptions: SequenceReaderExtensionOptions = { resolver }
    const factoryOptions: SequenceReaderFactoryOptions = {
      extensions: extensionOptions,
    }
    const reader: SequenceInputReader = createSequenceInputReader(factoryOptions)
    expect(reader.strategy).toBeTypeOf('function')

    const registry = createExtensionRegistry<InputReaderStrategy<PlayerState<SignFacing>>, InputReaderMetadata<SignFacing>>('input-reader')
    registerSequenceInputReader(registry, reader)
    expect(registry.require(SEQUENCE_INPUT_READER_ID)).toBe(reader.strategy)
    expect(registry.getMetadata(SEQUENCE_INPUT_READER_ID)).toBe(reader.metadata)

    expect(sequenceInputReader).toBeTypeOf('function')
  })

  it('validates, matches, and describes pattern and trigger kinds added by composed matchers', () => {
    const anyDownMatcher: DirectionPatternMatcher<DirectionPatternMap[typeof TEST_ANY_DOWN]> = {
      kind: TEST_ANY_DOWN,
      validate: () => ({ kind: TEST_ANY_DOWN }),
      match: (_pattern, window, context) => {
        const sample = window.samples.find((entry) => entry.tick >= context.fromTick && entry.direction[DIRECTION_AXIS.VERTICAL] === AXIS_NEGATIVE)
        return { matches: sample ? [{ matched: [], startTick: sample.tick, endTick: sample.tick }] : [] }
      },
      describe: () => ({ pattern: TEST_ANY_DOWN }),
      requiredHistoryFrames: () => 0,
      idealFrames: () => 1,
    }
    const pressCountMatcher: ButtonEventMatcher<ButtonTriggerMap[typeof TEST_PRESS_COUNT]> = {
      kind: TEST_PRESS_COUNT,
      validate: (trigger, commandId) => ({
        kind: TEST_PRESS_COUNT,
        count: readFrames(trigger, 'count', 1, commandId, 'press count'),
      }),
      match: (event, window) => {
        const presses = window.samples.filter((sample) => sample.pressed.some((button) => event.groups.flat().includes(button)))
        const last = presses[event.trigger.count - 1]
        return { matches: last ? [{ matched: [], startTick: presses[0]?.tick ?? last.tick, endTick: last.tick }] : [] }
      },
      requiredHistoryFrames: () => 0,
      idealFrames: ({ count }) => count * 2 - 1,
      heldState: () => ({ before: false, after: true }),
    }
    const reader = createSequenceInputReader({
      extensions: { patternMatchers: [anyDownMatcher], buttonMatchers: [pressCountMatcher] },
    })
    const command: SequenceCommand = {
      id: 'down-pp',
      kind: SEQUENCE_COMMAND_KIND,
      stages: [{
        directions: { kind: TEST_ANY_DOWN },
        buttons: [{ groups: [['P']], trigger: { kind: TEST_PRESS_COUNT, count: 2 } }],
      }],
    }
    expect(reader.metadata.describeCommand?.(command)?.stages).toEqual([{
      directions: { pattern: TEST_ANY_DOWN },
      buttons: [{ groups: [['P']], trigger: TEST_PRESS_COUNT }],
    }])
    const definition = { id: READER_ID, kind: SEQUENCE_INPUT_READER_ID, config: TEST_READER_CONFIG, commands: [command] }
    const player = createPlayerState<SignFacing>('p1', AXIS_POSITIVE)
    const press: PlayerInputFrame = { direction: {}, held: ['P'], pressed: ['P'], released: [] }
    const frames: PlayerInputFrame[] = [
      { direction: { [DIRECTION_AXIS.VERTICAL]: AXIS_NEGATIVE }, held: [], pressed: [], released: [] },
      press,
      { direction: {}, held: [], pressed: [], released: ['P'] },
      press,
    ]
    const statuses = frames.map((frame, index) => {
      updateInput(player, frame, index + 1)
      return reader.strategy(definition, player, frame, { tick: index + 1, minSampleTick: 1 }).recognized.map((move) => move.commandId)
    })
    expect(statuses).toEqual([[], [], [], ['down-pp']])
    expect(() => sequenceInputReader(definition, player, press, { tick: 5 })).toThrow('unknown direction pattern kind')
  })

  it('describes ideal lengths, stages, and replacement windows', () => {
    const { getIdealFrames, selectStages, hasSameInput, getReplacementFrames, describeCommand } = createSequenceInputReader().metadata
    const press = [{ groups: [['P']], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS } }]
    const command = (id: string, stages: SequenceCommand['stages']): SequenceCommand => ({ id, kind: SEQUENCE_COMMAND_KIND, stages })
    const rotation = { kind: DIRECTION_PATTERN_KIND.ROTATION, minDirections: 4, rotations: 2 }
    const tap = { directions: { kind: DIRECTION_PATTERN_KIND.TAP, step: DIRECTION_STEP.FORWARD } }
    const followUpGap = { minGapFromPrevious: 6, maxGapFromPrevious: 9 }
    const chain = command('chain', [...QCF_PUNCH.stages, { buttons: press, ...followUpGap }])
    const lengths = [
      QCF_PUNCH,
      command('rotation', [{ directions: rotation, buttons: press }]),
      command('taps', [tap, tap]),
      command('motion and tap', [{ directions: QCF_PUNCH.stages[0]!.directions! }, tap]),
      command('presses', [{ buttons: press }, { buttons: press }]),
      command('release', [{ buttons: [{ groups: [['P']], trigger: { kind: BUTTON_TRIGGER_KIND.RELEASE } }] }]),
      command('hold', [{ buttons: [{ groups: [['P']], trigger: { kind: BUTTON_TRIGGER_KIND.HOLD, minFrames: 5, release: true } }] }]),
      chain,
      command('release and press', [{ buttons: [{ groups: [['K']], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS } }, { groups: [['P']], trigger: { kind: BUTTON_TRIGGER_KIND.RELEASE } }] }]),
    ].map((entry) => getIdealFrames(entry))
    expect(lengths).toEqual([3, 6, 3, 5, 3, 2, 6, 9, 2])

    expect(describeCommand(chain)?.stages[1]).toMatchObject(followUpGap)
    expect(selectStages(chain, { from: 0, to: 1 })).toBe(chain)
    const followUp = selectStages(chain, { from: 1, to: 1 })
    expect(followUp.id).toBe('chain#2')
    const plainPress = command('P', [{ buttons: press }])
    expect(hasSameInput(followUp, plainPress)).toBe(true)
    expect(hasSameInput(followUp, chain)).toBe(false)
    expect(hasSameInput(command('timed', [{ buttons: press, minGapFromPrevious: 5 }]), plainPress)).toBe(false)
    const chord = (group: string[]) => command(group.join('+'), [{ buttons: [{ groups: [group], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS } }] }])
    expect(hasSameInput(chord(['K', 'P']), chord(['P', 'K']))).toBe(true)
    expect(() => selectStages(chain, { from: 1, to: 2 })).toThrow('has no stages')
    const simultaneousButtonWindow = 5
    expect(getReplacementFrames({ id: READER_ID, kind: SEQUENCE_INPUT_READER_ID, config: { ...TEST_READER_CONFIG, simultaneousButtonWindow }, commands: [] })).toBe(simultaneousButtonWindow)
  })

  it('lets a reader decide whether a move can be replaced', () => {
    const button = (id: string, group: string[]): SequenceCommand => ({
      id,
      kind: SEQUENCE_COMMAND_KIND,
      stages: [{ buttons: [{ groups: [group], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS } }] }],
    })
    const definition = {
      id: READER_ID,
      kind: SEQUENCE_INPUT_READER_ID,
      config: TEST_READER_CONFIG,
      commands: [button('LP', ['LP']), button('LK', ['LK']), button('throw', ['LP', 'LK'])],
    }
    const readSecondFrame = (reader: SequenceInputReader) => {
      const player = createPlayerState<SignFacing>('p1', AXIS_POSITIVE)
      const first: PlayerInputFrame = { direction: {}, held: ['LP'], pressed: ['LP'], released: [] }
      const second: PlayerInputFrame = { direction: {}, held: ['LP', 'LK'], pressed: ['LK'], released: [] }
      updateInput(player, first, 1)
      const { recognized } = reader.strategy(definition, player, first, { tick: 1 })
      updateInput(player, second, 2)
      return reader.strategy(definition, player, second, { tick: 2, recognized }).recognized
    }
    expect(readSecondFrame(createSequenceInputReader())).toMatchObject([{ commandId: 'throw', replaces: { commandId: 'LP', tick: 1 } }])
    const replacementRule: ReplacementRule = { id: 'never', canReplace: () => false }
    const neverReplaces = createSequenceInputReader({ extensions: { replacementRule } })
    expect(readSecondFrame(neverReplaces)).toMatchObject([{ commandId: 'LK' }])
  })

  it('tries added timing origins before the built-in ones', () => {
    const origin: TimingOrigin = { id: 'cue', originTick: () => 10 }
    const reader = createSequenceInputReader({ extensions: { origins: [origin] } })
    const command: SequenceCommand = {
      id: 'cued-press',
      kind: SEQUENCE_COMMAND_KIND,
      stages: [{ buttons: [{ groups: [['P']], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS } }], minGapFromPrevious: 5 }],
    }
    const player = createPlayerState<SignFacing>('p1', AXIS_POSITIVE)
    const press: PlayerInputFrame = { direction: {}, held: ['P'], pressed: ['P'], released: [] }
    updateInput(player, press, 12)
    const definition = { id: READER_ID, kind: SEQUENCE_INPUT_READER_ID, config: TEST_READER_CONFIG, commands: [] }
    const analysis = reader.analyze(command, definition, player, { tick: 12, minSampleTick: 1 })
    expect(analysis.earlyInputs).toMatchObject([{ framesEarly: 3 }])
  })

  it('validates commands once when compiling a definition', () => {
    const definition = {
      id: READER_ID,
      kind: SEQUENCE_INPUT_READER_ID,
      config: TEST_READER_CONFIG,
      commands: [{ id: 'invalid', kind: SEQUENCE_COMMAND_KIND, stages: [] }],
    }
    const player = createPlayerState<SignFacing>('p1', AXIS_POSITIVE)
    expect(() => sequenceInputReader(
      definition,
      player,
      { direction: {}, held: [], pressed: [], released: [] },
      { tick: 1 },
    )).toThrow('needs at least one stage')
    const fractionalPriority = 1.5
    const prioritized = { id: READER_ID, kind: SEQUENCE_INPUT_READER_ID, config: TEST_READER_CONFIG, commands: [{ ...QCF_PUNCH, priority: fractionalPriority }] }
    expect(() => sequenceInputReader(prioritized, player, { direction: {}, held: [], pressed: [], released: [] }, { tick: 1 })).toThrow('invalid priority')
  })
})
