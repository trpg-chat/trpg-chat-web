import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, Circle, Route, SlidersHorizontal, Square, Trash2, Undo2, X } from 'lucide-react'
import { conePath, rayCorners, routeDistance, type DistanceRule } from './mapMeasureGeometry'
import './MapMeasure.css'

type Point = { x: number; y: number }
type Size = { width: number; height: number }
const modes = {
  route: { label: '路线', name: '路线测距', icon: Route },
  circle: { label: '圆形', name: '圆形范围', icon: Circle },
  cone: { label: '锥形', name: '锥形范围', icon: ConeIcon },
  ray: { label: '直线', name: '直线范围', icon: ArrowUpRight },
  rect: { label: '矩形', name: '矩形范围', icon: Square },
}
type Mode = keyof typeof modes
const units = { cell: '格', foot: '英尺', meter: '米', pixel: '像素' }
type Unit = keyof typeof units
const rules = { straight: '直线距离', equal: '斜向一格', alternating: '斜向交替 1 / 2 格' }
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })

function ConeIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M4 20 9 3a18 18 0 0 1 12 12Z" /></svg>
}

export function useMapMeasure() {
  const [mode, setMode] = useState<Mode>('route')
  const [rule, setRule] = useState<DistanceRule>('straight')
  const [unit, setUnit] = useState<Unit>('cell')
  const [unitLength, setUnitLength] = useState('5')
  const [angle, setAngle] = useState(60)
  const [rayWidth, setRayWidth] = useState(1)
  const [points, setPoints] = useState<Point[]>([])
  function clear() { setPoints([]) }
  function addPoint(point: Point) {
    setPoints(current => {
      const last = current.at(-1)
      if (last?.x === point.x && last.y === point.y) return current
      if (mode !== 'route' && current.length) return [current[0], point]
      return [...current, point]
    })
  }
  function changeMode(next: Mode) {
    if (next === mode) return
    setMode(next)
    clear()
  }
  function changeUnit(next: Unit) {
    setUnit(next)
    setUnitLength(next === 'meter' ? '1.5' : '5')
  }
  return {
    points, addPoint, clear, undo: () => setPoints(current => current.slice(0, -1)),
    mode, changeMode, rule, setRule, unit, changeUnit, unitLength, setUnitLength, angle, setAngle, rayWidth, setRayWidth,
  }
}

type Measure = ReturnType<typeof useMapMeasure>
type Props = { measure: Measure; image: Size | null; cellSize?: number }

function imagePoints(points: Point[], image: Size | null) {
  return image ? points.map(p => ({ x: p.x * image.width, y: p.y * image.height })) : []
}

function pointList(points: Point[]) {
  return points.map(p => `${p.x},${p.y}`).join(' ')
}

type Reading = { value: string; caption?: string; detail?: string }

function report(measure: Measure, points: Point[], cellSize?: number): Reading {
  const [a, b] = points
  if (!a) return { value: measure.mode === 'circle' ? '点选地图上的圆心' : measure.mode === 'rect' ? '点选矩形的第一个角' : '点选地图上的起点' }
  if (!b) return { value: measure.mode === 'route' ? '点选下一个路径点' : measure.mode === 'rect' ? '点选另一个对角' : '点选范围边缘' }
  const unit = cellSize ? measure.unit : 'pixel'
  const unitLength = unit === 'foot' || unit === 'meter' ? Number(measure.unitLength) : 1
  if (!Number.isFinite(unitLength) || unitLength <= 0) return { value: '请在测量设置中填写每格距离' }
  function format(pixels: number) {
    const value = unit === 'pixel' ? pixels : pixels / cellSize! * unitLength
    return `${number.format(value)} ${units[unit]}`
  }
  const dx = Math.abs(b.x - a.x)
  const dy = Math.abs(b.y - a.y)
  const radius = Math.hypot(dx, dy)
  switch (measure.mode) {
    case 'route': return { caption: '总长', value: format(routeDistance(points, measure.rule, cellSize)), detail: `${points.length - 1} 段` }
    case 'circle': return { caption: '半径', value: format(radius), detail: `直径 ${format(radius * 2)}` }
    case 'cone': return { caption: '半径', value: format(radius), detail: `张角 ${measure.angle}°` }
    case 'ray': return { caption: '长度', value: format(radius), detail: `宽度 ${format(measure.rayWidth * (cellSize ?? 32))}` }
    case 'rect': return { caption: '宽 × 高', value: `${format(dx)} × ${format(dy)}` }
  }
}

