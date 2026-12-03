import { useEffect, useState } from 'react'
import { api, describeError } from './api'
import type { PersonalCard } from './PersonalCharacters'
import { cocLibraryKinds, cocRecordDefinitions, cocRecordField, readCocRecords, type CocLibraryEntry } from './cocCardRecords'
import {
  cocGroupsPath, cocResourceName, cocStarterBundle, cocStarterResources, resourceEntries, resourceRow,
  type ResourceBundle, type ResourceGroup, type ResourceRow,
} from './cocResourceGroups'
import { ActionForm, ErrorText, Field, Modal } from './ui'
import './CocLibraryPanel.css'

type Share = { id: number; senderName: string | null; spell: string; bundle?: string | null; saved?: boolean; toAllPlayers: boolean }
type Inbox = { players: { id: number; name: string }[]; shares: Share[] }
type ShareOption = { key: string; source: string; bundle: ResourceBundle }
const bundleTitle = (bundle: ResourceBundle) => bundle.name ?? bundle.entries[0]?.data.name ?? '资料'
const single = (entry: ResourceRow): ResourceBundle => ({ entries: [entry] })

function ResourceDetails({ entry }: { entry: ResourceRow }) {
  return <dl className="coc-library-entry-fields">
    {cocRecordDefinitions[cocLibraryKinds[entry.kind].record].fields.filter(([key]) => key !== 'name' && entry.data[key]).map(([key, label]) =>
      <div key={key} className="coc-library-long-field"><dt>{label}</dt><dd>{entry.data[key]}</dd></div>)}
  </dl>
}

function BundleDetails({ bundle }: { bundle: ResourceBundle }) {
  if (!bundle.name && bundle.entries[0]) return <ResourceDetails entry={bundle.entries[0]} />
  return <>
    {bundle.description && <p>{bundle.description}</p>}
    {bundle.entries.map((entry, index) => <details key={index} className="personal-card-panel">
      <summary>{cocLibraryKinds[entry.kind].name} · {entry.data.name}</summary>
      <ResourceDetails entry={entry} />
    </details>)}
  </>
}

export function CampaignCocSpells({ channelId }: { channelId: number }) {
  const path = `/channels/${channelId}/campaign/coc-spells`
  const [open, setOpen] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [inbox, setInbox] = useState<Inbox>()
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, reload] = useState(0)
  const [saving, setSaving] = useState<number>()

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    let pending = false
    async function read() {
      if (pending) return
      pending = true
      try {
        const result = await api<Inbox>(path, 'GET', undefined, controller.signal)
        if (!controller.signal.aborted) {
          setInbox(result)
          setError('')
        }
      } catch (cause) {
        if (!controller.signal.aborted) setError(describeError(cause))
      } finally { pending = false }
    }
    void read()
    const timer = window.setInterval(() => { if (!document.hidden) void read() }, 10000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [open, path, revision])

  async function save(share: Share) {
    setSaving(share.id)
    setSaveError('')
    setNotice('')
    try {
      await api(`${path}/${share.id}/save`, 'POST')
      setInbox(current => current && { ...current, shares: current.shares.map(item => item.id === share.id ? { ...item, saved: true } : item) })
      setNotice('已收藏到个人资料库。完全相同的内容会复用已有资料。')
      reload(value => value + 1)
    } catch (cause) { setSaveError(describeError(cause)) }
    finally { setSaving(undefined) }
  }

  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>团内法术与武器分享</summary>
    <div className="campaign-section">
      <div className="campaign-actions">
        <button type="button" className="button subtle" disabled={!inbox?.players.length || Boolean(error)}
          onClick={() => {
            setNotice('')
            setSharing(true)
          }}>分享资料</button>
        <button type="button" className="button subtle" onClick={() => reload(value => value + 1)}>刷新</button>
      </div>
      <ErrorText error={error || saveError} />
      {notice && <p role="status">{notice}</p>}
      {!inbox && !error && <p className="muted" role="status">正在读取资料分享…</p>}
      {inbox && !inbox.players.length && <p className="muted">当前没有可接收资料的其他玩家。</p>}
      {inbox?.shares.length === 0 && <p className="muted">暂无可查看的资料分享。</p>}
      {inbox?.shares.map(share => {
        const bundle: ResourceBundle = share.bundle ? JSON.parse(share.bundle) : single({ kind: 'SPELL', data: JSON.parse(share.spell) })
        const tag = bundle.name ? `扩展包 · ${bundle.entries.length} 条` : cocLibraryKinds[bundle.entries[0].kind].name
        return <details className="personal-card-panel" key={share.id}>
          <summary>{bundleTitle(bundle)} · {tag} · {share.senderName ?? '已注销账号'} · {share.toAllPlayers ? '全体玩家' : '指定玩家'}</summary>
          <BundleDetails bundle={bundle} />
          {share.saved !== undefined && <button type="button" className="button subtle" disabled={saving !== undefined || share.saved}
            onClick={() => void save(share)}>{share.saved ? '已收藏' : '收藏到个人资料库'}</button>}
        </details>
      })}
    </div>
    {sharing && inbox && <ShareResourceDialog players={inbox.players} onClose={() => setSharing(false)} onSend={async (bundle, recipientId) => {
      const entry = bundle.entries[0]
      const payload = !bundle.name && entry.kind === 'SPELL' ? { spell: entry.data } : { bundle }
      await api(path, 'POST', { ...payload, recipientId, toAllPlayers: recipientId === null })
      setNotice(recipientId === null ? '已分享给当前团的全体其他玩家。' : '已私发给所选玩家。')
      reload(value => value + 1)
    }} />}
  </details>
}

