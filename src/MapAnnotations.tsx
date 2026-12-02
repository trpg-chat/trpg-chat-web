import { Check, Eye, MapPin, PencilLine, Route, SquareDashed, Trash2, Undo2 } from 'lucide-react'
import { useId, useState } from 'react'
import './MapAnnotations.css'

const types = { pin: '地点', route: '路线', fog: '遮罩' } as const
const icons = { pin: MapPin, route: Route, fog: SquareDashed } as const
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
  const group = useId()
  return <div className="map-mark-editor">
    <form className="map-mark-form" onSubmit={event => {
      event.preventDefault()
      if (kind !== 'pin' || label.trim()) onStart({ type: 'annotate', kind, label: label.trim() || types[kind], points: [] })
    }}>
      <fieldset className="map-mark-types" disabled={disabled}>
        <legend>标绘类型</legend>
        <div>
          {(Object.keys(types) as Kind[]).map(value => {
            const Icon = icons[value]
            return <label key={value}>
              <input type="radio" name={group} value={value} checked={kind === value} onChange={() => setKind(value)} />
              <span><Icon size={18} strokeWidth={1.7} aria-hidden="true" />{types[value]}</span>
            </label>
          })}
        </div>
      </fieldset>
      <label className="map-mark-name">标绘名称
        <input maxLength={40} value={label} required={kind === 'pin'} disabled={disabled}
          placeholder={kind === 'pin' ? '输入地点名称' : kind === 'route' ? '路线名称（选填）' : '区域名称（选填）'}
          onChange={event => setLabel(event.target.value)} />
      </label>
      <button className="map-mark-start" disabled={disabled || annotations.length >= 100 || (kind === 'pin' && !label.trim())}>
        <PencilLine size={15} aria-hidden="true" />开始标绘
      </button>
    </form>
    <section className="map-mark-library" aria-label="已有标绘">
      <h4>已有标绘 <small>{annotations.length} / 100</small></h4>
      {!annotations.length ? <p>尚无标绘</p> : <ul>
        {annotations.map(entry => {
          const Icon = icons[entry.kind]
          const repeated = annotations.some(other => other.id !== entry.id && other.kind === entry.kind && other.label === entry.label)
          const action = entry.kind === 'fog' ? '揭开遮罩' : '删除标绘'
          const ActionIcon = entry.kind === 'fog' ? Eye : Trash2
          return <li key={entry.id}>
            <span className="map-mark-glyph" data-kind={entry.kind}><Icon size={15} aria-hidden="true" /></span>
            <span className="map-mark-entry"><strong title={entry.label}>{entry.label}</strong>
              <small>{entry.kind === 'route' ? `路线 · ${entry.points.length} 个点` : entry.kind === 'fog' ? '矩形遮罩' : '地点'}{repeated && ` · #${entry.id}`}</small>
            </span>
            <button type="button" className="map-mark-remove" disabled={disabled} data-kind={entry.kind}
              aria-label={`${action}「${entry.label}」 #${entry.id}`} title={action} onClick={() => onDelete(entry.id)}>
              <ActionIcon size={15} aria-hidden="true" />{entry.kind === 'fog' ? '揭开' : '删除'}
            </button>
          </li>
        })}
      </ul>}
    </section>
  </div>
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
    ? ready ? (points.length === annotationPointLimit(kind) ? '已选满 64 个点，可保存路线' : '可继续添加途经点，或保存路线') : points.length ? '点选下一处途经点' : '点选路线起点'
    : flatFog ? '两个角须构成矩形，撤销末点可重选'
    : ready ? '位置已选定，可保存标绘' : kind === 'pin' ? '点选地点位置' : points.length ? '点选遮罩对角' : '点选遮罩的第一个角'
  const Icon = icons[kind]
  return <div className="map-mark-draft">
    <div className="map-mark-draft-text" role="status" aria-atomic="true"><Icon size={18} aria-hidden="true" />
      <div className="map-mark-hint"><strong>{tool.label}</strong><span>{hint}</span></div>
      <span className="map-mark-point-count" aria-label={`已选 ${points.length} 个点`}>{points.length} / {annotationPointLimit(kind)}</span>
    </div>
    <div className="map-mark-draft-actions">
      <button type="button" disabled={disabled || !points.length} onClick={onUndo}><Undo2 size={15} aria-hidden="true" />撤销末点</button>
      <button type="button" disabled={disabled || !ready || flatFog} onClick={onSave}><Check size={16} aria-hidden="true" />保存标绘</button>
    </div>
  </div>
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
