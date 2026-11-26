import { ClipboardList, Compass, MessageCircle, MessagesSquare, Wrench } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { api } from './api'
import type { CampaignInfo } from './Campaign'
import { playSystemNames } from './characterPlayState'
import { PublicCampaignManagement, type PublicCampaignDetail } from './PublicCampaigns'
import { ActionForm, ErrorText, Modal } from './ui'
import './PublicCampaignRoom.css'

const roomTabs = {
  OVERVIEW: { label: '总览', icon: Compass },
  CHAT: { label: '主聊天', icon: MessageCircle },
  SIDE: { label: '筹备侧聊', icon: MessagesSquare },
  TOOLS: { label: '跑团工具', icon: Wrench },
  MANAGE: { label: '团务', icon: ClipboardList },
}
const formats = { ONE_SHOT: '单次团', SHORT: '短团', LONG: '长团' }
const roles = { HOST: '主持人', ADMIN: '管理员', PLAYER: '玩家', AUDIENCE: '观众' }

export type PublicCampaignRoomTab = keyof typeof roomTabs

interface PublicCampaignRoomProps {
  campaign: PublicCampaignDetail
  info: CampaignInfo
  tab: PublicCampaignRoomTab
  onSelect: (tab: PublicCampaignRoomTab) => void
  onUpdate: (detail: PublicCampaignDetail) => void
  onCampaignChanged: () => void
  chat: ReactNode
  side: ReactNode
  tools: ReactNode
  sessions: ReactNode
}

