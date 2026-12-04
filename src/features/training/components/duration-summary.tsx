import { DEFAULT_FRAMES_PER_SECOND } from '../constants'
import { formatDurationRange, type FrameRange } from '../playback-duration'

type DurationSummaryProps = {
  range: FrameRange | undefined
  fps?: number
  className?: string
}

export function DurationSummary({ range, fps = DEFAULT_FRAMES_PER_SECOND, className }: DurationSummaryProps) {
  if (!range) return null

  return <span className={`duration-summary${className ? ` ${className}` : ''}`}>{formatDurationRange(range, fps)}</span>
}
