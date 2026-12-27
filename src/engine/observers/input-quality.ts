import {
  BUTTON_EDGE,
  getPresses,
  includesPress,
  MATCHED_INPUT_KIND,
  type CommandDefinition,
  type InputHistorySample,
  type InputReaderDefinition,
  type InputReaderMetadata,
  type InputReadRange,
  type PlayerState,
} from '@/engine'
import type { StageTiming, TargetAnalysis, TargetAnalyzer } from './input-analysis'
import {
  getBreakFrames,
  getFirstHold,
  getInputMoment,
  getMotionStartTick,
  getStageInputs,
  measureStage,
  type InputPart,
  type StageInputs,
} from './input-quality-parts'
import { findUnseenInputs, getDurationMs, type ControlDescriber, type UnseenInput } from './input-real-time'

export const INPUT_GRADE = {
  PERFECT: 'perfect',
  NEAR_PERFECT: 'near-perfect',
  GOOD: 'good',
  FAIR: 'fair',
} as const

type InputGrade = typeof INPUT_GRADE[keyof typeof INPUT_GRADE]

const GRADES_BEST_FIRST: readonly InputGrade[] = Object.values(INPUT_GRADE)

export type GradeThresholds = {
  nearPerfectOffsetFrames: number
  goodOffsetFrames: number
}

const DEFAULT_GRADE_THRESHOLDS: GradeThresholds = { nearPerfectOffsetFrames: 1, goodOffsetFrames: 3 }

const MAX_SCORE = 100
const OFFSET_FRAME_PENALTY = 5
const LENIENCY_PENALTY = 10
const RETRY_PENALTY = 15
const RETRIES_BEFORE_EXTRA_DOWNGRADE = 1
const HELD_INPUT_LOOKBACK_FRAMES = 1

export const GRADE_DRIVER = {
  PART: 'part',
  LENIENCY: 'leniency',
  EARLY_INPUT: 'early-input',
  RETRY: 'retry',
} as const

export type GradeDriver =
  | { kind: typeof GRADE_DRIVER.PART; stage: number; part: InputPart }
  | { kind: typeof GRADE_DRIVER.LENIENCY; leniency: string; stage?: number }
  | { kind: typeof GRADE_DRIVER.EARLY_INPUT }
  | { kind: typeof GRADE_DRIVER.RETRY }

type StrayDirection = { step: string; tick: number; frames: number }

type StageQuality = {
  stage: number
  completed: boolean
  parts: InputPart[]
  // Counts from the end of the first direction.
  motionFrames?: number
  durationMs?: number
  firstHold?: { step: string; frames: number }
  gapFromPrevious?: number
  gapMarginFrames?: number
  strayDirections: StrayDirection[]
  leniencyUsed?: readonly string[]
}

export type InputQualityReport = {
  completed: boolean
  analysis: TargetAnalysis
  grade?: InputGrade
  gradeDriver?: GradeDriver
  score?: number
  failedTries: number
  stages: StageQuality[]
  leadInFrames: number
  extraButtons: { button: string; tick: number }[]
  durationFrames?: number
  durationMs?: number
  unseenInputs: UnseenInput[]
}

type InputQualityOptions<TPlayer extends PlayerState<unknown>> = {
  analyze: TargetAnalyzer<TPlayer>
  describeDirection: NonNullable<InputReaderMetadata<TPlayer['facing']>['describeDirection']>
  describeControls: ControlDescriber<TPlayer['facing']>
  thresholds?: Partial<GradeThresholds>
}

type InputInspection = {
  hasEarlyInputs: () => boolean
  assess: (options?: { gradeFirstHold?: boolean }) => InputQualityReport
}

type InputQualityAnalyzer<TPlayer extends PlayerState<unknown>> = {
  grades: readonly InputGrade[]
  inspect: (target: CommandDefinition, reader: InputReaderDefinition, player: TPlayer, range: InputReadRange) => InputInspection
}

function getOffsetGrade(largestOffset: number, { nearPerfectOffsetFrames, goodOffsetFrames }: GradeThresholds): InputGrade {
  if (largestOffset === 0) return INPUT_GRADE.PERFECT
  if (largestOffset <= nearPerfectOffsetFrames) return INPUT_GRADE.NEAR_PERFECT
  return largestOffset <= goodOffsetFrames ? INPUT_GRADE.GOOD : INPUT_GRADE.FAIR
}

function pickGradeDriver(
  offsetRank: number,
  flawRank: number,
  worstPart: { stage: number; part: InputPart } | undefined,
  stages: readonly StageQuality[],
  { leniencyUsed = [], earlyInputs = [], earlierTries = [] }: TargetAnalysis,
): GradeDriver | undefined {
  if (worstPart && offsetRank > flawRank) return { kind: GRADE_DRIVER.PART, ...worstPart }
  if (earlyInputs.length > 0) return { kind: GRADE_DRIVER.EARLY_INPUT }
  if (earlierTries.length > 0) return { kind: GRADE_DRIVER.RETRY }
  const [leniency] = leniencyUsed
  if (leniency === undefined) return undefined
  return { kind: GRADE_DRIVER.LENIENCY, leniency, stage: stages.find(({ leniencyUsed: used }) => used?.includes(leniency))?.stage }
}

