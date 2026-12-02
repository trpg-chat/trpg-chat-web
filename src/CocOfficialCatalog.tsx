import { useEffect, useState } from 'react'
import { api, describeError } from './api'
import { cocLibraryKinds, type CocLibraryEntry, type CocLibraryKind } from './cocCardRecords'
import { cocPacksPath, type ExpansionPack } from './cocResourceGroups'
import { CocLibraryEntryDetails } from './CocLibraryEntryFields'
import { CocPackSelectionButtons, CocPickerEntrySummary, type CocPackUsage } from './CocPackUsage'
import { ErrorText, Field } from './ui'

type CatalogEntry = { id: number; packId: number; name: string; alias: string | null; kind: CocLibraryKind }
type CatalogPage = { entries: CatalogEntry[]; more: boolean; page?: number; totalPages?: number }
export const officialEntryPath = (packId: number) => `${cocPacksPath}/${packId}/entries`

export function useOfficialCocCatalog(enabled: boolean, pack: number | undefined, kind: CocLibraryKind | undefined, query: string) {
  const [state, setState] = useState<{ filter: string; page: number }>({ filter: '', page: 0 })
  const [result, setResult] = useState<{ filter: string; page: number; data?: CatalogPage; error?: string }>()
  const params = new URLSearchParams({ q: query })
  if (pack) params.set('pack', String(pack))
  if (kind) params.set('kind', kind)
  const filter = params.toString()
  if (state.filter !== filter) setState({ filter, page: 0 })
  const page = state.filter === filter ? state.page : 0
  useEffect(() => {
    if (!enabled) return
    const request = new AbortController()
    api<CatalogPage>(`${cocPacksPath}/official-entries?${filter}&page=${page}`, 'GET', undefined, request.signal).then(data => {
      if (!request.signal.aborted) setResult({ filter, page, data })
    }).catch(cause => {
      if (!request.signal.aborted) setResult({ filter, page, error: describeError(cause) })
    })
    return () => request.abort()
  }, [enabled, filter, page])
  const matching = enabled && result?.filter === filter ? result : undefined
  const visible = matching?.page === page ? matching : undefined
  return { rows: visible?.data?.entries, more: visible?.data?.more, page: visible?.data?.page ?? page,
    totalPages: matching?.data?.totalPages, error: visible?.error ?? '',
    loading: enabled && !visible, setPage: (next: number) => setState({ filter, page: next }) }
}

export function CocOfficialResults({ catalog, packLabel, pending, onAdd }: {
  catalog: ReturnType<typeof useOfficialCocCatalog>
  packLabel?: (id: number) => string | undefined
  pending?: boolean
  onAdd?: (entry: CocLibraryEntry, path: string, packId: number, usage: CocPackUsage) => void
}) {
  return <>
    <ErrorText error={catalog.error} />
    {catalog.loading && <p role="status" className="muted">正在查找官方资料…</p>}
    {catalog.rows?.map(row => <OfficialEntry key={`${row.packId}:${row.id}`} row={row} packLabel={packLabel?.(row.packId)}
      pending={pending} onAdd={onAdd} />)}
    {!onAdd && <CocOfficialPagination catalog={catalog} />}
  </>
}

export function CocOfficialPagination({ catalog }: {
  catalog: ReturnType<typeof useOfficialCocCatalog>
}) {
  return <>
    {(catalog.totalPages === 0 || catalog.totalPages === 1) &&
      <p className="muted" role="status">{catalog.totalPages === 0 ? '共 0 页' : '第 1 页 / 共 1 页'}</p>}
    {((catalog.totalPages ?? 0) > 1 || catalog.page > 0 || catalog.more) && <div className="personal-card-actions" role="group" aria-label="官方目录分页">
      <button type="button" className="button subtle" disabled={catalog.page === 0 || catalog.loading}
        onClick={() => catalog.setPage(catalog.page - 1)}>上一页</button>
      <span role="status">第 {catalog.page + 1} 页{catalog.totalPages !== undefined && ` / 共 ${catalog.totalPages} 页`}</span>
      <button type="button" className="button subtle" disabled={!catalog.more || catalog.loading}
        onClick={() => catalog.setPage(catalog.page + 1)}>下一页</button>
      {catalog.totalPages !== undefined && catalog.totalPages > 1 && <form className="coc-catalog-jump" onSubmit={event => {
        event.preventDefault()
        event.stopPropagation()
        const target = Number(new FormData(event.currentTarget).get('page'))
        if (Number.isInteger(target) && target >= 1 && target <= (catalog.totalPages ?? 0)) catalog.setPage(target - 1)
      }}>
        <label>跳至第 <input key={catalog.page} name="page" type="number" inputMode="numeric" min={1} max={catalog.totalPages}
          step={1} defaultValue={catalog.page + 1} required disabled={catalog.loading} aria-label="跳转页码" /> 页</label>
        <button type="submit" className="button subtle" disabled={catalog.loading}>跳转</button>
      </form>}
    </div>}
  </>
}

function OfficialEntry({ row, packLabel, pending, onAdd }: {
  row: CatalogEntry; packLabel?: string; pending?: boolean
  onAdd?: (entry: CocLibraryEntry, path: string, packId: number, usage: CocPackUsage) => void
}) {
  const [open, setOpen] = useState(false)
  const [entry, setEntry] = useState<CocLibraryEntry>()
  const [error, setError] = useState('')
  const path = officialEntryPath(row.packId)
  useEffect(() => {
    if (!open || entry) return
    const request = new AbortController()
    setError('')
    api<CocLibraryEntry>(`${path}/${row.id}`, 'GET', undefined, request.signal).then(data => {
      if (!request.signal.aborted) setEntry(data)
    }).catch(cause => { if (!request.signal.aborted) setError(describeError(cause)) })
    return () => request.abort()
  }, [open, entry, path, row.id])
  const source = packLabel ?? cocLibraryKinds[row.kind].name
  const body = <>
    {row.alias && <p className="muted">{row.alias}</p>}
    <ErrorText error={error} />
    {!entry && !error && <p role="status" className="muted">正在读取条目…</p>}
    {entry && <>
      <CocLibraryEntryDetails entry={entry} />
      {entry.data.mechanics && <div className="coc-official-mechanics">
        <strong>详细机制</strong>
        <p>{entry.data.mechanics}</p>
      </div>}
      {onAdd && <CocPackSelectionButtons pending={pending} add={usage => onAdd(entry, path, row.packId, usage)} />}
    </>}
  </>
  return <details className={onAdd ? 'coc-picker-entry' : 'personal-card-panel coc-library-entry'}
    onToggle={event => setOpen(event.currentTarget.open)}>
    {onAdd ? <CocPickerEntrySummary name={row.name} pack={source} /> :
      <summary>{row.name} <small className="muted">· {source}</small></summary>}
    {open && (onAdd ? <div className="coc-picker-entry-body">{body}</div> : body)}
  </details>
}

export function CocOfficialPackEntries({ pack }: { pack: ExpansionPack }) {
  const [query, setQuery] = useState('')
  const catalog = useOfficialCocCatalog(true, pack.id, undefined, query)
  return <div className="coc-library-entries">
    <Field label="在此扩展包内查找"><input type="search" maxLength={100} value={query}
      onChange={event => setQuery(event.target.value)} /></Field>
    {catalog.rows?.length === 0 && <p className="muted">没有匹配的资料。</p>}
    <CocOfficialResults catalog={catalog} />
  </div>
}
