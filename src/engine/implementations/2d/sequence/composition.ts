import {
  createExtensionRegistry,
  DEFAULT_INPUT_HISTORY_LIMIT,
  type CommandDescription,
  type ExtensionRegistry,
  type InputReaderDefinition,
  type InputReaderMetadata,
  type InputReaderStrategy,
  type PlayerState,
} from '@/engine'
import type { TargetAnalyzer } from '@/engine/observers/input-analysis'
import { createCommandCompiler } from './compile'
import { MIN_STAGE_GAP_FRAMES } from './command'
import { cancelledMoveFeature, getCancelledMove } from './features/cancelled-move'
import { priorityFeature } from './features/priority'
import { readerOverridesFeature } from './features/reader-overrides'
import { createMatchRun } from './matching'
import { getIdealFrames, hasSameStages, pickGapBounds, selectStagePress, selectStages } from './stage-metadata'
import { recognizeCommand } from './reader'
import { createTargetAnalysis } from './target-analysis'
import { alternativesPatternMatcher } from './patterns/alternatives'
import { rotationPatternMatcher } from './patterns/rotation'
import { sequencePatternMatcher } from './patterns/sequence'
import { tapPatternMatcher } from './patterns/tap'
import { holdButtonMatcher } from './buttons/hold'
import { pressButtonMatcher } from './buttons/press'
import { pressOrReleaseButtonMatcher } from './buttons/press-or-release'
import { releaseButtonMatcher } from './buttons/release'
import { buttonWindowConstraint, cancelWindowConstraint, chargeToButtonConstraint } from './constraints/button-window'
import { chordWindowConstraint } from './constraints/chord-window'
import { doubleTapConstraint } from './constraints/double-tap'
import { heldButtonsConstraint } from './constraints/held-buttons'
import { holdDurationsConstraint } from './constraints/hold-durations'
import { lenienciesConstraint } from './constraints/leniencies'
import { stageGapsConstraint } from './constraints/stage-gaps'
import { attemptStartOrigin } from './origins/attempt-start'
import { previousStageOrigin } from './origins/previous-stage'
import { betterMoveReplacement } from './replacements/better-move'
import { priorityResolver } from './resolvers/priority'
import { resolveSequenceReaderConfig, type SequenceReaderConfig, type SequenceReaderPreset } from './presets'
import type {
  ButtonEventMatcher,
  CandidateResolver,
  CommandFeature,
  CompiledCommand,
  DirectionPatternMatcher,
  MatchConstraint,
  ReplacementRule,
  SequenceEngineExtensions,
  TimingOrigin,
} from './types'
import type { SignFacing } from '../directions'
import { getDirectionStep } from './samples'
import { createPatternOperations } from './pattern-operations'

export {
  DEFAULT_SEQUENCE_READER_PRESET,
  getSequenceReaderPreset,
  isSequenceReaderPreset,
  resolveSequenceReaderConfig,
  SEQUENCE_READER_PRESET,
  SEQUENCE_READER_PRESETS,
  type SequenceReaderConfig,
  type SequenceReaderPreset,
} from './presets'

export const SEQUENCE_INPUT_READER_ID = 'sequence'

const HISTORICAL_BUFFER_FRAMES = 30
const OPEN_ENDED_GAP_FRAMES = 60

export type SequenceReaderExtensionOptions = {
  patternMatchers?: readonly DirectionPatternMatcher[]
  buttonMatchers?: readonly ButtonEventMatcher[]
  constraints?: readonly MatchConstraint[]
  features?: readonly CommandFeature[]
  origins?: readonly TimingOrigin[]
  resolver?: CandidateResolver
  replacementRule?: ReplacementRule
}

export type SequenceReaderFactoryOptions = {
  preset?: SequenceReaderPreset
  config?: Partial<SequenceReaderConfig>
  extensions?: SequenceReaderExtensionOptions
}

const DEFAULT_PATTERN_MATCHERS: readonly DirectionPatternMatcher[] = [
  sequencePatternMatcher,
  rotationPatternMatcher,
  alternativesPatternMatcher,
  tapPatternMatcher,
]

