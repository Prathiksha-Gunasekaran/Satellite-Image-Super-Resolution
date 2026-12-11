import { useEffect } from 'react'

export default function ConfirmModal({ open, title, message, confirmLabel = 'Confirm', danger, busy, onConfirm, onCancel }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onCancel])

  if (!open) return null
  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-card pop-in" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className={`modal-icon ${danger ? 'danger' : ''}`}>
          <i className={`bi ${danger ? 'bi-trash3' : 'bi-question-circle'}`} />
        </div>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="d-flex gap-2 justify-content-end">
          <button className="btn btn-light" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}{confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
