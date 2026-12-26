import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { BUTTON_INPUT_ACTION, PLAYER_SIDE } from './constants'
import type { ButtonInputAction, PlayerSide } from './types'

export const PLAYER_SIDE_LABELS: Readonly<Record<PlayerSide, MessageDescriptor>> = {
  [PLAYER_SIDE.playerOne]: msg({ id: 'training.playerSide.one' }),
  [PLAYER_SIDE.playerTwo]: msg({ id: 'training.playerSide.two' }),
}

export const BUTTON_ACTION_LABELS: Readonly<Record<ButtonInputAction, MessageDescriptor>> = {
  [BUTTON_INPUT_ACTION.press]: msg({ id: 'training.pressType.press' }),
  [BUTTON_INPUT_ACTION.hold]: msg({ id: 'training.pressType.hold' }),
  [BUTTON_INPUT_ACTION.release]: msg({ id: 'training.pressType.release' }),
}
