import { ArrowDown, ArrowUp, BookOpen, ClipboardList, Download, Eye, FileText, FolderOpen, Map, Maximize2, MessageSquare, Send, Settings2, Trash2, Upload, Users } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { api, ApiError, apiUrl, describeError, formatTime, hasPermission, type Channel, type Member, type User } from './api'
import { ActionForm, Avatar, ErrorText, Field, Modal } from './ui'
import './Tabletop.css'
import { CampaignPanel, type CampaignInfo } from './Campaign'
import { CampaignRoster, type RosterPerson } from './CampaignRoomInfo'

const panelLabels = { MAP: '地图', FILES: '资料', BARRAGE: '弹幕', MEMBERS: '玩家与观众', CAMPAIGN: '团务', INFO: '跑团信息', APPLICATIONS: '入团申请', ANNOUNCEMENTS: '公告', SIDE: '侧聊' }
const panelIcons = { MAP: Map, FILES: FolderOpen, BARRAGE: MessageSquare, MEMBERS: Users, CAMPAIGN: Settings2, INFO: BookOpen, APPLICATIONS: ClipboardList, ANNOUNCEMENTS: FileText, SIDE: MessageSquare }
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

export function TabletopPanels({ channel, user, legacyManager, revision, campaign, refreshCampaign, selected, onSelect, closeButton, serverMembers, refreshServer, onEditCard, embedded = false }: {
  channel: Channel
  user: User
  legacyManager: boolean
  revision: number
  campaign: CampaignInfo
  refreshCampaign: () => void
  selected: TabletopTab | null
  onSelect: (tab: TabletopTab) => void
  closeButton: ReactNode
  serverMembers: Member[]
  refreshServer: () => void
  onEditCard?: (id: number, trigger: HTMLButtonElement) => void
  embedded?: boolean
}) {
  const path = `/channels/${channel.id}/tabletop`
  const [state, setState] = useState<TabletopData | null>(null)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [pending, setPending] = useState(false)
  const [settings, setSettings] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)
  const [upload, setUpload] = useState<'map' | 'files' | null>(null)
  const [draft, setDraft] = useState('')
  const [removeFile, setRemoveFile] = useState<TabletopFile | null>(null)
  const [removePlayer, setRemovePlayer] = useState<RosterPerson | null>(null)
  const [visited, setVisited] = useState<ReadonlySet<TabletopTab>>(() => new Set())
  const request = useRef<AbortController | null>(null)
  const lifetime = useRef<AbortController | null>(null)
  const refreshTimer = useRef<number | undefined>(undefined)
  const seenRevision = useRef(revision)
  const tabList = useRef<HTMLDivElement>(null)
  const barrageLog = useRef<HTMLDivElement>(null)
  const followBarrage = useRef(true)
  const prefix = useId()
  const mapFile = state?.files.find(file => file.id === state.mapFileId && imageFile(file))
  const canManage = hasPermission(channel, 'MANAGE_PANELS', legacyManager)
  const canUpload = hasPermission(channel, 'UPLOAD_FILES', legacyManager)
  const canPost = hasPermission(channel, 'SEND_BARRAGE', true)
  const canModerate = hasPermission(channel, 'MANAGE_BARRAGE', legacyManager)
  const mayRemoveFile = (file: TabletopFile) => canManage || file.uploaderId === user.id
  const tools = state?.panels ?? []
  const pendingApplications = campaign?.campaign?.participants.filter(person => person.status === 'APPLIED').length ?? 0
  const tabs: TabletopTab[] = embedded
    ? [...tools, 'ANNOUNCEMENTS']
    : ['CAMPAIGN', 'INFO', 'MEMBERS', ...(campaign?.campaign?.canManage || campaign?.campaign?.myRole === 'AUDIENCE' ? ['APPLICATIONS' as const] : []), 'ANNOUNCEMENTS', 'SIDE', ...tools]
  const active = selected && tabs.includes(selected) ? selected : tabs[0]
  const loaded = state !== null
  useEffect(() => {
    if (loaded) setVisited(current => current.has(active) ? current : new Set([...current, active]))
  }, [active, loaded])
  const latestBarrage = state?.barrage.at(-1)?.id

  const reload = useCallback(async () => {
    if (!lifetime.current || lifetime.current.signal.aborted) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    try {
      const data = await api<TabletopData>(path, 'GET', undefined, controller.signal)
      if (controller.signal.aborted) return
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
    if (log && active === 'BARRAGE' && followBarrage.current) log.scrollTop = log.scrollHeight
  }, [active, latestBarrage])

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

  return (
    <>
      <header className="tabletop-panel-heading">
        <h2>{embedded ? '地图、资料与公告' : '团务面板'}</h2>
        <div className="topbar-actions">
          {canManage && state && <button type="button" className="icon-button" aria-label="配置面板" title="配置面板"
            onClick={() => setSettings(true)}><Settings2 size={17} /></button>}
          {closeButton}
        </div>
      </header>
      {error && <div className="tabletop-panel-content">
        <ErrorText error={error} />
        <button type="button" className="button subtle" onClick={() => void reload()}>重新读取</button>
      </div>}
      {!state && !error && <p className="muted tabletop-panel-content" role="status">正在读取频道面板…</p>}
      {state && <>
        <div className="tabletop-tabs" role="tablist" aria-label="频道功能" ref={tabList}>
          {tabs.map(panel => {
            const Icon = panelIcons[panel]
            return <button className="button" type="button" role="tab" key={panel} id={`${prefix}-tab-${panel}`}
              aria-selected={active === panel} tabIndex={active === panel ? 0 : -1} aria-controls={`${prefix}-panel-${panel}`}
              onClick={() => onSelect(panel)} onKeyDown={keyTab}><Icon size={15} aria-hidden="true" />{panelLabels[panel]}{panel === 'APPLICATIONS' && campaign?.campaign?.canManage && pendingApplications > 0 && <span>{pendingApplications}</span>}</button>
          })}
        </div>
        {actionError && <div className="tabletop-panel-content"><ErrorText error={actionError} /></div>}
        {tabs.map(panel => <section key={panel} id={`${prefix}-panel-${panel}`} aria-labelledby={`${prefix}-tab-${panel}`}
          className={`tabletop-panel-content${panel === 'SIDE' ? ' tabletop-side-panel' : ''}`} role="tabpanel" hidden={active !== panel}>
          {(active === panel || visited.has(panel)) && (panel === 'CAMPAIGN' || panel === 'INFO' || panel === 'APPLICATIONS' || panel === 'ANNOUNCEMENTS' || panel === 'SIDE') && <CampaignPanel channelId={channel.id} channelName={channel.name} userId={user.id} panel={panel} revision={revision} info={campaign} refreshCampaign={refreshCampaign} serverMembers={serverMembers} refreshServer={refreshServer}
            onEditCard={onEditCard} />}
          {panel === 'MAP' && <>
            <div className="tabletop-section-heading">
              <div><h3>{mapFile?.name ?? '地图'}</h3>{mapFile && <p>当前场景</p>}</div>
              {mapFile && <button type="button" className="icon-button" aria-label="放大地图" title="放大地图" onClick={() => setMapOpen(true)}><Maximize2 size={16} /></button>}
            </div>
            {mapFile ? <button type="button" className="tabletop-map" aria-label={`放大地图 ${mapFile.name}`} onClick={() => setMapOpen(true)}>
              <img src={filePath(mapFile)} alt={mapFile.name} />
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
              {canUpload && <button type="button" className="button subtle" onClick={() => setUpload('map')}><Upload size={16} /> 上传地图</button>}
            </div>}
          </>}
          {panel === 'FILES' && <>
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
          </>}
          {panel === 'BARRAGE' && <>
            <div className="tabletop-section-heading"><h3>弹幕</h3></div>
            <p className="tabletop-audience-note"><Eye size={15} /> 弹幕独立于频道聊天</p>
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
              <input value={draft} onChange={event => setDraft(event.target.value)} maxLength={maxBarrageLength} placeholder="发送弹幕" aria-label="弹幕内容" />
              <button className="button primary" aria-label="发送弹幕" title="发送弹幕" disabled={!draft.trim() || pending}><Send size={16} /></button>
            </form> : <p className="muted">你可以观看弹幕。</p>}
          </>}
          {panel === 'MEMBERS' && (campaign?.campaign ? <CampaignRoster state={campaign.campaign} onRemove={campaign.campaign.canManage ? setRemovePlayer : undefined} />
            : campaign?.error ? <ErrorText error={campaign.error} /> : <p className="muted" role="status">正在读取名单…</p>)}
        </section>)}
      </>}
      {settings && canManage && state && <PanelSettings panels={tools} close={() => setSettings(false)} save={panels => api(path, 'PATCH', { panels }).then(reload)} />}
      {removePlayer && <Modal title="移除玩家" onClose={() => setRemovePlayer(null)}><ActionForm danger submitLabel="确认移除" onDone={() => setRemovePlayer(null)} onSubmit={async () => {
        await api(`/channels/${channel.id}/campaign/players/${removePlayer.id}`, 'PUT', { action: 'REMOVE' })
        refreshCampaign(); refreshServer()
      }}><p>移除「{removePlayer.name}」的本团玩家身份？</p></ActionForm></Modal>}
      {mapOpen && mapFile && <Modal title={mapFile.name} onClose={() => setMapOpen(false)}>
        <img className="tabletop-expanded-map" src={filePath(mapFile)} alt={mapFile.name} />
      </Modal>}
      {upload && canUpload && <Modal title={upload === 'map' ? '上传地图' : '上传文件'} onClose={() => setUpload(null)}>
        <ActionForm onDone={() => setUpload(null)} submitLabel="上传" onSubmit={async form => {
          const file = form.get('file')
          if (!(file instanceof File) || !file.size) throw new Error('请选择非空文件。')
          if (file.size > maxFileSize) throw new Error('文件大小不能超过 8 MB。')
          const saved = await api<TabletopFile>(`${path}/files`, 'POST', form)
          if (upload === 'map') {
            try {
              if (!imageFile(saved)) throw new Error('文件已上传，但不是有效的 PNG 或 JPEG 地图。')
              await api(path, 'PATCH', { mapFileId: saved.id })
            } catch (cause) {
              setActionError(describeError(cause))
            }
          }
          await reload()
        }}>
          <Field label={upload === 'map' ? 'PNG 或 JPEG 地图（最多 8 MB）' : '文件（最多 8 MB）'}>
            <input name="file" type="file" accept={upload === 'map' ? 'image/png,image/jpeg' : undefined} required />
          </Field>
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
  const [order, setOrder] = useState<Panel[]>(panels)
  const unused = (['MAP', 'FILES', 'BARRAGE'] as const).filter(panel => !order.includes(panel))

  function move(from: number, to: number) {
    const next = [...order]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    setOrder(next)
  }

  return <Modal title="配置频道面板" onClose={close}>
    <ActionForm onDone={close} onSubmit={() => save(order)}>
      <p className="muted">排在首位的面板会默认打开。</p>
      {[...order, ...unused].map(panel => {
        const index = order.indexOf(panel)
        return <div className="tabletop-panel-setting" key={panel}>
          <label className="checkbox-field"><input type="checkbox" checked={index >= 0} onChange={event => {
            setOrder(event.target.checked ? [...order, panel] : order.filter(item => item !== panel))
          }} />{panelLabels[panel]}</label>
          {index >= 0 && <div className="topbar-actions">
            <button type="button" className="icon-button" aria-label={`上移${panelLabels[panel]}`} disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={16} /></button>
            <button type="button" className="icon-button" aria-label={`下移${panelLabels[panel]}`} disabled={index === order.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={16} /></button>
          </div>}
        </div>
      })}
    </ActionForm>
  </Modal>
}
