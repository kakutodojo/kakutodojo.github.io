import { toGameId, toSchemeId, type Character, type EddienputConfiguration, type Game, type InputScheme, type PracticeGame } from './types'
import { GAME_STATE } from './constants'
import { validateCharacterData, validateGameListData } from '@/lib/game-data-validation.js'

const DATA_BASE_URL = `${import.meta.env.BASE_URL}data/${__GAME_DATA_VERSION__}/games/`
let gamesPromise: Promise<Game[]> | undefined
const characterPromises = new Map<string, Promise<Character[]>>()

type LoadedInputScheme = Omit<InputScheme, 'id'> & { id: string }
type LoadedGame = Omit<Game, 'id' | 'inputSchemes' | 'configs'> & {
  id: string
  inputSchemes?: LoadedInputScheme[]
  configs?: Record<string, EddienputConfiguration>
}

async function fetchJson<Value>(path: string, validate: (value: unknown, source: string) => unknown) {
  const response = await fetch(`${DATA_BASE_URL}${path}`)
  if (!response.ok) throw new Error(`Unable to load ${path}.`)
  const data = await response.json()
  return validate(data, path) as Value
}

export function loadGames() {
  gamesPromise ??= fetchJson<LoadedGame[]>('index.json', validateGameListData).then((games) => games
    .map((game): Game => ({
      ...game,
      id: toGameId(game.id),
      inputSchemes: game.inputSchemes?.map((scheme) => ({ ...scheme, id: toSchemeId(scheme.id) })),
      configs: game.configs && Object.fromEntries(Object.entries(game.configs).map(([schemeId, config]) => [toSchemeId(schemeId), config])),
    }))
    .filter((game) => game.state !== GAME_STATE.hidden)
    .sort((first, second) => (first.order ?? Number.MAX_SAFE_INTEGER) - (second.order ?? Number.MAX_SAFE_INTEGER)))
  return gamesPromise
}

export async function loadGame(gameId: string) {
  return (await loadGames()).find((game) => game.id === gameId)
}

export function loadCharacters(game: Game) {
  const key = game.id
  let characters = characterPromises.get(key)
  if (!characters) {
    characters = Promise.all(game.characters.map((characterId) => fetchJson<Character>(`${game.id}/characters/${characterId}.json`, validateCharacterData)))
    characterPromises.set(key, characters)
  }
  return characters
}

export function isGameEnabled(game: Game) {
  return game.state === undefined || game.state === GAME_STATE.enabled
}

export function hasInputPractice(game: Game): game is PracticeGame {
  return isGameEnabled(game) && game.inputReader !== undefined
}
