import { Trans, useLingui } from '@lingui/react'
import { GamePageLayout } from '@/features/training/components/game-page-layout'
import { useGameRoute } from '@/features/training/components/game-route-context'
import { GameSetupControls } from '@/features/training/components/game-setup-controls'
import { InputSections } from '@/features/training/components/input-sections'
import { MixupSelectionProvider } from '@/features/training/components/mixup-selection-context'
import { PlaybackPanel } from '@/features/training/components/playback-panel'
import { TrainingInputProvider } from '@/features/training/components/training-input-context'
import { DEFAULT_FRAMES_PER_SECOND } from '@/features/training/constants'
import { PLAYER_SIDE_LABELS } from '@/features/training/option-labels'
import { usePageTitle } from '@/lib/use-page-title'

function GameTrainingContent() {
  const { game, state } = useGameRoute()
  const { i18n } = useLingui()
  usePageTitle(i18n.t('training.page.gameTitle', { game: game.shortName }))
  const fps = state.gameConfig?.FPS ?? DEFAULT_FRAMES_PER_SECOND

  return <>
    <GameSetupControls characters={state.gameCharacters} selectedCharacter={state.selectedCharacter} side={state.side} onCharacterChange={state.setCharacter} onSideChange={state.setSide} />
    <p className="input-help"><Trans id="training.page.notationHelp" /></p>
    <div className="preview" aria-live="polite"><span className="preview-label"><Trans id="training.page.ready" /></span><strong>{state.selectedCharacter.name}</strong><span>{i18n.t('training.page.startingSide', { side: i18n.t(PLAYER_SIDE_LABELS[state.side]) })}</span></div>
    <TrainingInputProvider gameId={game.id} scheme={state.scheme} macros={state.macros} side={state.side} inputHistoryOrder={state.inputHistoryOrder} defaultPressLength={state.defaultPressLength} fps={fps}>
      <InputSections sections={state.sections} onSectionsChange={state.updateSections} />
    </TrainingInputProvider>
    <PlaybackPanel
      playback={{
        configPath: state.configPath,
        sections: state.sections,
      }}
      context={{
        game,
        scheme: state.scheme,
        macros: state.macros,
        side: state.side,
        inputHistoryOrder: state.inputHistoryOrder,
        fps,
        unavailableActions: state.unavailableActions,
      }}
      actions={{
        onSectionsChange: state.updateSections,
      }}
    />
  </>
}

export function GameTrainingPage() {
  const { game } = useGameRoute()

  return <MixupSelectionProvider gameId={game.id}><GamePageLayout><GameTrainingContent /></GamePageLayout></MixupSelectionProvider>
}
