import { useLingui } from '@lingui/react'
import { useState } from 'react'
import {
  getInitialRandomPause,
  isFixedPause,
  PAUSE_SECONDS,
  SECONDS_STEP,
  toPauseSearch,
  type DrillSearch,
  type PauseSecondsRange,
} from '../drill-options'
import { NumberField, OptionGroup } from './option-fields'

const PAUSE_MODE = {
  FIXED: 'fixed',
  RANDOM: 'random',
} as const

const PAUSE_LIMITS = { minimum: PAUSE_SECONDS.MIN, maximum: PAUSE_SECONDS.MAX, step: SECONDS_STEP } as const

type PauseMode = typeof PAUSE_MODE[keyof typeof PAUSE_MODE]

type PauseFieldProps = {
  value: PauseSecondsRange
  defaultValue: PauseSecondsRange
  onChange: (search: DrillSearch) => void
}

function isSamePause(first: PauseSecondsRange, second: PauseSecondsRange): boolean {
  return first.min === second.min && first.max === second.max
}

export function PauseField({ value, defaultValue, onChange }: PauseFieldProps) {
  const { i18n } = useLingui()
  const isRange = !isFixedPause(value)
  const [preferredMode, setPreferredMode] = useState<PauseMode>(isRange ? PAUSE_MODE.RANDOM : PAUSE_MODE.FIXED)
  const [lastFixedSeconds, setLastFixedSeconds] = useState(isRange ? defaultValue.min : value.min)
  const [invalidDraft, setInvalidDraft] = useState<{ range: PauseSecondsRange; base: PauseSecondsRange }>()
  const mode = isRange ? PAUSE_MODE.RANDOM : preferredMode
  const invalidRange = invalidDraft && isSamePause(invalidDraft.base, value) ? invalidDraft.range : undefined
  const shown = invalidRange ?? value
  const isDefault = !invalidRange && isSamePause(value, defaultValue)

  const update = (next: PauseSecondsRange) => {
    if (next.min > next.max) {
      setInvalidDraft({ range: next, base: value })
      return
    }
    setInvalidDraft(undefined)
    onChange(isSamePause(next, defaultValue) ? { pause: undefined, pauseMax: undefined } : toPauseSearch(next))
  }

  const selectMode = (nextMode: PauseMode) => {
    if (nextMode === mode) return
    setPreferredMode(nextMode)
    if (nextMode === PAUSE_MODE.FIXED) {
      const fixedSeconds = isRange ? lastFixedSeconds : value.min
      update({ min: fixedSeconds, max: fixedSeconds })
      return
    }
    setLastFixedSeconds(value.min)
    update(getInitialRandomPause(value.min))
  }

  const reset = () => {
    setPreferredMode(PAUSE_MODE.FIXED)
    update(defaultValue)
  }

  const modeLabel = i18n.t('inputTrainer.options.attemptIntervalMode')

  return <div className="drill-pause">
    <div className="drill-numbers">
      <OptionGroup
        label={modeLabel}
        options={[
          { id: PAUSE_MODE.FIXED, label: i18n.t('inputTrainer.options.attemptIntervalFixed') },
          { id: PAUSE_MODE.RANDOM, label: i18n.t('inputTrainer.options.attemptIntervalRandom') },
        ]}
        selected={[mode]}
        onChange={selectMode}
      />
      {mode === PAUSE_MODE.RANDOM && <NumberField
        label={i18n.t('inputTrainer.options.attemptIntervalMin')}
        value={shown.min}
        onChange={(min) => update({ min, max: shown.max })}
        {...PAUSE_LIMITS}
      />}
      {/* Share the field so switching modes on reset preserves focus. */}
      <NumberField
        label={mode === PAUSE_MODE.RANDOM ? i18n.t('inputTrainer.options.attemptIntervalMax') : i18n.t('inputTrainer.options.attemptInterval')}
        value={shown.max}
        onChange={(max) => update({ min: mode === PAUSE_MODE.RANDOM ? shown.min : max, max })}
        onReset={reset}
        isDefault={isDefault}
        resetLabel={modeLabel}
        {...PAUSE_LIMITS}
      />
    </div>
    {invalidRange && <p className="input-error" role="alert">{i18n.t('inputTrainer.options.attemptIntervalRangeError', value)}</p>}
  </div>
}
