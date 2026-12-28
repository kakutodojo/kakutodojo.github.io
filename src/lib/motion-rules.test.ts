import { describe, expect, it } from 'vitest'
import { DIRECTION_STEP } from '@/engine/implementations/2d/directions'
import { BUTTON_TRIGGER_KIND, SEQUENCE_COMMAND_KIND, type SequenceCommand } from '@/engine/implementations/2d/sequence/command'
import { SEQUENCE_CHECK } from '@/engine/implementations/2d/sequence/checks'
import { createSequenceHarness, parseFrames } from '@/engine/implementations/2d/sequence/test-harness'
import { moveInputToCommand, type MoveInputCommandOptions } from './move-input-to-command'

const TURN_DIRECTIONS = ['2 4 6 789', '1 3 7 9']
const TURN_FRAMES = 20
const DOUBLE_TURN_FRAMES = 23
const TAP_FRAMES = 8
const OVER_TAP_LIMIT_FRAMES = TAP_FRAMES + 1
const CHARGE_TO_BUTTON_FRAMES = 10
const CONFIG = { directionStepGapFrames: 11, lateButtonFrames: 9 }

const MOTIONS: MoveInputCommandOptions['motions'] = {
  6248: { lateButtonFrames: TURN_FRAMES, rotation: { maxFrames: TURN_FRAMES, directionSets: TURN_DIRECTIONS } },
  62486248: {
    lateButtonFrames: DOUBLE_TURN_FRAMES,
    rotation: { rotations: 2, lastTurnDirections: 3, maxFrames: DOUBLE_TURN_FRAMES, directionSets: TURN_DIRECTIONS },
  },
  66: { doubleTapFrames: TAP_FRAMES },
  '[4]6': { stepGapFrames: CHARGE_TO_BUTTON_FRAMES, chargeToButtonFrames: CHARGE_TO_BUTTON_FRAMES },
}

function read(input: string | SequenceCommand, frames: string, options: MoveInputCommandOptions = {}) {
  const command = typeof input === 'string' ? moveInputToCommand(input, { motions: MOTIONS, ...options }) : input
  const results = createSequenceHarness({ commands: [command], config: CONFIG }).run(parseFrames(frames))
  const completed = results.find(({ analysis }) => analysis.completed)?.analysis
  return { completed: completed !== undefined, missed: results.at(-1)!.analysis.missed }
}

function getEarlierTries(input: string, frames: string, historyLimit?: number) {
  const command = moveInputToCommand(input, { motions: MOTIONS })
  const { analysis } = createSequenceHarness({ commands: [command], config: CONFIG, historyLimit }).run(parseFrames(frames)).at(-1)!
  return { completed: analysis.completed, earlierTries: analysis.earlierTries?.map(({ missed }) => missed?.map(({ check }) => check)) }
}

function enter(input: string, digits: string) {
  return read(input, `${[...digits].join(' ')}+P`).completed
}

describe('turns in any order', () => {
  it('reads one turn from the directions of either set', () => {
    const valid = ['6248', '4268', '2468', '4628', '8642', '6247', '1397', '1937', '7264']
    const invalid = ['8621', '1398', '1486', '6148', '624', '63214']
    expect(valid.filter((digits) => !enter('6248P', digits))).toEqual([])
    expect(invalid.filter((digits) => enter('6248P', digits))).toEqual([])
  })

  it('lets the last of two turns leave out a direction', () => {
    const valid = ['62486248', '6248624', '4268426', '24682468', '9317931']
    const invalid = ['6248924', '624862', '6248']
    expect(valid.filter((digits) => !enter('62486248P', digits))).toEqual([])
    expect(invalid.filter((digits) => enter('62486248P', digits))).toEqual([])
  })

  it('counts the frames of a turn from the end of its first direction', () => {
    expect(read('6248P', `6*30 2 4*${TURN_FRAMES - 2} 8+P`).completed).toBe(true)
    const slow = read('6248P', `6*30 2 4*${TURN_FRAMES - 1} 8+P`)
    expect(slow.completed).toBe(false)
    expect(slow.missed).toEqual([expect.objectContaining({ check: SEQUENCE_CHECK.TURN_DURATION, actual: TURN_FRAMES + 1, allowed: TURN_FRAMES })])
  })
})

describe('turns in one direction', () => {
  const rotation = { rotation: { maxFrames: TURN_FRAMES } }

  it('limits the whole turn instead of each step', () => {
    expect(read('632147896P', '6 3 2*15 1 4 7 8+P', rotation).completed).toBe(true)
    expect(read('632147896P', '6 3 2*25 1 4 7 8+P', rotation).completed).toBe(false)
  })
})

