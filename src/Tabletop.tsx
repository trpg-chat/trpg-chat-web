import { BookOpen, ChevronDown, ClipboardList, Download, FileText, FolderOpen, Map, Maximize2, MessagesSquare, PanelRight, Send, Settings2, Trash2, Upload, Users } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { api, ApiError, apiUrl, describeError, formatTime, hasPermission, type Channel, type Member, type User } from './api'
import { ActionForm, Avatar, ErrorText, Field, Modal } from './ui'
import './Tabletop.css'
import { CampaignPanel, type CampaignInfo } from './Campaign'
import { CampaignRoster, type RosterPerson } from './CampaignRoomInfo'
import { PublicCampaignRoomPanel } from './PublicCampaignRoom'
import type { PublicCampaignDetail } from './PublicCampaigns'
import { FlyingBarrage } from './FlyingBarrage'
import { NewGridMap } from './NewGridMap'
import type { MapSceneLayers } from './MapViewer'
import { MapPreview } from './MapPreview'
import { MapGridModeField } from './MapGridModeField'
import { publishMapPing, type MapPing } from './MapPings'
import { RoomCharacterSummary } from './RoomCharacterSummary'

const MapViewer = lazy(() => import('./MapViewer').then(module => ({ default: module.MapViewer })))
const panelLabels = { CHAT: '主聊天', INFO: '跑团信息', APPLICATIONS: '入团申请', CAMPAIGN: '团务', FILES: '资料', ANNOUNCEMENTS: '公告' }
const panelIcons = { CHAT: MessagesSquare, INFO: BookOpen, APPLICATIONS: ClipboardList, CAMPAIGN: Settings2, FILES: FolderOpen, ANNOUNCEMENTS: FileText }
const railLabels = { MAP: '地图', MEMBERS: '人员', BARRAGE: '弹幕' }
const railIcons = { MAP: Map, MEMBERS: Users, BARRAGE: MessagesSquare }
type RailSection = keyof typeof railLabels
type Panel = 'MAP' | 'FILES' | 'BARRAGE'
export type TabletopTab = keyof typeof panelLabels

interface TabletopFile {
  id: number
  name: string
  contentType: string
  size: number
  uploaderId: number
  uploaderName: string
  createdAt: string
}

interface Barrage {
  id: number
  authorId: number
  authorName: string
  body: string
  createdAt: string
}

interface TabletopData {
  panels: Panel[]
  mapFileId: number | null
  mapScene?: MapSceneLayers | null
  supportsGridCreation?: boolean
  supportsGridUploadModes?: boolean
  supportsTokenImages?: boolean
  files: TabletopFile[]
  barrage: Barrage[]
}

const maxFileSize = 8 * 1024 * 1024
const maxBarrageLength = 300

function imageFile(file: TabletopFile) {
  return file.contentType === 'image/png' || file.contentType === 'image/jpeg'
}

function fileSize(size: number) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

