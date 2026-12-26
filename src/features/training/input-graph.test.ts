import { describe, expect, it } from 'vitest'
import { DEFAULT_I18N } from '@/i18n/messages'
import type { MixupOption, InputSection, SequenceBlock, MixupBlock } from './types'
import { toSchemeId, type InputScheme } from './types'
import { getInputGraphItems, getInputGraphPath, getInputGraphSchema, getSequenceGraphItems, type InputGraphItem } from './input-graph'
import { createSchemeEddieinputParser } from './input-actions'
import type { MotionToken } from './input-motion-groups'

const SCHEME: InputScheme = {
  id: toSchemeId('test'),
  name: 'Test',
  actions: ['LP', 'MP', 'HP', 'LK', 'MK', 'HK'],
  bindableActions: ['LP', 'MP', 'HP', 'LK', 'MK', 'HK'],
  defaultBindings: { default: {} },
  specialActions: ['FN'],
  directionNotation: {
    neutral: '5',
    directions: [
      { id: '9', label: 'Up-forward', symbol: '↗', mirror: '7' },
      { id: '4', label: 'Back', symbol: '←', mirror: '6' },
      { id: '5', label: 'Neutral', symbol: '○', mirror: '5' },
      { id: '6', label: 'Forward', symbol: '→', mirror: '4' },
      { id: '1', label: 'Down-back', symbol: '↙', mirror: '3' },
      { id: '2', label: 'Down', symbol: '↓', mirror: '2' },
      { id: '3', label: 'Down-forward', symbol: '↘', mirror: '1' },
    ],
  },
}

function sequence(source: string, loops = 1, id = 1): SequenceBlock {
  return { kind: 'sequence', sequence: { id, description: '', source, loops } }
}

function mixup(options: MixupOption[], id = 1): MixupBlock {
  return { kind: 'mixup', id, description: '', options }
}

function option(id: number, weight: number, source: string, loops = 1): MixupOption {
  return { id, weight, sequence: { id, description: '', source, loops } }
}

function section(blocks: InputSection['blocks'], loopCount = 1): InputSection {
  return { id: 1, description: '', loopCount, blocks }
}

function getKinds(items: InputGraphItem[]) {
  return items.map((item) => item.kind)
}

function getNodeTokens(items: InputGraphItem[]) {
  return items.flatMap((item) => item.kind === 'node' ? [item.group.tokens] : [])
}

function token(id: string, kind: 'direction' | 'action' = 'direction', marker?: MotionToken['marker']): MotionToken {
  return { kind, id, ...(marker === undefined ? {} : { marker }) }
}

function getSteps(source: string) {
  return createSchemeEddieinputParser(SCHEME, {}).parse(source).steps
}

