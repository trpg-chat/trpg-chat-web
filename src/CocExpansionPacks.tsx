import { useEffect, useState } from 'react'
import { api, describeError } from './api'
import { cocLibraryKinds, type CocLibraryEntry, type CocLibraryKind } from './cocCardRecords'
import { cocGroupsPath, cocPackLinkToken, cocPacksPath, cocResourceName, type ExpansionPack, type ResourceGroup } from './cocResourceGroups'
import { CocLibraryEntryDetails, CocLibraryEntryFields, libraryEntryData } from './CocLibraryEntryFields'
import { CocLibraryTransfer, exportResourcePackage } from './CocLibraryTransfer'
import { CocOfficialPackEntries } from './CocOfficialCatalog'
import { ActionForm, ErrorText, Field, formValue, Modal } from './ui'

type Scope = 'mine' | 'shared' | 'public' | 'official'
type PackDialog = { mode: 'edit'; pack?: ExpansionPack } | { mode: 'entry'; pack: ExpansionPack; entry?: CocLibraryEntry }
  | { mode: 'delete' | 'sharing'; pack: ExpansionPack } | { mode: 'import' }
type Sharing = { publicPack: boolean; token: string | null; recipients: { id: number; name: string }[] }
const scopes: Record<Scope, string> = { mine: '我的扩展包', shared: '分享给我的', public: '公开扩展包', official: '服务器官方' }
const maxEntries = 300

export function useCocExpansionPacks(entries?: CocLibraryEntry[] | null) {
  const [packs, setPacks] = useState<ExpansionPack[]>()
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const request = new AbortController()
    api<ExpansionPack[]>(cocPacksPath, 'GET', undefined, request.signal).then(result => {
      if (!request.signal.aborted) {
        setPacks(result)
        setError('')
      }
    }).catch(cause => { if (!request.signal.aborted) setError(describeError(cause)) })
    return () => request.abort()
  }, [version, entries])

  return { packs, error, refresh: () => setVersion(current => current + 1) }
}

function asGroup(pack: ExpansionPack): ResourceGroup {
  return { id: pack.id, revision: pack.revision, name: pack.name, description: pack.description, entryIds: pack.entries.map(entry => entry.id) }
}

