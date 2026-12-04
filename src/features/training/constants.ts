import type { ControllerButton } from './types'

export const GAME_STATE = {
  enabled: 'enabled',
  disabled: 'disabled',
  hidden: 'hidden',
} as const
export const PLAYER_SIDE = {
  playerOne: 'Player 1',
  playerTwo: 'Player 2',
} as const
export const PLAYER_SIDES = [PLAYER_SIDE.playerOne, PLAYER_SIDE.playerTwo] as const
export const INPUT_HISTORY_ORDER = {
  topToBottom: 'top-to-bottom',
  bottomToTop: 'bottom-to-top',
} as const
export const BUTTON_INPUT_ACTION = {
  press: 'press',
  hold: 'hold',
  release: 'release',
} as const
export const BUTTON_INPUT_ACTIONS = [BUTTON_INPUT_ACTION.press, BUTTON_INPUT_ACTION.hold, BUTTON_INPUT_ACTION.release] as const
export const BUTTON_INPUT_ACTION_LABELS = {
  [BUTTON_INPUT_ACTION.press]: 'Press',
  [BUTTON_INPUT_ACTION.hold]: 'Hold',
  [BUTTON_INPUT_ACTION.release]: 'Release',
} as const
export const CONTROLLER_NOTATION = {
  pc: 'pc',
  playstation: 'playstation',
  xbox: 'xbox',
  switch: 'switch',
} as const
export const CONTROLLER_NOTATIONS = [CONTROLLER_NOTATION.pc, CONTROLLER_NOTATION.playstation, CONTROLLER_NOTATION.xbox, CONTROLLER_NOTATION.switch] as const
export const BINDING_LAYOUT = {
  leverless: 'leverless',
  wasd: 'wasd',
  stick: 'stick',
  gamepad: 'gamepad',
  keyboard: 'keyboard',
} as const
export const BINDING_LAYOUTS = [BINDING_LAYOUT.leverless, BINDING_LAYOUT.wasd, BINDING_LAYOUT.stick, BINDING_LAYOUT.gamepad, BINDING_LAYOUT.keyboard] as const
export const GAME_DATA_KIND = {
  character: 'character',
  scheme: 'scheme',
} as const
export const PLAYBACK_BLOCK_KIND = {
  sequence: 'sequence',
  mixup: 'mixup',
} as const
export const DEFAULT_PLAYBACK_LOOP_COUNT = 1
export const DEFAULT_MIXUP_WEIGHT = 1
export const MIN_MIXUP_OPTIONS = 2
export const DEFAULT_FRAMES_PER_SECOND = 60
export const PERCENTAGE_SCALE = 100
export const PREVIEW_LABEL_SEPARATOR = ' · '
export const EMPTY_PREVIEW_LABEL = 'No inputs provided.'
export const DEFAULT_BINDING_LAYOUT = BINDING_LAYOUT.leverless
export const DEFAULT_BINDING_PROFILE = 'default'
export const DEFAULT_CONTROLLER_NOTATION = CONTROLLER_NOTATION.pc

export const CONTROLLER_NOTATION_LABELS = {
  pc: 'PC',
  playstation: 'PlayStation',
  xbox: 'Xbox',
  switch: 'Switch',
} as const

export const BINDING_LAYOUT_LABELS = {
  leverless: 'Leverless',
  wasd: 'WASD',
  stick: 'Stick',
  gamepad: 'Gamepad',
  keyboard: 'Keyboard',
} as const

export const CONTROLLER_NOTATION_BUTTON_FIELDS = {
  [CONTROLLER_NOTATION.pc]: { label: 'pcLabel', color: 'pcColor' },
  [CONTROLLER_NOTATION.playstation]: { label: 'playstationLabel', color: 'playstationColor' },
  [CONTROLLER_NOTATION.xbox]: { label: 'xboxLabel', color: 'xboxColor' },
  [CONTROLLER_NOTATION.switch]: { label: 'switchLabel', color: 'switchColor' },
} as const

export const START_CONTROLLER_BUTTON_ID = 'BtnStart'

export const SPECIAL_INPUT_ACTION = {
  start: 'START',
  beep: 'BEEP',
} as const
export const SPECIAL_INPUT_ACTIONS = [SPECIAL_INPUT_ACTION.start, SPECIAL_INPUT_ACTION.beep] as const

const CONTROLLER_BUTTONS_DATA = [
  { id: 'BtnX', xboxLabel: 'X', playstationLabel: '□', pcLabel: 'X', switchLabel: 'Y', xboxColor: 'blue', playstationColor: 'pink', pcColor: 'blue', switchColor: 'green' },
  { id: 'BtnY', xboxLabel: 'Y', playstationLabel: '△', pcLabel: 'Y', switchLabel: 'X', xboxColor: 'yellow', playstationColor: 'green', pcColor: 'yellow', switchColor: 'blue' },
  { id: 'BtnShoulderR', xboxLabel: 'RB', playstationLabel: 'R1', pcLabel: 'RB', switchLabel: 'R' },
  { id: 'BtnShoulderL', xboxLabel: 'LB', playstationLabel: 'L1', pcLabel: 'LB', switchLabel: 'L' },
  { id: 'BtnA', xboxLabel: 'A', playstationLabel: '✕', pcLabel: 'A', switchLabel: 'B', xboxColor: 'green', playstationColor: 'blue', pcColor: 'green', switchColor: 'yellow' },
  { id: 'BtnB', xboxLabel: 'B', playstationLabel: '○', pcLabel: 'B', switchLabel: 'A', xboxColor: 'red', playstationColor: 'red', pcColor: 'red', switchColor: 'red' },
  { id: 'TriggerR', xboxLabel: 'RT', playstationLabel: 'R2', pcLabel: 'RT', switchLabel: 'ZR' },
  { id: 'TriggerL', xboxLabel: 'LT', playstationLabel: 'L2', pcLabel: 'LT', switchLabel: 'ZL' },
  { id: 'BtnThumbL', xboxLabel: 'LS', playstationLabel: 'L3', pcLabel: 'LS', switchLabel: 'L Stick' },
  { id: 'BtnBack', xboxLabel: '⧉', playstationLabel: '▭', pcLabel: 'Back', switchLabel: '−' },
  { id: START_CONTROLLER_BUTTON_ID, xboxLabel: '☰', playstationLabel: '☰', pcLabel: 'Start', switchLabel: '+' },
  { id: 'BtnThumbR', xboxLabel: 'RS', playstationLabel: 'R3', pcLabel: 'RS', switchLabel: 'R Stick' },
] as const satisfies readonly ControllerButton[]

export type ControllerButtonId = typeof CONTROLLER_BUTTONS_DATA[number]['id']
export const CONTROLLER_BUTTONS = CONTROLLER_BUTTONS_DATA
