import { expect, it } from 'vitest'
import { getGame } from '@tests/games'
import { renderMarkup } from '@tests/render'
import { getActionNotationLabels } from '../game-bindings'
import { ActionInputBuilder } from './action-input-builder'

it('offers every button, direction, and special action of the scheme', () => {
  const { id: gameId, inputSchemes } = getGame('sf6')
  const scheme = inputSchemes![0]!
  const markup = renderMarkup(<ActionInputBuilder
    actions={scheme.actions}
    directionNotation={scheme.directionNotation}
    gameId={gameId}
    styleId={scheme.id}
    actionLabels={getActionNotationLabels(scheme)}
    specialActions={['START']}
    defaultPressLength={2}
    onAdd={() => undefined}
    onClose={() => undefined}
  />)
  for (const action of scheme.actions) expect(markup).toContain(`aria-label="${action} action"`)
  for (const { label } of scheme.directionNotation.directions) expect(markup).toContain(label)
  expect(markup).toContain('START')
  expect(markup).toContain('<option value="hold">Hold</option>')
  expect(markup, 'nothing is chosen yet').toContain('disabled="">Add input')
})
