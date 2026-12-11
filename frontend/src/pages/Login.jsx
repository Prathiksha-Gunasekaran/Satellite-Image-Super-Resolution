import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthShell from './AuthShell.jsx'
import { errorMessage } from '../services/api'
import { useAuth } from '../services/AuthContext.jsx'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ identifier: '', password: '' })
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.identifier.trim() || !form.password) {
      setError('Please enter your email (or username) and password.')
      return
    }
    setBusy(true)
    try {
      await login(form.identifier.trim(), form.password)
      navigate(location.state?.from || '/dashboard', { replace: true })
    } catch (err) {
      setError(errorMessage(err, 'Login failed.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Log in to continue enhancing satellite imagery.">
      <form onSubmit={submit} noValidate>
        {error && <div className="alert alert-danger py-2 small"><i className="bi bi-exclamation-triangle me-2" />{error}</div>}
        <div className="mb-3">
          <label className="form-label" htmlFor="identifier">Email or username</label>
          <div className="input-icon">
            <i className="bi bi-person" />
            <input id="identifier" className="form-control" autoComplete="username" autoFocus
              value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} />
          </div>
        </div>
        <div className="mb-4">
          <label className="form-label" htmlFor="password">Password</label>
          <div className="input-icon">
            <i className="bi bi-lock" />
            <input id="password" type={showPw ? 'text' : 'password'} className="form-control" autoComplete="current-password"
              value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <button type="button" className="pw-toggle" onClick={() => setShowPw(!showPw)} aria-label="Show password">
              <i className={`bi ${showPw ? 'bi-eye-slash' : 'bi-eye'}`} />
            </button>
          </div>
        </div>
        <button className="btn btn-primary w-100 py-2" disabled={busy}>
          {busy && <span className="spinner-border spinner-border-sm me-2" />}Log in
        </button>
        <p className="text-center small mt-4 mb-0 text-muted">
          New here? <Link to="/register">Create an account</Link>
        </p>
      </form>
    </AuthShell>
  )
}
