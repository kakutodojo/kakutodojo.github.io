import { PREVIEW_LABEL_SEPARATOR } from '../constants'
import { Fragment, useMemo, type ReactNode } from 'react'
import { INPUT_SCHEMA_GROUP_KIND, type InputGraphSchema, type InputGraphSchemaChainItem, type InputGraphSchemaGroup, type InputGraphSchemaSection } from '../input-graph'
import type { InputScheme, PlayerSide } from '../types'
import { getInputSchemaFlow, getInputSchemaRowItems, INPUT_SCHEMA_FLOW_KIND } from '../input-schema-flow'
import { getGraphChainConnectorLabel, getGraphChainItemBreak, InputGraphRows, renderGraphChainItem, type GraphItemContext } from './input-graph-rows'

type InputSchemaViewProps = {
  gameId: string
  scheme: InputScheme
  side: PlayerSide
  schema: InputGraphSchema
  sectionNumberOffset?: number
  ariaLabel?: string
  emptyLabel?: string
  error?: string
}

type SchemaRepeatBadgeProps = {
  loops: number
  unit: 'section' | 'sequence'
  perSelection?: boolean
}

function SchemaRepeatBadge({ loops, unit, perSelection = false }: SchemaRepeatBadgeProps) {
  if (loops <= 1) return null
  const suffix = perSelection ? ' per selection' : ''

  return <span className="input-schema-loop-badge" aria-label={`Repeats ${loops} times${suffix}`} title={`Repeat this ${unit} ${loops} times${suffix}.`}>↻ ×{loops}</span>
}

export function InputSchemaView({ gameId, scheme, side, schema, sectionNumberOffset = 0, ariaLabel = 'Input schema', emptyLabel, error }: InputSchemaViewProps) {
  if (error) return <p className="input-error">{error}</p>

  const hasContent = schema.sections.some((section) => section.groups.length > 0)
  if (!hasContent) return emptyLabel ? <p className="input-empty">{emptyLabel}</p> : null

  const context: GraphItemContext = { gameId, scheme, side }
  const visibleSections = schema.sections.filter((section) => section.groups.length > 0)

  return <div className="input-schema" role="list" aria-label={ariaLabel}>
    {visibleSections.map((section, sectionIndex) => <Fragment key={section.id}>
      {sectionIndex > 0 && <span className="input-schema-arrow" aria-hidden="true" />}
      <div className="input-schema-section" role="listitem" title={`Section ${section.number + sectionNumberOffset}${section.description ? `${PREVIEW_LABEL_SEPARATOR}${section.description}` : ''}`}>
        <div className="input-schema-head">
          <span className="input-schema-title">
            Section {section.number + sectionNumberOffset}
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
  const onlyGroup = section.groups.length === 1 ? section.groups[0] : undefined
  if (onlyGroup?.kind === INPUT_SCHEMA_GROUP_KIND.sequence) {
    return <SchemaRows items={onlyGroup.items} context={context} className="input-schema-rows" ariaLabel={`Section ${sectionNumber} inputs`} />
  }

  return <div className="input-schema-groups">
    {getInputSchemaFlow(section.groups).map((item, index) => {
      if (item.kind === INPUT_SCHEMA_FLOW_KIND.connector) {
        return <div className="input-schema-connector" key={index} aria-label={item.frames === undefined ? undefined : `Wait ${item.frames} frames`} aria-hidden={item.frames === undefined ? true : undefined}>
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
            ariaLabel={`Section ${sectionNumber} inputs`}
          />
        </div>
        : <div className={`input-schema-block${group.kind === INPUT_SCHEMA_GROUP_KIND.mixup ? ' input-schema-mixup-block' : ''}`} key={index}>{renderSchemaBlock(group, context, section.loops)}</div>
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
  const rowItems = useMemo(() => getInputSchemaRowItems(items), [items])
  return <InputGraphRows
    items={rowItems}
    className={className}
    ariaLabel={ariaLabel}
    getBreak={getGraphChainItemBreak}
    getConnectorLabel={getGraphChainConnectorLabel}
    renderItem={(item) => renderGraphChainItem(item, context)}
  />
}

function renderSchemaBlock(group: InputGraphSchemaGroup, context: GraphItemContext, sectionIterations: number): ReactNode {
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
        title={`${group.label}${PREVIEW_LABEL_SEPARATOR}Option ${option.id}${PREVIEW_LABEL_SEPARATOR}${option.label}${PREVIEW_LABEL_SEPARATOR}${option.percentage}%`}
        role="group"
        aria-label={`Option ${option.id} ${option.label}, ${option.percentage}%, selected in ${option.selectedIterations} of ${sectionIterations} iterations`}
      >
        <SchemaRepeatBadge loops={option.loops} unit="sequence" perSelection />
        <span className="input-schema-lane-tag">
          <span className="input-schema-lane-label">
            <b>{option.percentage}%</b> {option.label}
          </span>
          <span className="input-schema-lane-meta">
            <span className="input-schema-lane-selection" aria-label={`Selected in ${option.selectedIterations} of ${sectionIterations} section iterations`}>{option.selectedIterations}/{sectionIterations} selected</span>
          </span>
        </span>
        <SchemaRows items={option.items} context={context} />
      </span>)}
    </span>
  }

  return null
}
