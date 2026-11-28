import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { api, ApiError, describeError } from './api'
import type { CharacterTemplate, SheetField, SheetSection, SheetValues } from './characterSheetTypes'
import { cocCharacterSheet } from './cocCharacterSheet'
import { dndCharacterSheet } from './dndCharacterSheet'
import { dndCharacterCreation } from './dndCharacterCreation'
import { CharacterCreationTools } from './CharacterCreationTools'
import { CharacterCardImport, downloadCocCharacter } from './CharacterCardTransfer'
import { CocCardEditor } from './CocCardEditor'
import { CocTutorialButton } from './CocCharacterTutorial'
import { ActionForm, ErrorText, Field, formValue } from './ui'
import './PersonalCharacters.css'

const templates = { COC7: cocCharacterSheet, DND2024: dndCharacterSheet }
const CocLibraryPanel = lazy(() => import('./CocLibraryPanel'))
type BuiltinSystem = keyof typeof templates

export interface PersonalCard {
  id: number
  name: string
  system: BuiltinSystem | 'CUSTOM'
  revision: number
  data: SheetValues
  shareToken?: string | null
  ruleName?: string
  fields?: { label: string; type: 'TEXT' | 'NUMBER' }[]
  values?: string[]
}

type View =
  | { kind: 'library' }
  | { kind: 'choose' }
  | { kind: 'import' }
  | { kind: 'coc-library' }
  | { kind: 'builtin'; system: BuiltinSystem; card?: PersonalCard }
  | { kind: 'custom'; card: PersonalCard }

export function PersonalCharacters({ initialCharacterId, onSaved }: {
  initialCharacterId: number | null
  onSaved: () => void
}) {
  const [cards, setCards] = useState<PersonalCard[] | null>(null)
  const [view, setView] = useState<View>({ kind: 'library' })
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [exportError, setExportError] = useState('')
  const linkedCard = useRef(initialCharacterId)

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [view.kind])

  useEffect(() => {
    const request = new AbortController()
    setError('')
    api<PersonalCard[]>('/characters', 'GET', undefined, request.signal).then(result => {
      if (request.signal.aborted) return
      setCards(result)
      if (linkedCard.current !== null) {
        const card = result.find(item => item.id === linkedCard.current)
        linkedCard.current = null
        if (card) open(card)
        else setNotice('找不到链接中的角色卡。')
      }
    }).catch(cause => {
      if (request.signal.aborted) return
      setCards(null)
      setError(cause instanceof ApiError && cause.status === 404 ? '当前服务版本尚未提供个人角色卡。' : describeError(cause))
    })
    return () => request.abort()
  }, [revision])

  function saved(card: PersonalCard, imported = false) {
    setCards(current => [card, ...(current ?? []).filter(item => item.id !== card.id)])
    setView(current => !imported || current.kind === 'import' ? { kind: 'library' } : current)
    setNotice(`${imported ? '已导入' : '已保存'}「${card.name}」`)
    if (imported) setRevision(current => current + 1)
    onSaved()
  }

  function open(card: PersonalCard) {
    setNotice('')
    setExportError('')
    setView(card.system === 'CUSTOM'
      ? { kind: 'custom', card }
      : { kind: 'builtin', system: card.system, card })
  }

  async function exportCard(card: PersonalCard) {
    setExportError('')
    try {
      await downloadCocCharacter(card)
    } catch (cause) {
      setExportError(`无法导出「${card.name}」。${describeError(cause)}请编辑并保存人物卡后重试。`)
    }
  }

  return (
    <div className="personal-card-library">
      {view.kind !== 'library' && <button type="button" className="button subtle personal-card-back"
        onClick={() => { setView({ kind: 'library' }); setRevision(current => current + 1) }}>返回角色卡列表</button>}
      {view.kind === 'library' && <>
        <p className="muted">角色卡默认仅自己可见。CoC 角色卡可通过链接分享。</p>
        {notice && <p role="status">{notice}</p>}
        <ErrorText error={error} />
        <ErrorText error={exportError} />
        {error && <button type="button" className="button subtle" onClick={() => setRevision(current => current + 1)}>重试</button>}
        {!cards && !error && <p className="muted" role="status">正在读取角色卡…</p>}
        {cards && <>
          <div className="personal-card-template-options">
            <button type="button" className="button primary" onClick={() => { setNotice(''); setView({ kind: 'choose' }) }}>创建角色卡</button>
            <button type="button" className="button subtle" onClick={() => { setNotice(''); setView({ kind: 'import' }) }}>导入 CoC 人物卡</button>
            <button type="button" className="button subtle" onClick={() => { setNotice(''); setView({ kind: 'coc-library' }) }}>CoC 个人资料库</button>
            <CocTutorialButton />
          </div>
          {!cards.length && <p className="muted">还没有角色卡。</p>}
          {cards.length > 0 && <ul className="personal-card-list">
            {cards.map(card => <li key={card.id}>
              <div><strong>{card.name}</strong><p className="muted">{card.system === 'CUSTOM' ? `${card.ruleName || '自定义规则'} · 历史自定义卡 · 只读` : templates[card.system].title}{card.shareToken && ' · 已分享'}</p></div>
              <div className="personal-card-actions">
                <button type="button" className="button subtle" aria-label={`${card.system === 'CUSTOM' ? '查看' : '编辑'}角色卡 ${card.name}`}
                  onClick={() => open(card)}>{card.system === 'CUSTOM' ? '查看' : '编辑'}</button>
                {card.system === 'COC7' && <button type="button" className="button subtle" aria-label={`导出角色卡 ${card.name}`}
                  onClick={() => void exportCard(card)}>导出</button>}
              </div>
            </li>)}
          </ul>}
        </>}
      </>}
      {view.kind === 'import' && <CharacterCardImport onImported={card => saved(card, true)} />}
      {view.kind === 'coc-library' && <Suspense fallback={<p role="status" className="muted">正在打开个人资料库…</p>}>
        <CocLibraryPanel />
      </Suspense>}
      {view.kind === 'choose' && <section className="personal-card-library" aria-label="角色卡模板">
        <h3>选择规则模板</h3>
        <div className="personal-card-template-options">
          <button type="button" className="button primary" onClick={() => setView({ kind: 'builtin', system: 'COC7' })}>{templates.COC7.title}</button>
          <button type="button" className="button primary" onClick={() => setView({ kind: 'builtin', system: 'DND2024' })}>{templates.DND2024.title}</button>
        </div>
      </section>}
      {view.kind === 'builtin' && (view.system === 'COC7'
        ? <CocCardEditor key={view.card?.id ?? view.system} card={view.card} saved={saved} />
        : <DndCardEditor key={view.card?.id ?? view.system} card={view.card} saved={saved} />)}
      {view.kind === 'custom' && <LegacyCard card={view.card} />}
    </div>
  )
}

