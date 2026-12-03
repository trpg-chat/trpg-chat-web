import { ArrowLeft, ChevronDown, Compass, Flag, Focus, Keyboard, Minus, Plus, Upload, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { describeError } from './api'
import { AnnotationLayer, annotationPointLimit, MapAnnotationActions, MapAnnotationEditor, type AnnotationTool, type MapAnnotation } from './MapAnnotations'
import { MapMeasureControls, MapMeasureLayer, useMapMeasure } from './MapMeasure'
import { MapGridLines } from './MapGridLines'
import { MapPingLayer } from './MapPings'
import { MapTokenDetails, MapTokenFace, MapTokenInspector, tokenFootprintStyle, type MapToken as Token, type TokenColor } from './MapTokenInspector'
import { MapTokenActions, MapTokenCollection, TokenSnap } from './MapTokenCollection'
import { MapToolRail, mapTools, type RailAction } from './MapToolRail'
import { MapGridEditor } from './MapGridEditor'
import { snapTokenPosition } from './mapGrid'
import './MapViewer.css'

type Point = { x: number; y: number }
type Size = { width: number; height: number }
type View = Point & { zoom: number }
export type MapGrid = { cellSize: number; offsetX: number; offsetY: number; visible: boolean; enabled?: boolean }
type Grid = MapGrid
type EditMap = (method: 'PUT' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: object) => Promise<void>
type MapTool = AnnotationTool | { type: 'align' } | { type: 'measure' } | { type: 'ping' } | { type: 'place'; label: string; color: TokenColor; image?: File } | { type: 'move'; tokenId: number }
type Panel = 'grid' | 'tokens' | 'details' | 'annotations' | 'encounter'
type LayerDrag = { pointerId: number; origin: Point; start: Point } &
  ({ type: 'grid'; grid: Grid } | { type: 'token'; token: Token })

export type MapSceneLayers = { fileId: number; grid: Grid; tokens: Token[]; annotations?: MapAnnotation[]; encounterEnabled?: boolean }

const fitted: View = { x: 0, y: 0, zoom: 1 }
const minZoom = 0.5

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
  canUploadImages?: boolean
  userId: number
  canManage: boolean
  members?: { id: number; name: string }[]
  edit?: EditMap
  sendPing?: (point: Point) => Promise<void>
}

