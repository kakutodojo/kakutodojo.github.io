import type { RecognizedCommand } from '@/engine'
import { getLeniencies } from './matched-inputs'
import { searchCommand, type MatchRun } from './matching'
import type { CandidateMatch, CompiledCommand } from './types'
import { trackUsedInputs } from './used-inputs'

function toRecognized(candidate: CandidateMatch, replaced: RecognizedCommand | undefined): RecognizedCommand {
  const leniencies = getLeniencies(candidate)
  return {
    commandId: candidate.command.id,
    tick: candidate.endTick,
    matched: candidate.matched,
    leniencyUsed: leniencies.length > 0 ? leniencies : undefined,
    replaces: replaced && { commandId: replaced.commandId, tick: replaced.tick },
  }
}

export function recognizeCommand(
  commands: readonly CompiledCommand[],
  run: MatchRun,
  recognized: readonly RecognizedCommand[] | undefined,
): RecognizedCommand | undefined {
  const usedInputs = trackUsedInputs(commands, recognized, run.extensions.replacementRule)
  const replacements = new Map<CandidateMatch, RecognizedCommand>()
  const searches = commands.map((command) => searchCommand(command, run, {
    endTick: run.currentTick,
    isUsable: (candidate) => usedInputs.check(candidate) !== undefined,
  }))
  const completed = searches.flatMap((search) => search.completed)
  for (const candidate of completed) {
    const replaces = usedInputs.check(candidate)?.replaces
    if (replaces) replacements.set(candidate, replaces)
  }

  // Without fighter state, infer the end from the last follow-up window.
  const isBusy = searches.some(({ nodesByStage }) => nodesByStage.flat().some(({ prefix, opensAt }) => (
    prefix !== undefined && opensAt !== undefined && opensAt > run.currentTick && usedInputs.isWaitingFor(prefix)
  )))
  const winner = run.extensions.resolver.resolve(completed.filter((candidate) => (
    !isBusy || replacements.has(candidate) || usedInputs.continuesLatest(candidate) || usedInputs.holdsLatest(candidate)
  )), run.config)
  return winner && toRecognized(winner, replacements.get(winner))
}
