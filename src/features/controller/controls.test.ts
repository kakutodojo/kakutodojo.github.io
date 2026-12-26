import { describe, expect, it } from 'vitest'
import { DEFAULT_I18N } from '@/i18n/messages'
import { CONTROLLER_NOTATION } from '@/features/training/constants'
import type { ControllerNotation, InputScheme } from '@/features/training/types'
import { getAnalogControls, CENTERED_STICK, resolveAnalogStick } from './analog-stick'
import { bindControllerButton, bindGamepadButton, bindKey, CONTROLLER_DEVICE, getBindingLabel, getBoundInputs, getControllerButtonBindings, getDefaultControllerBindings, getGamepadButtonSourceId, getGamepadStartLabel, getSourceLabel, getStickSourceId, RESERVED_KEYS, isStartButtonPressed, isStartKey, withStartKey } from './bindings'
import { getControllerControls } from './controls'
import { getGame } from '@tests/games'

function getScheme(gameId: string, schemeId: string): InputScheme {
  return getGame(gameId).inputSchemes!.find(({ id }) => id === schemeId)!
}

function getButtons(scheme: InputScheme) {
  return Object.fromEntries(getControllerControls(scheme).map(({ id, inputs }) => [id, inputs.map(({ input }) => input)]))
}

describe('getControllerControls', () => {
  it('expands the macros of every game to their buttons', () => {
    expect(getButtons(getScheme('sf6', 'classic'))).toMatchObject({ left: ['left'], LP: ['LP'], MPK: ['MP', 'MK'], PPP: ['LP', 'MP', 'HP'] })
    expect(getButtons(getScheme('sf6', 'modern'))).toMatchObject({ A: ['A'], TH: ['TH'], LMH: ['L', 'M', 'H'], HSP: ['H', 'SP'] })
    expect(getButtons(getScheme('avatar-legends', 'standard'))).toMatchObject({ 'A+Flow': ['A', 'Flow'], 'A+B+C': ['A', 'B', 'C'] })
    expect(getButtons(getScheme('marvel-tokon', 'standard'))).toMatchObject({ QA: ['QA'], LM: ['L', 'M'], HM: ['M', 'H'] })
  })

  it('does not read buttons from a label, which may be translated', () => {
    const scheme = getScheme('sf6', 'modern')
    const relabelled = { ...scheme, bindableActions: scheme.bindableActions.map((action) => typeof action === 'string' ? action : { ...action, label: 'L+M' }) }
    expect(getButtons(relabelled)).toEqual(getButtons(scheme))
  })

  it('leaves out actions that press no button', () => {
    expect(getButtons(getScheme('sf6', 'classic'))).not.toHaveProperty('RESET')
    expect(getButtons(getScheme('sf6', 'classic'))).not.toHaveProperty('FN')
  })
})

