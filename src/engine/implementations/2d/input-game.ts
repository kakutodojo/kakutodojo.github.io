import {
  createExtensionRegistry,
  createPlayerState,
  type DirectionalInputStrategy,
  type InputReaderMetadata,
  type InputReaderStrategy,
  type PlayerState,
} from '@/engine'
import type { SessionGame } from '@/engine/loading/session'
import { createEngineSystemRegistry } from '@/engine/loading/system'
import { createInputQualityAnalyzer, type InputQualityReport } from '@/engine/observers/input-quality'
import { adaptGameModeImplementation } from '@/engine/systems/game-modes/adapter'
import { createFreePracticeGameMode, FREE_PRACTICE_GAME_MODE_KIND } from '@/engine/systems/game-modes/free-practice'
import { createGameModeRegistry, createGameModesSystem, type GameModeRegistry } from '@/engine/systems/game-modes/system'
import { createInputExerciseGameMode, type InputExerciseGameMode } from '../game-modes/input-exercise'
import { INPUT_EXERCISE_GAME_MODE_KIND } from '../game-modes/input-exercise-goal'
import { resolveRaw2DDirection } from './directional-controls'
import { registerSignedDirectionalInput } from './directional-input/default'
import { DEFAULT_2D_DIRECTIONAL_INPUT, type Directional2DInputDefinition, type SignFacing } from './directions'
import { createSequenceInputReader, registerSequenceInputReader, type SequenceInputReader } from './sequence/composition'

type InputPlayer = PlayerState<SignFacing>

type InputGameOptions = {
  reader?: SequenceInputReader
  directionalLayout?: Directional2DInputDefinition
}

type InputGame = SessionGame<InputPlayer, Directional2DInputDefinition> & {
  gameModes: GameModeRegistry<InputPlayer>
  getExerciseState: InputExerciseGameMode<InputPlayer, InputQualityReport>['getState']
  closeExerciseAttempt: InputExerciseGameMode<InputPlayer, InputQualityReport>['closeAttempt']
}

export function createInputGame(
  { reader = createSequenceInputReader(), directionalLayout = DEFAULT_2D_DIRECTIONAL_INPUT }: InputGameOptions = {},
): InputGame {
  const { describeDirection } = reader.metadata
  const analyzer = createInputQualityAnalyzer<InputPlayer>({
    analyze: reader.analyze,
    describeDirection,
    describeControls: (held, facing) => describeDirection(resolveRaw2DDirection(held, directionalLayout, facing), facing),
  })
  const exercise = createInputExerciseGameMode<InputPlayer, InputQualityReport>({ reader: reader.metadata, analyzer })

  const directionalInput = createExtensionRegistry<DirectionalInputStrategy<InputPlayer, Directional2DInputDefinition>>('directional-input')
  registerSignedDirectionalInput(directionalInput)
  const inputReader = createExtensionRegistry<InputReaderStrategy<InputPlayer>, InputReaderMetadata<SignFacing>>('input-reader')
  registerSequenceInputReader(inputReader, reader)
  const gameModes = createGameModeRegistry<InputPlayer>()
  gameModes.register(FREE_PRACTICE_GAME_MODE_KIND, createFreePracticeGameMode())
  gameModes.register(INPUT_EXERCISE_GAME_MODE_KIND, adaptGameModeImplementation(exercise.implementation, INPUT_EXERCISE_GAME_MODE_KIND))
  const systems = createEngineSystemRegistry<InputPlayer>()
  systems.register(createGameModesSystem(gameModes))

  return {
    createPlayer: createPlayerState,
    directionalInput,
    directionalLayout,
    inputReader,
    systems,
    gameModes,
    getExerciseState: exercise.getState,
    closeExerciseAttempt: exercise.closeAttempt,
  }
}
