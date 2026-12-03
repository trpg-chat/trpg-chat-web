import { Check, Copy, Link2, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type ComponentProps } from 'react'
import {
  api, describeError, formatDay, formatTime, hasPermission, inviteLink, roleNames, serverIconSrc,
  type Category, type Channel, type Invite, type Member, type Role, type ServerDetails,
} from './api'
import { ActionForm, Avatar, ErrorText, Field, formValue, Modal } from './ui'
import { saveServer, ServerFields } from './ServerFields'
import './ServerSettings.css'

const permissions = [
  ['VIEW_CHANNEL', '查看频道', '查看频道、聊天记录和已启用的面板。'],
  ['SEND_MESSAGES', '发送消息', '在主聊天区发言、回复和掷骰。'],
  ['MANAGE_MESSAGES', '管理消息', '置顶消息或移除其他人的消息。'],
  ['MANAGE_CHANNELS', '管理频道', '创建、编辑和归档频道，管理分类。'],
  ['MANAGE_SERVER', '管理服务器', '修改服务器名称和图标。'],
  ['MANAGE_ROLES', '管理角色与权限', '管理可编辑的角色、成员角色以及分类和频道权限。'],
  ['MANAGE_MEMBERS', '管理成员', '移除权限范围内的成员。'],
  ['MANAGE_INVITES', '管理邀请', '创建和撤销邀请链接。'],
  ['MANAGE_PANELS', '配置跑团面板', '启用面板、更换当前地图和移除文件。'],
  ['UPLOAD_FILES', '上传文件', '添加跑团频道资料和地图文件。'],
  ['SEND_BARRAGE', '发送观众弹幕', '在观众弹幕面板发言。'],
  ['MANAGE_BARRAGE', '管理观众弹幕', '删除观众弹幕。'],
] as const

const channelPermissions = permissions.filter(([key]) => (
  key !== 'MANAGE_SERVER' && key !== 'MANAGE_ROLES' && key !== 'MANAGE_MEMBERS' && key !== 'MANAGE_INVITES'
))
const tabletopPermissions = new Set<string>(['MANAGE_PANELS', 'UPLOAD_FILES', 'SEND_BARRAGE', 'MANAGE_BARRAGE'])
const tabs = [
  ['overview', '概况', 'MANAGE_SERVER'],
  ['hosting', '实时分片', null],
  ['roles', '角色', 'MANAGE_ROLES'],
  ['members', '成员', 'MANAGE_MEMBERS'],
  ['invites', '邀请', 'MANAGE_INVITES'],
] as const

type SettingsTab = (typeof tabs)[number][0]
type OverrideState = 'inherit' | 'allow' | 'deny'

interface ServerRole {
  id: number
  name: string
  key: Role | null
  permissions: string[]
  builtin: boolean
  editable: boolean
  assignable: boolean
  overridable: boolean
}

interface RoleDirectory {
  roles: ServerRole[]
  assignments: { userId: number; roleIds: number[]; manageable: boolean; removable: boolean }[]
}

interface RoleOverride {
  roleId: number
  allow: string[]
  deny: string[]
}

interface ScopePermissions {
  roles: ServerRole[]
  overrides: RoleOverride[]
  editablePermissions?: string[]
}

interface SettingsProps {
  server: ServerDetails
  channel?: Channel
  category?: Category
  actorId: number
  close: () => void
  refresh: () => Promise<void>
}

function allowed(server: ServerDetails, permission: string) {
  return hasPermission(server, permission, server.role !== 'MEMBER')
}

function roleName(role: ServerRole) {
  return role.key ? roleNames[role.key] : role.name
}

function useSettingsData<T>(path: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setData(undefined)
    setError('')
    api<T>(path, 'GET', undefined, controller.signal).then(setData).catch(error => {
      if (!controller.signal.aborted) setError(describeError(error))
    })
    return () => controller.abort()
  }, [path, attempt])

  return {
    data, setData, error,
    retry: () => setAttempt(current => current + 1),
    reload: async () => {
      const latest = await api<T>(path)
      setData(latest)
      return latest
    },
  }
}

