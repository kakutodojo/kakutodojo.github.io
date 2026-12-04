import { useLayoutEffect, useState, type RefObject } from 'react'
import { INPUT_GRAPH_CONNECTOR_BORDER_WIDTH_PX, INPUT_GRAPH_CONNECTOR_CENTER_RATIO, INPUT_GRAPH_CONNECTOR_ENTRY_INSET_REM, type InputGraphRowBreak } from '../input-graph-layout'
import { getInputGraphHighlightConnectorPath, getInputGraphHighlightRuns, type InputGraphHighlightRun } from '../input-graph-highlights'

const GRAPH_ITEM_SELECTOR = ':scope > [data-input-graph-item]'
const HIGHLIGHT_INSET_REM = 0.2
const HIGHLIGHT_CORNER_RADIUS_REM = 0.35
const HIGHLIGHT_STROKE_WIDTH_REM = 0.7
const HIGHLIGHT_BOUNDARY_GAP_PX = 2
// Overlap hides antialiasing seams at connector joins.
const HIGHLIGHT_JOIN_OVERLAP_PX = 1

type GraphLayout = { rows: number[][]; breaks: InputGraphRowBreak[] }

type HighlightGeometry = {
  layout: GraphLayout
  width: number
  height: number
  runs: InputGraphHighlightRun[]
  paths: string[]
  strokeWidth: number
}

type InputGraphHighlightsProps<T> = {
  rootRef: RefObject<HTMLOListElement | null>
  items: T[]
  layout: GraphLayout
  measurement: { rem: number } | null
  getItemHighlight?: (item: T) => string | undefined
}

export function InputGraphHighlights<T>({ rootRef, items, layout, measurement, getItemHighlight }: InputGraphHighlightsProps<T>) {
  const [geometry, setGeometry] = useState<HighlightGeometry | null>(null)

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || !measurement || !getItemHighlight) return
    const bounds = root.getBoundingClientRect()
    const rows = Array.from(root.querySelectorAll<HTMLElement>(':scope > .input-graph-row'))
    const breaks = Array.from(root.querySelectorAll<HTMLElement>(':scope > .input-graph-break'))
    const highlightAt = (index: number | undefined) => index === undefined || items[index] === undefined ? undefined : getItemHighlight(items[index])
    const runs = rows.flatMap((row, rowIndex) => {
      const rowBounds = row.getBoundingClientRect()
      const elements = row.querySelectorAll<HTMLElement>(GRAPH_ITEM_SELECTOR)
      return getInputGraphHighlightRuns(Array.from(elements, (element, index) => {
        const itemBounds = element.getBoundingClientRect()
        return { left: itemBounds.left - bounds.left, right: itemBounds.right - bounds.left, highlight: highlightAt(layout.rows[rowIndex]?.[index]) }
      }), rowBounds.top - bounds.top, rowBounds.height, measurement.rem * HIGHLIGHT_INSET_REM, measurement.rem * HIGHLIGHT_CORNER_RADIUS_REM)
    })
    const paths = layout.breaks.flatMap((rowBreak, index) => {
      const highlight = rowBreak.consumed ? highlightAt(rowBreak.index) : undefined
      if (!highlight) return []
      const previous = rows[index]
      const next = rows[index + 1]
      const connector = breaks[index]
      const turn = previous?.querySelector<HTMLElement>(':scope > .input-graph-turn')
      const entry = next?.querySelector<HTMLElement>(':scope > .input-graph-entry')
      const last = previous ? Array.from(previous.querySelectorAll<HTMLElement>(GRAPH_ITEM_SELECTOR)).at(-1) : undefined
      const first = next?.querySelector<HTMLElement>(GRAPH_ITEM_SELECTOR)
      if (!previous || !next || !connector || !turn || !entry || !last || !first) return []
      const previousBounds = previous.getBoundingClientRect()
      const nextBounds = next.getBoundingClientRect()
      const breakBounds = connector.getBoundingClientRect()
      const turnBounds = turn.getBoundingClientRect()
      const entryBounds = entry.getBoundingClientRect()
      return [getInputGraphHighlightConnectorPath({
        startX: last.getBoundingClientRect().right - bounds.left + (highlightAt(layout.rows[index]?.at(-1)) === highlight ? -HIGHLIGHT_JOIN_OVERLAP_PX : HIGHLIGHT_BOUNDARY_GAP_PX),
        startY: previousBounds.top - bounds.top + previousBounds.height * INPUT_GRAPH_CONNECTOR_CENTER_RATIO,
        turnX: turnBounds.left - bounds.left + turnBounds.width * INPUT_GRAPH_CONNECTOR_CENTER_RATIO,
        breakY: breakBounds.top - bounds.top + breakBounds.height * INPUT_GRAPH_CONNECTOR_CENTER_RATIO,
        entryX: entryBounds.left - bounds.left + measurement.rem * INPUT_GRAPH_CONNECTOR_ENTRY_INSET_REM + INPUT_GRAPH_CONNECTOR_BORDER_WIDTH_PX * INPUT_GRAPH_CONNECTOR_CENTER_RATIO,
        endX: first.getBoundingClientRect().left - bounds.left + (highlightAt(layout.rows[index + 1]?.[0]) === highlight ? HIGHLIGHT_JOIN_OVERLAP_PX : -HIGHLIGHT_BOUNDARY_GAP_PX),
        endY: nextBounds.top - bounds.top + nextBounds.height * INPUT_GRAPH_CONNECTOR_CENTER_RATIO,
        radius: measurement.rem * HIGHLIGHT_CORNER_RADIUS_REM,
      })]
    })
    setGeometry({ layout, width: bounds.width, height: bounds.height, runs, paths, strokeWidth: measurement.rem * HIGHLIGHT_STROKE_WIDTH_REM })
  }, [getItemHighlight, items, layout, measurement, rootRef])

  if (!measurement || !geometry || geometry.layout !== layout || geometry.width <= 0 || geometry.height <= 0) return null

  return <li className="input-graph-highlights" aria-hidden="true">
    <svg viewBox={`0 0 ${geometry.width} ${geometry.height}`} preserveAspectRatio="none">
      {geometry.runs.map((run, index) => <rect key={index} x={run.x} y={run.y} width={run.width} height={run.height} rx={run.radius} />)}
      {geometry.paths.map((path, index) => <path key={index} d={path} strokeWidth={geometry.strokeWidth} />)}
    </svg>
  </li>
}
