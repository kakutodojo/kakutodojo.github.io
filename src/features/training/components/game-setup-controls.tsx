import { Trans, useLingui } from '@lingui/react'
import { PLAYER_SIDE_LABELS } from '../option-labels'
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
  const { i18n } = useLingui()
  return (
    <>
      <label>
        <Trans id="common.character" />
        <select value={selectedCharacter.id} disabled onChange={(event) => onCharacterChange(event.target.value)}>
          {characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
        </select>
      </label>
      <fieldset>
        <legend><Trans id="training.setup.startingSide" /></legend>
        <div className="side-options">
          {PLAYER_SIDES.map((option) => <button className={side === option ? 'side-option selected' : 'side-option'} key={option} type="button" onClick={() => onSideChange(option)}>{i18n.t(PLAYER_SIDE_LABELS[option])}</button>)}
        </div>
      </fieldset>
    </>
  )
}
