import { describe, expect, it } from 'vitest'
import {
  AXIS_NEGATIVE,
  AXIS_POSITIVE,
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
import {
  createSequenceInputReader,
  DEFAULT_SEQUENCE_READER_PRESET,
  getSequenceReaderPreset,
  isSequenceReaderPreset,
  registerSequenceInputReader,
  resolveSequenceReaderConfig,
  SEQUENCE_INPUT_READER_ID,
  SEQUENCE_READER_PRESET,
  SEQUENCE_READER_PRESETS,
  sequenceInputReader,
  sequenceInputReaderMetadata,
  type SequenceInputReader,
  type SequenceReaderConfig,
  type SequenceReaderExtensionOptions,
  type SequenceReaderFactoryOptions,
  type SequenceReaderPreset,
} from './composition'
import type { ButtonEventMatcher, CandidateResolver, DirectionPatternMatcher, ReplacementRule, TimingOrigin } from './types'
import { readFrames } from './validation'
import { DIRECTION_AXIS, DIRECTION_STEP, type SignFacing } from '../directions'

const TEST_ANY_DOWN = 'test-any-down'
const TEST_PRESS_COUNT = 'test-press-count'

declare module './command' {
  interface DirectionPatternMap {
    [TEST_ANY_DOWN]: { kind: typeof TEST_ANY_DOWN }
  }
  interface ButtonTriggerMap {
    [TEST_PRESS_COUNT]: { kind: typeof TEST_PRESS_COUNT; count: number }
  }
}

const readerPreset: SequenceReaderPreset = SEQUENCE_READER_PRESET.STANDARD
const readerPresetConfig: SequenceReaderConfig | undefined = SEQUENCE_READER_PRESETS[readerPreset]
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
      id: 'reader',
      kind: SEQUENCE_INPUT_READER_ID,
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

describe('sequence reader presets', () => {
  it('resolves strict, standard, and lenient profiles with overrides', () => {
    expect(isSequenceReaderPreset(SEQUENCE_READER_PRESET.STRICT)).toBe(true)
    expect(isSequenceReaderPreset('unknown')).toBe(false)
    expect(DEFAULT_SEQUENCE_READER_PRESET).toBe(SEQUENCE_READER_PRESET.STANDARD)
    expect(getSequenceReaderPreset(SEQUENCE_READER_PRESET.STRICT)).toEqual(SEQUENCE_READER_PRESETS.strict)
    expect(readerPresetConfig).toBeDefined()
    expect(SEQUENCE_READER_PRESETS.strict.negativeEdgeOnPress).toBe(false)
    expect(SEQUENCE_READER_PRESETS.standard.skippedDiagonals).toBe(true)
    expect(SEQUENCE_READER_PRESETS.lenient.earlyButtonFrames)
      .toBeGreaterThan(SEQUENCE_READER_PRESETS.standard.earlyButtonFrames)
    const overridden = resolveSequenceReaderConfig(
      { preset: SEQUENCE_READER_PRESET.STRICT },
      { lateButtonFrames: 12 },
    )
    expect(overridden.preset).toBe(SEQUENCE_READER_PRESET.STRICT)
    expect(overridden.lateButtonFrames).toBe(12)
    expect(overridden.negativeEdgeOnPress).toBe(false)
    expect(() => resolveSequenceReaderConfig({ preset: 'nope' })).toThrow('Unknown sequence reader preset')
    for (const config of [{ simultaneousButtonWindow: -1 }, { lateButtonFrames: 1.5 }, { buttonPriority: ['HP'] }]) {
      expect(() => resolveSequenceReaderConfig(config)).toThrow('Invalid sequence reader option')
    }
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
      preset: SEQUENCE_READER_PRESET.LENIENT,
      config: { lateButtonFrames: 12 },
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
    const definition = { id: 'reader', kind: SEQUENCE_INPUT_READER_ID, commands: [command] }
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
    const earlyButtonFrames = 5
    expect(getReplacementFrames({ id: 'reader', kind: SEQUENCE_INPUT_READER_ID, config: { earlyButtonFrames }, commands: [] })).toBe(earlyButtonFrames)
  })

  it('lets a reader decide whether a move can be replaced', () => {
    const button = (id: string, group: string[]): SequenceCommand => ({
      id,
      kind: SEQUENCE_COMMAND_KIND,
      stages: [{ buttons: [{ groups: [group], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS } }] }],
    })
    const definition = {
      id: 'reader',
      kind: SEQUENCE_INPUT_READER_ID,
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
    const replacementRule: ReplacementRule = { id: 'never', canReplace: () => false, replacementFrames: () => 0 }
    const neverReplaces = createSequenceInputReader({ extensions: { replacementRule } })
    expect(readSecondFrame(neverReplaces)).toMatchObject([{ commandId: 'LK' }])
    expect(neverReplaces.metadata.getReplacementFrames(definition)).toBe(0)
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
    const definition = { id: 'reader', kind: SEQUENCE_INPUT_READER_ID, commands: [] }
    const analysis = reader.analyze(command, definition, player, { tick: 12, minSampleTick: 1 })
    expect(analysis.earlyInputs).toMatchObject([{ framesEarly: 3 }])
  })

  it('validates commands once when compiling a definition', () => {
    const definition = {
      id: 'reader',
      kind: SEQUENCE_INPUT_READER_ID,
      commands: [{ id: 'invalid', kind: SEQUENCE_COMMAND_KIND, stages: [] }],
    }
    const player = createPlayerState<SignFacing>('p1', AXIS_POSITIVE)
    expect(() => sequenceInputReader(
      definition,
      player,
      { direction: {}, held: [], pressed: [], released: [] },
      { tick: 1 },
    )).toThrow('needs at least one stage')
    const prioritized = { id: 'reader', kind: SEQUENCE_INPUT_READER_ID, commands: [{ ...QCF_PUNCH, priority: 1.5 }] }
    expect(() => sequenceInputReader(prioritized, player, { direction: {}, held: [], pressed: [], released: [] }, { tick: 1 })).toThrow('invalid priority')
  })
})
