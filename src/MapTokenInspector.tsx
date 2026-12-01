import { Flag, Play, SkipForward, Square } from 'lucide-react'
import { useState, type CSSProperties, type FormEvent } from 'react'
import './MapTokenInspector.css'

export const tokenColors = { blue: '蓝色', green: '绿色', amber: '黄色', red: '红色', violet: '紫色' }
export type TokenColor = keyof typeof tokenColors
export type MapToken = {
  id: number; label: string; color: TokenColor; x: number; y: number
  sizeCells?: number; hp?: number | null; maxHp?: number | null
  statusText?: string; initiative?: number | null; activeRound?: number | null; profileVersion?: number
  controllerId?: number | null
}
type Save = (method: 'PUT', path: string, body: object) => Promise<boolean>
type Controller = { id: number; name: string }

function healthText(token: MapToken) {
  if (token.hp == null) return token.maxHp == null ? '' : `生命上限 ${token.maxHp}`
  return `生命 ${token.hp}${token.maxHp == null ? '' : ' / ' + token.maxHp}`
}

export function tokenFootprintStyle(token: MapToken, screenCellSize: number): CSSProperties {
  if (!token.sizeCells || !screenCellSize) return {}
  const size = Math.max(2, screenCellSize * token.sizeCells)
  return { width: size, height: size, minWidth: 0, minHeight: 0, maxWidth: 'none', borderRadius: '50%', padding: 0 }
}

export function MapTokenFace({ token }: { token: MapToken }) {
  const health = healthText(token)
  const title = [token.label, token.activeRound && `第 ${token.activeRound} 轮行动中`, health, token.statusText].filter(Boolean).join(' · ')
  return <>
    <span className="map-token-name" title={title}>{token.label}</span>
    <span className="sr-only">{[health, token.statusText, token.activeRound && '行动中'].filter(Boolean).join('，')}</span>
    {!!token.activeRound && <Flag className="map-token-active" size={13} aria-hidden="true" />}
    {token.hp != null && token.maxHp != null && <span className="map-token-hp" aria-hidden="true">
      <i style={{ width: `${Math.max(0, Math.min(100, token.hp / token.maxHp * 100))}%` }} />
    </span>}
  </>
}

