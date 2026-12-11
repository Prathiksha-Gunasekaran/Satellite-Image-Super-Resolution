import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../services/AuthContext.jsx'
import Brand from './Brand.jsx'

const NAV = [
  { to: '/dashboard', icon: 'bi-grid-1x2', label: 'Dashboard' },
  { to: '/upload', icon: 'bi-cloud-arrow-up', label: 'Upload & Enhance' },
  { to: '/results', icon: 'bi-images', label: 'Results' },
  { to: '/history', icon: 'bi-clock-history', label: 'History' },
  { to: '/about', icon: 'bi-info-circle', label: 'About' },
]

const TITLES = {
  '/dashboard': 'Dashboard',
  '/upload': 'Upload & Enhance',
  '/results': 'Results',
  '/history': 'Processing History',
  '/about': 'About the Project',
}

export default function AppLayout({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)

  useEffect(() => { setOpen(false) }, [pathname])

  const title = TITLES[pathname] || (pathname.startsWith('/results/') ? 'Result Details' : '')

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className={`app-shell ${open ? 'sidebar-open' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-top">
          <Brand to="/dashboard" />
        </div>
        <nav className="sidebar-nav">
          <div className="nav-section">Workspace</div>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <i className={`bi ${n.icon}`} />
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="user-chip">
            <div className="avatar">{(user?.username || '?')[0].toUpperCase()}</div>
            <div className="min-w-0">
              <div className="user-name text-truncate">{user?.username}</div>
              <div className="user-email text-truncate">{user?.email}</div>
            </div>
          </div>
          <button className="btn btn-logout w-100" onClick={handleLogout}>
            <i className="bi bi-box-arrow-left me-2" />Log out
          </button>
        </div>
      </aside>
      <div className="sidebar-backdrop" onClick={() => setOpen(false)} />

      <div className="main">
        <header className="topbar">
          <button className="btn btn-icon d-lg-none" onClick={() => setOpen(true)} aria-label="Open menu">
            <i className="bi bi-list" />
          </button>
          <h1 className="topbar-title">{title}</h1>
          <div className="ms-auto d-flex align-items-center gap-2">
            <NavLink to="/upload" className="btn btn-primary btn-sm d-none d-sm-inline-flex align-items-center">
              <i className="bi bi-plus-lg me-1" />New enhancement
            </NavLink>
          </div>
        </header>
        <main className="content fade-in" key={pathname}>
          {children || <Outlet />}
        </main>
      </div>
    </div>
  )
}
