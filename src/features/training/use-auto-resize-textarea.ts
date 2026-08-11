import { useEffect, useRef } from 'react'

export function useAutoResizeTextarea(value: string) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return undefined

    let animationFrame = 0

    const resize = () => {
      textarea.style.height = 'auto'
      const borderHeight = textarea.offsetHeight - textarea.clientHeight
      const height = textarea.scrollHeight + borderHeight
      textarea.style.height = `${height}px`
      const overflowHeight = textarea.scrollHeight - textarea.clientHeight
      if (overflowHeight > 0) textarea.style.height = `${height + overflowHeight}px`
    }

    const scheduleResize = () => {
      window.cancelAnimationFrame(animationFrame)
      animationFrame = window.requestAnimationFrame(resize)
    }

    const startResizing = () => {
      scheduleResize()
      window.addEventListener('resize', scheduleResize)
    }

    if (!('IntersectionObserver' in window)) {
      startResizing()
      return () => {
        window.cancelAnimationFrame(animationFrame)
        window.removeEventListener('resize', scheduleResize)
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      startResizing()
      observer.disconnect()
    }, { rootMargin: '320px 0px' })
    observer.observe(textarea)

    return () => {
      window.cancelAnimationFrame(animationFrame)
      window.removeEventListener('resize', scheduleResize)
      observer.disconnect()
    }
  }, [value])

  return textareaRef
}
