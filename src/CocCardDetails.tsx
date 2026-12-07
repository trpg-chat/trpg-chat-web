import { assetKeys, financeFields } from './cocFinances'
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { SheetValues } from './characterSheetTypes'
import type { DrawerDraftControl } from './CharacterCardDraft'
import { CocTutorialButton } from './CocCharacterTutorial'
import { calculateCocDerivedValues, cocPortraitMaxLength } from './cocCharacterSheet'
import { cocCharacterCreation } from './cocCharacterCreation'
import { cocExperiencePacks } from './cocExperiencePacks'
import { CocParameterEditor } from './CocParameterEditor'
import { cocRecordParameter, cocRollParametersField, describeCocRollParameter, encodeCocRollParameters,
  isCocParameterField, readCocRollParameters, resolveCocCheck, updateCocRecordParameter } from './cocRollParameters'
import { cocRollSkillContext, inferCocWeaponChance } from './cocRollSkillContext'
import { CocPackUsageBadge, cocPackOrigin, cocPackUsage, cocPackUsageLabels, type CocPackSelection, type CocPackUsage } from './CocPackUsage'
import { cocLibraryKinds, cocRecordDefinitions as recordDefinitions, cocRecordField, readCocRecords as readRecords, type CocDetailRecord,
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
      onClick={() => {
        setDraft(value)
        setApplyError('')
        setOpen(true)
      }}>
      <span className={value.trim() ? '' : 'coc-empty'}>{value.trim().replace(/\s+/g, ' ') || '未填写'}</span><small>编辑</small>
    </button>
    {open && createPortal(<dialog ref={dialog} className="coc-text-drawer" aria-labelledby={heading}
      onCancel={event => {
        event.preventDefault()
        close()
      }}>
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

export function CocPortraitField({ value, onChange, maxLength = cocPortraitMaxLength, placeholderInitial }: {
  value: string; onChange: (value: string) => void; maxLength?: number; placeholderInitial?: string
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
      : !value && placeholderInitial ? <span className="coc-portrait-initial" aria-hidden="true">{placeholderInitial}</span>
      : <span>{value ? '图片无法显示' : '未上传肖像'}</span>}</div>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={async event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      const request = ++generation.current
      setBusy(true)
      setStatus('正在处理图片…')
      try {
        const result = await resizePortrait(file, maxLength)
        if (generation.current === request) {
          onChange(result)
          setFailedValue(null)
          setStatus('肖像已添加，保存角色卡后生效。')
        }
      } catch (error) {
        if (generation.current === request) setStatus(error instanceof Error ? error.message : '无法显示这张图片，请选择其他图片。')
      } finally { if (generation.current === request) setBusy(false) }
    }} />
    <div className="coc-detail-actions"><button type="button" title="支持 JPG、PNG、WebP、GIF，最大 10 MB"
      disabled={busy} onClick={() => input.current?.click()}>{value ? '更换肖像' : '上传肖像'}</button>
      {value && <button type="button" onClick={() => {
        generation.current += 1
        setBusy(false)
        onChange('')
        setStatus('已移除肖像。')
      }}>移除</button>}</div>
    <small role="status">{status}</small>
  </div>
}

const CocLibraryPicker = lazy(() => import('./CocLibraryPanel').then(module => ({ default: module.CocLibraryPicker })))
const libraryKindByRecord: Partial<Record<CocRecordKind, CocLibraryKind>> = { item: 'ITEM', combat: 'WEAPON', spell: 'SPELL' }
const linkableBackground = [
  ['personal_description', '形象描述'], ['ideology_beliefs', '思想与信念'], ['significant_people', '重要之人'],
  ['meaningful_locations', '重要之地'], ['treasured_possessions', '宝贵之物'], ['traits', '特质'],
] as const

export function cocKeyConnection(values: SheetValues): string {
  const selected = linkableBackground.find(([key]) => key === values.coc_key_connection_field)
  return selected && values[selected[0]]?.trim() ? `${selected[1]} · ${values[selected[0]]}` : values.key_connection ?? ''
}

function AttributeChanges({ value, onChange }: { value: string; onChange: (next: string) => boolean }) {
  const changes = readRecords(value)
  if (!changes) return <p>{value}</p>
  const update = (id: string, key: string, next: string) =>
    onChange(JSON.stringify(changes.map(change => change.id === id ? { ...change, [key]: next } : change)))
  return <div className="coc-record-list coc-attribute-changes">
    {changes.map((change, index) => <fieldset className="coc-detail-record" key={change.id}>
      <legend>属性变动 {index + 1}</legend>
      <div className="coc-detail-grid">
        <label><span>属性</span><select value={change.attribute} onChange={event => update(change.id, 'attribute', event.target.value)}>
          <option value="">选择属性</option>
          {cocCharacterCreation.abilities.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        {([['before', '变动前'], ['after', '变动后']] as const).map(([key, label]) =>
          <label key={key}><span>{label}</span><input type="number" min={1} max={999} step={1} value={change[key]}
            onChange={event => update(change.id, key, event.target.value)} /></label>)}
        <label><span>变动原因</span><input maxLength={200} value={change.reason} onChange={event => update(change.id, 'reason', event.target.value)} /></label>
      </div>
      <button type="button" className="coc-record-remove" onClick={() => {
        const remaining = changes.filter(item => item.id !== change.id)
        onChange(remaining.length ? JSON.stringify(remaining) : '')
      }}>移除属性变动</button>
    </fieldset>)}
    <button type="button" onClick={() => onChange(JSON.stringify([...changes, {
      id: crypto.randomUUID(), attribute: '', before: '', after: '', reason: '',
    }]))}>添加属性变动</button>
  </div>
}

function RecordEditor({ kind, value, onChange, drawerDraft, rolls }: {
  kind: CocRecordKind; value: string; onChange: (value: string) => void; drawerDraft?: DrawerDraftControl
  rolls: ReturnType<typeof cocRollSkillContext>
}) {
  const definition = recordDefinitions[kind]
  const records = readRecords(value)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [picking, setPicking] = useState(false)
  const [experiencePack, setExperiencePack] = useState('')
  const pickerButton = useRef<HTMLButtonElement>(null)
  const libraryKind = libraryKindByRecord[kind]
  const addLabel = kind === 'combat' ? '添加武器' : `添加${definition.title}`

  function closePicker() {
    setPicking(false)
    requestAnimationFrame(() => pickerButton.current?.focus({ preventScroll: true }))
  }

  function save(next: CocDetailRecord[]) {
    const serialized = next.length ? JSON.stringify(next) : ''
    if (serialized.length > 4000) {
      setError('本组内容已达到保存容量，请缩短内容后再添加。')
      return false
    }
    setError('')
    setNotice('')
    onChange(serialized)
    return true
  }
  if (!records) return <CocLongTextField label={`${definition.title}（原始记录）`} value={value} onChange={onChange}
    draftKey={`${kind}:raw`} drawerDraft={drawerDraft} />

  function addFromLibrary(entry: CocLibraryEntry, selection?: CocPackSelection) {
    const snapshot = Object.fromEntries(definition.fields.flatMap(([key]) => entry.data[key] ? [[key, entry.data[key]]] : []))
    if (selection?.usage === 'DIRECT') {
      if (entry.data[cocRollParametersField]) snapshot[cocRollParametersField] = entry.data[cocRollParametersField]
    } else {
      const parameters = readCocRollParameters(entry.data[cocRollParametersField])
      for (const [field] of definition.fields) {
        if (!isCocParameterField(field)) continue
        const parsed = parameters[field] ?? cocRecordParameter(entry.data, field)
        if (parsed) parameters[field] = parsed
      }
      if (kind === 'combat' && !snapshot.chance && !parameters.chance) {
        const inferred = inferCocWeaponChance(snapshot.skill, rolls.options)
        if (inferred) {
          parameters.chance = inferred
          snapshot.chance = describeCocRollParameter('chance', inferred, rolls.context)
        }
      }
      const encoded = encodeCocRollParameters(parameters)
      if (encoded) snapshot[cocRollParametersField] = encoded
    }
    if (selection) Object.assign(snapshot, cocPackOrigin(entry, selection))
    if (!records || !save([...records, { ...snapshot, id: crypto.randomUUID() }])) {
      throw new Error('这组卡面记录已达到保存容量，请先缩短或移除现有记录。')
    }
    setNotice(selection ? `已${cocPackUsageLabels[selection.usage]}「${entry.data.name}」。请保存角色卡。`
      : `已将「${entry.data.name}」加入当前草稿。请保存角色卡。`)
  }

  return <div className="coc-record-list">
    {records.map((record, index) => {
      const usage = cocPackUsage(record)
      return <fieldset className="coc-detail-record" key={record.id}>
      <legend>{record[definition.name]?.trim() || `未命名${definition.title}`} {usage && <CocPackUsageBadge usage={usage} />}</legend>
      {usage && <p className="coc-detail-hint">{record.pack_name}{record.pack_entry_name !== record.name ? ` · 原条目 ${record.pack_entry_name}` : ''}
        {usage === 'DIRECT' ? ' · 原版信息只读' : ''}</p>}
      {usage === 'DIRECT' ? <dl className="coc-detail-facts coc-pack-locked-fields">
        {recordDisplayFields(kind, record, rolls).map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl> : <div className="coc-detail-grid">{(definition.fields as readonly CocRecordField[]).map(([key, label, long, numeric]) => {
        if (isCocParameterField(key)) {
          const configured = cocRecordParameter(record, key)
          const inferred = key === 'chance' && !Object.hasOwn(record, key) ? inferCocWeaponChance(record.skill, rolls.options) : undefined
          return <CocParameterEditor key={key} field={key} label={label} value={configured ?? inferred} legacy={record[key]}
            context={rolls.context} skills={rolls.options}
            apply={parameter => save(records.map((item, position) => position === index
              ? updateCocRecordParameter(item, key, parameter, rolls.context) : item))} />
        }
        const change = (next: string) => save(records.map((item, position) => position === index ? { ...item, [key]: next } : item))
        const contentBudget = Math.max(record[key]?.length ?? 0, 4000 - JSON.stringify(records).length + (record[key]?.length ?? 0))
        return long ? <CocLongTextField key={key} label={label} value={record[key] ?? ''} maxLength={Math.min(4000, contentBudget)} onChange={change}
          draftKey={`${kind}:${record.id}:${key}`} drawerDraft={drawerDraft} />
          : <label key={key}><span>{label}</span><input type={numeric ? 'number' : 'text'} min={numeric ? 0 : undefined}
            step={numeric ? 1 : undefined} value={record[key] ?? ''} maxLength={1000} onChange={event => change(event.target.value)} /></label>
      })}</div>}
      {kind === 'experience' && <>
        {record.pack && <p className="coc-detail-hint">来源 · 《调查员手册》英文版第 61–62 页</p>}
        <AttributeChanges value={record.attribute_changes ?? ''} onChange={attribute_changes =>
          save(records.map((item, position) => position === index ? { ...item, attribute_changes } : item))} />
      </>}
      <button type="button" className="coc-record-remove" aria-label={`移除${record[definition.name]?.trim() || definition.title}`}
        onClick={() => save(records.filter((_, position) => position !== index))}>移除{definition.title}</button>
    </fieldset>})}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="muted" role="status">{notice}</p>}
    {kind === 'experience' && !records.some(record => record.pack) && <details>
      <summary>查看可选经历包</summary>
      <p className="coc-detail-hint">《调查员手册》英文版第 61–62 页。经守秘人同意可采用一种，具体条件、点数与理智变化按书页和本团裁定填写。</p>
      <label className="field"><span>经历包</span><select value={experiencePack} onChange={event => setExperiencePack(event.target.value)}>
        <option value="">选择经历包</option>
        {cocExperiencePacks.map(pack => <option value={pack.id} key={pack.id}>{pack.name}</option>)}
      </select></label>
      {cocExperiencePacks.filter(pack => pack.id === experiencePack).map(pack => <div key={pack.id} className="coc-record-list">
        <p>{pack.eligibility}</p><p>{pack.effect}</p>
        <button type="button" onClick={() => save([...records, { id: crypto.randomUUID(), name: pack.name, pack: pack.id }])}>加入经历记录</button>
      </div>)}
    </details>}
    <div className="personal-card-actions">
      <button type="button" onClick={() => save([...records, { id: crypto.randomUUID(), name: '' }])}>{addLabel}</button>
      {libraryKind && <button ref={pickerButton} type="button" className="button subtle" aria-haspopup="dialog" onClick={() => {
        setError('')
        setPicking(true)
      }}>
        { `从扩展包选用${cocLibraryKinds[libraryKind].name}` }
      </button>}
    </div>
    {libraryKind && picking && createPortal(<Suspense fallback={<p role="status">正在打开扩展包…</p>}>
      <CocLibraryPicker kind={libraryKind} onAdd={addFromLibrary} onClose={closePicker} />
    </Suspense>, document.body)}
  </div>
}

export function CocCardDetails({ values, updateValue, drawerDraft, rollValues = values }: {
  values: SheetValues; updateValue: ChangeValue; drawerDraft?: DrawerDraftControl; rollValues?: SheetValues
}) {
  const [legacyArmor] = useState(() => Boolean(values.armor_type || values.armor_coverage))
  const rolls = cocRollSkillContext(rollValues)
  function text(key: string, label: string) {
    return <CocLongTextField key={key} label={label} value={values[key] ?? ''} onChange={value => {
      if (!value.trim() && values.coc_key_connection_field === key) updateValue('coc_key_connection_field', '')
      updateValue(key, value)
    }}
      draftKey={key} drawerDraft={drawerDraft} />
  }
  function input(key: string, label: string, numeric = false, integer = false) {
    return <label key={key}><span>{label}</span><input type={numeric ? 'number' : 'text'} min={numeric ? 0 : undefined}
      step={numeric ? integer ? 1 : 'any' : undefined} maxLength={4000} value={values[key] ?? ''} onChange={event => updateValue(key, event.target.value)} /></label>
  }
  function records(kind: CocRecordKind) {
    const key = cocRecordField(kind)
    return <RecordEditor kind={kind} value={values[key] ?? ''} onChange={value => updateValue(key, value)} drawerDraft={drawerDraft} rolls={rolls} />
  }
  const derived = calculateCocDerivedValues(values)
  const finance = financeFields(values)
  return <section className="coc-card-details" aria-label="装备、资产与经历">
    <div className="coc-builder-title"><h2>装备与资产</h2><CocTutorialButton topic="details" /></div>
    <dl className="coc-detail-facts"><div><dt>信用评级</dt><dd>{values.credit_rating || '0'}%</dd></div><div><dt>生活水平</dt><dd>{finance.living ?? '—'}</dd></div>
      <div><dt>伤害加值</dt><dd>{derived.damageBonus ?? '—'}</dd></div><div><dt>体格</dt><dd>{derived.build ?? '—'}</dd></div><div><dt>闪避</dt><dd>{values.dodge || (derived.dodgeBase ?? '—')}%</dd></div></dl>
    <dl className="coc-detail-facts"><div><dt>参考现金</dt><dd aria-live="polite">{finance.referenceCash ?? <small>{finance.referenceCashHint}</small>}</dd></div>
      <div><dt>参考资产</dt><dd>{finance.referenceAssets ?? '—'}</dd></div><div><dt>参考日常开销</dt><dd>{finance.referenceSpending ?? '—'}</dd></div></dl>
    <div className="coc-detail-grid">{input('cash', '起始现金')}{input('spending_level', '日常开销')}{input('currency', '货币单位')}{input('exchange_rate', '自定义汇率（每 1 美元折合）', true)}
      {text('assets', '资产与财产')}{text('equipment', '随身装备与物品')}</div>
    <details><summary>其他资产及随身物品明细</summary><div className="coc-detail-grid">{assetKeys.map(([key, label]) => input(key, label, true))}</div>
      <dl className="coc-detail-facts"><div><dt>资产合计</dt><dd>{finance.totalAssets}</dd></div><div><dt>剩余资产值</dt><dd>{finance.remaining ?? '—'}</dd></div></dl>
      <p className="coc-detail-hint">1920 年代和现代参考金额取自《守秘人规则书》第 47 页，原表单位为美元。使用其他币种时，可填写每 1 美元兑换的卡面币种数量以换算参考值；未填汇率时仅显示美元参考。</p>{records('item')}</details>
    <details><summary>战斗与武器</summary>{text('weapons', '武器记录')}<div className="coc-detail-grid">{input('ammo_initial', '起始弹药', true, true)}</div><p className="coc-detail-hint">徒手斗殴基础伤害 1D3 + DB；枪械通常不加 DB。可手动补充武器与战斗记录。</p>{records('combat')}</details>
    <details><summary>护甲（可选）</summary>
      {legacyArmor && <fieldset className="coc-detail-record"><legend>原护甲记录</legend><div className="coc-detail-grid">
        {input('armor_type', '护甲类型')}{input('armor_coverage', '护甲覆盖部位')}
      </div></fieldset>}
      {records('armor')}
      <div className="coc-detail-grid">{input('armor_base', '团内起始护甲值', true, true)}</div>
      <p className="coc-detail-hint">按守秘人裁定填写团内起始护甲值。装备清单中的护甲值各自记录。</p>
    </details>
    <section className="coc-detail-block"><h4>神话相关</h4><div className="coc-detail-grid">{text('tomes_spells', '神话典籍、法术与研究')}{text('mythos_effects', '神话知识与长期影响')}{text('strange_encounters', '神话接触与奇异经历')}</div>{records('mythos')}</section>
    <section className="coc-detail-block"><h4>法术一览</h4>{records('spell')}</section>
    <details><summary>背景与经历</summary><div className="coc-detail-grid">
      {linkableBackground.map(([key, label]) => {
        const selected = values.coc_key_connection_field === key
        return <div className="coc-background-entry" key={key}>
          {text(key, label)}
          <label><input type="checkbox" checked={selected} disabled={!selected && !values[key]?.trim()}
            onChange={event => updateValue('coc_key_connection_field', event.target.checked ? key : '')} />
            <span>{label}为关键背景联系</span>
          </label>
        </div>
      })}
      {text('key_connection', values.coc_key_connection_field ? '另填的关键背景联系（备选）' : '关键背景联系')}
      {([['injuries_scars', '伤口与疤痕'], ['phobias_manias', '恐惧症与躁狂症'], ['story_notes', '个人故事与成长记录']]).map(([key, label]) => text(key, label))}
    </div></details>
    <details><summary>调查员经历与成长</summary>{records('experience')}</details>
    <details><summary>调查员伙伴</summary>{text('fellow_investigators', '伙伴与关系')}{records('companion')}</details>
  </section>
}

export interface CocDetailReaderField { label: string; value: string; packUsage?: CocPackUsage }
export interface CocDetailReaderGroup { title: string; fields: CocDetailReaderField[]; section: 'equipment' | 'story' }

function recordDisplayFields(kind: CocRecordKind, record: CocDetailRecord, rolls: ReturnType<typeof cocRollSkillContext>) {
  const definition = recordDefinitions[kind]
  return (definition.fields as readonly CocRecordField[]).flatMap(([key, label]) => {
    if (key === definition.name) return []
    const parameter = key === 'chance'
      ? cocRecordParameter(record, key) ?? (!Object.hasOwn(record, key) ? inferCocWeaponChance(record.skill, rolls.options) : undefined)
      : undefined
    const threshold = resolveCocCheck(parameter, rolls.context)
    const display = parameter ? describeCocRollParameter('chance', parameter, rolls.context) : record[key]
    const current = !threshold || parameter?.[0].mode === 'fixed' ? display : `${display} = ${threshold.regular}`
    return current?.trim() ? [{ label, value: current }] : []
  })
}

/** Extra saved fields for the existing reader; legacy template fields stay in their original groups. */
export function cocDetailReaderGroups(values: SheetValues): CocDetailReaderGroup[] {
  const rolls = cocRollSkillContext(values)
  const finance = financeFields(values)
  const financeSummary = [['生活水平', finance.living], ['参考现金', finance.referenceCash], ['参考资产', finance.referenceAssets], ['参考日常开销', finance.referenceSpending],
    ['资产合计', assetKeys.some(([key]) => values[key]?.trim()) ? finance.totalAssets : undefined], ['剩余资产值', finance.remaining]]
    .flatMap(([label, value]) => label && value ? [{ label, value }] : [])
  const fields = ([['currency', '货币单位'], ['exchange_rate', '自定义汇率'], ...assetKeys, ['armor_type', '护甲类型'], ['armor_base', '基础护甲值'], ['armor_coverage', '护甲覆盖部位'], ['ammo_initial', '起始弹药']])
    .flatMap(([key, label]) => values[key]?.trim() ? [{ label, value: values[key] }] : [])
  const groups: CocDetailReaderGroup[] = [{ title: '补充装备与资产', fields: [...fields, ...financeSummary], section: 'equipment' }]
  for (const kind of Object.keys(recordDefinitions) as CocRecordKind[]) {
    const definition = recordDefinitions[kind]
    const raw = values[cocRecordField(kind)]
    if (!raw) continue
    const records = readRecords(raw)
    groups.push({ title: definition.title, section: kind === 'item' || kind === 'combat' ? 'equipment' : 'story', fields: records ? records.map(record => ({
      label: record[definition.name]?.trim() || `未命名${definition.title}`,
      packUsage: cocPackUsage(record),
      value: [
        ...(cocPackUsage(record) && record.pack_name ? [
          `扩展包：${record.pack_name}${record.pack_entry_name !== record.name ? ` · 原条目 ${record.pack_entry_name}` : ''}`,
        ] : []),
        ...recordDisplayFields(kind, record, rolls).map(({ label, value }) => `${label}：${value}`),
        ...(kind === 'experience' && record.attribute_changes ? (readRecords(record.attribute_changes)?.map(change => {
          const attribute = cocCharacterCreation.abilities.find(item => item.key === change.attribute)?.label ?? '待填写属性'
          return `${attribute}：${change.before || '—'} → ${change.after || '—'}${change.reason ? `（${change.reason}）` : ''}`
        }) ?? [record.attribute_changes]) : []),
      ].join('\n') || '未填写详情',
    })) : [{ label: definition.title, value: raw }] })
  }
  if (values.mythos_effects?.trim()) {
    const field = { label: '神话知识与长期影响', value: values.mythos_effects }
    const mythos = groups.find(group => group.title === recordDefinitions.mythos.title)
    if (mythos) mythos.fields.unshift(field)
    else groups.push({ title: '神话相关', fields: [field], section: 'story' })
  }
  return groups.filter(group => group.fields.length)
}
