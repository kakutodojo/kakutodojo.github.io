import { useCallback, useEffect, useRef, useState } from 'react'
import { INPUT_EDGE_KIND, INPUT_EDGE_SOURCE } from '@/engine'
import { CENTERED_STICK, getAnalogControls, resolveAnalogStick } from './analog-stick'
import { bindGamepadButton, bindKey, CONTROLLER_DEVICE, getBoundInputs, getGamepadButtonSourceId, getStickSourceId, KEYBOARD_CODE, META_KEYS, RESERVED_KEYS, type ControllerBindings, type ControllerDevice } from './bindings'
import type { BoundInput, ControllerControl } from './controls'
import { createInputRecorder } from './input-recorder'

const TEXT_INPUT_SELECTOR = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]), select, textarea, [contenteditable]:not([contenteditable="false"])'
const PRESSABLE_SELECTOR = 'button, a[href], summary, input[type="checkbox"], input[type="radio"], input[type="button"], input[type="submit"], input[type="reset"]'
const PRESS_KEYS: readonly string[] = [KEYBOARD_CODE.ENTER, 'NumpadEnter', 'Space']

export type BindingCapture = { device: ControllerDevice; control: string }

type PlayerInputOptions = {
  gamepadIndex: number | undefined
  controls: readonly ControllerControl[]
  bindings: ControllerBindings
  onBindingsChange: (bindings: ControllerBindings) => void
  isPlaying: boolean
}

function isInside({ target }: KeyboardEvent, selector: string): boolean {
  return target instanceof Element && target.closest(selector) !== null
}

export function isPressingPageControl(event: KeyboardEvent): boolean {
  return PRESS_KEYS.includes(event.code) && isInside(event, PRESSABLE_SELECTOR)
}

function isForBrowser({ altKey, ctrlKey, metaKey, code }: KeyboardEvent): boolean {
  return altKey || ctrlKey || metaKey || RESERVED_KEYS.has(code)
}

export function isGameKey(event: KeyboardEvent): boolean {
  return !isForBrowser(event) && !isInside(event, TEXT_INPUT_SELECTOR)
}

export function getGamepad(index: number | undefined): Gamepad | undefined {
  const gamepad = index === undefined ? undefined : navigator.getGamepads?.()[index]
  return gamepad?.connected ? gamepad : undefined
}

