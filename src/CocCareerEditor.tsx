import { useRef, useState } from 'react'
import type { SheetValues } from './characterSheetTypes'
import { interestBudgetField, occupationPresetField } from './cocCustomSkills'
import type { CocOccupationCatalog } from './cocOccupationCache'
import {
  cocOccupationFormulaAttributes, cocOccupationFormulaField,
  findCocOccupation, hasIncompleteCocOccupationFormula, readCocOccupationFormula,
  type CocOccupationFormulaTerm, type CocOccupationTemplate,
} from './cocOccupationLibrary'
import { Field } from './ui'
import './CocCareerEditor.css'

export interface CocCareerEditorProps {
  values: SheetValues
  update: (patch: SheetValues) => void
  occupation?: CocOccupationTemplate
  budget?: number
  interestBudget?: number
  catalog: CocOccupationCatalog
}

function optionLabel(occupation: CocOccupationTemplate) {
  return `${occupation.name}${occupation.variant ? ` · ${occupation.variant}` : ''} · ${occupation.terms}`
}

function normalizeSearch(value: string) {
  return value.toLocaleLowerCase().replace(/\s+/g, '').replace(/[×＊]/g, '*').replace(/＋/g, '+')
}

function presetExpression(occupation: CocOccupationTemplate, values: SheetValues) {
  return occupation.formula.replace(/EDU|STR|CON|SIZ|DEX|APP|INT|POW/g, key => {
    const attribute = cocOccupationFormulaAttributes.find(item => item.key === key.toLowerCase())
    return `${attribute?.label ?? key} ${values[key.toLowerCase()]?.trim() || '—'}`
  }).replace(/MAX\(/g, '取最大值（').replace(/\)/g, '）').replace(/\*/g, ' × ').replace(/\+/g, ' ＋ ').replace(/,/g, '，')
}

