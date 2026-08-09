import type { WheelEvent } from 'react'

export function preventNumberInputScroll(event: WheelEvent<HTMLInputElement>) {
  event.currentTarget.blur()
}
