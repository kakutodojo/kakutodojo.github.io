import type { I18n } from '@lingui/core'
import { useLingui } from '@lingui/react'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { INPUT_GRAPH_BREAK, INPUT_GRAPH_CONNECTOR_BORDER_WIDTH_PX, INPUT_GRAPH_CONNECTOR_CENTER_RATIO, INPUT_GRAPH_CONNECTOR_ENTRY_INSET_REM, INPUT_GRAPH_GUTTER_WIDTH_REM, INPUT_GRAPH_ITEM_GAP_REM, INPUT_GRAPH_TURN_WIDTH_REM, packInputGraphRows, type InputGraphBreak, type InputGraphRowBreak } from '../input-graph-layout'
import { INPUT_GRAPH_ITEM_KIND, type InputGraphSchemaChainItem } from '../input-graph'
import type { InputScheme, PlayerSide } from '../types'
import { MotionGroupChips } from './compact-input-view'
import { formatFrames } from '@/i18n/format'
import { InputGraphHighlights } from './input-graph-highlights'

const DEFAULT_REM_SIZE_PX = 16
const HIGHLIGHTED_CLASS_SUFFIX = ' is-highlighted'

const ROW_ITEM_SELECTOR = ':scope > .input-graph-row > [data-input-graph-item]'

type GraphMeasurement = {
  items: unknown[]
  hostWidth: number
  widths: number[]
  rem: number
  gap: number
}

type InputGraphConnectorLabel = {
  text: string
  ariaLabel: string
}

function getRemSize() {
  if (typeof window === 'undefined') return DEFAULT_REM_SIZE_PX
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || DEFAULT_REM_SIZE_PX
}

