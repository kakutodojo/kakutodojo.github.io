import {
  getPresses,
  includesPress,
  MATCHED_INPUT_KIND,
  type MatchedInput,
  type RecognizedCommand,
} from '@/engine'
import { BUTTON_TRIGGER_KIND, DIRECTION_PATTERN_KIND } from './command'
import { coversDirections, getButtonInputs, getDirections, getFinalStage } from './matched-inputs'
import type { CandidateMatch, CompiledCommand, ReplacementRule } from './types'

type Presses = ReturnType<typeof getPresses>

type UsedMove = {
  command: RecognizedCommand
  presses: Presses
  buttonInputs: Presses
  directions: ReturnType<typeof getDirections>
}

function toUsedMove(command: RecognizedCommand): UsedMove {
  return {
    command,
    presses: getPresses(command.matched),
    directions: getDirections(command.matched),
    buttonInputs: getButtonInputs(command.matched),
  }
}

function sharesPress(presses: Presses, move: UsedMove): boolean {
  return presses.some((press) => includesPress(move.presses, press))
}

function sharesButtonInput(buttonInputs: Presses, move: UsedMove): boolean {
  return buttonInputs.some((input) => includesPress(move.buttonInputs, input))
}

function sharesMotion(entries: readonly MatchedInput[], { command, directions }: UsedMove, isTap = false): boolean {
  if (directions.length <= 1) return false
  return getDirections(entries).some(({ startTick, endTick }, index) => {
    // A held direction can open the next motion, but a tap has to be new.
    if (!isTap && index === 0 && endTick > command.tick) return false
    return directions.some((direction) => direction.startTick === startTick)
  })
}

function coversButtonInputs(entries: readonly MatchedInput[], move: UsedMove): boolean {
  const buttonInputs = getButtonInputs(entries)
  const required = move.presses.length > 0 ? move.presses : move.buttonInputs
  return required.every((input) => includesPress(buttonInputs, input))
}

function coversMove(entries: readonly MatchedInput[], move: UsedMove): boolean {
  return coversButtonInputs(entries, move) && coversDirections(entries, move.directions)
}

// A shared press can upgrade the same move to its held version.
function holdsMove(entries: readonly MatchedInput[], { command }: UsedMove): boolean {
  return startsHold(entries) && coversMove(entries, toUsedMove({ ...command, matched: getFinalStage(command.matched) }))
}

function isPartOf(move: UsedMove, entries: readonly MatchedInput[]): boolean {
  if (move.buttonInputs.length > 0) return coversButtonInputs(entries, move)
  return move.directions.length === 1 ? coversDirections(entries, move.directions) : sharesMotion(entries, move)
}

// A recognized 236 still permits 236P.
function usesUpMotion(move: UsedMove, { id, stages }: CompiledCommand, stage: number, entries: readonly MatchedInput[]): boolean {
  const isTap = stages[stage]?.directions?.kind === DIRECTION_PATTERN_KIND.TAP
  return (move.buttonInputs.length > 0 || move.command.commandId === id) && sharesMotion(entries, move, isTap)
}

type UsedInputs = {
  check(candidate: CandidateMatch): { replaces?: RecognizedCommand } | undefined
  isWaitingFor(prefix: CandidateMatch): boolean
  continuesLatest(candidate: CandidateMatch): boolean
  holdsLatest(candidate: CandidateMatch): boolean
}

const PRESS_TRIGGER_KINDS: readonly string[] = [BUTTON_TRIGGER_KIND.PRESS, BUTTON_TRIGGER_KIND.PRESS_OR_RELEASE]

function getPlainButtons(commands: readonly CompiledCommand[]): Set<string> {
  return new Set(commands.flatMap(({ stages: [stage, ...others] }) => {
    const [event, ...otherEvents] = stage?.buttons ?? []
    if (!event || otherEvents.length > 0 || others.length > 0 || stage?.directions || !PRESS_TRIGGER_KINDS.includes(event.trigger.kind)) return []
    return event.groups.flatMap((group) => group.length === 1 ? group : [])
  }))
}

