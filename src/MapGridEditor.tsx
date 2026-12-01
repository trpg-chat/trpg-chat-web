import { Check, Move } from 'lucide-react'
import { type CSSProperties, type FormEvent } from 'react'
import './MapGridEditor.css'

type Grid = { cellSize: number; offsetX: number; offsetY: number; visible: boolean }

export function MapGridEditor({ grid, preview, dirty, disabled, aligning, onChange, onAlign, onSubmit }: {
  grid: Grid
  preview: Grid | null
  dirty: boolean
  disabled: boolean
  aligning: boolean
  onChange: (next: Grid) => void
  onAlign: (enabled: boolean) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const sizeValid = Number.isInteger(grid.cellSize) && grid.cellSize >= 8 && grid.cellSize <= 2000
  const offsetValid = [grid.offsetX, grid.offsetY].every(value => Number.isInteger(value) && value >= 0 && value < grid.cellSize)
  const sample = preview ?? grid
  const sampleStyle = {
    '--grid-shift-x': `${sample.offsetX / (sample.cellSize || 1) * 12}px`,
    '--grid-shift-y': `${sample.offsetY / (sample.cellSize || 1) * 12}px`,
  } as CSSProperties

  return <form className="map-grid-editor" onSubmit={onSubmit}>
    <label className="map-grid-visible">
      <span className="map-grid-swatch" aria-hidden="true" data-on={grid.visible} style={sampleStyle} />
      <span>显示网格</span>
      <input type="checkbox" checked={grid.visible} disabled={disabled} onChange={event => {
        if (!event.target.checked && aligning) onAlign(false)
        onChange({ ...grid, visible: event.target.checked })
      }} />
    </label>
    <div className="map-grid-fields">
      <label className="map-grid-field">每格边长
        <span className="map-grid-number">
          <input type="number" aria-label="每格边长（像素）" min={8} max={2000} step={1} value={grid.cellSize || ''}
            required disabled={disabled} onChange={event => onChange({ ...grid, cellSize: Number(event.target.value) })} />
          <span aria-hidden="true">px</span>
        </span>
      </label>
      <div className="map-grid-offset">
        {(['offsetX', 'offsetY'] as const).map(axis => <label key={axis} className="map-grid-field">
          {axis === 'offsetX' ? '横向偏移' : '纵向偏移'}
          <span className="map-grid-number">
            <input type="number" min={0} max={Math.max(0, grid.cellSize - 1)} step={1}
              value={sample[axis]} disabled={disabled} required onChange={event => onChange({ ...grid, [axis]: Number(event.target.value) })} />
            <span aria-hidden="true">px</span>
          </span>
        </label>)}
      </div>
    </div>
    {(!sizeValid || !offsetValid) && <p className="map-grid-validation" role="status">
      {!sizeValid ? '每格边长须为 8–2000 像素的整数' : `偏移须为 0–${grid.cellSize - 1} 像素的整数`}
    </p>}
    <div className="map-grid-actions">
      <button type="button" aria-pressed={aligning} disabled={disabled || !sizeValid} onClick={() => {
        if (!aligning && !grid.visible) onChange({ ...grid, visible: true })
        onAlign(!aligning)
      }}><Move size={15} aria-hidden="true" />拖动对齐</button>
      <button type="submit" disabled={disabled || !dirty || !sizeValid || !offsetValid}><Check size={16} aria-hidden="true" />保存网格</button>
    </div>
  </form>
}
