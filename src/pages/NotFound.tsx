import { Link } from 'react-router'
import { Button } from '../components/ui/primitives'

export default function NotFound() {
  return (
    <div className="blueprint flex min-h-[60vh] flex-col items-center justify-center rounded-3xl border border-line text-center">
      <div className="font-display text-7xl font-semibold tracking-tight text-ink">404</div>
      <p className="mt-3 text-muted">Такой страницы нет — возможно, её ещё не построили.</p>
      <Link to="/" className="mt-6">
        <Button variant="primary">На дашборд</Button>
      </Link>
    </div>
  )
}
