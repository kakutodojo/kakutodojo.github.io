import { useLingui } from '@lingui/react'
import { FRAME_MILLISECONDS } from '@/features/controller/frame-clock'
import { formatDecimal, formatMilliseconds } from '@/i18n/format'
import type { ValueStats } from '../value-stats'

const FRAME_DECIMALS = 1

export function LengthStatCells({ count, average, min, max }: ValueStats) {
  const { i18n } = useLingui()
  return <>
    <td>{count}</td>
    <td>{formatMilliseconds(i18n, average)} <small>{formatDecimal(i18n, average / FRAME_MILLISECONDS, FRAME_DECIMALS)}F</small></td>
    <td>{formatMilliseconds(i18n, min)}</td>
    <td>{formatMilliseconds(i18n, max)}</td>
  </>
}
