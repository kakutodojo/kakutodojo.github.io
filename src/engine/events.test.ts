import { describe, expect, it } from 'vitest'
import type { EngineEvent } from '@/engine'
import type { EngineEventMap } from './events'

const TEST_LANDED = 'test-landed'

declare module './events' {
  interface EngineEventMap {
    [TEST_LANDED]: { type: typeof TEST_LANDED; tick: number }
  }
}

describe('engine events', () => {
  it('lets a later layer add its own events', () => {
    const landed: EngineEventMap[typeof TEST_LANDED] = { type: TEST_LANDED, tick: 4 }
    const events: EngineEvent[] = [landed]
    expect(events.flatMap((event) => event.type === TEST_LANDED ? [event.tick] : [])).toEqual([4])
  })
})
