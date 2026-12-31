import { describe, expect, it } from 'vitest'
import { parseMoveInput } from './move-input'
import { countMoveInputStages, getWrittenMotion } from './motion-notation.js'
import { getMotionKey, moveInputToCommand } from './move-input-to-command'

describe('countMoveInputStages', () => {
  it('counts the stages that the parser reads', () => {
    for (const input of ['236P', 'LP > LP > 6LK > HP', '66', '66 > 44', '[4]6P', '[4]646P', '236]P[', '[214LP]', '[LP+MP] + LK', '5LP', '236PP', 'A+Flow', '2MK > 236P']) {
      expect(countMoveInputStages(input), input).toBe(moveInputToCommand(input).stages.length)
    }
  })

  it('rejects what the parser rejects', () => {
    for (const input of ['', '[4]', '236P>', '> LP', '0P', '[5]6P', 'LP+', '[236]', 'LP > > HP']) {
      expect(countMoveInputStages(input), input).toBeUndefined()
      expect(() => moveInputToCommand(input), input).toThrow()
    }
  })
})

describe('getWrittenMotion', () => {
  it('finds the motion that the parser reads first', () => {
    for (const input of ['236P', 'LP > 6248P', 'LP > [4]6P > 236K', '66 > 44', '[6248P]', '6248[P]', '236]P[', '[4]646P', '[LP+MP] + LK', 'LP']) {
      const stage = parseMoveInput(input).find(({ directions }) => directions.length > 0)
      expect(getWrittenMotion(input), input).toBe(stage && getMotionKey(stage))
    }
  })
})
