import type { Locale } from '@/i18n/locale'
import type { DirectionNotation } from '@/lib/eddieinput'
import type { CONFIGURABLE_MACRO_KIND } from '@/lib/eddieinput-config-generation.js'
import type { EddienputConfiguration } from '../../../schemas/eddienput-config.generated'
import type { CancelledMove } from '@/engine/implementations/2d/sequence/command'
import type { SequenceReaderConfig } from '@/engine/implementations/2d/sequence/reader-config'
import type { GradingRule, MoveInputCommandOptions } from '@/lib/move-input-to-command'
import type { NotationProfileId } from '@/lib/notation-profiles'
import type { InputExerciseGoal } from '@/engine/implementations/game-modes/input-exercise-goal'
import { PLAYBACK_BLOCK_KIND } from './constants'
import type { BINDING_LAYOUT, BUTTON_INPUT_ACTION, CONTROLLER_NOTATION, GAME_STATE, INPUT_HISTORY_ORDER, PLAYER_SIDE } from './constants'

type GameState = typeof GAME_STATE[keyof typeof GAME_STATE]
export type PlayerSide = typeof PLAYER_SIDE[keyof typeof PLAYER_SIDE]
export type InputHistoryOrder = typeof INPUT_HISTORY_ORDER[keyof typeof INPUT_HISTORY_ORDER]

declare const GAME_ID: unique symbol
declare const SCHEME_ID: unique symbol
declare const SCHEME_SETTINGS_KEY: unique symbol
declare const BINDING_SETTINGS_KEY: unique symbol

export type GameId = string & { readonly [GAME_ID]: 'GameId' }
export type SchemeId = string & { readonly [SCHEME_ID]: 'SchemeId' }
export type SchemeSettingsKey = string & { readonly [SCHEME_SETTINGS_KEY]: 'SchemeSettingsKey' }
export type BindingSettingsKey = string & { readonly [BINDING_SETTINGS_KEY]: 'BindingSettingsKey' }
export type SparseRecord<Key extends PropertyKey, Value> = Partial<Record<Key, Value>>

export function toGameId(value: string) { return value as GameId }
export function toSchemeId(value: string) { return value as SchemeId }
export function toSchemeSettingsKey(value: string) { return value as SchemeSettingsKey }
export function toBindingSettingsKey(value: string) { return value as BindingSettingsKey }

export type Game = {
  id: GameId
  order?: number
  state?: GameState
  name: string
  shortName: string
  description: string
  characters: string[]
  inputSchemes?: InputScheme[]
  configs?: SparseRecord<SchemeId, EddienputConfiguration>
  notationProfile?: NotationProfileId
  inputDelayFrames?: number
  inputReader?: Omit<SequenceReaderConfig, 'buttonPriority'>
  inputMotions?: MoveInputCommandOptions['motions']
  graders?: MoveInputCommandOptions['graders']
  inputMoves?: InputMove[]
  inputExercises?: InputExercise[]
  translations?: Partial<Record<Locale, GameTranslation>>
}

export type PracticeGame = Game & Required<Pick<Game, 'inputReader'>>

type GameTranslation = {
  name?: string
  shortName?: string
  description?: string
  directions?: Record<string, string>
  schemes?: Record<string, string>
  actions?: Record<string, { label?: string; bindingLabel?: string; compactLabel?: string }>
  macros?: Record<string, { label?: string; options?: Record<string, string> }>
  exercises?: Record<string, { name?: string; description?: string }>
  cancelledMoves?: Record<string, string>
  characters?: Record<string, string>
}

export type InputMove = { input: string; isShared?: boolean; cancelledMove?: InputExercise['cancelledMove'] } & Pick<MoveInputCommandOptions, 'priority' | 'chargeDurations'>

export type { EddienputConfiguration }

type ExerciseConditions = Pick<InputExerciseGoal, 'minScore' | 'earlyInputs'>

export type InputExercise = {
  id: string
  name: string
  description?: string
  input: string
  conditions?: ExerciseConditions
  reps?: number
  views?: string[]
  alternatives?: string[]
  // Omitting choices accepts every valid input.
  choices?: string[]
  cancelledMove?: { id: string; name: string } & CancelledMove
} & Pick<InputExerciseGoal, 'stages'>
  & Pick<MoveInputCommandOptions, 'stageGaps' | 'holdDurations' | 'chargeDurations' | 'regions' | 'rotation'>
  & GradingRule

export type InputScheme = {
  id: SchemeId
  name: string
  icon?: string
  color?: string
  actions: string[]
  buttonAliases?: Record<string, string[]>
  buttonPriority?: string[][]
  styleId?: string
  specialActions?: string[]
  directionNotation: DirectionNotation
  bindableActions: BindableActionDefinition[]
  defaultBindings: BindingDefaults
  configurableMacros?: ConfigurableMacro[]
  resetAction?: string
  resetShortcut?: SchemeResetShortcut
}

type SchemeResetShortcut = {
  functionModifier: string
  defaultButton?: string
}

export type ResetShortcutSelection = {
  buttonId: string
  useFunctionModifier: boolean
}

type BindableActionDefinition = string | {
  id: string
  label: string
  bindingLabel?: string
  compactLabel?: string
  labelActions?: string[]
  notation?: string
  fallbackMacros?: string[]
}
type BindingDefaults = { default: Record<string, string> } & Partial<Record<BindingLayout, Record<string, string>>>
export type ConfigurableMacro = { id: string; label?: string; kind?: typeof CONFIGURABLE_MACRO_KIND[keyof typeof CONFIGURABLE_MACRO_KIND]; options: ConfigurableMacroOption[] }
type ConfigurableMacroOption = { id: string; label?: string; actions: string[] }

export type InputSequence = { id: number; description: string; source: string; loops: number }
export type MixupOption = { id: number; weight: number; sequence: InputSequence }

export type SequenceBlock = { kind: typeof PLAYBACK_BLOCK_KIND.sequence; sequence: InputSequence }
export type MixupBlock = { kind: typeof PLAYBACK_BLOCK_KIND.mixup; id: number; description: string; options: MixupOption[] }
export type PlaybackBlock = SequenceBlock | MixupBlock
export type InputSection = {
  id: number
  description: string
  loopCount: number
  blocks: PlaybackBlock[]
}
export type ButtonInputAction = typeof BUTTON_INPUT_ACTION[keyof typeof BUTTON_INPUT_ACTION]

export type BindingAction = { key: string; label: string; selectionLabel: string; compactLabel?: string; labelActions?: string[]; fallbackMacros?: string[] }
export type BindingLayout = typeof BINDING_LAYOUT[keyof typeof BINDING_LAYOUT]
export type ControllerNotation = typeof CONTROLLER_NOTATION[keyof typeof CONTROLLER_NOTATION]
type ControllerButtonColor = 'blue' | 'yellow' | 'green' | 'red' | 'pink'

export type ControllerButton = {
  id: string
  xboxLabel: string
  playstationLabel: string
  pcLabel: string
  switchLabel: string
  xboxColor?: ControllerButtonColor
  playstationColor?: ControllerButtonColor
  pcColor?: ControllerButtonColor
  switchColor?: ControllerButtonColor
}

export type CharacterMove = { id: string; name: string; inputs: { numpad: string } } & Pick<MoveInputCommandOptions, 'chargeDurations'>

export type Character = {
  id: string
  name: string
  moves?: Readonly<Record<string, readonly CharacterMove[]>>
  translations?: Partial<Record<Locale, { name?: string; moves?: Record<string, string> }>>
}
