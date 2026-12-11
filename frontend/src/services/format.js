export function formatBytes(bytes) {
  if (bytes == null) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

/** Server timestamps are UTC "YYYY-MM-DD HH:MM:SS". */
export function parseServerDate(s) {
  if (!s) return null
  return new Date(s.replace(' ', 'T') + (s.endsWith('Z') ? '' : 'Z'))
}

export function formatDate(s, withTime = true) {
  const d = parseServerDate(s)
  if (!d || isNaN(d)) return '—'
  return d.toLocaleString(undefined, withTime
    ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' })
}

export function timeAgo(s) {
  const d = parseServerDate(s)
  if (!d) return ''
  const sec = Math.round((Date.now() - d.getTime()) / 1000)
  if (sec < 60) return 'just now'
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`
  if (sec < 86400) return `${Math.floor(sec / 3600)} h ago`
  return `${Math.floor(sec / 86400)} d ago`
}

export function formatSeconds(s) {
  if (s == null) return '—'
  if (s < 1) return `${Math.round(s * 1000)} ms`
  if (s < 60) return `${s.toFixed(2)} s`
  return `${Math.floor(s / 60)} m ${Math.round(s % 60)} s`
}

export const dims = (w, h) => (w && h ? `${w} × ${h}` : '—')

export function megapixels(w, h) {
  if (!w || !h) return '—'
  return `${((w * h) / 1e6).toFixed(2)} MP`
}
