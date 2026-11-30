import { Focus, Grid2X2, Minus, Move, Plus, Ruler, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { describeError } from './api'
import './MapViewer.css'

type Point = { x: number; y: number }
type Size = { width: number; height: number }
type View = Point & { zoom: number }
type Grid = { cellSize: number; offsetX: number; offsetY: number; visible: boolean }
const tokenColors = { blue: '蓝色', green: '绿色', amber: '黄色', red: '红色', violet: '紫色' }
type TokenColor = keyof typeof tokenColors
type Token = Point & { id: number; label: string; color: TokenColor }
type EditMap = (method: 'PUT' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: object) => Promise<void>
type MapTool = { type: 'align' } | { type: 'measure' } | { type: 'place'; label: string; color: TokenColor } | { type: 'move'; tokenId: number }
type LayerDrag = { pointerId: number; origin: Point; start: Point } &
  ({ type: 'grid'; grid: Grid } | { type: 'token'; token: Token })

export type MapSceneLayers = { fileId: number; grid: Grid; tokens: Token[] }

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

function isOnMap({ x, y }: Point) {
  return x >= 0 && x <= 1 && y >= 0 && y <= 1
}

function wrapOffset(value: number, cellSize: number) {
  return ((Math.round(value) % cellSize) + cellSize) % cellSize
}

export function MapViewer({ scene, layers, edit, status, notice, trigger, restoreFocus, onClose }: {
  scene?: { name: string; url: string }
  layers?: MapSceneLayers | null
  edit?: EditMap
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
    {scene ? <MapCanvas key={scene.url} name={scene.name} url={scene.url} layers={layers} edit={edit} />
      : <p className="map-viewer-status" role="status">{status}</p>}
  </dialog>
}

function MapCanvas({ name, url, layers, edit }: { name: string; url: string; layers?: MapSceneLayers | null; edit?: EditMap }) {
  const canvas = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const layerDrag = useRef<LayerDrag | null>(null)
  const help = useId()
  const gridPattern = useId()
  const [viewport, setViewport] = useState<Size>({ width: 0, height: 0 })
  const [image, setImage] = useState<Size | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [view, setView] = useState(fitted)
  const [tool, setTool] = useState<MapTool | null>(null)
  const [measurement, setMeasurement] = useState<Point[]>([])
  const [showSettings, setShowSettings] = useState(false)
  const [gridDraft, setGridDraft] = useState<Grid | null>(null)
  const [gridPreview, setGridPreview] = useState<Grid | null>(null)
  const [tokenPreview, setTokenPreview] = useState<(Point & { id: number }) | null>(null)
  const [tokenLabel, setTokenLabel] = useState('')
  const [tokenColor, setTokenColor] = useState<TokenColor>('blue')
  const [tokenId, setTokenId] = useState<number | null>(null)
  const [pending, setPending] = useState(false)
  const inFlight = useRef(false)
  const [error, setError] = useState('')
  const selected = layers?.tokens.find(token => token.id === tokenId)
  const activeTool = tool?.type === 'measure' || (edit && (tool?.type !== 'move' || selected?.id === tool.tokenId)) ? tool : null
  const grid = gridDraft ?? layers?.grid
  const validGridSize = !!grid && Number.isInteger(grid.cellSize) && grid.cellSize >= 8 && grid.cellSize <= 2000
  const fit = image ? Math.min(1, viewport.width / image.width, viewport.height / image.height) : 0
  const maxZoom = fit ? Math.max(8, 2 / fit) : 1
  const display = image ? constrain(view, image, viewport, fit) : fitted

  async function save(method: Parameters<EditMap>[0], path: string, body?: object) {
    if (!edit || inFlight.current) return false
    inFlight.current = true
    setPending(true)
    setError('')
    try {
      await edit(method, path, body)
      return true
    } catch (cause) {
      setError(describeError(cause))
      return false
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  function selectTool(next: MapTool | null) {
    setTool(next)
    setMeasurement([])
    setError('')
    if (next) canvas.current?.focus({ preventScroll: true })
  }

  function mapPosition(position: Point): Point {
    const scale = fit * display.zoom
    return {
      x: (position.x - display.x) / (image!.width * scale) + 0.5,
      y: (position.y - display.y) / (image!.height * scale) + 0.5,
    }
  }

  async function useTool(position: Point) {
    if (!activeTool || activeTool.type === 'align' || !fit || inFlight.current) return
    const { x, y } = mapPosition(position)
    if (!isOnMap({ x, y })) return
    if (activeTool.type === 'measure') {
      setMeasurement(current => {
        const last = current.at(-1)
        return last?.x === x && last.y === y ? current : [...current, { x, y }]
      })
    } else if (activeTool.type === 'place') {
      if (await save('POST', '/tokens', { label: activeTool.label, color: activeTool.color, x, y })) {
        setTokenLabel('')
        selectTool(null)
      }
    } else if (await save('PATCH', `/tokens/${activeTool.tokenId}`, { x, y })) {
      selectTool(null)
    }
  }

  function saveGrid(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (grid && !layerDrag.current) void save('PUT', '/grid', grid).then(saved => { if (saved) setGridDraft(null) })
  }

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
      if (layerDrag.current) return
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

  function point(clientX: number, clientY: number): Point {
    const rect = canvas.current!.getBoundingClientRect()
    return { x: clientX - rect.left - viewport.width / 2, y: clientY - rect.top - viewport.height / 2 }
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!fit || event.button !== 0 || layerDrag.current) return
    const start = point(event.clientX, event.clientY)
    if (activeTool?.type === 'align' && grid && validGridSize && !inFlight.current) {
      const origin = mapPosition(start)
      if (!isOnMap(origin)) return
      layerDrag.current = { type: 'grid', pointerId: event.pointerId, start, origin, grid }
    } else {
      if (activeTool || pointers.current.size >= 2 || (event.pointerType !== 'touch' && pointers.current.size > 0)) return
      pointers.current.set(event.pointerId, start)
    }
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  function startTokenDrag(event: PointerEvent<HTMLButtonElement>, token: Token) {
    event.stopPropagation()
    if (!canvas.current || !fit || !edit || event.button !== 0 || layerDrag.current || pointers.current.size || inFlight.current) return
    event.preventDefault()
    const start = point(event.clientX, event.clientY)
    layerDrag.current = { type: 'token', pointerId: event.pointerId, start, origin: mapPosition(start), token }
    canvas.current.focus({ preventScroll: true })
    canvas.current.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  function layerDelta(event: PointerEvent<HTMLDivElement>, drag: LayerDrag) {
    const position = mapPosition(point(event.clientX, event.clientY))
    return { x: position.x - drag.origin.x, y: position.y - drag.origin.y }
  }

  function offsetGrid(grid: Grid, delta: Point): Grid {
    return {
      ...grid,
      offsetX: wrapOffset(grid.offsetX + delta.x * image!.width, grid.cellSize),
      offsetY: wrapOffset(grid.offsetY + delta.y * image!.height, grid.cellSize),
    }
  }

  function dragToken(drag: Extract<LayerDrag, { type: 'token' }>, event: PointerEvent<HTMLDivElement>) {
    const position = point(event.clientX, event.clientY)
    if (Math.hypot(position.x - drag.start.x, position.y - drag.start.y) < 4) return undefined
    const delta = layerDelta(event, drag)
    return { id: drag.token.id, x: Math.min(1, Math.max(0, drag.token.x + delta.x)), y: Math.min(1, Math.max(0, drag.token.y + delta.y)) }
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = layerDrag.current
    if (drag?.pointerId === event.pointerId && fit) {
      if (drag.type === 'grid') setGridPreview(offsetGrid(drag.grid, layerDelta(event, drag)))
      else setTokenPreview(dragToken(drag, event) ?? null)
      return
    }
    if (!pointers.current.has(event.pointerId)) return
    const previous = gesture([...pointers.current.values()])
    pointers.current.set(event.pointerId, point(event.clientX, event.clientY))
    const next = gesture([...pointers.current.values()])
    updateView(previous.span && next.span ? next.span / previous.span : 1, previous, next)
  }

  function cancelLayerDrag() {
    const drag = layerDrag.current
    if (!drag) return
    layerDrag.current = null
    const element = canvas.current
    if (element?.hasPointerCapture(drag.pointerId)) element.releasePointerCapture(drag.pointerId)
    setDragging(false)
    setGridPreview(null)
    setTokenPreview(null)
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = layerDrag.current
    if (drag?.pointerId === event.pointerId) {
      if (event.type !== 'pointerup' || !fit || !edit) { cancelLayerDrag(); return }
      layerDrag.current = null
      setDragging(false)
      if (drag.type === 'grid') {
        const moved = offsetGrid(drag.grid, layerDelta(event, drag))
        if (moved.offsetX !== drag.grid.offsetX || moved.offsetY !== drag.grid.offsetY) setGridDraft(moved)
        setGridPreview(null)
      } else {
        const destination = dragToken(drag, event)
        if (destination) {
          setTokenPreview(destination)
          void save('PATCH', `/tokens/${drag.token.id}`, { x: destination.x, y: destination.y }).then(() => setTokenPreview(null))
        } else {
          setTokenPreview(null)
          setTokenId(drag.token.id)
          setShowSettings(true)
        }
      }
      return
    }
    if (pointers.current.delete(event.pointerId) && !pointers.current.size) setDragging(false)
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || !fit || event.ctrlKey || event.metaKey || event.altKey) return
    if (layerDrag.current) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        cancelLayerDrag()
      }
      return
    }
    const step = event.shiftKey ? 160 : 48
    switch (event.key) {
      case 'Enter': if (!activeTool || activeTool.type === 'align') return; void useTool(fitted); break
      case 'Escape': if (!activeTool || pending) return; event.stopPropagation(); selectTool(null); break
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

  const rulerPoints = image ? measurement.map(({ x, y }) => ({ x: x * image.width, y: y * image.height })) : []
  const distance = rulerPoints.length < 2 ? undefined : rulerPoints.slice(1).reduce((total, next, index) => {
    const previous = rulerPoints[index]
    return total + Math.hypot(next.x - previous.x, next.y - previous.y)
  }, 0)
  const rulerPointRadius = fit ? 4 / (fit * display.zoom) : 0
  const renderedGrid = edit && showSettings && validGridSize ? gridPreview ?? grid : layers?.grid
  const visibleGrid = renderedGrid?.visible ? renderedGrid : undefined

  return <>
    <div className="map-viewer-tools" role="group" aria-label="地图缩放">
      <button type="button" className="icon-button" aria-label="缩小" title="缩小 (-)" disabled={!fit || dragging || view.zoom <= 1} onClick={() => updateView(1 / 1.25)}><Minus size={18} /></button>
      <output aria-label="缩放比例">{fit ? `${Math.max(1, Math.round(fit * view.zoom * 100))}%` : '—'}</output>
      <button type="button" className="icon-button" aria-label="放大" title="放大 (+)" disabled={!fit || dragging || view.zoom >= maxZoom} onClick={() => updateView(1.25)}><Plus size={18} /></button>
      <button type="button" className="button subtle" disabled={!fit || dragging} onClick={() => setView(fitted)} title="适应窗口 (0)"><Focus size={16} />适应窗口</button>
      <button type="button" className="button subtle" disabled={!fit || pending || dragging} aria-pressed={activeTool?.type === 'measure'}
        onClick={() => selectTool(activeTool?.type === 'measure' ? null : { type: 'measure' })}><Ruler size={16} />测距</button>
      {edit && <button type="button" className="button subtle" aria-expanded={showSettings} disabled={!fit || dragging}
        onClick={() => {
          if (activeTool?.type === 'align') selectTool(null)
          setShowSettings(current => !current)
        }}><Grid2X2 size={16} />场景编辑</button>}
    </div>
    {edit && showSettings && grid && <div className="map-editor">
      <form onSubmit={saveGrid}>
        <label><input type="checkbox" checked={grid.visible} disabled={pending || dragging} onChange={event => {
          if (!event.target.checked && activeTool?.type === 'align') selectTool(null)
          setGridDraft({ ...grid, visible: event.target.checked })
        }} />显示网格</label>
        <label>每格边长（像素）<input type="number" min={8} max={2000} step={1} value={grid.cellSize || ''} required disabled={pending || dragging}
          onChange={event => setGridDraft({ ...grid, cellSize: Number(event.target.value) })} /></label>
        <label>横向偏移<input type="number" min={0} max={grid.cellSize - 1} step={1} value={gridPreview?.offsetX ?? grid.offsetX} required disabled={pending || dragging}
          onChange={event => setGridDraft({ ...grid, offsetX: Number(event.target.value) })} /></label>
        <label>纵向偏移<input type="number" min={0} max={grid.cellSize - 1} step={1} value={gridPreview?.offsetY ?? grid.offsetY} required disabled={pending || dragging}
          onChange={event => setGridDraft({ ...grid, offsetY: Number(event.target.value) })} /></label>
        <button type="button" className="button subtle" aria-pressed={activeTool?.type === 'align'} disabled={!fit || !validGridSize || pending || dragging}
          onClick={() => {
            if (activeTool?.type === 'align') { selectTool(null); return }
            if (!grid.visible) setGridDraft({ ...grid, visible: true })
            selectTool({ type: 'align' })
          }}><Move size={16} />拖动对齐</button>
        <button className="button subtle" disabled={pending || dragging || !gridDraft}>保存网格</button>
      </form>
      <form onSubmit={event => {
        event.preventDefault()
        const label = tokenLabel.trim()
        if (label) selectTool({ type: 'place', label, color: tokenColor })
      }}>
        <label>标记名称<input value={tokenLabel} maxLength={40} required disabled={pending} onChange={event => setTokenLabel(event.target.value)} /></label>
        <label>颜色<select value={tokenColor} disabled={pending} onChange={event => setTokenColor(event.target.value as TokenColor)}>
          {Object.entries(tokenColors).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button className="button subtle" disabled={pending || !tokenLabel.trim()}>放置标记</button>
      </form>
      {!!layers?.tokens.length && <div className="map-editor-tokens">
        <label>已有标记<select value={selected?.id ?? ''} disabled={pending} onChange={event => {
          setTokenId(Number(event.target.value) || null)
          selectTool(null)
        }}><option value="">选择标记</option>{layers.tokens.map(token => <option key={token.id} value={token.id}>{token.label}</option>)}</select></label>
        <button type="button" className="button subtle" disabled={pending || !selected} onClick={() => {
          if (selected) selectTool({ type: 'move', tokenId: selected.id })
        }}>移动</button>
        <button type="button" className="button subtle" disabled={pending || !selected} onClick={async () => {
          if (selected && await save('DELETE', `/tokens/${selected.id}`)) {
            setTokenId(null)
            selectTool(null)
          }
        }}>删除标记</button>
      </div>}
    </div>}
    {activeTool && <div className="map-viewer-notice map-tool-status">
      <output>{activeTool.type === 'align' ? '按住地图拖动网格，松开后可继续微调'
        : activeTool.type === 'measure' ? distance === undefined ? rulerPoints.length ? '选择下一个测距点' : '选择测距起点'
        : visibleGrid ? `${(distance / visibleGrid.cellSize).toFixed(2)} 格` : `${Math.round(distance)} 像素`
        : activeTool.type === 'place' ? `选择「${activeTool.label}」的放置位置` : `选择「${selected?.label}」的新位置`}</output>
      <div className="map-tool-actions">
        {activeTool.type === 'measure' && <>
          <button type="button" className="button subtle" disabled={!measurement.length}
            onClick={() => setMeasurement(current => current.slice(0, -1))}>撤销上一个点</button>
          <button type="button" className="button subtle" disabled={!measurement.length}
            onClick={() => { setMeasurement([]); canvas.current?.focus({ preventScroll: true }) }}>重置测距</button>
        </>}
        <button type="button" className="button subtle" disabled={pending || dragging} onClick={() => selectTool(null)}>退出工具</button>
      </div>
    </div>}
    {error && <p className="map-viewer-notice" role="alert">{error}</p>}
    <div ref={canvas} className="map-viewer-canvas" role="region" tabIndex={0} aria-label="地图画布" aria-describedby={help}
      data-dragging={dragging} data-loaded={!!fit} data-tool={activeTool?.type} onKeyDown={keyboard}
      onClick={event => { if (activeTool) void useTool(point(event.clientX, event.clientY)) }}
      onPointerDown={startDrag} onPointerMove={moveDrag}
      onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
      {!loadFailed && <div className="map-viewer-plane" style={{
          width: image ? image.width * fit : 0,
          height: image ? image.height * fit : 0,
          transform: `translate(-50%, -50%) translate(${display.x}px, ${display.y}px) scale(${display.zoom})`,
        }}>
        <img src={url} alt={name} draggable={false}
          onLoad={event => setImage({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
          onError={() => { setImage(null); setLoadFailed(true) }} />
        {image && (visibleGrid || rulerPoints.length > 0) && <svg className="map-layer-lines" viewBox={`0 0 ${image.width} ${image.height}`} aria-hidden="true">
          {visibleGrid && <><defs><pattern id={gridPattern} patternUnits="userSpaceOnUse" x={visibleGrid.offsetX} y={visibleGrid.offsetY}
            width={visibleGrid.cellSize} height={visibleGrid.cellSize}>
            <path d={`M ${visibleGrid.cellSize} 0 H 0 V ${visibleGrid.cellSize}`} fill="none" stroke="#111827" strokeOpacity="0.75" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            <path d={`M ${visibleGrid.cellSize} 0 H 0 V ${visibleGrid.cellSize}`} fill="none" stroke="white" strokeOpacity="0.65" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          </pattern></defs><rect width={image.width} height={image.height} fill={`url(#${gridPattern})`} /></>}
          {distance !== undefined && <polyline className="map-ruler-line" points={rulerPoints.map(({ x, y }) => `${x},${y}`).join(' ')}
            vectorEffect="non-scaling-stroke" />}
          {rulerPoints.map((position, index) => <circle key={index} className="map-ruler-point"
            cx={position.x} cy={position.y} r={rulerPointRadius} vectorEffect="non-scaling-stroke" />)}
        </svg>}
        {fit > 0 && layers?.tokens.map(token => {
          const position = tokenPreview?.id === token.id ? tokenPreview : token
          const style = { left: `${position.x * 100}%`, top: `${position.y * 100}%`, transform: `translate(-50%, -50%) scale(${1 / display.zoom})` }
          return edit && !activeTool ? <button key={token.id} className="map-token" type="button" style={style}
            data-color={token.color} data-moving={tokenPreview?.id === token.id} aria-pressed={selected?.id === token.id}
            onPointerDown={event => startTokenDrag(event, token)}
            onClick={() => { setTokenId(token.id); setShowSettings(true) }}><span>{token.label}</span></button>
            : <span key={token.id} className="map-token" data-color={token.color} style={style}><span>{token.label}</span></span>
        })}
      </div>}
      {loadFailed ? <div className="map-viewer-status">
        <p role="status">地图加载失败。</p>
        <button type="button" className="button subtle" onClick={() => {
          canvas.current?.focus({ preventScroll: true })
          setLoadFailed(false)
          setView(fitted)
        }}>重试</button>
      </div> : !image && <p className="map-viewer-status" role="status">正在加载地图…</p>}
    </div>
    <p id={help} className="map-viewer-help">{activeTool?.type === 'align' ? '滚轮缩放 · Esc 退出拖动对齐'
      : activeTool?.type === 'measure' ? '依次点选起点和转折点，或按 Enter 添加画布中心 · Esc 退出测距'
      : activeTool ? '点选地图，或按 Enter 选择画布中心 · 方向键平移 · Esc 退出工具'
      : '拖动或用方向键平移 · 双指、滚轮或 + / − 缩放 · 0 适应窗口'}</p>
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
