import { Trans } from '@lingui/react'
import { Link } from '@tanstack/react-router'

export function AppSettingsLink() {
  return <Link className="game-settings-link" to="/settings"><span aria-hidden="true">⚙</span><Trans id="common.settings" /></Link>
}