export function MapViewer({ scene, layers, edit, userId, canManage, members, canUploadImages, sendPing, scenePicker, uploadMap, status, notice, trigger, restoreFocus, onClose }: SceneAccess & {
  scene?: { name: string; url: string }
  uploadMap?: () => void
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
  const acting = layers?.encounterEnabled !== false && layers?.tokens.find(token => token.activeRound != null)
  const canSwitch = scenePicker && scenePicker.files.length > 1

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
    onCancel={event => {
      event.preventDefault()
      onClose()
    }}>
    <header className="map-viewer-heading">
      <span className="map-heading-compass" aria-hidden="true"><Compass size={24} strokeWidth={1.6} /></span>
      <div className="map-viewer-title">
        <span className="map-scene-label">{canSwitch ? '切换场景' : '当前场景'}</span>
        <h2 id={title} aria-live="polite">{scene?.name.replace(/\.(png|jpe?g)$/i, '') ?? '战术地图'}</h2>
        {canSwitch && <><ChevronDown size={15} aria-hidden="true" />
          <select aria-label="切换全团场景" value={layers?.fileId ?? ''} disabled={scenePicker.pending}
          onChange={event => scenePicker.change(Number(event.target.value))}>
          {scenePicker.files.map(file => <option key={file.id} value={file.id}>{file.name}</option>)}
          </select></>}
      </div>
      {acting && <div className="map-header-turn" aria-live="polite"><Flag size={14} aria-hidden="true" />
        <b>第 {acting.activeRound} 轮</b><span>{acting.label}行动中</span></div>}
      {uploadMap && <button type="button" className="map-close" aria-label="上传地图底图" title="上传地图底图" onClick={uploadMap}><Upload size={17} /><span>上传底图</span></button>}
      <button ref={closeButton} className="map-close" type="button" aria-label="关闭地图" title="返回房间 (Esc)" onClick={onClose}><X size={18} /><span>返回房间</span></button>
    </header>
    {scene && notice && <p className="map-viewer-notice" role="status">{notice}</p>}
    {scene ? <MapCanvas key={scene.url} name={scene.name} url={scene.url} layers={layers} edit={edit}
      userId={userId} canManage={canManage} members={members} canUploadImages={canUploadImages} sendPing={sendPing} />
      : <p className="map-viewer-status" role="status">{status}</p>}
  </dialog>
}

function MapCanvas({ name, url, layers, edit, userId, canManage, members, canUploadImages, sendPing }: SceneAccess & { name: string; url: string; layers?: MapSceneLayers | null }) {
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
  const [panel, setPanel] = useState<Panel | null>(() => window.matchMedia('(min-width: 1080px)').matches && layers?.encounterEnabled !== false && layers?.tokens.some(token => token.activeRound) ? 'encounter' : null)
  const snapKey = `trpg:map-snap:${userId}:${url}`
  const [snap, setSnap] = useState(() => {
    try { return localStorage.getItem(snapKey) === '1' } catch { return false }
  })
  function changeSnap(enabled: boolean) {
    setSnap(enabled)
    try { localStorage.setItem(snapKey, enabled ? '1' : '0') } catch { /* Keep the preference for this session. */ }
  }
  const [gridDraft, setGridDraft] = useState<Grid | null>(null)
  const [gridPreview, setGridPreview] = useState<Grid | null>(null)
  const [tokenPreview, setTokenPreview] = useState<(Point & { id: number }) | null>(null)
  const [tokenId, setTokenId] = useState<number | null>(null)
  const [pending, setPending] = useState(false)
  const inFlight = useRef(false)
  const [error, setError] = useState('')
  const selected = layers?.tokens.find(token => token.id === tokenId)
  const manager = canManage && !!edit
  const gridEnabled = layers?.grid.enabled ?? layers?.grid.visible ?? false
  const activeTool = tool && toolAvailable(tool) ? tool : null
  const grid = layers?.grid && gridDraft ? { ...layers.grid, cellSize: gridDraft.cellSize, offsetX: gridDraft.offsetX, offsetY: gridDraft.offsetY } : layers?.grid
  const validGridSize = !!grid && Number.isInteger(grid.cellSize) && grid.cellSize >= 8 && grid.cellSize <= 2000
  const inset = viewport.width > 760 ? 24 : 8
  const fit = image ? Math.max(0, Math.min((viewport.width - inset * 2) / image.width, (viewport.height - inset * 2) / image.height)) : 0
  const maxZoom = fit ? Math.max(8, 2 / fit) : 1
  const display = image ? constrain(view, image, viewport, fit) : fitted

  function canMove(token: Token) {
    return !!edit && (manager || token.controllerId === userId)
  }

  function toolAvailable(current: MapTool) {
    switch (current.type) {
      case 'measure': return true
      case 'ping': return !!sendPing
      case 'align': return manager && gridEnabled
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

  async function changeImage(token: Token, file: File | null) {
    const path = `/tokens/${token.id}/image?previous=${token.imageFileId ?? 0}`
    if (!file) return save('DELETE', path)
    const form = new FormData()
    form.set('file', file)
    return save('PUT', path, form)
  }
  const imageActions = manager ? { canUpload: !!canUploadImages, change: changeImage } : undefined

  function inspect(token: Token) {
    setTokenId(token.id)
    setPanel('details')
    selectTool(null)
  }

  function tokenPosition(point: Point, size = 1) {
    return gridEnabled && snap && image && layers ? snapTokenPosition(point, image, layers.grid, size) : point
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
      const token = { label: activeTool.label, color: activeTool.color, ...tokenPosition({ x, y }) }
      if (!activeTool.image) {
        if (await save('POST', '/tokens', token)) selectTool(null)
        return
      }
      const form = new FormData()
      form.set('file', activeTool.image)
      form.set('token', new Blob([JSON.stringify(token)], { type: 'application/json' }))
      if (await save('POST', '/tokens/png', form)) selectTool(null)
    } else if (await save('PATCH', `/tokens/${activeTool.tokenId}`, tokenPosition({ x, y }, selected?.sizeCells))) {
      selectTool(null)
    }
  }

  function saveGrid(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (gridEnabled && grid && !layerDrag.current) void save('PUT', '/grid', grid).then(saved => {
      if (saved) {
        setGridDraft(null)
        selectTool(null)
      }
    })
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
    if (!suppressClick.current && tapStart.current) {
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
      const allowed = drag.type === 'grid' ? manager && gridEnabled : layers?.tokens.some(token => token.id === drag.token.id && canMove(token))
      if (event.type !== 'pointerup' || !fit || !allowed) {
        cancelLayerDrag()
        return
      }
      layerDrag.current = null
      setDragging(false)
      if (drag.type === 'grid') {
        const moved = offsetGrid(drag.grid, layerDelta(event, drag))
        if (moved.offsetX !== drag.grid.offsetX || moved.offsetY !== drag.grid.offsetY) setGridDraft(moved)
        setGridPreview(null)
      } else {
        suppressClick.current = true
        const destination = dragToken(drag, event)
        if (destination) {
          setTokenPreview(destination)
          void save('PATCH', `/tokens/${drag.token.id}`, { x: destination.x, y: destination.y }).then(() => setTokenPreview(null))
        } else {
          setTokenPreview(null)
          inspect(drag.token)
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
      case 'Enter':
        if (!activeTool || activeTool.type === 'align') return
        void useTool(fitted)
        break
      case 'ArrowLeft':
        updateView(1, fitted, { x: step, y: 0 })
        break
      case 'ArrowRight':
        updateView(1, fitted, { x: -step, y: 0 })
        break
      case 'ArrowUp':
        updateView(1, fitted, { x: 0, y: step })
        break
      case 'ArrowDown':
        updateView(1, fitted, { x: 0, y: -step })
        break
      case '+':
      case '=':
        updateView(1.25)
        break
      case '-':
        updateView(1 / 1.25)
        break
      case '0':
      case 'Home':
        setView(fitted)
        break
      default: return
    }
    event.preventDefault()
  }

  const renderedGrid = manager && panel === 'grid' && validGridSize ? gridPreview ?? grid : layers?.grid
  const visibleGrid = gridEnabled && (renderedGrid?.visible || activeTool?.type === 'align') ? renderedGrid : undefined
  const measureCell = gridEnabled ? renderedGrid?.cellSize : undefined
  const advanced = layers?.annotations !== undefined
  const busy = !fit || pending || dragging

  function locateToken(token: Token) {
    if (!image || !fit) return
    setView(current => {
      const zoom = Math.max(current.zoom, Math.min(maxZoom, 48 / ((layers?.grid.cellSize ?? 64) * fit)))
      return constrain({ zoom, x: (0.5 - token.x) * image.width * fit * zoom, y: (0.5 - token.y) * image.height * fit * zoom }, image, viewport, fit)
    })
  }

  function available(action: RailAction) {
    switch (action) {
      case 'tokens': return !!layers && (advanced || manager)
      case 'grid': return manager
      case 'annotations': return advanced && manager
      case 'encounter': return advanced && layers?.encounterEnabled !== false
      case 'ping': return !!sendPing
      default: return true
    }
  }

  const activePanel = panel === 'details' ? selected ? panel : null : panel && available(panel) ? panel : null
  const railAction: RailAction = activeTool?.type === 'measure' || activeTool?.type === 'ping' ? activeTool.type
    : activePanel === 'details' ? 'tokens' : activePanel ?? 'select'
  const context = activeTool?.type === 'measure' ? 'measure' : activePanel
  const titles = { measure: '测距与范围', encounter: '遭遇追踪', grid: '场景设置', tokens: '场景棋子', details: '棋子资料', annotations: '地图标绘' }

  function choose(action: RailAction) {
    const next = action === railAction && activePanel !== 'details' ? 'select' : action
    setTokenId(null)
    if (next === 'measure' || next === 'ping') {
      setPanel(null)
      selectTool({ type: next })
    } else {
      setPanel(next === 'select' ? null : next)
      selectTool(null)
    }
    canvas.current?.focus({ preventScroll: true })
  }

  function workspaceKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Escape' && event.target instanceof HTMLElement) {
      const instructions = event.target.closest<HTMLDetailsElement>('.map-key-help[open]')
      if (instructions) {
        event.preventDefault()
        event.stopPropagation()
        instructions.open = false
        instructions.querySelector('summary')?.focus()
        return
      }
    }
    if (event.key === 'Escape' && (activeTool || activePanel)) {
      event.preventDefault()
      event.stopPropagation()
      if (!busy) choose('select')
      return
    }
    if (busy || !(event.target instanceof HTMLElement) || event.target.closest('input,select,textarea,[contenteditable="true"]')) return
    const shortcut = mapTools.find(item => item.key === event.key.toUpperCase())
    if (shortcut && available(shortcut.id)) {
      event.preventDefault()
      choose(shortcut.id)
    }
  }

  const hint = activeTool?.type === 'align' ? '拖动网格以对齐底图'
    : activeTool?.type === 'measure' ? '点击地图取点，按 Enter 在中心取点'
    : activeTool?.type === 'place' ? `点选「${activeTool.label}」的放置位置`
    : activeTool?.type === 'move' ? `点选「${selected?.label}」的新位置`
    : activeTool?.type === 'ping' ? '点选地图，向全团指示位置'
    : activeTool?.type === 'annotate' ? '点击地图放置标绘点'
    : '点选棋子查看资料，拖动空白处平移'

  return <div className="map-workspace" data-context={!!context} onKeyDown={workspaceKeys}>
    <MapToolRail active={railAction} available={available} disabled={busy} onChoose={choose} />
    {context && <aside className="map-context-panel" aria-label={titles[context]}>
      <header className="map-context-heading">
        {context === 'details' && <button type="button" className="icon-button" aria-label="返回棋子列表" disabled={busy}
          onClick={() => {
            selectTool(null)
            setPanel('tokens')
          }}><ArrowLeft size={17} /></button>}
        <h3>{titles[context]}</h3>
        <button type="button" className="icon-button map-context-close" aria-label="收起面板" title="收起面板 (Esc)" disabled={busy}
          onClick={() => choose('select')}><X size={17} /></button>
      </header>
      <div className="map-context-content" key={context}>
        {context === 'grid' && grid && layers && <><MapGridEditor grid={grid} preview={gridPreview} dirty={!!gridDraft} disabled={busy}
          onModeChange={async (enabled, visible) => {
            if (await save('PUT', '/grid', { ...layers.grid, ...(layers.grid.enabled !== undefined && { enabled }), visible })) {
              setGridPreview(null)
              selectTool(null)
            }
          }}
          aligning={activeTool?.type === 'align'} onChange={setGridDraft}
          onAlign={enabled => selectTool(enabled ? { type: 'align' } : null)} onSubmit={saveGrid} />
          {gridEnabled && <TokenSnap value={snap} change={changeSnap} />}
          {layers.encounterEnabled !== undefined && <label className="map-snap-setting"><Flag size={16} />启用回合追踪
            <input type="checkbox" checked={layers.encounterEnabled} disabled={busy} onChange={event => void save('PUT', '/encounter', { enabled: event.target.checked })} /></label>}
        </>}
        {context === 'tokens' && layers && <>
          <MapTokenCollection tokens={layers.tokens} manager={manager} canUploadImages={canUploadImages} disabled={busy} userId={userId} onSelect={token => {
            inspect(token)
            locateToken(token)
          }} onPlace={(label, color, image) => selectTool({ type: 'place', label, color, image })} />
          {gridEnabled && (manager || layers.tokens.some(canMove)) && <TokenSnap value={snap} change={changeSnap} />}
        </>}
        {context === 'details' && selected && <>
          <MapTokenDetails key={selected.id} token={selected} pending={pending || dragging} save={manager ? save : undefined} members={members} imageActions={imageActions} />
          <MapTokenActions key={`actions-${selected.id}`} pending={busy} manager={manager} movable={canMove(selected)}
            onMove={() => selectTool({ type: 'move', tokenId: selected.id })} onLocate={() => locateToken(selected)} onDelete={async () => {
              if (await save('DELETE', `/tokens/${selected.id}`)) {
                setTokenId(null)
                setPanel('tokens')
                selectTool(null)
              }
            }} />
          {gridEnabled && canMove(selected) && <TokenSnap value={snap} change={changeSnap} />}
        </>}
        {context === 'annotations' && layers && (activeTool?.type === 'annotate'
          ? <div className="map-draft-actions"><MapAnnotationActions tool={activeTool} disabled={busy}
              onUndo={() => setTool({ ...activeTool, points: activeTool.points.slice(0, -1) })}
              onSave={async () => {
                const { kind, label, points } = activeTool
                if (await save('POST', '/annotations', { kind, label, points })) selectTool(null)
              }} /><button type="button" className="button subtle" disabled={busy} onClick={() => selectTool(null)}>取消标绘</button></div>
          : <MapAnnotationEditor annotations={layers.annotations ?? []} disabled={busy} onStart={selectTool}
              onDelete={id => void save('DELETE', `/annotations/${id}`)} />)}
        {context === 'encounter' && layers && <MapTokenInspector tokens={layers.tokens} members={members} imageActions={imageActions} selectedId={selected?.id ?? null}
          pending={pending || dragging} save={manager ? save : undefined}
          onSelect={id => {
            setTokenId(id)
            const token = layers.tokens.find(item => item.id === id)
            if (token) locateToken(token)
          }} />}
        {context === 'measure' && <MapMeasureControls measure={measure} image={image} cellSize={measureCell} onExit={() => choose('select')} />}
      </div>
    </aside>}
    <div className="map-stage">
    {error && <p className="map-action-error" role="alert">{error}</p>}
    <div ref={canvas} className="map-viewer-canvas" role="region" tabIndex={0} aria-label="地图画布" aria-describedby={help}
      data-dragging={dragging} data-loaded={!!fit} data-tool={activeTool?.type} onKeyDown={keyboard}
      onClick={event => {
        if (suppressClick.current) return
        if (activeTool) void useTool(point(event.clientX, event.clientY))
        else if (context === 'details' && !pending) choose('select')
      }}
      onPointerDown={startDrag} onPointerMove={moveDrag}
      onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
      {!loadFailed && <div className="map-viewer-plane" style={{
          width: image ? image.width * fit : 0,
          height: image ? image.height * fit : 0,
          transform: `translate(-50%, -50%) translate(${display.x}px, ${display.y}px) scale(${display.zoom})`,
        }}>
        <img src={url} alt={name} draggable={false}
          onLoad={event => setImage({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
          onError={() => {
            setImage(null)
            setLoadFailed(true)
          }} />
        {image && visibleGrid && <svg className="map-layer-lines" viewBox={`0 0 ${image.width} ${image.height}`} aria-hidden="true">
          <MapGridLines grid={visibleGrid} />
        </svg>}
        {fit > 0 && layers?.tokens.map(sceneToken => {
          const token = layers.encounterEnabled === false && sceneToken.activeRound != null ? { ...sceneToken, activeRound: null } : sceneToken
          const position = tokenPreview?.id === token.id ? tokenPreview : token
          const style = { ...tokenFootprintStyle(token, (renderedGrid?.cellSize ?? 64) * fit * display.zoom), left: `${position.x * 100}%`, top: `${position.y * 100}%`, transform: `translate(-50%, -50%) scale(${1 / display.zoom})` }
          const covered = !manager && layers.annotations?.some(({ kind, points }) => kind === 'fog' && points.length === 2 &&
            position.x >= Math.min(points[0].x, points[1].x) && position.x <= Math.max(points[0].x, points[1].x) &&
            position.y >= Math.min(points[0].y, points[1].y) && position.y <= Math.max(points[0].y, points[1].y))
          return !covered && !activeTool && (advanced || canMove(token)) ? <button key={token.id} className="map-token" type="button" style={style}
            data-color={token.color} data-moving={tokenPreview?.id === token.id} aria-pressed={selected?.id === token.id}
            data-movable={canMove(token)} onPointerDown={event => startTokenDrag(event, token)}
            onClick={event => {
              event.stopPropagation()
              if (!pending) inspect(token)
            }}><MapTokenFace token={token} /></button>
            : <span key={token.id} className="map-token" data-color={token.color} style={style}><MapTokenFace token={token} /></span>
        })}
        {image && layers && <AnnotationLayer annotations={layers.annotations ?? []} draft={activeTool?.type === 'annotate' ? activeTool : null}
          image={image} scale={fit * display.zoom} canManage={manager} />}
        {activeTool?.type === 'measure' && <MapMeasureLayer measure={measure} image={image} cellSize={measureCell} scale={fit * display.zoom} />}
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
    <footer className="map-stage-footer">
      <details className="map-key-help"><summary aria-label="操作说明" title="操作说明"><Keyboard size={17} /></summary>
        <div className="map-key-popover"><strong>地图操作</strong><p>拖动或方向键平移，滚轮或双指缩放。</p>
          <ul>{mapTools.filter(tool => available(tool.id)).map(tool => <li key={tool.id}>{tool.name}<kbd>{tool.key}</kbd></li>)}
            <li>适应窗口<kbd>0</kbd></li><li>中心取点<kbd>Enter</kbd></li><li>退出工具<kbd>Esc</kbd></li></ul>
        </div>
      </details>
      <p id={help} className="map-viewer-help" role="status">{hint}</p>
      {(activeTool?.type === 'ping' || activeTool?.type === 'place' || activeTool?.type === 'move') &&
        <button type="button" className="map-cancel-tool" disabled={busy} onClick={() => selectTool(null)}>取消</button>}
      <div className="map-zoom-controls" role="group" aria-label="地图缩放">
        <button type="button" className="icon-button" aria-label="缩小" title="缩小 (-)" disabled={!fit || dragging || view.zoom <= minZoom} onClick={() => updateView(1 / 1.25)}><Minus size={16} /></button>
        <output aria-label="缩放比例">{fit ? `${Math.max(1, Math.round(fit * display.zoom * 100))}%` : '—'}</output>
        <button type="button" className="icon-button" aria-label="放大" title="放大 (+)" disabled={!fit || dragging || view.zoom >= maxZoom} onClick={() => updateView(1.25)}><Plus size={16} /></button>
        <button type="button" className="icon-button" disabled={!fit || dragging} aria-label="适应窗口" onClick={() => setView(fitted)} title="适应窗口 (0)"><Focus size={17} /></button>
      </div>
    </footer>
    </div>
  </div>
}

function changeView(current: View, factor: number, from: Point, to: Point, image: Size, viewport: Size, fit: number, maxZoom: number) {
  const visible = constrain(current, image, viewport, fit)
  const zoom = Math.min(maxZoom, Math.max(minZoom, current.zoom * factor))
  const ratio = zoom / current.zoom
  return constrain({
    zoom,
    x: to.x + (visible.x - from.x) * ratio,
    y: to.y + (visible.y - from.y) * ratio,
  }, image, viewport, fit)
}
