import { parse } from 'yaml'
import { getSequenceReaderPreset, SEQUENCE_READER_PRESET } from '@/engine/implementations/2d/sequence/composition'
import { hasInputPractice } from '@/features/training/game-data'
import type { Character, Game, PracticeGame } from '@/features/training/types'
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/locale'
import { addCharacterTexts, addGameTexts } from '@/lib/game-translation.js'

const FILES = import.meta.glob<string>('../data/games/**/*.yaml', { eager: true, import: 'default', query: '?raw' })
const GAMES_PATH = '../data/games/'
const GAME_PATH_PATTERN = /^\.\.\/data\/games\/([^/]+)\/game\.yaml$/

const GAME_SOURCE_FILE = 'game.yaml'

export const SF6_GAME_ID = 'sf6'

const {
  simultaneousButtonWindow,
  earlyButtonFrames,
  lateButtonFrames,
  directionStepGapFrames,
  skippedDiagonals,
} = getSequenceReaderPreset(SEQUENCE_READER_PRESET.STANDARD)

export const TEST_INPUT_READER: PracticeGame['inputReader'] = {
  simultaneousButtonWindow,
  earlyButtonFrames,
  lateButtonFrames,
  directionStepGapFrames,
  skippedDiagonals,
}

type GameTranslation = NonNullable<NonNullable<Game['translations']>[Locale]>
type MoveTranslation = Pick<NonNullable<NonNullable<Character['translations']>[Locale]>, 'moves'>

function readTexts<Text extends object>(gameId: string, file: string): Partial<Record<Locale, Text>> {
  return Object.fromEntries(LOCALES.flatMap((locale) => {
    const source = FILES[`${GAMES_PATH}${gameId}/translations/${locale}/${file}`]
    return source === undefined ? [] : [[locale, parse(source) as Text]]
  }))
}

export const GAME_SOURCES = Object.entries(FILES).filter(([path]) => !path.includes('/translations/')).map(([path, source]) => [path.slice(GAMES_PATH.length), parse(source) as unknown] as const)

export const GAMES = Object.entries(FILES).flatMap(([path, source]) => {
  const gameId = GAME_PATH_PATTERN.exec(path)?.[1]
  return gameId === undefined ? [] : [addGameTexts(parse(source) as Game, readTexts<GameTranslation>(gameId, GAME_SOURCE_FILE))]
})

export function getGame(id: string): Game {
  const game = GAMES.find((item) => item.id === id)
  if (!game) throw new Error(`Missing game: ${id}`)
  return game
}

export function getPracticeGame(id: string): PracticeGame {
  const game = getGame(id)
  if (!hasInputPractice(game)) throw new Error(`Game without input practice: ${id}`)
  return game
}

export function getCharacters({ id: gameId, characters }: Game): Character[] {
  return characters.map((characterId) => {
    const file = `characters/${characterId}.yaml`
    return addCharacterTexts(
      parse(FILES[`${GAMES_PATH}${gameId}/${file}`]!) as Character,
      readTexts<GameTranslation>(gameId, GAME_SOURCE_FILE),
      readTexts<MoveTranslation>(gameId, file),
    )
  })
}

export function getDefaultTexts(gameId: string): GameTranslation {
  return readTexts<GameTranslation>(gameId, GAME_SOURCE_FILE)[DEFAULT_LOCALE]!
}
