import { BUTTON_EDGE, MATCHED_INPUT_KIND, type ButtonEdge, type MatchedInput } from '@/engine'
import { INPUT_EDGE_FRAMES, type ButtonEvent } from '../command'
import type { ButtonEventMatcher, MatchContext, SampleWindow, StageMatch } from '../types'
import { findButtonHoldStartTick, getContiguousRunEndIndex, isPressEdge, isReleaseEdge } from '../samples'

type ButtonOccurrence = {
  button: string
  tick: number
  trigger: ButtonEdge
}

const occurrencesByWindow = new WeakMap<SampleWindow['samples'], ButtonOccurrence[]>()

function collectButtonOccurrences(
  window: SampleWindow,
  buttons: ReadonlySet<string>,
  triggers: readonly ButtonEdge[],
): ButtonOccurrence[] {
  let occurrences = occurrencesByWindow.get(window.samples)
  if (!occurrences) {
    occurrences = []
    for (const sample of window.samples) {
      for (const button of sample.pressed) {
        if (isPressEdge(window.allSamples, sample, button)) occurrences.push({ button, tick: sample.tick, trigger: BUTTON_EDGE.PRESS })
      }
      for (const button of sample.released) {
        if (isReleaseEdge(sample, button)) occurrences.push({ button, tick: sample.tick, trigger: BUTTON_EDGE.RELEASE })
      }
    }
    occurrencesByWindow.set(window.samples, occurrences)
  }
  return occurrences.filter(({ button, tick, trigger }) => tick >= window.fromTick && tick <= window.toTick && buttons.has(button) && triggers.includes(trigger))
}

function makeButtonEntry(stage: number, occurrence: ButtonOccurrence): MatchedInput {
  return {
    kind: MATCHED_INPUT_KIND.BUTTON,
    stage,
    button: occurrence.button,
    tick: occurrence.tick,
    trigger: occurrence.trigger,
  }
}

function getSpread(completion: readonly ButtonOccurrence[]): number {
  const ticks = completion.map((occurrence) => occurrence.tick)
  return Math.max(...ticks) - Math.min(...ticks)
}

function findClosestCompletion(
  group: readonly string[],
  occurrencesByButton: ReadonlyMap<string, readonly ButtonOccurrence[]>,
): ButtonOccurrence[] | undefined {
  let closest: ButtonOccurrence[] | undefined
  for (const { tick: startTick } of [...occurrencesByButton.values()].flat()) {
    const completion: ButtonOccurrence[] = []
    for (const button of group) {
      const occurrence = occurrencesByButton.get(button)?.find(({ tick }) => (
        tick >= startTick && !completion.some((used) => used.button === button && used.tick === tick)
      ))
      if (occurrence) completion.push(occurrence)
    }
    if (completion.length === group.length && (!closest || getSpread(completion) < getSpread(closest))) closest = completion
  }
  return closest
}

function chooseChordCompletions(
  group: readonly string[],
  occurrences: readonly ButtonOccurrence[],
  windowLimit: number,
): (readonly ButtonOccurrence[])[] {
  const completions: (readonly ButtonOccurrence[])[] = []
  const occurrencesByButton = new Map([...new Set(group)].map((button) => (
    [button, occurrences.filter((occurrence) => occurrence.button === button)] as const
  )))

  const collect = (chosen: readonly ButtonOccurrence[]) => {
    const button = group[chosen.length]
    if (button === undefined) {
      completions.push(chosen)
      return
    }
    for (const occurrence of occurrencesByButton.get(button) ?? []) {
      const isUsed = chosen.some((used) => used.button === button && used.tick === occurrence.tick)
      const next = [...chosen, occurrence]
      if (!isUsed && getSpread(next) <= windowLimit) collect(next)
    }
  }

  collect([])

  if (completions.length > 0) return completions

  const closest = findClosestCompletion(group, occurrencesByButton)
  return closest ? [closest] : []
}

