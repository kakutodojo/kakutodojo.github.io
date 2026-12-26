import { Trans, useLingui } from '@lingui/react'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { getDrillLinkSearch, type DrillOptions } from '../drill-options'
import { useInputTrainer } from './input-trainer-context'

const COPY_CONFIRMATION_MS = 2000

export function DrillShareButton({ exerciseId, options }: { exerciseId: string; options: DrillOptions }) {
  const { game, scheme } = useInputTrainer()
  const { i18n } = useLingui()
  const router = useRouter()
  const { publicHref } = router.buildLocation({
    to: '/input/$gameId/$exerciseId',
    params: { gameId: game.id, exerciseId },
    search: getDrillLinkSearch(options, scheme.id),
  })
  const [copied, setCopied] = useState<{ link: string }>()
  const [showLink, setShowLink] = useState(false)
  const isCopied = copied?.link === publicHref
  const copyHelp = showLink ? i18n.t('inputTrainer.share.selectLink') : ''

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
    <button type="button" className="side-option" onClick={() => void copyLink()}><Trans id="inputTrainer.share.copyLink" /></button>
    <span className="copy-confirmation" role="status">{isCopied ? i18n.t('inputTrainer.share.copied') : copyHelp}</span>
    {showLink && <input type="text" aria-label={i18n.t('inputTrainer.share.link')} value={absoluteUrl()} onFocus={(event) => event.currentTarget.select()} readOnly />}
  </>
}
