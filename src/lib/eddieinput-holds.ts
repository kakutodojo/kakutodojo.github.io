import { EDDIEINPUT_STEP_KIND, type EddieinputStep, type InputRef } from './eddieinput-types'

export type HoldPair = {
  hold: number
  release: number
  ref: InputRef
}

export function getRefKey(ref: InputRef) {
  return `${ref.kind}:${ref.id}`
}

// Compact preview marks a hold/release pair only when another input occurs between them.
export function getHoldPairs(steps: EddieinputStep[]): HoldPair[] {
  const pairs: HoldPair[] = []
  const activeHolds = new Map<string, number[]>()
  let lastInputIndex = -1

  steps.forEach((step, index) => {
    if (step.kind !== EDDIEINPUT_STEP_KIND.input) return

    for (const hold of step.holds) {
      const key = getRefKey(hold)
      const holds = activeHolds.get(key) ?? []
      holds.push(index)
      activeHolds.set(key, holds)
    }

    for (const release of step.releases) {
      const key = getRefKey(release)
      const holds = activeHolds.get(key)
      const holdIndex = holds?.pop()
      if (holdIndex === undefined) continue
      if (lastInputIndex <= holdIndex) continue
      pairs.push({ hold: holdIndex, release: index, ref: release })
    }

    if (step.holds.length > 0 || step.taps.length > 0) lastInputIndex = index
  })

  return pairs
}

export function getRefMarkerKey(index: number, ref: InputRef) {
  return `${index}:${getRefKey(ref)}`
}
