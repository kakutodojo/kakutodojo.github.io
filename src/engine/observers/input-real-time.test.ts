import { describe, expect, it } from 'vitest'
import { AXIS_NEUTRAL, AXIS_POSITIVE, BUTTON_EDGE, INPUT_EDGE_KIND, INPUT_EDGE_SOURCE, NEUTRAL_INPUT, type AxisDirection, type ButtonEdge, type InputEdge, type InputHistorySample } from '@/engine'
import { DIRECTION_STEP } from '@/engine/implementations/2d/directions'
import { STICK_CONTROL } from '@/engine/implementations/controllers/stick'
import { findUnseenInputs } from './input-real-time'

const SAMPLE_INTERVAL_MS = 16
const FIRST_TICK = 1
const SECOND_TICK = FIRST_TICK + 1
const RELEASE_DURATION_MS = 1
const UNSEEN_FORWARD_RELEASE = {
  input: DIRECTION_STEP.FORWARD,
  inputKind: INPUT_EDGE_KIND.CONTROL,
  change: BUTTON_EDGE.RELEASE,
  tick: SECOND_TICK,
  durationMs: RELEASE_DURATION_MS,
}

function controlEdge(input: string, change: ButtonEdge, timeMs: number): InputEdge {
  return { input, change, timeMs, inputKind: INPUT_EDGE_KIND.CONTROL, source: INPUT_EDGE_SOURCE.EVENT }
}

function sample(tick: number, x: AxisDirection, edges: InputEdge[] = []): InputHistorySample {
  return {
    ...NEUTRAL_INPUT,
    direction: { x },
    directionalButtons: { held: [STICK_CONTROL.RIGHT], pressed: [], released: [] },
    tick,
    facing: AXIS_POSITIVE,
    timing: { sampledTick: tick, sampledAtMs: tick * SAMPLE_INTERVAL_MS, edges },
  }
}

function describeControls(held: readonly string[]): string {
  if (held.includes(STICK_CONTROL.DOWN)) return DIRECTION_STEP.DOWN
  return held.includes(STICK_CONTROL.RIGHT) ? DIRECTION_STEP.FORWARD : DIRECTION_STEP.NEUTRAL
}

const describeDirection = ({ x }: InputHistorySample['direction']) => x === AXIS_POSITIVE ? DIRECTION_STEP.FORWARD : DIRECTION_STEP.NEUTRAL

describe('findUnseenInputs', () => {
  it('uses the final control state at each timestamp before measuring a release', () => {
    const releaseAtMs = 20
    const history = [sample(FIRST_TICK, AXIS_POSITIVE), sample(SECOND_TICK, AXIS_POSITIVE, [
      controlEdge(STICK_CONTROL.DOWN, BUTTON_EDGE.PRESS, releaseAtMs),
      controlEdge(STICK_CONTROL.RIGHT, BUTTON_EDGE.RELEASE, releaseAtMs),
      controlEdge(STICK_CONTROL.DOWN, BUTTON_EDGE.RELEASE, releaseAtMs),
      controlEdge(STICK_CONTROL.RIGHT, BUTTON_EDGE.PRESS, releaseAtMs + RELEASE_DURATION_MS),
    ])]
    expect(findUnseenInputs(history, FIRST_TICK, describeControls, describeDirection)).toEqual([UNSEEN_FORWARD_RELEASE])
  })

  it('uses the sampled direction when a release edge left stale held controls across a boundary', () => {
    const release = controlEdge(STICK_CONTROL.RIGHT, BUTTON_EDGE.RELEASE, SAMPLE_INTERVAL_MS)
    const next = sample(SECOND_TICK, AXIS_POSITIVE, [controlEdge(STICK_CONTROL.RIGHT, BUTTON_EDGE.PRESS, release.timeMs + RELEASE_DURATION_MS)])
    expect(findUnseenInputs([sample(FIRST_TICK, AXIS_POSITIVE, [release]), next], FIRST_TICK, describeControls, describeDirection)).toEqual([UNSEEN_FORWARD_RELEASE])
    expect(findUnseenInputs([sample(FIRST_TICK, AXIS_NEUTRAL, [release]), next], FIRST_TICK, describeControls, describeDirection)).toEqual([])
  })
})
