import { Trans, useLingui } from '@lingui/react'
import { formatFrameUnit } from '@/i18n/format'
import { MIN_WAIT_FRAMES, WAIT_PREFIX } from '@/lib/eddieinput-grammar'
import { preventNumberInputScroll } from '../prevent-number-input-scroll'
import { getPositiveInteger } from '../positive-integer'

type SpecialActionsProps = {
  actions: string[]
  waitFrames: number
  onWaitFramesChange: (frames: number) => void
  onAdd: (input: string) => void
}

export function SpecialActions({ actions, waitFrames, onWaitFramesChange, onAdd }: SpecialActionsProps) {
  const { i18n } = useLingui()
  return <section className="special-actions" aria-label={i18n.t('training.specialActions.title')}>
    <strong><Trans id="training.specialActions.title" /></strong>
    <div className="special-action-controls">
      <div className="wait-action-controls">
        <button className="special-action-button" type="button" onClick={() => onAdd(`${WAIT_PREFIX}${waitFrames}`)}><Trans id="training.specialActions.addWait" /></button>
        <input className="wait-action" aria-label={i18n.t('training.specialActions.waitFrames')} type="number" min={MIN_WAIT_FRAMES} value={waitFrames} onWheel={preventNumberInputScroll} onChange={(event) => onWaitFramesChange(getPositiveInteger(event.target.value))} />
        <span className="wait-frames-label">{formatFrameUnit(i18n, waitFrames)}</span>
      </div>
      <div className="special-button-controls">
        {actions.map((action) => <button className="special-action-button" key={action} type="button" onClick={() => onAdd(action)}>{i18n.t('training.specialActions.addAction', { action })}</button>)}
      </div>
    </div>
  </section>
}
