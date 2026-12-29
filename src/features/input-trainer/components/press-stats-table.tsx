import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react'
import { Fragment } from 'react'
import { INPUT_EDGE_KIND } from '@/engine'
import { getSourceLabel } from '@/features/controller/bindings'
import { getInputLabel } from '@/features/controller/controls'
import type { ControllerNotation } from '@/features/training/types'
import { SIMULTANEOUS_INPUT_SEPARATOR } from '@/lib/eddieinput'
import type { CommandNotation } from '@/lib/notation-format'
import { getPressStats, type KeyPress } from '../press-stats'
import { LengthStatCells } from './length-stat-cells'

const TOTAL_LABELS = {
  [INPUT_EDGE_KIND.BUTTON]: msg({ id: 'inputTrainer.pressStats.allButtons' }),
  [INPUT_EDGE_KIND.CONTROL]: msg({ id: 'inputTrainer.pressStats.allDirections' }),
}

export function PressStatsTable({ presses, notation, controllerNotation }: { presses: readonly KeyPress[]; notation: CommandNotation; controllerNotation: ControllerNotation }) {
  const { i18n } = useLingui()
  if (presses.length === 0) return null
  return <div className="length-stats" role="region" aria-label={i18n.t('inputTrainer.pressStats.title')} tabIndex={0}>
    <table>
      <caption><Trans id="inputTrainer.pressStats.title" /></caption>
      <thead><tr><th scope="col"><Trans id="inputTrainer.pressStats.input" /></th><th scope="col"><Trans id="inputTrainer.pressStats.presses" /></th><th scope="col"><Trans id="inputTrainer.stats.average" /></th><th scope="col"><Trans id="inputTrainer.stats.shortest" /></th><th scope="col"><Trans id="inputTrainer.stats.longest" /></th></tr></thead>
      <tbody>
        {getPressStats(presses).map(({ kind, total, sources }) => <Fragment key={kind}>
          <tr className="length-stats-total"><th scope="row">{i18n.t(TOTAL_LABELS[kind])}</th><LengthStatCells {...total} /></tr>
          {sources.map(({ sourceId, inputs, ...lengths }) => <tr key={sourceId}>
            <th scope="row">{inputs.map(({ input }) => kind === INPUT_EDGE_KIND.BUTTON ? notation.formatPart(input) : getInputLabel(input, i18n)).join(SIMULTANEOUS_INPUT_SEPARATOR)} <small>{getSourceLabel(sourceId, controllerNotation, i18n)}</small></th>
            <LengthStatCells {...lengths} />
          </tr>)}
        </Fragment>)}
      </tbody>
    </table>
    <p className="length-stats-note"><Trans id="inputTrainer.pressStats.allAttemptsNote" /></p>
  </div>
}
