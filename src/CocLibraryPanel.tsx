import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { api, ApiError, describeError } from './api'
import { cocLibraryKinds, type CocLibraryEntry, type CocLibraryKind } from './cocCardRecords'
import { cocPacksPath, cocResourceName, cocStarterBundle, cocStarterResources } from './cocResourceGroups'
import { CocExpansionPacks, useCocExpansionPacks } from './CocExpansionPacks'
import { CocLibraryEntryDetails, CocLibraryEntryFields, libraryEntryData } from './CocLibraryEntryFields'
import { CocOfficialPagination, CocOfficialResults, useOfficialCocCatalog } from './CocOfficialCatalog'
import { CocPackSelectionButtons, CocPickerEntrySummary, type CocPackSelection } from './CocPackUsage'
import { ActionForm, ErrorText, Field, LoadingStatus, Modal } from './ui'
import './CocLibraryPanel.css'

const path = '/coc-library'
const kinds = Object.keys(cocLibraryKinds) as CocLibraryKind[]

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
    <h2 id="coc-library-heading" tabIndex={-1} ref={heading}>CoC 扩展包</h2>
    <CocExpansionPacks entries={entries} onEntriesChanged={refresh} />
    <details className="personal-card-panel">
      <summary>管理个人条目</summary>
      <p className="muted">个人条目可以同时收录到多个扩展包。编辑条目会更新收录它的扩展包，已加入角色卡的内容保留。</p>
    <div className="coc-library-toolbar">
      <div className="personal-card-actions" role="group" aria-label="资料分类">
        {kinds.map(option => <button key={option} type="button" aria-pressed={kind === option}
          className={`button ${kind === option ? 'primary' : 'subtle'}`} onClick={() => {
            setKind(option)
            setNotice('')
          }}>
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
      <CocLibraryEntryDetails entry={entry} />
      <div className="personal-card-actions">
        <button type="button" className="button subtle" aria-label={`编辑${label} ${entry.data.name}`} aria-haspopup="dialog"
          onClick={event => open({ action: 'edit', entry }, event.currentTarget)}>编辑</button>
        <button type="button" className="button subtle" aria-label={`删除${label} ${entry.data.name}`} aria-haspopup="dialog"
          onClick={event => open({ action: 'delete', entry }, event.currentTarget)}>删除</button>
      </div>
    </details>)}</div>

    </details>

    {dialog?.action === 'delete' && <Modal title={`删除${label}`} onClose={() => close(dialog)}>
      <ActionForm danger submitLabel="确认删除" onDone={() => close(dialog, true)} onSubmit={async () => {
        await api(`${path}/${dialog.entry.id}?revision=${dialog.entry.revision}`, 'DELETE')
        setNotice(`已删除「${dialog.entry.data.name}」。`)
        refresh()
      }}><p>删除「{dialog.entry.data.name}」？已加入人物卡的内容会保留。</p></ActionForm>
    </Modal>}

    {dialog && dialog.action !== 'delete' && <Modal title={`${dialog.action === 'add' ? '新增' : '编辑'}${label}`} onClose={() => close(dialog)}>
      <ActionForm submitLabel="保存资料" onDone={() => close(dialog, true)} onSubmit={async form => {
        const data = libraryEntryData(form, kind)
        const entry = dialog.action === 'add'
          ? await api<CocLibraryEntry>(path, 'POST', { kind, data })
          : await api<CocLibraryEntry>(`${path}/${dialog.entry.id}`, 'PUT', { kind, data, revision: dialog.entry.revision })
        setNotice(`已保存「${entry.data.name}」。`)
        refresh()
      }}>
        {nameUsed && <p className="notice" role="status">资料库已有同类同名条目，保存会保留两条独立资料。</p>}
        <CocLibraryEntryFields kind={kind} entry={dialog.action === 'edit' ? dialog.entry : undefined} onNameChange={setEntryName} />
      </ActionForm>
    </Modal>}
  </section>
}

