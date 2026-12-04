import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { INPUT_HISTORY_ORDER, PLAYBACK_BLOCK_KIND, PLAYER_SIDE } from '../constants'
import { toSchemeId, type InputHistoryOrder, type InputScheme, type InputSection } from '../types'
import { getInputHistoryEntries, InputHistory } from './input-history'
import { getInputGraphSchema, getSequenceGraphItems } from '../input-graph'
import { CompactInputView, getCompactInputResult } from './compact-input-view'
import { InputGraphView } from './input-graph-view'
import { InputSchemaView } from './input-schema-view'
import { MixupSelectionProvider } from './mixup-selection-context'
import { PlaybackHistoryContent } from './playback-history-content'
import { PlaybackSelections } from './playback-selections'
import { PreviewPanel } from './preview-panel'
import { SequencePreview } from './sequence-preview'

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
      { id: '2', label: 'Down', symbol: '↓', mirror: '2' },
      { id: '3', label: 'Down-forward', symbol: '↘', mirror: '1' },
    ],
  },
}

const HOLD_SCHEME: InputScheme = {
  ...SCHEME,
  actions: ['LP', 'MP', 'MK', 'HP'],
  bindableActions: ['LP', 'MP', 'MK', 'HP'],
  directionNotation: {
    ...SCHEME.directionNotation,
    directions: [
      ...SCHEME.directionNotation.directions,
      { id: '1', label: 'Down-back', symbol: '↙', mirror: '3' },
    ],
  },
}

