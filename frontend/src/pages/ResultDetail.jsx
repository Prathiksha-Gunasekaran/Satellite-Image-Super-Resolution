import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ComparisonViewer from '../components/ComparisonViewer.jsx'
import ConfirmModal from '../components/ConfirmModal.jsx'
import Loader from '../components/Loader.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { downloadUrl, errorMessage, fileUrl, ImageAPI } from '../services/api'
import { dims, formatDate, formatSeconds, megapixels } from '../services/format'

function Metric({ label, model, bicubic, digits, unit = '' }) {
  const gain = model - bicubic
  return (
    <div className="metric-card">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{model.toFixed(digits)}<small>{unit}</small></div>
      <div className="metric-sub">Bicubic {bicubic.toFixed(digits)}{unit}</div>
      <div className={`metric-gain ${gain >= 0 ? 'up' : 'down'}`}>
        <i className={`bi ${gain >= 0 ? 'bi-arrow-up-right' : 'bi-arrow-down-right'}`} />{gain >= 0 ? '+' : ''}{gain.toFixed(digits)}{unit} vs bicubic
      </div>
    </div>
  )
}

export default function ResultDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [rec, setRec] = useState(null)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [rerun, setRerun] = useState(false)
  const timer = useRef(null)

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const r = await ImageAPI.result(id)
        if (!alive) return
        setRec(r.data.record)
        if (['queued', 'processing'].includes(r.data.record.status)) timer.current = setTimeout(load, 700)
      } catch (e) { if (alive) setError(errorMessage(e)) }
    }
    load()
    return () => { alive = false; clearTimeout(timer.current) }
  }, [id, rerun])

  const leftOptions = useMemo(() => {
    if (!rec?.urls) return []
    const u = rec.urls
    if (rec.mode === 'benchmark') {
      return [
        u.lr_input && { key: 'lr', label: `Low-res input (÷${rec.scale_factor})`, url: fileUrl(u.lr_input), pixelated: true },
        u.bicubic && { key: 'bicubic', label: 'Bicubic upscaling', url: fileUrl(u.bicubic) },
        { key: 'gt', label: 'Ground truth (original)', url: fileUrl(u.preprocessed || u.display_original) },
      ].filter(Boolean)
    }
    return [
      { key: 'orig', label: 'Original input', url: fileUrl(u.preprocessed || u.display_original), pixelated: true },
      u.bicubic && { key: 'bicubic', label: `Bicubic ×${rec.scale_factor}`, url: fileUrl(u.bicubic) },
    ].filter(Boolean)
  }, [rec])

  const benchmark = async () => {
    try {
      await ImageAPI.superResolve(rec.id, { scale: rec.scale_factor, model: rec.model_name, mode: 'benchmark' })
      setRerun((x) => !x)
    } catch (e) { setError(errorMessage(e)) }
  }

  const remove = async () => {
    setDeleting(true)
    try { await ImageAPI.remove(rec.id); navigate('/history') } catch (e) { setError(errorMessage(e)); setDeleting(false); setConfirm(false) }
  }

  if (error && !rec) return <div className="alert alert-danger"><i className="bi bi-exclamation-triangle me-2" />{error} <Link to="/results" className="ms-2">Back to results</Link></div>
  if (!rec) return <Loader label="Loading result…" />

  if (rec.status !== 'completed') {
    return (
      <div className="panel text-center py-5">
        <StatusBadge status={rec.status} />
        <h2 className="h4 mt-3">{rec.original_filename}</h2>
        {['queued', 'processing'].includes(rec.status) ? (
          <div className="mx-auto mt-4" style={{ maxWidth: 420 }}>
            <Loader label={rec.status === 'queued' ? 'Waiting in queue…' : 'Super-resolving…'} />
            <div className="progress progress-thin mt-3"><div className="progress-bar progress-bar-striped progress-bar-animated" style={{ width: `${Math.max(3, rec.progress * 100)}%` }} /></div>
            <div className="small text-muted mt-2 mono">{Math.round(rec.progress * 100)}%</div>
          </div>
        ) : rec.status === 'failed' ? (
          <div className="alert alert-danger d-inline-block mt-3 text-start"><i className="bi bi-exclamation-octagon me-2" />{rec.error_message || 'Processing failed.'}</div>
        ) : (
          <p className="text-muted mt-3">This image has not been super-resolved yet.</p>
        )}
        <div className="mt-4 d-flex gap-2 justify-content-center">
          <Link to={`/upload?id=${rec.id}`} className="btn btn-primary"><i className="bi bi-stars me-2" />Process this image</Link>
          <Link to="/history" className="btn btn-light">Back to history</Link>
        </div>
      </div>
    )
  }

  const hasMetrics = rec.psnr != null && rec.bicubic_psnr != null
  return (
    <div className="d-flex flex-column gap-4">
      {error && <div className="alert alert-danger mb-0">{error}</div>}
      <div className="result-head">
        <div className="min-w-0">
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <h2 className="text-truncate mb-0">{rec.original_filename}</h2>
            <StatusBadge status={rec.status} />
            <span className="pill">{rec.mode === 'benchmark' ? 'Benchmark' : 'Enhance'}</span>
          </div>
          <div className="text-muted small mt-1">Processed {formatDate(rec.processed_at)} · {rec.model_name?.toUpperCase()} ×{rec.scale_factor}</div>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <a className="btn btn-primary" href={downloadUrl(rec.id, 'enhanced')}><i className="bi bi-download me-2" />Download enhanced</a>
          <Link className="btn btn-light" to={`/upload?id=${rec.id}`}><i className="bi bi-arrow-repeat me-1" />Re-process</Link>
          <button className="btn btn-light text-danger" onClick={() => setConfirm(true)} aria-label="Delete"><i className="bi bi-trash3" /></button>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-xxl-9 col-xl-8">
          <div className="panel p-3">
            <ComparisonViewer leftOptions={leftOptions} right={{ label: `${rec.model_name?.toUpperCase()} ×${rec.scale_factor} (super-resolved)`, url: fileUrl(rec.urls.enhanced) }}
              width={rec.output_width} height={rec.output_height} />
          </div>
        </div>
        <div className="col-xxl-3 col-xl-4 d-flex flex-column gap-4">
          <div className="panel">
            <div className="panel-head"><h3>Processing details</h3></div>
            <div className="detail-list">
              <div><span>{rec.mode === 'benchmark' ? 'Ground truth resolution' : 'Original resolution'}</span><strong>{dims(rec.original_width, rec.original_height)}</strong></div>
              {rec.mode === 'benchmark' && <div><span>Network input</span><strong>{dims(Math.floor(rec.output_width / rec.scale_factor), Math.floor(rec.output_height / rec.scale_factor))}</strong></div>}
              <div><span>Output resolution</span><strong>{dims(rec.output_width, rec.output_height)}</strong></div>
              <div><span>Output size</span><strong>{megapixels(rec.output_width, rec.output_height)}</strong></div>
              <div><span>Scale factor</span><strong>×{rec.scale_factor}</strong></div>
              <div><span>Model</span><strong>{rec.model_name?.toUpperCase()}</strong></div>
              <div><span>Processing time</span><strong>{formatSeconds(rec.processing_time)}</strong></div>
              <div><span>Uploaded</span><strong>{formatDate(rec.created_at)}</strong></div>
            </div>
          </div>
          <div className="panel">
            <div className="panel-head"><h3>Quality metrics</h3></div>
            {hasMetrics ? (
              <div className="d-flex flex-column gap-3">
                <Metric label="PSNR" model={rec.psnr} bicubic={rec.bicubic_psnr} digits={2} unit=" dB" />
                <Metric label="SSIM" model={rec.ssim} bicubic={rec.bicubic_ssim} digits={4} />
                <p className="small text-muted mb-0">Computed against the original image after ×{rec.scale_factor} bicubic degradation (border of {rec.scale_factor}px excluded).</p>
              </div>
            ) : (
              <>
                <p className="small text-muted">PSNR and SSIM need a true high-resolution reference. In Enhance mode none exists, so no metrics are reported.</p>
                <button className="btn btn-outline-primary btn-sm w-100" onClick={benchmark}><i className="bi bi-speedometer2 me-2" />Run benchmark on this image</button>
              </>
            )}
          </div>
          <div className="panel">
            <div className="panel-head"><h3>Downloads</h3></div>
            <div className="d-grid gap-2">
              <a className="btn btn-light btn-sm text-start" href={downloadUrl(rec.id, 'enhanced')}><i className="bi bi-stars me-2" />Super-resolved PNG</a>
              <a className="btn btn-light btn-sm text-start" href={downloadUrl(rec.id, 'bicubic')}><i className="bi bi-bounding-box me-2" />Bicubic baseline PNG</a>
              <a className="btn btn-light btn-sm text-start" href={downloadUrl(rec.id, 'original')}><i className="bi bi-file-earmark-image me-2" />Original upload</a>
              {rec.urls.lr_input && <a className="btn btn-light btn-sm text-start" href={downloadUrl(rec.id, 'lr_input')}><i className="bi bi-grid-3x3 me-2" />Low-res input PNG</a>}
            </div>
          </div>
        </div>
      </div>
      <ConfirmModal open={confirm} danger busy={deleting} title="Delete this record?" confirmLabel="Delete"
        message="The uploaded image, the enhanced output and the history entry will be permanently removed."
        onConfirm={remove} onCancel={() => setConfirm(false)} />
    </div>
  )
}
