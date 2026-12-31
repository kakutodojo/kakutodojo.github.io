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
import { getGrade, INPUT_GRADE, NO_INPUT_SCORE, scoreFlaws, type InputGrade } from './graders'
import type { StageTiming, TargetAnalysis, TargetAnalyzer } from './input-analysis'
import {
  getBreakFrames,
  getFirstHold,
  getInputMoment,
  getMotionStartTick,
  getOpenHold,
  getStageInputs,
  measureStage,
  type InputPart,
  type OpenHold,
  type StageInputs,
} from './input-quality-parts'
import { findUnseenInputs, getDurationMs, type ControlDescriber, type UnseenInput } from './input-real-time'

const HELD_INPUT_LOOKBACK_FRAMES = 1

export const GRADE_DRIVER = {
  PART: 'part',
  EARLY_INPUT: 'early-input',
  RETRY: 'retry',
  EXTRA_BUTTON: 'extra-button',
} as const

export type GradeDriver =
  | { kind: typeof GRADE_DRIVER.PART; stage: number; part: InputPart }
  | { kind: typeof GRADE_DRIVER.EARLY_INPUT }
  | { kind: typeof GRADE_DRIVER.RETRY }
  | { kind: typeof GRADE_DRIVER.EXTRA_BUTTON }

type ExtraButton = { button: string; tick: number }

type StrayDirection = { step: string; tick: number; frames: number }

type StageQuality = {
  stage: number
  completed: boolean
  parts: InputPart[]
  // Counts from the end of the first direction.
  motionFrames?: number
  durationMs?: number
  firstHold?: { step: string; frames: number }
  openHold?: OpenHold
  gapFromPrevious?: number
  gapMarginFrames?: number
  strayDirections: StrayDirection[]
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
  extraButtons: ExtraButton[]
  durationFrames?: number
  durationMs?: number
  unseenInputs: UnseenInput[]
}

type InputQualityOptions<TPlayer extends PlayerState<unknown>> = {
  analyze: TargetAnalyzer<TPlayer>
  describeDirection: NonNullable<InputReaderMetadata<TPlayer['facing']>['describeDirection']>
  describeControls: ControlDescriber<TPlayer['facing']>
}

type InputInspection = {
  hasEarlyInputs: () => boolean
  assess: () => InputQualityReport
}

type InputQualityAnalyzer<TPlayer extends PlayerState<unknown>> = {
  addLaterPresses: (report: InputQualityReport, player: TPlayer, laterRange: Required<InputReadRange>) => InputQualityReport
  inspect: (target: CommandDefinition, reader: InputReaderDefinition, player: TPlayer, range: InputReadRange) => InputInspection
}

type StagePart = { stage: number; part: InputPart }

function pickGradeDriver(
  flawScore: number,
  worstPart: StagePart | undefined,
  { earlyInputs = [], earlierTries = [] }: TargetAnalysis,
  extraButtons: readonly ExtraButton[],
): GradeDriver | undefined {
  if (worstPart && worstPart.part.score < flawScore) return { kind: GRADE_DRIVER.PART, ...worstPart }
  if (earlyInputs.length > 0) return { kind: GRADE_DRIVER.EARLY_INPUT }
  if (earlierTries.length > 0) return { kind: GRADE_DRIVER.RETRY }
  return extraButtons.length > 0 ? { kind: GRADE_DRIVER.EXTRA_BUTTON } : undefined
}

function gradeInput(
  stages: readonly StageQuality[],
  analysis: TargetAnalysis,
  extraButtons: readonly ExtraButton[],
): { grade: InputGrade; gradeDriver?: GradeDriver; score: number } {
  const { earlyInputs = [], earlierTries = [] } = analysis
  const stageParts = stages.flatMap(({ stage, parts }) => parts.map((part) => ({ stage, part })))
  const worstPart = stageParts.filter(({ part }) => part.offsetFrames !== 0).reduce<StagePart | undefined>((worst, candidate) => (
    !worst || candidate.part.score < worst.part.score ? candidate : worst
  ), undefined)
  const flawScore = scoreFlaws(earlyInputs.length + earlierTries.length + extraButtons.length)
  const score = Math.min(flawScore, ...stageParts.map(({ part }) => part.score))
  return { grade: getGrade(score), gradeDriver: pickGradeDriver(flawScore, worstPart, analysis, extraButtons), score }
}

