import type { I18n } from '@lingui/core'
import { Trans, useLingui } from '@lingui/react'
import { useCallback, useRef, type CSSProperties } from 'react'
import type { SignFacing } from '@/engine/implementations/2d/directions'
import type { ButtonWindow } from '@/engine/observers/input-analysis'
import { getSourceLabel } from '@/features/controller/bindings'
import { getDirectionDisplay } from '@/features/controller/direction-notation'
import type { ControllerNotation, InputScheme } from '@/features/training/types'
import { formatFrames, formatMilliseconds } from '@/i18n/format'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '@/lib/action-style-class'
import { PRESS_RECORDING_LIMIT_SECONDS, type RawInputTimeline, type TimelineBar } from '../raw-inputs'
import type { AttemptEvidence } from '../session-diagnosis'

type TimelineMarker = AttemptEvidence & { label: string }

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
  buttonWindows?: readonly ButtonWindow[]
  evidenceMarker?: TimelineMarker
}

const RULER_STEP_FRAMES = 5
const POST_MOVE_VIEW_SHARE = 0.4
const SCROLL_TOLERANCE_PX = 1
const EVIDENCE_CONTEXT_COLUMNS = 1
const FIRST_TIMELINE_FRAME = 1

function getSpanStyle({ start, length }: { start: number; length: number }): CSSProperties {
  return { '--start': start, '--length': length } as CSSProperties
}

function getBarLabels({ durationMs, isCarriedOver, isHeldPastLimit }: TimelineBar, i18n: I18n): { duration?: string; title?: string } {
  if (isCarriedOver) return {}
  if (isHeldPastLimit) {
    return {
      duration: i18n.t('inputTrainer.timeline.heldOverLimit', { seconds: PRESS_RECORDING_LIMIT_SECONDS }),
      title: i18n.t('inputTrainer.timeline.heldOverLimitTitle', { seconds: PRESS_RECORDING_LIMIT_SECONDS }),
    }
  }
  if (durationMs === undefined) return {}
  const duration = formatMilliseconds(i18n, durationMs)
  return { duration, title: duration }
}

function isAtPosition(element: HTMLElement, left: number): boolean {
  // Browsers clamp scrolling as content shrinks.
  const reachableLeft = Math.min(left, element.scrollWidth - element.clientWidth)
  return Math.abs(element.scrollLeft - reachableLeft) <= SCROLL_TOLERANCE_PX
}

