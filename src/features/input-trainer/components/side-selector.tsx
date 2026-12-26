import { DRILL_SIDE, DRILL_SIDES, type DrillSide } from '../drill-options'
import { OptionGroup } from './option-fields'

const SIDE_OPTIONS = Object.values(DRILL_SIDE).map((id) => ({ id, label: DRILL_SIDES[id].player }))

export function SideSelector({ side, onChange }: { side: DrillSide; onChange: (side: DrillSide) => void }) {
  return <OptionGroup label="Player side" options={SIDE_OPTIONS} selected={[side]} onChange={onChange} />
}
