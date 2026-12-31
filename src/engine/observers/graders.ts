export const INPUT_GRADE = {
  PERFECT: 'perfect',
  NEAR_PERFECT: 'near-perfect',
  GOOD: 'good',
  FAIR: 'fair',
  SLOPPY: 'sloppy',
} as const

export type InputGrade = typeof INPUT_GRADE[keyof typeof INPUT_GRADE]

type MarkedGrade = typeof MARKED_SCORES[number][0]
export type GradeMarks = Partial<Record<MarkedGrade, number>>

export type Grader = { short?: GradeMarks; long?: GradeMarks }

export const NO_GRADER = 'none'

export type LengthGrading = { perfect?: number; grader?: Grader | typeof NO_GRADER }
export type MotionGrading = { perfect: number; grader?: Grader }

export type GradedOffset = {
  offsetFrames: number
  score: number
}

export const NO_INPUT_SCORE = 0
export const MAX_SCORE = 100
export const MIN_SCORE = 1
const FLAW_PENALTY = 20
const LOWEST_NEAR_PERFECT_SCORE = 90
const LOWEST_GOOD_SCORE = 70
const LOWEST_FAIR_SCORE = 50
const MARKED_SCORES = [
  [INPUT_GRADE.NEAR_PERFECT, LOWEST_NEAR_PERFECT_SCORE],
  [INPUT_GRADE.GOOD, LOWEST_GOOD_SCORE],
  [INPUT_GRADE.FAIR, LOWEST_FAIR_SCORE],
] as const
export const GRADE_MARK_KEYS: readonly MarkedGrade[] = MARKED_SCORES.map(([grade]) => grade)
const LOWEST_SCORES = [[INPUT_GRADE.PERFECT, MAX_SCORE], ...MARKED_SCORES] as const

// A typical 3–5 frame hold overshoots the ideal by 2–4 frames.
const DEFAULT_MARKS: GradeMarks = {
  [INPUT_GRADE.NEAR_PERFECT]: 1,
  [INPUT_GRADE.GOOD]: 4,
  [INPUT_GRADE.FAIR]: 7,
}

export const DEFAULT_GRADER: Grader = { short: DEFAULT_MARKS, long: DEFAULT_MARKS }
export const ONLY_SHORT_GRADER: Grader = { short: DEFAULT_MARKS }
export const ONLY_LONG_GRADER: Grader = { long: DEFAULT_MARKS }

function scoreDistance(distance: number, marks: GradeMarks): number {
  let bestScore = MAX_SCORE
  let reached = 0
  for (const [grade, lowestScore] of MARKED_SCORES) {
    const mark = marks[grade]
    if (mark !== undefined && mark > reached) {
      if (distance <= mark) {
        return Math.max(MIN_SCORE, Math.min(MAX_SCORE, Math.floor(bestScore - (bestScore - lowestScore) * (distance - reached) / (mark - reached))))
      }
      reached = mark
    }
    bestScore = lowestScore
  }
  if (reached <= 0) return MIN_SCORE
  return Math.max(MIN_SCORE, Math.min(MAX_SCORE, Math.floor(LOWEST_FAIR_SCORE * (1 - (distance - reached) / reached))))
}

export function gradeOffset(offsetFrames: number, { short, long }: Grader = DEFAULT_GRADER): GradedOffset {
  const marks = offsetFrames < 0 ? short : long
  return offsetFrames === 0 || !marks ? { offsetFrames: 0, score: MAX_SCORE } : { offsetFrames, score: scoreDistance(Math.abs(offsetFrames), marks) }
}

export function scoreFlaws(count: number): number {
  return Math.max(MIN_SCORE, MAX_SCORE - count * FLAW_PENALTY)
}

export function getGrade(score: number): InputGrade {
  return LOWEST_SCORES.find(([, lowestScore]) => score >= lowestScore)?.[0] ?? INPUT_GRADE.SLOPPY
}
