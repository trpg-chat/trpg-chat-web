import { useEffect, useId, useRef, useState } from 'react'
import { api, ApiError, describeError } from './api'
import type { CharacterTemplate, SheetField, SheetSection, SheetValues } from './characterSheetTypes'
import { calculateCocDerivedValues, cocCharacterSheet } from './cocCharacterSheet'
import { dndCharacterSheet } from './dndCharacterSheet'
import { cocCharacterCreation } from './cocCharacterCreation'
import { dndCharacterCreation } from './dndCharacterCreation'
import { CharacterCreationTools } from './CharacterCreationTools'
import { CocCustomSkillEditor, skillFromDraft, type CocSkillDraft } from './CocCustomSkillEditor'
import { cocSkillTotal, customSkillsField, interestAllocationsField, interestBudgetField, occupationPresetField,
  presetInterestField, readCocCustomSkills, readCocInterestAllocations } from './cocCustomSkills'
import { CocAttributeRadar } from './CocAttributeRadar'
import { CocInterestEditor, cocInterestBase, cocInterestSkills } from './CocInterestEditor'
import { CocCharacterReader, CocShareControls } from './SharedCocCharacter'
import { ActionForm, ErrorText, Field, formValue } from './ui'
import './PersonalCharacters.css'

const templates = { COC7: cocCharacterSheet, DND2024: dndCharacterSheet }
const creationTools = { COC7: cocCharacterCreation, DND2024: dndCharacterCreation }
type BuiltinSystem = keyof typeof templates
const customCareer = 'custom'
const cocProfile = cocCharacterSheet.sections[0]
const cocCareerFields = cocProfile.fields.filter(field => ['occupation_points', 'occupation_skills'].includes(field.key))
const cocOtherProfile = cocProfile.fields.filter(field => ['pronouns', 'birthplace', 'residence'].includes(field.key))

function savedCareer(values: SheetValues) {
  const chosen = values[occupationPresetField]
  if (chosen === customCareer || cocCharacterCreation.presets.some(preset => preset.id === chosen)) return chosen
  if (!values.occupation) return values.occupation_points || values.occupation_skills ? customCareer : ''
  return cocCharacterCreation.presets.find(preset => {
    const patch = preset.patch(values)
    return patch.occupation === values.occupation && patch.occupation_skills === values.occupation_skills
  })?.id ?? customCareer
}

interface PersonalCard {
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

  function saved(card: PersonalCard) {
    setCards(current => [card, ...(current ?? []).filter(item => item.id !== card.id)])
    setView({ kind: 'library' })
    setNotice(`已保存「${card.name}」`)
    onSaved()
  }

  function open(card: PersonalCard) {
    setNotice('')
    setView(card.system === 'CUSTOM'
      ? { kind: 'custom', card }
      : { kind: 'builtin', system: card.system, card })
  }

