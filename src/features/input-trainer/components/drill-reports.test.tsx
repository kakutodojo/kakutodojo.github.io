import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import gameSource from '../../../../data/games/sf6/game.yaml?raw'
import { AXIS_NEGATIVE, AXIS_POSITIVE, INPUT_EDGE_KIND } from '@/engine'
import { STICK_CONTROL } from '@/engine/implementations/controllers/stick'
import { CONTROLLER_NOTATION } from '@/features/training/constants'
import type { Game } from '@/features/training/types'
import { createCommandNotation } from '@/lib/notation-format'
import { NOTATION_PROFILES } from '@/lib/notation-profiles'
import { InputTrainerProvider, useInputTrainer, type InputTrainer } from './input-trainer-context'
import { PressStatsTable } from './press-stats-table'
import { RawInputTimelineView } from './raw-input-timeline'
import { TimingStatsTable } from './timing-stats-table'

const SCHEME = (parse(gameSource) as Game).inputSchemes![0]!
const NOTATION = createCommandNotation(NOTATION_PROFILES.numpad, SCHEME)

function getText(markup: string) {
  return markup.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ')
}

describe('press statistics', () => {
  const render = (presses: ComponentProps<typeof PressStatsTable>['presses']) => renderToStaticMarkup(
    <PressStatsTable presses={presses} notation={NOTATION} controllerNotation={CONTROLLER_NOTATION.xbox} />,
  )

  it('lists buttons and directions with their keys', () => {
    const text = getText(render([
      { sourceId: 'KeyT', inputs: [{ input: 'LP', inputKind: INPUT_EDGE_KIND.BUTTON }], durationMs: 40 },
      { sourceId: 'KeyT', inputs: [{ input: 'LP', inputKind: INPUT_EDGE_KIND.BUTTON }], durationMs: 60 },
      { sourceId: 'KeyS', inputs: [{ input: STICK_CONTROL.DOWN, inputKind: INPUT_EDGE_KIND.CONTROL }], durationMs: 100 },
    ]))
    expect(text).toContain('All buttons 2 50 ms 3.0F 40 ms 60 ms LP T 2')
    expect(text).toContain('All directions 1 100 ms 6.0F 100 ms 100 ms Down S 1')
  })

  it('stay hidden without a press', () => {
    expect(render([])).toBe('')
  })
})

describe('timing statistics', () => {
  const render = (timings: ComponentProps<typeof TimingStatsTable>['timings']) => renderToStaticMarkup(
    <TimingStatsTable timings={timings} buttonWindowFrames={1} notation={NOTATION} />,
  )

  it('compares buttons and directions and notes what went wrong', () => {
    const text = getText(render([{
      buttonGap: { gapMs: 10, first: 'LP', second: 'MP' },
      buttonDelayMs: -20,
      overlaps: [{ controls: [STICK_CONTROL.DOWN, STICK_CONTROL.RIGHT], overlapMs: -5 }],
    }]))
    expect(text).toContain('Between the two buttons 1 10 ms')
    expect(text).toContain('Last direction to button 1')
    expect(text).toContain('Down + Right together 1')
    expect(text).toContain('The button came before the last direction once.')
    expect(text).toContain('Down + Right had no overlap once.')
  })

  it('stay hidden without a timing', () => {
    expect(render([{ overlaps: [] }])).toBe('')
  })
})

describe('raw input timeline', () => {
  const render = (props: Partial<ComponentProps<typeof RawInputTimelineView>> = {}) => getText(renderToStaticMarkup(<RawInputTimelineView
    gameId="test"
    scheme={SCHEME}
    facing={AXIS_POSITIVE}
    attemptStartMs={0}
    controllerNotation={CONTROLLER_NOTATION.xbox}
    timing={['MP came 10 ms after LP.']}
    inputDelayFrames={2}
    addsInputDelay={false}
    onInputDelayChange={() => undefined}
    timeline={{
      startTick: 0,
      frameCount: 12,
      hasPolledSource: true,
      reads: [{ startTick: 3, start: 3, length: 2, direction: { vertical: AXIS_NEGATIVE }, pressed: ['LP'] }],
      sources: [
        { sourceId: 'KeyS', bars: [{ start: 0, length: 3, isCarriedOver: true, durationMs: 400 }] },
        { sourceId: 'KeyT', bars: [{ start: 1, length: 2, isCarriedOver: false, durationMs: 35 }, { start: 9, length: 3, isCarriedOver: false }] },
      ],
    }}
    {...props}
  />))

  it('shows what the game read above the time of each key', () => {
    const text = render()
    expect(text).toContain('Game 5 10 ↓ LP S T 35 ms MP came 10 ms after LP.')
    expect(text, 'a key held since before the attempt has no length').not.toContain('400 ms')
    expect(text).toContain('A faded bar began before this attempt.')
    expect(text).toContain('Browsers report a pad once per screen refresh')
  })

  it('explains where the bars are', () => {
    expect(render()).toContain('The game reads it 2 frames later.')
    expect(render({ addsInputDelay: true })).toContain('Each bar is moved 2 frames later')
    expect(render({ inputDelayFrames: 0 })).not.toMatch(/input delay|Each bar/)
  })

  it('stays hidden without a key', () => {
    expect(render({ timeline: { startTick: 0, frameCount: 5, hasPolledSource: false, reads: [], sources: [] } })).toBe('')
  })
})

describe('input trainer context', () => {
  function GameName() {
    return useInputTrainer().game.name
  }

  it('is available only inside a trainer route', () => {
    expect(() => renderToStaticMarkup(<GameName />)).toThrow('must be used within an input trainer route')
    const trainer = { game: { name: 'Test game' } } as InputTrainer
    expect(renderToStaticMarkup(<InputTrainerProvider value={trainer}><GameName /></InputTrainerProvider>)).toBe('Test game')
  })
})
