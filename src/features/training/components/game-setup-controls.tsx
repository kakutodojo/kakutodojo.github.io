import { PLAYER_SIDES } from '../constants'
import type { Character, PlayerSide } from '../types'

type GameSetupControlsProps = {
  characters: Character[]
  selectedCharacter: Character
  side: PlayerSide
  onCharacterChange: (characterId: string) => void
  onSideChange: (side: PlayerSide) => void
}

export function GameSetupControls({ characters, selectedCharacter, side, onCharacterChange, onSideChange }: GameSetupControlsProps) {
  return (
    <>
      <label>
        Character
        <select value={selectedCharacter.id} disabled onChange={(event) => onCharacterChange(event.target.value)}>
          {characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
        </select>
      </label>
      <fieldset>
        <legend>Starting side</legend>
        <div className="side-options">
          {PLAYER_SIDES.map((option) => <button className={side === option ? 'side-option selected' : 'side-option'} key={option} type="button" onClick={() => onSideChange(option)}>{option}</button>)}
        </div>
      </fieldset>
    </>
  )
}
