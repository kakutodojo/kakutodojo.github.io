type TextsByLocale = Readonly<Record<string, object>>

export function translateGame<Value extends object>(game: Value, translation: object | undefined): Value
export function translateCharacter<Value extends object>(character: Value, translation: object | undefined): Value
export function addGameTexts<Value extends object>(game: Value, gameTexts: TextsByLocale): Value
export function addCharacterTexts<Value extends object>(character: Value, gameTexts: TextsByLocale, moveTexts: TextsByLocale): Value
