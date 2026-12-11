import { Link } from 'react-router-dom'
import { useAuth } from '../services/AuthContext.jsx'

export default function NotFound() {
  const { user } = useAuth()
  return (
    <div className="vh-100 d-grid place-center text-center p-4">
      <div>
        <div className="display-1 fw-bold text-primary mono">404</div>
        <h1 className="h4">Page not found</h1>
        <p className="text-muted">The page you are looking for does not exist.</p>
        <Link to={user ? '/dashboard' : '/'} className="btn btn-primary">{user ? 'Back to dashboard' : 'Back to home'}</Link>
      </div>
    </div>
  )
}
