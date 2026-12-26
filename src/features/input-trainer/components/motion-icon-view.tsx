import { MOTION_SHAPE, type MotionIcon, type MotionShape } from '@/lib/motion-icons'

type ArrowTip = { x: number; y: number; angle: number }

type ShapeDrawing = {
  path: string
  tips: readonly ArrowTip[]
  rotation?: number
  // Mirroring reverses the arrows’ order.
  isSideless?: boolean
}

const ICON_CENTER = 12
const ICON_VIEWBOX_INSET = 1
const ICON_SIZE = ICON_CENTER + ICON_CENTER
const ICON_VIEWBOX_SIZE = ICON_SIZE - ICON_VIEWBOX_INSET - ICON_VIEWBOX_INSET
const MIRROR_TRANSFORM = `translate(${ICON_SIZE} 0) scale(-1 1) `
const ARROW_PATH = 'M2 12H16.4'
const ARROW_TIPS: readonly ArrowTip[] = [{ x: 22, y: ICON_CENTER, angle: 0 }]
const TIP_PATH = 'M0 0L-5.8 -4.4V4.4Z'

const DRAWINGS: Readonly<Record<MotionShape, ShapeDrawing>> = {
  [MOTION_SHAPE.QUARTER_CIRCLE]: { path: 'M2 20.5A15.6 12.7 0 0 0 17.6 7.6', tips: [{ x: 17.6, y: 2, angle: -90 }] },
  [MOTION_SHAPE.HALF_CIRCLE]: { path: 'M3.5 7.1A8.25 8.25 0 0 0 17.94 12.55', tips: [{ x: 20, y: 7.1, angle: -69.3 }] },
  [MOTION_SHAPE.HALF_CIRCLE_RETURN]: { path: 'M3.5 9.2A8.5 8.5 0 0 0 20.5 9.2H11.5', tips: [{ x: 5.9, y: 9.2, angle: 180 }] },
  [MOTION_SHAPE.FULL_CIRCLE]: { path: 'M20.5 12.74A8.5 7.76 0 1 1 15.7 5.75', tips: [{ x: 20.8, y: 8.5, angle: 28 }] },
  [MOTION_SHAPE.DRAGON_PUNCH]: { path: 'M2 3.5H13.5L4.2 19.8C10 21.6 15.8 18.6 17.9 12.4', tips: [{ x: 20.05, y: 7, angle: -68.3 }] },
  [MOTION_SHAPE.DOUBLE_DOWN]: { path: 'M6.4 2V16.4M17.6 2V16.4', tips: [{ x: 6.4, y: 22, angle: 90 }, { x: 17.6, y: 22, angle: 90 }] },
  [MOTION_SHAPE.DOUBLE_FORWARD]: { path: 'M2 6.4H16.4M2 17.6H16.4', tips: [{ x: 22, y: 6.4, angle: 0 }, { x: 22, y: 17.6, angle: 0 }] },
  [MOTION_SHAPE.DOUBLE_DOWN_FORWARD]: { path: 'M4.3 7.1H14.1M4.3 16.9H14.1', tips: [{ x: 19.7, y: 7.1, angle: 0 }, { x: 19.7, y: 16.9, angle: 0 }], rotation: 45 },
  [MOTION_SHAPE.BACK_FORWARD]: { path: 'M22 6.4H7.6M2 17.6H16.4', tips: [{ x: 2, y: 6.4, angle: 180 }, { x: 22, y: 17.6, angle: 0 }] },
  [MOTION_SHAPE.DOWN_UP]: { path: 'M6.4 2V16.4M17.6 22V7.6', tips: [{ x: 6.4, y: 22, angle: 90 }, { x: 17.6, y: 2, angle: -90 }], isSideless: true },
  [MOTION_SHAPE.CHARGE_BACK]: { path: 'M3.5 2V22M3.5 12H16.4', tips: ARROW_TIPS },
  [MOTION_SHAPE.CHARGE_DOWN]: { path: 'M2 20.5H22M12 20.5V7.6', tips: [{ x: 12, y: 2, angle: -90 }] },
  [MOTION_SHAPE.FORWARD]: { path: ARROW_PATH, tips: ARROW_TIPS },
  [MOTION_SHAPE.UP]: { path: ARROW_PATH, tips: ARROW_TIPS, rotation: -90 },
  [MOTION_SHAPE.DOWN]: { path: ARROW_PATH, tips: ARROW_TIPS, rotation: 90 },
  [MOTION_SHAPE.UP_FORWARD]: { path: ARROW_PATH, tips: ARROW_TIPS, rotation: -45 },
  [MOTION_SHAPE.DOWN_FORWARD]: { path: ARROW_PATH, tips: ARROW_TIPS, rotation: 45 },
  [MOTION_SHAPE.NEUTRAL]: { path: 'M12 7A5 5 0 1 0 12.01 7Z', tips: [] },
}

type MotionIconViewProps = {
  icon: MotionIcon
  isMirrored: boolean
}

export function MotionIconView({ icon: { shape, isFlipped = false, isHeld }, isMirrored }: MotionIconViewProps) {
  const { path, tips, rotation = 0, isSideless } = DRAWINGS[shape]
  const pointsLeft = !isSideless && isFlipped !== isMirrored

  return <>
    {isHeld && <span className="input-marker is-hold" aria-hidden="true" />}
    <svg className="motion-icon" data-shape={shape} data-points-left={pointsLeft} viewBox={`${ICON_VIEWBOX_INSET} ${ICON_VIEWBOX_INSET} ${ICON_VIEWBOX_SIZE} ${ICON_VIEWBOX_SIZE}`} aria-hidden="true">
      <g transform={`${pointsLeft ? MIRROR_TRANSFORM : ''}rotate(${rotation} ${ICON_CENTER} ${ICON_CENTER})`}>
        <path d={path} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        {tips.map(({ x, y, angle }) => <path key={`${x} ${y}`} d={TIP_PATH} transform={`translate(${x} ${y}) rotate(${angle})`} fill="currentColor" />)}
      </g>
    </svg>
  </>
}