export function TabletopPanels({ channel, user, legacyManager, revision, campaign, refreshCampaign, selected, onSelect, chat, serverMembers, refreshServer, onEditCard, publicRoom, onUpdatePublic, onOpenCharacters }: {
  channel: Channel
  user: User
  legacyManager: boolean
  revision: number
  campaign: CampaignInfo
  refreshCampaign: () => void
  selected: TabletopTab
  onSelect: (tab: TabletopTab) => void
  chat: (visible: boolean) => ReactNode
  serverMembers: Member[]
  refreshServer: () => void
  onEditCard?: (id: number, trigger: HTMLButtonElement) => void
  publicRoom?: PublicCampaignDetail
  onUpdatePublic?: (detail: PublicCampaignDetail) => void
  onOpenCharacters?: (trigger: HTMLButtonElement) => void
}) {
  const path = `/channels/${channel.id}/tabletop`
  const [state, setState] = useState<TabletopData | null>(null)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [pending, setPending] = useState(false)
  const [settings, setSettings] = useState(false)
  const [mapTrigger, setMapTrigger] = useState<HTMLButtonElement | null>(null)
  const [upload, setUpload] = useState<'map' | 'files' | null>(null)
  const [draft, setDraft] = useState('')
  const [removeFile, setRemoveFile] = useState<TabletopFile | null>(null)
  const [removePlayer, setRemovePlayer] = useState<RosterPerson | null>(null)
  const [visited, setVisited] = useState<ReadonlySet<TabletopTab>>(() => new Set())
  const [expanded, setExpanded] = useState<Record<RailSection, boolean>>({ MAP: true, MEMBERS: true, BARRAGE: true })
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 1100px)').matches)
  const [drawer, setDrawer] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1100px)')
    const resize = () => {
      setNarrow(media.matches)
      if (!media.matches) setDrawer(false)
    }
    media.addEventListener('change', resize)
    resize()
    return () => media.removeEventListener('change', resize)
  }, [])
  const request = useRef<AbortController | null>(null)
  const lifetime = useRef<AbortController | null>(null)
  const refreshTimer = useRef<number | undefined>(undefined)
  const seenRevision = useRef(revision)
  const tabList = useRef<HTMLDivElement>(null)
  const mapSection = useRef<HTMLButtonElement>(null)
  const railToggle = useRef<HTMLButtonElement>(null)
  const barrageLog = useRef<HTMLDivElement>(null)
  const barrageInput = useRef<HTMLInputElement>(null)
  const followBarrage = useRef(true)
  const prefix = useId()
  const mapFile = state?.files.find(file => file.id === state.mapFileId && imageFile(file))
  const canManage = hasPermission(channel, 'MANAGE_PANELS', legacyManager)
  const canPing = canManage || hasPermission(channel, 'SEND_MESSAGES', true) || state?.mapScene?.tokens.some(token => token.controllerId === user.id)
  const canUpload = hasPermission(channel, 'UPLOAD_FILES', legacyManager)
  const canPost = hasPermission(channel, 'SEND_BARRAGE', true)
  const canModerate = hasPermission(channel, 'MANAGE_BARRAGE', legacyManager)
  const mayRemoveFile = (file: TabletopFile) => canManage || file.uploaderId === user.id
  const tools = state?.panels ?? []
  const enabled = state?.panels ?? campaign?.campaign?.toolPanels ?? []
  const pendingApplications = publicRoom ? publicRoom.applications?.filter(item => item.status === 'PENDING').length ?? 0 : campaign?.campaign?.participants.filter(person => person.status === 'APPLIED').length ?? 0
  const applications = publicRoom
    ? publicRoom.canManage || (campaign?.campaign?.myRole === 'AUDIENCE' && (!!publicRoom.applicationStatus || publicRoom.recruiting && publicRoom.playerCount < publicRoom.capacity))
    : campaign?.campaign?.canManage || campaign?.campaign?.myRole === 'AUDIENCE'
  const tabs: TabletopTab[] = ['CHAT', 'INFO']
  if (applications) tabs.push('APPLICATIONS')
  tabs.push('CAMPAIGN')
  if (enabled.includes('FILES')) tabs.push('FILES')
  tabs.push('ANNOUNCEMENTS')
  const active = selected && tabs.includes(selected) ? selected : tabs[0]
  useEffect(() => {
    setVisited(current => current.has(active) ? current : new Set([...current, active]))
    if (selected !== active && campaign?.campaign && state) onSelect(active)
  }, [active, selected, campaign?.campaign, state, onSelect])
  const latestBarrage = state?.barrage.at(-1)?.id
  const barrageMessages = state?.panels.includes('BARRAGE') ? state.barrage : undefined
  const drawerOpen = narrow && drawer
  const restoreMapFocus = useCallback(() => {
    for (const target of [mapSection.current, railToggle.current, tabList.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')]) {
      target?.focus({ preventScroll: true })
      if (target && document.activeElement === target) break
    }
  }, [])

  const reload = useCallback(async () => {
    if (!lifetime.current || lifetime.current.signal.aborted) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    try {
      const data = await api<TabletopData>(path, 'GET', undefined, controller.signal)
      if (controller.signal.aborted) return
      for (const token of data.mapScene?.tokens ?? []) {
        if (token.imageFileId != null) token.imageUrl = apiUrl(`${path}/files/${token.imageFileId}`)
      }
      setState(data)
      setError('')
    } catch (cause) {
      if (controller.signal.aborted) return
      if (cause instanceof ApiError && (cause.status === 403 || cause.status === 404)) setState(null)
      setError(describeError(cause))
    }
  }, [path])

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => {
      controller.abort()
      request.current?.abort()
      window.clearTimeout(refreshTimer.current)
      refreshTimer.current = undefined
    }
  }, [path])

  useEffect(() => { void reload() }, [reload])

  useEffect(() => {
    if (seenRevision.current === revision) return
    seenRevision.current = revision
    if (refreshTimer.current !== undefined) return
    refreshTimer.current = window.setTimeout(() => {
      refreshTimer.current = undefined
      void reload()
    }, 120)
  }, [reload, revision])

  useLayoutEffect(() => {
    const log = barrageLog.current
    if (log && expanded.BARRAGE && (!narrow || drawer) && followBarrage.current) log.scrollTop = log.scrollHeight
  }, [expanded.BARRAGE, latestBarrage, narrow, drawer])

  function filePath(file: TabletopFile) {
    return apiUrl(`${path}/files/${file.id}`)
  }

  function keyTab(event: KeyboardEvent<HTMLButtonElement>) {
    const index = tabs.indexOf(active)
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1
    if (next < 0) return
    event.preventDefault()
    onSelect(tabs[next])
    tabList.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus()
  }

  async function act(method: string, endpoint: string, body?: object) {
    if (pending) return false
    const signal = lifetime.current?.signal
    setPending(true)
    setActionError('')
    try {
      await api(endpoint, method, body, signal)
      if (!signal?.aborted) await reload()
      return true
    } catch (cause) {
      if (!signal?.aborted) setActionError(describeError(cause))
      return false
    } finally {
      if (!signal?.aborted) setPending(false)
    }
  }

  async function postBarrage(event: FormEvent) {
    event.preventDefault()
    const body = draft.trim()
    if (!body || !canPost) return
    if (await act('POST', `${path}/barrage`, { body })) setDraft(current => current === draft ? '' : current)
  }

  function renderTool(panel: Panel) {
    if (!state) return <p className="muted" role="status">{error ? '暂时无法读取频道工具。' : '正在读取频道工具…'}</p>
    if (!state.panels.includes(panel)) return <p className="muted">本频道未启用{panel === 'FILES' ? '资料' : railLabels[panel]}。</p>
    if (panel === 'MAP') return <>
      {mapFile && <div className="tabletop-section-heading">
        <div><h3>{mapFile.name}</h3><p>当前场景</p></div>
        <button type="button" className="icon-button" aria-haspopup="dialog" aria-label="放大地图" title="放大地图" onClick={event => setMapTrigger(event.currentTarget)}><Maximize2 size={16} /></button>
      </div>}
      {mapFile ? <button type="button" className="tabletop-map" aria-haspopup="dialog" aria-label={`放大地图 ${mapFile.name}`} onClick={event => setMapTrigger(event.currentTarget)}>
        <MapPreview key={mapFile.id} url={filePath(mapFile)} name={mapFile.name} layers={state.mapScene} canManage={canManage} />
      </button> : <p className="muted">当前未设置地图。</p>}
      {canManage && <div className="tabletop-map-controls">
        <Field label="当前地图">
          <select value={state.mapFileId ?? ''} disabled={pending} onChange={event => {
            const identifier = Number(event.target.value)
            void act('PATCH', path, { mapFileId: identifier || null })
          }}>
            <option value="">未设置</option>
            {state.files.filter(imageFile).map(file => <option key={file.id} value={file.id}>{file.name}</option>)}
          </select>
        </Field>
        {canUpload && <div className="tabletop-map-actions">
          <button type="button" className="button subtle" onClick={() => setUpload('map')}><Upload size={16} /> 上传地图</button>
          {state.supportsGridCreation && <NewGridMap disabled={pending} create={async file => {
            const form = new FormData()
            form.set('file', file)
            await api(`${path}/maps/grid`, 'POST', form, lifetime.current?.signal)
            await reload()
          }} />}
        </div>}
      </div>}
    </>
    if (panel === 'BARRAGE') return <>
      {!state.barrage.length && <p className="muted">还没有弹幕。</p>}
      <div className="tabletop-barrage" role="log" aria-label="弹幕消息" aria-live="polite" ref={barrageLog}
        onScroll={event => {
          const log = event.currentTarget
          if (log.clientHeight) followBarrage.current = log.scrollHeight - log.scrollTop - log.clientHeight < 4
        }}>
        {state.barrage.map(message => <article className="message" key={message.id}>
          <Avatar name={message.authorName} />
          <div className="message-content">
            <div className="message-byline"><strong>{message.authorName}</strong><time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time></div>
            <p>{message.body}</p>
          </div>
          {(canModerate || message.authorId === user.id) && <button type="button" className="icon-button" aria-label={`删除 ${message.authorName} 的弹幕`} title="删除"
            disabled={pending} onClick={() => void act('DELETE', `${path}/barrage/${message.id}`)}><Trash2 size={15} /></button>}
        </article>)}
      </div>
      {canPost ? <form className="tabletop-barrage-form" onSubmit={event => void postBarrage(event)}>
        <input ref={barrageInput} value={draft} onChange={event => setDraft(event.target.value)} maxLength={maxBarrageLength} placeholder="发送弹幕" aria-label="弹幕内容" />
        <button className="button primary" aria-label="发送弹幕" title="发送弹幕" disabled={!draft.trim() || pending}
          onPointerDown={event => { if (document.activeElement === barrageInput.current) event.preventDefault() }}><Send size={16} /></button>
      </form> : <p className="muted">你可以观看弹幕。</p>}
    </>
    return <>
      <div className="tabletop-section-heading">
        <h3>频道资料</h3>
        {canUpload && <button type="button" className="button subtle" onClick={() => setUpload('files')}><Upload size={16} /> 上传文件</button>}
      </div>
      {!state.files.length && <p className="muted">还没有上传的资料。</p>}
      <ul className="tabletop-files">
        {state.files.map(file => <li key={file.id}>
          <span className="feature-icon"><FileText size={17} /></span>
          <div><strong>{file.name}</strong><p>{file.uploaderName} · {fileSize(file.size)}</p></div>
          <a className="icon-button" href={`${filePath(file)}?download=true`} aria-label={`下载 ${file.name}`} title="下载"><Download size={17} /></a>
          {mayRemoveFile(file) && <button type="button" className="icon-button" aria-label={`删除 ${file.name}`} title="删除" onClick={() => setRemoveFile(file)}><Trash2 size={16} /></button>}
        </li>)}
      </ul>
    </>
  }

  function renderRailSection(section: RailSection) {
    const Icon = railIcons[section]
    const count = section === 'MEMBERS' ? campaign?.campaign?.roster?.length : undefined
    return <section className={`room-rail-section${section === 'BARRAGE' ? ' room-rail-barrage' : ''}`}>
      <h2><button ref={section === 'MAP' ? mapSection : undefined} type="button" aria-expanded={expanded[section]} aria-controls={`${prefix}-rail-${section}`} onClick={() => setExpanded(current => ({ ...current, [section]: !current[section] }))}>
        <Icon size={17} aria-hidden="true" /><span>{railLabels[section]}</span>{count !== undefined && <small aria-hidden="true">{count}</small>}<ChevronDown className="rail-chevron" size={16} aria-hidden="true" />
      </button></h2>
      <div className="room-rail-content" id={`${prefix}-rail-${section}`} hidden={!expanded[section]}>
        {section !== 'MEMBERS' ? renderTool(section) : campaign?.campaign
          ? <CampaignRoster state={campaign.campaign} fallback={publicRoom?.roster}
              onRemove={(publicRoom ? publicRoom.canManage && onUpdatePublic : campaign.campaign.canManage) ? setRemovePlayer : undefined} />
          : campaign?.error ? <ErrorText error={campaign.error} /> : <p className="muted" role="status">正在读取名单…</p>}
      </div>
    </section>
  }

  const rail = <div className="room-rail-sections">
    <div className="room-rail-context">
      {error && <div className="room-rail-notice"><ErrorText error={error} /><button type="button" className="button subtle" onClick={() => void reload()}>重新读取</button></div>}
      {actionError && <div className="room-rail-notice"><ErrorText error={actionError} /></div>}
      {renderRailSection('MAP')}
      {renderRailSection('MEMBERS')}
    </div>
    {renderRailSection('BARRAGE')}
  </div>

  function content(panel: TabletopTab) {
    if (panel === 'CHAT') return <>
      {chat(active === 'CHAT' && !drawerOpen)}
      <FlyingBarrage messages={barrageMessages} active={active === 'CHAT' && !drawerOpen} />
    </>
    if (panel === 'FILES') return renderTool(panel)
    if (publicRoom && onUpdatePublic && (panel === 'INFO' || panel === 'APPLICATIONS' || panel === 'CAMPAIGN')) {
      return <PublicCampaignRoomPanel panel={panel} room={publicRoom} campaign={campaign} user={user} revision={revision}
        refreshCampaign={refreshCampaign} refreshServer={refreshServer} onUpdate={onUpdatePublic} onEditCard={onEditCard} onOpenCharacters={onOpenCharacters} />
    }
    return <CampaignPanel channelId={channel.id} channelName={channel.name} userId={user.id} panel={panel} revision={revision} info={campaign}
      refreshCampaign={refreshCampaign} serverMembers={serverMembers} refreshServer={refreshServer} onEditCard={onEditCard} />
  }

  return (
    <>
      <div className="room-navigation"><div className="room-page-tabs" role="tablist" aria-label="跑团页面" ref={tabList}>
        {tabs.map(panel => {
          const Icon = panelIcons[panel]
          return <button type="button" role="tab" key={panel} id={`${prefix}-tab-${panel}`} aria-selected={active === panel}
            tabIndex={active === panel ? 0 : -1} aria-controls={`${prefix}-panel-${panel}`} onClick={() => onSelect(panel)} onKeyDown={keyTab}>
            <Icon size={15} aria-hidden="true" />{panelLabels[panel]}{panel === 'APPLICATIONS' && pendingApplications > 0 && <small>{pendingApplications}</small>}
          </button>
        })}
      </div>{narrow && <button ref={railToggle} className="rail-open" type="button" aria-label="打开跑团侧栏" aria-haspopup="dialog" aria-expanded={drawer} onClick={() => setDrawer(true)}><PanelRight size={17} /><span>侧栏</span></button>}</div>
      {active === 'CHAT' && <RoomCharacterSummary channelId={channel.id} user={user} campaign={campaign?.campaign ?? null} revision={revision} />}
      <div className="room-layout"><div className="room-pages">
        {tabs.map(panel => <section key={panel} id={`${prefix}-panel-${panel}`} aria-labelledby={`${prefix}-tab-${panel}`}
          className={`room-page room-page-${panel.toLowerCase()}`} role="tabpanel" hidden={active !== panel}>
          {(active === panel || visited.has(panel) || panel === 'CHAT') && <>
            {panel === 'CAMPAIGN' && canManage && state && <div className="room-tool-settings"><button className="button subtle" type="button" onClick={() => setSettings(true)}><Settings2 size={15} />配置频道工具</button></div>}
            {content(panel)}
          </>}
        </section>)}
      </div>{!narrow && <aside className="room-rail" aria-label="跑团侧栏">{rail}</aside>}</div>
      {drawerOpen && <Modal className="room-rail-dialog" title="跑团侧栏" onClose={() => setDrawer(false)}>
        <div className="room-rail-flight"><FlyingBarrage messages={barrageMessages} active /></div>
        {rail}
      </Modal>}
      {settings && canManage && state && <PanelSettings panels={tools} close={() => setSettings(false)} save={panels => api(path, 'PATCH', { panels }).then(reload)} />}
      {removePlayer && <Modal title="移除玩家" onClose={() => setRemovePlayer(null)}><ActionForm danger submitLabel="确认移除" onDone={() => setRemovePlayer(null)} onSubmit={async () => {
        if (publicRoom && onUpdatePublic) {
          const room = await api<PublicCampaignDetail>(`/public-campaigns/${publicRoom.id}/players/${removePlayer.id}`, 'DELETE')
          onUpdatePublic(room)
          return
        }
        await api(`/channels/${channel.id}/campaign/players/${removePlayer.id}`, 'PUT', { action: 'REMOVE' })
        refreshCampaign()
        refreshServer()
      }}><p>{publicRoom ? `移除「${removePlayer.name}」？此玩家将失去本团的房间访问权限。` : `移除「${removePlayer.name}」的本团玩家身份？`}</p></ActionForm></Modal>}
      {mapTrigger && <Suspense fallback={<p role="status">正在打开地图…</p>}><MapViewer trigger={mapTrigger} restoreFocus={restoreMapFocus}
        userId={user.id} canManage={canManage} members={campaign?.campaign?.roster ?? publicRoom?.roster}
        canUploadImages={canUpload && state?.supportsTokenImages === true}
        sendPing={mapFile && Array.isArray(state?.mapScene?.annotations) && canPing ? async point => {
          const ping = await api<MapPing>(`${path}/maps/${mapFile.id}/pings`, 'POST', point, lifetime.current?.signal)
          publishMapPing(ping)
        } : undefined}
        uploadMap={canManage && canUpload && tools.includes('MAP') ? () => setUpload('map') : undefined}
        onClose={() => setMapTrigger(null)}
        scene={tools.includes('MAP') && mapFile ? { name: mapFile.name, url: filePath(mapFile) } : undefined}
        layers={state?.mapScene?.fileId === mapFile?.id ? state?.mapScene : undefined}
        scenePicker={canManage && mapFile && state?.mapScene ? { files: state.files.filter(imageFile), pending,
          change: id => { void act('PATCH', path, { mapFileId: id }) } } : undefined}
        edit={mapFile && state?.mapScene?.fileId === mapFile.id ? async (method, endpoint, body) => {
          const signal = lifetime.current?.signal
          try {
            await api(`${path}/maps/${mapFile.id}${endpoint}`, method, body, signal)
          } catch (cause) {
            if (cause instanceof ApiError && [403, 404, 409].includes(cause.status)) await reload()
            throw cause
          }
          await reload()
        } : undefined}
        notice={actionError || (error && state ? '暂时无法刷新频道地图，正在显示上次加载的场景。' : '')}
        status={!state ? '当前无法访问频道地图。' : !tools.includes('MAP') ? '本频道未启用地图。' : '当前未设置地图。'} /></Suspense>}
      {upload && canUpload && (upload !== 'map' || canManage) && <Modal title={upload === 'map' ? '上传地图' : '上传文件'} onClose={() => setUpload(null)}>
        <ActionForm onDone={() => setUpload(null)} submitLabel="上传" onSubmit={async form => {
          const file = form.get('file')
          if (!(file instanceof File) || !file.size) throw new Error('请选择非空文件。')
          if (file.size > maxFileSize) throw new Error('文件大小不能超过 8 MiB。')
          const signal = lifetime.current?.signal
          if (upload === 'map' && state?.mapScene !== undefined) {
            const result = await api<{ gridMode?: string }>(`${path}/maps`, 'POST', form, signal)
            const requestedMode = form.get('gridMode')
            setActionError(requestedMode && requestedMode !== 'off' && result?.gridMode !== requestedMode
              ? '底图已上传，请在场景设置中确认网格模式。' : '')
          } else {
            const saved = await api<TabletopFile>(`${path}/files`, 'POST', form, signal)
            if (upload === 'map') {
              try {
                if (!imageFile(saved)) throw new Error('文件已上传，但不是有效的 PNG 或 JPEG 地图。')
                await api(path, 'PATCH', { mapFileId: saved.id }, signal)
              } catch (cause) {
                if (!signal?.aborted) setActionError(describeError(cause))
              }
            }
          }
          await reload()
        }}>
          <Field label={upload === 'map' ? 'PNG 或 JPEG 地图（最多 8 MiB）' : '文件（最多 8 MiB）'}>
            <input name="file" type="file" accept={upload === 'map' ? 'image/png,image/jpeg' : undefined} required />
          </Field>
          {upload === 'map' && state?.supportsGridUploadModes && <MapGridModeField />}
        </ActionForm>
      </Modal>}
      {removeFile && mayRemoveFile(removeFile) && <Modal title="删除文件" onClose={() => setRemoveFile(null)}>
        <ActionForm onDone={() => setRemoveFile(null)} danger submitLabel="确认删除" onSubmit={async () => {
          await api(`${path}/files/${removeFile.id}`, 'DELETE')
          await reload()
        }}>
          <p className="muted">确定删除「{removeFile.name}」？</p>
        </ActionForm>
      </Modal>}
    </>
  )
}

function PanelSettings({ panels, close, save }: { panels: Panel[]; close: () => void; save: (panels: Panel[]) => Promise<void> }) {
  const [enabled, setEnabled] = useState<Panel[]>(panels)
  return <Modal title="配置频道工具" onClose={close}>
    <ActionForm onDone={close} onSubmit={() => save(enabled)}>
      {(['MAP', 'FILES', 'BARRAGE'] as const).map(panel => <label className="checkbox-field" key={panel}>
        <input type="checkbox" checked={enabled.includes(panel)} onChange={event =>
          setEnabled(event.target.checked ? [...enabled, panel] : enabled.filter(item => item !== panel))} />
        {panel === 'FILES' ? '资料' : railLabels[panel]}
      </label>)}
    </ActionForm>
  </Modal>
}
