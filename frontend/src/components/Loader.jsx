export default function Loader({ label = 'Loading…', small = false }) {
  return (
    <div className={`loader ${small ? 'loader-sm' : ''}`} role="status">
      <div className="orbit"><span className="orbit-sat" /></div>
      {label && <div className="loader-label">{label}</div>}
    </div>
  )
}
