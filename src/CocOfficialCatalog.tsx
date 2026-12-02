import { useEffect, useState } from 'react'
import { api, describeError } from './api'
import { cocLibraryKinds, type CocLibraryEntry, type CocLibraryKind } from './cocCardRecords'
import { cocPacksPath, type ExpansionPack } from './cocResourceGroups'
import { CocLibraryEntryDetails } from './CocLibraryEntryFields'
import { ErrorText, Field } from './ui'

type CatalogEntry = { id: number; packId: number; name: string; alias: string | null; kind: CocLibraryKind }
type CatalogPage = { entries: CatalogEntry[]; more: boolean }
export const officialEntryPath = (packId: number) => `${cocPacksPath}/${packId}/entries`

export function useOfficialCocCatalog(enabled: boolean, pack: number | undefined, kind: CocLibraryKind | undefined, query: string) {
  const [state, setState] = useState<{ filter: string; page: number }>({ filter: '', page: 0 })
  const [result, setResult] = useState<{ key: string; data?: CatalogPage; error?: string }>()
  const params = new URLSearchParams({ q: query })
  if (pack) params.set('pack', String(pack))
  if (kind) params.set('kind', kind)
  const filter = params.toString()
  const page = state.filter === filter ? state.page : 0
  const key = `${filter}&page=${page}`
  useEffect(() => {
    if (!enabled) return
    const request = new AbortController()
    api<CatalogPage>(`${cocPacksPath}/official-entries?${key}`, 'GET', undefined, request.signal).then(data => {
      if (!request.signal.aborted) setResult({ key, data })
    }).catch(cause => {
      if (!request.signal.aborted) setResult({ key, error: describeError(cause) })
    })
    return () => request.abort()
  }, [enabled, key])
  const visible = enabled && result?.key === key ? result : undefined
  return { rows: visible?.data?.entries, more: visible?.data?.more, page, error: visible?.error ?? '',
    loading: enabled && !visible, setPage: (next: number) => setState({ filter, page: next }) }
}

export function CocOfficialResults({ catalog, packLabel, pending, onAdd }: {
  catalog: ReturnType<typeof useOfficialCocCatalog>
  packLabel?: (id: number) => string | undefined
  pending?: boolean
  onAdd?: (entry: CocLibraryEntry, path: string) => void
}) {
  return <>
    <ErrorText error={catalog.error} />
    {catalog.loading && <p role="status" className="muted">正在查找官方资料…</p>}
    {catalog.rows?.map(row => <OfficialEntry key={`${row.packId}:${row.id}`} row={row} packLabel={packLabel?.(row.packId)}
      pending={pending} onAdd={onAdd} />)}
    {(catalog.page > 0 || catalog.more) && <div className="personal-card-actions" aria-label="官方目录分页">
      <button type="button" className="button subtle" disabled={catalog.page === 0 || catalog.loading}
        onClick={() => catalog.setPage(catalog.page - 1)}>上一页</button>
      <span>第 {catalog.page + 1} 页</span>
      <button type="button" className="button subtle" disabled={!catalog.more || catalog.loading}
        onClick={() => catalog.setPage(catalog.page + 1)}>下一页</button>
    </div>}
  </>
}

function OfficialEntry({ row, packLabel, pending, onAdd }: {
  row: CatalogEntry; packLabel?: string; pending?: boolean; onAdd?: (entry: CocLibraryEntry, path: string) => void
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
  return <details className="personal-card-panel coc-library-entry" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{row.name} <small className="muted">· {packLabel ?? cocLibraryKinds[row.kind].name}</small></summary>
    {open && <>
      {row.alias && <p className="muted">{row.alias}</p>}
      <ErrorText error={error} />
      {!entry && !error && <p role="status" className="muted">正在读取条目…</p>}
      {entry && <>
        <CocLibraryEntryDetails entry={entry} />
        {onAdd && <button type="button" className="button subtle personal-card-back" disabled={pending}
          onClick={() => onAdd(entry, path)}>加入卡片</button>}
      </>}
    </>}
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
