import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../services/AuthContext.jsx'
import Loader from './Loader.jsx'

export default function ProtectedRoute({ children }) {
  const { user, checking } = useAuth()
  const location = useLocation()
  if (checking && !user) return <div className="vh-100 d-grid place-center"><Loader label="Checking session…" /></div>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}
