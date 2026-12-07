import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { SheetValues } from './characterSheetTypes'
import { occupationPresetField } from './cocCustomSkills'
import type { CocOccupationCatalog } from './cocOccupationCache'
import {
  cocOccupationAttributeChoices, cocOccupationAttributeField, cocOccupationFormulaAttributes, cocOccupationFormulaField,
  findCocOccupation, getCocOccupationChoiceGroups, getCocOccupationSkillStatus, getCocOccupationSpecialtyHint,
  hasIncompleteCocOccupationFormula, readCocOccupationFormula, searchCocOccupations,
  type CocOccupationFormulaTerm, type CocOccupationTemplate,
} from './cocOccupationLibrary'
import { CocEditableChoice } from './CocEditableChoice'
import { CocTutorialButton } from './CocCharacterTutorial'
import { Modal } from './ui'
import './CocCareerEditor.css'

export interface CocCareerEditorProps {
  values: SheetValues
  update: (patch: SheetValues) => void
  occupation?: CocOccupationTemplate
  budget?: number
  catalog: CocOccupationCatalog
  draftText?: string
  onDraftText?: (text?: string) => void
  children?: ReactNode
}

function optionLabel(occupation: CocOccupationTemplate) {
  return `${occupation.name}${occupation.variant ? ` · ${occupation.variant}` : ''} · ${occupation.terms}`
}

function presetExpression(occupation: CocOccupationTemplate, values: SheetValues) {
  const choice = values[cocOccupationAttributeField]
  const formula = cocOccupationAttributeChoices(occupation).includes(choice)
    ? `EDU*2+${choice.toUpperCase()}*2` : occupation.formula
  return formula.replace(/EDU|STR|CON|SIZ|DEX|APP|INT|POW/g, key => {
    const attribute = cocOccupationFormulaAttributes.find(item => item.key === key.toLowerCase())
    return `${attribute?.label ?? key} ${values[key.toLowerCase()]?.trim() || '—'}`
  }).replace(/MAX\(/g, '取最大值（').replace(/\)/g, '）').replace(/\*/g, ' × ').replace(/\+/g, ' ＋ ').replace(/,/g, '，')
}

