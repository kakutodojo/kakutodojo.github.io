import { getInputChangeSource, INPUT_CHANGE_KIND, parseInputChange, SIMULTANEOUS_INPUT_SEPARATOR, type InputChange } from './eddieinput-grammar'
import { TranslatedError } from './translated-error'

const STEP_SEPARATOR = /\s+/

type MacroExpansion = {
  step: string
  neutral: boolean
}

type ExpandedMacroStep = MacroExpansion & {
  token: string
}

// Preserve neutral intent because expanding its macro can turn it into a release.
export function expandMacroStepEntries(source: string, macros: Record<string, string>, neutralInput?: string): ExpandedMacroStep[] {
  const macroDefinitions = new Map(Object.entries(macros))
  const isNeutralChange = (change: InputChange) => neutralInput !== undefined && change.value === neutralInput

  const expandStep = (step: string, stack: string[] = []): MacroExpansion[] => {
    if (neutralInput !== undefined) {
      const normalizedStep = step.split(SIMULTANEOUS_INPUT_SEPARATOR).map((input) => {
        const change = parseInputChange(input)
        return isNeutralChange(change) ? change.value : input
      }).join(SIMULTANEOUS_INPUT_SEPARATOR)
      if (normalizedStep !== step) return expandStep(normalizedStep, stack)
    }

    const exactMacro = macroDefinitions.get(step)
    if (exactMacro !== undefined) {
      const macroName = step
      if (stack.includes(macroName)) throw new TranslatedError((i18n) => i18n.t('eddieinput.error.recursiveMacro', { macro: step }))
      const isNeutralMacro = isNeutralChange(parseInputChange(macroName))
      return exactMacro.trim().split(STEP_SEPARATOR).filter(Boolean)
        .flatMap((macroStep) => expandStep(macroStep, [...stack, macroName]))
        .map((expansion) => isNeutralMacro ? { ...expansion, neutral: true } : expansion)
    }

    let neutral = false
    const changes = step.split(SIMULTANEOUS_INPUT_SEPARATOR).map((input) => parseInputChange(input))
    const expandedChanges = changes.flatMap((change) => {
      if (isNeutralChange(change)) neutral = true
      const inputSource = getInputChangeSource(change)
      const macro = macroDefinitions.get(inputSource)
        ?? (change.kind === INPUT_CHANGE_KIND.tap ? macroDefinitions.get(change.value) : undefined)
      const baseMacro = macroDefinitions.get(change.value)

      if (macro === undefined) {
        if (change.kind !== INPUT_CHANGE_KIND.tap && baseMacro !== undefined) {
          throw new TranslatedError((i18n) => i18n.t('eddieinput.error.macroNotHoldable', { macro: change.value, definition: inputSource }))
        }

        return [inputSource]
      }

      if (stack.includes(inputSource)) throw new TranslatedError((i18n) => i18n.t('eddieinput.error.recursiveMacro', { macro: inputSource }))
      const macroSteps = expandStep(macro, [...stack, inputSource])
      if (macroSteps.length !== 1) throw new TranslatedError((i18n) => i18n.t('eddieinput.error.macroNotSimultaneous', { macro: change.value }))

      const [macroStep] = macroSteps
      if (!macroStep) throw new TranslatedError((i18n) => i18n.t('eddieinput.error.emptyMacro', { macro: change.value }))
      if (macroStep.neutral) neutral = true
      return macroStep.step.split(SIMULTANEOUS_INPUT_SEPARATOR)
    })

    return [{ step: expandedChanges.join(SIMULTANEOUS_INPUT_SEPARATOR), neutral }]
  }

  return source.trim().split(STEP_SEPARATOR).filter(Boolean).flatMap((token) => expandStep(token).map((expansion) => ({ ...expansion, token })))
}
