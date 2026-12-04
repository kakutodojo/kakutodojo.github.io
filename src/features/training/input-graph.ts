import { EDDIEINPUT_STEP_KIND, type EddieinputStep } from '../../lib/eddieinput-types'
import { PLAYBACK_BLOCK_KIND, PREVIEW_LABEL_SEPARATOR } from './constants'
import { getMotionGroups, MOTION_GROUP_MODE, type MotionGroup } from './input-motion-groups'
import { createSchemeEddieinputParser } from './input-actions'
import { getMixupTotalWeight, getOptionDescription, getOptionPercentage, getSelectedOption, type MixupSelections } from './playback-preview'
import type { InputScheme, InputSection, MixupBlock } from './types'

export const INPUT_GRAPH_ITEM_KIND = {
  node: 'node',
  wait: 'wait',
  link: 'link',
  start: 'start',
  end: 'end',
  anchor: 'anchor',
  marker: 'marker',
  mixup: 'mixup',
} as const

export const INPUT_SCHEMA_GROUP_KIND = {
  ...PLAYBACK_BLOCK_KIND,
  loop: 'loop',
} as const

export type InputGraphItem = (
  | InputGraphSchemaChainItem
  | { kind: typeof INPUT_GRAPH_ITEM_KIND.start }
  | { kind: typeof INPUT_GRAPH_ITEM_KIND.end }
  | { kind: typeof INPUT_GRAPH_ITEM_KIND.marker; label: string }
  | { kind: typeof INPUT_GRAPH_ITEM_KIND.mixup; label: string; items: InputGraphItem[] }
) & { title?: string }

export type InputGraphSchemaChainItem =
  | { kind: typeof INPUT_GRAPH_ITEM_KIND.node; group: MotionGroup }
  | { kind: typeof INPUT_GRAPH_ITEM_KIND.wait; frames: number }
  | { kind: typeof INPUT_GRAPH_ITEM_KIND.link }

export type InputGraphSchemaOption = {
  id: number
  label: string
  weight: number
  percentage: number
  loops: number
  selectedIterations: number
  items: InputGraphSchemaChainItem[]
}

export type InputGraphSchemaBlock =
  | { kind: typeof INPUT_SCHEMA_GROUP_KIND.sequence; label: string; loops: number; items: InputGraphSchemaChainItem[] }
  | { kind: typeof INPUT_SCHEMA_GROUP_KIND.mixup; id: number; label: string; options: InputGraphSchemaOption[] }

export type InputGraphSchemaGroup =
  | { kind: typeof INPUT_SCHEMA_GROUP_KIND.sequence; items: InputGraphSchemaChainItem[] }
  | { kind: typeof INPUT_SCHEMA_GROUP_KIND.loop; label: string; loops: number; items: InputGraphSchemaChainItem[] }
  | { kind: typeof INPUT_SCHEMA_GROUP_KIND.mixup; id: number; label: string; options: InputGraphSchemaOption[] }

export type InputGraphSchemaSection = {
  id: number
  number: number
  description: string
  loops: number
  blocks: InputGraphSchemaBlock[]
  groups: InputGraphSchemaGroup[]
}

export type InputGraphSchema = { sections: InputGraphSchemaSection[] }

const FIRST_SECTION_NUMBER = 1
const FIRST_ITERATION_NUMBER = 1

function appendItem(items: InputGraphItem[], item: InputGraphItem) {
  const previous = items.at(-1)

  if (item.kind === INPUT_GRAPH_ITEM_KIND.wait) {
    if (previous?.kind === INPUT_GRAPH_ITEM_KIND.wait) {
      previous.frames += item.frames
      return
    }
    items.push({ ...item })
    return
  }

  if (item.kind === INPUT_GRAPH_ITEM_KIND.link) return
  const isNodeLike = item.kind === INPUT_GRAPH_ITEM_KIND.node || item.kind === INPUT_GRAPH_ITEM_KIND.mixup
  if ((isNodeLike || item.kind === INPUT_GRAPH_ITEM_KIND.marker) && (previous?.kind === INPUT_GRAPH_ITEM_KIND.node || previous?.kind === INPUT_GRAPH_ITEM_KIND.mixup)) {
    items.push({ kind: INPUT_GRAPH_ITEM_KIND.link })
  }
  items.push(item)
}

function appendItems(target: InputGraphItem[], incoming: InputGraphItem[]) {
  for (const item of incoming) {
    if (item.kind === INPUT_GRAPH_ITEM_KIND.start || item.kind === INPUT_GRAPH_ITEM_KIND.end) continue
    appendItem(target, item)
  }
}

function appendMixup(target: InputGraphItem[], incoming: InputGraphItem[], label: string) {
  const content = incoming.filter((item) => item.kind !== INPUT_GRAPH_ITEM_KIND.start && item.kind !== INPUT_GRAPH_ITEM_KIND.end)
  if (content.length === 0) return

  appendItem(target, { kind: INPUT_GRAPH_ITEM_KIND.mixup, label, items: content })
}