function LoadStatus({ error, retry }: { error: string; retry: () => void }) {
  if (!error) return <p className="muted" role="status">正在读取…</p>
  return (
    <div className="settings-stack">
      <ErrorText error={error} />
      <button className="button subtle" type="button" onClick={retry}>重试</button>
    </div>
  )
}

export function ServerSettingsDialog(props: SettingsProps) {
  const { server, channel, category, close } = props
  const path = category ? `/categories/${category.id}/permissions` : channel ? `/channels/${channel.id}/permissions` : null
  return (
    <Modal title={category ? '分类权限' : channel ? '频道权限' : '服务器设置'} onClose={close}>
      <div className="server-settings">
        {path
          ? <PermissionSettings key={path} path={path} server={server} channel={channel} category={category} refresh={props.refresh} />
          : <ServerSettings key={server.id} {...props} />}
      </div>
    </Modal>
  )
}

function ServerSettings({ server, actorId, refresh }: Pick<SettingsProps, 'server' | 'actorId' | 'refresh'>) {
  const visibleTabs = tabs.filter(([tab, , permission]) => (
    permission === null ? server.role === 'OWNER' :
      allowed(server, permission) || (tab === 'members' && allowed(server, 'MANAGE_ROLES'))
  ))
  const [tab, setTab] = useState<SettingsTab>(visibleTabs[0]?.[0] ?? 'overview')
  const active = visibleTabs.some(([value]) => value === tab) ? tab : visibleTabs[0]?.[0]

  return (
    <>
      <div className="settings-identity">
        <Avatar name={server.name} url={serverIconSrc(server.iconUrl)} />
        <strong>{server.name}</strong>
      </div>
      {visibleTabs.length ? (
        <nav className="settings-tabs" aria-label="设置分类">
          {visibleTabs.map(([value, title]) => (
            <button type="button" key={value} aria-pressed={value === active} className="button" onClick={() => setTab(value)}>
              {title}
            </button>
          ))}
        </nav>
      ) : <p className="muted">你目前没有可管理的服务器设置。</p>}
      {active === 'overview' && <OverviewSettings server={server} refresh={refresh} />}
      {active === 'hosting' && <RealtimePlacementSettings serverId={server.id} />}
      {active === 'roles' && <RoleSettings server={server} refresh={refresh} />}
      {active === 'members' && <MemberSettings server={server} actorId={actorId} refresh={refresh} />}
      {active === 'invites' && <InviteSettings server={server} />}
    </>
  )
}

function PermissionForm({ editable, ...props }: ComponentProps<typeof ActionForm> & { editable: boolean }) {
  if (!editable) return <div className="settings-stack">{props.children}</div>
  return <ActionForm {...props} />
}

function OverviewSettings({ server, refresh }: Pick<SettingsProps, 'server' | 'refresh'>) {
  const [status, setStatus] = useState('')
  return (
    <section aria-label="服务器概况">
      <ActionForm onDone={() => setStatus('已保存服务器设置。')} onSubmit={async form => {
        setStatus('')
        await saveServer(form, server)
        await refresh()
      }}>
        <ServerFields key={server.iconUrl} server={server} />
      </ActionForm>
      <p className="settings-status muted" role="status">{status}</p>
    </section>
  )
}

interface Placement {
  pool: string
  options: { id: string; available: boolean }[]
}

