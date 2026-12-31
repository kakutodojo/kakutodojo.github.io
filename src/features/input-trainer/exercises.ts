import type { I18n } from '@lingui/core'
import type { Character, CharacterMove, Game, InputExercise, InputScheme } from '@/features/training/types'
import { formatFrames } from '@/i18n/format'
import { getInputChoices, writeInputChoice } from '@/lib/chosen-inputs'
import { parseMoveInput } from '@/lib/move-input'
import type { CommandNotation } from '@/lib/notation-format'
import { getButtonTokens, type NotationButtons } from '@/lib/notation-profiles'
import { getReadableMotions, getReadableMoves, type MoveSource } from './character-moves'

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
      name: exercise.choices ? exercise.name : move.name ?? exercise.name,
      chargeDurations: move.chargeDurations ?? exercise.chargeDurations,
      character: { id, name },
      moves,
    }] : []
  })
}

function hasUsableChoices(exercise: TrainerExercise, game: TrainerGame, scheme: MoveScheme): boolean {
  if (!exercise.choices) return true
  return getPickedInputs(exercise, getReadableMotions(exercise.moves, game, scheme), [], scheme.buttonAliases).choices.length > 0
}

export function getTrainerExercises(game: TrainerGame, characters: readonly Character[], scheme: MoveScheme): TrainerExercise[] {
  const exercises: TrainerExercise[] = [
    ...game.inputExercises ?? [],
    ...[...characters].sort((first, second) => first.name.localeCompare(second.name)).flatMap((character) => getCharacterExercises(character, game, scheme)),
  ]
  return exercises.filter((exercise) => hasUsableChoices(exercise, game, scheme))
}

export function getExerciseDescription({ description, chargeDurations, character }: Pick<TrainerExercise, 'description' | 'chargeDurations' | 'character'>, i18n: I18n): string | undefined {
  if (typeof chargeDurations !== 'number') return description
  const duration = formatFrames(i18n, chargeDurations)
  const charge = character ? i18n.t('inputTrainer.exercise.chargeTime', { duration }) : i18n.t('inputTrainer.exercise.chargeTimeByCharacter', { duration })
  return description === undefined ? charge : `${description} ${charge}`
}

export function getExerciseTitle({ name, character }: Pick<TrainerExercise, 'name' | 'character'>): string {
  return character ? `${character.name}: ${name}` : name
}

function getSharedId({ id, character }: Pick<TrainerExercise, 'id' | 'character'>): string {
  return character ? id.slice(getCharacterPrefix(character).length) : id
}

export function getCharacterChoices(exercises: readonly TrainerExercise[], exercise: Pick<TrainerExercise, 'id' | 'character'>, anyLabel: string) {
  return exercises.filter((other) => getSharedId(other) === getSharedId(exercise)).map(({ id, character }) => ({ id, label: character?.name ?? anyLabel }))
}

function formatChoice(choices: readonly string[], i18n: I18n): string {
  return choices.length === 0 ? '' : choices.reduce((list, choice) => i18n.t('inputTrainer.exercise.choice', { list, choice }))
}

export function formatChosenInputs(chosen: readonly string[], notation: CommandNotation, i18n: I18n): string {
  return formatChoice(chosen.map((motion) => notation.formatInput(motion)), i18n)
}

export function formatChosenButtons(chosen: readonly string[], notation: CommandNotation, i18n: I18n): string {
  return formatChoice(chosen.map((button) => notation.formatPart(button)), i18n)
}

export function getDrillMessage(exercise: Parameters<typeof getExerciseDescription>[0], i18n: I18n, chosenInputs: string, chosenButtons = ''): string {
  const counted = chosenInputs && chosenButtons ? i18n.t('inputTrainer.exercise.inputsWithButtons', { inputs: chosenInputs, buttons: chosenButtons }) : chosenInputs || chosenButtons
  const description = counted ? i18n.t('inputTrainer.exercise.countedInputs', { counted }) : getExerciseDescription(exercise, i18n)
  const instructions = i18n.t('inputTrainer.exercise.instructions')
  return description === undefined ? instructions : `${description} ${instructions}`
}

export function getExerciseInput({ input, choices = [] }: Pick<InputExercise, 'input' | 'choices'>): string {
  const [choice, ...others] = choices
  return choice === undefined || others.length > 0 ? input : writeInputChoice(input, choice)
}

export function formatExercise(exercise: InputExercise, notation: CommandNotation): string {
  return notation.formatInput(getExerciseInput(exercise), exercise.alternatives)
}

type ChoiceExercise = Pick<InputExercise, 'input' | 'choices'>

export function getPickedInputs({ input, choices: allowed }: ChoiceExercise, motions: Game['inputMotions'], inputs: readonly string[] = [], aliases?: InputScheme['buttonAliases']) {
  const choices = getInputChoices(input, motions, aliases).filter((choice) => allowed?.includes(choice) !== false)
  return { choices, picked: choices.filter((choice) => inputs.includes(choice)) }
}

export function getChosenInputs(exercise: ChoiceExercise, motions: Game['inputMotions'], inputs?: readonly string[], aliases?: InputScheme['buttonAliases']) {
  const { choices, picked } = getPickedInputs(exercise, motions, inputs, aliases)
  const chosen = exercise.choices && picked.length === 0 ? choices : picked
  return { chosen, others: getInputChoices(exercise.input, motions, aliases).filter((choice) => !chosen.includes(choice)) }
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

export function findExercise(exercises: readonly TrainerExercise[], game: Pick<Game, 'shortName'>, scheme: InputScheme, exerciseId: string, i18n: I18n): ExerciseLookup {
  const exercise = exercises.find(({ id }) => id === exerciseId)
  if (!exercise) return { error: i18n.t('inputTrainer.exercise.notFound', { game: game.shortName, scheme: scheme.name }) }
  return isExerciseAvailable(exercise, scheme) ? { exercise } : { error: i18n.t('inputTrainer.exercise.missingButtons', { exercise: exercise.name, scheme: scheme.name }) }
}
