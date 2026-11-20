import { ArrowDownRight, ChevronDown, ChevronRight, CircleHelp, Ellipsis, Flame, Folder, FolderPlus, Hash, House, Link2, LockKeyhole, LogOut, Menu, MessageCircle, Pencil, Plus, Settings2, Shield, Trash2, UserRoundPlus, Users, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, describeError, roleNames, type Category, type Channel, type Message, type Server, type ServerDetails, type User } from './api'
import { Auth } from './Auth'
import { Chat } from './Chat'
import { ManageDialog, type Dialog } from './Manage'
import { Avatar, ErrorText, Logo } from './ui'
import { Announcements } from './Announcements'
import { useUnread } from './useUnread'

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
  const [invite, setInvite] = useState(() => initialParam('invite'))
  const [reset, setReset] = useState(() => initialParam('reset'))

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
  if (reset || !user) return <Auth reset={reset} invite={invite} onUser={setUser} onClearReset={() => { setReset(null); removeParam('reset'); setUser(null) }} />
  return <Workspace user={user} setUser={setUser} invite={invite} clearInvite={() => { setInvite(null); removeParam('invite') }} />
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

function Workspace({ user, setUser, invite, clearInvite }: {
  user: User
  setUser: (user: User | null) => void
  invite: string | null
  clearInvite: () => void
}) {
  const [servers, setServers] = useState<Server[]>([])
  const [serverId, setServerId] = useState<number | null>(() => initialId('server'))
  const [channelId, setChannelId] = useState<number | null>(() => initialId('channel'))
  const [details, setDetails] = useState<ServerDetails | null>(null)
  const [listLoading, setListLoading] = useState(true)
  const [serverLoading, setServerLoading] = useState(Boolean(serverId))
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(invite ? { type: 'join' } : null)
  const [notice, setNotice] = useState('')
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(() => !window.matchMedia('(max-width: 1040px)').matches)
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})
  const [changedMessage, setChangedMessage] = useState<Message | null>(null)
  const [connection, setConnection] = useState<'connecting' | 'online' | 'offline'>('connecting')
  const selection = useRef(serverId)
  const serverRequest = useRef(0)
  const serverMenu = useRef<HTMLDetailsElement>(null)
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
    setChannelId(current => data.channels.some(channel => channel.id === current) ? current : [...data.channels].sort(sortPosition)[0]?.id ?? null)
  }, [])

  const selectServer = useCallback((id: number | null) => {
    setError('')
    setNavigationOpen(false)
    if (selection.current === id) return
    selection.current = id
    setServerId(id)
    setDetails(null)
    setChannelId(null)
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

  const selectChannel = (id: number) => {
    setChannelId(id)
    if (navDrawer) closeDrawer()
  }

  function navigateFromDrawer(id: number | null) {
    selectServer(id)
    if (navDrawer) closeDrawer()
  }

  async function logout() {
    try {
      await api('/auth/logout', 'POST')
      setUser(null)
    } catch (error) {
      setError(describeError(error))
    }
  }

  const unread = useUnread()
  const unreadServers = new Set(unread?.map(item => item.serverId))
  const unreadChannels = new Map(unread?.map(item => [item.channelId, item.firstUnreadId]))
  const selectedChannel = details?.channels.find(item => item.id === channelId)
  const channel = selectedChannel && {
    ...selectedChannel,
    firstUnreadId: unread === null ? selectedChannel.firstUnreadId : unreadChannels.get(selectedChannel.id) ?? null,
  }
  const canManage = details !== null && details.role !== 'MEMBER'
  const categories = [...(details?.categories ?? [])].sort(sortPosition)
  const showDialog = (dialog: Dialog) => {
    if (serverMenu.current) serverMenu.current.open = false
    setDialog(dialog)
  }

  function categoryGroup(category: Category | null) {
    if (!details) return null
    const channels = details.channels.filter(channel => channel.categoryId === (category?.id ?? null)).sort(sortPosition)
    if (!category && !channels.length) return null
    const open = category ? expanded[category.id] !== false : true
    return (
      <div className="channel-group" key={category?.id ?? 'uncategorized'}>
        <div className="group-heading">
          {category ? <button className="group-toggle" aria-expanded={open} onClick={() => setExpanded(current => ({ ...current, [category.id]: !open }))}>
            {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}<span>{category.name}</span>
          </button> : <span>频道</span>}
          {canManage && <div className="group-actions">
            <button className="mini-button" title="创建频道" aria-label={category ? `在 ${category.name} 创建频道` : '创建无分类频道'} onClick={() => showDialog({ type: 'channel', server: details, categoryId: category?.id })}><Plus size={15} /></button>
            {category && <>
              <button className="mini-button" title="编辑分类" aria-label={`编辑 ${category.name}`} onClick={() => showDialog({ type: 'category', server: details, category })}><Pencil size={13} /></button>
              <button className="mini-button" title="删除分类" aria-label={`删除 ${category.name}`} onClick={() => showDialog({ type: 'confirm', title: '删除分类', description: `删除「${category.name}」分类？其频道将移到无分类。`, path: `/categories/${category.id}`, serverId: details.id })}><Trash2 size={13} /></button>
            </>}
          </div>}
        </div>
        {open && channels.map(item => {
          const hasUnread = unread === null ? Boolean(item.firstUnreadId) : unreadChannels.has(item.id)
          return <button key={item.id} className={`nav-channel ${item.id === channelId ? 'selected' : ''} ${hasUnread ? 'unread' : ''}`} aria-current={item.id === channelId ? 'page' : undefined} onClick={() => selectChannel(item.id)}>
            {item.privateChannel ? <LockKeyhole size={15} /> : <Hash size={16} />}
            <span>{item.name}</span>
            {hasUnread && <span className="unread-dot" role="img" aria-label="有未读消息" />}
          </button>
        })}
      </div>
    )
  }

  return (
    <main ref={workspace} className={`workspace ${navDrawer ? 'nav-open' : ''} ${membersOpen && details ? 'members-open' : ''}`}>
      {activeDrawer && <button className="nav-scrim" aria-hidden="true" tabIndex={-1} onClick={closeDrawer} />}
      <aside id="workspace-navigation" className="sidebar" aria-label="服务器与频道" inert={memberDrawer}>
        <header className="side-heading">
          <Logo />
          <button ref={closeNavButton} className="icon-button close-mobile" aria-label="关闭导航" onClick={closeDrawer}><X size={20} /></button>
        </header>
        <div className="sidebar-scroll">
          <button className={`nav-home ${serverId === null ? 'selected' : ''}`} onClick={() => navigateFromDrawer(null)} aria-current={serverId === null ? 'page' : undefined}><House size={17} /> 首页</button>
          <div className="group-heading server-label">
            <span>我的服务器</span>
            <button className="mini-button" aria-label="创建服务器" onClick={() => showDialog({ type: 'server' })}><Plus size={17} /></button>
          </div>
          {listLoading && <p className="side-caption">读取服务器中…</p>}
          {!listLoading && !servers.length && <p className="side-caption">你还没有加入服务器。</p>}
          {servers.map(server => (
            <button className={`nav-server ${server.id === serverId ? 'selected' : ''}`} key={server.id} onClick={() => navigateFromDrawer(server.id)} aria-current={server.id === serverId ? 'page' : undefined}>
              <Avatar name={server.name} url={server.iconUrl} /><span>{server.name}</span>
              {unreadServers.has(server.id) && <span className="unread-dot" role="img" aria-label="有未读消息" />}
              {server.id === serverId ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ))}
          {details && (
            <section className="sidebar-channels" aria-label="文字频道">
              {categoryGroup(null)}
              {categories.map(categoryGroup)}
              {!details.channels.length && <p className="side-caption">暂无可见频道。</p>}
              {canManage && <button className="sidebar-link" onClick={() => showDialog({ type: 'category', server: details })}><FolderPlus size={15} /> 创建分类</button>}
            </section>
          )}
          <button className="sidebar-link join-link" onClick={() => showDialog({ type: 'join' })}><Link2 size={16} /> 加入服务器</button>
        </div>
        <footer className="account-bar">
          <button className="account" aria-label="编辑个人资料" onClick={() => showDialog({ type: 'profile' })}>
            <Avatar name={user.name} url={user.avatarUrl} online /><span><strong>{user.name}</strong><small>个人资料</small></span>
          </button>
          <button className="icon-button" aria-label="退出登录" title="退出登录" onClick={() => void logout()}><LogOut size={17} /></button>
        </footer>
      </aside>
      <header className="topbar" inert={activeDrawer}>
        <button ref={openNavButton} className="icon-button mobile-nav-toggle" aria-label="打开导航" aria-controls="workspace-navigation" aria-expanded={navDrawer} onClick={() => {
          setMembersOpen(false)
          setNavigationOpen(true)
        }}><Menu size={21} /></button>
        <div className="breadcrumbs">
          <span>{details ? details.name : '营火'}</span>
          <ChevronRight size={15} />
          <strong>{channel ? <>{channel.privateChannel ? <LockKeyhole size={15} /> : <Hash size={16} />}{channel.name}</> : details ? '频道' : '首页'}</strong>
        </div>
        <div className="topbar-actions">
          {channel && <span className={`connection ${connection}`} title="消息实时连接"><i /><span>{connection === 'online' ? '已连接' : connection === 'offline' ? '正在重连' : '连接中'}</span></span>}
          {details && <>
            {canManage && <button className="button subtle invite-action" aria-label="邀请同伴" onClick={() => showDialog({ type: 'invites', server: details })}><UserRoundPlus size={17} /><span>邀请</span></button>}
            <button ref={openMembersButton} className={`icon-button ${membersOpen ? 'pressed' : ''}`} aria-label="成员列表" title="成员列表" aria-expanded={membersOpen} onClick={() => {
              setNavigationOpen(false)
              setMembersOpen(current => !current)
            }}><Users size={18} /></button>
            <details className="server-menu" ref={serverMenu}>
              <summary className="icon-button" aria-label="服务器操作"><Ellipsis size={20} /></summary>
              <div className="drop-menu">
                {canManage && <>
                  <button onClick={() => showDialog({ type: 'server', server: details })}><Settings2 size={16} /> 编辑服务器</button>
                  <button onClick={() => showDialog({ type: 'category', server: details })}><Folder size={16} /> 创建分类</button>
                  <button onClick={() => showDialog({ type: 'channel', server: details })}><Plus size={16} /> 创建频道</button>
                  {channel && <>
                    <button onClick={() => showDialog({ type: 'channel', server: details, channel })}><Pencil size={16} /> 编辑当前频道</button>
                    <button className="text-danger" onClick={() => showDialog({ type: 'confirm', title: '删除频道', description: `确定删除 #${channel.name}？其聊天历史将无法通过频道查看。`, path: `/channels/${channel.id}`, serverId: details.id })}><Trash2 size={16} /> 删除当前频道</button>
                  </>}
                </>}
                {details.role !== 'OWNER' && <button className="text-danger" onClick={() => showDialog({
                  type: 'confirm', title: '退出服务器', description: `确定退出「${details.name}」？`, path: `/servers/${details.id}/membership`,
                  onSuccess: () => {
                    selectServer(null)
                    void refreshList().catch(error => setError(describeError(error)))
                  },
                })}><LogOut size={16} /> 退出服务器</button>}
              </div>
            </details>
          </>}
          {user.platformAdmin && <a className="icon-button" href={adminUrl()} aria-label="运营后台" title="运营后台"><Shield size={18} /></a>}
        </div>
      </header>
      <section className="main-panel" inert={activeDrawer} aria-label={channel ? `频道 ${channel.name}` : '首页'}>
        <Announcements key={user.id} userId={user.id} />
        {error && <div className="workspace-error"><ErrorText error={error} /></div>}
        {serverLoading ? <p className="muted status-text">正在读取服务器…</p> : channel ? (
          <Chat key={channel.id} channel={channel} user={user} canManage={canManage} openDialog={showDialog} changedMessage={changedMessage}
            reportStatus={setConnection} refreshServer={refreshSelectedServer} updateReadPosition={updateReadPosition} />
        ) : details ? <div className="empty-panel">
          <span className="feature-icon"><MessageCircle size={27} /></span>
          <h2>{details.name}</h2>
          <p className="muted">{canManage ? '创建文字频道，让成员开始聊天。' : '此服务器暂无你可访问的文字频道。'}</p>
          {canManage && <button className="button primary" onClick={() => showDialog({ type: 'channel', server: details })}><Plus size={17} /> 创建频道</button>}
        </div> : <Home user={user} servers={servers} unreadServers={unreadServers} selectServer={selectServer} openDialog={showDialog} />}
      </section>
      {details && membersOpen && <aside className="members-panel" aria-label="服务器成员" inert={navDrawer}>
        <div className="members-heading"><h2>成员 <span>{details.members.length}</span></h2><button ref={closeMembersButton} className="icon-button" title="关闭成员列表" aria-label="关闭成员列表" onClick={closeDrawer}><X size={18} /></button></div>
        {(['OWNER', 'ADMIN', 'MEMBER'] as const).map(role => {
          const members = details.members.filter(member => member.role === role)
          return members.length > 0 && <div className="member-group" key={role}>
            <h3>{roleNames[role]} <span>{members.length}</span></h3>
            {members.map(member => {
              const manageable = member.id !== user.id && (details.role === 'OWNER' || (details.role === 'ADMIN' && member.role === 'MEMBER')) && member.role !== 'OWNER'
              return <div className="member-row" key={member.id}>
                <Avatar name={member.name} url={member.avatarUrl} online={member.online} />
                <span>{member.name}<small>{member.online ? '在线' : '离线'}</small></span>
                {manageable && <button className="icon-button" aria-label={`管理 ${member.name}`} onClick={() => showDialog({ type: 'member', server: details, member })}><Ellipsis size={16} /></button>}
              </div>
            })}
          </div>
        })}
      </aside>}
      {dialog && <ManageDialog dialog={dialog} close={() => setDialog(null)} user={user} invite={invite}
        fetchServer={fetchServer} refreshList={refreshList} selectServer={selectServer} selectChannel={selectChannel}
        setUser={updated => {
          setUser(updated)
          refreshSelectedServer()
        }} clearInvite={clearInvite} onMessage={setChangedMessage} notify={setNotice} />}
      {notice && <p role="status" className="toast">{notice}</p>}
    </main>
  )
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
        <div className="banner-text">
          <span className="banner-icon"><Flame size={25} /></span>
          <h1>你好，{user.name}</h1>
          <p>{servers.length ? '从你的服务器继续冒险，或召集一支新队伍。' : '建立你的跑团空间，或通过邀请加入同伴。'}</p>
        </div>
        <div className="banner-orbit" aria-hidden="true"><Flame size={112} strokeWidth={0.65} /></div>
      </section>
      <div className="home-actions">
        <button className="action-card" onClick={() => openDialog({ type: 'server' })}><span className="card-icon"><Plus size={22} /></span><span><strong>创建服务器</strong><small>为你的团队建立新的聊天空间</small></span><ArrowDownRight size={17} /></button>
        <button className="action-card" onClick={() => openDialog({ type: 'join' })}><span className="card-icon warm"><Link2 size={20} /></span><span><strong>加入服务器</strong><small>使用同伴分享的邀请链接</small></span><ArrowDownRight size={17} /></button>
      </div>
      {servers.length > 0 && <section className="home-servers">
        <h2>我的服务器</h2>
        <div className="home-server-list">
          {servers.map(server => <button className="home-server" key={server.id} onClick={() => selectServer(server.id)}>
            <Avatar name={server.name} url={server.iconUrl} /><span><strong>{server.name}</strong><small>{roleNames[server.role]}</small></span>
            {unreadServers.has(server.id) && <span className="unread-dot" role="img" aria-label="有未读消息" />}
            <ChevronRight size={17} />
          </button>)}
        </div>
      </section>}
      {!servers.length && <p className="home-hint"><CircleHelp size={16} /> 创建服务器后，可在其中创建分类和文字频道。</p>}
    </div>
  )
}
