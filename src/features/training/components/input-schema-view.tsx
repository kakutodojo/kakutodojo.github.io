import type { I18n } from '@lingui/core'
import { useLingui } from '@lingui/react'
import { PREVIEW_LABEL_SEPARATOR } from '../constants'
import { Fragment, useMemo, type ReactNode } from 'react'
import { INPUT_SCHEMA_GROUP_KIND, type InputGraphSchema, type InputGraphSchemaChainItem, type InputGraphSchemaGroup, type InputGraphSchemaSection } from '../input-graph'
import type { InputScheme, PlayerSide } from '../types'
import { getInputSchemaFlow, getInputSchemaRowItems, INPUT_SCHEMA_FLOW_KIND } from '../input-schema-flow'
import { formatFrames } from '@/i18n/format'
import { InputError } from './input-error'
import { getGraphChainConnectorLabel, getGraphChainItemBreak, InputGraphRows, renderGraphChainItem, type GraphItemContext } from './input-graph-rows'

type InputSchemaViewProps = {
  gameId: string
  scheme: InputScheme
  side: PlayerSide
  schema: InputGraphSchema
  sectionNumberOffset?: number
  ariaLabel?: string
  emptyLabel?: string
  error?: unknown
}

type SchemaRepeatBadgeProps = {
  loops: number
  unit: 'section' | 'sequence'
  perSelection?: boolean
}

function SchemaRepeatBadge({ loops, unit, perSelection = false }: SchemaRepeatBadgeProps) {
  const { i18n } = useLingui()
  if (loops <= 1) return null
  const sequenceTitle = perSelection
    ? i18n.t('training.schema.repeatSequencePerSelection', { loops })
    : i18n.t('training.schema.repeatSequence', { loops })
  const title = unit === 'section' ? i18n.t('training.schema.repeatSection', { loops }) : sequenceTitle
  const label = perSelection
    ? i18n.t('training.schema.repeatsPerSelection', { loops })
    : i18n.t('training.schema.repeats', { loops })
  return <span className="input-schema-loop-badge" aria-label={label} title={title}>↻ ×{loops}</span>
}

export function InputSchemaView({ gameId, scheme, side, schema, sectionNumberOffset = 0, ariaLabel, emptyLabel, error }: InputSchemaViewProps) {
  const { i18n } = useLingui()
  if (error !== undefined) return <InputError error={error} />

  const hasContent = schema.sections.some((section) => section.groups.length > 0)
  if (!hasContent) return emptyLabel ? <p className="input-empty">{emptyLabel}</p> : null

  const context: GraphItemContext = { gameId, scheme, side }
  const visibleSections = schema.sections.filter((section) => section.groups.length > 0)

  return <div className="input-schema" role="list" aria-label={ariaLabel ?? i18n.t('training.schema.title')}>
    {visibleSections.map((section, sectionIndex) => <Fragment key={section.id}>
      {sectionIndex > 0 && <span className="input-schema-arrow" aria-hidden="true" />}
      <div className="input-schema-section" role="listitem" title={`${i18n.t('training.section.numbered', { number: section.number + sectionNumberOffset })}${section.description ? `${PREVIEW_LABEL_SEPARATOR}${section.description}` : ''}`}>
        <div className="input-schema-head">
          <span className="input-schema-title">
            {i18n.t('training.section.numbered', { number: section.number + sectionNumberOffset })}
            {section.description ? <span>{PREVIEW_LABEL_SEPARATOR}{section.description}</span> : null}
          </span>
          <SchemaRepeatBadge loops={section.loops} unit="section" />
        </div>
        <SchemaSectionGroups section={section} sectionNumber={section.number + sectionNumberOffset} context={context} />
      </div>
    </Fragment>)}
  </div>
}

type SchemaSectionGroupsProps = {
  section: InputGraphSchemaSection
  sectionNumber: number
  context: GraphItemContext
}