export function getInputGraphItems(steps: EddieinputStep[], scheme: InputScheme): InputGraphItem[] {
  const items: InputGraphItem[] = []
  let run: EddieinputStep[] = []
  let waitFrames = 0

  const flushRun = () => {
    if (run.length === 0) return
    const groups = getMotionGroups(run, scheme, MOTION_GROUP_MODE.graph)
    for (const group of groups) {
      if (group.tokens.length === 0) continue
      appendItem(items, { kind: INPUT_GRAPH_ITEM_KIND.node, group })
    }
    run = []
  }

  const flushWait = () => {
    if (waitFrames === 0) return
    if (items.length === 0) items.push({ kind: INPUT_GRAPH_ITEM_KIND.start })
    appendItem(items, { kind: INPUT_GRAPH_ITEM_KIND.wait, frames: waitFrames })
    waitFrames = 0
  }

  for (const step of steps) {
    if (step.kind === EDDIEINPUT_STEP_KIND.wait) {
      flushRun()
      waitFrames += step.frames
      continue
    }
    flushWait()
    run.push(step)
  }

  flushRun()
  if (waitFrames > 0) {
    if (items.length === 0) items.push({ kind: INPUT_GRAPH_ITEM_KIND.start })
    appendItem(items, { kind: INPUT_GRAPH_ITEM_KIND.wait, frames: waitFrames })
    items.push({ kind: INPUT_GRAPH_ITEM_KIND.end })
  }

  return items
}

function getSectionMarker(section: InputSection, sectionIndex: number, iterationIndex: number): InputGraphItem {
  const number = sectionIndex + FIRST_SECTION_NUMBER
  const iteration = section.loopCount > FIRST_ITERATION_NUMBER
    ? `${PREVIEW_LABEL_SEPARATOR}${iterationIndex + FIRST_ITERATION_NUMBER}/${section.loopCount}`
    : ''
  return { kind: INPUT_GRAPH_ITEM_KIND.marker, label: `Section ${number}${iteration}${section.description ? `${PREVIEW_LABEL_SEPARATOR}${section.description}` : ''}` }
}

function getMixupLabel(mixupNumber: number, optionId: number, percentage: number) {
  return `Mixup ${mixupNumber}${PREVIEW_LABEL_SEPARATOR}Option ${optionId} ${percentage}%`
}

function addPathAnchors(items: InputGraphItem[]) {
  const firstContent = items.find((item) => item.kind !== INPUT_GRAPH_ITEM_KIND.marker)
  if (firstContent?.kind === INPUT_GRAPH_ITEM_KIND.wait) items.unshift({ kind: INPUT_GRAPH_ITEM_KIND.start })

  const lastContent = [...items].reverse().find((item) => item.kind !== INPUT_GRAPH_ITEM_KIND.marker)
  if (lastContent?.kind === INPUT_GRAPH_ITEM_KIND.wait) items.push({ kind: INPUT_GRAPH_ITEM_KIND.end })
}

export function getInputGraphPath(sections: InputSection[], selections: MixupSelections, scheme: InputScheme, macros: Record<string, string>): InputGraphItem[] {
  const parser = createSchemeEddieinputParser(scheme, macros)
  const itemsBySource = new Map<string, InputGraphItem[]>()
  const items: InputGraphItem[] = []

  // Steps omit inherited holds, so graph items can be cached by source.
  const appendSource = (target: InputGraphItem[], source: string, title?: string) => {
    let sourceItems = itemsBySource.get(source)
    if (!sourceItems) {
      sourceItems = getInputGraphItems(parser.parse(source).steps, scheme)
      itemsBySource.set(source, sourceItems)
    }
    appendItems(target, title ? sourceItems.map((item) => ({ ...item, title })) : sourceItems)
  }

  sections.forEach((section, sectionIndex) => {
    for (let iterationIndex = 0; iterationIndex < section.loopCount; iterationIndex += 1) {
      appendItem(items, getSectionMarker(section, sectionIndex, iterationIndex))

      for (const [blockIndex, block] of section.blocks.entries()) {
        if (block.kind === PLAYBACK_BLOCK_KIND.sequence) {
          for (let loopIndex = 0; loopIndex < block.sequence.loops; loopIndex += 1) {
            appendSource(items, block.sequence.source, block.sequence.description || undefined)
          }
          continue
        }

        const option = getSelectedOption(section.id, block, selections, iterationIndex)
        const optionItems: InputGraphItem[] = []
        for (let loopIndex = 0; loopIndex < option.sequence.loops; loopIndex += 1) {
          appendSource(optionItems, option.sequence.source, option.sequence.description || undefined)
        }
        appendMixup(items, optionItems, [getMixupLabel(blockIndex + 1, option.id, getOptionPercentage(option.weight, getMixupTotalWeight(block))), block.description].filter(Boolean).join(PREVIEW_LABEL_SEPARATOR))
      }
    }
  })

  addPathAnchors(items)
  return items
}

