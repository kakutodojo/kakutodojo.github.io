import { createContext } from 'react'
import { DEFAULT_CONTROLLER_NOTATION } from '../constants'
import type { ControllerNotation } from '../types'

export const ControllerNotationContext = createContext<ControllerNotation>(DEFAULT_CONTROLLER_NOTATION)
export const BindingStyleContext = createContext('')