export function CocCareerEditor({ values, update, occupation, budget, catalog, draftText, onDraftText, children }: CocCareerEditorProps) {
  const customDraft = useRef<SheetValues | null>(null)
  const [preview, setPreview] = useState(false)
  const savedPreset = values[occupationPresetField]?.trim() ?? ''
  const current = occupation ?? findCocOccupation(savedPreset, catalog.occupations)
  const choices = current ? cocOccupationAttributeChoices(current) : []
  const unavailablePreset = Boolean(savedPreset && savedPreset !== 'custom' && !current)
  const custom = savedPreset === 'custom' || !savedPreset && Boolean(values.occupation?.trim() || values.occupation_points?.trim())
  const terms = readCocOccupationFormula(values[cocOccupationFormulaField])
  const usesLegacyBudget = values[cocOccupationFormulaField] === undefined && Boolean(values.occupation_points?.trim())
  const displayedTerms: CocOccupationFormulaTerm[] = terms.length ? terms : [{ attribute: '', multiplier: '' }]
  const formulaIncomplete = custom && hasIncompleteCocOccupationFormula(values)
  const expression = displayedTerms.map(term => {
    const attribute = cocOccupationFormulaAttributes.find(item => item.key === term.attribute)
    return `${attribute?.label ?? '待选属性'} ${values[term.attribute]?.trim() || '—'} × ${term.multiplier === '' ? '—' : term.multiplier}`
  }).join(' ＋ ')

  function selectOccupation(id: string, name?: string) {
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
        [cocOccupationAttributeField]: '',
        occupation: selected.name,
        occupation_skills: selected.skills,
        coc_career_choices: '',
        ...(selected.id !== current?.id ? { coc_credit_kp_exception: '' } : {}),
      })
    } else if (id === 'custom') {
      update({
        ...(customDraft.current ?? {
          occupation: '', occupation_skills: '', occupation_points: '', coc_career_choices: '',
          [cocOccupationFormulaField]: JSON.stringify([{ attribute: 'edu', multiplier: 4 }]),
        }),
        ...(name !== undefined ? { occupation: name } : {}),
        [occupationPresetField]: 'custom',
        [cocOccupationAttributeField]: '',
        coc_credit_kp_exception: '',
      })
    } else if (!id) {
      update({ [occupationPresetField]: '', occupation: '', occupation_skills: '', occupation_points: '', coc_career_choices: '', [cocOccupationFormulaField]: '', [cocOccupationAttributeField]: '', coc_credit_kp_exception: '' })
    }
  }

  function writeTerms(next: CocOccupationFormulaTerm[]) {
    update({ [cocOccupationFormulaField]: JSON.stringify(next) })
  }

  function changeTerm(index: number, patch: Partial<CocOccupationFormulaTerm>) {
    writeTerms(displayedTerms.map((term, position) => position === index ? { ...term, ...patch } : term))
  }

  return <section className="coc-builder-panel coc-career-editor" aria-label="职业资料">
    <div className="coc-builder-title"><h2>职业资料</h2><CocTutorialButton topic="career" /></div>
    <div className="coc-career-selection">
      <div className="field"><span>职业模板</span>
        <CocEditableChoice label="职业模板" placeholder="选择职业，或输入自定义名称" maxLength={200}
          draftText={draftText} onDraftText={onDraftText}
          preserveDraftOnBlur={target => target instanceof HTMLElement && Boolean(target.closest('.coc-career-preview'))}
          value={current ? optionLabel(current) : values.occupation ?? ''}
          selectedId={current?.id ?? savedPreset}
          options={query => [
            ...searchCocOccupations(catalog.occupations, query).map(item => ({ id: item.id, label: optionLabel(item), preview: item.skills })),
            { id: 'custom', label: query.trim() ? `自定义职业 · ${query.trim()}` : '自定义职业' },
          ]} onChoose={(id, query) => selectOccupation(id, id === 'custom' && query.trim() ? query.trim() : undefined)}
          onText={text => selectOccupation(text.trim() ? 'custom' : '', text.trim())} />
      </div>
      {catalog.occupations.length > 0 && <button type="button" className="button subtle coc-career-preview"
        aria-haspopup="dialog" onClick={() => setPreview(true)}>查看职业技能</button>}
    </div>
    {preview && createPortal(<OccupationPreview occupations={catalog.occupations} initial={current?.id} onClose={() => setPreview(false)} />, document.body)}
    {catalog.loading && <small className="coc-career-muted" role="status">正在加载职业资料…</small>}
    {catalog.error && <div className="coc-career-load-error" role="status"><span>{catalog.error}。已保存职业和点数会保留，可继续填写其他内容或选择自定义职业。</span>
      <button type="button" onClick={catalog.reload}>重新加载</button></div>}
    {custom ? <>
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
    </> : current ? <>
      <dl className="coc-career-points">
        <div>
          <dt>职业技能点总额</dt>
          <dd><output aria-label="职业技能点总额">{budget ?? '—'}</output><span>{presetExpression(current, values)}</span></dd>
        </div>
        <div><dt>信用评级建议</dt><dd>{current.credit.join('–')}</dd></div>
      </dl>
      <div className="coc-career-template coc-career-skills">
        {choices.length > 0 && <label className="field"><span>职业点公式选用的属性</span>
          <select value={values[cocOccupationAttributeField] ?? ''} onChange={event => update({ [cocOccupationAttributeField]: event.target.value })}>
            <option value="">自动取最高值</option>
            {choices.map(key => <option key={key} value={key}>{cocOccupationFormulaAttributes.find(item => item.key === key)?.label} {key.toUpperCase()}</option>)}
          </select></label>}
        <h3>职业技能</h3>
        <p>{current.skills}</p>
      </div>
      {current.description && <details className="coc-career-description" key={current.id} open>
        <summary>职业介绍</summary><p>{current.description}</p>
      </details>}
    </> : unavailablePreset ? <div className="coc-career-template"><strong>{values.occupation || '已保存职业'}</strong><p>{values.occupation_skills}</p></div> : null}

    {unavailablePreset && !catalog.error && <p className="coc-career-muted" role="status">职业资料恢复后将自动显示公式。</p>}
    {formulaIncomplete && <p className="coc-career-muted" role="status">请补全公式中的属性和非负整数倍率。</p>}
    {!formulaIncomplete && !unavailablePreset && (current || custom) && budget === undefined &&
      <p className="coc-career-muted" role="status">请填写公式所需的属性。</p>}
    {children}
  </section>
}

function OccupationPreview({ occupations, initial, onClose }: {
  occupations: readonly CocOccupationTemplate[]; initial?: string; onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(initial)
  const matches = searchCocOccupations(occupations, query)
  const current = matches.find(item => item.id === selected) ?? matches[0]
  const fixed = current ? [...new Set(Object.keys(current.marks).flatMap(label => {
    if (getCocOccupationSkillStatus(current, label) !== 'fixed') return []
    const hint = getCocOccupationSpecialtyHint(current, label)
    return [hint ? `${label} · ${hint}` : label.replace(/[①②③]$/, '')]
  }))] : []
  return <Modal title="查看职业技能" className="coc-career-preview" onClose={onClose}>
    <label className="field"><span>按职业名称或技能搜索</span>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    {current ? <>
      <label className="field"><span>预览职业</span><select value={current.id} onChange={event => setSelected(event.target.value)}>
        {matches.map(item => <option key={item.id} value={item.id}>{optionLabel(item)}</option>)}
      </select></label>
      <p>{current.skills}</p>
      {fixed.length > 0 && <p>固定技能 · {fixed.join('、')}</p>}
      {getCocOccupationChoiceGroups(current).map(group => <p key={group.id}>
        {group.label} · 选 {group.count} 项{group.candidateLabels.length ? `（${group.candidateLabels.join('、')}）` : ''}
      </p>)}
    </> : <p role="status">没有找到匹配的职业。</p>}
  </Modal>
}
