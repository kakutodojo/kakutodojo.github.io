import { useLingui } from '@lingui/react'
import { FRAME_MILLISECONDS } from '@/features/controller/frame-clock'
import { formatDecimal, formatMilliseconds } from '@/i18n/format'
import type { LengthStats } from '../press-stats'

const FRAME_DECIMALS = 1

export function LengthStatCells({ count, averageMs, shortestMs, longestMs }: LengthStats) {
  const { i18n } = useLingui()
  return <>
    <td>{count}</td>
    <td>{formatMilliseconds(i18n, averageMs)} <small>{formatDecimal(i18n, averageMs / FRAME_MILLISECONDS, FRAME_DECIMALS)}F</small></td>
    <td>{formatMilliseconds(i18n, shortestMs)}</td>
    <td>{formatMilliseconds(i18n, longestMs)}</td>
  </>
}
