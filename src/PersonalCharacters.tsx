import { lazy, Suspense, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, BookOpenText, ChevronRight, ContactRound, Download, FileJson, Link2, LockKeyhole, Pencil, Plus } from 'lucide-react'
import { api, ApiError, describeError } from './api'
import type { CharacterTemplate, SheetField, SheetSection, SheetValues } from './characterSheetTypes'
import { cocCharacterSheet } from './cocCharacterSheet'
import { dndCharacterSheet } from './dndCharacterSheet'
import { dndCharacterCreation } from './dndCharacterCreation'
import { CharacterCreationTools } from './CharacterCreationTools'
import { draftSystemFromUrl, draftSystems, readCharacterDraft, setCharacterDraftUrl, useCharacterCardDraft, type DraftSession } from './CharacterCardDraft'
import { CocCardEditor } from './CocCardEditor'
import { CocTutorialButton } from './CocCharacterTutorial'
import { CocCharacterReader } from './SharedCocCharacter'
import { cocPackLinkToken } from './cocResourceGroups'
import { ActionForm, ErrorText, Field, formValue, Modal } from './ui'
import './PersonalCharacters.css'

const templates = { COC7: cocCharacterSheet, DND2024: dndCharacterSheet }
const CocLibraryPanel = lazy(() => import('./CocLibraryPanel'))
const CharacterCardImport = lazy(() => import('./CharacterCardTransfer').then(module => ({ default: module.CharacterCardImport })))
const CharacterCardExport = lazy(() => import('./CharacterCardTransfer').then(module => ({ default: module.CharacterCardExport })))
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
  | { kind: 'inspect'; card: PersonalCard }
  | { kind: 'coc-library' }
  | { kind: 'builtin'; system: BuiltinSystem; card?: PersonalCard; initialDraft?: DraftSession['initial'] }
  | { kind: 'custom'; card: PersonalCard }

