import { afterEach, describe, expect, it, vi } from 'vitest'
import { getLoopConfig, getMixupConfig, getSectionConfig, prependDescription } from './playback'
import { requestPlaybackDownload } from './playback-download'
import type { InputSection, MixupBlock } from './types'

const MIXUP: MixupBlock = { kind: 'mixup', id: 1, description: '', options: [
  { id: 1, weight: 3, sequence: { id: 1, description: 'First', source: 'df+LP', loops: 1 } },
  { id: 2, weight: 1, sequence: { id: 2, description: 'Second', source: 'db+HP', loops: 2 } },
] }

describe('playback generation', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('formats loops and multiline descriptions', () => {
    expect(getLoopConfig('LP', 2)).toBe('loop 2\n  LP\nendloop')
    expect(prependDescription('LP', ' First \n\n Second ')).toBe('# First\n# Second\nLP')
    expect(prependDescription('LP', '')).toBe('LP')
  })

  it('formats weighted mixups with sequence loops', () => {
    expect(getMixupConfig(MIXUP)).toBe(`startmix
  # First
  option 3
    df+LP
  # Second
  option 1
    loop 2
      db+HP
    endloop
endmix`)
  })

  it('places custom sequences around a mixup inside its loop', () => {
    const section: InputSection = { id: 1, description: '', loopCount: 2, blocks: [
      { kind: 'sequence', sequence: { id: 2, description: 'Approach', source: 'df+LP', loops: 1 } },
      MIXUP,
      { kind: 'sequence', sequence: { id: 3, description: 'Reset', source: 'W10', loops: 1 } },
    ] }

    expect(getSectionConfig(section)).toContain('  # Approach\n  df+LP\n  startmix')
    expect(getSectionConfig(section)).toContain('  endmix\n  # Reset\n  W10')
  })

  it('does not render section descriptions without a section loop', () => {
    const section: InputSection = { id: 1, description: 'Section', loopCount: 1, blocks: [
      { kind: 'sequence', sequence: { id: 1, description: 'Sequence', source: 'LP', loops: 1 } },
    ] }

    expect(getSectionConfig(section)).toBe('# Sequence\nLP')
  })

  it('downloads a playback with a normalized file name', () => {
    const click = vi.fn()
    const createObjectURL = vi.fn(() => 'blob:playback')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('window', { prompt: vi.fn(() => 'custom-playback.txt') })
    vi.stubGlobal('document', { createElement: vi.fn(() => ({ click })) })
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })

    requestPlaybackDownload('test-game', 'LP', 'playback')

    expect(document.createElement).toHaveBeenCalledWith('a')
    expect(click).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:playback')
  })

  it('does not create a download when the file prompt is cancelled', () => {
    vi.stubGlobal('window', { prompt: vi.fn(() => null) })
    const createObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL })

    requestPlaybackDownload('test-game', 'LP', 'playback')

    expect(createObjectURL).not.toHaveBeenCalled()
  })

  it('uses the default name when the file prompt is blank', () => {
    const click = vi.fn()
    const link = { click, download: '' }
    vi.stubGlobal('window', { prompt: vi.fn(() => '   ') })
    vi.stubGlobal('document', { createElement: vi.fn(() => link) })
    vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:playback'), revokeObjectURL: vi.fn() })

    requestPlaybackDownload('test-game', 'LP', 'playback')

    expect(link.download).toBe('dojo-training.txt')
    expect(click).toHaveBeenCalledOnce()
  })
})
