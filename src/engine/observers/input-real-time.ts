import { BUTTON_EDGE, INPUT_EDGE_KIND, type InputEdge, type InputHistorySample } from '@/engine'

export type UnseenInput = {
  input: string
  tick: number
  durationMs: number
} & (
  | { inputKind: typeof INPUT_EDGE_KIND.CONTROL }
  | { inputKind: typeof INPUT_EDGE_KIND.BUTTON; change: InputEdge['change'] }
)

export type InputMoment = {
  tick: number
  // Control inputs use the resulting direction's name.
  inputs: Pick<InputEdge, 'input' | 'inputKind' | 'change'>[]
}

export type ControlDescriber<TFacing> = (heldControls: readonly string[], facing: TFacing) => string | undefined

function getEdges({ timing }: InputHistorySample, kind: InputEdge['inputKind']): InputEdge[] {
  return (timing?.edges ?? []).filter(({ inputKind }) => inputKind === kind).sort((first, second) => first.timeMs - second.timeMs)
}

// A release can change the direction within a frame.
function getControlsAtEnd(sample: InputHistorySample | undefined): string[] {
  if (!sample) return []
  const edges = getEdges(sample, INPUT_EDGE_KIND.CONTROL)
  return (sample.directionalButtons?.held ?? []).filter((control) => (
    edges.filter(({ input }) => input === control).at(-1)?.change !== BUTTON_EDGE.RELEASE
  ))
}

function replayControls<TFacing>(
  sample: InputHistorySample<TFacing>,
  previous: InputHistorySample<TFacing> | undefined,
  describeControls: ControlDescriber<TFacing>,
): { step: string | undefined; timeMs: number }[] {
  const held = new Set(getControlsAtEnd(previous))
  return getEdges(sample, INPUT_EDGE_KIND.CONTROL).map(({ input, change, timeMs }) => {
    if (change === BUTTON_EDGE.PRESS) held.add(input)
    else held.delete(input)
    return { step: describeControls([...held], sample.facing), timeMs }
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
    const steps = replayControls(sample, previous, describeControls)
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
): UnseenInput[] {
  const changes = replayControls(sample, previous, describeControls)
  if (changes.length === 0) return []
  const lastChange = previous && getEdges(previous, INPUT_EDGE_KIND.CONTROL).at(-1)
  const steps = [
    ...(lastChange ? [{ step: describeControls(getControlsAtEnd(previous), sample.facing), timeMs: lastChange.timeMs }] : []),
    ...changes,
  ]
  const seen = [previous, sample].map((entry) => describeControls(entry?.directionalButtons?.held ?? [], sample.facing))
  return steps.flatMap(({ step, timeMs }, index) => {
    const durationMs = (steps[index + 1]?.timeMs ?? timeMs) - timeMs
    return durationMs <= 0 || step === undefined || seen.includes(step) ? [] : [{ input: step, inputKind: INPUT_EDGE_KIND.CONTROL, tick: sample.tick, durationMs }]
  })
}

// Sampling can hide taps and gaps in a hold.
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

// Earlier samples provide held state at the start.
export function findUnseenInputs<TFacing>(
  history: readonly InputHistorySample<TFacing>[],
  firstTick: number,
  describeControls: ControlDescriber<TFacing>,
): UnseenInput[] {
  return history.flatMap((sample, index) => sample.tick < firstTick || !sample.timing?.edges.length ? [] : [
    ...findUnseenDirections(sample, history[index - 1], describeControls),
    ...findUnseenButtons(sample, history[index - 1]),
  ])
}
