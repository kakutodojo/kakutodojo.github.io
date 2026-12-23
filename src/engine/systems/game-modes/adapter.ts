import type { PlayerState } from '@/engine'
import type { GameModeDefinition, GameModeImplementation } from './types'

function hasKind<TDefinition extends GameModeDefinition>(gameMode: GameModeDefinition, kind: TDefinition['kind']): gameMode is TDefinition {
  return gameMode.kind === kind
}

export function adaptGameModeImplementation<TDefinition extends GameModeDefinition, TPlayer extends PlayerState<unknown> = PlayerState>(
  implementation: GameModeImplementation<TDefinition, TPlayer>,
  kind: TDefinition['kind'],
): GameModeImplementation<GameModeDefinition, TPlayer> {
  function narrow(gameMode: GameModeDefinition): TDefinition {
    if (!hasKind<TDefinition>(gameMode, kind)) {
      throw new Error(`Game mode implementation registered for “${kind}” received a “${gameMode.kind}” definition.`)
    }
    return gameMode
  }
  const { configureInput, setup, update, getCpuInput, evaluate } = implementation
  return {
    configureInput: configureInput && ((inputReader, gameMode) => configureInput(inputReader, narrow(gameMode))),
    setup: (context) => setup({ ...context, gameMode: narrow(context.gameMode) }),
    update: update && ((state, events, gameMode) => update(state, events, narrow(gameMode))),
    getCpuInput: getCpuInput && ((state, playerId, input, gameMode) => getCpuInput(state, playerId, input, narrow(gameMode))),
    evaluate: (state, progress, events, gameMode, context) => evaluate(state, progress, events, narrow(gameMode), context),
  }
}
