export type GridMode = 'off' | 'embedded' | 'overlay'

export function MapGridModeField({ value, disabled, allowEmbedded = true, onChange }: {
  value?: GridMode
  disabled?: boolean
  allowEmbedded?: boolean
  onChange?: (mode: GridMode) => void
}) {
  return <label className="field map-grid-field"><span>网格模式</span>
    <select name="gridMode" value={value} disabled={disabled} onChange={event => onChange?.(event.target.value as GridMode)}>
      <option value="off">无网格</option>
      {allowEmbedded && <option value="embedded">底图自带网格</option>}
      <option value="overlay">叠加网格</option>
    </select>
  </label>
}
