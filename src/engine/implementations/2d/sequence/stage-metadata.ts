import type { CommandDefinition, StageRange } from '@/engine'
import { BUTTON_TRIGGER_KIND, INPUT_EDGE_FRAMES, MIN_STAGE_GAP_FRAMES, REPEAT_INPUT_RELEASE_FRAMES, type ButtonEvent, type CommandStage } from './command'
import type { CompiledCommand, CompiledStage, SequenceEngineExtensions } from './types'
import { getCancelledMove, getCancelStage } from './features/cancelled-move'
import { readerOverridesFeature } from './features/reader-overrides'

type IdealFrameExtensions = Pick<SequenceEngineExtensions, 'patterns' | 'buttonMatchers'>

const STAGE_ID_SEPARATOR = '#'

export function pickGapBounds({ minGapFromPrevious, maxGapFromPrevious }: Pick<CompiledStage, 'minGapFromPrevious' | 'maxGapFromPrevious'>) {
  return { minGapFromPrevious, maxGapFromPrevious }
}

function sharesEveryButtonGroup(first: ButtonEvent, second: ButtonEvent): boolean {
  return first.groups.every((group) => second.groups.every((other) => other.some((button) => group.includes(button))))
}

function needsReleaseFrame(
  stage: CompiledStage,
  previous: CompiledStage | undefined,
  { patterns, buttonMatchers }: IdealFrameExtensions,
): boolean {
  const getHeldState = ({ trigger }: ButtonEvent) => buttonMatchers.require(trigger.kind).heldState(trigger)
  const buttons = stage.buttons ?? []
  if (!previous) return buttons.some((event) => getHeldState(event).before)
  const heldBefore = (previous.buttons ?? []).filter((event) => getHeldState(event).after)
  const isRepeatedPress = buttons.some((event) => (
    !getHeldState(event).before && heldBefore.some((other) => sharesEveryButtonGroup(event, other))
  ))
  const isRepeatedDirection = stage.directions !== undefined && previous.directions !== undefined
    && patterns.needsReleaseAfter(stage.directions, previous.directions)
  return isRepeatedPress || isRepeatedDirection
}

function getInputFrames(stage: CompiledStage, previous: CompiledStage | undefined, extensions: IdealFrameExtensions): number {
  const directionFrames = stage.directions ? extensions.patterns.idealFrames(stage.directions) : INPUT_EDGE_FRAMES
  return directionFrames === INPUT_EDGE_FRAMES && needsReleaseFrame(stage, previous, extensions)
    ? directionFrames + REPEAT_INPUT_RELEASE_FRAMES
    : directionFrames
}

export function getIdealGap(stage: CompiledStage, previous: CompiledStage | undefined, extensions: IdealFrameExtensions): number {
  const inputFrames = getInputFrames(stage, previous, extensions)
  // The first stage can use its gap's starting frame.
  return Math.max(previous ? inputFrames : inputFrames - 1, stage.minGapFromPrevious ?? MIN_STAGE_GAP_FRAMES)
}

function getStageIdealFrames(stage: CompiledStage, previous: CompiledStage | undefined, extensions: IdealFrameExtensions): number {
  // The button starts on the final direction's frame.
  const framesAfterInput = Math.max(INPUT_EDGE_FRAMES, ...(stage.buttons ?? []).map(({ trigger }) => (
    extensions.buttonMatchers.require(trigger.kind).idealFrames(trigger)
  ))) - INPUT_EDGE_FRAMES
  const waitFrames = (previous ? stage.minGapFromPrevious : undefined) ?? MIN_STAGE_GAP_FRAMES
  return Math.max(getInputFrames(stage, previous, extensions), waitFrames) + framesAfterInput
}

export function getIdealFrames(command: CompiledCommand, extensions: IdealFrameExtensions, resetAfterStages: readonly number[] = []): number {
  let longest = 0
  let interval = 0
  for (const [index, stage] of command.stages.entries()) {
    interval += getStageIdealFrames(stage, command.stages[index - 1], extensions)
    if (!resetAfterStages.includes(index)) continue
    longest = Math.max(longest, interval)
    interval = 0
  }
  return Math.max(longest, interval)
}

function toCommandStage(stage: CompiledStage, gapBounds: Parameters<typeof pickGapBounds>[0] = stage): CommandStage {
  const { directions, buttons, lateButtonFrames, chargeToButtonFrames, doubleTapFrames, priority } = stage
  return { directions, buttons, lateButtonFrames, chargeToButtonFrames, doubleTapFrames, priority, ...pickGapBounds(gapBounds) }
}

export function selectStages(command: CommandDefinition, compiled: CompiledCommand, { from, to }: StageRange): CommandDefinition {
  const lastStage = compiled.stages.length - 1
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from || to > lastStage) {
    throw new Error(`Command “${command.id}” has no stages ${from} to ${to}.`)
  }
  if (from === 0 && to === lastStage) return command
  const suffix = from === to ? `${from + 1}` : `${from + 1}-${to + 1}`
  const stages = compiled.stages.slice(from, to + 1).map((stage, index) => toCommandStage(stage, from > 0 && index === 0 ? {} : stage))
  const cancelStage = getCancelStage(compiled.stages)
  const cancelledMove = cancelStage >= from && cancelStage <= to ? command.cancelledMove : undefined
  const priority = to === lastStage ? command.priority : stages.at(-1)?.priority
  return { ...command, id: `${command.id}${STAGE_ID_SEPARATOR}${suffix}`, stages, priority, cancelledMove }
}

export function selectStagePress(command: CommandDefinition, compiled: CompiledCommand, index: number): CommandDefinition {
  const stage = compiled.stages[index]
  const { buttons = [] } = stage ?? {}
  const presses = buttons
    .filter(({ trigger }) => trigger.kind !== BUTTON_TRIGGER_KIND.RELEASE)
    .map(({ groups, trigger }) => ({ groups, trigger: trigger.kind === BUTTON_TRIGGER_KIND.HOLD ? { kind: BUTTON_TRIGGER_KIND.PRESS } : trigger }))
  if (!stage || presses.length === 0) throw new Error(`Command “${command.id}” has no press in stage ${index}.`)
  const selected = selectStages(command, compiled, { from: index, to: index })
  return { ...selected, id: `${command.id}${STAGE_ID_SEPARATOR}${index + 1}-press`, stages: [{ ...toCommandStage(stage, {}), buttons: presses }] }
}

// Compiled stages have stable keys. Button groups can be reordered.
function getSignature(command: CompiledCommand): string {
  const { stages, featureData } = command
  return JSON.stringify([getCancelledMove(command), featureData[readerOverridesFeature.id], stages.map((stage) => ({
    ...toCommandStage(stage),
    priority: undefined,
    buttons: stage.buttons?.map(({ groups, trigger }) => (
      JSON.stringify({ groups: groups.map((group) => JSON.stringify([...group].sort())).sort(), trigger })
    )).sort(),
  }))])
}

export function hasSameStages(first: CompiledCommand, second: CompiledCommand): boolean {
  return getSignature(first) === getSignature(second)
}
