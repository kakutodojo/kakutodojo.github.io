import { isIntegerAtLeast, isRecord } from '@/engine'
import { DIRECTION_STEP, type DirectionStep } from '../directions'
import { DIRECTION_REGION, type DirectionRegion } from './command'

export type RawRecord = { readonly [key: string]: unknown }
export type RawKinded = RawRecord & { readonly kind: string }

const DIRECTION_STEPS = new Set<string>(Object.values(DIRECTION_STEP))
const DIRECTION_REGIONS = new Set<string>(Object.values(DIRECTION_REGION))

export function isKinded(value: unknown): value is RawKinded {
  return isRecord(value) && typeof value.kind === 'string'
}

export function isDirectionStep(value: unknown): value is DirectionStep {
  return typeof value === 'string' && DIRECTION_STEPS.has(value)
}

export function isDirectionRegion(value: unknown): value is DirectionRegion {
  return typeof value === 'string' && DIRECTION_REGIONS.has(value)
}

export function readOptionalFrames(
  record: RawRecord,
  key: string,
  minimum: number,
  commandId: string,
  label = key,
): number | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (!isIntegerAtLeast(value, minimum)) throw new Error(`Command “${commandId}” has an invalid ${label}.`)
  return value
}

export function readFrames(record: RawRecord, key: string, minimum: number, commandId: string, label: string): number {
  const value = readOptionalFrames(record, key, minimum, commandId, label)
  if (value === undefined) throw new Error(`Command “${commandId}” has an invalid ${label}.`)
  return value
}

export function readBoolean(record: RawRecord, key: string, commandId: string, label: string): boolean {
  const value = record[key]
  if (typeof value !== 'boolean') throw new Error(`Command “${commandId}” has an invalid ${label}.`)
  return value
}

export function assertBoundsOrder(
  min: number | undefined,
  max: number | undefined,
  commandId: string,
  label: string,
) {
  if (min !== undefined && max !== undefined && max < min) {
    throw new Error(`Command “${commandId}” has a ${label} max below its min.`)
  }
}