export function CocExpansionPacks({ entries, onEntriesChanged }: {
  entries: CocLibraryEntry[] | null; onEntriesChanged: () => void
}) {
  const { packs, error, refresh } = useCocExpansionPacks(entries)
  const [scope, setScope] = useState<Scope>('mine')
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [dialog, setDialog] = useState<PackDialog>()
  const [token, setToken] = useState(cocPackLinkToken)
  const [claiming, setClaiming] = useState(false)
  const [linked, setLinked] = useState<number>()
  const [openOfficial, setOpenOfficial] = useState<number[]>([])
  const visible = packs?.filter(pack => (scope === 'mine' ? pack.own : scope === 'shared' ? !pack.own && pack.shared
    : scope === 'official' ? pack.official : pack.publicPack && !pack.official) &&
    [pack.name, pack.owner, ...pack.entries.map(entry => entry.data.name)].some(name => cocResourceName(name).includes(cocResourceName(query))))

  async function claim() {
    if (!token || claiming) return
    setClaiming(true)
    setActionError('')
    try {
      const pack = await api<{ id: number }>(`${cocPacksPath}/claim`, 'POST', { token })
      setLinked(pack.id)
      setScope(packs?.some(item => item.id === pack.id && item.own) ? 'mine' : 'shared')
      setQuery('')
      setToken(null)
      const url = new URL(window.location.href)
      url.hash = ''
      window.history.replaceState(window.history.state, '', url)
      setNotice('已打开共享扩展包，可以在车卡时选用。')
      refresh()
    } catch (cause) {
      setActionError(describeError(cause))
    } finally {
      setClaiming(false)
    }
  }

  function saved(message: string, changedEntries = false) {
    if (changedEntries) onEntriesChanged()
    setNotice(message)
    refresh()
  }

  return <div className="coc-library-entries">
    {token && <div className="personal-card-actions">
      <button type="button" className="button primary" disabled={claiming || !packs} onClick={() => void claim()}>打开链接中的扩展包</button>
    </div>}
    <div className="coc-library-toolbar">
      <div className="personal-card-actions" role="group" aria-label="扩展包来源">
        {(Object.keys(scopes) as Scope[]).map(value => <button key={value} type="button" aria-pressed={scope === value}
          className={`button ${scope === value ? 'primary' : 'subtle'}`}
          onClick={() => {
            setScope(value)
            setQuery('')
            setNotice('')
            setActionError('')
          }}>{scopes[value]}</button>)}
      </div>
      <div className="personal-card-actions">
        {scope !== 'official' && <>
          <button type="button" className="button subtle" onClick={() => setDialog({ mode: 'edit' })}>新建扩展包</button>
          <button type="button" className="button subtle" onClick={() => setDialog({ mode: 'import' })}>导入 JSON</button>
        </>}
        <button type="button" className="text-button" onClick={() => {
          setActionError('')
          refresh()
        }}>刷新扩展包</button>
      </div>
    </div>
    <Field label={scope === 'official' ? '搜索官方扩展包名称' : '搜索扩展包、作者或资料名称'}>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} /></Field>
    <ErrorText error={actionError || error} />
    {notice && <p role="status">{notice}</p>}
    {!packs && !error && <p className="muted" role="status">正在读取扩展包…</p>}
    {visible?.length === 0 && <p className="muted">{query.trim() ? '没有匹配的扩展包。' : {
      mine: '还没有创建扩展包。', shared: '还没有收到共享扩展包。', public: '还没有公开扩展包。', official: '服务器暂无官方扩展包。',
    }[scope]}</p>}
    {visible?.map(pack => <details className="personal-card-panel coc-expansion-pack" key={pack.id}
      open={pack.official ? openOfficial.includes(pack.id) : pack.id === linked || undefined}
      onToggle={event => {
        if (!pack.official) return
        const open = event.currentTarget.open
        setOpenOfficial(current => open === current.includes(pack.id) ? current
          : open ? [...current, pack.id] : current.filter(id => id !== pack.id))
      }}>
      <summary><strong>{pack.name}</strong> · {pack.entryCount ?? pack.entries.length} 条 · {pack.official ? '服务器内置' : pack.own ? pack.publicPack ? '公开' : '私人' : pack.owner}</summary>
      {pack.description && <p>{pack.description}</p>}
      {pack.official && openOfficial.includes(pack.id) && <CocOfficialPackEntries pack={pack} />}
      {pack.entries.length > 0 && <ul className="coc-pack-entries">
        {pack.entries.map(entry => <li key={entry.id}><details>
          <summary>{entry.data.name} · {cocLibraryKinds[entry.kind].name}</summary>
          <CocLibraryEntryDetails entry={entry} />
          {pack.own && <button type="button" className="text-button" onClick={() => setDialog({ mode: 'entry', pack, entry })}>编辑条目</button>}
        </details></li>)}
      </ul>}
      {pack.own && <div className="personal-card-actions">
        <button type="button" className="button subtle" disabled={pack.entries.length >= maxEntries}
          onClick={() => setDialog({ mode: 'entry', pack })}>新增条目</button>
        <button type="button" className="button subtle" disabled={!entries} onClick={() => setDialog({ mode: 'edit', pack })}>编辑扩展包</button>
        <button type="button" className="button subtle" onClick={() => setDialog({ mode: 'sharing', pack })}>分享设置</button>
        <button type="button" className="button subtle" onClick={() => {
          setActionError('')
          try { exportResourcePackage(pack.entries, [asGroup(pack)], pack.name) } catch (cause) { setActionError(describeError(cause)) }
        }}>导出 JSON</button>
        <button type="button" className="text-button" onClick={() => setDialog({ mode: 'delete', pack })}>删除扩展包</button>
      </div>}
    </details>)}
    {dialog?.mode === 'edit' && <EditPack pack={dialog.pack} entries={entries} close={() => setDialog(undefined)}
      saved={pack => {
        setScope('mine')
        setQuery('')
        setLinked(pack.id)
        saved(`已保存「${pack.name}」。`)
      }} />}
    {dialog?.mode === 'entry' && <PackEntryEditor pack={dialog.pack} entry={dialog.entry} close={() => setDialog(undefined)}
      saved={() => saved(dialog.entry ? '已保存条目。' : '已把新条目加入扩展包。', true)} />}
    {dialog?.mode === 'sharing' && <SharingSettings pack={dialog.pack} onChanged={refresh} close={() => setDialog(undefined)} />}
    {dialog?.mode === 'delete' && <Modal title="删除扩展包" onClose={() => setDialog(undefined)}>
      <ActionForm danger submitLabel="删除扩展包" onDone={() => setDialog(undefined)} onSubmit={async () => {
        await api(`${cocGroupsPath}/${dialog.pack.id}?revision=${dialog.pack.revision}`, 'DELETE')
        saved('已删除扩展包。')
      }}><p>删除「{dialog.pack.name}」并停止分享？已有卡片和个人条目保留。</p></ActionForm>
    </Modal>}
    {dialog?.mode === 'import' && <CocLibraryTransfer onClose={() => setDialog(undefined)} onImported={message => {
      setScope('mine')
      setQuery('')
      saved(message, true)
    }} />}
  </div>
}

