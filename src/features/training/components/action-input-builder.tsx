import { memo } from 'react'
import type { DirectionNotation } from '../../../lib/eddieinput'
import { useInputDraft } from '../use-input-draft'
import { ActionButtonGrid } from './action-button-grid'
import { DirectionControls } from './direction-controls'
import { SpecialActions } from './special-actions'

type ActionInputBuilderProps = {
  actions: string[]
  directionNotation: DirectionNotation
  gameId: string
  styleId: string
  actionLabels: Record<string, string>
  specialActions: string[]
  defaultPressLength: number
  onAdd: (input: string) => void
  onClose: () => void
}

export const ActionInputBuilder = memo(function ActionInputBuilder({ actions, directionNotation, gameId, styleId, actionLabels, specialActions, defaultPressLength, onAdd, onClose }: ActionInputBuilderProps) {
  const draft = useInputDraft(actions, defaultPressLength, directionNotation, actionLabels)

  return <section className="action-input-builder" aria-label="Action input builder">
    <header className="action-input-builder-header">
      <strong>Add action input</strong>
      <button className="close-input-builder" type="button" onClick={onClose}>Close</button>
    </header>
    <div className="virtual-controller">
      <DirectionControls directionNotation={directionNotation} selectedDirection={draft.selectedDirection} directionAction={draft.directionAction} onDirectionToggle={draft.toggleDirection} onDirectionActionChange={draft.setDirectionAction} />
      <ActionButtonGrid actions={actions} gameId={gameId} styleId={styleId} actionLabels={actionLabels} buttonActions={draft.buttonActions} onActionChange={draft.setButtonAction} />
    </div>
    <button className="add-action-input" type="button" disabled={!draft.hasInput} onClick={() => { onAdd(draft.getInput()); draft.reset() }}>Add input</button>
    <SpecialActions actions={specialActions} waitFrames={draft.waitFrames} onWaitFramesChange={draft.setWaitFrames} onAdd={onAdd} />
  </section>
})