export function MapMeasureControls({ measure, image, cellSize, onExit }: Props & { onExit: () => void }) {
  const physicalUnit = cellSize && (measure.unit === 'foot' || measure.unit === 'meter')
  const reading = report(measure, imagePoints(measure.points, image), cellSize)
  const hasSettings = !!cellSize || measure.mode === 'cone' || measure.mode === 'ray'
  return <section className="map-measure-controls" aria-label="本地测距与范围">
    <div className="map-measure-modes" role="group" aria-label="测量形状">
      {(Object.keys(modes) as Mode[]).map(mode => {
        const { label, name, icon: Icon } = modes[mode]
        return <button type="button" key={mode} className="map-measure-mode" aria-label={name} title={name}
          aria-pressed={measure.mode === mode} onClick={() => measure.changeMode(mode)}>
          <Icon size={18} aria-hidden="true" /><span>{label}</span>
        </button>
      })}
    </div>
    <div className="map-measure-result">
      <output aria-live="polite" aria-atomic="true" data-ready={!!reading.caption}>
        {reading.caption && <span>{reading.caption} </span>}
        <strong>{reading.value}</strong>
        {reading.detail && <small> · {reading.detail}</small>}
      </output>
    </div>
    {hasSettings && <details className="map-measure-settings">
      <summary><SlidersHorizontal size={14} aria-hidden="true" />测量设置<ChevronDown size={14} aria-hidden="true" /></summary>
      <div className="map-measure-options">
        {measure.mode === 'route' && !!cellSize && <label>算法<select value={measure.rule} onChange={e => measure.setRule(e.target.value as DistanceRule)}>
          {Object.entries(rules).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>}
        {measure.mode === 'cone' && <label>张角<select value={measure.angle} onChange={e => measure.setAngle(Number(e.target.value))}>
          {[30, 45, 53.13, 60, 90, 120, 180].map(angle => <option key={angle} value={angle}>{angle}°</option>)}
        </select></label>}
        {measure.mode === 'ray' && <label>宽度<select value={measure.rayWidth} onChange={e => measure.setRayWidth(Number(e.target.value))}>
          {[0.5, 1, 2, 3, 4].map(width => <option key={width} value={width}>{cellSize ? `${width} 格` : `${width * 32} 像素`}</option>)}
        </select></label>}
        {!!cellSize && <label>单位<select value={measure.unit} onChange={e => measure.changeUnit(e.target.value as Unit)}>
          {Object.entries(units).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>}
        {!!physicalUnit && <label>每格{units[measure.unit]}数<input type="number" min="0.001" step="any" value={measure.unitLength}
          onChange={e => measure.setUnitLength(e.target.value)} /></label>}
      </div>
    </details>}
    <div className="map-measure-actions">
      <button type="button" aria-label="撤销上一点" title="撤销上一点" disabled={!measure.points.length} onClick={measure.undo}><Undo2 size={15} aria-hidden="true" />撤销</button>
      <button type="button" disabled={!measure.points.length} onClick={measure.clear}><Trash2 size={14} aria-hidden="true" />清空</button>
      <button type="button" onClick={onExit}><X size={15} aria-hidden="true" />退出工具</button>
    </div>
  </section>
}

export function MapMeasureLayer({ measure, image, cellSize, scale }: Props & { scale: number }) {
  const layer = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<Point | null>(null)
  const anchor = measure.points.length === 1 ? measure.points[0] : undefined
  useLayoutEffect(() => {
    const svg = layer.current
    const canvas = svg?.closest<HTMLElement>('.map-viewer-canvas')
    if (!anchor || !svg || !canvas) return
    const origin = anchor
    let mouse: Point | null = null
    let frame = 0
    function update() {
      frame = 0
      if (!mouse || !svg) return
      const rect = svg.getBoundingClientRect()
      const x = mouse.x - rect.left
      const y = mouse.y - rect.top
      if (!rect.width || !rect.height || x < 0 || x > rect.width || y < 0 || y > rect.height
        || Math.hypot(x - origin.x * rect.width, y - origin.y * rect.height) < 2) {
        setHover(null)
      } else {
        setHover({ x: x / rect.width, y: y / rect.height })
      }
    }
    function schedule() { if (mouse && !frame) frame = requestAnimationFrame(update) }
    function clear() {
      mouse = null
      cancelAnimationFrame(frame)
      frame = 0
      setHover(null)
    }
    function move(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || event.buttons) {
        clear()
        return
      }
      // A click commits integer CSS pixels even when pointermove reports subpixels.
      mouse = { x: Math.floor(event.clientX), y: Math.floor(event.clientY) }
      schedule()
    }
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerdown', clear)
    canvas.addEventListener('pointerleave', clear)
    canvas.addEventListener('pointercancel', clear)
    canvas.addEventListener('wheel', schedule, { passive: true })
    canvas.addEventListener('keydown', schedule)
    return () => {
      clear()
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerdown', clear)
      canvas.removeEventListener('pointerleave', clear)
      canvas.removeEventListener('pointercancel', clear)
      canvas.removeEventListener('wheel', schedule)
      canvas.removeEventListener('keydown', schedule)
    }
  }, [anchor])
  if (!image || !scale || !measure.points.length) return null
  const preview = !!anchor && !!hover
  const points = imagePoints(preview ? [anchor, hover] : measure.points, image)
  const [a, b] = points
  const reading = report(measure, points, cellSize)
  return <svg ref={layer} className="map-layer-lines map-measure-layer" data-preview={preview}
    viewBox={`0 0 ${image.width} ${image.height}`} aria-hidden="true">
    {b && <g className="map-measure-area">
      {measure.mode === 'circle' && <circle cx={a.x} cy={a.y} r={Math.hypot(b.x - a.x, b.y - a.y)} />}
      {measure.mode === 'cone' && <path d={conePath(a, b, measure.angle)} />}
      {measure.mode === 'ray' && <polygon points={pointList(rayCorners(a, b, measure.rayWidth * (cellSize ?? 32)))} />}
      {measure.mode === 'rect' && <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(b.x - a.x)} height={Math.abs(b.y - a.y)} />}
    </g>}
    {b && <polyline className={measure.mode === 'route' ? 'map-measure-route' : 'map-measure-axis'} points={pointList(points)} />}
    {points.map((p, i) => <circle className="map-measure-point" key={i} cx={p.x} cy={p.y} r={4 / scale} />)}
    {b && reading.caption && <MeasureLabel end={points[points.length - 1]} scale={scale}
      text={reading.caption === '宽 × 高' ? reading.value : `${reading.caption} ${reading.value}`} />}
  </svg>
}