export function RawInputTimelineView({ gameId, scheme, facing, timeline, attemptStartMs, controllerNotation, timing, inputDelayFrames, addsInputDelay, onInputDelayChange, buttonWindows = [], evidenceMarker }: RawInputTimelineViewProps) {
  const { startTick, moveFrameCount, reads, sources, hasPolledSource } = timeline
  const { i18n } = useLingui()
  const windows = buttonWindows.flatMap(({ stage, referenceTick, minOffset, maxOffset }) => {
    const start = Math.max(0, referenceTick + minOffset - startTick)
    const endFrame = referenceTick + maxOffset - startTick + FIRST_TIMELINE_FRAME
    return endFrame > start ? [{ stage, start, endFrame, length: endFrame - start }] : []
  })
  const frameCount = Math.max(timeline.frameCount, ...windows.map(({ endFrame }) => endFrame))
  const evidenceStart = evidenceMarker && evidenceMarker.startTick - startTick
  const lastAutoScroll = useRef<{ element: HTMLElement; left: number } | null>(null)
  const scrollToMove = useCallback((element: HTMLDivElement | null) => {
    if (!element) return
    const last = lastAutoScroll.current
    if (last?.element === element && !isAtPosition(element, last.left)) return
    const labelWidth = element.querySelector('dt')?.offsetWidth ?? 0
    const gridWidth = element.scrollWidth - labelWidth
    const visibleWidth = element.clientWidth - labelWidth
    const columnWidth = gridWidth / frameCount
    const moveLeft = columnWidth * moveFrameCount - visibleWidth * (1 - POST_MOVE_VIEW_SHARE)
    const evidenceLeft = evidenceStart === undefined ? Infinity : columnWidth * (evidenceStart - EVIDENCE_CONTEXT_COLUMNS)
    element.scrollLeft = Math.min(moveLeft, evidenceLeft)
    lastAutoScroll.current = { element, left: element.scrollLeft }
  }, [evidenceStart, frameCount, moveFrameCount])

  if (sources.length === 0 && windows.length === 0) return null
  const allBars = sources.flatMap(({ bars }) => bars)
  const hasCarriedBars = allBars.some(({ isCarriedOver }) => isCarriedOver)
  const hasAfterMoveBars = allBars.some(({ afterLength }) => afterLength > 0)
  const hasHeldPastLimitBars = allBars.some(({ isHeldPastLimit }) => isHeldPastLimit)
  const delay = formatFrames(i18n, inputDelayFrames)
  const delayNote = addsInputDelay
    ? i18n.t('inputTrainer.timeline.delayedBarHelp', { delay })
    : i18n.t('inputTrainer.timeline.barHelp', { delay })
  const notes = [
    i18n.t('inputTrainer.timeline.columnHelp'),
    ...(windows.length > 0 ? [i18n.t('inputTrainer.timeline.buttonWindowHelp')] : []),
    ...(evidenceMarker ? [i18n.t('inputTrainer.timeline.evidenceMarkerHelp')] : []),
    ...(inputDelayFrames > 0 ? [delayNote] : []),
    ...(hasCarriedBars ? [i18n.t('inputTrainer.timeline.fadedBarHelp')] : []),
    ...(hasAfterMoveBars ? [i18n.t('inputTrainer.timeline.afterMoveHelp')] : []),
    ...(hasHeldPastLimitBars ? [i18n.t('inputTrainer.timeline.heldOverLimitHelp', { seconds: PRESS_RECORDING_LIMIT_SECONDS })] : []),
    ...(hasPolledSource ? [i18n.t('inputTrainer.timeline.gamepadPrecisionHelp')] : []),
  ]
  return <section className="raw-inputs" aria-label={i18n.t('inputTrainer.timeline.title')}>
    <h3><Trans id="inputTrainer.timeline.title" /></h3>
    {inputDelayFrames > 0 && <label className="checkbox-setting">
      <input type="checkbox" checked={addsInputDelay} onChange={(event) => onInputDelayChange(event.target.checked)} />
      {i18n.t('inputTrainer.timeline.addInputDelay', { delay })}
    </label>}
    <div key={attemptStartMs} ref={scrollToMove} className="raw-inputs-scroll" role="region" aria-label={i18n.t('inputTrainer.timeline.scrollArea')} tabIndex={0}>
      <dl style={{ '--columns': frameCount } as CSSProperties}>
        <div>
          <dt><Trans id="inputTrainer.timeline.gameRow" /></dt>
          <dd>
            {windows.map(({ stage, start, endFrame, length }) => {
              const label = i18n.t('inputTrainer.timeline.buttonWindow', { start: start + FIRST_TIMELINE_FRAME, end: endFrame })
              return <span key={stage} className="raw-inputs-button-window" style={getSpanStyle({ start, length })} role="img" aria-label={label} title={label} />
            })}
            {evidenceMarker && <span
              className="raw-inputs-marker"
              data-tone={evidenceMarker.tone}
              style={getSpanStyle({ start: evidenceMarker.startTick - startTick, length: evidenceMarker.endTick - evidenceMarker.startTick + 1 })}
              role="img"
              aria-label={evidenceMarker.label}
              title={evidenceMarker.label}
            />}
            {Array.from({ length: Math.floor(frameCount / RULER_STEP_FRAMES) }, (_, index) => (index + FIRST_TIMELINE_FRAME) * RULER_STEP_FRAMES).map((frame) => <span key={frame} className="raw-inputs-frame" style={getSpanStyle({ start: frame - FIRST_TIMELINE_FRAME, length: 1 })}>{frame}</span>)}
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
            {bars.map((bar, index) => {
              const { length, afterLength, isCarriedOver, isHeldPastLimit } = bar
              const { duration, title } = getBarLabels(bar, i18n)
              return <span
                key={index}
                className="raw-inputs-bar"
                data-carried={isCarriedOver}
                data-after={afterLength > 0}
                data-limit={isHeldPastLimit}
                style={{ ...getSpanStyle(bar), '--active-length': length - afterLength } as CSSProperties}
                title={title}
              >
                {afterLength > 0 && <span className="raw-inputs-after" aria-hidden="true" />}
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
