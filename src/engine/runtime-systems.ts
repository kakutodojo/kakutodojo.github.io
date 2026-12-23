import { createKeyedStateRegistry } from './keyed-state-registry'

const runtimeSystemRegistry = createKeyedStateRegistry('runtime system')

export const defineRuntimeSystemKey = runtimeSystemRegistry.defineKey
export const getRuntimeSystem = runtimeSystemRegistry.getValue