function gradeInput(
  stages: readonly StageQuality[],
  analysis: TargetAnalysis,
  thresholds: GradeThresholds,
): { grade: InputGrade; gradeDriver?: GradeDriver; score: number } {
  const { leniencyUsed = [], earlyInputs = [], earlierTries = [] } = analysis
  const stageParts = stages.flatMap(({ stage, parts }) => parts.map((part) => ({ stage, part })))
  const offsets = stageParts.map(({ part }) => Math.abs(part.offsetFrames))
  const worstPart = stageParts.reduce<{ stage: number; part: InputPart } | undefined>((worst, candidate) => {
    const offset = Math.abs(candidate.part.offsetFrames)
    if (offset === 0) return worst
    return !worst || offset > Math.abs(worst.part.offsetFrames) ? candidate : worst
  }, undefined)
  const retries = earlyInputs.length + earlierTries.length
  const hasFlaw = leniencyUsed.length > 0 || retries > 0
  const extraDowngrades = Math.max(0, retries - RETRIES_BEFORE_EXTRA_DOWNGRADE)
  const flawRank = hasFlaw ? GRADES_BEST_FIRST.indexOf(INPUT_GRADE.GOOD) + extraDowngrades : 0
  const offsetRank = GRADES_BEST_FIRST.indexOf(getOffsetGrade(Math.max(0, ...offsets), thresholds))
  const rank = Math.max(flawRank, offsetRank)
  const penalty = offsets.reduce((total, offset) => total + offset, 0) * OFFSET_FRAME_PENALTY
    + leniencyUsed.length * LENIENCY_PENALTY
    + retries * RETRY_PENALTY
  return {
    grade: GRADES_BEST_FIRST[rank] ?? INPUT_GRADE.FAIR,
    gradeDriver: pickGradeDriver(offsetRank, flawRank, worstPart, stages, analysis),
    score: Math.max(0, MAX_SCORE - penalty),
  }
}

function findStrayDirections<TFacing>(
  samples: readonly InputHistorySample<TFacing>[],
  { directions }: StageInputs,
  describeDirection: (sample: InputHistorySample<TFacing>) => string | undefined,
): StrayDirection[] {
  const strays: StrayDirection[] = []
  for (const [index, { endTick }] of directions.entries()) {
    const next = directions[index + 1]
    if (!next) break
    for (const sample of samples) {
      if (sample.tick <= endTick + getBreakFrames(next) || sample.tick >= next.startTick) continue
      const step = describeDirection(sample)
      if (step === undefined) continue
      const last = strays.at(-1)
      if (last?.step === step && last.tick + last.frames === sample.tick) last.frames += 1
      else strays.push({ step, tick: sample.tick, frames: 1 })
    }
  }
  return strays
}

function findExtraButtons(samples: readonly InputHistorySample[], { matched, earlyInputs = [] }: TargetAnalysis) {
  const presses = samples.flatMap(({ tick, pressed }, index) => pressed
    .filter((button) => !samples[index - 1]?.held.includes(button))
    .map((button) => ({ button, tick })))
  const known = [...matched, ...earlyInputs.flatMap(({ inputs }) => inputs)]
  // Release timing includes its press.
  const releasedPresses = known.flatMap((entry) => {
    if (entry.kind !== MATCHED_INPUT_KIND.BUTTON || entry.trigger !== BUTTON_EDGE.RELEASE) return []
    return presses.filter(({ button, tick }) => button === entry.button && tick < entry.tick).slice(-1)
  })
  const knownPresses = [...getPresses(known), ...releasedPresses]
  return presses.filter((press) => !includesPress(knownPresses, press))
}

function getGapMetrics(stage: number, { gapFromPrevious, minGapFromPrevious, maxGapFromPrevious }: Partial<StageTiming>) {
  const isTimed = stage > 0 || minGapFromPrevious !== undefined || maxGapFromPrevious !== undefined
  if (!isTimed || gapFromPrevious === undefined) return {}
  return { gapFromPrevious, gapMarginFrames: maxGapFromPrevious === undefined ? undefined : maxGapFromPrevious - gapFromPrevious }
}

