import { api, joinInvite, roleNames, type Category, type Channel, type Member, type Message, type ServerDetails, type User } from './api'
import { ActionForm, Field, formValue, Modal } from './ui'
import { InviteSettings, ServerSettingsDialog } from './ServerSettings'
import { saveServer, ServerFields } from './ServerFields'
import { CharacterWorkshop } from './CharacterWorkshop'
import { PersonalCharacters } from './PersonalCharacters'

export type Dialog =
  | { type: 'server'; server?: ServerDetails }
  | { type: 'characters'; serverId: number; ruleDice?: boolean }
  | { type: 'personal-characters' }
  | { type: 'settings'; server: ServerDetails; channel?: Channel; category?: Category }
  | { type: 'category'; server: ServerDetails; category?: Category }
  | { type: 'channel'; server: ServerDetails; channel?: Channel; categoryId?: number }
  | { type: 'invites'; server: ServerDetails }
  | { type: 'join'; error?: string }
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
  if (dialog.type === 'personal-characters') {
    return <PersonalCharacters close={close} />
  }

  if (dialog.type === 'characters') {
    return <CharacterWorkshop key={dialog.serverId} serverId={dialog.serverId} ruleDice={dialog.ruleDice} close={close} />
  }

  if (dialog.type === 'settings') {
    return <ServerSettingsDialog server={dialog.server} channel={dialog.channel} category={dialog.category} actorId={user.id} close={close} refresh={async () => {
      await Promise.all([fetchServer(dialog.server.id), refreshList()])
    }} />
  }

  if (dialog.type === 'server') {
    const { server } = dialog
    return (
      <Modal title={server ? '编辑服务器' : '创建服务器'} onClose={close}>
        <ActionForm submitLabel={server ? '保存' : '创建服务器'} onDone={close} onSubmit={async data => {
          const saved = await saveServer(data, server)
          await refreshList()
          if (server) await fetchServer(server.id)
          else selectServer(saved.id)
        }}>
          <ServerFields server={server} />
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
    const editPrivacy = channel?.kind !== 'TABLETOP' && (!channel || !server.permissions || server.permissions.includes('MANAGE_ROLES'))
    return (
      <Modal title={channel ? '编辑频道' : '创建频道'} onClose={close}>
        <ActionForm submitLabel={channel ? '保存' : '创建频道'} onDone={close} onSubmit={async data => {
          const fields = {
            name: formValue(data, 'name'),
            categoryId: Number(data.get('categoryId')) || null,
            ...(editPrivacy ? { privateChannel: data.get('privateChannel') === 'on' } : {}),
          }
          const saved = channel
            ? await api<Channel>(`/channels/${channel.id}`, 'PATCH', { ...fields, position: Number(data.get('position')) })
            : await api<Channel>(`/servers/${server.id}/channels`, 'POST', server.permissions ? { ...fields, kind: data.get('kind') } : fields)
          await fetchServer(server.id)
          if (!channel && saved?.id) selectChannel(saved.id)
        }}>
          <Field label="频道名称"><input name="name" required maxLength={60} defaultValue={channel?.name} placeholder="冒险闲聊" /></Field>
          {!channel && server.permissions && <Field label="频道类型">
            <select name="kind" defaultValue="TEXT">
              <option value="TEXT">文字频道</option>
              {!server.campaignLobbies && <option value="TABLETOP">跑团频道</option>}
              <option value="TICKET">跑团大厅</option>
            </select>
          </Field>}
          <Field label="所属分类">
            <select name="categoryId" defaultValue={channel?.categoryId ?? categoryId ?? ''}>
              <option value="">无分类</option>
              {server.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          {channel && <Field label="排序位置（越小越靠前）"><input name="position" type="number" required min={0} max={99999} defaultValue={channel.position} /></Field>}
          {channel?.kind === 'TABLETOP' ? <p className="muted">旁观权限可在频道面板的「团务」中调整。</p> : <label className="checkbox-field">
            <input name="privateChannel" type="checkbox" defaultChecked={channel?.privateChannel} disabled={!editPrivacy} />
            {server.permissions ? '私密频道' : '私密频道，仅服主和管理员可见'}
          </label>}
        </ActionForm>
      </Modal>
    )
  }

  if (dialog.type === 'invites') {
    return <Modal title="邀请同伴" onClose={close}>
      <InviteSettings server={dialog.server} />
    </Modal>
  }

  if (dialog.type === 'join') {
    return (
      <Modal title="加入服务器" onClose={close}>
        <ActionForm initialError={dialog.error} submitLabel="接受邀请" onDone={close} onSubmit={async data => {
          const server = await joinInvite(formValue(data, 'invite'))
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
