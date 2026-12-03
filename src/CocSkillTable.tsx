import { useId, useRef, useState } from 'react'
import { CocEditableChoice } from './CocEditableChoice'
import { CocCustomSkillEditor, type CocSkillDraft } from './CocCustomSkillEditor'
import { CocLongTextField } from './CocCardDetails'
import { CocTutorialButton } from './CocCharacterTutorial'
import type { DrawerDraftControl } from './CharacterCardDraft'
import { cocOccupationLabelsMatch, getCocOccupationChoiceGroups, getCocOccupationSkillStatus, getCocOccupationSpecialtyHint, type CocOccupationTemplate } from './cocOccupationLibrary'
import { careerChoicesField, cocSkillSlots, proficiencyId, type CocProficiencies, cocSkillPointLimit, cocSkillRows, eraAllowsSkill, getCocSkillBase, getCocSkillTotal, getCocSkillTotalLimit, hasSkillInvestment, readCocCareerChoices, readCocSkillPoints, rifleName } from './cocSkillPoints'
import type { SheetValues } from './characterSheetTypes'
import { canonicalSpecialty, matchesSpecialtySearch, searchCocSpecialties } from './cocSpecialties'

type Points = ReturnType<typeof readCocSkillPoints>
type Skill = typeof cocSkillRows[number]
export { careerChoicesField }

function skillStatus(row: Skill, occupation: CocOccupationTemplate) {
  const status = getCocOccupationSkillStatus(occupation, row.workbookLabel)
  // The workbook repeats a department-wide mark across its specialty slots.
  if (status === 'fixed' && /[②③]$/.test(row.workbookLabel)
    && !getCocOccupationSpecialtyHint(occupation, row.workbookLabel)) return 'choice'
  return status
}

export function isCocCareerSkill(row: Skill, occupation: CocOccupationTemplate | undefined, values: SheetValues) {
  if (row.key === 'credit_rating') return Boolean(occupation || values.occupation)
  if (row.key === 'cthulhu_mythos') return false
  return Object.values(readCocCareerChoices(values)).some(keys => keys.includes(row.key)) ||
    Boolean(occupation && skillStatus(row, occupation) === 'fixed')
}

