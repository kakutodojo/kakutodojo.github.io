import { NOTATION_PROFILES } from '@/lib/notation-profiles'
import type { TrainerSettings } from '@/store/input-trainer-store'
import { MAX_DELAY_FRAMES, MIN_DELAY_FRAMES } from '../drill-options'
import { ControllerSettings } from './controller-settings'
import { useInputTrainer } from './input-trainer-context'
import { NumberField, OptionGroup } from './option-fields'
import { SideSelector } from './side-selector'

const PROFILE_OPTIONS = Object.values(NOTATION_PROFILES).map(({ id, name }) => ({ id, label: name }))

export function TrainerSettingsPanel() {
  const { game, settings, updateSettings, updateSearch } = useInputTrainer()
  const { side, inputDelayFrames, notationProfile } = settings

  const updateSide = (value: TrainerSettings['side']) => {
    updateSettings({ side: value })
    updateSearch({ side: undefined })
  }
  const updateDelay = (value: number | undefined) => {
    updateSettings({ inputDelayFrames: value })
    updateSearch({ delay: undefined })
  }
  const restoreDefaults = () => {
    updateSettings({ side: undefined, inputDelayFrames: undefined, notationProfile: undefined })
    updateSearch({ side: undefined, delay: undefined })
  }

  return <div className="trainer-settings-grid" aria-label={`${game.name} trainer settings`}>
    <section className="trainer-panel trainer-defaults" aria-labelledby="drill-defaults-title">
      <h2 id="drill-defaults-title">Drill defaults</h2>
      <SideSelector side={side} onChange={updateSide} />
      <OptionGroup label="Move notation" options={PROFILE_OPTIONS} selected={[notationProfile]} onChange={(value) => updateSettings({ notationProfile: value })} />
      <NumberField label="Input delay (frames)" value={inputDelayFrames} minimum={MIN_DELAY_FRAMES} maximum={MAX_DELAY_FRAMES} onChange={updateDelay} />
      <button type="button" className="side-option trainer-reset" onClick={restoreDefaults}>Restore drill defaults</button>
    </section>
    <ControllerSettings />
  </div>
}