function dropReplaced(recognized: readonly RecognizedCommand[]): RecognizedCommand[] {
  return recognized.filter((move) => !recognized.some(({ replaces }) => (
    replaces?.commandId === move.commandId && replaces.tick === move.tick
  )))
}

function startsHold(entries: readonly MatchedInput[]): boolean {
  return entries.some((entry) => entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.BUTTON)
}

export function trackUsedInputs(
  commands: readonly CompiledCommand[],
  knownCommands: readonly RecognizedCommand[] | undefined,
  replacementRule: ReplacementRule,
): UsedInputs {
  const recognized = knownCommands ?? []
  const moves = dropReplaced(recognized).map((command) => toUsedMove(command))
  const latest = moves.at(-1)
  const plainButtons = getPlainButtons(commands)
  // Replacing a chord keeps its omitted presses consumed.
  const lostPresses = recognized.flatMap((move) => getPresses(move.matched)).filter((press) => !moves.some((move) => includesPress(move.presses, press)))

  const continuesMoves = (command: CompiledCommand, entries: readonly MatchedInput[], stage: number) => {
    const presses = getPresses(entries)
    const wasIgnored = knownCommands !== undefined && presses.some((press) => plainButtons.has(press.button) && !moves.some((move) => includesPress(move.presses, press)))
    if (wasIgnored) return false
    const buttonInputs = getButtonInputs(entries)
    return moves.every((move) => {
      if (!sharesButtonInput(buttonInputs, move)) return !usesUpMotion(move, command, stage, entries)
      const { matched } = move.command
      const isSingleMove = matched.every((entry) => entry.stage === 0)
      const sameStageInputs = getButtonInputs(matched.filter((entry) => entry.stage === stage))
      return isSingleMove
        ? coversMove(entries, move)
        : buttonInputs.some((input) => includesPress(sameStageInputs, input))
    })
  }

  return {
    check(candidate) {
      const { command, currentStage, stages } = candidate
      const entries = stages.at(-1)?.matched ?? []
      const presses = getPresses(entries)
      if (lostPresses.some((press) => includesPress(presses, press))) return undefined
      const previousEndTick = stages[currentStage - 1]?.endTick
      const isInterrupted = previousEndTick !== undefined && moves.some((move) => (
        move.command.tick > previousEndTick && move.command.tick < candidate.endTick && !isPartOf(move, candidate.matched)
      ))
      if (isInterrupted) return undefined
      if (currentStage < command.stages.length - 1) return continuesMoves(command, entries, currentStage) ? {} : undefined

      const buttonInputs = getButtonInputs(entries)
      const isRepeat = moves.some((move) => move.command.commandId === command.id && sharesButtonInput(buttonInputs, move))
      if (isRepeat) return undefined
      const conflicts = moves.filter((move) => {
        if (sharesPress(presses, move)) return !holdsMove(entries, move)
        return usesUpMotion(move, command, currentStage, entries)
      })
      if (conflicts.length === 0) return {}
      const [conflict, ...others] = conflicts
      const isReplacement = others.length === 0 && conflict !== undefined && conflict === latest
        && command.id !== conflict.command.commandId && sharesPress(presses, conflict) && replacementRule.canReplace(entries, conflict.command)
      return isReplacement ? { replaces: conflict.command } : undefined
    },
    isWaitingFor(prefix) {
      return latest !== undefined && prefix.endTick === latest.command.tick && sharesButtonInput(getButtonInputs(prefix.matched), latest)
    },
    continuesLatest({ stages, currentStage }) {
      const previous = stages[currentStage - 1]
      return latest !== undefined && previous?.endTick === latest.command.tick && sharesButtonInput(getButtonInputs(previous.matched), latest)
    },
    holdsLatest({ stages }) {
      const entries = stages.at(-1)?.matched ?? []
      return latest !== undefined && startsHold(entries) && sharesPress(getPresses(entries), latest)
    },
  }
}
