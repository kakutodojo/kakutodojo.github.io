import { describe, expect, it } from 'vitest'
import { createFrameInputSource, parseFrames } from '@/engine/implementations/2d/sequence/test-harness'
import { CONTROLLER_NOTATION } from '@/features/training/constants'
import { DEFAULT_I18N } from '@/i18n/messages'
import { createCommandNotation } from '@/lib/notation-format'
import { NOTATION_PROFILES } from '@/lib/notation-profiles'
import { getPracticeGame, SF6_GAME_ID } from '@tests/games'
import { renderMarkup } from '@tests/render'
import { DRILL_SIDES, resolveDrillOptions } from '../drill-options'
import { createDrill } from '../drill-session'
import { resolveTrainerSettings } from '../trainer-settings'
import { AttemptInspector } from './attempt-inspector'
import { DrillSummary } from './drill-summary'

const GAME = getPracticeGame(SF6_GAME_ID)
const SCHEME = GAME.inputSchemes![0]!
const NOTATION = createCommandNotation(NOTATION_PROFILES.numpad, SCHEME)
const FAILED_THEN_CLEAN = '5*60 2 3 5+LP 5-LP 5*130 2 3 6+LP 5*10'

function getText(markup: string) {
  return markup.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ')
}

function enterFireballs(frames: string) {
  const options = resolveDrillOptions({ reps: 2, delay: 0 }, resolveTrainerSettings(undefined, GAME), {})
  const drill = createDrill({ exercise: { id: 'test', name: 'Test', input: '236P' }, scheme: SCHEME, game: GAME, options })
  const session = drill.createSession()
  const toInput = createFrameInputSource()
  for (const frame of parseFrames(frames)) session.step(toInput(frame, DRILL_SIDES[options.side].facing))
  const { attempts, holds } = session.getSnapshot()
  return {
    attempts,
    inspect: (shown = attempts) => getText(renderMarkup(<AttemptInspector
      gameId={GAME.id}
      scheme={SCHEME}
      side={options.side}
      attempts={shown}
      holds={holds}
      context={{ i18n: DEFAULT_I18N, drill, notation: NOTATION }}
      stages={[{ name: '236P', input: '236P' }]}
      controllerNotation={CONTROLLER_NOTATION.xbox}
    />)),
    summarize: () => getText(renderMarkup(<DrillSummary attempts={attempts} holds={holds} drill={drill} notation={NOTATION} controllerNotation={CONTROLLER_NOTATION.xbox} />)),
  }
}

describe('drill review', () => {
  it('explains the latest attempt', () => {
    const text = enterFireballs(FAILED_THEN_CLEAN).inspect()
    expect(text).toContain('× 1 ✓ 2 Perfect 3 frames')
    expect(text).toContain('What you entered ↓ ↘ → LP')
    expect(text).toContain('236P Completed Took 3 frames')
  })

  it('shows which part of a failed attempt was not completed', () => {
    const { attempts, inspect } = enterFireballs(FAILED_THEN_CLEAN)
    const text = inspect(attempts.slice(0, 1))
    expect(text).toContain('You got LP')
    expect(text).toContain('236P Not completed')
  })

  it('waits for the first attempt', () => {
    expect(enterFireballs('5').inspect()).toContain('Each attempt appears here with its frames and timing.')
  })

  it('summarizes every attempt', () => {
    expect(enterFireballs(FAILED_THEN_CLEAN).summarize()).toContain('Successes 1 of 2 Best streak 1 Average score 100 Average length 3 frames Fastest 3 frames Perfect 1')
  })
})
