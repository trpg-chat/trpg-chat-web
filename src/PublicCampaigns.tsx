import { ArrowLeft, ArrowRight, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError, describeError } from './api'
import { playSystemNames, type PlaySystem } from './characterPlayState'
import type { SheetValues } from './characterSheetTypes'
import { dndCharacterSheet } from './dndCharacterSheet'
import type { PersonalCard } from './PersonalCharacters'
import { CocCharacterReader } from './SharedCocCharacter'
import { ActionForm, ErrorText, Field, formValue, Modal } from './ui'
import { RoomInformation, campaignFormats } from './CampaignRoomInfo'
import './PublicCampaigns.css'

type Format = 'ONE_SHOT' | 'SHORT' | 'LONG'
type Visibility = 'PUBLIC' | 'PRIVATE'
type ApplicationStatus = 'PENDING' | 'REVISION' | 'APPROVED' | 'REJECTED' | 'REVOKED'
type Decision = 'APPROVE' | 'REJECT' | 'REVISE'

const formatNames: Record<Format, string> = campaignFormats
export const applicationStatusNames: Record<ApplicationStatus, string> = {
  PENDING: '待审核', REVISION: '需修改', APPROVED: '已通过', REJECTED: '已拒绝', REVOKED: '已移除',
}
const visibilityNames: Record<Visibility, string> = { PUBLIC: '公开团', PRIVATE: '私密团' }

interface RecruitmentFields {
  title: string
  description: string
  ruleSystem: PlaySystem | null
  format: Format
  beginnerFriendly: boolean
  schedule: string
  capacity: number
  visibility: Visibility
  requireCharacter: boolean
  audienceAllowed: boolean
}

export interface PublicCampaignSummary extends RecruitmentFields {
  id: number
  playerCount: number
  recruiting: boolean
  started: boolean
  hostName: string
  canManage: boolean
  invited: boolean
  applicationStatus: ApplicationStatus | null
  canEnter: boolean
}

interface Application {
  status: ApplicationStatus
  note: string
  characterName: string | null
  feedback: string | null
}

interface CharacterSnapshot {
  system: PlaySystem
  name: string
  data: SheetValues
}

interface ReviewApplication extends Application {
  userId: number
  userName: string
  characterSnapshot: CharacterSnapshot | null
  revision: number
}

export interface PublicCampaignDetail extends PublicCampaignSummary {
  serverId?: number | null
  channelId?: number | null
  application?: Application | null
  applications?: ReviewApplication[]
  roster?: { id: number; name: string; role: 'HOST' | 'PLAYER' | 'ADMIN' }[]
}

type BoardView = 'find' | 'host' | 'applied' | 'observing'
const boardPath = '/public-campaigns'
const campaignPath = (id: number) => `${boardPath}/${id}`

export function fetchPublicCampaign(id: number, signal?: AbortSignal) {
  return api<PublicCampaignDetail>(campaignPath(id), 'GET', undefined, signal)
}

function ruleName(ruleSystem: PlaySystem | null) {
  return ruleSystem ? playSystemNames[ruleSystem] : '其他规则'
}

function recruitmentStatus(campaign: PublicCampaignSummary) {
  if (!campaign.recruiting) return '已截止'
  return campaign.playerCount >= campaign.capacity ? '已满员' : '招募中'
}

function CampaignTags({ campaign }: { campaign: PublicCampaignSummary }) {
  return <div className="public-campaign-tags">
    <span className="public-campaign-tag rule">{ruleName(campaign.ruleSystem)}</span>
    <span className="public-campaign-tag">{formatNames[campaign.format]}</span>
    {campaign.beginnerFriendly && <span className="public-campaign-tag">欢迎新手</span>}
  </div>
}

function CampaignMeta({ campaign }: { campaign: PublicCampaignSummary }) {
  return <div className="public-campaign-meta">
    <span>主持 {campaign.hostName}</span><span>开团 {campaign.schedule}</span>
  </div>
}

function Capacity({ campaign }: { campaign: PublicCampaignSummary }) {
  return <span className="public-campaign-capacity"><strong>{campaign.playerCount} / {campaign.capacity}</strong> 人</span>
}

