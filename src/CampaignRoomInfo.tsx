import { Pencil } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { api } from './api'
import type { CampaignState } from './Campaign'
import { playSystemNames } from './characterPlayState'
import { ActionForm, Avatar, Field, formValue, Modal } from './ui'

export const campaignFormats = { ONE_SHOT: '单次团', SHORT: '短团', LONG: '长团' } as const
export interface RoomInfo {
  description: string
  schedule: string
  format: keyof typeof campaignFormats | null
  beginnerFriendly: boolean
}
export interface RosterPerson {
  id: number
  name: string
  avatarUrl?: string | null
  role: 'HOST' | 'ADMIN' | 'PLAYER' | 'AUDIENCE'
}

export function RoomInformation({ title, description, fields, edit, instructions }: {
  title: string; description?: string; fields: [string, ReactNode][]; edit?: ReactNode; instructions?: string
}) {
  return <section className="room-information" aria-label="跑团信息">
    <div className="campaign-heading"><h3>{title}</h3>{edit}</div>
    <dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {description && <section><h4>模组简介</h4><p>{description}</p></section>}
    {instructions && <section><h4>报名须知</h4><p>{instructions}</p></section>}
  </section>
}

export function ChannelRoomInformation({ state, name, channelId, onChanged }: {
  state: CampaignState; name: string; channelId: number; onChanged: () => void
}) {
  const [editing, setEditing] = useState(false)
  const info = state.roomInfo
  const fields: [string, ReactNode][] = [
    ['主持', state.host?.name ?? '未指定'], ['规则', state.ruleSystem ? playSystemNames[state.ruleSystem] : '其他规则'],
    ['开团时间', info?.schedule || '待定'], ['团型', info?.format ? campaignFormats[info.format] : '未指定'],
    ['玩家人数', (state.roster?.filter(member => member.role === 'PLAYER') ?? state.participants.filter(member => member.status === 'PLAYER')).length],
    ['房间旁观', state.audienceAllowed ? '开放' : '关闭'],
  ]
  if (info) fields.push(['新手要求', info.beginnerFriendly ? '欢迎新手' : '建议有跑团经验'])
  return <>
    <RoomInformation title={name} description={info?.description} fields={fields} edit={state.canEditInfo && info &&
      <button className="button subtle" type="button" onClick={() => setEditing(true)}><Pencil size={15} />编辑跑团信息</button>} />
    {editing && info && state.canEditInfo && <Modal title="编辑跑团信息" onClose={() => setEditing(false)}>
      <ActionForm submitLabel="保存信息" onDone={() => setEditing(false)} onSubmit={async form => {
        await api(`/channels/${channelId}/campaign`, 'PATCH', {
          title: formValue(form, 'title'),
          roomInfo: { description: formValue(form, 'description'), schedule: formValue(form, 'schedule'),
            format: formValue(form, 'format') || null, beginnerFriendly: form.get('beginnerFriendly') === 'yes' },
          ruleSystem: formValue(form, 'ruleSystem') || null, audienceAllowed: form.get('audienceAllowed') === 'yes',
        })
        onChanged()
      }}>
        <Field label="团名"><input name="title" required maxLength={60} defaultValue={name} /></Field>
        <Field label="规则"><select name="ruleSystem" defaultValue={state.ruleSystem || ''}>
          <option value="">其他规则</option>{Object.entries(playSystemNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></Field>
        <Field label="团型"><select name="format" defaultValue={info.format ?? ''}><option value="">未指定</option>
          {Object.entries(campaignFormats).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
        <Field label="开团时间"><input name="schedule" maxLength={60} defaultValue={info.schedule} /></Field>
        <Field label="模组简介"><textarea name="description" maxLength={500} rows={4} defaultValue={info.description} /></Field>
        <Field label="新手要求"><select name="beginnerFriendly" defaultValue={info.beginnerFriendly ? 'yes' : 'no'}><option value="yes">欢迎新手</option><option value="no">建议有跑团经验</option></select></Field>
        <Field label="房间旁观"><select name="audienceAllowed" defaultValue={state.audienceAllowed ? 'yes' : 'no'}><option value="yes">开放</option><option value="no">关闭</option></select></Field>
      </ActionForm>
    </Modal>}
  </>
}

export function CampaignRoster({ state, fallback, onRemove }: { state: CampaignState; fallback?: RosterPerson[]; onRemove?: (person: RosterPerson) => void }) {
  const people = state.roster ?? fallback ?? [
    ...(state.host ? [{ ...state.host, role: 'HOST' as const }] : []),
    ...state.admins.map(person => ({ ...person, role: 'ADMIN' as const })),
    ...state.participants.filter(person => person.status === 'PLAYER').map(person => ({ ...person, role: 'PLAYER' as const })),
  ]
  const labels = { HOST: '主持', ADMIN: '团务管理员', PLAYER: '玩家', AUDIENCE: '观众' }
  return <div className="campaign-roster">{(['HOST', 'ADMIN', 'PLAYER', 'AUDIENCE'] as const).map(role => {
    const group: RosterPerson[] = people.filter(person => person.role === role)
    if (!group.length && (role === 'ADMIN' || role === 'HOST')) return null
    if (role === 'AUDIENCE' && !state.roster) return <p className="muted" key={role}>当前服务暂未提供观众名单。</p>
    return <section key={role}><h3>{labels[role]} <small>{group.length}</small></h3>
      {group.length ? <ul>{group.map(person => <li key={person.id}><Avatar name={person.name} url={person.avatarUrl ?? null} /><span>{person.name}</span>
        {role === 'PLAYER' && onRemove && <button className="button subtle" onClick={() => onRemove(person)} aria-label={`移除玩家 ${person.name}`}>移除</button>}</li>)}</ul>
        : <p className="muted">暂无{labels[role]}。</p>}
    </section>
  })}</div>
}
