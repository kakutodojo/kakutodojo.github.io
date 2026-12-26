import { useLingui } from '@lingui/react'
import { PLAYER_SIDE_LABELS } from '@/features/training/option-labels'
import { DRILL_SIDE, DRILL_SIDES, type DrillSide } from '../drill-options'
import { OptionGroup } from './option-fields'

export function SideSelector({ side, onChange }: { side: DrillSide; onChange: (side: DrillSide) => void }) {
  const { i18n } = useLingui()
  const options = Object.values(DRILL_SIDE).map((id) => ({ id, label: i18n.t(PLAYER_SIDE_LABELS[DRILL_SIDES[id].player]) }))
  return <OptionGroup label={i18n.t('inputTrainer.options.playerSide')} options={options} selected={[side]} onChange={onChange} />
}
