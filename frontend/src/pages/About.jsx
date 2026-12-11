const OBJECTIVES = [
  'Convert medium-resolution satellite images into higher-resolution images using deep learning.',
  'Implement and compare two CNN super-resolution architectures (SRCNN and EDSR) in PyTorch.',
  'Provide a complete web system for uploading, processing, comparing and downloading results.',
  'Evaluate reconstruction quality objectively with PSNR and SSIM against bicubic interpolation.',
  'Store users and processing history in a database for later review.',
]

const APPS = [
  { icon: 'bi-buildings', title: 'Urban mapping', text: 'Delineate buildings and road networks that are only a few pixels wide.' },
  { icon: 'bi-tree', title: 'Agriculture & land cover', text: 'Sharper field boundaries and land-use classes for crop monitoring.' },
  { icon: 'bi-water', title: 'Water & coastlines', text: 'More precise shoreline, river and reservoir extraction.' },
  { icon: 'bi-exclamation-diamond', title: 'Disaster response', text: 'Better detail from frequently revisited, freely available sensors.' },
]

const ADVANTAGES = [
  'Uses existing, low-cost medium-resolution imagery instead of expensive very-high-resolution acquisitions.',
  'Learned models recover sharper edges and textures than bicubic interpolation.',
  'Runs on an ordinary CPU; automatically uses an NVIDIA GPU when available.',
  'Fully open-source stack; the models can be retrained on any regional dataset.',
]

function ArchBox({ icon, title, items, tone }) {
  return (
    <div className={`arch-box ${tone || ''}`}>
      <div className="arch-title"><i className={`bi ${icon}`} />{title}</div>
      <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </div>
  )
}