  return (
    <div className="personal-card-library">
      {view.kind !== 'library' && <button type="button" className="button subtle personal-card-back"
        onClick={() => { setView({ kind: 'library' }); setRevision(current => current + 1) }}>返回角色卡列表</button>}
      {view.kind === 'library' && <>
        <p className="muted">角色卡默认仅自己可见。CoC 角色卡可通过链接分享。</p>
        {notice && <p role="status">{notice}</p>}
        <ErrorText error={error} />
        {error && <button type="button" className="button subtle" onClick={() => setRevision(current => current + 1)}>重试</button>}
        {!cards && !error && <p className="muted" role="status">正在读取角色卡…</p>}
        {cards && <>
          <button type="button" className="button primary personal-card-back" onClick={() => { setNotice(''); setView({ kind: 'choose' }) }}>创建角色卡</button>
          {!cards.length && <p className="muted">还没有角色卡。</p>}
          {cards.length > 0 && <ul className="personal-card-list">
            {cards.map(card => <li key={card.id}>
              <div><strong>{card.name}</strong><p className="muted">{card.system === 'CUSTOM' ? `${card.ruleName || '自定义规则'} · 历史自定义卡 · 只读` : templates[card.system].title}{card.shareToken && ' · 已分享'}</p></div>
              <button type="button" className="button subtle" aria-label={`${card.system === 'CUSTOM' ? '查看' : '编辑'}角色卡 ${card.name}`}
                onClick={() => open(card)}>{card.system === 'CUSTOM' ? '查看' : '编辑'}</button>
            </li>)}
          </ul>}
        </>}
      </>}
      {view.kind === 'choose' && <section className="personal-card-library" aria-label="角色卡模板">
        <h3>选择规则模板</h3>
        <div className="personal-card-template-options">
          <button type="button" className="button primary" onClick={() => setView({ kind: 'builtin', system: 'COC7' })}>{templates.COC7.title}</button>
          <button type="button" className="button primary" onClick={() => setView({ kind: 'builtin', system: 'DND2024' })}>{templates.DND2024.title}</button>
        </div>
      </section>}
      {view.kind === 'builtin' && <BuiltinEditor key={view.card?.id ?? view.system} system={view.system} card={view.card} saved={saved} />}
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

function BuiltinEditor({ system, card, saved }: {
  system: BuiltinSystem
  card?: PersonalCard
  saved: (card: PersonalCard) => void
}) {
  const template = templates[system]
  const coc = system === 'COC7'
  const selectableSections = coc ? template.sections.slice(3) : template.sections
  const [section, setSection] = useState(coc ? -1 : 0)
  const [values, setValues] = useState(() => cardValues(template, card))
  const [drafts, setDrafts] = useState<CocSkillDraft[]>(() => coc ? readCocCustomSkills(card?.data[customSkillsField]) : [])
  const [prefill, setPrefill] = useState<SheetValues | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [allocations, setAllocations] = useState(() => coc ? readCocInterestAllocations(card?.data[interestAllocationsField]) : {})
  const sectionId = useId()
  const sectionNavigation = useRef<HTMLDivElement>(null)
  const sectionPicker = useRef<HTMLSelectElement>(null)
  const previewBack = useRef<HTMLButtonElement>(null)
  const shareArea = useRef<HTMLDivElement>(null)
  const cocAttributes = useRef<HTMLDivElement>(null)
  const customCareerValues = useRef<SheetValues | null>(null)
  const metrics = template.metrics(values).filter(metric => metric.value && metric.value !== '—')
  const currentSection = selectableSections[section]
  const skills = drafts.map(skillFromDraft)
  const careerId = coc ? savedCareer(values) : ''
  const career = cocCharacterCreation.presets.find(preset => preset.id === careerId)
  const customOccupation = careerId === customCareer
  const budgetOverride = values[interestBudgetField]?.trim()
  const interestTotal = coc ? budgetOverride ? Number(budgetOverride) : calculateCocDerivedValues(values).interestPoints : undefined
  const presetInterest = Number(values[presetInterestField]) || 0
  const customInterest = skills.reduce((sum, skill) => sum + skill.interest, 0)
  const personalInterest = Object.values(allocations).reduce((total, points) => total + points, customInterest)
  const interestSpent = presetInterest + personalInterest
  const interestRemaining = interestTotal === undefined ? undefined : interestTotal - interestSpent
  const helperValues = coc ? { ...values, [customSkillsField]: JSON.stringify(skills) } : values

  useEffect(() => {
    if (!prefill) return
    if (coc && template.sections.slice(1, 3).some(page => page.fields.some(field => Object.hasOwn(prefill, field.key)))) {
      cocAttributes.current?.focus({ preventScroll: true })
      cocAttributes.current?.scrollIntoView({ block: 'nearest' })
      return
    }
    sectionPicker.current?.focus({ preventScroll: true })
    sectionNavigation.current?.scrollIntoView({ block: 'start' })
  }, [prefill, coc, template])

  function applyPrefill(patch: SheetValues) {
    const firstChanged = selectableSections.findIndex(page => page.fields.some(field => Object.hasOwn(patch, field.key)))
    if (!currentSection?.fields.some(field => Object.hasOwn(patch, field.key)) && firstChanged !== -1) {
      setSection(firstChanged)
    }
    setValues(current => ({ ...current, ...patch }))
    setPrefill(patch)
  }

  useEffect(() => {
    if (previewing) {
      previewBack.current?.focus()
      window.scrollTo({ top: 0 })
    }
  }, [previewing])

  function updateValue(key: string, value: string) {
    setValues(current => ({ ...current, [key]: value }))
  }

  function chooseCareer(id: string) {
    const preset = cocCharacterCreation.presets.find(item => item.id === id)
    if (customOccupation) {
      customCareerValues.current = { occupation: values.occupation, occupation_points: values.occupation_points,
        occupation_skills: values.occupation_skills }
    }
    const restored = customCareerValues.current
    setValues(current => ({ ...current, ...(preset ? preset.patch(current) : restored), [occupationPresetField]: id }))
    setPrefill(null)
  }

  function allocateInterest(key: string, points: number) {
    const previous = allocations[key] ?? 0
    if (points === previous) return
    const final = values[key] ? Number(values[key]) : cocInterestBase(key, values)
    updateValue(key, String(Math.max(0, final - previous) + points))
    setAllocations(current => {
      const next = { ...current }
      if (points > 0) next[key] = points
      else delete next[key]
      return next
    })
  }

  async function saveCard(form: FormData) {
    const data = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]))
    for (const page of template.sections) {
      for (const field of page.fields) {
        if (field.kind !== 'number' || !data[field.key]) continue
        if (!validNumber(data[field.key], field)) {
          const index = selectableSections.indexOf(page)
          if (index >= 0) setSection(index)
          throw new Error(`请输入范围内的整数作为「${field.label}」`)
        }
        data[field.key] = String(Number(data[field.key]))
      }
    }
    if (coc) {
      if (skills.some(skill => !skill.name) || new Set(skills.map(skill => skill.name)).size !== skills.length) {
        throw new Error('请为每项自定义技能填写不同的名称')
      }
      if (skills.some(skill => cocSkillTotal(skill) > 999)) throw new Error('单项自定义技能的全值不能超过 999%')
      if (budgetOverride && (!Number.isSafeInteger(interestTotal) || Number(interestTotal) < 0)) {
        throw new Error('个人兴趣点总额须为非负整数')
      }
      if ((personalInterest > 0 || budgetOverride && presetInterest > 0) && (interestRemaining === undefined || interestRemaining < 0)) {
        throw new Error('个人兴趣加点超过可用总额，请检查总额和技能加点')
      }
      for (const [key, points] of Object.entries(allocations)) {
        const skill = cocInterestSkills.find(field => field.key === key)
        if (!skill || !data[key] || Number(data[key]) < points) {
          throw new Error(`「${skill?.label ?? key}」的技能全值不能低于已分配的兴趣点`)
        }
      }
      if (career) data.occupation_points = career.patch(data).occupation_points
      if (careerId) data[occupationPresetField] = careerId
      if (!budgetOverride) delete data[interestBudgetField]
      if (Object.keys(allocations).length) data[interestAllocationsField] = JSON.stringify(allocations)
      else delete data[interestAllocationsField]
      if (skills.length) data[customSkillsField] = JSON.stringify(skills)
      else delete data[customSkillsField]
    }
    const result = await api<PersonalCard>(card ? `/characters/${card.id}` : '/characters', card ? 'PUT' : 'POST', {
      system, name: formValue(form, 'name'), data, revision: card?.revision,
    })
    saved(result)
  }

  const creationHelper = <CharacterCreationTools key={coc ? careerId : system} creation={creationTools[system]}
    template={template} values={helperValues} existing={Boolean(card)} onApply={applyPrefill} selectedCareerId={coc ? careerId : undefined} />

  return <>
    {previewing && card && <div className="personal-card-library">
      <button type="button" className="button subtle personal-card-back" ref={previewBack} onClick={() => {
        setPreviewing(false)
        requestAnimationFrame(() => shareArea.current?.querySelector('button')?.focus())
      }}>返回编辑</button>
      <CocCharacterReader card={card} />
    </div>}
    <div hidden={previewing} className={coc ? 'personal-card-editor-layout' : undefined}>
      <ActionForm submitLabel="保存角色卡" onDone={() => {}} onSubmit={saveCard}
        actionsClassName={coc ? 'personal-card-save-actions' : undefined}>
        <h3>{coc ? card ? '编辑调查员' : '新建调查员' : template.title}</h3>
        {!coc && <p className="muted">当前生命、消耗与临时状态在团务的「场次状态」中记录。</p>}
        {coc ? <div className="personal-card-coc-profile">
          <Field label="角色名称"><input name="name" autoComplete="off" required maxLength={80} defaultValue={card?.name} /></Field>
          <Field label="时代"><input value={values.era} maxLength={4000} onChange={event => updateValue('era', event.target.value)} /></Field>
          <Field label="年龄"><input type="number" min={15} step={1} value={values.age} onChange={event => updateValue('age', event.target.value)} /></Field>
          <Field label="职业"><select aria-label="职业" value={careerId} onChange={event => chooseCareer(event.target.value)}>
            <option value="" disabled>选择职业</option>
            {cocCharacterCreation.presets.map(preset => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
            <option value={customCareer}>自定义职业</option>
          </select></Field>
        </div> : <Field label="角色名称"><input name="name" autoComplete="off" required maxLength={80} defaultValue={card?.name} /></Field>}
        {career && <p className="muted personal-card-career-summary">
          信用评级 {career.creditRatingRange?.join('–')} · 职业技能点 {career.patch(values).occupation_points || '—'}
        </p>}
        {!coc && creationHelper}
        {coc && <>
          <div ref={cocAttributes} tabIndex={-1} className="personal-card-attribute-overview">
            <SheetFields section={{ ...template.sections[1], fields: [...template.sections[1].fields, ...template.sections[2].fields] }}
              values={values} update={updateValue} className="personal-card-attributes" showDetails={false} />
            <CocAttributeRadar values={values} />
          </div>
          {customOccupation && <>
            <div className="personal-card-fields personal-card-custom-career">
              <Field label="职业名称"><input value={values.occupation} maxLength={4000}
                onChange={event => updateValue('occupation', event.target.value)} /></Field>
              <Field label="职业技能点"><input type="number" min={0} step={1} value={values.occupation_points}
                onChange={event => updateValue('occupation_points', event.target.value)} /></Field>
            </div>
            <CocInterestEditor values={values} allocations={allocations} remaining={interestRemaining} updateValue={updateValue} allocate={allocateInterest} />
          </>}
          <div className="personal-card-coc-tools">
            {creationHelper}
            <details className="personal-card-creation" onInvalidCapture={event => { event.currentTarget.open = true }}>
              <summary>其他调查员资料</summary>
              <SheetFields section={{ title: '补充资料', fields: [...cocOtherProfile, ...cocCareerFields.filter(field => field.key === 'occupation_skills')] }}
                values={values} update={updateValue} className="personal-card-optional-fields" />
            </details>
            <details className="personal-card-creation" onInvalidCapture={event => { event.currentTarget.open = true }}>
              <summary>自定义技能{drafts.length > 0 && ` · ${drafts.length} 项`}</summary>
              <CocCustomSkillEditor drafts={drafts} update={setDrafts} />
            </details>
          </div>
        </>}
        {metrics.length > 0 && <dl className={`personal-card-metrics${coc ? ' personal-card-coc-metrics' : ''}`} aria-label="自动计算的数值">
          {metrics.map(metric => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>)}
        </dl>}
        <div className="personal-card-section-navigation" ref={sectionNavigation}>
          <Field label="卡面分区"><select ref={sectionPicker} aria-label="卡面分区" aria-controls={sectionId}
            value={section} onChange={event => setSection(Number(event.target.value))}>
            {coc && <option value={-1}>选择分区</option>}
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
      {coc && card && <div ref={shareArea}>
        <CocShareControls id={card.id} initialToken={card.shareToken} onPreview={() => setPreviewing(true)} />
      </div>}
    </div>
  </>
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
