import { useEffect, useRef, useState } from 'react'
import { api, ApiError, describeError } from './api'
import { cocLibraryKinds, cocRecordDefinitions, type CocLibraryEntry, type CocLibraryKind, type CocRecordField } from './cocCardRecords'
import { cocResourceName, cocStarterResources } from './cocResourceGroups'
import { CocLibraryGroups } from './CocLibraryGroups'
import { ActionForm, ErrorText, Field, formValue, Modal } from './ui'
import './CocLibraryPanel.css'

const path = '/coc-library'
const kinds = Object.keys(cocLibraryKinds) as CocLibraryKind[]

function fields(kind: CocLibraryKind): readonly CocRecordField[] {
  return cocRecordDefinitions[cocLibraryKinds[kind].record].fields
}

function useLibraryEntries() {
  const [entries, setEntries] = useState<CocLibraryEntry[] | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const request = new AbortController()
    api<CocLibraryEntry[]>(path, 'GET', undefined, request.signal).then(result => {
      if (!request.signal.aborted) setEntries(result)
    }).catch(cause => {
      if (!request.signal.aborted) setError(describeError(cause))
    })
    return () => request.abort()
  }, [revision])

  function refresh() {
    setEntries(null)
    setError('')
    setRevision(current => current + 1)
  }

  return { entries, error, refresh }
}

function EntryDetails({ entry }: { entry: CocLibraryEntry }) {
  const details = fields(entry.kind).filter(([key]) => key !== 'name' && entry.data[key])
  if (!details.length) return null
  return <dl className="coc-library-entry-fields">
    {details.map(([key, label, long]) => <div key={key} className={long ? 'coc-library-long-field' : undefined}>
      <dt>{label}</dt><dd>{entry.data[key]}</dd>
    </div>)}
  </dl>
}

type LibraryDialog = { action: 'add' } | { action: 'edit' | 'delete'; entry: CocLibraryEntry }

export default function CocLibraryPanel() {
  const { entries, error, refresh } = useLibraryEntries()
  const [kind, setKind] = useState<CocLibraryKind>('ITEM')
  const [dialog, setDialog] = useState<LibraryDialog | null>(null)
  const [notice, setNotice] = useState('')
  const [entryName, setEntryName] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const active = useRef<LibraryDialog | null>(null)
  const label = cocLibraryKinds[kind].name
  const visible = entries?.filter(entry => entry.kind === kind)
  const nameUsed = Boolean(entryName.trim()) && visible?.some(entry => entry.id !== (dialog?.action === 'edit' ? dialog.entry.id : undefined)
    && cocResourceName(entry.data.name) === cocResourceName(entryName))

  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])

  function open(next: LibraryDialog, trigger: HTMLButtonElement) {
    setNotice('')
    setEntryName(next.action === 'add' ? '' : next.entry.data.name)
    opener.current = trigger
    active.current = next
    setDialog(next)
  }

  function close(closing: LibraryDialog, returnToAdd = false) {
    if (active.current !== closing) return
    const trigger = returnToAdd ? addButton.current : opener.current
    active.current = null
    setDialog(null)
    requestAnimationFrame(() => (trigger?.isConnected ? trigger : addButton.current)?.focus({ preventScroll: true }))
  }

  return <section className="personal-card-library" aria-labelledby="coc-library-heading">
    <h2 id="coc-library-heading" tabIndex={-1} ref={heading}>CoC 个人资料库</h2>
    <p className="muted">把常用物品、武器和法术留在这里，可从自己的 CoC 人物卡中选用。卡片会保留加入时的内容。</p>
    <div className="coc-library-toolbar">
      <div className="personal-card-actions" role="group" aria-label="资料分类">
        {kinds.map(option => <button key={option} type="button" aria-pressed={kind === option}
          className={`button ${kind === option ? 'primary' : 'subtle'}`} onClick={() => { setKind(option); setNotice('') }}>
          {cocLibraryKinds[option].name}
        </button>)}
      </div>
      <div className="personal-card-actions">
        <button ref={addButton} type="button" className="button subtle" aria-haspopup="dialog"
          onClick={event => open({ action: 'add' }, event.currentTarget)}>新增{label}</button>
        <button type="button" className="text-button" onClick={refresh}>刷新资料库</button>
      </div>
    </div>
    {notice && <p role="status">{notice}</p>}
    <ErrorText error={error} />
    {!entries && !error && <p role="status" className="muted">正在读取个人资料库…</p>}
    {visible?.length === 0 && <p className="muted">还没有{label}资料。</p>}
    <div className="coc-library-entries">{visible?.map(entry => <details key={entry.id} className="personal-card-panel coc-library-entry">
      <summary>{entry.data.name}</summary>
      <EntryDetails entry={entry} />
      <div className="personal-card-actions">
        <button type="button" className="button subtle" aria-label={`编辑${label} ${entry.data.name}`} aria-haspopup="dialog"
          onClick={event => open({ action: 'edit', entry }, event.currentTarget)}>编辑</button>
        <button type="button" className="button subtle" aria-label={`删除${label} ${entry.data.name}`} aria-haspopup="dialog"
          onClick={event => open({ action: 'delete', entry }, event.currentTarget)}>删除</button>
      </div>
    </details>)}</div>

    <CocLibraryGroups entries={entries} onImported={refresh} />

    {dialog?.action === 'delete' && <Modal title={`删除${label}`} onClose={() => close(dialog)}>
      <ActionForm danger submitLabel="确认删除" onDone={() => close(dialog, true)} onSubmit={async () => {
        await api(`${path}/${dialog.entry.id}?revision=${dialog.entry.revision}`, 'DELETE')
        setNotice(`已删除「${dialog.entry.data.name}」。`)
        refresh()
      }}><p>删除「{dialog.entry.data.name}」？已加入人物卡的内容会保留。</p></ActionForm>
    </Modal>}

    {dialog && dialog.action !== 'delete' && <Modal title={`${dialog.action === 'add' ? '新增' : '编辑'}${label}`} onClose={() => close(dialog)}>
      <ActionForm submitLabel="保存资料" onDone={() => close(dialog, true)} onSubmit={async form => {
        const data = Object.fromEntries(fields(kind).flatMap(([key]) => {
          const value = formValue(form, key)
          return value ? [[key, value]] : []
        }))
        const entry = dialog.action === 'add'
          ? await api<CocLibraryEntry>(path, 'POST', { kind, data })
          : await api<CocLibraryEntry>(`${path}/${dialog.entry.id}`, 'PUT', { kind, data, revision: dialog.entry.revision })
        setNotice(`已保存「${entry.data.name}」。`)
        refresh()
      }}>
        {nameUsed && <p className="notice" role="status">资料库已有同类同名条目，保存会保留两条独立资料。</p>}
        <div className="coc-library-form">{fields(kind).map(([key, title, long]) => <Field key={key} label={key === 'name' ? `${label}名称` : title}>
          {long ? <textarea name={key} rows={3} maxLength={4000} defaultValue={dialog.action === 'edit' ? dialog.entry.data[key] : undefined} />
            : <input name={key} maxLength={1000} required={key === 'name'} defaultValue={dialog.action === 'edit' ? dialog.entry.data[key] : undefined}
                onChange={key === 'name' ? event => setEntryName(event.target.value) : undefined} />}
        </Field>)}</div>
      </ActionForm>
    </Modal>}
  </section>
}

