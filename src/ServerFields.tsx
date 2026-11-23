import { useState } from 'react'
import { api, isUploadedServerIcon, type Server } from './api'
import { Field, formValue } from './ui'

const maxIconSize = 8 * 1024 * 1024

export function ServerFields({ server }: { server?: Server }) {
  const [hasFile, setHasFile] = useState(false)
  const uploaded = isUploadedServerIcon(server?.iconUrl)

  return <>
    <Field label="服务器名称">
      <input name="name" required maxLength={60} defaultValue={server?.name} placeholder="周末冒险团" />
    </Field>
    <Field label="上传服务器图标（PNG 或 JPEG，最大 8 MiB）">
      <input name="icon" type="file" accept="image/png,image/jpeg" onChange={event => {
        setHasFile(Boolean(event.currentTarget.files?.length))
      }} />
    </Field>
    <Field label="服务器图标 URL（可选）">
      <input name="iconUrl" type="url" maxLength={1000} defaultValue={uploaded ? '' : server?.iconUrl ?? ''}
        placeholder="https://…" disabled={hasFile} />
    </Field>
    {uploaded && <label className="checkbox-field">
      <input name="removeIcon" type="checkbox" disabled={hasFile} />
      移除当前上传的图标
    </label>}
  </>
}

export function saveServer(form: FormData, server?: Server) {
  const name = formValue(form, 'name')
  const icon = form.get('icon')
  const path = server ? `/servers/${server.id}` : '/servers'
  const method = server ? 'PATCH' : 'POST'
  if (icon instanceof File && icon.name) {
    if (icon.size === 0 || icon.size > maxIconSize) throw new Error('图标文件大小须在 1 字节至 8 MiB 之间')
    const upload = new FormData()
    upload.set('name', name)
    upload.set('icon', icon)
    return api<Server>(path, method, upload)
  }
  const iconUrl = formValue(form, 'iconUrl') || null
  const keepIcon = isUploadedServerIcon(server?.iconUrl) && !iconUrl && !form.has('removeIcon')
  return api<Server>(path, method, { name, iconUrl, keepIcon })
}
