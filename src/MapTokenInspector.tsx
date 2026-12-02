import { ChevronRight, Flag, Pencil, Play, Shield, SkipForward, Square } from 'lucide-react'
import { useState, type CSSProperties, type FormEvent } from 'react'
import './MapTokenInspector.css'

export const tokenColors = { blue: '蓝色', green: '绿色', amber: '黄色', red: '红色', violet: '紫色' }
export type TokenColor = keyof typeof tokenColors
export type MapToken = {
  id: number; label: string; color: TokenColor; x: number; y: number
  sizeCells?: number
  statusText?: string; initiative?: number | null; activeRound?: number | null; profileVersion?: number
  controllerId?: number | null
  imageFileId?: number | null; imageUrl?: string
}
type Save = (method: 'PUT', path: string, body: object) => Promise<boolean>
type Controller = { id: number; name: string }
type ImageActions = { canUpload: boolean; change: (token: MapToken, file: File | null) => Promise<boolean> }
type DetailProps = { token: MapToken; pending: boolean; save?: Save; members?: Controller[]; imageActions?: ImageActions }

export function TokenPortrait({ token }: { token: MapToken }) {
  const [failed, setFailed] = useState<string>()
  return token.imageUrl && failed !== token.imageUrl
    ? <img src={token.imageUrl} className="map-token-art" alt="" draggable={false} onError={() => setFailed(token.imageUrl)} />
    : Array.from(token.label)[0]
}

export function checkTokenFile(file: File) {
  if (file.size === 0 || file.size > 8 * 1024 * 1024) return '棋子 PNG 大小须在 1 字节至 8 MiB 之间'
  if (file.type ? file.type !== 'image/png' : !/\.png$/i.test(file.name)) return '请选择 PNG 图片'
  return ''
}

export function tokenFootprintStyle(token: MapToken, screenCellSize: number): CSSProperties {
  if (!token.sizeCells || !screenCellSize) return {}
  const size = Math.max(2, screenCellSize * token.sizeCells)
  return { width: size, height: size, minWidth: 0, minHeight: 0, maxWidth: 'none', borderRadius: '50%', padding: 0 }
}

export function MapTokenFace({ token }: { token: MapToken }) {
  const glyph = Array.from(token.label)[0]
  const title = [token.label, token.activeRound && `第 ${token.activeRound} 轮行动中`, token.statusText].filter(Boolean).join(' · ')
  return <>
    {token.sizeCells != null && <span className="map-token-glyph" aria-hidden="true" title={title}><TokenPortrait token={token} /></span>}
    <span className="map-token-name" data-glyph-only={!token.imageUrl && token.sizeCells != null && glyph === token.label} title={title}>{token.label}</span>
    <span className="sr-only">{[token.statusText, token.activeRound && '行动中'].filter(Boolean).join('，')}</span>
    {!!token.activeRound && <Flag className="map-token-active" size={13} aria-hidden="true" />}
  </>
}