export function CocCareerEditor({ values, update, occupation, budget, interestBudget, catalog }: CocCareerEditorProps) {
  const [search, setSearch] = useState('')
  const customDraft = useRef<SheetValues | null>(null)
  const savedPreset = values[occupationPresetField]?.trim() ?? ''
  const current = occupation ?? findCocOccupation(savedPreset, catalog.occupations)
  const unavailablePreset = Boolean(savedPreset && savedPreset !== 'custom' && !current)
  const custom = savedPreset === 'custom' || !savedPreset && Boolean(values.occupation?.trim() || values.occupation_points?.trim())
  const query = normalizeSearch(search.trim())
  const matches = catalog.occupations.filter(item =>
    normalizeSearch(`${item.name} ${item.variant ?? ''} ${item.terms} ${item.formula}`).includes(query))
  const options = current && !matches.includes(current) ? [current, ...matches] : matches
  const terms = readCocOccupationFormula(values[cocOccupationFormulaField])
  const usesLegacyBudget = values[cocOccupationFormulaField] === undefined && Boolean(values.occupation_points?.trim())
  const displayedTerms: CocOccupationFormulaTerm[] = terms.length ? terms : [{ attribute: '', multiplier: '' }]
  const formulaIncomplete = custom && hasIncompleteCocOccupationFormula(values)
  const expression = displayedTerms.map(term => {
    const attribute = cocOccupationFormulaAttributes.find(item => item.key === term.attribute)
    return `${attribute?.label ?? '待选属性'} ${values[term.attribute]?.trim() || '—'} × ${term.multiplier === '' ? '—' : term.multiplier}`
  }).join(' ＋ ')

  function selectOccupation(id: string) {
    if (custom) {
      customDraft.current = {
        occupation: values.occupation,
        occupation_skills: values.occupation_skills,
        occupation_points: values.occupation_points,
        coc_career_choices: values.coc_career_choices,
        [cocOccupationFormulaField]: values[cocOccupationFormulaField],
      }
    }
    const selected = findCocOccupation(id, catalog.occupations)
    if (selected) {
      update({
        [occupationPresetField]: selected.id,
        occupation: selected.name,
        occupation_skills: selected.skills,
        coc_career_choices: '',
      })
    } else if (id === 'custom') {
      setSearch('')
      update({
        ...(customDraft.current ?? {
          occupation: '', occupation_skills: '', occupation_points: '', coc_career_choices: '',
          [cocOccupationFormulaField]: JSON.stringify([{ attribute: 'edu', multiplier: 4 }]),
        }),
        [occupationPresetField]: 'custom',
      })
    } else if (!id) {
      update({ [occupationPresetField]: '', occupation: '', occupation_skills: '', occupation_points: '', coc_career_choices: '', [cocOccupationFormulaField]: '' })
    }
  }

  function writeTerms(next: CocOccupationFormulaTerm[]) {
    update({ [cocOccupationFormulaField]: JSON.stringify(next) })
  }

  function changeTerm(index: number, patch: Partial<CocOccupationFormulaTerm>) {
    writeTerms(displayedTerms.map((term, position) => position === index ? { ...term, ...patch } : term))
  }

  return <section className="coc-career-editor" aria-label="职业与技能点">
    <div className="coc-career-search">
      <Field label="查找职业"><input type="search" value={search} placeholder="职业名称或点数公式"
        onChange={event => setSearch(event.target.value)} /></Field>
      <Field label="职业模板"><select value={current?.id ?? (savedPreset || (custom ? 'custom' : ''))} onChange={event => selectOccupation(event.target.value)}>
        <option value="">选择职业（可留空）</option>
        <option value="custom">自定义职业</option>
        {unavailablePreset && <option value={savedPreset}>{values.occupation || '已保存职业'}（{catalog.loading ? '加载中' : '资料暂不可用'}）</option>}
        {options.map(item => <option key={item.id} value={item.id}>{optionLabel(item)}</option>)}
      </select></Field>
    </div>
    {catalog.loading && <small className="coc-career-muted" role="status">正在加载职业资料…</small>}
    {catalog.error && <div className="coc-career-load-error" role="status"><span>{catalog.error}。已保存职业和点数会保留，可继续填写其他内容或选择自定义职业。</span>
      <button type="button" onClick={catalog.reload}>重新加载</button></div>}
    {query && <small className="coc-career-muted" role="status">找到 {matches.length} 项职业，共 {catalog.occupations.length} 项</small>}

    {custom ? <>
      <Field label="职业名称"><input value={values.occupation ?? ''} placeholder="填写你的职业"
        onChange={event => update({ occupation: event.target.value })} /></Field>
      <details className="coc-career-formula">
        <summary><strong>职业点数公式</strong>{!usesLegacyBudget && <span className="coc-career-expression">{expression} = {budget ?? '—'}</span>}</summary>
        {usesLegacyBudget ? <div className="coc-career-legacy">
          <span>现有职业技能点总额：{values.occupation_points}</span>
          <button type="button" onClick={() => writeTerms([{ attribute: 'edu', multiplier: 4 }])}>改用属性公式</button>
        </div> : <>
          <div className="coc-career-terms">{displayedTerms.map((term, index) => <div className="coc-career-term" key={index}>
            <span aria-hidden="true">{index ? '＋' : ''}</span>
            <select aria-label={`第 ${index + 1} 项属性`} value={term.attribute}
              onChange={event => changeTerm(index, { attribute: event.target.value })}>
              <option value="">选择属性</option>
              {cocOccupationFormulaAttributes.map(attribute => <option key={attribute.key} value={attribute.key}>{attribute.label}</option>)}
            </select>
            <span aria-hidden="true">×</span>
            <input aria-label={`第 ${index + 1} 项倍率`} type="number" min={0} step={1} value={term.multiplier}
              onChange={event => changeTerm(index, { multiplier: event.target.value === '' ? '' : event.target.valueAsNumber })} />
            <button type="button" aria-label={`移除第 ${index + 1} 项`} disabled={displayedTerms.length === 1}
              onClick={() => writeTerms(displayedTerms.filter((_, position) => position !== index))}>移除</button>
          </div>)}</div>
          <button type="button" className="coc-career-add" onClick={() => writeTerms([...displayedTerms, { attribute: '', multiplier: '' }])}>添加属性项</button>
          <p className="coc-career-muted">将每项属性乘以倍率后相加；职业公式与信用范围请与守秘人约定。</p>
        </>}
      </details>
    </> : current ? <div className="coc-career-template">
      <div className="coc-career-recipe"><strong>{current.terms}</strong><span>信用评级 {current.credit.join('–')}</span></div>
      <output className="coc-career-expression">{presetExpression(current, values)} = {budget ?? '—'}</output>
      <p>{current.skills}</p>
      {current.description && <details><summary>职业介绍{current.variant ? ` · ${current.variant}` : ''}</summary><p>{current.description}</p></details>}
    </div> : unavailablePreset ? <div className="coc-career-template"><strong>{values.occupation || '已保存职业'}</strong><p>{values.occupation_skills}</p></div> : null}

    <div className="coc-career-budgets">
      <div><span>职业技能点总额</span><output>{budget ?? '—'}</output></div>
      <Field label="个人兴趣点总额"><input type="number" min={0} step={1} value={values[interestBudgetField] ?? ''}
        placeholder={interestBudget === undefined ? 'INT × 2' : String(interestBudget)}
        onChange={event => update({ [interestBudgetField]: event.target.value })} /></Field>
    </div>
    {unavailablePreset && !catalog.error && <p className="coc-career-muted" role="status">职业资料恢复后将自动显示公式。</p>}
    {formulaIncomplete && <p className="coc-career-muted" role="status">请补全公式中的属性和非负整数倍率。</p>}
    {!formulaIncomplete && !unavailablePreset && (current || custom) && budget === undefined &&
      <p className="coc-career-muted" role="status">填写公式所需的属性后，显示职业点数总额。</p>}
  </section>
}
