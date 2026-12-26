export type ConnectedGamepad = {
  index: number
  label: string
  buttonCount: number
}

export type GamepadAssignments = Readonly<Record<string, number | undefined>>

export type PressedButtons = ReadonlyMap<number, readonly boolean[]>

export function fillAssignments(assignments: GamepadAssignments, gamepads: readonly ConnectedGamepad[]): GamepadAssignments {
  const assigned = new Set(Object.values(assignments))
  const available = gamepads.filter(({ index }) => !assigned.has(index))
  return Object.fromEntries(Object.entries(assignments).map(([playerId, index]) => [playerId, index ?? available.shift()?.index]))
}

// An explicit “None” disables auto-assignment.
export function assignOpenPlayers(preferred: GamepadAssignments, playerIds: readonly string[], gamepads: readonly ConnectedGamepad[]): GamepadAssignments {
  const connected = new Set<number | undefined>([undefined, ...gamepads.map(({ index }) => index)])
  const open = playerIds.filter((playerId) => !Object.hasOwn(preferred, playerId) || !connected.has(preferred[playerId]))
  const taken = new Set(Object.values(preferred))
  const filled = Object.entries(fillAssignments(Object.fromEntries(open.map((playerId) => [playerId, undefined])), gamepads.filter(({ index }) => !taken.has(index))))
    .filter(([, index]) => index !== undefined)
  return filled.length === 0 ? preferred : { ...preferred, ...Object.fromEntries(filled) }
}

export function assignGamepad(preferred: GamepadAssignments, playerId: string, gamepadIndex: number | undefined): GamepadAssignments {
  const others = Object.entries(preferred).map(([id, index]) => [id, index === gamepadIndex ? undefined : index])
  return { ...Object.fromEntries(others), [playerId]: gamepadIndex }
}

export function isSameList(first: readonly ConnectedGamepad[], second: readonly ConnectedGamepad[]): boolean {
  return first.length === second.length && first.every(({ index, label, buttonCount }, position) => {
    const other = second[position]
    return index === other?.index && label === other.label && buttonCount === other.buttonCount
  })
}

export function findNewlyPressedGamepad(previous: PressedButtons, current: PressedButtons): number | undefined {
  return [...current].find(([index, buttons]) => (
    buttons.some((isPressed, button) => isPressed && !previous.get(index)?.[button])
  ))?.[0]
}