describe('input graph items', () => {
  it('links adjacent groups when there is no wait', () => {
    const items = getSequenceGraphItems('6+HP 2+LP', 1, SCHEME, {})

    expect(getKinds(items)).toEqual(['node', 'link', 'node'])
  })

  it('merges adjacent waits and adds start and end anchors', () => {
    const items = getSequenceGraphItems('W2 6+HP W3 W4 2+LP W5', 1, SCHEME, {})

    expect(getKinds(items)).toEqual(['start', 'wait', 'node', 'wait', 'node', 'wait', 'end'])
    expect(items.filter((item) => item.kind === 'wait').map((item) => item.frames)).toEqual([2, 7, 5])
  })

  it('splits runs at waits', () => {
    const items = getInputGraphItems(getSteps('6+HP W2 2+LP'), SCHEME)

    expect(getKinds(items)).toEqual(['node', 'wait', 'node'])
  })

  it('merges waits across block boundaries', () => {
    const items = getInputGraphPath([section([sequence('6+HP W2', 1, 1), sequence('W3 2+LP', 1, 2)])], {}, SCHEME, {}, DEFAULT_I18N)

    expect(getKinds(items)).toEqual(['marker', 'node', 'wait', 'node'])
    expect(items.filter((item) => item.kind === 'wait').map((item) => item.frames)).toEqual([5])
  })

  it('keeps a mixup option boundary waits in its complete sequence', () => {
    const items = getInputGraphPath([section([mixup([option(1, 50, '6+HP'), option(2, 25, 'W2 6+HP W3')])])], {
      '1:1:0': 2,
    }, SCHEME, {}, DEFAULT_I18N)

    expect(getKinds(items)).toEqual(['marker', 'mixup'])
    const span = items.find((item) => item.kind === 'mixup')
    expect(span?.kind === 'mixup' ? span.label : undefined).toBe('Mixup 1 · Option 2 33%')
    expect(span?.kind === 'mixup' ? getKinds(span.items) : undefined).toEqual(['wait', 'node', 'wait'])
  })

  it('unrolls loops with a marker per section iteration', () => {
    const items = getInputGraphPath([section([sequence('6+HP')], 2)], {}, SCHEME, {}, DEFAULT_I18N)

    expect(getKinds(items)).toEqual(['marker', 'node', 'link', 'marker', 'node'])
    expect(items.flatMap((item) => item.kind === 'marker' ? [item.label] : [])).toEqual([
      'Section 1 · 1/2',
      'Section 1 · 2/2',
    ])
  })

  it('connects section markers after nodes and selected mixups', () => {
    const items = getInputGraphPath([
      section([sequence('LP')]),
      { ...section([mixup([option(1, 1, 'MP')])]), id: 2 },
      { ...section([sequence('HP')]), id: 3 },
    ], {}, SCHEME, {}, DEFAULT_I18N)

    expect(getKinds(items)).toEqual(['marker', 'node', 'link', 'marker', 'mixup', 'link', 'marker', 'node'])
  })

  it('uses an existing trailing wait to connect the next section iteration', () => {
    const items = getInputGraphPath([section([sequence('LP W3')], 2)], {}, SCHEME, {}, DEFAULT_I18N)

    expect(getKinds(items)).toEqual(['marker', 'node', 'wait', 'marker', 'node', 'wait', 'end'])
    expect(items.filter((item) => item.kind === 'wait').map((item) => item.frames)).toEqual([3, 3])
  })

  it('carries holds across a block boundary', () => {
    const items = getInputGraphPath([section([sequence('[1]', 1, 1), sequence('W2 ]1[ 6+HP', 1, 2)])], {}, SCHEME, {}, DEFAULT_I18N)

    expect(getKinds(items)).toEqual(['marker', 'node', 'wait', 'node'])
    expect(getNodeTokens(items)).toEqual([
      [token('1', 'direction', 'hold')],
      [token('1', 'direction', 'release'), token('6'), token('HP', 'action')],
    ])
  })

  it('keeps a typed neutral macro with the following motion', () => {
    const items = getSequenceGraphItems('[1] W45 5 6+HP', 1, SCHEME, { '5': ']1[' })

    expect(getKinds(items)).toEqual(['node', 'wait', 'node'])
    expect(getNodeTokens(items)).toEqual([
      [token('1', 'direction', 'hold')],
      [token('5'), token('6'), token('HP', 'action')],
    ])
  })

  it('marks button holds and releases in graph mode', () => {
    const items = getSequenceGraphItems('[MP]+[MK] W20 ]MP[+]MK[', 1, SCHEME, {})

    expect(getKinds(items)).toEqual(['node', 'wait', 'node'])
    expect(getNodeTokens(items)).toEqual([
      [token('MP', 'action', 'hold'), token('MK', 'action', 'hold')],
      [token('MP', 'action', 'release'), token('MK', 'action', 'release')],
    ])
  })
})

function getSchemaChainKinds(items: Array<{ kind: string }>) {
  return items.map((item) => item.kind)
}

