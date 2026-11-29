import { useState } from 'react'
import { CocEditableChoice } from './CocEditableChoice'
import { CocCustomSkillEditor, type CocSkillDraft } from './CocCustomSkillEditor'
import { CocLongTextField } from './CocCardDetails'
import { CocTutorialButton } from './CocCharacterTutorial'
import type { DrawerDraftControl } from './CharacterCardDraft'
import { cocOccupationLabelsMatch, getCocOccupationChoiceGroups, getCocOccupationSkillStatus, getCocOccupationSpecialtyHint, type CocOccupationTemplate } from './cocOccupationLibrary'
import { careerChoicesField, cocSkillPointLimit, cocSkillRows, eraAllowsSkill, getCocSkillBase, getCocSkillTotal, getCocSkillTotalLimit, hasSkillInvestment, isCocRifleRow, preferredCocRifleKey, readCocCareerChoices, readCocSkillPoints } from './cocSkillPoints'
import type { SheetValues } from './characterSheetTypes'
import { cocSpecialtyOptions } from './cocSpecialties'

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

export function CocSkillTable({ values, previous, occupation, points, setPoints, updateValue, drafts, setDrafts, jobSpent, budget, interestSpent, interestBudget, historicalBudget, choiceText, onDraftText, drawerDraft }: {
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
}) {
  const [filter, setFilter] = useState('')
  const choices = readCocCareerChoices(values)
  const selectedKeys = new Set(Object.values(choices).flat())
  const groups = occupation ? getCocOccupationChoiceGroups(occupation) : []
  const rows = cocSkillRows.filter(row => (!row.legacy || values[row.key] || hasSkillInvestment(row.key, points)) &&
    (eraAllowsSkill(row.key, values.era) || hasSkillInvestment(row.key, points) || selectedKeys.has(row.key)))
  const rifle = preferredCocRifleKey(values, points)
  const multipleRifles = rows.filter(row => isCocRifleRow(row, values)).length > 1
  const careerKeys = new Set(rows.filter(row => isCocCareerSkill(row, occupation, values)).map(row => row.key))
  const search = filter.trim().toLowerCase()
  const visible = [...rows].filter(row => [row.label, row.workbookLabel, row.specialty ? values[row.specialty] : '']
    .some(value => value?.toLowerCase().includes(search)))
    .sort((a, b) => Number(careerKeys.has(b.key)) - Number(careerKeys.has(a.key)))

  function select(group: string, key: string, index: number) {
    const next = [...(choices[group] ?? [])]
    next[index] = key
    updateValue(careerChoicesField, JSON.stringify({ ...choices, [group]: Array.from(next, value => value || '') }))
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

  return <section className="coc-builder-panel" aria-label="技能表">
    <div className="coc-builder-title">
      <div className="coc-builder-title-actions"><h3>技能表</h3><CocTutorialButton topic="skills" /></div>
      <label className="coc-skill-search"><span className="sr-only">搜索技能</span>
        <input type="search" placeholder="搜索技能或专长" value={filter}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault()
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
        const options = rows.filter(row => !row.legacy && row.key !== 'credit_rating' && row.key !== 'cthulhu_mythos' &&
          (eraAllowsSkill(row.key, values.era) || selected.includes(row.key)) &&
          (group.candidateLabels.length ? group.candidateLabels.some(label => cocOccupationLabelsMatch(label, row.workbookLabel)) : !occupation || skillStatus(row, occupation) !== 'fixed'))
        return <fieldset key={group.id} className="coc-skill-choice-group"><legend>{group.label} · {selected.filter(Boolean).length}/{group.count}</legend>
          {Array.from({ length: group.count }, (_, index) => <label key={index}>
            <span className="sr-only">{group.label}第 {index + 1} 项</span>
            <select value={selected[index] ?? ''} onChange={event => select(group.id, event.target.value, index)}>
              <option value="">选择技能</option>
              {options.map(row => <option key={row.key} value={row.key} disabled={selected[index] !== row.key && (otherChoices.has(row.key) || selected.includes(row.key))}>
                {row.specialty ? row.workbookLabel.replace(/[:：]$/, '') : row.label}{occupation && getCocOccupationSpecialtyHint(occupation, row.workbookLabel) ? ` · ${getCocOccupationSpecialtyHint(occupation, row.workbookLabel)}` : ''}
              </option>)}
            </select>
          </label>)}
        </fieldset>
      })}
      {!occupation && <div className="coc-skill-manual">
        {rows.filter(row => !row.legacy && row.key !== 'credit_rating' && row.key !== 'cthulhu_mythos' &&
          (eraAllowsSkill(row.key, values.era) || choices.manual?.includes(row.key))).map(row => {
          const selected = choices.manual ?? []
          const active = selected.includes(row.key)
          return <button className="button subtle" type="button" aria-pressed={active} key={row.key} onClick={() => {
            updateValue(careerChoicesField, JSON.stringify({ ...choices, manual: active ? selected.filter(key => key !== row.key) : [...selected, row.key] }))
          }}>{row.specialty ? row.workbookLabel.replace(/[:：]$/, '') : row.label}</button>
        })}
      </div>}
    </details>}
    <div className="coc-skill-scroll" tabIndex={0} role="region" aria-label="可滚动的技能列表">
      <table className="coc-skill-table">
        <thead><tr><th scope="col">技能</th><th scope="col">基础</th><th scope="col">职业</th><th scope="col">兴趣</th><th scope="col">成长</th><th scope="col">全值</th><th scope="col">半值</th><th scope="col">五分之一</th></tr></thead>
        <tbody>{visible.map(row => {
          const [job, growth] = points.parts[row.key] ?? [0, 0]
          const interest = points.interest[row.key] ?? 0
          const base = points.bases[row.key] ?? getCocSkillBase(row, values)
          const total = getCocSkillTotal(row, values, points)
          const creditRange = row.key === 'credit_rating' ? occupation?.credit : undefined
          const limit = creditRange?.[1] ?? (row.key === 'credit_rating' ? 99 : getCocSkillTotalLimit(row.key))
          const belowCreditMinimum = creditRange && job < creditRange[0]
          const career = careerKeys.has(row.key)
          const eraAllowed = eraAllowsSkill(row.key, values.era)
          const hint = occupation && getCocOccupationSpecialtyHint(occupation, row.workbookLabel)
          const specialtyLabel = /[①②③]$/.test(row.workbookLabel) ? row.workbookLabel : row.label
          function input(label: string, value: number | undefined, column: 'bases' | 'interest' | 'occupation' | 'growth', editable = true) {
            return editable ? <input aria-label={`${row.label}${label}`} type="number" min={0} max={cocSkillPointLimit} inputMode="numeric" value={value ?? ''}
              onChange={event => updatePoint(row.key, column, event.currentTarget)} /> : <span className="coc-skill-na">{value || '—'}</span>
          }
          return <tr key={row.key}>
            <th scope="row"><span>{row.label}</span>{career ? <small>本职</small> : job > 0 && <small>需调整</small>}
              {!eraAllowed && <small>当前时代仅保留已有分配</small>}
              {multipleRifles && isCocRifleRow(row, values) && <small>{rifle === row.key ? '检定与预算采用此栏' : '保留的重复记录'}</small>}
              {creditRange && <span className="coc-skill-limit">职业范围 {creditRange.join('–')}%，职业点至少 {creditRange[0]}</span>}
              {row.specialty && <div className="coc-skill-specialty">
                <CocEditableChoice label={`${specialtyLabel}专长`} maxLength={80} placeholder={hint || '选择或输入'}
                  value={values[row.specialty] ?? ''} selectedId={values[row.specialty]}
                  draftText={choiceText?.[row.specialty]} onDraftText={onDraftText && (text => onDraftText(row.specialty!, text))}
                  options={query => cocSpecialtyOptions(row.key, hint).filter(text => text.includes(query.trim()))
                    .map(text => ({ id: text, label: text }))}
                  onChoose={text => updateValue(row.specialty!, text)} onText={text => updateValue(row.specialty!, text)} />
              </div>}
            </th>
            <td>{input('基础值', base, 'bases', false)}</td>
            <td>{input('职业点', job || undefined, 'occupation', eraAllowed && career || job > 0)}</td>
            <td>{input('兴趣点', interest || undefined, 'interest', row.key !== 'cthulhu_mythos' && (eraAllowed || interest > 0))}</td>
            <td>{input('成长点', growth || undefined, 'growth', (eraAllowed || growth > 0) && (row.key !== 'credit_rating' || growth > 0) && (row.key !== 'cthulhu_mythos' || Boolean(previous)))}</td>
            <td className="coc-skill-total">{total}
              {total !== base + job + interest + growth && <small>保留手工全值</small>}
              {total > limit && <span className="coc-skill-limit" data-over="true">上限 {limit}%</span>}
              {belowCreditMinimum && <span className="coc-skill-limit" data-over="true">职业点不足 {creditRange[0]}</span>}
            </td><td>{Math.floor(total / 2)}</td><td>{Math.floor(total / 5)}</td>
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
}
