import type { FrameRange } from '../playback-duration'
import { DurationSummary } from './duration-summary'

type SequenceEditorHeadingProps = {
  title: string
  titleId: string
  contentId: string
  isOpen: boolean
  toggle: () => void
  durationRange: FrameRange | undefined
  fps: number
}

export function SequenceEditorHeading({ title, titleId, contentId, isOpen, toggle, durationRange, fps }: SequenceEditorHeadingProps) {
  return <div className="sequence-title-heading">
    <h3 id={titleId}>
      <button className="collapse-toggle" type="button" aria-expanded={isOpen} aria-controls={contentId} onClick={toggle}>
        <span className="collapse-indicator" aria-hidden="true" />
        {title}
      </button>
    </h3>
    <DurationSummary range={durationRange} fps={fps} />
  </div>
}
