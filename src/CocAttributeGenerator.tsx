import { useState } from 'react'
import type { SheetValues } from './characterSheetTypes'
import { allocateCocAgeDeduction, cocCharacterCreation, rollCocInvestigator, type CocInvestigatorRoll } from './cocCharacterCreation'
import { Field, Modal } from './ui'

export function CocAttributeGenerator({ age, apply }: { age: string | undefined; apply: (patch: SheetValues) => void }) {
  const [roll, setRoll] = useState<CocInvestigatorRoll>()
  const [allocations, setAllocations] = useState<SheetValues>({})
  const [message, setMessage] = useState('')
  const [rollAge, setRollAge] = useState(0)

  function generate() {
    const years = /^\d+$/.test(age?.trim() ?? '') ? Number(age) : NaN
    const next = rollCocInvestigator(years, sides => 1 + Math.floor(Math.random() * sides))
    if (!next) {
      setMessage(!Number.isSafeInteger(years) || years < 1 ? '请先填写有效的调查员年龄。'
        : '低于 15 岁或 90 岁及以上的调查员，请与守秘人商定属性、起始幸运和移动率，再手动填写。')
      return
    }
    setRollAge(years)
    setRoll(next)
    setAllocations({})
    setMessage('')
  }

  const result = roll && allocateCocAgeDeduction(roll, allocations)
  const allocated = Object.values(allocations).reduce((sum, value) => sum + Number(value), 0)
  return <>
    <button type="button" className="button subtle" onClick={generate}>掷骰生成属性</button>
    {message && <span role="status">{message}</span>}
    {roll && <Modal title={`${rollAge} 岁调查员的属性掷骰`} onClose={() => setRoll(undefined)}>
      <p>确认后，这组数值将写入八项属性和起始幸运。</p>
      <dl className="coc-builder-metrics">{cocCharacterCreation.abilities.map(({ key, label }) =>
        <div key={key}><dt>{label}</dt><dd>{(result ?? roll.values)[key]}</dd></div>)}</dl>
      <p>{roll.luck.length > 1 ? `起始幸运两组为 ${roll.luck.join('、')}，取 ${roll.values.luck_initial}。教育 ${roll.education} − 5 = ${roll.values.edu}。`
        : `起始幸运 ${roll.values.luck_initial}。教育增强从 ${roll.education} 开始，最终 EDU 为 ${roll.values.edu}。`}</p>
      {roll.checks.length > 0 && <ol>{roll.checks.map((check, index) => <li key={index}>
        D100 = {check.roll}，{check.roll > check.before ? `高于 EDU ${check.before}，D10 = ${check.increase}，提升至 ${Math.min(99, check.before + check.increase)}` : `未超过 EDU ${check.before}，维持原值`}
      </li>)}</ol>}
      {roll.rule.appearance > 0 && <p>外貌扣除 {roll.rule.appearance} 点。</p>}
      {roll.rule.deduction > 0 && <fieldset className="coc-age-deductions"><legend>分配年龄扣减（已分配 {allocated} / {roll.rule.deduction}）</legend>
        {roll.rule.keys.map(key => <Field key={key} label={`${key.toUpperCase()} 扣减（原值 ${roll.values[key]}）`}>
          <input type="number" min={0} max={Math.min(Number(roll.values[key]) - 1, roll.rule.deduction)} step={1}
            value={allocations[key] ?? ''} onChange={event => setAllocations({ ...allocations, [key]: event.target.value })} />
        </Field>)}
      </fieldset>}
      {(Number(roll.values.app) < 1 || roll.rule.keys.reduce((sum, key) => sum + Number(roll.values[key]) - 1, 0) < roll.rule.deduction) &&
        <p role="status">这组点数扣减后无法保留至少 1 点属性。请重新掷骰，或与守秘人商定后手动填写。</p>}
      <div className="personal-card-actions">
        <button type="button" className="button subtle" onClick={() => setRoll(undefined)}>取消</button>
        <button type="button" className="button primary" disabled={!result} onClick={() => {
          if (result) {
            apply(result)
            setRoll(undefined)
            setMessage('已写入按年龄调整的属性和起始幸运。')
          }
        }}>采用这组属性</button>
      </div>
    </Modal>}
  </>
}
