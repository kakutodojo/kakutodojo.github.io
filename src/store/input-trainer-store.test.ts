import { afterEach, describe, expect, it, vi } from 'vitest'
import { HISTORY_ROWS } from '@/features/input-trainer/trainer-settings'
import { toGameId, toSchemeSettingsKey } from '@/features/training/types'
import { stubSavedState } from '@tests/saved-state'

async function loadStore(state: unknown) {
  stubSavedState(state)
  const { useInputTrainerStore: store } = await import('./input-trainer-store')
  const getSaved = () => JSON.parse(JSON.stringify({ settings: store.getState().settings, bindings: store.getState().bindings })) as unknown
  return { store, getSaved }
}

async function load(state: unknown) {
  return (await loadStore(state)).getSaved()
}

afterEach(() => vi.unstubAllGlobals())

describe('saved trainer settings', () => {
  it('drops values that cannot be used', async () => {
    const validHistoryRows = 10
    expect(await load({
      settings: {
        sf6: { side: 'old', inputDelayFrames: -1, notationProfile: 'retired', directionStyle: 3, controllerLayout: true, controllerNotation: 'none', character: '', historyRows: HISTORY_ROWS.MAX + 1 },
        other: { side: 'p2', inputDelayFrames: 4, character: 'ryu', historyRows: validHistoryRows },
        broken: null,
      },
      bindings: { 'sf6-classic': { keyboard: { LP: 'KeyT', MP: 3, HP: '' }, gamepad: { LP: 2, MP: -1, HP: '4' } }, 'sf6-modern': { keyboard: null } },
    })).toEqual({
      settings: { sf6: {}, other: { side: 'p2', inputDelayFrames: 4, character: 'ryu', historyRows: validHistoryRows } },
      bindings: { 'sf6-classic': { keyboard: { LP: 'KeyT' }, gamepad: { LP: 2 } } },
    })
  })

  it('keeps every value that can be used', async () => {
    const settings = {
      side: 'p1', inputDelayFrames: 0, notationProfile: 'arrows', directionStyle: 'gate', controllerLayout: 'gamepad', controllerNotation: 'xbox', character: 'ryu', historyRows: 12,
    }
    expect(await load({ settings: { sf6: settings } })).toEqual({ settings: { sf6: settings }, bindings: {} })
  })

  it('changes one game or scheme and keeps the others', async () => {
    const { store, getSaved } = await loadStore({ settings: { sf6: { side: 'p2' }, other: { side: 'p1' } } })
    const bindings = { keyboard: { LP: 'KeyT' }, gamepad: {} }
    store.getState().updateSettings(toGameId('sf6'), { inputDelayFrames: 3 })
    store.getState().setBindings(toSchemeSettingsKey('sf6-classic'), bindings)
    store.getState().setBindings(toSchemeSettingsKey('sf6-modern'), bindings)
    expect(getSaved()).toEqual({
      settings: { sf6: { side: 'p2', inputDelayFrames: 3 }, other: { side: 'p1' } },
      bindings: { 'sf6-classic': bindings, 'sf6-modern': bindings },
    })
    store.getState().setBindings(toSchemeSettingsKey('sf6-modern'), undefined)
    expect(getSaved()).toMatchObject({ bindings: { 'sf6-classic': bindings } })
    expect(getSaved()).not.toHaveProperty('bindings.sf6-modern')
  })

  it('repairs saved bindings', async () => {
    const loadBindings = async (bindings: unknown) => (await load({ bindings: { 'sf6-classic': bindings } }) as { bindings: Record<string, unknown> }).bindings['sf6-classic']
    expect(await loadBindings({ keyboard: { LP: 'Tab', MP: 'KeyY', HP: 'KeyY', LK: 'MetaLeft' }, gamepad: { LP: 2, MP: 2 } })).toEqual({ keyboard: { MP: 'KeyY' }, gamepad: { LP: 2 } })
    expect(await loadBindings({ keyboard: { LP: 7 }, gamepad: { LP: 'x' } }), 'the defaults come back').toBeUndefined()
    expect(await loadBindings({ keyboard: {}, gamepad: {} })).toBeUndefined()
  })

  it('keeps the defaults when nothing usable is saved', async () => {
    for (const saved of [null, 'text', [], { settings: 1, bindings: [] }]) expect(await load(saved)).toEqual({ settings: {}, bindings: {} })
  })
})
