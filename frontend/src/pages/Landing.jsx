import { Link } from 'react-router-dom'
import { PublicFooter, PublicNav } from '../components/PublicLayout.jsx'
import { useAuth } from '../services/AuthContext.jsx'

const FEATURES = [
  { icon: 'bi-cpu', title: 'Real deep learning', text: 'EDSR and SRCNN networks implemented in PyTorch reconstruct detail — not plain image resizing.' },
  { icon: 'bi-aspect-ratio', title: '2× and 4× upscaling', text: 'Choose the scale factor and model. Large scenes are processed in tiles so they fit in CPU memory.' },
  { icon: 'bi-layers', title: 'Satellite-aware input', text: 'PNG, JPEG and 8/16-bit multi-band TIFF are converted and normalised for the network automatically.' },
  { icon: 'bi-layout-split', title: 'Before / after slider', text: 'Compare against the input or a bicubic baseline with a draggable slider, side-by-side panels and zoom.' },
  { icon: 'bi-graph-up', title: 'PSNR & SSIM', text: 'Benchmark mode degrades your image, reconstructs it and scores the result against the true original.' },
  { icon: 'bi-clock-history', title: 'History & downloads', text: 'Every run is stored in SQLite. Revisit, re-download or delete results at any time.' },
]

const STEPS = [
  { n: '01', title: 'Upload', text: 'Drag in a medium-resolution satellite image (PNG, JPG or TIFF, up to 25 MB).' },
  { n: '02', title: 'Preprocess', text: 'Bit depth and bands are converted to 8-bit RGB and pixel values normalised to [0, 1].' },
  { n: '03', title: 'Super-resolve', text: 'The trained CNN predicts high-frequency detail and outputs a 2× or 4× larger image.' },
  { n: '04', title: 'Compare & download', text: 'Inspect the result with the comparison slider, check metrics and download the PNG.' },
]

const STACK = [
  { icon: 'bi-filetype-jsx', name: 'React + Vite', role: 'Frontend' },
  { icon: 'bi-bootstrap', name: 'Bootstrap 5', role: 'UI toolkit' },
  { icon: 'bi-hdd-network', name: 'Flask REST API', role: 'Backend' },
  { icon: 'bi-database', name: 'SQLite', role: 'Database' },
  { icon: 'bi-fire', name: 'PyTorch', role: 'Deep learning' },
  { icon: 'bi-image', name: 'OpenCV · Pillow · NumPy', role: 'Image processing' },
]

function HeroVisual() {
  // Illustrative graphic (not real data): a coarse pixel grid resolving into a fine one.
  const coarse = []
  const fine = []
  const palette = ['#1f4ed8', '#2b5ce6', '#173a9e', '#3b6cff', '#0f2a6b', '#5b86ff']
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) coarse.push({ x, y, c: palette[(x * 7 + y * 3) % palette.length] })
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) fine.push({ x, y, c: palette[(x * 5 + y * 11 + ((x * y) % 4)) % palette.length] })
  return (
    <div className="hero-visual" aria-hidden="true">
      <svg viewBox="0 0 420 300" className="w-100">
        <defs>
          <linearGradient id="beam" x1="0" x2="1"><stop offset="0" stopColor="#3b6cff" stopOpacity="0.1" /><stop offset="1" stopColor="#3b6cff" stopOpacity="0.6" /></linearGradient>
        </defs>
        <g transform="translate(20 70)">
          {coarse.map((p) => <rect key={`${p.x}-${p.y}`} x={p.x * 26} y={p.y * 26} width="25" height="25" fill={p.c} rx="2" />)}
          <text x="78" y="180" fill="#9fb3e8" fontSize="12" textAnchor="middle" fontFamily="JetBrains Mono">LR input</text>
        </g>
        <path d="M185 145 L230 145" stroke="url(#beam)" strokeWidth="18" />
        <circle cx="207" cy="145" r="22" fill="#0b1a3a" stroke="#3b6cff" strokeWidth="2" />
        <text x="207" y="150" fill="#fff" fontSize="13" textAnchor="middle" fontFamily="JetBrains Mono" fontWeight="600">CNN</text>
        <g transform="translate(245 70)">
          {fine.map((p) => <rect key={`${p.x}-${p.y}`} x={p.x * 13} y={p.y * 13} width="12.4" height="12.4" fill={p.c} rx="1" />)}
          <text x="78" y="180" fill="#9fb3e8" fontSize="12" textAnchor="middle" fontFamily="JetBrains Mono">SR output ×2</text>
        </g>
      </svg>
    </div>
  )
}

