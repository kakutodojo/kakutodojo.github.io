import { PREVIEW_LABEL_SEPARATOR } from './constants'
import { INPUT_GRAPH_ITEM_KIND, type InputGraphItem } from './input-graph'

export type InputGraphDisplayItem = Exclude<InputGraphItem, { kind: typeof INPUT_GRAPH_ITEM_KIND.mixup | typeof INPUT_GRAPH_ITEM_KIND.marker }> & { title?: string; highlight?: string }

function appendDisplayItem(items: InputGraphDisplayItem[], item: InputGraphDisplayItem) {
  const previous = items.at(-1)
  if (item.kind === INPUT_GRAPH_ITEM_KIND.link && (!previous || previous.kind === INPUT_GRAPH_ITEM_KIND.wait || previous.kind === INPUT_GRAPH_ITEM_KIND.link)) return
  if (item.kind === INPUT_GRAPH_ITEM_KIND.wait && previous?.kind === INPUT_GRAPH_ITEM_KIND.link) items.pop()
  const last = items.at(-1)
  if (last?.kind === INPUT_GRAPH_ITEM_KIND.wait && item.kind === INPUT_GRAPH_ITEM_KIND.wait && last.highlight === item.highlight) {
    const title = [...new Set([last.title, item.title].filter(Boolean))].join('\n') || undefined
    items[items.length - 1] = { ...last, frames: last.frames + item.frames, title }
  } else {
    items.push(item)
  }
}

export function getInputGraphDisplayItems(items: InputGraphItem[], parentTitle?: string): InputGraphDisplayItem[] {
  const result: InputGraphDisplayItem[] = []
  let sectionTitle = parentTitle
  for (const item of items) {
    if (item.kind === INPUT_GRAPH_ITEM_KIND.marker) {
      sectionTitle = item.label
      continue
    }
    const title = [sectionTitle, item.kind === INPUT_GRAPH_ITEM_KIND.mixup ? item.label : undefined, item.title].filter(Boolean).join(PREVIEW_LABEL_SEPARATOR) || undefined
    if (item.kind !== INPUT_GRAPH_ITEM_KIND.mixup) {
      appendDisplayItem(result, { ...item, title })
      continue
    }
    const children = getInputGraphDisplayItems(item.items, title)
    for (const child of children) appendDisplayItem(result, { ...child, highlight: title })
  }
  while (result.at(-1)?.kind === INPUT_GRAPH_ITEM_KIND.link) result.pop()
  if (!parentTitle) anchorBoundaryWaits(result)
  return result
}

function anchorBoundaryWaits(items: InputGraphDisplayItem[]) {
  if (items[0]?.kind === INPUT_GRAPH_ITEM_KIND.wait) items.unshift({ kind: INPUT_GRAPH_ITEM_KIND.start, title: items[0].title, highlight: items[0].highlight })
  if (items.at(-1)?.kind === INPUT_GRAPH_ITEM_KIND.wait) items.push({ kind: INPUT_GRAPH_ITEM_KIND.end, title: items.at(-1)?.title, highlight: items.at(-1)?.highlight })
}