function cardValues(template: CharacterTemplate, card?: PersonalCard) {
  const defaults = Object.fromEntries(template.sections.flatMap(section => section.fields.map(field => [field.key, field.defaultValue ?? ''])))
  return { ...defaults, ...card?.data }
}

function validNumber(value: string, field: SheetField) {
  if (!value) return true
  const number = Number(value)
  return Number.isSafeInteger(number) && (field.min === undefined || field.min <= number)
    && (field.max === undefined || number <= field.max)
}

function SheetFields({ section, values, update, className = '', showDetails = true }: {
  section: SheetSection
  values: SheetValues
  update: (key: string, value: string) => void
  className?: string
  showDetails?: boolean
}) {
  return <fieldset className={`personal-card-fields ${className}`}>
    <legend>{section.title}</legend>
    {section.fields.map(field => {
      const value = values[field.key] ?? ''
      const change = (next: string) => update(field.key, next)
      const detail = showDetails ? field.detail?.(values) : undefined
      return <div className={field.kind === 'textarea' ? 'personal-card-long-field' : undefined} key={field.key}>
        <Field label={field.label}>
          {field.kind === 'select'
            ? <select value={value} onChange={event => change(event.target.value)}>{field.options?.map(option =>
              <option key={option.value} value={option.value}>{option.label}</option>)}</select>
            : field.kind === 'textarea'
              ? <textarea value={value} onChange={event => change(event.target.value)} maxLength={4000} rows={3} />
              : <input type={field.kind === 'number' ? 'number' : 'text'} value={value}
                min={field.min} max={field.max} step={field.kind === 'number' ? 1 : undefined}
                maxLength={4000} onChange={event => change(event.target.value)} />}
        </Field>
        {detail && <p className="muted personal-card-field-detail">{detail}</p>}
      </div>
    })}
  </fieldset>
}

