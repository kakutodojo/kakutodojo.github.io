import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { INPUT_HISTORY_ORDER, PLAYER_SIDE } from '../constants'
import { toSchemeId, type InputHistoryOrder, type InputScheme } from '../types'
import { getInputHistoryEntries, InputHistory } from './input-history'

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

  it('groups matching frames and supports reversed histories without headings', () => {
    expect(getInputHistoryEntries('W2', undefined, SCHEME, {})).toEqual([
      { direction: '5', actions: [], frames: 2 },
    ])

    const markup = renderHistory('5\nLP', { order: INPUT_HISTORY_ORDER.bottomToTop, showHeading: false })
    expect(markup).not.toContain('<h3>')
    expect(markup.indexOf('>LP<')).toBeLessThan(markup.indexOf('>—<'))
  })
})