function SchemaSectionGroups({ section, sectionNumber, context }: SchemaSectionGroupsProps) {
  const { i18n } = useLingui()
  const inputsLabel = i18n.t('training.schema.sectionInputs', { section: sectionNumber })
  const onlyGroup = section.groups.length === 1 ? section.groups[0] : undefined
  if (onlyGroup?.kind === INPUT_SCHEMA_GROUP_KIND.sequence) {
    return <SchemaRows items={onlyGroup.items} context={context} className="input-schema-rows" ariaLabel={inputsLabel} />
  }

  return <div className="input-schema-groups">
    {getInputSchemaFlow(section.groups).map((item, index) => {
      if (item.kind === INPUT_SCHEMA_FLOW_KIND.connector) {
        return <div className="input-schema-connector" key={index} aria-label={item.frames === undefined ? undefined : i18n.t('training.preview.wait', { duration: formatFrames(i18n, item.frames) })} aria-hidden={item.frames === undefined ? true : undefined}>
          <span className="input-schema-arrow" aria-hidden="true" />
          {item.frames !== undefined && <span className="input-schema-connector-label">{item.frames}F</span>}
        </div>
      }
      const { group } = item
      return group.kind === INPUT_SCHEMA_GROUP_KIND.sequence
        ? <div className="input-schema-block input-schema-sequence-block" key={index}>
          <SchemaRows
            items={group.items}
            context={context}
            className="input-schema-rows"
            ariaLabel={inputsLabel}
          />
        </div>
        : <div className={`input-schema-block${group.kind === INPUT_SCHEMA_GROUP_KIND.mixup ? ' input-schema-mixup-block' : ''}`} key={index}>{renderSchemaBlock(group, context, section.loops, i18n)}</div>
    })}
  </div>
}

type SchemaRowsProps = {
  items: InputGraphSchemaChainItem[]
  context: GraphItemContext
  ariaLabel?: string
  className?: string
}

function SchemaRows({ items, context, ariaLabel, className }: SchemaRowsProps) {
  const { i18n } = useLingui()
  const rowItems = useMemo(() => getInputSchemaRowItems(items), [items])
  return <InputGraphRows
    items={rowItems}
    className={className}
    ariaLabel={ariaLabel}
    getBreak={getGraphChainItemBreak}
    getConnectorLabel={(item) => getGraphChainConnectorLabel(item, i18n)}
    renderItem={(item) => renderGraphChainItem(item, context)}
  />
}

function renderSchemaBlock(group: InputGraphSchemaGroup, context: GraphItemContext, sectionIterations: number, i18n: I18n): ReactNode {
  if (group.kind === INPUT_SCHEMA_GROUP_KIND.loop) {
    return <span className="input-schema-loop" title={group.label}>
      <span className="input-schema-loop-name">{group.label}</span>
      <SchemaRepeatBadge loops={group.loops} unit="sequence" />
      <SchemaRows items={group.items} context={context} />
    </span>
  }

  if (group.kind === INPUT_SCHEMA_GROUP_KIND.mixup) {
    return <span className="input-schema-mixup" title={group.label}>
      <span className="input-schema-mixup-title">{group.label}</span>
      {group.options.map((option) => <span
        key={option.id}
        className={`input-schema-lane${option.selectedIterations > 0 ? ' is-selected' : ''}`}
        title={`${group.label}${PREVIEW_LABEL_SEPARATOR}${i18n.t('training.mixup.numberedOption', { number: option.id })}${PREVIEW_LABEL_SEPARATOR}${option.label}${PREVIEW_LABEL_SEPARATOR}${option.percentage}%`}
        role="group"
        aria-label={i18n.t('training.schema.optionSummary', { number: option.id, label: option.label, percentage: option.percentage, selected: option.selectedIterations, iterations: sectionIterations })}
      >
        <SchemaRepeatBadge loops={option.loops} unit="sequence" perSelection />
        <span className="input-schema-lane-tag">
          <span className="input-schema-lane-label">
            <b>{option.percentage}%</b> {option.label}
          </span>
          <span className="input-schema-lane-meta">
            <span className="input-schema-lane-selection" aria-label={i18n.t('training.schema.selectedIterations', { selected: option.selectedIterations, iterations: sectionIterations })}>{i18n.t('training.schema.selectedCount', { selected: option.selectedIterations, iterations: sectionIterations })}</span>
          </span>
        </span>
        <SchemaRows items={option.items} context={context} />
      </span>)}
    </span>
  }

  return null
}