function DndCardEditor({ card, saved }: { card?: PersonalCard; saved: (card: PersonalCard) => void }) {
  const template = dndCharacterSheet
  const selectableSections = template.sections
  const [section, setSection] = useState(0)
  const [values, setValues] = useState(() => cardValues(template, card))
  const [prefill, setPrefill] = useState<SheetValues | null>(null)
  const sectionId = useId()
  const sectionNavigation = useRef<HTMLDivElement>(null)
  const sectionPicker = useRef<HTMLSelectElement>(null)
  const metrics = template.metrics(values).filter(metric => metric.value && metric.value !== '—')
  const currentSection = selectableSections[section]

  useEffect(() => {
    if (!prefill) return
    sectionPicker.current?.focus({ preventScroll: true })
    sectionNavigation.current?.scrollIntoView({ block: 'start' })
  }, [prefill])

  function applyPrefill(patch: SheetValues) {
    const firstChanged = selectableSections.findIndex(page => page.fields.some(field => Object.hasOwn(patch, field.key)))
    if (!currentSection?.fields.some(field => Object.hasOwn(patch, field.key)) && firstChanged !== -1) setSection(firstChanged)
    setValues(current => ({ ...current, ...patch }))
    setPrefill(patch)
  }

  function updateValue(key: string, value: string) {
    setValues(current => ({ ...current, [key]: value }))
  }

  async function saveCard(form: FormData) {
    const data = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]))
    for (const [index, page] of selectableSections.entries()) {
      for (const field of page.fields) {
        if (field.kind !== 'number' || !data[field.key]) continue
        if (!validNumber(data[field.key], field)) {
          setSection(index)
          throw new Error(`请输入范围内的整数作为「${field.label}」`)
        }
        data[field.key] = String(Number(data[field.key]))
      }
    }
    const result = await api<PersonalCard>(card ? `/characters/${card.id}` : '/characters', card ? 'PUT' : 'POST', {
      system: 'DND2024', name: formValue(form, 'name'), data, revision: card?.revision,
    })
    saved(result)
  }

  return <ActionForm submitLabel="保存角色卡" onDone={() => {}} onSubmit={saveCard}>
    <h3>{template.title}</h3>
    <p className="muted">当前生命、消耗与临时状态在团务的「场次状态」中记录。</p>
    <Field label="角色名称"><input name="name" autoComplete="off" required maxLength={80} defaultValue={card?.name} /></Field>
    <CharacterCreationTools creation={dndCharacterCreation} template={template} values={values} existing={Boolean(card)} onApply={applyPrefill} />
    {metrics.length > 0 && <dl className="personal-card-metrics" aria-label="自动计算的数值">
      {metrics.map(metric => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>)}
    </dl>}
        <div className="personal-card-section-navigation" ref={sectionNavigation}>
          <Field label="卡面分区"><select ref={sectionPicker} aria-label="卡面分区" aria-controls={sectionId}
            value={section} onChange={event => setSection(Number(event.target.value))}>
            {selectableSections.map((page, index) => <option key={page.title} value={index}>{page.title}</option>)}
          </select></Field>
          {prefill && <>
            <p role="status">已预填 {Object.keys(prefill).length} 项，保存后写入角色卡。</p>
            <nav className="personal-card-prefill-sections" aria-label="本次预填的分区">
              {selectableSections.map((page, index) => {
                const count = page.fields.filter(field => Object.hasOwn(prefill, field.key)).length
                return count > 0 && <button key={page.title} type="button" className="button subtle"
                  aria-pressed={section === index} aria-controls={sectionId} onClick={() => setSection(index)}>
                  {page.title} · {count} 项
                </button>
              })}
            </nav>
          </>}
        </div>
        <div id={sectionId} hidden={!currentSection}>
          {currentSection && <SheetFields key={currentSection.title} section={currentSection} values={values} update={updateValue} />}
        </div>
  </ActionForm>
}

function LegacyCard({ card }: { card: PersonalCard }) {
  return <section className="personal-card-library" aria-label="历史自定义角色卡">
    <h3>{card.name}</h3>
    <p className="muted">{card.ruleName || '自定义规则'} · 历史自定义卡 · 只读</p>
    <dl className="personal-card-legacy-values">
      {(card.fields ?? []).map((field, index) => <div key={index}>
        <dt>{field.label}</dt><dd>{card.values?.[index] || '—'}</dd>
      </div>)}
    </dl>
  </section>
}