export default function Landing() {
  const { user } = useAuth()
  return (
    <div className="public-page">
      <section className="public-hero-bg">
        <PublicNav />
        <div className="container hero">
          <div className="row align-items-center g-5">
            <div className="col-lg-6 fade-up">
              <span className="hero-eyebrow"><i className="bi bi-globe-americas me-2" />Remote sensing · Deep learning</span>
              <h1>Deep Learning Based Super Resolution Mapping from Medium Resolution Satellite Imageries</h1>
              <p className="lead">
                Upload a satellite image and enhance it 2× or 4× with convolutional neural networks (EDSR / SRCNN).
                Compare results side by side, measure quality with PSNR and SSIM, and keep a full processing history.
              </p>
              <div className="d-flex flex-wrap gap-3 mt-4">
                {user ? (
                  <Link to="/dashboard" className="btn btn-primary btn-lg px-4">Go to dashboard <i className="bi bi-arrow-right ms-1" /></Link>
                ) : (
                  <>
                    <Link to="/register" className="btn btn-primary btn-lg px-4">Get started <i className="bi bi-arrow-right ms-1" /></Link>
                    <Link to="/login" className="btn btn-outline-light btn-lg px-4">Log in</Link>
                  </>
                )}
              </div>
            </div>
            <div className="col-lg-6 fade-up delay-1"><HeroVisual /></div>
          </div>
        </div>
      </section>

      <section className="section" id="about">
        <div className="container">
          <div className="row g-5 align-items-center">
            <div className="col-lg-5">
              <span className="section-eyebrow">About the project</span>
              <h2 className="section-title">Sharper maps from the imagery you already have</h2>
            </div>
            <div className="col-lg-7">
              <p className="section-text">
                Medium-resolution satellites such as Sentinel-2 or Landsat image the whole planet frequently and freely,
                but at 10–30 m per pixel many features — roads, buildings, field boundaries — are only a few pixels wide.
                Super Resolution Mapping (SRM) uses deep learning to estimate a higher-resolution version of a scene,
                learning from pairs of low- and high-resolution images what fine detail typically looks like.
              </p>
              <p className="section-text mb-0">
                This application wraps that research workflow in a complete web system: a React dashboard, a Flask REST API,
                an SQLite database and a PyTorch inference engine, with scripts to train and evaluate the models on satellite datasets
                such as UC Merced Land Use, WHU-RS19 and DOTA.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section section-alt" id="features">
        <div className="container">
          <div className="text-center mb-5">
            <span className="section-eyebrow">Main features</span>
            <h2 className="section-title">Everything needed for an SR workflow</h2>
          </div>
          <div className="row g-4">
            {FEATURES.map((f, i) => (
              <div className="col-md-6 col-lg-4" key={f.title}>
                <div className="feature-card fade-up" style={{ animationDelay: `${i * 60}ms` }}>
                  <div className="feature-icon"><i className={`bi ${f.icon}`} /></div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="how">
        <div className="container">
          <div className="text-center mb-5">
            <span className="section-eyebrow">How the system works</span>
            <h2 className="section-title">From upload to enhanced map in four steps</h2>
          </div>
          <div className="row g-4">
            {STEPS.map((s) => (
              <div className="col-md-6 col-lg-3" key={s.n}>
                <div className="step-card">
                  <div className="step-num">{s.n}</div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-dark">
        <div className="container">
          <div className="text-center mb-5">
            <span className="section-eyebrow light">Technology stack</span>
            <h2 className="section-title text-white">Built with open, widely used tools</h2>
          </div>
          <div className="row g-3 justify-content-center">
            {STACK.map((t) => (
              <div className="col-6 col-md-4 col-lg-2" key={t.name}>
                <div className="tech-card">
                  <i className={`bi ${t.icon}`} />
                  <strong>{t.name}</strong>
                  <span>{t.role}</span>
                </div>
              </div>
            ))}
          </div>
          {!user && (
            <div className="text-center mt-5">
              <Link to="/register" className="btn btn-primary btn-lg px-4 me-2">Create an account</Link>
              <Link to="/login" className="btn btn-outline-light btn-lg px-4">Log in</Link>
            </div>
          )}
        </div>
      </section>
      <PublicFooter />
    </div>
  )
}
