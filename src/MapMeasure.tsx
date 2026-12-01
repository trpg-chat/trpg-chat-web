import { useState } from 'react'
import { conePath, rayCorners, routeDistance, type DistanceRule } from './mapMeasureGeometry'
import './MapMeasure.css'

type Point = { x: number; y: number }
type Size = { width: number; height: number }
const modes = { route: '路线测距', circle: '圆形范围', cone: '锥形范围', ray: '直线范围', rect: '矩形范围' }
type Mode = keyof typeof modes
const units = { cell: '格', foot: '英尺', meter: '米', pixel: '像素' }
type Unit = keyof typeof units
const rules = { straight: '直线距离', equal: '斜向一格', alternating: '斜向交替 1 / 2 格' }
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })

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

function report(measure: Measure, points: Point[], cellSize?: number) {
  const [a, b] = points
  if (!a) return measure.mode === 'circle' ? '选择圆心' : measure.mode === 'rect' ? '选择矩形的第一个角' : '选择起点'
  if (!b) return measure.mode === 'route' ? '选择下一个路径点' : measure.mode === 'rect' ? '选择对角' : '选择范围边缘'
  const unit = cellSize ? measure.unit : 'pixel'
  const unitLength = unit === 'foot' || unit === 'meter' ? Number(measure.unitLength) : 1
  if (!Number.isFinite(unitLength) || unitLength <= 0) return '请输入有效的每格距离'
  function format(pixels: number) {
    const value = unit === 'pixel' ? pixels : pixels / cellSize! * unitLength
    return `${number.format(value)} ${units[unit]}`
  }
  const dx = Math.abs(b.x - a.x)
  const dy = Math.abs(b.y - a.y)
  const radius = Math.hypot(dx, dy)
  switch (measure.mode) {
    case 'route': return `总长 ${format(routeDistance(points, measure.rule, cellSize))} · ${points.length - 1} 段`
    case 'circle': return `半径 ${format(radius)} · 直径 ${format(radius * 2)}`
    case 'cone': return `半径 ${format(radius)} · 张角 ${measure.angle}°`
    case 'ray': return `长度 ${format(radius)} · 宽度 ${format(measure.rayWidth * (cellSize ?? 32))}`
    case 'rect': return `宽 ${format(dx)} × 高 ${format(dy)}`
  }
}

export function MapMeasureControls({ measure, image, cellSize, onExit }: Props & { onExit: () => void }) {
  const physicalUnit = cellSize && (measure.unit === 'foot' || measure.unit === 'meter')
  return <section className="map-measure-controls" aria-label="本地测距与范围">
    <div className="map-measure-options">
      <label>工具<select value={measure.mode} onChange={e => measure.changeMode(e.target.value as Mode)}>
        {Object.entries(modes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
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
    <div className="map-measure-result">
      <output aria-live="polite">{report(measure, imagePoints(measure.points, image), cellSize)}</output>
      <div className="map-tool-actions">
        <button type="button" className="button subtle" disabled={!measure.points.length} onClick={measure.undo}>撤销上一点</button>
        <button type="button" className="button subtle" disabled={!measure.points.length} onClick={measure.clear}>清空</button>
        <button type="button" className="button subtle" onClick={onExit}>退出工具</button>
      </div>
    </div>
  </section>
}

export function MapMeasureLayer({ measure, image, cellSize, scale }: Props & { scale: number }) {
  if (!image || !scale || !measure.points.length) return null
  const points = imagePoints(measure.points, image)
  const [a, b] = points
  return <svg className="map-layer-lines map-measure-layer" viewBox={`0 0 ${image.width} ${image.height}`} aria-hidden="true">
    {b && <g className="map-measure-area">
      {measure.mode === 'circle' && <circle cx={a.x} cy={a.y} r={Math.hypot(b.x - a.x, b.y - a.y)} />}
      {measure.mode === 'cone' && <path d={conePath(a, b, measure.angle)} />}
      {measure.mode === 'ray' && <polygon points={pointList(rayCorners(a, b, measure.rayWidth * (cellSize ?? 32)))} />}
      {measure.mode === 'rect' && <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(b.x - a.x)} height={Math.abs(b.y - a.y)} />}
    </g>}
    {b && <polyline className={measure.mode === 'route' ? 'map-measure-route' : 'map-measure-axis'} points={pointList(points)} />}
    {points.map((p, i) => <circle className="map-measure-point" key={i} cx={p.x} cy={p.y} r={4 / scale} />)}
  </svg>
}
