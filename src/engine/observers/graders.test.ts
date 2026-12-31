import { describe, expect, it } from 'vitest'
import { DEFAULT_GRADER, getGrade, gradeOffset, ONLY_LONG_GRADER, ONLY_SHORT_GRADER, scoreFlaws } from './graders'

describe('graders', () => {
  it('turns frames into a score and the score into a grade', () => {
    const offsets = [0, 1, 2, 3, 4, 5, 7, 8, 11, 14, 30]
    expect(offsets.map((offset) => gradeOffset(offset).score)).toEqual([100, 90, 83, 76, 70, 63, 50, 42, 21, 1, 1])
    expect(offsets.map((offset) => getGrade(gradeOffset(offset).score))).toEqual([
      'perfect', 'near-perfect', 'good', 'good', 'good', 'fair', 'fair', 'sloppy', 'sloppy', 'sloppy', 'sloppy',
    ])
    expect(gradeOffset(-3)).toEqual({ offsetFrames: -3, score: gradeOffset(3, DEFAULT_GRADER).score })
  })

  it('does not count a side without marks', () => {
    expect(gradeOffset(9, ONLY_SHORT_GRADER)).toEqual({ offsetFrames: 0, score: 100 })
    expect(gradeOffset(-9, ONLY_LONG_GRADER)).toEqual({ offsetFrames: 0, score: 100 })
    expect(gradeOffset(-1, ONLY_SHORT_GRADER)).toEqual({ offsetFrames: -1, score: 90 })
  })

  it('gives different marks to each side', () => {
    const grader = { short: { good: 1, fair: 2 }, long: { 'near-perfect': 1, good: 4, fair: 7 } }
    const getGrades = (offsets: number[]) => offsets.map((offset) => getGrade(gradeOffset(offset, grader).score))
    expect(getGrades([-3, -2, -1, 0, 1, 2])).toEqual(['sloppy', 'fair', 'good', 'perfect', 'near-perfect', 'good'])
  })

  it('never gives a success less than 1 point', () => {
    expect([0, 1, 2, 3, 9].map((flaws) => scoreFlaws(flaws))).toEqual([100, 80, 60, 40, 1])
  })

  it('stays bounded and finite even on degenerate marks', () => {
    for (const marks of [{}, { 'near-perfect': 0 }, { 'near-perfect': 2, good: 2 }, { good: -2 }]) {
      const { score } = gradeOffset(5, { long: marks })
      expect(Number.isFinite(score)).toBe(true)
      expect(score).toBeGreaterThanOrEqual(1)
      expect(score).toBeLessThanOrEqual(100)
    }
  })
})