export function getSequenceGraphItems(source: string, loops: number, scheme: InputScheme, macros: Record<string, string>): InputGraphItem[] {
  const steps = createSchemeEddieinputParser(scheme, macros).parse(source).steps
  return getInputGraphItems(Array.from({ length: loops }, () => steps).flat(), scheme)
}

function getSchemaItems(steps: EddieinputStep[], scheme: InputScheme) {
  return getInputGraphItems(steps, scheme).filter((item): item is InputGraphSchemaChainItem => (
    item.kind === INPUT_GRAPH_ITEM_KIND.node || item.kind === INPUT_GRAPH_ITEM_KIND.wait || item.kind === INPUT_GRAPH_ITEM_KIND.link
  ))
}

function appendSchemaItem(items: InputGraphSchemaChainItem[], item: InputGraphSchemaChainItem) {
  if (item.kind === INPUT_GRAPH_ITEM_KIND.link) return

  const previous = items.at(-1)
  if (item.kind !== INPUT_GRAPH_ITEM_KIND.wait && previous !== undefined && previous.kind !== INPUT_GRAPH_ITEM_KIND.wait) {
    items.push({ kind: INPUT_GRAPH_ITEM_KIND.link })
  }
  items.push(item)
}

function getBlockLabel(block: InputSection['blocks'][number], blockNumber: number) {
  if (block.kind === PLAYBACK_BLOCK_KIND.sequence) {
    return block.sequence.description || `Sequence ${blockNumber}`
  }
  return block.description || `Mixup ${blockNumber}`
}

function getSelectedIterationCounts(section: InputSection, block: MixupBlock, selections: MixupSelections) {
  const counts = new Map<number, number>()
  if (block.options.length === 0) return counts

  for (let iterationIndex = 0; iterationIndex < section.loopCount; iterationIndex += 1) {
    const option = getSelectedOption(section.id, block, selections, iterationIndex)
    counts.set(option.id, (counts.get(option.id) ?? 0) + 1)
  }
  return counts
}

export function getInputGraphSchema(sections: InputSection[], selections: MixupSelections, scheme: InputScheme, macros: Record<string, string>): InputGraphSchema {
  const parser = createSchemeEddieinputParser(scheme, macros)
  const getSourceItems = (source: string) => getSchemaItems(parser.parse(source).steps, scheme)

  const schemaSections = sections.map((section, sectionIndex): InputGraphSchemaSection => {
    const groups: InputGraphSchemaGroup[] = []
    let sequenceGroup: InputGraphSchemaChainItem[] = []

    const flushSequence = () => {
      if (sequenceGroup.length === 0) return
      groups.push({ kind: INPUT_SCHEMA_GROUP_KIND.sequence, items: sequenceGroup })
      sequenceGroup = []
    }

    const blocks = section.blocks.map((block, blockIndex): InputGraphSchemaBlock => {
      const label = getBlockLabel(block, blockIndex + FIRST_SECTION_NUMBER)

      if (block.kind === PLAYBACK_BLOCK_KIND.sequence) {
        const blockItems = getSourceItems(block.sequence.source)
        if (block.sequence.loops > FIRST_ITERATION_NUMBER) {
          flushSequence()
          groups.push({ kind: INPUT_SCHEMA_GROUP_KIND.loop, label, loops: block.sequence.loops, items: blockItems })
        } else {
          for (const item of blockItems) appendSchemaItem(sequenceGroup, item)
        }
        return { kind: INPUT_SCHEMA_GROUP_KIND.sequence, label, loops: block.sequence.loops, items: blockItems }
      }

      const selectedIterationCounts = getSelectedIterationCounts(section, block, selections)
      const totalWeight = getMixupTotalWeight(block)
      const options = block.options.map((option, optionIndex): InputGraphSchemaOption => ({
        id: option.id,
        label: getOptionDescription(option.sequence.description, optionIndex + 1),
        weight: option.weight,
        percentage: getOptionPercentage(option.weight, totalWeight),
        loops: option.sequence.loops,
        selectedIterations: selectedIterationCounts.get(option.id) ?? 0,
        items: getSourceItems(option.sequence.source),
      }))

      flushSequence()
      groups.push({ kind: INPUT_SCHEMA_GROUP_KIND.mixup, id: block.id, label, options })

      return { kind: INPUT_SCHEMA_GROUP_KIND.mixup, id: block.id, label, options }
    })

    flushSequence()

    return {
      id: section.id,
      number: sectionIndex + FIRST_SECTION_NUMBER,
      description: section.description,
      loops: section.loopCount,
      blocks,
      groups,
    }
  })

  return { sections: schemaSections }
}
