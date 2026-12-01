import { Crosshair, Focus, Grid2X2, LocateFixed, Map as MapIcon, MapPin, Minus, Move, Plus, Ruler, Swords, Users, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { describeError } from './api'
import { AnnotationLayer, annotationPointLimit, MapAnnotationActions, MapAnnotationEditor, type AnnotationTool, type MapAnnotation } from './MapAnnotations'
import { MapMeasureControls, MapMeasureLayer, useMapMeasure } from './MapMeasure'
import { MapGridLines } from './MapGridLines'
import { MapPingLayer } from './MapPings'
import { MapTokenFace, MapTokenInspector, tokenColors, tokenFootprintStyle, type MapToken as Token, type TokenColor } from './MapTokenInspector'
import { snapTokenPosition } from './mapGrid'
import './MapViewer.css'

type Point = { x: number; y: number }
type Size = { width: number; height: number }
type View = Point & { zoom: number }
type Grid = { cellSize: number; offsetX: number; offsetY: number; visible: boolean }
type EditMap = (method: 'PUT' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: object) => Promise<void>
type MapTool = AnnotationTool | { type: 'align' } | { type: 'measure' } | { type: 'ping' } | { type: 'place'; label: string; color: TokenColor } | { type: 'move'; tokenId: number }
type Panel = 'grid' | 'tokens' | 'annotations' | 'encounter'
type LayerDrag = { pointerId: number; origin: Point; start: Point } &
  ({ type: 'grid'; grid: Grid } | { type: 'token'; token: Token })

export type MapSceneLayers = { fileId: number; grid: Grid; tokens: Token[]; annotations?: MapAnnotation[] }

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

type SceneAccess = {
  userId: number
  canManage: boolean
  members?: { id: number; name: string }[]
  edit?: EditMap
  sendPing?: (point: Point) => Promise<void>
}

export function MapViewer({ scene, layers, edit, userId, canManage, members, sendPing, scenePicker, status, notice, trigger, restoreFocus, onClose }: SceneAccess & {
  scene?: { name: string; url: string }
  scenePicker?: { files: { id: number; name: string }[]; pending: boolean; change: (id: number) => void }
  layers?: MapSceneLayers | null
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
      <div className="map-viewer-title"><MapIcon size={19} aria-hidden="true" /><h2 id={title} aria-live="polite">{scene?.name ?? '地图'}</h2></div>
      {scenePicker && scenePicker.files.length > 1 && <label className="map-scene-picker">切换场景
        <select aria-label="切换全团场景" value={layers?.fileId ?? ''} disabled={scenePicker.pending}
          onChange={event => scenePicker.change(Number(event.target.value))}>
          {scenePicker.files.map(file => <option key={file.id} value={file.id}>{file.name}</option>)}
        </select></label>}
      <button ref={closeButton} className="icon-button" type="button" aria-label="关闭地图" title="关闭地图 (Esc)" onClick={onClose}><X size={20} /></button>
    </header>
    {scene && notice && <p className="map-viewer-notice" role="status">{notice}</p>}
    {scene ? <MapCanvas key={scene.url} name={scene.name} url={scene.url} layers={layers} edit={edit}
      userId={userId} canManage={canManage} members={members} sendPing={sendPing} />
      : <p className="map-viewer-status" role="status">{status}</p>}
  </dialog>
}

function MapCanvas({ name, url, layers, edit, userId, canManage, members, sendPing }: SceneAccess & { name: string; url: string; layers?: MapSceneLayers | null }) {
  const canvas = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const tapStart = useRef<Point | null>(null)
  const suppressClick = useRef(false)
  const layerDrag = useRef<LayerDrag | null>(null)
  const help = useId()
  const [viewport, setViewport] = useState<Size>({ width: 0, height: 0 })
  const [image, setImage] = useState<Size | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [view, setView] = useState(fitted)
  const [tool, setTool] = useState<MapTool | null>(null)
  const measure = useMapMeasure()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [snap, setSnap] = useState(false)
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
  const manager = canManage && !!edit
  const movableTokens = layers?.tokens.filter(canMove) ?? []
  const activeTool = tool && toolAvailable(tool) ? tool : null
  const grid = gridDraft ?? layers?.grid
  const validGridSize = !!grid && Number.isInteger(grid.cellSize) && grid.cellSize >= 8 && grid.cellSize <= 2000
  const fit = image ? Math.min(1, viewport.width / image.width, viewport.height / image.height) : 0
  const maxZoom = fit ? Math.max(8, 2 / fit) : 1
  const display = image ? constrain(view, image, viewport, fit) : fitted

  function canMove(token: Token) {
    return !!edit && (manager || token.controllerId === userId)
  }

  function toolAvailable(current: MapTool) {
    switch (current.type) {
      case 'measure': return true
      case 'ping': return !!sendPing
      case 'move': return selected?.id === current.tokenId && canMove(selected)
      default: return manager
    }
  }

  async function runAction(action: () => Promise<void>) {
    if (inFlight.current) return false
    inFlight.current = true
    setPending(true)
    setError('')
    try {
      await action()
      return true
    } catch (cause) {
      setError(describeError(cause))
      return false
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  async function save(method: Parameters<EditMap>[0], path: string, body?: object) {
    return edit ? runAction(() => edit(method, path, body)) : false
  }

  function selectTool(next: MapTool | null) {
    setTool(next)
    measure.clear()
    setError('')
    if (next) canvas.current?.focus({ preventScroll: true })
  }

  function togglePanel(next: Panel) {
    selectTool(null)
    setPanel(current => current === next ? null : next)
  }

  function tokenPosition(point: Point, size = 1) {
    return snap && image && layers ? snapTokenPosition(point, image, layers.grid, size) : point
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
    if (activeTool.type === 'ping') {
      if (sendPing && await runAction(() => sendPing({ x, y }))) selectTool(null)
    } else if (activeTool.type === 'annotate') {
      const previous = activeTool.points.at(-1)
      if (activeTool.points.length < annotationPointLimit(activeTool.kind) && (previous?.x !== x || previous.y !== y))
        setTool({ ...activeTool, points: [...activeTool.points, { x, y }] })
    } else if (activeTool.type === 'measure') {
      measure.addPoint({ x, y })
    } else if (activeTool.type === 'place') {
      if (await save('POST', '/tokens', { label: activeTool.label, color: activeTool.color, ...tokenPosition({ x, y }) })) {
        setTokenLabel('')
        selectTool(null)
      }
    } else if (await save('PATCH', `/tokens/${activeTool.tokenId}`, tokenPosition({ x, y }, selected?.sizeCells))) {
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
      if (pointers.current.size >= 2 || (event.pointerType !== 'touch' && pointers.current.size > 0)) return
      if (!pointers.current.size) {
        tapStart.current = start
        suppressClick.current = false
      } else {
        suppressClick.current = true
      }
      pointers.current.set(event.pointerId, start)
    }
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  function startTokenDrag(event: PointerEvent<HTMLButtonElement>, token: Token) {
    event.stopPropagation()
    if (!canvas.current || !fit || !canMove(token) || event.button !== 0 || layerDrag.current || pointers.current.size || inFlight.current) return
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
    const destination = { x: Math.min(1, Math.max(0, drag.token.x + delta.x)), y: Math.min(1, Math.max(0, drag.token.y + delta.y)) }
    return { id: drag.token.id, ...tokenPosition(destination, drag.token.sizeCells) }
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
    const position = point(event.clientX, event.clientY)
    if (activeTool && !suppressClick.current && tapStart.current) {
      if (Math.hypot(position.x - tapStart.current.x, position.y - tapStart.current.y) < 5) return
      suppressClick.current = true
    }
    pointers.current.set(event.pointerId, position)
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
      const allowed = drag.type === 'grid' ? manager : movableTokens.some(token => token.id === drag.token.id)
      if (event.type !== 'pointerup' || !fit || !allowed) { cancelLayerDrag(); return }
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
          setPanel('tokens')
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

  const renderedGrid = manager && panel === 'grid' && validGridSize ? gridPreview ?? grid : layers?.grid
  const visibleGrid = renderedGrid?.visible ? renderedGrid : undefined
  const advanced = layers?.annotations !== undefined
  const busy = !fit || pending || dragging

  function locateToken(token: Token) {
    if (!image || !fit) return
    setView(current => {
      const zoom = Math.max(current.zoom, Math.min(maxZoom, 48 / ((layers?.grid.cellSize ?? 64) * fit)))
      return constrain({ zoom, x: (0.5 - token.x) * image.width * fit * zoom, y: (0.5 - token.y) * image.height * fit * zoom }, image, viewport, fit)
    })
  }

  return <>
    <div className="map-viewer-tools" role="toolbar" aria-label="地图工具">
      <div className="map-viewer-modes">
        {manager && <button type="button" className="button subtle" aria-expanded={panel === 'grid'} disabled={busy}
          onClick={() => togglePanel('grid')}><Grid2X2 size={16} />网格</button>}
        {(manager || movableTokens.length > 0) && <button type="button" className="button subtle" aria-expanded={panel === 'tokens'} disabled={busy}
          onClick={() => togglePanel('tokens')}><Users size={16} />棋子</button>}
        <button type="button" className="button subtle" aria-pressed={activeTool?.type === 'measure'} disabled={busy}
          onClick={() => { setPanel(null); selectTool(activeTool?.type === 'measure' ? null : { type: 'measure' }) }}><Ruler size={16} />测距</button>
        {advanced && manager && <button type="button" className="button subtle" aria-expanded={panel === 'annotations'} disabled={busy}
          onClick={() => togglePanel('annotations')}><MapPin size={16} />标绘</button>}
        {advanced && <button type="button" className="button subtle" aria-expanded={panel === 'encounter'} disabled={busy}
          onClick={() => togglePanel('encounter')}><Swords size={16} />遭遇</button>}
        {sendPing && <button type="button" className="button subtle" aria-pressed={activeTool?.type === 'ping'} disabled={busy}
          onClick={() => { setPanel(null); selectTool(activeTool?.type === 'ping' ? null : { type: 'ping' }) }}><LocateFixed size={16} />指示</button>}
      </div>
      <div className="map-zoom-controls" role="group" aria-label="地图缩放">
        <button type="button" className="icon-button" aria-label="缩小" title="缩小 (-)" disabled={!fit || dragging || view.zoom <= 1} onClick={() => updateView(1 / 1.25)}><Minus size={18} /></button>
        <output aria-label="缩放比例">{fit ? `${Math.max(1, Math.round(fit * view.zoom * 100))}%` : '—'}</output>
        <button type="button" className="icon-button" aria-label="放大" title="放大 (+)" disabled={!fit || dragging || view.zoom >= maxZoom} onClick={() => updateView(1.25)}><Plus size={18} /></button>
        <button type="button" className="icon-button" disabled={!fit || dragging} aria-label="适应窗口" onClick={() => setView(fitted)} title="适应窗口 (0)"><Focus size={18} /></button>
      </div>
    </div>
    {manager && panel === 'grid' && grid && <div className="map-editor">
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
    </div>}
    {(manager || movableTokens.length > 0) && panel === 'tokens' && layers && <div className="map-editor">
      {manager && <form onSubmit={event => {
        event.preventDefault()
        const label = tokenLabel.trim()
        if (label) selectTool({ type: 'place', label, color: tokenColor })
      }}>
        <label>标记名称<input value={tokenLabel} maxLength={40} required disabled={pending} onChange={event => setTokenLabel(event.target.value)} /></label>
        <label>颜色<select value={tokenColor} disabled={pending} onChange={event => setTokenColor(event.target.value as TokenColor)}>
          {Object.entries(tokenColors).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button className="button subtle" disabled={pending || !tokenLabel.trim()}>放置标记</button>
      </form>}
      <label className="map-snap"><input type="checkbox" checked={snap} disabled={pending || dragging} onChange={event => setSnap(event.target.checked)} />棋子吸附网格</label>
      {!!movableTokens.length && <div className="map-editor-tokens">
        <label>{manager ? '已有标记' : '我的棋子'}<select value={selected && canMove(selected) ? selected.id : ''} disabled={pending} onChange={event => {
          setTokenId(Number(event.target.value) || null)
          selectTool(null)
        }}><option value="">选择标记</option>{movableTokens.map(token => <option key={token.id} value={token.id}>{token.label}</option>)}</select></label>
        <button type="button" className="button subtle" disabled={pending || !selected || !canMove(selected)} onClick={() => {
          if (selected) selectTool({ type: 'move', tokenId: selected.id })
        }}>移动</button>
        {selected && <button type="button" className="button subtle" disabled={busy} onClick={() => locateToken(selected)}><Crosshair size={15} />定位</button>}
        {advanced && selected && <button type="button" className="button subtle" disabled={busy} onClick={() => togglePanel('encounter')}>棋子属性</button>}
        {manager && <button type="button" className="button subtle" disabled={pending || !selected} onClick={async () => {
          if (selected && await save('DELETE', `/tokens/${selected.id}`)) {
            setTokenId(null)
            selectTool(null)
          }
        }}>删除标记</button>}
      </div>}
    </div>}
    {advanced && manager && panel === 'annotations' && activeTool?.type !== 'annotate' && <div className="map-editor">
      <MapAnnotationEditor annotations={layers.annotations ?? []} disabled={busy} onStart={selectTool}
        onDelete={id => void save('DELETE', `/annotations/${id}`)} />
    </div>}
    {advanced && panel === 'encounter' && <div className="map-encounter-panel">
      <MapTokenInspector tokens={layers.tokens} members={members} selectedId={selected?.id ?? null} pending={pending || dragging} save={manager ? save : undefined}
        onSelect={id => { setTokenId(id); const token = layers.tokens.find(item => item.id === id); if (token) locateToken(token) }} />
    </div>}
    {activeTool?.type === 'measure' && <MapMeasureControls measure={measure} image={image} cellSize={renderedGrid?.cellSize} onExit={() => selectTool(null)} />}
    {activeTool && activeTool.type !== 'measure' && <div className="map-viewer-notice map-tool-status">
      {activeTool.type === 'annotate' ? <MapAnnotationActions tool={activeTool} disabled={busy}
        onUndo={() => setTool({ ...activeTool, points: activeTool.points.slice(0, -1) })}
        onSave={async () => {
          const { kind, label, points } = activeTool
          if (await save('POST', '/annotations', { kind, label, points })) selectTool(null)
        }} />
        : <output>{activeTool.type === 'align' ? '按住地图拖动网格，松开后可继续微调'
          : activeTool.type === 'ping' ? '点选地图，向全团指示这个位置'
          : activeTool.type === 'place' ? `选择「${activeTool.label}」的放置位置` : `选择「${selected?.label}」的新位置`}</output>}
      <button type="button" className="button subtle" disabled={pending || dragging} onClick={() => selectTool(null)}>退出工具</button>
    </div>}
    {error && <p className="map-viewer-notice" role="alert">{error}</p>}
    <div ref={canvas} className="map-viewer-canvas" role="region" tabIndex={0} aria-label="地图画布" aria-describedby={help}
      data-dragging={dragging} data-loaded={!!fit} data-tool={activeTool?.type} onKeyDown={keyboard}
      onClick={event => { if (activeTool && !suppressClick.current) void useTool(point(event.clientX, event.clientY)) }}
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
        {image && visibleGrid && <svg className="map-layer-lines" viewBox={`0 0 ${image.width} ${image.height}`} aria-hidden="true">
          <MapGridLines grid={visibleGrid} />
        </svg>}
        {fit > 0 && layers?.tokens.map(token => {
          const position = tokenPreview?.id === token.id ? tokenPreview : token
          const style = { ...tokenFootprintStyle(token, (renderedGrid?.cellSize ?? 64) * fit * display.zoom), left: `${position.x * 100}%`, top: `${position.y * 100}%`, transform: `translate(-50%, -50%) scale(${1 / display.zoom})` }
          return canMove(token) && !activeTool ? <button key={token.id} className="map-token" type="button" style={style}
            data-color={token.color} data-moving={tokenPreview?.id === token.id} aria-pressed={selected?.id === token.id}
            onPointerDown={event => startTokenDrag(event, token)}
            onClick={() => { setTokenId(token.id); setPanel('tokens') }}><MapTokenFace token={token} /></button>
            : <span key={token.id} className="map-token" data-color={token.color} style={style}><MapTokenFace token={token} /></span>
        })}
        {image && layers && <AnnotationLayer annotations={layers.annotations ?? []} draft={activeTool?.type === 'annotate' ? activeTool : null}
          image={image} scale={fit * display.zoom} canManage={manager} />}
        {activeTool?.type === 'measure' && <MapMeasureLayer measure={measure} image={image} cellSize={renderedGrid?.cellSize} scale={fit * display.zoom} />}
        {layers && fit > 0 && <MapPingLayer fileId={layers.fileId} zoom={display.zoom} />}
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
      : activeTool?.type === 'measure' ? '点选地图，或按 Enter 在画布中心取点 · Esc 退出测距'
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
