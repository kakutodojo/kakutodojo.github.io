import { useState } from 'react'
import { getHeldInput, getReleasedInput, SIMULTANEOUS_INPUT_SEPARATOR, type DirectionNotation } from '../../lib/eddieinput'
import { BUTTON_INPUT_ACTION } from './constants'
import type { ButtonInputAction } from './types'

const INPUT_CHANGE_BY_ACTION: Record<ButtonInputAction, (input: string) => string> = {
  [BUTTON_INPUT_ACTION.press]: (input) => input,
  [BUTTON_INPUT_ACTION.hold]: getHeldInput,
  [BUTTON_INPUT_ACTION.release]: getReleasedInput,
}

function getInputChange(input: string, action: ButtonInputAction) {
  return INPUT_CHANGE_BY_ACTION[action](input)
}

export function useInputDraft(actions: string[], defaultPressLength: number, directionNotation: DirectionNotation, actionLabels: Record<string, string> = {}) {
  const [selectedDirection, setSelectedDirection] = useState<string>()
  const [directionAction, setDirectionAction] = useState<ButtonInputAction>(BUTTON_INPUT_ACTION.press)
  const [buttonActions, setButtonActions] = useState<Partial<Record<string, ButtonInputAction>>>({})
  const [waitFrames, setWaitFrames] = useState(1)

  const toggleDirection = (direction: string) => {
    if (selectedDirection === direction) {
      setSelectedDirection(undefined)
      return
    }
    setSelectedDirection(direction)
    if (direction === directionNotation.neutral) setDirectionAction(BUTTON_INPUT_ACTION.press)
  }
  const setButtonAction = (button: string, action: ButtonInputAction | '') => setButtonActions((current) => {
    if (!action) {
      const remainingActions = { ...current }
      delete remainingActions[button]
      return remainingActions
    }
    return { ...current, [button]: action }
  })
  const reset = () => {
    setSelectedDirection(undefined)
    setDirectionAction(BUTTON_INPUT_ACTION.press)
    setButtonActions({})
  }
  const getInput = () => {
    let directionInput: string | undefined
    if (selectedDirection) {
      const selectedDirectionAction = selectedDirection === directionNotation.neutral ? BUTTON_INPUT_ACTION.press : directionAction
      directionInput = getInputChange(selectedDirection, selectedDirectionAction)
    }
    const buttonInputs = actions.flatMap((button) => {
      const action = buttonActions[button]
      return action ? [getInputChange(actionLabels[button] ?? button, action)] : []
    })
    const input = [directionInput, ...buttonInputs].filter(Boolean).join(SIMULTANEOUS_INPUT_SEPARATOR)
    return Array.from({ length: defaultPressLength }, () => input).join(' ')
  }

  return {
    selectedDirection,
    directionAction,
    buttonActions,
    waitFrames,
    hasInput: selectedDirection !== undefined || Object.keys(buttonActions).length > 0,
    toggleDirection,
    setDirectionAction,
    setButtonAction,
    setWaitFrames,
    getInput,
    reset,
  }
}
