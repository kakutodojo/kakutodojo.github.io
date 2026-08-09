import type { InputHistoryOrder, InputScheme, InputSection, PlayerSide } from '../types'
import { CollapsiblePanel } from './collapsible-panel'
import { PlaybackHistoryContent } from './playback-history-content'

type PlaybackHistoryProps = {
  gameId: string
  scheme: InputScheme
  sections: InputSection[]
  macros: Record<string, string>
  side: PlayerSide
  order: InputHistoryOrder
  defaultOpen?: boolean
  sectionNumberOffset?: number
  showSectionNumber?: boolean
}

export function PlaybackHistory({ gameId, scheme, sections, macros, side, order, defaultOpen = true, sectionNumberOffset = 0, showSectionNumber = true }: PlaybackHistoryProps) {
  return <CollapsiblePanel className="playback-history" summary="Input history" defaultOpen={defaultOpen}>
    {(isOpen) => isOpen && <PlaybackHistoryContent gameId={gameId} scheme={scheme} sections={sections} macros={macros} side={side} order={order} sectionNumberOffset={sectionNumberOffset} showSectionNumber={showSectionNumber} />}
  </CollapsiblePanel>
}
