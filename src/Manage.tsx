import { Check, Copy, Link2, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, describeError, formatDay, formatTime, inviteLink, parseInvite, roleNames, type Category, type Channel, type Invite, type Member, type Message, type Server, type ServerDetails, type User } from './api'
import { ActionForm, ErrorText, Field, formValue, Modal } from './ui'

export type Dialog =
  | { type: 'server'; server?: ServerDetails }
  | { type: 'category'; server: ServerDetails; category?: Category }
  | { type: 'channel'; server: ServerDetails; channel?: Channel; categoryId?: number }
  | { type: 'invites'; server: ServerDetails }
  | { type: 'join' }
  | { type: 'profile' }
  | { type: 'member'; server: ServerDetails; member: Member }
  | { type: 'message'; action: 'edit' | 'report'; message: Message }
  | { type: 'confirm'; title: string; description: string; path: string; serverId?: number; onSuccess?: () => void }

export function ManageDialog({
  dialog, close, user, invite, fetchServer, refreshList, selectServer, selectChannel, setUser, clearInvite, onMessage, notify,
}: {
  dialog: Dialog
  close: () => void
  user: User
  invite: string | null
  fetchServer: (id: number) => Promise<void>
  refreshList: () => Promise<void>
  selectServer: (id: number) => void
  selectChannel: (id: number) => void
  setUser: (user: User) => void
  clearInvite: () => void
  onMessage: (message: Message) => void
  notify: (message: string) => void
}) {
  if (dialog.type === 'server') {
    const { server } = dialog
    return (
      <Modal title={server ? '编辑服务器' : '创建服务器'} onClose={close}>
        <ActionForm submitLabel={server ? '保存' : '创建服务器'} onDone={close} onSubmit={async data => {
          const fields = { name: formValue(data, 'name'), iconUrl: formValue(data, 'iconUrl') || null }
          const saved = server ? await api<Server>(`/servers/${server.id}`, 'PATCH', fields) : await api<Server>('/servers', 'POST', fields)
          await refreshList()
          if (server) await fetchServer(server.id)
          else selectServer(saved.id)
        }}>
          <Field label="服务器名称"><input name="name" required maxLength={60} defaultValue={server?.name} placeholder="周末冒险团" /></Field>
          <Field label="服务器图标 URL（可选）"><input name="iconUrl" type="url" maxLength={1000} defaultValue={server?.iconUrl ?? ''} placeholder="https://…" /></Field>
        </ActionForm>
      </Modal>
    )
  }

  if (dialog.type === 'category') {
    const { server, category } = dialog
    return (
      <Modal title={category ? '编辑分类' : '创建分类'} onClose={close}>
        <ActionForm submitLabel={category ? '保存' : '创建分类'} onDone={close} onSubmit={async data => {
          const name = formValue(data, 'name')
          if (category) await api(`/categories/${category.id}`, 'PATCH', { name, position: Number(data.get('position')) })
          else await api(`/servers/${server.id}/categories`, 'POST', { name })
          await fetchServer(server.id)
        }}>
          <Field label="分类名称"><input name="name" required maxLength={60} defaultValue={category?.name} placeholder="团务" /></Field>
          {category && <Field label="排序位置（越小越靠前）"><input name="position" type="number" required min={0} max={99999} defaultValue={category.position} /></Field>}
        </ActionForm>
      </Modal>
    )
  }

  if (dialog.type === 'channel') {
    const { server, channel, categoryId } = dialog
    return (
      <Modal title={channel ? '编辑频道' : '创建文字频道'} onClose={close}>
        <ActionForm submitLabel={channel ? '保存' : '创建频道'} onDone={close} onSubmit={async data => {
          const fields = {
            name: formValue(data, 'name'),
            categoryId: Number(data.get('categoryId')) || null,
            privateChannel: data.get('privateChannel') === 'on',
          }
          const saved = channel
            ? await api<Channel>(`/channels/${channel.id}`, 'PATCH', { ...fields, position: Number(data.get('position')) })
            : await api<Channel>(`/servers/${server.id}/channels`, 'POST', fields)
          await fetchServer(server.id)
          if (!channel && saved?.id) selectChannel(saved.id)
        }}>
          <Field label="频道名称"><input name="name" required maxLength={60} defaultValue={channel?.name} placeholder="冒险闲聊" /></Field>
          <Field label="所属分类">
            <select name="categoryId" defaultValue={channel?.categoryId ?? categoryId ?? ''}>
              <option value="">无分类</option>
              {server.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          {channel && <Field label="排序位置（越小越靠前）"><input name="position" type="number" required min={0} max={99999} defaultValue={channel.position} /></Field>}
          <label className="checkbox-field"><input name="privateChannel" type="checkbox" defaultChecked={channel?.privateChannel} /> 私密频道，仅服主和管理员可见</label>
        </ActionForm>
      </Modal>
    )
  }

  if (dialog.type === 'invites') {
    return <InviteDialog server={dialog.server} close={close} />
  }

  if (dialog.type === 'join') {
    return (
      <Modal title="加入服务器" onClose={close}>
        <ActionForm submitLabel="接受邀请" onDone={close} onSubmit={async data => {
          const code = parseInvite(formValue(data, 'invite'))
          if (!code) throw new Error('请输入有效的邀请链接或邀请码')
          const server = await api<Server>(`/invites/${encodeURIComponent(code)}/join`, 'POST')
          await refreshList()
          selectServer(server.id)
          clearInvite()
          notify(`已加入 ${server.name}`)
        }}>
          <Field label="邀请链接或邀请码"><input name="invite" required maxLength={500} defaultValue={invite ?? ''} placeholder="粘贴邀请链接" /></Field>
        </ActionForm>
      </Modal>
    )
  }

  if (dialog.type === 'profile') {
    return (
      <Modal title="个人资料" onClose={close}>
        <ActionForm onDone={close} onSubmit={async data => {
          setUser(await api<User>('/auth/profile', 'PATCH', { name: formValue(data, 'name'), avatarUrl: formValue(data, 'avatarUrl') || null }))
        }}>
          <Field label="昵称"><input name="name" required maxLength={40} defaultValue={user.name} /></Field>
          <Field label="头像 URL（可选）"><input name="avatarUrl" type="url" maxLength={1000} defaultValue={user.avatarUrl ?? ''} placeholder="https://…" /></Field>
        </ActionForm>
      </Modal>
    )
  }

  if (dialog.type === 'member') {
    const { server, member } = dialog
    const path = `/servers/${server.id}/members/${member.id}`
    return (
      <Modal title={`管理成员 · ${member.name}`} onClose={close}>
        {server.role === 'OWNER' && (
          <ActionForm onDone={close} onSubmit={async data => {
            await api(path, 'PATCH', { role: formValue(data, 'role') })
            await fetchServer(server.id)
          }}>
            <Field label="服务器角色">
              <select name="role" defaultValue={member.role}>
                <option value="MEMBER">{roleNames.MEMBER}</option>
                <option value="ADMIN">{roleNames.ADMIN}</option>
              </select>
            </Field>
          </ActionForm>
        )}
        <details className="member-removal">
          <summary>移除成员</summary>
          <ActionForm onDone={close} danger submitLabel="确认移除" onSubmit={async () => {
            await api(path, 'DELETE')
            await fetchServer(server.id)
          }}>
            <p className="muted">移除后，该成员须重新接受邀请才能加入。</p>
          </ActionForm>
        </details>
      </Modal>
    )
  }

  if (dialog.type === 'message') {
    const editing = dialog.action === 'edit'
    return (
      <Modal title={editing ? '编辑消息' : '举报消息'} onClose={close}>
        <ActionForm submitLabel={editing ? '保存' : '提交举报'} onDone={close} onSubmit={async data => {
          const content = formValue(data, 'content')
          if (editing) onMessage(await api<Message>(`/messages/${dialog.message.id}`, 'PATCH', { body: content }))
          else {
            await api(`/messages/${dialog.message.id}/report`, 'POST', { reason: content })
            notify('举报已提交')
          }
        }}>
          <Field label={editing ? '消息内容' : '举报原因'}>
            <textarea name="content" required maxLength={editing ? 4000 : 500} rows={4} defaultValue={editing ? dialog.message.body : ''} />
          </Field>
        </ActionForm>
      </Modal>
    )
  }

  return (
    <Modal title={dialog.title} onClose={close}>
      <ActionForm submitLabel="确认" danger onDone={close} onSubmit={async () => {
        const message = await api<Message | undefined>(dialog.path, 'DELETE')
        if (dialog.path.startsWith('/messages/') && message?.id) onMessage(message)
        if (dialog.serverId) await fetchServer(dialog.serverId)
        dialog.onSuccess?.()
      }}>
        <p className="muted">{dialog.description}</p>
      </ActionForm>
    </Modal>
  )
}

function InviteDialog({ server, close }: { server: ServerDetails; close: () => void }) {
  const path = `/servers/${server.id}/invites`
  const [invites, setInvites] = useState<Invite[]>([])
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [revoking, setRevoking] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    api<Invite[]>(path, 'GET', undefined, controller.signal)
      .then(setInvites)
      .catch(error => { if (!controller.signal.aborted) setError(describeError(error)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [path])

  async function revoke(code: string) {
    setError('')
    setRevoking(code)
    try {
      await api(`${path}/${encodeURIComponent(code)}`, 'DELETE')
      setInvites(items => items.filter(item => item.code !== code))
    } catch (error) {
      setError(describeError(error))
    } finally {
      setRevoking('')
    }
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(inviteLink(code))
      setCopied(code)
    } catch {
      setError('无法访问剪贴板，请手动复制链接。')
    }
  }

  return (
    <Modal title="邀请同伴" onClose={close}>
      <p className="muted">服务器 · {server.name}</p>
      <ActionForm onDone={() => {}} submitLabel="生成邀请链接" onSubmit={async data => {
        const invite = await api<Invite>(path, 'POST', { hours: Number(data.get('hours')) })
        setInvites(items => [invite, ...items])
      }}>
        <Field label="有效期">
          <select name="hours" defaultValue={24}>
            <option value={1}>1 小时</option>
            <option value={24}>24 小时</option>
            <option value={168}>7 天</option>
          </select>
        </Field>
      </ActionForm>
      <ErrorText error={error} />
      <div className="invite-list">
        {loading ? <p className="muted">读取邀请中…</p> : !invites.length && <p className="muted">暂无邀请链接。</p>}
        {invites.map(invite => (
          <div className="invite-item" key={invite.code}>
            <Link2 size={18} aria-hidden="true" />
            <div>
              <input readOnly aria-label="邀请链接" value={inviteLink(invite.code)} onFocus={event => event.target.select()} />
              <small>{formatDay(invite.expiresAt)} {formatTime(invite.expiresAt)} 到期</small>
            </div>
            <button className="icon-button" aria-label={copied === invite.code ? '已复制' : '复制链接'} onClick={() => void copy(invite.code)}>{copied === invite.code ? <Check size={17} /> : <Copy size={17} />}</button>
            <button className="icon-button" aria-label="撤销邀请" disabled={Boolean(revoking)} onClick={() => void revoke(invite.code)}><Trash2 size={17} /></button>
          </div>
        ))}
      </div>
    </Modal>
  )
}