export function PublicCampaignRoom({ campaign, info, tab, onSelect, onUpdate, onCampaignChanged,
  chat, side, tools, sessions }: PublicCampaignRoomProps) {
  const prefix = useId()
  const tabsRef = useRef<HTMLDivElement>(null)
  const sessionsRef = useRef<HTMLElement>(null)
  const [confirmStarted, setConfirmStarted] = useState<boolean | null>(null)
  const [notice, setNotice] = useState('')
  const [visited, setVisited] = useState<ReadonlySet<PublicCampaignRoomTab>>(() => new Set())
  const state = info?.campaign
  const started = state?.started ?? campaign.started
  const tabs: PublicCampaignRoomTab[] = campaign.canManage
    ? ['OVERVIEW', 'CHAT', 'SIDE', 'TOOLS', 'MANAGE']
    : ['OVERVIEW', 'CHAT', 'SIDE', 'TOOLS']
  const active = tabs.includes(tab) ? tab : 'OVERVIEW'
  useEffect(() => {
    setVisited(current => current.has(active) ? current : new Set([...current, active]))
  }, [active])
  const latest = state?.announcements[0]
  const roster = campaign.roster ?? []
  const mode = campaign.visibility === 'PRIVATE' ? '私密团' : '公开团'
  const roomRole = state?.myRole ?? (campaign.canManage ? 'HOST' : campaign.applicationStatus === 'APPROVED' ? 'PLAYER' : 'AUDIENCE')

  function selectAndFocus(next: PublicCampaignRoomTab) {
    onSelect(next)
    tabsRef.current?.querySelector<HTMLButtonElement>(`[data-room-tab="${next}"]`)?.focus()
  }

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>) {
    const index = tabs.indexOf(active)
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1
    if (next < 0) return
    event.preventDefault()
    selectAndFocus(tabs[next])
  }

  function openSessions() {
    onSelect('TOOLS')
    requestAnimationFrame(() => {
      const destination = sessionsRef.current ?? tabsRef.current?.querySelector<HTMLButtonElement>('[data-room-tab="TOOLS"]')
      destination?.focus()
    })
  }

  async function changeStarted() {
    if (confirmStarted === null || campaign.channelId === undefined) return
    await api(`/channels/${campaign.channelId}/campaign`, 'PATCH', { started: confirmStarted })
    onCampaignChanged()
    setNotice(confirmStarted ? '已开团，主持和玩家可以在主聊天发言。' : '跑团已暂停，筹备侧聊仍可使用。')
  }

  return <div className="public-campaign-room" data-room-view={active}>
    <header className="public-room-hero">
      <div className="public-room-identity">
        <div className="public-room-labels">
          <span className="public-room-label phase">{started ? '已开团' : '筹备中'}</span>
          <span className="public-room-label">{mode}</span>
        </div>
        <h1>{campaign.title}</h1>
        <div className="public-room-metadata">
          <span>{campaign.ruleSystem ? playSystemNames[campaign.ruleSystem] : '其他规则'}</span>
          <span>主持 {campaign.hostName}</span>
          <span>玩家 <strong>{campaign.playerCount} / {campaign.capacity}</strong></span>
        </div>
      </div>
      <div className="public-room-header-actions">
        <div className="public-room-actions">
          {campaign.canManage ? <>
            <button type="button" className="button subtle" onClick={() => selectAndFocus('MANAGE')}>招募设置</button>
            {started ? <button type="button" className="button primary" onClick={openSessions}>查看场次</button>
              : <button type="button" className="button primary" onClick={() => setConfirmStarted(true)}>开始跑团</button>}
          </> : <button type="button" className="button primary" onClick={() => selectAndFocus(started ? 'CHAT' : 'SIDE')}>
            {started ? '打开主聊天' : '打开筹备侧聊'}
          </button>}
        </div>
        <p className="muted">当前身份为{roles[roomRole]}</p>
      </div>
    </header>
    {notice && <p className="public-room-status" role="status">{notice}</p>}
    <div ref={tabsRef} className="public-room-tabs" role="tablist" aria-label="跑团分区">
      {tabs.map(id => {
        const { label, icon: Icon } = roomTabs[id]
        return <button key={id} type="button" className="button" role="tab" data-room-tab={id} id={`${prefix}-tab-${id}`}
          aria-controls={`${prefix}-panel-${id}`} aria-selected={id === active} tabIndex={id === active ? 0 : -1}
          onClick={() => onSelect(id)} onKeyDown={navigateTabs}><Icon size={16} aria-hidden="true" />{label}</button>
      })}
    </div>
    <div className="public-room-body">
      <section className="public-room-stack" role="tabpanel" id={`${prefix}-panel-OVERVIEW`}
        aria-labelledby={`${prefix}-tab-OVERVIEW`} tabIndex={0} hidden={active !== 'OVERVIEW'}>
        <section className="public-room-card public-room-announcement">
          <h2>最新公告</h2>
          {info?.error ? <ErrorText error={info.error} /> : !state ? <p className="muted" role="status">正在读取团内公告…</p> : latest ? <>
            <div className="public-room-metadata"><time dateTime={latest.createdAt}>{new Date(latest.createdAt).toLocaleString('zh-CN')}</time><span>{latest.authorName}</span></div>
            <p className="public-room-copy">{latest.body}</p>
          </> : <p className="muted">暂无跑团公告。</p>}
        </section>
        <section className="public-room-card">
          <h2>开团与场次</h2>
          <p>{started ? '主聊天已开放。场次和角色状态可在跑团工具中查看。' : '筹备期间可以在侧聊讨论排期和人物卡。'}</p>
          <div className="public-room-actions">
            {!started && campaign.canManage
              ? <button className="button primary" type="button" onClick={() => setConfirmStarted(true)}>开始跑团</button>
              : <button className="button subtle" type="button" onClick={() => selectAndFocus(started ? 'CHAT' : 'SIDE')}>{started ? '打开主聊天' : '打开筹备侧聊'}</button>}
            {started && roomRole !== 'AUDIENCE' && sessions && <button className="button subtle" type="button" onClick={openSessions}>场次与角色状态</button>}
          </div>
        </section>
        {campaign.description && <section className="public-room-card">
          <h2>模组简介</h2><p className="public-room-copy">{campaign.description}</p>
        </section>}
      </section>
      <section className="public-room-chat" role="tabpanel" id={`${prefix}-panel-CHAT`}
        aria-labelledby={`${prefix}-tab-CHAT`} hidden={active !== 'CHAT'}>{chat}</section>
      <section className="public-room-side" role="tabpanel" id={`${prefix}-panel-SIDE`}
        aria-labelledby={`${prefix}-tab-SIDE`} hidden={active !== 'SIDE'}>{(active === 'SIDE' || visited.has('SIDE')) && side}</section>
      <section className="public-room-stack" role="tabpanel" id={`${prefix}-panel-TOOLS`}
        aria-labelledby={`${prefix}-tab-TOOLS`} hidden={active !== 'TOOLS'}>
        {(active === 'TOOLS' || visited.has('TOOLS')) && <>
          {tools && <section className="public-room-card public-room-tools">{tools}</section>}
          {roomRole !== 'AUDIENCE' && sessions && <section ref={sessionsRef} className="public-room-card public-room-sessions" tabIndex={-1} aria-label="场次管理">{sessions}</section>}
        </>}
      </section>
      {campaign.canManage && <section className="public-room-stack" role="tabpanel" id={`${prefix}-panel-MANAGE`}
        aria-labelledby={`${prefix}-tab-MANAGE`} hidden={active !== 'MANAGE'}>
        <PublicCampaignManagement campaign={campaign} onUpdate={onUpdate} />
        {started && <section className="public-room-card">
          <h2>跑团状态</h2>
          <p>暂停后主聊天切换为只读，场次记录会保留。</p>
          <div className="public-room-actions"><button type="button" className="button subtle" onClick={() => setConfirmStarted(false)}>暂停跑团</button></div>
        </section>}
      </section>}
      <aside className="public-room-context public-room-stack" aria-label="跑团摘要">
        <section className="public-room-card">
          <h2>跑团信息</h2>
          <dl>
            <div><dt>开团时间</dt><dd>{campaign.schedule}</dd></div>
            <div><dt>游戏形式</dt><dd>{formats[campaign.format]}{campaign.beginnerFriendly && ' · 欢迎新手'}</dd></div>
            <div><dt>报名方式</dt><dd>{campaign.requireCharacter ? '提交人物卡后审核' : '报名后审核'}</dd></div>
            <div><dt>招募状态</dt><dd>{!campaign.recruiting ? '已截止' : campaign.playerCount >= campaign.capacity ? '已满员' : '招募中'}</dd></div>
            <div><dt>房间旁观</dt><dd>{campaign.audienceAllowed ? '开放' : '关闭'}</dd></div>
          </dl>
        </section>
        {roster.length > 0 && <section className="public-room-card">
          <h2>团员</h2>
          <ul className="public-room-roster">{roster.map(member => <li key={member.id}><span>{member.name}</span><small>{roles[member.role]}</small></li>)}</ul>
        </section>}
      </aside>
    </div>
    {confirmStarted !== null && <Modal title={confirmStarted ? '开始跑团' : '暂停跑团'} onClose={() => setConfirmStarted(null)}>
      <ActionForm submitLabel={confirmStarted ? '开始跑团' : '暂停跑团'} onSubmit={changeStarted} onDone={() => setConfirmStarted(null)}>
        <p>{confirmStarted ? '开始后，主持和玩家可以在主聊天发言并掷骰。你可以随后在跑团工具中创建实际场次。' : '暂停后，团员仍可使用筹备侧聊和查看已保存的场次记录。'}</p>
      </ActionForm>
    </Modal>}
  </div>
}
