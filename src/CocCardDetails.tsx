import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { SheetValues } from './characterSheetTypes'
import type { DrawerDraftControl } from './CharacterCardDraft'
import { CocTutorialButton } from './CocCharacterTutorial'
import { calculateCocDerivedValues, cocPortraitMaxLength } from './cocCharacterSheet'
import { cocLibraryKinds, cocRecordDefinitions as recordDefinitions, cocRecordField, type CocDetailRecord,
  type CocLibraryEntry, type CocLibraryKind, type CocRecordField, type CocRecordKind } from './cocCardRecords'
import './CocCardDetails.css'

type ChangeValue = (key: string, value: string) => void

/** Editing is staged until Apply; Escape and Close leave the saved field untouched. */
export function CocLongTextField({ label, value, onChange, maxLength = 4000, placeholder, draftKey, drawerDraft }: {
  label: string; value: string; onChange: (value: string) => void | boolean; maxLength?: number; placeholder?: string
  draftKey?: string; drawerDraft?: DrawerDraftControl
}) {
  const restored = draftKey && drawerDraft?.current?.field === draftKey ? drawerDraft.current.text : undefined
  const [open, setOpen] = useState(restored !== undefined)
  const [draft, setDraft] = useState(restored ?? value)
  const [applyError, setApplyError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const heading = useId()
  useEffect(() => {
    if (!open) return
    let details = trigger.current?.closest('details')
    while (details) {
      details.open = true
      details = details.parentElement?.closest('details')
    }
    dialog.current?.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.current?.close()
      document.body.style.overflow = previousOverflow
      trigger.current?.focus({ preventScroll: true })
    }
  }, [open])

  function close() {
    if (draftKey) drawerDraft?.update(draftKey)
    setOpen(false)
  }

  return <div className="coc-long-field">
    <span>{label}</span>
    <button type="button" ref={trigger} aria-label={`编辑${label}`} aria-haspopup="dialog"
      onClick={() => { setDraft(value); setApplyError(''); setOpen(true) }}>
      <span className={value.trim() ? '' : 'coc-empty'}>{value.trim().replace(/\s+/g, ' ') || '未填写'}</span><small>编辑</small>
    </button>
    {open && createPortal(<dialog ref={dialog} className="coc-text-drawer" aria-labelledby={heading}
      onCancel={event => { event.preventDefault(); close() }}>
      <header><h3 id={heading}>编辑{label}</h3><button type="button" onClick={close}>关闭</button></header>
      <div className="coc-text-drawer-main"><textarea autoFocus aria-label={label} value={draft} maxLength={maxLength}
        placeholder={placeholder} onChange={event => {
          const text = event.target.value
          setDraft(text)
          if (draftKey) drawerDraft?.update(draftKey, text === value ? undefined : text)
        }} /></div>
      {applyError && <p className="coc-text-drawer-error" role="alert">{applyError}</p>}
      <footer><span>{draft.length} / {maxLength}</span><button type="button" onClick={() => {
        if (onChange(draft) === false) setApplyError('本组内容已达到保存容量，请缩短内容后再应用。')
        else close()
      }}>应用</button></footer>
    </dialog>, document.body)}
  </div>
}

export const cocPortraitField = 'portrait'

/** Produces a small persisted raster, never a temporary object URL or the original file. */
async function resizePortrait(file: File, maxLength: number): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) throw new Error('请选择 JPG、PNG、WebP 或 GIF 图片。')
  if (file.size > 10 * 1024 * 1024) throw new Error('请选择不超过 10 MB 的图片。')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('图片尺寸无效。')
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new Error('当前浏览器无法处理图片。')
    for (const edge of [512, 384, 256, 192, 128]) {
      const ratio = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight))
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.85, 0.7, 0.55, 0.4]) {
        const encoded = canvas.toDataURL('image/jpeg', quality)
        if (encoded.length <= maxLength) return encoded
      }
    }
    throw new Error('图片压缩后仍过大，请选择较简单的图片。')
  } finally { URL.revokeObjectURL(url) }
}

