import { Grid2X2 } from 'lucide-react'
import { useState } from 'react'
import { ActionForm, Field, Modal, formValue } from './ui'

async function gridFile(form: FormData) {
  const name = formValue(form, 'name')
  const rows = Number(formValue(form, 'rows'))
  const columns = Number(formValue(form, 'columns'))
  if (!name) throw new Error('请填写地图名称')
  if (![rows, columns].every(n => Number.isInteger(n) && n >= 1 && n <= 64)) throw new Error('行数和列数均须为 1 至 64 的整数')
  const canvas = document.createElement('canvas')
  canvas.width = columns * 64
  canvas.height = rows * 64
  const context = canvas.getContext('2d')
  if (!context) throw new Error('浏览器无法生成地图底图')
  context.fillStyle = '#f3ead6'
  context.fillRect(0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('地图底图生成失败')
  return new File([blob], /\.png$/i.test(name) ? name : name + '.png', { type: 'image/png' })
}

export function NewGridMap({ create, disabled }: { create: (file: File) => Promise<void>; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  return <>
    <button type="button" className="button subtle" aria-haspopup="dialog" disabled={disabled} onClick={() => setOpen(true)}>
      <Grid2X2 size={16} />新建网格地图
    </button>
    {open && <Modal title="新建网格地图" closeDisabled={creating} onClose={() => setOpen(false)}>
      <ActionForm submitLabel="创建并切换" onDone={() => setOpen(false)} onSubmit={async form => {
        setCreating(true)
        try { await create(await gridFile(form)) } finally { setCreating(false) }
      }}>
        <Field label="地图名称"><input name="name" required maxLength={150} placeholder="例如：客栈一层" autoFocus /></Field>
        <Field label="列数（宽）"><input name="columns" type="number" min={1} max={64} defaultValue={24} required /></Field>
        <Field label="行数（高）"><input name="rows" type="number" min={1} max={64} defaultValue={16} required /></Field>
      </ActionForm>
    </Modal>}
  </>
}
