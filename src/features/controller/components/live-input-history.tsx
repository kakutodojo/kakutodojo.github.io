import { Trans, useLingui } from '@lingui/react'
import type { SignFacing } from '@/engine/implementations/2d/directions'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '@/lib/action-style-class'
import type { InputScheme } from '@/features/training/types'
import { getDirectionDisplay } from '../direction-notation'
import type { InputRuns } from '../input-recorder'

const MAX_DISPLAYED_FRAMES = 99

type LiveInputHistoryProps = {
  gameId: string
  scheme: InputScheme
  facing: SignFacing
  runs: InputRuns
}

export function LiveInputHistory({ gameId, scheme, facing, runs }: LiveInputHistoryProps) {
  const { i18n } = useLingui()
  return <section className="input-history live-input-history" aria-label={i18n.t('controller.history.title')}>
    <h2><Trans id="controller.history.title" /></h2>
    {runs.length === 0 ? <p className="input-empty"><Trans id="controller.history.empty" /></p> : <ol>
      {[...runs].reverse().map(({ startTick, direction, held, frames }) => {
        const { symbol, label } = getDirectionDisplay(direction, facing, scheme.directionNotation)
        return <li key={startTick}>
          <span className="history-frames">{frames > MAX_DISPLAYED_FRAMES ? `${MAX_DISPLAYED_FRAMES}+` : frames}F</span>
          <span className="history-direction" role="img" aria-label={label} title={label}>{symbol}</span>
          <span className="history-actions">
            {held.map((action) => <span key={action} className={`action ${getActionStyleClass(ACTION_STYLE_SURFACE.action, gameId, scheme.styleId ?? scheme.id, action)}`}>{action}</span>)}
          </span>
        </li>
      })}
    </ol>}
  </section>
}
