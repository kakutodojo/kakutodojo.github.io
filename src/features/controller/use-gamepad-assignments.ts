import { useCallback, useEffect, useRef, useState } from 'react'
import { KEYBOARD_CODE } from './bindings'
import { assignGamepad, assignOpenPlayers, findNewlyPressedGamepad, isSameList, type ConnectedGamepad, type GamepadAssignments, type PressedButtons } from './gamepad-assignments'

function getConnectedGamepads(): ConnectedGamepad[] {
  return [...(navigator.getGamepads?.() ?? [])]
    .filter((gamepad): gamepad is Gamepad => Boolean(gamepad?.connected))
    .map((gamepad) => ({
      index: gamepad.index,
      buttonCount: gamepad.buttons.length,
      label: `${gamepad.id || 'Gamepad'} · index ${gamepad.index}`,
    }))
    .sort((first, second) => first.index - second.index)
}

function readPressedButtons(): PressedButtons {
  return new Map([...(navigator.getGamepads?.() ?? [])].flatMap((gamepad) => (
    gamepad?.connected ? [[gamepad.index, gamepad.buttons.map(({ pressed }) => pressed)] as const] : []
  )))
}

export function useGamepadAssignments(playerIds: readonly string[]) {
  const [gamepads, setGamepads] = useState<ConnectedGamepad[]>([])
  const [preferred, setPreferred] = useState<GamepadAssignments>({})
  const [claimingPlayerId, setClaimingPlayerId] = useState<string>()
  const claimingPlayerIdRef = useRef<string | undefined>(undefined)
  const previousButtons = useRef<PressedButtons>(new Map())
  const connectedIndices = new Set(gamepads.map(({ index }) => index))
  const assignments = Object.fromEntries(playerIds.map((playerId) => {
    const index = preferred[playerId]
    return [playerId, index !== undefined && connectedIndices.has(index) ? index : undefined]
  }))

  const cancelClaim = useCallback(() => {
    claimingPlayerIdRef.current = undefined
    setClaimingPlayerId(undefined)
  }, [])

  const refresh = useCallback(() => {
    const connected = getConnectedGamepads()
    setGamepads((current) => isSameList(current, connected) ? current : connected)
    return connected
  }, [])

  const assign = useCallback((playerId: string, gamepadIndex: number | undefined) => {
    cancelClaim()
    // Gamepad polling can see a device before the connection event.
    const connected = refresh()
    if (gamepadIndex !== undefined && !connected.some(({ index }) => index === gamepadIndex)) return
    setPreferred((current) => assignGamepad(current, playerId, gamepadIndex))
  }, [cancelClaim, refresh])

  const beginClaim = useCallback((playerId: string) => {
    previousButtons.current = readPressedButtons()
    claimingPlayerIdRef.current = playerId
    setClaimingPlayerId(playerId)
  }, [])

  const connect = useCallback((event?: GamepadEvent) => {
    const connected = refresh()
    const newIndex = event?.gamepad.index
    const newestFirst = [...connected.filter(({ index }) => index === newIndex), ...connected.filter(({ index }) => index !== newIndex)]
    setPreferred((current) => assignOpenPlayers(current, playerIds, newestFirst))
  }, [playerIds, refresh])

  const poll = useCallback(() => {
    const playerId = claimingPlayerIdRef.current
    if (!playerId) return
    const pressedButtons = readPressedButtons()
    const claimed = findNewlyPressedGamepad(previousButtons.current, pressedButtons)
    previousButtons.current = pressedButtons
    if (claimed !== undefined) assign(playerId, claimed)
  }, [assign])

  useEffect(() => {
    connect()
    const onDisconnected = (event: GamepadEvent) => {
      previousButtons.current = new Map([...previousButtons.current].filter(([index]) => index !== event.gamepad.index))
      const connected = refresh()
      setPreferred((current) => assignOpenPlayers(current, playerIds, connected))
      if (connected.length === 0) cancelClaim()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== KEYBOARD_CODE.ESCAPE || !claimingPlayerIdRef.current) return
      event.preventDefault()
      event.stopImmediatePropagation()
      cancelClaim()
    }
    window.addEventListener('gamepadconnected', connect)
    window.addEventListener('gamepaddisconnected', onDisconnected)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('gamepadconnected', connect)
      window.removeEventListener('gamepaddisconnected', onDisconnected)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [cancelClaim, connect, playerIds, refresh])

  return { gamepads, assignments, claimingPlayerId, assign, beginClaim, cancelClaim, poll }
}

export type GamepadAssignmentState = ReturnType<typeof useGamepadAssignments>
