import { Link } from 'react-router-dom'
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { useAuth } from '../lib/auth'

export function Unauthorized() {
  const { user } = useAuth()
  const destination = user?.role === 'admin' ? '/app/admin' : '/app'

  return <main className="auth-page">
    <div className="auth-card">
      <div className="auth-mark"><ShieldAlert size={22} /></div>
      <span className="eyebrow">ACCESS RESTRICTED</span>
      <h1>You cannot access this page.</h1>
      <p>Your account does not have permission to open this area.</p>
      <Link to={destination} className="button button-primary"><ArrowLeft size={15} /> Return to your dashboard</Link>
    </div>
  </main>
}