export function CocPortraitField({ value, onChange, maxLength = cocPortraitMaxLength }: {
  value: string; onChange: (value: string) => void; maxLength?: number
}) {
  const input = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [failedValue, setFailedValue] = useState<string | null>(null)
  const heading = useId()
  useEffect(() => () => { generation.current += 1 }, [])
  const safeImage = value.length <= maxLength && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value)
  return <div className="coc-portrait" role="group" aria-labelledby={heading}>
    <span id={heading}>调查员肖像 <small>（可选）</small></span>
    <div className="coc-portrait-image">{value && safeImage && failedValue !== value
      ? <img src={value} alt="调查员肖像" referrerPolicy="no-referrer" onError={() => setFailedValue(value)} />
      : <span>{value ? '图片无法显示' : '未上传肖像'}</span>}</div>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={async event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      const request = ++generation.current
      setBusy(true); setStatus('正在处理图片…')
      try {
        const result = await resizePortrait(file, maxLength)
        if (generation.current === request) { onChange(result); setFailedValue(null); setStatus('肖像已添加，保存角色卡后生效。') }
      } catch (error) {
        if (generation.current === request) setStatus(error instanceof Error ? error.message : '无法显示这张图片，请选择其他图片。')
      } finally { if (generation.current === request) setBusy(false) }
    }} />
    <div className="coc-detail-actions"><button type="button" title="支持 JPG、PNG、WebP、GIF，最大 10 MB"
      disabled={busy} onClick={() => input.current?.click()}>{value ? '更换肖像' : '上传肖像'}</button>
      {value && <button type="button" onClick={() => { generation.current += 1; setBusy(false); onChange(''); setStatus('已移除肖像。') }}>移除</button>}</div>
    <small role="status">{status}</small>
  </div>
}

const CocLibraryPicker = lazy(() => import('./CocLibraryPanel').then(module => ({ default: module.CocLibraryPicker })))
const libraryKindByRecord: Partial<Record<CocRecordKind, CocLibraryKind>> = { item: 'ITEM', combat: 'WEAPON', spell: 'SPELL' }

function readRecords(raw: string): CocDetailRecord[] | null {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.every(item => item && typeof item === 'object' && typeof item.id === 'string'
      && Object.values(item).every(value => typeof value === 'string')) ? parsed as CocDetailRecord[] : null
  } catch { return null }
}

function RecordEditor({ kind, value, onChange, drawerDraft }: {
  kind: CocRecordKind; value: string; onChange: (value: string) => void; drawerDraft?: DrawerDraftControl
}) {
  const definition = recordDefinitions[kind]
  const records = readRecords(value)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [picking, setPicking] = useState(false)
  const pickerButton = useRef<HTMLButtonElement>(null)
  const libraryKind = libraryKindByRecord[kind]

  function closePicker() {
    setPicking(false)
    requestAnimationFrame(() => pickerButton.current?.focus({ preventScroll: true }))
  }

  function save(next: CocDetailRecord[]) {
    const serialized = next.length ? JSON.stringify(next) : ''
    if (serialized.length > 4000) { setError('本组内容已达到保存容量，请缩短内容后再添加。'); return false }
    setError(''); setNotice(''); onChange(serialized); return true
  }
  if (!records) return <CocLongTextField label={`${definition.title}（原始记录）`} value={value} onChange={onChange}
    draftKey={`${kind}:raw`} drawerDraft={drawerDraft} />

  function addFromLibrary(entry: CocLibraryEntry) {
    const snapshot = Object.fromEntries(definition.fields.flatMap(([key]) => entry.data[key] ? [[key, entry.data[key]]] : []))
    if (!records || !save([...records, { ...snapshot, id: crypto.randomUUID() }])) {
      throw new Error('这组卡面记录已达到保存容量，请先缩短或移除现有记录。')
    }
    setNotice(`已将「${entry.data.name}」加入当前草稿。请保存角色卡。`)
  }

  return <div className="coc-record-list">
    {records.map((record, index) => <fieldset className="coc-detail-record" key={record.id}>
      <legend>{record[definition.name]?.trim() || `未命名${definition.title}`}</legend>
      <div className="coc-detail-grid">{(definition.fields as readonly CocRecordField[]).map(([key, label, long]) => {
        const change = (next: string) => save(records.map((item, position) => position === index ? { ...item, [key]: next } : item))
        const contentBudget = Math.max(record[key]?.length ?? 0, 4000 - JSON.stringify(records).length + (record[key]?.length ?? 0))
        return long ? <CocLongTextField key={key} label={label} value={record[key] ?? ''} maxLength={Math.min(4000, contentBudget)} onChange={change}
          draftKey={`${kind}:${record.id}:${key}`} drawerDraft={drawerDraft} />
          : <label key={key}><span>{label}</span><input value={record[key] ?? ''} maxLength={1000} onChange={event => change(event.target.value)} /></label>
      })}</div>
      <button type="button" className="coc-record-remove" aria-label={`移除${record[definition.name]?.trim() || definition.title}`}
        onClick={() => save(records.filter((_, position) => position !== index))}>移除{definition.title}</button>
    </fieldset>)}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="muted" role="status">{notice}</p>}
    <div className="personal-card-actions">
      <button type="button" onClick={() => save([...records, { id: crypto.randomUUID(), name: '' }])}>添加{definition.title}</button>
      {libraryKind && <button ref={pickerButton} type="button" className="button subtle" aria-haspopup="dialog" onClick={() => { setError(''); setPicking(true) }}>
        从资料库加入{cocLibraryKinds[libraryKind].name}
      </button>}
    </div>
    {libraryKind && picking && createPortal(<Suspense fallback={<p role="status">正在打开个人资料库…</p>}>
      <CocLibraryPicker kind={libraryKind} onAdd={addFromLibrary} onClose={closePicker} />
    </Suspense>, document.body)}
  </div>
}

