import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { api } from './api'
import { useCharacterCardDraft, type DraftSession, type DrawerDraft } from './CharacterCardDraft'
import type { SheetField, SheetValues } from './characterSheetTypes'
import { CocAttributeRadar } from './CocAttributeRadar'
import { CocAttributeGenerator } from './CocAttributeGenerator'
import { CocCardDetails, CocLongTextField, CocPortraitField } from './CocCardDetails'
import { CocCareerEditor } from './CocCareerEditor'
import { CocTutorialButton } from './CocCharacterTutorial'
import { CocSkillTable, isCocCareerSkill } from './CocSkillTable'
import { skillFromDraft, type CocSkillDraft } from './CocCustomSkillEditor'
import { CocCharacterReader, CocShareControls } from './SharedCocCharacter'
import { calculateCocDerivedValues, cocCharacterSheet } from './cocCharacterSheet'
import { cocSkillTotal, customSkillsField, interestBudgetField, occupationPresetField, presetInterestField, readCocCustomSkills } from './cocCustomSkills'
import { useCocOccupations } from './cocOccupationCache'
import { calculateCocOccupationPoints, cocOccupationAttributeField, cocOccupationFormulaField, customCocOccupationPoints, findCocOccupation, hasIncompleteCocOccupationFormula } from './cocOccupationLibrary'
import { cocAllocatedSkillPoints, cocProficiencies, cocSkillPointLimit, cocSkillRows, cocSkillValidationError, getCocSkillTotalLimit, readCocSkillPoints, writeCocSkillPoints } from './cocSkillPoints'
import type { PersonalCard } from './PersonalCharacters'
import { ActionForm, Field, formValue } from './ui'
import './CocCardEditor.css'

const [profile, attributes, resources] = cocCharacterSheet.sections
const tabs = ['基础信息与属性', '技能表', '装备与资产']
const manualMovement: SheetField = { key: 'movement_base', label: '守秘人指定移动率 MOV', kind: 'number', min: 0, max: 2147483647 }

function pointBudget(raw: string | undefined) {
  if (!raw?.trim()) return undefined
  const number = Number(raw)
  return Number.isSafeInteger(number) && number >= 0 ? number : undefined
}

function initialValues(card?: PersonalCard): SheetValues {
  const values = { ...card?.data }
  if (!values[occupationPresetField] && (values.occupation || values.occupation_points || values.occupation_skills)) {
    values[occupationPresetField] = 'custom'
  }
  return values
}

