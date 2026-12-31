import type {
  EngineEvent,
  InputReaderDefinition,
  PlayerInputFrame,
  PlayerState,
  SessionState,
} from '@/engine'

export type GameModeDefinition = {
  id: string
  kind: string
  name: string
  description: string
  [key: string]: unknown
}

export const GAME_MODE_STATUS = {
  READY: 'ready',
  ACTIVE: 'active',
  SUCCESS: 'success',
  FAILURE: 'failure',
} as const

type GameModeStatus = typeof GAME_MODE_STATUS[keyof typeof GAME_MODE_STATUS]

export type GameModeProgress = {
  attempts: number
  successes: number
  streak: number
  status: GameModeStatus
  message: string
  details: string[]
  systems?: Record<string, unknown>
  resetAtTick?: number
  // First eligible tick, including any countdown.
  attemptStartedAtTick: number
  // Reset delays start here, before grading finishes.
  outcomeAtTick?: number
  finished?: boolean
}

export type AttemptProgress = Omit<GameModeProgress, 'attempts' | 'successes' | 'streak'>

export type GameModeInput = {
  inputReader: InputReaderDefinition
  historyFrames?: number
}

type GameModeContext = Pick<GameModeInput, 'inputReader'>

export type GameModeSetupContext<
  TDefinition extends GameModeDefinition = GameModeDefinition,
  TPlayer extends PlayerState<unknown> = PlayerState,
> = GameModeContext & {
  gameMode: TDefinition
  players: readonly TPlayer[]
  startTick: number
  previous?: GameModeProgress
}

export type GameModeImplementation<
  TDefinition extends GameModeDefinition = GameModeDefinition,
  TPlayer extends PlayerState<unknown> = PlayerState,
> = {
  // Called once per session before setup.
  configureInput?: (inputReader: InputReaderDefinition, gameMode: TDefinition) => GameModeInput
  setup: (context: GameModeSetupContext<TDefinition, TPlayer>) => AttemptProgress
  update?: (state: SessionState<TPlayer>, events: EngineEvent[], gameMode: TDefinition) => void
  getCpuInput?: (state: SessionState<TPlayer>, playerId: string, input: PlayerInputFrame, gameMode: TDefinition) => PlayerInputFrame
  evaluate: (
    state: SessionState<TPlayer>,
    progress: GameModeProgress,
    events: EngineEvent[],
    gameMode: TDefinition,
    context: GameModeContext,
  ) => GameModeProgress
}

export const GAME_MODE_END_BEHAVIOR = {
  STOP: 'stop',
  STOP_ON_SUCCESS: 'stop-on-success',
  REPEAT: 'repeat',
} as const

export type GameModeSessionOptions = {
  endBehavior: typeof GAME_MODE_END_BEHAVIOR[keyof typeof GAME_MODE_END_BEHAVIOR]
  lockControlsOnOutcome: boolean
}

type OutcomeResetFrameRange = {
  min: number
  max: number
}

export type OutcomeResetDelay = number | OutcomeResetFrameRange

export type OutcomeResetFrames = {
  failure?: OutcomeResetDelay
  success?: OutcomeResetDelay
}