const DEFAULT_BUTTON_MATCHERS: readonly ButtonEventMatcher[] = [
  pressButtonMatcher,
  releaseButtonMatcher,
  pressOrReleaseButtonMatcher,
  holdButtonMatcher,
]

const DEFAULT_CONSTRAINTS: readonly MatchConstraint[] = [
  doubleTapConstraint,
  stageGapsConstraint,
  heldButtonsConstraint,
  holdDurationsConstraint,
  lenienciesConstraint,
  chargeToButtonConstraint,
  buttonWindowConstraint,
  cancelWindowConstraint,
  chordWindowConstraint,
]

const DEFAULT_FEATURES: readonly CommandFeature[] = [
  priorityFeature,
  readerOverridesFeature,
  cancelledMoveFeature,
]

const DEFAULT_ORIGINS: readonly TimingOrigin[] = [
  previousStageOrigin,
  attemptStartOrigin,
]

function createRegistry<T>(label: string, items: readonly T[], keyOf: (item: T) => string): ExtensionRegistry<T> {
  const registry = createExtensionRegistry<T>(label)
  for (const item of items) registry.register(keyOf(item), item)
  return registry
}

function assertUniqueIds<T extends { id: string }>(label: string, items: readonly T[]): readonly T[] {
  createRegistry(label, items, (item) => item.id)
  return items
}

function createSequenceExtensions(options: SequenceReaderExtensionOptions | undefined): SequenceEngineExtensions {
  return {
    patterns: createPatternOperations(createRegistry(
      'sequence-direction-pattern',
      [...DEFAULT_PATTERN_MATCHERS, ...(options?.patternMatchers ?? [])],
      (matcher) => matcher.kind,
    )),
    buttonMatchers: createRegistry(
      'sequence-button-event',
      [...DEFAULT_BUTTON_MATCHERS, ...(options?.buttonMatchers ?? [])],
      (matcher) => matcher.kind,
    ),
    constraints: assertUniqueIds('sequence-constraint', [...DEFAULT_CONSTRAINTS, ...(options?.constraints ?? [])]),
    features: assertUniqueIds('sequence-command-feature', [...DEFAULT_FEATURES, ...(options?.features ?? [])]),
    origins: assertUniqueIds('sequence-timing-origin', [...(options?.origins ?? []), ...DEFAULT_ORIGINS]),
    resolver: options?.resolver ?? priorityResolver,
    replacementRule: options?.replacementRule ?? betterMoveReplacement,
  }
}

function getRequiredHistoryFramesForCommand(
  command: CompiledCommand,
  extensions: SequenceEngineExtensions,
): number {
  let required = 0
  for (const stage of command.stages) {
    const directionHoldFrames = stage.directions ? extensions.patterns.requiredHistoryFrames(stage.directions) : 0
    const buttonHoldFrames = Math.max(0, ...(stage.buttons ?? []).map(({ trigger }) => (
      extensions.buttonMatchers.require(trigger.kind).requiredHistoryFrames(trigger)
    )))
    const gapFrames = stage.maxGapFromPrevious ?? (stage.minGapFromPrevious ?? MIN_STAGE_GAP_FRAMES) + (stage.index > 0 ? OPEN_ENDED_GAP_FRAMES : 0)
    required += gapFrames + directionHoldFrames + buttonHoldFrames
  }
  return required
}

// Open-ended and attempt-relative gaps can need the full history.
function getSearchFrames(command: CompiledCommand, extensions: SequenceEngineExtensions): number | undefined {
  const isBounded = command.stages.every(({ index, minGapFromPrevious, maxGapFromPrevious }) => (
    index === 0 ? minGapFromPrevious === undefined && maxGapFromPrevious === undefined : maxGapFromPrevious !== undefined
  ))
  return isBounded ? getRequiredHistoryFramesForCommand(command, extensions) : undefined
}

function describeCommand(command: CompiledCommand, extensions: SequenceEngineExtensions): CommandDescription {
  return {
    stages: command.stages.map((stage) => ({
      directions: stage.directions && extensions.patterns.describe(stage.directions),
      buttons: stage.buttons?.map(({ groups, trigger }) => ({ groups: groups.map((group) => [...group]), trigger: trigger.kind })),
      ...pickGapBounds(stage),
    })),
  }
}

