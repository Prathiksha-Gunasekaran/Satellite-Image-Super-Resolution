import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthShell from './AuthShell.jsx'
import { errorMessage } from '../services/api'
import { useAuth } from '../services/AuthContext.jsx'

const RULES = [
  { test: (p) => p.length >= 8, label: 'At least 8 characters' },
  { test: (p) => /[A-Z]/.test(p), label: 'An uppercase letter' },
  { test: (p) => /[a-z]/.test(p), label: 'A lowercase letter' },
  { test: (p) => /\d/.test(p), label: 'A number' },
]

function validate(f) {
  const e = {}
  if (!/^[A-Za-z0-9_.-]{3,30}$/.test(f.username)) e.username = "3–30 characters: letters, numbers, '_', '.' or '-'."
  if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(f.email)) e.email = 'Please enter a valid email address.'
  if (!RULES.every((r) => r.test(f.password))) e.password = 'Password does not meet all requirements.'
  if (f.confirm_password !== f.password) e.confirm_password = 'Passwords do not match.'
  return e
}

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm_password: '' })
  const [touched, setTouched] = useState({})
  const [serverErrors, setServerErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPw, setShowPw] = useState(false)

  const clientErrors = useMemo(() => validate(form), [form])
  const fieldError = (k) => (touched[k] && clientErrors[k]) || serverErrors[k]
  const strength = RULES.filter((r) => r.test(form.password)).length

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value })
    setServerErrors({ ...serverErrors, [k]: undefined })
  }
  const blur = (k) => () => setTouched({ ...touched, [k]: true })

  const submit = async (e) => {
    e.preventDefault()
    setTouched({ username: true, email: true, password: true, confirm_password: true })
    setError('')
    if (Object.keys(clientErrors).length) return
    setBusy(true)
    try {
      await register({ ...form, username: form.username.trim(), email: form.email.trim() })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setServerErrors(err.response?.data?.fields || {})
      setError(errorMessage(err, 'Registration failed.'))
    } finally {
      setBusy(false)
    }
  }

  const input = (k, label, icon, type = 'text', auto = undefined) => (
    <div className="mb-3">
      <label className="form-label" htmlFor={k}>{label}</label>
      <div className="input-icon">
        <i className={`bi ${icon}`} />
        <input id={k} type={type} className={`form-control ${fieldError(k) ? 'is-invalid' : ''}`} autoComplete={auto}
          value={form[k]} onChange={set(k)} onBlur={blur(k)} />
      </div>
      {fieldError(k) && <div className="field-error">{fieldError(k)}</div>}
    </div>
  )

  return (
    <AuthShell title="Create your account" subtitle="Register to upload and enhance satellite images.">
      <form onSubmit={submit} noValidate>
        {error && <div className="alert alert-danger py-2 small"><i className="bi bi-exclamation-triangle me-2" />{error}</div>}
        {input('username', 'Username', 'bi-person', 'text', 'username')}
        {input('email', 'Email', 'bi-envelope', 'email', 'email')}
        <div className="mb-3">
          <label className="form-label" htmlFor="password">Password</label>
          <div className="input-icon">
            <i className="bi bi-lock" />
            <input id="password" type={showPw ? 'text' : 'password'} autoComplete="new-password"
              className={`form-control ${fieldError('password') ? 'is-invalid' : ''}`}
              value={form.password} onChange={set('password')} onBlur={blur('password')} />
            <button type="button" className="pw-toggle" onClick={() => setShowPw(!showPw)} aria-label="Show password">
              <i className={`bi ${showPw ? 'bi-eye-slash' : 'bi-eye'}`} />
            </button>
          </div>
          <div className="pw-meter mt-2"><span style={{ width: `${(strength / 4) * 100}%` }} className={`s${strength}`} /></div>
          <ul className="pw-rules">
            {RULES.map((r) => (
              <li key={r.label} className={r.test(form.password) ? 'ok' : ''}>
                <i className={`bi ${r.test(form.password) ? 'bi-check-circle-fill' : 'bi-circle'}`} />{r.label}
              </li>
            ))}
          </ul>
        </div>
        {input('confirm_password', 'Confirm password', 'bi-shield-lock', showPw ? 'text' : 'password', 'new-password')}
        <button className="btn btn-primary w-100 py-2 mt-2" disabled={busy}>
          {busy && <span className="spinner-border spinner-border-sm me-2" />}Create account
        </button>
        <p className="text-center small mt-4 mb-0 text-muted">
          Already registered? <Link to="/login">Log in</Link>
        </p>
      </form>
    </AuthShell>
  )
}
