import { Trans, useLingui } from '@lingui/react'
import { memo } from 'react'
import type { DirectionNotation } from '@/lib/eddieinput'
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
  const { i18n } = useLingui()
  const draft = useInputDraft(actions, defaultPressLength, directionNotation, actionLabels)

  return <section className="action-input-builder" aria-label={i18n.t('training.actions.builderTitle')}>
    <header className="action-input-builder-header">
      <strong><Trans id="training.actions.addActionInput" /></strong>
      <button className="close-input-builder" type="button" onClick={onClose}><Trans id="training.actions.close" /></button>
    </header>
    <div className="virtual-controller">
      <DirectionControls directionNotation={directionNotation} selectedDirection={draft.selectedDirection} directionAction={draft.directionAction} onDirectionToggle={draft.toggleDirection} onDirectionActionChange={draft.setDirectionAction} />
      <ActionButtonGrid actions={actions} gameId={gameId} styleId={styleId} actionLabels={actionLabels} buttonActions={draft.buttonActions} onActionChange={draft.setButtonAction} />
    </div>
    <button className="add-action-input" type="button" disabled={!draft.hasInput} onClick={() => { onAdd(draft.getInput()); draft.reset() }}><Trans id="training.actions.addInput" /></button>
    <SpecialActions actions={specialActions} waitFrames={draft.waitFrames} onWaitFramesChange={draft.setWaitFrames} onAdd={onAdd} />
  </section>
})
