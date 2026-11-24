import { Link2, Plus, Ticket, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, describeError, type Channel } from './api'
import { ActionForm, ErrorText, Field, formValue, Modal } from './ui'
import './Campaign.css'

interface LobbyEntry {
  id: number
  title: string
  description: string
  channelId: number
  channelName: string
  started: boolean
}

interface Lobby {
  items: LobbyEntry[]
  availableChannels: { id: number; name: string }[]
}

interface CampaignLobbyProps {
  channelId: number
  canManage: boolean
  canCreate: boolean
  openChannel: (id: number) => void
  onCreate: (channel: Channel) => void
  refresh: () => void
  hasUnread: (id: number) => boolean
  revision: number
}

export function CampaignLobby({ channelId, canManage, canCreate, openChannel, onCreate, refresh, hasUnread, revision }: CampaignLobbyProps) {
  const path = `/channels/${channelId}/tickets`
  const [data, setData] = useState<Lobby | null>(null)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [linking, setLinking] = useState(false)
  const [removing, setRemoving] = useState<LobbyEntry | null>(null)

  useEffect(() => {
    const request = new AbortController()
    api<Lobby>(path, 'GET', undefined, request.signal).then(result => {
      if (request.signal.aborted) return
      setData(result)
      setError('')
    }).catch(cause => {
      if (request.signal.aborted) return
      setData(null)
      setError(describeError(cause))
    })
    return () => request.abort()
  }, [path, revision])

  const available = data?.availableChannels.filter(channel => !data.items.some(item => item.channelId === channel.id)) ?? []

  return <div className="campaign-lobby">
    {canManage && <div className="lobby-actions">
      {canCreate && <button className="button primary" onClick={() => setCreating(true)}><Plus size={16} /> 创建跑团</button>}
      <button className="button subtle" disabled={!available.length} onClick={() => setLinking(true)}><Link2 size={16} /> 关联已有跑团</button>
    </div>}
    <ErrorText error={error} />
    {!data && !error && <p className="muted" role="status">正在读取跑团…</p>}
    {data && !data.items.length && <p className="muted">大厅里暂无可查看的跑团。</p>}
    <div className="lobby-grid">{data?.items.map(item => <article className="lobby-card" key={item.id}>
      <button className="lobby-open" onClick={() => openChannel(item.channelId)}>
        <Ticket size={21} aria-hidden="true" />
        <strong>{item.channelName}</strong>
        {item.title !== item.channelName && <span>{item.title}</span>}
        {item.description && <span>{item.description}</span>}
        <small>
          {item.started ? '已开团' : '筹备中'}
          {hasUnread(item.channelId) && <span className="lobby-unread"><i className="unread-dot" />未读</span>}
        </small>
      </button>
      {canManage && <button className="icon-button" aria-label={`移除 ${item.channelName} 的入口`} onClick={() => setRemoving(item)}><Trash2 size={16} /></button>}
    </article>)}</div>
    {creating && <Modal title="创建跑团" onClose={() => setCreating(false)}>
      <ActionForm onDone={() => setCreating(false)} submitLabel="创建跑团" onSubmit={async form => {
        const channel = await api<Channel>(`${path}/campaigns`, 'POST', {
          name: formValue(form, 'name'),
          description: formValue(form, 'description'),
          audienceAllowed: form.get('audienceAllowed') === 'on',
        })
        onCreate(channel)
        refresh()
      }}>
        <Field label="团名"><input name="name" required maxLength={60} /></Field>
        <Field label="简介"><textarea name="description" maxLength={500} rows={4} /></Field>
        <label className="checkbox-field"><input name="audienceAllowed" type="checkbox" defaultChecked /> 允许有频道查看权限的成员旁观</label>
      </ActionForm>
    </Modal>}
    {linking && <Modal title="关联已有跑团" onClose={() => setLinking(false)}>
      <ActionForm onDone={() => setLinking(false)} submitLabel="关联跑团" onSubmit={async form => {
        const selected = available.find(channel => channel.id === Number(form.get('channelId')))
        if (!selected) throw new Error('请选择要关联的跑团')
        await api(path, 'POST', { channelId: selected.id, title: selected.name, description: formValue(form, 'description') })
        refresh()
      }}>
        <Field label="跑团频道"><select name="channelId" required>{available.map(channel => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</select></Field>
        <Field label="简介"><textarea name="description" maxLength={500} rows={4} /></Field>
      </ActionForm>
    </Modal>}
    {removing && <Modal title="移除大厅入口" onClose={() => setRemoving(null)}>
      <ActionForm danger submitLabel="移除入口" onDone={() => setRemoving(null)} onSubmit={async () => {
        await api(`${path}/${removing.id}`, 'DELETE')
        refresh()
      }}>
        <p>移除「{removing.channelName}」在此大厅的入口？团员仍可从其他已关联的大厅进入。</p>
      </ActionForm>
    </Modal>}
  </div>
}
