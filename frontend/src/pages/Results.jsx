import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import EmptyState from '../components/EmptyState.jsx'
import Loader from '../components/Loader.jsx'
import { downloadUrl, errorMessage, fileUrl, ImageAPI } from '../services/api'
import { dims, formatDate, formatSeconds } from '../services/format'

export default function Results() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    ImageAPI.results().then((r) => setItems(r.data.results)).catch((e) => setError(errorMessage(e)))
  }, [])

  if (error) return <div className="alert alert-danger">{error}</div>
  if (!items) return <Loader label="Loading results…" />
  if (items.length === 0) {
    return (
      <div className="panel">
        <EmptyState icon="bi-images" title="No results yet" text="Enhanced images will appear here once processing completes."
          action={<Link to="/upload" className="btn btn-primary"><i className="bi bi-cloud-arrow-up me-2" />Enhance an image</Link>} />
      </div>
    )
  }

  return (
    <div className="result-grid">
      {items.map((r, i) => (
        <div key={r.id} className="result-card fade-up" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
          <Link to={`/results/${r.id}`} className="result-thumb">
            <img src={fileUrl(r.urls.enhanced)} alt={r.original_filename} loading="lazy" />
            <span className="result-scale">{r.model_name?.toUpperCase()} ×{r.scale_factor}</span>
            {r.psnr != null && <span className="result-psnr">{r.psnr.toFixed(2)} dB</span>}
          </Link>
          <div className="result-body">
            <div className="fw-semibold text-truncate" title={r.original_filename}>{r.original_filename}</div>
            <div className="small text-muted">{dims(r.original_width, r.original_height)} → {dims(r.output_width, r.output_height)}</div>
            <div className="small text-muted">{formatDate(r.processed_at)} · {formatSeconds(r.processing_time)}</div>
            <div className="d-flex gap-2 mt-3">
              <Link to={`/results/${r.id}`} className="btn btn-sm btn-primary flex-grow-1"><i className="bi bi-layout-split me-1" />Compare</Link>
              <a href={downloadUrl(r.id)} className="btn btn-sm btn-light" aria-label="Download"><i className="bi bi-download" /></a>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
