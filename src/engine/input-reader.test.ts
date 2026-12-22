import { describe, expect, it } from 'vitest'
import {
  AXIS_NEUTRAL,
  AXIS_POSITIVE,
  createExtensionRegistry,
  createPlayerState,
  DEFAULT_EXTENSION_ID,
  type AxisDirection,
  type CommandDefinition,
  type CommandDescription,
  type DirectionDescription,
  type InputReadContext,
  type InputReaderDefinition,
  type InputReaderMetadata,
  type InputReaderStrategy,
  type InputReadResult,
  type MatchedInput,
  type PlayerInputFrame,
  type RecognizedCommand,
} from './index'

const AXIS_A = 'a'
const AXIS_B = 'b'
const PLAYER_ID = 'player'
const READER_ID = 'test'
const READER_CATEGORY = 'input-reader'

function frame(x: AxisDirection, y: AxisDirection, pressed: string[] = []): PlayerInputFrame {
  return {
    direction: { [AXIS_A]: x, [AXIS_B]: y },
    held: pressed,
    pressed,
    released: [],
  }
}

const matchedInput = {
  kind: 'direction',
  stage: 0,
  step: 'down-forward',
  tick: 3,
  durationFrames: 1,
} satisfies MatchedInput

describe('input reader registry', () => {
  it('dispatches to the registered reader implementation and returns its result', () => {
    const registry = createExtensionRegistry<InputReaderStrategy, InputReaderMetadata>(READER_CATEGORY)
    registry.register(
      DEFAULT_EXTENSION_ID,
      () => ({ recognized: [] }),
    )

    const implementation: InputReaderStrategy = registry.require(DEFAULT_EXTENSION_ID)
    const context: InputReadContext = { tick: 1 }
    const result: InputReadResult = implementation(
      { id: READER_ID, kind: DEFAULT_EXTENSION_ID, commands: [] },
      createPlayerState(PLAYER_ID, undefined),
      frame(AXIS_POSITIVE, AXIS_NEUTRAL),
      context,
    )

    expect(result).toEqual({ recognized: [] })
  })

  it('lets a reader report recognized commands and own command metadata', () => {
    const registry = createExtensionRegistry<InputReaderStrategy, InputReaderMetadata>(READER_CATEGORY)
    const kind = 'reader-test-metadata'
    const requiredHistoryFrames = 42
    const command: CommandDefinition = { id: 'qcf', kind: 'sequence' }
    const motion: DirectionDescription = {
      pattern: 'sequence',
      steps: [{ accepts: ['down'] }, { accepts: [matchedInput.step] }, { accepts: ['forward'] }],
    }
    const shortcut: DirectionDescription = { pattern: 'sequence', steps: [{ region: 'down', minHoldFrames: 1 }] }
    const commandDescription: CommandDescription = {
      stages: [{
        directions: { pattern: 'alternatives', alternatives: [motion, shortcut] },
        buttons: [{ groups: [['LP', 'MP', 'HP']], trigger: 'press' }],
      }],
    }
    const definition: InputReaderDefinition = { id: READER_ID, kind, commands: [command] }

    registry.register(
      kind,
      (_definition, _player, _input, { tick, recognized = [] }) => {
        const [previous] = recognized
        return {
          direction: matchedInput.step,
          recognized: [{
            commandId: command.id,
            tick,
            matched: [matchedInput],
            ...(previous ? { replaces: { commandId: previous.commandId, tick: previous.tick } } : {}),
          }],
        }
      },
      { describeCommand: () => commandDescription, getRequiredHistoryFrames: () => requiredHistoryFrames },
    )

    const plain: RecognizedCommand = { commandId: 'plain', tick: 4, matched: [] }
    const result = registry.require(kind)(
      definition,
      createPlayerState(PLAYER_ID, undefined),
      frame(AXIS_NEUTRAL, AXIS_NEUTRAL),
      { tick: 5, recognized: [plain] },
    )
    expect(result).toEqual({
      direction: matchedInput.step,
      recognized: [{ commandId: command.id, tick: 5, matched: [matchedInput], replaces: { commandId: 'plain', tick: 4 } }],
    })

    const metadata = registry.getMetadata(kind)
    expect(metadata?.describeCommand?.(definition.commands[0]!)).toEqual(commandDescription)
    expect(metadata?.getRequiredHistoryFrames?.(definition)).toBe(requiredHistoryFrames)
  })
})
