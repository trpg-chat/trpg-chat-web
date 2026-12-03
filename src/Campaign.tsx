import { useCallback, useEffect, useRef, useState } from 'react'
import { api, describeError, type Member } from './api'
import { ActionForm, ErrorText, Field, formValue, Modal } from './ui'
import { CampaignPlaySessions } from './CampaignPlaySessions'
import { CampaignCharacterGovernance } from './CampaignCharacterGovernance'
import { CampaignCocSpells } from './CampaignCocSpells'
import { ChannelRoomInformation, type RoomInfo, type RosterPerson } from './CampaignRoomInfo'
import { playSystemNames, type PlaySystem } from './characterPlayState'
import './Campaign.css'

type Person = { id: number; name: string }
export interface CampaignState {
  host: Person | null
  admins: Person[]
  audienceAllowed: boolean
  started: boolean
  myRole: 'HOST' | 'ADMIN' | 'PLAYER' | 'AUDIENCE'
  myStatus: null | 'APPLIED' | 'INVITED'
  canManage: boolean
  canAssignAdmins: boolean
  playSessionsEnabled?: boolean
  ruleSystem?: PlaySystem | null
  canEditInfo?: boolean
  roomInfo?: RoomInfo | null
  roster?: RosterPerson[]
  toolPanels?: string[]
  characterBindingsEnabled?: boolean
  participants: (Person & { status: 'PLAYER' | 'APPLIED' | 'INVITED' })[]
  announcements: { id: number; authorId: number; authorName: string; body: string; createdAt: string }[]
}

export function useCampaign(channelId: number | null, revision: number, serverRevision: number) {
  const [result, setResult] = useState<{ channelId: number; campaign: CampaignState | null; error: string } | null>(null)
  useEffect(() => {
    if (channelId === null) return
    const controller = new AbortController()
    api<CampaignState>(`/channels/${channelId}/campaign`, 'GET', undefined, controller.signal).then(campaign => {
      if (!controller.signal.aborted) setResult({ channelId, campaign, error: '' })
    }).catch(cause => {
      if (!controller.signal.aborted) setResult({ channelId, campaign: null, error: describeError(cause) })
    })
    return () => controller.abort()
  }, [channelId, revision, serverRevision])
  return result?.channelId === channelId ? result : null
}

export type CampaignInfo = ReturnType<typeof useCampaign>

