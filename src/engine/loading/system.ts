import { createExtensionRegistry, type PlayerState } from '@/engine'

type EngineSystemContext<TPlayer extends PlayerState<unknown> = PlayerState> = {
  players: readonly TPlayer[]
  source: string
}

export type EngineSystemDefinition<TPlayer extends PlayerState<unknown> = PlayerState> = {
  id: string
  validateConfig: (config: unknown, source: string) => void
  resolve: (config: unknown, context: EngineSystemContext<TPlayer>) => { runtime?: Record<string, unknown> }
}

type SystemConfigs = Readonly<Record<string, unknown>> | undefined

export type EngineSystemRegistry<TPlayer extends PlayerState<unknown> = PlayerState> = {
  register: (system: EngineSystemDefinition<TPlayer>) => void
  resolve: (configs: SystemConfigs, players: readonly TPlayer[]) => Record<string, unknown>
}

export function createEngineSystemRegistry<TPlayer extends PlayerState<unknown>>(): EngineSystemRegistry<TPlayer> {
  const definitions = createExtensionRegistry<EngineSystemDefinition<TPlayer>>('engine-system')
  return {
    register(system) {
      definitions.register(system.id, system)
    },
    resolve(configs, players) {
      const runtime: Record<string, unknown> = {}
      for (const [id, config] of Object.entries(configs ?? {})) {
        const source = `engine.systems.${id}`
        if (!definitions.has(id)) throw new Error(`Unknown engine system “${id}” in ${source}.`)
        const system = definitions.require(id)
        system.validateConfig(config, source)
        Object.assign(runtime, system.resolve(config, { players, source }).runtime)
      }
      return runtime
    },
  }
}
