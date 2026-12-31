import { describe, expect, it } from 'vitest'
import { BUTTON_TRIGGER_KIND, DIRECTION_PATTERN_KIND, SEQUENCE_COMMAND_KIND } from './command'
import { SEQUENCE_INPUT_READER_ID, sequenceInputReader } from './composition'
import { createPlayerState } from '@/engine'
import { DIRECTION_STEP, type SignFacing } from '../directions'

const PRESS = { kind: BUTTON_TRIGGER_KIND.PRESS }
const DOWN = { accepts: [DIRECTION_STEP.DOWN] }

function compile(command: object) {
  const definition = { id: 'reader', kind: SEQUENCE_INPUT_READER_ID, commands: [{ id: 'move', kind: SEQUENCE_COMMAND_KIND, ...command }] }
  const input = { direction: {}, held: [], pressed: [], released: [] }
  return () => sequenceInputReader(definition, createPlayerState<SignFacing>('p1', 1), input, { tick: 1 })
}

const withButtons = (buttons: unknown) => compile({ stages: [{ buttons }] })
const withDirections = (directions: unknown) => compile({ stages: [{ directions }] })
const withSteps = (steps: unknown, options = {}) => withDirections({ kind: DIRECTION_PATTERN_KIND.SEQUENCE, steps, ...options })
const withRotation = (options: object) => withDirections({ kind: DIRECTION_PATTERN_KIND.ROTATION, minDirections: 4, rotations: 1, ...options })

describe('invalid commands', () => {
  it.each<[problem: string, run: () => unknown, message: string]>([
    ['a stage without inputs', compile({ stages: [{}] }), 'stage 0 needs directions or buttons'],
    ['a priority that is not a whole number', compile({ stages: [{ buttons: [{ groups: [['P']], trigger: PRESS }], priority: 0.5 }] }), 'stage 0 has an invalid priority'],
    ['an empty button list', withButtons([]), 'invalid button list'],
    ['a button that is not an event', withButtons(['P']), 'invalid button groups'],
    ['no button groups', withButtons([{ groups: [], trigger: PRESS }]), 'invalid button groups'],
    ['an empty button group', withButtons([{ groups: [[]], trigger: PRESS }]), 'empty button group'],
    ['an empty button id', withButtons([{ groups: [['']], trigger: PRESS }]), 'invalid button id'],
    ['no trigger', withButtons([{ groups: [['P']] }]), 'invalid button trigger'],
    ['an unknown trigger', withButtons([{ groups: [['P']], trigger: { kind: 'mash' } }]), 'unknown button trigger “mash”'],
    ['a pattern without a kind', withDirections({}), 'invalid direction pattern'],
    ['an unknown pattern', withDirections({ kind: 'spin' }), 'unknown direction pattern kind “spin”'],
    ['an empty direction sequence', withSteps([]), 'empty direction sequence'],
    ['a step that is not a step', withSteps(['down']), 'invalid direction step'],
    ['a step without directions', withSteps([{ accepts: [] }]), 'no accepted directions'],
    ['an unknown region', withSteps([{ accepts: 'sideways' }]), 'unknown direction region “sideways”'],
    ['an unknown direction', withSteps([{ accepts: ['sideways'] }]), 'invalid accepted direction'],
    ['unknown directions to avoid', withSteps([{ ...DOWN, avoids: ['sideways'] }]), 'invalid directions to avoid'],
    ['a direct flag that is not a boolean', withSteps([DOWN], { direct: 'yes' }), 'direct'],
    ['unknown example directions', withRotation({ exampleSteps: ['sideways'] }), 'invalid rotation exampleSteps'],
    ['empty direction sets', withRotation({ directionSets: [] }), 'invalid rotation directionSets'],
    ['a direction set with an unknown direction', withRotation({ directionSets: [[['sideways']]] }), 'invalid rotation directionSets'],
    ['a grading of an unknown direction', withRotation({ gradings: [{ route: ['sideways'] }] }), 'invalid rotation gradings'],
    ['a grading without the length to reach', withRotation({ gradings: [{ route: [DIRECTION_STEP.DOWN], motion: {} }] }), 'invalid rotation gradings'],
    ['a turn that is not an object', withSteps([DOWN], { turn: true }), 'invalid turn'],
    ['a turn with an invalid grading', withSteps([DOWN], { turn: { gradings: [{ route: ['sideways'] }] } }), 'invalid rotation gradings'],
  ])('rejects %s', (_problem, run, message) => {
    expect(run).toThrow(message)
  })
})
