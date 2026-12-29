import { Trans, useLingui } from '@lingui/react'
import { memo, type CSSProperties } from 'react'
import type { SignFacing } from '@/engine/implementations/2d/directions'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '@/lib/action-style-class'
import type { InputScheme } from '@/features/training/types'
import { getDirectionDisplay } from '../direction-notation'
import type { InputRuns } from '../input-recorder'

const MAX_DISPLAYED_FRAMES = 99

type HistoryRowProps = {
  gameId: string
  scheme: InputScheme
  facing: SignFacing
} & Pick<InputRuns[number], 'direction' | 'held' | 'frames'>

const HistoryRow = memo(function HistoryRow({ gameId, scheme, facing, direction, held, frames }: HistoryRowProps) {
  const { symbol, label } = getDirectionDisplay(direction, facing, scheme.directionNotation)
  return <li>
    <span className="history-frames">{frames > MAX_DISPLAYED_FRAMES ? `${MAX_DISPLAYED_FRAMES}+` : frames}F</span>
    <span className="history-direction" role="img" aria-label={label} title={label}>{symbol}</span>
    <span className="history-actions">
      {held.map((action) => <span key={action} className={`action ${getActionStyleClass(ACTION_STYLE_SURFACE.action, gameId, scheme.styleId ?? scheme.id, action)}`}>{action}</span>)}
    </span>
  </li>
})

type LiveInputHistoryProps = {
  gameId: string
  scheme: InputScheme
  facing: SignFacing
  runs: InputRuns
  label?: string
  visibleRows: number
}

export const LiveInputHistory = memo(function LiveInputHistory({ gameId, scheme, facing, runs, label, visibleRows }: LiveInputHistoryProps) {
  const { i18n } = useLingui()
  return <section className="input-history live-input-history" aria-label={i18n.t('controller.history.title')}>
    <div className="live-input-history-header">
      <h2><Trans id="controller.history.title" /></h2>
      {label && <p className="live-input-history-label">{label}</p>}
    </div>
    {runs.length === 0 ? <p className="input-empty"><Trans id="controller.history.empty" /></p> : <ol style={{ '--history-rows': visibleRows } as CSSProperties}>
      {[...runs].reverse().map(({ startTick, direction, held, frames }) => <HistoryRow key={startTick} gameId={gameId} scheme={scheme} facing={facing} direction={direction} held={held} frames={frames} />)}
    </ol>}
  </section>
})
