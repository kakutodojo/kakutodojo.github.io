import { useLingui } from '@lingui/react'
import { useId, useRef, useState } from 'react'
import { preventNumberInputScroll } from '@/features/training/prevent-number-input-scroll'

const WHOLE_NUMBER_STEP = 1

type OptionGroupProps<TOption extends string> = {
  label: string
  options: readonly { id: TOption; label: string }[]
  selected: readonly TOption[]
  multiple?: boolean
  onChange: (option: TOption) => void
}

export function OptionGroup<TOption extends string>({ label, options, selected, multiple = false, onChange }: OptionGroupProps<TOption>) {
  return <fieldset className="trainer-options" data-multiple={multiple}>
    <legend>{label}</legend>
    <div>
      {options.map((option) => <button
        key={option.id}
        type="button"
        className={selected.includes(option.id) ? 'side-option selected' : 'side-option'}
        aria-pressed={selected.includes(option.id)}
        onClick={() => onChange(option.id)}
      >{multiple && <span className="option-check" aria-hidden="true">{selected.includes(option.id) ? '✓' : null}</span>}{option.label}</button>)}
    </div>
  </fieldset>
}

type NumberFieldProps = {
  label: string
  value: number | undefined
  minimum: number
  maximum: number
  step?: number
  onChange: (value: number) => void
}

export function NumberField({ label, value, minimum, maximum, step = WHOLE_NUMBER_STEP, onChange, onReset, isDefault, resetLabel = label }: NumberFieldProps & (
  | { onReset: () => void; isDefault: boolean; resetLabel?: string }
  | { onReset?: undefined; isDefault?: undefined; resetLabel?: undefined }
)) {
  const { i18n } = useLingui()
  const id = useId()
  const allowsFractions = step < WHOLE_NUMBER_STEP
  const input = useRef<HTMLInputElement>(null)
  // Keep the draft while the parent applies the new value.
  const [draft, setDraft] = useState<{ text: string; values: readonly (number | undefined)[] }>()

  const update = (text: string) => {
    const next = Number(text)
    const isAllowed = allowsFractions || Number.isInteger(next)
    if (text !== '' && isAllowed && next >= minimum && next <= maximum) {
      setDraft({ text, values: [value, next] })
      onChange(next)
      return
    }
    setDraft({ text, values: [value] })
  }

  return <div className="trainer-number">
    <label htmlFor={id}>{label}</label>
    <div>
      <input
        ref={input}
        id={id}
        type="number"
        inputMode={allowsFractions ? 'decimal' : 'numeric'}
        min={minimum}
        max={maximum}
        step={step}
        value={draft?.values.includes(value) ? draft.text : value ?? ''}
        onChange={(event) => update(event.target.value)}
        onBlur={() => setDraft(undefined)}
        onWheel={preventNumberInputScroll}
      />
      {onReset && !isDefault && <button type="button" className="side-option number-reset" aria-label={i18n.t('inputTrainer.options.resetOption', { option: resetLabel })} title={i18n.t('inputTrainer.options.resetOption', { option: resetLabel })} onClick={() => {
        setDraft(undefined)
        onReset()
        // Focus the input before the button unmounts.
        input.current?.focus()
      }}>↺</button>}
    </div>
  </div>
}