function addExtraButtons(report: InputQualityReport, presses: readonly ExtraButton[]): InputQualityReport {
  const added = presses.filter((press) => !includesPress(report.extraButtons, press) && !isChordSpare(press, report.analysis))
  if (!report.completed || added.length === 0) return report
  const extraButtons = [...report.extraButtons, ...added].sort((first, second) => first.tick - second.tick)
  return { ...report, extraButtons, ...gradeInput(report.stages, report.analysis, extraButtons) }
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

function isChordSpare({ button, tick }: ExtraButton, { chordSpares = [] }: TargetAnalysis): boolean {
  return chordSpares.some(({ buttons, startTick, endTick }) => buttons.includes(button) && tick >= startTick && tick <= endTick)
}

function findButtonPresses(samples: readonly InputHistorySample[]): ExtraButton[] {
  return samples.flatMap(({ tick, pressed }, index) => pressed
    .filter((button) => !samples[index - 1]?.held.includes(button))
    .map((button) => ({ button, tick })))
}

function findExtraButtons(samples: readonly InputHistorySample[], analysis: TargetAnalysis, firstTick: number) {
  const { matched, earlyInputs = [], earlierTries = [] } = analysis
  const presses = findButtonPresses(samples).filter(({ tick }) => tick >= firstTick)
  const known = [...matched, ...earlyInputs.flatMap(({ inputs }) => inputs), ...earlierTries.flatMap((failedTry) => failedTry.matched)]
  // Release timing includes its press.
  const releasedPresses = known.flatMap((entry) => {
    if (entry.kind !== MATCHED_INPUT_KIND.BUTTON || entry.trigger !== BUTTON_EDGE.RELEASE) return []
    return presses.filter(({ button, tick }) => button === entry.button && tick < entry.tick).slice(-1)
  })
  const knownPresses = [...getPresses(known), ...releasedPresses]
  return presses.filter((press) => !includesPress(knownPresses, press) && !isChordSpare(press, analysis))
}

function getHistory<TFacing>({ inputHistory }: PlayerState<TFacing>, { tick: lastTick, minSampleTick }: Required<InputReadRange>): InputHistorySample<TFacing>[] {
  return inputHistory.filter(({ tick }) => tick >= minSampleTick - HELD_INPUT_LOOKBACK_FRAMES && tick <= lastTick)
}

function getGapMetrics(stage: number, { gapFromPrevious, minGapFromPrevious, maxGapFromPrevious }: Partial<StageTiming>) {
  const isTimed = stage > 0 || minGapFromPrevious !== undefined || maxGapFromPrevious !== undefined
  if (!isTimed || gapFromPrevious === undefined) return {}
  return { gapFromPrevious, gapMarginFrames: maxGapFromPrevious === undefined ? undefined : maxGapFromPrevious - gapFromPrevious }
}

export function createInputQualityAnalyzer<TPlayer extends PlayerState<unknown>>(
  { analyze, describeDirection, describeControls }: InputQualityOptions<TPlayer>,
): InputQualityAnalyzer<TPlayer> {
  const assessStage = (
    stage: number,
    analysis: TargetAnalysis,
    history: readonly InputHistorySample<TPlayer['facing']>[],
  ): StageQuality => {
    const inputs = getStageInputs(analysis.matched, stage)
    const timing = analysis.stageTimings[stage]
    const grading = analysis.gradings?.find((candidate) => candidate.stage === stage)
    const motionStartTick = getMotionStartTick(inputs, timing?.inputTick)
    const durationMs = getDurationMs(history, getInputMoment(inputs, motionStartTick), getInputMoment(inputs, timing?.inputTick), describeControls)
    return {
      stage,
      completed: timing !== undefined,
      parts: measureStage(inputs, stage > 0 ? getStageInputs(analysis.matched, stage - 1) : undefined, timing, grading),
      motionFrames: timing && motionStartTick !== undefined ? timing.inputTick - motionStartTick + 1 : undefined,
      durationMs,
      firstHold: getFirstHold(inputs),
      openHold: getOpenHold(inputs, grading),
      ...getGapMetrics(stage, timing ?? {}),
      strayDirections: findStrayDirections(history, inputs, ({ direction, facing }) => describeDirection(direction, facing)),
    }
  }

  const createReport = (
    analysis: TargetAnalysis,
    history: readonly InputHistorySample<TPlayer['facing']>[],
    firstTick: number,
  ): InputQualityReport => {
    const getMoment = (stage: number, tick: number | undefined) => getInputMoment(getStageInputs(analysis.matched, stage), tick)
    const stageCount = Math.max(analysis.stageTimings.length, ...analysis.matched.map(({ stage }) => stage + 1))
    const stages = Array.from({ length: stageCount }, (_, stage) => assessStage(stage, analysis, history))
    const firstTiming = analysis.stageTimings[0]
    const lastTiming = analysis.stageTimings.at(-1)
    const motionStartTick = getMotionStartTick(getStageInputs(analysis.matched, 0), firstTiming?.inputTick)
    const durationMs = analysis.completed
      ? getDurationMs(history, getMoment(0, motionStartTick), getMoment(analysis.stageTimings.length - 1, lastTiming?.inputTick), describeControls)
      : undefined
    const extraButtons = findExtraButtons(history, analysis, firstTick)
    return {
      completed: analysis.completed,
      analysis,
      failedTries: analysis.earlierTries?.length ?? 0,
      ...(analysis.completed ? gradeInput(stages, analysis, extraButtons) : {}),
      stages,
      leadInFrames: firstTiming && analysis.startTick !== undefined ? firstTiming.startTick - analysis.startTick : 0,
      extraButtons,
      durationFrames: analysis.completed && motionStartTick !== undefined && lastTiming ? lastTiming.inputTick - motionStartTick + 1 : undefined,
      durationMs,
      unseenInputs: findUnseenInputs(history, firstTick, describeControls, describeDirection),
    }
  }

  return {
    addLaterPresses(report, player, laterRange) {
      const presses = findButtonPresses(getHistory(player, laterRange)).filter(({ tick }) => tick >= laterRange.minSampleTick)
      return addExtraButtons(report, presses)
    },
    inspect(target, reader, player, range) {
      let analysis: TargetAnalysis | undefined
      const getAnalysis = () => (analysis ??= analyze(target, reader, player, range))
      return {
        hasEarlyInputs: () => (getAnalysis().earlyInputs?.length ?? 0) > 0,
        assess() {
          const { minSampleTick = 0 } = range
          return createReport(getAnalysis(), getHistory(player, { tick: range.tick, minSampleTick }), minSampleTick)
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
  score?: number
  averageHit?: number
  averageMiss?: number
  averageFrames?: number
  fastestFrames?: number
}

function average(values: readonly number[]): number | undefined {
  return values.length === 0 ? undefined : values.reduce((total, value) => total + value, 0) / values.length
}

export function summarizeExerciseAttempts(
  attempts: readonly { success: boolean; score: number; report?: InputQualityReport }[],
): ExerciseQualitySummary {
  const reports = attempts.flatMap(({ success, report }) => success && report ? [report] : [])
  const grades: ExerciseQualitySummary['grades'] = {
    [INPUT_GRADE.PERFECT]: 0,
    [INPUT_GRADE.NEAR_PERFECT]: 0,
    [INPUT_GRADE.GOOD]: 0,
    [INPUT_GRADE.FAIR]: 0,
    [INPUT_GRADE.SLOPPY]: 0,
  }
  for (const { grade } of reports) if (grade) grades[grade] += 1
  let streak = 0
  let bestStreak = 0
  for (const { success } of attempts) {
    streak = success ? streak + 1 : 0
    bestStreak = Math.max(bestStreak, streak)
  }
  const scores = attempts.map(({ score }) => score)
  const frames = reports.flatMap(({ durationFrames }) => durationFrames ?? [])
  return {
    attempts: attempts.length,
    successes: attempts.filter(({ success }) => success).length,
    bestStreak,
    grades,
    score: average(scores),
    averageHit: average(scores.filter((score) => score > NO_INPUT_SCORE)),
    averageMiss: average(scores.filter((score) => score < NO_INPUT_SCORE)),
    averageFrames: average(frames),
    fastestFrames: frames.length > 0 ? Math.min(...frames) : undefined,
  }
}
