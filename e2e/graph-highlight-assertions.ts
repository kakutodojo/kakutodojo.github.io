import { expect, type Locator } from 'playwright/test'

const CONNECTOR_SAMPLE_INSET_PX = 2
const SAMPLE_OFFSET_FROM_CENTER_PX = 3
const RGB_CHANNEL_COUNT = 3
const MAX_CHANNEL_DIFFERENCE = 2

type Point = { x: number; y: number }
type BrowserElement = {
  getAttribute: (name: string) => string | null
  getBoundingClientRect: () => { left: number; right: number; top: number; height: number }
  querySelectorAll: <T = BrowserElement>(selector: string) => T[]
  querySelector: (selector: string) => BrowserElement | null
}
type BrowserPath = { getPointAtLength: (length: number) => Point; getTotalLength: () => number }
type Bitmap = { width: number; height: number }
type PixelContext = {
  fillStyle: string
  fillRect: (x: number, y: number, width: number, height: number) => void
  drawImage: (bitmap: Bitmap, x: number, y: number) => void
  getImageData: (x: number, y: number, width: number, height: number) => { data: Uint8ClampedArray }
}
type PixelCanvas = { width: number; height: number; getContext: (kind: string) => PixelContext | null }

export async function expectContinuousGraphHighlight(graph: Locator) {
  const { points, fill } = await graph.evaluate((element, { connectorInset, offsetFromCenter }) => {
    const root = element as unknown as BrowserElement
    const bounds = root.getBoundingClientRect()
    const points = Array.from(root.querySelectorAll<BrowserPath>('.input-graph-highlights path')).flatMap((path) => {
      const start = path.getPointAtLength(0)
      const end = path.getPointAtLength(path.getTotalLength())
      return [{ x: start.x + connectorInset, y: start.y + offsetFromCenter, kind: 'exit' }, { x: end.x - connectorInset, y: end.y + offsetFromCenter, kind: 'entry' }]
    })
    for (const row of root.querySelectorAll('.input-graph-row')) {
      const items = Array.from(row.querySelectorAll(':scope > [data-input-graph-item]'))
      for (let index = 1; index < items.length; index += 1) {
        const previous = items[index - 1]!
        const current = items[index]!
        const previousHighlight = previous.getAttribute('data-highlight')
        if (!previousHighlight || previousHighlight !== current.getAttribute('data-highlight')) continue
        const left = previous.getBoundingClientRect()
        const right = current.getBoundingClientRect()
        points.push({ x: (left.right + right.left) / 2 - bounds.left, y: left.top + left.height / 2 - bounds.top + offsetFromCenter, kind: 'between' })
      }
    }
    const rect = root.querySelector('.input-graph-highlights rect')!
    const browser = globalThis as unknown as { getComputedStyle: (element: BrowserElement) => { fill: string } }
    return { points, fill: browser.getComputedStyle(rect).fill }
  }, { connectorInset: CONNECTOR_SAMPLE_INSET_PX, offsetFromCenter: SAMPLE_OFFSET_FROM_CENTER_PX })
  expect(points.length).toBeGreaterThan(0)
  const png = await graph.screenshot({ scale: 'css' })
  const samples = await graph.page().evaluate(async ({ bytes, points, fill, rgbChannels }) => {
    const browser = globalThis as unknown as { document: { createElement: (tag: string) => PixelCanvas }; createImageBitmap: (blob: Blob) => Promise<Bitmap> }
    const canvas = browser.document.createElement('canvas')
    const context = canvas.getContext('2d')!
    context.fillStyle = fill
    context.fillRect(0, 0, 1, 1)
    const expected = Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, rgbChannels)
    const bitmap = await browser.createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    context.drawImage(bitmap, 0, 0)
    return points.map((point) => {
      const actual = Array.from(context.getImageData(Math.round(point.x), Math.round(point.y), 1, 1).data).slice(0, rgbChannels)
      return { point, actual, expected, difference: Math.max(...actual.map((channel, index) => Math.abs(channel - expected[index]!))) }
    })
  }, { bytes: [...png], points, fill, rgbChannels: RGB_CHANNEL_COUNT })
  for (const sample of samples) expect(sample.difference, `Highlight gap: ${JSON.stringify(sample)}`).toBeLessThanOrEqual(MAX_CHANNEL_DIFFERENCE)
}
