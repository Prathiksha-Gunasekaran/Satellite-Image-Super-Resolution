import { Link } from 'react-router-dom'
import Brand from '../components/Brand.jsx'

export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="auth-page">
      <div className="auth-side">
        <Brand />
        <div className="auth-side-copy">
          <h2>Turn medium-resolution scenes into sharper maps.</h2>
          <p>EDSR and SRCNN super-resolution models, comparison tools and PSNR/SSIM evaluation — in one dashboard.</p>
          <ul>
            <li><i className="bi bi-check2-circle" />2× and 4× deep learning upscaling</li>
            <li><i className="bi bi-check2-circle" />PNG, JPEG and multi-band TIFF support</li>
            <li><i className="bi bi-check2-circle" />Processing history stored per user</li>
          </ul>
        </div>
        <Link to="/" className="auth-back"><i className="bi bi-arrow-left me-2" />Back to home</Link>
      </div>
      <div className="auth-main">
        <div className="auth-card fade-up">
          <div className="d-lg-none mb-4"><Brand light={false} /></div>
          <h1>{title}</h1>
          <p className="text-muted mb-4">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  )
}
