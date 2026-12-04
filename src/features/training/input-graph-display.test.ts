import { describe, expect, it } from 'vitest'
import type { InputGraphItem } from './input-graph'
import { getInputGraphDisplayItems } from './input-graph-display'

const NODE: InputGraphItem = { kind: 'node', group: { tokens: [{ kind: 'action', id: 'LP' }] } }
const MARKER: InputGraphItem = { kind: 'marker', label: 'Section 1 · Pressure' }
const MIXUP: InputGraphItem = { kind: 'mixup', label: 'Mixup 1 · Option 1 50%', items: [{ kind: 'wait', frames: 2 }, NODE, { kind: 'wait', frames: 3 }, NODE, { kind: 'wait', frames: 4 }] }
const ITEMS: InputGraphItem[] = [MARKER, NODE, { kind: 'link' }, MIXUP]
const TITLE = `${MARKER.label} · ${MIXUP.label}`

function totalWaits(items: ReturnType<typeof getInputGraphDisplayItems>): number {
  return items.reduce((total, item) => total + (item.kind === 'wait' ? item.frames : 0), 0)
}

describe('graph display options', () => {
  it('highlights the entire ungrouped mixup, including leading, inner, and trailing waits', () => {
    const items = getInputGraphDisplayItems(ITEMS)
    expect(items.map((item) => item.kind)).toEqual(['node', 'wait', 'node', 'wait', 'node', 'wait', 'end'])
    expect(items.slice(1, -1).map((item) => item.highlight)).toEqual(Array.from({ length: 5 }, () => TITLE))
    expect(items[0]?.highlight).toBeUndefined()
    expect(items[0]?.title).toBe(MARKER.label)
    expect(items[2]?.title).toBe(TITLE)
    expect(totalWaits(items)).toBe(9)
  })

  it('keeps ordinary waits separate from highlighted waits', () => {
    const items = getInputGraphDisplayItems([MARKER, NODE, { kind: 'wait', frames: 5 }, MIXUP])
    expect(items.filter((item) => item.kind === 'wait').map((item) => [item.frames, Boolean(item.highlight)])).toEqual([[5, false], [2, true], [3, true], [4, true]])
  })

  it('keeps sequence descriptions in hover labels without changing the source data', () => {
    const input = [MARKER, { ...NODE, title: 'Jab string' }, MIXUP]
    const before = structuredClone(input)
    expect(getInputGraphDisplayItems(input)[0]?.title).toBe('Section 1 · Pressure · Jab string')
    expect(input).toEqual(before)
  })

  it('merges ordinary waits across hidden section markers and retains both hover labels', () => {
    const items = getInputGraphDisplayItems([MARKER, { kind: 'wait', frames: 2 }, { ...MARKER, label: 'Section 2' }, { kind: 'wait', frames: 3 }])
    expect(items[1]).toEqual({ kind: 'wait', frames: 5, title: `${MARKER.label}\nSection 2` })
  })

  it('removes the dangling connector to an empty section', () => {
    expect(getInputGraphDisplayItems([MARKER, NODE, { kind: 'link' }, MARKER])).toEqual([{ ...NODE, title: MARKER.label }])
  })
})