describe('controller bindings', () => {
  it('shows and changes gamepad bindings by the button of the drawn controller', () => {
    const bindings = { keyboard: {}, gamepad: { up: 12, LP: 2, MP: 3 } }
    expect(getControllerButtonBindings(bindings)).toEqual({ BtnX: 'LP', BtnY: 'MP' })
    expect(bindControllerButton(bindings, 'BtnY', 'LP').gamepad).toEqual({ up: 12, LP: 3 })
    expect(bindControllerButton(bindings, 'BtnX', '').gamepad).toEqual({ up: 12, MP: 3 })
    expect(bindControllerButton(bindings, 'Unknown', 'LP')).toBe(bindings)
  })

  it('starts from the defaults of the scheme', () => {
    const scheme = getScheme('avatar-legends', 'standard')
    const bindings = getDefaultControllerBindings(scheme, getControllerControls(scheme))
    expect(bindings.keyboard).toMatchObject({ down: 'KeyS', A: 'KeyT', Flow: 'KeyG' })
    expect(bindings.gamepad).toEqual({ up: 12, down: 13, left: 14, right: 15, A: 2, B: 3, C: 1, Flow: 0, 'B+C': 7, 'A+B+C': 6, 'A+Flow': 4, 'C+Flow': 5 })
  })

  it('gives every plain button of every scheme a key', () => {
    for (const [gameId, schemeId] of [['sf6', 'modern'], ['marvel-tokon', 'standard']] as const) {
      const scheme = getScheme(gameId, schemeId)
      expect(Object.keys(getDefaultControllerBindings(scheme, getControllerControls(scheme)).keyboard)).toEqual(expect.arrayContaining(scheme.actions))
    }
  })

  it('moves a key or button to its new control', () => {
    const bindings = { keyboard: { LP: 'KeyT', MP: 'KeyY' }, gamepad: { LP: 2, MP: 3 } }
    expect(bindKey(bindings, 'MP', 'KeyT')).toEqual({ keyboard: { MP: 'KeyT' }, gamepad: bindings.gamepad })
    expect(bindGamepadButton(bindings, 'LP', 3)).toEqual({ keyboard: bindings.keyboard, gamepad: { LP: 3 } })
    const controls = getControllerControls(getScheme('sf6', 'classic'))
    expect(getBoundInputs(bindings.keyboard, 'KeyY', controls)).toEqual([{ input: 'MP', inputKind: 'button' }])
    expect(getBoundInputs(bindings.keyboard, 'KeyZ', controls)).toEqual([])
  })

  it('starts with its own key and with the Start button', () => {
    const saved = { keyboard: { LP: 'KeyT' }, gamepad: { LP: 2 } }
    expect(withStartKey(saved).keyboard).toEqual({ LP: 'KeyT', start: 'Enter' })
    expect(isStartKey(withStartKey(saved), 'Enter')).toBe(true)
    expect(withStartKey(bindKey(saved, 'LP', 'Enter')).keyboard, 'a move keeps its key').toEqual({ LP: 'Enter' })
    expect(withStartKey(bindKey(saved, 'start', 'Space')).keyboard).toEqual({ LP: 'KeyT', start: 'Space' })
    const buttons = Array.from({ length: 16 }, (_, index) => ({ pressed: index === 9 }))
    const startAsPunch = bindGamepadButton(saved, 'LP', 9)
    expect(isStartButtonPressed(saved, buttons)).toBe(true)
    expect(isStartButtonPressed(startAsPunch, buttons)).toBe(false)
    expect(isStartButtonPressed(saved, [])).toBe(false)
    expect(getGamepadStartLabel(saved, buttons.length, CONTROLLER_NOTATION.pc, DEFAULT_I18N)).toBe('Start')
    expect(getGamepadStartLabel(saved, buttons.length, CONTROLLER_NOTATION.playstation, DEFAULT_I18N)).toBe('☰')
    expect(getGamepadStartLabel(startAsPunch, buttons.length, CONTROLLER_NOTATION.xbox, DEFAULT_I18N)).toBeUndefined()
    expect(getGamepadStartLabel(saved, 8, CONTROLLER_NOTATION.xbox, DEFAULT_I18N)).toBeUndefined()
  })

  it('leaves the keys of the browser alone', () => {
    expect(['Tab', 'ControlLeft', 'AltRight', 'MetaLeft'].every((code) => RESERVED_KEYS.has(code))).toBe(true)
    expect(['ShiftLeft', 'Space', 'Enter', 'KeyT'].some((code) => RESERVED_KEYS.has(code))).toBe(false)
  })

  it('names keys and buttons', () => {
    const bindings = { keyboard: { a: 'KeyT', b: 'ArrowLeft', c: 'Numpad7', d: 'Space' }, gamepad: { a: 7, b: 20 } }
    expect(['a', 'b', 'c', 'd', 'e'].map((control) => getBindingLabel(bindings, CONTROLLER_DEVICE.KEYBOARD, control, DEFAULT_I18N))).toEqual(['T', '←', 'Num 7', 'Space', undefined])
    expect(['a', 'b', 'c'].map((control) => getBindingLabel(bindings, CONTROLLER_DEVICE.GAMEPAD, control, DEFAULT_I18N))).toEqual(['RT', 'Button 20', undefined])
    expect(getBindingLabel(bindings, CONTROLLER_DEVICE.GAMEPAD, 'a', DEFAULT_I18N, CONTROLLER_NOTATION.playstation)).toBe('R2')
    const sources = ['KeyT', 'ArrowLeft', getGamepadButtonSourceId(7), getGamepadButtonSourceId(13), getStickSourceId('left')]
    const getLabels = (notation: ControllerNotation) => sources.map((sourceId) => getSourceLabel(sourceId, notation, DEFAULT_I18N))
    expect(getLabels(CONTROLLER_NOTATION.xbox)).toEqual(['T', '←', 'RT', 'D-pad ↓', 'Stick ←'])
    expect(getLabels(CONTROLLER_NOTATION.playstation)).toEqual(['T', '←', 'R2', 'D-pad ↓', 'Stick ←'])
  })
})

describe('the analog stick', () => {
  it('reads a positive Y as down', () => {
    expect(getAnalogControls(resolveAnalogStick([0.9, 0.9], CENTERED_STICK))).toEqual(['right', 'down'])
    expect(getAnalogControls(resolveAnalogStick([-0.9, -0.9], CENTERED_STICK))).toEqual(['left', 'up'])
  })

  it('gives every direction an equal part of a round gate', () => {
    const getAt = (degrees: number, distance = 1, current = CENTERED_STICK) => {
      const angle = degrees * Math.PI / 180
      return getAnalogControls(resolveAnalogStick([Math.cos(angle) * distance, Math.sin(angle) * distance], current))
    }
    const counts = new Map<string, number>()
    for (let degrees = 0.5; degrees < 360; degrees += 1) {
      const direction = getAt(degrees).join('+')
      counts.set(direction, (counts.get(direction) ?? 0) + 1)
    }
    expect(counts.size).toBe(8)
    for (const [direction, count] of counts) expect(Math.abs(count - 45), direction).toBeLessThanOrEqual(1)
    const diagonal = resolveAnalogStick([0.7, 0.7], CENTERED_STICK)
    expect(getAt(20, 1, diagonal), 'small jitter keeps the diagonal').toEqual(['right', 'down'])
    expect(getAt(15, 1, diagonal)).toEqual(['right'])
  })

  it('needs more to engage than to stay engaged', () => {
    expect(resolveAnalogStick([0.5, 0], CENTERED_STICK)).toEqual(CENTERED_STICK)
    const right = resolveAnalogStick([0.6, 0], CENTERED_STICK)
    expect(resolveAnalogStick([0.45, 0], right)).toEqual(right)
    expect(resolveAnalogStick([0.3, 0], right)).toEqual(CENTERED_STICK)
    expect(resolveAnalogStick([], right)).toEqual(CENTERED_STICK)
  })
})
