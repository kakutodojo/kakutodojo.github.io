import type { Character, CharacterMove, Game, InputExercise, InputScheme } from '@/features/training/types'
import { getInputChoices } from '@/lib/chosen-inputs'
import { parseMoveInput } from '@/lib/move-input'
import type { CommandNotation } from '@/lib/notation-format'
import { getButtonTokens, type NotationButtons } from '@/lib/notation-profiles'
import { getReadableMoves, type MoveSource } from './character-moves'

export const DRILL_GO_LABEL = 'Go!'
const DRILL_INSTRUCTIONS = `Start the drill, wait for “${DRILL_GO_LABEL}”, then enter the input.`
export type TrainerExercise = InputExercise & { character?: Pick<Character, 'id' | 'name'>; moves?: readonly CharacterMove[] }

function getCharacterPrefix({ id }: Pick<Character, 'id'>): string {
  return `${id}-`
}

type TrainerGame = MoveSource & Pick<Game, 'inputExercises'>
type MoveScheme = Pick<InputScheme, 'id' | 'buttonAliases'>

function getCharacterExercises({ id, name, moves: movesByScheme }: Character, game: TrainerGame, scheme: MoveScheme): TrainerExercise[] {
  const moves = movesByScheme?.[scheme.id]
  if (!moves) return []
  const readableMoves = new Map(getReadableMoves(moves, game, scheme).map((move) => [move.input, move]))
  return (game.inputExercises ?? []).flatMap((exercise) => {
    const move = readableMoves.get(exercise.input)
    return move ? [{
      ...exercise,
      id: `${getCharacterPrefix({ id })}${exercise.id}`,
      name: move.name ?? exercise.name,
      chargeDurations: move.chargeDurations ?? exercise.chargeDurations,
      character: { id, name },
      moves,
    }] : []
  })
}

export function getTrainerExercises(game: TrainerGame, characters: readonly Character[], scheme: MoveScheme): TrainerExercise[] {
  return [
    ...game.inputExercises ?? [],
    ...[...characters].sort((first, second) => first.name.localeCompare(second.name)).flatMap((character) => getCharacterExercises(character, game, scheme)),
  ]
}

export function getExerciseDescription({ description, chargeDurations, character }: Pick<TrainerExercise, 'description' | 'chargeDurations' | 'character'>): string | undefined {
  if (typeof chargeDurations !== 'number') return description
  const charge = `The charge takes ${chargeDurations} frames${character ? '' : ' here, and differs by character'}.`
  return description === undefined ? charge : `${description} ${charge}`
}

export function getExerciseTitle({ name, character }: Pick<TrainerExercise, 'name' | 'character'>): string {
  return character ? `${character.name}: ${name}` : name
}

const ANY_CHARACTER_LABEL = 'Any'

function getSharedId({ id, character }: Pick<TrainerExercise, 'id' | 'character'>): string {
  return character ? id.slice(getCharacterPrefix(character).length) : id
}

export function getCharacterChoices(exercises: readonly TrainerExercise[], exercise: Pick<TrainerExercise, 'id' | 'character'>) {
  return exercises.filter((other) => getSharedId(other) === getSharedId(exercise)).map(({ id, character }) => ({ id, label: character?.name ?? ANY_CHARACTER_LABEL }))
}

const CHOICE_SEPARATOR = ' or '

export function formatChosenInputs(chosen: readonly string[], notation: CommandNotation): string {
  return chosen.map((motion) => notation.formatInput(motion)).join(CHOICE_SEPARATOR)
}

export function formatChosenButtons(chosen: readonly string[], notation: CommandNotation): string {
  return chosen.map((button) => notation.formatPart(button)).join(CHOICE_SEPARATOR)
}

export function getDrillMessage(exercise: Parameters<typeof getExerciseDescription>[0], chosenInputs: string, chosenButtons = ''): string {
  const chosen = [chosenInputs, chosenButtons].filter((text) => text !== '').join(' with ')
  if (chosen !== '') return `Only ${chosen} counts. ${DRILL_INSTRUCTIONS}`
  const description = getExerciseDescription(exercise)
  return description === undefined ? DRILL_INSTRUCTIONS : `${description} ${DRILL_INSTRUCTIONS}`
}

export const UNAVAILABLE_EXERCISE_TITLE = 'Exercise unavailable'

export function formatExercise({ input, alternatives }: InputExercise, notation: CommandNotation): string {
  return notation.formatInput(input, alternatives)
}

export function getChosenInputs({ input }: Pick<InputExercise, 'input'>, motions: Game['inputMotions'], inputs: readonly string[] = [], aliases?: InputScheme['buttonAliases']) {
  const choices = getInputChoices(input, motions, aliases)
  const chosen = choices.filter((choice) => inputs.includes(choice))
  return { chosen, others: choices.filter((choice) => !chosen.includes(choice)) }
}

export function getButtonChoices({ input }: Pick<InputExercise, 'input'>, { buttonAliases = {} }: Pick<InputScheme, 'buttonAliases'>): readonly string[] {
  const [button, ...others] = parseMoveInput(input).flatMap(({ buttons }) => buttons.flatMap(({ ids }) => ids))
  return button !== undefined && others.length === 0 && Object.hasOwn(buttonAliases, button) ? buttonAliases[button] ?? [] : []
}

export function getChosenButtons(exercise: Pick<InputExercise, 'input'>, scheme: Pick<InputScheme, 'buttonAliases'>, buttons: readonly string[] = []) {
  const choices = getButtonChoices(exercise, scheme)
  const chosen = choices.filter((choice) => buttons.includes(choice))
  return { chosen, others: choices.filter((choice) => !chosen.includes(choice)) }
}

export function isExerciseAvailable({ input }: Pick<InputExercise, 'input'>, scheme: NotationButtons): boolean {
  const tokens = new Set(getButtonTokens(scheme))
  return parseMoveInput(input).every(({ buttons }) => buttons.every(({ ids }) => ids.every((id) => tokens.has(id))))
}

export function getPracticeSchemes({ inputSchemes = [], inputExercises = [] }: Pick<Game, 'inputSchemes' | 'inputExercises'>): InputScheme[] {
  const buttonExercises = inputExercises.filter(({ input }) => parseMoveInput(input).some(({ buttons }) => buttons.length > 0))
  return inputSchemes.filter((scheme) => buttonExercises.some((exercise) => isExerciseAvailable(exercise, scheme)))
}

type ExerciseLookup = { exercise: TrainerExercise; error?: undefined } | { exercise?: undefined; error: string }

export function findExercise(exercises: readonly TrainerExercise[], game: Pick<Game, 'shortName'>, scheme: InputScheme, exerciseId: string): ExerciseLookup {
  const exercise = exercises.find(({ id }) => id === exerciseId)
  if (!exercise) return { error: `${game.shortName} has no such exercise for ${scheme.name}.` }
  return isExerciseAvailable(exercise, scheme) ? { exercise } : { error: `${exercise.name} needs buttons that ${scheme.name} does not have.` }
}
