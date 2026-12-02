import { useState } from 'react'
import { createPortal } from 'react-dom'
import { cocCharacterCreation } from './cocCharacterCreation'
import { cocMaximumAttributeTerms, cocMaximumDiceTerms, cocMaximumParameterAlternatives, cocParameterOptions, describeCocRollParameter,
  resolveCocCheck, validCocRollParameter,
  type CocAttributeTerm, type CocParameterField, type CocRollContext, type CocRollParameter, type CocRollValue } from './cocRollParameters'
import { Field, Modal } from './ui'
import './CocParameterEditor.css'

interface SkillChoice { key: string; label: string }
const modes = { fixed: '固定数值', dice: '骰子公式', attribute: '角色属性公式', skill: '关联角色技能' }
const specialUnits = new Set(['接触', '视距', '即时', '一次性', '全自动'])

function defaultValue(mode: CocRollValue['mode'], field: CocParameterField): CocRollValue {
  switch (mode) {
    case 'fixed': return { mode, value: Math.max(0, cocParameterOptions(field).min) }
    case 'dice': return { mode, dice: [{ count: 1, sides: 6 }], modifier: 0 }
    case 'attribute': return { mode, terms: [{ attribute: 'str', factor: 1, divisor: 1 }] }
    case 'skill': return { mode, skill: '' }
  }
}

