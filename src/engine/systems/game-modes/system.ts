import { createExtensionRegistry, isRecord, type ExtensionRegistry, type PlayerState } from '@/engine'
import type { EngineSystemDefinition } from '@/engine/loading/system'
import { GAME_MODES_SYSTEM_ID, withGameModeRuntime } from './dispatch'
import { FREE_PRACTICE_GAME_MODE_KIND } from './free-practice'
import type { GameModeDefinition, GameModeImplementation } from './types'

export type GameModeRegistry<TPlayer extends PlayerState<unknown> = PlayerState> =
  ExtensionRegistry<GameModeImplementation<GameModeDefinition, TPlayer>>

export function createGameModeRegistry<TPlayer extends PlayerState<unknown>>(): GameModeRegistry<TPlayer> {
  return createExtensionRegistry('game-mode')
}

function isGameModeDefinition(value: unknown): value is GameModeDefinition {
  return isRecord(value) && ['id', 'kind', 'name', 'description'].every((field) => typeof value[field] === 'string')
}

function readDefinitions(config: unknown, source: string): GameModeDefinition[] {
  if (!isRecord(config)) throw new Error(`Invalid ${source}: expected an object.`)
  const definitions: unknown = 'definitions' in config ? config.definitions : []
  if (!Array.isArray(definitions)) throw new Error(`Invalid ${source}: definitions must be an array.`)
  const ids = new Set<string>()
  return definitions.map((definition: unknown, index) => {
    if (!isGameModeDefinition(definition)) {
      throw new Error(`Invalid ${source}.definitions[${index}]: id, kind, name, and description are required.`)
    }
    if (ids.has(definition.id)) throw new Error(`Invalid ${source}.definitions[${index}]: duplicate id “${definition.id}”.`)
    ids.add(definition.id)
    return definition
  })
}

export function createGameModesSystem<TPlayer extends PlayerState<unknown>>(registry: GameModeRegistry<TPlayer>): EngineSystemDefinition<TPlayer> {
  return {
    id: GAME_MODES_SYSTEM_ID,
    validateConfig(config, source) {
      for (const { kind } of readDefinitions(config, source)) registry.validateSelection(kind, `${source}.definitions`)
    },
    resolve(config, { source }) {
      const kinds = new Set(readDefinitions(config, source).map(({ kind }) => kind))
      if (registry.has(FREE_PRACTICE_GAME_MODE_KIND)) kinds.add(FREE_PRACTICE_GAME_MODE_KIND)
      return { runtime: withGameModeRuntime(new Map([...kinds].map((kind) => [kind, registry.require(kind)]))) }
    },
  }
}

export function getConfiguredGameModes(systems: Readonly<Record<string, unknown>> | undefined): GameModeDefinition[] {
  const config = systems?.[GAME_MODES_SYSTEM_ID]
  return config === undefined ? [] : readDefinitions(config, `engine.systems.${GAME_MODES_SYSTEM_ID}`)
}