describe('double taps', () => {
  it('limits the first tap and the neutral after it', () => {
    expect(read('66', `6*${TAP_FRAMES} 5*${TAP_FRAMES} 6`).completed).toBe(true)
    expect(read('66', `6*${OVER_TAP_LIMIT_FRAMES} 5 6`)).toMatchObject({
      completed: false, missed: [{ check: SEQUENCE_CHECK.DOUBLE_TAP_HOLD, actual: OVER_TAP_LIMIT_FRAMES, allowed: TAP_FRAMES, inputs: { direction: DIRECTION_STEP.FORWARD } }],
    })
    expect(read('66', `6 5*${OVER_TAP_LIMIT_FRAMES} 6`)).toMatchObject({
      completed: false, missed: [{ check: SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL, actual: OVER_TAP_LIMIT_FRAMES, allowed: TAP_FRAMES, inputs: { direction: DIRECTION_STEP.FORWARD } }],
    })
  })

  it('applies to a double tap that needs a button', () => {
    const motions = { 22: { stepGapFrames: TAP_FRAMES * 2, doubleTapFrames: TAP_FRAMES } }
    expect(read('22P', `2 5*${TAP_FRAMES} 2+P`, { motions }).completed).toBe(true)
    expect(read('22P', `2*${OVER_TAP_LIMIT_FRAMES} 5 2+P`, { motions })).toMatchObject({
      completed: false, missed: [{ check: SEQUENCE_CHECK.DOUBLE_TAP_HOLD, actual: OVER_TAP_LIMIT_FRAMES, allowed: TAP_FRAMES, inputs: { direction: DIRECTION_STEP.DOWN } }],
    })
    expect(read('22P', `2 5*${OVER_TAP_LIMIT_FRAMES} 2+P`, { motions })).toMatchObject({
      completed: false, missed: [{ check: SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL, actual: OVER_TAP_LIMIT_FRAMES, allowed: TAP_FRAMES, inputs: { direction: DIRECTION_STEP.DOWN } }],
    })
    expect(read('22P', '2 3 5 2+P', { motions }).completed).toBe(false)
  })

  it('allows only neutral before and between the taps', () => {
    for (const frames of ['3 6 5 6', '6 3 5 6', '6 5 3 6']) {
      expect(read('66', frames), frames).toMatchObject({ completed: false, missed: [{ check: SEQUENCE_CHECK.DOUBLE_TAP_DIRECTION }] })
    }
  })
})

describe('earlier tries', () => {
  it('counts a double tap whose second tap opened the one that worked', () => {
    expect(getEarlierTries('66', `6 5*${OVER_TAP_LIMIT_FRAMES} 6 5 6`)).toEqual({ completed: true, earlierTries: [[SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL]] })
    expect(getEarlierTries('66', '6 5*40 6 5 6'), 'a tap that late is movement').toEqual({ completed: true, earlierTries: undefined })
    expect(getEarlierTries('66', `6*${OVER_TAP_LIMIT_FRAMES} 5 6 5 6`), 'a held direction is movement').toEqual({ completed: true, earlierTries: undefined })
  })

  it('finds a try from long before the one that worked, as far as the history goes', () => {
    const frames = '2 6+P 5-P 5*400 2 3 6+P'
    const fullHistoryLimit = 1000
    const shortHistoryLimit = 120
    expect(getEarlierTries('236P', frames, fullHistoryLimit)).toEqual({ completed: true, earlierTries: [[SEQUENCE_CHECK.MISSING_DIRECTION]] })
    expect(getEarlierTries('236P', frames, shortHistoryLimit)).toEqual({ completed: true, earlierTries: undefined })
  })

  it('counts a try that missed a cardinal direction', () => {
    expect(getEarlierTries('623P', '6 3 5*20 6 2 3+P')).toEqual({ completed: true, earlierTries: [[SEQUENCE_CHECK.MISSING_DIRECTION]] })
  })
})

describe('charges', () => {
  it('limits the time from the end of a charge to the button', () => {
    expect(read('[4]6P', `4*40 6*${CHARGE_TO_BUTTON_FRAMES - 1} 6+P`, { chargeDurations: 40 }).completed).toBe(true)
    expect(read('[4]6P', `4*40 5*5 6*${CHARGE_TO_BUTTON_FRAMES - 5} 6+P`, { chargeDurations: 40 })).toMatchObject({
      completed: false,
      missed: [{ check: SEQUENCE_CHECK.CHARGE_TO_BUTTON, actual: CHARGE_TO_BUTTON_FRAMES + 1, allowed: CHARGE_TO_BUTTON_FRAMES }],
    })
  })
})

describe('direct forms', () => {
  const motions = { 236: { forms: [{ steps: '4 2 3 6', direct: true }] } }

  it('allows only neutral between the directions', () => {
    expect(read('236P', '4 2 3 6+P', { motions }).completed).toBe(true)
    expect(read('236P', '4 5 2 3 6+P', { motions }).completed).toBe(true)
    expect(read('236P', '4 1 2 3 6+P', { motions }).completed).toBe(false)
  })
})

describe('missing directions and optional forms', () => {
  const motions = { 236: { forms: [{ steps: '2 3 6' }, { steps: '2 6' }] } }

  it('accepts a form without the diagonal cleanly, and names the missing direction when required', () => {
    expect(read('236P', '2 6+P', { motions }).completed).toBe(true)
    expect(read('236P', '2 6+P', { motions, exact: true })).toMatchObject({
      completed: false,
      missed: [{ check: SEQUENCE_CHECK.MISSING_DIRECTION, inputs: { direction: DIRECTION_STEP.DOWN_FORWARD } }],
    })
  })

  it('names a missing cardinal direction even when the gap is slow', () => {
    expect(read('623P', '6 3+P')).toMatchObject({
      completed: false,
      missed: [{ check: SEQUENCE_CHECK.MISSING_DIRECTION, inputs: { direction: DIRECTION_STEP.DOWN } }],
    })
    expect(read('623P', '6 5*12 3+P')).toMatchObject({
      completed: false,
      missed: [{ check: SEQUENCE_CHECK.MISSING_DIRECTION, inputs: { direction: DIRECTION_STEP.DOWN } }],
    })
  })
})

describe('a button that counts on press or release', () => {
  const command: SequenceCommand = {
    id: 'either',
    kind: SEQUENCE_COMMAND_KIND,
    stages: [{ buttons: [{ groups: [['P']], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS_OR_RELEASE } }] }],
  }

  it('completes on either edge', () => {
    const reader = createSequenceHarness({ commands: [command] })
    reader.run(parseFrames('5 5+P 5*3 5-P'))
    expect(reader.recognized().map(({ tick }) => tick)).toEqual([2, 6])
  })
})
