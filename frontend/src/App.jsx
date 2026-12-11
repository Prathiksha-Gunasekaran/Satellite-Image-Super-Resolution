import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import PublicLayout from './components/PublicLayout.jsx'
import { useAuth } from './services/AuthContext.jsx'
import About from './pages/About.jsx'
import Dashboard from './pages/Dashboard.jsx'
import History from './pages/History.jsx'
import Landing from './pages/Landing.jsx'
import Login from './pages/Login.jsx'
import NotFound from './pages/NotFound.jsx'
import Register from './pages/Register.jsx'
import ResultDetail from './pages/ResultDetail.jsx'
import Results from './pages/Results.jsx'
import Upload from './pages/Upload.jsx'

function GuestOnly({ children }) {
  const { user } = useAuth()
  return user ? <Navigate to="/dashboard" replace /> : children
}

function AboutRoute() {
  const { user } = useAuth()
  return user
    ? <AppLayout><About /></AppLayout>
    : <PublicLayout><About publicView /></PublicLayout>
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
      <Route path="/about" element={<AboutRoute />} />

      <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/upload" element={<Upload />} />
        <Route path="/results" element={<Results />} />
        <Route path="/results/:id" element={<ResultDetail />} />
        <Route path="/history" element={<History />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
