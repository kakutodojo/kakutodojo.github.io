import { useCallback, useEffect, useRef } from 'react'
import { isStartButtonPressed, isStartKey, type ControllerBindings } from './bindings'
import { useAnimationFrame } from './use-animation-frame'
import { getGamepad, isGameKey, isPressingPageControl } from './use-player-input'

type StartControlOptions = {
  gamepadIndex: number | undefined
  bindings: ControllerBindings
  onStart: (() => void) | undefined
}

export function useStartControl({ gamepadIndex, bindings, onStart }: StartControlOptions) {
  const wasPressed = useRef(true)

  useEffect(() => {
    if (!onStart) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || !isStartKey(bindings, event.code) || !isGameKey(event) || isPressingPageControl(event)) return
      event.preventDefault()
      onStart()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [bindings, onStart])

  useAnimationFrame(useCallback(() => {
    const isPressed = isStartButtonPressed(bindings, getGamepad(gamepadIndex)?.buttons ?? [])
    if (isPressed && !wasPressed.current) onStart?.()
    wasPressed.current = isPressed
  }, [bindings, gamepadIndex, onStart]))
}