export type SequenceInputReader = {
  strategy: InputReaderStrategy<PlayerState<SignFacing>>
  metadata: Required<InputReaderMetadata<SignFacing>>
  analyze: TargetAnalyzer<PlayerState<SignFacing>>
}

export function createSequenceInputReader(options?: SequenceReaderFactoryOptions): SequenceInputReader {
  const extensions = createSequenceExtensions(options?.extensions)
  const { compile, tryCompile } = createCommandCompiler(extensions)
  const analyzeTarget = createTargetAnalysis(options?.extensions === undefined, (command) => getSearchFrames(command, extensions))
  const compiledCache = new WeakMap<InputReaderDefinition, { commands: CompiledCommand[]; config: SequenceReaderConfig }>()
  const factoryConfig = options?.preset || options?.config
    ? { ...(options.config ?? {}), ...(options.preset ? { preset: options.preset } : {}) }
    : undefined

  const getCompiled = (definition: InputReaderDefinition) => {
    const cached = compiledCache.get(definition)
    if (cached) return cached
    const compiled = {
      commands: definition.commands.map((command) => compile(command)),
      config: resolveSequenceReaderConfig(factoryConfig, definition.config),
    }
    compiledCache.set(definition, compiled)
    return compiled
  }

  const strategy: InputReaderStrategy<PlayerState<SignFacing>> = (definition, player, input, context) => {
    const { commands, config } = getCompiled(definition)
    const recognized = recognizeCommand(commands, createMatchRun(player, context, config, extensions), context.recognized)
    return {
      direction: getDirectionStep(input.direction, player.facing),
      recognized: recognized ? [recognized] : [],
    }
  }

  const analyze: TargetAnalyzer<PlayerState<SignFacing>> = (target, definition, player, context) => {
    const { config } = getCompiled(definition)
    return analyzeTarget(compile(target), createMatchRun(player, context, config, extensions))
  }

  const metadata: SequenceInputReader['metadata'] = {
    describeCommand: (command) => {
      const compiled = tryCompile(command)
      return compiled && describeCommand(compiled, extensions)
    },
    describeDirection: (direction, facing) => getDirectionStep(direction, facing),
    getRequiredHistoryFrames: (definition) => {
      const commands = definition.commands.flatMap((command) => tryCompile(command) ?? [])
      const commandFrames = commands.reduce((max, command) => (
        Math.max(max, getRequiredHistoryFramesForCommand(command, extensions))
      ), 0)
      return Math.max(
        DEFAULT_INPUT_HISTORY_LIMIT,
        commandFrames + HISTORICAL_BUFFER_FRAMES,
      )
    },
    getIdealFrames: (command, resetAfterStages) => getIdealFrames(compile(command), extensions, resetAfterStages),
    selectStages: (command, range) => selectStages(command, compile(command), range),
    selectStagePress: (command, stage) => selectStagePress(command, compile(command), stage),
    hasSameInput: (first, second) => hasSameStages(compile(first), compile(second)),
    getCancelFrames: (command) => getCancelledMove(compile(command))?.maxFrames ?? 0,
    getReplacementFrames: (definition) => (
      extensions.replacementRule.replacementFrames(resolveSequenceReaderConfig(factoryConfig, definition.config))
    ),
  }

  return { strategy, metadata, analyze }
}

const defaultReader = createSequenceInputReader()

export const sequenceInputReader = defaultReader.strategy
export const sequenceInputReaderMetadata = defaultReader.metadata
export const analyzeSequenceTarget = defaultReader.analyze

export function registerSequenceInputReader(
  registry: ExtensionRegistry<InputReaderStrategy<PlayerState<SignFacing>>, InputReaderMetadata<SignFacing>>,
  reader: SequenceInputReader = defaultReader,
  id = SEQUENCE_INPUT_READER_ID,
) {
  registry.register(id, reader.strategy, reader.metadata)
}