export function CocLibraryPicker({ kind, onAdd, onClose }: {
  kind: CocLibraryKind
  onAdd: (entry: CocLibraryEntry, selection?: CocPackSelection) => void
  onClose: () => void
}) {
  const { entries, error, refresh } = useLibraryEntries()
  const { packs, error: packsError, refresh: refreshPacks } = useCocExpansionPacks()
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [source, setSource] = useState('')
  const [query, setQuery] = useState('')
  const checking = useRef<AbortController | null>(null)
  const results = useRef<HTMLDivElement>(null)
  const label = cocLibraryKinds[kind].name
  const ownedIds = new Set(packs?.filter(pack => pack.own).flatMap(pack => pack.entries.map(entry => entry.id)))
  const sources = [
    ...(packs ?? []).filter(pack => !pack.official).map(pack => ({ key: String(pack.id), name: `${pack.name} · ${pack.own ? '我的扩展包' : pack.owner}`, entries: pack.entries,
      pack: { id: pack.id, name: pack.name },
      path: `${cocPacksPath}/${pack.id}/entries` })),
    { key: 'personal', name: '个人条目', entries: (entries ?? []).filter(entry => !ownedIds.has(entry.id)), path, pack: undefined },
    { key: 'builtin', name: cocStarterBundle.name ?? '内置示例', entries: cocStarterResources, path: '', pack: undefined },
  ].map(group => ({ ...group, entries: group.entries.filter(entry => entry.kind === kind) }))
    .filter(group => group.entries.length || group.key === source)
  const officialPacks = packs?.filter(pack => pack.official && pack.kinds.includes(kind)) ?? []
  const official = officialPacks.find(pack => String(pack.id) === source)
  const selectedSource = official || sources.some(group => group.key === source) ? source : ''
  const searchOfficial = officialPacks.length > 0 && (!selectedSource || Boolean(official))
  const catalog = useOfficialCocCatalog(searchOfficial, official?.id, kind, query)
  const needle = cocResourceName(query)
  const visible = sources.filter(group => !selectedSource || group.key === selectedSource).flatMap(group =>
    group.entries.filter(entry => cocResourceName(entry.data.name).includes(needle)).map(entry => ({ entry, group })))

  useEffect(() => () => checking.current?.abort(), [])
  useEffect(() => { results.current?.scrollTo(0, 0) }, [selectedSource, query, catalog.page])

  function close() {
    checking.current?.abort()
    onClose()
  }

  async function add(entry: CocLibraryEntry, entryPath: string, selection?: CocPackSelection) {
    if (checking.current) return
    if (!entryPath) {
      try {
        onAdd(entry)
        close()
      } catch (cause) { setMessage(describeError(cause)) }
      return
    }
    const request = new AbortController()
    checking.current = request
    setMessage('')
    setPending(true)
    try {
      const latest = await api<CocLibraryEntry>(`${entryPath}/${entry.id}`, 'GET', undefined, request.signal)
      if (request.signal.aborted) return
      if (latest.revision !== entry.revision || latest.kind !== kind) {
        setMessage('资料已更新，请核对新内容后再加入。')
        refresh()
        refreshPacks()
        return
      }
      onAdd(latest, selection)
      close()
    } catch (cause) {
      if (request.signal.aborted) return
      if (cause instanceof ApiError && cause.status === 404) {
        setMessage('这条资料已不可用，请选择其他资料。')
        refresh()
        refreshPacks()
      } else setMessage(describeError(cause))
    } finally {
      checking.current = null
      if (!request.signal.aborted) setPending(false)
    }
  }

  return <Modal title={`从扩展包选用${label}`} onClose={close} className="coc-library-picker">
    <div className="coc-picker-filters">
      <Field label={`搜索${label}名称`}><span className="coc-picker-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" maxLength={100} value={query} placeholder={`输入${label}名称`}
          onChange={event => {
            setQuery(event.target.value)
            setMessage('')
          }} />
      </span></Field>
      <Field label="扩展包"><select value={selectedSource} disabled={pending}
        onChange={event => {
          setSource(event.target.value)
          setMessage('')
        }}>
        <option value="">所有扩展包和个人条目</option>
        {officialPacks.map(pack => <option key={pack.id} value={pack.id}>{pack.name} · 服务器内置</option>)}
        {sources.map(group => <option key={group.key} value={group.key}>{group.name}</option>)}
      </select></Field>
      <p className="coc-picker-hint">借鉴后可修改副本，直接使用则保留原版信息。</p>
      <ErrorText error={message || packsError || error} />
      {(packsError || error) && <button type="button" className="button subtle" onClick={() => {
        refresh()
        refreshPacks()
      }}>重新读取资料</button>}
    </div>
    <div className="coc-picker-results" ref={results}>
      {(!packs && !packsError || !entries && !error) && <LoadingStatus>正在读取{label}资料…</LoadingStatus>}
      {packs && entries && visible.length === 0 && (!searchOfficial || catalog.rows?.length === 0) &&
        <p className="coc-picker-empty muted" role="status">没有匹配的{label}。</p>}
      <div className="coc-picker-list">
        {visible.map(({ entry, group }) => <details key={`${group.key}:${entry.id}`} className="coc-picker-entry">
          <CocPickerEntrySummary name={entry.data.name} pack={group.name} />
          <div className="coc-picker-entry-body">
            <CocLibraryEntryDetails entry={entry} />
            {group.pack ? <CocPackSelectionButtons pending={pending} add={usage => {
              if (group.pack) void add(entry, group.path, { pack: group.pack, usage })
            }} /> : <div className="coc-picker-entry-actions">
              <button type="button" className="button primary" aria-label={`加入 ${entry.data.name}（${group.name}）`}
                disabled={pending} onClick={() => void add(entry, group.path)}>加入卡片</button>
            </div>}
          </div>
        </details>)}
        {searchOfficial && <CocOfficialResults catalog={catalog} pending={pending}
          packLabel={id => officialPacks.find(pack => pack.id === id)?.name}
          onAdd={(entry, entryPath, packId, usage) => {
            const pack = officialPacks.find(item => item.id === packId)
            if (pack) void add(entry, entryPath, { pack, usage })
          }} />}
      </div>
    </div>
    {searchOfficial && (catalog.totalPages ?? 0) > 0 && <div className="coc-picker-footer">
      <CocOfficialPagination catalog={catalog} />
    </div>}
  </Modal>
}
