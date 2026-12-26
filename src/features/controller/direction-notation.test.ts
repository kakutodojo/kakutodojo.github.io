import { describe, expect, it } from 'vitest'
import { AXIS_NEGATIVE, AXIS_POSITIVE, type Direction } from '@/engine'
import { getDirectionDisplay, getNumpadDirection } from './direction-notation'

const NOTATION = {
  neutral: '5',
  directions: [
    { id: '1', label: 'Down-back', symbol: '↙', mirror: '3' },
    { id: '3', label: 'Down-forward', symbol: '↘', mirror: '1' },
    { id: '5', label: 'Neutral', symbol: '○', mirror: '5' },
  ],
}
const DOWN_RIGHT: Direction = { horizontal: AXIS_POSITIVE, vertical: AXIS_NEGATIVE }

describe('direction notation', () => {
  it('names a direction from the side of the player', () => {
    expect(getNumpadDirection(DOWN_RIGHT, AXIS_POSITIVE)).toBe('3')
    expect(getNumpadDirection(DOWN_RIGHT, AXIS_NEGATIVE)).toBe('1')
    expect(getNumpadDirection({}, AXIS_NEGATIVE)).toBe('5')
  })

  it('keeps the arrow on screen while the label follows the side', () => {
    expect(getDirectionDisplay(DOWN_RIGHT, AXIS_POSITIVE, NOTATION)).toEqual({ symbol: '↘', label: 'Down-forward' })
    expect(getDirectionDisplay(DOWN_RIGHT, AXIS_NEGATIVE, NOTATION)).toEqual({ symbol: '↘', label: 'Down-back' })
  })

  it('shows the number of a direction that a game does not name', () => {
    expect(getDirectionDisplay({ vertical: AXIS_POSITIVE }, AXIS_POSITIVE, NOTATION)).toEqual({ symbol: '8', label: '8' })
  })
})
