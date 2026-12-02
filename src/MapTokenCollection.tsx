import { ChevronRight, Crosshair, Magnet, Move, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { checkTokenFile, TokenPortrait, tokenColors, type MapToken, type TokenColor } from './MapTokenInspector'

export function TokenSnap({ value, change }: { value: boolean; change: (value: boolean) => void }) {
  return <label className="map-snap-setting"><Magnet size={16} aria-hidden="true" />
    <span>棋子吸附网格<small>仅用于你在这张图上放置和移动棋子</small></span>
    <input aria-label="棋子吸附网格" type="checkbox" checked={value} onChange={event => change(event.target.checked)} /></label>
}

export function MapTokenCollection({ tokens, manager, disabled, userId, canUploadImages, onSelect, onPlace }: {
  tokens: MapToken[]; manager: boolean; disabled: boolean; userId: number; canUploadImages?: boolean
  onSelect: (token: MapToken) => void; onPlace: (label: string, color: TokenColor, image?: File) => void
}) {
  const [creating, setCreating] = useState(tokens.length === 0)
  const [label, setLabel] = useState('')
  const [color, setColor] = useState<TokenColor>('blue')
  return <div className="map-token-collection">
    {manager && <button type="button" className="map-add-token" disabled={disabled} aria-expanded={creating}
      onClick={() => setCreating(!creating)}><Plus size={16} />添加棋子</button>}
    {manager && creating && <form className="map-token-create" onSubmit={event => {
      event.preventDefault()
      if (label.trim()) {
        const image = new FormData(event.currentTarget).get('tokenImage')
        onPlace(label.trim(), color, image instanceof File && image.size ? image : undefined)
        setCreating(false)
      }
    }}>
      <label>棋子名称<input value={label} required maxLength={40} disabled={disabled}
        onChange={event => setLabel(event.target.value)} /></label>
      {canUploadImages && <label>棋子 PNG（可选）<input name="tokenImage" type="file" accept="image/png,.png" disabled={disabled}
        onChange={event => {
          const input = event.currentTarget
          const file = input.files?.[0]
          input.setCustomValidity(file ? checkTokenFile(file) : '')
          if (file && !input.validity.valid) input.reportValidity()
          if (file && !label.trim() && input.validity.valid) setLabel(file.name.replace(/\.png$/i,'').slice(0,40))
        }} /></label>}
      <fieldset><legend>颜色</legend>{Object.entries(tokenColors).map(([key, name]) =>
        <label key={key} className="map-color-choice" data-token-color={key} title={name}>
          <input type="radio" name="new-map-token-color" aria-label={name} checked={key === color} disabled={disabled}
            onChange={() => setColor(key as TokenColor)} /><span aria-hidden="true" />
        </label>)}</fieldset>
      <button className="button primary" disabled={disabled || !label.trim()}>在地图上放置</button>
    </form>}
    {tokens.length > 0 ? <ul className="map-piece-list" aria-label="场景棋子">
      {tokens.map(token => <li key={token.id}><button type="button" disabled={disabled} onClick={() => onSelect(token)}>
        {token.imageUrl ? <span className="map-token-thumb" data-token-color={token.color} aria-hidden="true"><TokenPortrait token={token} /></span>
          : <span className="map-piece-dot" data-token-color={token.color} aria-hidden="true" />}
        <span className="map-piece-list-name">{token.label}{token.controllerId === userId && <small>我控制的棋子</small>}</span>
        <ChevronRight size={15} aria-hidden="true" />
      </button></li>)}
    </ul> : <p className="map-panel-empty">场景中还没有棋子。</p>}
  </div>
}

export function MapTokenActions({ movable, manager, pending, onMove, onLocate, onDelete }: {
  movable: boolean; manager: boolean; pending: boolean
  onMove: () => void; onLocate: () => void; onDelete: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  return <div className="map-piece-actions">
    <div className="map-piece-action-row">
      <button className="button subtle" type="button" disabled={pending} onClick={onLocate}><Crosshair size={15} />定位</button>
      {movable && <button className="button subtle" type="button" disabled={pending} onClick={onMove}><Move size={15} />移动</button>}
      {manager && <button type="button" className="icon-button" aria-label="删除棋子" title="删除棋子" aria-expanded={confirming}
        disabled={pending} onClick={() => setConfirming(!confirming)}><Trash2 size={15} /></button>}
    </div>
    {manager && confirming && <div className="map-piece-action-row">
      <button type="button" className="button danger" disabled={pending} onClick={onDelete}>确认删除棋子</button>
      <button type="button" className="button subtle" disabled={pending} onClick={() => setConfirming(false)}>取消</button>
    </div>}
  </div>
}
