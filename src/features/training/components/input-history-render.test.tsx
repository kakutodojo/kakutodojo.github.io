import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { INPUT_HISTORY_ORDER, PLAYBACK_BLOCK_KIND, PLAYER_SIDE } from '../constants'
import { toSchemeId, type InputHistoryOrder, type InputScheme, type InputSection } from '../types'
import { getInputHistoryEntries, InputHistory } from './input-history'
import { CollapsibleInputHistory } from './collapsible-input-history'
import { MixupSelectionProvider } from './mixup-selection-context'
import { PlaybackHistoryContent } from './playback-history-content'

const SCHEME: InputScheme = {
  id: toSchemeId('test'),
  name: 'Test',
  actions: ['LP'],
  bindableActions: ['LP'],
  defaultBindings: { default: {} },
  specialActions: ['FN'],
  directionNotation: {
    neutral: '5',
    directions: [
      { id: '5', label: 'Neutral', symbol: '○', mirror: '5' },
      { id: '4', label: 'Back', symbol: '←', mirror: '6' },
      { id: '6', label: 'Forward', symbol: '→', mirror: '4' },
    ],
  },
}

function renderHistory(source: string, options: { order?: InputHistoryOrder; showHeading?: boolean; side?: typeof PLAYER_SIDE[keyof typeof PLAYER_SIDE]; segments?: Array<{ source: string; mixupLabel?: string }> } = {}) {
  return renderToStaticMarkup(<InputHistory
    gameId="test"
    source={source}
    segments={options.segments}
    scheme={SCHEME}
    macros={{}}
    side={options.side ?? PLAYER_SIDE.playerOne}
    order={options.order ?? INPUT_HISTORY_ORDER.topToBottom}
    showHeading={options.showHeading}
  />)
}

describe('InputHistory rendering', () => {
  it('renders physical actions, mirrors player-two directions, and highlights mixups', () => {
    const markup = renderHistory('', {
      side: PLAYER_SIDE.playerTwo,
      segments: [{ source: '6+LP+START+FN', mixupLabel: 'Section 1 · Mixup 1 · Option 2' }],
    })

    expect(markup).toContain('mixup-history-entry')
    expect(markup).toContain('title="Section 1 · Mixup 1 · Option 2"')
    expect(markup).toContain('aria-label="Back"')
    expect(markup).toContain('action-test-test-lp')
    expect(markup).not.toContain('START')
    expect(markup).not.toContain('FN')
  })

  it('renders empty and invalid histories', () => {
    expect(renderHistory('')).toContain('Enter an input sequence to see its frames.')
    expect(renderHistory('UNKNOWN')).toContain('Unknown input “UNKNOWN”.')
  })

  it('marks a collapsed history invalid before rendering its contents', () => {
    const markup = renderToStaticMarkup(<CollapsibleInputHistory
      gameId="test"
      source="UNKNOWN"
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
    />)

    expect(markup).toContain('input-history-invalid')
  })

  it('does not render aggregate mixup controls for invalid input', () => {
    const sections: InputSection[] = [{
      id: 1,
      description: '',
      loopCount: 1,
      blocks: [{
        kind: PLAYBACK_BLOCK_KIND.mixup,
        id: 1,
        description: '',
        options: [
          { id: 1, weight: 1, sequence: { id: 1, description: '', source: 'UNKNOWN', loops: 1 } },
          { id: 2, weight: 1, sequence: { id: 2, description: '', source: 'LP', loops: 1 } },
        ],
      }],
    }]
    const markup = renderToStaticMarkup(<MixupSelectionProvider gameId="test"><PlaybackHistoryContent
      gameId="test"
      scheme={SCHEME}
      sections={sections}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      sectionNumberOffset={0}
      showSectionNumber
    /></MixupSelectionProvider>)

    expect(markup).toContain('Unknown input “UNKNOWN”.')
    expect(markup).not.toContain('mixup-options')
    expect(markup).not.toContain('path probability')
  })

  it('groups matching frames and supports reversed histories without headings', () => {
    expect(getInputHistoryEntries('W2', undefined, SCHEME, {})).toEqual([
      { direction: '5', actions: [], frames: 2 },
    ])

    const markup = renderHistory('5\nLP', { order: INPUT_HISTORY_ORDER.bottomToTop, showHeading: false })
    expect(markup).not.toContain('<h3>')
    expect(markup.indexOf('>LP<')).toBeLessThan(markup.indexOf('>—<'))
  })

  it('renders action notation rather than the binding UI label', () => {
    const scheme: InputScheme = {
      ...SCHEME,
      actions: ['light'],
      bindableActions: [{ id: 'light', label: 'Light attack', bindingLabel: 'Lt', notation: 'L' }],
    }
    const markup = renderToStaticMarkup(<InputHistory
      gameId="test"
      source="L"
      scheme={scheme}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
    />)

    expect(markup).toContain('>L<')
    expect(markup).not.toContain('>Lt<')
    expect(markup).toContain('action-test-test-light')
  })
})
