import { describe, expect, it } from 'vitest'
import { SEQUENCE_CHECK } from '@/engine/implementations/2d/sequence/checks'
import type { SequenceCommand } from '@/engine/implementations/2d/sequence/command'
import { SEQUENCE_READER_PRESET, type SequenceReaderConfig } from '@/engine/implementations/2d/sequence/presets'
import { sequenceInputReader } from '@/engine/implementations/2d/sequence/composition'
import { createSequenceHarness, parseFrames } from '@/engine/implementations/2d/sequence/test-harness'
import { moveInputToCommand, type MoveInputCommandOptions } from './move-input-to-command'

const NEGATIVE_EDGE = { negativeEdgeOnPress: true }

type Move = string | [notation: string, options: MoveInputCommandOptions & { priority?: number }]
type Expected = [commandId: string, tick: number, replacedId?: string]

function toCommand(move: Move): SequenceCommand {
  const [notation, { priority, ...options }] = typeof move === 'string' ? [move, {}] : move
  return { ...moveInputToCommand(notation, options), ...(priority === undefined ? {} : { priority }) }
}

function createReader(moves: readonly [Move, ...Move[]], config: Partial<SequenceReaderConfig> = {}) {
  const [first, ...others] = moves
  return createSequenceHarness({ commands: [toCommand(first), ...others.map((move) => toCommand(move))], config })
}

function recognize(moves: readonly [Move, ...Move[]], frames: string, config?: Partial<SequenceReaderConfig>): Expected[] {
  const reader = createReader(moves, config)
  reader.run(parseFrames(frames))
  return reader.recognized().map(({ commandId, tick, replaces }) => (
    replaces ? [commandId, tick, replaces.commandId] : [commandId, tick]
  ))
}

const DP: Move = ['623P', { priority: 1 }]

describe('what comes out', () => {
  it('gives the special in time and the plain button otherwise', () => {
    const config = { lateButtonFrames: 8 }
    expect(recognize(['236P', 'P'], '2 3 6 5*5 5+P', config)).toEqual([['236P', 9]])
    expect(recognize(['236P', 'P'], '2 3 6 5*10 5+P', config)).toEqual([['P', 14]])

    const reader = createReader(['236P', 'P'], config)
    const results = reader.run(parseFrames('2 3 6 5*10 5+P'))
    expect(results.map((result) => result.direction).slice(0, 4)).toEqual(['down', 'down-forward', 'forward', 'neutral'])
    expect(results.at(-1)?.analysis).toMatchObject({ completed: false, missed: [{ check: SEQUENCE_CHECK.BUTTON_WINDOW, actual: 11, allowed: 8 }] })
  })

  it('reports each move once, on the frame it completes', () => {
    expect(recognize(['236P', 'P'], '2 3 6+P 6*10 5-P 5*10')).toEqual([['236P', 3]])
    expect(recognize(['236', '66'], '2 3 6 5*3 6 5 6 6')).toEqual([['236', 3], ['66', 7]])
  })

  it('lets priority decide between moves that complete together', () => {
    expect(recognize(['236P', DP, 'P'], '6 2 3 6+P')).toEqual([['623P', 4]])
    expect(recognize([['236P', { priority: 2 }], DP, 'P'], '6 2 3 6+P')).toEqual([['236P', 4]])
    expect(recognize(['P', '6P', '236P'], '2 3 6+P')).toEqual([['236P', 3]])
  })

  it('gives the strongest of the buttons pressed on one frame', () => {
    const config = { buttonPriority: [['HK'], ['HP'], ['MK'], ['MP'], ['LK'], ['LP']] }
    const buttons: [Move, ...Move[]] = ['LP', 'MP', 'HP', 'LK', 'MK', 'HK']
    expect(recognize(buttons, '5+LK+MK', config)).toEqual([['MK', 1]])
    expect(recognize(buttons, '5+LP+HK+MP', config)).toEqual([['HK', 1]])
    expect(recognize([...buttons, 'LK+MK'], '5+LK+MK+HK', config)).toEqual([['LK+MK', 1]])
    expect(recognize([...buttons, '236LP', '236HP'], '2 3 6+LP+HP', config)).toEqual([['236HP', 3]])
    expect(recognize(buttons, '5+HP+HK', config)).toEqual([['HK', 1]])
    expect(recognize(buttons, '5+MP+LK', config)).toEqual([['MP', 1]])
    expect(recognize([...buttons, '236LP'], '2 3 6+LP+HK', config)).toEqual([['236LP', 3]])
    expect(recognize([...buttons, '236LP', '236HK'], '2 3 6+LP+HK', config)).toEqual([['236HK', 3]])
    expect(recognize([...buttons, '236HP', '236HK'], '2 3 6+HP+HK', config)).toEqual([['236HK', 3]])
    expect(recognize(buttons, '5+LK+MK')).toEqual([['LK', 1]])
  })

  it('gives a generic button to the strongest one pressed', () => {
    const buttonAliases = { K: ['LK', 'MK', 'HK'] }
    const config = { buttonPriority: [['HK'], ['MK'], ['LK']] }
    const getButtons = (move: string, frames: string) => {
      const reader = createReader([[move, { buttonAliases }], 'LK', 'MK', 'HK'], config)
      reader.run(parseFrames(frames))
      return reader.recognized().map(({ commandId, matched }) => [commandId, matched.flatMap((entry) => entry.kind === 'button' ? entry.button : [])])
    }
    expect(getButtons('K', '5+LK+HK')).toEqual([['K', ['HK']]])
    expect(getButtons('236K', '2 3 6+LK+MK')).toEqual([['236K', ['MK']]])
    expect(getButtons('KK', '5+LK+MK+HK')).toEqual([['KK', ['MK', 'HK']]])
  })

  it('drops a motion that got too old without affecting the others', () => {
    expect(recognize(['236P', DP, 'P'], '6 5*10 2 3 6+P')).toEqual([['236P', 14]])
    expect(recognize(['236P', DP, 'P'], '6*30 2 3 6+P')).toEqual([['623P', 33]])
  })

  it('never waits for a longer command', () => {
    expect(recognize(['P', 'K', 'P > P'], '5+P 5-P 5+K')).toEqual([['P', 1], ['K', 3]])
    expect(recognize(['P', ['P > K', { stageGaps: { max: 2 } }], ['P > P', { stageGaps: { max: 10 } }]], '5+P 5-P 5*5 5+P')).toEqual([['P', 1], ['P > P', 8]])
  })

  it('gives the same result for the same history and context', () => {
    const [first, second] = [0, 1].map(() => createReader(['236P', DP, 'P']).run(parseFrames('6 2 3 6+P 5-P 5+P')).map((result) => result.recognized))
    expect(first).toEqual(second)
  })
})