export default function About({ publicView = false }) {
  return (
    <div className={`about ${publicView ? 'about-public' : ''} d-flex flex-column gap-4`}>
      <div className="panel">
        <span className="section-eyebrow">Project description</span>
        <h2 className="h3 fw-bold mt-1">Deep Learning Based Super Resolution Mapping (SRM) from Medium Resolution Satellite Imageries</h2>
        <p className="text-muted mb-0">
          Super-resolution (SR) estimates a high-resolution (HR) image from a low-resolution (LR) observation. Because many HR images
          are consistent with one LR image, the problem is ill-posed; deep convolutional networks solve it by learning, from many LR/HR
          training pairs, what fine-scale structure is most likely. This project applies that idea to satellite imagery and delivers it
          as a complete web application with a React frontend, Flask REST backend, SQLite database and PyTorch models.
        </p>
      </div>

      <div className="row g-4">
        <div className="col-lg-6">
          <div className="panel h-100">
            <div className="panel-head"><h3>Project objectives</h3></div>
            <ul className="check-list">{OBJECTIVES.map((o) => <li key={o}><i className="bi bi-bullseye" />{o}</li>)}</ul>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="panel h-100">
            <div className="panel-head"><h3>Technology stack</h3></div>
            <div className="stack-table">
              <div><span>Frontend</span><strong>React 18, React Router, Axios, Bootstrap 5, Vite</strong></div>
              <div><span>Backend</span><strong>Python, Flask, Flask-CORS, REST API</strong></div>
              <div><span>Database</span><strong>SQLite</strong></div>
              <div><span>Deep learning</span><strong>PyTorch — SRCNN, EDSR</strong></div>
              <div><span>Image processing</span><strong>OpenCV, Pillow, NumPy</strong></div>
              <div><span>Security</span><strong>Salted password hashing, bearer tokens</strong></div>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h3>System architecture</h3></div>
        <div className="arch">
          <ArchBox icon="bi-window" title="React frontend" items={['Landing, auth, dashboard', 'Upload + drag & drop', 'Comparison slider & zoom', 'History & results']} />
          <div className="arch-arrow"><span>REST / JSON</span><i className="bi bi-arrow-left-right" /></div>
          <ArchBox icon="bi-hdd-network" title="Flask API" tone="mid" items={['Token authentication', 'Validation & error handling', 'Preprocessing service', 'Background SR worker']} />
          <div className="arch-arrow"><span>PyTorch</span><i className="bi bi-arrow-left-right" /></div>
          <ArchBox icon="bi-cpu" title="Deep learning" tone="dark" items={['SRCNN / EDSR models', 'Tiled inference (CPU/GPU)', 'PSNR / SSIM metrics', 'Train & evaluate scripts']} />
        </div>
        <div className="arch-db"><i className="bi bi-database me-2" />SQLite: <code>users</code>, <code>sessions</code>, <code>image_history</code> · Files: <code>uploads/</code>, <code>outputs/</code>, <code>deep_learning/weights/</code></div>
      </div>

      <div className="panel">
        <div className="panel-head"><h3>Deep learning methodology</h3></div>
        <div className="row g-4">
          <div className="col-lg-6">
            <h4 className="method-title">SRCNN (Dong et al., 2014)</h4>
            <div className="layer-flow">
              <span>LR</span><i className="bi bi-chevron-right" /><span>Bicubic ×s</span><i className="bi bi-chevron-right" />
              <span className="l">Conv 9×9, 64</span><i className="bi bi-chevron-right" /><span className="l">Conv 1×1, 32</span><i className="bi bi-chevron-right" /><span className="l">Conv 5×5, 3</span><i className="bi bi-chevron-right" /><span>SR</span>
            </div>
            <p className="small text-muted">Patch extraction, non-linear mapping and reconstruction. The input is first bicubic-upsampled; the network adds
              the missing high-frequency detail (global residual learning, as in VDSR, for faster convergence). Trained with MSE loss.</p>
          </div>
          <div className="col-lg-6">
            <h4 className="method-title">EDSR (Lim et al., 2017)</h4>
            <div className="layer-flow">
              <span>LR</span><i className="bi bi-chevron-right" /><span className="l">Conv 3×3</span><i className="bi bi-chevron-right" />
              <span className="l">N × ResBlock</span><i className="bi bi-chevron-right" /><span className="l">PixelShuffle ×s</span><i className="bi bi-chevron-right" /><span className="l">Conv 3×3</span><i className="bi bi-chevron-right" /><span>SR</span>
            </div>
            <p className="small text-muted">Residual blocks without batch normalisation, a long skip connection and sub-pixel convolution upsampling.
              Works directly on the small LR image, so it is efficient and learns its own upsampling. Trained with L1 loss.</p>
          </div>
        </div>
        <div className="row g-3 mt-1">
          {[
            ['1', 'Dataset', 'HR satellite tiles (UC Merced, WHU-RS19, DOTA)'],
            ['2', 'Degradation', 'HR → bicubic ↓s → LR training pairs'],
            ['3', 'Training', 'Random patches, flips & rotations, Adam'],
            ['4', 'Evaluation', 'PSNR / SSIM vs bicubic on test split'],
            ['5', 'Inference', 'Tiled, overlap-blended, CPU or GPU'],
          ].map(([n, t, d]) => (
            <div className="col" key={n} style={{ minWidth: 170 }}>
              <div className="pipeline-step"><span>{n}</span><strong>{t}</strong><small>{d}</small></div>
            </div>
          ))}
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-7">
          <div className="panel h-100">
            <div className="panel-head"><h3>Applications</h3></div>
            <div className="row g-3">
              {APPS.map((a) => (
                <div className="col-sm-6" key={a.title}>
                  <div className="app-card"><i className={`bi ${a.icon}`} /><strong>{a.title}</strong><span>{a.text}</span></div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="panel h-100">
            <div className="panel-head"><h3>Advantages</h3></div>
            <ul className="check-list">{ADVANTAGES.map((a) => <li key={a}><i className="bi bi-check2-circle" />{a}</li>)}</ul>
            <div className="hint-box mt-3"><i className="bi bi-info-circle me-2" />Super-resolution adds <em>plausible</em> detail learned from training data; it does not measure new information. Validate outputs before using them for critical decisions.</div>
          </div>
        </div>
      </div>
    </div>
  )
}
