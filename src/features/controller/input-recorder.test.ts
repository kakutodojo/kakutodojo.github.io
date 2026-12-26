import { describe, expect, it } from 'vitest'
import { INPUT_EDGE_KIND, INPUT_EDGE_SOURCE } from '@/engine'
import { createInputRecorder } from './input-recorder'

const { EVENT, POLLED } = INPUT_EDGE_SOURCE
const button = (input: string) => ({ input, inputKind: INPUT_EDGE_KIND.BUTTON })
const control = (input: string) => ({ input, inputKind: INPUT_EDGE_KIND.CONTROL })

function createKeys() {
  const recorder = createInputRecorder()
  return {
    recorder,
    down: (key: string, timeMs: number, ...inputs: ReturnType<typeof button | typeof control>[]) => recorder.press(key, inputs, timeMs, EVENT),
    up: (key: string, timeMs: number) => recorder.release(key, timeMs, EVENT),
  }
}

describe('createInputRecorder', () => {
  it('gives each edge to the frame its timestamp falls in', () => {
    const { recorder, down, up } = createKeys()
    down('S', 5, control('down'))
    down('D', 20, control('right'))
    up('S', 36)
    down('T', 40, button('LP'))
    const frames = [16, 32, 48].map((boundary) => recorder.sample(boundary))
    expect(frames.map(({ directionalButtons }) => directionalButtons?.held)).toEqual([['down'], ['down', 'right'], ['right']])
    expect(frames.map(({ pressed }) => pressed)).toEqual([[], [], ['LP']])
    expect(frames[2]?.timing).toMatchObject({ sampledAtMs: 48, edges: [
      { input: 'down', inputKind: 'control', change: 'release', timeMs: 36, source: 'event' },
      { input: 'LP', inputKind: 'button', change: 'press', timeMs: 40, source: 'event' },
    ] })
  })

  it('tells which keys were held on each frame, whatever they are bound to', () => {
    const { recorder, down, up } = createKeys()
    down('S', 5, control('down'))
    down('ArrowDown', 10, control('down'))
    down('Q', 12)
    up('S', 20)
    up('ArrowDown', 40)
    const holds = [16, 32, 48, 64].map((boundary) => recorder.sample(boundary).timing?.sourceHolds)
    expect(holds).toEqual([
      [{ sourceId: 'S', inputs: [control('down')], source: 'event', startMs: 5 }, { sourceId: 'ArrowDown', inputs: [control('down')], source: 'event', startMs: 10 }],
      [{ sourceId: 'S', inputs: [control('down')], source: 'event', startMs: 5, endMs: 20 }, { sourceId: 'ArrowDown', inputs: [control('down')], source: 'event', startMs: 10 }],
      [{ sourceId: 'ArrowDown', inputs: [control('down')], source: 'event', startMs: 10, endMs: 40 }],
      [],
    ])
  })

  it('misses a tap between two reads but keeps its raw edges', () => {
    const { recorder, down, up } = createKeys()
    down('S', 4, control('down'))
    down('T', 5, button('LP'))
    up('S', 8)
    up('T', 9)
    const sampled = recorder.sample(16)
    expect(sampled).toMatchObject({ held: [], pressed: [], directionalButtons: { held: [], pressed: [] } })
    expect(sampled.timing?.edges).toHaveLength(4)
    expect(sampled.timing?.sourceHolds).toHaveLength(2)
  })

  it('reads a short tap that is held at the moment of the read', () => {
    const { recorder, down, up } = createKeys()
    down('T', 14, button('LP'))
    up('T', 18)
    expect(recorder.sample(16)).toMatchObject({ held: ['LP'], pressed: ['LP'], released: [] })
    expect(recorder.sample(32)).toMatchObject({ held: [], pressed: [], released: ['LP'] })
  })

  it('sees one held press when a button is tapped again between two frames', () => {
    const { recorder, down, up } = createKeys()
    down('T', 4, button('LP'))
    recorder.sample(16)
    up('T', 20)
    down('T', 25, button('LP'))
    expect(recorder.sample(32)).toMatchObject({ held: ['LP'], pressed: [], released: [] })
  })

  it('joins directions only when both are held at the moment of the read', () => {
    const { recorder, down, up } = createKeys()
    const getHeld = (boundary: number) => recorder.sample(boundary).directionalButtons?.held
    down('A', 4, control('left'))
    expect(getHeld(16)).toEqual(['left'])
    down('S', 20, control('down'))
    up('A', 24)
    expect(getHeld(32), 'a diagonal between two reads').toEqual(['down'])
    down('D', 46, control('right'))
    up('S', 50)
    expect(getHeld(48)).toEqual(['down', 'right'])
    expect(getHeld(64)).toEqual(['right'])
    down('A', 78, control('left'))
    up('D', 82)
    expect(getHeld(80), 'opposites are left to the SOCD mode').toEqual(['right', 'left'])
    expect(getHeld(96)).toEqual(['left'])
  })

  it('expands a macro on one frame and shares its buttons with other keys', () => {
    const { recorder, down, up } = createKeys()
    down('T', 2, button('LP'))
    down('throw', 5, button('LP'), button('LK'))
    expect(recorder.sample(16)).toMatchObject({ held: ['LP', 'LK'], pressed: ['LP', 'LK'] })
    up('throw', 20)
    expect(recorder.sample(32)).toMatchObject({ held: ['LP'], released: ['LK'] })
  })

  it('keeps what is held when another device releases it with an earlier time', () => {
    const { recorder, up, down } = createKeys()
    down('A', 4, control('left'))
    recorder.sample(16)
    recorder.press('stick', [control('left')], 30, POLLED)
    recorder.release('stick', 40, POLLED)
    up('A', 28)
    down('A', 36, control('left'))
    expect(recorder.sample(48)).toMatchObject({ directionalButtons: { held: ['left'], pressed: [], released: [] } })
    expect(recorder.getLiveInput().controls).toEqual(['left'])
    up('A', 60)
    expect(recorder.sample(64)).toMatchObject({ directionalButtons: { held: [], released: ['left'] } })
  })

  it('ignores key repeat and keeps other devices held', () => {
    const { recorder, down } = createKeys()
    down('T', 2, button('LP'))
    down('T', 6, button('LP'))
    recorder.press('gamepad', [control('left')], 7, POLLED)
    expect(recorder.sample(16).timing?.edges).toHaveLength(2)
    expect(recorder.getLiveInput()).toEqual({ controls: ['left'], buttons: ['LP'] })
    recorder.release('T', 20, EVENT)
    expect(recorder.getLiveInput()).toEqual({ controls: ['left'], buttons: [] })
    expect(recorder.sample(32)).toMatchObject({ held: [], released: ['LP'], directionalButtons: { held: ['left'] } })
  })
})