describe('replacing a move', () => {
  it('turns a button into a chord', () => {
    expect(recognize(['LP', 'LK', 'LP+LK'], '5+LP 5+LK')).toEqual([['LP', 1], ['LP+LK', 2, 'LP']])
    expect(recognize(['LP', 'LK', 'LP+LK'], '5+LP+LK')).toEqual([['LP+LK', 1]])
    expect(recognize(['LP', 'LK', 'LP+LK'], '5+LP 5*5 5+LK')).toEqual([['LP', 1], ['LK', 7]])
  })

  it('does not take back two moves for one chord', () => {
    const buttons: [Move, ...Move[]] = ['A', 'B', 'C', 'D']
    const frames = '5+A 5+B 5+C'
    expect(recognize([...buttons, 'A+B+C'], frames)).toEqual([['A', 1], ['B', 2], ['C', 3]])
    expect(recognize([...buttons, 'A+B+C'], '5+A 5+B+D 5+C')).toEqual([['A', 1], ['B', 2], ['C', 3]])
    expect(recognize([...buttons, 'B+D', 'A+B+C'], '5+A 5+B+D 5+C')).toEqual([['A', 1], ['B+D', 2], ['C', 3]])
    expect(recognize([...buttons, 'A+B+C'], '5+A 5+B+C')).toEqual([['A', 1], ['A+B+C', 2, 'A']])
    expect(recognize([...buttons, 'A+B', 'A+B+C'], frames)).toEqual([['A', 1], ['A+B', 2, 'A'], ['A+B+C', 3, 'A+B']])
  })

  it('replaces the last move of a chain like the same move on its own', () => {
    expect(recognize(['LP > LP', 'LP', 'LK', 'LP+LK'], '5+LP 5-LP 5+LP 5+LK')).toEqual([['LP', 1], ['LP > LP', 3], ['LP+LK', 4, 'LP > LP']])
  })

  it('does not read one held direction as a motion', () => {
    const moves: [Move, ...Move[]] = [['623P', { alternatives: ['636'] }], '6P']
    expect(recognize(moves, '6 6+P')).toEqual([['6P', 2]])
    expect(recognize(moves, '6 5 6+P')).toEqual([['623P', 3]])
  })

  it('turns an early button into the special it completes', () => {
    expect(recognize(['236P', 'P'], '2 3+P 6')).toEqual([['P', 2], ['236P', 3, 'P']])
    expect(recognize(['236P', 'P'], '2 3+P 6', { preset: SEQUENCE_READER_PRESET.STRICT })).toEqual([['P', 2]])
    expect(recognize(['2P', 'P'], '5+P 2')).toEqual([['P', 1]])
  })

  it('only replaces a move with a better one', () => {
    expect(recognize([DP, ['236236P', { priority: 2 }], '236P', 'P'], '2 3 6 2 3+P 6')).toEqual([['623P', 5], ['236236P', 6, '623P']])
    expect(recognize(['236P', DP, 'P'], '6 2 3+P 6')).toEqual([['623P', 3]])
  })

  it('turns a special into its two-button version', () => {
    expect(recognize(['236LP', '236LP+HP', 'LP', 'HP'], '2 3 6+LP 6+HP')).toEqual([['236LP', 3], ['236LP+HP', 4, '236LP']])
  })
})