function StatusTag({ children, positive, waiting }: { children: ReactNode; positive?: boolean; waiting?: boolean }) {
  return <span className={`public-campaign-tag${positive ? ' open' : waiting ? ' waiting' : ''}`}>{children}</span>
}

function RecruitmentForm({ initial, onSubmit, onDone }: {
  initial?: RecruitmentFields
  onSubmit: (fields: RecruitmentFields) => Promise<void>
  onDone: () => void
}) {
  const [visibility, setVisibility] = useState<Visibility>(initial?.visibility ?? 'PUBLIC')
  const [system, setSystem] = useState<PlaySystem | ''>(initial ? initial.ruleSystem ?? '' : 'COC7')
  const [requiresCharacter, setRequiresCharacter] = useState(initial?.requireCharacter ?? false)
  const [audience, setAudience] = useState(initial?.audienceAllowed ?? false)

  return <ActionForm submitLabel={initial ? '保存设置' : visibility === 'PUBLIC' ? '发布招募' : '创建私密团'} onDone={onDone}
    onSubmit={async fields => {
      await onSubmit({
        title: formValue(fields, 'title'),
        description: formValue(fields, 'description'),
        format: formValue(fields, 'format') as Format,
        schedule: formValue(fields, 'schedule'),
        capacity: Number(fields.get('capacity')),
        beginnerFriendly: fields.get('beginnerFriendly') === 'yes',
        visibility,
        ruleSystem: system || null,
        requireCharacter: Boolean(system) && requiresCharacter,
        audienceAllowed: visibility === 'PUBLIC' && audience,
      })
    }}>
    <p className="muted">{initial ? '已入团玩家在调整招募设置后仍可进入房间。' : '创建后，系统会自动为本团建立跑团房间。'}</p>
    <Field label="团名"><input name="title" required maxLength={60} defaultValue={initial?.title} /></Field>
    <div className="public-campaign-fields">
      <Field label="规则"><select value={system} onChange={event => {
        const next = event.target.value as PlaySystem | ''
        setSystem(next)
        if (!next) setRequiresCharacter(false)
      }}>
        <option value="COC7">{playSystemNames.COC7}</option>
        <option value="DND2024">{playSystemNames.DND2024}</option>
        <option value="">其他规则</option>
      </select></Field>
      <Field label="团型"><select name="format" defaultValue={initial?.format ?? 'ONE_SHOT'}>
        {Object.entries(formatNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></Field>
      <Field label="玩家人数"><input name="capacity" type="number" required min={1} max={20} defaultValue={initial?.capacity ?? 4} /></Field>
      <Field label="新手要求"><select name="beginnerFriendly" defaultValue={initial?.beginnerFriendly === false ? 'no' : 'yes'}>
        <option value="yes">欢迎新手</option><option value="no">建议有经验</option>
      </select></Field>
    </div>
    <Field label="开团时间"><input name="schedule" required maxLength={60} placeholder="例如：周六 20:00，或成团后协商" defaultValue={initial?.schedule} /></Field>
    <Field label="招募说明"><textarea name="description" required maxLength={500} rows={3}
      placeholder="介绍模组、预计时长和报名要求" defaultValue={initial?.description} /></Field>
    <div className="public-campaign-fields">
      <Field label="公开范围"><select value={visibility} onChange={event => {
        const next = event.target.value as Visibility
        setVisibility(next)
        if (next === 'PRIVATE') setAudience(false)
      }}>
        <option value="PUBLIC">公开 · 显示于公共跑团栏</option>
        <option value="PRIVATE">私密 · 仅受邀账号可查看</option>
      </select></Field>
      <Field label="报名方式"><select value={requiresCharacter ? 'card' : 'normal'} onChange={event => setRequiresCharacter(event.target.value === 'card')}>
        <option value="normal">报名后审核</option>
        <option value="card" disabled={!system}>提交人物卡后审核</option>
      </select></Field>
    </div>
    {!system && <p className="muted">指定 CoC 第七版或 D&D 2024 后可启用交卡报名。</p>}
    <label className="checkbox-field"><input type="checkbox" checked={audience} disabled={visibility === 'PRIVATE'}
      onChange={event => setAudience(event.target.checked)} /> 允许登录用户旁观</label>
  </ActionForm>
}

interface PublicCampaignBoardProps {
  campaignId: number | null
  onSelectCampaign: (id: number | null) => void
  onEnterCampaign: (detail: PublicCampaignDetail) => void
  onOpenCharacters?: (trigger: HTMLButtonElement) => void
}

export function PublicCampaignBoard({ campaignId, onSelectCampaign, onEnterCampaign, onOpenCharacters }: PublicCampaignBoardProps) {
  const [campaigns, setCampaigns] = useState<PublicCampaignSummary[] | null>(null)
  const [view, setView] = useState<BoardView>('find')
  const [rule, setRule] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    if (campaignId !== null) return
    const controller = new AbortController()
    setError('')
    setRefreshing(true)
    void api<PublicCampaignSummary[]>(boardPath, 'GET', undefined, controller.signal).then(rows => {
      if (!controller.signal.aborted) setCampaigns(rows)
    }).catch(cause => {
      if (!controller.signal.aborted) setError(describeError(cause))
    }).finally(() => {
      if (!controller.signal.aborted) setRefreshing(false)
    })
    return () => controller.abort()
  }, [campaignId, revision])

  if (campaignId !== null) return <CampaignListing key={campaignId} id={campaignId} onBack={() => onSelectCampaign(null)}
    onEnter={onEnterCampaign} onOpenCharacters={onOpenCharacters} />

  const query = search.trim().toLocaleLowerCase()
  const invitations = campaigns?.filter(campaign => campaign.invited && !campaign.canManage && !campaign.applicationStatus).length ?? 0
  const visible = campaigns?.filter(campaign => {
    if (view === 'host') return campaign.canManage
    if (view === 'applied') return !campaign.canManage && (campaign.invited || campaign.applicationStatus)
    if (view === 'observing') return campaign.visibility === 'PUBLIC' && campaign.audienceAllowed && campaign.canEnter
      && !campaign.canManage && campaign.applicationStatus !== 'APPROVED' && campaign.applicationStatus !== 'REVOKED'
    return campaign.visibility === 'PUBLIC' && (!rule || (campaign.ruleSystem ?? 'other') === rule)
      && (!status || recruitmentStatus(campaign) === status)
      && (!query || [campaign.title, campaign.hostName].some(text => text.toLocaleLowerCase().includes(query)))
  })
  const emptyMessage = {
    find: '没有符合条件的招募。',
    host: '你还没有创建跑团。',
    applied: '暂无报名或邀请。',
    observing: '暂无正在旁观的跑团。可以在「找团」的招募详情里选择「进入旁观」。',
  }[view]

  return <div className="public-campaign-scroll"><div className="public-campaign-board">
    <header className="public-campaign-intro">
      <div><h2>公共跑团栏</h2><p>在这里找团，或直接发布招募。创建后即可进入跑团房间准备。</p></div>
      <button type="button" className="button primary" onClick={() => setCreating(true)}><Plus size={17} /> 创建跑团</button>
    </header>
    <nav className="public-campaign-tabs" aria-label="跑团分类">
      <button type="button" aria-pressed={view === 'find'} onClick={() => setView('find')}>找团</button>
      <button type="button" aria-pressed={view === 'host'} onClick={() => setView('host')}>我发起的</button>
      <button type="button" aria-pressed={view === 'applied'} onClick={() => setView('applied')}>
        我报名的{invitations > 0 && <span className="public-campaign-invite-count">{invitations} 条邀请</span>}
      </button>
      <button type="button" aria-pressed={view === 'observing'} onClick={() => setView('observing')}>我旁观的</button>
    </nav>
    {view === 'find' && <div className="public-campaign-filters">
      <input type="search" value={search} aria-label="搜索团名或主持人" placeholder="搜索团名或主持人" onChange={event => setSearch(event.target.value)} />
      <select value={rule} aria-label="规则" onChange={event => setRule(event.target.value)}>
        <option value="">全部规则</option><option value="COC7">{playSystemNames.COC7}</option><option value="DND2024">{playSystemNames.DND2024}</option><option value="other">其他规则</option>
      </select>
      <select value={status} aria-label="招募状态" onChange={event => setStatus(event.target.value)}>
        <option value="">全部状态</option><option>招募中</option><option>已满员</option><option>已截止</option>
      </select>
    </div>}
    <div className="public-campaign-count">
      <p className="muted" role="status">{visible?.length ? `共 ${visible.length} 个跑团` : ''}</p>
      <button type="button" className="text-button" disabled={refreshing} onClick={() => setRevision(current => current + 1)}>{refreshing ? '刷新中…' : '刷新'}</button>
    </div>
    <ErrorText error={error} />
    {!campaigns && !error && <p className="muted" role="status">正在读取招募…</p>}
    {visible?.length === 0 && !error && <p className="public-campaign-empty">{emptyMessage}</p>}
    <div className="public-campaign-posts">{visible?.map(campaign => {
      const boardStatus = recruitmentStatus(campaign)
      const myStatus = view === 'applied' ? campaign.applicationStatus : null
      const invited = view === 'applied' && campaign.invited && !myStatus
      return <article className="public-campaign-post" key={campaign.id}>
        <div>
          <CampaignTags campaign={campaign} />
          <h3>{campaign.title}</h3>
          <p className="public-campaign-excerpt">{campaign.description}</p>
          <CampaignMeta campaign={campaign} />
        </div>
        <div className="public-campaign-post-actions">
          <div className="public-campaign-tags">
            {campaign.visibility === 'PRIVATE' && <StatusTag>私密团</StatusTag>}
            {view === 'observing' && <StatusTag>旁观中</StatusTag>}
            <StatusTag positive={myStatus === 'APPROVED' || (!myStatus && !invited && boardStatus === '招募中')}
              waiting={invited || myStatus === 'PENDING' || myStatus === 'REVISION'}>
              {myStatus ? applicationStatusNames[myStatus] : invited ? '受邀报名' : boardStatus}
            </StatusTag>
            <Capacity campaign={campaign} />
          </div>
          <button type="button" className="button subtle" onClick={() => onSelectCampaign(campaign.id)}>
            {view === 'host' ? '查看与管理' : '查看详情'}
          </button>
        </div>
      </article>
    })}</div>
    {creating && <Modal title="创建跑团" className="public-campaign-modal" onClose={() => setCreating(false)}>
      <RecruitmentForm onDone={() => setCreating(false)} onSubmit={async fields => {
        const campaign = await api<PublicCampaignDetail>(boardPath, 'POST', fields)
        setView('host')
        onEnterCampaign(campaign)
      }} />
    </Modal>}
  </div></div>
}

