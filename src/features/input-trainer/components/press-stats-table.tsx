import { Fragment } from 'react'
import { INPUT_EDGE_KIND } from '@/engine'
import { getSourceLabel } from '@/features/controller/bindings'
import { getInputLabel } from '@/features/controller/controls'
import type { ControllerNotation } from '@/features/training/types'
import { SIMULTANEOUS_INPUT_SEPARATOR } from '@/lib/eddieinput'
import type { CommandNotation } from '@/lib/notation-format'
import { getPressStats, type KeyPress } from '../press-stats'
import { LengthStatCells } from './length-stat-cells'

const CAPTION = 'How long you held each key or button'
const TOTAL_LABELS = { [INPUT_EDGE_KIND.BUTTON]: 'All buttons', [INPUT_EDGE_KIND.CONTROL]: 'All directions' } as const

export function PressStatsTable({ presses, notation, controllerNotation }: { presses: readonly KeyPress[]; notation: CommandNotation; controllerNotation: ControllerNotation }) {
  if (presses.length === 0) return null
  return <div className="length-stats" role="region" aria-label={CAPTION} tabIndex={0}>
    <table>
      <caption>{CAPTION}</caption>
      <thead><tr><th scope="col">Input</th><th scope="col">Presses</th><th scope="col">Average</th><th scope="col">Shortest</th><th scope="col">Longest</th></tr></thead>
      <tbody>
        {getPressStats(presses).map(({ kind, total, sources }) => <Fragment key={kind}>
          <tr className="length-stats-total"><th scope="row">{TOTAL_LABELS[kind]}</th><LengthStatCells {...total} /></tr>
          {sources.map(({ sourceId, inputs, ...lengths }) => <tr key={sourceId}>
            <th scope="row">{inputs.map(({ input }) => kind === INPUT_EDGE_KIND.BUTTON ? notation.formatPart(input) : getInputLabel(input)).join(SIMULTANEOUS_INPUT_SEPARATOR)} <small>{getSourceLabel(sourceId, controllerNotation)}</small></th>
            <LengthStatCells {...lengths} />
          </tr>)}
        </Fragment>)}
      </tbody>
    </table>
  </div>
}
