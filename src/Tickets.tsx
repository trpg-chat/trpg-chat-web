import { Plus, Ticket, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api, describeError } from './api'
import { ActionForm, ErrorText, Field, formValue, Modal } from './ui'
import './Campaign.css'

interface TicketItem { id: number; title: string; description: string; channelId: number; channelName: string; started: boolean }
interface Board { items: TicketItem[]; availableChannels: { id: number; name: string }[] }

export function Tickets({ channelId, canManage, openChannel, revision }: { channelId: number; canManage: boolean; openChannel: (id: number) => void; revision: number }) {
  const path = `/channels/${channelId}/tickets`
  const [data, setData] = useState<Board | null>(null)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<TicketItem | null>(null)
  const reload = useCallback(async () => { setData(await api<Board>(path)); setError('') }, [path])
  useEffect(() => {
    let active = true
    const refresh = () => api<Board>(path).then(result => { if (active) { setData(result); setError('') } }).catch(cause => { if (active) setError(describeError(cause)) })
    void refresh()
    return () => { active = false }
  }, [path, revision])
  const available = data?.availableChannels?.filter(channel => !data.items.some(item => item.channelId === channel.id)) ?? []
  return <div className="ticket-board">
    <div className="campaign-heading"><div><h2>跑团工单</h2><p className="muted">选择工单，进入对应的跑团频道。</p></div>
      {canManage && <button className="button primary" disabled={!available.length} onClick={() => setAdding(true)}><Plus size={16} /> 添加工单</button>}</div>
    <ErrorText error={error} />
    {!data && !error && <p className="muted" role="status">正在读取工单…</p>}
    {data && !data.items.length && <p className="muted">暂时没有工单。{canManage && !available.length ? '请先创建跑团频道。' : ''}</p>}
    <div className="ticket-grid">{data?.items.map(item => <article className="ticket-card" key={item.id}>
      <button className="ticket-open" onClick={() => openChannel(item.channelId)}><Ticket size={21} /><strong>{item.title}</strong><span>{item.description}</span><small>#{item.channelName} · {item.started ? '已开团' : '筹备中'}</small></button>
      {canManage && <button className="icon-button" aria-label={`删除工单 ${item.title}`} onClick={() => setRemoving(item)}><Trash2 size={16} /></button>}
    </article>)}</div>
    {adding && <Modal title="添加工单" onClose={() => setAdding(false)}><ActionForm onDone={() => setAdding(false)} submitLabel="添加工单" onSubmit={async form => {
      await api(path, 'POST', { title: formValue(form, 'title'), description: formValue(form, 'description'), channelId: Number(form.get('channelId')) }); await reload()
    }}><Field label="标题"><input name="title" required maxLength={80} /></Field><Field label="说明"><textarea name="description" maxLength={500} rows={4} /></Field>
      <Field label="关联跑团频道"><select name="channelId" required>{available.map(channel => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</select></Field></ActionForm></Modal>}
    {removing && <Modal title="删除工单" onClose={() => setRemoving(null)}><ActionForm danger submitLabel="删除工单" onDone={() => setRemoving(null)} onSubmit={async () => { await api(`${path}/${removing.id}`, 'DELETE'); await reload() }}><p>删除「{removing.title}」工单？关联的跑团频道会保留。</p></ActionForm></Modal>}
  </div>
}
