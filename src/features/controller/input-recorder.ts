import { BUTTON_EDGE, INPUT_EDGE_KIND, type ButtonEdge, type InputEdge, type InputSourceHold, type PlayerState } from '@/engine'
import type { SessionInputFrame } from '@/engine/loading/session-input'
import type { BoundInput } from './controls'

export type LiveInput = {
  controls: readonly string[]
  buttons: readonly string[]
}

export type InputRuns = PlayerState['inputRuns']

export function clipRuns(runs: InputRuns, fromTick: number, toTick: number): InputRuns {
  return runs.flatMap((run) => {
    const startTick = Math.max(run.startTick, fromTick)
    const frames = Math.min(run.startTick + run.frames - 1, toTick) - startTick + 1
    return frames > 0 ? [{ ...run, startTick, frames }] : []
  })
}

type EdgeSource = InputEdge['source']

export type InputRecorder = {
  press: (sourceId: string, inputs: readonly BoundInput[], timeMs: number, source: EdgeSource) => void
  release: (sourceId: string, timeMs: number, source: EdgeSource) => void
  sample: (boundaryMs: number) => SessionInputFrame
  getLiveInput: () => LiveInput
}

const NO_LIVE_INPUT: LiveInput = { controls: [], buttons: [] }

function getHeld(inputs: readonly BoundInput[], kind: InputEdge['inputKind']): string[] {
  return [...new Set(inputs.filter(({ inputKind }) => inputKind === kind).map(({ input }) => input))]
}

function getChanges(previous: readonly string[], held: string[]) {
  return {
    held,
    pressed: held.filter((input) => !previous.includes(input)),
    released: previous.filter((input) => !held.includes(input)),
  }
}

export function createInputRecorder(): InputRecorder {
  const sources = new Map<string, readonly BoundInput[]>()
  let edges: InputEdge[] = []
  let sourceHolds: InputSourceHold[] = []
  let heldControls: string[] = []
  let heldButtons: string[] = []
  let liveInput = NO_LIVE_INPUT

  // Macros can overlap a direct button binding.
  const isHeld = ({ input, inputKind }: BoundInput) => (
    [...sources.values()].some((inputs) => inputs.some((bound) => bound.input === input && bound.inputKind === inputKind))
  )

  const addEdges = (inputs: readonly BoundInput[], change: ButtonEdge, timeMs: number, source: EdgeSource) => {
    if (inputs.length === 0) return
    edges.push(...inputs.map(({ input, inputKind }) => ({ input, inputKind, change, timeMs, source })))
    const held = [...sources.values()].flat()
    liveInput = { controls: getHeld(held, INPUT_EDGE_KIND.CONTROL), buttons: getHeld(held, INPUT_EDGE_KIND.BUTTON) }
  }

  const release: InputRecorder['release'] = (sourceId, timeMs, source) => {
    const inputs = sources.get(sourceId)
    if (!inputs) return
    sources.delete(sourceId)
    sourceHolds = sourceHolds.map((hold) => hold.sourceId === sourceId && hold.endMs === undefined ? { ...hold, endMs: timeMs } : hold)
    addEdges(inputs.filter((input) => !isHeld(input)), BUTTON_EDGE.RELEASE, timeMs, source)
  }

  return {
    press(sourceId, inputs, timeMs, source) {
      if (sources.has(sourceId)) return
      const pressed = inputs.filter((input) => !isHeld(input))
      sources.set(sourceId, inputs)
      if (inputs.length > 0) sourceHolds.push({ sourceId, inputs: [...inputs], source, startMs: timeMs })
      addEdges(pressed, BUTTON_EDGE.PRESS, timeMs, source)
    },
    release,
    sample(boundaryMs) {
      const due = edges.filter(({ timeMs }) => timeMs <= boundaryMs)
      edges = edges.filter(({ timeMs }) => timeMs > boundaryMs)
      const isOver = ({ endMs }: InputSourceHold) => endMs !== undefined && endMs <= boundaryMs
      const dueHolds = sourceHolds.filter(({ startMs }) => startMs <= boundaryMs).map((hold) => isOver(hold) ? hold : { ...hold, endMs: undefined })
      sourceHolds = sourceHolds.filter((hold) => !isOver(hold))
      // Use holds for current state because edges can arrive out of order.
      const held = dueHolds.filter(({ endMs }) => endMs === undefined).flatMap(({ inputs }) => inputs)
      const controls = getChanges(heldControls, getHeld(held, INPUT_EDGE_KIND.CONTROL))
      const buttons = getChanges(heldButtons, getHeld(held, INPUT_EDGE_KIND.BUTTON))
      heldControls = controls.held
      heldButtons = buttons.held
      return { direction: {}, directionalButtons: controls, ...buttons, timing: { sampledAtMs: boundaryMs, edges: due, sourceHolds: dueHolds } }
    },
    getLiveInput: () => liveInput,
  }
}
