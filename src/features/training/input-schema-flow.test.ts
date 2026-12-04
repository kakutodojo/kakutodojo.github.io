import { describe, expect, it } from 'vitest'
import type { InputGraphSchemaChainItem, InputGraphSchemaGroup } from './input-graph'
import { getInputSchemaFlow, getInputSchemaRowItems } from './input-schema-flow'

const NODE: InputGraphSchemaChainItem = { kind: 'node', group: { tokens: [] } }
const MIXUP: InputGraphSchemaGroup = { kind: 'mixup', id: 1, label: 'Mixup', options: [] }

describe('schema flow', () => {
  it('anchors boundary waits so they can wrap onto their own rows', () => {
    const wait: InputGraphSchemaChainItem = { kind: 'wait', frames: 139 }
    expect(getInputSchemaRowItems([NODE, wait])).toEqual([NODE, wait, { kind: 'anchor' }])
    expect(getInputSchemaRowItems([wait, NODE])).toEqual([{ kind: 'anchor' }, wait, NODE])
    expect(getInputSchemaRowItems([wait])).toEqual([{ kind: 'anchor' }, wait, { kind: 'anchor' }])
    expect(getInputSchemaRowItems([NODE])).toEqual([NODE])
    expect(getInputSchemaRowItems([])).toEqual([])
  })
  it('connects consecutive mixups and the sequence after them', () => {
    const sequence: InputGraphSchemaGroup = { kind: 'sequence', items: [NODE] }
    expect(getInputSchemaFlow([MIXUP, MIXUP, sequence])).toEqual([
      { kind: 'group', group: MIXUP },
      { kind: 'connector' },
      { kind: 'group', group: MIXUP },
      { kind: 'connector' },
      { kind: 'group', group: sequence },
    ])
  })

  it('moves boundary waits onto vertical connectors without changing the source', () => {
    const sequence: InputGraphSchemaGroup = { kind: 'sequence', items: [NODE, { kind: 'wait', frames: 3 }] }
    expect(getInputSchemaFlow([sequence, MIXUP])).toEqual([
      { kind: 'group', group: { kind: 'sequence', items: [NODE] } },
      { kind: 'connector', frames: 3 },
      { kind: 'group', group: MIXUP },
    ])
    expect(sequence.items).toHaveLength(2)
  })

  it('combines wait-only groups into a single transition', () => {
    expect(getInputSchemaFlow([
      MIXUP,
      { kind: 'sequence', items: [{ kind: 'wait', frames: 3 }, { kind: 'wait', frames: 4 }] },
      { kind: 'sequence', items: [{ kind: 'wait', frames: 5 }, NODE] },
    ])).toEqual([
      { kind: 'group', group: MIXUP },
      { kind: 'connector', frames: 12 },
      { kind: 'group', group: { kind: 'sequence', items: [NODE] } },
    ])
  })

  it('keeps internal waits and repeated sequence timing inside their blocks', () => {
    const sequence: InputGraphSchemaGroup = { kind: 'sequence', items: [NODE, { kind: 'wait', frames: 7 }, NODE] }
    const loop: InputGraphSchemaGroup = { kind: 'loop', label: 'Repeat', loops: 3, items: [NODE, { kind: 'wait', frames: 9 }] }
    expect(getInputSchemaFlow([sequence, loop])).toEqual([
      { kind: 'group', group: sequence },
      { kind: 'connector' },
      { kind: 'group', group: loop },
    ])
  })

  it('keeps leading, trailing, and standalone waits visible', () => {
    expect(getInputSchemaFlow([{ kind: 'sequence', items: [{ kind: 'wait', frames: 2 }, NODE, { kind: 'wait', frames: 4 }] }])).toEqual([
      { kind: 'connector', frames: 2 },
      { kind: 'group', group: { kind: 'sequence', items: [NODE] } },
      { kind: 'connector', frames: 4 },
    ])
    expect(getInputSchemaFlow([{ kind: 'sequence', items: [{ kind: 'wait', frames: 6 }] }])).toEqual([{ kind: 'connector', frames: 6 }])
    expect(getInputSchemaFlow([])).toEqual([])
  })
})
