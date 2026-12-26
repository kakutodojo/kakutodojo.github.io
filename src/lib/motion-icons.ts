import { NEUTRAL_NUMPAD_DIRECTION } from '@/engine/implementations/2d/directions'
import { getHeldInput } from './eddieinput-grammar'

export const MOTION_SHAPE = {
  QUARTER_CIRCLE: 'quarter-circle',
  HALF_CIRCLE: 'half-circle',
  HALF_CIRCLE_RETURN: 'half-circle-return',
  FULL_CIRCLE: 'full-circle',
  DRAGON_PUNCH: 'dragon-punch',
  DOUBLE_DOWN: 'double-down',
  DOUBLE_FORWARD: 'double-forward',
  DOUBLE_DOWN_FORWARD: 'double-down-forward',
  BACK_FORWARD: 'back-forward',
  DOWN_UP: 'down-up',
  CHARGE_BACK: 'charge-back',
  CHARGE_DOWN: 'charge-down',
  FORWARD: 'forward',
  UP: 'up',
  DOWN: 'down',
  UP_FORWARD: 'up-forward',
  DOWN_FORWARD: 'down-forward',
  NEUTRAL: 'neutral',
} as const

export type MotionShape = typeof MOTION_SHAPE[keyof typeof MOTION_SHAPE]

export type MotionIcon = {
  shape: MotionShape
  isFlipped?: boolean
  isHeld?: boolean
}

type MotionDirection = { id: string; isHeld: boolean }

const MOTION_ICONS: ReadonlyMap<string, MotionIcon> = new Map<string, MotionIcon>([
  ['236', { shape: MOTION_SHAPE.QUARTER_CIRCLE }],
  ['214', { shape: MOTION_SHAPE.QUARTER_CIRCLE, isFlipped: true }],
  ['41236', { shape: MOTION_SHAPE.HALF_CIRCLE }],
  ['63214', { shape: MOTION_SHAPE.HALF_CIRCLE, isFlipped: true }],
  ['412364', { shape: MOTION_SHAPE.HALF_CIRCLE_RETURN }],
  ['632146', { shape: MOTION_SHAPE.HALF_CIRCLE_RETURN, isFlipped: true }],
  ['6248', { shape: MOTION_SHAPE.FULL_CIRCLE }],
  ['4268', { shape: MOTION_SHAPE.FULL_CIRCLE, isFlipped: true }],
  ['623', { shape: MOTION_SHAPE.DRAGON_PUNCH }],
  ['421', { shape: MOTION_SHAPE.DRAGON_PUNCH, isFlipped: true }],
  ['22', { shape: MOTION_SHAPE.DOUBLE_DOWN }],
  ['66', { shape: MOTION_SHAPE.DOUBLE_FORWARD }],
  ['44', { shape: MOTION_SHAPE.DOUBLE_FORWARD, isFlipped: true }],
  ['33', { shape: MOTION_SHAPE.DOUBLE_DOWN_FORWARD }],
  ['11', { shape: MOTION_SHAPE.DOUBLE_DOWN_FORWARD, isFlipped: true }],
  ['46', { shape: MOTION_SHAPE.BACK_FORWARD }],
  ['64', { shape: MOTION_SHAPE.BACK_FORWARD, isFlipped: true }],
  ['28', { shape: MOTION_SHAPE.DOWN_UP }],
  [`${getHeldInput('4')}6`, { shape: MOTION_SHAPE.CHARGE_BACK }],
  [`${getHeldInput('2')}8`, { shape: MOTION_SHAPE.CHARGE_DOWN }],
  ['1', { shape: MOTION_SHAPE.DOWN_FORWARD, isFlipped: true }],
  ['2', { shape: MOTION_SHAPE.DOWN }],
  ['3', { shape: MOTION_SHAPE.DOWN_FORWARD }],
  ['4', { shape: MOTION_SHAPE.FORWARD, isFlipped: true }],
  [NEUTRAL_NUMPAD_DIRECTION, { shape: MOTION_SHAPE.NEUTRAL }],
  ['6', { shape: MOTION_SHAPE.FORWARD }],
  ['7', { shape: MOTION_SHAPE.UP_FORWARD, isFlipped: true }],
  ['8', { shape: MOTION_SHAPE.UP }],
  ['9', { shape: MOTION_SHAPE.UP_FORWARD }],
])

const SHORTEST_CURVE = 3
const ICON_COST = 2
const SHARED_DIRECTION_COST = 1

type Split = { icons: MotionIcon[]; cost: number }

function findIcon(directions: readonly MotionDirection[]): MotionIcon | undefined {
  const icon = MOTION_ICONS.get(directions.map(({ id, isHeld }) => isHeld ? getHeldInput(id) : id).join(''))
  const [first] = directions
  if (icon || directions.length !== 1 || !first?.isHeld) return icon
  const heldIcon = MOTION_ICONS.get(first.id)
  return heldIcon && { ...heldIcon, isHeld: true }
}

function findCheapest(splits: readonly Split[]): Split | undefined {
  return splits.reduce<Split | undefined>((best, split) => best && best.cost <= split.cost ? best : split, undefined)
}

// Curves can share a direction: 2141236 = 214 + 41236.
export function getMotionIcons(directions: readonly MotionDirection[]): MotionIcon[] | undefined {
  const splits: (Split | undefined)[] = []
  const curveSplits: (Split | undefined)[] = []
  splits[directions.length] = { icons: [], cost: 0 }

  for (let start = directions.length - 1; start >= 0; start -= 1) {
    const options: Split[] = []
    const curveOptions: Split[] = []
    for (let end = directions.length; end > start; end -= 1) {
      const icon = findIcon(directions.slice(start, end))
      if (!icon) continue
      const isCurve = end - start >= SHORTEST_CURVE
      const rests = [{ rest: splits[end], cost: ICON_COST }]
      if (isCurve) rests.push({ rest: curveSplits[end - 1], cost: ICON_COST + SHARED_DIRECTION_COST })
      for (const { rest, cost } of rests) {
        if (!rest) continue
        const split = { icons: [icon, ...rest.icons], cost: rest.cost + cost }
        options.push(split)
        if (isCurve) curveOptions.push(split)
      }
    }
    splits[start] = findCheapest(options)
    curveSplits[start] = findCheapest(curveOptions)
  }

  return splits[0]?.icons
}
