const MAP = {
  uploaded: { cls: 'st-uploaded', icon: 'bi-cloud-check', label: 'Uploaded' },
  preprocessed: { cls: 'st-pre', icon: 'bi-sliders', label: 'Preprocessed' },
  queued: { cls: 'st-queued', icon: 'bi-hourglass-split', label: 'Queued' },
  processing: { cls: 'st-processing', icon: 'bi-cpu', label: 'Processing' },
  completed: { cls: 'st-completed', icon: 'bi-check-circle', label: 'Completed' },
  failed: { cls: 'st-failed', icon: 'bi-exclamation-octagon', label: 'Failed' },
}

export default function StatusBadge({ status }) {
  const s = MAP[status] || { cls: '', icon: 'bi-question-circle', label: status }
  return (
    <span className={`status-badge ${s.cls}`}>
      <i className={`bi ${s.icon}`} />{s.label}
    </span>
  )
}
