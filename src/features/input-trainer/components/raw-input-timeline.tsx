import type { CSSProperties } from 'react'
import type { SignFacing } from '@/engine/implementations/2d/directions'
import { getSourceLabel } from '@/features/controller/bindings'
import { getDirectionDisplay } from '@/features/controller/direction-notation'
import type { ControllerNotation, InputScheme } from '@/features/training/types'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '@/lib/action-style-class'
import { formatFrames, formatMilliseconds } from '../drill-feedback'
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

const RAW_INPUTS_TITLE = 'Keys and buttons'
const RULER_STEP_FRAMES = 5

function scrollToEnd(element: HTMLDivElement | null) {
  if (element) element.scrollLeft = element.scrollWidth
}

function getSpanStyle({ start, length }: { start: number; length: number }): CSSProperties {
  return { '--start': start, '--length': length } as CSSProperties
}

export function RawInputTimelineView({ gameId, scheme, facing, timeline, attemptStartMs, controllerNotation, timing, inputDelayFrames, addsInputDelay, onInputDelayChange }: RawInputTimelineViewProps) {
  const { frameCount, reads, sources, hasPolledSource } = timeline
  if (sources.length === 0) return null
  const hasCarriedBars = sources.some(({ bars }) => bars.some(({ isCarriedOver }) => isCarriedOver))
  return <section className="raw-inputs" aria-label={RAW_INPUTS_TITLE}>
    <h3>{RAW_INPUTS_TITLE}</h3>
    {inputDelayFrames > 0 && <label className="checkbox-setting">
      <input type="checkbox" checked={addsInputDelay} onChange={(event) => onInputDelayChange(event.target.checked)} />
      Add the input delay ({formatFrames(inputDelayFrames)})
    </label>}
    <div key={attemptStartMs} ref={scrollToEnd} className="raw-inputs-scroll" role="region" aria-label="Scrollable frame timeline" tabIndex={0}>
      <dl style={{ '--columns': frameCount } as CSSProperties}>
        <div>
          <dt>Game</dt>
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
          <dt>{getSourceLabel(sourceId, controllerNotation)}</dt>
          <dd>
            {bars.map(({ durationMs, isCarriedOver, ...span }, index) => {
              const duration = durationMs === undefined || isCarriedOver ? undefined : formatMilliseconds(durationMs)
              return <span key={index} className="raw-inputs-bar" data-carried={isCarriedOver} style={getSpanStyle(span)} title={duration}>
                {duration && <span className="raw-inputs-duration">{duration}</span>}
              </span>
            })}
          </dd>
        </div>)}
      </dl>
    </div>
    {timing.length > 0 && <ul aria-label="Timing between inputs">{timing.map((text, index) => <li key={index}>{text}</li>)}</ul>}
    <p>One column is one frame. {inputDelayFrames > 0 && (addsInputDelay
      ? `Each bar is moved ${formatFrames(inputDelayFrames)} later, to where the game read it. `
      : `Each bar starts when you pressed. The game reads it ${formatFrames(inputDelayFrames)} later. `)}{hasCarriedBars && 'A faded bar began before this attempt. '}{hasPolledSource && 'Browsers report a pad once per screen refresh, so its times are less exact than those of a keyboard.'}</p>
  </section>
}
