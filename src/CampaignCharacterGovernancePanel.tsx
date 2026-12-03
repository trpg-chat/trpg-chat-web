import { useEffect, useRef, useState, type FormEvent } from 'react'
import { LockKeyhole, LockKeyholeOpen } from 'lucide-react'
import { api, ApiError, describeError } from './api'
import { playSystemNames, type PlaySystem } from './characterPlayState'
import { readCharacterGovernance, type Binding, type CardOption, type Change, type Governance } from './campaignCharacterBindings'
import { ErrorText, Field } from './ui'
import './CampaignCharacterGovernance.css'

const changeStatuses = { PENDING: '待主持审核', APPROVED: '已同意', REJECTED: '已拒绝', SUPERSEDED: '已失效' }
const cardLabel = (name: string, revision: number) => `${name} · v${revision}`

function LockSetting({ label, description, locked, editable, onToggle }: {
  label: string; description: string; locked: boolean; editable: boolean; onToggle: () => void
}) {
  const Icon = locked ? LockKeyhole : LockKeyholeOpen
  return <div className="governance-lock">
    <div><strong>{label}</strong><p className="muted">{description}</p></div>
    <button type="button" className="button subtle" role="switch" aria-checked={locked}
      aria-label={label} disabled={!editable} onClick={onToggle}>
      <Icon size={15} aria-hidden="true" />{locked ? '已锁定' : '未锁定'}
    </button>
  </div>
}

function ChangeHistory({ requests, canReview, pending, onDecide }: {
  requests: Change[]; canReview: boolean; pending: boolean; onDecide: (id: number, approve: boolean) => void
}) {
  const sorted = [...requests].sort((a, b) => Number(b.status === 'PENDING') - Number(a.status === 'PENDING') || b.id - a.id)
  return <section className="governance-history" aria-label={canReview ? '角色变更申请' : '我的申请'}>
    <div className="governance-heading"><h4>{canReview ? '角色变更申请' : '我的申请'}</h4>
      {canReview && <span className="muted">待审核 {requests.filter(item => item.status === 'PENDING').length}</span>}</div>
    {!sorted.length && <p className="muted">暂无角色变更申请。</p>}
    {sorted.map(item => {
      const version = item.fromCharacterId === item.characterId
      return <article className="governance-card" key={item.id}>
        <div className="governance-heading"><strong>{item.userName} · {version ? '更换卡面版本' : '换角'}</strong>
          <span className="governance-status">{changeStatuses[item.status]}</span></div>
        <dl><dt>跑团规则</dt><dd>{playSystemNames[item.system]}</dd>
          <dt>{version ? '原卡面版本' : '原角色'}</dt><dd>{cardLabel(item.fromName, item.fromRevision)}</dd>
          <dt>{version ? '目标卡面版本' : '目标角色'}</dt><dd>{cardLabel(item.name, item.revision)}</dd>
          <dt>申请原因</dt><dd>{item.reason}</dd></dl>
        {canReview && item.status === 'PENDING' && <div className="campaign-actions">
          <button type="button" className="button primary" disabled={pending} onClick={() => onDecide(item.id, true)}>同意变更</button>
          <button type="button" className="button subtle" disabled={pending} onClick={() => onDecide(item.id, false)}>拒绝变更</button>
        </div>}
      </article>
    })}
  </section>
}