export function CocSkillTable({ values, previous, occupation, points, setPoints, updateValue, drafts, setDrafts, jobSpent, budget, interestSpent, interestBudget, historicalBudget, choiceText, onDraftText, drawerDraft, proficiencies }: {
  values: SheetValues
  previous?: SheetValues
  occupation?: CocOccupationTemplate
  points: Points
  setPoints: (next: Points) => void
  updateValue: (key: string, value: string) => void
  drafts: CocSkillDraft[]
  setDrafts: (drafts: CocSkillDraft[]) => void
  jobSpent: number
  budget?: number
  interestSpent: number
  interestBudget?: number
  historicalBudget?: 'kept' | 'changed'
  choiceText?: SheetValues
  onDraftText?: (field: string, text?: string) => void
  drawerDraft?: DrawerDraftControl
  proficiencies: CocProficiencies
}) {
  const [filter, setFilter] = useState('')
  const [specialtyError, setSpecialtyError] = useState('')
  const fullscreen = useRef<HTMLDialogElement>(null)
  const scrollArea = useRef<HTMLDivElement>(null)
  const fullscreenButton = useRef<HTMLButtonElement>(null)
  const heading = useId()

  function toggleFullscreen() {
    const dialog = fullscreen.current
    if (!dialog) return
    const scroll = scrollArea.current
    const top = scroll?.scrollTop ?? 0
    if (dialog.open) dialog.close()
    else dialog.showModal()
    if (scroll) scroll.scrollTop = top
    fullscreenButton.current?.focus({ preventScroll: true })
  }
  const choices = readCocCareerChoices(values)
  const selectedKeys = new Set(Object.values(choices).flat())
  const groups = occupation ? getCocOccupationChoiceGroups(occupation) : []
  const rows = cocSkillRows.filter(row => !row.legacy &&
    (eraAllowsSkill(row.key, values.era) || hasSkillInvestment(row.key, points) || selectedKeys.has(row.key)))
  const slots = cocSkillSlots(values, points, proficiencies)
  const occupiedByHistory = new Set(slots.filter(slot => slot.frozen || slot.source !== slot.key).map(slot => slot.key))
  const careerKeys = new Set(rows.filter(row => isCocCareerSkill(row, occupation, values)).map(row => row.key))
  const search = filter.trim().toLowerCase()
  const used = new Map<string, string>()
  for (const row of rows) {
    const id = proficiencyId(row.key, row.specialty ? values[row.specialty] ?? '' : '')
    if (id) used.set(id, row.key)
  }
  if (proficiencies.has('firearms_rifle_shotgun')) used.set(proficiencyId('firearms_other', rifleName)!, 'firearms_rifle_shotgun')
  const visible = rows.filter(row => {
    if ([row.label, row.workbookLabel].some(label => label.toLowerCase().includes(search))) return true
    const slot = slots.find(slot => slot.key === row.key)
    if (!slot || slot.frozen) return false
    if (!row.specialty) {
      const fixed = row.key === 'fighting_brawl' ? ['fighting_other', '斗殴'] : ['firearms_other', '手枪']
      return matchesSpecialtySearch(fixed[0], fixed[1], search)
    }
    const current = slot.rifle ? rifleName : values[row.specialty] ?? ''
    if (current && matchesSpecialtySearch(row.key, current, search)) return true
    return !slot.locked && searchCocSpecialties(row.key, search, occupation && getCocOccupationSpecialtyHint(occupation, row.workbookLabel))
      .some(name => !used.has(proficiencyId(row.key, name)!))
  })
    .sort((a, b) => Number(careerKeys.has(b.key)) - Number(careerKeys.has(a.key)))

  function select(group: string, key: string, index: number) {
    const next = [...(choices[group] ?? [])]
    next[index] = key
    updateValue(careerChoicesField, JSON.stringify({ ...choices, [group]: Array.from(next, value => value || '') }))
  }

  function setSpecialty(row: Skill, name: string) {
    if (!row.specialty) return
    const slot = slots.find(entry => entry.key === row.key)
    const id = proficiencyId(row.key, name)
    const oldId = proficiencyId(row.key, values[row.specialty] ?? '')
    if (id && id !== oldId && used.has(id)) {
      if (slot?.rifle && id === proficiencyId('firearms_other', rifleName)) return
      const canonical = canonicalSpecialty(row.key, name)
      setSpecialtyError(canonical === rifleName ? '这张卡已记录步枪 / 霰弹枪，两者共用同一项射击专长。' : `这张卡已记录「${canonical}」，请在已有技能栏分配点数。`)
      return
    }
    if (id !== oldId) name = canonicalSpecialty(row.key, name)
    setSpecialtyError('')
    updateValue(row.specialty, name)
  }

  function updatePoint(key: string, column: 'bases' | 'interest' | 'occupation' | 'growth', input: HTMLInputElement) {
    const amount = input.value === '' ? 0 : input.valueAsNumber
    if (!Number.isSafeInteger(amount) || amount < 0 || amount > cocSkillPointLimit) return
    if (column === 'bases' || column === 'interest') {
      const next = { ...points[column] }
      if (input.value === '' || column === 'interest' && amount === 0) delete next[key]
      else next[key] = amount
      setPoints({ ...points, [column]: next })
    } else {
      const [job, growth] = points.parts[key] ?? [0, 0]
      setPoints({ ...points, parts: { ...points.parts, [key]: column === 'occupation' ? [amount, growth] : [job, amount] } })
    }
  }

  return <dialog ref={fullscreen} className="coc-skill-fullscreen" aria-labelledby={heading}
    onCancel={event => {
      event.preventDefault()
      toggleFullscreen()
    }}>
    <section className="coc-builder-panel" aria-labelledby={heading}>
    <div className="coc-builder-title">
      <div className="coc-builder-title-actions"><h3 id={heading}>技能表</h3><CocTutorialButton topic="skills" />
        <button ref={fullscreenButton} type="button" className="button subtle coc-skill-toggle" onClick={toggleFullscreen}>
          <span className="coc-skill-expand">全屏技能表</span><span className="coc-skill-collapse">退出全屏</span>
        </button>
      </div>
      <label className="coc-skill-search"><span className="sr-only">搜索技能</span>
        <input type="search" placeholder="搜索技能或专长" value={filter}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter') event.preventDefault()
            if (event.key === 'Escape' && fullscreen.current?.open) {
              event.preventDefault()
              toggleFullscreen()
            }
          }}
          onChange={event => setFilter(event.target.value)} />
      </label>
    </div>
    <div className="coc-builder-budgets" aria-live="polite">
      <span data-over={budget !== undefined && jobSpent > budget}>职业点 <strong>{jobSpent} / {budget ?? '—'}</strong>
        <small>{budget === undefined ? '总额未确定' : jobSpent > budget ? `超出 ${jobSpent - budget}` : `剩余 ${budget - jobSpent}`}</small>
      </span>
      <span data-over={interestBudget !== undefined && interestSpent > interestBudget}>兴趣点 <strong>{interestSpent} / {interestBudget ?? '—'}</strong>
        <small>{interestBudget === undefined ? '总额未确定' : interestSpent > interestBudget ? `超出 ${interestSpent - interestBudget}` : `剩余 ${interestBudget - interestSpent}`}</small>
      </span>
    </div>
    {historicalBudget && <p className="coc-skill-limit muted" role="status">
      {historicalBudget === 'kept' ? '兴趣点保留旧卡总额。更改智力或兴趣点分配后会按 INT × 2 重算。' : '兴趣点已按当前智力 INT × 2 重算。'}
    </p>}
    <p className="coc-skill-limit muted">单项技能全值上限为 {cocSkillPointLimit}%，克苏鲁神话为 {getCocSkillTotalLimit('cthulhu_mythos')}%。</p>
    {(groups.length > 0 || values.coc_occupation_preset === 'custom') && <details className="coc-skill-choices">
      <summary>{occupation ? '配置职业选修技能' : '配置本职技能'}</summary>
      {groups.map(group => {
        const selected = choices[group.id] ?? []
        const otherChoices = new Set(Object.entries(choices).filter(([id]) => id !== group.id).flatMap(([, keys]) => keys))
        const options = rows.filter(row => row.key !== 'credit_rating' && row.key !== 'cthulhu_mythos' &&
          (eraAllowsSkill(row.key, values.era) || selected.includes(row.key)) &&
          (group.candidateLabels.length ? group.candidateLabels.some(label => cocOccupationLabelsMatch(label, row.workbookLabel)) : !occupation || skillStatus(row, occupation) !== 'fixed'))
        return <fieldset key={group.id} className="coc-skill-choice-group"><legend>{group.label} · {selected.filter(Boolean).length}/{group.count}</legend>
          {Array.from({ length: group.count }, (_, index) => <label key={index}>
            <span className="sr-only">{group.label}第 {index + 1} 项</span>
            <select value={selected[index] ?? ''} onChange={event => select(group.id, event.target.value, index)}>
              <option value="">选择技能</option>
              {options.map(row => <option key={row.key} value={row.key} disabled={selected[index] !== row.key && (otherChoices.has(row.key) || selected.includes(row.key) || occupiedByHistory.has(row.key))}>
                {row.specialty ? row.workbookLabel.replace(/[:：]$/, '') : row.label}{occupation && getCocOccupationSpecialtyHint(occupation, row.workbookLabel) ? ` · ${getCocOccupationSpecialtyHint(occupation, row.workbookLabel)}` : ''}
              </option>)}
            </select>
          </label>)}
        </fieldset>
      })}
      {!occupation && <div className="coc-skill-manual">
        {rows.filter(row => row.key !== 'credit_rating' && row.key !== 'cthulhu_mythos' &&
          (eraAllowsSkill(row.key, values.era) || choices.manual?.includes(row.key))).map(row => {
          const selected = choices.manual ?? []
          const active = selected.includes(row.key)
          return <button className="button subtle" type="button" aria-pressed={active} key={row.key} disabled={!active && occupiedByHistory.has(row.key)} onClick={() => {
            updateValue(careerChoicesField, JSON.stringify({ ...choices, manual: active ? selected.filter(key => key !== row.key) : [...selected, row.key] }))
          }}>{row.specialty ? row.workbookLabel.replace(/[:：]$/, '') : row.label}</button>
        })}
      </div>}
    </details>}
    {specialtyError && <p role="status">{specialtyError}</p>}
    <div ref={scrollArea} className="coc-skill-scroll" tabIndex={0} role="region" aria-label="可滚动的技能列表">
      <table className="coc-skill-table">
        <thead><tr><th scope="col">技能</th><th scope="col">基础</th><th scope="col">职业</th><th scope="col">兴趣</th><th scope="col">成长</th><th scope="col">全值</th><th scope="col">半值</th><th scope="col">五分之一</th></tr></thead>
        <tbody>{visible.map(row => {
          const slot = slots.find(slot => slot.key === row.key)
          const frozen = Boolean(slot?.frozen && previous)
          const source = slot?.source !== undefined && slot.source !== row.key ? cocSkillRows.find(skill => skill.key === slot.source)! : row
          const [job, growth] = points.parts[source.key] ?? [0, 0]
          const interest = points.interest[source.key] ?? 0
          const base = points.bases[source.key] ?? getCocSkillBase(source, values)
          const total = getCocSkillTotal(source, values, points)
          const creditRange = row.key === 'credit_rating' ? occupation?.credit : undefined
          const creditException = values.coc_credit_kp_exception === '1'
          const limit = row.key === 'credit_rating' ? (!creditException ? creditRange?.[1] ?? 99 : 99) : getCocSkillTotalLimit(row.key)
          const belowCreditMinimum = !creditException && creditRange && job < creditRange[0]
          const career = isCocCareerSkill(source, occupation, values)
          const eraAllowed = eraAllowsSkill(row.key, values.era)
          const hint = occupation && getCocOccupationSpecialtyHint(occupation, row.workbookLabel)
          const specialtyLabel = /[①②③]$/.test(row.workbookLabel) ? row.workbookLabel : row.label
          function input(label: string, value: number | undefined, column: 'bases' | 'interest' | 'occupation' | 'growth', editable = true) {
            return editable ? <input aria-label={`${slot ? row.workbookLabel : row.label}${label}`} type="number" min={0} max={cocSkillPointLimit} inputMode="numeric" value={value ?? ''}
              onChange={event => updatePoint(source.key, column, event.currentTarget)} /> : <span className="coc-skill-na">{value || '—'}</span>
          }
          return <tr key={row.key}>
            <th scope="row"><span>{row.label}</span>{!frozen && (career ? <small>本职</small> : job > 0 && <small>需调整</small>)}
              {!eraAllowed && <small>当前时代仅保留已有分配</small>}
              {creditRange && <>
                <span className="coc-skill-limit">建议 {creditRange.join('–')}%，其中前 {creditRange[0]} 点用职业点</span>
                <label className="coc-credit-exception"><input type="checkbox" checked={creditException}
                  onChange={event => updateValue('coc_credit_kp_exception', event.target.checked ? '1' : '')} />守秘人已同意范围例外</label>
              </>}
              {row.specialty && <div className="coc-skill-specialty">
                <CocEditableChoice label={`${specialtyLabel}专长`} maxLength={80} disabled={frozen || Boolean(slot?.locked && previous)}
                  placeholder={frozen ? '旧卡已占用此栏' : hint || '选择或输入'}
                  value={frozen ? '' : slot?.rifle ? rifleName : values[row.specialty] ?? ''} selectedId={slot?.rifle ? rifleName : values[row.specialty]}
                  draftText={choiceText?.[row.specialty]} onDraftText={onDraftText && (text => onDraftText(row.specialty!, text))}
                  options={query => searchCocSpecialties(row.key, query, hint)
                    .map(text => ({ id: text, label: text }))}
                  onChoose={text => setSpecialty(row, text)} onText={text => setSpecialty(row, text)} />
              </div>}
            </th>
            {frozen ? <td colSpan={7} className="muted">该栏的历史点数已保存在原卡中。</td> : <><td>{input('基础值', base, 'bases', false)}</td>
            <td>{input('职业点', job || undefined, 'occupation', eraAllowed && career || job > 0)}</td>
            <td>{input('兴趣点', interest || undefined, 'interest', row.key !== 'cthulhu_mythos' && (eraAllowed || interest > 0))}</td>
            <td>{input('成长点', growth || undefined, 'growth', (eraAllowed || growth > 0) && (row.key !== 'credit_rating' || growth > 0) && (row.key !== 'cthulhu_mythos' || Boolean(previous)))}</td>
            <td className="coc-skill-total">{total}
              {total !== base + job + interest + growth && <small>保留手工全值</small>}
              {total > limit && <span className="coc-skill-limit" data-over="true">上限 {limit}%</span>}
              {belowCreditMinimum && <span className="coc-skill-limit" data-over="true">职业点不足 {creditRange[0]}</span>}
            </td><td>{Math.floor(total / 2)}</td><td>{Math.floor(total / 5)}</td></>}
          </tr>
        })}</tbody>
      </table>
      {!visible.length && <p className="muted coc-skill-empty">没有匹配的技能。</p>}
    </div>
    <details className="coc-skill-choices"><summary>自定义技能{drafts.length ? ` · ${drafts.length} 项` : ''}</summary>
      <CocCustomSkillEditor drafts={drafts} update={setDrafts} />
      <CocLongTextField label="其他技能备注" draftKey="additional_skills" drawerDraft={drawerDraft} value={values.additional_skills ?? ''} onChange={value => updateValue('additional_skills', value)} />
    </details>
    </section>
  </dialog>
}
