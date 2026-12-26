import { useCallback, useEffect } from 'react'
import type { ControllerBindings } from './bindings'
import type { ControllerControl } from './controls'
import { useGamepadAssignments, type GamepadAssignmentState } from './use-gamepad-assignments'
import { usePlayerInput, type BindingCapture } from './use-player-input'

const LOCAL_PLAYER_ID = 'p1'
const LOCAL_PLAYER_IDS = [LOCAL_PLAYER_ID]

export function useLocalGamepad(): GamepadAssignmentState {
  return useGamepadAssignments(LOCAL_PLAYER_IDS)
}

type SessionControllersOptions = {
  gamepadAssignments: GamepadAssignmentState
  controls: readonly ControllerControl[]
  bindings: ControllerBindings
  onBindingsChange: (bindings: ControllerBindings) => void
  isPlaying: boolean
}

export function useSessionControllers({ gamepadAssignments, controls, bindings, onBindingsChange, isPlaying }: SessionControllersOptions) {
  const { gamepads, assignments, claimingPlayerId, assign, beginClaim, cancelClaim, poll: pollAssignments } = gamepadAssignments
  const gamepadIndex = assignments[LOCAL_PLAYER_ID]
  const { recorder, poll: pollPlayer, capture, beginCapture: capturePlayerInput, cancelCapture } = usePlayerInput({ gamepadIndex, controls, bindings, onBindingsChange, isPlaying })

  useEffect(() => cancelClaim, [cancelClaim])

  const pollDevices = useCallback((timeMs: number) => {
    pollAssignments()
    pollPlayer(timeMs)
  }, [pollAssignments, pollPlayer])

  const beginCapture = useCallback((next: BindingCapture) => {
    cancelClaim()
    capturePlayerInput(next)
  }, [cancelClaim, capturePlayerInput])

  const claimGamepad = useCallback(() => {
    cancelCapture()
    beginClaim(LOCAL_PLAYER_ID)
  }, [beginClaim, cancelCapture])

  const assignGamepad = useCallback((index: number | undefined) => assign(LOCAL_PLAYER_ID, index), [assign])

  return {
    recorder,
    pollDevices,
    capture,
    beginCapture,
    cancelCapture,
    gamepads,
    gamepadIndex,
    isClaimingGamepad: claimingPlayerId === LOCAL_PLAYER_ID,
    claimGamepad,
    cancelClaim,
    assignGamepad,
  }
}

export type SessionControllers = ReturnType<typeof useSessionControllers>