function CampaignListing({ id, onBack, onEnter, onOpenCharacters }: {
  id: number
  onBack: () => void
  onEnter: (detail: PublicCampaignDetail) => void
  onOpenCharacters?: (trigger: HTMLButtonElement) => void
}) {
  const [campaign, setCampaign] = useState<PublicCampaignDetail | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [applying, setApplying] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [observing, setObserving] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const applicationButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    setRefreshing(true)
    void fetchPublicCampaign(id, controller.signal).then(detail => {
      if (!controller.signal.aborted) setCampaign(detail)
    }).catch(cause => {
      if (controller.signal.aborted) return
      setCampaign(null)
      setError(cause instanceof ApiError && cause.status === 404 ? '该招募暂不可查看。私密团须经主持人邀请。' : describeError(cause))
    }).finally(() => {
      if (!controller.signal.aborted) setRefreshing(false)
    })
    return () => controller.abort()
  }, [id, revision])

  async function observe() {
    setObserving(true)
    setError('')
    try {
      const detail = await api<PublicCampaignDetail>(`${campaignPath(id)}/observe`, 'POST')
      setCampaign(detail)
      onEnter(detail)
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setObserving(false)
    }
  }

  const myStatus = campaign?.applicationStatus
  const canApply = campaign && !campaign.canManage && (
    myStatus === 'REVISION' || (!myStatus && campaign.recruiting && campaign.playerCount < campaign.capacity)
  )
  const canObserve = campaign && !campaign.canEnter && myStatus !== 'REVOKED'
    && campaign.visibility === 'PUBLIC' && campaign.audienceAllowed

  return <div className="public-campaign-scroll"><div className="public-campaign-board">
    <div className="public-campaign-heading public-campaign-back">
      <button type="button" className="button subtle" onClick={onBack}><ArrowLeft size={16} /> 返回跑团栏</button>
      {campaign && <button type="button" className="text-button" disabled={refreshing} onClick={() => setRevision(current => current + 1)}>
        {refreshing ? '刷新中…' : '刷新详情'}
      </button>}
    </div>
    <ErrorText error={error} />
    {!campaign && !error && <p className="muted" role="status">正在读取招募…</p>}
    {!campaign && error && <button type="button" className="button subtle public-campaign-retry" onClick={() => setRevision(current => current + 1)}>重试</button>}
    {campaign && <>
      <header className="public-campaign-intro">
        <div>
          <div className="public-campaign-tags">
            <StatusTag positive={campaign.recruiting && campaign.playerCount < campaign.capacity}>{recruitmentStatus(campaign)}</StatusTag>
            <StatusTag>{visibilityNames[campaign.visibility]}</StatusTag>
          </div>
          <h2>{campaign.title}</h2>
          <CampaignMeta campaign={campaign} />
        </div>
        <div className="public-campaign-actions">
          {canApply && <button type="button" className="button primary" ref={applicationButton} onClick={() => setApplying(true)}>
            {myStatus === 'REVISION' ? '修改并重新提交' : campaign.requireCharacter ? '提交人物卡报名' : '申请加入'}
          </button>}
          {canObserve && <button type="button" className="button subtle" disabled={observing} onClick={() => void observe()}>
            {observing ? '正在进入…' : '进入旁观'}
          </button>}
          {campaign.canEnter && <button type="button" className={`button ${canApply ? 'subtle' : 'primary'}`}
            onClick={() => onEnter(campaign)}>进入跑团房间 <ArrowRight size={16} /></button>}
        </div>
      </header>
      {notice && <p className="public-campaign-feedback" role="status">{notice}</p>}
      <div className="public-campaign-listing">
        <div className="public-campaign-stack">
          {campaign.invited && !myStatus && !campaign.canManage && <section className="public-campaign-surface public-campaign-accent">
            <h3>主持人邀请你报名</h3><p>查看招募说明后，可以按本团的报名方式提交申请。</p>
          </section>}
          {campaign.application && <section className="public-campaign-surface public-campaign-accent">
            <div className="public-campaign-heading">
              <h3>我的报名</h3><StatusTag positive={myStatus === 'APPROVED'} waiting={myStatus === 'PENDING' || myStatus === 'REVISION'}>
                {applicationStatusNames[campaign.application.status]}
              </StatusTag>
            </div>
            {campaign.application.characterName && <p>人物卡 {campaign.application.characterName}</p>}
            {campaign.application.feedback && <p className="public-campaign-prewrap">主持反馈：{campaign.application.feedback}</p>}
            {myStatus === 'PENDING' && <p className="muted">通过审核后，即可进入跑团房间。</p>}
            {(myStatus === 'PENDING' || myStatus === 'REVISION') && <button type="button" className="button subtle" onClick={() => setWithdrawing(true)}>撤回报名</button>}
          </section>}
          <section className="public-campaign-surface"><PublicCampaignInformation campaign={campaign} onUpdate={setCampaign} /></section>
          {campaign.canManage && <PublicCampaignManagement campaign={campaign} onUpdate={setCampaign} />}
        </div>
      </div>
      {applying && <Modal title={myStatus === 'REVISION' ? '重新提交报名' : '申请加入'} className="public-campaign-modal" onClose={() => setApplying(false)}>
        <ApplicationForm campaign={campaign} onDone={() => setApplying(false)}
          onOpenCharacters={onOpenCharacters && (trigger => onOpenCharacters(applicationButton.current ?? trigger))} onUpdate={detail => {
          setCampaign(detail)
          setNotice('报名已提交，等待主持人审核。')
        }} />
      </Modal>}
      {withdrawing && <Modal title="撤回报名" onClose={() => setWithdrawing(false)}>
        <ActionForm submitLabel="撤回报名" onDone={() => setWithdrawing(false)} onSubmit={async () => {
          setCampaign(await api<PublicCampaignDetail>(`${campaignPath(id)}/applications`, 'DELETE'))
          setNotice('已撤回报名。')
        }}><p>撤回「{campaign.title}」的报名？主持人将无法继续审核这条申请。</p></ActionForm>
      </Modal>}
    </>}
  </div></div>
}