export function CampaignPanel({ channelId, channelName, userId, panel, revision, info, refreshCampaign, serverMembers, refreshServer, onEditCard }: {
  channelId: number; channelName: string; userId: number; panel: 'INFO' | 'CAMPAIGN' | 'APPLICATIONS' | 'ANNOUNCEMENTS'; revision: number; info: CampaignInfo; refreshCampaign: () => void; serverMembers: Member[]; refreshServer: () => void
  onEditCard?: (id: number, trigger: HTMLButtonElement) => void
}) {
  const path = `/channels/${channelId}/campaign`
  const state = info?.campaign
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [settings, setSettings] = useState(false)
  const [notice, setNotice] = useState(false)
  const [inviteId, setInviteId] = useState('')
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  async function act(method: string, suffix: string, body?: object) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await api(`${path}${suffix}`, method, body)
      if (!suffix.startsWith('/announcements')) refreshServer()
      refreshCampaign()
      return true
    } catch (cause) {
      if (alive.current) setError(describeError(cause))
      return false
    } finally {
      if (alive.current) setPending(false)
    }
  }
  const available = serverMembers.filter(member => member.id !== state?.host?.id && !state?.admins.some(admin => admin.id === member.id) && !state?.participants.some(person => person.id === member.id))
  return <div className="campaign-section">
    <ErrorText error={error || info?.error || ''} />
    {!state && !error && !info?.error && <p className="muted" role="status">正在读取跑团信息…</p>}
    {state && panel === 'INFO' && <ChannelRoomInformation state={state} channelId={channelId} name={channelName} onChanged={() => {
      refreshCampaign()
      refreshServer()
    }} />}
    {state && panel === 'CAMPAIGN' && <>
      <h3>{state.started ? '跑团进行中' : '跑团筹备中'}</h3>
      <p className="muted">你的身份：{({ HOST: '主持', ADMIN: '管理员', PLAYER: '玩家', AUDIENCE: '观众' })[state.myRole]}{state.myStatus === 'APPLIED' ? ' · 申请待审核' : state.myStatus === 'INVITED' ? ' · 已收到玩家邀请' : ''}</p>
      <div className="campaign-actions">
        {state.canManage && <button className="button primary" disabled={pending} onClick={() => void act('PATCH', '', { started: !state.started })}>{state.started ? '暂停跑团' : '开始跑团'}</button>}
        {state.canManage && !state.roomInfo && <button className="button subtle" disabled={pending} onClick={() => void act('PATCH', '', { audienceAllowed: !state.audienceAllowed })}>{state.audienceAllowed ? '禁止旁观' : '允许旁观'}</button>}
        {state.canAssignAdmins && <button className="button subtle" onClick={() => setSettings(true)}>主持与管理员</button>}
      </div>
      {!state.roomInfo && state.ruleSystem !== undefined && ((state.canEditInfo ?? state.canAssignAdmins)
        ? <Field label="本团规则"><select value={state.ruleSystem ?? ''} disabled={pending}
          onChange={event => void act('PATCH', '', { ruleSystem: event.target.value || null })}>
          <option value="">未指定</option>
          <option value="COC7">{playSystemNames.COC7}</option>
          <option value="DND2024">{playSystemNames.DND2024}</option>
        </select></Field>
        : <p>本团规则：{state.ruleSystem ? playSystemNames[state.ruleSystem] : '未指定'}</p>)}
      <p className="muted">开团后，主持、管理员和玩家可在主聊天发言。</p>
      {state.characterBindingsEnabled && state.myRole !== 'AUDIENCE' && <CampaignCharacterGovernance key={channelId} channelId={channelId} userId={userId} ruleSystem={state.ruleSystem} hostId={state.host?.id ?? null} revision={revision} onChanged={refreshCampaign} />}
      {state.ruleSystem === 'COC7' && state.myRole !== 'AUDIENCE' && <CampaignCocSpells channelId={channelId} />}
    </>}
    {state && panel === 'APPLICATIONS' && <>
      <h3>入团申请</h3>
      {state.myRole === 'AUDIENCE' && !state.myStatus && <button className="button primary" disabled={pending} onClick={() => void act('POST', '/applications')}>申请成为玩家</button>}
      {state.myStatus === 'APPLIED' && <p role="status">你的申请正在等待审核。</p>}
      {state.myStatus === 'INVITED' && <div className="campaign-actions"><button className="button primary" disabled={pending} onClick={() => void act('POST', '/invitations/respond', { accept: true })}>接受玩家邀请</button><button className="button subtle" disabled={pending} onClick={() => void act('POST', '/invitations/respond', { accept: false })}>拒绝邀请</button></div>}
      {state.canManage && <>
        <p className="muted">{state.participants.filter(person => person.status === 'APPLIED').length} 条申请待审核</p>
        {state.participants.filter(person => person.status !== 'PLAYER').map(person => <div className="campaign-person" key={person.id}><span>{person.name}<small> · {person.status === 'APPLIED' ? '申请中' : '邀请中'}</small></span>
          {person.status === 'APPLIED' && <button className="button subtle" disabled={pending} onClick={() => void act('PUT', `/players/${person.id}`, { action: 'APPROVE' })}>批准</button>}
          <button className="button subtle" disabled={pending} onClick={() => void act('PUT', `/players/${person.id}`, { action: 'REMOVE' })}>{person.status === 'APPLIED' ? '拒绝申请' : '取消邀请'}</button></div>)}
        {!!available.length && <><Field label="邀请服务器成员成为玩家"><select value={inviteId} onChange={event => setInviteId(event.target.value)}><option value="">选择成员</option>{available.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field><button className="button subtle" disabled={pending || !inviteId} onClick={async () => { if (await act('PUT', `/players/${inviteId}`, { action: 'INVITE' })) setInviteId('') }}>发送玩家邀请</button></>}
      </>}
    </>}
    {panel === 'CAMPAIGN' && state?.playSessionsEnabled && state.myRole !== 'AUDIENCE' && <CampaignPlaySessions key={channelId} channelId={channelId} userId={userId} started={state.started} canManage={state.canManage} isHost={state.myRole === 'HOST'} revision={revision}
      ruleSystem={state.ruleSystem} onEditCard={onEditCard} />}
    {state && panel === 'ANNOUNCEMENTS' && <>
      <div className="campaign-heading"><h3>跑团公告</h3>{state.canManage && <button className="button subtle" onClick={() => setNotice(true)}>发布公告</button>}</div>
      {!state.announcements.length && <p className="muted">暂无跑团公告。</p>}
      {state.announcements.map(item => <article className="campaign-notice" key={item.id}><strong>{item.authorName}</strong><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('zh-CN')}</time><p>{item.body}</p>{state.canManage && <button className="button subtle" disabled={pending} onClick={() => void act('DELETE', `/announcements/${item.id}`)}>删除公告</button>}</article>)}
    </>}
    {settings && state && <Modal title="主持与跑团管理员" onClose={() => setSettings(false)}><ActionForm onDone={() => setSettings(false)} onSubmit={async form => {
      await api<CampaignState>(path, 'PATCH', { hostId: Number(form.get('hostId')), adminIds: form.getAll('admins').map(Number) })
      refreshCampaign()
      refreshServer()
    }}><Field label="主持"><select name="hostId" required defaultValue={state.host?.id ?? ''}><option value="" disabled>选择主持</option>{serverMembers.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field>
      <fieldset className="campaign-admins"><legend>跑团管理员</legend>{serverMembers.map(person => <label key={person.id} className="checkbox-field"><input type="checkbox" name="admins" value={person.id} defaultChecked={state.admins.some(admin => admin.id === person.id)} />{person.name}</label>)}</fieldset></ActionForm></Modal>}
    {notice && <Modal title="发布跑团公告" onClose={() => setNotice(false)}><ActionForm submitLabel="发布公告" onDone={() => setNotice(false)} onSubmit={async form => {
      await api(`${path}/announcements`, 'POST', { body: formValue(form, 'body') })
      refreshCampaign()
    }}><Field label="公告内容"><textarea name="body" required maxLength={4000} rows={6} /></Field></ActionForm></Modal>}
  </div>
}

