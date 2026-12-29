import { Trans, useLingui } from '@lingui/react'
import { memo } from 'react'
import type { TimingStats } from '../input-timing'
import { formatControls } from '../timing-text'
import { LengthStatCells } from './length-stat-cells'

export const TimingStatsTable = memo(function TimingStatsTable({ stats: { buttonGap, buttonDelay, overlaps } }: { stats: TimingStats }) {
  const { i18n } = useLingui()
  const rows = [
    ...(buttonGap ? [{ label: i18n.t('inputTrainer.timingStats.betweenButtons'), stats: buttonGap }] : []),
    ...(buttonDelay ? [{ label: i18n.t('inputTrainer.timingStats.directionToButton'), stats: buttonDelay }] : []),
    ...overlaps.map((overlap) => ({ label: i18n.t('inputTrainer.timingStats.heldTogether', { controls: formatControls(overlap.controls, i18n) }), stats: overlap })),
  ]
  if (rows.length === 0) return null
  return <div className="length-stats" role="region" aria-label={i18n.t('inputTrainer.timingStats.title')} tabIndex={0}>
    <table>
      <caption><Trans id="inputTrainer.timingStats.title" /></caption>
      <thead><tr><th scope="col"><Trans id="inputTrainer.timingStats.inputs" /></th><th scope="col"><Trans id="inputTrainer.timingStats.times" /></th><th scope="col"><Trans id="inputTrainer.stats.average" /></th><th scope="col"><Trans id="inputTrainer.stats.shortest" /></th><th scope="col"><Trans id="inputTrainer.stats.longest" /></th></tr></thead>
      <tbody>{rows.map(({ label, stats: lengths }) => <tr key={label}><th scope="row">{label}</th><LengthStatCells {...lengths} /></tr>)}</tbody>
    </table>
    <p className="length-stats-note"><Trans id="inputTrainer.timingStats.allAttemptsNote" /></p>
  </div>
})
