import { INPUT_GRAPH_ITEM_KIND, INPUT_SCHEMA_GROUP_KIND, type InputGraphSchemaChainItem, type InputGraphSchemaGroup } from './input-graph'

export const INPUT_SCHEMA_FLOW_KIND = {
  group: 'group',
  connector: 'connector',
} as const

export type InputSchemaFlowItem =
  | { kind: typeof INPUT_SCHEMA_FLOW_KIND.group; group: InputGraphSchemaGroup }
  | { kind: typeof INPUT_SCHEMA_FLOW_KIND.connector; frames?: number }

export type InputSchemaRowItem = InputGraphSchemaChainItem | { kind: typeof INPUT_GRAPH_ITEM_KIND.anchor }

export function getInputSchemaRowItems(items: InputGraphSchemaChainItem[]): InputSchemaRowItem[] {
  if (items.length === 0) return items
  const rowItems: InputSchemaRowItem[] = [...items]
  if (items[0]?.kind === INPUT_GRAPH_ITEM_KIND.wait) rowItems.unshift({ kind: INPUT_GRAPH_ITEM_KIND.anchor })
  if (items.at(-1)?.kind === INPUT_GRAPH_ITEM_KIND.wait) rowItems.push({ kind: INPUT_GRAPH_ITEM_KIND.anchor })
  return rowItems
}

export function getInputSchemaFlow(groups: InputGraphSchemaGroup[]): InputSchemaFlowItem[] {
  const flow: InputSchemaFlowItem[] = []

  const appendConnector = (frames?: number) => {
    const previous = flow.at(-1)
    if (previous?.kind === INPUT_SCHEMA_FLOW_KIND.connector) {
      if (frames !== undefined) previous.frames = (previous.frames ?? 0) + frames
    } else {
      flow.push({ kind: INPUT_SCHEMA_FLOW_KIND.connector, frames })
    }
  }

  const appendGroup = (group: InputGraphSchemaGroup) => {
    if (flow.at(-1)?.kind === INPUT_SCHEMA_FLOW_KIND.group) appendConnector()
    flow.push({ kind: INPUT_SCHEMA_FLOW_KIND.group, group })
  }

  for (const group of groups) {
    if (group.kind !== INPUT_SCHEMA_GROUP_KIND.sequence) {
      appendGroup(group)
      continue
    }

    const items = [...group.items]
    const leadingWait = takeBoundaryWait(items, 'start')
    const trailingWait = takeBoundaryWait(items, 'end')
    if (leadingWait !== undefined) appendConnector(leadingWait)
    if (items.length > 0) appendGroup({ ...group, items })
    if (trailingWait !== undefined) appendConnector(trailingWait)
  }

  return flow
}

function takeBoundaryWait(items: InputGraphSchemaChainItem[], boundary: 'start' | 'end') {
  let frames: number | undefined
  while (items.length > 0) {
    const item = boundary === 'start' ? items[0] : items.at(-1)
    if (item?.kind !== INPUT_GRAPH_ITEM_KIND.wait) break
    frames = (frames ?? 0) + item.frames
    if (boundary === 'start') items.shift()
    else items.pop()
  }
  return frames
}
