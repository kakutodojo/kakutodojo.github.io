import { preventNumberInputScroll } from '../prevent-number-input-scroll'
import { getPositiveInteger } from '../positive-integer'

type SpecialActionsProps = {
  actions: string[]
  waitFrames: number
  onWaitFramesChange: (frames: number) => void
  onAdd: (input: string) => void
}

export function SpecialActions({ actions, waitFrames, onWaitFramesChange, onAdd }: SpecialActionsProps) {
  return <section className="special-actions" aria-label="Special actions">
    <strong>Special actions</strong>
    <div className="special-action-controls">
      <div className="wait-action-controls">
        <button className="special-action-button" type="button" onClick={() => onAdd(`W${waitFrames}`)}>Add wait</button>
        <input className="wait-action" aria-label="Wait frames" type="number" min="1" step="1" value={waitFrames} onWheel={preventNumberInputScroll} onChange={(event) => onWaitFramesChange(getPositiveInteger(event.target.value))} />
        <span className="wait-frames-label">frames</span>
      </div>
      <div className="special-button-controls">
        {actions.map((action) => <button className="special-action-button" key={action} type="button" onClick={() => onAdd(action)}>Add {action.toLowerCase()}</button>)}
      </div>
    </div>
  </section>
}
