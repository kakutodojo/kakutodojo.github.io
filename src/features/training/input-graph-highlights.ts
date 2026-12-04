const EDGES_PER_AXIS = 2

export type InputGraphHighlightItem = {
  left: number
  right: number
  highlight?: string
}

export type InputGraphHighlightRun = {
  x: number
  y: number
  width: number
  height: number
  radius: number
}

export function getInputGraphHighlightRuns(items: InputGraphHighlightItem[], top: number, height: number, inset: number, radius: number): InputGraphHighlightRun[] {
  const runs: InputGraphHighlightRun[] = []
  let active: InputGraphHighlightRun | undefined
  let previousHighlight: string | undefined
  for (const item of items) {
    if (!item.highlight) {
      active = undefined
    } else if (active && previousHighlight === item.highlight) {
      active.width = item.right - active.x
    } else {
      active = { x: item.left, y: top + inset, width: item.right - item.left, height: Math.max(0, height - inset * EDGES_PER_AXIS), radius }
      runs.push(active)
    }
    previousHighlight = item.highlight
  }
  return runs
}

export type InputGraphHighlightConnector = {
  startX: number
  startY: number
  turnX: number
  breakY: number
  entryX: number
  endX: number
  endY: number
  radius: number
}

export function getInputGraphHighlightConnectorPath({ startX, startY, turnX, breakY, entryX, endX, endY, radius }: InputGraphHighlightConnector) {
  const r = Math.max(0, Math.min(radius, (turnX - entryX) / EDGES_PER_AXIS, (breakY - startY) / EDGES_PER_AXIS, (endY - breakY) / EDGES_PER_AXIS))
  return `M${startX} ${startY} H${turnX - r} Q${turnX} ${startY} ${turnX} ${startY + r} V${breakY - r} Q${turnX} ${breakY} ${turnX - r} ${breakY} H${entryX + r} Q${entryX} ${breakY} ${entryX} ${breakY + r} V${endY - r} Q${entryX} ${endY} ${entryX + r} ${endY} H${endX}`
}
