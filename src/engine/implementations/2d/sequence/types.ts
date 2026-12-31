import type {
  CommandDefinition,
  DirectionDescription,
  ExtensionRegistry,
  InputHistorySample,
  MatchedInput,
  PlayerState,
  RecognizedCommand,
} from '@/engine'
import type { ButtonEvent, ButtonTrigger, DirectionPattern, OrderedTurnRoute, TurnRoute } from './command'
import type { ButtonWindow, CheckedLimit, EarlyInput, MeasuredInputs, StageTiming, TickSpan } from '@/engine/observers/input-analysis'
import type { SequenceReaderConfig } from './reader-config'
import type { HoldRule } from './hold-rules'
import type { RawKinded } from './validation'
import type { SignFacing } from '../directions'

export type CompiledStage = {
  priority?: number
  index: number
  directions?: DirectionPattern
  buttons?: ButtonEvent[]
  minGapFromPrevious?: number
  maxGapFromPrevious?: number
  lateButtonFrames?: number
  chargeToButtonFrames?: number
  doubleTapFrames?: number
}

export type CompiledCommand = {
  id: string
  stages: CompiledStage[]
  features: readonly string[]
  featureData: Record<string, unknown>
}

export type SampleWindow = {
  samples: readonly InputHistorySample<SignFacing>[]
  allSamples: readonly InputHistorySample<SignFacing>[]
  fromTick: number
  toTick: number
}

export type StageLimit = Omit<CheckedLimit, 'stage'>

export type StageMatch = {
  matched: MatchedInput[]
  startTick: number
  endTick: number
  readerData?: Record<string, unknown>
  holdRules?: HoldRule[]
  limits?: StageLimit[]
  turnRoute?: TurnRoute | OrderedTurnRoute
  gapFromPrevious?: number
  // Late-button timing starts at the last held direction frame.
  heldUntilTick?: number
  startsAtButton?: boolean
  // Button holds are timed from the press.
  inputTick?: number
  priority?: number
}

export type StagePartial = {
  matched: MatchedInput[]
  startTick?: number
  isFinished?: boolean
  heldUntilTick?: number
  readerData?: Record<string, unknown>
  turnRoute?: TurnRoute | OrderedTurnRoute
}

export type StageMiss = {
  check: string
  tick: number
  actual: number
  allowed: number
  inputs?: MeasuredInputs
  span?: TickSpan
  matched?: MatchedInput[]
  matchedAfterSkip?: MatchedInput[]
  // Count before the first timing miss.
  stepsInTime?: number
  readerData?: Record<string, unknown>
  turnRoute?: TurnRoute | OrderedTurnRoute
}

export type StageMatchResult = {
  matches: StageMatch[]
  partial?: StagePartial
  misses?: StageMiss[]
}

export type MatchContext = {
  command: CompiledCommand
  stageIndex: number
  player: PlayerState<SignFacing>
  currentTick: number
  requiredEndTick?: number
  minSampleTick: number
  attemptStartTick?: number
  config: SequenceReaderConfig
  fromTick: number
  previousStageEndTick?: number
  patterns: PatternOperations
  buttonMatchers: ExtensionRegistry<ButtonEventMatcher>
}

export type CandidateMatch = {
  command: CompiledCommand
  stages: StageMatch[]
  currentStage: number
  matched: MatchedInput[]
  startTick: number
  endTick: number
  earlyInputs: EarlyInput[]
  readerData?: Record<string, unknown>
}

export type StageMissCandidate = StageMiss & {
  stage: number
  prefix: CandidateMatch | undefined
  stageMatch?: StageMatch
}

export type CommandFeature<TFields = unknown> = {
  id: string
  validate(command: CommandDefinition, stages: readonly CompiledStage[]): TFields | undefined
  measure?(command: CompiledCommand, stage: Pick<StageMatch, 'matched'>): Partial<StageTiming>
}

export type PatternOperations = {
  validate(pattern: unknown, commandId: string): DirectionPattern
  match(pattern: DirectionPattern, window: SampleWindow, context: MatchContext): StageMatchResult
  describe(pattern: DirectionPattern): DirectionDescription
  requiredHistoryFrames(pattern: DirectionPattern): number
  idealFrames(pattern: DirectionPattern): number
  needsReleaseAfter(pattern: DirectionPattern, previous: DirectionPattern): boolean
}

export type DirectionPatternMatcher<TPattern extends DirectionPattern = DirectionPattern> = {
  kind: TPattern['kind']
  validate(pattern: RawKinded, commandId: string, patterns: PatternOperations): TPattern
  match(pattern: TPattern, window: SampleWindow, context: MatchContext): StageMatchResult
  describe(pattern: TPattern, patterns: PatternOperations): DirectionDescription
  requiredHistoryFrames(pattern: TPattern, patterns: PatternOperations): number
  idealFrames(pattern: TPattern, patterns: PatternOperations): number
  needsReleaseAfter?(pattern: TPattern, previous: DirectionPattern): boolean
}

export type ButtonEventMatcher<TTrigger extends ButtonTrigger = ButtonTrigger> = {
  kind: TTrigger['kind']
  validate(trigger: RawKinded, commandId: string): TTrigger
  match(event: ButtonEvent<TTrigger>, window: SampleWindow, context: MatchContext): StageMatchResult
  requiredHistoryFrames(trigger: TTrigger): number
  idealFrames(trigger: TTrigger): number
  // Required before the event and still held afterward.
  heldState(trigger: TTrigger): { before: boolean; after: boolean }
}

export type ConstraintResult =
  | { ok: true }
  | { ok: false; actual: number; allowed: number; check?: string; inputs?: MeasuredInputs; span: TickSpan }
  | { ok: false; framesEarly: number }

export type MatchConstraint = {
  id: string
  appliesTo(command: CompiledCommand): boolean
  check(candidate: CandidateMatch, context: MatchContext): ConstraintResult
  measureLimits?(candidate: CandidateMatch, stageIndex: number, context: MatchContext): StageLimit[]
  measureButtonWindow?(
    command: CompiledCommand,
    stage: number,
    match: Pick<StageMatch, 'matched' | 'heldUntilTick'>,
    context: Pick<MatchContext, 'config' | 'player'>,
  ): ButtonWindow | undefined
  opensAt?(command: CompiledCommand, stage: number, originTick: number): number | undefined
  // Keep separate candidates when later checks distinguish them.
  getVariant?(candidate: CandidateMatch): string
}

export type TimingOrigin = {
  id: string
  appliesTo?(command: CompiledCommand, stage: number): boolean
  originTick(command: CompiledCommand, stage: number, context: MatchContext): number | undefined
}

export type CandidateResolver = {
  id: string
  resolve(completed: readonly CandidateMatch[], config: SequenceReaderConfig): CandidateMatch | undefined
}

export type ReplacementRule = {
  id: string
  canReplace(entries: readonly MatchedInput[], move: RecognizedCommand): boolean
}

export type SequenceEngineExtensions = {
  patterns: PatternOperations
  buttonMatchers: ExtensionRegistry<ButtonEventMatcher>
  constraints: readonly MatchConstraint[]
  features: readonly CommandFeature[]
  origins: readonly TimingOrigin[]
  resolver: CandidateResolver
  replacementRule: ReplacementRule
}
