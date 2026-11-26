import { ArrowLeft, BookOpen, ClipboardList, ChevronDown, ChevronRight, Dices, Ellipsis, Flame, FolderPlus, Hash, House, IdCard, Link2, LockKeyhole, LogOut, ListTree, Map as MapIcon, MessageCircle, MessagesSquare, PanelRight, Pencil, Pin, Plus, Settings, Settings2, Shield, Trash2, UserRoundPlus, Users, X } from 'lucide-react'
import { Fragment, useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { api, ApiError, describeError, hasPermission, joinInvite, roleNames, serverIconSrc, type Category, type Channel, type Message, type Server, type ServerDetails, type User } from './api'
import { Auth } from './Auth'
import { Chat } from './Chat'
import { ManageDialog, type Dialog } from './Manage'
import { PersonalCharacters } from './PersonalCharacters'
import { SharedCocCharacter, sharedCharacterFromUrl } from './SharedCocCharacter'
import { Avatar, ErrorText, Logo } from './ui'
import { Announcements } from './Announcements'
import { NotificationInbox } from './NotificationInbox'
import { useUnread } from './useUnread'
import { TabletopPanels, type TabletopTab } from './Tabletop'
import { CampaignLobby } from './CampaignLobby'
import { CampaignInvitations, CampaignPanel, useCampaign } from './Campaign'
import { CampaignPlaySessions } from './CampaignPlaySessions'
import { CampaignCharacterGovernance } from './CampaignCharacterGovernance'
import { fetchPublicCampaign, PublicCampaignBoard, type PublicCampaignDetail } from './PublicCampaigns'
import { PublicCampaignRoom, type PublicCampaignRoomTab } from './PublicCampaignRoom'
import { playSystemNames } from './characterPlayState'

function initialParam(name: string) {
  return new URLSearchParams(window.location.search).get(name)
}

function initialId(name: string) {
  const id = Number(initialParam(name))
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

type CharacterPage = 'characters'

function characterPageFromUrl(): CharacterPage | null {
  const page = initialParam('page')
  return page === 'characters' || page === 'workshop' ? 'characters' : null
}

function adminUrl() {
  if (import.meta.env.VITE_ADMIN_URL) return import.meta.env.VITE_ADMIN_URL
  const url = new URL(window.location.origin)
  url.port = import.meta.env.DEV ? '5174' : '4174'
  return url.href
}

function removeParam(...names: string[]) {
  const url = new URL(window.location.href)
  names.forEach(name => url.searchParams.delete(name))
  window.history.replaceState(null, '', url)
}

export function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [invite, setInvite] = useState(() => initialParam('invite')?.trim() || null)
  const [inviteError, setInviteError] = useState('')
  const [reset, setReset] = useState(() => initialParam('reset'))
  const [loginNotice, setLoginNotice] = useState('')
  const [sharedCharacter] = useState(sharedCharacterFromUrl)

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
    setLoginNotice('')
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
  if (reset || !user) return <Auth reset={reset} invite={invite} loginNotice={loginNotice} onAuthenticated={authenticated}
    onClearReset={() => { setReset(null); removeParam('reset'); setUser(null) }} />
  if (sharedCharacter !== null) return <SharedCocCharacter token={sharedCharacter} />
  return <Workspace user={user} setUser={setUser} invite={invite} inviteError={inviteError}
    passwordChanged={() => { setLoginNotice('密码已修改，请使用新密码重新登录。'); setUser(null) }}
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

function Workspace({ user, setUser, invite, inviteError, clearInvite, passwordChanged }: {
  user: User
  setUser: Dispatch<SetStateAction<User | null>>
  invite: string | null
  inviteError: string
  clearInvite: () => void
  passwordChanged: () => void
}) {
  const [servers, setServers] = useState<Server[]>([])
  const [serverId, setServerId] = useState<number | null>(() => initialId('server'))
  const [channelId, setChannelId] = useState<number | null>(() => initialId('channel'))
  const [publicBoard, setPublicBoard] = useState(() => initialParam('publicCampaigns') === '1' || initialId('campaign') !== null)
  const [publicCampaignId, setPublicCampaignId] = useState(() => initialId('campaign'))
  const [publicRoom, setPublicRoom] = useState<PublicCampaignDetail | null>(null)
  const [publicRoomTab, setPublicRoomTab] = useState<PublicCampaignRoomTab>('OVERVIEW')
  const [publicRoomError, setPublicRoomError] = useState('')
  const [lobbyContext, setLobbyContext] = useState<number | null>(null)
  const [details, setDetails] = useState<ServerDetails | null>(null)
  const standalone = details?.publicCampaignId
  const showingBoard = publicBoard && serverId === null
  const [listLoading, setListLoading] = useState(true)
  const [serverLoading, setServerLoading] = useState(Boolean(serverId))
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(invite ? { type: 'join', error: inviteError } : null)
  const [characterPage, setCharacterPage] = useState(characterPageFromUrl)
  const [pageCharacterId, setPageCharacterId] = useState(() => initialId('character'))
  const characterHeading = useRef<HTMLHeadingElement>(null)
  const characterPageOpener = useRef<HTMLElement | null>(null)
  const [notice, setNotice] = useState('')
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)
  const [panelTab, setPanelTab] = useState<{ channelId: number; tab: TabletopTab } | null>(null)
  const [pinChannelId, setPinChannelId] = useState<number | null>(null)
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})
  const [changedMessage, setChangedMessage] = useState<Message | null>(null)
  const [tabletopRevision, setTabletopRevision] = useState(0)
  const [publicRoomRevision, setPublicRoomRevision] = useState(0)
  const [serverRevision, setServerRevision] = useState(0)
  const [connection, setConnection] = useState<'connecting' | 'online' | 'offline'>('connecting')
  const selection = useRef(serverId)
  const lastChannels = useRef(new Map<number, number>())
  const serverRequest = useRef(0)
  const channelMenu = useRef<HTMLDetailsElement>(null)
  const workspace = useRef<HTMLElement>(null)
  const openNavButton = useRef<HTMLButtonElement>(null)
  const closeNavButton = useRef<HTMLButtonElement>(null)
  const openMembersButton = useRef<HTMLButtonElement>(null)
  const panelOpener = useRef<HTMLButtonElement | null>(null)
  const closeMembersButton = useRef<HTMLButtonElement>(null)
  const compact = useCompactWorkspace()
  const navDrawer = !characterPage && compact && navigationOpen
  const memberDrawer = !characterPage && compact && membersOpen && Boolean(details)
  const activeDrawer = navDrawer || memberDrawer

  useKeyboardViewport(workspace)
  useEffect(() => {
    if (!compact) setNavigationOpen(false)
  }, [compact])

  const closeDrawer = useCallback(() => {
    const trigger = navDrawer ? openNavButton.current : panelOpener.current ?? openMembersButton.current
    if (navDrawer) setNavigationOpen(false)
    else setMembersOpen(false)
    window.requestAnimationFrame(() => (trigger?.isConnected ? trigger : openMembersButton.current)?.focus())
  }, [navDrawer])

  useEffect(() => {
    if (!activeDrawer) return
    const closeButton = navDrawer ? closeNavButton : closeMembersButton
    closeButton.current?.focus()
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return
      if (event.key === 'Escape') closeDrawer()
      if (event.key === 'Tab') {
        const drawer = closeButton.current?.closest('aside')
        const targets = Array.from(drawer?.querySelectorAll<HTMLElement>('button, a[href], summary, input, select, textarea, [tabindex="0"]') ?? [])
          .filter(target => target.tabIndex >= 0 && !target.matches(':disabled') && target.getClientRects().length > 0)
        const boundary = event.shiftKey ? targets[0] : targets.at(-1)
        if (boundary && document.activeElement === boundary) {
          event.preventDefault()
          const next = event.shiftKey ? targets.at(-1) : targets[0]
          next?.focus()
        }
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [activeDrawer, navDrawer, closeDrawer])

  useEffect(() => {
    const syncPage = () => {
      setCharacterPage(characterPageFromUrl())
      setPageCharacterId(initialId('character'))
    }
    window.addEventListener('popstate', syncPage)
    return () => window.removeEventListener('popstate', syncPage)
  }, [])

  useEffect(() => {
    if (characterPage) characterHeading.current?.focus({ preventScroll: true })
    else if (characterPageOpener.current) {
      characterPageOpener.current.focus()
      characterPageOpener.current = null
    }
  }, [characterPage])

  function openCharacterPage(trigger: HTMLButtonElement, characterId?: number) {
    dismissMenus()
    const url = new URL(window.location.href)
    url.searchParams.set('page', 'characters')
    if (characterId === undefined) {
      characterPageOpener.current = navDrawer ? openNavButton.current : trigger.closest('details')?.querySelector('summary') ?? null
      setNavigationOpen(false)
      setMembersOpen(false)
      url.searchParams.delete('character')
    } else {
      characterPageOpener.current = trigger
      url.searchParams.set('character', String(characterId))
    }
    window.history.pushState({ fromWorkspace: true }, '', url)
    setPageCharacterId(characterId ?? null)
    setCharacterPage('characters')
  }

  function closeCharacterPage() {
    if (window.history.state?.fromWorkspace) {
      window.history.back()
      return
    }
    removeParam('page', 'character')
    setPageCharacterId(null)
    setCharacterPage(null)
  }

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
    if (publicBoard || standalone) url.searchParams.set('publicCampaigns', '1')
    else url.searchParams.delete('publicCampaigns')
    const roomId = standalone ?? publicCampaignId
    if ((publicBoard || standalone) && roomId) url.searchParams.set('campaign', String(roomId))
    else url.searchParams.delete('campaign')
    if (serverId && channelId) url.searchParams.set('channel', String(channelId))
    else url.searchParams.delete('channel')
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
  }, [serverId, channelId, publicBoard, publicCampaignId, standalone])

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

  useEffect(() => {
    if (!standalone) return
    const request = new AbortController()
    setPublicRoomError('')
    fetchPublicCampaign(standalone, request.signal).then(detail => {
      if (request.signal.aborted) return
      if (detail.canEnter) setPublicRoom(detail)
      else {
        setPublicBoard(true)
        setPublicCampaignId(detail.id)
        selectServer(null)
      }
    }).catch(cause => {
      if (request.signal.aborted) return
      if (cause instanceof ApiError && (cause.status === 403 || cause.status === 404)) {
        setPublicBoard(true)
        setPublicCampaignId(null)
        selectServer(null)
      } else setPublicRoomError(describeError(cause))
    })
    return () => request.abort()
  }, [standalone, serverRevision, publicRoomRevision, selectServer])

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
    setPublicBoard(false)
    setPublicCampaignId(null)
    selectServer(id)
    if (navDrawer && id === null) closeDrawer()
  }

  function openPublicBoard() {
    setPublicBoard(true)
    setPublicCampaignId(null)
    setMembersOpen(false)
    selectServer(null)
    if (navDrawer) closeDrawer()
  }

  function enterPublicCampaign(detail: PublicCampaignDetail) {
    if (!detail.canEnter || detail.serverId == null || detail.channelId == null) return
    setPublicBoard(true)
    setPublicCampaignId(detail.id)
    setPublicRoom(detail)
    setPublicRoomTab('OVERVIEW')
    setMembersOpen(false)
    selectServer(detail.serverId)
    selectChannel(detail.channelId)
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
  const canManageChannels = !standalone && details !== null && hasPermission(details, 'MANAGE_CHANNELS', legacyManager)
  const canManageChannel = !standalone && Boolean(channel && hasPermission(channel, 'MANAGE_CHANNELS', canManageChannels))
  const canManageRoles = !standalone && Boolean(details?.permissions && hasPermission(details, 'MANAGE_ROLES'))
  const canManageMembers = !standalone && Boolean(details && hasPermission(details, 'MANAGE_MEMBERS', legacyManager))
  const canManageInvites = !standalone && Boolean(details && hasPermission(details, 'MANAGE_INVITES', legacyManager))
  const canManageServer = !standalone && Boolean(details && hasPermission(details, 'MANAGE_SERVER', legacyManager))
  const isTabletop = channel?.kind === 'TABLETOP'
  const panelLabel = isTabletop ? '团务面板' : '成员列表'
  const refreshTabletop = useCallback(() => setTabletopRevision(current => current + 1), [])
  const onTabletopEvent = useCallback((campaignDetails: boolean) => {
    refreshTabletop()
    if (campaignDetails && standalone) setPublicRoomRevision(current => current + 1)
  }, [refreshTabletop, standalone])
  const campaign = useCampaign(channel?.kind === 'TABLETOP' ? channel.id : null, tabletopRevision, serverRevision)
  const campaignRule = campaign?.campaign?.ruleSystem
  const pinsOpen = Boolean(channel && channel.id === pinChannelId)
  const categories = [...(details?.categories ?? [])].sort(sortPosition)
  const showDialog = (dialog: Dialog) => {
    dismissMenus()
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

  const chapter = categories.find(category => category.id === (lobby?.categoryId ?? channel?.categoryId))
  const windowTitle = (characterPage
    ? ['我的角色卡', 'TRPG Chat']
    : [showingBoard ? '公共跑团栏' : channel?.name, standalone ? null : selectedServer?.name, 'TRPG Chat']).filter(Boolean).join(' · ')
  useEffect(() => {
    const original = document.title
    if (windowTitle !== 'TRPG Chat') document.title = windowTitle
    return () => { document.title = original }
  }, [windowTitle])

  useEffect(() => {
    if (details && channelId !== null && details.channels.some(item => item.id === channelId)) {
      lastChannels.current.set(details.id, channelId)
    }
  }, [details, channelId])

  function dismissMenus(except?: EventTarget | null) {
    workspace.current?.querySelectorAll<HTMLDetailsElement>('details.server-menu[open]').forEach(menu => {
      if (except instanceof Node && menu.contains(except)) return
      if (!except && menu.contains(document.activeElement)) menu.querySelector('summary')?.focus()
      menu.open = false
    })
  }

  function openPanel(trigger: HTMLButtonElement, tab?: TabletopTab) {
    panelOpener.current = trigger
    if (tab && channel) setPanelTab({ channelId: channel.id, tab })
    setNavigationOpen(false)
    setMembersOpen(true)
    if (!compact) window.requestAnimationFrame(() => closeMembersButton.current?.focus())
  }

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
          {(canManageChannels || (category && canManageRoles)) && <details className="server-menu category-menu">
            <summary className="mini-button" aria-label={`${category?.name ?? '未分类'}的目录操作`} title="目录操作"><Ellipsis size={15} /></summary>
            <div className="drop-menu">
              {!category && canManageChannels && <button onClick={() => showDialog({ type: 'category', server: details })}><FolderPlus size={15} />创建分类</button>}
              {canManageChannels && <button onClick={() => showDialog({ type: 'channel', server: details, categoryId: category?.id })}><Plus size={15} />创建频道</button>}
              {category && canManageRoles && <button onClick={() => showDialog({ type: 'settings', server: details, category })}><Shield size={15} />分类权限</button>}
              {category && canManageChannels && <>
                <button onClick={() => showDialog({ type: 'category', server: details, category })}><Pencil size={15} />编辑分类</button>
                <button className="text-danger" onClick={() => showDialog({ type: 'confirm', title: '删除分类', description: `删除「${category.name}」分类？其频道将移到无分类。`, path: `/categories/${category.id}`, serverId: details.id })}><Trash2 size={15} />删除分类</button>
              </>}
            </div>
          </details>}
        </div>
        {open && channels.map(item => (
          <Fragment key={item.id}>
            <button className={`nav-channel ${item.id === channelId ? 'selected' : ''} ${hasUnread(item) ? 'unread' : ''}`} aria-current={item.id === channelId ? 'page' : item.id === lobby?.id ? 'location' : undefined} onClick={() => selectChannel(item.id)}>
              <ChannelIcon channel={item} size={16} />
              <span>{item.name}</span>
              {hasUnread(item) && <span className="unread-dot" role="img" aria-label="有未读消息" />}
            </button>
            {item.id === lobby?.id && channel && <button className="nav-channel nested-channel selected" aria-current="page" onClick={() => selectChannel(channel.id, item.id)}>
              <ChannelIcon channel={channel} size={15} /><span>{channel.name}</span>
            </button>}
          </Fragment>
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

  function selectPublicRoomTab(tab: PublicCampaignRoomTab) {
    setPublicRoomTab(tab)
    if (tab === 'MANAGE') refreshSelectedServer()
  }

  function openChatTool(trigger: HTMLButtonElement, tab: TabletopTab) {
    if (!standalone) { openPanel(trigger, tab); return }
    if (!channel) return
    setPanelTab({ channelId: channel.id, tab })
    selectPublicRoomTab('TOOLS')
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('[data-room-tab="TOOLS"]')?.focus())
  }
  const enabledTools = campaign?.campaign?.toolPanels ?? []
  const chat = channel && <>
    {isTabletop && (!standalone || enabledTools.some(tool => tool === 'MAP' || tool === 'BARRAGE')) && <nav className="room-chat-tools" aria-label="聊天工具">
      {enabledTools.includes('MAP') && <button type="button" onClick={event => openChatTool(event.currentTarget, 'MAP')}><MapIcon size={16} />地图</button>}
      {enabledTools.includes('BARRAGE') && <button type="button" onClick={event => openChatTool(event.currentTarget, 'BARRAGE')}><MessagesSquare size={16} />弹幕</button>}
      {!standalone && <><button type="button" onClick={event => openChatTool(event.currentTarget, 'INFO')}><BookOpen size={16} />跑团信息</button>
        <button type="button" onClick={event => openChatTool(event.currentTarget, 'MEMBERS')}><Users size={16} />玩家与观众</button>
        {(campaign?.campaign?.canManage || campaign?.campaign?.myRole === 'AUDIENCE') && <button type="button" onClick={event => openChatTool(event.currentTarget, 'APPLICATIONS')}><ClipboardList size={16} />入团申请</button>}</>}
    </nav>}
    <Chat key={channel.id} channel={channel} user={user}
    canManage={hasPermission(channel, 'MANAGE_MESSAGES', legacyManager)} ruleDice={details?.ruleDice}
    canSend={hasPermission(channel, 'SEND_MESSAGES', true)} onTabletopChange={isTabletop ? onTabletopEvent : undefined}
    openDialog={showDialog} changedMessage={changedMessage} reportStatus={setConnection}
    refreshServer={refreshSelectedServer} updateReadPosition={updateReadPosition} campaign={campaign?.campaign}
    visible={!characterPage && (!standalone || publicRoomTab === 'CHAT')}
    openSideChat={standalone ? () => setPublicRoomTab('SIDE') : isTabletop ? trigger => openPanel(trigger, 'SIDE') : undefined}
    pinsOpen={pinsOpen} setPinsOpen={open => setPinChannelId(open ? channel.id : null)} /></>

  return (<>
    {characterPage && <main className="character-page">
      <div className="character-page-content">
        <header className="character-page-heading">
          <button type="button" className="button subtle" onClick={closeCharacterPage}><ArrowLeft size={17} />返回工作区</button>
          <h1 ref={characterHeading} tabIndex={-1}>我的角色卡</h1>
        </header>
        {user.personalCharacters
          ? <PersonalCharacters key={pageCharacterId} initialCharacterId={pageCharacterId} onSaved={refreshTabletop} />
          : <p className="muted">个人角色卡暂不可用。</p>}
      </div>
    </main>}
    <main ref={workspace} hidden={Boolean(characterPage)} onFocus={event => dismissMenus(event.target)} onPointerDownCapture={event => dismissMenus(event.target)}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !(event.target instanceof Element)) return
        const menu = event.target.closest<HTMLDetailsElement>('details.server-menu[open]')
        if (menu) {
          event.preventDefault()
          menu.open = false
          menu.querySelector('summary')?.focus()
        }
      }} className={`workspace ${navDrawer ? 'nav-open' : ''} ${membersOpen && details ? 'members-open' : ''} ${isTabletop ? 'tabletop-workspace' : ''}`}>
      {activeDrawer && <button className="nav-scrim" aria-hidden="true" tabIndex={-1} onClick={closeDrawer} />}
      <aside id="workspace-navigation" className="sidebar" aria-label="服务器与频道" role={navDrawer ? 'dialog' : undefined} aria-modal={navDrawer || undefined} inert={memberDrawer}>
        <nav className="server-rail" aria-label="我的服务器" aria-busy={listLoading}>
          <button className="rail-button rail-home" type="button" onClick={() => navigateFromDrawer(null)} title="首页" aria-label="首页" aria-current={serverId === null && !showingBoard ? 'page' : undefined}>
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
            {details && !standalone ? <details className="server-menu" key={details.id}>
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
            </details> : <span className="side-title">{standalone ? '营火' : selectedServer?.name ?? '营火'}</span>}
            <button ref={closeNavButton} className="icon-button close-mobile" aria-label="关闭导航" onClick={closeDrawer}><X size={20} /></button>
          </header>
          <div className="sidebar-scroll">
            {(serverId === null || standalone) ? <nav aria-label="营火">
              <button className={`nav-home ${!showingBoard && !standalone ? 'selected' : ''}`} onClick={() => navigateFromDrawer(null)} aria-current={!showingBoard && !standalone ? 'page' : undefined}><House size={17} /> 首页</button>
              <button className={`nav-home ${showingBoard ? 'selected' : ''}`} onClick={openPublicBoard} aria-current={showingBoard ? 'page' : undefined}><ClipboardList size={17} /> 公共跑团栏</button>
              {standalone && <div className="nav-home nav-channel selected" aria-current="page"><Dices size={17} /><span>{channel?.name ?? details?.name}</span></div>}
            </nav>
              : details ? <nav aria-label="频道">
                <h2 className="index-title"><BookOpen size={16} aria-hidden="true" />章节目录</h2>
                {categoryGroup(null)}
                {categories.map(categoryGroup)}
                {!details.channels.length && <p className="side-caption">暂无可见频道。</p>}
              </nav> : <p className="side-caption">正在读取频道…</p>}
          </div>
          <div className="sidebar-guide">
            <a className="nav-home" href="/help/"><BookOpen size={17} aria-hidden="true" />使用说明</a>
          </div>
          <footer className="account-bar">
            <button className="account" aria-label="编辑个人资料" onClick={() => showDialog({ type: 'user-settings' })}>
              <Avatar name={user.name} url={user.avatarUrl} online /><span><strong>{user.name}</strong><small>个人资料</small></span>
            </button>
            <button type="button" className="icon-button account-settings-button" aria-label="用户设置" title="用户设置"
              onClick={() => showDialog({ type: 'user-settings' })}><Settings size={18} /></button>
            <details className="server-menu account-menu">
              <summary className="icon-button" aria-label="账号操作" title="账号操作"><Ellipsis size={18} /></summary>
              <div className="drop-menu">
                {user.personalCharacters && <button onClick={event => openCharacterPage(event.currentTarget)}><IdCard size={16} />我的角色卡</button>}
                {user.platformAdmin && <a href={adminUrl()}><Shield size={16} />运营后台</a>}
                <button onClick={() => void logout()}><LogOut size={16} />退出登录</button>
              </div>
            </details>
          </footer>
        </div>
      </aside>
      <header className="topbar" inert={activeDrawer}>
        <button ref={openNavButton} className="icon-button mobile-nav-toggle" aria-label="打开导航" title="章节目录" aria-controls="workspace-navigation" aria-expanded={navDrawer} onClick={() => {
          setMembersOpen(false)
          setNavigationOpen(true)
        }}><ListTree size={22} /></button>
        {standalone ? <button type="button" className="button subtle" onClick={openPublicBoard}>
          <ArrowLeft size={16} />公共跑团栏
        </button> : <div className="conversation-title">
          {channel && selectedServer && <div className="chapter-path">
            <span title={selectedServer.name}>{selectedServer.name}</span>
            {chapter && <><ChevronRight size={12} /><span title={chapter.name}>{chapter.name}</span></>}
            {lobby && <><ChevronRight size={12} /><button className="lobby-back" aria-label={`返回${lobby.name}`} title={`返回${lobby.name}`}
              onClick={() => selectChannel(lobby.id)}>{lobby.name}</button></>}
          </div>}
          <div className="scene-title"><h1 title={channel?.name ?? selectedServer?.name}>{showingBoard ? '公共跑团栏' : channel?.name ?? selectedServer?.name ?? '首页'}</h1>
            {campaignRule && <span className="scene-rule">{playSystemNames[campaignRule]}</span>}
            {channel && channel.kind !== 'TICKET' && connection === 'offline' && <span className="mobile-connection" role="status">正在重连</span>}
          </div>
        </div>}
        <div className="topbar-actions">
          {channel && channel.kind !== 'TICKET' && <span className={`connection ${connection}`} title="消息实时连接"><i /><span>{connection === 'online' ? '已连接' : connection === 'offline' ? '正在重连' : '连接中'}</span></span>}
          {details && <>
            {!standalone && <button ref={openMembersButton} className={`button panel-trigger ${membersOpen ? 'pressed' : ''}`} aria-label={panelLabel} title={panelLabel} aria-expanded={membersOpen} aria-controls="workspace-members" onClick={event => {
              if (membersOpen) closeDrawer()
              else openPanel(event.currentTarget)
            }}>{isTabletop ? <PanelRight size={17} /> : <Users size={17} />}<span>{isTabletop ? '团务' : '成员'}</span></button>}
            {channel && (channel.kind !== 'TICKET' || canManageChannel || canManageRoles) && <details className="server-menu" key={channel.id} ref={channelMenu}>
              <summary className="icon-button" aria-label="频道操作" title="频道操作"><Ellipsis size={20} /></summary>
              <div className="drop-menu">
                {channel.kind !== 'TICKET' && <button aria-label="频道置顶" aria-expanded={pinsOpen} onClick={() => {
                  if (channelMenu.current) channelMenu.current.open = false
                  if (standalone) setPublicRoomTab('CHAT')
                  setPinChannelId(pinsOpen ? null : channel.id)
                  channelMenu.current?.querySelector('summary')?.focus()
                }}><Pin size={16} />{pinsOpen ? '收起频道置顶' : '查看频道置顶'}</button>}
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
        </div>
      </header>
      <section className="main-panel" inert={activeDrawer} aria-label={showingBoard ? '公共跑团栏' : channel ? `频道 ${channel.name}` : '首页'}>
        <Announcements key={user.id} userId={user.id} />
        {error && <div className="workspace-error"><ErrorText error={error} /></div>}
        {details && !standalone && <CampaignInvitations key={details.id} serverId={details.id} refresh={fetchServer} openChannel={selectChannel} revision={serverRevision} />}
        {showingBoard ? <PublicCampaignBoard campaignId={publicCampaignId} onSelectCampaign={setPublicCampaignId}
          onEnterCampaign={enterPublicCampaign} onOpenCharacters={user.personalCharacters ? openCharacterPage : undefined} />
          : serverLoading ? <p className="muted status-text">正在读取服务器…</p>
          : standalone && channel && details ? (
            publicRoom?.id === standalone ? <PublicCampaignRoom key={standalone} campaign={publicRoom}
              info={campaign} tab={publicRoomTab} onSelect={selectPublicRoomTab} onUpdate={detail => { setPublicRoom(detail); refreshTabletop(); refreshSelectedServer() }}
              onCampaignChanged={() => { refreshTabletop(); refreshSelectedServer() }} chat={chat}
              side={<CampaignPanel channelId={channel.id} channelName={channel.name} userId={user.id} panel="SIDE" revision={tabletopRevision} info={campaign}
                refreshCampaign={refreshTabletop} serverMembers={details.members} refreshServer={refreshSelectedServer} />}
              tools={<TabletopPanels channel={channel} user={user} legacyManager={legacyManager} revision={tabletopRevision}
                campaign={campaign} refreshCampaign={refreshTabletop} embedded closeButton={null}
                selected={panelTab?.channelId === channel.id ? panelTab.tab : null}
                onSelect={tab => setPanelTab({ channelId: channel.id, tab })}
                serverMembers={details.members} refreshServer={refreshSelectedServer} />}
              sessions={campaign?.campaign && campaign.campaign.myRole !== 'AUDIENCE' && (campaign.campaign.playSessionsEnabled || campaign.campaign.characterBindingsEnabled) && <>
                {campaign.campaign.characterBindingsEnabled && <CampaignCharacterGovernance key={channel.id} channelId={channel.id} userId={user.id} revision={tabletopRevision} ruleSystem={campaignRule} onChanged={refreshTabletop} />}
                {campaign.campaign.playSessionsEnabled && <CampaignPlaySessions channelId={channel.id} userId={user.id} started={campaign.campaign.started} ruleSystem={campaignRule}
                  canManage={campaign.campaign.canManage} revision={tabletopRevision}
                  onEditCard={user.personalCharacters ? (id, trigger) => openCharacterPage(trigger, id) : undefined} />}</>} />
              : publicRoomError ? <div className="workspace-error"><ErrorText error={publicRoomError} />
                <button className="button subtle" onClick={refreshSelectedServer}>重试</button></div>
                : <p className="muted status-text" role="status">正在读取跑团…</p>
          ) : details && channel?.kind === 'TICKET' ? (
          <CampaignLobby key={channel.id} channelId={channel.id} canManage={canManageChannel}
            canCreate={Boolean(details.campaignLobbies) && canManageChannels}
            openChannel={id => selectChannel(id, channel.id)} onCreate={created => openCreatedCampaign(created, channel.id, details.id)}
            refresh={refreshSelectedServer} hasUnread={id => unreadIds.has(id)} revision={serverRevision} />
        ) : channel ? chat : details ? <div className="empty-panel">
          <span className="feature-icon"><MessageCircle size={27} /></span>
          <h2>{details.name}</h2>
          <p className="muted">{canManageChannels ? '创建频道，让成员开始聊天。' : '此服务器暂无你可访问的频道。'}</p>
          {canManageChannels && <div className="empty-channel-actions">
            <button className="button primary" onClick={() => showDialog({ type: 'channel', server: details })}><Plus size={17} /> 创建频道</button>
            <button className="button subtle" onClick={() => showDialog({ type: 'category', server: details })}><FolderPlus size={17} /> 创建分类</button>
          </div>}
        </div> : <Home user={user} servers={servers} unreadServers={unreadServers} selectServer={selectServer} openDialog={showDialog} />}
      </section>
      {details && !standalone && membersOpen && <aside id="workspace-members" className={`members-panel ${isTabletop ? 'tabletop-panel' : ''}`} aria-label={panelLabel} role={memberDrawer ? 'dialog' : undefined} aria-modal={memberDrawer || undefined} inert={navDrawer}>
        {isTabletop && channel ? <TabletopPanels key={channel.id} channel={channel} user={user} legacyManager={legacyManager}
          revision={tabletopRevision} campaign={campaign} refreshCampaign={refreshTabletop} selected={panelTab?.channelId === channel.id ? panelTab.tab : null}
          onSelect={tab => setPanelTab({ channelId: channel.id, tab })} closeButton={closePanelButton} serverMembers={details.members} refreshServer={refreshSelectedServer}
          onEditCard={user.personalCharacters ? (id, trigger) => openCharacterPage(trigger, id) : undefined} /> : <>
          <div className="members-heading"><h2>成员 <span>{details.members.length}</span></h2>{closePanelButton}</div>
          {memberList}
        </>}
      </aside>}
      {!characterPage && openDialog && <ManageDialog dialog={openDialog} close={() => setDialog(null)} user={user} compact={compact} invite={invite}
        fetchServer={fetchServer} refreshList={refreshList} selectServer={selectServer} selectChannel={selectChannel}
        setUser={updated => {
          setUser(current => current?.id === updated.id ? updated : current)
          refreshSelectedServer()
        }} passwordChanged={passwordChanged} clearInvite={clearInvite} onMessage={setChangedMessage} notify={setNotice} />}
      {notice && <p role="status" className="toast">{notice}</p>}
    </main>
  </>)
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
