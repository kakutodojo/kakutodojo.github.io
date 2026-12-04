import { useId } from 'react'
import { useGeneratorStore } from '../../../store/generator-store'

export function PreviewSettings() {
  const highlightMixups = useGeneratorStore((state) => state.highlightMixups)
  const setHighlightMixups = useGeneratorStore((state) => state.setHighlightMixups)
  const helpId = useId()

  return <fieldset className="preview-settings">
    <legend>Preview</legend>
    <label className="checkbox-setting">
      <input type="checkbox" checked={highlightMixups} onChange={(event) => setHighlightMixups(event.target.checked)} aria-describedby={helpId} />
      Highlight mixups
    </label>
    <p className="input-help" id={helpId}>Highlight mixup sequences in Full, Compact, and Graph previews.</p>
  </fieldset>
}
