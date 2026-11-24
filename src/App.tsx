import { ArrowLeft, ChevronDown, ChevronRight, Dices, Ellipsis, Flame, FolderPlus, Hash, House, Link2, LockKeyhole, LogOut, Menu, MessageCircle, PanelRight, Pencil, Pin, Plus, Settings2, Shield, Trash2, UserRoundPlus, Users, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, describeError, hasPermission, joinInvite, roleNames, serverIconSrc, type Category, type Channel, type Message, type Server, type ServerDetails, type User } from './api'
import { Auth } from './Auth'
import { Chat } from './Chat'
import { ManageDialog, type Dialog } from './Manage'
import { Avatar, ErrorText, Logo } from './ui'
import { Announcements } from './Announcements'
import { NotificationInbox } from './NotificationInbox'
import { useUnread } from './useUnread'
import { TabletopPanels } from './Tabletop'
import { CampaignLobby } from './CampaignLobby'
import { CampaignInvitations } from './Campaign'

function initialParam(name: string) {
  return new URLSearchParams(window.location.search).get(name)
}

function initialId(name: string) {
  const id = Number(initialParam(name))
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function adminUrl() {
  if (import.meta.env.VITE_ADMIN_URL) return import.meta.env.VITE_ADMIN_URL
  const url = new URL(window.location.origin)
  url.port = import.meta.env.DEV ? '5174' : '4174'
  return url.href
}

function removeParam(name: string) {
  const url = new URL(window.location.href)
  url.searchParams.delete(name)
  window.history.replaceState(null, '', url)
}

export function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [invite, setInvite] = useState(() => initialParam('invite')?.trim() || null)
  const [inviteError, setInviteError] = useState('')
  const [reset, setReset] = useState(() => initialParam('reset'))

  async function authenticated(account: User) {
    if (invite) {
      try {
        const server = await joinInvite(invite)
        const url = new URL(window.location.href)
        url.searchParams.set('server', String(server.id))
        url.searchParams.delete('channel')
        url.searchParams.delete('invite')
        window.history.replaceState(null, '', url)
        setInvite(null)
        setInviteError('')
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) throw error
        setInviteError(describeError(error))
      }
    }
    setUser(account)
  }

  const loadUser = useCallback(() => {
    setError('')
    setLoading(true)
    api<User>('/auth/me').then(setUser).catch(error => {
      if (!(error instanceof ApiError && error.status === 401)) setError(describeError(error))
    }).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    loadUser()
    const expire = () => setUser(null)
    window.addEventListener('auth-expired', expire)
    return () => window.removeEventListener('auth-expired', expire)
  }, [loadUser])

  if (loading) return <main className="boot-screen"><Logo /><p>正在连接营火…</p></main>
  if (error) return <main className="boot-screen"><Logo /><ErrorText error={error} /><button className="button primary" onClick={loadUser}>重新连接</button></main>
  if (reset || !user) return <Auth reset={reset} invite={invite} onAuthenticated={authenticated} onClearReset={() => { setReset(null); removeParam('reset'); setUser(null) }} />
  return <Workspace user={user} setUser={setUser} invite={invite} inviteError={inviteError}
    clearInvite={() => { setInvite(null); setInviteError(''); removeParam('invite') }} />
}

const compactMedia = '(max-width: 780px), (max-width: 1040px) and (orientation: landscape) and (pointer: coarse)'

function useCompactWorkspace() {
  const [compact, setCompact] = useState(() => window.matchMedia(compactMedia).matches)

  useEffect(() => {
    const media = window.matchMedia(compactMedia)
    const update = () => setCompact(media.matches)
    media.addEventListener('change', update)
    update()
    return () => media.removeEventListener('change', update)
  }, [])

  return compact
}

