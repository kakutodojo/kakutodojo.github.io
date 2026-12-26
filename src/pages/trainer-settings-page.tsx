import { useLingui } from '@lingui/react'
import { TrainerLayout } from '@/features/input-trainer/components/trainer-layout'
import { TrainerSettingsPanel } from '@/features/input-trainer/components/trainer-settings-panel'

export function TrainerSettingsPage() {
  const { i18n } = useLingui()
  return <TrainerLayout title={i18n.t('inputTrainer.settings.title')} message={i18n.t('inputTrainer.settings.help')} showsSettingsLink={false}><TrainerSettingsPanel /></TrainerLayout>
}
