import { getBindableActionId, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-config-generation.js'
import { DEFAULT_LOCALE } from './locales.js'

function translateCancelledMove(owner, names) {
  const { cancelledMove } = owner
  const name = cancelledMove && names?.[cancelledMove.id]
  return name === undefined ? owner : { ...owner, cancelledMove: { ...cancelledMove, name } }
}

function translateActions(bindableActions, translations) {
  const actions = bindableActions.map((action) => {
    const translation = translations?.[getBindableActionId(action)]
    if (!translation) return action
    return typeof action === 'string' ? { id: action, label: action, ...translation } : { ...action, ...translation }
  })
  const labels = new Map(actions.map((action) => typeof action === 'string' ? [action, action] : [action.id, action.bindingLabel ?? action.label]))
  return actions.map((action) => action.labelActions === undefined ? action : {
    ...action,
    label: action.labelActions.map((id) => labels.get(id) ?? id).join(SIMULTANEOUS_INPUT_SEPARATOR),
  })
}

function translateScheme(scheme, { schemes, directions, actions, macros }) {
  return {
    ...scheme,
    name: schemes?.[scheme.id] ?? scheme.name,
    directionNotation: {
      ...scheme.directionNotation,
      directions: scheme.directionNotation?.directions?.map((direction) => ({ ...direction, label: directions?.[direction.id] ?? direction.label })),
    },
    bindableActions: scheme.bindableActions && translateActions(scheme.bindableActions, actions),
    configurableMacros: scheme.configurableMacros?.map((macro) => {
      const translation = macros?.[macro.id]
      return {
        ...macro,
        label: translation?.label ?? macro.label,
        options: macro.options?.map((option) => ({ ...option, label: translation?.options?.[option.id] ?? option.label })),
      }
    }),
  }
}

export function translateGame(game, translation) {
  if (!translation) return game
  const { name, shortName, description, exercises, cancelledMoves } = translation
  return {
    ...game,
    name: name ?? game.name,
    shortName: shortName ?? game.shortName,
    description: description ?? game.description,
    inputSchemes: game.inputSchemes?.map((scheme) => translateScheme(scheme, translation)),
    inputMoves: game.inputMoves?.map((move) => translateCancelledMove(move, cancelledMoves)),
    inputExercises: game.inputExercises?.map((exercise) => ({ ...translateCancelledMove(exercise, cancelledMoves), ...exercises?.[exercise.id] })),
  }
}

export function translateCharacter(character, translation) {
  if (!translation) return character
  const { name, moves } = translation
  return {
    ...character,
    name: name ?? character.name,
    moves: character.moves && Object.fromEntries(Object.entries(character.moves).map(([schemeId, schemeMoves]) => [
      schemeId,
      schemeMoves.map((move) => ({ ...move, name: moves?.[move.id] ?? move.name })),
    ])),
  }
}

function addTexts(item, texts, translate) {
  const { [DEFAULT_LOCALE]: defaultTexts, ...translations } = texts
  return { ...translate(item, defaultTexts), translations }
}

export function addGameTexts(game, gameTexts) {
  return addTexts(game, gameTexts, translateGame)
}

export function addCharacterTexts(character, gameTexts, moveTexts) {
  const texts = Object.fromEntries(Object.entries(gameTexts).flatMap(([locale, { characters }]) => {
    const name = characters?.[character.id]
    const text = { ...(name === undefined ? {} : { name }), ...moveTexts[locale] }
    return Object.keys(text).length > 0 ? [[locale, text]] : []
  }))
  return addTexts(character, texts, translateCharacter)
}
