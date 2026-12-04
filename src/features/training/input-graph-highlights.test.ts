import { describe, expect, it } from 'vitest'
import { getInputGraphHighlightConnectorPath, getInputGraphHighlightRuns } from './input-graph-highlights'

describe('graph highlight geometry', () => {
  it('paints adjacent inputs and their fractional gaps as one uninterrupted shape', () => {
    expect(getInputGraphHighlightRuns([
      { left: 0.25, right: 40.75, highlight: 'a' },
      { left: 46.34375, right: 70.5, highlight: 'a' },
      { left: 76.09375, right: 120.25, highlight: 'a' },
    ], 20, 36, 3.2, 5.6)).toEqual([{ x: 0.25, y: 23.2, width: 120, height: 29.6, radius: 5.6 }])
  })

  it('leaves separate mixups and ordinary inputs separated', () => {
    const runs = getInputGraphHighlightRuns([
      { left: 0, right: 40, highlight: 'a' },
      { left: 45, right: 85, highlight: 'b' },
      { left: 90, right: 110 },
      { left: 115, right: 155, highlight: 'b' },
    ], 0, 36, 3, 5)
    expect(runs.map(({ x, width }) => [x, width])).toEqual([[0, 40], [45, 40], [115, 40]])
  })

  it('draws the entire wrapped arrow with four rounded corners in one path', () => {
    const path = getInputGraphHighlightConnectorPath({ startX: 99, startY: 18, turnX: 115, breakY: 48, entryX: 6, endX: 19, endY: 78, radius: 5 })
    expect(path).toBe('M99 18 H110 Q115 18 115 23 V43 Q115 48 110 48 H11 Q6 48 6 53 V73 Q6 78 11 78 H19')
  })

  it('limits corner radii to the available connector space', () => {
    const path = getInputGraphHighlightConnectorPath({ startX: 10, startY: 10, turnX: 20, breakY: 14, entryX: 6, endX: 12, endY: 18, radius: 10 })
    expect(path).toBe('M10 10 H18 Q20 10 20 12 V12 Q20 14 18 14 H8 Q6 14 6 16 V16 Q6 18 8 18 H12')
  })
})