describe('used inputs', () => {
  it('does not use one motion for two moves', () => {
    expect(recognize(['236P', 'P'], '2 3 6+P 6-P 6+P')).toEqual([['236P', 3], ['P', 5]])
    expect(recognize(['236P', DP, 'P'], '6 2 3+P 6-P 6+P')).toEqual([['623P', 3], ['P', 5]])
    expect(recognize(['236P', 'P'], '2 3 6+P 6-P 2 3 6+P')).toEqual([['236P', 3], ['236P', 7]])
  })

  it('keeps a press used when its move is replaced', () => {
    expect(recognize(['P', 'K', 'P+K', '236P', '41K'], '2 3+P 3+K 6 4 1', { preset: SEQUENCE_READER_PRESET.LENIENT }))
      .toEqual([['P', 2], ['P+K', 3, 'P'], ['236P', 4, 'P+K']])
  })

  it('lets a held direction open the next motion', () => {
    expect(recognize(['236P', DP, 'P'], '2 3 6+P 6-P 6*10 2 3+P')).toEqual([['236P', 3], ['623P', 16]])
  })

  it('keeps a motion through a normal', () => {
    expect(recognize(['2LP', 'LP', '236HP', 'HP'], '2+LP 3 6+HP')).toEqual([['2LP', 1], ['236HP', 3]])
  })

  it('reports a hold and a release after their own press', () => {
    expect(recognize([['[P]', { holdDurations: 5 }], 'P'], '5+P 5*6 5-P')).toEqual([['P', 1], ['[P]', 8]])
    expect(recognize([']P[', 'P'], '5+P 5*3 5-P')).toEqual([['P', 1], [']P[', 5]])
    expect(recognize([['236[P]', { holdDurations: 5 }], '236P', 'P'], '2 3 6+P 6*6 6-P')).toEqual([['236P', 3], ['236[P]', 10]])
  })
})

