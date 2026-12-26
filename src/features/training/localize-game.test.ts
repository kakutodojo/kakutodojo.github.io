import { describe, expect, it } from 'vitest'
import { getControllerControls } from '@/features/controller/controls'
import { DEFAULT_LOCALE, LOCALE, LOCALES, type Locale } from '@/i18n/locale'
import { getActionNotationLabels, getBindingActions } from './game-bindings'
import { localizeCharacters, localizeGame } from './localize-game'
import type { Character, Game } from './types'
import { GAME_SOURCES, GAMES, getCharacters, getDefaultTexts, getGame } from '@tests/games'

const TRANSLATED_LOCALES = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE)
const MECHANIC_LABELS_KEPT_IN_ENGLISH: Readonly<Record<string, readonly string[]>> = {
  'avatar-legends': ['actions.C+Flow.label', 'actions.C+Flow.bindingLabel'],
  'marvel-tokon': [
    ...['A', 'U', 'QS', 'QD', 'T', 'QA'].flatMap((id) => [`actions.${id}.label`, `actions.${id}.bindingLabel`]),
    'actions.LA.label',
    'actions.LM.bindingLabel',
    'actions.HM.bindingLabel',
  ],
}

const TEXT_FIELDS: ReadonlySet<string> = new Set(['name', 'shortName', 'description', 'label', 'bindingLabel', 'compactLabel'])

type GameText = { path: string; text: string | undefined; translated: string | undefined; mayStayInEnglish?: boolean }

function getGameTexts({ name, shortName, description, characters, inputSchemes = [], inputMoves = [], inputExercises = [] }: Game, translation: NonNullable<Game['translations']>[Locale] = {}): GameText[] {
  const { directions, schemes, actions, macros, exercises, cancelledMoves } = translation
  return [
    { path: 'name', text: name, translated: translation.name, mayStayInEnglish: true },
    { path: 'shortName', text: shortName, translated: translation.shortName, mayStayInEnglish: true },
    { path: 'description', text: description, translated: translation.description },
    ...characters.map((id) => ({ path: `characters.${id}`, text: id, translated: translation.characters?.[id], mayStayInEnglish: true })),
    ...inputSchemes.flatMap(({ id, name: schemeName, directionNotation, bindableActions, configurableMacros = [] }) => [
      { path: `schemes.${id}`, text: schemeName, translated: schemes?.[id] },
      ...directionNotation.directions.map((direction) => ({ path: `directions.${direction.id}`, text: direction.label, translated: directions?.[direction.id] })),
      ...bindableActions.map((action) => typeof action === 'string' ? { id: action, label: action } : action).flatMap(({ id: actionId, label, bindingLabel, compactLabel, labelActions }): GameText[] => {
        const path = `actions.${actionId}`
        const translated = actions?.[actionId]
        if (labelActions) return [{ path: `${path}.compactLabel`, text: compactLabel, translated: translated?.compactLabel, mayStayInEnglish: true }]
        return [
          { path: `${path}.label`, text: label, translated: translated?.label, mayStayInEnglish: label === actionId },
          { path: `${path}.bindingLabel`, text: bindingLabel, translated: translated?.bindingLabel },
        ]
      }),
      ...configurableMacros.flatMap((macro) => [
        { path: `macros.${macro.id}.label`, text: macro.label, translated: macros?.[macro.id]?.label },
        ...macro.options.map((option) => ({ path: `macros.${macro.id}.options.${option.id}`, text: option.label, translated: macros?.[macro.id]?.options?.[option.id] })),
      ]),
    ]),
    ...inputExercises.flatMap((exercise) => [
      { path: `exercises.${exercise.id}.name`, text: exercise.name, translated: exercises?.[exercise.id]?.name },
      { path: `exercises.${exercise.id}.description`, text: exercise.description, translated: exercises?.[exercise.id]?.description },
    ]),
    ...[...inputExercises, ...inputMoves].flatMap(({ cancelledMove }) => cancelledMove ? [{ path: `cancelledMoves.${cancelledMove.id}`, text: cancelledMove.name, translated: cancelledMoves?.[cancelledMove.id] }] : []),
  ]
}

function getMissingPaths(texts: GameText[]): string[] {
  return [...new Set(texts.filter(({ text, translated }) => text !== undefined && translated === undefined).map(({ path }) => path))].sort()
}

function getTextFieldPaths(value: unknown, path = ''): string[] {
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, item]) => TEXT_FIELDS.has(key) ? [`${path}${key}`] : getTextFieldPaths(item, `${path}${key}.`))
}