export function ApplicationForm({ campaign, onDone, onUpdate, onOpenCharacters }: {
  campaign: PublicCampaignDetail
  onDone: () => void
  onUpdate: (detail: PublicCampaignDetail) => void
  onOpenCharacters?: (trigger: HTMLButtonElement) => void
}) {
  const [cards, setCards] = useState<PersonalCard[] | null>(null)
  const [cardId, setCardId] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!campaign.requireCharacter) return
    const controller = new AbortController()
    setError('')
    void api<PersonalCard[]>('/characters', 'GET', undefined, controller.signal).then(owned => {
      if (!controller.signal.aborted) setCards(owned.filter(card => card.system === campaign.ruleSystem))
    }).catch(cause => {
      if (!controller.signal.aborted) setError(describeError(cause))
    })
    return () => controller.abort()
  }, [campaign.requireCharacter, campaign.ruleSystem, revision])

  const card = cards?.find(item => String(item.id) === cardId)
  return <ActionForm submitLabel="提交报名" submitDisabled={campaign.requireCharacter && !card} onDone={onDone} onSubmit={async form => {
    onUpdate(await api<PublicCampaignDetail>(`${campaignPath(campaign.id)}/applications`, 'POST', {
      note: formValue(form, 'note'), ...(card && { characterId: card.id }),
    }))
  }}>
    {campaign.application?.feedback && <p className="public-campaign-feedback public-campaign-prewrap">主持反馈：{campaign.application.feedback}</p>}
    {campaign.requireCharacter && <>
      <ErrorText error={error} />
      {error && <button type="button" className="button subtle" onClick={() => setRevision(current => current + 1)}>重新读取人物卡</button>}
      {!cards && !error && <p className="muted" role="status">正在读取人物卡…</p>}
      {cards?.length === 0 && <>
        <p className="muted">暂无符合本团规则的人物卡。</p>
        {onOpenCharacters && <button type="button" className="button subtle" onClick={event => {
          onOpenCharacters(event.currentTarget)
          onDone()
        }}>打开我的角色卡</button>}
      </>}
      {cards && cards.length > 0 && <>
        <Field label={`选择${ruleName(campaign.ruleSystem)}人物卡`}><select value={cardId} required onChange={event => setCardId(event.target.value)}>
          <option value="">选择我的人物卡</option>
          {cards.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></Field>
        <p className="muted">主持人审核的是提交时的卡面副本。若修改了原卡，需重新提交才能更新副本。</p>
      </>}
    </>}
    <Field label="给主持人的留言"><textarea name="note" rows={3} maxLength={300}
      defaultValue={campaign.application?.note} placeholder="可填写时间安排或跑团经验" /></Field>
  </ActionForm>
}

