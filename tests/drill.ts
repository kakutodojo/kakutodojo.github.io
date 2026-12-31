import { NEUTRAL_NUMPAD_DIRECTION } from '@/engine/implementations/2d/directions'
import { createFrameInputSource, parseFrames } from '@/engine/implementations/2d/sequence/test-harness'
import { DEFAULT_COUNTDOWN_FRAMES, DEFAULT_TIMEOUT_FRAMES } from '@/engine/implementations/game-modes/input-exercise-goal'
import { getAttemptFeedback, getAttemptReview, getLiveFeedback, type FeedbackContext } from '@/features/input-trainer/drill-feedback'
import { DRILL_SIDES } from '@/features/input-trainer/drill-options'
import { createDrill } from '@/features/input-trainer/drill-session'
import { DEFAULT_I18N } from '@/i18n/messages'
import { createCommandNotation } from '@/lib/notation-format'
import { NOTATION_PROFILES } from '@/lib/notation-profiles'

export const COUNTDOWN = `${NEUTRAL_NUMPAD_DIRECTION}*${DEFAULT_COUNTDOWN_FRAMES} `
export const ONE_FRAME_BEFORE_GO = `${NEUTRAL_NUMPAD_DIRECTION}*${DEFAULT_COUNTDOWN_FRAMES - 1}`
export const WAIT_FOR_GRADING = `${NEUTRAL_NUMPAD_DIRECTION}*20`
export const WAIT_FOR_TIMEOUT = `${NEUTRAL_NUMPAD_DIRECTION}*${DEFAULT_TIMEOUT_FRAMES + 1}`

type TestDrillOptions = Parameters<typeof createDrill>[0] & Pick<FeedbackContext, 'directionNotation'> & { seed?: number }

export function startTestDrill({ directionNotation, seed, ...definition }: TestDrillOptions) {
  const drill = createDrill(definition)
  const session = drill.createSession({ seed })
  const toInput = createFrameInputSource()
  const { facing } = DRILL_SIDES[definition.options.side]
  const notation = createCommandNotation(NOTATION_PROFILES.numpad, definition.scheme)
  const context = { i18n: DEFAULT_I18N, drill, notation, directionNotation }
  const getLastResult = () => session.getSnapshot().attempts.at(-1)!.result
  return {
    drill,
    session,
    context,
    run(frames: string) {
      for (const frame of parseFrames(frames)) session.step(toInput(frame, facing))
      return session.getSnapshot()
    },
    getFeedback: () => getAttemptFeedback(getLastResult(), context),
    getReview: () => getAttemptReview(getLastResult(), context),
    getLiveHint: () => getLiveFeedback(session.getSnapshot().report, context),
  }
}