function RealtimePlacementSettings({ serverId }: { serverId: number }) {
  const path = `/servers/${serverId}/realtime-placement`
  const { data, error, retry, setData } = useSettingsData<Placement>(path)
  const [status, setStatus] = useState('')
  if (!data) return <LoadStatus error={error} retry={retry} />

  return (
    <section aria-label="实时分片">
      <p className="muted">切换后，成员的频道连接会自动重连，聊天记录会保留。</p>
      <ActionForm key={data.pool} submitLabel="保存分片" onDone={() => setStatus('实时分片已保存。')} onSubmit={async form => {
        setStatus('')
        setData(await api<Placement>(path, 'PUT', { pool: formValue(form, 'pool') }))
      }}>
        <Field label="频道实时分片">
          <select name="pool" defaultValue={data.pool}>
            {data.options.map(({ id, available }) => (
              <option key={id} value={id} disabled={!available}>
                {id === 'default' ? '默认分片' : id === 'secondary' ? '分片 2' : id}{available ? '' : '（暂不可用）'}
              </option>
            ))}
          </select>
        </Field>
      </ActionForm>
      <p className="settings-status muted" role="status">{status}</p>
    </section>
  )
}

function RoleSettings({ server, refresh }: Pick<SettingsProps, 'server' | 'refresh'>) {
  const path = `/servers/${server.id}/roles`
  const directory = useSettingsData<RoleDirectory>(path)
  const [selectedId, setSelectedId] = useState<number | 'new' | null>(null)
  const [status, setStatus] = useState('')
  if (!directory.data) return <LoadStatus error={directory.error} retry={directory.retry} />

  const roles = directory.data.roles
  const selected = roles.find(role => role.id === selectedId) ?? roles[0]
  const role = selectedId === 'new' ? undefined : selected
  const editing = !role || role.editable

  async function save(form: FormData) {
    setStatus('')
    const checked = new Set<string>(form.getAll('permissions').map(String))
    for (const key of role?.permissions ?? []) {
      if (!permissions.some(([known]) => known === key) || !allowed(server, key)) checked.add(key)
    }
    const saved = await api<ServerRole>(role ? `${path}/${role.id}` : path, role ? 'PATCH' : 'POST', {
      name: role?.builtin ? role.name : formValue(form, 'name'),
      permissions: [...checked],
    })
    await directory.reload()
    await refresh()
    setSelectedId(saved.id)
  }

  return (
    <section className="settings-stack" aria-label="服务器角色">
      <div className="settings-split">
        <Field label="角色">
          <select value={selectedId === 'new' ? 'new' : role?.id ?? ''} onChange={event => {
            setSelectedId(event.target.value === 'new' ? 'new' : Number(event.target.value))
            setStatus('')
          }}>
            {roles.map(item => <option key={item.id} value={item.id}>{roleName(item)}</option>)}
            <option value="new">新建角色</option>
          </select>
        </Field>
        {selectedId !== 'new' && <button type="button" className="button subtle" onClick={() => {
          setSelectedId('new')
          setStatus('')
        }}><Plus size={16} /> 新建角色</button>}
      </div>
      <PermissionForm editable={editing} key={role ? `${role.id}-${role.name}-${role.permissions.join(',')}` : 'new'} submitLabel={role ? '保存权限' : '创建角色'} onSubmit={save} onDone={() => {
        setStatus(role ? '已保存角色权限。' : '已创建角色。')
      }}>
        {!role?.builtin && <Field label="角色名称">
          <input name="name" required maxLength={40} defaultValue={role?.name} disabled={!editing} placeholder="地图管理员" />
        </Field>}
        <fieldset className="settings-fieldset" disabled={!editing}>
          <legend>服务器权限</legend>
          <div className="settings-permission-grid">
            {permissions.map(([key, label, description]) => (
              <label key={key} className="settings-permission">
                <input name="permissions" type="checkbox" value={key} defaultChecked={role?.permissions.includes(key)} disabled={!allowed(server, key)} />
                <span><strong>{label}</strong><small>{description}</small></span>
              </label>
            ))}
          </div>
        </fieldset>
      </PermissionForm>
      {!editing && <p className="muted">此角色在你的权限范围内为只读。</p>}
      {role?.editable && !role.builtin && (
        <details className="member-removal">
          <summary>删除角色</summary>
          <ActionForm danger submitLabel="确认删除角色" onSubmit={async () => {
            setStatus('')
            await api(`${path}/${role.id}`, 'DELETE')
            await directory.reload()
            await refresh()
          }} onDone={() => {
            setSelectedId(null)
            setStatus('已删除角色。')
          }}>
            <p className="muted">删除后，成员将失去此角色，频道中对应的权限设置也会移除。</p>
          </ActionForm>
        </details>
      )}
      <p className="settings-status muted" role="status">{status}</p>
    </section>
  )
}