describe('input graph schema', () => {
  it('builds numbered sections with their blocks and loop counts', () => {
    const schema = getInputGraphSchema([
      { id: 3, description: 'Approach', loopCount: 1, blocks: [sequence('6+HP W2')] },
      { id: 4, description: 'Pressure', loopCount: 3, blocks: [mixup([option(1, 1, '2+LP')])] },
    ], {}, SCHEME, {}, DEFAULT_I18N)

    expect(schema.sections.map((item) => [item.number, item.description, item.loops])).toEqual([
      [1, 'Approach', 1],
      [2, 'Pressure', 3],
    ])
    expect(schema.sections[0]?.blocks[0]).toMatchObject({ kind: 'sequence', loops: 1 })
    expect(schema.sections[1]?.blocks[0]).toMatchObject({ kind: 'mixup', id: 1 })
  })

  it('draws a loop box for a repeated sequence block', () => {
    const schema = getInputGraphSchema([section([sequence('6+HP W2', 3)])], {}, SCHEME, {}, DEFAULT_I18N)
    const groups = schema.sections[0]?.groups ?? []

    expect(getSchemaChainKinds(groups)).toEqual(['loop'])
    const loop = groups[0]
    expect(loop?.kind === 'loop' ? loop.loops : undefined).toBe(3)
    expect(loop?.kind === 'loop' ? getSchemaChainKinds(loop.items) : undefined).toEqual(['node', 'wait'])
  })

  it('keeps waits at block boundaries separate and strips path anchors', () => {
    const schema = getInputGraphSchema([section([sequence('W1 6+HP W2', 1, 1), sequence('W3 2+LP W4', 1, 2)])], {}, SCHEME, {}, DEFAULT_I18N)
    const group = schema.sections[0]?.groups[0]
    const items = group?.kind === 'sequence' ? group.items : []

    expect(getSchemaChainKinds(items)).toEqual(['wait', 'node', 'wait', 'wait', 'node', 'wait'])
    expect(items.filter((item) => item.kind === 'wait').map((item) => item.kind === 'wait' ? item.frames : 0)).toEqual([1, 2, 3, 4])
  })

  it('links adjacent blocks when there is no wait between them', () => {
    const schema = getInputGraphSchema([section([sequence('[1]', 1, 1), sequence(']1[+6+HP', 1, 2)])], {}, SCHEME, {}, DEFAULT_I18N)
    const group = schema.sections[0]?.groups[0]
    const items = group?.kind === 'sequence' ? group.items : []

    expect(getSchemaChainKinds(items)).toEqual(['node', 'link', 'node'])
    expect(items.flatMap((item) => item.kind === 'node' ? [item.group.tokens] : [])).toEqual([
      [token('1', 'direction', 'hold')],
      [token('1', 'direction', 'release'), token('6'), token('HP', 'action')],
    ])
  })

  it('lists every mixup option with its weight and marks the selection', () => {
    const schema = getInputGraphSchema([section([mixup([
      option(1, 50, '2+LP'),
      option(2, 30, '4+MK'),
      option(3, 20, '6+HK', 3),
    ])])], { '1:1:0': 2 }, SCHEME, {}, DEFAULT_I18N)
    const block = schema.sections[0]?.blocks[0]

    expect(block?.kind).toBe('mixup')
    if (block?.kind !== 'mixup') return
    expect(block.options.map((item) => [item.id, item.percentage, item.loops, item.selectedIterations])).toEqual([
      [1, 50, 1, 0],
      [2, 30, 1, 1],
      [3, 20, 3, 0],
    ])
    expect(block.options.map((item) => getSchemaChainKinds(item.items))).toEqual([['node'], ['node'], ['node']])
  })

  it('counts selections split between different branches', () => {
    const schema = getInputGraphSchema([{
      id: 1,
      description: '',
      loopCount: 2,
      blocks: [mixup([option(1, 1, '2+LP'), option(2, 1, '4+MK')])],
    }], { '1:1:0': 1, '1:1:1': 2 }, SCHEME, {}, DEFAULT_I18N)
    const block = schema.sections[0]?.blocks[0]

    expect(block?.kind === 'mixup' ? block.options.map((item) => item.selectedIterations) : undefined).toEqual([1, 1])
  })

  it('counts section selections independently of option repeat counts', () => {
    const schema = getInputGraphSchema([section([
      mixup([option(1, 1, '2+LP'), option(2, 1, '4+MK')], 1),
      mixup([option(1, 1, '6+HP', 3), option(2, 1, '6+HK')], 2),
    ], 2)], {}, SCHEME, {}, DEFAULT_I18N)
    const blocks = schema.sections[0]?.blocks ?? []

    expect(blocks.map((block) => block.kind === 'mixup' ? block.options.map((item) => [item.selectedIterations, item.loops]) : [])).toEqual([
      [[2, 1], [0, 1]],
      [[2, 3], [0, 1]],
    ])
  })

  it('uses the same default and stale-selection fallback as the selected path', () => {
    const schema = getInputGraphSchema([section([mixup([
      option(1, 1, '2+LP'), option(2, 1, '4+MK'),
    ])], 3)], { '1:1:0': 2, '1:1:1': 999, '1:1:3': 2 }, SCHEME, {}, DEFAULT_I18N)
    const block = schema.sections[0]?.blocks[0]

    expect(block?.kind === 'mixup' ? block.options.map((item) => item.selectedIterations) : undefined).toEqual([2, 1])
  })

  it('keeps the selected option leading the state for later blocks', () => {
    const schema = getInputGraphSchema([section([
      mixup([option(1, 1, '[1]'), option(2, 1, '[2]')]),
      sequence('W2 ]1[+6+HP', 1, 2),
    ])], { '1:1:0': 1 }, SCHEME, {}, DEFAULT_I18N)
    const groups = schema.sections[0]?.groups ?? []
    const mixupItem = groups.find((item) => item.kind === 'mixup')
    const sequenceGroup = groups.find((item) => item.kind === 'sequence')
    const selectedOption = mixupItem?.kind === 'mixup' ? mixupItem.options.find((item) => item.id === 1) : undefined
    const optionNodes = selectedOption?.items.flatMap((child) => child.kind === 'node' ? [child.group.tokens] : []) ?? []
    const nodes = (sequenceGroup?.kind === 'sequence' ? sequenceGroup.items : [])
      .flatMap((item) => item.kind === 'node' ? [item.group.tokens] : [])

    expect(optionNodes).toEqual([[token('1', 'direction', 'hold')]])
    expect(nodes).toEqual([
      [token('1', 'direction', 'release'), token('6'), token('HP', 'action')],
    ])
  })
})