export function PublicCampaignInformation({ campaign, onUpdate }: { campaign: PublicCampaignDetail; onUpdate: (detail: PublicCampaignDetail) => void }) {
  const [editing, setEditing] = useState(false)
  return <>
    <RoomInformation title="跑团信息" description={campaign.description}
      fields={[[ '主持', campaign.hostName ], [ '规则', ruleName(campaign.ruleSystem) ], [ '团型', formatNames[campaign.format] ],
        [ '开团时间', campaign.schedule ], [ '玩家名额', <Capacity campaign={campaign} /> ], [ '招募状态', recruitmentStatus(campaign) ],
        [ '公开范围', visibilityNames[campaign.visibility] ], [ '房间旁观', campaign.audienceAllowed ? '开放' : '关闭' ],
        [ '新手要求', campaign.beginnerFriendly ? '欢迎新手' : '建议有跑团经验' ], [ '报名方式', campaign.requireCharacter ? '提交人物卡后审核' : '报名后审核' ]]}
      instructions={campaign.requireCharacter ? `从「我的角色卡」选择一张${ruleName(campaign.ruleSystem)}人物卡，提交给主持审核。` : '提交报名后，由主持人审核并确认名额。'}
      edit={campaign.canManage && <button type="button" className="button subtle" onClick={() => setEditing(true)}>编辑跑团信息</button>} />
    {editing && campaign.canManage && <Modal title="编辑跑团信息" className="public-campaign-modal" onClose={() => setEditing(false)}>
      <RecruitmentForm initial={campaign} onDone={() => setEditing(false)} onSubmit={async fields => {
        onUpdate(await api<PublicCampaignDetail>(campaignPath(campaign.id), 'PATCH', fields))
      }} />
    </Modal>}
  </>
}

