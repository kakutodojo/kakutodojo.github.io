import { describe, expect, it } from 'vitest'
import { countMoveInputStages } from './motion-notation.js'
import { moveInputToCommand } from './move-input-to-command'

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