export function MapTokenInspector({ tokens, selectedId, onSelect, pending, save, members, imageActions }: {
  tokens: MapToken[]; selectedId: number | null; onSelect: (id: number) => void; pending: boolean; save?: Save
  members?: Controller[]
  imageActions?: ImageActions
}) {
  const ordered = tokens.filter(token => token.initiative != null)
    .sort((a, b) => b.initiative! - a.initiative! || a.id - b.id)
  const active = ordered.find(token => token.activeRound != null)
  const next = active && ordered.length > 1 ? ordered[(ordered.indexOf(active) + 1) % ordered.length] : undefined
  const selected = tokens.find(token => token.id === selectedId)
  const unranked = tokens.filter(token => token.initiative == null)
  function turn(action: 'start' | 'advance' | 'end') {
    void save?.('PUT', '/turn', { action, tokenId: active?.id ?? null, round: active?.activeRound ?? null })
  }
  return <section className="map-encounter" aria-label="遭遇管理">
    <header className="map-encounter-turn">
      <h3 aria-live="polite" aria-label={active ? `第 ${active.activeRound} 轮 · ${active.label} 行动` : undefined}>{active ? <><small>第 {active.activeRound} 轮</small><span>{active.label} 行动</span></> : '先攻顺序'}</h3>
      {save && ordered.length > 0 && <div className="map-encounter-actions">
        {active ? <>
          <button className="button map-turn-primary" type="button" disabled={pending} onClick={() => turn('advance')}><SkipForward size={14} />下一位</button>
          <button className="button subtle" type="button" disabled={pending} onClick={() => turn('end')}><Square size={13} />结束遭遇</button>
        </> : <button className="button map-turn-primary" type="button" disabled={pending} onClick={() => turn('start')}><Play size={14} />开始遭遇</button>}
      </div>}
    </header>
    {ordered.length ? <ol className="map-initiative" aria-label="先攻从高到低">
      {ordered.map(token => <li key={token.id}>
        <button className="map-initiative-row" type="button" aria-pressed={selected?.id === token.id} aria-current={token.id === active?.id ? 'step' : undefined}
          onClick={() => onSelect(token.id)} disabled={pending}>
          <b className="map-initiative-roll" aria-label={`先攻 ${token.initiative}`}>{token.initiative}</b>
          <span className="map-initiative-identity">{token.imageUrl ? <span className="map-token-thumb" data-token-color={token.color} aria-hidden="true"><TokenPortrait token={token} /></span>
            : <i className="map-token-dot" data-token-color={token.color} aria-hidden="true" />}<strong>{token.label}</strong></span>
          {token.id === active?.id ? <small className="map-turn-now"><Flag size={11} aria-hidden="true" />行动中</small>
            : token.id === next?.id ? <small>下一位</small> : <ChevronRight size={14} aria-hidden="true" />}
        </button>
        {selected?.id === token.id && <MapTokenDetails token={token} pending={pending} save={save} members={members} imageActions={imageActions} />}
      </li>)}
    </ol> : <p className="map-encounter-empty">{save ? '为棋子填写先攻，即可加入行动顺序。' : '当前没有棋子加入先攻顺序。'}</p>}
    {unranked.length > 0 && <label className="map-token-choice">未加入先攻
      <select value={selected?.initiative == null ? selected?.id ?? '' : ''} disabled={pending} onChange={event => onSelect(Number(event.target.value))}>
        <option value="" disabled>选择棋子（{unranked.length}）</option>
        {unranked.map(token => <option value={token.id} key={token.id}>{token.label}</option>)}
      </select>
    </label>}
    {selected && selected.initiative == null && <MapTokenDetails token={selected} pending={pending} save={save} members={members} imageActions={imageActions} />}
  </section>
}

export function MapTokenDetails(props: DetailProps) {
  return <TokenDetails key={props.token.id} {...props} />
}

function TokenDetails({ token, pending, save, members, imageActions }: DetailProps) {
  const [editing, setEditing] = useState(false)
  const controller = members?.find(member => member.id === token.controllerId)
  return <section className="map-token-details" aria-label={`${token.label}的棋子资料`}>
    <header className="map-token-detail-heading">
      <span className="map-detail-avatar" data-token-color={token.color} aria-hidden="true"><TokenPortrait token={token} /></span>
      <div><h4>{token.label}</h4><p>{token.sizeCells ?? 1} × {token.sizeCells ?? 1} 格{token.initiative != null && ` · 先攻 ${token.initiative}`}</p></div>
      {save && token.profileVersion != null && <button className="button map-detail-edit" type="button" disabled={pending} aria-expanded={editing}
        onClick={() => setEditing(current => !current)}><Pencil size={13} />{editing ? '收起编辑' : '编辑资料'}</button>}
    </header>
    {token.statusText && <p className="map-detail-status"><Shield size={13} aria-label="状态" /><span>{token.statusText}</span></p>}
    {token.controllerId != null && <p className="map-detail-controller">移动权 · {controller?.name ?? `成员 #${token.controllerId}`}</p>}
    {save && token.profileVersion != null && <div hidden={!editing}>
      <TokenProfile token={token} pending={pending} save={save} members={members} onSaved={() => setEditing(false)} />
      {imageActions && (imageActions.canUpload || token.imageFileId != null) && <div className="map-token-image-tools">
        {imageActions.canUpload && <label>{token.imageFileId == null ? '上传棋子 PNG' : '更换棋子 PNG'}
          <input type="file" accept="image/png,.png" disabled={pending} onChange={event => {
            const input = event.currentTarget
            const file = input.files?.[0]
            if (!file) return
            const error = checkTokenFile(file)
            input.setCustomValidity(error)
            if (error) input.reportValidity()
            else void imageActions.change(token, file)
            input.value = ''
          }} />
        </label>}
        {token.imageFileId != null && <button type="button" className="button subtle" disabled={pending}
          onClick={() => void imageActions.change(token, null)}>清除图片</button>}
      </div>}
    </div>}
  </section>
}

