import type { TimingOrigin } from '../types'

export const attemptStartOrigin: TimingOrigin = {
  id: 'attempt-start',
  appliesTo(_command, stage) {
    return stage === 0
  },
  originTick(_command, _stage, context) {
    return context.minSampleTick
  },
}