function MemberSettings({ server, actorId, refresh }: Pick<SettingsProps, 'server' | 'actorId' | 'refresh'>) {
  const path = `/servers/${server.id}/members`
  const directory = useSettingsData<RoleDirectory>(`/servers/${server.id}/roles`)
  const [memberId, setMemberId] = useState<number>()
  const [status, setStatus] = useState('')
  const member = server.members.find(item => item.id === memberId) ?? server.members[0]
  if (!member) return <p className="muted">暂无成员。</p>
  if (!directory.data) return <LoadStatus error={directory.error} retry={directory.retry} />

  const memberAssignment = directory.data.assignments.find(item => item.userId === member.id)
  const assignment = memberAssignment?.roleIds ?? []
  const customRoles = directory.data.roles.filter(role => !role.builtin)
  const mayChangeBuiltin = server.role === 'OWNER' && member.id !== actorId && member.role !== 'OWNER'
  const mayAssign = Boolean(memberAssignment?.manageable)
  const mayRemove = Boolean(memberAssignment?.removable)

  function showMember(item: Member) {
    return `${item.name}（${roleNames[item.role]}${item.id === actorId ? ' · 你' : ''}）`
  }

  return (
    <section className="settings-stack" aria-label="服务器成员">
      <Field label="成员">
        <select value={member.id} onChange={event => {
          setStatus('')
          setMemberId(Number(event.target.value))
        }}>
          {server.members.map(item => <option key={item.id} value={item.id}>{showMember(item)}</option>)}
        </select>
      </Field>
      <div className="settings-identity">
        <Avatar name={member.name} url={member.avatarUrl} online={member.online} />
        <strong>{member.name}</strong><span className="muted">{roleNames[member.role]}</span>
      </div>
      {mayChangeBuiltin && (
        <ActionForm key={`builtin-${member.id}-${member.role}`} submitLabel="保存内置角色" onDone={() => setStatus('已更新内置角色。')} onSubmit={async form => {
          setStatus('')
          await api(`${path}/${member.id}`, 'PATCH', { role: formValue(form, 'role') })
          await directory.reload()
          await refresh()
        }}>
          <Field label="内置角色">
            <select name="role" defaultValue={member.role}>
              <option value="MEMBER">{roleNames.MEMBER}</option>
              <option value="ADMIN">{roleNames.ADMIN}</option>
            </select>
          </Field>
        </ActionForm>
      )}
      {customRoles.length ? (
        <PermissionForm editable={mayAssign} key={`custom-${member.id}-${assignment.join(',')}`} submitLabel="保存自定义角色" onDone={() => setStatus('已更新自定义角色。')} onSubmit={async form => {
          setStatus('')
          const roleIds = new Set(form.getAll('roleIds').map(Number))
          for (const roleId of assignment) {
            if (!customRoles.some(role => role.id === roleId && role.assignable)) roleIds.add(roleId)
          }
          await api(`${path}/${member.id}/roles`, 'PUT', { roleIds: [...roleIds] })
          await directory.reload()
          await refresh()
        }}>
          <fieldset className="settings-fieldset" disabled={!mayAssign}>
            <legend>自定义角色</legend>
            <div className="settings-permission-grid">
              {customRoles.map(role => (
                <label className="settings-permission" key={role.id}>
                  <input type="checkbox" name="roleIds" value={role.id} defaultChecked={assignment.includes(role.id)} disabled={!role.assignable} />
                  <span><strong>{roleName(role)}</strong><small>{role.permissions.length} 项服务器权限</small></span>
                </label>
              ))}
            </div>
          </fieldset>
        </PermissionForm>
      ) : <p className="muted">此服务器还没有自定义角色。</p>}
      {mayRemove && (
        <details className="member-removal" key={member.id}>
          <summary>移除成员</summary>
          <ActionForm danger submitLabel="确认移除" onSubmit={async () => {
            setStatus('')
            await api(`${path}/${member.id}`, 'DELETE')
            await directory.reload()
            await refresh()
          }} onDone={() => {
            setMemberId(undefined)
            setStatus('已移除成员。')
          }}>
            <p className="muted">移除「{member.name}」后，该成员需要重新使用邀请链接才能加入。</p>
          </ActionForm>
        </details>
      )}
      <p className="settings-status muted" role="status">{status}</p>
    </section>
  )
}

