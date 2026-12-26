import { Fragment } from 'react'
import { MotionGroupChips } from '@/features/training/components/compact-input-view'
import type { InputScheme } from '@/features/training/types'
import { DRILL_SIDE, DRILL_SIDES, type DrillSide } from '../drill-options'
import type { InputOption } from '../input-tokens'
import { MotionIconView } from './motion-icon-view'

type StageInputProps = {
  gameId: string
  scheme: InputScheme
  side: DrillSide
  options: readonly InputOption[]
}

export function StageInput({ gameId, scheme, side, options }: StageInputProps) {
  return options.map(({ directions, motions = [], tokens }, index) => <Fragment key={index}>
    {index > 0 && <span className="compact-input-separator">/</span>}
    {directions && <span className="compact-input-direction">{directions}</span>}
    {motions.length > 0 && <span className="compact-input-direction motion-icons">
      {motions.map((icon, iconIndex) => <MotionIconView key={iconIndex} icon={icon} isMirrored={side === DRILL_SIDE.P2} />)}
    </span>}
    {tokens.length > 0 && <MotionGroupChips gameId={gameId} scheme={scheme} side={DRILL_SIDES[side].player} tokens={tokens} />}
  </Fragment>)
}
