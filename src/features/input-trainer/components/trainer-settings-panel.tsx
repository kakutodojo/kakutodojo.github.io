import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react'
import { LanguageSetting } from '@/components/language-setting'
import { ThemeSetting } from '@/components/theme-setting'
import { NOTATION_PROFILE_ID, NOTATION_PROFILES } from '@/lib/notation-profiles'
import { MAX_DELAY_FRAMES, MIN_DELAY_FRAMES } from '../drill-options'
import { HISTORY_ROWS, type TrainerSettings } from '../trainer-settings'
import { ControllerSettings } from './controller-settings'
import { useInputTrainer } from './input-trainer-context'
import { NumberField, OptionGroup } from './option-fields'
import { SideSelector } from './side-selector'

const NOTATION_LABELS = {
  [NOTATION_PROFILE_ID.NUMPAD]: msg({ id: 'inputTrainer.settings.notation.numpad' }),
  [NOTATION_PROFILE_ID.ARROWS]: msg({ id: 'inputTrainer.settings.notation.arrows' }),
  [NOTATION_PROFILE_ID.MOTIONS]: msg({ id: 'inputTrainer.settings.notation.motionIcons' }),
  [NOTATION_PROFILE_ID.LETTERS]: msg({ id: 'inputTrainer.settings.notation.letters' }),
}

export function TrainerSettingsPanel() {
  const { game, settings, updateSettings, updateSearch } = useInputTrainer()
  const { i18n } = useLingui()
  const { side, inputDelayFrames, notationProfile, historyRows } = settings

  const updateSide = (value: TrainerSettings['side']) => {
    updateSettings({ side: value })
    updateSearch({ side: undefined })
  }
  const updateDelay = (value: number | undefined) => {
    updateSettings({ inputDelayFrames: value })
    updateSearch({ delay: undefined })
  }
  const restoreDefaults = () => {
    updateSettings({ side: undefined, inputDelayFrames: undefined, notationProfile: undefined, historyRows: undefined })
    updateSearch({ side: undefined, delay: undefined })
  }

  return <div className="trainer-settings-grid" aria-label={i18n.t('inputTrainer.settings.gameTitle', { game: game.name })}>
    <section className="trainer-panel trainer-language">
      <LanguageSetting />
      <ThemeSetting />
    </section>
    <section className="trainer-panel trainer-defaults" aria-labelledby="drill-defaults-title">
      <h2 id="drill-defaults-title"><Trans id="inputTrainer.settings.drillDefaults" /></h2>
      <SideSelector side={side} onChange={updateSide} />
      <OptionGroup label={i18n.t('inputTrainer.settings.moveNotation')} options={Object.values(NOTATION_PROFILES).map(({ id }) => ({ id, label: i18n.t(NOTATION_LABELS[id]) }))} selected={[notationProfile]} onChange={(value) => updateSettings({ notationProfile: value })} />
      <NumberField label={i18n.t('inputTrainer.options.inputDelay')} value={inputDelayFrames} minimum={MIN_DELAY_FRAMES} maximum={MAX_DELAY_FRAMES} onChange={updateDelay} />
      <NumberField label={i18n.t('inputTrainer.settings.historyRows')} value={historyRows} minimum={HISTORY_ROWS.MIN} maximum={HISTORY_ROWS.MAX} onChange={(value) => updateSettings({ historyRows: value })} />
      <button type="button" className="side-option trainer-reset" onClick={restoreDefaults}><Trans id="inputTrainer.settings.restoreDefaults" /></button>
    </section>
    <ControllerSettings />
  </div>
}