function useKeyboardViewport(workspace: { current: HTMLElement | null }) {
  useEffect(() => {
    const element = workspace.current
    const viewport = window.visualViewport
    if (!element || !viewport) return
    const update = () => {
      // Some mobile browsers shrink only the visual viewport when the keyboard opens.
      if (viewport.scale === 1 && window.innerHeight - viewport.height > 80) {
        element.style.setProperty('--keyboard-height', `${viewport.height}px`)
        element.style.setProperty('--keyboard-top', `${viewport.offsetTop}px`)
      } else {
        element.style.removeProperty('--keyboard-height')
        element.style.removeProperty('--keyboard-top')
      }
    }
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    update()
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [workspace])
}

function Workspace({ user, setUser, invite, inviteError, clearInvite }: {
  user: User
  setUser: (user: User | null) => void
  invite: string | null
  inviteError: string
  clearInvite: () => void
}) {
  const [servers, setServers] = useState<Server[]>([])
  const [serverId, setServerId] = useState<number | null>(() => initialId('server'))
  const [channelId, setChannelId] = useState<number | null>(() => initialId('channel'))
  const [lobbyContext, setLobbyContext] = useState<number | null>(null)
  const [details, setDetails] = useState<ServerDetails | null>(null)
  const [listLoading, setListLoading] = useState(true)
  const [serverLoading, setServerLoading] = useState(Boolean(serverId))
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(invite ? { type: 'join', error: inviteError } : null)
  const [notice, setNotice] = useState('')
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(() => !window.matchMedia('(max-width: 1040px)').matches)
  const [pinChannelId, setPinChannelId] = useState<number | null>(null)
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})
  const [changedMessage, setChangedMessage] = useState<Message | null>(null)
  const [tabletopRevision, setTabletopRevision] = useState(0)
  const [serverRevision, setServerRevision] = useState(0)
  const [connection, setConnection] = useState<'connecting' | 'online' | 'offline'>('connecting')
  const selection = useRef(serverId)
  const lastChannels = useRef(new Map<number, number>())
  const serverRequest = useRef(0)
  const serverMenu = useRef<HTMLDetailsElement>(null)
  const channelMenu = useRef<HTMLDetailsElement>(null)
  const workspace = useRef<HTMLElement>(null)
  const openNavButton = useRef<HTMLButtonElement>(null)
  const closeNavButton = useRef<HTMLButtonElement>(null)
  const openMembersButton = useRef<HTMLButtonElement>(null)
  const closeMembersButton = useRef<HTMLButtonElement>(null)
  const compact = useCompactWorkspace()
  const navDrawer = compact && navigationOpen
  const memberDrawer = compact && membersOpen && Boolean(details)
  const activeDrawer = navDrawer || memberDrawer

  useKeyboardViewport(workspace)
  useEffect(() => {
    if (!compact) setNavigationOpen(false)
  }, [compact])

  const closeDrawer = useCallback(() => {
    const trigger = navDrawer ? openNavButton : openMembersButton
    if (navDrawer) setNavigationOpen(false)
    else setMembersOpen(false)
    window.requestAnimationFrame(() => trigger.current?.focus())
  }, [navDrawer])

  useEffect(() => {
    if (!activeDrawer) return
    const closeButton = navDrawer ? closeNavButton : closeMembersButton
    closeButton.current?.focus()
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) closeDrawer()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [activeDrawer, navDrawer, closeDrawer])

  const refreshList = useCallback(async () => {
    setServers(await api<Server[]>('/servers'))
  }, [])

  useEffect(() => {
    refreshList().catch(error => setError(describeError(error))).finally(() => setListLoading(false))
  }, [refreshList])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 4200)
    return () => clearTimeout(timer)
  }, [notice])

  const fetchServer = useCallback(async (id: number) => {
    const request = ++serverRequest.current
    const data = await api<ServerDetails>(`/servers/${id}`)
    if (selection.current !== id || request !== serverRequest.current) return
    setDetails(data)
    setServerRevision(current => current + 1)
    setChannelId(current => {
      const preferred = current ?? lastChannels.current.get(id)
      if (preferred !== null && preferred !== undefined && data.channels.some(channel => channel.id === preferred)) return preferred
      const linked = new Set(data.campaignLobbies?.map(entry => entry.channelId))
      return data.channels.filter(channel => !linked.has(channel.id)).sort(sortPosition)[0]?.id ?? null
    })
  }, [])

  const selectServer = useCallback((id: number | null) => {
    setError('')
    if (selection.current === id) return
    selection.current = id
    setServerId(id)
    setDetails(null)
    setChannelId(null)
    setLobbyContext(null)
    setPinChannelId(null)
    setServerLoading(Boolean(id))
  }, [])

  useEffect(() => {
    if (!serverId) return
    let active = true
    fetchServer(serverId).catch(error => {
      if (!active || selection.current !== serverId) return
      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) selectServer(null)
      setError(describeError(error))
    }).finally(() => {
      if (active && selection.current === serverId) setServerLoading(false)
    })
    return () => { active = false }
  }, [serverId, fetchServer, selectServer])

  useEffect(() => {
    const url = new URL(window.location.href)
    if (serverId) url.searchParams.set('server', String(serverId))
    else url.searchParams.delete('server')
    if (serverId && channelId) url.searchParams.set('channel', String(channelId))
    else url.searchParams.delete('channel')
    if (url.href !== window.location.href) window.history.replaceState(null, '', url)
  }, [serverId, channelId])

  const refreshSelectedServer = useCallback(() => {
    if (serverId === null) return
    void fetchServer(serverId).catch(error => {
      if (selection.current !== serverId) return
      const message = describeError(error)
      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
        selectServer(null)
        void refreshList().catch(() => {})
      }
      setError(message)
    })
  }, [serverId, fetchServer, selectServer, refreshList])

  useEffect(() => {
    if (serverId === null) return
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') refreshSelectedServer()
    }
    const timer = setInterval(refreshVisible, 30000)
    window.addEventListener('focus', refreshVisible)
    document.addEventListener('visibilitychange', refreshVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refreshVisible)
      document.removeEventListener('visibilitychange', refreshVisible)
    }
  }, [serverId, refreshSelectedServer])

  const updateReadPosition = useCallback((channelId: number, lastReadMessageId: number) => {
    setDetails(current => current && {
      ...current,
      channels: current.channels.map(channel => channel.id === channelId ? {
        ...channel, lastReadMessageId,
        firstUnreadId: (channel.firstUnreadId ?? Infinity) <= lastReadMessageId ? null : channel.firstUnreadId,
      } : channel),
    })
  }, [])

  const selectChannel = (id: number, lobby: number | null = null) => {
    if (channelId !== id) setPinChannelId(null)
    setLobbyContext(lobby)
    setChannelId(id)
    if (navDrawer) closeDrawer()
  }

  function openCreatedCampaign(created: Channel, lobbyId: number, server: number) {
    if (selection.current !== server) return
    setDetails(current => {
      if (current?.id !== server || current.channels.some(item => item.id === created.id)) return current
      return {
        ...current,
        channels: [...current.channels, created],
        campaignLobbies: [...(current.campaignLobbies ?? []), { lobbyId, channelId: created.id }],
      }
    })
    selectChannel(created.id, lobbyId)
  }

  function navigateFromDrawer(id: number | null) {
    selectServer(id)
    if (navDrawer && id === null) closeDrawer()
  }

  async function logout() {
    try {
      await api('/auth/logout', 'POST')
      setUser(null)
    } catch (error) {
      setError(describeError(error))
    }
  }

  const refreshPermissions = useCallback(() => {
    refreshSelectedServer()
    void refreshList().catch(error => setError(describeError(error)))
  }, [refreshList, refreshSelectedServer])
  const unread = useUnread(refreshPermissions)
  const unreadServers = new Set(unread?.map(item => item.serverId))
  const unreadChannels = new Map(unread?.map(item => [item.channelId, item.firstUnreadId]))
  const selectedChannel = details?.channels.find(item => item.id === channelId)
  const channel = selectedChannel && {
    ...selectedChannel,
    firstUnreadId: unread === null ? selectedChannel.firstUnreadId : unreadChannels.get(selectedChannel.id) ?? null,
  }
  const legacyManager = details !== null && details.role !== 'MEMBER'
  const canManageChannels = details !== null && hasPermission(details, 'MANAGE_CHANNELS', legacyManager)
  const canManageChannel = Boolean(channel && hasPermission(channel, 'MANAGE_CHANNELS', canManageChannels))
  const canManageRoles = Boolean(details?.permissions && hasPermission(details, 'MANAGE_ROLES'))
  const canManageMembers = Boolean(details && hasPermission(details, 'MANAGE_MEMBERS', legacyManager))
  const canManageInvites = Boolean(details && hasPermission(details, 'MANAGE_INVITES', legacyManager))
  const canManageServer = Boolean(details && hasPermission(details, 'MANAGE_SERVER', legacyManager))
  const isTabletop = channel?.kind === 'TABLETOP'
  const panelLabel = isTabletop ? '频道面板' : '成员列表'
  const refreshTabletop = useCallback(() => setTabletopRevision(current => current + 1), [])
  useEffect(() => {
    if (isTabletop && !compact) setMembersOpen(true)
  }, [compact, isTabletop])
  const pinsOpen = Boolean(channel && channel.id === pinChannelId)
  const categories = [...(details?.categories ?? [])].sort(sortPosition)
  const showDialog = (dialog: Dialog) => {
    if (serverMenu.current) serverMenu.current.open = false
    if (channelMenu.current) channelMenu.current.open = false
    setDialog(dialog)
  }

  const campaignLobbies = details?.campaignLobbies ?? []
  const unreadIds = unread === null
    ? new Set(details?.channels.filter(item => item.firstUnreadId).map(item => item.id))
    : unreadChannels
  const lobbyUnread = new Set(campaignLobbies.filter(entry => unreadIds.has(entry.channelId)).map(entry => entry.lobbyId))
  const linkedCampaigns = new Set(campaignLobbies.map(entry => entry.channelId))
  const currentLobbies = new Set(campaignLobbies.filter(entry => entry.channelId === channelId).map(entry => entry.lobbyId))
  const availableLobbies = isTabletop ? details?.channels.filter(item => currentLobbies.has(item.id)).sort(sortPosition) ?? [] : []
  const lobby = availableLobbies.find(item => item.id === lobbyContext) ?? availableLobbies[0]
  const hasUnread = (item: Channel) => item.kind === 'TICKET' ? lobbyUnread.has(item.id) : unreadIds.has(item.id)
  const selectedServer = details ?? servers.find(server => server.id === serverId)

  useEffect(() => {
    if (details && channelId !== null && details.channels.some(item => item.id === channelId)) {
      lastChannels.current.set(details.id, channelId)
    }
  }, [details, channelId])

  function categoryGroup(category: Category | null) {
    if (!details) return null
    // A player can retain access to a campaign even when its lobbies are outside their permissions.
    const channels = details.channels.filter(channel => channel.categoryId === (category?.id ?? null)
      && !linkedCampaigns.has(channel.id)).sort(sortPosition)
    if (!category && !channels.length && !canManageChannels) return null
    const open = category ? expanded[category.id] !== false : true
    return (
      <div className="channel-group" key={category?.id ?? 'uncategorized'}>
        <div className="group-heading">
          {category ? <button className="group-toggle" aria-expanded={open} onClick={() => setExpanded(current => ({ ...current, [category.id]: !open }))}>
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}<span>{category.name}</span>
            {!open && channels.some(hasUnread) && <span className="unread-dot" role="img" aria-label="有未读消息" />}
          </button> : <span>频道</span>}
          {(canManageChannels || (category && canManageRoles)) && <div className="group-actions">
            {!category && canManageChannels && <button className="mini-button" title="创建分类" aria-label="创建分类" onClick={() => showDialog({ type: 'category', server: details })}><FolderPlus size={15} /></button>}
            {canManageChannels && <button className="mini-button" title="创建频道" aria-label={category ? `在 ${category.name} 创建频道` : '创建无分类频道'} onClick={() => showDialog({ type: 'channel', server: details, categoryId: category?.id })}><Plus size={15} /></button>}
            {category && canManageRoles && <button className="mini-button" title="分类权限" aria-label={`${category.name}的分类权限`} onClick={() => showDialog({ type: 'settings', server: details, category })}><Shield size={14} /></button>}
            {category && canManageChannels && <>
              <button className="mini-button" title="编辑分类" aria-label={`编辑 ${category.name}`} onClick={() => showDialog({ type: 'category', server: details, category })}><Pencil size={13} /></button>
              <button className="mini-button" title="删除分类" aria-label={`删除 ${category.name}`} onClick={() => showDialog({ type: 'confirm', title: '删除分类', description: `删除「${category.name}」分类？其频道将移到无分类。`, path: `/categories/${category.id}`, serverId: details.id })}><Trash2 size={13} /></button>
            </>}
          </div>}
        </div>
        {open && channels.map(item => (
          <button key={item.id} className={`nav-channel ${item.id === channelId || item.id === lobby?.id ? 'selected' : ''} ${hasUnread(item) ? 'unread' : ''}`} aria-current={item.id === channelId ? 'page' : item.id === lobby?.id ? 'location' : undefined} onClick={() => selectChannel(item.id)}>
            <ChannelIcon channel={item} size={16} />
            <span>{item.name}</span>
            {hasUnread(item) && <span className="unread-dot" role="img" aria-label="有未读消息" />}
          </button>
        ))}
      </div>
    )
  }

  const memberList = details && (['OWNER', 'ADMIN', 'MEMBER'] as const).map(role => {
    const members = details.members.filter(member => member.role === role)
    return members.length > 0 && <div className="member-group" key={role}>
      <h3>{roleNames[role]} <span>{members.length}</span></h3>
      {members.map(member => {
        const manageable = canManageMembers && member.id !== user.id && member.role !== 'OWNER'
          && (details.role === 'OWNER' || member.role === 'MEMBER')
        return <div className="member-row" key={member.id}>
          <Avatar name={member.name} url={member.avatarUrl} online={member.online} />
          <span>{member.name}<small>{member.online ? '在线' : '离线'}</small></span>
          {manageable && <button className="icon-button" aria-label={`管理 ${member.name}`} onClick={() => showDialog({ type: 'member', server: details, member })}><Ellipsis size={16} /></button>}
        </div>
      })}
    </div>
  })
  const closePanelButton = <button ref={closeMembersButton} className="icon-button" title={`关闭${panelLabel}`} aria-label={`关闭${panelLabel}`} onClick={closeDrawer}><X size={18} /></button>
  const openDialog = dialog?.type === 'settings' && details?.id === dialog.server.id
    ? {
      ...dialog, server: details,
      channel: details.channels.find(item => item.id === dialog.channel?.id) ?? dialog.channel,
      category: details.categories.find(item => item.id === dialog.category?.id) ?? dialog.category,
    }
    : dialog

  return (
    <main ref={workspace} className={`workspace ${navDrawer ? 'nav-open' : ''} ${membersOpen && details ? 'members-open' : ''} ${isTabletop ? 'tabletop-workspace' : ''}`}>
      {activeDrawer && <button className="nav-scrim" aria-hidden="true" tabIndex={-1} onClick={closeDrawer} />}
      <aside id="workspace-navigation" className="sidebar" aria-label="服务器与频道" inert={memberDrawer}>
        <nav className="server-rail" aria-label="我的服务器" aria-busy={listLoading}>
          <button className="rail-button rail-home" type="button" onClick={() => navigateFromDrawer(null)} title="首页" aria-label="首页" aria-current={serverId === null ? 'page' : undefined}>
            <Flame size={23} />
          </button>
          <div className="rail-divider" />
          {servers.map(server => (
            <button className="rail-button rail-server" type="button" key={server.id} onClick={() => navigateFromDrawer(server.id)}
              title={server.name} aria-label={unreadServers.has(server.id) ? `${server.name}，有未读消息` : server.name} aria-current={server.id === serverId ? 'page' : undefined}>
              <Avatar name={server.name} url={serverIconSrc(server.iconUrl)} />
              {unreadServers.has(server.id) && <span className="unread-dot" aria-hidden="true" />}
            </button>
          ))}
          <button className="rail-button rail-action" type="button" title="创建服务器" aria-label="创建服务器" onClick={() => showDialog({ type: 'server' })}><Plus size={21} /></button>
          <button className="rail-button rail-action" type="button" title="加入服务器" aria-label="加入服务器" onClick={() => showDialog({ type: 'join' })}><Link2 size={19} /></button>
        </nav>
        <div className="channel-sidebar">
          <header className="side-heading">
            {details ? <details className="server-menu" key={details.id} ref={serverMenu}>
              <summary className="server-menu-trigger" aria-label={`${details.name}的服务器操作`}>
                <span>{details.name}</span><ChevronDown size={16} />
              </summary>
              <div className="drop-menu">
                {canManageInvites && <button onClick={() => showDialog({ type: 'invites', server: details })}><UserRoundPlus size={16} /> 邀请同伴</button>}
                {(canManageServer || canManageRoles || (details.permissions && (canManageMembers || canManageInvites))) &&
                  <button onClick={() => showDialog({ type: details.permissions ? 'settings' : 'server', server: details })}><Settings2 size={16} /> 服务器设置</button>}
                {canManageChannels && <>
                  <button onClick={() => showDialog({ type: 'category', server: details })}><FolderPlus size={16} /> 创建分类</button>
                  <button onClick={() => showDialog({ type: 'channel', server: details })}><Plus size={16} /> 创建频道</button>
                </>}
                {details.role !== 'OWNER' && <button className="text-danger" onClick={() => showDialog({
                  type: 'confirm', title: '退出服务器', description: `确定退出「${details.name}」？`, path: `/servers/${details.id}/membership`,
                  onSuccess: () => {
                    selectServer(null)
                    void refreshList().catch(error => setError(describeError(error)))
                  },
                })}><LogOut size={16} /> 退出服务器</button>}
              </div>
            </details> : <span className="side-title">{selectedServer?.name ?? '营火'}</span>}
            <button ref={closeNavButton} className="icon-button close-mobile" aria-label="关闭导航" onClick={closeDrawer}><X size={20} /></button>
          </header>
          <div className="sidebar-scroll">
            {serverId === null ? <button className="nav-home selected" onClick={() => navigateFromDrawer(null)} aria-current="page"><House size={17} /> 首页</button>
              : details ? <nav aria-label="频道">
                {categoryGroup(null)}
                {categories.map(categoryGroup)}
                {!details.channels.length && <p className="side-caption">暂无可见频道。</p>}
              </nav> : <p className="side-caption">正在读取频道…</p>}
          </div>
          <footer className="account-bar">
            <button className="account" aria-label="编辑个人资料" onClick={() => showDialog({ type: 'profile' })}>
              <Avatar name={user.name} url={user.avatarUrl} online /><span><strong>{user.name}</strong><small>个人资料</small></span>
            </button>
            <button className="icon-button" aria-label="退出登录" title="退出登录" onClick={() => void logout()}><LogOut size={17} /></button>
          </footer>
        </div>
      </aside>
      <header className="topbar" inert={activeDrawer}>
        <button ref={openNavButton} className="icon-button mobile-nav-toggle" aria-label="打开导航" aria-controls="workspace-navigation" aria-expanded={navDrawer} onClick={() => {
          setMembersOpen(false)
          setNavigationOpen(true)
        }}><Menu size={21} /></button>
        <div className="conversation-title">
          {lobby ? <>
            <button className="lobby-back" aria-label={`返回${lobby.name}`} title={`返回${lobby.name}`} onClick={() => selectChannel(lobby.id)}>
              <ArrowLeft size={17} aria-hidden="true" /><span>{lobby.name}</span>
            </button>
            <ChevronRight className="lobby-divider" size={14} aria-hidden="true" />
          </> : channel ? <ChannelIcon channel={channel} size={19} /> : <House size={18} />}
          <h1>{channel?.name ?? selectedServer?.name ?? '首页'}</h1>
        </div>
        <div className="topbar-actions">
          {channel && channel.kind !== 'TICKET' && <span className={`connection ${connection}`} title="消息实时连接"><i /><span>{connection === 'online' ? '已连接' : connection === 'offline' ? '正在重连' : '连接中'}</span></span>}
          {channel && channel.kind !== 'TICKET' && <button className={`icon-button ${pinsOpen ? 'pressed' : ''}`} aria-label="频道置顶" title="频道置顶" aria-expanded={pinsOpen}
            onClick={() => setPinChannelId(pinsOpen ? null : channel.id)}><Pin size={18} /></button>}
          {details && <>
            <button ref={openMembersButton} className={`icon-button ${membersOpen ? 'pressed' : ''}`} aria-label={panelLabel} title={panelLabel} aria-expanded={membersOpen} aria-controls="workspace-members" onClick={() => {
              setNavigationOpen(false)
              setMembersOpen(current => !current)
            }}>{isTabletop ? <PanelRight size={18} /> : <Users size={18} />}</button>
            {(canManageChannel || canManageRoles) && channel && <details className="server-menu" key={channel.id} ref={channelMenu}>
              <summary className="icon-button" aria-label="频道操作" title="频道操作"><Ellipsis size={20} /></summary>
              <div className="drop-menu">
                {canManageChannel && <button onClick={() => showDialog({ type: 'channel', server: details, channel })}><Pencil size={16} /> 编辑频道</button>}
                {canManageRoles && <button onClick={() => showDialog({ type: 'settings', server: details, channel })}><Shield size={16} /> 频道权限</button>}
                {canManageChannel && <button className="text-danger" onClick={() => showDialog({
                  type: 'confirm',
                  title: isTabletop ? '归档跑团' : '删除频道',
                  description: isTabletop ? `归档「${channel.name}」？成员将无法从大厅和原有链接进入，团内数据会保留。`
                    : `确定删除 #${channel.name}？其聊天历史将无法通过频道查看。`,
                  path: `/channels/${channel.id}`, serverId: details.id,
                })}><Trash2 size={16} /> {isTabletop ? '归档跑团' : '删除频道'}</button>}
              </div>
            </details>}
          </>}
          {import.meta.env.VITE_NOTIFICATIONS === 'true' && <NotificationInbox key={user.id} openChannel={(server, target) => {
            selectServer(server)
            selectChannel(target)
            if (serverId === server) refreshSelectedServer()
          }} refreshServer={refreshSelectedServer} />}
          {user.platformAdmin && <a className="icon-button" href={adminUrl()} aria-label="运营后台" title="运营后台"><Shield size={18} /></a>}
        </div>
      </header>
      <section className="main-panel" inert={activeDrawer} aria-label={channel ? `频道 ${channel.name}` : '首页'}>
        <Announcements key={user.id} userId={user.id} />
        {error && <div className="workspace-error"><ErrorText error={error} /></div>}
        {details && <CampaignInvitations key={details.id} serverId={details.id} refresh={fetchServer} openChannel={selectChannel} revision={serverRevision} />}
        {serverLoading ? <p className="muted status-text">正在读取服务器…</p> : details && channel?.kind === 'TICKET' ? (
          <CampaignLobby key={channel.id} channelId={channel.id} canManage={canManageChannel}
            canCreate={Boolean(details.campaignLobbies) && canManageChannels}
            openChannel={id => selectChannel(id, channel.id)} onCreate={created => openCreatedCampaign(created, channel.id, details.id)}
            refresh={refreshSelectedServer} hasUnread={id => unreadIds.has(id)} revision={serverRevision} />
        ) : channel ? (
          <Chat key={channel.id} channel={channel} user={user} canManage={hasPermission(channel, 'MANAGE_MESSAGES', legacyManager)}
            canSend={hasPermission(channel, 'SEND_MESSAGES', true)} onTabletopChange={isTabletop ? refreshTabletop : undefined}
            openDialog={showDialog} changedMessage={changedMessage}
            reportStatus={setConnection} refreshServer={refreshSelectedServer} updateReadPosition={updateReadPosition}
            pinsOpen={pinsOpen} setPinsOpen={open => setPinChannelId(open ? channel.id : null)} />
        ) : details ? <div className="empty-panel">
          <span className="feature-icon"><MessageCircle size={27} /></span>
          <h2>{details.name}</h2>
          <p className="muted">{canManageChannels ? '创建频道，让成员开始聊天。' : '此服务器暂无你可访问的频道。'}</p>
          {canManageChannels && <div className="empty-channel-actions">
            <button className="button primary" onClick={() => showDialog({ type: 'channel', server: details })}><Plus size={17} /> 创建频道</button>
            <button className="button subtle" onClick={() => showDialog({ type: 'category', server: details })}><FolderPlus size={17} /> 创建分类</button>
          </div>}
        </div> : <Home user={user} servers={servers} unreadServers={unreadServers} selectServer={selectServer} openDialog={showDialog} />}
      </section>
      {details && membersOpen && <aside id="workspace-members" className={`members-panel ${isTabletop ? 'tabletop-panel' : ''}`} aria-label={panelLabel} inert={navDrawer}>
        {isTabletop && channel ? <TabletopPanels key={channel.id} channel={channel} user={user} legacyManager={legacyManager}
          revision={tabletopRevision} closeButton={closePanelButton} members={memberList} serverMembers={details.members} refreshServer={refreshSelectedServer} /> : <>
          <div className="members-heading"><h2>成员 <span>{details.members.length}</span></h2>{closePanelButton}</div>
          {memberList}
        </>}
      </aside>}
      {openDialog && <ManageDialog dialog={openDialog} close={() => setDialog(null)} user={user} invite={invite}
        fetchServer={fetchServer} refreshList={refreshList} selectServer={selectServer} selectChannel={selectChannel}
        setUser={updated => {
          setUser(updated)
          refreshSelectedServer()
        }} clearInvite={clearInvite} onMessage={setChangedMessage} notify={setNotice} />}
      {notice && <p role="status" className="toast">{notice}</p>}
    </main>
  )
}

