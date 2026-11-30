import { Focus, Minus, Plus, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import './MapViewer.css'

type Point = { x: number; y: number }
type Size = { width: number; height: number }
type View = Point & { zoom: number }

const fitted: View = { x: 0, y: 0, zoom: 1 }

function constrain(view: View, image: Size, viewport: Size, fit: number): View {
  const limitX = Math.max(0, (image.width * fit * view.zoom - viewport.width) / 2)
  const limitY = Math.max(0, (image.height * fit * view.zoom - viewport.height) / 2)
  return {
    zoom: view.zoom,
    x: Math.max(-limitX, Math.min(limitX, view.x)),
    y: Math.max(-limitY, Math.min(limitY, view.y)),
  }
}

function gesture(points: Point[]) {
  const [a, b] = points
  return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) }
    : { ...a, span: 0 }
}

export function MapViewer({ scene, status, notice, trigger, restoreFocus, onClose }: {
  scene?: { name: string; url: string }
  status: string
  notice: string
  trigger: HTMLButtonElement
  restoreFocus: () => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const title = useId()

  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    closeButton.current?.focus({ preventScroll: true })
    return () => {
      element?.close()
      if (trigger.isConnected) trigger.focus({ preventScroll: true })
      if (document.activeElement !== trigger) restoreFocus()
    }
  }, [trigger, restoreFocus])

  return <dialog ref={dialog} className="modal map-viewer" aria-labelledby={title}
    onCancel={event => { event.preventDefault(); onClose() }}>
    <header className="map-viewer-heading">
      <h2 id={title} aria-live="polite">{scene?.name ?? '地图'}</h2>
      <button ref={closeButton} className="icon-button" type="button" aria-label="关闭地图" title="关闭地图 (Esc)" onClick={onClose}><X size={20} /></button>
    </header>
    {scene && notice && <p className="map-viewer-notice" role="status">{notice}</p>}
    {scene ? <MapCanvas key={scene.url} name={scene.name} url={scene.url} />
      : <p className="map-viewer-status" role="status">{status}</p>}
  </dialog>
}

function MapCanvas({ name, url }: { name: string; url: string }) {
  const canvas = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const help = useId()
  const [viewport, setViewport] = useState<Size>({ width: 0, height: 0 })
  const [image, setImage] = useState<Size | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [view, setView] = useState(fitted)
  const fit = image ? Math.min(1, viewport.width / image.width, viewport.height / image.height) : 0
  const maxZoom = fit ? Math.max(8, 2 / fit) : 1
  const display = image ? constrain(view, image, viewport, fit) : fitted

  useLayoutEffect(() => {
    const element = canvas.current
    if (!element) return
    function measure() {
      if (element) setViewport({ width: element.clientWidth, height: element.clientHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = canvas.current
    if (!element || !image || !fit) return
    function wheel(event: WheelEvent) {
      if (!element || !image) return
      event.preventDefault()
      const rect = element.getBoundingClientRect()
      const anchor = { x: event.clientX - rect.left - viewport.width / 2, y: event.clientY - rect.top - viewport.height / 2 }
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.height : 1)
      const factor = Math.exp(-Math.max(-300, Math.min(300, delta)) * 0.003)
      setView(current => changeView(current, factor, anchor, anchor, image, viewport, fit, maxZoom))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [image, viewport, fit, maxZoom])

  function updateView(factor: number, from: Point = fitted, to: Point = from) {
    if (!image || !fit) return
    setView(current => changeView(current, factor, from, to, image, viewport, fit, maxZoom))
  }

  function point(event: PointerEvent<HTMLDivElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left - viewport.width / 2, y: event.clientY - rect.top - viewport.height / 2 }
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!fit || event.button !== 0 || pointers.current.size >= 2 || (event.pointerType !== 'touch' && pointers.current.size > 0)) return
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, point(event))
    setDragging(true)
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return
    const previous = gesture([...pointers.current.values()])
    pointers.current.set(event.pointerId, point(event))
    const next = gesture([...pointers.current.values()])
    updateView(previous.span && next.span ? next.span / previous.span : 1, previous, next)
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (pointers.current.delete(event.pointerId) && !pointers.current.size) setDragging(false)
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || !fit || event.ctrlKey || event.metaKey || event.altKey) return
    const step = event.shiftKey ? 160 : 48
    switch (event.key) {
      case 'ArrowLeft': updateView(1, fitted, { x: step, y: 0 }); break
      case 'ArrowRight': updateView(1, fitted, { x: -step, y: 0 }); break
      case 'ArrowUp': updateView(1, fitted, { x: 0, y: step }); break
      case 'ArrowDown': updateView(1, fitted, { x: 0, y: -step }); break
      case '+':
      case '=': updateView(1.25); break
      case '-': updateView(1 / 1.25); break
      case '0':
      case 'Home': setView(fitted); break
      default: return
    }
    event.preventDefault()
  }

  return <>
    <div className="map-viewer-tools" role="group" aria-label="地图缩放">
      <button type="button" className="icon-button" aria-label="缩小" title="缩小 (-)" disabled={!fit || view.zoom <= 1} onClick={() => updateView(1 / 1.25)}><Minus size={18} /></button>
      <output aria-label="缩放比例">{fit ? `${Math.max(1, Math.round(fit * view.zoom * 100))}%` : '—'}</output>
      <button type="button" className="icon-button" aria-label="放大" title="放大 (+)" disabled={!fit || view.zoom >= maxZoom} onClick={() => updateView(1.25)}><Plus size={18} /></button>
      <button type="button" className="button subtle" disabled={!fit} onClick={() => setView(fitted)} title="适应窗口 (0)"><Focus size={16} />适应窗口</button>
    </div>
    <div ref={canvas} className="map-viewer-canvas" role="region" tabIndex={0} aria-label="地图画布" aria-describedby={help}
      data-dragging={dragging} data-loaded={!!fit} onKeyDown={keyboard}
      onPointerDown={startDrag} onPointerMove={moveDrag}
      onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
      {!loadFailed && <img src={url} alt={name} draggable={false}
        onLoad={event => setImage({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
        onError={() => { setImage(null); setLoadFailed(true) }}
        style={{
          width: image ? image.width * fit : 0,
          height: image ? image.height * fit : 0,
          transform: `translate(-50%, -50%) translate(${display.x}px, ${display.y}px) scale(${display.zoom})`,
        }} />}
      {loadFailed ? <div className="map-viewer-status">
        <p role="status">地图加载失败。</p>
        <button type="button" className="button subtle" onClick={() => {
          canvas.current?.focus({ preventScroll: true })
          setLoadFailed(false)
          setView(fitted)
        }}>重试</button>
      </div> : !image && <p className="map-viewer-status" role="status">正在加载地图…</p>}
    </div>
    <p id={help} className="map-viewer-help">拖动或用方向键平移 · 双指、滚轮或 + / − 缩放 · 0 适应窗口</p>
  </>
}

function changeView(current: View, factor: number, from: Point, to: Point, image: Size, viewport: Size, fit: number, maxZoom: number) {
  const visible = constrain(current, image, viewport, fit)
  const zoom = Math.min(maxZoom, Math.max(1, current.zoom * factor))
  const ratio = zoom / current.zoom
  return constrain({
    zoom,
    x: to.x + (visible.x - from.x) * ratio,
    y: to.y + (visible.y - from.y) * ratio,
  }, image, viewport, fit)
}
