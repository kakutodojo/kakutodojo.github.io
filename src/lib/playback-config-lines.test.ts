import { describe, expect, it } from 'vitest'
import { getCommentDescription, getLoopCount, getLoopDeclaration, getOptionDeclaration, getOptionWeight, getPlaybackLines, isComment, isControl, isLoop, isOption, PLAYBACK_KEYWORD } from './playback-config-lines'

describe('playback config line helpers', () => {
  it('normalizes source lines and recognizes comments and controls', () => {
    const [comment, loop, option] = getPlaybackLines('  # Forward (75%)\r\n\nloop 2\noption')

    expect(comment).toEqual({ number: 1, text: '# Forward (75%)' })
    expect(getCommentDescription(comment!)).toBe('Forward')
    expect(isComment(comment)).toBe(true)
    expect(isComment(undefined)).toBe(false)
    expect(isLoop(loop)).toBe(true)
    expect(isOption(option)).toBe(true)
    expect(isControl({ number: 4, text: PLAYBACK_KEYWORD.endMix })).toBe(true)
    expect(isControl({ number: 4, text: 'LP' })).toBe(false)
  })

  it('reads loop counts and option weights with useful errors', () => {
    expect(getLoopDeclaration(2)).toBe('loop 2')
    expect(getOptionDeclaration(3)).toBe('option 3')
    expect(getLoopCount({ number: 1, text: 'loop 2' })).toBe(2)
    expect(getOptionWeight({ number: 1, text: 'option' })).toBe(1)
    expect(getOptionWeight({ number: 1, text: 'option 3' })).toBe(3)
    expect(() => getLoopCount({ number: 2, text: 'loop 0' })).toThrow('Loop counts must be positive integers.')
    expect(() => getLoopCount({ number: 2, text: 'loop many' })).toThrow('Expected a loop count.')
    expect(() => getOptionWeight({ number: 2, text: 'option many' })).toThrow('Expected an option weight.')
    expect(isLoop(undefined)).toBe(false)
    expect(isOption(undefined)).toBe(false)
  })
})