export function CocCardEditor({ card, saved, draft, returnButton, importButton, onReturnToWorkspace }: {
  card?: PersonalCard; saved: (card: PersonalCard) => void; draft?: DraftSession
  returnButton: ReactNode; importButton: ReactNode; onReturnToWorkspace: () => void
}) {
  const initial = draft?.initial?.content
  const [name, setName] = useState(() => card?.name ?? initial?.name ?? '')
  const [values, setValues] = useState(() => initial?.values ?? initialValues(card))
  const [initialPoints] = useState(() => initial?.coc?.points ?? readCocSkillPoints(values, card?.data))
  const [points, setPoints] = useState(initialPoints)
  const [drafts, setDrafts] = useState<CocSkillDraft[]>(() => initial?.coc?.skills ?? readCocCustomSkills(card?.data[customSkillsField]))
  const [choiceText, setChoiceText] = useState<SheetValues>(() => initial?.coc?.choiceText ?? {})
  const [drawer, setDrawer] = useState<DrawerDraft | undefined>(() => initial?.coc?.drawer)
  const drawerDraft = draft && { current: drawer, update: updateDrawerDraft }
  const [tab, setTab] = useState(() => initial?.section !== undefined && tabs[initial.section] ? initial.section : 0)
  const content = useMemo(() => ({ name, values, section: tab, coc: { points, skills: drafts, choiceText, drawer } }),
    [name, values, tab, points, drafts, choiceText, drawer])
  const unconfirmed = Object.keys(choiceText)
  const autosave = useCharacterCardDraft(draft, content, Boolean(name.trim()
    || Object.values(values).some(value => value?.trim())
    || drawer || unconfirmed.length || drafts.length || Object.keys(points.bases).length
    || Object.values(points.parts).some(([occupation, growth]) => occupation || growth)
    || Object.values(points.interest).some(Boolean)))
  const [previewing, setPreviewing] = useState(false)
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const share = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!initial?.coc?.drawer) heading.current?.focus({ preventScroll: true })
  }, [initial?.coc?.drawer])

  const historical = useMemo(() => card && cocProficiencies(card.data, readCocSkillPoints(card.data)), [card])
  const proficiencies = useMemo(() => {
    const current = cocProficiencies(values, points)
    // Keep editing the saved source even if an intermediate input temporarily changes the ranking.
    for (const [key, group] of historical ?? []) if (group.keys.length > 1) current.set(key, group)
    return current
  }, [values, points, historical])
  const rendered = writeCocSkillPoints(values, points, false, proficiencies)
  const catalog = useCocOccupations()
  const preset = values[occupationPresetField]
  const occupation = findCocOccupation(preset, catalog.occupations)
  const isCustom = preset === 'custom'
  const budget = occupation ? calculateCocOccupationPoints(occupation, values)
    : isCustom ? customCocOccupationPoints(values) : pointBudget(values.occupation_points)
  const investigator = name.trim()
  const investigatorDetails = [occupation?.variant || occupation?.name || values.occupation?.trim(), values.era?.trim()].filter(Boolean).join(' · ')
  const draftSkills = drafts.map(skillFromDraft)
  const derivedInterest = calculateCocDerivedValues(values).interestPoints
  const oldOverride = pointBudget(card?.data[interestBudgetField])
  const originalCustom = readCocCustomSkills(card?.data[customSkillsField])
  const customInterest = (skills: typeof originalCustom) => new Map(skills.filter(skill => skill.interest > 0).map(skill => [skill.id, skill.interest]))
  const originalInterest = customInterest(originalCustom)
  const currentInterest = customInterest(draftSkills)
  const sameInterest = Boolean(card) && (values.int ?? '').trim() === (card?.data.int ?? '').trim()
    && cocSkillRows.every(row => (points.interest[row.key] ?? 0) === (initialPoints.interest[row.key] ?? 0))
    && originalInterest.size === currentInterest.size && [...originalInterest].every(([id, amount]) => amount === currentInterest.get(id))
  const keepInterestOverride = oldOverride !== undefined && sameInterest
  const interestBudget = keepInterestOverride ? oldOverride : derivedInterest
  const hasHistoricalBudget = oldOverride !== undefined && oldOverride !== calculateCocDerivedValues(card?.data ?? {}).interestPoints
  const allocated = cocAllocatedSkillPoints(values, points, proficiencies)
  const jobSpent = allocated.occupation + draftSkills.reduce((sum, skill) => sum + skill.occupation, 0)
  const legacyInterest = pointBudget(values[presetInterestField]) ?? 0
  const interestSpent = allocated.interest + legacyInterest + draftSkills.reduce((sum, skill) => sum + skill.interest, 0)

  function update(patch: SheetValues) {
    setValues(current => ({ ...current, ...patch }))
  }

  function updateValue(key: string, value: string) {
    update({ [key]: value })
  }

  function updateChoiceText(field: string, text?: string) {
    setChoiceText(current => {
      if (current[field] === text) return current
      const next = { ...current }
      if (text === undefined) delete next[field]
      else next[field] = text
      return next
    })
  }

  function updateDrawerDraft(field: string, text?: string) {
    setDrawer(current => text === undefined ? current?.field === field ? undefined : current : { field, text })
  }

  function field(field: SheetField) {
    const detail = field.detail?.(values)
    return <Field label={field.label} key={field.key}><input
      type="text" maxLength={4000} aria-label={field.label} aria-describedby={detail ? `${id}-${field.key}-detail` : undefined}
      list={field.key === 'era' ? `${id}-era-choices` : undefined}
      placeholder={field.key === 'era' ? '例如 1920 年代或现代' : undefined}
      inputMode={field.kind === 'number' ? 'numeric' : undefined}
      value={values[field.key] ?? ''} onChange={event => updateValue(field.key, event.target.value)} />
      {detail && <small id={`${id}-${field.key}-detail`}>{detail}</small>}</Field>
  }

  function activateTab(index: number) {
    setTab(index)
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest' }))
  }

  async function saveCard(form: FormData) {
    if (unconfirmed.length) {
      setTab(unconfirmed.includes('occupation') ? 0 : 1)
      throw new Error('请先确认正在填写的职业或技能专长，再保存角色卡。')
    }
    const sameRecipe = card && preset === initialValues(card)[occupationPresetField]
      && values[cocOccupationFormulaField] === card.data[cocOccupationFormulaField]
      && values[cocOccupationAttributeField] === card.data[cocOccupationAttributeField]
    if (isCustom && !sameRecipe && hasIncompleteCocOccupationFormula(values)) {
      setTab(0)
      throw new Error('请补全自定义职业点公式中的属性和倍率')
    }
    for (const field of [...profile.fields.filter(field => field.key === 'age'), ...attributes.fields, ...resources.fields, manualMovement]) {
      const raw = values[field.key]?.trim()
      if (!raw || raw === card?.data[field.key]?.trim()) continue
      const value = Number(raw)
      if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < (field.min ?? 0) || value > (field.max ?? Number.MAX_SAFE_INTEGER)) {
        setTab(0)
        const range = field.max === undefined ? `${field.min} 及以上` : `${field.min} 至 ${field.max}`
        throw new Error(`「${field.label}」请使用十进制数字填写 ${range} 的整数`)
      }
    }
    const skillError = cocSkillValidationError(values, points, occupation, card?.data)
    if (skillError) {
      setTab(1)
      throw new Error(skillError)
    }
    if (!card && Number(rendered.cthulhu_mythos || 0) !== 0) {
      setTab(1)
      throw new Error('标准调查员的起始克苏鲁神话为 0，请移除神话加点')
    }
    const previousJob = (card ? cocAllocatedSkillPoints(card.data, readCocSkillPoints(card.data)).occupation : 0)
      + originalCustom.reduce((sum, skill) => sum + skill.occupation, 0)
    const existingAllocation = card && preset === initialValues(card)[occupationPresetField] && jobSpent <= previousJob
    if (jobSpent > 0 && (budget === undefined || jobSpent > budget)
      && !(existingAllocation && (budget === undefined || budget === pointBudget(card.data.occupation_points)))) {
      setTab(1)
      throw new Error(budget === undefined ? '填写职业点公式所需的属性后，再分配职业点' : '职业加点超过总额，请检查技能表')
    }
    const wrongCareerSkill = cocSkillRows.find(row => (!proficiencies.has(row.key) || row.key === proficiencies.get(row.key)?.source) &&
      points.parts[row.key]?.[0] > 0 && !isCocCareerSkill(row, occupation, values)
      && !(existingAllocation && points.parts[row.key][0] <= (initialPoints.parts[row.key]?.[0] ?? 0)))
    if (wrongCareerSkill) {
      setTab(1)
      throw new Error(`「${wrongCareerSkill.label}」不在当前本职技能内，请调整职业加点`)
    }
    // Existing randomized cards may only have an aggregate legacy interest charge.
    if (interestSpent > 0 && !(sameInterest && interestSpent === legacyInterest) && (interestBudget === undefined || interestSpent > interestBudget)) {
      setTab(1)
      throw new Error('个人兴趣加点超过可用总额，请检查属性、总额和技能表')
    }
    const invalidTotal = cocSkillRows.find(row => Number(rendered[row.key]) > getCocSkillTotalLimit(row.key)
      && rendered[row.key] !== card?.data[row.key])
    if (invalidTotal) {
      setTab(1)
      throw new Error(`「${invalidTotal.label}」全值超出范围`)
    }
    if (draftSkills.some(skill => !skill.name || cocSkillTotal(skill) > cocSkillPointLimit)
      || new Set(draftSkills.map(skill => skill.name.toLowerCase())).size !== draftSkills.length) {
      setTab(1)
      throw new Error(`自定义技能需要不同的名称，且全值不得超过 ${cocSkillPointLimit}%`)
    }
    const credit = Number(rendered.credit_rating || 0)
    const jobCredit = points.parts.credit_rating?.[0] ?? 0
    const creditException = values.coc_credit_kp_exception === '1'
    const previousCredit = card && Number(card.data.credit_rating || 0) === credit
      && (findCocOccupation(card.data[occupationPresetField], catalog.occupations)?.id ?? initialValues(card)[occupationPresetField] ?? '') === (occupation?.id ?? preset ?? '')
      && jobCredit === (initialPoints.parts.credit_rating?.[0] ?? 0)
      && (points.interest.credit_rating ?? 0) === (initialPoints.interest.credit_rating ?? 0)
      && creditException === (card.data.coc_credit_kp_exception === '1')
    if (!previousCredit && !creditException && occupation && jobCredit < occupation.credit[0]) {
      setTab(1)
      throw new Error(`「${occupation.name}」的信用评级通常至少需要 ${occupation.credit[0]} 个职业点`)
    }
    if (!previousCredit && credit > (creditException ? 99 : occupation?.credit[1] ?? 99)) {
      setTab(1)
      throw new Error(occupation && !creditException ? `「${occupation.name}」的信用评级通常为 ${occupation.credit.join('–')}%` : '信用评级最高为 99%')
    }
    const data = Object.fromEntries(Object.entries(writeCocSkillPoints(values, points, true, proficiencies)).flatMap(([key, value]) => value?.trim() ? [[key, value.trim()]] : []))
    if (card && historical) for (const row of cocSkillRows) {
      const group = historical.get(row.key)
      if (!group || row.key === group.source) continue
      for (const field of [row.key, row.specialty ?? row.key + '_specialty']) {
        if (card.data[field] !== undefined) data[field] = card.data[field]
      }
    }
    if (!keepInterestOverride) delete data[interestBudgetField]
    if (budget !== undefined) data.occupation_points = String(budget)
    else if (isCustom || !preset || occupation) {
      const oldBudget = card && (occupation ? calculateCocOccupationPoints(occupation, card.data) : customCocOccupationPoints(card.data))
      if (!sameRecipe || oldBudget !== undefined) delete data.occupation_points
    }
    if (occupation) data[occupationPresetField] = occupation.id
    if (draftSkills.length) data[customSkillsField] = JSON.stringify(draftSkills)
    else delete data[customSkillsField]

    const result = await autosave.save(() => api<PersonalCard>(card ? `/characters/${card.id}` : '/characters', card ? 'PUT' : 'POST', {
      system: 'COC7', standardCreation: true, name: formValue(form, 'name'), data, revision: card?.revision,
    }))
    saved(result)
  }

  return <>
    {previewing && card && <div className="personal-card-library">
      <div className="personal-card-navigation">
        {returnButton}
        <button type="button" className="button subtle personal-card-back" autoFocus onClick={() => {
          setPreviewing(false)
          requestAnimationFrame(() => share.current?.querySelector('button')?.focus())
        }}>返回编辑</button>
      </div>
      <CocCharacterReader card={card} />
    </div>}
    <div className="personal-card-editor-layout coc-builder" hidden={previewing}>
      <ActionForm submitLabel="保存角色卡" onDone={() => {}} onSubmit={saveCard} renderLeadingActions={actions =>
        <div className="coc-builder-toolbar">
          <nav className="coc-builder-navigation" aria-label="角色卡导航">
            <button type="button" className="button subtle" onClick={onReturnToWorkspace}>
              <ArrowLeft size={16} aria-hidden="true" />返回工作区
            </button>
            {!previewing && returnButton}
          </nav>
          <div className="coc-builder-controls">
            {importButton}
            {autosave.discardButton}
            <div className="personal-card-save-actions">{actions}</div>
          </div>
        </div>}>
        <header className="coc-builder-hero">
          <div>
            <p className="coc-builder-system">克苏鲁的呼唤 · 第七版</p>
            <h1 ref={heading} tabIndex={-1}>{investigator || (card ? '未命名调查员' : '新建调查员')}</h1>
            {investigatorDetails && <p className="coc-builder-identity">{investigatorDetails}</p>}
          </div>
          {autosave.message}
        </header>
        <div className="coc-builder-tabs" role="tablist" aria-label="卡面分区">
          {tabs.map((label, index) => <button type="button" role="tab" aria-selected={index === tab} aria-controls={`${id}-${index}`}
            key={label} id={`${id}-tab-${index}`} tabIndex={index === tab ? 0 : -1}
            onClick={() => activateTab(index)} onKeyDown={event => {
              const next = ({ ArrowLeft: (tab + tabs.length - 1) % tabs.length, ArrowRight: (tab + 1) % tabs.length,
                Home: 0, End: tabs.length - 1 } as Record<string, number>)[event.key]
              if (next === undefined) return
              event.preventDefault()
              activateTab(next)
              document.getElementById(`${id}-tab-${next}`)?.focus()
            }}>{label}</button>)}
        </div>
        <div ref={panel} className="coc-builder-panels" onInvalidCapture={event => {
          const index = Number((event.target as HTMLElement).closest<HTMLElement>('[data-coc-tab]')?.dataset.cocTab)
          if (Number.isInteger(index) && index !== tab) {
            const invalid = event.target as HTMLElement
            event.preventDefault()
            setTab(index)
            requestAnimationFrame(() => {
              invalid.focus()
              if (invalid instanceof HTMLInputElement) invalid.reportValidity()
            })
          }
        }}>
          <div className="coc-builder-tab-panel" id={`${id}-0`} data-coc-tab={0} data-active={tab === 0}>
            <section className="coc-builder-panel" aria-label="基础信息">
              <div className="coc-builder-title"><h2>基础信息</h2><CocTutorialButton topic="profile" /></div>
              <div className="coc-builder-profile">
                <CocPortraitField value={values.portrait ?? ''} placeholderInitial={Array.from(investigator)[0]}
                  onChange={value => updateValue('portrait', value)} />
                <div className="coc-builder-profile-fields">
                  <Field label="角色名称"><input name="name" autoComplete="off" required maxLength={80} value={name} onChange={event => setName(event.target.value)} /></Field>
                  {['era', 'age', 'pronouns', 'birthplace', 'residence'].map(key => profile.fields.find(item => item.key === key)!).map(field)}
                  <datalist id={`${id}-era-choices`}><option value="1920 年代" /><option value="现代" /></datalist>
                </div>
              </div>
            </section>
            <CocCareerEditor values={values} update={update} occupation={occupation} budget={budget} catalog={catalog}
              draftText={choiceText.occupation} onDraftText={draft && (text => updateChoiceText('occupation', text))}>
              {(isCustom || occupation || values.occupation_notes) && <CocLongTextField label="职业备注" draftKey="career-notes" drawerDraft={drawerDraft}
                value={values[isCustom ? 'occupation_skills' : 'occupation_notes'] ?? ''}
                onChange={value => updateValue(isCustom ? 'occupation_skills' : 'occupation_notes', value)} />}
            </CocCareerEditor>
            <section className="coc-builder-panel" aria-label="基础属性">
              <div className="coc-builder-title"><h2>基础属性</h2>
                <div className="coc-builder-title-actions">
                  <CocTutorialButton topic="attributes" />
                  <CocAttributeGenerator age={values.age} apply={update} />
                </div>
              </div>
              <div className="coc-builder-attributes">
                <div className="coc-builder-attribute-fields">{[...attributes.fields, ...resources.fields].map(field)}</div>
                <CocAttributeRadar values={values} />
              </div>
              {((Number(values.age) > 0 && Number(values.age) < 15) || Number(values.age) >= 90 || values.movement_base) && field(manualMovement)}
              {Number(values.age) > 0 && Number(values.age) < 15 &&
                <p className="coc-skill-limit muted">请与守秘人确认低龄建卡规则，手动填写属性、起始幸运和移动率。</p>}
              <dl className="coc-builder-metrics" aria-label="建卡初始值">
                {cocCharacterSheet.metrics(rendered).map(metric => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value || '—'}</dd></div>)}
              </dl>
            </section>
          </div>
          <div className="coc-builder-tab-panel" id={`${id}-1`} data-coc-tab={1} data-active={tab === 1}>
            <CocSkillTable values={values} previous={card?.data} occupation={occupation} points={points} proficiencies={proficiencies} setPoints={setPoints} updateValue={updateValue}
              drafts={drafts} setDrafts={setDrafts} jobSpent={jobSpent} budget={budget} interestSpent={interestSpent} interestBudget={interestBudget}
              historicalBudget={hasHistoricalBudget ? (keepInterestOverride ? 'kept' : 'changed') : undefined}
              choiceText={choiceText} onDraftText={draft && updateChoiceText} drawerDraft={drawerDraft} />
          </div>
          <div className="coc-builder-tab-panel coc-builder-panel" id={`${id}-2`} data-coc-tab={2} data-active={tab === 2}>
            <CocCardDetails values={rendered} rollValues={{ ...rendered, [customSkillsField]: JSON.stringify(draftSkills) }}
              updateValue={updateValue} drawerDraft={drawerDraft} />
          </div>
        </div>
      </ActionForm>
      {card && <div ref={share}><CocShareControls id={card.id} initialToken={card.shareToken} onPreview={() => {
        setPreviewing(true)
        window.scrollTo({ top: 0 })
      }} /></div>}
    </div>
  </>
}