export function CampaignInvitations({ serverId, refresh, openChannel, revision }: { serverId: number; refresh: (id: number) => Promise<void>; openChannel: (id: number) => void; revision: number }) {
  const [items, setItems] = useState<{ channelId: number; channelName: string }[]>([])
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const reload = useCallback(async () => setItems(await api(`/servers/${serverId}/campaign-invitations`)), [serverId])
  useEffect(() => {
    let active = true
    void api<{ channelId: number; channelName: string }[]>(`/servers/${serverId}/campaign-invitations`).then(data => { if (active) setItems(data) }).catch(() => {})
    return () => { active = false }
  }, [serverId, revision])
  if (!items.length && !error) return null
  return <section className="campaign-invitations" aria-label="跑团玩家邀请"><h2>跑团玩家邀请</h2><ErrorText error={error} />{items.map(item => <div className="campaign-person" key={item.channelId}><span>{item.channelName}</span>{[true, false].map(accept => <button key={String(accept)} className={`button ${accept ? 'primary' : 'subtle'}`} disabled={pending} onClick={async () => {
    setPending(true)
    setError('')
    try {
      await api(`/channels/${item.channelId}/campaign/invitations/respond`, 'POST', { accept })
      await reload()
      await refresh(serverId)
      if (accept) openChannel(item.channelId)
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setPending(false)
    }
  }}>{accept ? '接受邀请' : '拒绝'}</button>)}</div>)}</section>
}
