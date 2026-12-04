export const INPUT_GRAPH_TURN_WIDTH_REM = 1
export const INPUT_GRAPH_ITEM_GAP_REM = 0.35
export const INPUT_GRAPH_CONNECTOR_ENTRY_INSET_REM = 0.35
export const INPUT_GRAPH_CONNECTOR_BORDER_WIDTH_PX = 1
export const INPUT_GRAPH_CONNECTOR_CENTER_RATIO = 0.5
export const INPUT_GRAPH_GUTTER_WIDTH_REM = 1.1

export const INPUT_GRAPH_BREAK = {
  connector: 'connector',
  before: 'before',
} as const

// Connector items become row turns when used as breaks. Markers stay with the next item when it fits.
export type InputGraphBreak = (typeof INPUT_GRAPH_BREAK)[keyof typeof INPUT_GRAPH_BREAK]

export type InputGraphRowBreak = {
  index: number
  consumed: boolean
}

type Chunk = {
  start: number
  end: number
  width: number
}

function getChunkWidth(widths: number[], start: number, end: number) {
  let width = 0
  for (let index = start; index < end; index += 1) width += widths[index] ?? 0
  return width
}

function startsChunk(breaks: Array<InputGraphBreak | undefined>, index: number) {
  const kind = breaks[index]
  if (kind === INPUT_GRAPH_BREAK.connector) return breaks[index + 1] !== INPUT_GRAPH_BREAK.connector
  return kind === INPUT_GRAPH_BREAK.before && breaks[index - 1] !== INPUT_GRAPH_BREAK.connector
}

function getChunks(widths: number[], breaks: Array<InputGraphBreak | undefined>, available: number) {
  const chunks: Chunk[] = []
  let start = 0

  const pushChunk = (chunkStart: number, chunkEnd: number) => {
    chunks.push({ start: chunkStart, end: chunkEnd, width: getChunkWidth(widths, chunkStart, chunkEnd) })
  }

  for (let index = 1; index <= widths.length; index += 1) {
    if (index < widths.length && !startsChunk(breaks, index)) continue
    const labelIndex = breaks[start] === INPUT_GRAPH_BREAK.connector ? start + 1 : start
    const splitsAfterLabel = breaks[labelIndex] === INPUT_GRAPH_BREAK.before
      && labelIndex + 1 < index
      && getChunkWidth(widths, labelIndex, index) > available
    if (splitsAfterLabel) {
      pushChunk(start, labelIndex + 1)
      pushChunk(labelIndex + 1, index)
    } else {
      pushChunk(start, index)
    }
    start = index
  }

  return chunks
}

export function packInputGraphRows(widths: number[], breaks: Array<InputGraphBreak | undefined>, available: number, spacing = { entry: 0, turn: 0 }) {
  const rows: number[][] = []
  const rowBreaks: InputGraphRowBreak[] = []
  let row: number[] = []
  let rowWidth = 0

  let remainingWidth = widths.reduce((total, width) => total + width, 0)

  for (const chunk of getChunks(widths, breaks, available - spacing.entry - spacing.turn)) {
    const consumed = breaks[chunk.start] === INPUT_GRAPH_BREAK.connector
    const firstItem = consumed ? chunk.start + 1 : chunk.start
    const rowAvailable = available - (rows.length > 0 ? spacing.entry : 0)
    const fits = rowWidth + chunk.width <= rowAvailable - spacing.turn || rowWidth + remainingWidth <= rowAvailable
    remainingWidth -= chunk.width
    const canBreak = chunk.start > 0 && firstItem < chunk.end
    if (row.length > 0 && !fits && canBreak) {
      rowBreaks.push({ index: chunk.start, consumed })
      rows.push(row)
      row = []
      rowWidth = 0
      for (let itemIndex = firstItem; itemIndex < chunk.end; itemIndex += 1) {
        row.push(itemIndex)
        rowWidth += widths[itemIndex] ?? 0
      }
      continue
    }

    for (let itemIndex = chunk.start; itemIndex < chunk.end; itemIndex += 1) {
      row.push(itemIndex)
      rowWidth += widths[itemIndex] ?? 0
    }
  }

  if (row.length > 0) rows.push(row)
  return { rows, breaks: rowBreaks }
}
