import type { ComponentProps } from 'react'
import { describe, expect, it } from 'vitest'
import { AXIS_NEGATIVE, AXIS_POSITIVE, INPUT_EDGE_KIND } from '@/engine'
import { STICK_CONTROL } from '@/engine/implementations/controllers/stick'
import { CONTROLLER_NOTATION } from '@/features/training/constants'
import { createCommandNotation } from '@/lib/notation-format'
import { NOTATION_PROFILES } from '@/lib/notation-profiles'
import { toTickSpan } from '@/engine/observers/input-analysis'
import { FEEDBACK_TONE } from '../drill-feedback'
import { getTimingStats } from '../input-timing'
import { PRESS_RECORDING_LIMIT_FRAMES } from '../raw-inputs'
import { InputTrainerProvider, useInputTrainer, type InputTrainer } from './input-trainer-context'
import { PressStatsTable } from './press-stats-table'
import { RawInputTimelineView } from './raw-input-timeline'
import { TimingStatsTable } from './timing-stats-table'
import { renderMarkup } from '@tests/render'
import { getGame } from '@tests/games'

const SCHEME = getGame('sf6').inputSchemes![0]!
const NOTATION = createCommandNotation(NOTATION_PROFILES.numpad, SCHEME)

function getText(markup: string) {
  return markup.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ')
}

describe('press statistics', () => {
  const render = (presses: ComponentProps<typeof PressStatsTable>['presses']) => renderMarkup(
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
  const buttonWindowFrames = 1
  const render = (timings: Parameters<typeof getTimingStats>[0]) => renderMarkup(
    <TimingStatsTable stats={getTimingStats(timings, buttonWindowFrames)} />,
  )

  it('compares buttons and directions and labels its scope', () => {
    const text = getText(render([{
      buttonGap: { gapMs: 10, first: 'LP', second: 'MP' },
      buttonDelayMs: -20,
      overlaps: [{ controls: [STICK_CONTROL.DOWN, STICK_CONTROL.RIGHT], overlapMs: -5 }],
    }]))
    expect(text).toContain('Between the two buttons 1 10 ms')
    expect(text).toContain('Last direction to button 1')
    expect(text).toContain('Down + Right together 1')
    expect(text).toContain('Includes available measurements from successful and failed reps.')
  })

  it('stay hidden without a timing', () => {
    expect(render([{ overlaps: [] }])).toBe('')
  })
})

describe('raw input timeline', () => {
  type TimelineProps = Partial<ComponentProps<typeof RawInputTimelineView>>
  const defaultFrameCount = 12
  const firstReadTick = 3
  const renderTimeline = (props: TimelineProps = {}) => renderMarkup(<RawInputTimelineView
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
      frameCount: defaultFrameCount,
      moveFrameCount: defaultFrameCount,
      hasPolledSource: true,
      reads: [{ startTick: firstReadTick, start: firstReadTick, length: 2, direction: { vertical: AXIS_NEGATIVE }, pressed: ['LP'] }],
      sources: [
        { sourceId: 'KeyS', bars: [{ start: 0, length: 3, afterLength: 0, isCarriedOver: true, isHeldPastLimit: false, durationMs: 400 }] },
        { sourceId: 'KeyT', bars: [{ start: 1, length: 2, afterLength: 0, isCarriedOver: false, isHeldPastLimit: false, durationMs: 35 }, { start: 9, length: 3, afterLength: 0, isCarriedOver: false, isHeldPastLimit: false }] },
      ],
    }}
    {...props}
  />)
  const render = (props?: TimelineProps) => getText(renderTimeline(props))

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

  it('marks the highlighted evidence frame on the Game row', () => {
    const markup = renderTimeline({
      evidenceMarker: { ...toTickSpan(firstReadTick), tone: FEEDBACK_TONE.FAILURE, label: 'LP came 2 frames too late.' },
    })
    expect(markup).toContain('class="raw-inputs-marker"')
    expect(markup).toContain('data-tone="failure"')
    expect(markup).toContain('aria-label="LP came 2 frames too late."')
    expect(getText(markup)).toContain('The highlighted frame on the Game row marks what drove this result.')
  })

  it('shows the entire button window even when the timeline recording ends earlier', () => {
    const windowStartTick = 10
    const windowEndTick = 14
    const markup = renderTimeline({
      buttonWindows: [{
        stage: 0,
        referenceTick: windowStartTick,
        minOffset: 0,
        maxOffset: windowEndTick - windowStartTick,
        buttonTick: windowStartTick,
      }],
    })
    expect(markup).toContain('class="raw-inputs-button-window" style="--start:10;--length:5"')
    expect(markup).toContain('aria-label="Allowed button window (frames 11–15)"')
    expect(markup).toContain('style="--columns:15"')
    expect(getText(markup)).toContain('The shaded band on the Game row shows the frames that count for button timing.')
  })

  it('stays hidden without a key', () => {
    const frameCount = 5
    expect(render({ timeline: { startTick: 0, frameCount, moveFrameCount: frameCount, hasPolledSource: false, reads: [], sources: [] } })).toBe('')
  })

  it('marks the part of a bar after the move and a press held past the 1-second limit', () => {
    const moveFrameCount = 4
    const moveFrameIndex = moveFrameCount - 1
    const markup = renderTimeline({
      timeline: {
        startTick: 0,
        frameCount: moveFrameCount + PRESS_RECORDING_LIMIT_FRAMES,
        moveFrameCount,
        hasPolledSource: false,
        reads: [{ startTick: moveFrameIndex, start: moveFrameIndex, length: 1, pressed: ['LP'] }],
        sources: [
          { sourceId: 'KeyS', bars: [{ start: 2, length: 5, afterLength: 3, isCarriedOver: false, isHeldPastLimit: false, durationMs: 83 }] },
          { sourceId: 'KeyT', bars: [{ start: moveFrameIndex, length: PRESS_RECORDING_LIMIT_FRAMES + 1, afterLength: PRESS_RECORDING_LIMIT_FRAMES, isCarriedOver: false, isHeldPastLimit: true }] },
        ],
      },
    })
    expect(markup).toContain('data-after="true"')
    expect(markup).toContain('data-limit="true"')
    expect(markup).toContain('class="raw-inputs-after"')
    expect(markup).toContain('title="Held for more than 1 second"')
    const text = getText(markup)
    expect(text).toContain('83 ms')
    expect(text).toContain('&gt; 1 s')
    expect(text).toContain('The striped part of a bar came after the move and did not affect the result.')
    expect(text).toContain('A press held for more than 1 second after the move stops recording there and stays out of the averages.')
  })
})

describe('input trainer context', () => {
  function GameName() {
    return useInputTrainer().game.name
  }

  it('is available only inside a trainer route', () => {
    expect(() => renderMarkup(<GameName />)).toThrow('must be used within an input trainer route')
    const trainer = { game: { name: 'Test game' } } as InputTrainer
    expect(renderMarkup(<InputTrainerProvider value={trainer}><GameName /></InputTrainerProvider>)).toBe('Test game')
  })
})
