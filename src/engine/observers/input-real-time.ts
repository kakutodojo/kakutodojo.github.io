import { BUTTON_EDGE, INPUT_EDGE_KIND, type InputEdge, type InputHistorySample, type InputReaderMetadata } from '@/engine'

export type UnseenInput = {
  input: string
  tick: number
  durationMs: number
} & (
  | { inputKind: typeof INPUT_EDGE_KIND.CONTROL; change?: typeof BUTTON_EDGE.RELEASE }
  | { inputKind: typeof INPUT_EDGE_KIND.BUTTON; change: InputEdge['change'] }
)

export type InputMoment = {
  tick: number
  // Control inputs use the resulting direction's name.
  inputs: Pick<InputEdge, 'input' | 'inputKind' | 'change'>[]
}

export type ControlDescriber<TFacing> = (heldControls: readonly string[], facing: TFacing) => string | undefined
type DirectionDescriber<TFacing> = NonNullable<InputReaderMetadata<TFacing>['describeDirection']>

function getEdges(sample: InputHistorySample | undefined, kind: InputEdge['inputKind']): InputEdge[] {
  return (sample?.timing?.edges ?? []).filter(({ inputKind }) => inputKind === kind).sort((first, second) => first.timeMs - second.timeMs)
}

// Samples can still list released controls.
function getControlsAtEnd(sample: InputHistorySample | undefined, edges: readonly InputEdge[]): string[] {
  const released = new Set<string>()
  for (const { input, change } of edges) {
    if (change === BUTTON_EDGE.RELEASE) released.add(input)
    else released.delete(input)
  }
  return (sample?.directionalButtons?.held ?? []).filter((control) => !released.has(control))
}

function replayControls<TFacing>(
  edges: readonly InputEdge[],
  previousControls: readonly string[],
  facing: TFacing,
  describeControls: ControlDescriber<TFacing>,
) {
  const held = new Set(previousControls)
  return edges.map(({ input, change, timeMs }) => {
    if (change === BUTTON_EDGE.PRESS) held.add(input)
    else held.delete(input)
    return { step: describeControls([...held], facing), timeMs, hasControls: held.size > 0 }
  })
}

function getInputTimes<TFacing>(
  { inputs }: InputMoment,
  sample: InputHistorySample<TFacing>,
  previous: InputHistorySample<TFacing> | undefined,
  describeControls: ControlDescriber<TFacing>,
): number[] {
  return inputs.flatMap(({ input, inputKind, change }) => {
    if (inputKind === INPUT_EDGE_KIND.BUTTON) {
      return getEdges(sample, inputKind).filter((edge) => edge.input === input && edge.change === change).slice(-1).map(({ timeMs }) => timeMs)
    }
    const previousControls = getControlsAtEnd(previous, getEdges(previous, INPUT_EDGE_KIND.CONTROL))
    const steps = replayControls(getEdges(sample, inputKind), previousControls, sample.facing, describeControls)
    return steps.filter(({ step }, index) => step === input && steps[index - 1]?.step !== input).slice(-1).map(({ timeMs }) => timeMs)
  })
}

export function getDurationMs<TFacing>(
  history: readonly InputHistorySample<TFacing>[],
  start: InputMoment | undefined,
  end: InputMoment | undefined,
  describeControls: ControlDescriber<TFacing>,
): number | undefined {
  const getTimes = (moment: InputMoment | undefined) => {
    const index = history.findIndex(({ tick }) => tick === moment?.tick)
    const sample = history[index]
    if (!moment || !sample?.timing) return undefined
    const times = getInputTimes(moment, sample, history[index - 1], describeControls)
    // Already-held inputs use the sample time.
    return times.length > 0 ? times : [sample.timing.sampledAtMs]
  }
  const startTimes = getTimes(start)
  const endTimes = getTimes(end)
  return startTimes && endTimes && Math.max(0, Math.max(...endTimes) - Math.min(...startTimes))
}

function findUnseenDirections<TFacing>(
  sample: InputHistorySample<TFacing>,
  previous: InputHistorySample<TFacing> | undefined,
  describeControls: ControlDescriber<TFacing>,
  describeDirection: DirectionDescriber<TFacing>,
): UnseenInput[] {
  const edges = getEdges(sample, INPUT_EDGE_KIND.CONTROL)
  const firstEdge = edges[0]
  if (!firstEdge) return []
  const previousEdges = getEdges(previous, INPUT_EDGE_KIND.CONTROL)
  const lastPreviousEdge = previousEdges.at(-1)
  const previousControls = getControlsAtEnd(previous, previousEdges)
  const changes = replayControls(edges, previousControls, sample.facing, describeControls)
  const steps = [
    {
      step: describeControls(previousControls, sample.facing),
      timeMs: lastPreviousEdge?.timeMs ?? firstEdge.timeMs,
      hasControls: previousControls.length > 0,
    },
    ...changes.filter(({ timeMs }, index) => timeMs !== changes[index + 1]?.timeMs),
  ]
  const neutral = describeControls([], sample.facing)
  const previousStep = previous ? describeDirection(previous.direction, previous.facing) : neutral
  const sampledStep = describeDirection(sample.direction, sample.facing)
  const unseen: UnseenInput[] = []
  for (const [index, { step, timeMs, hasControls }] of steps.entries()) {
    const next = steps[index + 1]
    if (!next || next.timeMs <= timeMs || step === previousStep || step === sampledStep) continue
    const span = { inputKind: INPUT_EDGE_KIND.CONTROL, tick: sample.tick, durationMs: next.timeMs - timeMs } as const
    if (step !== undefined && step !== neutral) {
      unseen.push({ ...span, input: step })
      continue
    }
    if (step !== neutral || hasControls) continue
    const released = index === 0 && lastPreviousEdge?.change === BUTTON_EDGE.RELEASE ? previousStep : steps[index - 1]?.step
    if (released !== undefined && released === previousStep && released === sampledStep && released === next.step) {
      unseen.push({ ...span, input: released, change: BUTTON_EDGE.RELEASE })
    }
  }
  return unseen
}

function findUnseenButtons(sample: InputHistorySample, previous: InputHistorySample | undefined): UnseenInput[] {
  const edges = getEdges(sample, INPUT_EDGE_KIND.BUTTON)
  return edges.flatMap(({ input, change, timeMs }) => {
    const isHeld = sample.held.includes(input)
    const isUnseen = change === BUTTON_EDGE.PRESS ? !isHeld : isHeld && previous?.held.includes(input)
    if (!isUnseen) return []
    const end = edges.find((edge) => edge.input === input && edge.change !== change && edge.timeMs >= timeMs)
    return end ? [{ input, inputKind: INPUT_EDGE_KIND.BUTTON, change, tick: sample.tick, durationMs: end.timeMs - timeMs }] : []
  })
}

// Earlier samples seed the held state.
export function findUnseenInputs<TFacing>(
  history: readonly InputHistorySample<TFacing>[],
  firstTick: number,
  describeControls: ControlDescriber<TFacing>,
  describeDirection: DirectionDescriber<TFacing>,
): UnseenInput[] {
  return history.flatMap((sample, index) => sample.tick < firstTick || !sample.timing?.edges.length ? [] : [
    ...findUnseenDirections(sample, history[index - 1], describeControls, describeDirection),
    ...findUnseenButtons(sample, history[index - 1]),
  ])
}