function EditPack({ pack, entries, close, saved }: {
  pack?: ExpansionPack; entries: CocLibraryEntry[] | null; close: () => void; saved: (group: ResourceGroup) => void
}) {
  const [selected, setSelected] = useState(() => pack?.entries.map(entry => entry.id) ?? [])
  const [query, setQuery] = useState('')
  return <Modal title={pack ? '编辑扩展包' : '新建扩展包'} onClose={close}>
    <ActionForm submitLabel={pack ? '保存扩展包' : '创建私人扩展包'} onDone={close} onSubmit={async form => {
      const body = { name: formValue(form, 'name'), description: formValue(form, 'description'), entryIds: selected, revision: pack?.revision }
      saved(await api<ResourceGroup>(pack ? `${cocGroupsPath}/${pack.id}` : cocGroupsPath, pack ? 'PUT' : 'POST', body))
    }}>
      <Field label="扩展包名称"><input name="name" required maxLength={100} defaultValue={pack?.name} /></Field>
      <Field label="说明"><textarea name="description" maxLength={500} defaultValue={pack?.description} /></Field>
      {entries && entries.length > 0 && <>
        <Field label="搜索现有条目"><input type="search" value={query} onChange={event => setQuery(event.target.value)} /></Field>
        <fieldset className="coc-group-members"><legend>收录现有条目（{selected.length} / {maxEntries}）</legend>
          {entries.filter(entry => cocResourceName(entry.data.name).includes(cocResourceName(query))).map(entry => {
            const checked = selected.includes(entry.id)
            return <label key={entry.id}><input type="checkbox" checked={checked} disabled={!checked && selected.length >= maxEntries}
              onChange={() => setSelected(current => checked ? current.filter(id => id !== entry.id) : [...current, entry.id])} />
              {cocLibraryKinds[entry.kind].name} · {entry.data.name}</label>
          })}
        </fieldset>
      </>}
    </ActionForm>
  </Modal>
}

function PackEntryEditor({ pack, entry, close, saved }: {
  pack: ExpansionPack; entry?: CocLibraryEntry; close: () => void; saved: () => void
}) {
  const [kind, setKind] = useState<CocLibraryKind>(entry?.kind ?? 'ITEM')
  return <Modal title={entry ? `编辑「${entry.data.name}」` : `向「${pack.name}」添加条目`} onClose={close}>
    <ActionForm submitLabel={entry ? '保存条目' : '添加条目'} onDone={close} onSubmit={async form => {
      const data = libraryEntryData(form, kind)
      if (entry) await api(`/coc-library/${entry.id}`, 'PUT', { kind, data, revision: entry.revision })
      else await api(`${cocPacksPath}/${pack.id}/entries?revision=${pack.revision}`, 'POST', { kind, data })
      saved()
    }}>
      {!entry && <Field label="条目类型"><select value={kind} onChange={event => setKind(event.target.value as CocLibraryKind)}>
        {(Object.keys(cocLibraryKinds) as CocLibraryKind[]).map(value => <option key={value} value={value}>{cocLibraryKinds[value].name}</option>)}
      </select></Field>}
      {entry && <p className="muted">修改会更新所有收录这条资料的扩展包。</p>}
      <CocLibraryEntryFields key={kind} kind={kind} entry={entry} />
    </ActionForm>
  </Modal>
}