export function CocParameterEditor({ field, label, value, legacy, context = {}, skills = [], apply }: {
  field: CocParameterField
  label: string
  value?: CocRollParameter
  legacy?: string
  context?: CocRollContext
  skills?: SkillChoice[]
  apply: (parameter: CocRollParameter | undefined) => boolean | void
}) {
  const [open, setOpen] = useState(false)
  const preview = value ? describeCocRollParameter(field, value, context) : (legacy || '未设置')
  const threshold = field === 'chance' ? resolveCocCheck(value, context) : undefined
  const computed = !threshold || value?.[0].mode === 'fixed' ? '' : ` = ${threshold.regular}`
  return <div className="coc-parameter-field">
    <span>{label}</span>
    <button type="button" className="button subtle" aria-label={`配置${label}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {preview}{computed}
    </button>
    {threshold && <small>困难 {threshold.hard} · 极难 {threshold.extreme}</small>}
    {open && createPortal(<ParameterDialog field={field} label={label} initial={value}
      legacy={value ? undefined : legacy} context={context} skills={skills}
      close={() => setOpen(false)} apply={parameter => {
        if (apply(parameter) === false) return false
        setOpen(false)
        return true
      }} />, document.body)}
  </div>
}

function ParameterDialog({ field, label, initial, legacy, context, skills, close, apply }: {
  field: CocParameterField; label: string; initial?: CocRollParameter; legacy?: string; context: CocRollContext
  skills: SkillChoice[]; close: () => void; apply: (parameter?: CocRollParameter) => boolean
}) {
  const [rows, setRows] = useState(() => initial ?? [defaultValue('fixed', field)])
  const [saveError, setSaveError] = useState(false)
  const options = cocParameterOptions(field)
  const valid = validCocRollParameter(field, rows)
  function change(index: number, next: CocRollValue) {
    setRows(current => current.map((value, position) => position === index ? next : value))
  }
  return <Modal title={`配置${label}`} onClose={close}>
    {legacy && <p className="muted">旧记录：{legacy}</p>}
    <div className="coc-parameter-options">
      {rows.map((row, index) => <fieldset key={index} className="coc-parameter-row">
        {options.multiple && <legend>第 {index + 1} 档</legend>}
        {options.modes.length > 1 && <Field label="计算方式"><select value={row.mode}
          onChange={event => change(index, defaultValue(event.target.value as CocRollValue['mode'], field))}>
          {options.modes.map(mode => <option key={mode} value={mode}>{modes[mode]}</option>)}
        </select></Field>}
        {row.mode === 'fixed' && field === 'impale' && <Field label="允许贯穿"><select value={row.value}
          onChange={event => change(index, { ...row, value: Number(event.target.value) })}>
          <option value={0}>否</option><option value={1}>是</option>
        </select></Field>}
        {row.mode === 'fixed' && field !== 'impale' && !specialUnits.has(row.unit ?? '') &&
          <NumberField label="数值" value={row.value} min={options.min} max={options.max} change={value => change(index, { ...row, value })} />}
        {row.mode === 'attribute' && <>
          {row.terms.map((term, termIndex) => <AttributeFields key={termIndex} index={termIndex} term={term}
            change={next => change(index, { ...row, terms: row.terms.map((value, position) => position === termIndex ? next : value) })}
            remove={row.terms.length > 1 ? () => change(index, { ...row, terms: row.terms.filter((_, position) => position !== termIndex) }) : undefined} />)}
          <button type="button" className="text-button" disabled={row.terms.length >= cocMaximumAttributeTerms}
            onClick={() => change(index, { ...row, terms: [...row.terms, { attribute: 'str', factor: 1, divisor: 1 }] })}>添加属性项</button>
        </>}
        {row.mode === 'skill' && <Field label="角色技能"><select value={row.skill}
          onChange={event => change(index, { ...row, skill: event.target.value })}>
          <option value="">选择技能</option>
          {row.skill && !skills.some(skill => skill.key === row.skill) && <option value={row.skill}>已关联技能（当前不可用）</option>}
          {skills.map(skill => <option key={skill.key} value={skill.key}>{skill.label}</option>)}
        </select></Field>}
        {row.mode === 'dice' && <>
          {row.dice.map((die, dieIndex) => <div className="coc-parameter-grid" key={dieIndex}>
            <NumberField label={`骰子 ${dieIndex + 1} 数量`} value={die.count} min={1} max={100} change={count =>
              change(index, { ...row, dice: row.dice.map((value, position) => position === dieIndex ? { ...value, count } : value) })} />
            <NumberField label={`骰子 ${dieIndex + 1} 面数`} value={die.sides} min={2} max={1000} change={sides =>
              change(index, { ...row, dice: row.dice.map((value, position) => position === dieIndex ? { ...value, sides } : value) })} />
            <button type="button" className="text-button" aria-label={`移除骰子项 ${dieIndex + 1}`}
              disabled={row.dice.length === 1 && !options.damageBonus}
              onClick={() => change(index, { ...row, dice: row.dice.filter((_, position) => position !== dieIndex) })}>移除</button>
          </div>)}
          <button type="button" className="text-button" disabled={row.dice.length >= cocMaximumDiceTerms}
            onClick={() => change(index, { ...row, dice: [...row.dice, { count: 1, sides: 6 }] })}>添加骰子项</button>
          <NumberField label="固定修正" value={row.modifier} min={options.min} max={options.max}
            change={modifier => change(index, { ...row, modifier })} />
          {options.damageBonus && <Field label="角色伤害加值"><select value={row.db ?? ''} onChange={event =>
            change(index, { ...row, db: event.target.value ? Number(event.target.value) as 0.5 | 1 : undefined })}>
            <option value="">无</option><option value={1}>全额 DB</option><option value={0.5}>半额 DB</option>
          </select></Field>}
        </>}
        {row.mode !== 'skill' && options.units.length > 1 && <Field label="单位或用法"><select value={row.unit ?? ''} onChange={event => {
          const unit = event.target.value || undefined
          if (row.mode === 'fixed' && unit && specialUnits.has(unit)) change(index, { ...row, unit, value: unit === '一次性' ? 1 : 0 })
          else change(index, { ...row, unit })
        }}>
          {options.units.filter(unit => row.mode === 'fixed' || !specialUnits.has(unit)).map(unit => <option key={unit} value={unit}>{unit || '无'}</option>)}
        </select></Field>}
        {options.multiple && rows.length > 1 && <button className="text-button" type="button"
          onClick={() => setRows(current => current.filter((_, position) => position !== index))}>移除此档</button>}
      </fieldset>)}
    </div>
    {options.multiple && <button className="text-button" type="button" disabled={rows.length >= cocMaximumParameterAlternatives}
      onClick={() => setRows(current => [...current, defaultValue('fixed', field)])}>添加一档</button>}
    {valid && <p className="muted">预览：{describeCocRollParameter(field, rows, context)}</p>}
    <div className="personal-card-actions">
      <button type="button" className="button primary" disabled={!valid} onClick={() => setSaveError(!apply(rows))}>应用参数</button>
      {(initial || legacy) && <button type="button" className="button subtle" onClick={() => setSaveError(!apply(undefined))}>清空</button>}
    </div>
    {saveError && <p className="form-error" role="alert">本组记录超过保存容量，请缩短其他内容后再应用。</p>}
  </Modal>
}

function NumberField({ label, value, min, max, change }: { label: string; value: number; min: number; max: number; change: (value: number) => void }) {
  return <Field label={label}><input type="number" inputMode="numeric" value={Number.isFinite(value) ? value : ''}
    min={min} max={max} step={1} onChange={event => change(event.target.valueAsNumber)} /></Field>
}

function AttributeFields({ index, term, change, remove }: {
  index: number; term: CocAttributeTerm; change: (next: CocAttributeTerm) => void; remove?: () => void
}) {
  const ordinal = `第 ${index + 1} 项`
  return <div className="coc-parameter-grid">
    <Field label={`${ordinal}属性`}><select value={term.attribute}
      onChange={event => change({ ...term, attribute: event.target.value as CocAttributeTerm['attribute'] })}>
      {cocCharacterCreation.abilities.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
    </select></Field>
    <NumberField label={`${ordinal}乘数`} value={term.factor} min={1} max={99} change={factor => change({ ...term, factor })} />
    <NumberField label={`${ordinal}除数`} value={term.divisor} min={1} max={99} change={divisor => change({ ...term, divisor })} />
    {remove && <button type="button" className="text-button" onClick={remove}>移除{ordinal}</button>}
  </div>
}
