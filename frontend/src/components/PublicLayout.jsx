import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../services/AuthContext.jsx'
import Brand from './Brand.jsx'

export function PublicNav() {
  const { user } = useAuth()
  return (
    <nav className="public-nav">
      <div className="container d-flex align-items-center gap-3">
        <Brand />
        <div className="ms-auto d-flex align-items-center gap-2 gap-md-3">
          <a href="/#features" className="public-link d-none d-md-inline">Features</a>
          <a href="/#how" className="public-link d-none d-md-inline">How it works</a>
          <NavLink to="/about" className="public-link d-none d-md-inline">About</NavLink>
          {user ? (
            <Link to="/dashboard" className="btn btn-primary btn-sm px-3">Open dashboard</Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-outline-light btn-sm px-3">Log in</Link>
              <Link to="/register" className="btn btn-primary btn-sm px-3">Register</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}

export function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="container d-flex flex-column flex-md-row gap-2 justify-content-between">
        <span>OrbitSR — Deep Learning Based Super Resolution Mapping from Medium Resolution Satellite Imageries</span>
        <span>React · Flask · PyTorch · SQLite</span>
      </div>
    </footer>
  )
}

export default function PublicLayout({ children }) {
  return (
    <div className="public-page">
      <div className="public-hero-bg compact"><PublicNav /></div>
      <div className="container py-5">{children}</div>
      <PublicFooter />
    </div>
  )
}
