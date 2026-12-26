import { NEUTRAL_NUMPAD_DIRECTION, NUMPAD_DIRECTION_STEPS } from '@/engine/implementations/2d/directions'
import { mirrorDirection, type DirectionNotation } from './eddieinput'

export const NOTATION_PROFILE_ID = {
  NUMPAD: 'numpad',
  ARROWS: 'arrows',
  MOTIONS: 'motions',
  LETTERS: 'letters',
} as const

export type NotationProfileId = typeof NOTATION_PROFILE_ID[keyof typeof NOTATION_PROFILE_ID]

export type NotationProfile = {
  id: NotationProfileId
  name: string
  directions: Readonly<Record<string, string>>
  directionSeparator: string
  buttonSeparator: string
  isScreenRelative?: boolean
  drawsMotions?: boolean
}

const DIRECTION_BUTTON_SEPARATOR = ' + '
const ARROW_DIRECTIONS = { 1: '↙', 2: '↓', 3: '↘', 4: '←', [NEUTRAL_NUMPAD_DIRECTION]: '○', 6: '→', 7: '↖', 8: '↑', 9: '↗' }

export const NOTATION_PROFILES: Readonly<Record<NotationProfileId, NotationProfile>> = {
  [NOTATION_PROFILE_ID.NUMPAD]: {
    id: NOTATION_PROFILE_ID.NUMPAD,
    name: 'Numpad',
    directions: Object.fromEntries([...NUMPAD_DIRECTION_STEPS.keys()].map((digit) => [digit, digit])),
    directionSeparator: '',
    buttonSeparator: '',
  },
  [NOTATION_PROFILE_ID.ARROWS]: {
    id: NOTATION_PROFILE_ID.ARROWS,
    name: 'Arrows',
    directions: ARROW_DIRECTIONS,
    directionSeparator: '',
    buttonSeparator: DIRECTION_BUTTON_SEPARATOR,
    isScreenRelative: true,
  },
  [NOTATION_PROFILE_ID.MOTIONS]: {
    id: NOTATION_PROFILE_ID.MOTIONS,
    name: 'Motion icons',
    directions: ARROW_DIRECTIONS,
    directionSeparator: '',
    buttonSeparator: DIRECTION_BUTTON_SEPARATOR,
    isScreenRelative: true,
    drawsMotions: true,
  },
  [NOTATION_PROFILE_ID.LETTERS]: {
    id: NOTATION_PROFILE_ID.LETTERS,
    name: 'Letters (df, db)',
    directions: { 1: 'db', 2: 'd', 3: 'df', 4: 'b', [NEUTRAL_NUMPAD_DIRECTION]: 'n', 6: 'f', 7: 'ub', 8: 'u', 9: 'uf' },
    directionSeparator: ', ',
    buttonSeparator: DIRECTION_BUTTON_SEPARATOR,
  },
}

export function mirrorNotationProfile(profile: NotationProfile, notation: DirectionNotation): NotationProfile {
  if (!profile.isScreenRelative) return profile
  const directions = Object.entries(profile.directions).map(([digit, token]) => [digit, profile.directions[mirrorDirection(digit, notation)] ?? token])
  return { ...profile, directions: Object.fromEntries(directions) }
}

export function isNotationProfileId(value: unknown): value is NotationProfileId {
  return typeof value === 'string' && Object.hasOwn(NOTATION_PROFILES, value)
}

export type NotationButtons = {
  actions: readonly string[]
  buttonAliases?: Readonly<Record<string, readonly string[]>>
}

export function getButtonTokens({ actions, buttonAliases = {} }: NotationButtons): string[] {
  return [
    ...actions,
    ...Object.entries(buttonAliases).flatMap(([alias, buttons]) => buttons.map((_, index) => alias.repeat(index + 1))),
  ]
}
