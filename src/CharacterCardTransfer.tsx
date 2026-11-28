import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, describeError } from './api'
import { cocCharacterFileMaxBytes, decodeCocCharacterFile, encodeCocCharacterFile } from './cocCharacterFile'
import type { PersonalCard } from './PersonalCharacters'
import { CocCharacterReader } from './SharedCocCharacter'
import { ErrorText, Field } from './ui'

async function checkPortrait(portrait: string | undefined) {
  if (!portrait) return
  const image = new Image()
  image.src = portrait
  try {
    await image.decode()
  } catch {
    throw new Error('无法读取人物卡中的 JPEG 画像。')
  }
}

export async function downloadCocCharacter(card: PersonalCard) {
  const content = encodeCocCharacterFile(card)
  await checkPortrait(card.data.portrait)
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const anchor = document.createElement('a')
  const fileName = card.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim()
  anchor.href = url
  anchor.download = `${fileName || 'CoC 人物卡'}.coc.json`
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function CharacterCardImport({ onImported }: { onImported: (card: PersonalCard) => void }) {
  const [preview, setPreview] = useState<ReturnType<typeof decodeCocCharacterFile> | null>(null)
  const [reading, setReading] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(0)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    heading.current?.focus()
  }, [])

  async function read(file: File | undefined) {
    const selection = ++request.current
    setPreview(null)
    setError('')
    setReading(Boolean(file))
    if (!file) return
    try {
      if (file.size > cocCharacterFileMaxBytes) throw new Error('文件不得超过 512 KiB。')
      const decoded = decodeCocCharacterFile(await file.text())
      if (selection !== request.current) return
      await checkPortrait(decoded.character.data.portrait)
      if (selection === request.current) setPreview(decoded)
    } catch (cause) {
      if (selection === request.current) setError(describeError(cause))
    } finally {
      if (selection === request.current) setReading(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!preview || pending) return
    setPending(true)
    setError('')
    try {
      const saved = await api<PersonalCard>('/characters', 'POST', preview.character)
      onImported(saved)
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setPending(false)
    }
  }

  const actions = <>
    <ErrorText error={error} />
    <button type="submit" className="button primary personal-card-back" disabled={!preview || pending}>{pending ? '正在导入…' : '导入为新卡'}</button>
  </>

  return <section className="personal-card-library" aria-labelledby="coc-import-heading">
    <h2 id="coc-import-heading" tabIndex={-1} ref={heading}>导入 CoC 人物卡</h2>
    <p className="muted">选择从营火导出的 JSON 文件，最大 512 KiB。确认后会创建一张仅自己可见的新卡。</p>
    <form className="stacked-form" onSubmit={event => void submit(event)}>
      <Field label="人物卡 JSON 文件"><input type="file" accept=".json,application/json" disabled={pending}
        onChange={event => void read(event.currentTarget.files?.[0])} /></Field>
      {reading && <p role="status">正在读取人物卡…</p>}
      {preview ? <section className="personal-card-panel" aria-label="导入预览">
        <h3>{preview.character.name}</h3>
        <p className="muted">CoC 第七版 · 来源卡面版本 {preview.sourceRevision}</p>
        {actions}
        <details>
          <summary>预览完整卡面</summary>
          <CocCharacterReader card={preview.character} />
        </details>
      </section> : actions}
    </form>
  </section>
}
