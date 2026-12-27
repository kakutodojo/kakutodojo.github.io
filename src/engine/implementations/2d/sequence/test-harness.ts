import {
  AXIS_NEGATIVE,
  AXIS_NEUTRAL,
  AXIS_POSITIVE,
  createPlayerState,
  updateInput,
  type AxisDirection,
  type InputReadContext,
  type InputReaderDefinition,
  type InputReadResult,
  type PlayerInputFrame,
  type PlayerState,
  type RecognizedCommand,
} from '@/engine'
import type { SequenceCommand } from './command'
import type { SequenceReaderConfig } from './reader-config'
import type { TargetAnalysis } from '@/engine/observers/input-analysis'
import { analyzeSequenceTarget, SEQUENCE_INPUT_READER_ID, sequenceInputReader } from './composition'
import {
  DIRECTION_AXIS,
  DIRECTION_STEP,
  DIRECTION_STEP_VECTOR,
  NEUTRAL_NUMPAD_DIRECTION,
  NUMPAD_DIRECTION_STEPS,
  type SignFacing,
} from '../directions'

const FRAME_TOKEN_PATTERN = /^([1-9])((?:[+-][A-Z]+)*)(?:\*(\d+))?(@-1)?$/
const FRAME_BUTTON_PREFIX = { PRESS: '+', RELEASE: '-' } as const
const DEFAULT_FRAME_COUNT = 1

export const TEST_READER_CONFIG: SequenceReaderConfig = { simultaneousButtonWindow: 2, lateButtonFrames: 3, directionStepGapFrames: 8 }

export type HarnessFrameOptions = {
  direction?: string
  facing?: SignFacing
  held?: readonly string[]
  press?: readonly string[]
  release?: readonly string[]
}

type HarnessResult = InputReadResult & { analysis: TargetAnalysis }

type SequenceHarnessOptions = {
  commands: readonly [SequenceCommand, ...SequenceCommand[]]
  target?: SequenceCommand
  config?: Partial<SequenceReaderConfig>
  facing?: SignFacing
  minSampleTick?: number
  historyLimit?: number
}

type SequenceHarness = {
  definition: InputReaderDefinition
  player: PlayerState<SignFacing>
  step(options?: HarnessFrameOptions): HarnessResult
  run(frames: readonly HarnessFrameOptions[]): HarnessResult[]
  recognized(): readonly RecognizedCommand[]
  setMinSampleTick(tick: number): void
  tick(): number
}

function multiplyAxis(value: AxisDirection, facing: SignFacing): AxisDirection {
  if (value === AXIS_NEUTRAL || facing === AXIS_POSITIVE) return value
  return value === AXIS_POSITIVE ? AXIS_NEGATIVE : AXIS_POSITIVE
}

function toNumpadDirection(numpad: string, facing: SignFacing): PlayerInputFrame['direction'] {
  const step = NUMPAD_DIRECTION_STEPS.get(numpad)
  if (!step) throw new Error(`Unknown numpad direction “${numpad}”.`)
  if (step === DIRECTION_STEP.NEUTRAL) return {}
  const { x, y } = DIRECTION_STEP_VECTOR[step]
  return {
    [DIRECTION_AXIS.HORIZONTAL]: multiplyAxis(x, facing),
    [DIRECTION_AXIS.VERTICAL]: y,
  }
}

export function createFrameInputSource(): (frame: HarnessFrameOptions, facing: SignFacing) => PlayerInputFrame {
  let heldButtons = new Set<string>()
  return (frame, facing) => {
    const nextHeld = new Set(frame.held ?? heldButtons)
    for (const button of frame.release ?? []) nextHeld.delete(button)
    for (const button of frame.press ?? []) nextHeld.add(button)
    const pressed = [...nextHeld].filter((button) => !heldButtons.has(button))
    for (const button of frame.press ?? []) {
      if (!pressed.includes(button)) pressed.push(button)
    }
    const released = [...heldButtons].filter((button) => !nextHeld.has(button))
    for (const button of frame.release ?? []) {
      if (!released.includes(button)) released.push(button)
    }
    heldButtons = nextHeld
    return { direction: toNumpadDirection(frame.direction ?? NEUTRAL_NUMPAD_DIRECTION, facing), held: [...nextHeld], pressed, released }
  }
}

export function createSequenceHarness(options: SequenceHarnessOptions): SequenceHarness {
  const definition: InputReaderDefinition = {
    id: 'sequence-test',
    kind: SEQUENCE_INPUT_READER_ID,
    config: { ...TEST_READER_CONFIG, ...options.config },
    commands: [...options.commands],
  }
  const player = createPlayerState<SignFacing>('p1', options.facing ?? AXIS_POSITIVE)
  let currentTick = 0
  let minSampleTick = options.minSampleTick ?? 1
  const toInput = createFrameInputSource()
  let recognized: RecognizedCommand[] = []
  const target = options.target ?? options.commands[0]

  const step = (frameOptions: HarnessFrameOptions = {}): HarnessResult => {
    currentTick += 1
    if (frameOptions.facing !== undefined) player.facing = frameOptions.facing
    const input = toInput(frameOptions, player.facing)
    updateInput(player, input, currentTick, options.historyLimit)
    const context: InputReadContext = { tick: currentTick, minSampleTick, recognized }
    const result = sequenceInputReader(definition, player, input, context)
    recognized = [...recognized, ...result.recognized]
    return { ...result, analysis: analyzeSequenceTarget(target, definition, player, context) }
  }

  return {
    definition,
    player,
    step,
    run(frames) {
      return frames.map((frame) => step(frame))
    },
    setMinSampleTick(tick) {
      minSampleTick = tick
      recognized = recognized.filter((move) => move.tick >= tick)
    },
    recognized() {
      return recognized
    },
    tick() {
      return currentTick
    },
  }
}

// "2*4 6+LP 5-LP 4@-1" repeats, presses, releases, then flips facing.
export function parseFrames(input: string): HarnessFrameOptions[] {
  return input.trim().split(/\s+/).flatMap((token) => {
    const match = token.match(FRAME_TOKEN_PATTERN)
    if (!match) throw new Error(`Invalid frame token ${token}`)
    const [, direction = NEUTRAL_NUMPAD_DIRECTION, changes = '', count = DEFAULT_FRAME_COUNT, facing] = match
    const buttons = (sign: string) => changes.split(/(?=[+-])/).filter((change) => change.startsWith(sign)).map((change) => change.slice(1))
    const base: HarnessFrameOptions = { direction, facing: facing ? AXIS_NEGATIVE : undefined }
    return Array.from({ length: Number(count) }, (_, index) => (
      index === 0 ? { ...base, press: buttons(FRAME_BUTTON_PREFIX.PRESS), release: buttons(FRAME_BUTTON_PREFIX.RELEASE) } : base
    ))
  })
}