function CardSelection({ binding, options, managing, requests, pending, onSave }: {
  binding?: Binding; options: CardOption[]; managing: boolean; requests: Change[]; pending: boolean
  onSave: (card: CardOption, reason?: string) => Promise<boolean>
}) {
  const [kind, setKind] = useState<'character' | 'version' | null>(null)
  const [targetId, setTargetId] = useState('')
  const [targetRevision, setTargetRevision] = useState('')
  const [reason, setReason] = useState('')
  const cards = new Map<number, CardOption>()
  for (const option of options) {
    const existing = cards.get(option.characterId)
    if (!existing || existing.revision < option.revision) cards.set(option.characterId, option)
  }
  const characterOptions = [...cards.values()].filter(card => card.characterId !== binding?.characterId)
  const forVersion = kind === 'version'
  const targetIdNumber = forVersion ? binding?.characterId : Number(targetId)
  const revisions = options.filter(option => option.characterId === targetIdNumber && !(forVersion && option.revision === binding?.revision))
    .sort((a, b) => b.revision - a.revision)
  const target = targetRevision ? revisions.find(option => option.revision === Number(targetRevision)) : revisions[0]
  const otherVersions = options.filter(option => option.characterId === binding?.characterId && option.revision !== binding.revision)
    .sort((a, b) => b.revision - a.revision)
  const pendingKind = (version: boolean) => requests.some(item => item.status === 'PENDING' && (item.fromCharacterId === item.characterId) === version)
  const requesting = Boolean(binding && !managing)
  const blocked = binding && (forVersion
    ? managing ? binding.versionLocked : pendingKind(true)
    : managing ? binding.characterLocked : pendingKind(false))

  function choose(next: typeof kind) {
    setKind(next)
    setTargetId('')
    setTargetRevision(next === 'version' && otherVersions.length ? String(otherVersions[0].revision) : '')
    setReason('')
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!target || blocked || pending || (requesting && !reason.trim())) return
    if (await onSave(target, requesting ? reason.trim() : undefined)) choose(null)
  }
  return <div className="governance-edit">
    {binding && <div className="campaign-actions">
      <button type="button" className="button subtle" aria-pressed={kind === 'character'}
        disabled={pending || !characterOptions.length || (managing ? binding.characterLocked : pendingKind(false))}
        onClick={() => choose('character')}>{managing ? '更换出场角色' : '申请换角'}</button>
      <button type="button" className="button subtle" aria-pressed={forVersion}
        disabled={pending || !otherVersions.length || (managing ? binding.versionLocked : pendingKind(true))}
        onClick={() => choose('version')}>{managing ? '更换卡面版本' : '申请更换卡面版本'}</button>
    </div>}
    {binding && !otherVersions.length && <p className="muted">当前角色只有一个可选的卡面版本。</p>}
    {(!binding || kind !== null) && !blocked && (options.length ? <form className="governance-form" onSubmit={event => void submit(event)}>
      {!forVersion && <Field label={binding ? '目标角色' : '选择出场角色'}><select required value={targetId} disabled={pending}
        onChange={event => {
          setTargetId(event.target.value)
          setTargetRevision(String(cards.get(Number(event.target.value))?.revision ?? ''))
        }}>
        <option value="">选择角色卡</option>{characterOptions.map(card => <option key={card.characterId} value={card.characterId}>{card.name}</option>)}
      </select></Field>}
      {(targetId || forVersion) && <Field label={binding ? '目标卡面版本' : '卡面版本'}><select required disabled={pending}
        value={target?.revision ?? ''} onChange={event => setTargetRevision(event.target.value)}>
        {revisions.map(card => <option key={card.revision} value={card.revision}>{cardLabel(card.name, card.revision)}</option>)}
      </select></Field>}
      {requesting && <Field label="申请原因"><textarea required rows={2} maxLength={240} value={reason} disabled={pending}
        onChange={event => setReason(event.target.value)} /></Field>}
      <div className="campaign-actions"><button type="submit" className="button primary" disabled={pending || !target || (requesting && !reason.trim())}>
        {requesting ? '提交给主持' : binding ? '保存变更' : '确认出场角色'}</button>
        {binding && <button type="button" className="button subtle" disabled={pending} onClick={() => choose(null)}>取消</button>}</div>
    </form> : <p className="muted">请先在「我的角色卡」创建符合本团规则的角色卡。</p>)}
  </div>
}

