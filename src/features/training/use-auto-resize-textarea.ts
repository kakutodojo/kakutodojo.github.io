import { useLayoutEffect, useRef } from 'react'

export function useAutoResizeTextarea(value: string) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return

    const resize = () => {
      textarea.style.height = 'auto'
      const borderHeight = textarea.offsetHeight - textarea.clientHeight
      const height = textarea.scrollHeight + borderHeight
      textarea.style.height = `${height}px`
      const overflowHeight = textarea.scrollHeight - textarea.clientHeight
      if (overflowHeight > 0) textarea.style.height = `${height + overflowHeight}px`
    }

    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [value])

  return textareaRef
}
