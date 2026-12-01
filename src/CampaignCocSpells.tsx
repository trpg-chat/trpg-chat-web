import { useEffect, useState } from 'react'
import { api, describeError } from './api'
import type { PersonalCard } from './PersonalCharacters'
import { cocBuiltInSpells } from './cocBuiltInSpells'
import { cocRecordDefinitions, cocRecordField, readCocRecords, type CocLibraryEntry } from './cocCardRecords'
import { ActionForm, ErrorText, Field, Modal } from './ui'
import './CocLibraryPanel.css'

type Spell = Record<string, string>
type Share = { id: number; senderName: string | null; spell: string; toAllPlayers: boolean }
type Inbox = { players: { id: number; name: string }[]; shares: Share[] }

function SpellDetails({ spell }: { spell: Spell }) {
  return <dl className="coc-library-entry-fields">
    {cocRecordDefinitions.spell.fields.filter(([key]) => key !== 'name' && spell[key]).map(([key, label]) =>
      <div key={key} className="coc-library-long-field"><dt>{label}</dt><dd>{spell[key]}</dd></div>)}
  </dl>
}

export function CampaignCocSpells({ channelId }: { channelId: number }) {
  const path = `/channels/${channelId}/campaign/coc-spells`
  const [open, setOpen] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [inbox, setInbox] = useState<Inbox>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, reload] = useState(0)

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    let pending = false
    async function read() {
      if (pending) return
      pending = true
      try {
        const result = await api<Inbox>(path, 'GET', undefined, controller.signal)
        if (!controller.signal.aborted) { setInbox(result); setError('') }
      } catch (cause) {
        if (!controller.signal.aborted) setError(describeError(cause))
      } finally { pending = false }
    }
    void read()
    const timer = window.setInterval(() => { if (!document.hidden) void read() }, 10000)
    return () => { controller.abort(); window.clearInterval(timer) }
  }, [open, path, revision])

  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>团内法术分享</summary>
    <div className="campaign-section">
      <div className="campaign-actions">
        <button type="button" className="button subtle" disabled={!inbox?.players.length || Boolean(error)}
          onClick={() => { setNotice(''); setSharing(true) }}>分享法术</button>
        <button type="button" className="button subtle" onClick={() => reload(value => value + 1)}>刷新</button>
      </div>
      <ErrorText error={error} />
      {notice && <p role="status">{notice}</p>}
      {!inbox && !error && <p className="muted" role="status">正在读取法术分享…</p>}
      {inbox && !inbox.players.length && <p className="muted">当前没有可接收法术的其他玩家。</p>}
      {inbox?.shares.length === 0 && <p className="muted">暂无可查看的法术分享。</p>}
      {inbox?.shares.map(share => {
        const spell: Spell = JSON.parse(share.spell)
        return <details className="personal-card-panel" key={share.id}>
          <summary>{spell.name} · {share.senderName ?? '已注销账号'} · {share.toAllPlayers ? '全体玩家' : '指定玩家'}</summary>
          <SpellDetails spell={spell} />
        </details>
      })}
    </div>
    {sharing && inbox && <ShareSpellDialog players={inbox.players} onClose={() => setSharing(false)} onSend={async (spell, recipientId) => {
      await api(path, 'POST', { spell, recipientId, toAllPlayers: recipientId === null })
      setNotice(recipientId === null ? '已分享给当前团的全体其他玩家。' : '已私发给所选玩家。')
      reload(value => value + 1)
    }} />}
  </details>
}

function ShareSpellDialog({ players, onClose, onSend }: {
  players: Inbox['players']; onClose: () => void; onSend: (spell: Spell, recipientId: number | null) => Promise<void>
}) {
  const [remote, setRemote] = useState<{ key: string; label: string; spell: Spell }[]>([])
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [recipient, setRecipient] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    void Promise.allSettled([
      api<PersonalCard[]>('/characters', 'GET', undefined, signal),
      api<CocLibraryEntry[]>('/coc-library', 'GET', undefined, signal),
    ]).then(([cards, library]) => {
      if (signal.aborted) return
      const fromCards = cards.status === 'fulfilled' ? cards.value.filter(card => card.system === 'COC7').flatMap(card =>
        (readCocRecords(card.data[cocRecordField('spell')]) ?? []).filter(item => item.name?.trim()).map(spell =>
          ({ key: `card-${card.id}-${spell.id}`, label: card.name, spell }))) : []
      const personal = library.status === 'fulfilled' ? library.value.filter(item => item.kind === 'SPELL').map(item =>
        ({ key: `library-${item.id}`, label: '个人资料库', spell: item.data })) : []
      setRemote([...fromCards, ...personal])
      if (cards.status === 'rejected' || library.status === 'rejected') setLoadError('部分个人法术未能载入，可关闭后重试。')
    })
    return () => controller.abort()
  }, [])

  const entries = [...remote, ...cocBuiltInSpells.map(item => ({ key: `builtin-${item.id}`, label: '内置示例', spell: item.data }))]
  const visible = entries.filter(item => item.spell.name.normalize('NFKC').toLowerCase().includes(query.trim().normalize('NFKC').toLowerCase()))
  const spell = visible.find(item => item.key === selected)?.spell
  const recipientValid = recipient === 'all' || players.some(player => String(player.id) === recipient)
  return <Modal title="分享法术" onClose={onClose}>
    <ActionForm submitLabel="发送法术" submitDisabled={!spell || !recipientValid} onDone={onClose} onSubmit={async () => {
      if (!spell || !recipientValid) return
      const snapshot = Object.fromEntries(cocRecordDefinitions.spell.fields.flatMap(([key]) => spell[key] ? [[key, spell[key]]] : []))
      await onSend(snapshot, recipient === 'all' ? null : Number(recipient))
    }}>
      <ErrorText error={loadError} />
      <Field label="搜索法术名称"><input type="search" value={query} onChange={event => setQuery(event.target.value)} /></Field>
      <Field label="法术"><select value={spell ? selected : ''} onChange={event => setSelected(event.target.value)}>
        <option value="">选择法术</option>
        {visible.map(item => <option key={item.key} value={item.key}>{item.spell.name} · {item.label}</option>)}
      </select></Field>
      {spell && <SpellDetails spell={spell} />}
      <Field label="发送给"><select value={recipientValid ? recipient : ''} onChange={event => setRecipient(event.target.value)}>
        <option value="">选择接收范围</option><option value="all">全体其他玩家</option>
        {players.map(player => <option key={player.id} value={player.id}>私发 · {player.name}</option>)}
      </select></Field>
    </ActionForm>
  </Modal>
}
