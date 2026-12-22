import type { TimingOrigin } from '../types'

export const previousStageOrigin: TimingOrigin = {
  id: 'previous-stage',
  appliesTo(_command, stage) {
    return stage > 0
  },
  originTick(_command, _stage, context) {
    return context.previousStageEndTick
  },
}
