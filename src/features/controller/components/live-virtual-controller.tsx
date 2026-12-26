import { Trans, useLingui } from '@lingui/react'
import { memo, useState, type CSSProperties } from 'react'
import { AXIS_NEUTRAL } from '@/engine'
import { resolveRaw2DDirection } from '@/engine/implementations/2d/directional-controls'
import { DEFAULT_2D_DIRECTIONAL_INPUT, DIRECTION_AXIS, DIRECTION_STEP_VECTOR, NUMPAD_DIRECTION_STEPS, type SignFacing } from '@/engine/implementations/2d/directions'
import { ACTION_STYLE_SURFACE, getActionControllerStyleClass, getActionStyleClass } from '@/lib/action-style-class'
import type { InputScheme } from '@/features/training/types'
import { DIRECTION_DISPLAY_STYLE, type DirectionDisplayStyle } from '../direction-display-style'
import { getDirectionDisplay } from '../direction-notation'
import type { LiveInput } from '../input-recorder'

type StickPosition = typeof DIRECTION_STEP_VECTOR[keyof typeof DIRECTION_STEP_VECTOR]
type DirectionTrail = { id: number; from: StickPosition; to: StickPosition }
type TrailState = { last: StickPosition; nextId: number; trails: readonly DirectionTrail[] }

const HELD_CLASS_SUFFIX = ' is-held'
const PAD_CENTER = 2
const GATE_RADIUS = 50
const GATE_DIAMETER = GATE_RADIUS + GATE_RADIUS
const GATE_CORNER_REACH = 35
const TRAIL_LIMIT = 6
const GATE_STYLE = {
  '--gate-edge-reach': `${GATE_RADIUS}%`,
  '--gate-corner-reach': `${GATE_CORNER_REACH}%`,
} as CSSProperties

const STICK_POSITIONS: readonly StickPosition[] = [...NUMPAD_DIRECTION_STEPS.values()].map((step) => DIRECTION_STEP_VECTOR[step])

function isDiagonal({ x, y }: StickPosition) {
  return x !== AXIS_NEUTRAL && y !== AXIS_NEUTRAL
}

function isSamePosition(first: StickPosition, second: StickPosition) {
  return first.x === second.x && first.y === second.y
}

function toDirection({ x, y }: StickPosition) {
  return { [DIRECTION_AXIS.HORIZONTAL]: x, [DIRECTION_AXIS.VERTICAL]: y }
}

function getGatePoint(position: StickPosition) {
  const reach = isDiagonal(position) ? GATE_CORNER_REACH : GATE_RADIUS
  return { x: GATE_RADIUS + position.x * reach, y: GATE_RADIUS - position.y * reach }
}

function DirectionTrails({ position }: { position: StickPosition }) {
  const [{ last, nextId, trails }, setState] = useState<TrailState>({ last: { x: AXIS_NEUTRAL, y: AXIS_NEUTRAL }, nextId: 0, trails: [] })
  if (!isSamePosition(last, position)) {
    setState({ last: position, nextId: nextId + 1, trails: [...trails, { id: nextId, from: last, to: position }].slice(-TRAIL_LIMIT) })
  }
  return trails.map(({ id, from, to }) => {
    const [start, end] = [getGatePoint(from), getGatePoint(to)]
    return <svg key={id} className="live-gate-trail" viewBox={`0 0 ${GATE_DIAMETER} ${GATE_DIAMETER}`} aria-hidden="true"
      onAnimationEnd={() => setState((current) => ({ ...current, trails: current.trails.filter((trail) => trail.id !== id) }))}>
      <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} />
    </svg>
  })
}

function DirectionPad({ position, symbols }: { position: StickPosition; symbols: readonly string[] }) {
  return <div className="live-pad">
    {STICK_POSITIONS.map((candidate, index) => (
      <span
        key={index}
        className={`live-pad-direction${isSamePosition(candidate, position) ? HELD_CLASS_SUFFIX : ''}`}
        style={{ gridColumn: PAD_CENTER + candidate.x, gridRow: PAD_CENTER - candidate.y }}
      >{symbols[index]}</span>
    ))}
  </div>
}

function DirectionStick({ position, symbol, hasGate }: { position: StickPosition; symbol: string; hasGate: boolean }) {
  const isHeld = position.x !== AXIS_NEUTRAL || position.y !== AXIS_NEUTRAL
  const style = { '--stick-x': position.x, '--stick-y': -position.y } as CSSProperties
  return <div className={`live-stick${hasGate ? ' has-gate' : ''}${isHeld ? HELD_CLASS_SUFFIX : ''}`} style={hasGate ? GATE_STYLE : undefined}>
    {hasGate && <>
      {STICK_POSITIONS.map((candidate, index) => {
        const point = getGatePoint(candidate)
        return <i key={index} style={{ left: `${point.x}%`, top: `${point.y}%` }} />
      })}
      <DirectionTrails position={position} />
    </>}
    <span className={isDiagonal(position) ? 'is-diagonal' : undefined} style={style}>{hasGate ? null : symbol}</span>
  </div>
}

type LiveVirtualControllerProps = {
  gameId: string
  scheme: InputScheme
  facing: SignFacing
  input: LiveInput
  directionStyle: DirectionDisplayStyle
  showHeading?: boolean
}

export const LiveVirtualController = memo(function LiveVirtualController({ gameId, scheme, facing, input, directionStyle, showHeading }: LiveVirtualControllerProps) {
  const { i18n } = useLingui()
  const direction = resolveRaw2DDirection(input.controls, DEFAULT_2D_DIRECTIONAL_INPUT, facing)
  const position: StickPosition = { x: direction[DIRECTION_AXIS.HORIZONTAL] ?? AXIS_NEUTRAL, y: direction[DIRECTION_AXIS.VERTICAL] ?? AXIS_NEUTRAL }
  const display = getDirectionDisplay(direction, facing, scheme.directionNotation)
  const styleId = scheme.styleId ?? scheme.id

  return <section className={`live-controller ${getActionControllerStyleClass(gameId, styleId)}`} aria-label={i18n.t('controller.live.title')}>
    {showHeading && <h2><Trans id="controller.live.title" /></h2>}
    <div className="live-directions" role="img" aria-label={display.label}>
      {directionStyle === DIRECTION_DISPLAY_STYLE.PAD
        ? <DirectionPad position={position} symbols={STICK_POSITIONS.map((candidate) => getDirectionDisplay(toDirection(candidate), facing, scheme.directionNotation).symbol)} />
        : <DirectionStick position={position} symbol={display.symbol} hasGate={directionStyle === DIRECTION_DISPLAY_STYLE.GATE} />}
    </div>
    <div className="controller-button-grid">
      {scheme.actions.map((action) => (
        <span key={action} className={`input-action-button live-button ${getActionStyleClass(ACTION_STYLE_SURFACE.action, gameId, styleId, action)}${input.buttons.includes(action) ? HELD_CLASS_SUFFIX : ''}`}>{action}</span>
      ))}
    </div>
  </section>
})
