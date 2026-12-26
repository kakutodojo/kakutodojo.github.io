import { TrainerLayout } from '@/features/input-trainer/components/trainer-layout'
import { TrainerSettingsPanel } from '@/features/input-trainer/components/trainer-settings-panel'

export function TrainerSettingsPage() {
  return <TrainerLayout title="Trainer settings" message="Defaults for every drill of this game. A link can override them." showsSettingsLink={false}><TrainerSettingsPanel /></TrainerLayout>
}
