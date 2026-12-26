import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AXIS_NEGATIVE, AXIS_POSITIVE, type Direction } from '@/engine'
import { STICK_CONTROL } from '@/engine/implementations/controllers/stick'
import { toSchemeId, type InputScheme } from '@/features/training/types'
import { DIRECTION_DISPLAY_STYLE } from '../direction-display-style'
import { LiveInputHistory } from './live-input-history'
import { LiveVirtualController } from './live-virtual-controller'

const SCHEME: InputScheme = {
  id: toSchemeId('classic'),
  name: 'Classic',
  actions: ['LP', 'MP'],
  bindableActions: [],
  defaultBindings: { default: {} },
  directionNotation: {
    neutral: '5',
    directions: [
      { id: '1', label: 'Down-back', symbol: '↙', mirror: '3' },
      { id: '3', label: 'Down-forward', symbol: '↘', mirror: '1' },
      { id: '5', label: 'Neutral', symbol: '○', mirror: '5' },
      { id: '6', label: 'Forward', symbol: '→', mirror: '4' },
    ],
  },
}
const VIEW = { gameId: 'test', scheme: SCHEME, facing: AXIS_POSITIVE } as const
const DOWN_RIGHT: Direction = { horizontal: AXIS_POSITIVE, vertical: AXIS_NEGATIVE }

function countMatches(markup: string, pattern: RegExp) {
  return [...markup.matchAll(pattern)].length
}

describe('live controller', () => {
  const render = (props: Partial<ComponentProps<typeof LiveVirtualController>>) => renderToStaticMarkup(
    <LiveVirtualController {...VIEW} input={{ controls: [], buttons: [] }} directionStyle={DIRECTION_DISPLAY_STYLE.CIRCULAR} {...props} />,
  )
  const downRight = { controls: [STICK_CONTROL.DOWN, STICK_CONTROL.RIGHT], buttons: ['MP'] }

  it('marks the held button and direction in every style', () => {
    for (const directionStyle of Object.values(DIRECTION_DISPLAY_STYLE)) {
      const held = render({ directionStyle, input: downRight })
      expect(held, directionStyle).toContain('aria-label="Down-forward"')
      expect(held, directionStyle).toMatch(/live-button [^"]*is-held">MP</)
      expect(countMatches(held, /is-held/g), directionStyle).toBe(2)
      expect(render({ directionStyle, input: downRight, facing: AXIS_NEGATIVE }), directionStyle).toContain('aria-label="Down-back"')
    }
  })

  it('shows neutral when nothing is held', () => {
    for (const directionStyle of [DIRECTION_DISPLAY_STYLE.CIRCULAR, DIRECTION_DISPLAY_STYLE.GATE]) {
      const markup = render({ directionStyle })
      expect(markup).toContain('aria-label="Neutral"')
      expect(markup).not.toContain('is-held')
    }
  })

  it('draws the way from neutral to the held direction inside the gate', () => {
    const gate = { directionStyle: DIRECTION_DISPLAY_STYLE.GATE }
    expect(render(gate)).not.toContain('live-gate-trail')
    expect(render({ ...gate, input: { controls: [STICK_CONTROL.RIGHT], buttons: [] } })).toContain('<line x1="50" y1="50" x2="100" y2="50">')
    expect(render({ ...gate, input: downRight })).toContain('<line x1="50" y1="50" x2="85" y2="85">')
  })

  it('has a heading only where it is asked for', () => {
    expect(render({ showHeading: true })).toContain('<h2>Live controller</h2>')
    expect(render({})).not.toContain('<h2>')
  })
})

describe('recent inputs', () => {
  const render = (runs: ComponentProps<typeof LiveInputHistory>['runs']) => renderToStaticMarkup(<LiveInputHistory {...VIEW} runs={runs} />)

  it('lists the newest input first and caps long ones', () => {
    const markup = render([
      { direction: DOWN_RIGHT, held: [], startTick: 1, frames: 99 },
      { direction: {}, held: ['LP', 'MP'], startTick: 100, frames: 100 },
    ])
    expect(markup.indexOf('99+F')).toBeLessThan(markup.indexOf('>99F'))
    expect(markup).toContain('aria-label="Down-forward"')
    expect(markup).toMatch(/>LP<.*>MP</)
  })

  it('explains an empty list', () => {
    expect(render([])).toContain('The inputs of each attempt appear here.')
  })
})
