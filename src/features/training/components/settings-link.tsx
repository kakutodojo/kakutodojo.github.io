import { Trans } from '@lingui/react'
import { Link } from '@tanstack/react-router'

export function SettingsLink({ gameId, label }: { gameId: string; label: string }) {
  return <Link className="game-settings-link" to="/training/$gameId/settings" params={{ gameId }} aria-label={label} title={label}>
    <span aria-hidden="true">⚙</span>
    <span className="game-settings-label"><Trans id="common.settings" /></span>
  </Link>
}