export function createInputQualityAnalyzer<TPlayer extends PlayerState<unknown>>(
  { analyze, describeDirection, describeControls, thresholds: customThresholds }: InputQualityOptions<TPlayer>,
): InputQualityAnalyzer<TPlayer> {
  const thresholds = { ...DEFAULT_GRADE_THRESHOLDS, ...customThresholds }

  const assessStage = (
    stage: number,
    analysis: TargetAnalysis,
    history: readonly InputHistorySample<TPlayer['facing']>[],
    gradeFirstHold: boolean,
  ): StageQuality => {
    const inputs = getStageInputs(analysis.matched, stage)
    const timing = analysis.stageTimings[stage]
    const motionStartTick = getMotionStartTick(inputs, timing?.inputTick)
    const durationMs = getDurationMs(history, getInputMoment(inputs, motionStartTick), getInputMoment(inputs, timing?.inputTick), describeControls)
    return {
      stage,
      completed: timing !== undefined,
      parts: measureStage(inputs, stage > 0 ? getStageInputs(analysis.matched, stage - 1) : undefined, timing, gradeFirstHold),
      motionFrames: timing && motionStartTick !== undefined ? timing.inputTick - motionStartTick + 1 : undefined,
      durationMs,
      firstHold: getFirstHold(inputs),
      ...getGapMetrics(stage, timing ?? {}),
      strayDirections: findStrayDirections(history, inputs, ({ direction, facing }) => describeDirection(direction, facing)),
      leniencyUsed: timing?.leniencyUsed,
    }
  }

  const createReport = (
    analysis: TargetAnalysis,
    history: readonly InputHistorySample<TPlayer['facing']>[],
    firstTick: number,
    gradeFirstHold: boolean,
  ): InputQualityReport => {
    const getMoment = (stage: number, tick: number | undefined) => getInputMoment(getStageInputs(analysis.matched, stage), tick)
    const stageCount = Math.max(analysis.stageTimings.length, ...analysis.matched.map(({ stage }) => stage + 1))
    const stages = Array.from({ length: stageCount }, (_, stage) => assessStage(stage, analysis, history, gradeFirstHold))
    const firstTiming = analysis.stageTimings[0]
    const lastTiming = analysis.stageTimings.at(-1)
    const motionStartTick = getMotionStartTick(getStageInputs(analysis.matched, 0), firstTiming?.inputTick)
    const durationMs = analysis.completed
      ? getDurationMs(history, getMoment(0, motionStartTick), getMoment(analysis.stageTimings.length - 1, lastTiming?.inputTick), describeControls)
      : undefined
    return {
      completed: analysis.completed,
      analysis,
      failedTries: analysis.earlierTries?.length ?? 0,
      ...(analysis.completed ? gradeInput(stages, analysis, thresholds) : {}),
      stages,
      leadInFrames: firstTiming && analysis.startTick !== undefined ? firstTiming.startTick - analysis.startTick : 0,
      extraButtons: findExtraButtons(history.filter(({ tick }) => tick >= firstTick), analysis),
      durationFrames: analysis.completed && motionStartTick !== undefined && lastTiming ? lastTiming.inputTick - motionStartTick + 1 : undefined,
      durationMs,
      unseenInputs: findUnseenInputs(history, firstTick, describeControls),
    }
  }

  return {
    grades: GRADES_BEST_FIRST,
    inspect(target, reader, player, range) {
      let analysis: TargetAnalysis | undefined
      const getAnalysis = () => (analysis ??= analyze(target, reader, player, range))
      return {
        hasEarlyInputs: () => (getAnalysis().earlyInputs?.length ?? 0) > 0,
        assess({ gradeFirstHold = false } = {}) {
          const { tick: lastTick, minSampleTick = 0 } = range
          const history = player.inputHistory.filter(({ tick }) => tick >= minSampleTick - HELD_INPUT_LOOKBACK_FRAMES && tick <= lastTick)
          return createReport(getAnalysis(), history, minSampleTick, gradeFirstHold)
        },
      }
    },
  }
}

type ExerciseQualitySummary = {
  attempts: number
  successes: number
  bestStreak: number
  grades: Record<InputGrade, number>
  averageScore?: number
  averageFrames?: number
  fastestFrames?: number
}

function average(values: readonly number[]): number | undefined {
  return values.length === 0 ? undefined : values.reduce((total, value) => total + value, 0) / values.length
}

export function summarizeExerciseAttempts(
  attempts: readonly { success: boolean; report?: InputQualityReport }[],
): ExerciseQualitySummary {
  const reports = attempts.flatMap(({ success, report }) => success && report ? [report] : [])
  const grades: ExerciseQualitySummary['grades'] = {
    [INPUT_GRADE.PERFECT]: 0,
    [INPUT_GRADE.NEAR_PERFECT]: 0,
    [INPUT_GRADE.GOOD]: 0,
    [INPUT_GRADE.FAIR]: 0,
  }
  for (const { grade } of reports) if (grade) grades[grade] += 1
  let streak = 0
  let bestStreak = 0
  for (const { success } of attempts) {
    streak = success ? streak + 1 : 0
    bestStreak = Math.max(bestStreak, streak)
  }
  const scores = reports.flatMap(({ score }) => score ?? [])
  const frames = reports.flatMap(({ durationFrames }) => durationFrames ?? [])
  return {
    attempts: attempts.length,
    successes: attempts.filter(({ success }) => success).length,
    bestStreak,
    grades,
    averageScore: average(scores),
    averageFrames: average(frames),
    fastestFrames: frames.length > 0 ? Math.min(...frames) : undefined,
  }
}
