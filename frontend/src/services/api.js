import axios from 'axios'

// Empty base URL = same origin; the Vite dev server proxies /api to Flask.
// Set VITE_API_URL (see .env.example) to call the backend directly instead.
export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const TOKEN_KEY = 'orbitsr_token'
const USER_KEY = 'orbitsr_user'

export const storage = {
  getToken: () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } },
  getUser: () => { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null') } catch { return null } },
  save: (token, user) => {
    try { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user)) } catch { /* ignore */ }
  },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY) } catch { /* ignore */ } },
}

const api = axios.create({ baseURL: `${API_BASE}/api`, timeout: 120000 })

api.interceptors.request.use((config) => {
  const token = storage.getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let onUnauthorized = null
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn }

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status
    const url = err.config?.url || ''
    if (status === 401 && !url.includes('/login') && !url.includes('/register') && onUnauthorized) {
      onUnauthorized()
    }
    return Promise.reject(err)
  },
)

/** Human-readable message from an axios error. */
export function errorMessage(err, fallback = 'Something went wrong.') {
  if (err?.response?.data?.error) return err.response.data.error
  if (err?.code === 'ERR_NETWORK') return 'Cannot reach the server. Is the Flask backend running on port 5000?'
  if (err?.code === 'ECONNABORTED') return 'The request timed out.'
  return err?.message || fallback
}

/** URL for <img> tags and download links (token in the query string). */
export function fileUrl(path, extra = '') {
  if (!path) return ''
  const token = storage.getToken()
  const sep = path.includes('?') ? '&' : '?'
  return `${API_BASE}${path}${sep}token=${encodeURIComponent(token || '')}${extra}`
}

export function downloadUrl(id, type = 'enhanced') {
  return fileUrl(`/api/download/${id}?type=${type}`)
}

export const AuthAPI = {
  register: (data) => api.post('/register', data),
  login: (data) => api.post('/login', data),
  logout: () => api.post('/logout'),
  me: () => api.get('/me'),
}

export const ImageAPI = {
  upload: (file, onProgress) => {
    const form = new FormData()
    form.append('image', file)
    return api.post('/upload', form, {
      onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
    })
  },
  preprocess: (imageId) => api.post('/preprocess', { image_id: imageId }),
  superResolve: (imageId, { scale, model, mode }) =>
    api.post('/super-resolution', { image_id: imageId, scale, model, mode }),
  result: (id) => api.get(`/results/${id}`),
  results: () => api.get('/results'),
  history: (params) => api.get('/history', { params }),
  remove: (id) => api.delete(`/history/${id}`),
}

export const DashboardAPI = {
  get: () => api.get('/dashboard'),
  models: () => api.get('/models'),
}

export default api
