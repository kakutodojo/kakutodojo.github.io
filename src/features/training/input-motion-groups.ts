import { INPUT_CHANGE_KIND } from '../../lib/eddieinput-grammar'
import { getHoldPairs, getRefKey, getRefMarkerKey } from '../../lib/eddieinput-holds'
import { EDDIEINPUT_STEP_KIND, INPUT_REF_KIND, type EddieinputInputStep, type EddieinputStep, type InputRef } from '../../lib/eddieinput-types'
import { getNonPhysicalActions } from './input-actions'
import type { InputScheme } from './types'

export const MOTION_MARKER = {
  hold: INPUT_CHANGE_KIND.hold,
  compactHold: 'compact-hold',
  release: INPUT_CHANGE_KIND.release,
} as const

export type MotionMarker = typeof MOTION_MARKER[keyof typeof MOTION_MARKER]
export type MotionToken = InputRef & { marker?: MotionMarker }
export type MotionGroup = { tokens: MotionToken[] }
export const MOTION_GROUP_MODE = {
  compact: 'compact',
  graph: 'graph',
} as const

export type MotionGroupMode = typeof MOTION_GROUP_MODE[keyof typeof MOTION_GROUP_MODE]

function getStepSignature(step: EddieinputInputStep) {
  const refs = (items: InputRef[]) => items.map((ref) => getRefKey(ref)).join(',')
  return [step.token, refs(step.holds), refs(step.releases), refs(step.taps)].join('|')
}

function getRefsByKind(refs: InputRef[], kind: InputRef['kind']) {
  return refs.filter((ref) => ref.kind === kind)
}

export function getMotionGroups(steps: EddieinputStep[], scheme: InputScheme, mode: MotionGroupMode): MotionGroup[] {
  const neutralDirection = scheme.directionNotation.neutral
  const nonPhysicalActions = getNonPhysicalActions(scheme)
  const pairedMarkers = mode === MOTION_GROUP_MODE.compact
    ? new Set(getHoldPairs(steps).flatMap((pair) => [getRefMarkerKey(pair.hold, pair.ref), getRefMarkerKey(pair.release, pair.ref)]))
    : new Set<string>()
  const groups: MotionGroup[] = []
  const heldRefs = new Set<string>()
  let tokens: MotionToken[] = []
  let previousSignature: string | undefined

  const flush = () => {
    if (tokens.length === 0) return
    groups.push({ tokens })
    tokens = []
  }

  const addDirection = (ref: InputRef, marker?: MotionMarker) => {
    const previous = tokens.at(-1)
    const isDuplicate = previous?.kind === INPUT_REF_KIND.direction && previous.id === ref.id && marker !== MOTION_MARKER.release
    if (isDuplicate) return
    tokens.push({ ...ref, ...(marker === undefined ? {} : { marker }) })
  }

  const addAction = (ref: InputRef, marker?: MotionMarker) => {
    tokens.push({ ...ref, ...(marker === undefined ? {} : { marker }) })
  }

  const getMarker = (index: number, ref: InputRef): MotionMarker => {
    if (mode === MOTION_GROUP_MODE.graph) return MOTION_MARKER.hold
    return pairedMarkers.has(getRefMarkerKey(index, ref)) ? MOTION_MARKER.hold : MOTION_MARKER.compactHold
  }

  const addRelease = (index: number, ref: InputRef) => {
    if (ref.kind === INPUT_REF_KIND.direction) {
      if (mode === MOTION_GROUP_MODE.compact && !pairedMarkers.has(getRefMarkerKey(index, ref))) return
      addDirection(ref, MOTION_MARKER.release)
      return
    }
    if (nonPhysicalActions.has(ref.id)) return
    addAction(ref, MOTION_MARKER.release)
  }

  const addHold = (index: number, ref: InputRef) => {
    const marker = getMarker(index, ref)
    if (ref.kind === INPUT_REF_KIND.direction) {
      addDirection(ref, marker)
      return
    }
    if (nonPhysicalActions.has(ref.id)) return
    addAction(ref, marker)
  }

  const addTap = (ref: InputRef) => {
    if (ref.kind === INPUT_REF_KIND.direction) {
      addDirection(ref)
      return
    }
    if (nonPhysicalActions.has(ref.id)) return
    addAction(ref)
  }

  steps.forEach((step, index) => {
    if (step.kind === EDDIEINPUT_STEP_KIND.wait) {
      if (heldRefs.size === 0) flush()
      previousSignature = undefined
      return
    }

    const signature = getStepSignature(step)
    if (signature === previousSignature) return
    previousSignature = signature

    for (const ref of step.holds) heldRefs.add(getRefKey(ref))
    for (const ref of step.releases) heldRefs.delete(getRefKey(ref))

    const directionHolds = getRefsByKind(step.holds, INPUT_REF_KIND.direction)
    const directionReleases = getRefsByKind(step.releases, INPUT_REF_KIND.direction)
    const directionTaps = getRefsByKind(step.taps, INPUT_REF_KIND.direction)
    const actionHolds = getRefsByKind(step.holds, INPUT_REF_KIND.action)
    const actionReleases = getRefsByKind(step.releases, INPUT_REF_KIND.action)
    const actionTaps = getRefsByKind(step.taps, INPUT_REF_KIND.action)

    // Graph displays neutral in place of its expanded release macro.
    const showsNeutral = step.neutral && mode === MOTION_GROUP_MODE.graph
    if (showsNeutral) addDirection({ kind: INPUT_REF_KIND.direction, id: neutralDirection })
    for (const ref of directionHolds) addHold(index, ref)
    if (!showsNeutral) for (const ref of directionReleases) addRelease(index, ref)
    for (const ref of directionTaps) addTap(ref)

    for (const ref of actionHolds) addHold(index, ref)
    for (const ref of actionReleases) addRelease(index, ref)
    for (const ref of actionTaps) addTap(ref)

    const closesGroup = [...actionHolds, ...actionReleases, ...actionTaps].some((ref) => !nonPhysicalActions.has(ref.id))
    if (closesGroup) flush()
  })

  flush()
  return groups
}