export function PersonalCharacters({ userId, initialCharacterId, onSaved, onReturnToWorkspace }: {
  userId: number
  initialCharacterId: number | null
  onSaved: () => void
  onReturnToWorkspace: () => void
}) {
  const [cards, setCards] = useState<PersonalCard[] | null>(null)
  const [view, setView] = useState<View>(() => {
    if (cocPackLinkToken()) return { kind: 'coc-library' }
    const system = initialCharacterId === null ? draftSystemFromUrl() : undefined
    return system ? { kind: 'builtin', system, initialDraft: readCharacterDraft(userId, system) } : { kind: 'library' }
  })
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [transfer, setTransfer] = useState<{ kind: 'import' } | { kind: 'export'; card: PersonalCard } | null>(null)
  const transferTrigger = useRef<HTMLElement | null>(null)
  const stepTitle = useRef<HTMLHeadingElement>(null)
  const actionMenu = useRef<HTMLDetailsElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const linkedCard = useRef(initialCharacterId)

  useLayoutEffect(() => {
    setCharacterDraftUrl(view.kind === 'builtin' && !view.card ? view.system : undefined)
  }, [view])

  useEffect(() => {
    window.scrollTo({ top: 0 })
    if (view.kind === 'choose' || view.kind === 'inspect') stepTitle.current?.focus({ preventScroll: true })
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

  function remember(card: PersonalCard) {
    setCards(current => [card, ...(current ?? []).filter(item => item.id !== card.id)])
    onSaved()
  }

  function saved(card: PersonalCard) {
    remember(card)
    setView({ kind: 'library' })
    setNotice(`已保存「${card.name}」`)
  }

  function open(card: PersonalCard) {
    setNotice('')
    setView(card.system === 'CUSTOM'
      ? { kind: 'custom', card }
      : { kind: 'builtin', system: card.system, card })
  }

  function startDraft(system: BuiltinSystem) {
    setNotice('')
    setView({ kind: 'builtin', system, initialDraft: readCharacterDraft(userId, system) })
  }

  function discardDraft() {
    returnToLibrary()
    setNotice('已放弃本机草稿。')
  }

  const draft = view.kind === 'builtin' && !view.card
    ? { userId, system: view.system, initial: view.initialDraft, onDiscard: discardDraft }
    : undefined
  const availableDrafts = view.kind === 'library' || view.kind === 'choose'
    ? draftSystems.flatMap(system => {
        const stored = readCharacterDraft(userId, system)
        return stored ? [{ system, name: stored.content.name.trim() }] : []
      })
    : []

  function closeTransfer() {
    setTransfer(null)
    requestAnimationFrame(() => transferTrigger.current?.focus({ preventScroll: true }))
  }

  function returnToLibrary(refresh = false) {
    setTransfer(null)
    setView({ kind: 'library' })
    if (refresh) setRevision(current => current + 1)
    requestAnimationFrame(() => stepTitle.current?.focus({ preventScroll: true }))
  }

  function editFromTransfer(card: PersonalCard) {
    setTransfer(null)
    open(card)
    requestAnimationFrame(() => back.current?.focus({ preventScroll: true }))
  }

  const editingCoc = view.kind === 'builtin' && view.system === 'COC7'
  const returnButton = <button type="button" ref={back} className="button subtle personal-card-back"
    onClick={() => returnToLibrary(true)}>返回角色卡列表</button>
  const importButton = draft?.system === 'COC7' && <button type="button" className="button subtle" aria-haspopup="dialog" onClick={event => {
    transferTrigger.current = event.currentTarget
    setTransfer({ kind: 'import' })
  }}><FileJson size={16} aria-hidden="true" />从文件导入</button>

  return (
    <div className="personal-card-library">
      {view.kind !== 'library' && view.kind !== 'inspect' && !editingCoc && <div className="personal-card-navigation">{returnButton}</div>}
      {view.kind === 'library' && <>
        {notice && <p role="status">{notice}</p>}
        {availableDrafts.length > 0 && <section className="card-local-drafts" aria-label="本机草稿">
          <h3>本机草稿</h3>
          {availableDrafts.map(({ system, name }) => <div className="card-local-draft" key={system}>
            <div><strong>{name || '未命名角色卡'}</strong><p className="muted">{templates[system].title}</p></div>
            <button type="button" className="button subtle" aria-label={`继续填写 ${templates[system].title}`}
              onClick={() => startDraft(system)}>继续填写</button>
          </div>)}
        </section>}
        <ErrorText error={error} />
        {error && <button type="button" className="button subtle" onClick={() => setRevision(current => current + 1)}>重试</button>}
        {!cards && !error && <p className="muted" role="status">正在读取角色卡…</p>}
        {cards && <>
          <div className="card-shelf-toolbar">
            <h2 tabIndex={-1} ref={stepTitle}>已保存的角色卡 <span>{cards.length}</span></h2>
            <button type="button" className="button primary" onClick={() => {
              setNotice('')
              setView({ kind: 'choose' })
            }}>
              <Plus size={16} aria-hidden="true" />创建角色卡
            </button>
          </div>
          {!cards.length && <p className="card-shelf-empty muted">还没有角色卡。新建 CoC 调查员时也可以从文件导入。</p>}
          {cards.length > 0 && <ul className="personal-card-list">
            {cards.map(card => <li key={card.id}>
              <div className="card-shelf-identity"><ContactRound aria-hidden="true" size={22} />
                <div>{card.system === 'COC7'
                  ? <button type="button" className="card-shelf-name" aria-label={`查看角色卡 ${card.name}`} onClick={() => {
                      setNotice('')
                      setView({ kind: 'inspect', card })
                    }}><strong>{card.name}</strong><ChevronRight size={16} aria-hidden="true" /></button>
                  : <strong>{card.name}</strong>}<p className="muted">{card.system === 'CUSTOM'
                  ? `${card.ruleName || '自定义规则'} · 历史自定义卡 · 只读` : templates[card.system].title}</p></div>
              </div>
              <div className="personal-card-actions">
                <span className="card-shelf-access">{card.shareToken ? <Link2 size={14} aria-hidden="true" /> : <LockKeyhole size={14} aria-hidden="true" />}
                  {card.shareToken ? '已分享' : '仅自己可见'}</span>
                <button type="button" className="button subtle" aria-label={`${card.system === 'CUSTOM' ? '查看' : '编辑'}角色卡 ${card.name}`}
                  onClick={() => open(card)}>{card.system === 'CUSTOM' ? '查看' : '编辑'}</button>
              </div>
            </li>)}
          </ul>}
          <div className="card-shelf-tools">
            <button type="button" className="button subtle" onClick={() => {
              setNotice('')
              setView({ kind: 'coc-library' })
            }}>
              <BookOpenText size={16} aria-hidden="true" />CoC 扩展包
            </button>
            <CocTutorialButton />
          </div>
        </>}
      </>}
      {transfer && <Suspense fallback={<Modal title={transfer.kind === 'import' ? '导入 CoC 人物卡' : '导出 CoC 人物卡'} onClose={closeTransfer}>
        <p role="status" className="muted">正在打开文件工具…</p>
      </Modal>}>
        {transfer.kind === 'import'
          ? <CharacterCardImport cards={cards ?? []} onImported={card => {
            remember(card)
            setNotice(`已导入「${card.name}」`)
          }}
              onEdit={editFromTransfer} onClose={closeTransfer} onLibrary={returnToLibrary} />
          : <CharacterCardExport card={transfer.card} onClose={closeTransfer} onEdit={editFromTransfer} />}
      </Suspense>}
      {view.kind === 'coc-library' && <Suspense fallback={<p role="status" className="muted">正在打开扩展包…</p>}>
        <CocLibraryPanel />
      </Suspense>}
      {view.kind === 'choose' && <section className="personal-card-library" aria-label="创建角色卡">
        <h2 ref={stepTitle} tabIndex={-1}>选择创建方式</h2>
        <div className="card-create-options">
          {draftSystems.map(system => <button key={system} type="button" className="card-create-option"
            aria-label={templates[system].title} onClick={() => startDraft(system)}>
            <ContactRound size={22} aria-hidden="true" /><strong>{templates[system].title}</strong><small>{availableDrafts.some(item => item.system === system) ? '继续填写本机草稿' : '从空白模板填写'}</small>
          </button>)}
        </div>
      </section>}
      {view.kind === 'inspect' && <CocCharacterReader card={view.card} headingRef={stepTitle} mode="owner" navigation={<>
        <button type="button" className="button subtle" onClick={onReturnToWorkspace}><ArrowLeft size={16} aria-hidden="true" />返回工作区</button>
        {returnButton}
      </>} actions={
        <details ref={actionMenu} className="card-inspect-actions" onKeyDown={event => {
          if (event.key === 'Escape') {
            event.currentTarget.open = false
            event.currentTarget.querySelector('summary')?.focus()
          }
        }}>
          <summary>卡片操作</summary>
          <div className="personal-card-actions">
            <button type="button" className="button subtle" onClick={() => editFromTransfer(view.card)}>
              <Pencil size={15} aria-hidden="true" />编辑角色卡
            </button>
            <button type="button" className="button subtle" aria-haspopup="dialog" onClick={() => {
              const menu = actionMenu.current
              if (menu) {
                transferTrigger.current = menu.querySelector('summary')
                menu.open = false
              }
              setTransfer({ kind: 'export', card: view.card })
            }}><Download size={15} aria-hidden="true" />导出文件</button>
          </div>
        </details>
      } />}
      {view.kind === 'builtin' && (view.system === 'COC7'
        ? <CocCardEditor key={view.card?.id ?? view.system} card={view.card} saved={saved} draft={draft}
          returnButton={returnButton} importButton={importButton} onReturnToWorkspace={onReturnToWorkspace} />
        : <DndCardEditor key={view.card?.id ?? view.system} card={view.card} saved={saved} draft={draft} />)}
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

function DndCardEditor({ card, saved, draft }: { card?: PersonalCard; saved: (card: PersonalCard) => void; draft?: DraftSession }) {
  const template = dndCharacterSheet
  const selectableSections = template.sections
  const [section, setSection] = useState(() => {
    const initial = draft?.initial?.content.section ?? 0
    return selectableSections[initial] ? initial : 0
  })
  const [defaults] = useState(() => cardValues(template, card))
  const [name, setName] = useState(() => card?.name ?? draft?.initial?.content.name ?? '')
  const [values, setValues] = useState(() => draft?.initial?.content.values ?? defaults)
  const content = useMemo(() => ({ name, values, section }), [name, values, section])
  const autosave = useCharacterCardDraft(draft, content, Boolean(name.trim() || Object.entries(values).some(
    ([key, value]) => value.trim() !== (defaults[key] ?? '').trim(),
  )))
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
    const result = await autosave.save(() => api<PersonalCard>(card ? `/characters/${card.id}` : '/characters', card ? 'PUT' : 'POST', {
      system: 'DND2024', name: formValue(form, 'name'), data, revision: card?.revision,
    }))
    saved(result)
  }

  return <ActionForm submitLabel="保存角色卡" onDone={() => {}} onSubmit={saveCard}>
    <h3>{template.title}</h3>
    {autosave.notice}
    <p className="muted">当前生命、消耗与临时状态在团务的「场次状态」中记录。</p>
    <Field label="角色名称"><input name="name" autoComplete="off" required maxLength={80} value={name} onChange={event => setName(event.target.value)} /></Field>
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
