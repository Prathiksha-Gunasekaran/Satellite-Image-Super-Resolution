import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import BarChart from '../components/BarChart.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Loader from '../components/Loader.jsx'
import StatCard from '../components/StatCard.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { DashboardAPI, errorMessage, fileUrl } from '../services/api'
import { useAuth } from '../services/AuthContext.jsx'
import { dims, formatSeconds, timeAgo } from '../services/format'

function Breakdown({ title, data, icon }) {
  const entries = Object.entries(data || {})
  const total = entries.reduce((a, [, v]) => a + v, 0)
  return (
    <div className="mini-breakdown">
      <div className="mini-title"><i className={`bi ${icon} me-2`} />{title}</div>
      {entries.length === 0 ? <div className="text-muted small">No completed runs yet.</div> : entries.map(([k, v]) => (
        <div key={k} className="mini-row">
          <span className="mini-key">{k}</span>
          <div className="mini-bar"><span style={{ width: `${(v / total) * 100}%` }} /></div>
          <span className="mini-val">{v}</span>
        </div>
      ))}
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [models, setModels] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    Promise.all([DashboardAPI.get(), DashboardAPI.models()])
      .then(([d, m]) => { if (alive) { setData(d.data); setModels(m.data) } })
      .catch((e) => alive && setError(errorMessage(e)))
    return () => { alive = false }
  }, [])

  if (error) return <div className="alert alert-danger"><i className="bi bi-exclamation-triangle me-2" />{error}</div>
  if (!data) return <Loader label="Loading dashboard…" />

  const s = data.stats
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="d-flex flex-column gap-4">
      <div className="welcome-card">
        <div>
          <h2>{greet}, {user?.username}</h2>
          <p>
            {s.total_uploaded === 0
              ? 'Upload your first satellite image to get started.'
              : `You have enhanced ${s.total_enhanced} of ${s.total_uploaded} uploaded image${s.total_uploaded === 1 ? '' : 's'}.`}
            {s.in_progress > 0 && ` ${s.in_progress} job${s.in_progress === 1 ? ' is' : 's are'} running now.`}
          </p>
        </div>
        <Link to="/upload" className="btn btn-light btn-lg"><i className="bi bi-cloud-arrow-up me-2" />Quick upload</Link>
      </div>

      <div className="stat-grid">
        <StatCard icon="bi-cloud-upload" label="Total uploaded images" value={s.total_uploaded} hint={`${(s.total_bytes / 1048576).toFixed(1)} MB uploaded`} />
        <StatCard icon="bi-cpu" label="Total processed images" value={s.total_processed} hint={s.total_failed ? `${s.total_failed} failed` : 'All runs succeeded'} tone="navy" />
        <StatCard icon="bi-stars" label="Total enhanced images" value={s.total_enhanced} hint={`${(s.output_pixels / 1e6).toFixed(1)} MP generated`} tone="green" />
        <StatCard icon="bi-stopwatch" label="Avg. processing time" value={formatSeconds(s.avg_processing_time)}
          hint={s.avg_psnr_gain != null ? `Avg. PSNR gain vs bicubic ${s.avg_psnr_gain >= 0 ? '+' : ''}${s.avg_psnr_gain.toFixed(2)} dB` : 'Network inference only'} tone="amber" />
      </div>

      <div className="row g-4">
        <div className="col-xl-8">
          <div className="panel h-100">
            <div className="panel-head"><h3>Image processing statistics</h3><span className="text-muted small">Last 7 days (UTC)</span></div>
            <BarChart data={s.daily} series={[
              { key: 'uploads', label: 'Uploads', color: '#9db4f5' },
              { key: 'enhanced', label: 'Enhanced', color: '#2f5fe8' },
            ]} />
            <div className="row g-3 mt-1">
              <div className="col-md-6"><Breakdown title="By scale factor" data={s.by_scale} icon="bi-aspect-ratio" /></div>
              <div className="col-md-6"><Breakdown title="By model" data={s.by_model} icon="bi-diagram-3" /></div>
            </div>
          </div>
        </div>
        <div className="col-xl-4">
          <div className="panel h-100">
            <div className="panel-head"><h3>Model status</h3>
              <span className={`pill ${data.models_available ? 'pill-ok' : 'pill-warn'}`}>{data.models_available}/{data.models_total} ready</span>
            </div>
            <div className="small text-muted mb-3">
              Running on <strong className="text-dark">{models?.device?.toUpperCase()}</strong>
              {models?.gpu_name ? ` (${models.gpu_name})` : ''} · PyTorch {models?.torch_version}
            </div>
            <div className="model-list">
              {models?.models.map((m) => (
                <div key={`${m.model}${m.scale}`} className={`model-row ${m.available ? '' : 'missing'}`}>
                  <i className={`bi ${m.available ? 'bi-check-circle-fill' : 'bi-x-circle'}`} />
                  <div className="flex-grow-1">
                    <div className="fw-semibold">{m.model.toUpperCase()} ×{m.scale}</div>
                    <div className="small text-muted text-truncate">
                      {m.available
                        ? `Val PSNR ${m.meta?.val_psnr ?? '—'} dB (bicubic ${m.meta?.val_bicubic_psnr ?? '—'})`
                        : `Missing ${m.weights_file}`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {data.models_available < data.models_total && (
              <div className="hint-box mt-3"><i className="bi bi-info-circle me-2" />Missing weights can be trained with <code>deep_learning/train.py</code> — see README.</div>
            )}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>Recent processing activity</h3>
          <Link to="/history" className="btn btn-sm btn-light">View full history <i className="bi bi-arrow-right ms-1" /></Link>
        </div>
        {data.recent.length === 0 ? (
          <EmptyState icon="bi-satellite" title="No activity yet" text="Your uploads and enhancement runs will appear here."
            action={<Link to="/upload" className="btn btn-primary"><i className="bi bi-cloud-arrow-up me-2" />Upload an image</Link>} />
        ) : (
          <div className="activity-list">
            {data.recent.map((r) => (
              <Link key={r.id} to={r.status === 'completed' || r.status === 'processing' || r.status === 'queued' || r.status === 'failed' ? `/results/${r.id}` : `/upload?id=${r.id}`} className="activity-row">
                <img src={fileUrl(r.urls.enhanced || r.urls.display_original)} alt="" className="thumb" loading="lazy" />
                <div className="min-w-0 flex-grow-1">
                  <div className="fw-semibold text-truncate">{r.original_filename}</div>
                  <div className="small text-muted">
                    {dims(r.original_width, r.original_height)}
                    {r.output_width && <> → {dims(r.output_width, r.output_height)} · {r.model_name?.toUpperCase()} ×{r.scale_factor}</>}
                  </div>
                </div>
                <StatusBadge status={r.status} />
                <span className="small text-muted d-none d-md-inline activity-time">{timeAgo(r.created_at)}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