type ManagementDialog = 'invite' | 'close' | { userId: number; revision: number }

export function PublicCampaignManagement({ campaign, onUpdate, section = 'all' }: {
  campaign: PublicCampaignDetail
  onUpdate: (detail: PublicCampaignDetail) => void
  section?: 'all' | 'applications' | 'recruitment'
}) {
  const [dialog, setDialog] = useState<ManagementDialog | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const applications = campaign.applications ?? []
  const review = typeof dialog === 'object' && dialog !== null
    ? applications.find(application => application.userId === dialog.userId && application.revision === dialog.revision) : undefined
  const awaitingReview = applications.filter(application => application.status === 'PENDING').length

  function open(next: ManagementDialog) {
    setDialog(next)
    setNotice('')
    setError('')
  }

  async function saveRecruitment(fields: Partial<RecruitmentFields> & { recruiting?: boolean }, message: string) {
    onUpdate(await api<PublicCampaignDetail>(campaignPath(campaign.id), 'PATCH', fields))
    setNotice(message)
  }

  async function reopen() {
    setPending(true)
    setError('')
    try {
      await saveRecruitment({ recruiting: true }, '已重新开放招募。')
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setPending(false)
    }
  }

  if (!campaign.canManage) return null

  return <div className="public-campaign-stack">
    {notice && <p className="public-campaign-feedback" role="status">{notice}</p>}
    <ErrorText error={error} />
    {section !== 'recruitment' && <section className="public-campaign-surface">
      <div className="public-campaign-heading"><h3>报名审核</h3>{awaitingReview > 0 && <StatusTag waiting>{awaitingReview} 条待审核</StatusTag>}</div>
      {applications.length === 0 && <p className="muted">暂无报名。</p>}
      {applications.map(application => <div className="public-campaign-review-row" key={application.userId}>
        <div><strong>{application.userName}</strong>
          <StatusTag positive={application.status === 'APPROVED'} waiting={application.status === 'PENDING' || application.status === 'REVISION'}>
            {applicationStatusNames[application.status]}
          </StatusTag>
        </div>
        <button type="button" className="button subtle" onClick={() => open({ userId: application.userId, revision: application.revision })}>查看申请</button>
      </div>)}
    </section>}
    {section !== 'applications' && <section className="public-campaign-surface">
      <div className="public-campaign-heading"><h3>招募管理</h3><StatusTag>{recruitmentStatus(campaign)}</StatusTag></div>
      <div className="public-campaign-actions">
        <button type="button" className="button subtle" onClick={() => open('invite')}>邀请玩家</button>
        {campaign.recruiting ? <button type="button" className="button subtle" onClick={() => open('close')}>结束招募</button>
          : <button type="button" className="button subtle" disabled={pending} onClick={() => void reopen()}>重新开放招募</button>}
      </div>
    </section>}
    {dialog === 'invite' && <Modal title="邀请玩家" onClose={() => setDialog(null)}>
      <ActionForm submitLabel="发送邀请" onDone={() => setDialog(null)} onSubmit={async form => {
        onUpdate(await api<PublicCampaignDetail>(`${campaignPath(campaign.id)}/invitations`, 'POST', { name: formValue(form, 'name') }))
        setNotice('邀请已发出，受邀玩家可在「我报名的」查看。')
      }}>
        <p className="muted">受邀账号可以查看招募，并按照本团的报名方式提交申请。</p>
        <Field label="受邀玩家的昵称"><input name="name" maxLength={40} required /></Field>
      </ActionForm>
    </Modal>}
    {dialog === 'close' && <Modal title="结束招募" onClose={() => setDialog(null)}>
      <ActionForm submitLabel="结束招募" onDone={() => setDialog(null)} onSubmit={() => saveRecruitment({ recruiting: false }, '已结束招募。')}>
        <p>停止接收新报名。已提交的申请仍可处理，已入团的玩家仍可进入跑团房间。</p>
      </ActionForm>
    </Modal>}
    {review && <Modal title={`报名申请 · ${review.userName}`} className="public-campaign-modal" onClose={() => setDialog(null)}>
      <ReviewForm application={review} hasSeat={campaign.playerCount < campaign.capacity} onDone={() => setDialog(null)}
        onSubmit={async (decision, feedback) => {
          onUpdate(await api<PublicCampaignDetail>(`${campaignPath(campaign.id)}/applications/${review.userId}`, 'PUT', {
            decision, feedback, revision: review.revision,
          }))
          setNotice({ APPROVE: '已通过报名，玩家现在可以进房。', REJECT: '已拒绝报名。', REVISE: '已退回，请玩家修改人物卡后重新提交。' }[decision])
        }} />
    </Modal>}
    {typeof dialog === 'object' && dialog !== null && !review && <Modal title="报名申请已更新" onClose={() => setDialog(null)}>
      <p>请关闭窗口，再打开最新版本的申请。</p>
    </Modal>}
  </div>
}

