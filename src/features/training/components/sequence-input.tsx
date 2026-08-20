import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SPECIAL_INPUT_ACTIONS } from '../constants'
import { ActionInputBuilder } from './action-input-builder'
import { AutoResizeTextarea } from './auto-resize-textarea'
import { CollapsibleInputHistory } from './collapsible-input-history'
import { useTrainingInput } from './training-input-context'
import { getActionNotationLabels } from '../game-bindings'

const INPUT_HISTORY_UPDATE_DELAY_MS = 1000

export function SequenceInput({ source, onSourceChange }: {
  source: string
  onSourceChange: (source: string) => void
}) {
  const { gameId, scheme, macros, side, inputHistoryOrder, defaultPressLength } = useTrainingInput()
  const [draftSource, setDraftSource] = useState(source)
  const [historySource, setHistorySource] = useState(source)
  const [isEditing, setIsEditing] = useState(false)
  const [isInputBuilderOpen, setIsInputBuilderOpen] = useState(false)
  const onSourceChangeRef = useRef(onSourceChange)

  useEffect(() => { onSourceChangeRef.current = onSourceChange }, [onSourceChange])

  useEffect(() => {
    if (!isEditing) {
      setDraftSource(source)
      setHistorySource(source)
    }
  }, [isEditing, source])

  useEffect(() => {
    if (!isInputBuilderOpen || !window.matchMedia('(max-width: 43rem)').matches) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [isInputBuilderOpen])

  useEffect(() => {
    if (!isEditing || draftSource === historySource) return

    const timeout = window.setTimeout(() => {
      setHistorySource(draftSource)
      onSourceChangeRef.current(draftSource)
    }, INPUT_HISTORY_UPDATE_DELAY_MS)
    return () => window.clearTimeout(timeout)
  }, [draftSource, historySource, isEditing])

  const commitDraft = () => {
    if (draftSource !== source) onSourceChangeRef.current(draftSource)
    setHistorySource(draftSource)
    setIsEditing(false)
  }

  const appendInput = useCallback((input: string) => {
    const lastLine = draftSource.split('\n').at(-1) ?? ''
    const separator = draftSource && lastLine.trim() ? ' ' : ''
    const nextSource = `${draftSource}${separator}${input}`
    setDraftSource(nextSource)
    onSourceChangeRef.current(nextSource)
  }, [draftSource])

  const addInput = useCallback((input: string) => {
    appendInput(input)
    setIsInputBuilderOpen(false)
  }, [appendInput])

  const specialActions = useMemo(() => [...SPECIAL_INPUT_ACTIONS, ...(scheme.specialActions ?? [])], [scheme.specialActions])
  const actionLabels = useMemo(() => getActionNotationLabels(scheme), [scheme])

  return (
    <>
      <button className="open-input-builder" type="button" aria-expanded={isInputBuilderOpen} onClick={() => setIsInputBuilderOpen((isOpen) => !isOpen)}>
        {isInputBuilderOpen ? 'Hide input controls' : '+ Add input'}
      </button>
      {isInputBuilderOpen && <div className="input-builder-modal">
        <ActionInputBuilder
          key={scheme.id}
          actions={scheme.actions}
          directionNotation={scheme.directionNotation}
          gameId={gameId}
          styleId={scheme.styleId ?? scheme.id}
          actionLabels={actionLabels}
          specialActions={specialActions}
          defaultPressLength={defaultPressLength}
          onAdd={addInput}
          onClose={() => setIsInputBuilderOpen(false)}
        />
      </div>}
      <CollapsibleInputHistory gameId={gameId} source={historySource} scheme={scheme} macros={macros} side={side} order={inputHistoryOrder} />
      <label>
        Eddieinput sequence
        <AutoResizeTextarea
          value={draftSource}
          onChange={(event) => setDraftSource(event.target.value)}
          onBlur={commitDraft}
          onFocus={() => setIsEditing(true)}
        />
      </label>
    </>
  )
}
