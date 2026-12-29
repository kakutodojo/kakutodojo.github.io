export type ValueStats = { count: number; average: number; min: number; max: number }

export function measureValues(values: readonly number[]): ValueStats {
  return {
    count: values.length,
    average: values.reduce((total, value) => total + value, 0) / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
  }
}