function useInputGraphLayout<T>(items: T[], getBreak: (item: T) => InputGraphBreak | undefined) {
  const rootRef = useRef<HTMLOListElement>(null)
  const [measurement, setMeasurement] = useState<GraphMeasurement | null>(null)
  const [hostWidth, setHostWidth] = useState(0)
  const currentMeasurement = measurement?.items === items && measurement.hostWidth === hostWidth ? measurement : null

  // Measure the unwrapped row after a resize because packing removes connector items.
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || currentMeasurement) return
    const width = root.getBoundingClientRect().width
    if (width <= 0) return
    const rem = getRemSize()
    const elements = root.querySelectorAll<HTMLElement>(ROW_ITEM_SELECTOR)
    const bounds = Array.from(elements, (element) => element.getBoundingClientRect())
    // CSS layout rounds fractional gaps differently from rem arithmetic.
    const gap = bounds.length > 1 ? bounds[1]!.left - bounds[0]!.right : INPUT_GRAPH_ITEM_GAP_REM * rem
    setMeasurement({
      items,
      hostWidth: width,
      widths: bounds.map((bound) => bound.width + gap),
      rem,
      gap,
    })
    setHostWidth(width)
  }, [currentMeasurement, hostWidth, items])

  useEffect(() => {
    const root = rootRef.current
    if (!root || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(() => setHostWidth(root.getBoundingClientRect().width))
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  const available = currentMeasurement === null ? 0 : hostWidth
  const layout = useMemo(() => {
    if (currentMeasurement === null || available <= 0) return { rows: [items.map((_, index) => index)], breaks: [] as InputGraphRowBreak[] }
    return packInputGraphRows(currentMeasurement.widths, items.map((item) => getBreak(item)), available, {
      entry: INPUT_GRAPH_GUTTER_WIDTH_REM * currentMeasurement.rem,
      turn: INPUT_GRAPH_TURN_WIDTH_REM * currentMeasurement.rem,
    })
  }, [available, currentMeasurement, getBreak, items])

  const getBreakStyle = (row: number[], rowIndex: number) => {
    const rowWidth = row.reduce((width, index) => width + (currentMeasurement?.widths[index] ?? 0), 0)
    const entryWidth = rowIndex > 0 ? 'var(--input-graph-gutter-width)' : '0px'
    return { '--input-graph-break-x': `calc(${entryWidth} + ${rowWidth}px + var(--input-graph-turn-width) * ${INPUT_GRAPH_CONNECTOR_CENTER_RATIO})` } as CSSProperties
  }

  const getItemStyle = (index: number): CSSProperties | undefined => {
    if (currentMeasurement === null) return undefined
    // Nested graphs can shrink after packing and misalign connectors.
    return { width: currentMeasurement.widths[index]! - currentMeasurement.gap }
  }

  return { rootRef, hostWidth, currentMeasurement, layout, getBreakStyle, getItemStyle }
}

type InputGraphRowsProps<T> = {
  items: T[]
  getBreak: (item: T) => InputGraphBreak | undefined
  getConnectorLabel: (item: T) => InputGraphConnectorLabel | undefined
  renderItem: (item: T) => ReactNode
  getItemTitle?: (item: T) => string | undefined
  getItemHighlight?: (item: T) => string | undefined
  ariaLabel?: string
  className?: string
}

export function InputGraphRows<T>({ items, getBreak, getConnectorLabel, renderItem, getItemTitle, getItemHighlight, ariaLabel, className }: InputGraphRowsProps<T>) {
  const { rootRef, hostWidth, currentMeasurement, layout, getBreakStyle, getItemStyle } = useInputGraphLayout(items, getBreak)
  const rootClassName = className ? `input-graph ${className}` : 'input-graph'
  const rootStyle = {
    '--input-graph-host-width': hostWidth > 0 ? `${hostWidth}px` : undefined,
    '--input-graph-turn-width': `${INPUT_GRAPH_TURN_WIDTH_REM}rem`,
    '--input-graph-gutter-width': `${INPUT_GRAPH_GUTTER_WIDTH_REM}rem`,
    '--input-graph-item-gap': `${INPUT_GRAPH_ITEM_GAP_REM}rem`,
    '--input-graph-connector-entry-inset': `${INPUT_GRAPH_CONNECTOR_ENTRY_INSET_REM}rem`,
    '--input-graph-connector-border-width': `${INPUT_GRAPH_CONNECTOR_BORDER_WIDTH_PX}px`,
  } as CSSProperties
  const getHighlight = (index: number) => {
    const item = items[index]
    return item === undefined ? undefined : getItemHighlight?.(item)
  }

  return <ol ref={rootRef} className={rootClassName} aria-label={ariaLabel} style={rootStyle}>
    {getItemHighlight && <InputGraphHighlights rootRef={rootRef} items={items} layout={layout} measurement={currentMeasurement} getItemHighlight={getItemHighlight} />}
    {layout.rows.map((row, rowIndex) => {
      const rowBreak = layout.breaks[rowIndex]
      const breakItem = rowBreak?.consumed ? items[rowBreak.index] : undefined
      const connectorLabel = breakItem === undefined ? undefined : getConnectorLabel(breakItem)
      const breakHighlight = breakItem === undefined ? undefined : getItemHighlight?.(breakItem)
      const previousBreak = layout.breaks[rowIndex - 1]
      const entryHighlight = previousBreak?.consumed ? getHighlight(previousBreak.index) : undefined

      return <Fragment key={rowIndex}>
        <li className="input-graph-row">
          {rowIndex > 0 && <span className={`input-graph-entry${entryHighlight ? HIGHLIGHTED_CLASS_SUFFIX : ''}`} aria-hidden="true" />}
          {row.map((itemIndex) => {
            const item = items[itemIndex]
            if (item === undefined) return null
            const highlight = getItemHighlight?.(item)
            const itemClassName = `input-graph-item${highlight ? HIGHLIGHTED_CLASS_SUFFIX : ''}`
            return <span className={itemClassName} data-input-graph-item data-highlight={highlight} title={getItemTitle?.(item)} style={getItemStyle(itemIndex)} key={itemIndex}>
              {renderItem(item)}
            </span>
          })}
          {rowBreak !== undefined && <span className={`input-graph-turn${breakHighlight ? HIGHLIGHTED_CLASS_SUFFIX : ''}`} aria-hidden="true" />}
        </li>
        {rowBreak !== undefined && <li className={`input-graph-break${breakHighlight ? HIGHLIGHTED_CLASS_SUFFIX : ''}`} title={breakItem === undefined ? undefined : getItemTitle?.(breakItem)} style={getBreakStyle(row, rowIndex)} aria-hidden={connectorLabel === undefined ? true : undefined}>
          <span className="input-graph-break-path" aria-hidden="true" />
          <span className="input-graph-break-in" aria-hidden="true" />
          {connectorLabel !== undefined && <span className="input-graph-break-label" aria-label={connectorLabel.ariaLabel}>{connectorLabel.text}</span>}
        </li>}
      </Fragment>
    })}
  </ol>
}

type GraphChainItem =
  | InputGraphSchemaChainItem
  | { kind: typeof INPUT_GRAPH_ITEM_KIND.start | typeof INPUT_GRAPH_ITEM_KIND.end | typeof INPUT_GRAPH_ITEM_KIND.anchor }

export type GraphItemContext = {
  gameId: string
  scheme: InputScheme
  side: PlayerSide
}

const GRAPH_CHAIN_ITEM_BREAKS: Partial<Record<GraphChainItem['kind'], InputGraphBreak>> = {
  [INPUT_GRAPH_ITEM_KIND.wait]: INPUT_GRAPH_BREAK.connector,
  [INPUT_GRAPH_ITEM_KIND.link]: INPUT_GRAPH_BREAK.connector,
}

export function getGraphChainItemBreak(item: GraphChainItem) {
  return GRAPH_CHAIN_ITEM_BREAKS[item.kind]
}

export function getGraphChainConnectorLabel(item: GraphChainItem, i18n: I18n): InputGraphConnectorLabel | undefined {
  return item.kind === INPUT_GRAPH_ITEM_KIND.wait ? { text: `${item.frames}F`, ariaLabel: i18n.t('training.preview.wait', { duration: formatFrames(i18n, item.frames) }) } : undefined
}

export function renderGraphChainItem(item: GraphChainItem, { gameId, scheme, side }: GraphItemContext): ReactNode {
  switch (item.kind) {
    case INPUT_GRAPH_ITEM_KIND.node:
      return <MotionGroupChips gameId={gameId} scheme={scheme} side={side} tokens={item.group.tokens} className="input-graph-group" />
    case INPUT_GRAPH_ITEM_KIND.wait:
      return <GraphWaitEdge frames={item.frames} />
    case INPUT_GRAPH_ITEM_KIND.link:
      return <GraphLinkArrow />
    case INPUT_GRAPH_ITEM_KIND.start:
    case INPUT_GRAPH_ITEM_KIND.end:
    case INPUT_GRAPH_ITEM_KIND.anchor:
      return <GraphPathAnchor />
  }
}

function GraphWaitEdge({ frames }: { frames: number }) {
  const { i18n } = useLingui()
  return <span className="input-graph-edge" aria-label={i18n.t('training.preview.wait', { duration: formatFrames(i18n, frames) })}>
    <span className="input-graph-edge-label">{frames}F</span>
  </span>
}

function GraphLinkArrow() {
  return <span className="input-graph-link" aria-hidden="true" />
}

function GraphPathAnchor() {
  return <span className="input-graph-anchor" aria-hidden="true" />
}
