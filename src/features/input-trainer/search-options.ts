import type { InputExercise } from '@/features/training/types'
import { getExerciseInput } from './exercises'

export type SearchOption = { id: string; label: string }

function normalize(text: string): string {
  return text.normalize('NFD').toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, '')
}

export function matchesExercise({ name, input, choices }: Pick<InputExercise, 'name' | 'input' | 'choices'>, query: string): boolean {
  const searched = normalize(query)
  return `${name} ${getExerciseInput({ input, choices })}`.toLowerCase().includes(query.trim().toLowerCase()) || (searched !== '' && normalize(name).includes(searched))
}

export function searchOptions(options: readonly SearchOption[], query: string): SearchOption[] {
  const searched = normalize(query)
  return options.filter(({ label }) => normalize(label).includes(searched))
}