function ChannelIcon({ channel, size }: { channel: Channel; size: number }) {
  if (channel.privateChannel) return <LockKeyhole size={size} />
  return channel.kind === 'TABLETOP' || channel.kind === 'TICKET' ? <Dices size={size} /> : <Hash size={size} />
}

function sortPosition(first: Category | Channel, second: Category | Channel) {
  return first.position - second.position || first.id - second.id
}

function Home({ user, servers, unreadServers, selectServer, openDialog }: {
  user: User
  servers: Server[]
  unreadServers: Set<number>
  selectServer: (id: number) => void
  openDialog: (dialog: Dialog) => void
}) {
  return (
    <div className="home">
      <section className="home-banner">
        <span className="banner-icon"><Flame size={24} /></span>
        <div className="banner-text">
          <h1>你好，{user.name}</h1>
          <p>{servers.length ? '选择一个服务器继续聊天。' : '创建跑团服务器，或使用邀请链接加入。'}</p>
        </div>
      </section>
      {servers.length > 0 && <section className="home-servers">
        <h2>我的服务器</h2>
        <div className="home-server-list">
          {servers.map(server => <button className="home-server" key={server.id} onClick={() => selectServer(server.id)}>
            <Avatar name={server.name} url={serverIconSrc(server.iconUrl)} /><span><strong>{server.name}</strong><small>{roleNames[server.role]}</small></span>
            {unreadServers.has(server.id) && <span className="unread-dot" role="img" aria-label="有未读消息" />}
            <ChevronRight size={17} />
          </button>)}
        </div>
      </section>}
      {!servers.length && <div className="home-actions">
        <button className="button primary" onClick={() => openDialog({ type: 'server' })}><Plus size={17} /> 创建服务器</button>
        <button className="button subtle" onClick={() => openDialog({ type: 'join' })}><Link2 size={17} /> 加入服务器</button>
      </div>}
    </div>
  )
}
