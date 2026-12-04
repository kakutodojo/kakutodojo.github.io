import { describe, expect, it } from 'vitest'
import { getCompactInputGroups } from './compact-input'
import type { MotionMarker, MotionToken } from './input-motion-groups'
import { toSchemeId, type InputScheme } from './types'

const SCHEME: InputScheme = {
  id: toSchemeId('test'),
  name: 'Test',
  actions: ['LP', 'HP'],
  bindableActions: ['LP', 'HP'],
  defaultBindings: { default: {} },
  specialActions: ['FN'],
  directionNotation: {
    neutral: '5',
    directions: [
      { id: '5', label: 'Neutral', symbol: '○', mirror: '5' },
      { id: '2', label: 'Down', symbol: '↓', mirror: '2' },
      { id: '3', label: 'Down-forward', symbol: '↘', mirror: '1' },
      { id: '6', label: 'Forward', symbol: '→', mirror: '4' },
    ],
  },
}

function direction(id: string, marker?: MotionMarker): MotionToken {
  return { kind: 'direction', id, ...(marker === undefined ? {} : { marker }) }
}

function action(id: string, marker?: MotionMarker): MotionToken {
  return { kind: 'action', id, ...(marker === undefined ? {} : { marker }) }
}

function group(...tokens: MotionToken[]) {
  return { tokens }
}

describe('compact input groups', () => {
  it('combines a motion with the action that ends it', () => {
    expect(getCompactInputGroups('2 3 6+HP', SCHEME, {})).toEqual([
      group(direction('2'), direction('3'), direction('6'), action('HP')),
    ])
  })

  it('drops waits and separates motions that are not followed by an action', () => {
    expect(getCompactInputGroups('2 3 6 W4 2 3 6+HP', SCHEME, {})).toEqual([
      group(direction('2'), direction('3'), direction('6')),
      group(direction('2'), direction('3'), direction('6'), action('HP')),
    ])
  })

  it('starts a new row after each action', () => {
    expect(getCompactInputGroups('2 3 6+LP W10 6+HP', SCHEME, {})).toEqual([
      group(direction('2'), direction('3'), direction('6'), action('LP')),
      group(direction('6'), action('HP')),
    ])
  })

  it('does not repeat a held button as a new row', () => {
    expect(getCompactInputGroups('6+[HP] W10', SCHEME, {})).toEqual([
      group(direction('6'), action('HP', 'compact-hold')),
    ])
  })

  it('omits non-physical actions and waits', () => {
    expect(getCompactInputGroups('LP W2 START BEEP FN', SCHEME, {})).toEqual([
      group(action('LP')),
    ])
    expect(getCompactInputGroups('W4', SCHEME, {})).toEqual([])
  })

  it('merges consecutive identical presses that have no gap', () => {
    expect(getCompactInputGroups('LP LP LP', SCHEME, {})).toEqual([
      group(action('LP')),
    ])
    expect(getCompactInputGroups('2 3 6+LP W4 LP', SCHEME, {})).toEqual([
      group(direction('2'), direction('3'), direction('6'), action('LP')),
      group(action('LP')),
    ])
  })

  it('keeps a trailing motion that has no action', () => {
    expect(getCompactInputGroups('6 3', SCHEME, {})).toEqual([
      group(direction('6'), direction('3')),
    ])
  })
})
