import { useLingui } from '@lingui/react'
import { useMemo } from 'react'
import { InputError } from './input-error'
import { getGraphChainConnectorLabel, getGraphChainItemBreak, InputGraphRows, renderGraphChainItem } from './input-graph-rows'
import type { InputGraphItem } from '../input-graph'
import { getInputGraphDisplayItems } from '../input-graph-display'
import type { InputScheme, PlayerSide } from '../types'

type InputGraphViewProps = {
  gameId: string
  scheme: InputScheme
  side: PlayerSide
  items: InputGraphItem[]
  ariaLabel?: string
  emptyLabel?: string
  error?: unknown
  highlightMixups?: boolean
}

export function InputGraphView({ gameId, scheme, side, items, ariaLabel, emptyLabel, error, highlightMixups = true }: InputGraphViewProps) {
  const { i18n } = useLingui()
  const displayItems = useMemo(() => getInputGraphDisplayItems(items), [items])
  if (error !== undefined) return <InputError error={error} />
  if (items.length === 0) return emptyLabel ? <p className="input-empty">{emptyLabel}</p> : null

  const context = { gameId, scheme, side }

  return <InputGraphRows
    items={displayItems}
    ariaLabel={ariaLabel ?? i18n.t('training.preview.graphTitle')}
    getItemHighlight={highlightMixups ? (item) => item.highlight : undefined}
    getItemTitle={(item) => item.title}
    getBreak={getGraphChainItemBreak}
    getConnectorLabel={(item) => getGraphChainConnectorLabel(item, i18n)}
    renderItem={(item) => renderGraphChainItem(item, context)}
  />
}
