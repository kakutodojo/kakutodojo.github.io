import { vi } from 'vitest'
import type { StateCreator } from 'zustand'

const actual = await vi.importActual<typeof import('zustand')>('zustand')

// Tests render with renderToStaticMarkup, where zustand reads getInitialState and would ignore setState.
function createCurrentStore(initializer: StateCreator<unknown>) {
  return actual.create<unknown>((set, get, api) => {
    const state = initializer(set, get, api)
    api.getInitialState = api.getState
    return state
  })
}

export const create = ((initializer?: StateCreator<unknown>) => initializer ? createCurrentStore(initializer) : createCurrentStore) as typeof actual.create