function ShareResourceDialog({ players, onClose, onSend }: {
  players: Inbox['players']; onClose: () => void; onSend: (bundle: ResourceBundle, recipientId: number | null) => Promise<void>
}) {
  const [remote, setRemote] = useState<ShareOption[]>([])
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [groupMode, setGroupMode] = useState(false)
  const [recipient, setRecipient] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    void Promise.allSettled([
      api<PersonalCard[]>('/characters', 'GET', undefined, signal),
      api<CocLibraryEntry[]>('/coc-library', 'GET', undefined, signal),
      api<ResourceGroup[]>(cocGroupsPath, 'GET', undefined, signal),
    ]).then(([cards, library, groups]) => {
      if (signal.aborted) return
      const personalEntries = library.status === 'fulfilled' ? library.value : []
      const personal = personalEntries.map(item => ({ key: `library-${item.id}`, source: '个人资料库', bundle: single(resourceRow(item)) }))
      const fromCards = cards.status === 'fulfilled' ? cards.value.filter(card => card.system === 'COC7').flatMap(card =>
        (['SPELL', 'WEAPON', 'ITEM'] as const).flatMap(kind => (readCocRecords(card.data[cocRecordField(cocLibraryKinds[kind].record)]) ?? [])
          .filter(item => item.name?.trim()).map(data => ({
            key: `card-${card.id}-${kind}-${data.id}`, source: card.name,
            bundle: single(resourceRow({ id: 0, revision: 0, kind, data: { ...data, name: data.name } })),
          })))) : []
      const personalGroups = groups.status === 'fulfilled' ? groups.value.flatMap(group => {
        const entries = resourceEntries(group, personalEntries).map(resourceRow)
        return entries.length ? [{ key: `group-${group.id}`, source: '个人扩展', bundle: { name: group.name, description: group.description, entries } }] : []
      }) : []
      setRemote([...fromCards, ...personal, ...personalGroups])
      if ([cards, library, groups].some(result => result.status === 'rejected')) setLoadError('部分个人资料未能载入，可关闭后重试。')
    })
    return () => controller.abort()
  }, [])

  const entries = [
    ...remote,
    ...cocStarterResources.map(item => ({ key: `builtin-${item.id}`, source: '内置示例', bundle: single(resourceRow(item)) })),
    { key: 'builtin-group', source: '内置示例', bundle: cocStarterBundle },
  ]
  const visible = entries.filter(item => Boolean(item.bundle.name) === groupMode &&
    [bundleTitle(item.bundle), ...item.bundle.entries.map(entry => entry.data.name)].some(name => cocResourceName(name).includes(cocResourceName(query))))
  const bundle = visible.find(item => item.key === selected)?.bundle
  const recipientValid = recipient === 'all' || players.some(player => String(player.id) === recipient)
  return <Modal title="分享 CoC 资料" onClose={onClose}>
    <ActionForm submitLabel="发送资料" submitDisabled={!bundle || !recipientValid} onDone={onClose} onSubmit={async () => {
      if (bundle && recipientValid) await onSend(bundle, recipient === 'all' ? null : Number(recipient))
    }}>
      <ErrorText error={loadError} />
      <div className="personal-card-actions" role="group" aria-label="分享方式">
        <button type="button" aria-pressed={!groupMode} onClick={() => {
          setGroupMode(false)
          setSelected('')
        }}>单条资料</button>
        <button type="button" aria-pressed={groupMode} onClick={() => {
          setGroupMode(true)
          setSelected('')
        }}>整个扩展包</button>
      </div>
      <Field label="搜索资料名称"><input type="search" value={query} onChange={event => setQuery(event.target.value)} /></Field>
      <Field label={groupMode ? '扩展包' : '物品、武器或法术'}><select value={bundle ? selected : ''} onChange={event => setSelected(event.target.value)}>
        <option value="">选择{groupMode ? '扩展包' : '资料'}</option>
        {visible.map(item => <option key={item.key} value={item.key}>
          {bundleTitle(item.bundle)} · {item.bundle.name ? `${item.bundle.entries.length} 条` : cocLibraryKinds[item.bundle.entries[0].kind].name} · {item.source}
        </option>)}
      </select></Field>
      {bundle && <BundleDetails bundle={bundle} />}
      <Field label="发送给"><select value={recipientValid ? recipient : ''} onChange={event => setRecipient(event.target.value)}>
        <option value="">选择接收范围</option><option value="all">全体其他玩家</option>
        {players.map(player => <option key={player.id} value={player.id}>私发 · {player.name}</option>)}
      </select></Field>
    </ActionForm>
  </Modal>
}
