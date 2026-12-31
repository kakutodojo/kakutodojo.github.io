import { BUTTON_EDGE, type ButtonEdge, type CommandDefinition } from '@/engine'
import type { LengthGrading, MotionGrading } from '@/engine/observers/graders'
import { DIRECTION_STEP, type DirectionStep } from '../directions'

export const SEQUENCE_COMMAND_KIND = 'sequence'
export const MIN_ROTATION_DIRECTIONS = 1
export const MAX_TRY_PAUSE_FRAMES = 30
export const MIN_HOLD_FRAMES = 1
export const MIN_STAGE_GAP_FRAMES = 0
export const INPUT_EDGE_FRAMES = 1
export const REPEAT_INPUT_RELEASE_FRAMES = 1
export const DEFAULT_PRIORITY = 0
export const MIN_TIMING_WINDOW_FRAMES = 0

export const DIRECTION_PATTERN_KIND = {
  SEQUENCE: 'sequence',
  ROTATION: 'rotation',
  ALTERNATIVES: 'alternatives',
  TAP: 'tap',
} as const

export const DIRECTION_REGION = {
  BACK: DIRECTION_STEP.BACK,
  DOWN: DIRECTION_STEP.DOWN,
  FORWARD: DIRECTION_STEP.FORWARD,
  UP: DIRECTION_STEP.UP,
} as const

export type DirectionRegion = typeof DIRECTION_REGION[keyof typeof DIRECTION_REGION]

export type DirectionStepMatch = {
  accepts: DirectionStep[] | DirectionRegion
  minHoldFrames?: number
  maxHoldFrames?: number
  // Overrides the reader’s gap limit for the preceding step.
  maxGapFrames?: number
  avoids?: DirectionStep[]
  fresh?: boolean
}

export type RouteGrading = {
  route: DirectionStep[]
  length?: Partial<Record<DirectionStep, LengthGrading>>
  motion?: MotionGrading
}

export type TurnRoute = {
  rotations: number
  // Groups within a set are unordered.
  directionSets: DirectionStep[][][]
  // Omitting this requires every group.
  lastTurnDirections?: number
  gradings?: RouteGrading[]
}

export type OrderedTurnRoute = Pick<TurnRoute, 'gradings'> & { steps: DirectionStep[][] }

// Augment this interface to type custom patterns.
export interface DirectionPatternMap {
  [DIRECTION_PATTERN_KIND.SEQUENCE]: {
    kind: typeof DIRECTION_PATTERN_KIND.SEQUENCE
    steps: DirectionStepMatch[]
    priority?: number
    maxFrames?: number
    // Allows only neutral between steps.
    direct?: boolean
    turn?: Pick<TurnRoute, 'gradings'>
  }
  [DIRECTION_PATTERN_KIND.ROTATION]: {
    kind: typeof DIRECTION_PATTERN_KIND.ROTATION
    minDirections: number
    // Counts each turn after its first direction ends.
    maxFrames?: number
    exampleSteps?: DirectionStep[]
  } & Omit<TurnRoute, 'directionSets'> & Partial<Pick<TurnRoute, 'directionSets'>>
  [DIRECTION_PATTERN_KIND.ALTERNATIVES]: {
    kind: typeof DIRECTION_PATTERN_KIND.ALTERNATIVES
    patterns: DirectionPattern[]
  }
  [DIRECTION_PATTERN_KIND.TAP]: {
    kind: typeof DIRECTION_PATTERN_KIND.TAP
    fromNeutral?: boolean
    step: DirectionStep
  }
}

export type DirectionPattern = DirectionPatternMap[keyof DirectionPatternMap]
export type RotationPattern = DirectionPatternMap[typeof DIRECTION_PATTERN_KIND.ROTATION]

export const BUTTON_TRIGGER_KIND = {
  ...BUTTON_EDGE,
  PRESS_OR_RELEASE: 'press-or-release',
  HOLD: 'hold',
} as const

export const BUTTON_TRIGGER_EDGES = {
  [BUTTON_TRIGGER_KIND.PRESS]: [BUTTON_EDGE.PRESS],
  [BUTTON_TRIGGER_KIND.RELEASE]: [BUTTON_EDGE.RELEASE],
  [BUTTON_TRIGGER_KIND.PRESS_OR_RELEASE]: [BUTTON_EDGE.PRESS, BUTTON_EDGE.RELEASE],
  [BUTTON_TRIGGER_KIND.HOLD]: [BUTTON_EDGE.PRESS],
} satisfies Record<typeof BUTTON_TRIGGER_KIND[keyof typeof BUTTON_TRIGGER_KIND], readonly ButtonEdge[]>

export function getTriggerEdges(kind: string): readonly ButtonEdge[] {
  const edges: Readonly<Record<string, readonly ButtonEdge[]>> = BUTTON_TRIGGER_EDGES
  return edges[kind] ?? BUTTON_TRIGGER_EDGES[BUTTON_TRIGGER_KIND.PRESS]
}

// Augment this interface to type custom triggers.
export interface ButtonTriggerMap {
  [BUTTON_TRIGGER_KIND.PRESS]: { kind: typeof BUTTON_TRIGGER_KIND.PRESS }
  [BUTTON_TRIGGER_KIND.RELEASE]: { kind: typeof BUTTON_TRIGGER_KIND.RELEASE }
  [BUTTON_TRIGGER_KIND.PRESS_OR_RELEASE]: { kind: typeof BUTTON_TRIGGER_KIND.PRESS_OR_RELEASE }
  [BUTTON_TRIGGER_KIND.HOLD]: {
    kind: typeof BUTTON_TRIGGER_KIND.HOLD
    minFrames: number
    maxFrames?: number
    release: boolean
  }
}

export type ButtonTrigger = ButtonTriggerMap[keyof ButtonTriggerMap]

export type ButtonEvent<TTrigger extends ButtonTrigger = ButtonTrigger> = {
  groups: string[][]
  trigger: TTrigger
}

export type CommandStage = {
  directions?: DirectionPattern
  priority?: number
  // All triggers must match together.
  buttons?: ButtonEvent[]
  minGapFromPrevious?: number
  maxGapFromPrevious?: number
  lateButtonFrames?: number
  // Measured from the last charged frame, even across later directions.
  chargeToButtonFrames?: number
  // Limits each tap and the neutral gap separately.
  doubleTapFrames?: number
}

// The buttons start the move. The last direction cancels it.
export type CancelledMove = {
  minFrames: number
  // Holding the buttons extends the cancel window.
  activeFrames: number
  maxFrames: number
}

export type SequenceCommand = CommandDefinition & {
  id: string
  kind: typeof SEQUENCE_COMMAND_KIND
  stages: CommandStage[]
  priority?: number
  cancelledMove?: CancelledMove
}