export function createChordMatches(
  event: ButtonEvent,
  window: SampleWindow,
  context: MatchContext,
  triggers: readonly ButtonEdge[],
  leniencyRequests?: string[],
): StageMatch[] {
  const allButtons = new Set<string>()
  for (const group of event.groups) {
    for (const button of group) allButtons.add(button)
  }
  const occurrences = collectButtonOccurrences(window, allButtons, triggers)
  if (occurrences.length === 0) return []
  const matches: StageMatch[] = []
  const seen = new Set<string>()
  const windowLimit = context.config.simultaneousButtonWindow

  for (const group of event.groups) {
    for (const completion of chooseChordCompletions(group, occurrences, windowLimit)) {
      const sorted = [...completion].sort((first, second) => first.tick - second.tick)
      const minTick = sorted[0]?.tick ?? window.fromTick
      const maxTick = sorted.at(-1)?.tick ?? window.fromTick
      const key = sorted.map((occurrence) => `${occurrence.button}:${occurrence.tick}:${occurrence.trigger}`).join('|')
      if (seen.has(key)) continue
      seen.add(key)
      matches.push({
        matched: sorted.map((occurrence) => makeButtonEntry(context.stageIndex, occurrence)),
        startTick: minTick,
        endTick: maxTick,
        leniencyRequests,
        readerData: { trigger: sorted[0]?.trigger ?? BUTTON_EDGE.PRESS },
      })
    }
  }

  matches.sort((first, second) => first.endTick - second.endTick)
  return matches
}

type HeldState = ReturnType<ButtonEventMatcher['heldState']>

export function createEdgeMatching(triggers: readonly ButtonEdge[], heldState: HeldState) {
  return {
    match: (event: ButtonEvent, window: SampleWindow, context: MatchContext) => ({ matches: createChordMatches(event, window, context, triggers) }),
    requiredHistoryFrames: () => 0,
    idealFrames: () => INPUT_EDGE_FRAMES,
    heldState: () => heldState,
  }
}

type ButtonHoldRun = {
  startTick: number
  lastHeldTick: number
}

type ChordHoldRun = {
  presses: { button: string; startTick: number }[]
  chordStartTick: number
  lastHeldTick: number
}

function findButtonHoldRuns(button: string, window: SampleWindow, context: MatchContext): ButtonHoldRun[] {
  const { allSamples } = window
  const isHeld = (entry: SampleWindow['allSamples'][number]) => entry.held.includes(button)
  return allSamples.flatMap((sample, index) => {
    const previous = allSamples[index - 1]
    if (!isHeld(sample) || (previous && isHeld(previous))) return []
    const lastHeldTick = allSamples[getContiguousRunEndIndex(allSamples, index, isHeld)]?.tick ?? sample.tick
    const startTick = findButtonHoldStartTick(context, allSamples, button, index, lastHeldTick)
    if (lastHeldTick < window.fromTick || (context.stageIndex > 0 && startTick < context.fromTick)) return []
    return [{ startTick, lastHeldTick }]
  })
}

export function findChordHoldRuns(
  buttons: readonly string[],
  window: SampleWindow,
  context: MatchContext,
): ChordHoldRun[] {
  const runsByButton = [...new Set(buttons)].map((button) => ({
    button,
    runs: findButtonHoldRuns(button, window, context),
  }))
  const startTicks = new Set(runsByButton.flatMap(({ runs }) => runs.map((run) => run.startTick)))
  return [...startTicks].sort((first, second) => first - second).flatMap((chordStartTick) => {
    const held = runsByButton.flatMap(({ button, runs }) => {
      const run = runs.find((candidate) => candidate.startTick <= chordStartTick && candidate.lastHeldTick >= chordStartTick)
      return run ? [{ button, ...run }] : []
    })
    if (held.length < runsByButton.length) return []
    return [{
      presses: held.map(({ button, startTick }) => ({ button, startTick })),
      chordStartTick,
      lastHeldTick: Math.min(...held.map((run) => run.lastHeldTick)),
    }]
  })
}
