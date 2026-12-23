import { createKeyedStateRegistry } from './keyed-state-registry'

const systemStateRegistry = createKeyedStateRegistry('system state')

export const defineSystemStateKey = systemStateRegistry.defineKey
export const getSystemState = systemStateRegistry.getValue
export const setSystemState = systemStateRegistry.setValue
