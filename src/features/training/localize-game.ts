import type { Locale } from '@/i18n/locale'
import { translateCharacter, translateGame } from '@/lib/game-translation.js'
import type { Character, Game } from './types'

export function localizeGame(game: Game, locale: Locale): Game {
  return translateGame(game, game.translations?.[locale])
}

export function localizeCharacters(characters: Character[], locale: Locale): Character[] {
  return characters.map((character) => translateCharacter(character, character.translations?.[locale]))
}
