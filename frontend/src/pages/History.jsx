import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ConfirmModal from '../components/ConfirmModal.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Loader from '../components/Loader.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { downloadUrl, errorMessage, fileUrl, ImageAPI } from '../services/api'
import { dims, formatBytes, formatDate, formatSeconds } from '../services/format'

const FILTERS = [
  { v: '', label: 'All' },
  { v: 'completed', label: 'Completed' },
  { v: 'processing', label: 'Processing' },
  { v: 'preprocessed', label: 'Preprocessed' },
  { v: 'uploaded', label: 'Uploaded' },
  { v: 'failed', label: 'Failed' },
]

export default function History() {
  const [items, setItems] = useState(null)
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [notice, setNotice] = useState('')

  const load = useCallback(() => {
    ImageAPI.history({ status: status || undefined, search: query || undefined })
      .then((r) => { setItems(r.data.history); setError('') })
      .catch((e) => setError(errorMessage(e)))
  }, [status, query])

  useEffect(() => { load() }, [load])

  // refresh while something is running
  useEffect(() => {
    if (!items?.some((i) => ['queued', 'processing'].includes(i.status))) return undefined
    const t = setTimeout(load, 1500)
    return () => clearTimeout(t)
  }, [items, load])

  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  const remove = async () => {
    setDeleting(true)
    try {
      await ImageAPI.remove(toDelete.id)
      setItems((xs) => xs.filter((x) => x.id !== toDelete.id))
      setNotice(`Deleted "${toDelete.original_filename}".`)
      setToDelete(null)
    } catch (e) {
      setError(errorMessage(e)); setToDelete(null)
    } finally { setDeleting(false) }
  }

  return (
    <div className="panel">
      <div className="history-toolbar">
        <div className="filter-chips">
          {FILTERS.map((f) => (
            <button key={f.v} className={`chip ${status === f.v ? 'active' : ''}`} onClick={() => setStatus(f.v)}>{f.label}</button>
          ))}
        </div>
        <div className="input-icon search-box">
          <i className="bi bi-search" />
          <input className="form-control form-control-sm" placeholder="Search by file name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {notice && <div className="alert alert-success py-2 small d-flex"><span className="flex-grow-1"><i className="bi bi-check-circle me-2" />{notice}</span><button className="btn-close btn-sm" onClick={() => setNotice('')} /></div>}
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      {!items ? <Loader label="Loading history…" /> : items.length === 0 ? (
        <EmptyState icon="bi-clock-history" title={status || query ? 'No matching records' : 'No history yet'}
          text={status || query ? 'Try another filter or search term.' : 'Every image you upload is recorded here.'}
          action={!status && !query && <Link to="/upload" className="btn btn-primary">Upload an image</Link>} />
      ) : (
        <div className="table-responsive">
          <table className="table history-table align-middle mb-0">
            <thead>
              <tr>
                <th>Image</th><th>Date</th><th>Status</th><th>Resolution</th><th>Model</th><th>Time</th><th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => {
                const busy = ['queued', 'processing'].includes(r.status)
                return (
                  <tr key={r.id}>
                    <td>
                      <div className="d-flex align-items-center gap-3">
                        <img className="thumb" src={fileUrl(r.urls.enhanced || r.urls.display_original)} alt="" loading="lazy" />
                        <div className="min-w-0">
                          <div className="fw-semibold text-truncate" style={{ maxWidth: 220 }} title={r.original_filename}>{r.original_filename}</div>
                          <div className="small text-muted">{formatBytes(r.file_size)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="small text-nowrap">{formatDate(r.created_at)}</td>
                    <td>
                      <StatusBadge status={r.status} />
                      {busy && <div className="small text-muted mono mt-1">{Math.round(r.progress * 100)}%</div>}
                      {r.status === 'failed' && <div className="small text-danger text-truncate" style={{ maxWidth: 200 }} title={r.error_message}>{r.error_message}</div>}
                    </td>
                    <td className="small text-nowrap">
                      {dims(r.original_width, r.original_height)}
                      {r.status === 'completed' && <><br /><span className="text-primary">→ {dims(r.output_width, r.output_height)}</span></>}
                    </td>
                    <td className="small">{r.status === 'completed' ? `${r.model_name?.toUpperCase()} ×${r.scale_factor}` : '—'}</td>
                    <td className="small mono">{r.status === 'completed' ? formatSeconds(r.processing_time) : '—'}</td>
                    <td className="text-end text-nowrap">
                      {r.status === 'completed' ? (
                        <>
                          <Link to={`/results/${r.id}`} className="btn btn-sm btn-light me-1" title="View result"><i className="bi bi-eye" /></Link>
                          <a href={downloadUrl(r.id)} className="btn btn-sm btn-light me-1" title="Download enhanced image"><i className="bi bi-download" /></a>
                        </>
                      ) : busy ? (
                        <Link to={`/results/${r.id}`} className="btn btn-sm btn-light me-1" title="View progress"><i className="bi bi-activity" /></Link>
                      ) : null}
                      <Link to={`/upload?id=${r.id}`} className={`btn btn-sm btn-light me-1 ${busy ? 'disabled' : ''}`} title="Process / re-process"><i className="bi bi-stars" /></Link>
                      <button className="btn btn-sm btn-light text-danger" title="Delete" disabled={busy} onClick={() => setToDelete(r)}><i className="bi bi-trash3" /></button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmModal open={!!toDelete} danger busy={deleting} title="Delete processing record?" confirmLabel="Delete"
        message={`"${toDelete?.original_filename}" and all of its output images will be permanently removed.`}
        onConfirm={remove} onCancel={() => setToDelete(null)} />
    </div>
  )
}