export function usePlayerInput({ gamepadIndex, controls, bindings, onBindingsChange, isPlaying }: PlayerInputOptions) {
  const [recorder] = useState(() => createInputRecorder())
  const [capture, setCapture] = useState<BindingCapture>()
  const options = useRef({ capture, controls, bindings, onBindingsChange })
  const stick = useRef(CENTERED_STICK)
  const gamepadSources = useRef<ReadonlySet<string>>(new Set())
  const heldKeys = useRef(new Set<string>())
  const capturedKey = useRef<string | undefined>(undefined)

  useEffect(() => {
    options.current = { capture, controls, bindings, onBindingsChange }
  }, [bindings, capture, controls, onBindingsChange])

  const finishCapture = useCallback((updated?: ControllerBindings) => {
    if (updated) options.current.onBindingsChange(updated)
    options.current = { ...options.current, bindings: updated ?? options.current.bindings, capture: undefined }
    setCapture(undefined)
  }, [])

  const beginCapture = useCallback((next: BindingCapture) => {
    options.current = { ...options.current, capture: next }
    setCapture(next)
  }, [])

  useEffect(() => {
    const onCaptureKeyDown = (event: KeyboardEvent) => {
      const { capture: armed, bindings: current } = options.current
      if (isForBrowser(event)) return
      if (event.repeat && (armed?.device === CONTROLLER_DEVICE.KEYBOARD || event.code === capturedKey.current)) {
        event.preventDefault()
        event.stopImmediatePropagation()
        return
      }
      capturedKey.current = undefined
      const isCancelled = event.code === KEYBOARD_CODE.ESCAPE
      if (!armed || (armed.device !== CONTROLLER_DEVICE.KEYBOARD && !isCancelled)) return
      if (!isCancelled && isInside(event, TEXT_INPUT_SELECTOR)) return finishCapture()
      event.preventDefault()
      event.stopImmediatePropagation()
      // Virtual keyboards and IMEs may omit the key code.
      if (event.code === '') return
      capturedKey.current = event.code
      finishCapture(isCancelled ? undefined : bindKey(current, armed.control, event.code))
    }
    const getInputs = (event: KeyboardEvent) => (
      isGameKey(event) ? getBoundInputs(options.current.bindings.keyboard, event.code, options.current.controls) : []
    )
    const isForPage = (event: KeyboardEvent) => isPressingPageControl(event) && (!isPlaying || isInside(event, 'input'))
    const releaseKeys = (timeMs: number) => {
      for (const code of heldKeys.current) recorder.release(code, timeMs, INPUT_EDGE_SOURCE.EVENT)
      heldKeys.current.clear()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isForPage(event)) return
      const inputs = getInputs(event)
      if (inputs.length === 0) return
      event.preventDefault()
      heldKeys.current.add(event.code)
      recorder.press(event.code, inputs, event.timeStamp, INPUT_EDGE_SOURCE.EVENT)
    }
    const onKeyUp = (event: KeyboardEvent) => {
      // Space activates focused buttons on keyup.
      if (event.code === capturedKey.current || (getInputs(event).length > 0 && !isForPage(event))) event.preventDefault()
      if (event.code === capturedKey.current) capturedKey.current = undefined
      heldKeys.current.delete(event.code)
      recorder.release(event.code, event.timeStamp, INPUT_EDGE_SOURCE.EVENT)
      // macOS can suppress keyup while Command is held.
      if (META_KEYS.has(event.code)) releaseKeys(event.timeStamp)
    }
    const onBlur = (event: FocusEvent) => {
      finishCapture()
      releaseKeys(event.timeStamp)
    }
    // Context menus and hidden tabs can swallow keyup.
    const onContextMenu = (event: Event) => releaseKeys(event.timeStamp)
    const onVisibilityChange = (event: Event) => { if (document.hidden) releaseKeys(event.timeStamp) }
    window.addEventListener('keydown', onCaptureKeyDown, true)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    window.addEventListener('contextmenu', onContextMenu)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('keydown', onCaptureKeyDown, true)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('contextmenu', onContextMenu)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [finishCapture, isPlaying, recorder])

  const poll = useCallback((timeMs: number) => {
    const gamepad = getGamepad(gamepadIndex)
    const { capture: armed, bindings: current, controls: currentControls } = options.current
    stick.current = resolveAnalogStick(gamepad?.axes ?? [], stick.current)
    const pressedIndexes = (gamepad?.buttons ?? []).flatMap(({ pressed }, index) => pressed ? [index] : [])
    const captured = armed?.device === CONTROLLER_DEVICE.GAMEPAD
      ? pressedIndexes.find((candidate) => !gamepadSources.current.has(getGamepadButtonSourceId(candidate)))
      : undefined
    if (armed?.device === CONTROLLER_DEVICE.GAMEPAD) {
      if (captured !== undefined) finishCapture(bindGamepadButton(current, armed.control, captured))
      else if (!gamepad) finishCapture()
    }
    const sources = new Map<string, readonly BoundInput[]>([
      ...pressedIndexes.map((index) => [getGamepadButtonSourceId(index), index === captured ? [] : getBoundInputs(current.gamepad, index, currentControls)] as const),
      ...getAnalogControls(stick.current).map((input) => [getStickSourceId(input), [{ input, inputKind: INPUT_EDGE_KIND.CONTROL }]] as const),
    ])
    for (const id of gamepadSources.current) if (!sources.has(id)) recorder.release(id, timeMs, INPUT_EDGE_SOURCE.POLLED)
    for (const [id, inputs] of sources) recorder.press(id, inputs, timeMs, INPUT_EDGE_SOURCE.POLLED)
    gamepadSources.current = new Set(sources.keys())
  }, [finishCapture, gamepadIndex, recorder])

  return { recorder, poll, capture, beginCapture, cancelCapture: finishCapture }
}