function MeasureLabel({ end, scale, text }: { end: Point; scale: number; text: string }) {
  const ref = useRef<SVGGElement>(null)
  const textRef = useRef<SVGTextElement>(null)
  const background = useRef<SVGRectElement>(null)
  useLayoutEffect(() => {
    const element = ref.current
    const layer = element?.ownerSVGElement
    const viewport = layer?.closest('.map-viewer-canvas')?.getBoundingClientRect()
    if (!element || !layer || !viewport || !textRef.current || !background.current) return
    const bounds = layer.getBoundingClientRect()
    const left = Math.max(bounds.left, viewport.left) + 3
    const right = Math.min(bounds.right, viewport.right) - 3
    const top = Math.max(bounds.top, viewport.top) + 3
    const bottom = Math.min(bounds.bottom, viewport.bottom) - 3
    const x = bounds.left + end.x * scale
    const y = bounds.top + end.y * scale
    element.style.visibility = x < left - 4 || x > right + 4 || y < top - 4 || y > bottom + 4 ? 'hidden' : 'visible'
    const width = Math.ceil(textRef.current.getComputedTextLength()) + 16
    const height = 24
    const labelScale = Math.max(0, Math.min(1, (right - left) / width, (bottom - top) / height))
    const w = width * labelScale
    const h = height * labelScale
    const targetX = x + 9 + w <= right ? x + 9 : x - w - 9
    const targetY = y - h - 8 >= top ? y - h - 8 : y + 8
    const labelX = Math.max(left, Math.min(right - w, targetX)) - bounds.left
    const labelY = Math.max(top, Math.min(bottom - h, targetY)) - bounds.top
    background.current.setAttribute('width', String(width))
    element.setAttribute('transform', `translate(${labelX / scale},${labelY / scale}) scale(${labelScale / scale})`)
  })
  return <g className="map-measure-label" ref={ref}>
    <rect ref={background} height="24" rx="5" />
    <text ref={textRef} x="8" y="16">{text}</text>
  </g>
}
