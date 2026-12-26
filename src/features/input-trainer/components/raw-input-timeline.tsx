import { Trans, useLingui } from '@lingui/react'
import type { CSSProperties } from 'react'
import type { SignFacing } from '@/engine/implementations/2d/directions'
import { getSourceLabel } from '@/features/controller/bindings'
import { getDirectionDisplay } from '@/features/controller/direction-notation'
import type { ControllerNotation, InputScheme } from '@/features/training/types'
import { formatFrames, formatMilliseconds } from '@/i18n/format'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '@/lib/action-style-class'
import type { RawInputTimeline } from '../raw-inputs'

type RawInputTimelineViewProps = {
  gameId: string
  scheme: InputScheme
  facing: SignFacing
  timeline: RawInputTimeline
  attemptStartMs: number
  controllerNotation: ControllerNotation
  timing: readonly string[]
  inputDelayFrames: number
  addsInputDelay: boolean
  onInputDelayChange: (addsInputDelay: boolean) => void
}

const RULER_STEP_FRAMES = 5

function scrollToEnd(element: HTMLDivElement | null) {
  if (element) element.scrollLeft = element.scrollWidth
}

function getSpanStyle({ start, length }: { start: number; length: number }): CSSProperties {
  return { '--start': start, '--length': length } as CSSProperties
}

export function RawInputTimelineView({ gameId, scheme, facing, timeline, attemptStartMs, controllerNotation, timing, inputDelayFrames, addsInputDelay, onInputDelayChange }: RawInputTimelineViewProps) {
  const { frameCount, reads, sources, hasPolledSource } = timeline
  const { i18n } = useLingui()
  if (sources.length === 0) return null
  const hasCarriedBars = sources.some(({ bars }) => bars.some(({ isCarriedOver }) => isCarriedOver))
  const delay = formatFrames(i18n, inputDelayFrames)
  const delayNote = addsInputDelay
    ? i18n.t('inputTrainer.timeline.delayedBarHelp', { delay })
    : i18n.t('inputTrainer.timeline.barHelp', { delay })
  const notes = [
    i18n.t('inputTrainer.timeline.columnHelp'),
    ...(inputDelayFrames > 0 ? [delayNote] : []),
    ...(hasCarriedBars ? [i18n.t('inputTrainer.timeline.fadedBarHelp')] : []),
    ...(hasPolledSource ? [i18n.t('inputTrainer.timeline.gamepadPrecisionHelp')] : []),
  ]
  return <section className="raw-inputs" aria-label={i18n.t('inputTrainer.timeline.title')}>
    <h3><Trans id="inputTrainer.timeline.title" /></h3>
    {inputDelayFrames > 0 && <label className="checkbox-setting">
      <input type="checkbox" checked={addsInputDelay} onChange={(event) => onInputDelayChange(event.target.checked)} />
      {i18n.t('inputTrainer.timeline.addInputDelay', { delay })}
    </label>}
    <div key={attemptStartMs} ref={scrollToEnd} className="raw-inputs-scroll" role="region" aria-label={i18n.t('inputTrainer.timeline.scrollArea')} tabIndex={0}>
      <dl style={{ '--columns': frameCount } as CSSProperties}>
        <div>
          <dt><Trans id="inputTrainer.timeline.gameRow" /></dt>
          <dd>
            {Array.from({ length: Math.floor(frameCount / RULER_STEP_FRAMES) }, (_, index) => (index + 1) * RULER_STEP_FRAMES).map((frame) => <span key={frame} className="raw-inputs-frame" style={getSpanStyle({ start: frame - 1, length: 1 })}>{frame}</span>)}
            {reads.map(({ startTick, direction, pressed, ...span }) => {
              const display = direction && getDirectionDisplay(direction, facing, scheme.directionNotation)
              return <span key={startTick} className="raw-inputs-read" style={getSpanStyle(span)}>
                {display && <span role="img" aria-label={display.label} title={display.label}>{display.symbol}</span>}
                {pressed.map((action) => <span key={action} className={`action ${getActionStyleClass(ACTION_STYLE_SURFACE.action, gameId, scheme.styleId ?? scheme.id, action)}`}>{action}</span>)}
              </span>
            })}
          </dd>
        </div>
        {sources.map(({ sourceId, bars }) => <div key={sourceId}>
          <dt>{getSourceLabel(sourceId, controllerNotation, i18n)}</dt>
          <dd>
            {bars.map(({ durationMs, isCarriedOver, ...span }, index) => {
              const duration = durationMs === undefined || isCarriedOver ? undefined : formatMilliseconds(i18n, durationMs)
              return <span key={index} className="raw-inputs-bar" data-carried={isCarriedOver} style={getSpanStyle(span)} title={duration}>
                {duration && <span className="raw-inputs-duration">{duration}</span>}
              </span>
            })}
          </dd>
        </div>)}
      </dl>
    </div>
    {timing.length > 0 && <ul aria-label={i18n.t('inputTrainer.timingStats.title')}>{timing.map((text, index) => <li key={index}>{text}</li>)}</ul>}
    <p>{notes.join(' ')}</p>
  </section>
}
