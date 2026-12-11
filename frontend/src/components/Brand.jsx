import { Link } from 'react-router-dom'

export function BrandMark({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#13264f" />
      <g fill="none" stroke="#4f7dff" strokeWidth="3">
        <rect x="14" y="14" width="16" height="16" rx="2" />
        <rect x="34" y="34" width="16" height="16" rx="2" fill="#3b6cff" />
      </g>
      <path d="M30 22h6a6 6 0 0 1 6 6v6" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M38 30l4 4 4-4" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function Brand({ to = '/', light = true }) {
  return (
    <Link to={to} className={`brand ${light ? 'brand-light' : ''}`}>
      <BrandMark />
      <span>
        <strong>OrbitSR</strong>
        <small>Satellite Super Resolution</small>
      </span>
    </Link>
  )
}
