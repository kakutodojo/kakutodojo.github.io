import { memo } from 'react'
import type { CommandNotation } from '@/lib/notation-format'
import { getTimingStats, type AttemptTiming } from '../input-timing'
import { describeTimingStats, formatControls } from '../timing-text'
import { LengthStatCells } from './length-stat-cells'

const CAPTION = 'Timing between inputs'

export const TimingStatsTable = memo(function TimingStatsTable({ timings, buttonWindowFrames, notation }: { timings: readonly AttemptTiming[]; buttonWindowFrames: number | undefined; notation: CommandNotation }) {
  const stats = getTimingStats(timings, buttonWindowFrames)
  const { buttonGap, buttonDelay, overlaps } = stats
  const rows = [
    ...(buttonGap ? [{ label: 'Between the two buttons', stats: buttonGap }] : []),
    ...(buttonDelay ? [{ label: 'Last direction to button', stats: buttonDelay }] : []),
    ...overlaps.map((overlap) => ({ label: `${formatControls(overlap.controls)} together`, stats: overlap })),
  ]
  if (rows.length === 0) return null
  const notes = describeTimingStats(stats, notation)
  return <div className="length-stats" role="region" aria-label={CAPTION} tabIndex={0}>
    <table>
      <caption>{CAPTION}</caption>
      <thead><tr><th scope="col">Inputs</th><th scope="col">Times</th><th scope="col">Average</th><th scope="col">Shortest</th><th scope="col">Longest</th></tr></thead>
      <tbody>{rows.map(({ label, stats: lengths }) => <tr key={label}><th scope="row">{label}</th><LengthStatCells {...lengths} /></tr>)}</tbody>
    </table>
    {notes.length > 0 && <ul>{notes.map((text) => <li key={text}>{text}</li>)}</ul>}
  </div>
})