describe('localizeGame', () => {
  it('returns the same game when it has no translation', () => {
    for (const game of GAMES) expect(localizeGame(game, LOCALE.EN)).toBe(game)
  })

  it.each(GAMES.map((game) => [game.id, game] as const))('has every English text of %s with the translations', (id, game) => {
    expect(getMissingPaths(getGameTexts(game, getDefaultTexts(id)))).toEqual([])
  })

  it.each(GAME_SOURCES)('keeps the English texts out of %s', (_path, source) => {
    expect(getTextFieldPaths(source)).toEqual([])
  })

  it.each(TRANSLATED_LOCALES.flatMap((locale) => GAMES.map((game) => [locale, game.id, game] as const)))('has an English text for every text in %s of %s', (locale, _id, game) => {
    const texts = getGameTexts(game, game.translations?.[locale])
    expect(texts.filter(({ text, translated }) => text === undefined && translated !== undefined).map(({ path }) => path)).toEqual([])
  })

  it.each(TRANSLATED_LOCALES.flatMap((locale) => GAMES.map((game) => [locale, game.id, game] as const)))('has every text in %s of %s', (locale, id, game) => {
    const texts = getGameTexts(game, game.translations?.[locale]).filter(({ mayStayInEnglish }) => !mayStayInEnglish)
    expect(getMissingPaths(texts)).toEqual([...(MECHANIC_LABELS_KEPT_IN_ENGLISH[id] ?? [])].sort())
  })

  it('changes what is shown, and never the inputs', () => {
    for (const game of GAMES) {
      const localized = localizeGame(game, LOCALE.RU)
      expect(localized.inputExercises?.map(({ input }) => input)).toEqual(game.inputExercises?.map(({ input }) => input))
      for (const [index, scheme] of (game.inputSchemes ?? []).entries()) {
        const localizedScheme = localized.inputSchemes![index]!
        const getInputs = (shown: typeof scheme) => getControllerControls(shown).map(({ id, inputs }) => ({ id, inputs }))
        expect(getInputs(localizedScheme)).toEqual(getInputs(scheme))
        expect(getActionNotationLabels(localizedScheme)).toEqual(getActionNotationLabels(scheme))
        const labels = getBindingActions(localizedScheme).map(({ label }) => label)
        expect(new Set(labels).size).toBe(labels.length)
      }
    }
  })

  it('builds the label of combined buttons from the translated buttons', () => {
    const translations = { [LOCALE.RU]: { actions: { LP: { label: 'ЛУ' }, LK: { label: 'ЛН' }, PPP: { compactLabel: 'УУУ' } } } }
    const [classic] = localizeGame({ ...getGame('sf6'), translations }, LOCALE.RU).inputSchemes!
    const actions = getBindingActions(classic!)
    const getAction = (id: string) => actions.find(({ key }) => key === id)

    expect(getAction('LP')).toMatchObject({ label: 'ЛУ' })
    expect(getAction('LPK')).toMatchObject({ label: 'ЛУ+ЛН', labelActions: ['LP', 'LK'] })
    expect(getAction('PPP')).toMatchObject({ label: 'ЛУ+MP+HP', compactLabel: 'УУУ' })
    expect(getActionNotationLabels(classic!)).toMatchObject({ LP: 'LP', LPK: 'LPK' })
  })

  it('keeps the label of a plain button that has only a translated binding label', () => {
    const translations = { [LOCALE.RU]: { actions: { LP: { bindingLabel: 'ЛУ' } } } }
    const [classic] = localizeGame({ ...getGame('sf6'), translations }, LOCALE.RU).inputSchemes!
    expect(classic!.bindableActions).toContainEqual({ id: 'LP', label: 'LP', bindingLabel: 'ЛУ' })
  })
})

describe('localizeCharacters', () => {
  it('translates the names of characters and moves', () => {
    const ryu = getCharacters(getGame('sf6')).find(({ id }) => id === 'ryu')!
    const translated: Character = { ...ryu, translations: { [LOCALE.RU]: { name: 'Рю', moves: { 'denjin-charge': 'Заряд дэндзин' } } } }
    const [localized] = localizeCharacters([translated], LOCALE.RU)

    expect(ryu).toMatchObject({ name: 'Ryu', moves: { classic: expect.arrayContaining([expect.objectContaining({ name: 'Denjin Charge' })]) } })
    expect(localized!.name).toBe('Рю')
    expect(localized!.moves!.classic!.slice(0, 2).map(({ name }) => name)).toEqual(['Заряд дэндзин', 'LP Hadoken'])
    expect(localizeCharacters([translated], LOCALE.EN)).toEqual([translated])
  })
})