function PermissionSettings({ path, server, channel, category, refresh }: Pick<SettingsProps, 'server' | 'channel' | 'category' | 'refresh'> & { path: string }) {
  const label = category ? '分类权限' : '频道权限'
  const configuration = useSettingsData<ScopePermissions>(path)
  const [roleId, setRoleId] = useState<number>()
  const [status, setStatus] = useState('')
  const [conflict, setConflict] = useState('')
  if (!configuration.data) return <LoadStatus error={configuration.error} retry={configuration.retry} />

  const roles = configuration.data.roles.filter(role => role.key !== 'OWNER')
  const role = roles.find(item => item.id === roleId) ?? roles.find(item => item.overridable) ?? roles[0]
  if (!role) return <p className="muted">没有可设置{label}的角色。</p>
  const selected = configuration.data.overrides.find(item => item.roleId === role.id)
  const rows = channelPermissions.filter(([key]) => category || channel?.kind === 'TABLETOP' || !tabletopPermissions.has(key))
  const canEditPermission = (key: string) => channel ? hasPermission(channel, key, allowed(server, key))
    : Boolean(configuration.data?.editablePermissions?.includes(key))
  const canEditRole = role.overridable && rows.some(([key]) => canEditPermission(key))

  return (
    <section className="settings-stack" aria-label={label}>
      <div className="settings-identity"><strong>{category?.name ?? channel?.name}</strong><span className="muted">{server.name}</span></div>
      <Field label="角色">
        <select value={role.id} onChange={event => {
          setStatus('')
          setConflict('')
          setRoleId(Number(event.target.value))
        }}>
          {roles.map(item => <option key={item.id} value={item.id}>{roleName(item)}{item.overridable ? '' : '（只读）'}</option>)}
        </select>
      </Field>
      <p className="muted">{category
        ? '分类权限由其中的频道继承。频道单独设置的权限优先，同一层级内禁止优先。私密频道可单独开放查看权限。'
        : '继承使用所属分类和服务器角色的权限。频道单独设置的权限优先，同一层级内禁止优先。服主始终拥有访问权限。'}</p>
      {!canEditRole && <p className="muted">此角色的{label}在你的管理范围内为只读。</p>}
      <ErrorText error={conflict} />
      <PermissionForm editable={canEditRole} key={`${role.id}-${selected?.allow.join(',')}-${selected?.deny.join(',')}`} onDone={() => setStatus(`已保存${label}。`)} onSubmit={async form => {
        setStatus('')
        setConflict('')
        const latest = await api<ScopePermissions>(path)
        const previous = latest.overrides.find(item => item.roleId === role.id)
        if (previous?.allow.join(',') !== selected?.allow.join(',') || previous?.deny.join(',') !== selected?.deny.join(',')) {
          const message = '这个角色的权限刚刚被更新。请核对最新权限后重试。'
          configuration.setData(latest)
          setConflict(message)
          throw new Error(message)
        }
        const next = { roleId: role.id, allow: [...(previous?.allow ?? [])], deny: [...(previous?.deny ?? [])] }
        for (const [key] of rows) {
          const value = form.get(key) as OverrideState | null
          if (value == null) continue
          next.allow = next.allow.filter(item => item !== key)
          next.deny = next.deny.filter(item => item !== key)
          if (value === 'allow' || value === 'deny') next[value].push(key)
        }
        const overrides = latest.overrides.filter(item => item.roleId !== role.id)
        if (next.allow.length || next.deny.length) overrides.push(next)
        configuration.setData(await api<ScopePermissions>(path, 'PUT', {
          overrides,
          expectedPrevious: latest.overrides,
        }))
        await refresh()
      }}>
        <fieldset className="settings-fieldset" disabled={!canEditRole}>
          <legend>{label}</legend>
          {rows.map(([key, label, description]) => (
            <label className="settings-override" key={key}>
              <span><strong>{label}</strong><small>{key === 'MANAGE_CHANNELS' ? (category ? '编辑或归档分类内的频道。' : '编辑或归档此频道。') : description}</small></span>
              <select name={key} disabled={!canEditPermission(key)} defaultValue={selected?.deny.includes(key) ? 'deny' : selected?.allow.includes(key) ? 'allow' : 'inherit'}>
                <option value="inherit">继承</option>
                <option value="allow">允许</option>
                <option value="deny">禁止</option>
              </select>
            </label>
          ))}
        </fieldset>
      </PermissionForm>
      <p className="settings-status muted" role="status">{status}</p>
    </section>
  )
}

