export function validateGameData<Value>(value: Value, source?: string): Value
export function validateGameListData<Value>(value: Value, source?: string): Value
export function validateCharacterData<Value>(value: Value, source?: string): Value
export function validateMoveTranslation(translation: unknown, character: { moves?: Record<string, readonly { id: string }[]> }, locale: string, source: string): void
