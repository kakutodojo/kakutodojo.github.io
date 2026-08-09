import { getInputChangeSource, INPUT_CHANGE_KIND, parseInputChange, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-grammar'

export function expandMacroSteps(source: string, macros: Record<string, string>) {
  const macroDefinitions = new Map(
    Object.entries(macros).map(([name, value]) => [name.toUpperCase(), value]),
  )

  const expandStep = (step: string, stack: string[] = []): string[] => {
    const exactMacro = macroDefinitions.get(step.toUpperCase())
    if (exactMacro !== undefined) {
      const macroName = step.toUpperCase()
      if (stack.includes(macroName)) throw new Error(`Macro “${step}” references itself.`)
      return exactMacro.trim().split(/\s+/).filter(Boolean).flatMap((macroStep) => expandStep(macroStep, [...stack, macroName]))
    }

    const changes = step.split(SIMULTANEOUS_INPUT_SEPARATOR).map((input) => parseInputChange(input))
    const expandedChanges = changes.flatMap((change) => {
      const inputSource = getInputChangeSource(change)
      const macro = macroDefinitions.get(inputSource.toUpperCase())
        ?? (change.kind === INPUT_CHANGE_KIND.tap ? macroDefinitions.get(change.value.toUpperCase()) : undefined)
      const baseMacro = macroDefinitions.get(change.value.toUpperCase())

      if (macro === undefined) {
        if (change.kind !== INPUT_CHANGE_KIND.tap && baseMacro !== undefined) {
          throw new Error(`Macro “${change.value}” cannot be held or released unless ${inputSource} is defined.`)
        }

        return [inputSource]
      }

      const macroSteps = expandStep(macro, [inputSource.toUpperCase()])
      if (macroSteps.length !== 1) throw new Error(`Macro “${change.value}” cannot be used with simultaneous inputs.`)

      const [macroStep] = macroSteps
      if (!macroStep) throw new Error(`Macro “${change.value}” has no input steps.`)
      return macroStep.split(SIMULTANEOUS_INPUT_SEPARATOR)
    })

    return [expandedChanges.join(SIMULTANEOUS_INPUT_SEPARATOR)]
  }

  return source.trim().split(/\s+/).filter(Boolean).flatMap((step) => expandStep(step))
}
