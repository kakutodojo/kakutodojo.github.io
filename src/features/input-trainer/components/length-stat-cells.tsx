import { FRAME_MILLISECONDS } from '@/features/controller/frame-clock'
import { formatMilliseconds } from '../drill-feedback'
import type { LengthStats } from '../press-stats'

const FRAME_DECIMALS = 1

export function LengthStatCells({ count, averageMs, shortestMs, longestMs }: LengthStats) {
  return <>
    <td>{count}</td>
    <td>{formatMilliseconds(averageMs)} <small>{(averageMs / FRAME_MILLISECONDS).toFixed(FRAME_DECIMALS)}F</small></td>
    <td>{formatMilliseconds(shortestMs)}</td>
    <td>{formatMilliseconds(longestMs)}</td>
  </>
}
