import type { I18n } from '@lingui/core'
import { STICK_CONTROL } from '@/engine/implementations/controllers/stick'
import { CONTROLLER_BUTTONS_BY_ID } from '@/features/training/components/binding-layout-utils'
import { BINDING_LAYOUT, CONTROLLER_NOTATION_BUTTON_FIELDS, DEFAULT_CONTROLLER_NOTATION, START_CONTROLLER_BUTTON_ID, type ControllerButtonId } from '@/features/training/constants'
import { getDefaultBindings } from '@/features/training/game-bindings'
import type { ControllerNotation, InputScheme } from '@/features/training/types'
import { START_CONTROL_ID, type BoundInput, type ControllerControl } from './controls'

export const CONTROLLER_DEVICE = {
  KEYBOARD: 'keyboard',
  GAMEPAD: 'gamepad',
} as const

export type ControllerDevice = typeof CONTROLLER_DEVICE[keyof typeof CONTROLLER_DEVICE]

export type ControllerBindings = {
  keyboard: Readonly<Record<string, string>>
  gamepad: Readonly<Record<string, number>>
}

export const META_KEYS: ReadonlySet<string> = new Set(['MetaLeft', 'MetaRight'])
export const RESERVED_KEYS: ReadonlySet<string> = new Set(['Tab', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', ...META_KEYS])

export const KEYBOARD_CODE = { ENTER: 'Enter', ESCAPE: 'Escape' } as const

const DEFAULT_START_KEY = KEYBOARD_CODE.ENTER

export const START_CONTROL: ControllerControl = { id: START_CONTROL_ID, inputs: [] }

const DIRECTION_KEYS: Readonly<Record<string, string>> = {
  [STICK_CONTROL.LEFT]: 'KeyA',
  [STICK_CONTROL.RIGHT]: 'KeyD',
  [STICK_CONTROL.UP]: 'KeyW',
  [STICK_CONTROL.DOWN]: 'KeyS',
}
const ACTION_KEYS = ['KeyT', 'KeyY', 'KeyU', 'KeyG', 'KeyH', 'KeyJ', 'KeyI', 'KeyK', 'KeyO', 'KeyL']

const STANDARD_GAMEPAD_BUTTON_IDS: readonly ControllerButtonId[] = [
  'BtnA', 'BtnB', 'BtnX', 'BtnY', 'BtnShoulderL', 'BtnShoulderR', 'TriggerL', 'TriggerR', 'BtnBack', START_CONTROLLER_BUTTON_ID, 'BtnThumbL', 'BtnThumbR',
]
const START_BUTTON_INDEX = STANDARD_GAMEPAD_BUTTON_IDS.indexOf(START_CONTROLLER_BUTTON_ID)
const DIRECTION_ARROWS = [
  { id: STICK_CONTROL.UP, arrow: '↑' },
  { id: STICK_CONTROL.DOWN, arrow: '↓' },
  { id: STICK_CONTROL.LEFT, arrow: '←' },
  { id: STICK_CONTROL.RIGHT, arrow: '→' },
] as const
const GAMEPAD_CONTROL_IDS: readonly string[] = [...STANDARD_GAMEPAD_BUTTON_IDS, ...DIRECTION_ARROWS.map(({ id }) => id)]

const KEY_LABELS: Readonly<Record<string, string>> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }
const KEY_CODE_PREFIX_PATTERN = /^(?:Key|Digit)(?=.$)/
const NUMPAD_KEY_PREFIX_PATTERN = /^Numpad/

function getGamepadIndexes(entries: readonly (readonly [control: string, buttonId: string])[]) {
  return Object.fromEntries(entries.flatMap(([control, buttonId]) => {
    const index = GAMEPAD_CONTROL_IDS.indexOf(buttonId)
    return index < 0 ? [] : [[control, index]]
  }))
}

export function getDefaultControllerBindings(scheme: InputScheme, controls: readonly ControllerControl[]): ControllerBindings {
  const actionBindings = getDefaultBindings(controls.map(({ id }) => ({ key: id })), scheme, BINDING_LAYOUT.gamepad)
  return {
    keyboard: {
      [START_CONTROL_ID]: DEFAULT_START_KEY,
      ...DIRECTION_KEYS,
      ...Object.fromEntries(scheme.actions.flatMap((action, index) => ACTION_KEYS[index] ? [[action, ACTION_KEYS[index]]] : [])),
    },
    gamepad: getGamepadIndexes([
      ...Object.values(STICK_CONTROL).map((control) => [control, control] as const),
      ...Object.entries(actionBindings).map(([buttonId, action]) => [action, buttonId] as const),
    ]),
  }
}

export function withStartKey(bindings: ControllerBindings): ControllerBindings {
  const { keyboard } = bindings
  if (keyboard[START_CONTROL_ID] !== undefined || Object.values(keyboard).includes(DEFAULT_START_KEY)) return bindings
  return { ...bindings, keyboard: { ...keyboard, [START_CONTROL_ID]: DEFAULT_START_KEY } }
}

export function isStartKey({ keyboard }: ControllerBindings, code: string): boolean {
  return keyboard[START_CONTROL_ID] === code
}

function canStartWithGamepad({ gamepad }: ControllerBindings, buttonCount: number): boolean {
  return START_BUTTON_INDEX < buttonCount && !Object.values(gamepad).includes(START_BUTTON_INDEX)
}

export function isStartButtonPressed(bindings: ControllerBindings, buttons: readonly Pick<GamepadButton, 'pressed'>[]): boolean {
  return buttons[START_BUTTON_INDEX]?.pressed === true && canStartWithGamepad(bindings, buttons.length)
}

export function getGamepadStartLabel(bindings: ControllerBindings, buttonCount: number, notation: ControllerNotation, i18n: I18n): string | undefined {
  return canStartWithGamepad(bindings, buttonCount) ? getGamepadButtonLabel(START_BUTTON_INDEX, i18n, notation) : undefined
}

function assignBinding<TValue>(bindings: Readonly<Record<string, TValue>>, control: string, value: TValue): Record<string, TValue> {
  return { ...Object.fromEntries(Object.entries(bindings).filter(([, bound]) => bound !== value)), [control]: value }
}

export function bindKey(bindings: ControllerBindings, control: string, code: string): ControllerBindings {
  return { ...bindings, keyboard: assignBinding(bindings.keyboard, control, code) }
}

export function bindGamepadButton(bindings: ControllerBindings, control: string, index: number): ControllerBindings {
  return { ...bindings, gamepad: assignBinding(bindings.gamepad, control, index) }
}

export function getControllerButtonBindings({ gamepad }: ControllerBindings): Record<string, string> {
  return Object.fromEntries(Object.entries(gamepad).flatMap(([control, index]) => {
    const buttonId = STANDARD_GAMEPAD_BUTTON_IDS[index]
    return buttonId ? [[buttonId, control]] : []
  }))
}

export function bindControllerButton(bindings: ControllerBindings, buttonId: string, control: string): ControllerBindings {
  const index = STANDARD_GAMEPAD_BUTTON_IDS.findIndex((id) => id === buttonId)
  if (index < 0) return bindings
  if (control) return bindGamepadButton(bindings, control, index)
  return { ...bindings, gamepad: Object.fromEntries(Object.entries(bindings.gamepad).filter(([, bound]) => bound !== index)) }
}

export function getBoundInputs<TValue>(
  bindings: Readonly<Record<string, TValue>>,
  value: TValue,
  controls: readonly ControllerControl[],
): BoundInput[] {
  return controls.filter(({ id }) => bindings[id] === value).flatMap(({ inputs }) => inputs)
}

const GAMEPAD_BUTTON_SOURCE_PREFIX = 'button-'
const STICK_SOURCE_PREFIX = 'stick-'

export function getGamepadButtonSourceId(index: number): string {
  return `${GAMEPAD_BUTTON_SOURCE_PREFIX}${index}`
}

export function getStickSourceId(control: string): string {
  return `${STICK_SOURCE_PREFIX}${control}`
}

function getKeyLabel(code: string): string {
  return KEY_LABELS[code] ?? code.replace(KEY_CODE_PREFIX_PATTERN, '').replace(NUMPAD_KEY_PREFIX_PATTERN, 'Num ')
}

function getGamepadButtonLabel(index: number, i18n: I18n, notation: ControllerNotation = DEFAULT_CONTROLLER_NOTATION): string {
  const buttonId = STANDARD_GAMEPAD_BUTTON_IDS[index]
  if (buttonId) return CONTROLLER_BUTTONS_BY_ID[buttonId][CONTROLLER_NOTATION_BUTTON_FIELDS[notation].label]
  const direction = DIRECTION_ARROWS[index - STANDARD_GAMEPAD_BUTTON_IDS.length]
  return direction ? i18n.t('controller.binding.dpad', { arrow: direction.arrow }) : i18n.t('controller.binding.button', { index })
}

export function getSourceLabel(sourceId: string, notation: ControllerNotation, i18n: I18n): string {
  if (sourceId.startsWith(GAMEPAD_BUTTON_SOURCE_PREFIX)) return getGamepadButtonLabel(Number(sourceId.slice(GAMEPAD_BUTTON_SOURCE_PREFIX.length)), i18n, notation)
  const direction = DIRECTION_ARROWS.find(({ id }) => getStickSourceId(id) === sourceId)
  return direction ? i18n.t('controller.binding.stick', { arrow: direction.arrow }) : getKeyLabel(sourceId)
}

export function getBindingLabel(bindings: ControllerBindings, device: ControllerDevice, control: string, i18n: I18n, notation?: ControllerNotation): string | undefined {
  if (device === CONTROLLER_DEVICE.KEYBOARD) {
    const code = bindings.keyboard[control]
    return code === undefined ? undefined : getKeyLabel(code)
  }
  const index = bindings.gamepad[control]
  return index === undefined ? undefined : getGamepadButtonLabel(index, i18n, notation)
}