function renderHistory(source: string, options: { order?: InputHistoryOrder; showHeading?: boolean; side?: typeof PLAYER_SIDE[keyof typeof PLAYER_SIDE]; segments?: Array<{ source: string; mixupLabel?: string }>; highlightMixups?: boolean } = {}) {
  return renderToStaticMarkup(<InputHistory
    gameId="test"
    source={source}
    segments={options.segments}
    scheme={SCHEME}
    macros={{}}
    side={options.side ?? PLAYER_SIDE.playerOne}
    order={options.order ?? INPUT_HISTORY_ORDER.topToBottom}
    showHeading={options.showHeading}
    highlightMixups={options.highlightMixups}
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

  it('can disable history highlighting while retaining mixup hover labels', () => {
    const markup = renderHistory('', {
      segments: [{ source: 'LP', mixupLabel: 'Section 1 · Mixup 1 · Option 2' }],
      highlightMixups: false,
    })
    expect(markup).not.toContain('mixup-history-entry')
    expect(markup).toContain('title="Section 1 · Mixup 1 · Option 2"')
    expect(markup).toContain('action-test-test-lp')
  })

  it('renders total frames and seconds for the selected history', () => {
    const markup = renderHistory('W2')

    expect(markup).toContain('input-history-total')
    expect(markup).toContain('2F · 0.03s')
    expect(markup).not.toContain('input-history-selected-path')
  })

  it('renders a total range with the selected path when mixup alternatives differ', () => {
    const markup = renderToStaticMarkup(<InputHistory
      gameId="test"
      source="LP"
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      fps={60}
      durationRange={{ min: 1, max: 60 }}
    />)

    expect(markup).toContain('1–60F · 0.02s–1.00s')
    expect(markup).toContain('Selected path: 1F · 0.02s')
  })

  it('marks a collapsed sequence preview invalid before rendering its contents', () => {
    const markup = renderToStaticMarkup(<SequencePreview
      gameId="test"
      source="UNKNOWN"
      invalid
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
    />)

    expect(markup).toContain('sequence-preview-invalid')
    expect(markup).not.toContain('sequence-preview-content')
  })

  it('defaults to full input history without branch selections in the sequence preview', () => {
    const markup = renderToStaticMarkup(<SequencePreview
      gameId="test"
      source="2 3 6+LP W4"
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      defaultOpen
    />)

    expect(markup).toContain('Preview')
    expect(markup).toContain('aria-pressed="true">Full')
    expect(markup).toContain('aria-label="Down"')
    expect(markup).toContain('aria-label="Down-forward"')
    expect(markup).toContain('action-test-test-lp')
    expect(markup).toContain('history-frames')
    expect(markup).not.toContain('Branch selections')
  })

  it('repeats the sequence preview for its loop count', () => {
    const markup = renderToStaticMarkup(<SequencePreview
      gameId="test"
      source="6+LP"
      loops={2}
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      defaultOpen
    />)

    expect(markup).toContain('action-test-test-lp')
    expect(markup).toContain('2F · 0.03s')
  })

  it('shows wait-only inputs in the default full preview', () => {
    const sequenceMarkup = renderToStaticMarkup(<SequencePreview
      gameId="test"
      source="W4"
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      defaultOpen
    />)
    const sections: InputSection[] = [{
      id: 1,
      description: '',
      loopCount: 1,
      blocks: [{
        kind: PLAYBACK_BLOCK_KIND.sequence,
        sequence: { id: 1, description: '', source: 'W4', loops: 1 },
      }],
    }]
    const previewMarkup = renderToStaticMarkup(<MixupSelectionProvider gameId="test"><PreviewPanel
      gameId="test"
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      sections={sections}
      defaultOpen
    /></MixupSelectionProvider>)

    expect(sequenceMarkup).toContain('4F · 0.07s')
    expect(sequenceMarkup).not.toContain('compact-input-row')
    expect(previewMarkup).toContain('4F · 0.07s')
    expect(previewMarkup).not.toContain('compact-input-row')
  })

  it('separates branch selections from the input history', () => {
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
    const historyMarkup = renderToStaticMarkup(<MixupSelectionProvider gameId="test"><PlaybackHistoryContent
      gameId="test"
      scheme={SCHEME}
      sections={sections}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
    /></MixupSelectionProvider>)
    const selectionsMarkup = renderToStaticMarkup(<MixupSelectionProvider gameId="test"><PlaybackSelections sections={sections} defaultOpen /></MixupSelectionProvider>)
    const collapsedSelectionsMarkup = renderToStaticMarkup(<MixupSelectionProvider gameId="test"><PlaybackSelections sections={sections} /></MixupSelectionProvider>)

    expect(historyMarkup).toContain('Unknown input “UNKNOWN”.')
    expect(historyMarkup).not.toContain('mixup-options')
    expect(selectionsMarkup).toContain('Branch selections')
    expect(selectionsMarkup).toContain('mixup-options')
    expect(selectionsMarkup).toContain('path probability')
    expect(collapsedSelectionsMarkup).toContain('Branch selections')
    expect(collapsedSelectionsMarkup).not.toContain('mixup-options')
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

  it('renders compact inputs without waits or frame timings', () => {
    const markup = renderToStaticMarkup(<CompactInputView
      gameId="test"
      scheme={SCHEME}
      result={getCompactInputResult('2 3 6+LP W4', SCHEME, {})}
      side={PLAYER_SIDE.playerOne}
      ariaLabel="Compact inputs"
    />)

    expect(markup).toContain('aria-label="Compact inputs"')
    expect(markup).toContain('aria-label="Down"')
    expect(markup).toContain('aria-label="Down-forward"')
    expect(markup).toContain('aria-label="Forward"')
    expect(markup).toContain('action-test-test-lp')
    expect(markup).not.toContain('compact-input-plus')
    expect(markup).not.toContain('history-frames')
    expect(markup).not.toContain('F</span>')
  })

  it('joins multiple moves with a greater-than separator', () => {
    const markup = renderToStaticMarkup(<CompactInputView
      gameId="test"
      scheme={SCHEME}
      result={getCompactInputResult('2 3 6+LP W10 6+LP', SCHEME, {})}
      side={PLAYER_SIDE.playerOne}
    />)

    expect(markup).toContain('&gt;')
    expect(markup.match(/compact-input-separator/g)).toHaveLength(1)
  })

  it.each([true, false])('renders compact mixup highlighting according to the preference (%s)', (highlightMixups) => {
    const markup = renderToStaticMarkup(<CompactInputView
      gameId="test"
      scheme={SCHEME}
      result={getCompactInputResult('LP W10 LP', SCHEME, {})}
      side={PLAYER_SIDE.playerOne}
      mixupLabel="Section 1 · Mixup 1"
      highlightMixups={highlightMixups}
    />)
    expect(markup.includes('compact-input-row is-highlighted')).toBe(highlightMixups)
    expect(markup).toContain('title="Section 1 · Mixup 1"')
    expect(markup).toContain('action-test-test-lp')
    expect(markup).toContain('&gt;')
  })

  it('omits the separator when directions lead into the next move', () => {
    const markup = renderToStaticMarkup(<CompactInputView
      gameId="test"
      scheme={SCHEME}
      result={getCompactInputResult('6 6 W4 2 3 6+LP', SCHEME, {})}
      side={PLAYER_SIDE.playerOne}
    />)

    expect(markup).not.toContain('compact-input-separator')
  })

  it('mirrors compact directions and hides empty compact inputs', () => {
    const markup = renderToStaticMarkup(<CompactInputView
      gameId="test"
      scheme={SCHEME}
      result={getCompactInputResult('6+LP', SCHEME, {})}
      side={PLAYER_SIDE.playerTwo}
    />)

    expect(markup).toContain('aria-label="Back"')
    expect(markup).toContain('←')
    expect(renderToStaticMarkup(<CompactInputView gameId="test" scheme={SCHEME} result={getCompactInputResult('W4', SCHEME, {})} side={PLAYER_SIDE.playerOne} />)).toBe('')
  })

  it('defaults to full input history for the complete playback', () => {
    const sections: InputSection[] = [{
      id: 1,
      description: '',
      loopCount: 2,
      blocks: [{
        kind: PLAYBACK_BLOCK_KIND.sequence,
        sequence: { id: 1, description: '', source: '2 3 6+LP W10 6+LP', loops: 1 },
      }],
    }]
    const markup = renderToStaticMarkup(<MixupSelectionProvider gameId="test"><PreviewPanel
      gameId="test"
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      sections={sections}
      defaultOpen
    /></MixupSelectionProvider>)
    const collapsedMarkup = renderToStaticMarkup(<MixupSelectionProvider gameId="test"><PreviewPanel
      gameId="test"
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      sections={sections}
    /></MixupSelectionProvider>)

    expect(collapsedMarkup).toContain('Preview')
    expect(collapsedMarkup).not.toContain('playback-preview-content')
    expect(markup).toContain('Preview')
    expect(markup).toContain('playback-preview-content')
    expect(markup).toContain('aria-label="Preview mode"')
    expect(markup).toContain('aria-pressed="true">Full')
    expect(markup).toContain('>Full<')
    expect(markup).toContain('aria-label="Down"')
    expect(markup).toContain('action-test-test-lp')
    expect(markup).toContain('28F · 0.47s')
    expect(markup).not.toContain('compact-input-row')
    expect(markup).toContain('history-frames')
  })

  it('keeps branch selections collapsed inside the preview', () => {
    const sections: InputSection[] = [{
      id: 1,
      description: '',
      loopCount: 1,
      blocks: [{
        kind: PLAYBACK_BLOCK_KIND.mixup,
        id: 1,
        description: '',
        options: [
          { id: 1, weight: 1, sequence: { id: 1, description: '', source: '5', loops: 1 } },
          { id: 2, weight: 1, sequence: { id: 2, description: '', source: '6', loops: 1 } },
        ],
      }],
    }]
    const markup = renderToStaticMarkup(<MixupSelectionProvider gameId="test"><PreviewPanel
      gameId="test"
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      sections={sections}
      defaultOpen
    /></MixupSelectionProvider>)

    expect(markup).toContain('Branch selections')
    expect(markup).not.toContain('mixup-options')
  })

  it('renders compact hold markers for held buttons', () => {
    const markup = renderToStaticMarkup(<CompactInputView
      gameId="test"
      scheme={HOLD_SCHEME}
      result={getCompactInputResult('[MP]+[MK] W20 ]MP[+]MK[', HOLD_SCHEME, {})}
      side={PLAYER_SIDE.playerOne}
    />)

    expect(markup.match(/input-marker is-compact-hold/g)).toHaveLength(2)
    expect(markup).toContain('aria-label="Hold MP"')
    expect(markup).toContain('aria-label="Hold MK"')
  })

  it('renders compact hold and release markers around other inputs', () => {
    const markup = renderToStaticMarkup(<CompactInputView
      gameId="test"
      scheme={HOLD_SCHEME}
      result={getCompactInputResult('[4]+[LP] W45 ]4[ 6+HP W10 ]LP[', HOLD_SCHEME, {})}
      side={PLAYER_SIDE.playerOne}
    />)

    expect(markup).toMatch(/input-marker is-hold/)
    expect(markup).toMatch(/input-marker is-release/)
    expect(markup).toContain('aria-label="Hold Back"')
    expect(markup).toContain('aria-label="Release LP"')
  })

  it('renders graph nodes, wait labels and neutral inputs', () => {
    const items = getSequenceGraphItems('[1] W45 5 6+HP', 1, HOLD_SCHEME, { '5': ']1[' })
    const markup = renderToStaticMarkup(<InputGraphView
      gameId="test"
      scheme={HOLD_SCHEME}
      side={PLAYER_SIDE.playerOne}
      items={items}
    />)

    expect(markup).toContain('aria-label="Input graph"')
    expect(markup).toContain('input-graph-group')
    expect(markup).toContain('45F')
    expect(markup).toContain('aria-label="Wait 45 frames"')
    expect(markup).toContain('>○<')
  })

  it('can disable graph highlighting while retaining wait timing and hover labels', () => {
    const markup = renderToStaticMarkup(<InputGraphView
      gameId="test"
      scheme={SCHEME}
      side={PLAYER_SIDE.playerOne}
      items={[{ kind: 'mixup', label: 'Mixup 1', items: getSequenceGraphItems('LP W10 LP', 1, SCHEME, {}) }]}
      highlightMixups={false}
    />)
    expect(markup).not.toContain('is-highlighted')
    expect(markup).not.toContain('data-highlight=')
    expect(markup).toContain('title="Mixup 1"')
    expect(markup).toContain('aria-label="Wait 10 frames"')
    expect(markup).toContain('action-test-test-lp')
  })

  it('offers the graph preview mode', () => {
    const markup = renderToStaticMarkup(<MixupSelectionProvider gameId="test"><PreviewPanel
      gameId="test"
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      sections={[]}
      defaultOpen
    /></MixupSelectionProvider>)

    expect(markup).toContain('aria-label="Preview mode"')
    expect(markup).toContain('>Graph<')
    expect(markup).toContain('>Schema<')
  })

  it('offers the schema only where sections exist', () => {
    const markup = renderToStaticMarkup(<SequencePreview
      gameId="test"
      source="6+LP"
      scheme={SCHEME}
      macros={{}}
      side={PLAYER_SIDE.playerOne}
      order={INPUT_HISTORY_ORDER.topToBottom}
      defaultOpen
    />)

    expect(markup).toContain('>Graph<')
    expect(markup).not.toContain('>Schema<')
  })

  it('renders schema sections, loop badges and highlighted mixup lanes', () => {
    const sections: InputSection[] = [{
      id: 1,
      description: 'Approach',
      loopCount: 1,
      blocks: [{
        kind: PLAYBACK_BLOCK_KIND.sequence,
        sequence: { id: 1, description: 'Walk forward', source: '[1] W2', loops: 1 },
      }],
    }, {
      id: 2,
      description: 'Pressure',
      loopCount: 3,
      blocks: [{
        kind: PLAYBACK_BLOCK_KIND.sequence,
        sequence: { id: 1, description: 'Jab string', source: '2+LP W6', loops: 2 },
      }, {
        kind: PLAYBACK_BLOCK_KIND.mixup,
        id: 1,
        description: 'Throw or shimmy',
        options: [
          { id: 1, weight: 50, sequence: { id: 1, description: 'Throw', source: '2+LP', loops: 1 } },
          { id: 2, weight: 50, sequence: { id: 2, description: 'Shimmy', source: '4+MK', loops: 2 } },
        ],
      }],
    }]
    const schema = getInputGraphSchema(sections, { '2:1:0': 2, '2:1:1': 2, '2:1:2': 2 }, HOLD_SCHEME, {})
    const markup = renderToStaticMarkup(<InputSchemaView
      gameId="test"
      scheme={HOLD_SCHEME}
      side={PLAYER_SIDE.playerOne}
      schema={schema}
    />)

    expect(markup).toContain('aria-label="Input schema"')
    expect(markup).toContain('class="input-schema-title">Section 1')
    expect(markup).toContain('class="input-schema-loop-name">Jab string')
    expect(markup).toContain('class="input-schema-mixup-title">Throw or shimmy')
    expect(markup).toContain('<b>50%</b> Throw')
    expect(markup).toContain('Section 1')
    expect(markup).toContain('· Approach')
    expect(markup).toContain('Section 2')
    expect(markup).toContain('aria-label="Repeats 3 times"')
    expect(markup).toContain('input-schema-loop')
    expect(markup).toContain('Jab string')
    expect(markup).toContain('aria-label="Repeats 2 times"')
    expect(markup).toContain('Throw or shimmy')
    expect(markup).toContain('>50%<')
    expect(markup.match(/class="input-schema-loop-badge"/g)).toHaveLength(3)
    expect(markup.match(/input-schema-lane is-selected/g)).toHaveLength(1)
    expect(markup).toContain('aria-label="Option 1 Throw, 50%, selected in 0 of 3 iterations"')
    expect(markup).toContain('aria-label="Option 2 Shimmy, 50%, selected in 3 of 3 iterations"')
    expect(markup).toContain('0/3 selected')
    expect(markup).toContain('3/3 selected')
    expect(markup).toContain('title="Repeat this sequence 2 times per selection."')
    expect(markup).toContain('aria-label="Repeats 2 times per selection"')
  })
})
