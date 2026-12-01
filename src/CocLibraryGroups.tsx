import { useEffect, useState } from 'react'
import { api, describeError } from './api'
import { cocLibraryKinds, type CocLibraryEntry } from './cocCardRecords'
import { cocGroupsPath, cocResourceName, cocStarterBundle, cocStarterResources, isCocResource, resourceEntries, type ResourceEntry, type ResourceGroup } from './cocResourceGroups'
import { CocLibraryTransfer, exportResourcePackage } from './CocLibraryTransfer'
import { ActionForm, ErrorText, Field, formValue, Modal } from './ui'

type GroupDialog = { mode: 'edit'; group?: ResourceGroup } | { mode: 'delete'; group: ResourceGroup } | { mode: 'import' }

export function CocLibraryGroups({ entries, onImported }: { entries: CocLibraryEntry[] | null; onImported: () => void }) {
  const [open, setOpen] = useState(false)
  const [groups, setGroups] = useState<ResourceGroup[]>()
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<GroupDialog>()
  const resources = (entries ?? []).filter(isCocResource)
  function refresh() { setRevision(value => value + 1) }

  useEffect(() => {
    if (!open) return
    const request = new AbortController()
    api<ResourceGroup[]>(cocGroupsPath, 'GET', undefined, request.signal).then(result => {
      if (!request.signal.aborted) { setGroups(result); setError('') }
    }).catch(cause => { if (!request.signal.aborted) setError(describeError(cause)) })
    return () => request.abort()
  }, [open, revision])

  function exportGroup(group?: ResourceGroup) {
    setError('')
    try { exportResourcePackage(group ? resourceEntries(group, resources) : resources, group ? [group] : groups ?? [], group?.name) }
    catch (cause) { setError(describeError(cause)) }
  }

  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>法术与武器资料组</summary>
    <div className="coc-library-entries">
      <div className="personal-card-actions">
        <button type="button" className="button subtle" disabled={!entries || !groups} onClick={() => setDialog({ mode: 'edit' })}>新建资料组</button>
        <button type="button" className="button subtle" onClick={() => setDialog({ mode: 'import' })}>批量导入</button>
        <button type="button" className="button subtle" disabled={!groups || !entries || (!groups.length && !resources.length)}
          onClick={() => exportGroup()}>导出全部</button>
        <button type="button" className="text-button" onClick={refresh}>刷新资料组</button>
      </div>
      <ErrorText error={error} />
      {notice && <p role="status">{notice}</p>}
      <details className="personal-card-panel">
        <summary>{cocStarterBundle.name} · 内置示例</summary>
        <p>{cocStarterBundle.description}</p>
        <ul>{cocStarterBundle.entries.map(entry => <li key={entry.data.name}>{cocLibraryKinds[entry.kind].name} · {entry.data.name}</li>)}</ul>
        <button type="button" className="button subtle" onClick={() => {
          const demo = cocStarterBundle.name ?? '入门示例'
          try {
            exportResourcePackage(cocStarterResources, [{ id: 0, revision: 1, name: demo, description: cocStarterBundle.description ?? '',
              entryIds: cocStarterResources.map(entry => entry.id) }], demo)
          } catch (cause) { setError(describeError(cause)) }
        }}>导出入门示例组</button>
      </details>
      {!groups && !error && <p className="muted" role="status">正在读取资料组…</p>}
      {groups?.map(group => {
        const members = resourceEntries(group, resources)
        return <details className="personal-card-panel" key={group.id}>
          <summary>{group.name} · {members.length} 条 · 个人扩展</summary>
          {group.description && <p>{group.description}</p>}
          <ul>{members.map(entry => <li key={entry.id}>{cocLibraryKinds[entry.kind].name} · {entry.data.name}</li>)}</ul>
          <div className="personal-card-actions">
            <button type="button" className="button subtle" disabled={!entries} onClick={() => setDialog({ mode: 'edit', group })}>编辑资料组</button>
            <button type="button" className="button subtle" disabled={!entries} onClick={() => exportGroup(group)}>导出此组</button>
            <button type="button" className="button subtle" onClick={() => setDialog({ mode: 'delete', group })}>删除资料组</button>
          </div>
        </details>
      })}
    </div>
    {dialog?.mode === 'edit' && <EditGroup group={dialog.group} resources={resources} groups={groups ?? []} onClose={() => setDialog(undefined)}
      onSaved={() => { setNotice('已保存资料组。可在团务页按组分享。'); refresh() }} />}
    {dialog?.mode === 'delete' && <Modal title="删除资料组" onClose={() => setDialog(undefined)}>
      <ActionForm danger submitLabel="删除资料组" onDone={() => setDialog(undefined)} onSubmit={async () => {
        await api(`${cocGroupsPath}/${dialog.group.id}?revision=${dialog.group.revision}`, 'DELETE')
        setNotice('已删除资料组。组内的资料仍保留在个人资料库。')
        refresh()
      }}><p>删除「{dialog.group.name}」？</p></ActionForm>
    </Modal>}
    {dialog?.mode === 'import' && <CocLibraryTransfer onClose={() => setDialog(undefined)} onImported={message => {
      setNotice(message); refresh(); onImported()
    }} />}
  </details>
}

function EditGroup({ resources, groups, group, onClose, onSaved }: {
  resources: ResourceEntry[]; groups: ResourceGroup[]; group?: ResourceGroup; onClose: () => void; onSaved: () => void
}) {
  const [selected, setSelected] = useState(() => group ? resourceEntries(group, resources).map(entry => entry.id) : [])
  const [query, setQuery] = useState('')
  const [name, setName] = useState(group?.name ?? '')
  const duplicate = groups.some(item => item.id !== group?.id && cocResourceName(item.name) === cocResourceName(name))
  return <Modal title={group ? '编辑资料组' : '新建资料组'} onClose={onClose}>
    <ActionForm submitLabel="保存资料组" onDone={onClose} onSubmit={async form => {
      const body = { name, description: formValue(form, 'description'), entryIds: selected, revision: group?.revision }
      await api(group ? `${cocGroupsPath}/${group.id}` : cocGroupsPath, group ? 'PUT' : 'POST', body)
      onSaved()
    }}>
      <Field label="组名"><input required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></Field>
      {duplicate && <p className="notice" role="status">已有同名资料组，保存会保留两个独立的组。</p>}
      <Field label="用途或来源"><textarea name="description" maxLength={500} defaultValue={group?.description} /></Field>
      <Field label="按名称筛选条目"><input type="search" value={query} onChange={event => setQuery(event.target.value)} /></Field>
      <fieldset className="coc-group-members"><legend>选择收录条目（{selected.length} / 40）</legend>
        {!resources.length && <p className="muted">可先在个人资料库新增法术或武器。</p>}
        {resources.filter(entry => cocResourceName(entry.data.name).includes(cocResourceName(query))).map(entry => {
          const checked = selected.includes(entry.id)
          return <label key={entry.id}><input type="checkbox" checked={checked} disabled={!checked && selected.length >= 40}
            onChange={() => setSelected(current => checked ? current.filter(id => id !== entry.id) : [...current, entry.id])} />
            {cocLibraryKinds[entry.kind].name} · {entry.data.name}</label>
        })}
      </fieldset>
    </ActionForm>
  </Modal>
}