function ReviewForm({ application, hasSeat, onDone, onSubmit }: {
  application: ReviewApplication
  hasSeat: boolean
  onDone: () => void
  onSubmit: (decision: Decision, feedback: string) => Promise<void>
}) {
  const [decision, setDecision] = useState<Decision | null>(null)
  return <div className="public-campaign-stack">
    <div className="public-campaign-tags"><StatusTag positive={application.status === 'APPROVED'} waiting={application.status === 'PENDING' || application.status === 'REVISION'}>
      {applicationStatusNames[application.status]}
    </StatusTag></div>
    <p className="public-campaign-prewrap">{application.note || '报名者未留言。'}</p>
    {application.feedback && <p className="public-campaign-prewrap">主持反馈：{application.feedback}</p>}
    {application.characterSnapshot && <details className="public-campaign-snapshot">
      <summary>人物卡 · {application.characterName || application.characterSnapshot.name}</summary>
      <Snapshot snapshot={application.characterSnapshot} />
    </details>}
    {application.status === 'PENDING' && <>
      {!hasSeat && <p className="muted">玩家名额已满。</p>}
      <div className="public-campaign-actions">
        <button type="button" className="button subtle" aria-pressed={decision === 'REJECT'} onClick={() => setDecision('REJECT')}>拒绝</button>
        {application.characterName && <button type="button" className="button subtle" aria-pressed={decision === 'REVISE'} onClick={() => setDecision('REVISE')}>退回修改</button>}
        {hasSeat && <button type="button" className="button primary" aria-pressed={decision === 'APPROVE'} onClick={() => setDecision('APPROVE')}>通过并加入</button>}
      </div>
      {decision && <ActionForm key={decision} onDone={onDone} submitLabel={{ APPROVE: '确认通过', REJECT: '确认拒绝', REVISE: '确认退回' }[decision]}
        onSubmit={async form => { await onSubmit(decision, formValue(form, 'feedback')) }}>
        {decision !== 'APPROVE' && <Field label={decision === 'REVISE' ? '人物卡修改说明' : '给报名者的说明（可选）'}>
          <textarea name="feedback" rows={3} required={decision === 'REVISE'} maxLength={300} />
        </Field>}
      </ActionForm>}
    </>}
  </div>
}

function Snapshot({ snapshot }: { snapshot: CharacterSnapshot }) {
  if (snapshot.system === 'COC7') return <CocCharacterReader card={snapshot} />
  return <div className="public-campaign-stack">
    <p className="muted">{playSystemNames[snapshot.system]} · 只读</p>
    {dndCharacterSheet.sections.map(section => {
      const saved = section.fields.filter(field => snapshot.data[field.key]?.trim())
      return saved.length > 0 && <section key={section.title}>
        <h3>{section.title}</h3>
        <dl className="public-campaign-information">{saved.map(field => {
          const value = snapshot.data[field.key]
          return <div key={field.key}><dt>{field.label}</dt><dd className="public-campaign-prewrap">{field.options?.find(option => option.value === value)?.label ?? value}</dd></div>
        })}</dl>
      </section>
    })}
  </div>
}
