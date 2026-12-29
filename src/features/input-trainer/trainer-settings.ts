import { DIRECTION_DISPLAY_STYLE, type DirectionDisplayStyle } from '@/features/controller/direction-display-style'
import { BINDING_LAYOUT, DEFAULT_CONTROLLER_NOTATION } from '@/features/training/constants'
import type { BindingLayout, ControllerNotation, Game } from '@/features/training/types'
import { NOTATION_PROFILE_ID, type NotationProfileId } from '@/lib/notation-profiles'
import { DRILL_SIDE, MIN_DELAY_FRAMES, type DrillSettings } from './drill-options'

export const ANY_CHARACTER = 'any'
export const HISTORY_ROWS = { MIN: 3, MAX: 20, DEFAULT: 5 } as const

export type TrainerSettings = DrillSettings & {
  notationProfile?: NotationProfileId
  directionStyle?: DirectionDisplayStyle
  controllerLayout?: BindingLayout
  controllerNotation?: ControllerNotation
  character?: string
  historyRows?: number
}

export function resolveTrainerSettings(saved: TrainerSettings | undefined, game: Pick<Game, 'inputDelayFrames' | 'notationProfile'>): Required<TrainerSettings> {
  return {
    side: saved?.side ?? DRILL_SIDE.P1,
    inputDelayFrames: saved?.inputDelayFrames ?? game.inputDelayFrames ?? MIN_DELAY_FRAMES,
    notationProfile: saved?.notationProfile ?? game.notationProfile ?? NOTATION_PROFILE_ID.NUMPAD,
    directionStyle: saved?.directionStyle ?? DIRECTION_DISPLAY_STYLE.PAD,
    controllerLayout: saved?.controllerLayout ?? BINDING_LAYOUT.keyboard,
    controllerNotation: saved?.controllerNotation ?? DEFAULT_CONTROLLER_NOTATION,
    character: saved?.character ?? ANY_CHARACTER,
    historyRows: saved?.historyRows ?? HISTORY_ROWS.DEFAULT,
  }
}