export function MapTokenInspector({ tokens, selectedId, onSelect, pending, save, members }: {
  tokens: MapToken[]; selectedId: number | null; onSelect: (id: number) => void; pending: boolean; save?: Save
  members?: Controller[]
}) {
  const ordered = tokens.filter(token => token.initiative != null)
    .sort((a, b) => b.initiative! - a.initiative! || a.id - b.id)
  const active = ordered.find(token => token.activeRound != null)
  const selected = tokens.find(token => token.id === selectedId)
  function turn(action: 'start' | 'advance' | 'end') {
    void save?.('PUT', '/turn', { action, tokenId: active?.id ?? null, round: active?.activeRound ?? null })
  }
  return <section className="map-encounter" aria-label="遭遇管理">
    <div className="map-encounter-turn">
      <h3 aria-live="polite">{active ? `第 ${active.activeRound} 轮 · ${active.label} 行动` : '先攻顺序'}</h3>
      {save && ordered.length > 0 && <div className="map-encounter-actions">
        {active ? <>
          <button className="button subtle" type="button" disabled={pending} onClick={() => turn('advance')}><SkipForward size={14} />下一位</button>
          <button className="button subtle" type="button" disabled={pending} onClick={() => turn('end')}><Square size={13} />结束遭遇</button>
        </> : <button className="button subtle" type="button" disabled={pending} onClick={() => turn('start')}><Play size={14} />开始遭遇</button>}
      </div>}
    </div>
    {ordered.length ? <ol className="map-initiative" aria-label="先攻从高到低">
      {ordered.map(token => <li key={token.id}>
        <button type="button" aria-pressed={selected?.id === token.id} aria-current={token.id === active?.id ? 'step' : undefined}
          onClick={() => onSelect(token.id)} disabled={pending}>
          {token.id === active?.id && <Flag size={12} aria-label="行动中" />}
          <b>{token.initiative}</b><span>{token.label}</span>
        </button>
      </li>)}
    </ol> : <p className="map-encounter-empty">{save ? '为棋子填写先攻，即可加入行动顺序。' : '当前没有棋子加入先攻顺序。'}</p>}
    {tokens.length > 0 && <label className="map-token-choice">棋子资料
      <select value={selected?.id ?? ''} disabled={pending} onChange={event => onSelect(Number(event.target.value))}>
        <option value="" disabled>选择棋子</option>
        {tokens.map(token => <option value={token.id} key={token.id}>{token.label}</option>)}
      </select>
    </label>}
    {selected && (save && selected.profileVersion != null
      ? <TokenProfile key={selected.id} token={selected} pending={pending} save={save} members={members} />
      : <dl className="map-token-facts">
        <div><dt>占格</dt><dd>{selected.sizeCells ?? 1} × {selected.sizeCells ?? 1}</dd></div>
        {healthText(selected) && <div><dt>生命</dt><dd>{healthText(selected).replace(/^生命\s*/, '')}</dd></div>}
        {selected.statusText && <div><dt>状态</dt><dd>{selected.statusText}</dd></div>}
        {selected.initiative != null && <div><dt>先攻</dt><dd>{selected.initiative}</dd></div>}
        {selected.controllerId != null && <div><dt>移动权</dt><dd>{members?.find(user => user.id === selected.controllerId)?.name ?? `成员 #${selected.controllerId}`}</dd></div>}
      </dl>)}
  </section>
}

function profileFields(token: MapToken) {
  return {
    label: token.label, color: token.color, sizeCells: String(token.sizeCells ?? 1), statusText: token.statusText ?? '',
    hp: String(token.hp ?? ''), maxHp: String(token.maxHp ?? ''), initiative: String(token.initiative ?? ''),
    controller: String(token.controllerId ?? ''),
    profileVersion: token.profileVersion,
  }
}

function TokenProfile({ token, pending, save, members }: { token: MapToken; pending: boolean; save: Save; members?: Controller[] }) {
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
      hp: optionalNumber(fields.hp), maxHp: optionalNumber(fields.maxHp), initiative: optionalNumber(fields.initiative) })) setDraft(null)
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
      <label>当前生命<input type="number" min={-99999} max={Number(fields.maxHp || 99999)} value={fields.hp} placeholder="未设置" onChange={e => change({ hp: e.target.value })} /></label>
      <label>生命上限<input type="number" min={1} max={99999} value={fields.maxHp} placeholder="未设置" onChange={e => change({ maxHp: e.target.value })} /></label>
      <label>先攻<input type="number" min={-999} max={999} value={fields.initiative} placeholder="未参战" onChange={e => change({ initiative: e.target.value })} /></label>
      <label>状态<input maxLength={80} value={fields.statusText} placeholder="例如：隐身、倒地" onChange={e => change({ statusText: e.target.value })} /></label>
      {members && token.controllerId !== undefined && <label>棋子移动权<select value={fields.controller} onChange={e => change({ controller: e.target.value })}>
        <option value="">仅管理者</option>
        {token.controllerId != null && !members.some(user => user.id === token.controllerId) && <option value={token.controllerId} disabled>原成员 #{token.controllerId}</option>}
        {members.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
      </select></label>}
      <button className="button subtle" disabled={!draft || stale || !fields.label.trim()}>保存资料</button>
      {draft && <button type="button" className="button subtle" onClick={() => setDraft(null)}>{stale ? '载入最新资料' : '撤销修改'}</button>}
    </fieldset>
    {stale && <p role="status">其他人已更新这枚棋子的资料。</p>}
  </form>
}
