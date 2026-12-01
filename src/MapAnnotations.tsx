import { useState } from 'react'
import './MapAnnotations.css'

const types = { pin: '地点', route: '路线', fog: '遮罩' } as const
type Kind = keyof typeof types
type Point = { x: number; y: number }
type Geometry = { kind: Kind; label: string; points: Point[] }
export type MapAnnotation = Geometry & { id: number }
export type AnnotationTool = Geometry & { type: 'annotate' }

export function annotationPointLimit(kind: Kind) {
  return { pin: 1, route: 64, fog: 2 }[kind]
}

export function MapAnnotationEditor({ annotations, disabled, onStart, onDelete }: {
  annotations: MapAnnotation[]
  disabled: boolean
  onStart: (tool: AnnotationTool) => void
  onDelete: (id: number) => void
}) {
  const [kind, setKind] = useState<Kind>('pin')
  const [label, setLabel] = useState('')
  const [id, setId] = useState<number | null>(null)
  const selected = annotations.find(entry => entry.id === id)
  return <>
    <form onSubmit={event => {
      event.preventDefault()
      if (kind !== 'pin' || label.trim()) onStart({ type: 'annotate', kind, label: label.trim() || types[kind], points: [] })
    }}>
      <label>标绘类型<select value={kind} disabled={disabled} onChange={event => setKind(event.target.value as Kind)}>
        <option value="pin">地点标注</option><option value="route">路线</option><option value="fog">矩形遮罩</option>
      </select></label>
      <label>标绘名称<input maxLength={40} value={label} required={kind === 'pin'} disabled={disabled}
        placeholder={kind === 'pin' ? '例如：钟楼入口' : '选填'} onChange={event => setLabel(event.target.value)} /></label>
      <button className="button subtle" disabled={disabled || annotations.length >= 100 || (kind === 'pin' && !label.trim())}>开始标绘</button>
    </form>
    {!!annotations.length && <div className="map-editor-tokens">
      <label>已有标绘<select value={selected?.id ?? ''} disabled={disabled} onChange={event => setId(Number(event.target.value) || null)}>
        <option value="">选择标绘</option>
        {annotations.map(entry => <option key={entry.id} value={entry.id}>{types[entry.kind]} · {entry.label} (#{entry.id})</option>)}
      </select></label>
      <button type="button" className="button subtle" disabled={disabled || !selected}
        onClick={() => selected && onDelete(selected.id)}>{selected?.kind === 'fog' ? '揭开遮罩' : '删除标绘'}</button>
    </div>}
  </>
}

export function MapAnnotationActions({ tool, disabled, onUndo, onSave }: {
  tool: AnnotationTool
  disabled: boolean
  onUndo: () => void
  onSave: () => void
}) {
  const { points, kind } = tool
  const ready = points.length >= (kind === 'pin' ? 1 : 2)
  const flatFog = kind === 'fog' && ready && (points[0].x === points[1].x || points[0].y === points[1].y)
  const hint = kind === 'route'
    ? ready ? `已选 ${points.length} 个点，${points.length === 64 ? '可保存路线' : '可继续点选或保存'}` : '依次选择路线的起点和途经点'
    : flatFog ? '两个对角须有宽度和高度，请撤销末点重选'
    : ready ? '位置已选，可保存标绘' : kind === 'pin' ? '选择地点位置' : points.length ? '选择遮罩的另一个对角' : '选择遮罩的第一个角'
  return <>
    <output aria-live="polite">{tool.label} · {hint}</output>
    <button type="button" className="button subtle" disabled={disabled || !points.length} onClick={onUndo}>撤销末点</button>
    <button type="button" className="button subtle" disabled={disabled || !ready || flatFog} onClick={onSave}>保存标绘</button>
  </>
}

export function AnnotationLayer({ annotations, draft, image, scale, canManage }: {
  annotations: MapAnnotation[]
  draft?: AnnotationTool | null
  image: { width: number; height: number }
  scale: number
  canManage: boolean
}) {
  if (scale <= 0 || (!annotations.length && !draft?.points.length)) return null

  function render(entry: Geometry, preview: boolean, key: string | number) {
    const points = entry.points.map(point => ({ x: point.x * image.width, y: point.y * image.height }))
    const first = points[0]
    if (!first) return null
    const last = points[points.length - 1]
    const fog = entry.kind === 'fog'
    const showLabel = !fog || canManage
    const labelOnLeft = first.x > image.width / 2
    return <g key={key} data-preview={preview} className={`map-annotation map-annotation-${entry.kind}`}>
      <title>{showLabel ? entry.label : '遮罩'}</title>
      {fog && points.length === 2 && <rect x={Math.min(first.x, last.x)} y={Math.min(first.y, last.y)}
        width={Math.abs(last.x - first.x)} height={Math.abs(last.y - first.y)}
        className={canManage ? 'map-fog-managed' : 'map-fog-covered'} vectorEffect="non-scaling-stroke" />}
      {entry.kind === 'route' && <polyline points={points.map(p => `${p.x},${p.y}`).join(' ')}
        vectorEffect="non-scaling-stroke" />}
      {!fog || preview ? <circle cx={first.x} cy={first.y} r={(entry.kind === 'pin' ? 5 : 3) / scale} vectorEffect="non-scaling-stroke" /> : null}
      {entry.kind === 'route' && points.length > 1 && <circle cx={last.x} cy={last.y} r={3 / scale} vectorEffect="non-scaling-stroke" />}
      {showLabel && <text x={first.x + (labelOnLeft ? -9 : 9) / scale} y={first.y + (first.y < image.height / 2 ? 14 : -8) / scale}
        textAnchor={labelOnLeft ? 'end' : 'start'} fontSize={12 / scale} strokeWidth={3 / scale}>{entry.label}</text>}
    </g>
  }

  return <svg className="map-annotations" viewBox={`0 0 ${image.width} ${image.height}`} aria-label="共享地图标绘" role="img">
    {annotations.filter(entry => entry.kind !== 'fog').map(entry => render(entry, false, entry.id))}
    {annotations.filter(entry => entry.kind === 'fog').map(entry => render(entry, false, entry.id))}
    {draft && render(draft, true, 'draft')}
  </svg>
}