describe('chains', () => {
  it('reports every move of a chain and then the chain', () => {
    expect(recognize(['LP > LP > 6LK', 'LP', '6LK', 'LK'], '5+LP 5-LP 5+LP 6-LP 6+LK')).toEqual([['LP', 1], ['LP', 3], ['LP > LP > 6LK', 5]])
    expect(recognize(['236K', '236K > 6K', '6K', 'K'], '2 3 6+K 6-K 6+K')).toEqual([['236K', 3], ['236K > 6K', 5]])
  })

  it('does not continue a finished or interrupted chain', () => {
    expect(recognize(['P > P', 'P'], '5+P 5-P 5+P 5-P 5+P')).toEqual([['P', 1], ['P > P', 3], ['P', 5]])
    expect(recognize(['236K > K', '236K', 'K', 'P'], '2 3 6+K 5-K 5+P 5-P 5+K')).toEqual([['236K', 3], ['P', 5], ['K', 7]])
  })

  it('gives nothing until the follow-up window opens', () => {
    const moves: [Move, ...Move[]] = [['236K > K', { stageGaps: { min: 6, max: 12 } }], '236K', 'K', 'P']
    expect(recognize(moves, '2 3 6+K 5-K 5+K 5-K 5+K 5-K 5+K')).toEqual([['236K', 3], ['236K > K', 9]])
    expect(recognize(moves, '2 3 6+K 5-K 5+P 5-P 5*2 5+K')).toEqual([['236K', 3], ['236K > K', 9]])
    expect(recognize(moves, '2 3 6+K 5-K 5*12 5+K')).toEqual([['236K', 3], ['K', 17]])
  })

  it('opens each follow-up in its own window and frees the character after the last one', () => {
    const moves: [Move, ...Move[]] = [['LP > MP', { stageGaps: { min: 4 } }], ['LP > HP', { stageGaps: { min: 8 } }], 'LP', 'MP', 'HP', 'LK']
    expect(recognize(moves, '5+LP 5-LP 5*2 5+MP')).toEqual([['LP', 1], ['LP > MP', 5]])
    expect(recognize(moves, '5+LP 5-LP 5*2 5+HP')).toEqual([['LP', 1]])
    expect(recognize(moves, '5+LP 5-LP 5*2 5+HP 5-HP 5*2 5+HP')).toEqual([['LP', 1], ['LP > HP', 9]])
    expect(recognize(moves, '5+LP 5-LP 5*2 5+LK')).toEqual([['LP', 1]])
    expect(recognize(moves, '5+LP 5-LP 5*6 5+LK')).toEqual([['LP', 1], ['LK', 9]])
  })

  it('treats a move without a follow-up window as over on the next frame', () => {
    expect(recognize(['LP', 'LK'], '5+LP 5+LK')).toEqual([['LP', 1], ['LK', 2]])
    expect(recognize(['LP > MP', 'LP', 'MP', 'LK'], '5+LP 5+LK')).toEqual([['LP', 1], ['LK', 2]])
  })

  it('keeps a follow-up without a window open while another one is waiting', () => {
    const moves: [Move, ...Move[]] = ['LP > MP', ['LP > HP', { stageGaps: { min: 8 } }], 'LP', 'MP', 'HP', 'LK']
    expect(recognize(moves, '5+LP 5+MP')).toEqual([['LP', 1], ['LP > MP', 2]])
    expect(recognize(moves, '5+LP 5+LK')).toEqual([['LP', 1]])
  })

  it('does not build a chain on a press the game ignored', () => {
    const moves: [Move, ...Move[]] = [['236K > K', { stageGaps: { min: 6, max: 12 } }], '236K', 'K', 'P', 'P > K']
    expect(recognize(moves, '2 3 6+K 5-K 5+P 5-P 5*12 5+K')).toEqual([['236K', 3], ['K', 19]])
  })

  it('lets priority decide before a chain, unless the chain ends with that move', () => {
    expect(recognize(['P > P', 'P', DP], '5+P 5-P 6 2 3+P')).toEqual([['P', 1], ['623P', 5]])
    expect(recognize(['P > P', 'P', '623P'], '5+P 5-P 6 2 3+P')).toEqual([['P', 1], ['P > P', 5]])
    expect(recognize([['P > P', { priority: 1 }], 'P', DP], '5+P 5-P 6 2 3+P')).toEqual([['P', 1], ['P > P', 5]])
    expect(recognize(['P > 623P', 'P > P', 'P', DP], '5+P 5-P 6 2 3+P')).toEqual([['P', 1], ['P > 623P', 5]])
    expect(recognize(['P > 236P', '236P', 'P', DP], '5+P 5-P 6 2 3 6+P')).toEqual([['P', 1], ['623P', 6]])
  })

  it('continues only from the move the chain starts with', () => {
    const moves: [Move, ...Move[]] = ['LP > MP', 'LP', 'MP', '236LP', 'LK', 'LP+LK']
    expect(recognize(moves, '2 3 6+LP 5-LP 5+MP')).toEqual([['236LP', 3], ['MP', 5]])
    expect(recognize(moves, '5+LP+LK 5-LP-LK 5+MP')).toEqual([['LP+LK', 1], ['MP', 3]])
    expect(recognize([['LP > MP', { stageGaps: { min: 20 } }], 'LP', '236LP', 'HP'], '2 3 6+LP 5-LP 5+HP')).toEqual([['236LP', 3], ['HP', 5]])
    expect(recognize(['236P > P', DP, '236P', 'P'], '6 2 3 6+P 5-P 5+P')).toEqual([['623P', 4], ['P', 6]])
    expect(recognize(['P > 6P > 6P > K', 'P', '6P', 'K'], '5+P 5-P 6+P 5-P 6+P 5-P 5+K')).toEqual([['P', 1], ['6P', 3], ['6P', 5], ['P > 6P > 6P > K', 7]])
    expect(recognize(['LP > 6LK > HP', 'LP', '6LK', 'HP'], '6+LP 6-LP 6+LK 6-LK 6+HP')).toEqual([['LP', 1], ['6LK', 3], ['LP > 6LK > HP', 5]])
  })

  it('starts a chain although only the release or hold of its button is a move', () => {
    const chain = '[P] > 236K > ]P['
    for (const move of [']P[', ['[P]', { holdDurations: 60 }]] satisfies Move[]) {
      expect(recognize([move, chain], '5+P 5*3 2 3 6+K 5-K 5*3 5-P')).toEqual([[chain, 12]])
    }
  })

  it('waits for the follow-up of a move that came out on a release', () => {
    const moves: [Move, ...Move[]] = [['236P > P', { stageGaps: { min: 6 } }], '236P', 'P']
    expect(recognize(moves, '5+P 2 3 6-P 5+P 5-P 5*4 5+P', NEGATIVE_EDGE)).toEqual([['P', 1], ['236P', 4], ['236P > P', 11]])
    expect(recognize(['[A] > ]A[+B', 'A', ']A[', 'B'], '5+A 5*3 5-A 5+B')).toEqual([['A', 1], [']A[', 5], ['[A] > ]A[+B', 6]])
  })

  it('continues from the latest special, even if it came out on a release', () => {
    expect(recognize(['236P > P', '236P', 'P'], '2 3 6+P 5-P 5+P 2 3 6-P 5*10 5+P', NEGATIVE_EDGE))
      .toEqual([['236P', 3], ['236P > P', 5], ['236P', 8], ['236P > P', 19]])
  })

  it('does not let a listed direction interrupt a chain that uses it', () => {
    expect(recognize(['LP > 6LK', 'LP', '6', 'LK'], '5+LP 6-LP 6+LK')).toEqual([['LP', 1], ['6', 2], ['LP > 6LK', 3]])
    expect(recognize(['LP > 6LK', 'LP', '4', 'LK'], '5+LP 4-LP 6+LK')).toEqual([['LP', 1], ['4', 2], ['LK', 3]])
  })

  it('gives the held version of a move while its follow-up is still closed', () => {
    const moves: [Move, ...Move[]] = [['236P > P', { stageGaps: { min: 20 } }], '236P', ['236[P]', { holdDurations: 5 }], 'P']
    expect(recognize(moves, '2 3 6+P 6*6 6-P 5*15 5+P')).toEqual([['236P', 3], ['236[P]', 10], ['236P > P', 26]])
  })

  it('gives the held version only to the move that used the press', () => {
    const held: Move = ['236[P]', { holdDurations: 5 }]
    expect(recognize([held, DP, '236P', 'P'], '6 2 3 6+P 6*6 6-P')).toEqual([['623P', 4]])
    expect(recognize([held, DP, '236P', 'P'], '2 3 6+P 6*6 6-P')).toEqual([['236P', 3], ['236[P]', 10]])
    expect(recognize([['[LP]', { holdDurations: 5 }], 'LP', 'LK', 'LP+LK'], '5+LP 5+LK 5*6 5-LP-LK')).toEqual([['LP', 1], ['LP+LK', 2, 'LP']])
    expect(recognize(['A > B', 'A', 'B', ['[B]', { holdDurations: 5 }]], '5+A 5-A 5+B 5*6 5-B')).toEqual([['A', 1], ['A > B', 3], ['[B]', 10]])
  })

  it('needs two new taps for another dash', () => {
    expect(recognize(['66'], '6 5 6*2 5 6')).toEqual([['66', 3]])
    expect(recognize(['66'], '6 5 6*2 5 6 5 6')).toEqual([['66', 3], ['66', 8]])
    expect(recognize(['66', DP], '6 5 6*3 2 3+P')).toEqual([['66', 3], ['623P', 7]])
  })

  it('reads chains without a list of recognized moves', () => {
    const { definition, player, run } = createReader(['P > P', 'P'])
    run(parseFrames('5+P 5-P 5+P'))
    expect(sequenceInputReader(definition, player, player.lastInput, { tick: 3, minSampleTick: 1 }).recognized).toMatchObject([{ commandId: 'P > P' }])
  })

  it('uses a release for a move only once', () => {
    expect(recognize([']A[+B', 'B'], '5+A 5-A+B 5-B 5+B')).toEqual([[']A[+B', 2], ['B', 4]])
    expect(recognize([']A[+B', 'B'], '5+A 5+B 5-A')).toEqual([['B', 2], [']A[+B', 3, 'B']])
  })

  it('continues a chain from a move that came out on a release', () => {
    expect(recognize(['236]A[ > C', '236]A[', 'C'], '5+A 2 3 6-A 5*10 5+C')).toEqual([['236]A[', 4], ['236]A[ > C', 15]])
    expect(recognize(['236P > P', '236P', 'P'], '5+P 2 3 6-P 5*10 5+P', NEGATIVE_EDGE)).toEqual([['P', 1], ['236P', 4], ['236P > P', 15]])
  })

  it('lets a lead-in lose to a move with priority', () => {
    expect(recognize([['6 > 236P', {}], DP, 'P'], '6*5 2 3 6+P')).toEqual([['623P', 8]])
  })
})
