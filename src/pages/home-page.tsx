import { Link } from '@tanstack/react-router'
import { usePageTitle } from '../lib/use-page-title'

export function HomePage() {
  usePageTitle()

  return (
    <main className="dojo">
      <p className="eyebrow">Welcome to the dojo</p>
      <h1>Kakuto Dojo</h1>
      <p className="message">Choose how you would like to train today.</p>
      <nav className="choices" aria-label="Training options">
        <Link to="/training" className="choice">
          <span className="choice-title">Training setup</span>
          <span>Generate your Eddienput training material.</span>
          <span className="choice-action">Start setup →</span>
        </Link>
        <span className="choice choice-disabled" aria-disabled="true">
          <span className="choice-title">Input practice</span>
          <span>Practice and refine your input.</span>
          <span className="choice-action">Coming soon</span>
        </span>
      </nav>
    </main>
  )
}
