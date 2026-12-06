import { useEffect, useRef, useState } from 'react'
import { api, describeError } from './api'
import { cocTransferPath, resourceRow, type ResourceEntry, type ResourceGroup, type ResourceKind } from './cocResourceGroups'
import { ActionForm, ErrorText, Field, Modal } from './ui'

const packageFormat = 'trpg-chat-coc-resources'
const maxFileSize = 3 * 1024 * 1024
const decisions = {
  NEW: '新增', REUSE: '内容完全相同，复用已有资料', CONFLICT_SKIPPED: '同名冲突，跳过',
  CONFLICT_COPIED: '同名冲突，另存为独立资料', INCOMPLETE_SKIPPED: '部分条目有冲突，跳过此扩展包',
} as const
type Decision = { name: string; kind: ResourceKind | 'GROUP'; status: keyof typeof decisions }
type Preview = { entries: Decision[]; groups: Decision[] }
const category = { SPELL: '法术', WEAPON: '武器', ITEM: '物品', GROUP: '扩展包' }
const countNew = (rows: Decision[]) => rows.filter(row => row.status === 'NEW' || row.status === 'CONFLICT_COPIED').length

export function exportResourcePackage(resources: ResourceEntry[], groups: ResourceGroup[], name = 'CoC 扩展包') {
  if (resources.length > 300 || groups.length > 100) throw new Error('每包最多导出 300 条资料和 100 个组，可按组分别导出。')
  const available = new Set(resources.map(entry => entry.id))
  const content = {
    format: packageFormat, version: 1,
    entries: resources.map(entry => ({ id: String(entry.id), ...resourceRow(entry) })),
    groups: groups.map(group => ({ name: group.name, description: group.description,
      entryIds: group.entryIds.filter(id => available.has(id)).map(String) })),
  }
  const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' })
  if (blob.size > maxFileSize) throw new Error('资料包超过 3 MB，可按组分别导出。')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${name.replace(/[<>:"/\\|?*]/g, '-').trim().replace(/[. ]+$/, '') || 'CoC 资料包'}.json`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function CocLibraryTransfer({ onClose, onImported }: { onClose: () => void; onImported: (notice: string) => void }) {
  const [content, setContent] = useState<object>()
  const [preview, setPreview] = useState<Preview>()
  const [fileError, setFileError] = useState('')
  const [previewError, setPreviewError] = useState('')
  const [keepNameConflicts, setKeepNameConflicts] = useState(false)
  const [requestVersion, setRequestVersion] = useState(0)
  const selection = useRef(0)

  useEffect(() => {
    if (!content) return
    const request = new AbortController()
    api<Preview>(`${cocTransferPath}/preview`, 'POST', { content, keepNameConflicts }, request.signal).then(result => {
      if (!request.signal.aborted) setPreview(result)
    }).catch(cause => {
      if (!request.signal.aborted) setPreviewError(describeError(cause))
    })
    return () => request.abort()
  }, [content, keepNameConflicts, requestVersion])

  async function read(file: File | undefined) {
    const version = ++selection.current
    setContent(undefined)
    setPreview(undefined)
    setPreviewError('')
    setFileError('')
    if (!file) return
    try {
      if (file.size > maxFileSize) throw new Error('请选择不超过 3 MB 的 JSON 资料包。')
      let parsed: { format?: string } | null
      try { parsed = JSON.parse(await file.text()) }
      catch { throw new Error('无法读取 JSON，请选择导出的 CoC 资料包。') }
      if (parsed?.format !== packageFormat) throw new Error('请选择营火导出的 CoC 扩展包。')
      if (selection.current === version) setContent(parsed)
    } catch (cause) {
      if (selection.current === version) setFileError(describeError(cause))
    }
  }

  const rows = preview ? [...preview.entries, ...preview.groups] : []
  return <Modal title="批量导入 CoC 资料" onClose={onClose}>
    <ActionForm submitLabel="确认导入" submitDisabled={!preview || !countNew(rows)} onDone={onClose} onSubmit={async () => {
      if (!preview || !content) return
      const result = await api<Preview>(`${cocTransferPath}/import`, 'POST', { content, keepNameConflicts })
      onImported(`导入完成。新增 ${countNew(result.entries)} 条资料和 ${countNew(result.groups)} 个组，复用 ${result.entries.filter(row => row.status === 'REUSE').length} 条，跳过 ${[...result.entries, ...result.groups].filter(row => row.status.endsWith('_SKIPPED')).length} 项。`)
    }}>
      <Field label="CoC 资料包（JSON）"><input type="file" accept=".json,application/json" onChange={event => void read(event.target.files?.[0])} /></Field>
      <label className="coc-import-policy"><input type="checkbox" checked={keepNameConflicts} onChange={event => {
        setPreview(undefined)
        setPreviewError('')
        setKeepNameConflicts(event.target.checked)
      }} />同名冲突另存为独立资料</label>
      <ErrorText error={fileError || previewError} />
      {previewError && <button type="button" className="button subtle" onClick={() => {
        setPreviewError('')
        setRequestVersion(value => value + 1)
      }}>重试预览</button>}
      {content && !preview && !previewError && <p role="status">正在检查重复项…</p>}
      {preview && <div className="coc-import-review">
        <p role="status">预计新增 {countNew(preview.entries)} 条资料、{countNew(preview.groups)} 个组。</p>
        <ul>{rows.map((row, index) => <li key={index}><strong>{category[row.kind]} · {row.name}</strong>　{decisions[row.status]}</li>)}</ul>
      </div>}
    </ActionForm>
  </Modal>
}