const assetKeys = [['asset_transport', '交通工具估值'], ['asset_home', '住所估值'], ['asset_luxuries', '奢侈品估值'], ['asset_securities', '股票或证券估值'], ['asset_other', '其他资产估值']]
const amountFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })

function financeFields(values: SheetValues) {
  const credit = Number(values.credit_rating || 0)
  const tierIndex = !Number.isFinite(credit) || credit < 0 || credit > 99 ? -1 : credit === 0 ? 0 : credit < 10 ? 1 : credit < 50 ? 2 : credit < 90 ? 3 : credit < 99 ? 4 : 5
  const financialTiers = [
    ['身无分文', 0.5, 0, 100, 0], ['拮据', 1, 10, 100, 1000], ['标准', 2, 50, 200, 5000],
    ['小康', 5, 500, 500, 40000], ['富裕', 20, 2000, 3000, 250000], ['富豪', 50000, 5000000, 1000000, 1000000000],
  ] as const
  const tier = financialTiers.find((_, index) => index === tierIndex)
  const period = /192\d/.test(values.era ?? '') ? { index: 1 as const, currency: '美元' }
    : /现代|modern/i.test(values.era ?? '') ? { index: 3 as const, currency: '人民币' } : undefined
  const multiplier = tierIndex > 0 && tierIndex < 5 ? credit : 1
  const referenceCash = tier && period ? tier[period.index] * multiplier : undefined
  const referenceAssets = tier && period ? Number(tier[period.index + 1]) * multiplier : undefined
  const totalAssets = assetKeys.reduce((sum, [key]) => { const value = Number(values[key]); return sum + (Number.isFinite(value) && value >= 0 ? value : 0) }, 0)
  const money = (value: number) => amountFormat.format(value)
  const suffix = tierIndex === 5 ? '+' : ''
  return {
    living: tier?.[0],
    referenceCash: referenceCash === undefined ? undefined : `${money(referenceCash)} ${period?.currency}`,
    referenceAssets: referenceAssets === undefined ? undefined : `${money(referenceAssets)}${suffix} ${period?.currency}`,
    totalAssets: money(totalAssets),
    remaining: referenceAssets === undefined ? undefined : `${money(referenceAssets - totalAssets)}${suffix}`,
  }
}

