import { createContext } from 'react'
import { DEFAULT_CONTROLLER_NOTATION } from '../constants'
import type { ControllerNotation } from '../types'

export type BindingStyle = { gameId: string; styleId: string }

export const ControllerNotationContext = createContext<ControllerNotation>(DEFAULT_CONTROLLER_NOTATION)
export const BindingStyleContext = createContext<BindingStyle>({ gameId: '', styleId: '' })
