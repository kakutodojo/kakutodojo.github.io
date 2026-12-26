import { Trans } from '@lingui/react'
import { useId } from 'react'
import { useGeneratorStore } from '@/store/generator-store'

export function PreviewSettings() {
  const highlightMixups = useGeneratorStore((state) => state.highlightMixups)
  const setHighlightMixups = useGeneratorStore((state) => state.setHighlightMixups)
  const helpId = useId()

  return <fieldset className="preview-settings">
    <legend><Trans id="training.preview.title" /></legend>
    <label className="checkbox-setting">
      <input type="checkbox" checked={highlightMixups} onChange={(event) => setHighlightMixups(event.target.checked)} aria-describedby={helpId} />
      <Trans id="training.preview.highlightMixups" />
    </label>
    <p className="input-help" id={helpId}><Trans id="training.preview.highlightMixupsHelp" /></p>
  </fieldset>
}
