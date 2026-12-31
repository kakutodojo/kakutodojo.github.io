import { describe, expect, it } from 'vitest'
import { INPUT_EXERCISE_PHASE } from '@/engine/implementations/game-modes/input-exercise'
import { SESSION_STATUS } from '@/features/controller/use-input-session'
import { CONTROLLER_NOTATION } from '@/features/training/constants'
import { COUNTDOWN, startTestDrill, WAIT_FOR_GRADING } from '@tests/drill'
import { getPracticeGame, SF6_GAME_ID } from '@tests/games'
import { renderMarkup } from '@tests/render'
import { DRILL_SIDE, resolveDrillOptions, type DrillSide } from '../drill-options'
import { resolveTrainerSettings } from '../trainer-settings'
import { AttemptInspector } from './attempt-inspector'
import { DrillStatus } from './drill-status'
import { DrillSummary } from './drill-summary'

const GAME = getPracticeGame(SF6_GAME_ID)
const SCHEME = GAME.inputSchemes![0]!
const FIREBALL_INPUT = '236P'
const FAILED = `${COUNTDOWN}2 3 5+LP 5-LP 5*150`
const FAILED_THEN_CLEAN = `${FAILED} 2 3 6+LP ${WAIT_FOR_GRADING}`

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

  it('flags a close call on the badge and highlights the last frame of the button window', () => {
    const options = resolveDrillOptions({ reps: 1, delay: 0 }, resolveTrainerSettings(undefined, GAME), {})
    const { context, run } = startTestDrill({
      exercise: { id: 'test', name: 'Test', input: FIREBALL_INPUT },
      scheme: SCHEME,
      game: GAME,
      options,
      directionNotation: SCHEME.directionNotation,
    })
    const { attempts } = run(`${COUNTDOWN}2 3 6 5*8 5+LP 5-LP ${WAIT_FOR_GRADING}`)
    const markup = renderMarkup(<AttemptInspector
      gameId={GAME.id}
      scheme={SCHEME}
      side={DRILL_SIDE.P1}
      attempts={attempts}
      context={context}
      stages={[{ name: FIREBALL_INPUT, input: FIREBALL_INPUT }]}
      controllerNotation={CONTROLLER_NOTATION.xbox}
      onSelectResult={() => undefined}
    />)
    expect(markup).toContain('data-success="true" data-tone="warning"')
    expect(markup).toContain('Sloppy')
    expect(markup).toContain('data-tone="warning"')
    expect(markup).toContain('LP came on the last frame that counts.')
    expect(markup).toContain('class="raw-inputs-button-window"')
    expect(markup).toContain('class="raw-inputs-marker" data-tone="warning"')
    expect(markup).toContain('aria-label="LP came on the last frame that counts."')
  })

  it('waits for the first attempt', () => {
    expect(enterFireballs('5').inspect()).toContain('Each attempt appears here with its frames and timing.')
  })

  it('starts the summary with diagnosis, says which attempts each number uses, and keeps side and stopped status', () => {
    const completed = enterFireballs(FAILED_THEN_CLEAN).summarize()
    expect(completed).toContain('Player 1')
    expect(completed).toContain('Early button timing caused the 1 miss.')
    expect(completed).toContain('Press LP as you reach 6.')
    expect(completed).toContain('Inspect attempt 1')
    expect(completed).toContain('Successes 1 of 2 Best streak 1 Score 40 Average with the move 100 Average without the move -20 Average length 3 frames Fastest 3 frames Perfect 1')
    expect(completed).toContain('The score uses every attempt, and no input counts as 0. Length uses successful reps only.')
    const missed = enterFireballs(FAILED).summarize()
    expect(missed).toContain('The score uses every attempt, and no input counts as 0.')
    expect(missed).not.toContain('Length uses successful reps only.')
    expect(completed).not.toContain('averaged')
    expect(completed).not.toContain('Stopped')

    const stoppedPlayerTwo = enterFireballs(FAILED_THEN_CLEAN, DRILL_SIDE.P2, true)
    expect(stoppedPlayerTwo.summarize()).toContain('Player 2 · Stopped')
    expect(stoppedPlayerTwo.inspect()).toContain('What you entered ↓ ↙ ← LP')
  })

  it('keeps “Go!” active during closing and highlights the final stage only after grading', () => {
    const options = resolveDrillOptions({ reps: 2, delay: 0 }, resolveTrainerSettings(undefined, GAME), {})
    const { run } = startTestDrill({
      exercise: { id: 'test', name: 'Test', input: FIREBALL_INPUT },
      scheme: SCHEME,
      game: GAME,
      options,
      directionNotation: SCHEME.directionNotation,
    })
    const renderStatus = (snapshot: ReturnType<typeof run>) => renderMarkup(<DrillStatus
      snapshot={snapshot}
      status={SESSION_STATUS.RUNNING}
      stages={[{ name: FIREBALL_INPUT, input: FIREBALL_INPUT }]}
      reps={2}
      configuration="Classic"
      feedback={undefined}
      actions={null}
    />)

    const closing = run(`${COUNTDOWN}2 3 6+LP 5-LP 5*2`)
    expect(closing.phase).toBe(INPUT_EXERCISE_PHASE.CLOSING)
    const closingMarkup = renderStatus(closing)
    const closingText = getText(closingMarkup)
    expect(closingText).toContain('Go!')
    expect(closingText).toContain('Enter the shown input before time runs out.')
    expect(closingText).not.toContain('Wait for the next one')
    expect(closingMarkup).not.toContain('class="is-done"')

    const feedback = run(WAIT_FOR_GRADING)
    expect(feedback.phase).toBe(INPUT_EXERCISE_PHASE.FEEDBACK)
    const feedbackMarkup = renderStatus(feedback)
    const feedbackText = getText(feedbackMarkup)
    expect(feedbackText).toContain('Wait for the next one')
    expect(feedbackText).not.toContain('Go!')
    expect(feedbackMarkup).toContain('class="is-done"')
  })
})