export function CocLibraryPicker({ kind, onAdd, onClose }: {
  kind: CocLibraryKind
  onAdd: (entry: CocLibraryEntry) => void
  onClose: () => void
}) {
  const { entries, error, refresh } = useLibraryEntries()
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [source, setSource] = useState<'builtin' | 'personal'>(kind === 'SPELL' ? 'builtin' : 'personal')
  const [query, setQuery] = useState('')
  const checking = useRef<AbortController | null>(null)
  const label = cocLibraryKinds[kind].name
  const hasStarter = kind !== 'ITEM'
  const builtin = hasStarter && source === 'builtin'
  const matches = (builtin ? cocStarterResources : entries)?.filter(entry => entry.kind === kind)
  const visible = matches?.filter(entry => entry.data.name.normalize('NFKC').toLowerCase().includes(query.trim().normalize('NFKC').toLowerCase()))

  useEffect(() => () => checking.current?.abort(), [])

  function close() {
    checking.current?.abort()
    onClose()
  }

  async function add(entry: CocLibraryEntry) {
    if (checking.current) return
    if (builtin) {
      try { onAdd(entry); close() } catch (cause) { setMessage(describeError(cause)) }
      return
    }
    const request = new AbortController()
    checking.current = request
    setMessage('')
    setPending(true)
    try {
      const latest = await api<CocLibraryEntry>(`${path}/${entry.id}`, 'GET', undefined, request.signal)
      if (request.signal.aborted) return
      if (latest.revision !== entry.revision || latest.kind !== kind) {
        setMessage('资料已更新，请核对新内容后再加入。')
        refresh()
        return
      }
      onAdd(latest)
      close()
    } catch (cause) {
      if (request.signal.aborted) return
      if (cause instanceof ApiError && cause.status === 404) {
        setMessage('这条资料已不可用，请选择其他资料。')
        refresh()
      } else setMessage(describeError(cause))
    } finally {
      checking.current = null
      if (!request.signal.aborted) setPending(false)
    }
  }

  return <Modal title={kind === 'SPELL' ? '从法术库加入法术' : `从个人资料库加入${label}`} onClose={close}>
    <p className="muted">将选中的内容复制到当前卡片草稿，保存角色卡后生效。</p>
    {hasStarter && <>
      <div className="personal-card-actions" role="group" aria-label={`${label}来源`}>
        <button type="button" aria-pressed={builtin} onClick={() => { setSource('builtin'); setMessage('') }} disabled={pending}>内置示例</button>
        <button type="button" aria-pressed={!builtin} onClick={() => { setSource('personal'); setMessage('') }} disabled={pending}>个人资料库</button>
      </div>
      <Field label={`搜索${label}名称`}><input type="search" value={query} onChange={event => setQuery(event.target.value)} /></Field>
      {builtin && <p className="muted">营火原创示例，由守秘人决定是否采用。</p>}
    </>}
    <ErrorText error={message || (!builtin ? error : '')} />
    {!builtin && error && <button type="button" className="button subtle" onClick={refresh}>重新读取资料库</button>}
    {!builtin && !entries && !error && <p className="muted" role="status">正在读取{label}资料…</p>}
    {visible?.length === 0 && <p className="muted">{query.trim() ? `没有匹配的${label}。` : `还没有${label}资料，可在「我的角色卡」打开 CoC 个人资料库新增。`}</p>}
    <div className="coc-library-entries">{visible?.map(entry => <details key={entry.id} className="personal-card-panel coc-library-entry">
      <summary>{entry.data.name}</summary>
      <EntryDetails entry={entry} />
      <button type="button" className="button subtle personal-card-back" aria-label={`加入 ${entry.data.name}`}
        disabled={pending} onClick={() => void add(entry)}>加入卡片</button>
    </details>)}</div>
  </Modal>
}