export function InviteSettings({ server }: { server: ServerDetails }) {
  const path = `/servers/${server.id}/invites`
  const directory = useSettingsData<Invite[]>(path)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [revoking, setRevoking] = useState('')
  const invites = directory.data

  async function create(event: FormData) {
    setError('')
    const invite = await api<Invite>(path, 'POST', { hours: Number(event.get('hours')) })
    directory.setData(current => [invite, ...(current ?? [])])
  }

  async function revoke(code: string) {
    setError('')
    setRevoking(code)
    try {
      await api(`${path}/${encodeURIComponent(code)}`, 'DELETE')
      directory.setData(current => current?.filter(item => item.code !== code))
    } catch (error) {
      setError(describeError(error))
    } finally {
      setRevoking('')
    }
  }

  async function copy(code: string) {
    setError('')
    try {
      await navigator.clipboard.writeText(inviteLink(code))
      setCopied(code)
    } catch {
      setError('无法访问剪贴板，请手动复制邀请链接。')
    }
  }

  if (!invites) return <LoadStatus error={directory.error} retry={directory.retry} />
  return (
    <section className="settings-stack" aria-label="服务器邀请">
      <ActionForm onDone={() => {}} submitLabel="生成邀请链接" onSubmit={create}>
        <Field label="邀请有效期">
          <select name="hours" defaultValue={24}>
            <option value={1}>1 小时</option>
            <option value={24}>24 小时</option>
            <option value={168}>7 天</option>
          </select>
        </Field>
      </ActionForm>
      <ErrorText error={error} />
      {!invites.length ? <p className="muted">暂无邀请链接。</p> : (
        <div className="invite-list">
          {invites.map(invite => (
            <div className="invite-item" key={invite.code}>
              <Link2 size={18} aria-hidden="true" />
              <div>
                <input readOnly aria-label="邀请链接" value={inviteLink(invite.code)} onFocus={event => event.target.select()} />
                <small>{formatDay(invite.expiresAt)} {formatTime(invite.expiresAt)} 到期</small>
              </div>
              <button className="icon-button" type="button" aria-label={copied === invite.code ? '已复制' : '复制链接'} onClick={() => void copy(invite.code)}>
                {copied === invite.code ? <Check size={17} /> : <Copy size={17} />}
              </button>
              <button className="icon-button" type="button" aria-label="撤销邀请" disabled={Boolean(revoking)} onClick={() => void revoke(invite.code)}>
                <Trash2 size={17} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
