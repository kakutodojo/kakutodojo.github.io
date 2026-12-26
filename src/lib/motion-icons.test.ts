import { describe, expect, it } from 'vitest'
import { getMotionIcons, type MotionIcon } from './motion-icons'
import { parseMoveInput } from './move-input'

function getShown(motion: string) {
  const directions = parseMoveInput(motion).flatMap(({ chargedDirection, directions: digits }) => [
    ...(chargedDirection === undefined ? [] : [{ id: chargedDirection, isHeld: true }]),
    ...digits.map((id) => ({ id, isHeld: false })),
  ])
  return getMotionIcons(directions)?.map(({ shape, isFlipped, isHeld }: MotionIcon) => [isHeld && 'held', isFlipped && 'flipped', shape].filter(Boolean).join(' '))
}

describe('getMotionIcons', () => {
  it('shows a common motion as one icon', () => {
    const cases = {
      236: 'quarter-circle', 214: 'flipped quarter-circle', 623: 'dragon-punch', 421: 'flipped dragon-punch',
      41236: 'half-circle', 63214: 'flipped half-circle', 412364: 'half-circle-return', 632146: 'flipped half-circle-return',
      6248: 'full-circle', 22: 'double-down', 66: 'double-forward', 44: 'flipped double-forward', 46: 'back-forward', 28: 'down-up',
      '[4]6': 'charge-back', '[2]8': 'charge-down',
    }
    for (const [motion, icon] of Object.entries(cases)) expect(getShown(motion), motion).toEqual([icon])
  })

  it('combines icons for longer motions', () => {
    const cases = {
      236236: ['quarter-circle', 'quarter-circle'],
      62486248: ['full-circle', 'full-circle'],
      641236: ['forward', 'half-circle'],
      6321463214: ['flipped half-circle', 'flipped half-circle'],
      1632143: ['flipped down-forward', 'flipped half-circle', 'down-forward'],
      '[4]646': ['charge-back', 'back-forward'],
      2369: ['quarter-circle', 'up-forward'],
      323: ['down-forward', 'down', 'down-forward'],
    }
    for (const [motion, icons] of Object.entries(cases)) expect(getShown(motion), motion).toEqual(icons)
  })

  it('lets two curves share a direction', () => {
    expect(getShown('2141236')).toEqual(['flipped quarter-circle', 'half-circle'])
    expect(getShown('2363214')).toEqual(['quarter-circle', 'flipped half-circle'])
  })

  it('marks a hold that has no icon of its own', () => {
    expect(getMotionIcons([{ id: '1', isHeld: true }, { id: '9', isHeld: false }])).toEqual([
      { shape: 'down-forward', isFlipped: true, isHeld: true },
      { shape: 'up-forward' },
    ])
  })

  it('has no icons for a direction it does not know', () => {
    expect(getMotionIcons([{ id: '2', isHeld: false }, { id: 'any', isHeld: false }])).toBeUndefined()
  })
})