function profileFields(token: MapToken) {
  return {
    label: token.label, color: token.color, sizeCells: String(token.sizeCells ?? 1), statusText: token.statusText ?? '',
    initiative: String(token.initiative ?? ''),
    controller: String(token.controllerId ?? ''),
    profileVersion: token.profileVersion,
  }
}

function TokenProfile({ token, pending, save, members, onSaved }: DetailProps & { save: Save; onSaved: () => void }) {
  const [draft, setDraft] = useState<ReturnType<typeof profileFields> | null>(null)
  const fields = draft ?? profileFields(token)
  const stale = !!draft && fields.profileVersion !== token.profileVersion
  function change(delta: Partial<typeof fields>) { setDraft({ ...fields, ...delta }) }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft || stale) return
    const optionalNumber = (field: string) => field === '' ? null : Number(field)
    const { controller, ...profile } = fields
    const assignment = controller === String(token.controllerId ?? '') ? {} : { controllerId: optionalNumber(controller) }
    if (await save('PUT', `/tokens/${token.id}/profile`, { ...profile, ...assignment, label: fields.label.trim(), sizeCells: Number(fields.sizeCells),
      initiative: optionalNumber(fields.initiative) })) {
      setDraft(null)
      onSaved()
    }
  }
  return <form className="map-token-profile" onSubmit={submit}>
    <fieldset disabled={pending}>
      <label>棋子名称<input maxLength={40} required value={fields.label} onChange={e => change({ label: e.target.value })} /></label>
      <label>颜色<select value={fields.color} onChange={e => change({ color: e.target.value as TokenColor })}>
        {Object.entries(tokenColors).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select></label>
      <label>占格<select value={fields.sizeCells} onChange={e => change({ sizeCells: e.target.value })}>
        {[1,2,3,4,5,6].map(size => <option key={size} value={size}>{size} × {size}</option>)}
      </select></label>
      <label>先攻<input type="number" min={-999} max={999} value={fields.initiative} placeholder="未参战" onChange={e => change({ initiative: e.target.value })} /></label>
      <label>状态<input maxLength={80} value={fields.statusText} placeholder="例如：隐身、倒地" onChange={e => change({ statusText: e.target.value })} /></label>
      {members && token.controllerId !== undefined && <label>棋子移动权<select value={fields.controller} onChange={e => change({ controller: e.target.value })}>
        <option value="">仅管理者</option>
        {token.controllerId != null && !members.some(user => user.id === token.controllerId) && <option value={token.controllerId} disabled>原成员 #{token.controllerId}</option>}
        {members.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
      </select></label>}
      <button type="submit" className="button" disabled={!draft || stale || !fields.label.trim()}>保存资料</button>
      {draft && <button type="button" className="button subtle" onClick={() => setDraft(null)}>{stale ? '载入最新资料' : '撤销修改'}</button>}
    </fieldset>
    {stale && <p role="status">其他人已更新这枚棋子的资料。</p>}
  </form>
}
