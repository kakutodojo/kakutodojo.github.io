import { useMemo } from 'react'
import { getGraphChainConnectorLabel, getGraphChainItemBreak, InputGraphRows, renderGraphChainItem } from './input-graph-rows'
import type { InputGraphItem } from '../input-graph'
import { getInputGraphDisplayItems, type InputGraphDisplayItem } from '../input-graph-display'
import type { InputScheme, PlayerSide } from '../types'

type InputGraphViewProps = {
  gameId: string
  scheme: InputScheme
  side: PlayerSide
  items: InputGraphItem[]
  ariaLabel?: string
  emptyLabel?: string
  error?: string
  highlightMixups?: boolean
}

export function InputGraphView({ gameId, scheme, side, items, ariaLabel = 'Input graph', emptyLabel, error, highlightMixups = true }: InputGraphViewProps) {
  const displayItems = useMemo(() => getInputGraphDisplayItems(items), [items])
  if (error) return <p className="input-error">{error}</p>
  if (items.length === 0) return emptyLabel ? <p className="input-empty">{emptyLabel}</p> : null

  const context = { gameId, scheme, side }

  return <InputGraphRows
    items={displayItems}
    ariaLabel={ariaLabel}
    getItemHighlight={highlightMixups ? getGraphItemHighlight : undefined}
    getItemTitle={getGraphItemTitle}
    getBreak={getGraphChainItemBreak}
    getConnectorLabel={getGraphChainConnectorLabel}
    renderItem={(item) => renderGraphChainItem(item, context)}
  />
}

function getGraphItemHighlight(item: InputGraphDisplayItem) {
  return item.highlight
}

function getGraphItemTitle(item: InputGraphDisplayItem) {
  return item.title
}
