import { useMemo } from 'react'
import { useLocale } from '@/i18n/use-locale'
import { localizeCharacters, localizeGame } from './localize-game'
import type { Character, Game } from './types'

export function useLocalizedGame(game: Game | undefined): Game | undefined {
  const locale = useLocale()
  return useMemo(() => game && localizeGame(game, locale), [game, locale])
}

export function useLocalizedCharacters(characters: Character[]): Character[] {
  const locale = useLocale()
  return useMemo(() => localizeCharacters(characters, locale), [characters, locale])
}
