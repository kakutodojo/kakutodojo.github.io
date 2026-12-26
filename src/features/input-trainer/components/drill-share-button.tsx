import { useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { getDrillLinkSearch, type DrillOptions } from '../drill-options'
import { useInputTrainer } from './input-trainer-context'

const COPY_CONFIRMATION_MS = 2000

export function DrillShareButton({ exerciseId, options }: { exerciseId: string; options: DrillOptions }) {
  const { game, scheme } = useInputTrainer()
  const router = useRouter()
  const { publicHref } = router.buildLocation({
    to: '/input/$gameId/$exerciseId',
    params: { gameId: game.id, exerciseId },
    search: getDrillLinkSearch(options, scheme.id),
  })
  const [copied, setCopied] = useState<{ link: string }>()
  const [showLink, setShowLink] = useState(false)
  const isCopied = copied?.link === publicHref
  const copyHelp = showLink ? 'Select the link to copy it.' : ''

  useEffect(() => {
    if (!copied) return
    const timeout = window.setTimeout(() => setCopied(undefined), COPY_CONFIRMATION_MS)
    return () => window.clearTimeout(timeout)
  }, [copied])

  const absoluteUrl = () => new URL(publicHref, window.location.origin).href

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(absoluteUrl())
      setCopied({ link: publicHref })
      setShowLink(false)
    } catch {
      setCopied(undefined)
      setShowLink(true)
    }
  }

  return <>
    <button type="button" className="side-option" onClick={() => void copyLink()}>Copy shareable link</button>
    <span className="copy-confirmation" role="status">{isCopied ? 'Copied' : copyHelp}</span>
    {showLink && <input type="text" aria-label="Shareable drill link" value={absoluteUrl()} onFocus={(event) => event.currentTarget.select()} readOnly />}
  </>
}