export type GovernanceProps = {
  channelId: number; userId: number; hostId: number | null; revision: number; ruleSystem?: PlaySystem | null; onChanged: () => void
}

export default function CampaignCharacterGovernancePanel(props: GovernanceProps) {
  if (!props.ruleSystem && props.hostId === props.userId) return null
  if (!props.ruleSystem) return <p className="muted">CoC 第七版和 D&amp;D 2024 跑团可选择出场角色与卡面版本。</p>
  return <GovernancePanel key={`${props.channelId}/${props.userId}/${props.ruleSystem}`} {...props} />
}

function GovernancePanel({ channelId, userId, hostId, revision, ruleSystem, onChanged }: GovernanceProps) {
  const path = `/channels/${channelId}/campaign/character-bindings`
  const [data, setData] = useState<Governance | null>()
  const [selectedUser, setSelectedUser] = useState<number | null>(null)
  const [view, setView] = useState<'roster' | 'requests'>('roster')
  const [refresh, setRefresh] = useState(0)
  const [options, setOptions] = useState<{ userId: number; rows: CardOption[] } | null>(null)
  const [readError, setReadError] = useState('')
  const [optionsError, setOptionsError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const generation = useRef(0)
  const action = useRef<AbortController | null>(null)
  useEffect(() => () => action.current?.abort(), [])
  useEffect(() => {
    const request = new AbortController()
    const version = ++generation.current
    void readCharacterGovernance(channelId, request.signal).then(result => {
      if (request.signal.aborted || generation.current !== version) return
      setData(result)
      setReadError('')
    }).catch(cause => { if (!request.signal.aborted && generation.current === version) setReadError(describeError(cause)) })
    return () => request.abort()
  }, [channelId, revision, refresh])
  const roster = data?.bindings.filter(binding => binding.userId !== hostId).map(binding => ({ id: binding.userId, label: `${binding.userName} · ${binding.name}` })) ?? []
  if (data?.canBind && hostId !== userId && !roster.some(member => member.id === userId)) roster.push({ id: userId, label: '我 · 待选角色' })
  const player = roster.find(item => item.id === selectedUser) ?? (data?.canReview ? roster[0] : roster.find(item => item.id === userId)) ?? roster[0]
  const selectedId = player?.id
  const binding = data?.bindings.find(item => item.userId === selectedId)
  const editable = Boolean(data && selectedId !== undefined && (data.canReview || (selectedId === userId && data.canBind)))
  const reviewing = Boolean(data?.canReview && view === 'requests')
  useEffect(() => {
    if (!editable || selectedId === undefined || reviewing) return
    const request = new AbortController()
    setOptionsError('')
    void api<CardOption[]>(`${path}/${selectedId}/options`, 'GET', undefined, request.signal).then(rows => {
      if (!request.signal.aborted) setOptions({ userId: selectedId, rows })
    }).catch(cause => { if (!request.signal.aborted) setOptionsError(describeError(cause)) })
    return () => request.abort()
  }, [path, editable, selectedId, reviewing, refresh, revision])

  async function mutate(method: string, suffix: string, body: object, message: string | ((next: Governance) => string)) {
    if (action.current) return false
    const request = new AbortController()
    action.current = request
    setPending(true)
    setNotice('')
    setError('')
    try {
      const next = await api<Governance>(`${path}${suffix}`, method, body, request.signal)
      if (request.signal.aborted) return false
      generation.current += 1
      setData(next)
      setNotice(typeof message === 'string' ? message : message(next))
      onChanged()
      return true
    } catch (cause) {
      if (!request.signal.aborted) {
        setError(describeError(cause))
        if (cause instanceof ApiError && (cause.status === 409 || cause.status === 403)) setRefresh(value => value + 1)
      }
      return false
    } finally {
      action.current = null
      if (!request.signal.aborted) setPending(false)
    }
  }

  if (data === null) return <p className="muted">当前服务版本尚未提供团内角色锁定和变更申请。</p>
  const reload = () => setRefresh(value => value + 1)
  return <section className="campaign-character-governance" aria-label="出场角色与变更申请">
    {data?.canReview && <div className="governance-tabs" role="group" aria-label="角色管理分区">
      <button type="button" aria-pressed={!reviewing} onClick={() => setView('roster')}>玩家与角色</button>
      <button type="button" aria-pressed={reviewing} onClick={() => setView('requests')}>变更申请 {data.requests.filter(item => item.status === 'PENDING').length}</button>
    </div>}
    <ErrorText error={error || readError} />
    {readError && <button type="button" className="button subtle" onClick={reload}>重新读取角色</button>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {data === undefined && !readError && <p className="muted" role="status">正在读取团内角色…</p>}
    {data && (reviewing ? <ChangeHistory requests={data.requests} canReview pending={pending} onDecide={(id, approve) =>
      void mutate('POST', `/requests/${id}`, { approve }, next => {
        const result = next.requests.find(item => item.id === id)
        return result?.status === 'SUPERSEDED' ? '原角色、卡面版本或跑团状态已变化，此申请已失效。'
          : approve ? '已同意角色变更。' : '已拒绝角色变更。'
      })} /> : <>
      {player ? <>
        <Field label="团内玩家"><select value={selectedId} disabled={pending}
          onChange={event => {
            setSelectedUser(Number(event.target.value))
            setError('')
            setNotice('')
          }}>
          {roster.map(member => <option key={member.id} value={member.id}>{member.label}</option>)}
        </select></Field>
        <article className="governance-card">
          <div className="governance-heading"><h4>{binding ? `${binding.userName}的出场角色` : '我的出场角色'}</h4>
            {ruleSystem && <span className="governance-status">{playSystemNames[ruleSystem]}</span>}</div>
          {binding && <><dl><dt>出场角色</dt><dd>{binding.name}</dd><dt>卡面版本</dt><dd>v{binding.revision}</dd></dl>
            <LockSetting label="锁定出场角色" description="固定这位玩家在本团使用的角色。" locked={binding.characterLocked}
              editable={data.canReview && !pending} onToggle={() => void mutate('PATCH', `/${selectedId}/locks`,
                { characterLocked: !binding.characterLocked }, '已更新出场角色锁定设置。')} />
            <LockSetting label="锁定卡面版本" description="固定本团采用的人物卡版本。" locked={binding.versionLocked}
              editable={data.canReview && !pending} onToggle={() => void mutate('PATCH', `/${selectedId}/locks`,
                { versionLocked: !binding.versionLocked }, '已更新卡面版本锁定设置。')} />
          </>}
          {editable && <>
            <ErrorText error={optionsError} />
            {optionsError && <button type="button" className="button subtle" onClick={reload}>重新读取可选角色</button>}
            {!optionsError && options?.userId !== selectedId && <p className="muted" role="status">正在读取可选角色…</p>}
            {options && options.userId === selectedId &&
              <CardSelection key={`${selectedId}/${binding?.characterId}/${binding?.revision}`} binding={binding}
                options={options.rows} managing={data.canReview} pending={pending} requests={data.requests.filter(item => item.userId === selectedId)}
                onSave={(card, reason) => mutate('PUT', data.canReview && binding ? `/${selectedId}` : '/me',
                  { characterId: card.characterId, revision: card.revision, reason,
                    expectedCharacterId: binding?.characterId ?? 0, expectedRevision: binding?.revision ?? 0 },
                  reason ? '申请已提交，等待主持审核。' : '已保存出场角色与卡面版本。')} />}
          </>}
        </article>
        {!data.canReview && selectedId === userId && <ChangeHistory requests={data.requests.filter(item => item.userId === userId)}
          canReview={false} pending={pending} onDecide={() => {}} />}
      </> : <p className="muted">尚无玩家选择出场角色。</p>}
    </>)}
  </section>
}
