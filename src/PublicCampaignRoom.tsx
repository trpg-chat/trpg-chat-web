import { useRef, useState } from 'react'
import { api, type User } from './api'
import type { CampaignInfo } from './Campaign'
import { CampaignCharacterGovernance } from './CampaignCharacterGovernance'
import { CampaignCocSpells } from './CampaignCocSpells'
import { CampaignPlaySessions } from './CampaignPlaySessions'
import { ApplicationForm, applicationStatusNames, PublicCampaignInformation, PublicCampaignManagement, type PublicCampaignDetail } from './PublicCampaigns'
import { ActionForm, ErrorText, Modal } from './ui'

export function PublicCampaignRoomPanel({ panel, room, campaign, user, revision, onUpdate, refreshCampaign, refreshServer, onEditCard, onOpenCharacters }: {
  panel: 'INFO' | 'CAMPAIGN' | 'APPLICATIONS'
  room: PublicCampaignDetail
  campaign: CampaignInfo
  user: User
  revision: number
  onUpdate: (detail: PublicCampaignDetail) => void
  refreshCampaign: () => void
  refreshServer: () => void
  onEditCard?: (id: number, trigger: HTMLButtonElement) => void
  onOpenCharacters?: (trigger: HTMLButtonElement) => void
}) {
  const [dialog, setDialog] = useState<'start' | 'pause' | 'apply' | 'withdraw' | null>(null)
  const [notice, setNotice] = useState('')
  const applyButton = useRef<HTMLButtonElement>(null)
  const state = campaign?.campaign
  const started = state?.started ?? room.started
  const channelId = room.channelId
  if (panel === 'INFO') return <PublicCampaignInformation campaign={room} onUpdate={onUpdate} />
  if (panel === 'APPLICATIONS') {
    if (room.canManage) return <PublicCampaignManagement campaign={room} onUpdate={onUpdate} section="applications" />
    const status = room.applicationStatus
    const canApply = status === 'REVISION' || (!status && room.recruiting && room.playerCount < room.capacity)
    return <section className="campaign-section"><h3>我的入团申请</h3>
      <p>{status ? applicationStatusNames[status] : '尚未提交报名。'}</p>
      {room.application?.characterName && <p>人物卡　{room.application.characterName}</p>}
      {room.application?.feedback && <p>主持反馈　{room.application.feedback}</p>}
      <div className="campaign-actions">{canApply && <button type="button" className="button primary" ref={applyButton} onClick={() => setDialog('apply')}>{status === 'REVISION' ? '修改并重新提交' : '申请加入'}</button>}
        {(status === 'PENDING' || status === 'REVISION') && <button type="button" className="button subtle" onClick={() => setDialog('withdraw')}>撤回报名</button>}</div>
      {dialog === 'apply' && <Modal title="申请加入" onClose={() => setDialog(null)}><ApplicationForm campaign={room} onUpdate={onUpdate} onDone={() => setDialog(null)}
        onOpenCharacters={onOpenCharacters ? () => {
          const trigger = applyButton.current
          if (trigger) onOpenCharacters(trigger)
        } : undefined} /></Modal>}
      {dialog === 'withdraw' && <Modal title="撤回报名" onClose={() => setDialog(null)}><ActionForm submitLabel="确认撤回" onDone={() => setDialog(null)} onSubmit={async () => {
        onUpdate(await api<PublicCampaignDetail>(`/public-campaigns/${room.id}/applications`, 'DELETE'))
      }}><p>撤回「{room.title}」的报名？</p></ActionForm></Modal>}
    </section>
  }
  return <div className="campaign-section">
    <h3>{started ? '跑团进行中' : '跑团筹备中'}</h3>
    {room.canManage && channelId != null && <div className="campaign-actions"><button type="button" className={`button ${started ? 'subtle' : 'primary'}`} onClick={() => setDialog(started ? 'pause' : 'start')}>{started ? '暂停跑团' : '开始跑团'}</button></div>}
    {notice && <p role="status">{notice}</p>}
    {campaign?.error && <ErrorText error={campaign.error} />}
    {room.canManage && <PublicCampaignManagement campaign={room} onUpdate={onUpdate} section="recruitment" />}
    {channelId != null && state && state.myRole !== 'AUDIENCE' && <>
      {state.characterBindingsEnabled && <CampaignCharacterGovernance channelId={channelId} userId={user.id} revision={revision} ruleSystem={state.ruleSystem} hostId={state.host?.id ?? null} onChanged={refreshCampaign} />}
      {state.ruleSystem === 'COC7' && <CampaignCocSpells channelId={channelId} />}
      {state.playSessionsEnabled && <CampaignPlaySessions channelId={channelId} userId={user.id} started={started} ruleSystem={state.ruleSystem}
        canManage={state.canManage} isHost={state.myRole === 'HOST'} revision={revision} onEditCard={onEditCard} />}
    </>}
    {channelId != null && (dialog === 'start' || dialog === 'pause') && <Modal title={dialog === 'start' ? '开始跑团' : '暂停跑团'} onClose={() => setDialog(null)}>
      <ActionForm submitLabel={dialog === 'start' ? '开始跑团' : '暂停跑团'} onDone={() => setDialog(null)} onSubmit={async () => {
        await api(`/channels/${channelId}/campaign`, 'PATCH', { started: dialog === 'start' })
        setNotice(dialog === 'start' ? '跑团已开始。' : '跑团已暂停。')
        refreshCampaign()
        refreshServer()
      }}><p>{dialog === 'start' ? '开始后，主持和玩家可以在主聊天发言。' : '暂停后，团员仍可查看已保存的场次记录。'}</p></ActionForm>
    </Modal>}
  </div>
}
