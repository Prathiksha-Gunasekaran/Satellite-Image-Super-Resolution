import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

const ZOOMS = [1, 1.5, 2, 3, 4, 6, 8]

/**
 * Before/after comparison with:
 *  - draggable slider (clip-path), or side-by-side panels with synced scroll
 *  - zoom 1x..8x (buttons or Ctrl + mouse wheel) and drag-to-pan when zoomed
 *  - choice of the "before" image (original input / bicubic / ground truth)
 */
export default function ComparisonViewer({ leftOptions, right, width, height }) {
  const [mode, setMode] = useState('slider')
  const [leftKey, setLeftKey] = useState(leftOptions[0]?.key)
  const [pos, setPos] = useState(50)
  const [zoomIdx, setZoomIdx] = useState(0)
  const [pixelView, setPixelView] = useState(true)
  const zoom = ZOOMS[zoomIdx]
  const left = leftOptions.find((o) => o.key === leftKey) || leftOptions[0]

  const vpA = useRef(null)
  const vpB = useRef(null)
  const stageA = useRef(null)
  const drag = useRef(null)
  const syncing = useRef(false)
  const center = useRef({ x: 0.5, y: 0.5 })

  useEffect(() => {
    if (!leftOptions.some((o) => o.key === leftKey)) setLeftKey(leftOptions[0]?.key)
  }, [leftOptions, leftKey])

  // remember the visible centre before zoom changes, restore after
  const rememberCenter = () => {
    const vp = vpA.current
    if (!vp) return
    center.current = {
      x: (vp.scrollLeft + vp.clientWidth / 2) / Math.max(vp.scrollWidth, 1),
      y: (vp.scrollTop + vp.clientHeight / 2) / Math.max(vp.scrollHeight, 1),
    }
  }
  useLayoutEffect(() => {
    for (const vp of [vpA.current, vpB.current]) {
      if (!vp) continue
      vp.scrollLeft = center.current.x * vp.scrollWidth - vp.clientWidth / 2
      vp.scrollTop = center.current.y * vp.scrollHeight - vp.clientHeight / 2
    }
  }, [zoom, mode])

  const changeZoom = useCallback((delta) => {
    rememberCenter()
    setZoomIdx((i) => Math.min(ZOOMS.length - 1, Math.max(0, i + delta)))
  }, [])

  // Ctrl + wheel zoom (non-passive listener so we can preventDefault)
  useEffect(() => {
    const els = [vpA.current, vpB.current].filter(Boolean)
    const onWheel = (e) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      changeZoom(e.deltaY < 0 ? 1 : -1)
    }
    els.forEach((el) => el.addEventListener('wheel', onWheel, { passive: false }))
    return () => els.forEach((el) => el.removeEventListener('wheel', onWheel))
  }, [changeZoom, mode])

  const setPosFromEvent = (e) => {
    const rect = stageA.current.getBoundingClientRect()
    setPos(Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100)))
  }

  const onPointerDown = (e, vp) => {
    if (e.button !== 0) return
    const onHandle = e.target.closest('.cmp-handle')
    if (mode === 'slider' && (onHandle || zoom === 1)) {
      drag.current = { type: 'slider' }
      setPosFromEvent(e)
    } else if (zoom > 1) {
      drag.current = { type: 'pan', x: e.clientX, y: e.clientY, sl: vp.scrollLeft, st: vp.scrollTop, vp }
    } else return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  const onPointerMove = (e) => {
    const d = drag.current
    if (!d) return
    if (d.type === 'slider') setPosFromEvent(e)
    else {
      d.vp.scrollLeft = d.sl - (e.clientX - d.x)
      d.vp.scrollTop = d.st - (e.clientY - d.y)
    }
  }
  const onPointerUp = () => { drag.current = null }

  const onScroll = (src, dst) => {
    if (syncing.current || !dst) return
    syncing.current = true
    dst.scrollLeft = src.scrollLeft
    dst.scrollTop = src.scrollTop
    requestAnimationFrame(() => { syncing.current = false })
  }

  const onKey = (e) => {
    if (mode !== 'slider') return
    if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 2))
    if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 2))
  }

  const leftPixelated = pixelView && left?.pixelated
  const stageStyle = { width: `${zoom * 100}%`, aspectRatio: `${width} / ${height}` }
  const cursor = zoom > 1 ? 'grab' : mode === 'slider' ? 'ew-resize' : 'default'

  return (
    <div className="cmp">
      <div className="cmp-toolbar">
        <div className="seg">
          <button className={mode === 'slider' ? 'active' : ''} onClick={() => { rememberCenter(); setMode('slider') }}>
            <i className="bi bi-layout-split" /> Slider
          </button>
          <button className={mode === 'side' ? 'active' : ''} onClick={() => { rememberCenter(); setMode('side') }}>
            <i className="bi bi-layout-three-columns" /> Side by side
          </button>
        </div>
        <label className="cmp-select">
          <span>Compare with</span>
          <select className="form-select form-select-sm" value={left?.key} onChange={(e) => setLeftKey(e.target.value)}>
            {leftOptions.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </label>
        {left?.pixelated && (
          <label className="form-check form-switch m-0 small">
            <input className="form-check-input" type="checkbox" checked={pixelView} onChange={(e) => setPixelView(e.target.checked)} />
            <span className="form-check-label">Show true input pixels</span>
          </label>
        )}
        <div className="zoom-ctrl ms-auto">
          <button onClick={() => changeZoom(-1)} disabled={zoomIdx === 0} aria-label="Zoom out"><i className="bi bi-zoom-out" /></button>
          <span>{Math.round(zoom * 100)}%</span>
          <button onClick={() => changeZoom(1)} disabled={zoomIdx === ZOOMS.length - 1} aria-label="Zoom in"><i className="bi bi-zoom-in" /></button>
          <button onClick={() => { center.current = { x: 0.5, y: 0.5 }; setZoomIdx(0) }} disabled={zoomIdx === 0} aria-label="Reset zoom"><i className="bi bi-arrows-angle-contract" /></button>
        </div>
      </div>

      {mode === 'slider' ? (
        <div className="cmp-wrap">
        <div className="cmp-viewport" ref={vpA} tabIndex={0} onKeyDown={onKey}>
          <div
            className="cmp-stage" ref={stageA} style={{ ...stageStyle, cursor }}
            onPointerDown={(e) => onPointerDown(e, vpA.current)} onPointerMove={onPointerMove}
            onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          >
            <img src={right.url} alt={right.label} className="cmp-img" draggable={false} />
            <div className="cmp-clip" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
              <img src={left?.url} alt={left?.label} className={`cmp-img ${leftPixelated ? 'pixelated' : ''}`} draggable={false} />
            </div>
            <div className="cmp-handle" style={{ left: `${pos}%` }}>
              <div className="cmp-knob"><i className="bi bi-chevron-left" /><i className="bi bi-chevron-right" /></div>
            </div>
          </div>
        </div>
          <span className="cmp-tag tag-left">{left?.label}</span>
          <span className="cmp-tag tag-right">{right.label}</span>
        </div>
      ) : (
        <div className="cmp-side">
          {[{ ref: vpA, other: vpB, img: left, pix: leftPixelated }, { ref: vpB, other: vpA, img: right, pix: false }].map((p, i) => (
            <div key={i} className="cmp-side-panel">
              <div className="cmp-side-label">{p.img?.label}</div>
              <div
                className="cmp-viewport" ref={p.ref}
                onScroll={(e) => onScroll(e.currentTarget, p.other.current)}
              >
                <div
                  className="cmp-stage" ref={i === 0 ? stageA : undefined} style={{ ...stageStyle, cursor }}
                  onPointerDown={(e) => onPointerDown(e, p.ref.current)} onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
                >
                  <img src={p.img?.url} alt={p.img?.label} className={`cmp-img ${p.pix ? 'pixelated' : ''}`} draggable={false} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="cmp-help">
        {mode === 'slider' ? 'Drag the handle (or use ← →) to compare. ' : 'Both panels scroll together. '}
        Zoom with the buttons or Ctrl + mouse wheel; drag to pan when zoomed in.
      </div>
    </div>
  )
}
