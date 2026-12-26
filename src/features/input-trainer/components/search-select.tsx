import { useLingui } from '@lingui/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { searchOptions, type SearchOption } from '../search-options'

const ARROW_STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 }

type SearchSelectProps = {
  label: string
  options: readonly SearchOption[]
  selected: string
  onChange: (id: string) => void
}

export function SearchSelect({ label, options, selected, onChange }: SearchSelectProps) {
  const { i18n } = useLingui()
  const id = useId()
  const listId = `${id}-list`
  const [isOpen, setOpen] = useState(false)
  const [query, setQuery] = useState<string>()
  const [activeId, setActiveId] = useState(selected)
  const activeOption = useRef<HTMLLIElement>(null)
  const shown = searchOptions(options, query ?? '')
  const activeIndex = shown.findIndex((option) => option.id === activeId)

  useEffect(() => {
    if (isOpen) activeOption.current?.scrollIntoView({ block: 'nearest' })
  }, [activeId, isOpen])

  const open = () => {
    if (isOpen) return
    setActiveId(selected)
    setOpen(true)
  }

  const close = () => {
    setOpen(false)
    setQuery(undefined)
  }

  const choose = (option: SearchOption | undefined) => {
    if (!option) return
    onChange(option.id)
    close()
  }

  const search = (text: string) => {
    setQuery(text)
    setActiveId(searchOptions(options, text)[0]?.id ?? selected)
    setOpen(true)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step = ARROW_STEPS[event.key]
    if (step !== undefined) {
      event.preventDefault()
      const start = activeIndex < 0 && step < 0 ? 0 : activeIndex
      if (isOpen) setActiveId(shown[(start + step + shown.length) % shown.length]?.id ?? activeId)
      else open()
    } else if (event.key === 'Enter' && isOpen) {
      event.preventDefault()
      choose(shown[activeIndex])
    } else if (event.key === 'Escape') {
      close()
    }
  }

  return <div className="search-select">
    <label htmlFor={id}>{label}</label>
    <div>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={isOpen && shown.length > 0}
        aria-controls={isOpen && shown.length > 0 ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={isOpen && activeIndex >= 0 ? `${id}-${activeId}` : undefined}
        autoComplete="off"
        spellCheck={false}
        value={query ?? options.find((option) => option.id === selected)?.label ?? ''}
        onFocus={(event) => event.target.select()}
        onClick={(event) => {
          // Mousedown clears the focus selection.
          if (!isOpen) event.currentTarget.select()
          open()
        }}
        onChange={(event) => search(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={close}
      />
      {isOpen && shown.length > 0 && <ul id={listId} role="listbox" aria-label={label}>
        {shown.map((option) => <li
          key={option.id}
          id={`${id}-${option.id}`}
          ref={option.id === activeId ? activeOption : undefined}
          role="option"
          aria-selected={option.id === selected}
          data-active={option.id === activeId}
          onMouseDown={(event) => event.preventDefault()}
          onMouseMove={() => setActiveId(option.id)}
          onClick={() => choose(option)}
        >{option.label}</li>)}
      </ul>}
      <p className="search-select-empty" aria-live="polite">{isOpen && shown.length === 0 ? i18n.t('inputTrainer.searchSelect.noMatch') : ''}</p>
    </div>
  </div>
}
