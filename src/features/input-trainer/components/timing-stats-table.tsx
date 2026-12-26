import { Trans, useLingui } from '@lingui/react'
import { memo } from 'react'
import type { CommandNotation } from '@/lib/notation-format'
import { getTimingStats, type AttemptTiming } from '../input-timing'
import { describeTimingStats, formatControls } from '../timing-text'
import { LengthStatCells } from './length-stat-cells'

export const TimingStatsTable = memo(function TimingStatsTable({ timings, buttonWindowFrames, notation }: { timings: readonly AttemptTiming[]; buttonWindowFrames: number | undefined; notation: CommandNotation }) {
  const { i18n } = useLingui()
  const stats = getTimingStats(timings, buttonWindowFrames)
  const { buttonGap, buttonDelay, overlaps } = stats
  const rows = [
    ...(buttonGap ? [{ label: i18n.t('inputTrainer.timingStats.betweenButtons'), stats: buttonGap }] : []),
    ...(buttonDelay ? [{ label: i18n.t('inputTrainer.timingStats.directionToButton'), stats: buttonDelay }] : []),
    ...overlaps.map((overlap) => ({ label: i18n.t('inputTrainer.timingStats.heldTogether', { controls: formatControls(overlap.controls, i18n) }), stats: overlap })),
  ]
  if (rows.length === 0) return null
  const notes = describeTimingStats(stats, i18n, notation)
  return <div className="length-stats" role="region" aria-label={i18n.t('inputTrainer.timingStats.title')} tabIndex={0}>
    <table>
      <caption><Trans id="inputTrainer.timingStats.title" /></caption>
      <thead><tr><th scope="col"><Trans id="inputTrainer.timingStats.inputs" /></th><th scope="col"><Trans id="inputTrainer.timingStats.times" /></th><th scope="col"><Trans id="inputTrainer.stats.average" /></th><th scope="col"><Trans id="inputTrainer.stats.shortest" /></th><th scope="col"><Trans id="inputTrainer.stats.longest" /></th></tr></thead>
      <tbody>{rows.map(({ label, stats: lengths }) => <tr key={label}><th scope="row">{label}</th><LengthStatCells {...lengths} /></tr>)}</tbody>
    </table>
    {notes.length > 0 && <ul>{notes.map((text) => <li key={text}>{text}</li>)}</ul>}
  </div>
})
