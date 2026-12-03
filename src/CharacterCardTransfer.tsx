import { Check, CircleCheck, ContactRound, Download, FileJson, FolderOpen, LockKeyhole, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { api, ApiError, describeError } from './api'
import { cocCharacterFileMaxBytes, decodeCocCharacterFile, encodeCocCharacterFile } from './cocCharacterFile'
import type { PersonalCard } from './PersonalCharacters'
import { CocCharacterReader } from './SharedCocCharacter'
import { ErrorText, Modal } from './ui'
import './CharacterCardTransfer.css'

type CardFile = ReturnType<typeof decodeCocCharacterFile>
type TransferActions = { onClose: () => void; onEdit: (card: PersonalCard) => void }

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

function fileSize(bytes: number) {
  return bytes < 1024 ? bytes + ' B' : Number((bytes / 1024).toFixed(1)) + ' KiB'
}

function CardIdentity({ character, version, portrait }: {
  character: CardFile['character'] | PersonalCard; version: string; portrait?: string
}) {
  return <div className="transfer-identity">
    {portrait ? <img src={portrait} alt="调查员画像" /> : <span><ContactRound size={26} aria-hidden="true" /></span>}
    <div><h3>{character.name}</h3>
      <p className="muted">{['CoC 第七版', character.data.occupation, character.data.era, version].filter(Boolean).join(' · ')}</p>
    </div>
  </div>
}

export function CharacterCardExport({ card, onClose, onEdit }: TransferActions & { card: PersonalCard }) {
  const [file, setFile] = useState<{ url: string; size: number } | null>(null)
  const [error, setError] = useState('')
  const [downloaded, setDownloaded] = useState(false)
  const download = useRef<HTMLAnchorElement>(null)
  const name = (card.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim() || 'CoC 人物卡') + '.coc.json'

  useEffect(() => {
    let active = true
    let url: string | undefined
    async function prepare() {
      try {
        const content = encodeCocCharacterFile(card)
        await checkPortrait(card.data.portrait)
        if (!active) return
        const blob = new Blob([content], { type: 'application/json' })
        url = URL.createObjectURL(blob)
        setFile({ url, size: blob.size })
      } catch (cause) {
        if (active) setError(describeError(cause))
      }
    }
    void prepare()
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [card])

  useEffect(() => { if (file) download.current?.focus({ preventScroll: true }) }, [file])

  return <Modal title="导出 CoC 人物卡" className="card-transfer" onClose={() => onClose()}>
    <div className="transfer-body">
      <CardIdentity character={card} version={'卡面版本 ' + card.revision} portrait={file ? card.data.portrait : undefined} />
      <div className="transfer-file">
        <FileJson size={22} aria-hidden="true" />
        <div><strong>{name}</strong><p className="muted">营火人物卡 JSON{file && ' · ' + fileSize(file.size)}</p></div>
      </div>
      <p className="muted">新建 CoC 调查员时，在编辑器上方点「从文件导入」，可用这个文件创建新卡。文件包含已保存的卡面，场次状态和分享链接留在原处。</p>
      <ErrorText error={error} />
    </div>
    <footer className="transfer-footer">
      {downloaded && <p role="status"><Check size={16} aria-hidden="true" />已请求浏览器下载文件。</p>}
      <div className="transfer-actions">
        <button type="button" className="button subtle" onClick={() => onClose()}>{downloaded ? '完成' : '取消'}</button>
        {error ? <button type="button" className="button primary" onClick={() => onEdit(card)}>编辑这张卡</button>
          : file ? <a className="button primary" href={file.url} download={name} ref={download} onClick={() => setDownloaded(true)}>
              <Download size={17} aria-hidden="true" />{downloaded ? '再次下载' : '下载文件'}
            </a> : <span role="status">正在准备文件…</span>}
      </div>
    </footer>
  </Modal>
}

type Selection =
  | { kind: 'empty' }
  | { kind: 'reading'; file: File }
  | { kind: 'invalid'; file?: File; error: string }
  | { kind: 'ready'; file: File; preview: CardFile }

export function CharacterCardImport({ cards, onImported, onClose, onEdit, onLibrary }: TransferActions & {
  cards: PersonalCard[]; onImported: (card: PersonalCard) => void; onLibrary: (refresh?: boolean) => void
}) {
  const [selection, setSelection] = useState<Selection>({ kind: 'empty' })
  const [dragging, setDragging] = useState(false)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<{ message: string; uncertain: boolean } | null>(null)
  const [created, setCreated] = useState<PersonalCard | null>(null)
  const sequence = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLButtonElement>(null)
  const success = useRef<HTMLHeadingElement>(null)
  const preview = selection.kind === 'ready' ? selection.preview : null
  const file = selection.kind === 'empty' ? undefined : selection.file
  const duplicate = preview && cards.some(card => card.name === preview.character.name)

  useEffect(() => {
    picker.current?.focus({ preventScroll: true })
    return () => { sequence.current++ }
  }, [])

  useEffect(() => { if (created) success.current?.focus() }, [created])

  async function read(files: FileList | null) {
    if (!files?.length || pending || failure?.uncertain) return
    const current = ++sequence.current
    setFailure(null)
    if (files.length !== 1) {
      setSelection({ kind: 'invalid', error: '一次只能导入一张人物卡，请重新选择一个文件。' })
      return
    }
    const selected = files[0]
    setSelection({ kind: 'reading', file: selected })
    try {
      if (selected.size > cocCharacterFileMaxBytes) throw new Error('文件不得超过 512 KiB。')
      const decoded = decodeCocCharacterFile(await selected.text())
      if (current !== sequence.current) return
      await checkPortrait(decoded.character.data.portrait)
      if (current === sequence.current) setSelection({ kind: 'ready', file: selected, preview: decoded })
    } catch (cause) {
      if (current === sequence.current) setSelection({ kind: 'invalid', file: selected, error: describeError(cause) })
    }
  }

  function dragOver(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = pending || failure?.uncertain ? 'none' : 'copy'
    setDragging(!pending && !failure?.uncertain)
  }

  async function submit() {
    if (!preview || pending || failure?.uncertain) return
    setPending(true)
    setFailure(null)
    let saved: PersonalCard
    try {
      saved = await api<PersonalCard>('/characters', 'POST', preview.character)
    } catch (cause) {
      const uncertain = !(cause instanceof ApiError) || cause.status >= 500
      setFailure({ uncertain, message: uncertain
        ? '未能确认保存结果。请返回列表核对是否已有新卡，再决定是否重新导入。' : describeError(cause) })
      return
    } finally {
      setPending(false)
    }
    setCreated(saved)
    onImported(saved)
  }

  const close = () => {
    if (created || failure?.uncertain) onLibrary(failure?.uncertain)
    else onClose()
  }
  return <Modal title="导入 CoC 人物卡" className="card-transfer" onClose={close} closeDisabled={pending}>
    {created ? <>
      <div className="transfer-body transfer-success">
        <CircleCheck size={36} aria-hidden="true" />
        <h3 ref={success} tabIndex={-1}>已导入「{created.name}」</h3>
        <p className="muted">新卡已保存到「我的角色卡」，仅自己可见。</p>
      </div>
      <footer className="transfer-footer"><div className="transfer-actions">
        <button type="button" className="button subtle" onClick={close}>返回列表</button>
        <button type="button" className="button primary" onClick={() => onEdit(created)}>编辑新卡</button>
      </div></footer>
    </> : <>
      <div className="transfer-body" onDragOver={event => {
        if (event.dataTransfer.types.includes('Files')) event.preventDefault()
      }} onDrop={event => {
        event.preventDefault()
        setDragging(false)
        void read(event.dataTransfer.files)
      }}>
        <input hidden type="file" accept=".json,application/json" aria-label="人物卡 JSON 文件" ref={input}
          onChange={event => {
            void read(event.currentTarget.files)
            event.currentTarget.value = ''
          }} />
        <button type="button" ref={picker} disabled={pending || failure?.uncertain}
          className={'transfer-picker' + (file ? ' has-file' : '')} data-dragging={dragging} onDragOver={dragOver}
          onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false) }}
          onClick={() => input.current?.click()}>
          {file ? <FileJson size={24} aria-hidden="true" /> : <Upload size={28} aria-hidden="true" />}
          <span><strong>{file ? file.name : '选择人物卡文件'}</strong>
            <small>{file ? fileSize(file.size) : '或将文件拖到这里 · 营火 JSON · 最大 512 KiB'}</small></span>
          {file && <span className="transfer-replace">更换文件</span>}
        </button>
        <div role="status" className="transfer-validation">
          {selection.kind === 'reading' && '正在检查文件…'}
          {preview && <><Check size={15} aria-hidden="true" />文件格式已验证</>}
        </div>
        {selection.kind === 'invalid' && <ErrorText error={selection.error} />}
        {preview && <section className="transfer-preview" aria-label="导入预览">
          <CardIdentity character={preview.character} version={'来源卡面版本 ' + preview.sourceRevision} portrait={preview.character.data.portrait} />
          <h4>卡面预览</h4>
          <CocCharacterReader key={sequence.current} card={preview.character} collapsible />
        </section>}
      </div>
      {preview && <footer className="transfer-footer">
        <p><LockKeyhole size={16} aria-hidden="true" />{duplicate
          ? '列表中已有同名角色。导入将另存一张私密新卡，原卡保留。' : '导入后将创建一张仅自己可见的新卡。'}</p>
        {failure && <ErrorText error={failure.message} />}
        <div className="transfer-actions">
          {failure?.uncertain
            ? <button type="button" className="button primary" onClick={close}><FolderOpen size={16} aria-hidden="true" />返回列表核对</button>
            : <>
                <button type="button" className="button subtle" disabled={pending} onClick={close}>取消</button>
                <button type="button" className="button primary" disabled={pending} onClick={() => void submit()}>
                  {pending ? '正在创建…' : failure ? '重试导入' : '导入为新卡'}
                </button>
              </>}
        </div>
      </footer>}
    </>}
  </Modal>
}