function SharingSettings({ pack, close, onChanged }: { pack: ExpansionPack; close: () => void; onChanged: () => void }) {
  const path = `${cocPacksPath}/${pack.id}/sharing`
  const [sharing, setSharing] = useState<Sharing>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [account, setAccount] = useState('')

  useEffect(() => {
    const request = new AbortController()
    api<Sharing>(path, 'GET', undefined, request.signal).then(setSharing)
      .catch(cause => { if (!request.signal.aborted) setError(describeError(cause)) })
    return () => request.abort()
  }, [path])

  async function update(action: () => Promise<Sharing>) {
    setPending(true)
    setError('')
    setNotice('')
    try {
      setSharing(await action())
      onChanged()
    } catch (cause) { setError(describeError(cause)) }
    finally { setPending(false) }
  }

  const shareUrl = sharing?.token ? `${window.location.origin}/?page=characters#coc-pack=${sharing.token}` : ''
  return <Modal title={`分享「${pack.name}」`} onClose={close}>
    <ErrorText error={error} />
    {notice && <p role="status">{notice}</p>}
    {!sharing && !error && <p role="status">正在读取分享设置…</p>}
    {sharing && <>
      <Field label="可见范围"><select value={sharing.publicPack ? 'public' : 'private'} disabled={pending}
        onChange={event => {
          const publicPack = event.target.value === 'public'
          void update(() => api(path, 'PUT', { publicPack }))
        }}>
        <option value="private">私人 · 仅自己与获分享的人</option><option value="public">公开 · 所有登录用户可发现</option>
      </select></Field>
      <div className="coc-library-entries">
        <h3>链接分享</h3>
        <p className="muted">持有链接的用户登录后即可选用。关闭链接后，通过该链接获得的权限会失效。</p>
        {shareUrl && <Field label="分享链接"><input readOnly value={shareUrl} onFocus={event => event.currentTarget.select()} /></Field>}
        <div className="personal-card-actions">
          <button type="button" className="button subtle" disabled={pending} onClick={() => void update(() =>
            api(`${path}/link?enabled=${!sharing.token}`, 'PUT'))}>{sharing.token ? '关闭分享链接' : '生成分享链接'}</button>
          {shareUrl && navigator.clipboard && <button type="button" className="button subtle" onClick={() => {
            void navigator.clipboard.writeText(shareUrl).then(() => setNotice('已复制分享链接。')).catch(() => setNotice('可从上方输入框复制链接。'))
          }}>复制链接</button>}
        </div>
        <h3>分享给指定用户</h3>
        <ActionForm submitLabel="添加接收人" submitDisabled={pending} onDone={() => setAccount('')} onSubmit={async () => {
          setPending(true)
          setNotice('')
          try {
            setSharing(await api<Sharing>(`${path}/people`, 'POST', { account }))
            setNotice('已添加接收人。对方可在「分享给我的」中查看。')
          } finally { setPending(false) }
        }}>
          <Field label="接收人的邮箱或 QQ 号"><input required maxLength={254} value={account} onChange={event => setAccount(event.target.value)} /></Field>
        </ActionForm>
        {sharing.recipients.length > 0 && <ul className="coc-pack-entries">{sharing.recipients.map(person => <li key={person.id}>
          {person.name} <button type="button" className="text-button" disabled={pending} aria-label={`撤回对 ${person.name} 的分享`}
            onClick={() => void update(() => api(`${path}/people/${person.id}`, 'DELETE'))}>撤回</button>
        </li>)}</ul>}
      </div>
    </>}
  </Modal>
}
