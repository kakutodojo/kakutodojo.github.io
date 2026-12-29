import { describe, expect, it } from 'vitest'
import { CONTROLLER_NOTATION } from '@/features/training/constants'
import { startTestDrill } from '@tests/drill'
import { getPracticeGame, SF6_GAME_ID } from '@tests/games'
import { renderMarkup } from '@tests/render'
import { DRILL_SIDE, resolveDrillOptions, type DrillSide } from '../drill-options'
import { resolveTrainerSettings } from '../trainer-settings'
import { AttemptInspector } from './attempt-inspector'
import { DrillSummary } from './drill-summary'

const GAME = getPracticeGame(SF6_GAME_ID)
const SCHEME = GAME.inputSchemes![0]!
const FIREBALL_INPUT = '236P'
const FAILED_THEN_CLEAN = '5*60 2 3 5+LP 5-LP 5*130 2 3 6+LP 5*10'

function getText(markup: string) {
  return markup.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ')
}

function enterFireballs(frames: string, side: DrillSide = DRILL_SIDE.P1, isStopped = false) {
  const options = resolveDrillOptions({ reps: 2, delay: 0, side }, resolveTrainerSettings(undefined, GAME), {})
  const { drill, session, context, run } = startTestDrill({
    exercise: { id: 'test', name: 'Test', input: FIREBALL_INPUT },
    scheme: SCHEME,
    game: GAME,
    options,
    directionNotation: SCHEME.directionNotation,
  })
  const { attempts } = run(frames)
  if (isStopped) session.stop()
  return {
    attempts,
    inspect: (shown = attempts) => getText(renderMarkup(<AttemptInspector
      gameId={GAME.id}
      scheme={SCHEME}
      side={side}
      attempts={shown}
      context={context}
      stages={[{ name: FIREBALL_INPUT, input: FIREBALL_INPUT }]}
      controllerNotation={CONTROLLER_NOTATION.xbox}
      onSelectResult={() => undefined}
    />)),
    summarize: () => getText(renderMarkup(<DrillSummary
      attempts={attempts}
      side={side}
      isStopped={isStopped}
      drill={drill}
      notation={context.notation}
      directionNotation={SCHEME.directionNotation}
      controllerNotation={CONTROLLER_NOTATION.xbox}
      onInspectAttempt={() => undefined}
    />)),
  }
}

describe('drill review', () => {
  it('explains the latest attempt and shows grades on attempt buttons', () => {
    const text = enterFireballs(FAILED_THEN_CLEAN).inspect()
    expect(text).toContain('× 1 ✓ 2 Perfect Perfect 3 frames')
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

  it('starts the summary with diagnosis, labels success-only metrics, and keeps side and stopped status', () => {
    const completed = enterFireballs(FAILED_THEN_CLEAN).summarize()
    expect(completed).toContain('Player 1')
    expect(completed).toContain('Early button timing caused the 1 miss.')
    expect(completed).toContain('Press LP as you reach 6.')
    expect(completed).toContain('Inspect attempt 1')
    expect(completed).toContain('Successes 1 of 2 Best streak 1 Average score 100 Average length 3 frames Fastest 3 frames Perfect 1')
    expect(completed).toContain('Score and length use successful reps only.')
    expect(completed).not.toContain('averaged')
    expect(completed).not.toContain('Stopped')

    const stoppedPlayerTwo = enterFireballs(FAILED_THEN_CLEAN, DRILL_SIDE.P2, true)
    expect(stoppedPlayerTwo.summarize()).toContain('Player 2 · Stopped')
    expect(stoppedPlayerTwo.inspect()).toContain('What you entered ↓ ↙ ← LP')
  })
})
