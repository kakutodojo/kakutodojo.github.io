import { describe, expect, it } from 'vitest'
import { DEFAULT_I18N } from '@/i18n/messages'
import { PLAYBACK_BLOCK_KIND } from './constants'
import {
  formatDurationRange,
  getMixupDurationRange,
  getPlaybackDurationRange,
  getSectionDurationRange,
  getSequenceDurationRange,
} from './playback-duration'
import { toSchemeId, type InputScheme, type InputSection, type MixupBlock } from './types'

const SCHEME: InputScheme = {
  id: toSchemeId('test'),
  name: 'Test',
  actions: ['LP', 'HP'],
  bindableActions: ['LP', 'HP'],
  defaultBindings: { default: {} },
  directionNotation: {
    neutral: '5',
    directions: [
      { id: '5', label: 'Neutral', symbol: '○', mirror: '5' },
      { id: '4', label: 'Back', symbol: '←', mirror: '6' },
      { id: '6', label: 'Forward', symbol: '→', mirror: '4' },
    ],
  },
}

const LOOPED_SEQUENCE = { id: 1, description: '', source: 'LP W2', loops: 2 }

function createMixup(sources: string[]): MixupBlock {
  return {
    kind: PLAYBACK_BLOCK_KIND.mixup,
    id: 1,
    description: '',
    options: sources.map((source, index) => ({ id: index + 1, weight: 1, sequence: { id: index + 1, description: '', source, loops: 1 } })),
  }
}

describe('playback duration', () => {
  it('calculates static sequence durations including loops and waits', () => {
    expect(getSequenceDurationRange(LOOPED_SEQUENCE, SCHEME, {})).toEqual({ min: 6, max: 6 })
  })

  it('calculates mixup duration ranges across every option', () => {
    expect(getMixupDurationRange(createMixup(['LP', 'W4']), SCHEME, {})).toEqual({ min: 1, max: 4 })
    expect(getMixupDurationRange(createMixup(['W2', 'W2']), SCHEME, {})).toEqual({ min: 2, max: 2 })
  })

  it('multiplies section ranges by the section loop count', () => {
    const section: InputSection = {
      id: 1,
      description: '',
      loopCount: 2,
      blocks: [
        { kind: PLAYBACK_BLOCK_KIND.sequence, sequence: { id: 2, description: '', source: 'LP', loops: 1 } },
        createMixup(['W1', 'W4']),
      ],
    }

    expect(getSectionDurationRange(section, SCHEME, {})).toEqual({ min: 4, max: 10 })
  })

  it('sums section ranges into the playback range', () => {
    const sections: InputSection[] = [
      { id: 1, description: '', loopCount: 1, blocks: [{ kind: PLAYBACK_BLOCK_KIND.sequence, sequence: { id: 1, description: '', source: 'LP', loops: 1 } }] },
      { id: 2, description: '', loopCount: 1, blocks: [createMixup(['W2', 'W5'])] },
    ]

    expect(getPlaybackDurationRange(sections, SCHEME, {})).toEqual({ min: 3, max: 6 })
  })

  it('omits durations while an input cannot be parsed', () => {
    expect(getSequenceDurationRange({ ...LOOPED_SEQUENCE, source: 'UNKNOWN' }, SCHEME, {})).toBeUndefined()
    expect(getMixupDurationRange(createMixup(['LP', 'UNKNOWN']), SCHEME, {})).toBeUndefined()
  })

  it('formats frames and seconds for static and ranged durations', () => {
    expect(formatDurationRange({ min: 120, max: 120 }, DEFAULT_I18N, 60)).toBe('120F · 2.00s')
    expect(formatDurationRange({ min: 60, max: 120 }, DEFAULT_I18N, 60)).toBe('60–120F · 1.00s–2.00s')
  })
})
