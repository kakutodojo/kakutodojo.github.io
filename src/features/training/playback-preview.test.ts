import { describe, expect, it } from 'vitest'
import { DEFAULT_I18N } from '@/i18n/messages'
import { getMixupSelectionKey, getPlaybackPreviewSegments, getSelectedPathProbability, type MixupSelections } from './playback-preview'
import type { InputSection } from './types'

const SECTIONS: InputSection[] = [{ id: 1, description: '', loopCount: 2, blocks: [
  { kind: 'sequence', sequence: { id: 1, description: '', source: '2', loops: 1 } },
  { kind: 'mixup', id: 2, description: '', options: [{ id: 1, weight: 3, sequence: { id: 1, description: '', source: 'LP', loops: 1 } }, { id: 2, weight: 1, sequence: { id: 2, description: '', source: 'HP', loops: 1 } }] },
  { kind: 'sequence', sequence: { id: 3, description: '', source: 'W1', loops: 1 } },
] }]

const getSources = (selections: MixupSelections) => getPlaybackPreviewSegments(SECTIONS, selections, DEFAULT_I18N).map(({ source }) => source)

describe('playback preview', () => {
  it('expands loops around the selected mixup option', () => {
    expect(getSources({ [getMixupSelectionKey(1, 2, 0)]: 2, [getMixupSelectionKey(1, 2, 1)]: 1 })).toEqual(['2', 'HP', 'W1', '2', 'LP', 'W1'])
  })

  it('calculates the probability of the selected loop path', () => {
    expect(getSelectedPathProbability(SECTIONS, { [getMixupSelectionKey(1, 2, 0)]: 2, [getMixupSelectionKey(1, 2, 1)]: 1 })).toBe(0.1875)
  })

  it('uses the first mixup option by default', () => {
    expect(getSources({})).toEqual(['2', 'LP', 'W1', '2', 'LP', 'W1'])
  })

  it('marks selected mixup segments for input-history highlighting', () => {
    expect(getPlaybackPreviewSegments(SECTIONS, { [getMixupSelectionKey(1, 2, 0)]: 2 }, DEFAULT_I18N)).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: '2', title: 'Section 1' }),
      expect.objectContaining({ source: 'HP', mixupLabel: 'Section 1 · Mixup 2 · Option 2 · Iteration 1', title: 'Section 1 · Mixup 2 · Option 2' }),
    ]))
  })

  it('ignores single-option mixups when calculating probability', () => {
    const singleOptionSections: InputSection[] = [{
      ...SECTIONS[0]!,
      blocks: [{ kind: 'mixup', id: 1, description: '', options: [{ id: 1, weight: 1, sequence: { id: 1, description: '', source: 'LP', loops: 1 } }] }],
    }]

    expect(getSelectedPathProbability(singleOptionSections, {})).toBe(1)
  })
})
