import type { DrillFeedback } from '../drill-feedback'

type DrillFeedbackBadgeProps = {
  feedback: DrillFeedback
}

export function DrillFeedbackBadge({ feedback }: DrillFeedbackBadgeProps) {
  return <div className="drill-feedback" data-tone={feedback.tone}>
    <strong>{feedback.title}</strong>
    {feedback.details.map((detail, index) => <span key={index}>{detail}</span>)}
  </div>
}
