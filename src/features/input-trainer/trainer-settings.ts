import { DIRECTION_DISPLAY_STYLE } from '@/features/controller/direction-display-style'
import { BINDING_LAYOUT, DEFAULT_CONTROLLER_NOTATION } from '@/features/training/constants'
import type { Game } from '@/features/training/types'
import { NOTATION_PROFILE_ID } from '@/lib/notation-profiles'
import type { TrainerSettings } from '@/store/input-trainer-store'
import { DRILL_SIDE, MIN_DELAY_FRAMES } from './drill-options'

export const ANY_CHARACTER = 'any'

export function resolveTrainerSettings(saved: TrainerSettings | undefined, game: Pick<Game, 'inputDelayFrames' | 'notationProfile'>): Required<TrainerSettings> {
  return {
    side: saved?.side ?? DRILL_SIDE.P1,
    inputDelayFrames: saved?.inputDelayFrames ?? game.inputDelayFrames ?? MIN_DELAY_FRAMES,
    notationProfile: saved?.notationProfile ?? game.notationProfile ?? NOTATION_PROFILE_ID.NUMPAD,
    directionStyle: saved?.directionStyle ?? DIRECTION_DISPLAY_STYLE.PAD,
    controllerLayout: saved?.controllerLayout ?? BINDING_LAYOUT.keyboard,
    controllerNotation: saved?.controllerNotation ?? DEFAULT_CONTROLLER_NOTATION,
    character: saved?.character ?? ANY_CHARACTER,
  }
}
