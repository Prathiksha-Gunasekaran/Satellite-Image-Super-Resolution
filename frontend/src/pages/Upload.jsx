import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Loader from '../components/Loader.jsx'
import { DashboardAPI, errorMessage, fileUrl, ImageAPI } from '../services/api'
import { dims, formatBytes, formatSeconds } from '../services/format'

const MAX_MB = 25
const EXTS = ['png', 'jpg', 'jpeg', 'tif', 'tiff']
const STEPS = ['Upload', 'Preprocess', 'Super-resolve', 'Results']

function Stepper({ step }) {
  return (
    <div className="stepper">
      {STEPS.map((s, i) => (
        <div key={s} className={`stepper-item ${i < step ? 'done' : ''} ${i === step ? 'current' : ''}`}>
          <div className="stepper-dot">{i < step ? <i className="bi bi-check-lg" /> : i + 1}</div>
          <span>{s}</span>
        </div>
      ))}
    </div>
  )
}

export default function Upload() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const inputRef = useRef(null)

  const [file, setFile] = useState(null)
  const [localPreview, setLocalPreview] = useState(null)
  const [localDims, setLocalDims] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploadPct, setUploadPct] = useState(0)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [record, setRecord] = useState(null)
  const [preInfo, setPreInfo] = useState(null)
  const [models, setModels] = useState([])
  const [settings, setSettings] = useState({ model: 'edsr', scale: 2, mode: 'enhance' })
  const [job, setJob] = useState(null)
  const [elapsed, setElapsed] = useState(0)
  const pollRef = useRef(null)

  // ---- load model availability and (optionally) an existing record ----
  useEffect(() => {
    DashboardAPI.models().then((r) => {
      const list = r.data.models
      setModels(list)
      const first = list.find((m) => m.available)
      if (first) setSettings((s) => (list.find((m) => m.model === s.model && m.scale === s.scale && m.available) ? s : { ...s, model: first.model, scale: first.scale }))
    }).catch(() => {})
  }, [])

  useEffect(() => {
    const id = params.get('id')
    if (!id || record?.id === Number(id)) return
    ImageAPI.result(id).then((r) => {
      setRecord(r.data.record)
      setPreInfo(r.data.record.preprocessing_info || null)
    }).catch((e) => setError(errorMessage(e)))
  }, [params, record?.id])

  useEffect(() => () => { if (localPreview) URL.revokeObjectURL(localPreview) }, [localPreview])
  useEffect(() => () => clearInterval(pollRef.current), [])

  // ---- file selection ----
  const choose = (f) => {
    setError('')
    if (!f) return
    const ext = f.name.split('.').pop().toLowerCase()
    if (!EXTS.includes(ext)) { setError('Unsupported file type. Please choose a PNG, JPG, JPEG or TIFF image.'); return }
    if (f.size > MAX_MB * 1024 * 1024) { setError(`File is ${formatBytes(f.size)}. The maximum size is ${MAX_MB} MB.`); return }
    setFile(f)
    setRecord(null); setPreInfo(null); setJob(null); setUploadPct(0); setLocalDims(null)
    if (params.get('id')) setParams({})
    if (['tif', 'tiff'].includes(ext)) { setLocalPreview(null); return } // browsers can't render TIFF
    const url = URL.createObjectURL(f)
    setLocalPreview(url)
    const img = new Image()
    img.onload = () => setLocalDims({ w: img.naturalWidth, h: img.naturalHeight })
    img.onerror = () => setError('This file does not look like a valid image.')
    img.src = url
  }

  const onDrop = (e) => {
    e.preventDefault(); setDragOver(false)
    choose(e.dataTransfer.files?.[0])
  }

  // ---- actions ----
  const doUpload = async () => {
    setError(''); setBusy('upload'); setUploadPct(0)
    try {
      const r = await ImageAPI.upload(file, setUploadPct)
      setRecord(r.data.record)
      setParams({ id: r.data.record.id }, { replace: true })
    } catch (e) { setError(errorMessage(e, 'Upload failed.')) } finally { setBusy('') }
  }

  const doPreprocess = async () => {
    setError(''); setBusy('preprocess')
    try {
      const r = await ImageAPI.preprocess(record.id)
      setRecord(r.data.record); setPreInfo(r.data.preprocessing)
    } catch (e) { setError(errorMessage(e, 'Preprocessing failed.')) } finally { setBusy('') }
  }

  const poll = useCallback((id) => {
    clearInterval(pollRef.current)
    const started = Date.now()
    pollRef.current = setInterval(async () => {
      setElapsed((Date.now() - started) / 1000)
      try {
        const r = await ImageAPI.result(id)
        const rec = r.data.record
        setJob(rec)
        if (rec.status === 'completed' || rec.status === 'failed') {
          clearInterval(pollRef.current)
          setRecord(rec)
          if (rec.status === 'failed') setError(rec.error_message || 'Processing failed.')
        }
      } catch (e) {
        clearInterval(pollRef.current); setError(errorMessage(e))
      }
    }, 600)
  }, [])

  const doSR = async () => {
    setError(''); setBusy('sr'); setElapsed(0)
    try {
      const r = await ImageAPI.superResolve(record.id, settings)
      setJob(r.data.record)
      poll(record.id)
    } catch (e) { setError(errorMessage(e, 'Could not start processing.')) } finally { setBusy('') }
  }

  const reset = () => {
    clearInterval(pollRef.current)
    setFile(null); setLocalPreview(null); setRecord(null); setPreInfo(null); setJob(null); setError(''); setParams({})
  }

  // ---- derived ----
  const running = job && (job.status === 'queued' || job.status === 'processing')
  const done = job?.status === 'completed'
  const step = done ? 3 : record?.urls?.preprocessed ? 2 : record ? 1 : 0
  const modelOk = (m, s) => models.find((x) => x.model === m && x.scale === s)?.available
  const selectedOk = modelOk(settings.model, settings.scale)
  const srcW = record?.original_width; const srcH = record?.original_height
  const outW = srcW && (settings.mode === 'benchmark' ? Math.floor(srcW / settings.scale) * settings.scale : srcW * settings.scale)
  const outH = srcH && (settings.mode === 'benchmark' ? Math.floor(srcH / settings.scale) * settings.scale : srcH * settings.scale)
  const stage = !job ? '' : job.status === 'queued' ? 'Waiting in queue…'
    : job.progress < 0.06 ? 'Loading model and image…'
      : job.progress < 0.9 ? 'Running neural network on image tiles…'
        : job.status === 'completed' ? 'Done' : 'Saving output and computing metrics…'

  return (
    <div className="d-flex flex-column gap-4">
      <Stepper step={step} />
      {error && (
        <div className="alert alert-danger d-flex align-items-start mb-0 fade-in">
          <i className="bi bi-exclamation-triangle-fill me-2 mt-1" /><div className="flex-grow-1">{error}</div>
          <button className="btn-close ms-2" onClick={() => setError('')} aria-label="Dismiss" />
        </div>
      )}

      <div className="row g-4">
        {/* ------------- left: upload ------------- */}
        <div className="col-xl-6">
          <div className="panel h-100">
            <div className="panel-head">
              <h3><span className="step-chip">1</span>Satellite image upload</h3>
              {(file || record) && <button className="btn btn-sm btn-light" onClick={reset} disabled={running}><i className="bi bi-arrow-counterclockwise me-1" />Start over</button>}
            </div>

            {!record && (
              <div
                className={`dropzone ${dragOver ? 'over' : ''} ${file ? 'has-file' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)} onDrop={onDrop}
                onClick={() => inputRef.current?.click()} role="button" tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
              >
                <input ref={inputRef} type="file" hidden accept=".png,.jpg,.jpeg,.tif,.tiff" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = '' }} />
                {file && localPreview ? (
                  <img src={localPreview} alt="Selected" className="dz-preview" />
                ) : (
                  <>
                    <div className="dz-icon"><i className={`bi ${file ? 'bi-file-earmark-image' : 'bi-cloud-arrow-up'}`} /></div>
                    <div className="dz-title">{file ? file.name : 'Drag & drop a satellite image here'}</div>
                    <div className="dz-sub">{file ? 'TIFF preview is generated after upload' : 'or click to browse · PNG, JPG, JPEG, TIFF · max 25 MB'}</div>
                  </>
                )}
              </div>
            )}

            {record && (
              <div className="preview-frame">
                <img src={fileUrl(record.urls.display_original)} alt="Uploaded" />
              </div>
            )}

            {(file || record) && (
              <div className="meta-grid mt-3">
                <div><span>File name</span><strong className="text-truncate">{record?.original_filename || file?.name}</strong></div>
                <div><span>File size</span><strong>{formatBytes(record?.file_size ?? file?.size)}</strong></div>
                <div><span>Dimensions</span><strong>{record ? dims(srcW, srcH) : localDims ? dims(localDims.w, localDims.h) : 'after upload'}</strong></div>
                <div><span>Format</span><strong>{(record?.original_filename || file?.name || '').split('.').pop().toUpperCase()}</strong></div>
              </div>
            )}

            {file && !record && (
              <div className="mt-3">
                {busy === 'upload' && (
                  <div className="progress progress-thin mb-2"><div className="progress-bar" style={{ width: `${uploadPct}%` }} /></div>
                )}
                <button className="btn btn-primary w-100" onClick={doUpload} disabled={!!busy}>
                  {busy === 'upload' ? <><span className="spinner-border spinner-border-sm me-2" />Uploading {uploadPct}%</> : <><i className="bi bi-upload me-2" />Upload to server</>}
                </button>
              </div>
            )}
            {record && <div className="hint-box mt-3 success"><i className="bi bi-check-circle me-2" />Uploaded and validated by the server.</div>}
          </div>
        </div>

        {/* ------------- right: preprocessing ------------- */}
        <div className="col-xl-6">
          <div className={`panel h-100 ${!record ? 'panel-disabled' : ''}`}>
            <div className="panel-head"><h3><span className="step-chip">2</span>Image preprocessing</h3></div>
            {!record ? (
              <p className="text-muted small mb-0">Upload an image first. Preprocessing converts the image to the format the network expects:
                8-bit, 3-channel RGB with pixel values normalised to [0, 1].</p>
            ) : record.urls.preprocessed ? (
              <>
                <div className="preview-frame"><img src={fileUrl(record.urls.preprocessed)} alt="Preprocessed" /></div>
                {preInfo && (
                  <div className="pre-info mt-3">
                    <div className="meta-grid">
                      <div><span>Source data type</span><strong>{preInfo.source_dtype}</strong></div>
                      <div><span>Source bands</span><strong>{preInfo.source_channels}</strong></div>
                      <div><span>Model input</span><strong>{preInfo.width} × {preInfo.height} × 3</strong></div>
                      <div><span>Value range</span><strong>{preInfo.min} – {preInfo.max}</strong></div>
                      <div><span>Channel mean (R,G,B)</span><strong>{preInfo.channel_mean?.join(', ')}</strong></div>
                      <div><span>Channel std (R,G,B)</span><strong>{preInfo.channel_std?.join(', ')}</strong></div>
                    </div>
                    <ul className="conv-list">
                      {(preInfo.conversion || []).map((c) => <li key={c}><i className="bi bi-arrow-return-right" />{c}</li>)}
                      <li><i className="bi bi-arrow-return-right" />{preInfo.normalization}</li>
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-4">
                <p className="text-muted small">Read the image, convert bit depth and bands to RGB, and normalise pixel values.</p>
                <button className="btn btn-primary" onClick={doPreprocess} disabled={!!busy}>
                  {busy === 'preprocess' ? <><span className="spinner-border spinner-border-sm me-2" />Preprocessing…</> : <><i className="bi bi-sliders me-2" />Run preprocessing</>}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ------------- super resolution ------------- */}
      <div className={`panel ${!record?.urls?.preprocessed ? 'panel-disabled' : ''}`}>
        <div className="panel-head"><h3><span className="step-chip">3</span>Deep learning super resolution</h3></div>
        <div className="row g-4">
          <div className="col-lg-7">
            <label className="form-label fw-semibold">Model</label>
            <div className="choice-grid mb-3">
              {[
                { id: 'edsr', name: 'EDSR', text: 'Enhanced Deep Residual Network — learns its own upsampling (PixelShuffle). Best quality.' },
                { id: 'srcnn', name: 'SRCNN', text: 'Classic 3-layer CNN applied after bicubic upsampling. Very fast, lighter model.' },
              ].map((m) => (
                <button key={m.id} type="button" className={`choice ${settings.model === m.id ? 'active' : ''}`}
                  onClick={() => setSettings({ ...settings, model: m.id })} disabled={running}>
                  <strong>{m.name}</strong><span>{m.text}</span>
                </button>
              ))}
            </div>
            <div className="row g-3">
              <div className="col-sm-6">
                <label className="form-label fw-semibold">Scale factor</label>
                <div className="seg w-100">
                  {[2, 4].map((s) => (
                    <button key={s} className={settings.scale === s ? 'active' : ''} onClick={() => setSettings({ ...settings, scale: s })} disabled={running}>
                      ×{s} {!modelOk(settings.model, s) && models.length > 0 && <i className="bi bi-exclamation-circle text-warning ms-1" title="weights missing" />}
                    </button>
                  ))}
                </div>
              </div>
              <div className="col-sm-6">
                <label className="form-label fw-semibold">Mode</label>
                <div className="seg w-100">
                  <button className={settings.mode === 'enhance' ? 'active' : ''} onClick={() => setSettings({ ...settings, mode: 'enhance' })} disabled={running}>Enhance</button>
                  <button className={settings.mode === 'benchmark' ? 'active' : ''} onClick={() => setSettings({ ...settings, mode: 'benchmark' })} disabled={running}>Benchmark</button>
                </div>
              </div>
            </div>
            <div className="hint-box mt-3">
              <i className="bi bi-info-circle me-2" />
              {settings.mode === 'enhance'
                ? <>Enhance: the image is super-resolved ×{settings.scale}. No ground truth exists, so PSNR/SSIM are not computed.</>
                : <>Benchmark: your image is treated as ground truth, downscaled ×{settings.scale}, then reconstructed — so PSNR and SSIM against the real original can be reported (and compared with bicubic).</>}
            </div>
            {models.length > 0 && !selectedOk && (
              <div className="alert alert-warning small mt-3 mb-0">
                <i className="bi bi-exclamation-triangle me-2" />Weights for {settings.model.toUpperCase()} ×{settings.scale} are not installed
                (<code>deep_learning/weights/{settings.model}_x{settings.scale}.pth</code>). Train it with <code>deep_learning/train.py</code> or pick another option.
              </div>
            )}
          </div>

          <div className="col-lg-5">
            <div className="run-box">
              <div className="run-row"><span>Input size</span><strong>{dims(settings.mode === 'benchmark' && srcW ? Math.floor(srcW / settings.scale) : srcW, settings.mode === 'benchmark' && srcH ? Math.floor(srcH / settings.scale) : srcH)}</strong></div>
              <div className="run-row"><span>Output size</span><strong>{dims(outW, outH)}</strong></div>
              <div className="run-row"><span>Model</span><strong>{settings.model.toUpperCase()} ×{settings.scale}</strong></div>

              {job && (
                <div className="mt-3 fade-in">
                  <div className="d-flex justify-content-between small mb-1">
                    <span className="fw-semibold">{stage}</span>
                    <span className="mono">{Math.round((job.progress || 0) * 100)}%</span>
                  </div>
                  <div className="progress progress-thin">
                    <div className={`progress-bar ${running ? 'progress-bar-striped progress-bar-animated' : ''} ${job.status === 'failed' ? 'bg-danger' : ''}`}
                      style={{ width: `${Math.max(3, (job.progress || 0) * 100)}%` }} />
                  </div>
                  <div className="small text-muted mt-1">
                    {running && <>Elapsed {elapsed.toFixed(1)} s</>}
                    {done && <>Network time {formatSeconds(job.processing_time)} · output {dims(job.output_width, job.output_height)}</>}
                  </div>
                </div>
              )}

              {running && <div className="mt-3"><Loader small label="Super-resolving…" /></div>}

              {done ? (
                <div className="d-grid gap-2 mt-3">
                  <button className="btn btn-primary" onClick={() => navigate(`/results/${record.id}`)}><i className="bi bi-images me-2" />View results & compare</button>
                  <button className="btn btn-light" onClick={() => setJob(null)}><i className="bi bi-arrow-repeat me-2" />Run again with other settings</button>
                </div>
              ) : (
                <button className="btn btn-primary w-100 mt-3 py-2" onClick={doSR}
                  disabled={!record?.urls?.preprocessed || running || !!busy || (models.length > 0 && !selectedOk)}>
                  {busy === 'sr' || running ? <><span className="spinner-border spinner-border-sm me-2" />Processing…</> : <><i className="bi bi-stars me-2" />Start super resolution</>}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {!record && <p className="small text-muted text-center mb-0">Previously uploaded images can be re-processed from <Link to="/history">History</Link>.</p>}
    </div>
  )
}
