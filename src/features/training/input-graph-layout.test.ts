import { describe, expect, it } from 'vitest'
import { INPUT_GRAPH_BREAK, packInputGraphRows } from './input-graph-layout'

const C = INPUT_GRAPH_BREAK.connector
const B = INPUT_GRAPH_BREAK.before
const _ = undefined

describe('input graph row packing', () => {
  it('keeps everything on one row when it fits', () => {
    expect(packInputGraphRows([10, 10, 10], [_, C, _], 100)).toEqual({
      rows: [[0, 1, 2]],
      breaks: [],
    })
  })

  it('uses the full width when no entry or turn is needed', () => {
    expect(packInputGraphRows([40, 10, 30, 10, 10], [_, C, _, C, _], 100, { entry: 12, turn: 10 })).toEqual({
      rows: [[0, 1, 2, 3, 4]],
      breaks: [],
    })
  })

  it('reserves a turn only on rows that continue and an entry only after the first row', () => {
    expect(packInputGraphRows([40, 10, 35, 10, 40], [_, C, _, C, _], 100, { entry: 20, turn: 10 })).toEqual({
      rows: [[0, 1, 2], [4]],
      breaks: [{ index: 3, consumed: true }],
    })
    expect(packInputGraphRows([60, 10, 40, 10, 30], [_, C, _, C, _], 100, { entry: 20, turn: 10 })).toEqual({
      rows: [[0], [2, 3, 4]],
      breaks: [{ index: 1, consumed: true }],
    })
  })

  it('replaces a connector with the row break', () => {
    expect(packInputGraphRows([10, 10, 10, 10], [_, C, _, _], 25)).toEqual({
      rows: [[0], [2, 3]],
      breaks: [{ index: 1, consumed: true }],
    })
  })

  it('never breaks between items without a break opportunity', () => {
    expect(packInputGraphRows([10, 10, 10], [_, _, _], 15)).toEqual({
      rows: [[0, 1, 2]],
      breaks: [],
    })
  })

  it('keeps a first chunk that is too wide on its own row', () => {
    expect(packInputGraphRows([50, 10, 10], [_, C, _], 20)).toEqual({
      rows: [[0], [2]],
      breaks: [{ index: 1, consumed: true }],
    })
  })

  it('breaks at consecutive connectors', () => {
    expect(packInputGraphRows([10, 10, 10, 10, 10], [C, C, _, C, _], 5)).toEqual({
      rows: [[0], [2], [4]],
      breaks: [{ index: 1, consumed: true }, { index: 3, consumed: true }],
    })
  })

  it('reserves room for adjacent waits before filling a row', () => {
    expect(packInputGraphRows([10, 10, 10, 10, 10, 10], [_, C, _, C, C, _], 35, { entry: 5, turn: 5 })).toEqual({
      rows: [[0], [2, 3], [5]],
      breaks: [{ index: 1, consumed: true }, { index: 4, consumed: true }],
    })
  })

  it('merges a leading connector into the first row when nothing precedes it', () => {
    expect(packInputGraphRows([10, 10], [C, _], 100)).toEqual({
      rows: [[0, 1]],
      breaks: [],
    })
  })

  it('does not break at a trailing connector', () => {
    expect(packInputGraphRows([10, 10], [_, C], 15)).toEqual({
      rows: [[0, 1]],
      breaks: [],
    })
  })

  it('keeps a before-break item with the item after it when they fit on one row', () => {
    expect(packInputGraphRows([10, 10, 10], [_, B, _], 25)).toEqual({
      rows: [[0], [1, 2]],
      breaks: [{ index: 1, consumed: false }],
    })
  })

  it('splits a before-break item from the item after it when they cannot share a row', () => {
    expect(packInputGraphRows([10, 10, 20, 10], [_, C, B, _], 25)).toEqual({
      rows: [[0], [2], [3]],
      breaks: [{ index: 1, consumed: true }, { index: 3, consumed: false }],
    })
  })

  it('breaks at the connector in front of a before-break item', () => {
    expect(packInputGraphRows([10, 10, 10, 10], [_, C, B, _], 25)).toEqual({
      rows: [[0], [2, 3]],
      breaks: [{ index: 1, consumed: true }],
    })
  })
})