export function CocCardDetails({ values, updateValue, drawerDraft }: {
  values: SheetValues; updateValue: ChangeValue; drawerDraft?: DrawerDraftControl
}) {
  function text(key: string, label: string) {
    return <CocLongTextField key={key} label={label} value={values[key] ?? ''} onChange={value => updateValue(key, value)}
      draftKey={key} drawerDraft={drawerDraft} />
  }
  function input(key: string, label: string, numeric = false, integer = false) {
    return <label key={key}><span>{label}</span><input type={numeric ? 'number' : 'text'} min={numeric ? 0 : undefined}
      step={numeric ? integer ? 1 : 'any' : undefined} maxLength={4000} value={values[key] ?? ''} onChange={event => updateValue(key, event.target.value)} /></label>
  }
  function records(kind: CocRecordKind) {
    const key = cocRecordField(kind)
    return <RecordEditor kind={kind} value={values[key] ?? ''} onChange={value => updateValue(key, value)} drawerDraft={drawerDraft} />
  }
  const derived = calculateCocDerivedValues(values)
  const finance = financeFields(values)
  return <section className="coc-card-details" aria-label="装备、资产与经历">
    <div className="coc-builder-title"><h3>装备与资产</h3><CocTutorialButton topic="details" /></div>
    <dl className="coc-detail-facts"><div><dt>信用评级</dt><dd>{values.credit_rating || '0'}%</dd></div><div><dt>生活水平</dt><dd>{finance.living ?? '—'}</dd></div>
      <div><dt>伤害加值</dt><dd>{derived.damageBonus ?? '—'}</dd></div><div><dt>体格</dt><dd>{derived.build ?? '—'}</dd></div><div><dt>闪避</dt><dd>{values.dodge || (derived.dodgeBase ?? '—')}%</dd></div></dl>
    <dl className="coc-detail-facts"><div><dt>参考现金</dt><dd>{finance.referenceCash ?? '—'}</dd></div>
      <div><dt>参考资产</dt><dd>{finance.referenceAssets ?? '—'}</dd></div></dl>
    <div className="coc-detail-grid">{input('cash', '起始现金')}{input('spending_level', '日常开销')}{input('currency', '货币单位')}{input('exchange_rate', '自定义汇率（每 1 美元折合）', true)}
      {text('assets', '资产与财产')}{text('equipment', '随身装备与物品')}</div>
    <details><summary>其他资产及随身物品明细</summary><div className="coc-detail-grid">{assetKeys.map(([key, label]) => input(key, label, true))}</div>
      <dl className="coc-detail-facts"><div><dt>资产合计</dt><dd>{finance.totalAssets}</dd></div><div><dt>剩余资产值</dt><dd>{finance.remaining ?? '—'}</dd></div></dl>
      <p className="coc-detail-hint">参考金额按 1920 年代美元或现代人民币计算；其他时代可自行填写金额、币种及汇率。</p>{records('item')}</details>
    <details><summary>战斗与武器</summary>{text('weapons', '武器记录')}<div className="coc-detail-grid">{input('ammo_initial', '起始弹药', true, true)}</div><p className="coc-detail-hint">徒手斗殴基础伤害 1D3 + DB；枪械通常不加 DB。可手动补充武器与战斗记录。</p>{records('combat')}</details>
    <details><summary>护甲（可选）</summary><div className="coc-detail-grid">{input('armor_type', '护甲类型')}{input('armor_base', '基础护甲值', true, true)}{input('armor_coverage', '护甲覆盖部位')}</div></details>
    <section className="coc-detail-block"><h4>神话相关</h4><div className="coc-detail-grid">{text('tomes_spells', '神话典籍、法术与研究')}{text('mythos_effects', '神话知识与长期影响')}{text('strange_encounters', '神话接触与奇异经历')}</div>{records('mythos')}</section>
    <section className="coc-detail-block"><h4>法术一览</h4>{records('spell')}</section>
    <details><summary>背景与经历</summary><div className="coc-detail-grid">
      {([['personal_description', '形象描述'], ['ideology_beliefs', '思想与信念'], ['significant_people', '重要之人'], ['meaningful_locations', '重要之地'], ['treasured_possessions', '宝贵之物'], ['traits', '特质'], ['key_connection', '关键背景联系'], ['injuries_scars', '伤口与疤痕'], ['phobias_manias', '恐惧症与躁狂症'], ['story_notes', '个人故事与成长记录']]).map(([key, label]) => text(key, label))}
    </div></details>
    <details><summary>调查员经历与成长</summary>{records('experience')}</details>
    <details><summary>调查员伙伴</summary>{text('fellow_investigators', '伙伴与关系')}{records('companion')}</details>
  </section>
}

/** Extra saved fields for the existing reader; legacy template fields stay in their original groups. */
export function cocDetailReaderGroups(values: SheetValues): { title: string; fields: { label: string; value: string }[] }[] {
  const finance = financeFields(values)
  const financeSummary = [['生活水平', finance.living], ['参考现金', finance.referenceCash], ['参考资产', finance.referenceAssets],
    ['资产合计', assetKeys.some(([key]) => values[key]?.trim()) ? finance.totalAssets : undefined], ['剩余资产值', finance.remaining]]
    .flatMap(([label, value]) => label && value ? [{ label, value }] : [])
  const fields = ([['currency', '货币单位'], ['exchange_rate', '自定义汇率'], ...assetKeys, ['armor_type', '护甲类型'], ['armor_base', '基础护甲值'], ['armor_coverage', '护甲覆盖部位'], ['ammo_initial', '起始弹药']])
    .flatMap(([key, label]) => values[key]?.trim() ? [{ label, value: values[key] }] : [])
  const groups = [{ title: '补充装备与资产', fields: [...fields, ...financeSummary] }]
  for (const kind of Object.keys(recordDefinitions) as CocRecordKind[]) {
    const definition = recordDefinitions[kind]
    const raw = values[cocRecordField(kind)]
    if (!raw) continue
    const records = readRecords(raw)
    groups.push({ title: definition.title, fields: records ? records.map(record => ({
      label: record[definition.name]?.trim() || `未命名${definition.title}`,
      value: (definition.fields as readonly CocRecordField[]).filter(([key]) => key !== definition.name && record[key]?.trim())
        .map(([key, label]) => `${label}：${record[key]}`).join('\n') || '未填写详情',
    })) : [{ label: definition.title, value: raw }] })
  }
  if (values.mythos_effects?.trim()) {
    const field = { label: '神话知识与长期影响', value: values.mythos_effects }
    const mythos = groups.find(group => group.title === recordDefinitions.mythos.title)
    if (mythos) mythos.fields.unshift(field)
    else groups.push({ title: '神话相关', fields: [field] })
  }
  return groups.filter(group => group.fields.length)
}
