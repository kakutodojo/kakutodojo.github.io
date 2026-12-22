import { isRecord, type CommandDefinition } from '@/engine'
import { MIN_HOLD_FRAMES, MIN_STAGE_GAP_FRAMES, MIN_TIMING_WINDOW_FRAMES, SEQUENCE_COMMAND_KIND, type ButtonEvent } from './command'
import type { CompiledCommand, CompiledStage, SequenceEngineExtensions } from './types'
import { assertBoundsOrder, isKinded, readOptionalFrames } from './validation'

type CompileExtensions = Pick<SequenceEngineExtensions, 'features' | 'patterns' | 'buttonMatchers'>

function compileButtonGroups(value: unknown, commandId: string): string[][] {
  if (!Array.isArray(value) || value.length === 0) throw new Error(`Command “${commandId}” has invalid button groups.`)
  return value.map((group: unknown) => {
    if (!Array.isArray(group) || group.length === 0) throw new Error(`Command “${commandId}” has an empty button group.`)
    return group.map((button: unknown) => {
      if (typeof button !== 'string' || button.length === 0) throw new Error(`Command “${commandId}” has an invalid button id.`)
      return button
    })
  })
}

function compileButtonEvent(value: unknown, commandId: string, extensions: CompileExtensions): ButtonEvent {
  if (!isRecord(value)) throw new Error(`Command “${commandId}” has invalid button groups.`)
  const groups = compileButtonGroups(value.groups, commandId)
  const trigger = value.trigger
  if (!isKinded(trigger)) throw new Error(`Command “${commandId}” has an invalid button trigger.`)
  if (!extensions.buttonMatchers.has(trigger.kind)) {
    throw new Error(`Command “${commandId}” has unknown button trigger “${trigger.kind}”.`)
  }
  return { groups, trigger: extensions.buttonMatchers.require(trigger.kind).validate(trigger, commandId) }
}

function compileButtons(value: unknown, commandId: string, extensions: CompileExtensions): ButtonEvent[] {
  if (!Array.isArray(value) || value.length === 0) throw new Error(`Command “${commandId}” has an invalid button list.`)
  return value.map((event: unknown) => compileButtonEvent(event, commandId, extensions))
}

function compileStage(stage: unknown, index: number, commandId: string, extensions: CompileExtensions): CompiledStage {
  if (!isRecord(stage) || (stage.directions === undefined && stage.buttons === undefined)) {
    throw new Error(`Command “${commandId}” stage ${index} needs directions or buttons.`)
  }
  const minGapFromPrevious = readOptionalFrames(stage, 'minGapFromPrevious', MIN_STAGE_GAP_FRAMES, commandId)
  const maxGapFromPrevious = readOptionalFrames(stage, 'maxGapFromPrevious', MIN_STAGE_GAP_FRAMES, commandId)
  assertBoundsOrder(minGapFromPrevious, maxGapFromPrevious, commandId, `stage ${index} gap`)
  const lateButtonFrames = readOptionalFrames(stage, 'lateButtonFrames', MIN_TIMING_WINDOW_FRAMES, commandId)
  const chargeToButtonFrames = readOptionalFrames(stage, 'chargeToButtonFrames', MIN_HOLD_FRAMES, commandId)
  const doubleTapFrames = readOptionalFrames(stage, 'doubleTapFrames', MIN_HOLD_FRAMES, commandId)
  const priority = stage.priority
  if (priority !== undefined && (typeof priority !== 'number' || !Number.isInteger(priority))) {
    throw new Error(`Command “${commandId}” stage ${index} has an invalid priority.`)
  }
  return {
    index,
    priority,
    directions: stage.directions === undefined ? undefined : extensions.patterns.validate(stage.directions, commandId),
    buttons: stage.buttons === undefined ? undefined : compileButtons(stage.buttons, commandId, extensions),
    minGapFromPrevious,
    maxGapFromPrevious,
    lateButtonFrames,
    chargeToButtonFrames,
    doubleTapFrames,
  }
}

function compileCommand(command: CommandDefinition, extensions: CompileExtensions): CompiledCommand {
  if (command.kind !== SEQUENCE_COMMAND_KIND) {
    throw new Error(`Sequence reader cannot compile command kind “${command.kind}”.`)
  }
  if (typeof command.id !== 'string' || command.id.length === 0) throw new Error('Sequence commands need an id.')
  const stages: unknown = command.stages
  if (!Array.isArray(stages) || stages.length === 0) throw new Error(`Command “${command.id}” needs at least one stage.`)
  const compiled: CompiledCommand = {
    id: command.id,
    stages: stages.map((stage: unknown, index) => compileStage(stage, index, command.id, extensions)),
    features: [],
    featureData: {},
  }
  const featureIds: string[] = []
  for (const feature of extensions.features) {
    const fields = feature.validate(command, compiled.stages)
    if (fields === undefined) continue
    compiled.featureData[feature.id] = fields
    featureIds.push(feature.id)
  }
  compiled.features = featureIds
  return compiled
}

type CommandCompiler = {
  compile: (command: CommandDefinition) => CompiledCommand
  tryCompile: (command: CommandDefinition) => CompiledCommand | undefined
}

export function createCommandCompiler(extensions: CompileExtensions): CommandCompiler {
  const cache = new WeakMap<CommandDefinition, CompiledCommand>()
  const compile = (command: CommandDefinition) => {
    const compiled = cache.get(command) ?? compileCommand(command, extensions)
    cache.set(command, compiled)
    return compiled
  }
  return {
    compile,
    tryCompile(command) {
      if (command.kind !== SEQUENCE_COMMAND_KIND) return undefined
      try {
        return compile(command)
      } catch {
        return undefined
      }
    },
  }
}
