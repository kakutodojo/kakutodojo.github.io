import type { DrillFeedback } from '../drill-feedback'

type DrillFeedbackBadgeProps = {
  feedback: DrillFeedback
}

export function DrillFeedbackBadge({ feedback: { tone, title, meta, reason, cue } }: DrillFeedbackBadgeProps) {
  return <div className="drill-feedback" data-tone={tone}>
    <div className="drill-feedback-header">
      <strong>{title}</strong>
      {meta && <span className="drill-feedback-meta">{meta}</span>}
    </div>
    {reason && <span className="drill-feedback-reason">{reason}</span>}
    {cue && <span className="drill-feedback-cue">{cue}</span>}
  </div>
}
